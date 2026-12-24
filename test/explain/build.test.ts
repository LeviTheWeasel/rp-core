// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The trace turn builder (D-247, D-249, D-250, D-258, D-263): complete accounting (one decision per
// entry of every book read, books in source order, entries in book order, routed entries included),
// deliveries from the destination log with the message they landed in (or the prefill),
// placement.delivery(ies), dropped entries, the drift check with its causes, unavailable turns,
// run.books with settings and shadowed books, the document's cost scale and the lone-surrogate
// scrub, and the output helpers (run.filter, no titles). Every document built here validates
// against the vendored schema.
import { describe, expect, test } from 'bun:test';
import type { Character, LoreEntry } from '../../src/formats/native.ts';
import {
  buildTrace,
  buildTraceTurn,
  mergeBooks,
  shadowedDiagnostics,
  traceBooks,
  UNAVAILABLE_CODES,
  unavailableTurn,
  type TraceTurnInput,
} from '../../src/explain/build.ts';
import { canonicalTrace } from '../../src/explain/canonical.ts';
import { selectEntry, withoutTitles } from '../../src/explain/output.ts';
import { traceProducer } from '../../src/explain/producer.ts';
import type { TraceBook, TraceDecision, TraceRun, TraceTurn } from '../../src/explain/types.ts';
import { entryLabel, runLore } from '../../src/lore/engine.ts';
import { assemble, budgetUnits, type AssembleInput, type AssembleResult } from '../../src/prompt/assemble.ts';
import { loreSources } from '../../src/prompt/assemble/lore.ts';
import { CHARS_COUNTER } from '../../src/prompt/tokens.ts';
import { always, entry, input, longView, MIRA, ok, source } from '../prompt-m2/fixtures.ts';
import { validateTrace } from './schema-helper.ts';

type Ok = Extract<AssembleResult, { ok: true }>;

const CARD: Character = {
  ...MIRA,
  book: { name: 'Mira notes', entries: [always('c1', { content: 'Mira keeps a lamp.' }), entry('c2', { keys: ['nothing-here'] })] },
};

const HARBOR: LoreEntry[] = [
  entry('mill', { keys: ['map'], content: 'The old mill.', position: 'after' }),
  entry('off', { keys: ['map'], enabled: false }),
  entry('fog', { keys: ['fog'] }),
  always('router', { content: '' }),
  always('secret', { content: 'A hidden door.', position: { outlet: 'hidden' } }),
  always('deep', { content: 'Salt in the air.', position: { depth: 1, role: 'user' } }),
  always('never', { probability: 0 }),
  always('rain', { groups: ['weather'] }),
  always('storm', { groups: ['weather'] }),
  always('huge', { content: 'x'.repeat(40000), order: 1 }),
];

function run(over: Partial<AssembleInput> = {}): { asm: Ok; base: AssembleInput } {
  const base = input({ view: longView(), cast: { character: CARD, persona: input().cast.persona! }, lorebooks: [source('harbor', HARBOR, { name: 'Harbor' })], ...over });
  return { asm: ok(assemble({ ...base, explain: true })), base };
}

function turnFrom(asm: Ok, base: AssembleInput, more: Partial<TraceTurnInput> = {}): TraceTurn {
  const factor = asm.loreUse?.factor ?? 1;
  return buildTraceTurn({
    index: 5,
    messageId: 'a3',
    chatLength: 6,
    generation: 'normal',
    seed: 42,
    sources: loreSources(base.cast, base.lorebooks),
    verdicts: asm.verdicts ?? [],
    ...(asm.lorePasses !== undefined ? { passes: asm.lorePasses } : {}),
    fired: asm.loreFired ?? [],
    ...(asm.trace.lore.unsent ? { unsent: asm.trace.lore.unsent } : {}),
    ...(asm.loreUnplacedEmpty ? { unplacedEmpty: asm.loreUnplacedEmpty } : {}),
    destinations: asm.loreDestinations ?? [],
    srcs: asm.messages.map((m) => m.src),
    budget: { limit: asm.trace.lore.budget, used: asm.loreUse?.used ?? 0 },
    units: (text) => budgetUnits(text, CHARS_COUNTER, factor),
    withText: false,
    ...more,
  });
}

function docOf(turns: TraceTurn[], books: TraceBook[], withText = false, more: Partial<TraceRun> = {}) {
  return buildTrace(traceProducer(), { mode: 'preview', seed: '0', books, cost: { method: 'chars' }, includes_text: withText, ...more }, turns);
}

const byId = (t: TraceTurn, id: string): TraceDecision => t.entries.find((d) => d.ref.entry === id)!;

