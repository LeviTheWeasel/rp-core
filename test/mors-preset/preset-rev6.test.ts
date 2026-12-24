// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Preset 0.1 revision 6 (MORS 08fc454, spec commit 5f52aa6): focused tests for the rows of the revision and for
// rp-core's readings of §8.3 (R6-1..R6-10). Every preset here is written for this test.
//
// - P5-4 (§6.2, §5.4): a card depth prompt is judged after name substitution, for the layout and for the run form
//   of `block.depth_without_history`: `""` gives no message and places nothing; whitespace is text.
// - P5-12 (FORMAT `removed`), as FORMAT has it since MORS c7b9747 (rp-core rev7): the history removals as one
//   `{kind: "history", from, to, count}` at the place of the first, and `{kind: "examples", index}`, in removal order;
//   `count` counts the history the host gave (a hidden message between `from` and `to` is not in it, reading R7-11);
//   `[]` without a limit.
// - FORMAT `options`: the whole object by JSON equality.
// - P5-9 (§14): `logic.type` at `/variables/<i>/default` (load) and `/captures/<i>/ops/<j>` (commit).
// - §4.4 toggle ids and §5.4 `placement_switch` keys: confirmed.
// - R6-1 (§10.2 / §7.8): a transform skipped by a find-tag limit evaluates no replace tag.
// - R6-2..R6-10 (§8.3): the budget readings, one describe each (see src/mors/preset/budget.ts). Since Preset rev 7
// (MORS c7b9747) R6-2..R6-6, R6-8 and R6-10 are the text, R6-7 is moot and R6-9 is superseded (P6-20); the describes
// say so, and the rev 7 rows are in preset-rev7.test.ts.

