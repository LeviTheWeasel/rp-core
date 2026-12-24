// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Preset 0.1 revision 5 (MORS c9710e5, spec commit d883254): focused tests for the rows of the revision, one
// describe per row, with the edges the readings (R5-n) fix. Every preset here is written for this test.
//
// - P4-5 (§5.4, §14): the run form of `block.depth_without_history` only without a valid history block, and only
//   when a depth insertion is placed; a valid history block that does not run gives none. The former reading R5-11
//   is text since Preset rev 6 (§5.4, §6.2): an `at_depth` entry left out as "" is not placed; "placed" is decided on
//   the layout, before the §8.3 budget.
// - P4-2 (§14, Lore §6.8): the run form of `lore.unbound_anchor` carries `data.slot` ("named:<outlet>" for an
//   outlet) and `data.fallback`, both normative; the load form is at `/blocks`. "Has admitted entries" counts the
//   admitted (input) entries, "" ones and transform-emptied ones included (§6.3 since rev 6; was reading R5-8).
// - P4-15 (§6.3): an `at_depth` entry whose text is "" (in the input, or after the prompt transforms) gives no
//   message; whitespace is text.
// - P4-11 (§10.2, §10.3): a do-nothing `find` does not evaluate its `replace` tags, on input `lore` too.
// - P4-12 (§14): the info-level `transform.not_portable` is at the transform's `profile`.

