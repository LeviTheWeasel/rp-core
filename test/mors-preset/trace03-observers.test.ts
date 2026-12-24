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
    // aba2f60: requested_target, reasoning, reply id "reply" (the vendored case has no reply.id), no message_count,
    // replayed, no transform_timeout_ms placeholder, no producer.policy, nine input digests.
    expect([t.index, t.chat_length, t.target, t.requested_target, 'message_count' in t]).toEqual([4, 4, null, null, false]);
    expect(t.reply).toEqual({ message_id: 'reply' });
    expect(t.commit.reasoning).toBeNull();
    expect(doc.run.mode).toBe('replayed');
    expect(doc.run.settings).toEqual({ state_level: 'S2', allow_overrides: true, context_limit: null });
    expect('policy' in doc.producer).toBe(false);
    expect(Object.keys(doc.run.inputs).sort()).toEqual(['author_note', 'card', 'channels', 'chat', 'global', 'group', 'lore', 'memory', 'persona']);
    const ext = doc.extensions['rp-core.trace03'];
    expect(Object.keys(ext.placeholders)).toEqual(['/turns/0/id']);
    expect(ext.readings.map((x: { ref: string }) => x.ref)).toEqual(['N-31']);
    const c = checks(r.doc, r.presetValue as Record<string, any>);
    expect([...new Set(c.findings.map((f) => f.check))]).toEqual(['ref_unresolved']);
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
    expect([...new Set(c.findings.map((f) => f.check))]).toEqual(['ref_unresolved']);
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
    example.turns[0].reply = { message_id: 'm4' };
    expect(alignmentReport(strict, example).input_differences.map((d) => d.member)).toEqual(['/run/seed', '/turns/0/reply']);
  });
});