describe('buildTraceTurn', () => {
  test('complete accounting: one decision per entry, books in source order, entries in book order', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base);
    const sources = loreSources(base.cast, base.lorebooks);
    expect(t.entries.map((d) => `${d.ref.binding}:${d.ref.entry}`)).toEqual(sources.flatMap((s) => s.book.entries.map((e) => entryLabel(s.key, e.id))));
    expect(t.entries.map((d) => d.ref.binding)).toEqual(['@card', '@card', ...HARBOR.map(() => 'harbor')]);
    const books = traceBooks(sources, asm.trace.loreHashes);
    expect(books.map((b) => [b.binding, b.scope, b.entries, b.settings])).toEqual([
      ['@card', 'card', 2, { scan_depth: 2, recursion: true }],
      ['harbor', 'session', HARBOR.length, { scan_depth: 2, recursion: true }],
    ]);
    expect(books.every((b) => /^[0-9a-f]{16}$/.test(b.revision ?? ''))).toBe(true);
    expect(t.message_count).toBe(asm.messages.length);
    expect(t.status).toBeUndefined();
    expect(validateTrace(docOf([t], books))).toEqual([]);
  });

  test('each stage and result maps as D-248 says', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base);
    expect(byId(t, 'c1')).toMatchObject({ result: 'delivered', via: 'constant', placement: { status: 'bound', requested: { anchor: 'before_character' } } });
    expect(byId(t, 'c2')).toMatchObject({ result: 'stopped', stopped_at: 'match', reason: 'no_key_match' });
    expect(byId(t, 'mill')).toMatchObject({ result: 'delivered', via: 'key', matched_keys: ['map'], placement: { requested: { anchor: 'after_character' } } });
    expect(byId(t, 'off')).toMatchObject({ result: 'stopped', stopped_at: 'eligibility', reason: 'disabled' });
    expect(byId(t, 'router')).toMatchObject({ result: 'fired_empty', via: 'constant', placement: { status: 'empty' } });
    expect(byId(t, 'secret')).toMatchObject({
      result: 'stopped',
      stopped_at: 'placement',
      reason: 'unbound_outlet',
      via: 'constant',
      placement: { status: 'unbound', requested: { anchor: 'named', outlet: 'hidden' } },
    });
    expect(byId(t, 'deep')).toMatchObject({ result: 'delivered', placement: { requested: { anchor: 'at_depth', depth: 1, role: 'user' } } });
    expect(byId(t, 'never')).toMatchObject({ result: 'stopped', stopped_at: 'selection', reason: 'chance', via: 'constant' });
    expect(byId(t, 'never').roll).toBeUndefined();
    const lost = [byId(t, 'rain'), byId(t, 'storm')].filter((d) => d.result === 'stopped');
    expect(lost).toHaveLength(1);
    expect(lost[0]).toMatchObject({ stopped_at: 'selection', reason: 'group_lost', group: { name: 'weather' } });
    expect(byId(t, 'huge')).toMatchObject({ result: 'stopped', stopped_at: 'admission', reason: 'budget_cut', via: 'constant' });
    // Trace 0.2 rev 2 §2: left is the room when it was tried, limit − used (huge is tried last, so used is final).
    expect(byId(t, 'huge').cost?.left).toBe(asm.trace.lore.budget - asm.loreUse!.used);
    expect(t.budget).toMatchObject({ limit: asm.trace.lore.budget, used: asm.loreUse!.used, overflowed: true });
    expect(t.passes).toBe(asm.lorePasses!);
    expect(t.seed).toBe('42');
    // No text without --with-text, anywhere in the turn.
    expect(JSON.stringify(t)).not.toContain('hidden door');
    expect(JSON.stringify(t)).not.toContain('old mill');
  });

  test('deliveries: one per destination, the message it landed in, placement.delivery at the first', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base);
    const dests = asm.loreDestinations!;
    expect(t.deliveries).toHaveLength(dests.length);
    t.deliveries.forEach((d, i) => {
      expect(d.index).toBe(i);
      const dest = dests[i]!;
      expect(d.entries).toEqual(dest.refs.map((r) => ({ binding: r.book, entry: r.id })));
      expect(d.units).toBe(budgetUnits(dest.text, CHARS_COUNTER, asm.loreUse!.factor));
      expect(asm.messages[d.message!]!.src.split('+')).toContain(dest.src);
    });
    for (const d of t.entries) {
      if (d.result !== 'delivered') continue;
      const at = d.placement!.delivery!;
      expect(t.deliveries[at]!.entries).toContainEqual(d.ref);
      expect(t.deliveries.findIndex((x) => x.entries.some((r) => r.binding === d.ref.binding && r.entry === d.ref.entry))).toBe(at);
    }
    // The depth entry lands in its own message.
    const deep = t.deliveries[byId(t, 'deep').placement!.delivery!]!;
    expect(deep.at).toEqual({ anchor: 'at_depth', depth: 1, role: 'user' });
    expect(t.diagnostics ?? []).toEqual([]);
  });

  test('--with-text: text on delivered and fired-empty decisions only', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base, { withText: true });
    expect(byId(t, 'mill').text).toBe('The old mill.');
    expect(byId(t, 'router').text).toBe('');
    expect(byId(t, 'secret').text).toBeUndefined();
    expect(byId(t, 'huge').text).toBeUndefined();
    expect(byId(t, 'fog').text).toBeUndefined();
    expect(validateTrace(docOf([t], traceBooks(loreSources(base.cast, base.lorebooks)), true))).toEqual([]);
  });

  test('a src that is not sent exactly once: no message, a warning; the prefill: in prefill, no message, no diagnostic', () => {
    const { asm, base } = run();
    const dests = asm.loreDestinations!;
    const first = dests[0]!;
    const t = turnFrom(asm, base, {
      destinations: [{ ...first, src: 'gone' }, { ...first, src: 'prefill' }, ...dests.slice(1)],
      srcs: [...asm.messages.map((m) => m.src)],
    });
    expect(t.deliveries[0]!.message).toBeUndefined();
    expect(t.deliveries[0]!.in).toBeUndefined();
    expect(t.deliveries[1]!.message).toBeUndefined();
    expect(t.deliveries[1]!.in).toBe('prefill');
    expect(t.deliveries.slice(2).every((d) => d.in === undefined && d.message !== undefined)).toBe(true);
    expect(t.diagnostics).toEqual([expect.objectContaining({ code: 'delivery.message_unknown', severity: 'warning', ref: t.deliveries[0]!.entries[0] })]);
    // Its entries landed in both, so both deliveries are theirs.
    const firstRef = t.deliveries[0]!.entries[0]!;
    expect(t.entries.find((d) => d.ref.entry === firstRef.entry)!.placement).toMatchObject({ delivery: 0, deliveries: [0, 1] });
    const twice = turnFrom(asm, base, { srcs: [...asm.messages.map((m) => m.src), ...asm.messages.map((m) => m.src)] });
    expect(twice.deliveries.every((d) => d.message === undefined)).toBe(true);
    expect(validateTrace(docOf([t, twice], []))).toEqual([]);
  });

  test('a fired entry no destination names was dropped: stopped at placement, no diagnostic', () => {
    const { asm, base } = run();
    const sent = turnFrom(asm, base).entries.filter((d) => d.result === 'delivered').map((d) => d.ref.entry);
    expect(sent.length).toBeGreaterThan(0);
    const t = turnFrom(asm, base, { destinations: [] });
    expect(t.entries.filter((d) => d.result === 'delivered')).toEqual([]);
    for (const id of sent) {
      expect(byId(t, id)).toMatchObject({ result: 'stopped', stopped_at: 'placement', reason: 'dropped', placement: { status: 'dropped' } });
      expect(byId(t, id).placement!.delivery).toBeUndefined();
    }
    expect(byId(t, 'mill').via).toBe('key');
    expect(t.diagnostics).toBeUndefined();
    expect(validateTrace(docOf([t], []))).toEqual([]);
  });

  test('one entry in several deliveries: placement.deliveries lists all, delivery is the first', () => {
    const { asm, base } = run();
    const dests = asm.loreDestinations!;
    const mill = dests.findIndex((d) => d.refs.some((r) => r.id === 'mill'));
    // The mill's bucket used a second time (an outlet named in two blocks gives two records).
    const t = turnFrom(asm, base, { destinations: [...dests, dests[mill]!] });
    expect(byId(t, 'mill').placement).toMatchObject({ status: 'bound', delivery: mill, deliveries: [mill, dests.length] });
    expect(byId(t, 'deep').placement!.deliveries).toBeUndefined();
    expect(validateTrace(docOf([t], []))).toEqual([]);
  });

  test('a blank outlet name: stopped at placement, unbound_outlet, not dropped', () => {
    // ST position 7 without outletName: no {{outlet::}} can name it, so its text goes nowhere
    // (assemble's unsent list holds named outlets only). An empty text in such an outlet is the same unbound stop
    // (rev6: the unbound stop comes before fired_empty, as in the portable lore case; Lore §5.1).
    const book = [...HARBOR, always('blank', { content: 'Blank outlet.', position: { outlet: '  ' } }), always('blank0', { content: '', position: { outlet: '' } })];
    const { asm, base } = run({ lorebooks: [source('harbor', book, { name: 'Harbor' })] });
    const t = turnFrom(asm, base, { withText: true });
    expect(byId(t, 'blank')).toMatchObject({
      result: 'stopped',
      stopped_at: 'placement',
      reason: 'unbound_outlet',
      via: 'constant',
      placement: { requested: { anchor: 'other' }, status: 'unbound' },
    });
    expect(byId(t, 'blank').text).toBeUndefined();
    expect(byId(t, 'blank0')).toMatchObject({ result: 'stopped', stopped_at: 'placement', reason: 'unbound_outlet', placement: { requested: { anchor: 'other' }, status: 'unbound' } });
    expect(byId(t, 'blank0').text).toBeUndefined();
    expect(t.deliveries.some((d) => d.entries.some((r) => r.entry === 'blank'))).toBe(false);
    expect(validateTrace(docOf([t], traceBooks(loreSources(base.cast, base.lorebooks)), true))).toEqual([]);
  });

  test('an empty entry in an outlet nothing names or a slot nothing holds: the unbound stop, as its non-empty sibling (rev6, Lore §5.1)', () => {
    // assemble's trace.lore.unsent (stored, drift, lore_unsent) still leaves empty entries out; the explain-only
    // loreUnplacedEmpty carries them to the trace.
    const book = [
      ...HARBOR,
      always('e_out', { content: '', position: { outlet: 'nowhere' } }),
      always('t_out', { content: 'Text.', position: { outlet: 'nowhere' } }),
      always('e_slot', { content: '', position: 'examples_before' }),
      always('t_slot', { content: 'Text two.', position: 'examples_before' }),
    ];
    // The examples block switched off, so nothing holds {{lore::examples_before}}.
    const preset = input().preset;
    const blocks = preset.blocks.map((b) => (b.id === 'examples' ? { ...b, enabled: false } : b));
    const { asm, base } = run({ preset: { ...preset, blocks }, lorebooks: [source('harbor', book, { name: 'Harbor' })] });
    expect(asm.trace.lore.unsent).toEqual({ 'harbor:secret': '{{outlet::hidden}}', 'harbor:t_out': '{{outlet::nowhere}}', 'harbor:t_slot': '{{lore::examples_before}}' });
    expect(asm.loreUnplacedEmpty).toEqual({ 'harbor:e_out': '{{outlet::nowhere}}', 'harbor:e_slot': '{{lore::examples_before}}' });
    expect(asm.notices.find((n) => n.code === 'lore_unsent')?.message).toStartWith('3 lore entries');
    const t = turnFrom(asm, base, { withText: true });
    const outlet = { result: 'stopped', stopped_at: 'placement', reason: 'unbound_outlet', placement: { requested: { anchor: 'named', outlet: 'nowhere' }, status: 'unbound' } };
    const slot = { result: 'stopped', stopped_at: 'placement', reason: 'unbound_slot', placement: { status: 'unbound' } };
    expect(byId(t, 't_out')).toMatchObject(outlet);
    expect(byId(t, 'e_out')).toMatchObject(outlet);
    expect(byId(t, 't_slot')).toMatchObject(slot);
    expect(byId(t, 'e_slot')).toMatchObject(slot);
    expect(byId(t, 'e_out').text).toBeUndefined();
    // Without the map (an older caller) the empty entry stays fired_empty.
    expect(byId(turnFrom(asm, base, { unplacedEmpty: {} }), 'e_out')).toMatchObject({ result: 'fired_empty', placement: { status: 'empty' } });
    // No explain, no map.
    expect(ok(assemble({ ...base, explain: false })).loreUnplacedEmpty).toBeUndefined();
    expect(validateTrace(docOf([t], traceBooks(loreSources(base.cast, base.lorebooks)), true))).toEqual([]);
  });

  test('drift: trace.inputs_changed names added and missing refs, with the cause', () => {
    const { asm, base } = run();
    const same = turnFrom(asm, base, { stored: { fired: asm.trace.lore.fired, ...(asm.trace.lore.unsent ? { unsent: asm.trace.lore.unsent } : {}) } });
    expect(same.diagnostics).toBeUndefined();
    // Stored: 'fog' was delivered then, 'mill' was not; the secret's unsent entry never counts.
    const stored = [...asm.trace.lore.fired.filter((f) => f.id !== 'mill'), { book: 'harbor', id: 'fog', why: 'key' }];
    const t = turnFrom(asm, base, {
      stored: { fired: stored, unsent: asm.trace.lore.unsent ?? {}, cause: 'Since this answer was written, lorebook harbor changed.', causes: ['book:harbor', 'book:harbor', 'preset'] },
    });
    expect(t.diagnostics).toHaveLength(1);
    const d = t.diagnostics![0]!;
    expect(d).toMatchObject({ code: 'trace.inputs_changed', severity: 'warning', data: { cause: ['book:harbor', 'preset'] } });
    expect(d.message).toContain('delivered now but not then: harbor:mill');
    expect(d.message).toContain('delivered then but not now: harbor:fog');
    expect(d.message).toContain('lorebook harbor changed');
    // No named cause: no data.
    const plain = turnFrom(asm, base, { stored: { fired: stored, unsent: asm.trace.lore.unsent ?? {} } });
    expect(plain.diagnostics![0]!.data).toBeUndefined();
    expect(validateTrace(docOf([t, plain], []))).toEqual([]);
  });

  test('routed Compendium entries: eligibility routed in book order (switched off: disabled), whole book counted', () => {
    // The lore run reads the book without 'fog' and 'off' (the Compendium took them); the trace walks it as bound.
    const read = HARBOR.filter((e) => e.id !== 'fog' && e.id !== 'off');
    const { asm, base } = run({ lorebooks: [source('harbor', read, { name: 'Harbor' })] });
    const whole = { name: 'Harbor', entries: HARBOR };
    const t = turnFrom(asm, base, { routedFrom: { harbor: whole } });
    expect(t.entries.filter((d) => d.ref.binding === 'harbor').map((d) => d.ref.entry)).toEqual(HARBOR.map((e) => e.id));
    expect(byId(t, 'fog')).toEqual({ ref: { binding: 'harbor', entry: 'fog' }, result: 'stopped', stopped_at: 'eligibility', reason: 'routed' });
    expect(byId(t, 'off')).toMatchObject({ result: 'stopped', stopped_at: 'eligibility', reason: 'disabled' });
    expect(byId(t, 'mill')).toMatchObject({ result: 'delivered' });
    // No deliveries name a routed entry; no diagnostic counts them any more.
    expect(t.deliveries.some((d) => d.entries.some((r) => r.entry === 'fog'))).toBe(false);
    expect(t.diagnostics).toBeUndefined();
    const sources = loreSources(base.cast, base.lorebooks);
    const books = traceBooks(sources, asm.trace.loreHashes, { routedFrom: { harbor: whole } });
    expect(books.find((b) => b.binding === 'harbor')!.entries).toBe(HARBOR.length);
    expect(validateTrace(docOf([t], books))).toEqual([]);
    // A routed entry's title rides along.
    const titled = turnFrom(asm, base, { routedFrom: { harbor: { ...whole, entries: HARBOR.map((e) => (e.id === 'fog' ? { ...e, title: 'Fog Bank' } : e)) } } });
    expect(byId(titled, 'fog').title).toBe('Fog Bank');
  });

  test('cost_scale rides on the turn until buildTrace drops the ones equal to run.cost.scale', () => {
    const { asm, base } = run();
    const a = turnFrom(asm, base, { costScale: 1.15 });
    const b = turnFrom(asm, base, { index: 7, costScale: 1.2 });
    expect(a.cost_scale).toBe(1.15);
    // run.cost.scale: the newest available turn's when the caller gives none.
    const doc = docOf([a, b], []);
    expect(doc.run.cost.scale).toBe(1.2);
    expect(doc.turns.map((t) => t.cost_scale)).toEqual([1.15, undefined]);
    // The caller's scale wins; none anywhere is 1.
    expect(docOf([a, b], [], false, { cost: { method: 'chars', scale: 1.15 } }).turns.map((t) => t.cost_scale)).toEqual([undefined, 1.2]);
    expect(docOf([turnFrom(asm, base)], []).run.cost).toEqual({ method: 'chars', scale: 1 });
    expect(validateTrace(doc)).toEqual([]);
  });

  test('verdicts out of line with the books are an error, never a guess', () => {
    const { asm, base } = run();
    expect(() => turnFrom(asm, base, { verdicts: (asm.verdicts ?? []).slice(1) })).toThrow(/line up/);
    expect(() => turnFrom(asm, base, { verdicts: [...(asm.verdicts ?? []), asm.verdicts![0]!] })).toThrow(/name no entry/);
  });

  test('a note anchor in `requested` carries neither depth nor role (Trace §2 rev 4), its delivery `at` does; no lore gives an empty turn', () => {
    const { asm, base } = run({ lorebooks: [source('harbor', [always('top', { position: 'note_before' })])], cast: { character: MIRA, persona: input().cast.persona! } });
    const t = turnFrom(asm, base);
    const top = byId(t, 'top');
    expect(top.placement!.requested).toEqual({ anchor: 'author_note_top' });
    expect(top.result).toBe('delivered');
    const at = t.deliveries.find((d) => d.index === top.placement!.delivery)!.at;
    expect(at.anchor).toBe('author_note_top');
    expect(typeof at.depth).toBe('number');
    expect(typeof at.role).toBe('string');
    const none = run({ lorebooks: [], cast: { character: MIRA, persona: input().cast.persona! } });
    const e = turnFrom(none.asm, none.base);
    expect(e.entries).toEqual([]);
    expect(e.deliveries).toEqual([]);
    expect(e.passes).toBeUndefined();
    expect(validateTrace(docOf([t, e], []))).toEqual([]);
  });
});

