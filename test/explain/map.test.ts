// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// explain/map.ts (D-248, D-247, D-258–D-260): every engine reason lands on the right stage and trace
// reason, the detail fields land where the trace wants them (roll truncated, woken_by, via regex,
// dropped, several deliveries), and every mapped decision validates against the vendored schema. Compile-time exhaustiveness is the `never` check in map.ts (tsc); the CASES table
// below is a Record over every reason, so a new reason also breaks this file until it has a case.
import { describe, expect, test } from 'bun:test';
import type { LoreFireReason, LoreSkipReason, LoreVerdict } from '../../src/lore/engine.ts';
import { anchorOfPosition, mapVerdict, truncRoll, type DecisionContext, type ExplainVerdict } from '../../src/explain/map.ts';
import { TRACE_STAGE_REASONS, type TraceDecision, type TraceDocument, type TraceReason, type TraceStage } from '../../src/explain/types.ts';
import { validateTrace } from './schema-helper.ts';

function verdict(why: LoreFireReason | LoreSkipReason, patch: Partial<ExplainVerdict> = {}): LoreVerdict {
  const fired = ['constant', 'key', 'secondary', 'sticky', 'recursion'].includes(why);
  return { book: 'lib-harbor', id: 'mill', title: 'The Old Mill', fired, why, matched: [], loop: 0, tokens: 12, ...patch } as LoreVerdict;
}

/** One decision wrapped in a minimal trace, for the schema. */
function doc(...entries: TraceDecision[]): TraceDocument {
  return {
    format: 'mors.trace',
    version: '0.2',
    producer: { name: 'rp-core', policy: 'native:sillybunny@3021edcae' },
    run: { mode: 'replayed', seed: '0', books: [{ binding: 'lib-harbor', name: 'Harbor Town', scope: 'session' }], cost: { method: 'tokenizer', tokenizer: 'o200k' } },
    turns: [
      {
        index: 1,
        chat_length: 1,
        generation: 'normal',
        budget: { limit: 100, used: 0, overflowed: false },
        entries,
        // Enough deliveries for every placement.delivery(ies) index the cases use.
        deliveries: [0, 1, 2, 3].map((index) => ({ index, at: { anchor: 'after_character' as const }, entries: [{ binding: 'lib-harbor', entry: 'mill' }], units: 1 })),
      },
    ],
  };
}

type Expected = { result: TraceDecision['result']; stage?: TraceStage; reason?: TraceReason; via?: TraceDecision['via'] };

/** Every engine reason, with a typical verdict and what it must map to. */
const CASES: Record<LoreFireReason | LoreSkipReason, { v: LoreVerdict; ctx?: DecisionContext; want: Expected }> = {
  constant: { v: verdict('constant'), ctx: { requested: { anchor: 'after_character' }, delivery: 0 }, want: { result: 'delivered', via: 'constant' } },
  key: { v: verdict('key', { matched: ['mill'] }), ctx: { requested: { anchor: 'after_character' }, delivery: 0 }, want: { result: 'delivered', via: 'key' } },
  secondary: { v: verdict('secondary', { matched: ['mill', 'night'] }), ctx: { requested: { anchor: 'before_character' }, delivery: 0 }, want: { result: 'delivered', via: 'secondary' } },
  sticky: { v: verdict('sticky', { detail: { remaining: 2 } }), ctx: { requested: { anchor: 'before_character' }, deliveries: [1] }, want: { result: 'delivered', via: 'sticky' } },
  recursion: { v: verdict('recursion', { matched: ['wheel'], loop: 1 }), ctx: { requested: { anchor: 'before_character' }, delivery: 2 }, want: { result: 'delivered', via: 'recursion' } },
  disabled: { v: verdict('disabled'), want: { result: 'stopped', stage: 'eligibility', reason: 'disabled' } },
  delay: { v: verdict('delay', { detail: { remaining: 3 } }), want: { result: 'stopped', stage: 'eligibility', reason: 'delay' } },
  cooldown: { v: verdict('cooldown', { detail: { remaining: 2 } }), want: { result: 'stopped', stage: 'eligibility', reason: 'cooldown' } },
  'no-key-match': { v: verdict('no-key-match'), want: { result: 'stopped', stage: 'match', reason: 'no_key_match' } },
  'secondary-logic': { v: verdict('secondary-logic', { matched: ['mill'] }), want: { result: 'stopped', stage: 'match', reason: 'secondary_logic' } },
  chance: {
    v: verdict('chance', { via: 'key', matched: ['ghost'], detail: { rolled: 3135326126 / 2 ** 32, needed: 0.5 } }),
    want: { result: 'stopped', stage: 'selection', reason: 'chance', via: 'key' },
  },
  'budget-cut': {
    v: verdict('budget-cut', { via: 'constant', detail: { cost: 211, left: 35 }, room: 36 }),
    want: { result: 'stopped', stage: 'admission', reason: 'budget_cut', via: 'constant' },
  },
  'exclude-recursion': { v: verdict('exclude-recursion', { matched: ['wheel'], loop: 1 }), want: { result: 'stopped', stage: 'match', reason: 'exclude_recursion' } },
  'group-lost': {
    v: verdict('group-lost', { via: 'key', matched: ['storm'], detail: { group: { name: 'weather', winner: { book: 'lib-harbor', id: 'rain' } } } }),
    want: { result: 'stopped', stage: 'selection', reason: 'group_lost', via: 'key' },
  },
  'regex-error': {
    v: verdict('regex-error', { regexErrors: ['/(?<=a)b/'] }),
    want: { result: 'stopped', stage: 'match', reason: 'regex_error' },
  },
};

