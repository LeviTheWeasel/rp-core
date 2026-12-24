// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The opt-in observers for the Trace 0.3 draft experiment (tools/trace03; src/mors/preset/observe.ts; lead's note
// D-323): each of the five drop sites fires with the right data, and with no observer nothing changes. Presets and
// texts are written for this test; the last test runs the vendored Lantern case with and without observers.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { assemble, type AssemblyInput, type AssemblyResult, type PromptTransformTarget } from '../../src/mors/preset/assemble.ts';
import { canonicalJson, runCaseFile } from '../../src/mors/preset/case.ts';
import { loadPreset, type LoadedPreset } from '../../src/mors/preset/index.ts';
import type { LaidDetail, PresetObserver, TransformObservation } from '../../src/mors/preset/observe.ts';
import { runCaptures } from '../../src/mors/preset/state.ts';
import { applyEffect, createPromptTransforms, type TransformContext, type TransformTarget } from '../../src/mors/preset/transforms.ts';

type Doc = Record<string, unknown>;

function clean(doc: Doc): LoadedPreset {
  const r = loadPreset({ format: 'mors.preset', version: '0.1', id: 'test.observers', name: 'Observers', blocks: [{ id: 'history', source: { from: 'history' } }], ...doc });
  if (r.status !== 'loaded') throw new Error(`${r.status}: ${JSON.stringify(r.diagnostics)}`);
  if (r.loaded.hasErrors) throw new Error(JSON.stringify(r.loaded.diagnostics.filter((d) => d.level === 'error')));
  return r.loaded;
}

const ctx = (loaded: LoadedPreset, more: Partial<TransformContext> = {}): TransformContext => ({ loaded, options: {}, char: 'Mara', user: 'Ilya', ...more });
const T = (id: string, find: string, replace: string, more: Doc = {}): Doc => ({ id, find, replace, inputs: ['assistant'], effects: ['display'], ...more });
const VARS = [
  { name: 'mood', scope: 'chat', type: 'text', default: 'quiet' },
  { name: 'word', scope: 'chat', type: 'text', default: '' },
];
const pos = (line: number, col: number, offset: number) => ({ line, col, offset });

/** An observation without the target object, for comparison. */
const brief = (o: TransformObservation) => ({
  t: o.transform,
  k: o.targetIndex,
  ref: o.ref,
  outcome: o.outcome,
  ...(o.matches !== undefined ? { matches: o.matches } : {}),
  ...(o.empty_find ? { empty_find: true } : {}),
  when: o.reads.when.map((r) => [r.path, r.value, r.pos.offset]),
  find: o.reads.find.map((r) => [r.path, r.value, r.pos.offset]),
  replace: o.reads.replace.map((r) => [r.path, r.value, r.pos.offset]),
});

// ---------------------------------------------------------------------------------------------------- sites 1 and 2

describe('drop sites 1 and 2: transform when reads, tag reads and per-target outcome', () => {
  const l = clean({
    variables: VARS,
    options: [{ id: 'soft', type: 'toggle', label: 'Soft', default: true }],
    transforms: [
      T('mood', '<sign>([^<]{1,50})</sign>', '[{{ chat.mood }}: $1]'),
      T('calm_only', 'storm', 'breeze', { when: "chat.mood == 'calm'" }),
      T('word', '{{ chat.word }}', 'W', { when: 'opt.soft' }),
      T('never', 'zzz', 'y'),
      T('user_only', 'a', 'b', { inputs: ['user'] }),
    ],
  });
  const targets: TransformTarget[] = [
    { input: 'assistant', text: '<sign>A</sign> storm', distance: 1, id: 'm1', state: { chat: { mood: 'calm', word: 'storm' } } },
    { input: 'assistant', text: 'plain', distance: 0, id: 'm2', state: { chat: { mood: 'tense' } } },
    { input: null, text: 'a system line', distance: 0 },
  ];

  test('one observation per transform and target that passed the filters, in document order per target', async () => {
    const seen: TransformObservation[] = [];
    const r = await applyEffect('display', targets, ctx(l, { options: { soft: true }, observe: { transform: (o) => seen.push(o) } }));
    expect(r.texts).toEqual(['[calm: A] breeze', 'plain', 'a system line']);
    expect(seen.map(brief)).toEqual([
      { t: 'mood', k: 0, ref: 'm1', outcome: 'matched', matches: 1, when: [], find: [], replace: [['chat.mood', 'calm', 4]] },
      { t: 'calm_only', k: 0, ref: 'm1', outcome: 'matched', matches: 1, when: [['chat.mood', 'calm', 0]], find: [], replace: [] },
      // The word transform runs after calm_only on the same text: "breeze" no longer holds "storm".
      { t: 'word', k: 0, ref: 'm1', outcome: 'no_match', matches: 0, when: [['opt.soft', true, 0]], find: [['chat.word', 'storm', 3]], replace: [] },
      { t: 'never', k: 0, ref: 'm1', outcome: 'no_match', matches: 0, when: [], find: [], replace: [] },
      { t: 'mood', k: 1, ref: 'm2', outcome: 'no_match', matches: 0, when: [], find: [], replace: [['chat.mood', 'tense', 4]] },
      { t: 'calm_only', k: 1, ref: 'm2', outcome: 'when_false', when: [['chat.mood', 'tense', 0]], find: [], replace: [] },
      // m2's word is the declared default "": a find made only of tags that all give "" does nothing (§10.3).
      { t: 'word', k: 1, ref: 'm2', outcome: 'no_match', matches: 0, empty_find: true, when: [['opt.soft', true, 0]], find: [['chat.word', '', 3]], replace: [] },
      { t: 'never', k: 1, ref: 'm2', outcome: 'no_match', matches: 0, when: [], find: [], replace: [] },
    ]);
    expect(seen.every((o) => o.effect === 'display' && o.input === 'assistant' && o.prompt === undefined)).toBe(true);
    expect(seen[0]!.target).toBe(targets[0]!);
    expect(seen[0]!.reads.replace[0]!.pos).toEqual(pos(1, 5, 4));
  });

  test('with no observer the texts, records and diagnostics are the same', async () => {
    const a = await applyEffect('display', targets, ctx(l, { options: { soft: true } }));
    const b = await applyEffect('display', targets, ctx(l, { options: { soft: true }, observe: { transform: () => {} } }));
    expect(b).toEqual(a);
  });

  test('a tag over a limit is outcome limit, with the reads it made', async () => {
    const big = clean({ variables: [{ name: 'word', scope: 'chat', type: 'list', default: [] }], transforms: [T('big', 'x', '{{ chat.word }}')] });
    const word = Array.from({ length: 300_000 }, () => 'ab');
    const seen: TransformObservation[] = [];
    await applyEffect('display', [{ input: 'assistant', text: 'x', state: { chat: { word } } }], ctx(big, { observe: { transform: (o) => seen.push(o) } }));
    expect(seen.map((o) => [o.transform, o.outcome, o.reads.replace.map((r) => r.path)])).toEqual([['big', 'limit', ['chat.word']]]);
  });

  test('runner outcomes: error, timeout (too_large) and matched', async () => {
    const l3 = clean({ transforms: [T('one', 'a', 'A'), T('two', 'b', 'B'), T('three', 'c', 'C')] });
    const fake = {
      run: async (job: { text: string }) => ({
        text: job.text.replace('c', 'C'),
        steps: [
          { index: 0, id: 'one', kind: 'replace', status: 'error', failure: 'exited', ms: 3, error: 'exited' },
          { index: 1, id: 'two', kind: 'replace', status: 'too_large', ms: 2 },
          { index: 2, id: 'three', kind: 'replace', status: 'ok', ms: 1, text: job.text.replace('c', 'C'), replaced: 1 },
        ],
        ms: 6,
        timedOut: false,
        kills: 1,
      }),
    } as unknown as TransformContext['runner'];
    const seen: TransformObservation[] = [];
    await applyEffect('display', [{ input: 'assistant', text: 'abc', id: 'm2' }], ctx(l3, { runner: fake!, observe: { transform: (o) => seen.push(o) } }));
    expect(seen.map((o) => [o.transform, o.outcome, o.matches ?? null])).toEqual([
      ['one', 'error', null],
      ['two', 'timeout', null],
      ['three', 'matched', 1],
    ]);
  });

  test('the prompt hook adds the assembler target to each observation', async () => {
    const lp = clean({ transforms: [T('p', 'x', 'y', { effects: ['prompt'], inputs: ['assistant', 'lore'] })] });
    const seen: TransformObservation[] = [];
    const hook = createPromptTransforms({ observe: { transform: (o) => seen.push(o) } });
    const pt: PromptTransformTarget[] = [
      { kind: 'history', input: 'assistant', text: 'x1', distance: 0, index: 0, id: 'h0' },
      { kind: 'lore', input: 'lore', text: 'x2', distance: null, index: 3, id: 'e3' },
    ];
    const out = await hook(pt, { loaded: lp, options: {}, char: 'Mara', user: 'Ilya', global: {}, history: [], snapshot: { chat: {}, picks: {} }, diagnostics: new (await import('../../src/mors/preset/diagnostics.ts')).Diagnostics() });
    expect(out).toEqual(['y1', 'y2']);
    expect(seen.map((o) => [o.effect, o.ref, o.input, o.outcome, o.prompt])).toEqual([
      ['prompt', 'h0', 'assistant', 'matched', pt[0]],
      ['prompt', 'lore:e3', 'lore', 'matched', pt[1]],
    ]);
  });
});