describe('unavailable turns (D-263)', () => {
  test('status unavailable, no entries, deliveries or budget, one diagnostic (warning by default)', () => {
    const t = unavailableTurn({
      index: 7,
      messageId: 'a4',
      chatLength: 8,
      generation: 'normal',
      seed: 2 ** 32 + 5,
      diagnostic: { code: UNAVAILABLE_CODES.contextExceeded, message: 'The request no longer fits the context window.' },
    });
    expect(t).toEqual({
      index: 7,
      message_id: 'a4',
      chat_length: 8,
      generation: 'normal',
      seed: '5',
      status: 'unavailable',
      entries: [],
      deliveries: [],
      diagnostics: [{ code: 'turn.context_exceeded', severity: 'warning', message: 'The request no longer fits the context window.' }],
    });
    const u = unavailableTurn({ index: 3, chatLength: 4, generation: 'swipe', diagnostic: { code: UNAVAILABLE_CODES.unbuildable, severity: 'error', data: { code: 'preset_invalid' } } });
    expect(u.seed).toBeUndefined();
    expect(u.diagnostics).toEqual([{ code: 'turn.unbuildable', severity: 'error', data: { code: 'preset_invalid' } }]);
    expect(Object.values(UNAVAILABLE_CODES)).toEqual(['replay.continue_skipped', 'turn.not_recorded', 'turn.context_exceeded', 'turn.unbuildable']);
    // Next to an ok turn, in a replayed and a recorded (seedless) run.
    const { asm, base } = run();
    const ok = turnFrom(asm, base, { costScale: 1.1 });
    const doc = docOf([t, ok, u], traceBooks(loreSources(base.cast, base.lorebooks)), false, { mode: 'replayed' });
    expect(validateTrace(doc)).toEqual([]);
    // An unavailable turn's cost_scale never sets the run's (it has none); the ok turn's does.
    expect(doc.run.cost.scale).toBe(1.1);
    const { seed: _seed, ...recordedRun } = doc.run;
    expect(validateTrace({ ...doc, run: { ...recordedRun, mode: 'recorded' } })).toEqual([]);
  });
});

