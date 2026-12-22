// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The human views of `rp-core explain` (spec §5) over a made-up Harbor Town turn: the per-turn
// words for each kind of stop with their numbers, the timeline's letters and legend, the --entry
// history, and that a decision's text is printed only when the document carries it.
import { describe, expect, test } from 'bun:test';
import { decisionWords, renderEntryHistory, renderTimeline, renderTurn, stopWords } from '../../src/cli/explain-render.ts';
import { makeStyle } from '../../src/cli/repl-render.ts';
import { TRACE_STAGE_REASONS, type TraceDecision, type TraceDocument, type TraceTurn } from '../../src/explain/types.ts';

const style = makeStyle(false);
const ref = (entry: string) => ({ binding: 'harbor', entry });

const MILL: TraceDecision = {
  ref: ref('mill'),
  title: 'Mill',
  result: 'delivered',
  via: 'key',
  matched_keys: ['mill'],
  pass: 0,
  cost: { units: 24 },
  placement: { requested: { anchor: 'after_character' }, status: 'bound', delivery: 0 },
};
const STORM: TraceDecision = {
  ref: ref('storm'),
  result: 'stopped',
  stopped_at: 'selection',
  reason: 'group_lost',
  via: 'key',
  matched_keys: ['storm'],
  pass: 0,
  group: { name: 'weather', winner: ref('rain') },
};
const SECRET: TraceDecision = {
  ref: ref('secret'),
  result: 'stopped',
  stopped_at: 'placement',
  reason: 'unbound_outlet',
  via: 'constant',
  pass: 0,
  cost: { units: 9 },
  placement: { requested: { anchor: 'named', outlet: 'hidden' }, status: 'unbound' },
};
const TOWN: TraceDecision = {
  ref: ref('town'),
  result: 'stopped',
  stopped_at: 'admission',
  reason: 'budget_cut',
  via: 'constant',
  pass: 0,
  cost: { units: 210, left: 36 },
};
const ROUTER: TraceDecision = {
  ref: ref('router'),
  result: 'fired_empty',
  via: 'key',
  matched_keys: ['harbor'],
  pass: 0,
  cost: { units: 0 },
  placement: { requested: { anchor: 'before_character' }, status: 'empty' },
};

const turn = (index: number, entries: TraceDecision[]): TraceTurn => ({
  index,
  chat_length: index,
  generation: 'normal',
  seed: '1',
  budget: { limit: 246, used: 24, overflowed: false },
  entries,
  deliveries: [{ index: 0, at: { anchor: 'after_character' }, message: 2, entries: [ref('mill')], units: 24 }],
});

describe('explain human views', () => {
  test('per turn: the spec §5 lines, icons, numbers; text only when the decision carries it', () => {
    const t = turn(4, [MILL, STORM, SECRET, TOWN, ROUTER]);
    expect(decisionWords(MILL, t)).toBe('key «mill» → after character in #3 · 24');
    expect(decisionWords(STORM, t)).toBe('lost group «weather» to harbor:rain');
    expect(decisionWords(SECRET, t)).toBe('fired, but outlet «hidden» is not in the preset → not sent');
    // A blank outlet name asks for 'other': it has no name to look for in the preset.
    expect(decisionWords({ ...SECRET, placement: { requested: { anchor: 'other' }, status: 'unbound' } }, t)).toBe('fired, but its outlet has no name → not sent');
    expect(decisionWords(TOWN, t)).toBe('budget: needs 210, 36 left');
    expect(decisionWords(ROUTER, t)).toBe('key «harbor», but its text is empty → nothing to send');
    const text = renderTurn(t, style);
    expect(text).toMatch(/✅ harbor:mill "Mill" +key «mill»/);
    expect(text).toMatch(/❌ harbor:storm +lost group/);
    expect(text).toMatch(/⚠️ harbor:secret +fired, but/);
    expect(text).toMatch(/⚠️ harbor:router +key/);
    expect(text).toContain('1 of 5 entries delivered · 2 fired but not sent · budget 24 of 246');
    expect(text).not.toContain('│');
    const withText = renderTurn(turn(4, [{ ...MILL, text: 'The old mill turns.' }, { ...ROUTER, text: '' }]), style);
    expect(withText).toContain('│ The old mill turns.');
    expect(withText).toContain('(empty)');
  });

  test('every stop reason has words of its own', () => {
    const words = new Set<string>();
    for (const [stage, reasons] of Object.entries(TRACE_STAGE_REASONS)) {
      for (const reason of reasons) {
        const w = stopWords({ ref: ref('x'), result: 'stopped', stopped_at: stage as TraceDecision['stopped_at'], reason });
        expect(w).not.toContain('undefined');
        words.add(w);
      }
    }
    expect(words.size).toBe(Object.values(TRACE_STAGE_REASONS).flat().length);
  });

  test('a large turn folds its no-key-match bulk into one line', () => {
    const quiet = Array.from({ length: 60 }, (_, i): TraceDecision => ({ ref: ref(`q${i}`), result: 'stopped', stopped_at: 'match', reason: 'no_key_match', matched_keys: [], pass: 0 }));
    const text = renderTurn(turn(2, [MILL, ...quiet]), style);
    expect(text).toContain('❌ 60 more entries: no key matched 60');
    expect(text).not.toContain('harbor:q0');
  });

  test('timeline and --entry history', () => {
    const doc: TraceDocument = {
      format: 'open-lorebook-trace',
      version: '0.1',
      producer: { name: 'rp-core', policy: 'native:sillytavern@sillybunny-3021edcae' },
      run: { mode: 'replayed', seed: '0', books: [{ binding: 'harbor', name: 'Harbor', scope: 'session', entries: 2 }], cost: { method: 'chars' } },
      turns: [
        turn(1, [{ ...MILL, result: 'stopped', stopped_at: 'match', reason: 'no_key_match', via: undefined, cost: undefined, placement: undefined }, STORM]),
        turn(2, [MILL, { ...STORM, reason: 'chance', group: undefined, roll: { value: 0.62, needed: 0.25 } }]),
        turn(3, [MILL, STORM]),
        turn(4, [{ ...MILL, ...TOWN, ref: ref('mill'), title: 'Mill', placement: undefined }, STORM]),
      ],
    };
    const tl = renderTimeline(doc, style);
    expect(tl).toMatch(/entry +t1 t2 t3 t4\n/);
    expect(tl).toMatch(/harbor:mill "Mill" +· +✓ +✓ +✗b\n/);
    expect(tl).toMatch(/harbor:storm +✗g ✗c ✗g ✗g\n/);
    expect(tl).toContain('· no key matched · ✓ delivered · ✗b budget · ✗g lost its group · ✗c chance');
    const h = renderEntryHistory(doc, ref('mill'), style);
    expect(h).toContain('on t1 no key matched; delivered on t2, t3; on t4 budget: needs 210, 36 left');
    const s = renderEntryHistory(doc, ref('storm'), style);
    expect(s).toContain('on t2 chance: rolled 62 %, needed below 25 %');
  });
});
