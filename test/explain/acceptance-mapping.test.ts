// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Acceptance 4 (exhaustive mapping): the compile-time half is the `never` check in map.ts; this is
// the other half. A small set of real fixtures, run through assemble and the trace turn builder (no
// hand-made verdicts), in which every engine reason (LoreFireReason | LoreSkipReason) appears at
// least once, and so does every trace outcome rp-core can produce: each trace reason except the ones
// D-248 lists as never produced, every `via` rp-core knows, and every result. The lists are typed
// over the engine and trace unions, so a new reason on either side breaks this file until a fixture
// shows it. 0.2 (D-258) adds `routed` (the books routed by the Compendium's own routeBooks, as a
// request routes them), `dropped` (an entry whose text lands in no message) and `via: regex`.
import { describe, expect, test } from 'bun:test';
import { routeBooks } from '../../src/agents/compendium/library.ts';
import { buildTrace, buildTraceTurn, traceBooks } from '../../src/explain/build.ts';
import { traceProducer } from '../../src/explain/producer.ts';
import { TRACE_RESULTS, TRACE_STAGE_REASONS, type TraceDocument, type TraceReason, type TraceTurn, type TraceVia } from '../../src/explain/types.ts';
import type { LoreBook } from '../../src/formats/native.ts';
import type { LoreFireReason, LoreSkipReason } from '../../src/lore/engine.ts';
import { assemble, budgetUnits, type AssembleInput, type AssembleResult } from '../../src/prompt/assemble.ts';
import { loreSources } from '../../src/prompt/assemble/lore.ts';
import { CHARS_COUNTER } from '../../src/prompt/tokens.ts';
import { always, entry, HISTORY_BLOCK, input, longView, ok, preset, source, withFires } from '../prompt-m2/fixtures.ts';
import { validateTrace } from './schema-helper.ts';

type Ok = Extract<AssembleResult, { ok: true }>;

/** Every engine reason. A Record over the union: a reason added to the engine fails to compile here. */
const ENGINE_REASONS: Record<LoreFireReason | LoreSkipReason, true> = {
  constant: true,
  key: true,
  secondary: true,
  sticky: true,
  recursion: true,
  disabled: true,
  delay: true,
  cooldown: true,
  'no-key-match': true,
  'secondary-logic': true,
  chance: true,
  'budget-cut': true,
  'exclude-recursion': true,
  'group-lost': true,
  'regex-error': true,
};

/** Trace reasons rp-core never produces (D-248; listed in the feedback file). */
const NEVER_PRODUCED: readonly TraceReason[] = [
  // Trace 0.2 revision 2 (T1): the native producer has no static checks (a broken regex key is regex_error at match).
  'invalid',
  'window',
  'generation_type',
  'character_filter',
  'greeting',
  'manual_not_requested',
  'unsupported_condition',
  'disallowed_role',
];

/** Trace 0.2 revision 3 §1 "Policy-optional values": a policy MAY never produce these; the producer lists the ones it
 * does produce in `producer.capabilities`. Copied from the text, typed over the trace unions. */
const POLICY_OPTIONAL: ReadonlyArray<`reason.${TraceReason}` | `via.${TraceVia}`> = [
  'reason.invalid',
  'reason.delay',
  'reason.window',
  'reason.generation_type',
  'reason.character_filter',
  'reason.greeting',
  'reason.manual_not_requested',
  'reason.unsupported_condition',
  'reason.routed',
  'reason.regex_error',
  'reason.budget_overflowed',
  'reason.disallowed_role',
  'via.regex',
  'via.tag',
  'via.semantic',
  'via.manual',
];

/** The ways rp-core says an entry triggered (D-248, D-258: regex too; never tag, semantic, manual). */
const VIAS: Record<Extract<TraceVia, LoreFireReason | 'regex'>, true> = { constant: true, key: true, secondary: true, sticky: true, recursion: true, regex: true };