describe('run.books (D-258)', () => {
  const lib = (name: string, n: number, more: object = {}) => ({ name, entries: Array.from({ length: n }, (_, i) => always(`e${i}`)), ...more });

  test('settings on every book read: scan depth, recursion, stem matching', () => {
    const books = traceBooks([
      { key: '@card', book: lib('Card', 1, { scanDepth: 6, recursive: false }) },
      { key: '@notes', book: lib('notes', 2, { scanDepth: 4, recursive: false, match: 'stem' }) },
      { key: 'w', book: lib('World', 3) },
    ]);
    expect(books.map((b) => [b.binding, b.settings])).toEqual([
      ['@card', { scan_depth: 6, recursion: false }],
      ['@notes', { scan_depth: 4, recursion: false, match: 'stem' }],
      ['w', { scan_depth: 2, recursion: true }],
    ]);
  });

  test('shadowed books: listed with shadowed_by and their entries, where they would have been read, no settings', () => {
    const sources = [
      { key: '@persona', book: lib('Me', 1) },
      { key: 'b', book: lib('B', 2) },
      { key: 'a2', book: lib('Shared', 3) },
    ];
    const books = traceBooks(sources, {}, {
      shadowed: [
        { key: 'a1', book: lib('Shared', 4), by: 'a2' },
        { key: '@card', book: lib('B', 5), by: 'b' },
      ],
    });
    expect(books.map((b) => [b.binding, b.entries, b.shadowed_by])).toEqual([
      ['@persona', 1, undefined],
      ['@card', 5, 'b'],
      ['b', 2, undefined],
      ['a1', 4, 'a2'],
      ['a2', 3, undefined],
    ]);
    expect(books.find((b) => b.binding === 'a1')!.settings).toBeUndefined();
    // A shadowed persona book goes first.
    expect(traceBooks([{ key: '@card', book: lib('C', 1) }], {}, { shadowed: [{ key: '@persona', book: lib('C', 2), by: '@card' }] }).map((b) => b.binding)).toEqual([
      '@persona',
      '@card',
    ]);
    // The diagnostic, once per run.
    const diags = shadowedDiagnostics([{ key: 'a1', by: 'a2' }]);
    expect(diags).toEqual([expect.objectContaining({ code: 'accounting.book_shadowed', severity: 'info', data: { binding: 'a1', shadowed_by: 'a2' } })]);
    const doc = docOf([], books, false, { diagnostics: diags });
    expect(validateTrace(doc)).toEqual([]);
  });

  test('a turn of a run with a shadowed book has no decisions for it', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base);
    const books = traceBooks(loreSources(base.cast, base.lorebooks), asm.trace.loreHashes, { shadowed: [{ key: 'old', book: { name: 'Harbor', entries: HARBOR }, by: 'harbor' }] });
    expect(books.map((b) => b.binding)).toEqual(['@card', 'old', 'harbor']);
    expect(t.entries.some((d) => d.ref.binding === 'old')).toBe(false);
    expect(validateTrace(docOf([t], books))).toEqual([]);
  });
});

