// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The report's heuristics (D-265 item 2), each pinned at its threshold on small made-up traces:
// same-keyword pairs, budget pressure, the recursion share and its wakers, costly always-on
// entries, large entries on common keys, placement stops, entries never sent, and the folds of
// ENTRIES, CHANGES and the turn view.
import { describe, expect, test } from 'bun:test';
import { buildModel, changes, entryStats, resolve, room, suggestions, type Suggestion } from '../../src/explain/report/analysis.ts';
import {
  COME_AND_GO_MIN_PAIRS,
  FOLD_ENTRIES_OVER,
  PAIR_MIN_REPLIES,
  PAIR_MIN_SAVING,
  RECENT_CHANGES,
  SUGGESTIONS_MAX,
  SUGGESTION_LINES,
  TURN_FOLD,
} from '../../src/explain/report/heuristics.ts';
import { renderEntry, renderReport, renderTurn } from '../../src/explain/report/index.ts';
import type { TraceDecision, TraceDocument } from '../../src/explain/types.ts';
import { BOOK, handTrace, notMentioned, sent, stopped } from './gen-trace.ts';
import { validateTrace } from './schema-helper.ts';

function suggest(doc: TraceDocument): Suggestion[] {
  expect(validateTrace(doc)).toEqual([]);
  const m = buildModel(doc, resolve(doc, {}));
  const stats = entryStats(m);
  return suggestions(m, stats, room(m, stats));
}
const kinds = (doc: TraceDocument): string[] => suggest(doc).map((s) => s.kind);
const times = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

describe('same-keyword pairs', () => {
  const pairDoc = (keysB: string[], together: number, n = 10): TraceDocument =>
    handTrace(
      times(n, (i) => {
        const a = i < n ? sent('ferry', 'key', ['ferry', 'boat'], 700) : notMentioned('ferry');
        const b = i < together ? sent('timetable', 'key', keysB, 300) : notMentioned('timetable');
        return [a, b];
      }),
    );

  test('found at Jaccard ≥ 0.5 and sent together on ≥ 85 % of the replies', () => {
    const s = suggest(pairDoc(['ferry', 'boat'], 9)).find((x) => x.kind === 'pairs');
    expect(s?.kind).toBe('pairs');
    if (s?.kind !== 'pairs') return;
    expect(s.pairs.map((p) => [p.a.row.name, p.b.row.name])).toEqual([['Ferry', 'Timetable']]);
    expect(s.saves).toBe(300);
    expect(renderReport(pairDoc(['ferry', 'boat'], 9))).toContain('Ferry 700  ⇄  Timetable 300  «ferry», «boat»');
  });

  test('not found below the thresholds', () => {
    expect(kinds(pairDoc(['ferry', 'pier', 'dock'], 9))).not.toContain('pairs'); // Jaccard 1/4
    expect(kinds(pairDoc(['ferry', 'boat'], 8))).not.toContain('pairs'); // together 0.8
    expect(kinds(pairDoc(['ferry', 'boat'], PAIR_MIN_REPLIES - 1, PAIR_MIN_REPLIES - 1))).not.toContain('pairs');
  });
});

describe('budget pressure', () => {
  test('usually ≥ 90 % full: the entries cut most often, with their sizes', () => {
    const doc = handTrace(
      times(4, (i) => [
        sent('town', 'constant', [], 9000),
        i % 2 === 0 ? stopped('mill', { stopped_at: 'admission', reason: 'budget_cut', cost: { units: 1100, left: 1000 } }) : sent('mill', 'key', ['mill'], 1100),
      ]),
      { fill: [0.95, 0.99, 0.95, 0.99] },
    );
    const s = suggest(doc).find((x) => x.kind === 'budget');
    expect(s?.kind === 'budget' && s.full).toBe(true);
    const out = renderReport(doc);
    expect(out).toContain('The lore budget is nearly full (95 %) on most replies; something was cut on 2 of 4.');
    expect(out).toContain('Cut most often: Mill 1 100 (cut 2 ×).');
    expect(out).toContain('Full and cutting on 2 of 4 replies (last: t2, t6).');
  });

  test('under 90 % and never cut: nothing', () => {
    expect(kinds(handTrace(times(4, () => [sent('town', 'constant', [], 100)]), { fill: [0.5, 0.5, 0.89, 0.5] }))).not.toContain('budget');
  });
});