import { describe, expect, test } from 'bun:test';
import { assemble, type AssemblyInput, type AssemblyResult, type PromptTransformTarget } from '../../src/mors/preset/assemble.ts';
import { countCodepointsQuarter } from '../../src/mors/preset/budget.ts';
import { NORMATIVE_DATA, normativeDataDiffs, type MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import { loadPresetValue, type LoadedPreset } from '../../src/mors/preset/load.ts';
import { createPromptTransforms, displayText } from '../../src/mors/preset/transforms.ts';

type Doc = Record<string, any>;

function load(blocks: unknown[], extra: Doc = {}): LoadedPreset {
  const r = loadPresetValue({ format: 'mors.preset', version: '0.1', id: 'test.rev5', name: 'Rev5', blocks, ...extra });
  if (r.status !== 'loaded') throw new Error(`expected a loaded preset, got ${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

function run(loaded: LoadedPreset, input: Partial<AssemblyInput> = {}): Promise<AssemblyResult> {
  return assemble({ loaded, card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: [], model: { prefill: true }, gen: { type: 'normal' }, seed: '42', ...input });
}

const H = { id: 'history', source: { from: 'history' } };
const HIST = [
  { id: 'a', role: 'user' as const, content: 'u1' },
  { id: 'b', role: 'assistant' as const, content: 'a1' },
];
const lines = (r: AssemblyResult): string[] => r.messages.map((m) => `${m.role}:${m.content}`);
const depthDiags = (r: AssemblyResult): MorsDiagnostic[] => r.diagnostics.filter((d) => d.code === 'block.depth_without_history');
const unbound = (ds: readonly MorsDiagnostic[]) => ds.filter((d) => d.code === 'lore.unbound_anchor');
/** A prompt-transform hook that empties the lore entries whose text is "gone". */
const emptyGone = (ts: readonly PromptTransformTarget[]) => ts.map((x) => (x.kind === 'lore' && x.text === 'gone' ? '' : x.text));

// ---------------------------------------------------------------------------------------------------- P4-5

describe('P4-5: run form of block.depth_without_history (§5.4 rev 5/6, §14; R5-11, text since rev 6)', () => {
  const D1 = { id: 'd1', content: 'D1', placement: { position: 'depth', depth: 1 } };

  test('a valid history block that does not run: block, card depth prompt and lore at_depth go where it stands, no diagnostic', async () => {
    const l = load([{ id: 'sys', content: 'S' }, { ...H, when: 'false' }, { id: 'post', content: 'P' }, D1]);
    expect(l.hasErrors).toBe(false);
    const r = await run(l, {
      history: HIST,
      card: { name: 'Mara', depth_prompt: { prompt: 'CARD', depth: 0 } },
      lore: { at_depth: [{ depth: 2, content: 'LORE' }] },
    });
    // n = 0 history messages: every insertion is clamped to the top, the deeper declared depth first (§5.4).
    expect(lines(r)).toEqual(['system:S', 'system:LORE', 'system:D1', 'system:CARD', 'system:P']);
    expect(r.diagnostics).toEqual([]);
    // A toggled-off history block is valid too.
    const off = load([{ id: 'sys', content: 'S' }, { ...H, toggle: { label: 'History', default: false } }, D1]);
    const r2 = await run(off, { history: HIST });
    expect(depthDiags(r2)).toEqual([]);
  });

  test('no history block: once per assembly, no id, no path, whatever the number of insertions', async () => {
    const l = load([{ id: 'sys', content: 'S' }, D1, { id: 'd2', content: 'D2', placement: { position: 'depth', depth: 0 } }]);
    const r = await run(l, { card: { name: 'Mara', depth_prompt: { prompt: 'CARD', depth: 0 } }, lore: { at_depth: [{ depth: 0, content: 'L' }] } });
    expect(depthDiags(r)).toEqual([{ code: 'block.depth_without_history', level: 'warning', message: expect.any(String), data: { check: 'no_history_block' } }]);
  });

  test('an invalid history block counts as absent (§5.4): a lore at_depth entry alone triggers it', async () => {
    const l = load([{ id: 'sys', content: 'S' }, { ...H, when: '1 +' }]);
    expect(l.hasErrors).toBe(true);
    const r = await run(l, { history: HIST, lore: { at_depth: [{ depth: 0, content: 'L' }] } });
    expect(lines(r)).toEqual(['system:S', 'system:L']);
    expect(depthDiags(r)).toHaveLength(1);
    expect(depthDiags(r)[0]).not.toHaveProperty('path');
  });

  test('§6.3 (ex R5-11): an at_depth entry left out as "" is not placed (input or transform-emptied); whitespace is', async () => {
    const l = load([{ id: 'sys', content: 'S' }]);
    const empty = await run(l, { lore: { at_depth: [{ depth: 0, content: '' }] } });
    expect(lines(empty)).toEqual(['system:S']);
    expect(empty.diagnostics).toEqual([]);
    const emptied = await run(l, { lore: { at_depth: [{ depth: 0, content: 'gone' }] }, hooks: { applyPromptTransforms: emptyGone } });
    expect(lines(emptied)).toEqual(['system:S']);
    expect(emptied.diagnostics).toEqual([]);
    const blank = await run(l, { lore: { at_depth: [{ depth: 0, content: ' ' }] } });
    expect(lines(blank)).toEqual(['system:S', 'system: ']);
    expect(depthDiags(blank)).toHaveLength(1);
    // A whitespace-only card depth prompt is text too.
    const card = await run(l, { card: { name: 'Mara', depth_prompt: { prompt: ' ', depth: 0 } } });
    expect(depthDiags(card)).toHaveLength(1);
  });

  test('a depth block that gives no message is not placed; with keep_empty it is', async () => {
    const quiet = load([{ id: 'sys', content: 'S' }, { id: 'd', content: '{{ "" }}', placement: { position: 'depth', depth: 0 } }]);
    expect(depthDiags(await run(quiet))).toEqual([]);
    const kept = load([{ id: 'sys', content: 'S' }, { id: 'd', content: '{{ "" }}', keep_empty: true, placement: { position: 'depth', depth: 0 } }]);
    expect(depthDiags(await run(kept))).toHaveLength(1);
  });

  test('§5.4 rev 6 (ex R5-11): decided before the §8.3 budget: a depth examples block the budget empties still counts', async () => {
    const l = load([{ id: 'sys', content: 'xxxxxxxx' }, { id: 'ex', source: { from: 'examples' }, placement: { position: 'depth', depth: 0 } }]);
    const card = { name: 'Mara', examples: [[{ role: 'user' as const, content: 'e1' }]] };
    const full = await run(l, { card });
    expect(lines(full)).toEqual(['system:xxxxxxxx', 'user:e1']);
    expect(depthDiags(full)).toHaveLength(1);
    const cut = await run(l, { card, budget: { limit_tokens: 2, count: countCodepointsQuarter } });
    expect(lines(cut)).toEqual(['system:xxxxxxxx']);
    expect(depthDiags(cut)).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------------- P4-2

describe('P4-2: lore.unbound_anchor data {slot, fallback} and the load form at /blocks (§14 rev 5; §6.3, was R5-8)', () => {
  test('run form: slot is the anchor, fallback the slot used or null; an outlet is named:<outlet>; no id, no path', async () => {
    const after = load([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }]);
    const r = await run(after, { lore: { anchors: { prompt_top: [{ content: 'T' }] }, named: { cellar: [{ content: 'C' }] } } });
    expect(lines(r)).toEqual(['system:T']);
    expect(unbound(r.diagnostics).map((d) => [d.id, d.path, d.data])).toEqual([
      [undefined, undefined, { slot: 'prompt_top', fallback: 'after_character', entries: 1 }],
      [undefined, undefined, { slot: 'named:cellar', fallback: null, entries: 1 }],
    ]);
    const none = load([{ id: 'x', content: 'X' }]);
    const r2 = await run(none, { lore: { anchors: { before_scenario: [{ content: 'B' }] } } });
    expect(unbound(r2.diagnostics).map((d) => d.data)).toEqual([{ slot: 'before_scenario', fallback: null, entries: 1 }]);
  });

  test('load form: at /blocks, no id, only when neither character anchor is placed', () => {
    const l = load([{ id: 'x', content: 'X' }]);
    expect(unbound(l.diagnostics).map((d) => [d.id, d.path, d.level])).toEqual([[undefined, '/blocks', 'warning']]);
    expect(unbound(load([{ id: 'b', source: { from: 'lore', anchor: 'before_character' } }]).diagnostics)).toEqual([]);
  });

  test('slot and fallback are the normative members; others (entries, check) are informative', () => {
    expect(NORMATIVE_DATA['lore.unbound_anchor']).toEqual(['slot', 'fallback']);
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const actual = { slot: 'named:cellar', fallback: null, entries: 2 };
    expect(normativeDataDiffs('lore.unbound_anchor', { slot: 'named:cellar', fallback: null }, actual, same)).toEqual([]);
    expect(normativeDataDiffs('lore.unbound_anchor', { slot: 'named:cellar', fallback: null, entries: 9 }, actual, same)).toEqual([]);
    expect(normativeDataDiffs('lore.unbound_anchor', { slot: 'cellar' }, actual, same)).toEqual(['slot']);
    expect(normativeDataDiffs('lore.unbound_anchor', { slot: 'prompt_top', fallback: 'after_character' }, { slot: 'prompt_top', fallback: null }, same)).toEqual(['fallback']);
    // The old member names are no longer produced, so a case listing them would compare nothing normative.
    expect(normativeDataDiffs('lore.unbound_anchor', { anchor: 'named', outlet: 'cellar' }, actual, same)).toEqual([]);
  });

  test('§6.3 (was R5-8): "has admitted entries" counts the admitted entries: an unplaced slot whose entries are all "" is reported; an empty list is not', async () => {
    const after = load([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }]);
    const r = await run(after, { lore: { anchors: { prompt_top: [{ content: '' }], before_scenario: [] }, named: { cellar: [{ content: 'gone' }] } }, hooks: { applyPromptTransforms: emptyGone } });
    expect(r.messages).toEqual([]);
    expect(unbound(r.diagnostics).map((d) => d.data)).toEqual([
      { slot: 'prompt_top', fallback: 'after_character', entries: 1 },
      { slot: 'named:cellar', fallback: null, entries: 1 },
    ]);
  });
});

// ---------------------------------------------------------------------------------------------------- P4-15

describe('P4-15: an empty or transform-emptied at_depth entry gives no message (§6.3 rev 5)', () => {
  const l = load([{ id: 'sys', content: 'S' }, H]);

  test('an input "" entry gives no message; the others keep their own index in origin', async () => {
    const r = await run(l, { history: HIST, lore: { at_depth: [{ depth: 0, content: '', id: 'w/empty' }, { depth: 0, content: 'K', id: 'w/kept' }] } });
    expect(lines(r)).toEqual(['system:S', 'user:u1', 'assistant:a1', 'system:K']);
    expect(r.extensions['rp-core'].origins.at(-1)).toEqual({ from: 'lore', index: 1, entry: 'w/kept' });
    expect(r.diagnostics).toEqual([]);
  });

  test('an entry a prompt transform empties gives no message (the hook, and a real transform on input lore)', async () => {
    const hooked = await run(l, { history: HIST, lore: { at_depth: [{ depth: 1, content: 'gone' }, { depth: 0, content: 'K' }] }, hooks: { applyPromptTransforms: emptyGone } });
    expect(lines(hooked)).toEqual(['system:S', 'user:u1', 'assistant:a1', 'system:K']);
    const t = load([{ id: 'sys', content: 'S' }, H], { transforms: [{ id: 'wipe', find: '^gone$', replace: '', inputs: ['lore'], effects: ['prompt'] }] });
    expect(t.hasErrors).toBe(false);
    const real = await run(t, { history: HIST, lore: { at_depth: [{ depth: 1, content: 'gone' }] }, hooks: { applyPromptTransforms: createPromptTransforms() } });
    expect(lines(real)).toEqual(['system:S', 'user:u1', 'assistant:a1']);
    expect(real.diagnostics).toEqual([]);
  });

  test('whitespace is text: a " " entry still gives its message', async () => {
    const r = await run(l, { history: HIST, lore: { at_depth: [{ depth: 0, content: ' ' }] } });
    expect(lines(r)).toEqual(['system:S', 'user:u1', 'assistant:a1', 'system: ']);
  });

  test('joined slots too (unchanged): an emptied anchor entry adds no joiner', async () => {
    const a = load([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }]);
    const r = await run(a, { lore: { joiner: '|', anchors: { after_character: [{ content: 'A' }, { content: 'gone' }, { content: 'B' }] } }, hooks: { applyPromptTransforms: emptyGone } });
    expect(lines(r)).toEqual(['system:A|B']);
  });
});

// ---------------------------------------------------------------------------------------------------- P4-11

describe('P4-11: a do-nothing find does not evaluate its replace tags (§10.2, §10.3 rev 5)', () => {
  const vars = [{ name: 'name', scope: 'chat', type: 'text', default: '' }];

  test('on input lore (prompt effect): the entry is unchanged and the replace tag reports nothing', async () => {
    const l = load([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }], {
      variables: vars,
      transforms: [{ id: 'mask', find: '{{ chat.name }}', replace: '[{{ 1 / 0 }}]', inputs: ['lore'], effects: ['prompt'] }],
    });
    expect(l.hasErrors).toBe(false);
    const r = await run(l, { lore: { anchors: { after_character: [{ content: 'abc' }] } }, hooks: { applyPromptTransforms: createPromptTransforms() } });
    expect(lines(r)).toEqual(['system:abc']);
    expect(r.diagnostics).toEqual([]);
    // A literal find that matches nothing still evaluates its replace tags (10.2), once per entry.
    const lit = load([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }], {
      variables: vars,
      transforms: [{ id: 'lit', find: 'zzz', replace: '[{{ 1 / 0 }}]', inputs: ['lore'], effects: ['prompt'] }],
    });
    const r2 = await run(lit, { lore: { anchors: { after_character: [{ content: 'abc' }] } }, hooks: { applyPromptTransforms: createPromptTransforms() } });
    expect(r2.diagnostics.map((d) => [d.code, d.id, d.path])).toEqual([['logic.type', 'lit', '/transforms/0/replace']]);
  });

  test('the find tags still report their own problems while the transform does nothing', async () => {
    const l = load([{ id: 'x', content: 'X' }], { transforms: [{ id: 'odd', find: '{{ len(5) }}', replace: '{{ 1 / 0 }}', inputs: ['assistant'], effects: ['display'] }] });
    expect(l.hasErrors).toBe(false);
    const r = await displayText('abc', { loaded: l, options: {}, char: 'Mara', user: 'Ilya', state: { chat: {} } });
    expect(r.text).toBe('abc');
    expect(r.diagnostics.map((d) => [d.code, d.path, d.pos?.col])).toEqual([['logic.type', '/transforms/0/find', 4]]);
    expect(r.transforms).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------- P4-12

describe('P4-12: the info-level transform.not_portable is at the transform\'s profile (§14 rev 5)', () => {
  test('a passing pattern declared native: info at /transforms/<i>/profile, no pos; a failing one: warning at find', () => {
    const l = load([{ id: 'x', content: 'X' }], {
      transforms: [
        { id: 'nested', find: '(a+)+', replace: 'X', inputs: ['assistant'], effects: ['display'] },
        { id: 'declared', find: 'b', replace: 'B', inputs: ['assistant'], effects: ['display'], profile: 'native' },
      ],
    });
    const np = l.diagnostics.filter((d) => d.code === 'transform.not_portable');
    expect(np.map((d) => [d.id, d.level, d.path, d.pos === undefined])).toEqual([
      ['nested', 'warning', '/transforms/0/find', false],
      ['declared', 'info', '/transforms/1/profile', true],
    ]);
  });
});
