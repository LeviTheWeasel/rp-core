// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// explain/map.ts (D-248, D-247): every engine reason lands on the right stage and trace reason, the
// detail fields land where the trace wants them, and every mapped decision validates against the
// vendored schema. Compile-time exhaustiveness is the `never` check in map.ts (tsc); the CASES table
// below is a Record over every reason, so a new reason also breaks this file until it has a case.
import { describe, expect, test } from 'bun:test';
import type { LoreFireReason, LoreSkipReason, LoreVerdict } from '../../src/lore/engine.ts';
import { anchorOfPosition, mapVerdict, type DecisionContext, type ExplainVerdict } from '../../src/explain/map.ts';
import { TRACE_STAGE_REASONS, type TraceDecision, type TraceDocument, type TraceReason, type TraceStage } from '../../src/explain/types.ts';
import { validateTrace } from './schema-helper.ts';

function verdict(why: LoreFireReason | LoreSkipReason, patch: Partial<ExplainVerdict> = {}): LoreVerdict {
  const fired = ['constant', 'key', 'secondary', 'sticky', 'recursion'].includes(why);
  return { book: 'lib-harbor', id: 'mill', title: 'The Old Mill', fired, why, matched: [], loop: 0, tokens: 12, ...patch } as LoreVerdict;
}

/** One decision wrapped in a minimal trace, for the schema. */
function doc(...entries: TraceDecision[]): TraceDocument {
  return {
    format: 'open-lorebook-trace',
    version: '0.1',
    producer: { name: 'rp-core', policy: 'native:sillytavern@sillybunny-3021edcae' },
    run: { mode: 'replayed', seed: '0', books: [{ binding: 'lib-harbor', name: 'Harbor Town', scope: 'session' }], cost: { method: 'tokenizer', tokenizer: 'o200k' } },
    turns: [{ index: 1, chat_length: 1, generation: 'normal', budget: { limit: 100, used: 0, overflowed: false }, entries, deliveries: [] }],
  };
}

type Expected = { result: TraceDecision['result']; stage?: TraceStage; reason?: TraceReason; via?: TraceDecision['via'] };