/** The request built with explain, and its trace turn (the builder the CLI uses), schema-checked. */
function traced(over: Partial<AssembleInput>): { asm: Ok; turn: TraceTurn } {
  const bound = input({ view: longView(), ...over });
  // The Compendium's routing, as requestLorebooks applies it: typed entries and arcs leave the lore run.
  const routed = routeBooks(bound.lorebooks, { enabled: true });
  const routedFrom: Record<string, LoreBook> = {};
  bound.lorebooks.forEach((s, i) => {
    if (routed[i] !== s) routedFrom[s.key] = s.book;
  });
  const base = { ...bound, lorebooks: routed };
  const asm = ok(assemble({ ...base, explain: true }));
  const sources = loreSources(base.cast, base.lorebooks);
  const factor = asm.loreUse?.factor ?? 1;
  const turn = buildTraceTurn({
    index: 6,
    chatLength: 6,
    generation: 'normal',
    seed: base.seed,
    sources,
    ...(Object.keys(routedFrom).length > 0 ? { routedFrom } : {}),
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
  });
  const doc: TraceDocument = buildTrace(
    traceProducer(),
    { mode: 'preview', seed: String(base.seed), books: traceBooks(sources, asm.trace.loreHashes, { routedFrom }), cost: { method: 'chars' } },
    [turn],
  );
  expect(validateTrace(doc)).toEqual([]);
  return { asm, turn };
}

/** The chat says "Show me the map." last (longView); a1 is the path's third message. */
const SCENARIOS: Record<string, () => Partial<AssembleInput>> = {
  // Match, selection, recursion and the placement stage's outlet, in one book.
  match: () => ({
    lorebooks: [
      source('lib', [
        always('con', { content: 'A wheel creaks somewhere.' }),
        entry('key', { keys: ['map'] }),
        entry('sec', { keys: ['map'], secondary: ['show'], logic: 'and_any' }),
        entry('seclogic', { keys: ['map'], secondary: ['dragon'], logic: 'and_any' }),
        entry('rec', { keys: ['wheel'], content: 'The wheel is old.' }),
        entry('exrec', { keys: ['wheel'], excludeRecursion: true }),
        entry('nomatch', { keys: ['zzz-nothing'] }),
        entry('regex', { keys: ['/(unclosed/'] }),
        entry('rx', { keys: ['/ma+p/'] }),
        entry('off', { keys: ['map'], enabled: false }),
        always('never', { probability: 0 }),
        always('rain', { groups: ['weather'] }),
        always('storm', { groups: ['weather'] }),
        always('router', { content: '' }),
        always('secret', { content: 'A hidden door.', position: { outlet: 'nowhere' } }),
      ]),
    ],
  }),
  // A recursion chain one loop longer than MAX_RECURSION (3): the last link is recursion_limit.
  chain: () => ({
    lorebooks: [
      source('lib', [
        always('c0', { content: 'alpha' }),
        entry('c1', { keys: ['alpha'], content: 'beta' }),
        entry('c2', { keys: ['beta'], content: 'gamma' }),
        entry('c3', { keys: ['gamma'], content: 'delta' }),
        entry('c4', { keys: ['delta'], content: 'epsilon' }),
      ]),
    ],
  }),
  // An entry over the budget is cut; the one gathered after it is never tried.
  budget: () => ({
    lorebooks: [source('lib', [always('huge', { content: 'x'.repeat(40000), order: 10 }), always('small', { order: 5 })])],
  }),
  // A preset that holds {{lore::before}} only: an 'after' entry fired into no slot.
  slot: () => ({
    preset: preset([{ id: 'main', role: 'system', enabled: true, content: 'World: {{lore::before}}', at: 'relative' }, HISTORY_BLOCK]),
    lorebooks: [source('lib', [always('b'), always('a', { position: 'after' })])],
  }),
  // One outlet in a block and in the prefill: two deliveries, the second `in: prefill` (D-258).
  outlet: () => ({
    preset: preset(
      [{ id: 'main', role: 'system', enabled: true, content: 'Lore: {{outlet::x}}', at: 'relative' }, HISTORY_BLOCK],
      { prefill: 'Sure. {{outlet::x}}' },
    ),
    lorebooks: [source('lib', [always('twice', { position: { outlet: 'x' } })])],
  }),
  // A text that is only blanks lands in no message (a blank depth insert): fired, then dropped.
  dropped: () => ({
    lorebooks: [source('lib', [always('blank', { content: '   ', position: { depth: 1, role: 'system' } }), always('kept')])],
  }),
  // The Compendium's entries leave the lore run (D-142): a typed one, a switched-off typed one, an arc.
  routed: () => ({
    lorebooks: [
      source('lib', [
        always('plain'),
        always('typed', { meta: { type: 'location', data: { name: 'Pier', description: 'An old pier.' } } }),
        always('typedoff', { enabled: false, meta: { type: 'item', data: { name: 'Lamp', description: 'A brass lamp.' } } }),
        always('arc', { content: 'The pier was rebuilt.', meta: { arc: 'Storm' } }),
      ]),
    ],
  }),
  // Timers from the fires on the path: a1 fired S and C (chat length 6 at u3).
  timers: () => ({
    view: withFires(longView(), [{ msgId: 'a1', fired: [{ book: 'lib', id: 'S', why: 'key' }, { book: 'lib', id: 'C', why: 'key' }] }]),
    lorebooks: [
      source('lib', [
        entry('S', { keys: ['dragon'], sticky: 5 }),
        entry('C', { keys: ['map'], cooldown: 10 }),
        always('D', { delay: 10 }),
      ]),
    ],
  }),
};