describe('every engine reason maps to its stage and trace reason', () => {
  for (const [why, c] of Object.entries(CASES)) {
    test(why, () => {
      const d = mapVerdict(c.v, c.ctx);
      expect(d.ref).toEqual({ binding: 'lib-harbor', entry: 'mill' });
      expect(d.title).toBe('The Old Mill');
      expect(d.result).toBe(c.want.result);
      expect(d.stopped_at).toBe(c.want.stage);
      expect(d.reason).toBe(c.want.reason);
      if (c.want.via !== undefined) expect(d.via).toBe(c.want.via);
      if (d.stopped_at !== undefined) expect(TRACE_STAGE_REASONS[d.stopped_at] as readonly (string | undefined)[]).toContain(d.reason);
      expect(validateTrace(doc(d))).toEqual([]);
    });
  }
});

describe('details', () => {
  test('a fired entry: via = why, matched keys, pass, cost, bound placement with its delivery', () => {
    const d = mapVerdict(verdict('key', { matched: ['mill'], loop: 0, tokens: 24 }), { requested: { anchor: 'after_character' }, delivery: 3 });
    expect(d).toEqual({
      ref: { binding: 'lib-harbor', entry: 'mill' },
      title: 'The Old Mill',
      result: 'delivered',
      via: 'key',
      matched_keys: ['mill'],
      pass: 0,
      cost: { units: 24 },
      placement: { requested: { anchor: 'after_character' }, status: 'bound', delivery: 3 },
    });
  });

  test('a fired roll is kept, truncated; a sticky fire carries sticky_left', () => {
    // 687194767 / 2^32 = 0.159999999916180968…: truncated, not rounded up to 0.16.
    expect(mapVerdict(verdict('key', { detail: { rolled: 687194767 / 2 ** 32, needed: 0.5 } })).roll).toEqual({ value: 0.1599999999, needed: 0.5 });
    expect(mapVerdict(verdict('sticky', { detail: { remaining: 2 } })).timers).toEqual({ sticky_left: 2 });
    // A non-sticky fire's remaining is not a sticky window.
    expect(mapVerdict(verdict('key', { detail: { remaining: 2 } })).timers).toBeUndefined();
  });

  test('fired with empty text → fired_empty, placement status empty, when it was placed', () => {
    const d = mapVerdict(verdict('constant', { tokens: 0 }), { emptyText: true, requested: { anchor: 'after_character' } });
    expect(d.result).toBe('fired_empty');
    expect(d.stopped_at).toBeUndefined();
    expect(d.placement).toEqual({ requested: { anchor: 'after_character' }, status: 'empty' });
    expect(validateTrace(doc(d))).toEqual([]);
  });

  test('fired with empty text but unsent → the unbound stop, as in the portable lore case (rev6; Lore §5.1, Trace §2)', () => {
    const outlet = mapVerdict(verdict('constant', { tokens: 0 }), { emptyText: true, requested: { anchor: 'named', outlet: 'hidden' }, unsent: '{{outlet::hidden}}' });
    expect(outlet).toMatchObject({ result: 'stopped', stopped_at: 'placement', reason: 'unbound_outlet', placement: { requested: { anchor: 'named', outlet: 'hidden' }, status: 'unbound' } });
    const slot = mapVerdict(verdict('constant', { tokens: 0 }), { emptyText: true, requested: { anchor: 'before_examples' }, unsent: '{{lore::examples_before}}' });
    expect(slot).toMatchObject({ result: 'stopped', stopped_at: 'placement', reason: 'unbound_slot', placement: { requested: { anchor: 'before_examples' }, status: 'unbound' } });
    const blank = mapVerdict(verdict('constant', { tokens: 0 }), { emptyText: true, blankOutlet: true, requested: { anchor: 'other' } });
    expect(blank).toMatchObject({ result: 'stopped', reason: 'unbound_outlet', placement: { status: 'unbound' } });
    expect(validateTrace(doc(outlet))).toEqual([]);
    expect(validateTrace(doc(slot))).toEqual([]);
  });

  test('fired but unsent: an outlet → unbound_outlet, a lore slot → unbound_slot', () => {
    const outlet = mapVerdict(verdict('key', { matched: ['mill'] }), { unsent: '{{outlet::hidden}}', requested: { anchor: 'named', outlet: 'hidden' } });
    expect(outlet).toMatchObject({
      result: 'stopped',
      stopped_at: 'placement',
      reason: 'unbound_outlet',
      via: 'key',
      placement: { requested: { anchor: 'named', outlet: 'hidden' }, status: 'unbound' },
    });
    expect(outlet.placement?.delivery).toBeUndefined();
    const slot = mapVerdict(verdict('constant'), { unsent: '{{lore::before}}', requested: { anchor: 'before_character' } });
    expect(slot).toMatchObject({ stopped_at: 'placement', reason: 'unbound_slot', placement: { requested: { anchor: 'before_character' }, status: 'unbound' } });
    expect(validateTrace(doc(outlet, slot))).toEqual([]);
  });

  test('an unsent outlet without a requested anchor names the outlet from the unsent value', () => {
    const d = mapVerdict(verdict('key'), { unsent: '{{outlet:: hidden }}' });
    expect(d.placement?.requested).toEqual({ anchor: 'named', outlet: 'hidden' });
  });

  test('delay and cooldown remaining → timers; eligibility stops carry no matched keys or pass', () => {
    const delay = mapVerdict(verdict('delay', { detail: { remaining: 3 } }));
    expect(delay.timers).toEqual({ delay_left: 3 });
    expect(delay.matched_keys).toBeUndefined();
    expect(delay.pass).toBeUndefined();
    expect(mapVerdict(verdict('cooldown', { detail: { remaining: 2 } })).timers).toEqual({ cooldown_left: 2 });
    expect(mapVerdict(verdict('disabled'))).toEqual({ ref: { binding: 'lib-harbor', entry: 'mill' }, title: 'The Old Mill', result: 'stopped', stopped_at: 'eligibility', reason: 'disabled' });
  });

  test('no-key-match with recursionLimit → recursion_limit, pass = the loop that would have woken it', () => {
    const d = mapVerdict(verdict('no-key-match', { matched: ['eps'], loop: 4, detail: { recursionLimit: 3 } }));
    expect(d).toMatchObject({ stopped_at: 'match', reason: 'recursion_limit', pass: 4, matched_keys: ['eps'] });
    expect(d.via).toBeUndefined();
  });

  test('Trace 0.2 rev 2 §2: no_key_match has pass 0, whatever loop judged it last; recursion_limit keeps its loop', () => {
    const d = mapVerdict(verdict('no-key-match', { loop: 2 }));
    expect(d).toEqual({ ref: { binding: 'lib-harbor', entry: 'mill' }, title: 'The Old Mill', result: 'stopped', stopped_at: 'match', reason: 'no_key_match', matched_keys: [], pass: 0 });
    expect(validateTrace(doc(d))).toEqual([]);
    // Other match stops keep the engine's loop (the text gives no rule for them; rp-core keeps the last loop).
    expect(mapVerdict(verdict('secondary-logic', { matched: ['mill'], loop: 2 })).pass).toBe(2);
    expect(mapVerdict(verdict('exclude-recursion', { matched: ['wheel'], loop: 1 })).pass).toBe(1);
  });

  test('Trace 0.2 rev 2 §2 matched_keys: the matched primary keys as written, in book order, each once', () => {
    const primaryKeys = ['mill', 'wheel', 'mill'];
    // A secondary activation: the engine lists primary then secondary keys; only the primary ones stay.
    const sec = mapVerdict(verdict('secondary', { matched: ['mill', 'night'] }), { delivery: 0, primaryKeys });
    expect(sec.matched_keys).toEqual(['mill']);
    // A key listed twice is listed once (first occurrence, so book order holds).
    expect(mapVerdict(verdict('key', { matched: ['wheel', 'mill', 'mill'] }), { delivery: 0, primaryKeys }).matched_keys).toEqual(['wheel', 'mill']);
    // A key both primary and secondary matched as primary (same text, same options): listed.
    expect(mapVerdict(verdict('secondary', { matched: ['mill', 'mill'] }), { delivery: 0, primaryKeys: ['mill'] }).matched_keys).toEqual(['mill']);
    // After-match stops and match stops alike.
    for (const v of [
      verdict('chance', { via: 'secondary', matched: ['mill', 'night'], detail: { needed: 0 } }),
      verdict('group-lost', { via: 'secondary', matched: ['mill', 'night'] }),
      verdict('budget-cut', { via: 'secondary', matched: ['mill', 'night'], detail: { cost: 9, left: 0 }, room: 1 }),
      verdict('exclude-recursion', { matched: ['mill', 'night'], loop: 1 }),
    ]) expect([v.why, mapVerdict(v, { primaryKeys }).matched_keys]).toEqual([v.why, ['mill']]);
    // Constant and sticky candidates list none.
    expect(mapVerdict(verdict('constant'), { delivery: 0, primaryKeys }).matched_keys).toEqual([]);
    // Without the entry's keys, the engine's list is only deduplicated.
    expect(mapVerdict(verdict('key', { matched: ['mill', 'mill'] }), { delivery: 0 }).matched_keys).toEqual(['mill']);
  });

  test('regex errors ride only on a regex_error stop, as patterns without flags (Trace §2 revision 4)', () => {
    // Trace §2 revision 4 (was reading R5-12): a native '/re/' key's pattern is listed as the text between its
    // delimiters as written, before any unescaping, without the flags.
    expect(mapVerdict(verdict('regex-error', { regexErrors: ['/(?<=a)b/'] })).regex_errors).toEqual(['(?<=a)b']);
    expect(mapVerdict(verdict('regex-error', { regexErrors: ['/mi(ll/i'] })).regex_errors).toEqual(['mi(ll']);
    // Before the `\/` unescape, as written; deduplicated again once the flags are gone; trigger order kept.
    expect(mapVerdict(verdict('regex-error', { regexErrors: ['/a\\/(/', '/x(/i', '/x(/'] })).regex_errors).toEqual(['a\\/(', 'x(']);
    // "Present only on a regex_error stop" (and invalid, which the native producer never gives): a fire through
    // another key, or any other stop of an entry with a broken key, carries none.
    for (const v of [
      verdict('key', { regexErrors: ['/(?<=a)b/'] }),
      verdict('no-key-match', { regexErrors: ['/a(/'] }),
      verdict('no-key-match', { regexErrors: ['/a(/'], detail: { recursionLimit: 1 } }),
      verdict('secondary-logic', { regexErrors: ['/a(/'] }),
      verdict('exclude-recursion', { regexErrors: ['/a(/'], loop: 1 }),
      verdict('chance', { via: 'key', regexErrors: ['/a(/'], detail: { needed: 0 } }),
      verdict('group-lost', { via: 'key', regexErrors: ['/a(/'] }),
      verdict('budget-cut', { via: 'key', regexErrors: ['/a(/'], detail: { cost: 9, left: 0 }, room: 1 }),
      verdict('budget-cut', { via: 'key', regexErrors: ['/a(/'], detail: { cost: 9, left: 0, overflowed: true }, room: 1 }),
    ]) expect([v.why, mapVerdict(v).regex_errors]).toEqual([v.why, undefined]);
    expect(mapVerdict(verdict('key')).regex_errors).toBeUndefined();
  });

  test('chance: roll only when a value was drawn (probability 0 draws none)', () => {
    // 3135326126 / 2^32 = 0.72999999998137354851…
    expect(mapVerdict(verdict('chance', { via: 'key', detail: { rolled: 3135326126 / 2 ** 32, needed: 0.5 } })).roll).toEqual({ value: 0.7299999999, needed: 0.5 });
    const p0 = mapVerdict(verdict('chance', { via: 'constant', detail: { needed: 0 } }));
    expect(p0.roll).toBeUndefined();
    expect(validateTrace(doc(p0))).toEqual([]);
  });

  test('group-lost: the group and its winner from D-246 detail.group; none without it', () => {
    const d = mapVerdict(verdict('group-lost', { via: 'key', detail: { group: { name: 'weather', winner: { book: 'lib-harbor', id: 'rain' } } } }));
    expect(d.group).toEqual({ name: 'weather', winner: { binding: 'lib-harbor', entry: 'rain' } });
    expect(mapVerdict(verdict('group-lost', { via: 'key', detail: { group: { name: 'weather' } } })).group).toEqual({ name: 'weather' });
    expect(mapVerdict(verdict('group-lost', { via: 'key' })).group).toBeUndefined();
  });

  test('budget: cut (tried) vs overflowed (never tried); cost = detail.cost, else the entry tokens', () => {
    expect(mapVerdict(verdict('budget-cut', { via: 'constant', detail: { cost: 211, left: 35 }, room: 36 }))).toMatchObject({
      stopped_at: 'admission',
      reason: 'budget_cut',
      cost: { units: 211, left: 36 },
    });
    expect(mapVerdict(verdict('budget-cut', { via: 'key', detail: { cost: 20, left: 35, overflowed: true }, room: 36 }))).toMatchObject({
      reason: 'budget_overflowed',
      cost: { units: 20, left: 36 },
    });
    expect(mapVerdict(verdict('budget-cut', { via: 'key', tokens: 9 })).cost).toEqual({ units: 9 });
  });

  test('Trace 0.2 §2 cost.left (rev 3 text, was R4-18): the room, limit − used, from the explain-only room, never the clamped detail.left', () => {
    // The worked example: limit 120, used 84 → left 36 (detail.left, the most that could still be added, is 35).
    expect(mapVerdict(verdict('budget-cut', { via: 'constant', detail: { cost: 210, left: 35 }, room: 36 })).cost).toEqual({ units: 210, left: 36 });
    // Negative once budget-exempt text went past the limit (detail.left says 0); it still validates.
    const over = mapVerdict(verdict('budget-cut', { via: 'constant', detail: { cost: 7, left: 0 }, room: -5 }));
    expect(over.cost).toEqual({ units: 7, left: -5 });
    expect(validateTrace(doc(over))).toEqual([]);
    // Without room (a hand-made verdict), no left: detail.left is a different quantity.
    expect(mapVerdict(verdict('budget-cut', { via: 'constant', detail: { cost: 7, left: 3 } })).cost).toEqual({ units: 7 });
  });

  test('via after match comes from D-246 via; without it, a fallback guess keeps the decision valid', () => {
    expect(mapVerdict(verdict('budget-cut', { via: 'sticky', detail: { cost: 5, left: 1 } })).via).toBe('sticky');
    expect(mapVerdict(verdict('chance', { detail: { rolled: 0.9, needed: 0.1 } })).via).toBe('constant');
    expect(mapVerdict(verdict('chance', { matched: ['ghost'], detail: { rolled: 0.9, needed: 0.1 } })).via).toBe('key');
    expect(mapVerdict(verdict('group-lost', { matched: ['wheel'], loop: 2 })).via).toBe('recursion');
  });
});