describe('recursion share', () => {
  const doc = (pulled: number): TraceDocument =>
    handTrace([
      [
        sent('town', 'constant', [], 100),
        sent('market', 'constant', [], 100),
        sent('tides', 'key', ['tide'], 100),
        ...times(pulled, (i) => sent(`r${i}`, 'recursion', ['town'], 50, { woken_by: [{ binding: BOOK, entry: 'town' }] })),
      ],
    ]);

  test('at ≥ 25 % of the sent entries, with the top wakers', () => {
    const out = renderReport(doc(1));
    expect(out).toContain('On the last reply (t2), 1 of 4 sent entries (50 tokens) were pulled in by other entries.');
    expect(out).toContain('Mostly by Town. If those mentions are incidental');
  });

  test('under 25 %: nothing', () => {
    expect(kinds(handTrace([[...times(4, (i) => sent(`k${i}`)), sent('r', 'recursion', ['k0'], 50, { woken_by: [{ binding: BOOK, entry: 'k0' }] })]]))).not.toContain(
      'recursion',
    );
  });
});

describe('costly always-on entries (size only)', () => {
  test('≥ 10 % of the budget', () => {
    expect(renderReport(handTrace([[sent('rules', 'constant', [], 1000)]]))).toContain(
      'Rules (1 000, 10 % of the budget) is always on; if needed only sometimes, give it keywords.',
    );
    expect(kinds(handTrace([[sent('rules', 'constant', [], 999)]]))).not.toContain('costly');
  });
});

describe('large entries on common keys', () => {
  const doc = (hits: number, exclude: boolean): TraceDocument =>
    handTrace(
      times(10, (i) => [
        i < hits
          ? sent('keeper', 'key', ['light'], 600)
          : exclude
            ? stopped('keeper', { stopped_at: 'match', reason: 'exclude_recursion', matched_keys: ['light'], via: undefined })
            : sent('keeper', 'key', ['lamp'], 600),
      ]),
    );

  test('a key matched on ≥ 60 % of the replies it reached match', () => {
    expect(renderReport(doc(6, false))).toContain('Keeper (600) wakes on common words («light»): the chat has them on 60 % of replies.');
    expect(kinds(doc(5, false))).not.toContain('common');
  });

  test('an entry that ignores other entries gets its own wording when the chat itself has its keys', () => {
    const out = renderReport(doc(7, true));
    expect(out).toContain('Keeper ignores mentions in other entries, but its own keys are everyday words («light»):');
    expect(out).toContain('it reached the model on 7 replies (last: t8, t10, t12, t14).');
  });

  test('keys matched only in other entries (exclude_recursion stops, recursion) are not the chat\'s common words', () => {
    // Sent 3 times by the chat, stopped 7 times because only other entries mention «light».
    expect(kinds(doc(3, true))).not.toContain('common');
    // Pulled in by recursion on most replies: the keys matched other entries' text.
    const pulled = handTrace(
      times(10, (i) => [
        sent('town', 'constant', [], 100),
        i < 3 ? sent('keeper', 'key', ['light'], 600) : sent('keeper', 'recursion', ['light'], 600, { woken_by: [{ binding: BOOK, entry: 'town' }] }),
      ]),
    );
    expect(kinds(pulled)).not.toContain('common');
  });
});

describe('placement stops and entries never sent', () => {
  test('an outlet the preset never places is named first', () => {
    const doc = handTrace([
      [
        sent('town', 'constant', [], 100),
        stopped('door', {
          stopped_at: 'placement',
          reason: 'unbound_outlet',
          matched_keys: ['door'],
          placement: { requested: { anchor: 'named', outlet: 'hidden' }, status: 'unbound' },
        }),
      ],
    ]);
    expect(kinds(doc)[0]).toBe('placement');
    expect(renderReport(doc)).toContain('⚠ Door fired on 1 reply (t2), but your preset never places «hidden».');
  });

  test('never sent: named with the reason; switched off only counted; routed entries are not lore misses', () => {
    const doc = handTrace(
      times(3, () => [
        sent('town', 'constant', [], 100),
        notMentioned('fog'),
        stopped('fair', { stopped_at: 'eligibility', reason: 'disabled' }),
        stopped('ledger', { stopped_at: 'eligibility', reason: 'routed' }),
      ]),
    );
    const out = renderReport(doc);
    expect(out).toContain('⚠ 1 entry never reached the model:');
    expect(out).toContain('    Fog (not mentioned)');
    expect(out).toContain('    1 more is switched off.');
    expect(out).not.toContain('Ledger (');
  });
});