describe('acceptance 4: every reason appears in a real fixture', () => {
  const runs = Object.fromEntries(Object.entries(SCENARIOS).map(([name, over]) => [name, traced(over())]));
  const decision = (scenario: string, id: string) => runs[scenario]!.turn.entries.find((d) => d.ref.entry === id)!;
  const verdict = (scenario: string, id: string) => runs[scenario]!.asm.verdicts!.find((v) => v.id === id)!;

  test('each fixture entry stops where it is meant to', () => {
    const want: [string, string, Record<string, unknown>][] = [
      ['match', 'con', { result: 'delivered', via: 'constant' }],
      ['match', 'key', { result: 'delivered', via: 'key' }],
      ['match', 'sec', { result: 'delivered', via: 'secondary' }],
      ['match', 'seclogic', { stopped_at: 'match', reason: 'secondary_logic' }],
      ['match', 'rec', { result: 'delivered', via: 'recursion' }],
      ['match', 'exrec', { stopped_at: 'match', reason: 'exclude_recursion' }],
      ['match', 'nomatch', { stopped_at: 'match', reason: 'no_key_match' }],
      ['match', 'regex', { stopped_at: 'match', reason: 'regex_error' }],
      ['match', 'rx', { result: 'delivered', via: 'regex', matched_keys: ['/ma+p/'] }],
      ['dropped', 'blank', { result: 'stopped', stopped_at: 'placement', reason: 'dropped', via: 'constant', placement: { status: 'dropped' } }],
      ['dropped', 'kept', { result: 'delivered' }],
      ['outlet', 'twice', { result: 'delivered', placement: { status: 'bound', delivery: 0, deliveries: [0, 1] } }],
      ['routed', 'plain', { result: 'delivered' }],
      ['routed', 'typed', { result: 'stopped', stopped_at: 'eligibility', reason: 'routed' }],
      ['routed', 'typedoff', { result: 'stopped', stopped_at: 'eligibility', reason: 'disabled' }],
      ['routed', 'arc', { result: 'stopped', stopped_at: 'eligibility', reason: 'routed' }],
      ['match', 'off', { stopped_at: 'eligibility', reason: 'disabled' }],
      ['match', 'never', { stopped_at: 'selection', reason: 'chance' }],
      ['match', 'router', { result: 'fired_empty' }],
      ['match', 'secret', { stopped_at: 'placement', reason: 'unbound_outlet' }],
      ['chain', 'c3', { result: 'delivered', via: 'recursion', pass: 3 }],
      ['chain', 'c4', { stopped_at: 'match', reason: 'recursion_limit' }],
      ['budget', 'huge', { stopped_at: 'admission', reason: 'budget_cut' }],
      ['budget', 'small', { stopped_at: 'admission', reason: 'budget_overflowed' }],
      ['slot', 'b', { result: 'delivered' }],
      ['slot', 'a', { stopped_at: 'placement', reason: 'unbound_slot' }],
      ['timers', 'S', { result: 'delivered', via: 'sticky' }],
      ['timers', 'C', { stopped_at: 'eligibility', reason: 'cooldown' }],
      ['timers', 'D', { stopped_at: 'eligibility', reason: 'delay' }],
    ];
    for (const [scenario, id, fields] of want) expect({ scenario, id, ...decision(scenario, id) }).toMatchObject({ scenario, id, ...fields });
    expect(runs['outlet']!.turn.deliveries.map((d) => [d.in, d.message === undefined])).toEqual([
      [undefined, false],
      ['prefill', true],
    ]);
    expect(runs['outlet']!.turn.diagnostics).toBeUndefined();
    const weather = [decision('match', 'rain'), decision('match', 'storm')];
    expect(weather.filter((d) => d.reason === 'group_lost')).toHaveLength(1);
    expect(weather.filter((d) => d.result === 'delivered')).toHaveLength(1);
    // The raw engine reasons behind the trace-only ones (D-248).
    expect(verdict('chain', 'c4')).toMatchObject({ why: 'no-key-match', detail: { recursionLimit: 3 } });
    expect(verdict('budget', 'small')).toMatchObject({ why: 'budget-cut', detail: { overflowed: true } });
    expect(verdict('budget', 'huge').detail?.overflowed).toBeUndefined();
  });

  test('the engine reasons seen cover every LoreFireReason and LoreSkipReason', () => {
    const seen = new Set<string>(Object.values(runs).flatMap((r) => r.asm.verdicts!.map((v) => v.why)));
    expect(Object.keys(ENGINE_REASONS).filter((r) => !seen.has(r))).toEqual([]);
  });

  test('the trace outcomes seen cover every reason rp-core can produce, every via it knows and every result', () => {
    const decisions = Object.values(runs).flatMap((r) => r.turn.entries);
    const reasons = new Set(decisions.flatMap((d) => (d.reason ? [d.reason] : [])));
    const all = Object.values(TRACE_STAGE_REASONS).flat() as TraceReason[];
    const producible = all.filter((r) => !NEVER_PRODUCED.includes(r));
    // Spelled out, so the brief's list is checked by name and not only through the schema's.
    for (const r of ['recursion_limit', 'budget_overflowed', 'unbound_outlet', 'unbound_slot'] as const) expect(producible).toContain(r);
    expect(producible.filter((r) => !reasons.has(r))).toEqual([]);
    // Nothing rp-core says it never produces showed up.
    expect(NEVER_PRODUCED.filter((r) => reasons.has(r))).toEqual([]);
    expect(NEVER_PRODUCED.every((r) => all.includes(r))).toBe(true);

    const vias = new Set(decisions.flatMap((d) => (d.via ? [d.via] : [])));
    expect(Object.keys(VIAS).filter((v) => !vias.has(v as TraceVia))).toEqual([]);
    expect([...vias].filter((v) => !(v in VIAS))).toEqual([]);
    const results = new Set(decisions.map((d) => d.result));
    expect(TRACE_RESULTS.filter((r) => !results.has(r))).toEqual([]);
  });

  test('producer.capabilities claims exactly the policy-optional values the runs produce (Trace §1, revision 3)', () => {
    const decisions = Object.values(runs).flatMap((r) => r.turn.entries);
    const produced = new Set<string>([
      ...decisions.flatMap((d) => (d.reason ? [`reason.${d.reason}`] : [])),
      ...decisions.flatMap((d) => (d.via ? [`via.${d.via}`] : [])),
    ]);
    const claimed = traceProducer().capabilities ?? [];
    // produced ∩ POLICY_OPTIONAL ⊆ capabilities: a policy-optional value rp-core produces is claimed ...
    expect(POLICY_OPTIONAL.filter((v) => produced.has(v) && !claimed.includes(v))).toEqual([]);
    // ... and capabilities ⊆ produced: nothing is claimed that the runs never show, and only policy-optional values.
    expect(claimed.filter((v) => !produced.has(v))).toEqual([]);
    expect(claimed.filter((v) => !(POLICY_OPTIONAL as readonly string[]).includes(v))).toEqual([]);
    for (const v of ['reason.delay', 'reason.regex_error', 'reason.budget_overflowed'] as const) expect(claimed).toContain(v);
  });
});