describe('the document', () => {
  test('0.2, includes_titles defaults to true, lone surrogates scrubbed so the canonical form never throws', () => {
    const { asm, base } = run({ lorebooks: [source('harbor', [always('odd', { title: 'Half \ud83d pair' })], { name: 'Bad \udc00 name' })] });
    const t = turnFrom(asm, base);
    const books = traceBooks(loreSources(base.cast, base.lorebooks));
    const doc = docOf([t], books);
    expect(doc.version).toBe('0.2');
    expect(doc.run.includes_titles).toBe(true);
    expect(docOf([t], books, false, { includes_titles: false }).run.includes_titles).toBe(false);
    expect(doc.run.books.find((b) => b.binding === 'harbor')!.name).toBe('Bad \ufffd name');
    expect(byId(doc.turns[0]!, 'odd').title).toBe('Half \ufffd pair');
    expect(() => canonicalTrace(doc)).not.toThrow();
    expect(validateTrace(doc)).toEqual([]);
  });

  test('deterministic: the same inputs give the same canonical bytes', () => {
    const one = run();
    const two = run();
    const a = canonicalTrace(docOf([turnFrom(one.asm, one.base)], traceBooks(loreSources(one.base.cast, one.base.lorebooks), one.asm.trace.loreHashes)));
    const b = canonicalTrace(docOf([turnFrom(two.asm, two.base)], traceBooks(loreSources(two.base.cast, two.base.lorebooks), two.asm.trace.loreHashes)));
    expect(a).toBe(b);
  });
});