describe('anchors of positions (D-247)', () => {
  test('slots, author note (no depth or role in `requested`, Trace §2 rev 4), depth, outlets, rp-core-only positions', () => {
    expect(anchorOfPosition('before')).toEqual({ anchor: 'before_character' });
    expect(anchorOfPosition('after')).toEqual({ anchor: 'after_character' });
    expect(anchorOfPosition('examples_before')).toEqual({ anchor: 'before_examples' });
    expect(anchorOfPosition('examples_after')).toEqual({ anchor: 'after_examples' });
    expect(anchorOfPosition('note_before')).toEqual({ anchor: 'author_note_top' });
    expect(anchorOfPosition('note_after')).toEqual({ anchor: 'author_note_bottom' });
    expect(anchorOfPosition({ depth: 2 })).toEqual({ anchor: 'at_depth', depth: 2, role: 'system' });
    expect(anchorOfPosition({ depth: 1.7, role: 'assistant' })).toEqual({ anchor: 'at_depth', depth: 1, role: 'assistant' });
    expect(anchorOfPosition({ depth: -3 })).toEqual({ anchor: 'at_depth', depth: 0, role: 'system' });
    expect(anchorOfPosition({ depth: Number.NaN })).toEqual({ anchor: 'at_depth', depth: 0, role: 'system' });
    expect(anchorOfPosition({ outlet: ' hidden ' })).toEqual({ anchor: 'named', outlet: 'hidden' });
    expect(anchorOfPosition({ outlet: '  ' })).toEqual({ anchor: 'other' });
    expect(anchorOfPosition('top')).toEqual({ anchor: 'prompt_top' });
    expect(anchorOfPosition('bottom')).toEqual({ anchor: 'prompt_bottom' });
    expect(anchorOfPosition('recap')).toEqual({ anchor: 'other', label: 'recap' });
  });
});

