// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Preset 0.1 revision 7/8 (vendored at MORS c7b9747): focused tests for the rows of the round-4 answers and for
// rp-core's readings of them (R7-3..R7-8). Every preset here is written for this test.
//
// - P6-13 (§5, new rule): each source is placed by at most one block; the later block with the same source is
//   `preset.invalid` (`history_blocks` for history, `duplicate_source` otherwise) at `/blocks/<i>/source` and skipped
//   (`invalid`). Readings R7-3 (an earlier block that is invalid for another reason still owns its source) and R7-4 (the
//   skipped block's toggle stays an option); channel names compared by code points as written.
// - P6-25 (§12): a file the schema refuses still gets `reserved_name`, and no other static check. Reading R7-5: a
//   document that is not a `mors.preset` stays schema-only.
// - P6-36 (§9.2): of two declarations of a variable the first counts; the later is `duplicate_variable` at
//   `/variables/<i>/name`, and its default is not checked (no `logic.type`).
// - P6-20 (§8.2): a continue's partial text is its stored text as the history would render it (prompt transforms at
//   distance 0, then the `names` prefix) and costs that. Readings R7-6 (which `names`) and R7-7 (which state its
//   transforms read).
// - P6-9 (§8.3): only the host's limit applies; without one nothing is removed.
// - A1 (§8.3): reading R7-8, `budget.overflow` once no unit of a kind in `trim_order` is left.