/** Every engine reason, with a typical verdict and what it must map to. */
const CASES: Record<LoreFireReason | LoreSkipReason, { v: LoreVerdict; ctx?: DecisionContext; want: Expected }> = {
  constant: { v: verdict('constant'), ctx: { requested: { anchor: 'after_character' }, delivery: 0 }, want: { result: 'delivered', via: 'constant' } },
  key: { v: verdict('key', { matched: ['mill'] }), ctx: { requested: { anchor: 'after_character' }, delivery: 0 }, want: { result: 'delivered', via: 'key' } },
  secondary: { v: verdict('secondary', { matched: ['mill', 'night'] }), ctx: { requested: { anchor: 'before_character' } }, want: { result: 'delivered', via: 'secondary' } },
  sticky: { v: verdict('sticky', { detail: { remaining: 2 } }), ctx: { requested: { anchor: 'before_character' } }, want: { result: 'delivered', via: 'sticky' } },
  recursion: { v: verdict('recursion', { matched: ['wheel'], loop: 1 }), ctx: { requested: { anchor: 'before_character' } }, want: { result: 'delivered', via: 'recursion' } },
  disabled: { v: verdict('disabled'), want: { result: 'stopped', stage: 'eligibility', reason: 'disabled' } },
  delay: { v: verdict('delay', { detail: { remaining: 3 } }), want: { result: 'stopped', stage: 'eligibility', reason: 'delay' } },
  cooldown: { v: verdict('cooldown', { detail: { remaining: 2 } }), want: { result: 'stopped', stage: 'eligibility', reason: 'cooldown' } },
  'no-key-match': { v: verdict('no-key-match'), want: { result: 'stopped', stage: 'match', reason: 'no_key_match' } },
  'secondary-logic': { v: verdict('secondary-logic', { matched: ['mill'] }), want: { result: 'stopped', stage: 'match', reason: 'secondary_logic' } },
  chance: {
    v: verdict('chance', { via: 'key', matched: ['ghost'], detail: { rolled: 0.73, needed: 0.5 } }),
    want: { result: 'stopped', stage: 'selection', reason: 'chance', via: 'key' },
  },
  'budget-cut': {
    v: verdict('budget-cut', { via: 'constant', detail: { cost: 211, left: 36 } }),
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

  test('a fired roll is kept; a sticky fire carries sticky_left', () => {
    expect(mapVerdict(verdict('key', { detail: { rolled: 0.16, needed: 0.5 } })).roll).toEqual({ value: 0.16, needed: 0.5 });
    expect(mapVerdict(verdict('sticky', { detail: { remaining: 2 } })).timers).toEqual({ sticky_left: 2 });
    // A non-sticky fire's remaining is not a sticky window.
    expect(mapVerdict(verdict('key', { detail: { remaining: 2 } })).timers).toBeUndefined();
  });

  test('fired with empty text → fired_empty, placement status empty, even when unsent says otherwise', () => {
    const d = mapVerdict(verdict('constant', { tokens: 0 }), { emptyText: true, requested: { anchor: 'named', outlet: 'hidden' }, unsent: '{{outlet::hidden}}' });
    expect(d.result).toBe('fired_empty');
    expect(d.stopped_at).toBeUndefined();
    expect(d.placement).toEqual({ requested: { anchor: 'named', outlet: 'hidden' }, status: 'empty' });
    expect(validateTrace(doc(d))).toEqual([]);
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

  test('regex errors ride on the decision', () => {
    expect(mapVerdict(verdict('regex-error', { regexErrors: ['/(?<=a)b/'] })).regex_errors).toEqual(['/(?<=a)b/']);
    expect(mapVerdict(verdict('key', { regexErrors: ['/(?<=a)b/'] })).regex_errors).toEqual(['/(?<=a)b/']);
    expect(mapVerdict(verdict('key')).regex_errors).toBeUndefined();
  });

  test('chance: roll only when a value was drawn (probability 0 draws none)', () => {
    expect(mapVerdict(verdict('chance', { via: 'key', detail: { rolled: 0.73, needed: 0.5 } })).roll).toEqual({ value: 0.73, needed: 0.5 });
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
    expect(mapVerdict(verdict('budget-cut', { via: 'constant', detail: { cost: 211, left: 36 } }))).toMatchObject({
      stopped_at: 'admission',
      reason: 'budget_cut',
      cost: { units: 211, left: 36 },
    });
    expect(mapVerdict(verdict('budget-cut', { via: 'key', detail: { cost: 20, left: 36, overflowed: true } }))).toMatchObject({
      reason: 'budget_overflowed',
      cost: { units: 20, left: 36 },
    });
    expect(mapVerdict(verdict('budget-cut', { via: 'key', tokens: 9 })).cost).toEqual({ units: 9 });
  });

  test('via after match comes from D-246 via; without it, a fallback guess keeps the decision valid', () => {
    expect(mapVerdict(verdict('budget-cut', { via: 'sticky', detail: { cost: 5, left: 1 } })).via).toBe('sticky');
    expect(mapVerdict(verdict('chance', { detail: { rolled: 0.9, needed: 0.1 } })).via).toBe('constant');
    expect(mapVerdict(verdict('chance', { matched: ['ghost'], detail: { rolled: 0.9, needed: 0.1 } })).via).toBe('key');
    expect(mapVerdict(verdict('group-lost', { matched: ['wheel'], loop: 2 })).via).toBe('recursion');
  });
});

describe('anchors of positions (D-247)', () => {
  test('slots, author note (with its depth and role), depth, outlets, rp-core-only positions', () => {
    expect(anchorOfPosition('before')).toEqual({ anchor: 'before_character' });
    expect(anchorOfPosition('after')).toEqual({ anchor: 'after_character' });
    expect(anchorOfPosition('examples_before')).toEqual({ anchor: 'before_examples' });
    expect(anchorOfPosition('examples_after')).toEqual({ anchor: 'after_examples' });
    expect(anchorOfPosition('note_before', { depth: 4, role: 'system' })).toEqual({ anchor: 'author_note_top', depth: 4, role: 'system' });
    expect(anchorOfPosition('note_after', { depth: 2, role: 'user' })).toEqual({ anchor: 'author_note_bottom', depth: 2, role: 'user' });
    expect(anchorOfPosition('note_after')).toEqual({ anchor: 'author_note_bottom' });
    expect(anchorOfPosition({ depth: 2 })).toEqual({ anchor: 'at_depth', depth: 2, role: 'system' });
    expect(anchorOfPosition({ depth: 1.7, role: 'assistant' })).toEqual({ anchor: 'at_depth', depth: 1, role: 'assistant' });
    expect(anchorOfPosition({ depth: -3 })).toEqual({ anchor: 'at_depth', depth: 0, role: 'system' });
    expect(anchorOfPosition({ depth: Number.NaN })).toEqual({ anchor: 'at_depth', depth: 0, role: 'system' });
    expect(anchorOfPosition({ outlet: ' hidden ' })).toEqual({ anchor: 'named', outlet: 'hidden' });
    expect(anchorOfPosition({ outlet: '  ' })).toEqual({ anchor: 'other' });
    for (const p of ['top', 'bottom', 'recap'] as const) expect(anchorOfPosition(p)).toEqual({ anchor: 'other' });
  });
});
