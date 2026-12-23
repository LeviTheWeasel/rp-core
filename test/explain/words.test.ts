// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The words module (D-265 item 6; acceptance B5): every via, reason, result, placement status and
// anchor the vendored 0.2 schema knows has a short phrase and a sentence, read from the schema
// itself, so a new enum value without words fails here. Also the number helpers and the timeline
// glyphs (one column each, never emoji).
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { TRACE_SCHEMA_PATH } from './schema-helper.ts';
import type { TraceAnchor, TraceDecision, TraceTurn } from '../../src/explain/types.ts';
import {
  ANCHOR_WORDS,
  GLYPH_LEGEND,
  PLACEMENT_STATUS_WORDS,
  REASON_WORDS,
  RESULT_WORDS,
  VIA_WORDS,
  anchorShort,
  count,
  outcomeGlyph,
  percent,
  rulesOwner,
  rulesWords,
  settingWords,
  windowSize,
  type WordsContext,
} from '../../src/explain/words.ts';

interface Schema {
  $defs: {
    Decision: { properties: Record<string, { enum?: string[]; properties?: Record<string, { enum?: string[] }> }> };
    Anchor: { properties: { anchor: { enum: string[] } } };
  };
}
const schema = JSON.parse(readFileSync(TRACE_SCHEMA_PATH, 'utf8')) as Schema;
const decision = schema.$defs.Decision.properties;
const enumOf = (xs: string[] | undefined): string[] => {
  expect(xs?.length ?? 0).toBeGreaterThan(0);
  return xs!;
};

const ref = (entry: string) => ({ binding: 'harbor', entry });
const TURN: TraceTurn = { index: 4, chat_length: 4, generation: 'swipe', budget: { limit: 100, used: 10, overflowed: false }, entries: [], deliveries: [] };
const ctx = (hideKeys: boolean): WordsContext => ({
  name: (r) => (r.entry === 'rain' ? 'Rain' : `#${r.entry}`),
  hideKeys,
  turn: TURN,
  scanDepth: () => 2,
  unit: 'tokens',
});
const MINIMAL: TraceDecision = { ref: ref('mill'), result: 'stopped' };
const FULL: TraceDecision = {
  ref: ref('mill'),
  title: 'Old Mill',
  result: 'stopped',
  via: 'key',
  matched_keys: ['mill', 'grain', 'wheel', 'stone'],
  pass: 1,
  roll: { value: 0.62, needed: 0.5 },
  group: { name: 'weather', winner: ref('rain') },
  cost: { units: 1302, left: 467 },
  timers: { sticky_left: 2, cooldown_left: 3, delay_left: 6 },
  placement: { requested: { anchor: 'named', outlet: 'hidden', role: 'user' }, status: 'unbound' },
  regex_errors: ['lamp('],
  woken_by: [ref('rain'), ref('fog')],
};
const ANCHOR_FULL: TraceAnchor = { anchor: 'other', depth: 3, role: 'assistant', outlet: 'scene', label: 'recap' };