import { describe, expect, test } from 'bun:test';
import { assemble, type AssemblyInput, type AssemblyResult, type HistoryMessage } from '../../src/mors/preset/assemble.ts';
import { countCodepointsQuarter, countTokens } from '../../src/mors/preset/budget.ts';
import { compareCase, runCase, type CaseDocument } from '../../src/mors/preset/case.ts';
import type { MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import { loadPresetValue, type LoadedPreset } from '../../src/mors/preset/load.ts';
import { applyEffect } from '../../src/mors/preset/transforms.ts';

type Doc = Record<string, any>;

const base = (blocks: unknown[], extra: Doc = {}): Doc => ({ format: 'mors.preset', version: '0.1', id: 'test.rev6', name: 'Rev6', blocks, ...extra });

function load(blocks: unknown[], extra: Doc = {}): LoadedPreset {
  const r = loadPresetValue(base(blocks, extra));
  if (r.status !== 'loaded') throw new Error(`expected a loaded preset, got ${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

function run(loaded: LoadedPreset, input: Partial<AssemblyInput> = {}): Promise<AssemblyResult> {
  return assemble({ loaded, card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: [], model: { prefill: true }, gen: { type: 'normal' }, seed: '42', ...input });
}

/** The case limit with the conformance counter. */
const limit = (n: number | null): AssemblyInput['budget'] => ({ limit_tokens: n, count: countCodepointsQuarter });

const H = { id: 'history', source: { from: 'history' } };
const msg = (id: string, role: 'user' | 'assistant', content: string, kind?: string): HistoryMessage => ({ id, role, content, ...(kind ? { kind } : {}) });
/** Four one-token history messages. */
const HIST4 = [msg('h0', 'user', 'u0'), msg('h1', 'assistant', 'a1'), msg('h2', 'user', 'u2'), msg('h3', 'assistant', 'a3')];
const lines = (r: AssemblyResult): string[] => r.messages.map((m) => `${m.role}:${m.content}`);
const ext = (r: AssemblyResult) => r.extensions['rp-core'];
const depthDiags = (r: AssemblyResult): MorsDiagnostic[] => r.diagnostics.filter((d) => d.code === 'block.depth_without_history');
const block = (r: AssemblyResult, id: string) => ext(r).blocks.find((b) => b.id === id)!;
/** Two one-token dialogues. */
const EXAMPLES = [[{ role: 'user' as const, content: 'e0' }], [{ role: 'user' as const, content: 'e1' }]];

// ---------------------------------------------------------------------------------------------------- P5-4

describe('P5-4: the card depth prompt after name substitution (§6.2, §5.4 rev 6)', () => {
  test('prompt "" gives no message and places nothing: no run-form block.depth_without_history', async () => {
    const l = load([{ id: 'sys', content: 'S' }]);
    const r = await run(l, { card: { name: 'Mara', depth_prompt: { prompt: '', depth: 0 } } });
    expect(lines(r)).toEqual(['system:S']);
    expect(r.diagnostics).toEqual([]);
  });

  test('"{{char}}" with an empty card name is "" after substitution: no message, no report', async () => {
    const l = load([{ id: 'sys', content: 'S' }]);
    const r = await run(l, { card: { name: '', depth_prompt: { prompt: '{{char}}', depth: 0 } } });
    expect(lines(r)).toEqual(['system:S']);
    expect(depthDiags(r)).toEqual([]);
    // With a history block: no empty system message in the layout either.
    const h = load([{ id: 'sys', content: 'S' }, H]);
    const r2 = await run(h, { history: HIST4, card: { name: '', depth_prompt: { prompt: '<BOT>', depth: 1 } } });
    expect(lines(r2)).toEqual(['system:S', 'user:u0', 'assistant:a1', 'user:u2', 'assistant:a3']);
    expect(ext(r2).origins.some((o) => o.from === 'card.depth_prompt')).toBe(false);
  });

  test('whitespace left after substitution is text: placed, and reported without a history block', async () => {
    const l = load([{ id: 'sys', content: 'S' }]);
    const r = await run(l, { card: { name: '', depth_prompt: { prompt: '{{char}} ', depth: 0 } } });
    expect(lines(r)).toEqual(['system:S', 'system: ']);
    expect(depthDiags(r)).toHaveLength(1);
    // A non-empty name: the substituted text is the message.
    const named = await run(l, { card: { name: 'Mara', depth_prompt: { prompt: 'Be {{char}}.', depth: 0 } } });
    expect(lines(named)).toEqual(['system:S', 'system:Be Mara.']);
    expect(depthDiags(named)).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------------- P5-12

describe('P5-12 / R7-11: budget removals in the FORMAT shape (FORMAT `removed`, MORS c7b9747)', () => {
  const l = load([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { history: { keep_min_messages: 2 } } });

  test('the history as one range at the place of the first removal, examples by index in card.examples, in removal order', async () => {
    // 2 example units + 4 history messages = 6 tokens; limit 1 leaves 2 history messages (overflow).
    const r = await run(l, { history: HIST4, card: { name: 'Mara', examples: EXAMPLES }, budget: limit(1) });
    expect(ext(r).removed).toEqual([
      { kind: 'history', from: 'h0', to: 'h1', count: 2 },
      { kind: 'examples', index: 1 },
      { kind: 'examples', index: 0 },
    ]);
    // Examples first: the range comes after them, at its kind's turn.
    const exFirst = load([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { history: { keep_min_messages: 2 }, trim_order: ['examples', 'history'] } });
    const r2 = await run(exFirst, { history: HIST4, card: { name: 'Mara', examples: EXAMPLES }, budget: limit(1) });
    expect(ext(r2).removed).toEqual([
      { kind: 'examples', index: 1 },
      { kind: 'examples', index: 0 },
      { kind: 'history', from: 'h0', to: 'h1', count: 2 },
    ]);
  });

  test('one removed message: from and to are the same id, count 1', async () => {
    const r = await run(l, { history: HIST4, card: { name: 'Mara', examples: EXAMPLES }, budget: limit(5) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h0', count: 1 }]);
  });

  test('a host history message without an id leaves that end of the range without an id', async () => {
    const r = await run(l, { history: [{ role: 'user', content: 'u0' }, ...HIST4.slice(1)], budget: limit(2) });
    expect(ext(r).removed).toEqual([{ kind: 'history', to: 'h1', count: 2 }]);
  });

  test('R7-11: a message the host hides is not in the history, so count is less than the id span', async () => {
    // The host's chat is h0 h1 h2 h3 h4 with h1 hidden (§6.2 "A message the host excludes from the prompt (hidden) is
    // not laid out"): the assembler gets h0 h2 h3 h4. Two removals give from h0 to h2, count 2, over three ids.
    const hist = [msg('h0', 'user', 'u0'), msg('h2', 'user', 'u2'), msg('h3', 'assistant', 'a3'), msg('h4', 'user', 'u4')];
    const r = await run(l, { history: hist, budget: limit(2) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h2', count: 2 }]);
    expect(lines(r)).toEqual(['assistant:a3', 'user:u4']);
  });

  test('no limit, or nothing to remove: removed is [] (FORMAT)', async () => {
    expect(ext(await run(l, { history: HIST4, card: { name: 'Mara', examples: EXAMPLES } })).removed).toEqual([]);
    expect(ext(await run(l, { history: HIST4, card: { name: 'Mara', examples: EXAMPLES }, budget: limit(null) })).removed).toEqual([]);
    expect(ext(await run(l, { history: HIST4, card: { name: 'Mara', examples: EXAMPLES }, budget: limit(100) })).removed).toEqual([]);
  });

  test('a case lists the FORMAT items and passes; the per-message shape and an examples `block` are not produced', async () => {
    const doc = {
      format: 'mors.preset.case',
      version: '0.1',
      id: 'rev7-removed',
      preset: { inline: base([{ id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } }, { id: 'ex', source: { from: 'examples' } }, H]) },
      engine: { state_level: 'S2' },
      card: { name: 'Mara', examples: EXAMPLES },
      persona: { name: 'Ilya' },
      history: HIST4,
      model: { prefill: true },
      gen: { type: 'normal' },
      seed: '1',
      budget: { limit_tokens: 3, tokenizer: 'codepoints/4' },
    } as unknown as CaseDocument;
    const r = await runCase(doc);
    expect(r.errors).toEqual([]);
    const removed = [{ kind: 'history', from: 'h0', to: 'h1', count: 2 }, { kind: 'examples', index: 1 }];
    expect(compareCase({ removed }, r)).toEqual([]);
    // The rev 6 per-message shape no longer matches: three items against two, and no `id` member.
    const old = compareCase({ removed: [{ kind: 'history', id: 'h0' }, { kind: 'history', id: 'h1' }, removed[1]!] }, r).map((d) => d.path);
    expect(old[0]).toBe('/removed');
    expect(old).toContain('/removed/0/id');
    expect(compareCase({ removed: [{ ...removed[0]!, count: 3 }, removed[1]!] }, r).map((d) => d.path)).toEqual(['/removed/0/count']);
    expect(compareCase({ removed: [removed[0]!, { kind: 'examples', index: 1, block: 'ex' }] }, r).map((d) => d.path)).toEqual(['/removed/1/block']);
  });
});

// ---------------------------------------------------------------------------------------------------- options

describe('FORMAT `options`: the effective value of every option, block toggles included, as a whole', () => {
  const doc = {
    format: 'mors.preset.case',
    version: '0.1',
    id: 'rev6-options',
    preset: {
      inline: base(
        [
          { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
          { id: 'tone', content: 'T', toggle: { label: 'Tone', default: true } },
          H,
        ],
        { options: [{ id: 'mood', type: 'choice', label: 'Mood', choices: [{ value: 'calm', label: 'Calm' }, { value: 'grim', label: 'Grim' }], default: 'calm' }] },
      ),
    },
    options: { mood: 'grim' },
    card: { name: 'Mara' },
    persona: { name: 'Ilya' },
    history: [],
    model: { prefill: true },
    gen: { type: 'normal' },
    seed: '1',
  } as unknown as CaseDocument;

  test('the whole object passes; a missing option, an extra option or a different value is a difference at /options', async () => {
    const r = await runCase(doc);
    expect(r.errors).toEqual([]);
    expect(compareCase({ options: { mood: 'grim', tone: true } }, r)).toEqual([]);
    expect(compareCase({ options: { mood: 'grim' } }, r).map((d) => d.path)).toEqual(['/options']);
    expect(compareCase({ options: { mood: 'grim', tone: true, extra: 1 } }, r).map((d) => d.path)).toEqual(['/options']);
    expect(compareCase({ options: { mood: 'calm', tone: true } }, r).map((d) => d.path)).toEqual(['/options']);
  });
});

// ---------------------------------------------------------------------------------------------------- P5-9

describe('P5-9: the paths of the two non-expression logic.type sources (§14 rev 6)', () => {
  test('a variable default of the wrong type: a warning at /variables/<i>/default, at load', () => {
    const r = loadPresetValue(base([H], { variables: [{ name: 'ok', scope: 'chat', type: 'number', default: 1 }, { name: 'n', scope: 'chat', type: 'number', default: 'three' }] }));
    expect(r.status).toBe('loaded');
    expect(r.diagnostics.filter((d) => d.code === 'logic.type').map((d) => [d.level, d.id, d.path])).toEqual([['warning', 'n', '/variables/1/default']]);
  });

  test('a capture write of the wrong type: stored anyway, reported at /captures/<i>/ops/<j>, at commit', async () => {
    const doc = {
      format: 'mors.preset.case',
      version: '0.1',
      id: 'rev6-capture-type',
      preset: {
        inline: base([{ id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } }, H], {
          variables: [{ name: 'n', scope: 'chat', type: 'number', default: 0 }],
          captures: [
            { id: 'other', pattern: 'nothing here', ops: [{ op: 'unset', var: 'chat.n' }] },
            { id: 'word', pattern: '\\[W:([a-z]{1,9})\\]', ops: [{ op: 'set', var: 'chat.n', value: '7', as: 'number' }, { op: 'set', var: 'chat.n', value: '$1' }] },
          ],
        }),
      },
      card: { name: 'Mara' },
      persona: { name: 'Ilya' },
      history: [msg('u', 'user', 'go')],
      model: { prefill: true },
      gen: { type: 'normal' },
      seed: '1',
      reply: { text: 'Done [W:abc]', status: 'completed' },
    } as unknown as CaseDocument;
    const r = await runCase(doc);
    expect(r.errors).toEqual([]);
    expect(r.diagnostics.filter((d) => d.code === 'logic.type').map((d) => [d.level, d.id, d.path])).toEqual([['warning', 'word', '/captures/1/ops/1']]);
    expect(r.commit!.state_after).toMatchObject({ chat: { n: 'abc' } });
  });
});

// ---------------------------------------------------------------------------------------------------- §4.4, §5.4

describe('§4.4 toggle ids and §5.4 placement_switch keys (confirmed at rev 6)', () => {
  const invalid = (r: ReturnType<typeof loadPresetValue>, check: string) => r.diagnostics.filter((d) => d.code === 'preset.invalid' && d.data?.check === check).map((d) => [d.path, d.id]);

  test('a toggled block and its toggle option share the id; an option declared with the same id is a duplicate on the later item', () => {
    const alone = loadPresetValue(base([{ id: 'tone', content: 'T', toggle: { label: 'Tone', default: true } }, H]));
    expect(alone.status).toBe('loaded');
    expect(alone.diagnostics.filter((d) => d.code === 'preset.invalid')).toEqual([]);
    const dup = loadPresetValue(base([{ id: 'tone', content: 'T', toggle: { label: 'Tone', default: true } }, H], { options: [{ id: 'tone', type: 'toggle', label: 'Tone too' }] }));
    expect(invalid(dup, 'duplicate_id')).toEqual([['/blocks/0/id', 'tone']]);
  });

  const preset = (by: string, cases: Record<string, unknown>) =>
    base(
      [
        H,
        { id: 'moving', content: 'M', placement: { by, cases, default: { position: 'sequence' } } },
      ],
      {
        options: [
          { id: 'one', type: 'choice', label: 'One', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
          { id: 'many', type: 'choice', label: 'Many', max: 2, choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
        ],
      },
    );

  test('keys that are not values of a single choice: one placement_switch each at /blocks/<i>/placement/cases/<value>', () => {
    const r = loadPresetValue(preset('one', { a: { position: 'depth', depth: 0 }, zz: { position: 'sequence' }, yy: { position: 'sequence' } }));
    expect(invalid(r, 'placement_switch')).toEqual([
      ['/blocks/1/placement/cases/zz', 'moving'],
      ['/blocks/1/placement/cases/yy', 'moving'],
    ]);
  });

  test('a by that is not a single choice: one placement_switch at /blocks/<i>/placement/by, keys not checked', () => {
    const r = loadPresetValue(preset('many', { a: { position: 'sequence' }, zz: { position: 'sequence' } }));
    expect(invalid(r, 'placement_switch')).toEqual([['/blocks/1/placement/by', 'moving']]);
  });
});

// ---------------------------------------------------------------------------------------------------- R6-1

describe('R6-1 (text since §10.2 rev 7): a transform skipped by a find-tag limit evaluates none of its replace tags (§7.8 over §10.2)', () => {
  test('one logic.limit, at the find; the replace tag (also over 1 MiB) is never evaluated', async () => {
    const l = load([H], {
      variables: [{ name: 'word', scope: 'chat', type: 'list', default: [] }],
      transforms: [{ id: 'big', find: '{{ chat.word }}', replace: '{{ chat.word }}', inputs: ['assistant'], effects: ['display'] }],
    });
    const word = Array.from({ length: 300_000 }, () => 'ab');
    const r = await applyEffect('display', 'hello', { loaded: l, options: {}, char: 'Mara', user: 'Ilya', state: { chat: { word } } });
    expect(r.texts).toEqual(['hello']);
    expect(r.diagnostics.map((d) => [d.code, d.path, d.data])).toEqual([['logic.limit', '/transforms/0/find', { limit: 'size' }]]);
  });
});

// ---------------------------------------------------------------------------------------------------- §8.3

describe('R6-2 (text since §8.3 rev 7): the counter is ⌈code points ÷ 4⌉ per message content, summed; roles cost nothing', () => {
  test('code points, not UTF-16 units; no normalisation; rounded up', () => {
    expect(countCodepointsQuarter('')).toBe(0);
    expect(countCodepointsQuarter('abcd')).toBe(1);
    expect(countCodepointsQuarter('abcde')).toBe(2);
    expect(countCodepointsQuarter('\u{1F30A}'.repeat(4))).toBe(1); // 4 code points, 8 UTF-16 units
    expect(countCodepointsQuarter('éé')).toBe(1); // 4 code points as written; NFC would make 2
  });

  test('the list is the sum of its messages, whatever their roles', async () => {
    expect(countTokens([{ content: 'abcde' }, { content: 'abc' }], countCodepointsQuarter)).toBe(3);
    const l = load([{ id: 'sys', content: 'abcde' }, H]);
    const r = await run(l, { history: [msg('u', 'user', 'abc'), msg('a', 'assistant', 'abcdefghi')], budget: limit(100) });
    expect(ext(r).tokens).toBe(2 + 1 + 3);
  });
});

describe('R6-3 (text since §8.3 rev 7, P6-9): the limit is the host limit_tokens only', () => {
  const l = load([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { reply_tokens: 1, context_tokens: 1 } });
  const card = { name: 'Mara', examples: EXAMPLES };

  test('reply_tokens, context_tokens and model.context are neither applied nor subtracted', async () => {
    const r = await run(l, { history: HIST4, card, model: { prefill: true, context: 1 }, budget: limit(6) });
    expect(ext(r).removed).toEqual([]);
    expect(r.messages).toHaveLength(6);
    expect(r.diagnostics).toEqual([]);
  });

  test('no limit, no trimming: no budget input, or limit_tokens null', async () => {
    for (const budget of [undefined, limit(null)]) {
      const r = await run(l, { history: HIST4, card, model: { prefill: true, context: 1 }, ...(budget ? { budget } : {}) });
      expect(r.messages).toHaveLength(6);
      expect(ext(r).removed).toEqual([]);
      expect(r.diagnostics).toEqual([]);
    }
  });
});

describe('R6-4 (text since §8.3 rev 7): "exceeds" is strictly greater, and trimming stops as soon as the list fits', () => {
  const l = load([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { history: { keep_min_messages: 0 } } });
  const card = { name: 'Mara', examples: EXAMPLES };

  test('a list exactly at the limit is kept; one token less removes one message only', async () => {
    const at = await run(l, { history: HIST4, card, budget: limit(6) });
    expect(ext(at).removed).toEqual([]);
    const under = await run(l, { history: HIST4, card, budget: limit(5) });
    expect(ext(under).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h0', count: 1 }]);
    expect(ext(under).tokens).toBe(5);
  });
});

describe('R6-5 (text since §8.3 rev 7; the overflow is reading R7-8): a kind left out of trim_order is never trimmed', () => {
  const card = { name: 'Mara', examples: EXAMPLES };

  test('["history"] never removes examples; [] removes nothing and overflows', async () => {
    const h = load([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { history: { keep_min_messages: 0 }, trim_order: ['history'] } });
    const r = await run(h, { history: HIST4, card, budget: limit(1) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h3', count: 4 }]);
    expect(lines(r)).toEqual(['user:e0', 'user:e1']);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['budget.overflow']);
    const none = load([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { trim_order: [] } });
    const r2 = await run(none, { history: HIST4, card, budget: limit(1) });
    expect(ext(r2).removed).toEqual([]);
    expect(r2.messages).toHaveLength(6);
    expect(r2.diagnostics.map((d) => d.code)).toEqual(['budget.overflow']);
  });
});

describe('R6-6 (text since §8.3 rev 7): keep_min_messages counts the running history block\'s chat messages only', () => {
  test('depth insertions standing in the history do not count', async () => {
    const l = load([H, { id: 'd', content: 'D', placement: { position: 'depth', depth: 1 } }], { budget: { history: { keep_min_messages: 2 } } });
    const r = await run(l, { history: HIST4, budget: limit(1) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h1', count: 2 }]);
    expect(lines(r)).toEqual(['user:u2', 'system:D', 'assistant:a3']);
  });

  test('the generation target is not a history message (regenerate)', async () => {
    const l = load([H], { budget: { history: { keep_min_messages: 2 } } });
    const r = await run(l, { history: HIST4, gen: { type: 'regenerate' }, budget: limit(0) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h0', count: 1 }]);
    expect(lines(r)).toEqual(['assistant:a1', 'user:u2']);
  });

  test('a greeting is an ordinary history message: counted, and removed when oldest', async () => {
    const l = load([H], { budget: { history: { keep_min_messages: 1 } } });
    const hist = [msg('g', 'assistant', 'hi', 'greeting'), ...HIST4.slice(2)];
    const r = await run(l, { history: hist, budget: limit(1) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'g', to: 'h2', count: 2 }]);
  });
});

describe('R6-6 corners and the §8.3 notes P6-8, P6-12, P6-16', () => {
  test('a system history message is an ordinary history message: counted, and removed when oldest (R6-6)', async () => {
    const l = load([H], { budget: { history: { keep_min_messages: 1 } } });
    const hist: HistoryMessage[] = [{ id: 's', role: 'system', content: 's0' }, ...HIST4.slice(2)];
    const r = await run(l, { history: hist, budget: limit(1) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 's', to: 'h2', count: 2 }]);
    expect(lines(r)).toEqual(['assistant:a3']);
  });

  test('P6-8: a history message that costs 0 is still removed and listed', async () => {
    const l = load([H], { budget: { history: { keep_min_messages: 1 } } });
    const hist = [msg('h0', 'user', ''), ...HIST4.slice(1, 3)];
    // 0 + 1 + 1 = 2 over a limit of 1: h0 goes (still 2), then h1.
    const r = await run(l, { history: hist, budget: limit(1) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h1', count: 2 }]);
    expect(lines(r)).toEqual(['user:u2']);
  });

  test('P6-12: a history message a prompt transform empties is laid out empty, counts toward keep_min_messages and is removable', async () => {
    const blank = { id: 'blank', find: 'u0', replace: '', inputs: ['user'], effects: ['prompt'] };
    const l = load([H], { budget: { history: { keep_min_messages: 3 } }, transforms: [blank] });
    expect(lines(await run(l, { history: HIST4 }))).toEqual(['user:', 'assistant:a1', 'user:u2', 'assistant:a3']);
    // 0 + 1 + 1 + 1 = 3 over a limit of 2: h0 is removed (cost 0), then the minimum of 3 stops the budget.
    const r = await run(l, { history: HIST4, budget: limit(2) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h0', count: 1 }]);
    expect(lines(r)).toEqual(['assistant:a1', 'user:u2', 'assistant:a3']);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['budget.overflow']);
  });

  test('P6-16: an examples block placed at depth loses dialogues like one in the sequence', async () => {
    const l = load([H, { id: 'ex', source: { from: 'examples' }, placement: { position: 'depth', depth: 1 } }], { budget: { trim_order: ['examples'] } });
    const card = { name: 'Mara', examples: EXAMPLES };
    const all = await run(l, { history: HIST4, card });
    expect(lines(all)).toContain('user:e1');
    const r = await run(l, { history: HIST4, card, budget: limit(5) });
    expect(ext(r).removed).toEqual([{ kind: 'examples', index: 1 }]);
    expect(lines(r)).not.toContain('user:e1');
    expect(lines(r)).toContain('user:e0');
  });
});

describe('§8.3 example units (Preset rev 7/8, P6-13; R6-7 moot): a dialogue of the one examples block; wrappers and one-message blocks are not trimmed', () => {
  const card = { name: 'Mara', examples: EXAMPLES };

  test('the last dialogue goes first; an item names the dialogue by its index in card.examples alone', async () => {
    const l = load([{ id: 'sys', content: 'abcd' }, { id: 'ex', source: { from: 'examples', separator: '[Ex]' } }], { budget: { trim_order: ['examples'] } });
    // sys 1 + two units of (separator 2 + dialogue 1) = 7; limit 4 removes dialogue 1, then dialogue 0.
    const r = await run(l, { card, budget: limit(4) });
    expect(ext(r).removed).toEqual([{ kind: 'examples', index: 1 }]);
    expect(lines(r)).toEqual(['system:abcd', 'system:[Ex]', 'user:e0']);
    const r2 = await run(l, { card, budget: limit(1) });
    expect(ext(r2).removed).toEqual([
      { kind: 'examples', index: 1 },
      { kind: 'examples', index: 0 },
    ]);
    expect(lines(r2)).toEqual(['system:abcd']);
    expect(block(r2, 'ex').reason).toBe('trimmed');
  });

  test('a wrapper over examples and an overridden examples block are one message each: nothing to remove', async () => {
    const wrap = load([{ id: 'ex', source: { from: 'examples' }, content: 'X: {{ source }}' }], { budget: { trim_order: ['examples'] } });
    const r = await run(wrap, { card, budget: limit(0) });
    expect(ext(r).removed).toEqual([]);
    expect(lines(r)).toEqual(['system:X: e0\ne1']);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['budget.overflow']);
    expect(block(r, 'ex').reason).toBeUndefined();
    const over = load([{ id: 'ex', source: { from: 'examples' }, override: 'card.system_prompt' }], { budget: { trim_order: ['examples'] } });
    const r2 = await run(over, { card: { ...card, system_prompt: 'Own rules.' }, budget: limit(0) });
    expect(ext(r2).removed).toEqual([]);
    expect(lines(r2)).toEqual(['system:Own rules.']);
    expect(block(r2, 'ex').reason).toBe('override_applied');
  });

  test('a keep_empty examples block with no dialogues keeps its empty message (cost 0) and is not trimmed', async () => {
    const l = load([{ id: 'sys', content: 'abcdefgh' }, { id: 'ex', source: { from: 'examples' }, keep_empty: true }], { budget: { trim_order: ['examples'] } });
    const r = await run(l, { budget: limit(1) });
    expect(lines(r)).toEqual(['system:abcdefgh', 'system:']);
    expect(ext(r).removed).toEqual([]);
    expect(block(r, 'ex').reason).toBeUndefined();
  });
});

describe('R6-8 (text since §8.3 / §5.4 rev 7): laid out again from scratch after each removal; ties at the top of the history left', () => {
  test('clamped and unclamped insertions at the top: deepest first, then order, then kind', async () => {
    const l = load([H, { id: 'far', content: 'F', placement: { position: 'depth', depth: 3 } }], { budget: { history: { keep_min_messages: 1 } } });
    const input: Partial<AssemblyInput> = {
      history: HIST4,
      card: { name: 'Mara', depth_prompt: { prompt: 'C', depth: 1, order: 100 } },
      lore: { at_depth: [{ depth: 1, order: 50, content: 'L' }] },
    };
    const full = await run(l, input);
    expect(lines(full)).toEqual(['user:u0', 'system:F', 'assistant:a1', 'user:u2', 'system:L', 'system:C', 'assistant:a3']);
    // 7 tokens, limit 4: h0, h1, h2 go; with one message left far (depth 3) is clamped to the top and the two depth-1
    // insertions meet it there: far first (deepest), then lore (order 50) before the card prompt (order 100).
    const r = await run(l, { ...input, budget: limit(4) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'h0', to: 'h2', count: 3 }]);
    expect(lines(r)).toEqual(['system:F', 'system:L', 'system:C', 'assistant:a3']);
  });
});

describe('R6-9 superseded by §8.2 rev 7/8 (P6-20): the continue partial is counted and never removed, at its rendered cost', () => {
  const l = load([{ id: 'history', source: { from: 'history', names: 'always' } }], { budget: { history: { keep_min_messages: 0 } } });
  const hist = [msg('u0', 'user', 'a'), msg('a1', 'assistant', 'b'), msg('u2', 'user', 'c'), msg('a3', 'assistant', 'abcdefgh')];

  test('counted as the history renders it: "Mara: abcdefgh" costs 4, so the whole history goes (the rows are in preset-rev7.test.ts)', async () => {
    // Laid-out history: "Ilya: a" (2), "Mara: b" (2), "Ilya: c" (2); the partial "Mara: abcdefgh" (14 code points) 4.
    const r = await run(l, { history: hist, gen: { type: 'continue' }, budget: limit(5) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'u0', to: 'u2', count: 3 }]);
    expect(lines(r)).toEqual(['assistant:Mara: abcdefgh']);
    expect(ext(r).tokens).toBe(4);
  });

  test('never removed: still last after everything else is gone, with budget.overflow', async () => {
    const r = await run(l, { history: hist, gen: { type: 'continue' }, budget: limit(1) });
    expect(lines(r)).toEqual(['assistant:Mara: abcdefgh']);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['budget.overflow']);
  });
});

describe('R6-10 (text since §8.3 / §14 rev 7): budget.overflow is a warning with no id and no path; the trimmed list is emitted', () => {
  test('shape and list', async () => {
    const l = load([{ id: 'sys', content: 'abcdefgh' }, { id: 'ex', source: { from: 'examples' } }, H]);
    const r = await run(l, { history: HIST4, card: { name: 'Mara', examples: EXAMPLES }, budget: limit(3) });
    expect(r.diagnostics).toEqual([{ code: 'budget.overflow', level: 'warning', message: expect.any(String), data: { tokens: 4, limit: 3 } }]);
    expect(lines(r)).toEqual(['system:abcdefgh', 'user:u2', 'assistant:a3']);
    expect(ext(r).removed).toEqual([
      { kind: 'history', from: 'h0', to: 'h1', count: 2 },
      { kind: 'examples', index: 1 },
      { kind: 'examples', index: 0 },
    ]);
    expect(block(r, 'ex').reason).toBe('trimmed');
    expect(block(r, 'history').reason).toBeUndefined();
  });
});
