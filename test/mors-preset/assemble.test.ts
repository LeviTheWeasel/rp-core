// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Assembly rules of MORS Preset 0.1 (§5, §6, §8, as revised in MORS 7d8c3aa; lead's note D-273, D-278), one small
// preset per rule, all written for this test: run decisions (§5.1), evaluation passes vs layout order (§8.1), empty
// blocks and keep_empty (§5.2), source_empty for every source kind and whitespace-only sources (§6.1; AS1, AS2,
// N-6.1-1), card overrides with {{original}} and override_blocked (§5.3; N-5.3-1), placement switches, invalid
// switches and depth ordering (§5.4, §7.8; N-7.8-5), depth without history before a trailing prefill (§5.4; AS5),
// names prefixes and examples (§6.2), name substitution scope (§6.4), lore anchors and channels (§6.3), named outlets,
// append slots and Author's Note slots (§6.3 as revised in MORS 01fa16b), generation
// types (§8.2), budget and the trimmed history block (§8.3; N-8.3-2), state levels (§9.6), limits (§7.8).

import { describe, expect, test } from 'bun:test';
import { assemble, splitExamples, substituteNames, type AssemblyInput, type AssemblyResult } from '../../src/mors/preset/assemble.ts';
import { countCodepointsQuarter } from '../../src/mors/preset/budget.ts';
import { loadPreset, type LoadedPreset } from '../../src/mors/preset/index.ts';

type Doc = Record<string, unknown>;

function load(blocks: unknown[], extra: Doc = {}): LoadedPreset {
  const r = loadPreset({ format: 'mors.preset', version: '0.1', id: 'test.assemble', name: 'Assemble', blocks, ...extra });
  if (r.status !== 'loaded') throw new Error(`${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

function clean(blocks: unknown[], extra: Doc = {}): LoadedPreset {
  const l = load(blocks, extra);
  if (l.hasErrors) throw new Error(JSON.stringify(l.diagnostics.filter((d) => d.level === 'error')));
  return l;
}

const H = { id: 'history', source: { from: 'history' } };

function run(loaded: LoadedPreset, input: Partial<AssemblyInput> = {}): Promise<AssemblyResult> {
  return assemble({
    loaded,
    card: { name: 'Mara' },
    persona: { name: 'Ilya' },
    history: [],
    model: { prefill: true },
    gen: { type: 'normal' },
    seed: '42',
    ...input,
  });
}

const lines = (r: AssemblyResult): string[] => r.messages.map((m) => `${m.role}:${m.content}`);
const block = (r: AssemblyResult, id: string) => r.extensions['rp-core'].blocks.find((b) => b.id === id)!;
const codes = (r: AssemblyResult): string[] => r.diagnostics.map((d) => d.code);

const HIST = [
  { id: 'a', role: 'user' as const, content: 'u1' },
  { id: 'b', role: 'assistant' as const, content: 'a1' },
  { id: 'c', role: 'user' as const, content: 'u2' },
  { id: 'd', role: 'assistant' as const, content: 'a2' },
];

// ---------------------------------------------------------------------------------------------------- §5.1

describe('§5.1 run decisions', () => {
  test('on, toggle and when give generation_type, toggle_off, when_false; no reason for a plain message', async () => {
    const l = clean([
      { id: 'only_cont', on: ['continue'], content: 'C' },
      { id: 'tog', toggle: { default: false }, content: 'T' },
      { id: 'cond', when: 'opt.flag', content: 'W' },
      { id: 'plain', content: 'P' },
    ], { options: [{ id: 'flag', type: 'toggle', label: 'Flag' }] });
    const r = await run(l);
    expect(lines(r)).toEqual(['system:P']);
    expect(r.extensions['rp-core'].blocks.map((b) => [b.id, b.ran, b.reason ?? null])).toEqual([
      ['only_cont', false, 'generation_type'],
      ['tog', false, 'toggle_off'],
      ['cond', false, 'when_false'],
      ['plain', true, null],
    ]);
    const r2 = await run(l, { selections: { tog: true, flag: true } });
    expect(lines(r2)).toEqual(['system:T', 'system:W', 'system:P']);
  });

  test('a block that does not run draws nothing: the next random call takes draw 0', async () => {
    const l = clean([
      { id: 'off', when: 'false', content: "{{ random('x', 'y') }}" },
      { id: 'on', content: "{{ random('a', 'b', 'c') }}" },
    ]);
    const r = await run(l);
    expect(r.extensions['rp-core'].draws.map((d) => [d.index, d.block])).toEqual([[0, 'on']]);
    // seed 42, draw 0: u = 0.7415… → index 2 of 3.
    expect(lines(r)).toEqual(['system:c']);
  });

  test('when reads the snapshot, not writes staged earlier in the same assembly', async () => {
    const l = clean(
      [
        { id: 'bump', evaluate: 'early', content: '{{#set chat.n = 5}}' },
        { id: 'gate', when: 'chat.n == 5', content: 'gated' },
        { id: 'show', content: 'n={{ chat.n }}' },
      ],
      { variables: [{ name: 'n', scope: 'chat', type: 'number', default: 1 }] },
    );
    const r = await run(l);
    expect(lines(r)).toEqual(['system:n=5']);
    expect(block(r, 'gate').reason).toBe('when_false');
    expect(r.extensions['rp-core'].reads.filter((x) => x.unit === 'when')).toEqual([{ block: 'gate', unit: 'when', pos: { line: 1, col: 1, offset: 0 }, path: 'chat.n', value: 1 }]);
  });

  test('an invalid block (load error) never runs and its raw text is never sent', async () => {
    const l = load([{ id: 'bad', content: 'Hi {{ nosuchroot.x }}' }, { id: 'ok', content: 'fine' }]);
    expect(l.hasErrors).toBe(true);
    const r = await run(l);
    expect(lines(r)).toEqual(['system:fine']);
    expect(block(r, 'bad')).toMatchObject({ ran: false, reason: 'invalid' });
  });
});

// ---------------------------------------------------------------------------------------------------- §8.1 passes

describe('§8.1 passes and layout', () => {
  test('early → normal → late in evaluation, document order in layout', async () => {
    const l = clean([
      { id: 'top', evaluate: 'late', content: 'late sees {{ turn.x }}' },
      { id: 'mid', content: 'normal sees {{ turn.x }}{{#set turn.x = "normal"}}' },
      { id: 'first', evaluate: 'early', content: '{{#set turn.x = "early"}}' },
    ]);
    const r = await run(l);
    expect(lines(r)).toEqual(['system:late sees normal', 'system:normal sees early']);
    expect(r.extensions['rp-core'].blocks.map((b) => [b.id, b.phase])).toEqual([
      ['top', 'late'],
      ['mid', 'normal'],
      ['first', 'early'],
    ]);
    expect(r.extensions['rp-core'].writes.map((w) => [w.block, w.value])).toEqual([
      ['first', 'early'],
      ['mid', 'normal'],
    ]);
  });

  test('draws are numbered in evaluation order, not layout order', async () => {
    const l = clean([
      { id: 'a', content: "{{ random('a0', 'a1', 'a2') }}" },
      { id: 'b', evaluate: 'early', content: "{{ random('b0', 'b1', 'b2') }}" },
    ]);
    const r = await run(l);
    expect(r.extensions['rp-core'].draws.map((d) => [d.index, d.block, d.result])).toEqual([
      [0, 'b', 'b2'],
      [1, 'a', 'a0'],
    ]);
    expect(lines(r)).toEqual(['system:a0', 'system:b2']);
  });
});

// ---------------------------------------------------------------------------------------------------- §5.2

describe('§5.2 empty blocks', () => {
  test('output is trimmed; empty output gives no message (empty); keep_empty keeps an empty message', async () => {
    const l = clean([
      { id: 'pad', content: '  \n hello \n ' },
      { id: 'blank', content: '   ' },
      { id: 'kept', content: ' ', keep_empty: true },
      { id: 'setter', content: '{{#set turn.x = 1}}' },
    ]);
    const r = await run(l);
    expect(lines(r)).toEqual(['system:hello', 'system:']);
    expect(block(r, 'blank').reason).toBe('empty');
    expect(block(r, 'setter').reason).toBe('empty');
    expect(block(r, 'kept')).toMatchObject({ ran: true, messages: [1] });
    expect(block(r, 'kept').reason).toBeUndefined();
  });

  test('a block over a limit contributes nothing and its writes are rolled back (logic.limit)', async () => {
    const big = 'x'.repeat(101);
    const l = clean(
      [{ id: 'loop', content: `{{#set chat.n = 9}}{{#each a in split('${big}', '')}}{{#each b in split('${big}', '')}}.{{/each}}{{/each}}` }, { id: 'after', content: 'n={{ chat.n }}' }],
      { variables: [{ name: 'n', scope: 'chat', default: 0 }] },
    );
    const r = await run(l);
    expect(lines(r)).toEqual(['system:n=0']);
    expect(block(r, 'loop').reason).toBe('limit');
    expect(codes(r)).toEqual(['logic.limit']);
    expect(r.extensions['rp-core'].staged).toEqual({ chat: {}, picks: {} });
  });
});