// ---------------------------------------------------------------------------------------------------- site 3

describe('drop site 3: capture when reads', () => {
  const l = clean({
    variables: VARS,
    options: [{ id: 'track', type: 'toggle', label: 'Track', default: true }],
    captures: [
      { id: 'mood', pattern: '\\[MOOD: ([a-z]{1,20})\\]', when: 'opt.track', ops: [{ op: 'set', var: 'chat.mood', value: '$1' }] },
      { id: 'calm', pattern: 'calm', when: "chat.mood == 'calm'", ops: [{ op: 'set', var: 'chat.word', value: '$0' }] },
      { id: 'always', pattern: 'x', ops: [{ op: 'set', var: 'chat.word', value: '$0' }] },
    ],
  });

  test('each capture with a when reports its reads and truth; the run is unchanged', async () => {
    const seen: Array<{ capture: string; index: number; reads: Array<[string, unknown, number]>; value: boolean }> = [];
    const args = { loaded: l, text: 'x [MOOD: calm]', chat: { mood: 'tense', word: '' }, options: { track: true } };
    const r = await runCaptures({ ...args, observe: { captureWhen: (c) => seen.push({ ...c, reads: c.reads.map((x) => [x.path, x.value, x.pos.offset] as [string, unknown, number]) }) } });
    expect(seen).toEqual([
      { capture: 'mood', index: 0, reads: [['opt.track', true, 0]], value: true },
      { capture: 'calm', index: 1, reads: [['chat.mood', 'tense', 0]], value: false },
    ]);
    expect(r).toEqual(await runCaptures(args));
  });
});

// ---------------------------------------------------------------------------------------------------- site 4

describe('drop site 4: held picks', () => {
  const l = clean({
    variables: [{ name: 'x', scope: 'chat', type: 'number', default: 1 }],
    blocks: [
      { id: 'a', content: "{{ chat.x }} {{ pick(['p', 'q'], 'k') }}" },
      { id: 'b', content: "{{ pick(['r', 's'], 'n') }}/{{ pick(['r', 's'], 'n') }}" },
      { id: 'history', source: { from: 'history' } },
    ],
  });
  const base: AssemblyInput = { loaded: l, card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: [], model: {}, gen: { type: 'normal' }, seed: '42', snapshot: { chat: {}, picks: { k: 'q' } } };

  test('a pick the pick map answers fires with block, key, value, call position and its place among the reads', async () => {
    const seen: unknown[] = [];
    const r = await assemble({ ...base, hooks: { observe: { heldPick: (h) => seen.push(h) } } });
    const ext = r.extensions['rp-core'];
    // Block a: one read (chat.x) before the held pick, so readIndex 1. Block b: the first pick draws and stages, the
    // second is answered by the template's own staged pick (§7.7), at offset 31; the assembly's list then holds a's one
    // read and b has none before it, so readIndex 1 again.
    expect(seen).toEqual([
      { block: 'a', key: 'k', value: 'q', pos: pos(1, 17, 16), readIndex: 1 },
      { block: 'b', key: 'n', value: ext.picks[0]!.value, pos: pos(1, 32, 31), readIndex: 1 },
    ]);
    expect(ext.reads.map((x) => x.path)).toEqual(['chat.x']);
    expect(ext.picks.map((p) => p.key)).toEqual(['n']);
    expect(ext.draws.map((d) => d.fn)).toEqual(['pick']);
  });

  test('with no observer the result is the same', async () => {
    const a = await assemble(base);
    const b = await assemble({ ...base, hooks: { observe: { heldPick: () => {} } } });
    expect(canonicalJson(b)).toBe(canonicalJson(a));
  });
});

// ---------------------------------------------------------------------------------------------------- site 5