describe('caps and folds', () => {
  test(`at most ${SUGGESTIONS_MAX} suggestions of at most ${SUGGESTION_LINES} lines`, () => {
    const doc = handTrace(
      times(10, (i) => [
        sent('rules', 'constant', [], 2000),
        sent('ferry', 'key', ['ferry'], 700),
        sent('boat', 'key', ['ferry'], 700),
        i < 6 ? sent('keeper', 'key', ['light'], 600) : stopped('keeper', { stopped_at: 'match', reason: 'exclude_recursion', matched_keys: ['light'], via: undefined }),
        sent('r', 'recursion', ['rules'], 50, { woken_by: [{ binding: BOOK, entry: 'rules' }] }),
        stopped('mill', { stopped_at: 'admission', reason: 'budget_cut', cost: { units: 9000, left: 100 } }),
        stopped('door', { stopped_at: 'placement', reason: 'unbound_slot', matched_keys: ['door'], placement: { requested: { anchor: 'before_examples' }, status: 'unbound' } }),
        notMentioned('fog'),
      ]),
      { fill: times(10, () => 0.99) },
    );
    expect(suggest(doc).length).toBeGreaterThan(SUGGESTIONS_MAX);
    const lines = renderReport(doc).split('\n');
    const from = lines.findIndex((l) => l.startsWith('SUGGESTIONS'));
    const to = lines.findIndex((l, i) => i > from && l === '');
    const block = lines.slice(from + 1, to);
    const items = block.filter((l) => l.startsWith('  ⚠'));
    expect(items.length).toBe(SUGGESTIONS_MAX);
    let run = 0;
    for (const l of block) {
      run = l.startsWith('  ⚠') ? 1 : run + 1;
      expect(run).toBeLessThanOrEqual(SUGGESTION_LINES);
    }
  });

  test(`ENTRIES folds the entries sent on every reply when the book has more than ${FOLD_ENTRIES_OVER}`, () => {
    const book = (n: number): TraceDocument => handTrace(times(2, () => times(n, (i) => sent(`e${i}`, 'constant', [], 10))));
    expect(renderReport(book(FOLD_ENTRIES_OVER + 1))).toContain(`Sent on every reply (${FOLD_ENTRIES_OVER + 1}): E0, E1,`);
    expect(renderReport(book(FOLD_ENTRIES_OVER))).not.toContain('Sent on every reply (');
  });

  test(`the turn view folds more than ${TURN_FOLD} entries with the same reason`, () => {
    const turn = (n: number): TraceDocument => handTrace([[sent('town', 'constant', [], 10), ...times(n, (i) => notMentioned(`q${i}`))]]);
    expect(renderTurn(turn(TURN_FOLD + 1))).toContain(`  ${TURN_FOLD + 1} entries not mentioned in the last 2 messages: Q0, Q1,`);
    expect(renderTurn(turn(TURN_FOLD))).not.toContain('entries not mentioned');
  });
});