// ---------------------------------------------------------------------------------------------------- §6.1

describe('§6.1 wrappers and source_empty', () => {
  const wrap = (from: Doc, extra: Doc = {}) => ({ id: 'w', source: from, content: "<{{ source }}>{{ random('r', 's') }}", ...extra });

  test('an empty source skips the wrapper without evaluating its content (no draw)', async () => {
    const l = clean([wrap({ from: 'card.scenario' }), { id: 'next', content: "{{ random('a', 'b', 'c') }}" }]);
    const r = await run(l, { card: { name: 'Mara', scenario: '' } });
    expect(lines(r)).toEqual(['system:c']);
    expect(block(r, 'w')).toMatchObject({ ran: true, reason: 'source_empty', messages: [] });
    expect(r.extensions['rp-core'].draws.map((d) => d.block)).toEqual(['next']);
  });

  test('AS2: a whitespace-only source is empty: the wrapper is skipped without evaluating its content', async () => {
    const l = clean([wrap({ from: 'card.scenario' })]);
    // ECMAScript whitespace: spaces, tabs and line breaks, NBSP and the ideographic space included.
    for (const scenario of ['  ', ' \t\n\r ', ' ', '　  ']) {
      const r = await run(l, { card: { name: 'Mara', scenario } });
      expect(r.messages).toEqual([]);
      expect(block(r, 'w')).toMatchObject({ ran: true, reason: 'source_empty', messages: [] });
      expect(r.extensions['rp-core'].draws).toEqual([]);
    }
  });

  test('N-6.1-1: keep_empty over an empty source gives one empty message; the content is not evaluated (no draw, no write)', async () => {
    const l = clean([{ id: 'w', source: { from: 'memory' }, content: 'memory: "{{ source }}"{{#set turn.x = 1}}{{ random(\'r\', \'s\') }}', keep_empty: true }]);
    for (const memory of ['', '  ']) {
      const r = await run(l, { memory });
      expect(lines(r)).toEqual(['system:']);
      expect(block(r, 'w')).toMatchObject({ ran: true, messages: [0] });
      expect(block(r, 'w').reason).toBeUndefined();
      expect(r.extensions['rp-core'].draws).toEqual([]);
      expect(r.extensions['rp-core'].writes).toEqual([]);
    }
  });

  test('AS1: a source block without content and an empty (or whitespace-only) source is source_empty', async () => {
    const l = clean([{ id: 's', source: { from: 'author_note' } }]);
    for (const author_note of ['', ' \n ']) {
      const r = await run(l, { author_note });
      expect(r.messages).toEqual([]);
      expect(block(r, 's')).toMatchObject({ ran: true, reason: 'source_empty', messages: [] });
    }
    // With keep_empty: one empty message, no reason.
    const k = await run(clean([{ id: 's', source: { from: 'author_note' }, keep_empty: true }]), { author_note: '  ' });
    expect(lines(k)).toEqual(['system:']);
    expect(block(k, 's').reason).toBeUndefined();
  });

  test('AS1: every source kind with empty text is source_empty (card fields, persona, lore, channel, memory)', async () => {
    const l = clean([
      { id: 'desc', source: { from: 'card.description' } },
      { id: 'pers', source: { from: 'card.personality' } },
      { id: 'scen', source: { from: 'card.scenario' } },
      { id: 'persona', source: { from: 'persona.description' } },
      { id: 'mem', source: { from: 'memory' } },
      { id: 'lore', source: { from: 'lore', anchor: 'after_character' } },
      { id: 'side', source: { from: 'lore', anchor: 'named', outlet: 'side' } },
      { id: 'chan', source: { from: 'channel', name: 'summary' } },
    ]);
    const r = await run(l, { card: { name: 'Mara', description: ' ' }, lore: { anchors: { after_character: [{ content: ' ' }] }, named: { side: [] } }, channels: { summary: '\n' } });
    expect(r.messages).toEqual([]);
    expect(r.extensions['rp-core'].blocks.map((b) => [b.id, b.reason ?? null])).toEqual([
      ['desc', 'source_empty'],
      ['pers', 'source_empty'],
      ['scen', 'source_empty'],
      ['persona', 'source_empty'],
      ['mem', 'source_empty'],
      ['lore', 'source_empty'],
      ['side', 'source_empty'],
      ['chan', 'source_empty'],
    ]);
  });

  test('a content block (no source) with empty output stays empty, never source_empty', async () => {
    const r = await run(clean([{ id: 'c', content: '{{ "  " }}' }]));
    expect(block(r, 'c').reason).toBe('empty');
  });
});

// ---------------------------------------------------------------------------------------------------- §5.3