describe('output helpers', () => {
  test('selectEntry: one entry per turn, run.filter names it, books, deliveries and run diagnostics stay whole', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base);
    const u = unavailableTurn({ index: 9, chatLength: 9, generation: 'normal', diagnostic: { code: UNAVAILABLE_CODES.notRecorded } });
    const books = traceBooks(loreSources(base.cast, base.lorebooks));
    const doc = docOf([t, u], books, false, { diagnostics: [{ code: 'import.field_kept', severity: 'info', data: { field: 'x' } }] });
    const one = selectEntry(doc, { binding: 'harbor', entry: 'mill' });
    expect(one.run.filter).toEqual({ refs: [{ binding: 'harbor', entry: 'mill' }] });
    expect(one.extensions).toBeUndefined();
    expect(one.turns[0]!.entries.map((d) => d.ref.entry)).toEqual(['mill']);
    expect(one.turns[0]!.deliveries).toEqual(t.deliveries);
    expect(one.turns[1]).toEqual(u);
    expect(one.run.books).toEqual(doc.run.books);
    expect(one.run.diagnostics).toEqual(doc.run.diagnostics);
    expect(validateTrace(one)).toEqual([]);
  });

  test('withoutTitles: includes_titles false, no decision has a title, the input is not changed', () => {
    const { asm, base } = run({ lorebooks: [source('harbor', HARBOR.map((e) => ({ ...e, title: `T-${e.id}` })), { name: 'Harbor' })] });
    const doc = docOf([turnFrom(asm, base)], traceBooks(loreSources(base.cast, base.lorebooks)));
    expect(doc.turns[0]!.entries.some((d) => d.title !== undefined)).toBe(true);
    const bare = withoutTitles(doc);
    expect(bare.run.includes_titles).toBe(false);
    expect(bare.turns[0]!.entries.every((d) => d.title === undefined)).toBe(true);
    expect(JSON.stringify(bare)).not.toContain('T-mill');
    expect(doc.run.includes_titles).toBe(true);
    expect(validateTrace(bare)).toEqual([]);
  });
});