describe('CHANGES', () => {
  const flip = (n: number): TraceDocument =>
    handTrace(times(n, (i) => [sent('town', 'constant', [], 10), i % 2 === 0 ? sent('ferry') : notMentioned('ferry'), i === n - 1 ? sent('mill') : notMentioned('mill')]));

  test(`come-and-go entries fold only on chats with at least ${COME_AND_GO_MIN_PAIRS} reply pairs`, () => {
    const many = changes(buildModel(flip(COME_AND_GO_MIN_PAIRS + 1), resolve(flip(1), {})));
    expect(many.comeAndGo.map((r) => r.name)).toEqual(['Ferry']);
    const out = renderReport(flip(COME_AND_GO_MIN_PAIRS + 1), { changes: 'all' });
    expect(out).toContain('Come and go on many replies, not listed below (1): Ferry');
    expect(out).toContain('✓ Mill: the chat mentioned «mill»');
    expect(out).not.toContain('✓ Ferry');
    const few = changes(buildModel(flip(COME_AND_GO_MIN_PAIRS), resolve(flip(1), {})));
    expect(few.comeAndGo).toEqual([]);
  });

  test(`only the last ${RECENT_CHANGES} changed replies by default`, () => {
    const doc = flip(COME_AND_GO_MIN_PAIRS); // every reply changes, nothing folded
    const recent = renderReport(doc);
    expect(recent).toContain(`(${COME_AND_GO_MIN_PAIRS - 1 - RECENT_CHANGES} earlier replies with changes: --changes all)`);
    expect(recent).not.toContain('starts with');
    const all = renderReport(doc, { changes: 'all' });
    expect(all).toContain('t2   starts with 2 of 3 sent');
    expect(all).not.toContain('earlier replies');
  });

  test('back to the usual set', () => {
    const usual = (): TraceDecision[] => [sent('town', 'constant', [], 10), sent('mill')];
    const doc = handTrace([usual(), usual(), [sent('town', 'constant', [], 10), notMentioned('mill')], usual()]);
    const out = renderReport(doc);
    expect(out).toContain('  t6  ✗ Mill: not mentioned in the last 2 messages');
    expect(out).toContain('  t8  back to the usual set (✓ Mill)');
  });
});