describe('drop site 5: lore entry identity and example indexes', () => {
  const l = clean({
    blocks: [
      { id: 'lore_top', source: { from: 'lore', anchor: 'before_character' } },
      { id: 'pers', source: { from: 'card.personality' }, content: 'P: {{ source }}' },
      { id: 'ex', source: { from: 'examples', separator: '[Example]' } },
      { id: 'history', source: { from: 'history' } },
    ],
  });
  const input: AssemblyInput = {
    loaded: l,
    card: {
      name: 'Mara',
      personality: 'Dry.',
      examples: [
        [
          { role: 'user', content: 'Hi' },
          { role: 'assistant', content: 'Hello' },
        ],
        [{ role: 'assistant', content: 'Again' }],
      ],
    },
    persona: { name: 'Ilya' },
    lore: {
      anchors: {
        before_character: [
          { id: 'one', content: 'First.' },
          { id: 'empty', content: '' },
          { id: 'two', content: 'Second.', binding: 'book' } as { id: string; content: string },
        ],
        after_scenario: [{ id: 'moved', content: 'Falls back.' }],
        personality_append: [{ id: 'app', content: 'Appended.' }],
      },
      at_depth: [{ id: 'deep', content: 'Deep.', depth: 0 }],
    },
    history: [{ id: 'h0', role: 'user', content: 'hey' }],
    model: {},
    gen: { type: 'normal' },
    seed: '1',
  };

  test('lore targets with index and slot; per message: lore carried, example dialogue and message, at_depth entry', async () => {
    let targets: Array<{ index: number; id: string | undefined; slot: string }> = [];
    let details: ReadonlyArray<LaidDetail | undefined> = [];
    const observe: PresetObserver = {
      loreTargets: (list) => (targets = list.map((t) => ({ index: t.index, id: t.entry.id, slot: t.slot }))),
      layout: (d) => (details = d),
    };
    const r: AssemblyResult = await assemble({ ...input, hooks: { observe } });
    expect(r.messages.map((m) => m.content)).toEqual(['First.\nSecond.\nFalls back.', 'P: Dry.\n\nAppended.', '[Example]', 'Hi', 'Hello', '[Example]', 'Again', 'hey', 'Deep.']);
    // Slots in the assembler's order: before_character, after_scenario, personality_append, then at_depth.
    expect(targets).toEqual([
      { index: 0, id: 'one', slot: 'before_character' },
      { index: 1, id: 'empty', slot: 'before_character' },
      { index: 2, id: 'two', slot: 'before_character' },
      { index: 3, id: 'moved', slot: 'after_scenario' },
      { index: 4, id: 'app', slot: 'personality_append' },
      { index: 5, id: 'deep', slot: 'at_depth' },
    ]);
    const ids = (d: LaidDetail | undefined) => (d && 'lore' in d ? { lore: d.lore.map((e) => [e.id, (e as { binding?: string }).binding ?? null]) } : d);
    expect(details.map(ids)).toEqual([
      // The empty entry is left out of the text (§6.3), so the origin does not list it; the fallen-back entry follows.
      { lore: [['one', null], ['two', 'book'], ['moved', null]] },
      { lore: [['app', null]] },
      { examples: 'ex', dialogue: 0, separator: true },
      { examples: 'ex', dialogue: 0, message: 0 },
      { examples: 'ex', dialogue: 0, message: 1 },
      { examples: 'ex', dialogue: 1, separator: true },
      { examples: 'ex', dialogue: 1, message: 0 },
      undefined,
      { lore: [['deep', null]] },
    ]);
  });

  test('with no observer the result is the same', async () => {
    const a = await assemble(input);
    const b = await assemble({ ...input, hooks: { observe: { loreTargets: () => {}, layout: () => {} } } });
    expect(canonicalJson(b)).toBe(canonicalJson(a));
  });

  // Trace 0.3 draft §2.5: `{block, lore}` "lists the entries whose text it carries". A message that carries none of
  // the source text lists no entry.
  test('no lore listed for a content that never reads source, or for keep_empty over a source of whitespace', async () => {
    const w = clean({
      blocks: [
        { id: 'wrap', source: { from: 'lore', anchor: 'before_character' }, content: 'Fixed text only.' },
        { id: 'kept', source: { from: 'lore', anchor: 'after_character' }, keep_empty: true },
        { id: 'reads', source: { from: 'lore', anchor: 'before_scenario' }, content: '[{{ source }}]' },
        { id: 'history', source: { from: 'history' } },
      ],
    });
    let details: ReadonlyArray<LaidDetail | undefined> = [];
    const r = await assemble({
      loaded: w,
      card: { name: 'Mara' },
      persona: { name: 'Ilya' },
      history: [{ id: 'h0', role: 'user', content: 'hi' }],
      model: {},
      gen: { type: 'normal' },
      seed: '1',
      lore: {
        anchors: {
          before_character: [{ id: 'hidden', content: 'Not in the output.' }],
          after_character: [{ id: 'blank', content: '   ' }],
          before_scenario: [{ id: 'shown', content: 'In the output.' }],
        },
      },
      hooks: { observe: { layout: (d) => (details = d) } },
    });
    expect(r.messages.map((m) => m.content)).toEqual(['Fixed text only.', '', '[In the output.]', 'hi']);
    const ids = (d: LaidDetail | undefined) => (d && 'lore' in d ? d.lore.map((e) => e.id) : d);
    expect(details.map(ids)).toEqual([undefined, undefined, ['shown'], undefined]);
  });
});

// ---------------------------------------------------------------------------------------------------- the Lantern case

describe('the vendored Lantern case with and without observers', () => {
  const file = join(import.meta.dir, '../fixtures/mors/tests/preset/cases/lantern.case.json');
  const strip = (r: Awaited<ReturnType<typeof runCaseFile>>) => canonicalJson({ errors: r.errors, differences: r.differences, assembly: r.run?.assembly, commit: r.run?.commit, diagnostics: r.run?.diagnostics });

  test('same run, and every observer that has data fires', async () => {
    const counts: Record<string, number> = { transform: 0, captureWhen: 0, heldPick: 0, loreTargets: 0, layout: 0 };
    const observe: PresetObserver = {
      transform: () => counts.transform!++,
      captureWhen: () => counts.captureWhen!++,
      heldPick: () => counts.heldPick!++,
      loreTargets: () => counts.loreTargets!++,
      layout: () => counts.layout!++,
    };
    const { defaultCaseHooks } = await import('../../src/mors/preset/case.ts');
    const plain = await runCaseFile(file);
    const watched = await runCaseFile(file, { ...defaultCaseHooks(), observe });
    expect(watched.differences).toEqual([]);
    expect(strip(watched)).toBe(strip(plain));
    // Lantern: sign_prompt_trim on m0 (prompt), ellipsis (stored) and sign_card (display) on the reply; no capture has a
    // `when`, no pick is held; two lore targets; one layout.
    expect(counts).toEqual({ transform: 3, captureWhen: 0, heldPick: 0, loreTargets: 1, layout: 1 });
  });
});

// ---------------------------------------------------------------------------------------------------- tools/trace03