describe('mergeBooks', () => {
  const b = (binding: string): TraceBook => ({ binding, name: binding, scope: 'session' });
  test('every binding once, a late book after its predecessor in that turn', () => {
    expect(mergeBooks([[b('@card'), b('lib')], [b('@card'), b('@notes'), b('lib')], [b('@card'), b('lib'), b('more')]]).map((x) => x.binding)).toEqual([
      '@card',
      '@notes',
      'lib',
      'more',
    ]);
    expect(mergeBooks([])).toEqual([]);
  });

  test('a binding shadowed on one turn and read on another is listed as read, in its place', () => {
    const shadow: TraceBook = { ...b('lib'), shadowed_by: 'more', entries: 3 };
    expect(mergeBooks([[b('@card'), shadow, b('more')], [b('@card'), b('lib')]])).toEqual([b('@card'), b('lib'), b('more')]);
    expect(mergeBooks([[b('@card'), b('lib')], [b('@card'), shadow]])).toEqual([b('@card'), b('lib')]);
  });

  test('the notes book has no revision and no entry count', () => {
    const books = traceBooks([{ key: '@notes', book: { name: 'notes', entries: [always('n1')] } }], { '@notes': 'abcdabcdabcdabcd' });
    expect(books).toEqual([{ binding: '@notes', name: 'notes', scope: 'other', settings: { scan_depth: 2, recursion: true } }]);
  });
});

