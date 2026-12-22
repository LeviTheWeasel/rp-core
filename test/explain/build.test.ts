// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The trace turn builder (D-247, D-249, D-250): complete accounting (one decision per entry of every
// book read, books in source order, entries in book order), deliveries from the destination log with
// the message they landed in, placement.delivery at the first of them, the drift check, the routed
// count and --with-text. Every document built here validates against the vendored schema.
import { describe, expect, test } from 'bun:test';
import type { Character, LoreEntry } from '../../src/formats/native.ts';
import { buildTrace, buildTraceTurn, mergeBooks, traceBooks, type TraceTurnInput } from '../../src/explain/build.ts';
import { traceProducer } from '../../src/explain/producer.ts';
import type { TraceBook, TraceDecision, TraceTurn } from '../../src/explain/types.ts';
import { entryLabel } from '../../src/lore/engine.ts';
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
    destinations: asm.loreDestinations ?? [],
    srcs: asm.messages.map((m) => m.src),
    note: { depth: 4, role: 'system' },
    budget: { limit: asm.trace.lore.budget, used: asm.loreUse?.used ?? 0 },
    units: (text) => budgetUnits(text, CHARS_COUNTER, factor),
    withText: false,
    ...more,
  });
}

function docOf(turns: TraceTurn[], books: TraceBook[], withText = false) {
  return buildTrace(traceProducer(), { mode: 'preview', seed: '0', books, cost: { method: 'chars' }, includes_text: withText }, turns);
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
    expect(books.map((b) => [b.binding, b.scope, b.entries])).toEqual([
      ['@card', 'card', 2],
      ['harbor', 'session', HARBOR.length],
    ]);
    expect(books.every((b) => /^[0-9a-f]{16}$/.test(b.revision ?? ''))).toBe(true);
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

  test('a src that is not sent exactly once, and the prefill: no message, a diagnostic', () => {
    const { asm, base } = run();
    const dests = asm.loreDestinations!;
    const first = dests[0]!;
    const t = turnFrom(asm, base, {
      destinations: [{ ...first, src: 'gone' }, { ...first, src: 'prefill' }, ...dests.slice(1)],
      srcs: [...asm.messages.map((m) => m.src)],
    });
    expect(t.deliveries[0]!.message).toBeUndefined();
    expect(t.deliveries[1]!.message).toBeUndefined();
    expect(t.diagnostics).toEqual([
      expect.objectContaining({ code: 'delivery.message_unknown', severity: 'warning' }),
      expect.objectContaining({ code: 'delivery.message_unknown', severity: 'info' }),
    ]);
    const twice = turnFrom(asm, base, { srcs: [...asm.messages.map((m) => m.src), ...asm.messages.map((m) => m.src)] });
    expect(twice.deliveries.every((d) => d.message === undefined)).toBe(true);
    expect(validateTrace(docOf([t, twice], []))).toEqual([]);
  });

  test('a delivered entry no destination names gets delivery.missing', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base, { destinations: [] });
    expect(byId(t, 'mill').placement!.delivery).toBeUndefined();
    expect((t.diagnostics ?? []).filter((d) => d.code === 'delivery.missing').map((d) => d.ref?.entry)).toEqual(
      t.entries.filter((d) => d.result === 'delivered').map((d) => d.ref.entry),
    );
  });

  test('a blank outlet name: stopped at placement, unbound_outlet, no delivery.missing', () => {
    // ST position 7 without outletName: no {{outlet::}} can name it, so its text goes nowhere
    // (assemble's unsent list holds named outlets only). An empty text stays fired_empty.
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
    expect(byId(t, 'blank0')).toMatchObject({ result: 'fired_empty', placement: { requested: { anchor: 'other' }, status: 'empty' } });
    expect((t.diagnostics ?? []).filter((d) => d.code === 'delivery.missing')).toEqual([]);
    expect(t.deliveries.some((d) => d.entries.some((r) => r.entry === 'blank'))).toBe(false);
    expect(validateTrace(docOf([t], traceBooks(loreSources(base.cast, base.lorebooks)), true))).toEqual([]);
  });

  test('drift: trace.inputs_changed names added and missing refs, with the cause', () => {
    const { asm, base } = run();
    const same = turnFrom(asm, base, { stored: { fired: asm.trace.lore.fired, ...(asm.trace.lore.unsent ? { unsent: asm.trace.lore.unsent } : {}) } });
    expect(same.diagnostics).toBeUndefined();
    // Stored: 'fog' was delivered then, 'mill' was not; the secret's unsent entry never counts.
    const stored = [...asm.trace.lore.fired.filter((f) => f.id !== 'mill'), { book: 'harbor', id: 'fog', why: 'key' }];
    const t = turnFrom(asm, base, { stored: { fired: stored, unsent: asm.trace.lore.unsent ?? {}, cause: 'Since this answer was written, lorebook harbor changed.' } });
    expect(t.diagnostics).toHaveLength(1);
    const d = t.diagnostics![0]!;
    expect(d).toMatchObject({ code: 'trace.inputs_changed', severity: 'warning' });
    expect(d.message).toContain('delivered now but not then: harbor:mill');
    expect(d.message).toContain('delivered then but not now: harbor:fog');
    expect(d.message).toContain('lorebook harbor changed');
  });

  test('routed Compendium entries: one warning with the count', () => {
    const { asm, base } = run();
    const t = turnFrom(asm, base, { routed: 3 });
    expect(t.diagnostics).toEqual([expect.objectContaining({ code: 'accounting.compendium_routed', severity: 'warning' })]);
    expect(t.diagnostics![0]!.message).toContain('3 Compendium entries');
  });

  test('verdicts out of line with the books are an error, never a guess', () => {
    const { asm, base } = run();
    expect(() => turnFrom(asm, base, { verdicts: (asm.verdicts ?? []).slice(1) })).toThrow(/line up/);
    expect(() => turnFrom(asm, base, { verdicts: [...(asm.verdicts ?? []), asm.verdicts![0]!] })).toThrow(/name no entry/);
  });

  test('the note anchors carry the note place; no lore gives an empty turn', () => {
    const { asm, base } = run({ lorebooks: [source('harbor', [always('top', { position: 'note_before' })])], cast: { character: MIRA, persona: input().cast.persona! } });
    const t = turnFrom(asm, base, { note: { depth: 2, role: 'user' } });
    expect(byId(t, 'top').placement!.requested).toEqual({ anchor: 'author_note_top', depth: 2, role: 'user' });
    const none = run({ lorebooks: [], cast: { character: MIRA, persona: input().cast.persona! } });
    const e = turnFrom(none.asm, none.base);
    expect(e.entries).toEqual([]);
    expect(e.deliveries).toEqual([]);
    expect(e.passes).toBeUndefined();
    expect(validateTrace(docOf([t, e], []))).toEqual([]);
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

  test('the notes book has no revision and no entry count', () => {
    const books = traceBooks([{ key: '@notes', book: { name: 'notes', entries: [always('n1')] } }], { '@notes': 'abcdabcdabcdabcd' });
    expect(books).toEqual([{ binding: '@notes', name: 'notes', scope: 'other' }]);
  });
});