describe('tools/trace03 on the Lantern case (the mapper uses every observer that has data)', () => {
  const file = join(import.meta.dir, '../fixtures/mors/tests/preset/cases/lantern.case.json');
  const casesDir = join(import.meta.dir, '../fixtures/mors/tests/preset/cases');
  const pos0 = { line: 1, col: 1, offset: 0 };

  test('the mapped turn: inputs by Annex A, no placeholders but turn.id, cheap §7 checks', async () => {
    const { traceCaseFile } = await import('../../tools/trace03/map.ts');
    const { checks } = await import('../../tools/trace03/checks.ts');
    const r = await traceCaseFile(file);
    const doc = r.doc as Record<string, any>;
    const t = doc.turns[0];
    const a = t.assembly;
    expect(a.messages[3].origin).toEqual({ block: 'lore_before', lore: [{ binding: 'input', entry: 'sallow_point' }] });
    expect(a.messages[8].origin).toEqual({ examples: 'examples', dialogue: 0, separator: true });
    expect(a.messages[13].origin).toEqual({ lore: { binding: 'input', entry: 'fog' } });
    expect(a.transforms).toEqual([{ transform: 'sign_prompt_trim', effect: 'prompt', input: 'assistant', on: { message: 'm0' }, result: 'matched', matches: 1 }]);
    expect(t.commit.reads.map((x: { unit: string; path: string }) => `${x.unit}:${x.path}`)).toEqual(['when:opt.signboard', 'replace:chat.mood']);
    // aba2f60: requested_target, reasoning, reply id from the case's reply.id (FORMAT at MORS c7b9747: the vendored
    // Lantern case gives "m4"), no message_count, replayed, no transform_timeout_ms placeholder, no producer.policy,
    // nine input digests.
    expect([t.index, t.chat_length, t.target, t.requested_target, 'message_count' in t]).toEqual([4, 4, null, null, false]);
    expect(t.reply).toEqual({ message_id: 'm4' });
    expect(t.commit.reasoning).toBeNull();
    expect(doc.run.mode).toBe('replayed');
    expect(doc.run.settings).toEqual({ state_level: 'S2', allow_overrides: true, context_limit: null });
    expect('policy' in doc.producer).toBe(false);
    expect(Object.keys(doc.run.inputs).sort()).toEqual(['author_note', 'card', 'channels', 'chat', 'global', 'group', 'lore', 'memory', 'persona']);
    const ext = doc.extensions['rp-core.trace03'];
    expect(Object.keys(ext.placeholders)).toEqual(['/turns/0/id']);
    expect(ext.readings.map((x: { ref: string }) => x.ref)).toEqual(['N-31']);
    // aba2f60 §7: ref_unresolved applies to traces that claim lore only (§2.9), so the "input" binding is no finding.
    const c = checks(r.doc, r.presetValue as Record<string, any>);
    expect(c.findings).toEqual([]);
    expect(c.skipped.map((x) => x.check)).toContain('ref_unresolved');
    expect(c.warnings).toEqual([]);
  });

  test('an absent case member is digested as null (reading N-31)', async () => {
    const { runObservedDoc, mapRun } = await import('../../tools/trace03/map.ts');
    const doc = JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>;
    delete doc.author_note;
    delete doc.memory;
    delete doc.expect;
    const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc as never, dirname(file));
    const m = mapRun(caseDoc, run, observed, presetValue).doc as Record<string, any>;
    const sha = (v: unknown) => `sha256:${new Bun.CryptoHasher('sha256').update(JSON.stringify(v)).digest('hex')}`;
    expect([m.run.inputs.author_note, m.run.inputs.memory]).toEqual([sha(null), sha(null)]);
    expect(m.extensions['rp-core.trace03'].readings[0].reading).toContain('absent in this case: author_note, memory');
  });

  test('a Lantern variant: when_false grouped over targets, unmatched per transform and effect, both check sets clean', async () => {
    const { runObservedDoc, mapRun } = await import('../../tools/trace03/map.ts');
    const { checks } = await import('../../tools/trace03/checks.ts');
    const doc = JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>;
    const dir = dirname(file);
    const preset = JSON.parse(readFileSync(join(dir, doc.preset.path), 'utf8')) as Record<string, any>;
    preset.transforms = [
      ...(preset.transforms ?? []),
      // A `when` that is false on every target, in all three effects; a pattern that never matches.
      { id: 'wf', find: 'the', replace: 'THE', inputs: ['assistant', 'user'], effects: ['prompt', 'stored', 'display'], when: "chat.mood == 'zzz'" },
      { id: 'never', find: 'qqqzzz', replace: 'x', inputs: ['assistant', 'user'], effects: ['prompt', 'stored', 'display'] },
    ];
    doc.preset = { inline: preset };
    delete doc.expect;
    const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc as never, dir);
    const mapped = mapRun(caseDoc, run, observed, presetValue).doc as Record<string, any>;
    const t = mapped.turns[0];
    expect(t.assembly.when_false).toEqual([{ transform: 'wf', effect: 'prompt', on: [{ message: 'm0' }, { message: 'm1' }, { message: 'm2' }, { message: 'm3' }] }]);
    expect(t.assembly.unmatched).toEqual([{ transform: 'never', effect: 'prompt' }]);
    expect(t.commit.when_false).toEqual([
      { transform: 'wf', effect: 'stored', on: [{ reply: true }] },
      { transform: 'wf', effect: 'display', on: [{ reply: true }] },
    ]);
    // One transform listed for both effects: stored before display (reading N-38).
    expect(t.commit.unmatched).toEqual([
      { transform: 'never', effect: 'stored' },
      { transform: 'never', effect: 'display' },
    ]);
    expect(mapped.extensions['rp-core.trace03'].readings.map((x: { ref: string }) => x.ref)).toEqual(['N-31', 'N-38']);
    // The `when` reads of `wf` are identical per effect but differ in `on`, so they are not merged.
    expect(t.assembly.reads.filter((x: { transform?: string }) => x.transform === 'wf').map((x: { on: unknown; count?: number }) => [x.on, x.count ?? 1])).toEqual([
      [{ message: 'm0' }, 1],
      [{ message: 'm1' }, 1],
      [{ message: 'm2' }, 1],
      [{ message: 'm3' }, 1],
    ]);
    const c = checks(mapped, presetValue as Record<string, any>);
    expect(c.findings).toEqual([]);
  });

  test('transformPart: unmatched coexists with when_false; a when_false target alone is not unmatched', async () => {
    const { transformPart } = await import('../../tools/trace03/map.ts');
    const o = (transform: string, index: number, id: string, outcome: TransformObservation['outcome']): TransformObservation =>
      ({ effect: 'prompt', transform, index, target: { input: 'user', text: '' }, targetIndex: 0, ref: id, input: 'user', outcome, reads: { when: [], find: [], replace: [] }, prompt: { kind: 'history', input: 'user', text: '', distance: 0, index: Number(id.slice(1)), id } }) as TransformObservation;
    const p = transformPart(
      [o('half', 0, 'm0', 'when_false'), o('half', 0, 'm1', 'no_match'), o('off', 1, 'm0', 'when_false'), o('hit', 2, 'm1', 'matched')],
      (x) => ({ message: x.prompt!.id! }),
      (a, b) => a.prompt!.index - b.prompt!.index,
      ['prompt'],
    );
    expect(p.unmatched).toEqual([{ transform: 'half', effect: 'prompt' }]);
    expect(p.when_false.map((w) => w.transform)).toEqual(['half', 'off']);
    expect(p.records.map((r) => r.transform)).toEqual(['hit']);
  });

  test('budget removals: one history range; no transform record or read on a removed message (§2.5)', async () => {
    const { runObservedDoc, mapRun } = await import('../../tools/trace03/map.ts');
    const f = join(casesDir, 'hawser-budget-history-01.case.json');
    const doc = JSON.parse(readFileSync(f, 'utf8')) as Record<string, any>;
    doc.preset.inline.transforms = [...(doc.preset.inline.transforms ?? []), { id: 'all', find: '^(\\S)', replace: '$1', inputs: ['assistant', 'user'], effects: ['prompt'], when: 'true' }];
    delete doc.expect;
    const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc as never, dirname(f));
    const a = (mapRun(caseDoc, run, observed, presetValue).doc as Record<string, any>).turns[0].assembly;
    expect(a.removed).toEqual([{ kind: 'history', from: 'm1', to: 'm5', count: 5 }]);
    const kept = new Set(a.messages.filter((m: any) => 'history' in m.origin).map((m: any) => m.origin.history));
    const named = [...a.transforms.map((r: any) => r.on.message), ...a.reads.filter((r: any) => r.transform).map((r: any) => r.on.message)].filter((x) => x !== undefined);
    expect(named.length).toBeGreaterThan(0);
    expect(named.every((id: string) => kept.has(id))).toBe(true);
    expect(observed.transforms.some((x) => x.prompt?.kind === 'history' && !kept.has(x.prompt.id))).toBe(true);
  });

  test('mergeReads gives identical reads one record with count; splitStringKeys and writeTarget parse key segments', async () => {
    const { mergeReads, splitStringKeys } = await import('../../tools/trace03/map.ts');
    const { writeTarget } = await import('../../tools/trace03/checks.ts');
    const r = (path: string, value: number) => ({ block: 'b', unit: 'content', path, value, pos: pos0 });
    expect(mergeReads([r('chat.n', 1), r('chat.n', 1), r('chat.n', 2), r('chat.n', 1)])).toEqual([{ ...r('chat.n', 1), count: 3 }, r('chat.n', 2)]);
    expect(splitStringKeys('chat.inv["lamp"][2]["a\\"]b"].x')).toEqual({ path: 'chat.inv[?][2][?].x', keys: ['lamp', 'a"]b'] });
    expect(splitStringKeys('opt.muses')).toEqual({ path: 'opt.muses', keys: [] });
    expect(writeTarget('chat.m.k')).toEqual({ name: 'm', keys: ['k'] });
    expect(writeTarget('chat.m["a.b"]')).toEqual({ name: 'm', keys: ['a.b'] });
    expect(writeTarget('chat.list[2].x')).toEqual({ name: 'list', keys: ['2', 'x'] });
  });

  test('the shareable form: includes_keys false, input-root reads plain, normative diagnostic data only, test key id', async () => {
    const { traceCaseFile, TEST_KEY_ID } = await import('../../tools/trace03/map.ts');
    const r = await traceCaseFile(file, { redactKey: 'mors-trace-0.3-test-key-not-secret' });
    const doc = r.doc as Record<string, any>;
    expect([doc.run.includes_text, doc.run.includes_titles, doc.run.includes_keys, doc.run.narrator, doc.run.replayable]).toEqual([false, false, false, 'omitted', false]);
    expect(doc.run.redaction).toEqual({ method: 'hmac-sha256', key_id: TEST_KEY_ID });
    const genType = doc.turns[0].assembly.reads.find((x: { path?: string }) => x.path === 'gen.type');
    expect(genType.value).toBe('normal');
    expect(doc.turns[0].commit.reasoning).toBeNull();
    const readings = doc.extensions['rp-core.trace03'].readings.map((x: { ref: string }) => x.ref);
    expect(readings).toEqual(['N-31', 'N-40', 'N-41']);
    // No read path is quoted in the extensions under redaction.
    expect(JSON.stringify(doc.extensions)).not.toContain('chat.');
  });

  test('summarise_above: a large state value is one redaction object, measured before redaction (reading N-18)', async () => {
    const { traceCaseFile } = await import('../../tools/trace03/map.ts');
    const plain = (await traceCaseFile(file, { summariseAbove: 20 })).doc as Record<string, any>;
    expect(plain.run.summarise_above).toBe(20);
    const rumours = plain.run.start_state.chat.rumours;
    expect(Object.keys(rumours)).toEqual(['$redacted']);
    expect(rumours.$redacted).toEqual({ length: JSON.stringify(['the harbourmaster owes money']).length });
    expect(plain.run.start_state.chat.visits).toBe(2);
    const red = (await traceCaseFile(file, { summariseAbove: 20, redactKey: 'mors-trace-0.3-test-key-not-secret' })).doc as Record<string, any>;
    expect(red.run.start_state.chat.rumours.$redacted.length).toBe(rumours.$redacted.length);
    expect(typeof red.run.start_state.chat.rumours.$redacted.digest).toBe('string');
    expect(red.extensions['rp-core.trace03'].readings.map((x: { ref: string }) => x.ref)).toEqual(['N-31', 'N-18', 'N-40', 'N-41']);
  });

  test('a recorded $redacted map is written as a redaction object, also in the full form (reading N-39)', async () => {
    const { runObservedDoc, mapRun } = await import('../../tools/trace03/map.ts');
    const doc = JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>;
    doc.state.chat.rumours = [{ $redacted: { length: 3 } }];
    delete doc.expect;
    const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc as never, dirname(file));
    const m = mapRun(caseDoc, run, observed, presetValue).doc as Record<string, any>;
    const text = JSON.stringify({ $redacted: { length: 3 } });
    expect(m.run.start_state.chat.rumours).toEqual([{ $redacted: { length: text.length } }]);
    expect(m.extensions['rp-core.trace03'].readings.map((x: { ref: string }) => x.ref)).toContain('N-39');
  });

  test('compare: run.cost is an input only on a turn with a removal (§6.1 "The counter")', async () => {
    const { traceCaseFile } = await import('../../tools/trace03/map.ts');
    const { compare } = await import('../../tools/trace03/checks.ts');
    const a = (await traceCaseFile(file)).doc as Record<string, any>;
    const b = JSON.parse(JSON.stringify(a)) as Record<string, any>;
    b.run.cost = { method: 'tokenizer', tokenizer: 'other' };
    const quiet = compare(a, b);
    expect(quiet.run_inputs_differ).toEqual([]);
    expect(quiet.turns[0]!.inputs_differ).toEqual([]);
    b.turns[0].assembly.removed = [{ kind: 'history', from: 'm1', to: 'm1', count: 1 }];
    const trimmed = compare(a, b);
    expect(trimmed.turns[0]!.inputs_differ.map((d) => d.member)).toEqual(['/run/cost/tokenizer']);
  });

  test('--align copies nothing: the aligned run is the strict run, and the report lists input differences', async () => {
    const { traceCaseFile, alignmentReport } = await import('../../tools/trace03/map.ts');
    const strict = (await traceCaseFile(file)).doc as Record<string, any>;
    const example = JSON.parse(JSON.stringify(strict)) as Record<string, any>;
    const aligned = (await traceCaseFile(file, { align: example })).doc as Record<string, any>;
    const { extensions: _a, ...alignedBody } = aligned;
    const { extensions: _s, ...strictBody } = strict;
    expect(canonicalJson(alignedBody)).toBe(canonicalJson(strictBody));
    expect(alignmentReport(strict, example)).toMatchObject({ aligned: [], input_differences: [] });
    example.run.seed = '7';
    // The Lantern case's reply.id is m4 (MORS c7b9747), so another id provokes the difference.
    example.turns[0].reply = { message_id: 'm9' };
    expect(alignmentReport(strict, example).input_differences.map((d) => d.member)).toEqual(['/run/seed', '/turns/0/reply']);
  });
});