import { describe, expect, test } from 'bun:test';
import { assemble, type AssemblyInput, type AssemblyResult, type HistoryMessage, type PromptTransformTarget } from '../../src/mors/preset/assemble.ts';
import { countCodepointsQuarter } from '../../src/mors/preset/budget.ts';
import { runCase, type CaseDocument } from '../../src/mors/preset/case.ts';
import type { MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import { loadPresetValue, sourceKey, type LoadedPreset } from '../../src/mors/preset/load.ts';
import { createPromptTransforms } from '../../src/mors/preset/transforms.ts';
import type { Block } from '../../src/mors/preset/types.ts';

type Doc = Record<string, any>;

const base = (blocks: unknown[], extra: Doc = {}): Doc => ({ format: 'mors.preset', version: '0.1', id: 'test.rev7', name: 'Rev7', blocks, ...extra });

function load(blocks: unknown[], extra: Doc = {}): LoadedPreset {
  const r = loadPresetValue(base(blocks, extra));
  if (r.status !== 'loaded') throw new Error(`expected a loaded preset, got ${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

function run(loaded: LoadedPreset, input: Partial<AssemblyInput> = {}): Promise<AssemblyResult> {
  return assemble({ loaded, card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: [], model: { prefill: true }, gen: { type: 'normal' }, seed: '42', ...input });
}

const limit = (n: number | null): AssemblyInput['budget'] => ({ limit_tokens: n, count: countCodepointsQuarter });
const msg = (id: string, role: 'user' | 'assistant', content: string, name?: string): HistoryMessage => ({ id, role, content, ...(name ? { name } : {}) });
const lines = (r: AssemblyResult): string[] => r.messages.map((m) => `${m.role}:${m.content}`);
const ext = (r: AssemblyResult) => r.extensions['rp-core'];
const reason = (r: AssemblyResult, i: number) => ext(r).blocks[i]!.reason;
/** `[check, path, id, level]` of every preset.invalid. */
const invalids = (ds: readonly MorsDiagnostic[]) => ds.filter((d) => d.code === 'preset.invalid').map((d) => [d.data?.check, d.path, d.id, d.level]);
const H = { id: 'history', source: { from: 'history' } };

// ---------------------------------------------------------------------------------------------------- P6-13

describe('P6-13: each source is placed by at most one block (§5, Preset rev 7/8)', () => {
  test('two blocks with the same card field: the later is duplicate_source at /blocks/1/source and invalid; the text is laid out once', async () => {
    const l = load([
      { id: 'about', source: { from: 'card.description' } },
      { id: 'about_again', content: 'About:\n{{ source }}', source: { from: 'card.description' } },
      { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
    ]);
    expect(invalids(l.diagnostics)).toEqual([['duplicate_source', '/blocks/1/source', 'about_again', 'error']]);
    expect(l.diagnostics[0]!.data).toEqual({ check: 'duplicate_source', first: '/blocks/0' });
    expect([...l.invalid.blocks]).toEqual([1]);
    const r = await run(l, { card: { name: 'Mara', description: 'A lamplighter.' } });
    expect(lines(r)).toEqual(['system:A lamplighter.']);
    expect(reason(r, 1)).toBe('invalid');
  });

  test('lore: the same anchor, the same named outlet; a different outlet is a different source', async () => {
    const l = load([
      { id: 'lore_a', source: { from: 'lore', anchor: 'after_character' } },
      { id: 'lore_a2', source: { from: 'lore', anchor: 'after_character' } },
      { id: 'named_x', source: { from: 'lore', anchor: 'named', outlet: 'harbour' } },
      { id: 'named_y', source: { from: 'lore', anchor: 'named', outlet: 'quay' } },
      { id: 'named_x2', source: { from: 'lore', anchor: 'named', outlet: 'harbour' } },
      H,
    ]);
    expect(invalids(l.diagnostics)).toEqual([
      ['duplicate_source', '/blocks/1/source', 'lore_a2', 'error'],
      ['duplicate_source', '/blocks/4/source', 'named_x2', 'error'],
    ]);
    const r = await run(l, {
      lore: { anchors: { after_character: [{ content: 'Tides turn at six.' }] }, named: { harbour: [{ content: 'Nets dry on the wall.' }], quay: [{ content: 'Crates wait.' }] } },
    });
    expect(lines(r)).toEqual(['system:Tides turn at six.', 'system:Nets dry on the wall.', 'system:Crates wait.']);
    expect([1, 4].map((i) => reason(r, i))).toEqual(['invalid', 'invalid']);
    expect(r.diagnostics).toEqual([]);
  });

  test('channel: the same name is one source; names are compared by code points as written (NFC and NFD differ)', async () => {
    const l = load([
      { id: 'c1', source: { from: 'channel', name: 'café' } },
      { id: 'c2', source: { from: 'channel', name: 'café' } },
      { id: 'c3', source: { from: 'channel', name: 'café' } },
      { id: 'c4', source: { from: 'channel', name: 'other' } },
    ]);
    expect(invalids(l.diagnostics)).toEqual([['duplicate_source', '/blocks/1/source', 'c2', 'error']]);
    const r = await run(l, { channels: { 'café': 'Composed.', 'café': 'Decomposed.', other: 'Other.' } });
    expect(lines(r)).toEqual(['system:Composed.', 'system:Decomposed.', 'system:Other.']);
  });

  test('examples: `separator` and `names` do not count; a budget removes dialogues of the first block only', async () => {
    const l = load(
      [
        { id: 'samples', source: { from: 'examples', separator: '[A]', names: 'none' } },
        { id: 'samples_tail', source: { from: 'examples', separator: '[Tail]', names: 'always' } },
      ],
      { budget: { trim_order: ['examples'] } },
    );
    expect(invalids(l.diagnostics)).toEqual([['duplicate_source', '/blocks/1/source', 'samples_tail', 'error']]);
    const examples = [[{ role: 'user' as const, content: 'e0' }], [{ role: 'user' as const, content: 'e1' }]];
    const r = await run(l, { card: { name: 'Mara', examples }, budget: limit(2) });
    expect(lines(r)).toEqual(['system:[A]', 'user:e0']);
    expect(ext(r).removed).toEqual([{ kind: 'examples', index: 1 }]);
    expect(reason(r, 1)).toBe('invalid');
  });

  test('history keeps its own check: history_blocks, never duplicate_source', () => {
    const l = load([H, { id: 'history_again', source: { from: 'history', names: 'always' } }]);
    expect(invalids(l.diagnostics)).toEqual([['history_blocks', '/blocks/1/source', 'history_again', 'error']]);
    expect(l.historyBlock).toBe(0);
  });

  test('a later duplicate that would otherwise run is skipped: the first stops by its generation type, the second is invalid', async () => {
    const l = load([
      { id: 'scene_imp', source: { from: 'card.scenario' }, on: ['impersonate'] },
      { id: 'scene', content: 'Scene: {{ source }}', source: { from: 'card.scenario' } },
      { id: 'main', content: 'Narrate.' },
    ]);
    expect(invalids(l.diagnostics)).toEqual([['duplicate_source', '/blocks/1/source', 'scene', 'error']]);
    const r = await run(l, { card: { name: 'Mara', scenario: 'A quay at dusk.' } });
    expect(lines(r)).toEqual(['system:Narrate.']);
    expect([reason(r, 0), reason(r, 1)]).toEqual(['generation_type', 'invalid']);
  });

  test('R7-3: an earlier block invalid for another reason still owns its source, so no block places it', async () => {
    // A repeated id makes block 1 invalid; it still owns card.description, so block 2 is duplicate_source too.
    const l = load([
      { id: 'a', source: { from: 'card.scenario' } },
      { id: 'a', source: { from: 'card.description' } },
      { id: 'b', source: { from: 'card.description' } },
      { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
    ]);
    expect(invalids(l.diagnostics)).toEqual([
      ['duplicate_id', '/blocks/1/id', 'a', 'error'],
      ['duplicate_source', '/blocks/2/source', 'b', 'error'],
    ]);
    const r = await run(l, { card: { name: 'Mara', description: 'A lamplighter.', scenario: 'A quay.' } });
    expect(lines(r)).toEqual(['system:A quay.']);
    // A template error (found by the hooks, after the static checks) does not move the ownership either.
    const t = load([
      { id: 'w', content: '{{ ', source: { from: 'card.description' } },
      { id: 'v', source: { from: 'card.description' } },
      { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
    ]);
    expect(t.diagnostics.map((d) => d.code)).toContain('logic.parse');
    expect(invalids(t.diagnostics)).toEqual([['duplicate_source', '/blocks/1/source', 'v', 'error']]);
    expect([...t.invalid.blocks].sort()).toEqual([0, 1]);
    expect(lines(await run(t, { card: { name: 'Mara', description: 'A lamplighter.' } }))).toEqual([]);
  });

  test('R7-3 for lore: an invalid owner leaves the anchor unplaced (§6.3 "a valid block"), so the load lint fires and entries fall back', async () => {
    const l = load([
      { id: 'x', content: 'X' },
      { id: 'x', source: { from: 'lore', anchor: 'after_character' } },
      { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
      { id: 'lore_before', source: { from: 'lore', anchor: 'before_character' } },
    ]);
    expect(invalids(l.diagnostics)).toEqual([
      ['duplicate_id', '/blocks/1/id', 'x', 'error'],
      ['duplicate_source', '/blocks/2/source', 'lore_after', 'error'],
    ]);
    expect(l.diagnostics.some((d) => d.code === 'lore.unbound_anchor')).toBe(false); // before_character is placed
    const r = await run(l, { lore: { anchors: { after_character: [{ content: 'Tides turn at six.' }] } } });
    expect(lines(r)).toEqual(['system:X', 'system:Tides turn at six.']);
    expect(r.diagnostics.map((d) => [d.code, d.data?.slot, d.data?.fallback])).toEqual([['lore.unbound_anchor', 'after_character', 'before_character']]);
  });

  test('R7-4: the skipped block keeps its toggle option (§3 drops only the toggle of a block skipped for a repeated id)', async () => {
    const l = load([
      { id: 'about', source: { from: 'card.description' } },
      { id: 'about_alt', source: { from: 'card.description' }, toggle: { label: 'Alternative', default: true } },
    ]);
    expect(invalids(l.diagnostics)).toEqual([['duplicate_source', '/blocks/1/source', 'about_alt', 'error']]);
    expect(l.optionById.has('about_alt')).toBe(true);
    const r = await run(l, { card: { name: 'Mara', description: 'A lamplighter.' } });
    expect(ext(r).options).toEqual({ about_alt: true });
    expect(reason(r, 1)).toBe('invalid');
  });

  test('a block that repeats an id and a source gets both checks; blocks without a source are not compared', () => {
    const l = load([
      { id: 'a', source: { from: 'memory' } },
      { id: 'a', source: { from: 'memory' } },
      { id: 'p', content: 'P' },
      { id: 'q', content: 'P' },
    ]);
    expect(invalids(l.diagnostics)).toEqual([
      ['duplicate_id', '/blocks/1/id', 'a', 'error'],
      ['duplicate_source', '/blocks/1/source', 'a', 'error'],
    ]);
  });

  test('sourceKey: from, plus anchor and outlet for lore, plus name for channel; separator and names left out', () => {
    const k = (source: unknown) => sourceKey({ id: 'b', source } as Block);
    expect(k({ from: 'examples', separator: 'x', names: 'always' })).toBe(k({ from: 'examples' }));
    expect(k({ from: 'history', names: 'none' })).toBe('history');
    expect(k({ from: 'lore', anchor: 'named', outlet: 'a' })).not.toBe(k({ from: 'lore', anchor: 'named', outlet: 'b' }));
    expect(k({ from: 'lore', anchor: 'after_character' })).not.toBe(k({ from: 'lore', anchor: 'before_character' }));
    expect(k({ from: 'channel', name: 'a' })).not.toBe(k({ from: 'channel', name: 'b' }));
    expect(sourceKey({ id: 'b', content: 'x' } as Block)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------------- P6-25

describe('P6-25: a file the schema refuses is still checked for reserved names, and for nothing else (§12)', () => {
  const refused = (): Doc =>
    base([{ id: 'main', content: 'Hello.' }, { id: 'main', content: 'Again.' }], {
      api_key: 'k',
      extensions: { 'example.host': { endpoint: 'e' } },
      variables: [{ name: 'login', scope: 'chat', default: { password: 'p' } }],
    });

  test('schema items first, then reserved_name at each member path; the exempt default and a repeated id give nothing', () => {
    const r = loadPresetValue(refused());
    expect(r.status).toBe('invalid_shape');
    expect(invalids(r.diagnostics).map(([check, path]) => [check, path])).toEqual([
      ['schema', '/api_key'],
      ['reserved_name', '/api_key'],
      ['reserved_name', '/extensions/example.host/endpoint'],
    ]);
    expect(r.diagnostics.filter((d) => d.data?.check === 'reserved_name').map((d) => d.data?.name)).toEqual(['api_key', 'endpoint']);
  });

  test('a reserved name inside an item fails both checks there and carries the item id', () => {
    const r = loadPresetValue(base([{ id: 'main', content: 'Hello.', proxy: 'p' }]));
    expect(r.status).toBe('invalid_shape');
    expect(invalids(r.diagnostics)).toEqual([
      ['schema', '/blocks/0/proxy', 'main', 'error'],
      ['reserved_name', '/blocks/0/proxy', 'main', 'error'],
    ]);
  });

  test('a case with a refused preset lists the schema and reserved_name items, and nothing runs', async () => {
    const doc = {
      format: 'mors.preset.case',
      version: '0.1',
      id: 'refused',
      preset: { inline: refused() },
      engine: { state_level: 'S2' },
      card: { name: 'Mara' },
      persona: { name: 'Ilya' },
      seed: '7',
    } as unknown as CaseDocument;
    const r = await runCase(doc);
    expect(r.refused).toBe(true);
    expect(r.ran).toBe(false);
    expect(r.diagnostics.map((d) => d.data?.check)).toEqual(['schema', 'reserved_name', 'reserved_name']);
  });

  test('R7-5: a JSON document that is not a mors.preset stays schema-only (its reserved names are not reported)', () => {
    for (const doc of [{ reverse_proxy: 'r', proxy_password: 'p' }, { format: 'other', api_key: 'k' }]) {
      const r = loadPresetValue(doc);
      expect(r.status).toBe('not_preset');
      expect(invalids(r.diagnostics)).toEqual([['schema', '/format', undefined, 'error']]);
    }
  });
});

// ---------------------------------------------------------------------------------------------------- P6-36

describe('P6-36: of two declarations of a variable, the first counts (§9.2)', () => {
  test('the later is duplicate_variable at /variables/1/name and skipped: no logic.type on its default, the first default starts the variable', async () => {
    const l = load([{ id: 'mood_line', content: 'The mood is {{ chat.mood }}.' }], {
      variables: [
        { name: 'mood', scope: 'chat', type: 'text', default: 'calm' },
        { name: 'mood', scope: 'chat', type: 'number', default: 'stormy' },
      ],
    });
    const own = l.diagnostics.filter((d) => d.code === 'preset.invalid' || d.code === 'logic.type');
    expect(own.map((d) => [d.code, d.data?.check, d.path, d.id])).toEqual([['preset.invalid', 'duplicate_variable', '/variables/1/name', 'mood']]);
    expect(l.variables.chat.get('mood')!.default).toBe('calm');
    const r = await run(l);
    expect(lines(r)).toEqual(['system:The mood is calm.']);
    expect(ext(r).snapshot).toEqual({ chat: { mood: 'calm' }, picks: {} });
  });
});

// ---------------------------------------------------------------------------------------------------- P6-20

describe('P6-20: the continue partial is its stored text as the history would render it, and costs that (§8.2)', () => {
  const hist = [msg('u0', 'user', 'Where to?'), msg('a1', 'assistant', 'abc def')];
  const tr = (extra: Doc) => ({ id: 'x', find: 'abc', replace: 'X', inputs: ['assistant'], effects: ['prompt'], ...extra });

  test('prompt transforms, then the names prefix; the partial is last', async () => {
    const l = load([{ id: 'history', source: { from: 'history', names: 'always' } }], { transforms: [tr({})] });
    const r = await run(l, { history: hist, gen: { type: 'continue' } });
    expect(lines(r)).toEqual(['user:Ilya: Where to?', 'assistant:Mara: X def']);
    expect(ext(r).origins.at(-1)).toEqual({ from: 'continue', message: 'a1' });
  });

  test('distance 0, and the history keeps its own distances (its newest message is at 0 too)', async () => {
    const hist3 = [msg('a0', 'assistant', 'abc 0'), msg('u1', 'user', 'abc 1'), msg('a2', 'assistant', 'abc 2'), msg('a3', 'assistant', 'abc 3')];
    const near = load([H], { transforms: [tr({ inputs: ['assistant', 'user'], depth: { max: 0 } })] });
    expect(lines(await run(near, { history: hist3, gen: { type: 'continue' } }))).toEqual(['assistant:abc 0', 'user:abc 1', 'assistant:X 2', 'assistant:X 3']);
    const far = load([H], { transforms: [tr({ inputs: ['assistant', 'user'], depth: { min: 1 } })] });
    expect(lines(await run(far, { history: hist3, gen: { type: 'continue' } }))).toEqual(['assistant:X 0', 'user:X 1', 'assistant:abc 2', 'assistant:abc 3']);
  });

  test('the input is by role: a user-only transform leaves the partial alone', async () => {
    const l = load([H], { transforms: [tr({ inputs: ['user'] })] });
    expect(lines(await run(l, { history: [msg('u0', 'user', 'abc'), msg('a1', 'assistant', 'abc')], gen: { type: 'continue' } }))).toEqual(['user:X', 'assistant:abc']);
  });

  test('the speaker is the message\'s own name, else the character', async () => {
    const l = load([{ id: 'history', source: { from: 'history', names: 'always' } }]);
    const r = await run(l, { history: [msg('u0', 'user', 'Hi'), msg('a1', 'assistant', 'Aye', 'Rook')], gen: { type: 'continue' } });
    expect(lines(r)).toEqual(['user:Ilya: Hi', 'assistant:Rook: Aye']);
  });

  test('the cost is the rendered text: a transform that shrinks the partial frees room, the prefix costs', async () => {
    const shrink = { id: 's', find: 'abcdefghijkl', replace: '', inputs: ['assistant'], effects: ['prompt'] };
    const hist4 = [msg('u0', 'user', 'abcd'), msg('u1', 'user', 'abcd'), msg('a2', 'assistant', 'abcdefghijkl')];
    const l = load([H], { budget: { history: { keep_min_messages: 0 } }, transforms: [shrink] });
    // u0 1 + u1 1 + partial "" 0 = 2: fits a limit of 2; stored as is it would cost 3 and remove u0.
    const r = await run(l, { history: hist4, gen: { type: 'continue' }, budget: limit(2) });
    expect(ext(r).removed).toEqual([]);
    expect(lines(r)).toEqual(['user:abcd', 'user:abcd', 'assistant:']);
    // An emptied partial under a prefix is "Mara: " (6 code points, 2 tokens): u0 goes.
    const named = load([{ id: 'history', source: { from: 'history', names: 'always' } }], { budget: { history: { keep_min_messages: 0 } }, transforms: [shrink] });
    const r2 = await run(named, { history: [msg('u0', 'user', 'ab'), msg('u1', 'user', 'ab'), msg('a2', 'assistant', 'abcdefghijkl')], gen: { type: 'continue' }, budget: limit(4) });
    expect(lines(r2)).toEqual(['user:Ilya: ab', 'assistant:Mara: ']);
    expect(ext(r2).removed).toEqual([{ kind: 'history', from: 'u0', to: 'u0', count: 1 }]);
  });

  test('R7-6: a valid history block\'s names counts whether or not the block runs; without a valid one the default "group"', async () => {
    const histC = [msg('u0', 'user', 'Hi'), msg('a1', 'assistant', 'Aye')];
    // A valid history block that does not run on continue: its `always` still renders the partial.
    const idle = load([{ id: 'history', source: { from: 'history', names: 'always' }, on: ['normal'] }]);
    const r1 = await run(idle, { history: histC, gen: { type: 'continue' } });
    expect(lines(r1)).toEqual(['assistant:Mara: Aye']);
    expect(reason(r1, 0)).toBe('generation_type');
    // No history block: the default "group", so a prefix in a group chat and none outside one.
    const none = load([{ id: 'main', content: 'Narrate.' }]);
    expect(lines(await run(none, { history: histC, gen: { type: 'continue' } }))).toEqual(['system:Narrate.', 'assistant:Aye']);
    const grp = { members: ['Mara', 'Rook'], active: ['Mara'] };
    expect(lines(await run(none, { history: histC, gen: { type: 'continue', group: true }, group: grp }))).toEqual(['system:Narrate.', 'assistant:Mara: Aye']);
    // An invalid history block (a repeated id) lays out nothing and does not lend its `names`: the default again.
    const bad = load([{ id: 'main', content: 'Narrate.' }, { id: 'main', source: { from: 'history', names: 'always' } }]);
    expect(lines(await run(bad, { history: histC, gen: { type: 'continue' } }))).toEqual(['system:Narrate.', 'assistant:Aye']);
  });

  test('R7-7: the hook asks stateFor for the partial (kind continue, index just after the history) as for a history message', async () => {
    const asked: Array<[string, number, string | undefined]> = [];
    const hook = createPromptTransforms({
      stateFor: (t: PromptTransformTarget) => {
        asked.push([t.kind, t.index, t.id]);
        return { chat: { tag: t.kind === 'continue' ? 'mine' : 'theirs' } };
      },
    });
    const stamp = { id: 'stamp', find: '^', replace: '[{{ chat.tag }}] ', inputs: ['assistant', 'user'], effects: ['prompt'] };
    const l = load([H], { variables: [{ name: 'tag', scope: 'chat', type: 'text', default: 'none' }], transforms: [stamp] });
    const r = await run(l, { history: hist, gen: { type: 'continue' }, hooks: { applyPromptTransforms: hook } });
    expect(lines(r)).toEqual(['user:[theirs] Where to?', 'assistant:[mine] abc def']);
    expect(asked).toEqual([
      ['history', 0, 'u0'],
      ['continue', 1, 'a1'],
    ]);
  });

  test('R7-7 in a case at S2: the partial reads the state through its target, the capture part of its commit included', async () => {
    const stampN = { id: 'stamp', find: '^', replace: '[n={{ chat.n }}] ', inputs: ['assistant'], effects: ['prompt'], profile: 'portable' };
    const doc = {
      format: 'mors.preset.case',
      version: '0.1',
      id: 'continue-state',
      preset: { inline: base([H], { variables: [{ name: 'n', scope: 'chat', type: 'number', default: 0 }], transforms: [stampN] }) },
      engine: { state_level: 'S2' },
      card: { name: 'Mara' },
      persona: { name: 'Ilya' },
      history: [
        { id: 'a0', role: 'assistant', content: 'one', commit: { template: [{ op: 'set', var: 'chat.n', value: 1 }], picks: {}, captures: [] } },
        { id: 'u1', role: 'user', content: 'go on' },
        // The continue snapshot (§8.2) holds the template part only (n = 2); the state for the history that ends at
        // the target holds the capture part too (n = 3), and that is what the partial's transforms read.
        { id: 'a2', role: 'assistant', content: 'two', commit: { template: [{ op: 'set', var: 'chat.n', value: 2 }], picks: {}, captures: [{ op: 'set', var: 'chat.n', value: 3 }] } },
      ],
      model: { prefill: true },
      gen: { type: 'continue', target: 'a2' },
      seed: '7',
    } as unknown as CaseDocument;
    const r = await runCase(doc);
    expect(r.errors).toEqual([]);
    expect(r.assembly!.messages.map((m) => m.content)).toEqual(['[n=1] one', 'go on', '[n=3] two']);
    expect(r.assembly!.extensions['rp-core'].snapshot.chat).toEqual({ n: 2 });
  });
});

// ---------------------------------------------------------------------------------------------------- P6-9, A1

describe('P6-9: only the host limit applies; without one nothing is removed (§8.3)', () => {
  test('the preset hints and a case model.context change nothing; no limit gives removed []', async () => {
    const l = load([H], { budget: { reply_tokens: 1, context_tokens: 1, history: { keep_min_messages: 0 } } });
    const hist = [msg('u0', 'user', 'abcdefgh'), msg('a1', 'assistant', 'abcdefgh')];
    for (const input of [{}, { budget: limit(null) }, { model: { prefill: true, context: 1 } }]) {
      const r = await run(l, { history: hist, ...input });
      expect(ext(r).removed).toEqual([]);
      expect(r.messages).toHaveLength(2);
      expect(r.diagnostics).toEqual([]);
    }
    const r = await run(l, { history: hist, budget: limit(2) });
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'u0', to: 'u0', count: 1 }]);
  });
});

describe('A1 / reading R7-8: budget.overflow once no unit of a kind in trim_order is left (§8.3 "when no unit is left to remove")', () => {
  const examples = [[{ role: 'user' as const, content: 'e0' }], [{ role: 'user' as const, content: 'e1' }]];
  const hist = [msg('u0', 'user', 'abcd'), msg('a1', 'assistant', 'abcd'), msg('u2', 'user', 'abcd')];

  test('["history"]: the history down to its minimum, dialogues left in the list, and overflow', async () => {
    const l = load([{ id: 'ex', source: { from: 'examples' } }, H], { budget: { history: { keep_min_messages: 1 }, trim_order: ['history'] } });
    const r = await run(l, { history: hist, card: { name: 'Mara', examples }, budget: limit(2) });
    expect(lines(r)).toEqual(['user:e0', 'user:e1', 'user:abcd']);
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'u0', to: 'a1', count: 2 }]);
    expect(r.diagnostics.map((d) => [d.code, d.level, d.id, d.path])).toEqual([['budget.overflow', 'warning', undefined, undefined]]);
  });

  test('an overridden examples block is never trimmed: overflow with the history at its minimum', async () => {
    const l = load([{ id: 'ex', source: { from: 'examples' }, override: 'card.system_prompt' }, H], { budget: { history: { keep_min_messages: 1 } } });
    const r = await run(l, { history: hist, card: { name: 'Mara', examples, system_prompt: 'Samples: {{original}}' }, budget: limit(2) });
    expect(lines(r)).toEqual(['system:Samples: e0\ne1', 'user:abcd']);
    expect(ext(r).removed).toEqual([{ kind: 'history', from: 'u0', to: 'a1', count: 2 }]);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['budget.overflow']);
  });
});