describe('review fixes', () => {
  test(`pairs whose smaller entry is under ${PAIR_MIN_SAVING * 100} % of the budget take no slot`, () => {
    const pair = (small: number): TraceDocument =>
      handTrace(times(10, () => [sent('ferry', 'key', ['ferry', 'boat'], 700), sent('timetable', 'key', ['ferry', 'boat'], small)]));
    expect(kinds(pair(100))).toContain('pairs'); // 1 % of 10 000
    expect(kinds(pair(99))).not.toContain('pairs');
  });

  test('ENTRIES folds every entry sent on every reply, whichever way it fired', () => {
    const book = handTrace(
      times(2, (t) => [
        ...times(FOLD_ENTRIES_OVER, (i) => sent(`e${i}`, 'constant', [], 10)),
        t === 0 ? sent('mixed', 'key', ['m'], 10) : sent('mixed', 'recursion', ['m'], 10, { woken_by: [{ binding: BOOK, entry: 'e0' }] }),
      ]),
    );
    const out = renderReport(book);
    expect(out).toContain(`Sent on every reply (${FOLD_ENTRIES_OVER + 1}):`);
    expect(out).not.toMatch(/\n {2}Mixed +2 \/ 2/);
  });

  test('ROOM says the budget as the share of the window after the reply reserve, when the trace states both', () => {
    const doc = handTrace([[sent('town', 'constant', [], 100)]], { limit: 9_990 });
    const stated: TraceDocument = { ...doc, run: { ...doc.run, settings: { window: 40_960, budget: 9_990, budget_share: 0.25, reserve: 1000 } } };
    expect(renderReport(stated)).toContain('Lore budget 9 990 tokens (25 % of 40k minus 1 000 for the reply)');
    // A limit that is not that share (something else took a part) keeps the plain share of the window.
    const other: TraceDocument = { ...stated, run: { ...stated.run, settings: { ...stated.run.settings, reserve: 8000 } } };
    expect(renderReport(other)).toContain('(24 % of a 40k window)');
  });

  test('CHANGES: a reply where only come-and-go entries changed is not listed, nor called back to the usual set', () => {
    const n = COME_AND_GO_MIN_PAIRS + 2;
    // Ferry flips on every reply (folded at the top); Rain comes once and leaves; Mill is usual (sent on most).
    const doc = handTrace(
      times(n, (i) => [
        sent('town', 'constant', [], 10),
        i % 2 === 0 ? sent('ferry') : notMentioned('ferry'),
        i === 5 ? sent('rain', 'key', ['rain']) : notMentioned('rain'),
        sent('mill'),
      ]),
    );
    const out = renderReport(doc, { changes: 'all' });
    expect(out).toContain('Come and go on many replies, not listed below (1): Ferry');
    expect(out).toContain('t12  ✓ Rain: the chat mentioned «rain»');
    expect(out).toContain('t14  ✗ Rain: not mentioned in the last 2 messages');
    expect(out).not.toContain('back to the usual set');
    expect(out.split('\n').filter((l) => /^ {2}t\d+ /.test(l)).length).toBe(3); // start, ✓ Rain, ✗ Rain
  });

  test('the entry view: sent replies are one run whichever way they fired; wakers named from a wider document', () => {
    const doc = handTrace(
      times(4, (i) => [
        sent('town', 'constant', [], 10),
        i % 2 === 0 ? sent('keeper', 'key', ['light']) : sent('keeper', 'recursion', ['light'], 10, { woken_by: [{ binding: BOOK, entry: 'town' }] }),
      ]),
    );
    const narrowed: TraceDocument = {
      ...doc,
      run: { ...doc.run, filter: { refs: [{ binding: BOOK, entry: 'keeper' }] } },
      turns: doc.turns.map((t) => ({ ...t, entries: t.entries.filter((d) => d.ref.entry === 'keeper') })),
    };
    const ref = { binding: BOOK, entry: 'keeper' };
    expect(renderEntry(narrowed, ref)).toContain('  t2–t8  sent every reply (mentioned 2 ×, pulled in 2 ×); pulled in by #town');
    expect(renderEntry(narrowed, ref, { titlesFrom: doc })).toContain('pulled in by Town');
    const oneWay = handTrace(times(3, () => [sent('town', 'constant', [], 10), sent('keeper', 'recursion', ['light'], 10, { woken_by: [{ binding: BOOK, entry: 'town' }] })]));
    const narrowOne: TraceDocument = {
      ...oneWay,
      run: { ...oneWay.run, filter: { refs: [ref] } },
      turns: oneWay.turns.map((t) => ({ ...t, entries: t.entries.filter((d) => d.ref.entry === 'keeper') })),
    };
    expect(renderEntry(narrowOne, ref)).toContain('pulled in by another entry: «light» in #town');
    expect(renderEntry(narrowOne, ref, { titlesFrom: oneWay })).toContain('pulled in by another entry: «light» in Town');
    expect(renderEntry(narrowOne, ref, { titlesFrom: oneWay, titles: false })).toContain('pulled in by #town');
  });

  test('the turn view: size and place before the sentence, a quiet producer note left out, codes hidden as words', () => {
    const doc = handTrace([[sent('town', 'key', ['harbor'], 1234)]]);
    const noted: TraceDocument = {
      ...doc,
      turns: [{ ...doc.turns[0]!, diagnostics: [
        { code: 'replay.simulated_seed', severity: 'info', message: 'Seeds were derived.' },
        { code: 'trace.inputs_changed', severity: 'warning', message: 'The book «secret» changed.' },
      ] }],
    };
    const out = renderTurn(noted, { width: 40 });
    expect(out).toContain('  Town          1 234  after the charac…');
    expect(out).not.toContain('Seeds were derived');
    expect(renderTurn(noted, { titles: false })).toContain('Note: changed inputs');
    expect(renderTurn(noted, { titles: false })).not.toContain('secret');
  });

  test('--with-text on a trace without text says so', () => {
    const doc = handTrace([[sent('town', 'constant', [], 10)]]);
    expect(renderReport(doc, { withText: true })).toEndWith('This trace holds no entry text (it was made without --with-text).');
    expect(renderReport(doc)).not.toContain('no entry text');
  });

  test('a turn view of a trace whose every reply was unavailable says no entry was decided', () => {
    const doc = handTrace([[sent('town', 'constant', [], 10)]]);
    const lost: TraceDocument = {
      ...doc,
      turns: [{ ...doc.turns[0]!, status: 'unavailable', entries: [], deliveries: [], diagnostics: [{ code: 'turn.not_recorded', severity: 'warning' }] }],
    };
    expect(renderReport(lost)).toContain('No reply could be rebuilt, so no entry was decided.');
  });
});