describe('tools/trace03 §7 checks and §6 comparison (aba2f60)', () => {
  const file = join(import.meta.dir, '../fixtures/mors/tests/preset/cases/lantern.case.json');
  const KEY = 'mors-trace-0.3-test-key-not-secret';
  const load = async (opts: Record<string, unknown> = {}) => {
    const { traceCaseFile } = await import('../../tools/trace03/map.ts');
    const r = await traceCaseFile(file, opts);
    return { doc: r.doc as Record<string, any>, preset: r.presetValue as Record<string, any> };
  };
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const of = (c: { findings: Array<{ check: string; at: string }> }, check: string) => c.findings.filter((f) => f.check === check).map((f) => f.at);

  test('turn_inputs: seeds, a target on a targetless generation, message_id against reply.message_id', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const d = copy(doc);
    d.run.seed = '18446744073709551616';
    d.turns[0].seed = '042';
    d.turns[0].target = 'm3';
    d.turns[0].message_id = 'other';
    expect(of(checks(d), 'turn_inputs')).toEqual(['/run/seed', '/turns/0/seed', '/turns/0/target', '/turns/0/message_id']);
    // The bound is 2^64 - 1 exactly; a regenerate may have a target; a preview's target is skipped (N-30), not judged.
    const ok = copy(doc);
    ok.run.seed = '18446744073709551615';
    ok.turns[0].generation = 'regenerate';
    ok.turns[0].target = 'm3';
    ok.turns[0].message_id = ok.turns[0].reply.message_id;
    expect(of(checks(ok), 'turn_inputs')).toEqual([]);
    ok.turns[0].generation = 'preview';
    const c = checks(ok);
    expect(of(c, 'turn_inputs')).toEqual([]);
    expect(c.skipped.some((x) => x.check === 'turn_inputs' && x.at === '/turns/0/target')).toBe(true);
  });

  test('removal_mismatch: the history range, targets on kept messages, one history item, removed example dialogues', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const a = doc.turns[0].assembly;
    const kept = a.messages.filter((m: any) => 'history' in m.origin).map((m: any) => m.origin.history);
    expect(kept).toEqual(['m0', 'm1', 'm2', 'm3']);
    // A range whose ids are not origins is fine; its inner ids are not known to the trace.
    const ok = copy(doc);
    ok.turns[0].assembly.removed = [{ kind: 'history', from: 'h0', to: 'h9', count: 10 }];
    expect(of(checks(ok), 'removal_mismatch')).toEqual([]);
    // The range ends on a kept origin (m0); the record on m0 then names an end of the range too.
    const end = copy(doc);
    end.turns[0].assembly.removed = [{ kind: 'history', from: 'h0', to: 'm0', count: 2 }];
    expect(of(checks(end), 'removal_mismatch')).toEqual(['/turns/0/assembly/messages/11/origin', '/turns/0/assembly/transforms/0/on']);
    // A transform record on a message that is no {history} or {continue} origin; two history items.
    const off = copy(doc);
    off.turns[0].assembly.transforms[0].on = { message: 'gone' };
    off.turns[0].assembly.removed = [
      { kind: 'history', from: 'h0', to: 'h1', count: 2 },
      { kind: 'history', from: 'h3', to: 'h3', count: 1 },
    ];
    expect(of(checks(off), 'removal_mismatch')).toEqual(['/turns/0/assembly/removed', '/turns/0/assembly/transforms/0/on']);
    const ex = copy(doc);
    ex.turns[0].assembly.removed = [{ kind: 'examples', index: 0 }];
    expect(of(checks(ex), 'removal_mismatch')).toEqual(['/turns/0/assembly/removed']);
  });

  test('a continue with a target: commit.template ends with the staged writes, ranges run past R, reply names the target', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc, preset } = await load();
    const d = copy(doc);
    const t = d.turns[0];
    t.generation = 'continue';
    t.target = 'm3';
    t.reply = { message_id: 'm3' };
    const n = t.assembly.messages.length;
    t.assembly.messages.push({ index: n, role: 'assistant', content: 'The lamp', origin: { continue: 'm3' } });
    const own = t.commit.commit.template;
    t.commit.commit.template = [{ op: 'set', var: 'chat.mood', value: 'held' }, ...own];
    t.commit.captures[0].ranges = t.commit.captures[0].ranges.map((r: number[]) => [r[0]! + 1000, r[1]! + 1000]);
    t.commit.stripped = t.commit.stripped.map((r: number[]) => [r[0]! + 1000, r[1]! + 1000]);
    const c = checks(d, preset);
    expect([...of(c, 'commit_mismatch'), ...of(c, 'capture_mismatch'), ...of(c, 'continue_mismatch')]).toEqual([]);
    // Not a suffix: the target's part after the new writes.
    t.commit.commit.template = [...own, { op: 'set', var: 'chat.mood', value: 'held' }];
    expect(of(checks(d, preset), 'commit_mismatch')).toEqual(['/turns/0/commit/commit/template']);
    // The same template on a normal turn must equal the writes, and the R bound applies.
    const normal = copy(d);
    normal.turns[0].generation = 'normal';
    normal.turns[0].target = null;
    normal.turns[0].reply = { message_id: 'reply' };
    normal.turns[0].assembly.messages.pop();
    const cn = checks(normal, preset);
    expect(of(cn, 'commit_mismatch')).toEqual(['/turns/0/commit/commit/template']);
    expect(of(cn, 'capture_mismatch').length).toBeGreaterThan(0);
    // The reply clause holds only when the stage is not discarded; without a target, no {continue} origin.
    const wrong = copy(d);
    wrong.turns[0].commit.commit.template = [{ op: 'set', var: 'chat.mood', value: 'held' }, ...own];
    wrong.turns[0].reply = { message_id: 'new' };
    expect(of(checks(wrong, preset), 'continue_mismatch')).toEqual(['/turns/0/reply']);
    const untargeted = copy(d);
    untargeted.turns[0].target = null;
    expect(of(checks(untargeted, preset), 'continue_mismatch')).toEqual([`/turns/0/assembly/messages/${n}`]);
  });

  test('staged_mismatch folds the staged writes over snapshot.chat (a key-path write keeps the variable whole)', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const d = copy(doc);
    const a = d.turns[0].assembly;
    a.snapshot.chat.m = { j: 1 };
    a.writes = [{ block: a.writes[0].block, target: 'chat.m.k', value: 'v', staged: true, pos: a.writes[0].pos }];
    a.staged.chat = { m: { j: 1, k: 'v' } };
    expect(of(checks(d), 'staged_mismatch')).toEqual([]);
    // The fold "from nothing" is not the rule.
    a.staged.chat = { m: { k: 'v' } };
    expect(of(checks(d), 'staged_mismatch')).toEqual(['/turns/0/assembly/staged/chat']);
    // Into a redacted variable the fold cannot be formed: skipped for that item, neither passed nor failed.
    a.snapshot.chat.m = { $redacted: { length: 7 } };
    const c = checks(d);
    expect(of(c, 'staged_mismatch')).toEqual([]);
    expect(c.skipped.some((x) => x.check === 'staged_mismatch' && x.at === '/turns/0/assembly/staged/chat')).toBe(true);
  });

  test('transform_mismatch: unmatched items are {transform, effect} objects; only a record of the same transform and effect conflicts', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc, preset } = await load();
    const d = copy(doc);
    const c = d.turns[0].commit;
    const rec = c.transforms[0];
    c.unmatched = [{ transform: rec.transform, effect: rec.effect === 'stored' ? 'display' : 'stored' }];
    c.when_false = [{ transform: rec.transform, effect: rec.effect === 'stored' ? 'display' : 'stored', on: [{ reply: true }] }];
    expect(of(checks(d, preset), 'transform_mismatch')).toEqual([]);
    c.unmatched = [{ transform: rec.transform, effect: rec.effect }, 'bare'];
    expect(of(checks(d, preset), 'transform_mismatch')).toEqual(['/turns/0/commit/unmatched/0', '/turns/0/commit/unmatched/1']);
  });

  test('redaction: input-root reads stay plain, computed string keys are [?] with keys, a test key is a warning', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc, preset } = await load({ redactKey: KEY });
    const c = checks(doc, preset);
    expect(c.findings).toEqual([]);
    expect(c.warnings.length).toBe(1);
    expect(c.warnings[0]).toContain('1a7d6d4517c9b9fa');
    const reads = doc.turns[0].assembly.reads as Array<{ path: string; value: unknown }>;
    const plain = reads.filter((r) => /^(gen\.type|gen\.group|model|time)/.test(r.path));
    expect(plain.length).toBeGreaterThan(0);
    expect(plain.every((r) => typeof r.value !== 'object' || r.value === null)).toBe(true);
    const d = copy(doc);
    const k = d.turns[0].assembly.reads.findIndex((r: { path: string }) => r.path === 'gen.type');
    d.turns[0].assembly.reads[k].value = { $redacted: { length: 6 } };
    expect(of(checks(d, preset), 'redaction')).toEqual([`/turns/0/assembly/reads/${k}/value`]);
    const j = d.turns[0].assembly.reads.findIndex((r: { path: string }) => r.path.startsWith('chat.'));
    d.turns[0].assembly.reads[k].value = 'normal';
    d.turns[0].assembly.reads[j].path = 'chat.inv["lamp"]';
    expect(of(checks(d, preset), 'redaction')).toEqual([`/turns/0/assembly/reads/${j}/path`]);
    // A bare gen read holds gen.speaker, a text (N-40): plain, it is a finding; bare model and time stay plain.
    const b = copy(doc);
    b.turns[0].assembly.reads[k] = { ...b.turns[0].assembly.reads[k], path: 'gen', value: { group: false, speaker: 'Ines', type: 'normal' } };
    expect(of(checks(b, preset), 'redaction')).toEqual([`/turns/0/assembly/reads/${k}/value`]);
    b.turns[0].assembly.reads[k] = { ...b.turns[0].assembly.reads[k], path: 'time', value: { date: '2026-12-22', time: '12:00', weekday: 'Tuesday', zone: 'UTC' } };
    expect(of(checks(b, preset), 'redaction')).toEqual([]);
    d.turns[0].assembly.reads[j].path = 'chat.inv[?]';
    d.turns[0].assembly.reads[j].keys = ['lamp'];
    expect(of(checks(d, preset), 'redaction')).toEqual([`/turns/0/assembly/reads/${j}/keys/0`]);
  });

  test('state_drift with the input files: an error at S2, info below it; skipped without them', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const snap = copy(doc.turns[0].assembly.snapshot);
    const inputs = { state: () => snap };
    expect(checks(doc).skipped.some((x) => x.check === 'state_drift')).toBe(true);
    expect(of(checks(doc, undefined, { inputs }), 'state_drift')).toEqual([]);
    const d = copy(doc);
    d.turns[0].assembly.snapshot.chat.mood = 'calm';
    expect(checks(d, undefined, { inputs }).findings.filter((f) => f.check === 'state_drift').map((f) => f.severity)).toEqual(['error']);
    d.run.settings.state_level = 'S1';
    expect(checks(d, undefined, { inputs }).findings.filter((f) => f.check === 'state_drift').map((f) => f.severity)).toEqual(['info']);
  });

  test('records: per-turn preset, start_state, the settings trio, preview commit, prompt with assembly', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const d = copy(doc);
    d.turns[0].preset = d.run.preset;
    delete d.run.preset;
    expect(of(checks(d), 'records')).toEqual([]);
    delete d.turns[0].preset;
    delete d.run.start_state;
    delete d.run.settings.context_limit;
    d.turns[0].mode = 'preview';
    d.producer.records = [...d.producer.records, 'prompt'];
    expect(of(checks(d), 'records')).toEqual(['/producer/records', '/run/start_state', '/run/settings/context_limit', '/turns/0/commit', '/turns/0/preset', '/turns/0/prompt']);
  });

  test('compare: a member one trace lacks is coverage; unavailable against ok is coverage; this spec\'s codes are informative', async () => {
    const { compare } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const b = copy(doc);
    delete b.turns[0].requested_target;
    b.turns[0].diagnostics = [...(b.turns[0].diagnostics ?? []), { code: 'replay.simulated_seed', severity: 'info' }];
    b.run.settings.transform_timeout_ms = 250;
    const r = compare(doc, b);
    expect(r.coverage.not_compared).toEqual(['/turns/0/requested_target']);
    expect([r.run_inputs_differ, r.turns[0]!.inputs_differ, r.turns[0]!.decisions]).toEqual([[], [], []]);
    expect(r.turns[0]!.decisions_follow_from_inputs).toBe(false);
    const u = copy(doc);
    u.turns[0] = { index: 4, chat_length: 4, generation: 'normal', status: 'unavailable', diagnostics: [{ code: 'turn.context_exceeded', severity: 'error' }] };
    const ru = compare(doc, u);
    expect(ru.turns[0]!.coverage).toContain('unavailable');
    expect(ru.first_divergence).toBeUndefined();
  });

  test('compare: inputs first, decisions in canonical order; blocks by place; a redaction object against a text', async () => {
    const { compare } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const b = copy(doc);
    b.turns[0].selections = { ...b.turns[0].selections, planning: !b.turns[0].selections.planning };
    b.turns[0].assembly.blocks = [b.turns[0].assembly.blocks[1], b.turns[0].assembly.blocks[0], ...b.turns[0].assembly.blocks.slice(2)];
    const r = compare(doc, b);
    expect(r.turns[0]!.inputs_differ.map((x) => x.member)).toEqual(['/turns/0/selections/planning']);
    expect(r.turns[0]!.decisions_follow_from_inputs).toBe(true);
    expect(r.turns[0]!.decisions[0]!.member.startsWith('/turns/0/assembly/blocks/0/')).toBe(true);
    expect(r.first_divergence!.member).toBe('/turns/0/selections/planning');
    // rp-core's full text against its own redacted form: not comparable without the key, equal with it.
    const red = (await load({ redactKey: KEY })).doc;
    const blind = compare(doc, red);
    const blindCount = blind.run_inputs_not_comparable.length + blind.turns[0]!.inputs_not_comparable.length + blind.turns[0]!.not_comparable.length;
    expect(blindCount).toBeGreaterThan(0);
    expect(blind.turns[0]!.decisions).toEqual([]);
    const keyed = compare(doc, red, KEY);
    expect([keyed.run_inputs_not_comparable, keyed.turns[0]!.inputs_not_comparable, keyed.turns[0]!.not_comparable, keyed.turns[0]!.decisions, keyed.turns[0]!.inputs_differ]).toEqual([[], [], [], [], []]);
    expect(Object.values(keyed.turns[0]!.wholes).every((w) => w === 'equal')).toBe(true);
    // A summarised list compares by the length of its RFC 8785 form.
    const s = copy(red);
    s.run.start_state.chat.rumours = { $redacted: { length: JSON.stringify(doc.run.start_state.chat.rumours).length + 1 } };
    expect(compare(doc, s).run_inputs_differ.map((x) => x.member)).toEqual(['/run/start_state/chat/rumours']);
  });

  test('compare: inside a value, a key one side lacks is a difference, not coverage (§6.3 "differs when a leaf differs")', async () => {
    const { compare } = await import('../../tools/trace03/checks.ts');
    const { doc } = await load();
    const snap = copy(doc);
    delete snap.turns[0].assembly.snapshot.chat.mood;
    const rs = compare(doc, snap);
    expect(rs.turns[0]!.wholes['assembly/snapshot']).toBe('differs');
    expect(rs.turns[0]!.decisions.map((d) => d.member)).toEqual(['/turns/0/assembly/snapshot/chat/mood']);
    expect(rs.coverage.not_compared).toEqual([]);
    const counted = copy(doc);
    counted.turns[0].assembly.reads[0].count = 2;
    expect(compare(counted, doc).turns[0]!.decisions.map((d) => d.member)).toEqual(['/turns/0/assembly/reads/0/count']);
    const opt = copy(doc);
    delete opt.turns[0].assembly.options[Object.keys(opt.turns[0].assembly.options)[0]!];
    expect(compare(doc, opt).turns[0]!.wholes['assembly/options']).toBe('differs');
    const after = copy(doc);
    delete after.turns[0].commit.state_after.chat[Object.keys(after.turns[0].commit.state_after.chat)[0]!];
    const ra = compare(doc, after);
    expect([ra.turns[0]!.wholes['commit/state_after'], ra.coverage.not_compared]).toEqual(['differs', []]);
  });

  test('compare: traces that summarise differently are not comparable there, not different; turn counts are inputs', async () => {
    const { compare } = await import('../../tools/trace03/checks.ts');
    const a = (await load({ redactKey: KEY })).doc;
    const b = (await load({ redactKey: KEY, summariseAbove: 20 })).doc;
    const r = compare(a, b);
    expect([r.run_inputs_differ, r.turns[0]!.decisions]).toEqual([[], []]);
    expect(r.run_inputs_not_comparable).toContain('/run/start_state/chat/rumours');
    // §6.2 step 2: different turn counts differ in their inputs.
    const two = copy(a);
    two.turns = [...two.turns, copy(two.turns[0])];
    const rc = compare(a, two);
    expect(rc.run_inputs_differ.map((d) => d.member)).toEqual(['/turns (count)']);
    expect(rc.first_divergence!.member).toBe('/turns (count)');
  });

  test('staged_mismatch under summarise_above: a chat write redacted per string against its summarised staged value is skipped', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { redactText } = await import('../../tools/trace03/map.ts');
    const { canonicalJson: cj } = await import('../../src/explain/canonical.ts');
    const { doc, preset } = await load({ redactKey: KEY });
    const long = 'the harbourmaster sold the lighthouse oil';
    const d = copy(doc);
    d.turns[0].assembly.writes.push({ block: 'setup', target: 'chat.mood', value: redactText(long, KEY), staged: true, pos: { line: 4, col: 1, offset: 300 } });
    d.turns[0].assembly.staged.chat.mood = redactText(cj(long), KEY);
    const of = (c: { findings: Array<{ check: string }> }) => c.findings.filter((f) => f.check === 'staged_mismatch');
    expect(of(checks(d, preset))).toHaveLength(1); // without summarise_above the two forms are two lengths
    d.run.summarise_above = 20;
    const c = checks(d, preset);
    expect(of(c)).toEqual([]);
    expect(c.skipped.some((x) => x.check === 'staged_mismatch' && x.at === '/turns/0/assembly/staged/chat')).toBe(true);
  });

  test('transform_mismatch: on one target and effect, input assistant before reasoning, as the mapper writes it (§2.5)', async () => {
    const { checks } = await import('../../tools/trace03/checks.ts');
    const { transformPart } = await import('../../tools/trace03/map.ts');
    const { doc, preset } = await load();
    const p = copy(preset);
    p.transforms = [
      { id: 'r0', name: 'r0', find: 'x', replace: 'y', inputs: ['reasoning'], effects: ['stored'] },
      { id: 'a1', name: 'a1', find: 'x', replace: 'y', inputs: ['assistant'], effects: ['stored'] },
    ];
    const ob = (transform: string, index: number, input: string) => ({ transform, index, effect: 'stored', input, outcome: 'matched', matches: 1, reads: { when: [], find: [], replace: [] } });
    const order = ['assistant', 'reasoning'];
    const cp = transformPart([ob('r0', 0, 'reasoning'), ob('a1', 1, 'assistant')] as never, () => ({ reply: true }), (x, y) => order.indexOf(x.input as string) - order.indexOf(y.input as string), ['stored', 'display']);
    expect(cp.records.map((r) => r.transform)).toEqual(['a1', 'r0']);
    const d = copy(doc);
    Object.assign(d.turns[0].commit, { transforms: cp.records, unmatched: [], when_false: [] });
    expect(checks(d, p).findings.filter((f) => f.check === 'transform_mismatch')).toEqual([]);
    d.turns[0].commit.transforms = [...cp.records].reverse();
    expect(checks(d, p).findings.filter((f) => f.check === 'transform_mismatch').map((f) => f.message)).toEqual(['on one target and effect, a record with input reasoning comes before one with input assistant']);
  });

  test('the mapper: reasoning null when nothing is stored; reply.id; the N-3 reading; lone surrogates scrubbed', async () => {
    const { runObservedDoc, mapRun, redactText } = await import('../../tools/trace03/map.ts');
    const base = JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>;
    delete base.expect;
    const map = async (doc: Record<string, any>, opts: Record<string, unknown> = {}) => {
      const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc as never, dirname(file));
      return mapRun(caseDoc, run, observed, presetValue, opts).doc as Record<string, any>;
    };
    const withReasoning = copy(base);
    withReasoning.reply = { ...withReasoning.reply, reasoning: 'thinking about fog', id: 'r9' };
    const committed = await map(withReasoning);
    expect(committed.turns[0].commit.reasoning).toEqual({ R: 'thinking about fog', stored: 'thinking about fog', display: 'thinking about fog' });
    expect(committed.turns[0].reply).toEqual({ message_id: 'r9' });
    const quiet = copy(withReasoning);
    quiet.gen = { ...(quiet.gen ?? {}), type: 'quiet' };
    const q = await map(quiet);
    expect([q.turns[0].commit.status, q.turns[0].commit.reasoning, q.turns[0].reply]).toEqual(['discarded', { R: 'thinking about fog', stored: null, display: null }, null]);
    expect(q.extensions['rp-core.trace03'].readings.map((x: { ref: string }) => x.ref)).toContain('N-3');
    // §3.7: a lone surrogate becomes U+FFFD before the length and the digest.
    const lone = copy(base);
    lone.reply = { ...lone.reply, text: `fog \ud800 ahead` };
    const red = await map(lone, { redactKey: KEY });
    expect(red.turns[0].commit.R).toEqual(redactText('fog \ufffd ahead', KEY));
  });

  test('the $redacted escape: a summarised or whole-redacted value is measured and digested as recorded', async () => {
    const { runObservedDoc, mapRun, redactText } = await import('../../tools/trace03/map.ts');
    const { canonicalJson: cj } = await import('../../src/explain/canonical.ts');
    const doc = JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>;
    const recorded = { note: { $redacted: { length: 3 } } };
    doc.state.chat.rumours = recorded;
    delete doc.expect;
    const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc as never, dirname(file));
    const red = mapRun(caseDoc, run, observed, presetValue, { redactKey: KEY }).doc as Record<string, any>;
    expect(red.run.start_state.chat.rumours).toEqual(redactText(cj(recorded), KEY));
    const sum = mapRun(caseDoc, run, observed, presetValue, { redactKey: KEY, summariseAbove: 10 }).doc as Record<string, any>;
    expect(sum.run.start_state.chat.rumours).toEqual(redactText(cj(recorded), KEY));
  });

  test('state_drift runs on a continue with a target (map.ts caseInputs, the rule suite.ts uses)', async () => {
    const { traceCaseFile, caseInputs } = await import('../../tools/trace03/map.ts');
    const { checks } = await import('../../tools/trace03/checks.ts');
    const r = await traceCaseFile(join(dirname(file), 'ledger-continue.case.json'));
    const inputs = caseInputs(r.caseDoc, r.loaded);
    expect(inputs.state((r.doc as Record<string, any>).turns[0], 0)).toBeDefined();
    const c = checks(r.doc, r.presetValue as Record<string, any>, { inputs });
    expect(c.findings.filter((f) => f.check === 'state_drift')).toEqual([]);
    expect(c.skipped.some((x) => x.check === 'state_drift')).toBe(false);
  });

  test('schemaFailure gives check schema; narrator "omitted": narrator text is plain is a finding; size counts when_false targets', async () => {
    const { checks, schemaFailure } = await import('../../tools/trace03/checks.ts');
    const { measure } = await import('../../tools/trace03/size.ts');
    expect(schemaFailure([{ path: '/turns/0', message: 'must have required property index' }]).findings).toEqual([{ check: 'schema', at: '/turns/0', message: 'must have required property index', severity: 'error' }]);
    const { doc } = await load();
    const d = copy(doc);
    d.run.narrator = 'omitted';
    d.turns[0].assembly.messages[0].visibility = 'narrator';
    const c = checks(d);
    expect(c.findings.filter((f) => f.check === 'redaction').map((f) => f.at)).toEqual(['/turns/0/assembly/messages/0/content']);
    expect(c.skipped.some((x) => x.check === 'redaction' && x.why.includes('narrator "omitted"'))).toBe(true);
    const w = copy(doc);
    w.turns[0].assembly.removed = [{ kind: 'history', from: 'm1', to: 'm1', count: 1 }];
    w.turns[0].assembly.when_false = [{ transform: 'sign_prompt_trim', effect: 'prompt', on: [{ message: 'm0' }, { message: 'm1' }] }];
    const m = measure(w, ['m0', 'm1', 'm2', 'm3']);
    expect(m.members['assembly transform records/reads/when_false on removed messages']).toBeGreaterThan(0);
  });
  test('promptKindOrder: lore first, then history and the continue partial by index, antisymmetric for any input order', async () => {
    const { promptKindOrder } = await import('../../tools/trace03/map.ts');
    const h = (i: number) => ({ kind: 'history' as const, index: i });
    const partial = { kind: 'continue' as const, index: 4 };
    const lore = { kind: 'lore' as const, index: 0 };
    expect(Math.sign(promptKindOrder(h(0), partial)!)).toBe(-1);
    expect(Math.sign(promptKindOrder(partial, h(0))!)).toBe(1);
    expect(promptKindOrder(lore, partial)).toBe(-1);
    expect(promptKindOrder(partial, lore)).toBe(1);
    expect(promptKindOrder(lore, { kind: 'lore', index: 3 })).toBeUndefined();
    // Unsorted input (the partial first) still sorts the partial after the history.
    const obs = [partial, h(2), h(0), lore];
    expect(obs.sort((a, b) => promptKindOrder(a, b) ?? 0).map((o) => `${o.kind}:${o.index}`)).toEqual(['lore:0', 'history:0', 'history:2', 'continue:4']);
  });
});