/** Words must be non-empty and never leak a JS placeholder. */
function plain(s: string): void {
  expect(s.trim().length).toBeGreaterThan(0);
  expect(s).not.toMatch(/undefined|NaN|\[object|null/);
}

describe('every schema value has words', () => {
  const cases: [string, string[], Record<string, { short: string; sentence: (x: never, c: WordsContext) => string }>][] = [
    ['via', enumOf(decision['via']?.enum), VIA_WORDS],
    ['reason', enumOf(decision['reason']?.enum), REASON_WORDS],
    ['result', enumOf(decision['result']?.enum), RESULT_WORDS],
    ['placement status', enumOf(decision['placement']?.properties?.['status']?.enum), PLACEMENT_STATUS_WORDS],
  ];
  for (const [what, values, table] of cases) {
    test(`${what}: ${values.length} values`, () => {
      for (const v of values) {
        const w = table[v];
        expect(w, `${what} ${v} has no words`).toBeDefined();
        plain(w!.short);
        for (const d of [MINIMAL, FULL, { ...FULL, via: v as never }]) {
          for (const hide of [false, true]) plain(w!.sentence(d as never, ctx(hide)));
        }
      }
      // Nothing in the table that the schema does not know.
      expect(Object.keys(table).sort()).toEqual([...values].sort());
    });
  }

  test('anchors', () => {
    const values = enumOf(schema.$defs.Anchor.properties.anchor.enum);
    for (const v of values) {
      const w = ANCHOR_WORDS[v as keyof typeof ANCHOR_WORDS];
      expect(w, `anchor ${v} has no words`).toBeDefined();
      plain(w.short);
      for (const a of [{ anchor: v } as TraceAnchor, { ...ANCHOR_FULL, anchor: v } as TraceAnchor]) {
        for (const hide of [false, true]) {
          plain(w.sentence(a, ctx(hide)));
          plain(anchorShort(a, ctx(hide)));
        }
      }
    }
    expect(Object.keys(ANCHOR_WORDS).sort()).toEqual([...values].sort());
  });

  test('every reason has a one-column glyph with a legend', () => {
    for (const [reason, w] of Object.entries(REASON_WORDS)) {
      expect(Bun.stringWidth(w.glyph), reason).toBe(1);
      expect(GLYPH_LEGEND[w.glyph], reason).toBeDefined();
      expect(outcomeGlyph({ ...MINIMAL, reason: reason as never })).toBe(w.glyph);
    }
    expect(outcomeGlyph({ ...MINIMAL, result: 'delivered' })).toBe('✓');
    expect(outcomeGlyph({ ...MINIMAL, result: 'fired_empty' })).toBe('○');
    // Text presentation only: no variation selector, no emoji.
    for (const g of Object.keys(GLYPH_LEGEND)) expect(g).not.toMatch(/[️\u{1F300}-\u{1FAFF}]/u);
  });
});

describe('sentences carry the numbers and data, and hide data with --no-titles', () => {
  test('the spec table wording', () => {
    const c = ctx(false);
    expect(REASON_WORDS.budget_cut.sentence(FULL, c)).toBe("didn't fit: needs 1 302, 467 left");
    // Trace 0.2 rev 2 §2: left can be negative (budget-exempt text is charged without a check).
    expect(REASON_WORDS.budget_cut.sentence({ ...FULL, cost: { units: 20, left: -1500 } }, c)).toBe("didn't fit: needs 20, the budget was already 1 500 over");
    expect(REASON_WORDS.budget_cut.sentence({ ...FULL, cost: { units: 20, left: 0 } }, c)).toBe("didn't fit: needs 20, 0 left");
    // Trace §2 (was R4-18): `left` is limit − used and the engine's check is strict, so an entry that needs exactly the room is cut.
    expect(REASON_WORDS.budget_cut.sentence({ ...FULL, cost: { units: 14, left: 14 } }, c)).toBe("didn't fit: needs 14, 14 left, and the lore budget must stay below its limit");
    expect(REASON_WORDS.chance.sentence(FULL, c)).toBe('random roll said no this time (rolled 62 %, needed under 50 %)');
    expect(REASON_WORDS.chance.sentence({ ...FULL, roll: { value: 0.302, needed: 0.3 } }, c)).toBe('random roll said no this time (rolled 30.2 %, needed under 30.0 %)');
    expect(REASON_WORDS.chance.sentence(MINIMAL, c)).toBe('no roll: its chance is 0');
    expect(REASON_WORDS.group_lost.sentence(FULL, c)).toBe('its group «weather» picked Rain instead');
    expect(REASON_WORDS.no_key_match.sentence(FULL, c)).toBe('not mentioned in the last 2 messages');
    expect(REASON_WORDS.delay.sentence(FULL, c)).toBe('waits until message 10');
    expect(REASON_WORDS.cooldown.sentence(FULL, c)).toBe('resting for 3 more messages');
    expect(REASON_WORDS.unbound_outlet.sentence(FULL, c)).toBe('fired, but your preset never places «hidden»');
    expect(REASON_WORDS.routed.sentence(FULL, c)).toBe('sent another way (memory)');
    expect(REASON_WORDS.generation_type.sentence(FULL, c)).toBe('not used on a swipe');
    expect(VIA_WORDS.key.sentence(FULL, c)).toBe('the chat mentioned «mill», «grain», «wheel» (+1 more)');
    expect(VIA_WORDS.recursion.sentence(FULL, c)).toBe('pulled in by other entries: «mill», «grain», «wheel» (+1 more) in Rain and #fog');
    expect(VIA_WORDS.recursion.sentence({ ...FULL, woken_by: undefined }, c)).toBe(
      'pulled in by other entries that mention «mill», «grain», «wheel» (+1 more)',
    );
    expect(VIA_WORDS.sticky.sentence(FULL, c)).toBe('still active from an earlier reply (2 more messages)');
  });

  test('hidden keys, group and outlet names', () => {
    const c = ctx(true);
    const said = [
      VIA_WORDS.key.sentence(FULL, c),
      VIA_WORDS.recursion.sentence(FULL, c),
      REASON_WORDS.group_lost.sentence(FULL, c),
      REASON_WORDS.unbound_outlet.sentence(FULL, c),
      REASON_WORDS.secondary_logic.sentence(FULL, c),
      REASON_WORDS.regex_error.sentence(FULL, c),
      anchorShort({ anchor: 'named', outlet: 'hidden' }, c),
    ].join(' | ');
    for (const secret of ['mill', 'grain', 'weather', 'hidden', 'lamp(']) expect(said).not.toContain(secret);
  });
});

describe('numbers', () => {
  test('thousands are grouped with a plain space', () => {
    expect(count(0)).toBe('0');
    expect(count(999)).toBe('999');
    expect(count(12345)).toBe('12 345');
    expect(count(1234567)).toBe('1 234 567');
    expect(count(-4200)).toBe('-4 200');
    expect(count(12.6)).toBe('13');
  });

  test('percentages are whole, never 100 % before full', () => {
    expect(percent(0.98)).toBe('98 %');
    expect(percent(0.004)).toBe('< 1 %');
    expect(percent(0)).toBe('0 %');
    expect(percent(0.996)).toBe('99 %');
    expect(percent(1)).toBe('100 %');
  });

  test('windows and rules', () => {
    expect(windowSize(65536)).toBe('64k');
    expect(windowSize(50000)).toBe('50 000');
    expect(rulesWords('native:sillytavern@1.12')).toBe('like SillyTavern');
    // rp-core's own policy names the SillyBunny build; the report still calls its rules SillyTavern's.
    expect(rulesWords('native:sillybunny@3021edcae')).toBe('like SillyTavern');
    expect(rulesOwner('native:sillybunny@3021edcae')).toBe("SillyTavern's rules");
    expect(rulesWords('portable')).toBe('the portable MORS rules');
    expect(settingWords('scan_depth', 100)).toBe('scan depth (100)');
    expect(settingWords('recursive_scanning', false)).toBe('"no recursion"');
  });
});