describe('§5.3 card overrides', () => {
  const sp = (content: string, extra: Doc = {}) => clean([{ id: 'main', override: 'card.system_prompt', content, ...extra }]);

  test('a non-empty card field replaces the block; {{original}} is the block output; names are substituted in the field only', async () => {
    const l = sp('Default for {{ user }}. Literal: {{#raw}}{{user}}{{/raw}}');
    const r = await run(l, { card: { name: 'Mara', system_prompt: '{{char}} first. {{original}} <USER> last. {{ original }}' } });
    expect(lines(r)).toEqual(['system:Mara first. Default for Ilya. Literal: {{user}} Ilya last. {{ original }}']);
    expect(block(r, 'main')).toMatchObject({ reason: 'override_applied', override: 'applied' });
  });

  test('an empty card field (length 0) leaves the block alone; whitespace is non-empty', async () => {
    const l = sp('Default.');
    expect(lines(await run(l, { card: { name: 'Mara', system_prompt: '' } }))).toEqual(['system:Default.']);
    const r = await run(l, { card: { name: 'Mara', system_prompt: '   ' } });
    expect(r.messages).toEqual([]);
    expect(block(r, 'main')).toMatchObject({ reason: 'empty', override: 'applied' });
  });

  test('an override applies when the block output is empty, and to a wrapper whose source was empty', async () => {
    const l = clean([
      { id: 'main', override: 'card.system_prompt', content: '{{#if false}}x{{/if}}' },
      { id: 'post', override: 'card.post_history', source: { from: 'card.scenario' }, content: 'never {{ source }}' },
    ]);
    const r = await run(l, { card: { name: 'Mara', system_prompt: 'Card [{{original}}]', post_history_instructions: 'Post [{{original}}]', scenario: '' } });
    expect(lines(r)).toEqual(['system:Card []', 'system:Post []']);
    expect(block(r, 'post')).toMatchObject({ reason: 'override_applied', override: 'applied' });
  });

  test('a card field that is only {{original}} around an empty output gives no message (empty)', async () => {
    const l = sp('   ');
    const r = await run(l, { card: { name: 'Mara', system_prompt: ' {{original}} ' } });
    expect(r.messages).toEqual([]);
    expect(block(r, 'main')).toMatchObject({ reason: 'empty', override: 'applied' });
  });

  test('N-5.3-1: a host that turns overrides off keeps the block; the reason is override_blocked', async () => {
    const r = await run(sp('Default.'), { card: { name: 'Mara', system_prompt: 'Card.' }, engine: { allow_overrides: false } });
    expect(lines(r)).toEqual(['system:Default.']);
    expect(block(r, 'main')).toMatchObject({ ran: true, reason: 'override_blocked', override: 'blocked', messages: [0] });
  });

  test('N-5.3-1: an empty card field blocks nothing (no reason); an empty or source_empty block keeps that reason when blocked', async () => {
    const off = { engine: { allow_overrides: false } };
    const plain = await run(sp('Default.'), { card: { name: 'Mara', system_prompt: '' }, ...off });
    expect(block(plain, 'main').reason).toBeUndefined();
    expect(block(plain, 'main').override).toBeUndefined();
    // rp-core reading (one reason per block): a reason that says why no message was laid out wins over override_blocked.
    const empty = await run(sp('  '), { card: { name: 'Mara', system_prompt: 'Card.' }, ...off });
    expect(block(empty, 'main')).toMatchObject({ reason: 'empty', override: 'blocked' });
    const l = clean([{ id: 'post', override: 'card.post_history', source: { from: 'card.scenario' }, content: 'S {{ source }}' }]);
    const srcEmpty = await run(l, { card: { name: 'Mara', scenario: ' ', post_history_instructions: 'Post.' }, ...off });
    expect(srcEmpty.messages).toEqual([]);
    expect(block(srcEmpty, 'post')).toMatchObject({ reason: 'source_empty', override: 'blocked' });
  });

  test('AS1 with §5.3: an override applies to a plain source block whose source is empty (override_applied)', async () => {
    const l = clean([{ id: 'post', override: 'card.post_history', source: { from: 'author_note' } }]);
    const r = await run(l, { author_note: '  ', card: { name: 'Mara', post_history_instructions: 'Post [{{original}}]' } });
    expect(lines(r)).toEqual(['system:Post []']);
    expect(block(r, 'post')).toMatchObject({ reason: 'override_applied', override: 'applied' });
  });

  test('an override is never applied to a block that does not run', async () => {
    const r = await run(sp('Default.', { when: 'false' }), { card: { name: 'Mara', system_prompt: 'Card.' } });
    expect(r.messages).toEqual([]);
    expect(block(r, 'main').override).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------------- §5.4

describe('§5.4 placement', () => {
  const opts = [
    {
      id: 'where',
      type: 'choice',
      label: 'Where',
      min: 0,
      choices: [
        { value: 'top', label: 'Top' },
        { value: 'deep', label: 'Deep' },
        { value: 'loose', label: 'Loose' },
      ],
    },
  ];
  const sw = (withDefault: boolean) => ({
    id: 'moving',
    content: 'M',
    placement: {
      by: 'where',
      cases: { top: { position: 'sequence' }, deep: { position: 'depth', depth: 1, role: 'user' } },
      ...(withDefault ? { default: { position: 'depth', depth: 0 } } : {}),
    },
  });

  test('a placement switch takes the case of the value, else its default, else sequence (also for null)', async () => {
    const l = clean([sw(true), { id: 'head', content: 'H' }, H], { options: opts });
    const history = HIST.slice(0, 2);
    expect(lines(await run(l, { history, selections: { where: 'top' } }))).toEqual(['system:M', 'system:H', 'user:u1', 'assistant:a1']);
    expect(lines(await run(l, { history, selections: { where: 'deep' } }))).toEqual(['system:H', 'user:u1', 'user:M', 'assistant:a1']);
    expect(lines(await run(l, { history, selections: { where: 'loose' } }))).toEqual(['system:H', 'user:u1', 'assistant:a1', 'system:M']);
    expect(lines(await run(l, { history, selections: { where: null } }))).toEqual(['system:H', 'user:u1', 'assistant:a1', 'system:M']);
    const l2 = clean([sw(false), { id: 'head', content: 'H' }, H], { options: opts });
    expect(lines(await run(l2, { history, selections: { where: 'loose' } }))).toEqual(['system:M', 'system:H', 'user:u1', 'assistant:a1']);
  });

  test('same depth: order ascending, then preset blocks, then the card depth prompt, then lore entries, then document / lore order', async () => {
    const l = clean([
      H,
      { id: 'p_late', content: 'P150', placement: { position: 'depth', depth: 1, order: 150 } },
      { id: 'p_a', content: 'P100a', placement: { position: 'depth', depth: 1 } },
      { id: 'p_b', content: 'P100b', placement: { position: 'depth', depth: 1, order: 100 } },
    ]);
    const r = await run(l, {
      history: HIST.slice(0, 2),
      card: { name: 'Mara', depth_prompt: { depth: 1, prompt: 'card {{char}}' } },
      lore: {
        at_depth: [
          { id: 'l100', depth: 1, content: 'L100 <USER>' },
          { id: 'l50', depth: 1, order: 50, content: 'L50' },
          { id: 'l100b', depth: 1, order: 100, content: 'L100b' },
        ],
      },
    });
    expect(lines(r)).toEqual(['user:u1', 'system:L50', 'system:P100a', 'system:P100b', 'system:card Mara', 'system:L100 Ilya', 'system:L100b', 'system:P150', 'assistant:a1']);
  });

  test('depth larger than the history goes to the top; clamped insertions keep their declared depth (deeper first)', async () => {
    const l = clean([
      H,
      { id: 'd5', content: 'D5', placement: { position: 'depth', depth: 5, order: 1 } },
      { id: 'd9', content: 'D9', placement: { position: 'depth', depth: 9, order: 50 } },
      { id: 'd2', content: 'D2', placement: { position: 'depth', depth: 2, order: 0 } },
    ]);
    const r = await run(l, { history: HIST.slice(0, 2) });
    expect(lines(r)).toEqual(['system:D9', 'system:D5', 'system:D2', 'user:u1', 'assistant:a1']);
  });

  test('sequence blocks after the history block follow every depth-0 insertion, lore included', async () => {
    const l = clean([{ id: 'pre', content: 'pre' }, H, { id: 'post', content: 'post' }, { id: 'd0', content: 'D0', placement: { position: 'depth', depth: 0 } }]);
    const r = await run(l, { history: HIST.slice(0, 1), lore: { at_depth: [{ depth: 0, content: 'L0', order: 200 }] } });
    expect(lines(r)).toEqual(['system:pre', 'user:u1', 'system:D0', 'system:L0', 'system:post']);
    expect(r.extensions['rp-core'].origins.map((o) => o.from)).toEqual(['block', 'history', 'block', 'lore', 'block']);
  });

  test('AS5: without a history block the insertions go after the last sequence message that is not a trailing assistant message (depth_without_history)', async () => {
    const l = clean([
      { id: 'sys', content: 'S' },
      { id: 'd1', content: 'D1', placement: { position: 'depth', depth: 1 } },
      { id: 'prefill', role: 'assistant', content: 'Pre' },
    ]);
    const r = await run(l, { history: HIST.slice(0, 2), lore: { at_depth: [{ depth: 3, content: 'L3' }] } });
    // No history messages are laid out, so every depth exceeds the history: deepest first (§5.4).
    expect(lines(r)).toEqual(['system:S', 'system:L3', 'system:D1', 'assistant:Pre']);
    expect(r.extensions['rp-core'].origins.map((o) => o.from)).toEqual(['block', 'lore', 'block', 'block']);
    expect(block(r, 'd1').messages).toEqual([2]);
    expect(r.diagnostics).toEqual([expect.objectContaining({ code: 'block.depth_without_history', level: 'warning', data: { check: 'no_history_block' } })]);
  });

  test('AS5: depth 0 and depth 3 with a prefill: the whole trailing assistant run stays last; the load lint and the run diagnostic', async () => {
    const blocks = [
      { id: 'sys', content: 'S' },
      { id: 'd0', content: 'D0', placement: { position: 'depth', depth: 0 } },
      { id: 'u', role: 'user', content: 'U' },
      { id: 'd3', content: 'D3', placement: { position: 'depth', depth: 3, role: 'user' } },
      { id: 'a1', role: 'assistant', content: 'A1' },
      { id: 'prefill', role: 'assistant', content: 'Pre' },
    ];
    const l = load(blocks);
    expect(l.diagnostics.filter((d) => d.code === 'block.depth_without_history').map((d) => [d.id, d.data])).toEqual([
      ['d0', { check: 'static' }],
      ['d3', { check: 'static' }],
    ]);
    const r = await run(l);
    expect(lines(r)).toEqual(['system:S', 'user:U', 'user:D3', 'system:D0', 'assistant:A1', 'assistant:Pre']);
    expect(codes(r)).toEqual(['block.depth_without_history']);
    // Every sequence message an assistant message: the insertions go first.
    const onlyA = await run(clean([{ id: 'd0', content: 'D0', placement: { position: 'depth', depth: 0 } }, { id: 'pre', role: 'assistant', content: 'Pre' }]));
    expect(lines(onlyA)).toEqual(['system:D0', 'assistant:Pre']);
    // No trailing assistant message: the insertions go to the end.
    const noPre = await run(clean([{ id: 'sys', content: 'S' }, { id: 'd0', content: 'D0', placement: { position: 'depth', depth: 0 } }]));
    expect(lines(noPre)).toEqual(['system:S', 'system:D0']);
  });

  test('AS5: on continue the partial text still comes after the prefill, after the insertions', async () => {
    const l = clean([
      { id: 'sys', content: 'S' },
      { id: 'd0', content: 'D0', placement: { position: 'depth', depth: 0 } },
      { id: 'prefill', role: 'assistant', content: 'Pre' },
    ]);
    const r = await run(l, { history: HIST, gen: { type: 'continue' } });
    expect(lines(r)).toEqual(['system:S', 'system:D0', 'assistant:Pre', 'assistant:a2']);
  });

  test('N-7.8-5: a placement switch whose `by` is not a single choice uses its default, else sequence', async () => {
    const options = [{ id: 'mode', type: 'text', label: 'Mode', default: 'x' }];
    const mk = (withDefault: boolean) =>
      load(
        [
          { id: 'head', content: 'H' },
          H,
          {
            id: 'moving',
            content: 'M',
            placement: { by: 'mode', cases: { x: { position: 'depth', depth: 0, role: 'user' } }, ...(withDefault ? { default: { position: 'depth', depth: 1 } } : {}) },
          },
        ],
        { options },
      );
    const l = mk(false);
    expect(l.diagnostics.filter((d) => d.code === 'preset.invalid').map((d) => d.data?.check)).toContain('placement_switch');
    const r = await run(l, { history: HIST.slice(0, 2) });
    expect(lines(r)).toEqual(['system:H', 'user:u1', 'assistant:a1', 'system:M']);
    expect(block(r, 'moving').placement).toEqual({ position: 'sequence' });
    const r2 = await run(mk(true), { history: HIST.slice(0, 2) });
    expect(lines(r2)).toEqual(['system:H', 'user:u1', 'system:M', 'assistant:a1']);
    // A multi-select choice is not a single choice either.
    const multi = load(
      [H, { id: 'moving', content: 'M', placement: { by: 'many', cases: { a: { position: 'depth', depth: 1 } } } }],
      { options: [{ id: 'many', type: 'choice', label: 'Many', min: 0, max: 2, default: ['a'], choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] }] },
    );
    const r3 = await run(multi, { history: HIST.slice(0, 2) });
    expect(lines(r3)).toEqual(['user:u1', 'assistant:a1', 'system:M']);
  });

  test('a history block that does not run takes the insertions where it stands (reported)', async () => {
    const l = clean([{ id: 'sys', content: 'S' }, { ...H, when: 'false' }, { id: 'post', content: 'P' }, { id: 'd0', content: 'D0', placement: { position: 'depth', depth: 0 } }]);
    const r = await run(l, { history: HIST });
    expect(lines(r)).toEqual(['system:S', 'system:D0', 'system:P']);
    expect(r.diagnostics).toEqual([expect.objectContaining({ code: 'block.depth_without_history', id: 'history', data: { check: 'history_not_run' } })]);
  });

  test('no depth insertion, no diagnostic', async () => {
    const r = await run(clean([{ id: 'sys', content: 'S' }]), { history: HIST });
    expect(r.diagnostics).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------- §6.2 §6.4

describe('§6.2 history, examples and names', () => {
  test('names: group prefixes only in group chats, always always, none never; never on system messages', async () => {
    const hist = [
      { id: 'x', role: 'system' as const, content: 'narration' },
      { id: 'y', role: 'user' as const, content: 'hi' },
      { id: 'z', role: 'assistant' as const, content: 'yo', name: 'Bard' },
    ];
    const mk = (names?: string) => clean([{ id: 'history', source: { from: 'history', ...(names ? { names } : {}) } }]);
    expect(lines(await run(mk(), { history: hist }))).toEqual(['system:narration', 'user:hi', 'assistant:yo']);
    expect(lines(await run(mk(), { history: hist, gen: { type: 'normal', group: true } }))).toEqual(['system:narration', 'user:Ilya: hi', 'assistant:Bard: yo']);
    expect(lines(await run(mk('always'), { history: hist.slice(1, 2) }))).toEqual(['user:Ilya: hi']);
    expect(lines(await run(mk('none'), { history: hist, gen: { type: 'normal', group: true } }))).toEqual(['system:narration', 'user:hi', 'assistant:yo']);
  });

  test('history gets no name substitution; history root counts the assembly history', async () => {
    const l = clean([{ id: 'stats', content: '{{ history.count }}/{{ history.user_count }}/{{ history.last_user }}' }, H]);
    const r = await run(l, { history: [{ role: 'user', content: '{{char}} <BOT>' }] });
    expect(lines(r)).toEqual(['system:1/1/{{char}} <BOT>', 'user:{{char}} <BOT>']);
  });

  test('pre-split examples: a separator system message before each dialogue, names substituted, separator not', async () => {
    const l = clean([{ id: 'ex', source: { from: 'examples', separator: '<START> {{char}}' } }]);
    const r = await run(l, {
      card: {
        name: 'Mara',
        examples: [
          [
            { role: 'user', content: '{{user}}: one' },
            { role: 'assistant', content: '{{CHAR}}: two' },
          ],
          [{ role: 'assistant', content: '<BOT>: three' }],
        ],
      },
    });
    expect(lines(r)).toEqual(['system:<START> {{char}}', 'user:Ilya: one', 'assistant:Mara: two', 'system:<START> {{char}}', 'assistant:Mara: three']);
    expect(block(r, 'ex').messages).toEqual([0, 1, 2, 3, 4]);
  });

  test('an example string is split by <START> lines and speaker prefixes; continuation lines stay in the message', async () => {
    const text = 'Intro line\n<START>\n{{user}}: Hello?\n{{char}}: Hm.\nShe shrugs.\n<start>\r\nIlya: Again.\n\nMara: No.\n<START>\n   \n';
    expect(splitExamples(text, 'Mara', 'Ilya')).toEqual([
      [{ role: 'system', content: 'Intro line' }],
      [
        { role: 'user', content: '{{user}}: Hello?' },
        { role: 'assistant', content: '{{char}}: Hm.\nShe shrugs.' },
      ],
      [
        { role: 'user', content: 'Ilya: Again.' },
        { role: 'assistant', content: 'Mara: No.' },
      ],
    ]);
    const l = clean([{ id: 'ex', source: { from: 'examples', names: 'always' } }]);
    const r = await run(l, { card: { name: 'Mara', examples: '<START>\n{{user}}: Hi\n{{char}}: Ho' } });
    expect(lines(r)).toEqual(['user:Ilya: Ilya: Hi', 'assistant:Mara: Mara: Ho']);
  });

  test('AS1: no examples (or only whitespace example text): the block is source_empty', async () => {
    const r = await run(clean([{ id: 'ex', source: { from: 'examples' } }]));
    expect(r.messages).toEqual([]);
    expect(block(r, 'ex')).toMatchObject({ ran: true, reason: 'source_empty', messages: [] });
    const ws = await run(clean([{ id: 'ex', source: { from: 'examples' } }]), { card: { name: 'Mara', examples: [[{ role: 'user', content: ' ' }]] } });
    expect(ws.messages).toEqual([]);
    expect(block(ws, 'ex').reason).toBe('source_empty');
    // A wrapper over no examples is skipped the same way; keep_empty keeps one empty message.
    const wrapped = await run(clean([{ id: 'ex', source: { from: 'examples' }, content: '<ex>{{ source }}</ex>' }]));
    expect(block(wrapped, 'ex').reason).toBe('source_empty');
    const kept = await run(clean([{ id: 'ex', source: { from: 'examples' }, keep_empty: true }]));
    expect(lines(kept)).toEqual(['system:']);
    expect(block(kept, 'ex').reason).toBeUndefined();
  });
});

describe('§6.4 name substitution scope', () => {
  test('tokens: {{char}}/{{user}} any ASCII case, no inner spaces; <BOT> <CHAR> <USER> case-sensitive; others literal', () => {
    expect(substituteNames('{{char}} {{CHAR}} {{User}} {{ char }} <BOT> <CHAR> <USER> <bot> {{original}} {{charx}}', 'M', 'I')).toBe('M M I {{ char }} M M I <bot> {{original}} {{charx}}');
    expect(substituteNames('{{user}}', 'M', '$&$1')).toBe('$&$1');
  });

  test('card, persona and lore text are substituted; author note, memory, channels and option text are not', async () => {
    const l = clean(
      [
        { id: 'd', source: { from: 'card.description' } },
        { id: 'p', source: { from: 'persona.description' } },
        { id: 'lb', source: { from: 'lore', anchor: 'before_character' } },
        { id: 'an', source: { from: 'author_note' } },
        { id: 'm', source: { from: 'memory' } },
        { id: 'ch', source: { from: 'channel', name: 'summary' } },
        { id: 'o', content: "{{ choice_text('c') }}" },
      ],
      { options: [{ id: 'c', type: 'choice', label: 'C', choices: [{ value: 'a', label: 'A', text: 'opt {{user}}' }] }] },
    );
    const r = await run(l, {
      card: { name: 'Mara', description: '{{char}} desc' },
      persona: { name: 'Ilya', description: '<USER> persona' },
      lore: { anchors: { before_character: [{ content: 'lore {{user}}' }, { content: 'second <CHAR>' }] } },
      author_note: 'note {{char}}',
      memory: 'mem {{user}}',
      channels: { summary: 'sum {{char}}' },
    });
    expect(lines(r)).toEqual(['system:Mara desc', 'system:Ilya persona', 'system:lore Ilya\nsecond Mara', 'system:note {{char}}', 'system:mem {{user}}', 'system:sum {{char}}', 'system:opt {{user}}']);
  });

  test('card and persona roots carry substituted text; char, user, gen and time roots', async () => {
    const l = clean([{ id: 'r', content: '{{ card.scenario }}|{{ persona.description }}|{{ char }}|{{ user }}|{{ gen.type }}|{{ gen.speaker }}|{{ time.date }} {{ time.time }} {{ time.weekday }} {{ time.zone }}' }]);
    const r = await run(l, {
      card: { name: 'Mara', scenario: '{{user}} arrives' },
      persona: { name: 'Ilya', description: '{{char}} knows me' },
      clock: { instant: '2026-01-04T23:30:00Z', zone: 'Asia/Tokyo' },
    });
    expect(lines(r)).toEqual(['system:Ilya arrives|Mara knows me|Mara|Ilya|normal|Mara|2026-01-05 08:30 Monday Asia/Tokyo']);
  });
});

// ---------------------------------------------------------------------------------------------------- §6.3

describe('§6.3 lore anchors and channels', () => {
  test('an anchor the preset does not place falls back to after_character (lore.unbound_anchor)', async () => {
    const l = clean([
      { id: 'before', source: { from: 'lore', anchor: 'before_character' } },
      { id: 'after', source: { from: 'lore', anchor: 'after_character' } },
    ]);
    const r = await run(l, { lore: { anchors: { after_character: [{ content: 'A' }], prompt_top: [{ content: 'T' }] } } });
    expect(lines(r)).toEqual(['system:A\nT']);
    expect(r.diagnostics).toEqual([expect.objectContaining({ code: 'lore.unbound_anchor', level: 'warning', data: { anchor: 'prompt_top', fallback: 'after_character', entries: 1 } })]);
  });

  test('then to before_character, then the entries are dropped', async () => {
    const onlyBefore = clean([{ id: 'before', source: { from: 'lore', anchor: 'before_character' } }]);
    const r = await run(onlyBefore, { lore: { joiner: ' + ', anchors: { before_character: [{ content: 'B' }], prompt_top: [{ content: 'T' }] } } });
    expect(lines(r)).toEqual(['system:B + T']);
    expect(r.diagnostics[0]).toMatchObject({ code: 'lore.unbound_anchor', data: { anchor: 'prompt_top', fallback: 'before_character' } });
    const none = clean([{ id: 'x', content: 'X' }]);
    const r2 = await run(none, { lore: { anchors: { before_scenario: [{ content: 'gone' }] } } });
    expect(lines(r2)).toEqual(['system:X']);
    expect(r2.diagnostics[0]).toMatchObject({ code: 'lore.unbound_anchor', data: { anchor: 'before_scenario', fallback: null } });
  });

  test('a named outlet the preset places is not unbound; an anchor with no entries is never reported', async () => {
    const l = clean([{ id: 'n', source: { from: 'lore', anchor: 'named', outlet: 'side' } }]);
    const r = await run(l, { lore: { named: { side: [{ content: 'S' }] }, anchors: { prompt_top: [] } } });
    expect(lines(r)).toEqual(['system:S']);
    expect(r.diagnostics).toEqual([]);
  });

  test('an unknown channel is empty text with source.unknown_channel (info)', async () => {
    const l = clean([{ id: 'w', source: { from: 'channel', name: 'world_events' }, content: 'Events: {{ source }}' }]);
    const r = await run(l, { channels: { summary: 'x' } });
    expect(r.messages).toEqual([]);
    expect(block(r, 'w').reason).toBe('source_empty');
    expect(r.diagnostics).toEqual([expect.objectContaining({ code: 'source.unknown_channel', level: 'info', id: 'w', path: '/blocks/0/source/name' })]);
  });
});

// ---------------------------------------------------------------------------------------------------- §6.3 rev 01fa16b

// MORS Preset 0.1 §6.3 as revised in MORS 01fa16b. Readings where the text is silent (feedback/lore-0.1-notes.md §E):
// P63-2 (Author's Note parts joined by "\n", empty parts left out), P63-4 (§6.3 rev 4 says it: an explicit lore block naming an Author's
// Note slot takes it), P63-5 (author_note null / absent = left out; FORMAT documents null since ff1831c), P63-6 (no diagnostic for dropped Author's Note
// slot entries), P63-7 ("\n\n" before the append text), P63-8 (a whitespace-only field counts as empty).
describe('§6.3 named outlets, append slots, Author\'s Note slots', () => {
  const unbound = (r: AssemblyResult) => r.diagnostics.filter((d) => d.code === 'lore.unbound_anchor').map((d) => d.data);

  test('a named outlet that is not placed is dropped, never moved, whether or not a character anchor is placed', async () => {
    const after = clean([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }]);
    const r = await run(after, { lore: { anchors: { after_character: [{ content: 'A' }] }, named: { side: [{ content: 'S' }], empty: [] } } });
    expect(lines(r)).toEqual(['system:A']);
    expect(r.diagnostics).toEqual([expect.objectContaining({ code: 'lore.unbound_anchor', level: 'warning', data: { anchor: 'named', outlet: 'side', fallback: null, entries: 1 } })]);
    const none = clean([{ id: 'x', content: 'X' }]);
    const r2 = await run(none, { lore: { named: { side: [{ content: 'S1' }, { content: 'S2' }] } } });
    expect(lines(r2)).toEqual(['system:X']);
    expect(unbound(r2)).toEqual([{ anchor: 'named', outlet: 'side', fallback: null, entries: 2 }]);
    expect(r2.diagnostics[0]!.message).toContain('never moved');
  });

  test('personality_append: field, "\\n\\n", the slot text joined by the joiner; an empty or blank field is replaced', async () => {
    const l = clean([
      { id: 'p', source: { from: 'card.personality' } },
      { id: 'r', content: '[{{ card.personality }}]' },
    ]);
    const appends = { personality_append: [{ content: 'P1' }, { content: 'P2' }] };
    const cases: Array<[string, string]> = [
      ['Kind.', 'Kind.\n\nP1\nP2'],
      ['', 'P1\nP2'],
      ['  ', 'P1\nP2'], // P63-8
      ['Kind.\n', 'Kind.\n\n\nP1\nP2'], // P63-7: literal "\n\n", the field not trimmed
    ];
    for (const [field, want] of cases) {
      const r = await run(l, { card: { name: 'Mara', personality: field }, lore: { anchors: appends } });
      expect(r.messages.map((m) => m.content)).toEqual([want.trim(), `[${want}]`]);
    }
    const j = await run(l, { card: { name: 'Mara', personality: 'Kind.' }, lore: { joiner: ' | ', anchors: appends } });
    expect(lines(j)[0]).toBe('system:Kind.\n\nP1 | P2');
    // A slot whose text is empty after trimming appends nothing (no blank line), as empty Author's Note parts (P63-2).
    const blank = await run(l, { card: { name: 'Mara', personality: 'Kind.' }, lore: { anchors: { personality_append: [{ content: '' }, { content: ' ' }] } } });
    expect(blank.messages.map((m) => m.content)).toEqual(['Kind.', '[Kind.]']);
  });

  test('scenario_append over an empty field: the card.scenario block is not source_empty and a when on card.scenario runs', async () => {
    const l = clean([
      { id: 's', source: { from: 'card.scenario' }, content: 'Scene: {{ source }}' },
      { id: 'w', when: "card.scenario != ''", content: 'has scene' },
    ]);
    const bare = await run(l, { card: { name: 'Mara', scenario: '' } });
    expect(lines(bare)).toEqual([]);
    expect(block(bare, 's').reason).toBe('source_empty');
    expect(block(bare, 'w').reason).toBe('when_false');
    const r = await run(l, { card: { name: 'Mara', scenario: '' }, lore: { anchors: { scenario_append: [{ content: 'A storm.' }] } } });
    expect(lines(r)).toEqual(['system:Scene: A storm.', 'system:has scene']);
  });

  test('append entries get name substitution and prompt transforms once; the field gets its own substitution', async () => {
    const l = clean([{ id: 'p', source: { from: 'card.personality' } }]);
    const r = await run(l, {
      card: { name: 'Mara', personality: '{{char}} is calm.' },
      lore: { anchors: { personality_append: [{ id: 'e1', content: '{{user}} owes {{char}}.' }, { id: 'e2', content: 'swap' }] } },
      hooks: {
        applyPromptTransforms: (targets) => targets.map((t) => (t.kind === 'lore' && t.text === 'swap' ? '<BOT> stays literal.' : t.text)),
      },
    });
    expect(lines(r)).toEqual(['system:Mara is calm.\n\nIlya owes Mara.\n<BOT> stays literal.']);
  });

  test('append and Author\'s Note slots never fall back and are never reported as unbound', async () => {
    const l = clean([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }]);
    const r = await run(l, {
      author_note: 'N',
      lore: {
        anchors: {
          after_character: [{ content: 'A' }],
          personality_append: [{ content: 'P' }],
          scenario_append: [{ content: 'S' }],
          author_note_top: [{ content: 'T' }],
          author_note_bottom: [{ content: 'B' }],
        },
      },
    });
    expect(lines(r)).toEqual(['system:A']);
    expect(r.diagnostics).toEqual([]);
  });

  test('Author\'s Note slots ride the author_note source: top, note, bottom joined by "\\n" (P63-2); the note is not substituted', async () => {
    const l = clean([{ id: 'an', source: { from: 'author_note' }, content: 'Note: {{ source }}' }]);
    const r = await run(l, {
      author_note: 'Say {{char}}.',
      lore: { anchors: { author_note_top: [{ content: 'Top {{user}}' }, { content: 'Top 2' }], author_note_bottom: [{ content: 'Bottom {{char}}' }] } },
    });
    expect(lines(r)).toEqual(['system:Note: Top Ilya\nTop 2\nSay {{char}}.\nBottom Mara']);
    expect(r.diagnostics).toEqual([]);
  });

  test('note left out (null or absent): entries dropped, source_empty, no diagnostic; "" keeps the entries (P63-5, P63-6)', async () => {
    const l = clean([{ id: 'an', source: { from: 'author_note' } }]);
    const anchors = { author_note_top: [{ content: 'T' }], author_note_bottom: [{ content: 'B' }] };
    for (const input of [{ author_note: null }, {}]) {
      const r = await run(l, { ...input, lore: { anchors } });
      expect(lines(r)).toEqual([]);
      expect(block(r, 'an').reason).toBe('source_empty');
      expect(r.diagnostics).toEqual([]);
    }
    const empty = await run(l, { author_note: '', lore: { anchors } });
    expect(lines(empty)).toEqual(['system:T\nB']);
    const blank = await run(l, { author_note: ' \n ', lore: { anchors } });
    expect(lines(blank)).toEqual(['system:T\nB']);
  });

  test('an explicit lore block naming an Author\'s Note slot takes its entries (P63-4, §6.3 rev 4), only while the note is in', async () => {
    const l = clean([
      { id: 'top', source: { from: 'lore', anchor: 'author_note_top' }, content: 'Top: {{ source }}' },
      { id: 'an', source: { from: 'author_note' } },
    ]);
    const anchors = { author_note_top: [{ content: 'T' }], author_note_bottom: [{ content: 'B' }] };
    const r = await run(l, { author_note: 'N', lore: { anchors } });
    expect(lines(r)).toEqual(['system:Top: T', 'system:N\nB']);
    expect(r.diagnostics).toEqual([]);
    const off = await run(l, { author_note: null, lore: { anchors } });
    expect(lines(off)).toEqual([]);
    expect([block(off, 'top').reason, block(off, 'an').reason]).toEqual(['source_empty', 'source_empty']);
    expect(off.diagnostics).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------- §8.2

describe('§8.2 generation types', () => {
  const l = clean([
    { id: 'count', content: 'count={{ history.count }} type={{ gen.type }}' },
    H,
    { id: 'nudge', on: ['continue'], content: 'Continue.' },
    { id: 'imp', on: ['impersonate'], content: 'Write as {{ user }}.' },
  ]);

  test('regenerate and swipe leave out the last assistant message', async () => {
    for (const type of ['regenerate', 'swipe'] as const) {
      const r = await run(l, { history: HIST, gen: { type } });
      expect(lines(r)).toEqual([`system:count=3 type=${type}`, 'user:u1', 'assistant:a1', 'user:u2']);
      expect(r.extensions['rp-core'].target).toEqual({ id: 'd', index: 3 });
    }
  });

  test('a target in the middle leaves out it and everything after it', async () => {
    const r = await run(l, { history: HIST, gen: { type: 'swipe', target: 'b' } });
    expect(lines(r)).toEqual(['system:count=1 type=swipe', 'user:u1']);
  });

  test('continue: the target is left out of history and its text is appended as a trailing assistant message', async () => {
    const r = await run(l, { history: HIST, gen: { type: 'continue' } });
    expect(lines(r)).toEqual(['system:count=3 type=continue', 'user:u1', 'assistant:a1', 'user:u2', 'system:Continue.', 'assistant:a2']);
    expect(r.extensions['rp-core'].origins.at(-1)).toEqual({ from: 'continue', message: 'd' });
  });

  test('regenerate with a user message last replaces nothing', async () => {
    const r = await run(l, { history: HIST.slice(0, 3), gen: { type: 'regenerate' } });
    expect(lines(r)[0]).toBe('system:count=3 type=regenerate');
    expect(r.extensions['rp-core'].target).toBeUndefined();
  });

  test('impersonate and quiet select blocks with on', async () => {
    expect(lines(await run(l, { gen: { type: 'impersonate' } }))).toEqual(['system:count=0 type=impersonate', 'system:Write as Ilya.']);
    expect(lines(await run(l, { gen: { type: 'quiet' } }))).toEqual(['system:count=0 type=quiet']);
  });

  test('an unknown target is an input error', async () => {
    await expect(run(l, { history: HIST, gen: { type: 'swipe', target: 'nope' } })).rejects.toThrow('not a message');
  });

  test('a trailing prefill stays in the list for a model without prefill', async () => {
    const p = clean([{ id: 'pre', role: 'assistant', content: 'So' }]);
    expect(lines(await run(p, { model: { prefill: false } }))).toEqual(['assistant:So']);
  });
});

// ---------------------------------------------------------------------------------------------------- §8.3

describe('§8.3 budget', () => {
  // codepoints/4 rounded up per message: "u1" = 1 token, "xxxxxxxx" = 2.
  const l = clean(
    [
      { id: 'sys', content: 'xxxxxxxx' },
      { id: 'ex', source: { from: 'examples', separator: 'SEP' } },
      H,
      { id: 'd1', content: 'D1', placement: { position: 'depth', depth: 1 } },
    ],
    { budget: { history: { keep_min_messages: 1 } } },
  );
  const card = { name: 'Mara', examples: [[{ role: 'user' as const, content: 'e1' }], [{ role: 'user' as const, content: 'e2' }]] };

  test('the oldest history goes first (never below keep_min_messages), then example dialogues last first; depth keeps counting from the end', async () => {
    const full = await run(l, { history: HIST, card });
    expect(full.messages.length).toBe(10);
    const r = await run(l, { history: HIST, card, budget: { limit_tokens: 7, count: countCodepointsQuarter } });
    expect(lines(r)).toEqual(['system:xxxxxxxx', 'system:SEP', 'user:e1', 'system:D1', 'assistant:a2']);
    expect(r.extensions['rp-core'].removed).toEqual([
      { kind: 'history', index: 0, message: 'a' },
      { kind: 'history', index: 1, message: 'b' },
      { kind: 'history', index: 2, message: 'c' },
      { kind: 'examples', block: 'ex', dialogue: 1 },
    ]);
    expect(r.extensions['rp-core'].tokens).toBe(6);
    expect(r.diagnostics).toEqual([]);
  });

  test('still too long: budget.overflow, everything removable removed', async () => {
    const r = await run(l, { history: HIST, card, budget: { limit_tokens: 1, count: countCodepointsQuarter } });
    expect(lines(r)).toEqual(['system:xxxxxxxx', 'system:D1', 'assistant:a2']);
    expect(block(r, 'ex').reason).toBe('trimmed');
    expect(r.diagnostics).toEqual([expect.objectContaining({ code: 'budget.overflow', data: { tokens: 4, limit: 1 } })]);
  });

  test('N-8.3-2: a history block that lost all its messages is trimmed; one that never had any is not', async () => {
    const l0 = clean([{ id: 'sys', content: 'xxxxxxxx' }, H], { budget: { history: { keep_min_messages: 0 } } });
    const r = await run(l0, { history: HIST, budget: { limit_tokens: 2, count: countCodepointsQuarter } });
    expect(lines(r)).toEqual(['system:xxxxxxxx']);
    expect(block(r, 'history')).toMatchObject({ ran: true, reason: 'trimmed', messages: [] });
    expect(r.extensions['rp-core'].removed).toHaveLength(4);
    const kept = await run(l0, { history: HIST, budget: { limit_tokens: 3, count: countCodepointsQuarter } });
    expect(block(kept, 'history')).toMatchObject({ ran: true, messages: [1] });
    expect(block(kept, 'history').reason).toBeUndefined();
    const none = await run(l0, { history: [], budget: { limit_tokens: 1, count: countCodepointsQuarter } });
    expect(block(none, 'history').reason).toBeUndefined();
  });

  test('trim_order examples first', async () => {
    const l2 = clean([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { trim_order: ['examples', 'history'] } });
    const r = await run(l2, { history: HIST, card, budget: { limit_tokens: 4 } });
    expect(lines(r)).toEqual(['user:u1', 'assistant:a1', 'user:u2', 'assistant:a2']);
  });
});

// ---------------------------------------------------------------------------------------------------- §9.6

describe('state levels', () => {
  const l = clean(
    [
      { id: 'w', content: '{{#set chat.n = chat.n + 1}}{{ pick(["a", "b"], "k") }}' },
      { id: 'r', content: 'n={{ chat.n }}' },
    ],
    { variables: [{ name: 'n', scope: 'chat', type: 'number', default: 0 }], requires: { state: 'S2' } },
  );

  test('S2: the snapshot is read, writes are staged and visible later; picks staged', async () => {
    const r = await run(l, { snapshot: { chat: { n: 4 }, picks: {} } });
    expect(lines(r)).toEqual(['system:b', 'system:n=5']);
    expect(r.extensions['rp-core'].staged).toEqual({ chat: { n: 5 }, picks: { k: 'b' } });
    expect(r.diagnostics).toEqual([]);
  });

  test('a stored pick that is still an element is returned without a draw', async () => {
    const r = await run(l, { snapshot: { chat: {}, picks: { k: 'a' } } });
    expect(lines(r)[0]).toBe('system:a');
    expect(r.extensions['rp-core'].draws).toEqual([]);
  });

  test('S1 below the preset\'s S2: state.level once', async () => {
    const r = await run(l, { engine: { state_level: 'S1' } });
    expect(codes(r)).toEqual(['state.level']);
  });

  test('S0: chat reads give the declared defaults, writes and picks are ignored (state.unsupported)', async () => {
    const r = await run(l, { engine: { state_level: 'S0' }, snapshot: { chat: { n: 4 }, picks: { k: 'a' } } });
    expect(lines(r)).toEqual(['system:b', 'system:n=0']);
    expect(codes(r)).toEqual(['state.level', 'state.unsupported']);
    expect(r.extensions['rp-core'].staged).toEqual({ chat: {}, picks: {} });
  });

  test('bad seed and bad clock are input errors', async () => {
    await expect(run(l, { seed: 'x' })).rejects.toThrow('seed');
    await expect(run(l, { clock: { instant: 'yesterday', zone: 'UTC' } })).rejects.toThrow('instant');
    await expect(run(l, { clock: { instant: '2026-01-01T00:00:00Z', zone: 'Mars/Olympus' } })).rejects.toThrow('zone');
  });
});