describe('Trace 0.2 rev 2 field rules, from a real engine run', () => {
  /** A trace turn straight from runLore (no request: delivered entries count as dropped, which is beside the point). */
  function engineTurn(entries: LoreEntry[], scan: string[], budget: number): TraceTurn {
    const sources = [{ key: 'b', book: { name: 'b', entries } }];
    const r = runLore({ sources, scan, chatLength: 1, fires: [], seed: 1, budget, count: (t) => t.length, expand: (_k, c) => c, explain: true });
    const t = buildTraceTurn({
      index: 1,
      chatLength: 1,
      generation: 'normal',
      seed: 1,
      sources,
      verdicts: r.verdicts ?? [],
      ...(r.passes !== undefined ? { passes: r.passes } : {}),
      fired: r.fired,
      destinations: [],
      srcs: [],
      budget: { limit: budget, used: r.used },
      units: (text) => text.length,
      withText: false,
    });
    expect(validateTrace(docOf([t], traceBooks(sources)))).toEqual([]);
    return t;
  }

  const lore: LoreEntry[] = [
    always('gate', { content: 'a lamp', order: 900 }),
    entry('rec', { keys: ['lamp'], content: 'r', order: 800 }),
    entry('sec', { keys: ['dragon', 'wyrm', 'dragon'], secondary: ['cave'], content: 's', order: 700 }),
    always('rain', { groups: ['weather'], content: 'w', order: 600 }),
    always('storm', { groups: ['weather'], content: 'w', order: 600 }),
    entry('fog', { keys: ['fog'], order: 500 }),
    always('free', { content: 'zz', ignoreBudget: true, order: 400 }),
  ];

  test('matched_keys: the matched primary keys once each, no secondary key; no_key_match has pass 0 though looked at again', () => {
    const t = engineTurn(lore, ['Pell: a dragon in the cave'], Infinity);
    expect(byId(t, 'sec')).toMatchObject({ via: 'secondary', matched_keys: ['dragon'] });
    // fog was looked at in the recursion pass too (the engine's loop is 1); the trace says pass 0.
    expect(t.passes).toBeGreaterThan(1);
    expect(byId(t, 'fog')).toMatchObject({ stopped_at: 'match', reason: 'no_key_match', matched_keys: [], pass: 0 });
  });

  test('woken_by names the entry whose text woke a recursion activation; group.name is the bare name as written', () => {
    const t = engineTurn(lore, ['Pell: hello'], Infinity);
    expect(byId(t, 'rec')).toMatchObject({ via: 'recursion', matched_keys: ['lamp'], pass: 1, woken_by: [{ binding: 'b', entry: 'gate' }] });
    const lost = [byId(t, 'rain'), byId(t, 'storm')].find((d) => d.reason === 'group_lost');
    expect(lost?.group?.name).toBe('weather');
  });

  test('budget without a merged budget: limit null, used = every admitted entry, budget-exempt ones included', () => {
    const t = engineTurn(lore, ['Pell: hello'], Infinity);
    // gate 'a lamp', rec 'r', the group winner 'w', free 'zz', each with its '\n'.
    expect(t.budget).toEqual({ limit: null, used: 'a lamp\nr\nw\nzz\n'.length, overflowed: false });
  });

  test('Trace §2 (was R4-18): cost.left is the room, limit − used, and goes negative after budget-exempt text', () => {
    // budget 11: free 'zz\n' (3) and gate 'a lamp\n' (7) are accepted → used 10; rec 'r\n' is tried with room 1
    // (the strict check 12 < 11 fails; detail.left, the most that could still be added, is 0).
    const t = engineTurn(
      [always('free', { content: 'zz', ignoreBudget: true, order: 900 }), always('gate', { content: 'a lamp', order: 800 }), entry('rec', { keys: ['lamp'], content: 'r', order: 700 })],
      ['Pell: hello'],
      11,
    );
    expect(byId(t, 'rec')).toMatchObject({ reason: 'budget_cut', cost: { units: 2, left: 1 } });
    expect(t.budget).toEqual({ limit: 11, used: 10, overflowed: true });
    const over = engineTurn([always('free', { content: 'x'.repeat(30), ignoreBudget: true, order: 900 }), always('a', { content: 'aaa', order: 100 })], [], 20);
    expect(byId(over, 'a')).toMatchObject({ reason: 'budget_cut', cost: { units: 4, left: -11 } });
  });
});