describe('roll truncation (D-260)', () => {
  test('toward zero from the exact binary value, never rounded up', () => {
    // 0.73's binary value is 0.729999999999999982236431605997495353221893310546875.
    expect(truncRoll(0.73)).toBe(0.7299999999);
    expect(truncRoll(0.159910392934)).toBe(0.1599103929);
    expect(truncRoll(0.12345678905)).toBe(0.123456789);
    expect(truncRoll(0.5)).toBe(0.5);
    expect(truncRoll(0)).toBe(0);
    expect(truncRoll(2 ** -33)).toBe(1e-10);
    expect(truncRoll(2 ** -40)).toBe(0);
    // The largest mulberry32 draw stays below 1 (rounding gave 0.9999999998, the shortest decimal 1 would not).
    expect(truncRoll(1 - 2 ** -32)).toBe(0.9999999997);
    for (let k = 0; k < 2000; k++) {
      const v = ((k * 2654435761) >>> 0) / 2 ** 32;
      const t = truncRoll(v);
      expect(t).toBeLessThanOrEqual(v);
      expect(v - t).toBeLessThan(1e-10);
      expect(t * 1e10 - Math.round(t * 1e10)).toBeCloseTo(0, 3);
    }
  });
});

describe('0.2 fields', () => {
  test('several deliveries: placement.deliveries lists all, delivery is the first; one delivery has no list', () => {
    const d = mapVerdict(verdict('key', { matched: ['mill'] }), { requested: { anchor: 'named', outlet: 'map' }, deliveries: [1, 3] });
    expect(d.placement).toEqual({ requested: { anchor: 'named', outlet: 'map' }, status: 'bound', delivery: 1, deliveries: [1, 3] });
    expect(mapVerdict(verdict('key', { matched: ['mill'] }), { deliveries: [2] }).placement).toEqual({ requested: { anchor: 'other' }, status: 'bound', delivery: 2 });
    expect(validateTrace(doc(d))).toEqual([]);
  });

  test('fired, not empty, not unsent, in no delivery → stopped at placement, dropped', () => {
    const d = mapVerdict(verdict('key', { matched: ['mill'], tokens: 9 }), { requested: { anchor: 'after_character' } });
    expect(d).toEqual({
      ref: { binding: 'lib-harbor', entry: 'mill' },
      title: 'The Old Mill',
      result: 'stopped',
      stopped_at: 'placement',
      reason: 'dropped',
      via: 'key',
      matched_keys: ['mill'],
      pass: 0,
      cost: { units: 9 },
      placement: { requested: { anchor: 'after_character' }, status: 'dropped' },
    });
    expect(mapVerdict(verdict('constant'), { deliveries: [] }).reason).toBe('dropped');
    expect(validateTrace(doc(d))).toEqual([]);
  });

  test('via regex: every matched key is a /re/ key that compiled; mixed or failed stays key', () => {
    const re = (matched: string[], patch: Partial<ExplainVerdict> = {}) => mapVerdict(verdict('key', { matched, ...patch }), { delivery: 0 }).via;
    expect(re(['/mill(s)?/i'])).toBe('regex');
    expect(re(['/mill/', ' /wheel/ '])).toBe('regex');
    expect(re(['/mill/', 'wheel'])).toBe('key');
    expect(re(['mill'])).toBe('key');
    // A key that failed to compile matched as its literal text: not a regex match.
    expect(re(['/(?<=a)b/'], { regexErrors: ['/(?<=a)b/'] })).toBe('key');
    // An unescaped slash inside is not a delimited regex (parseRegexKey).
    expect(re(['/a/b/'])).toBe('key');
    // Stops after match say regex too; a recursion or secondary activation keeps its via.
    expect(mapVerdict(verdict('chance', { via: 'key', matched: ['/ghost/'], detail: { needed: 0 } })).via).toBe('regex');
    expect(mapVerdict(verdict('budget-cut', { via: 'key', matched: ['/ghost/'], detail: { cost: 5, left: 1 } })).via).toBe('regex');
    expect(mapVerdict(verdict('recursion', { matched: ['/wheel/'], loop: 1 }), { delivery: 0 }).via).toBe('recursion');
    expect(mapVerdict(verdict('secondary', { matched: ['/mill/', '/night/'] }), { delivery: 0 }).via).toBe('secondary');
    expect(validateTrace(doc(mapVerdict(verdict('key', { matched: ['/mill/'] }), { delivery: 0 })))).toEqual([]);
  });

  test('woken_by from the engine, only on a recursion activation, never empty', () => {
    const by = [{ book: 'lib-harbor', id: 'river' }, { book: '@card', id: 'c1' }];
    const fired = mapVerdict(verdict('recursion', { matched: ['wheel'], loop: 1, wokenBy: by }), { delivery: 0 });
    expect(fired.woken_by).toEqual([{ binding: 'lib-harbor', entry: 'river' }, { binding: '@card', entry: 'c1' }]);
    const cut = mapVerdict(verdict('budget-cut', { via: 'recursion', matched: ['wheel'], loop: 2, wokenBy: by, detail: { cost: 5, left: 1 } }));
    expect(cut.woken_by).toHaveLength(2);
    const lost = mapVerdict(verdict('group-lost', { via: 'recursion', matched: ['wheel'], loop: 1, wokenBy: by }));
    expect(lost.woken_by).toHaveLength(2);
    // A key activation never carries it, even if a verdict had one; an empty list is left out.
    expect(mapVerdict(verdict('key', { matched: ['wheel'], wokenBy: by }), { delivery: 0 }).woken_by).toBeUndefined();
    expect(mapVerdict(verdict('recursion', { matched: ['wheel'], loop: 1, wokenBy: [] }), { delivery: 0 }).woken_by).toBeUndefined();
    // Match stops have no via, so no woken_by either.
    expect(mapVerdict(verdict('exclude-recursion', { matched: ['wheel'], loop: 1, wokenBy: by })).woken_by).toBeUndefined();
    expect(validateTrace(doc(fired, cut, lost))).toEqual([]);
  });
});
