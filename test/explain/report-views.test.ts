// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The human views over a trace document (D-265): the book report, the turn view, the entry view
// and the timeline, pinned whole on a made-up three-reply harbour book; then the rules that hold on
// any trace: names before ids (ids only with `ids`), no titles, keys, group or outlet names with
// titles off, entry text only with `withText`, unavailable turns listed, which view `render` picks,
// and that the same document always renders the same bytes. The generated traces validate.
import { describe, expect, test } from 'bun:test';
import { render, renderEntry, renderReport, renderTimeline, renderTurn } from '../../src/explain/report/index.ts';
import type { TraceDocument } from '../../src/explain/types.ts';
import { BOOK, ID, genTrace, handTrace, notMentioned, sent, stopped } from './gen-trace.ts';
import { validateTrace } from './schema-helper.ts';

const r = (entry: string) => ({ binding: BOOK, entry });
const door = stopped('door', {
  stopped_at: 'placement',
  reason: 'unbound_outlet',
  matched_keys: ['door'],
  placement: { requested: { anchor: 'named', outlet: 'hidden' }, status: 'unbound' },
});
const fixed = () => [
  stopped('fair', { stopped_at: 'eligibility', reason: 'disabled' }),
  stopped('omen', { stopped_at: 'selection', reason: 'chance', via: 'constant' }),
  notMentioned('fog'),
];
const weather = (winner: 'rain' | 'storm') =>
  (['rain', 'storm'] as const).map((e) =>
    e === winner
      ? sent(e, 'constant', [], 4, { group: { name: 'weather' } })
      : stopped(e, { stopped_at: 'selection', reason: 'group_lost', via: 'constant', group: { name: 'weather', winner: r(winner) } }),
  );
const MINI = handTrace(
  [
    [sent('beacon', 'key', ['beacon'], 4), notMentioned('mill'), door, ...fixed(), ...weather('rain')],
    [notMentioned('beacon'), sent('mill', 'key', ['mill'], 4), notMentioned('door'), ...fixed(), ...weather('storm')],
    [notMentioned('beacon'), notMentioned('mill'), notMentioned('door'), ...fixed(), ...weather('rain')],
  ],
  { limit: 6144 },
);

describe('a three-reply harbour book, whole', () => {
  test('it is a valid 0.2 trace', () => expect(validateTrace(MINI)).toEqual([]));

  test('the book report with its timeline', () => {
    expect(render(MINI, { view: 'report', timeline: true })).toBe(
      [
        'Harbor Town · 8 entries · 3 replies replayed (t2–t6)',
        'Rules: like SillyTavern. Sizes in tokens (o200k). t2 = the reply at message 2.',
        '',
        'ROOM',
        '  Lore budget 6 144 tokens (15 % of a 40k window), usually < 1 % full.',
        '  Never full: nothing was cut for room.',
        '  Always on: 2 entries, 8 tokens (< 1 % of the budget); 2 of them take turns in a group.',
        '',
        'SUGGESTIONS  (heuristics, not decisions)',
        '  ⚠ Door fired on 1 reply (t2), but your preset never places «hidden».',
        '  ⚠ 2 entries never reached the model:',
        '      Omen (random roll), Fog (not mentioned)',
        '      1 more is switched off.',
        '',
        'ENTRIES          sent    most common reason when not',
        '  Beacon        1 / 3    not mentioned',
        '  Mill          1 / 3    not mentioned',
        '  Door          0 / 3    not mentioned (1 × no place in the preset)',
        '  Fair          0 / 3    switched off',
        '  Omen          0 / 3    random roll',
        '  Fog           0 / 3    not mentioned',
        '  Rain          2 / 3    lost its group',
        '  Storm         1 / 3    lost its group',
        '',
        'CHANGES  (replies where something changed; unchanged replies are not listed)',
        '  t2  starts with 2 of 8 sent',
        '  t4  ✓ Mill: the chat mentioned «mill»',
        '      ✓ Storm: always on',
        '      ✗ Beacon: not mentioned in the last 2 messages',
        '      ✗ Rain: its group «weather» picked Storm instead',
        '  t6  back to the usual set (✓ Rain, ✗ Mill, ✗ Storm)',
        '',
        'TIMELINE  t2–t6, one column per reply',
        '          t2 t4 t6',
        '  Beacon  ✓  ·  ·',
        '  Mill    ·  ✓  ·',
        '  Door    p  ·  ·',
        '  Fair    o  o  o',
        '  Omen    r  r  r',
        '  Fog     ·  ·  ·',
        '  Rain    ✓  g  ✓',
        '  Storm   g  ✓  g',
        '  ✓ sent   · not mentioned   o switched off   r random roll   g lost its group',
        '  p fired, but not placed',
      ].join('\n'),
    );
  });

  test('the turn view: changed since the previous reply, Sent, Not sent', () => {
    expect(render(MINI, { view: 'turn', turn: 4 })).toBe(
      [
        't4 · 2 sent, 6 not',
        '',
        'Changed since the previous reply (t2)',
        '  ✓ Mill          the chat mentioned «mill»',
        '  ✓ Storm         always on',
        '  ✗ Beacon        not mentioned in the last 2 messages',
        '  ✗ Rain          its group «weather» picked Storm instead',
        '',
        'Sent (2)',
        '  Mill          4  after the character  the chat mentioned «mill»',
        '  Storm         4  after the character  always on',
        '',
        'Not sent (6)',
        '  Beacon        not mentioned in the last 2 messages',
        '  Door          not mentioned in the last 2 messages',
        '  Fair          switched off',
        '  Omen          no roll: its chance is 0',
        '  Fog           not mentioned in the last 2 messages',
        '  Rain          its group «weather» picked Storm instead',
        'Budget: 8 of 6 144 tokens.',
      ].join('\n'),
    );
  });

  test('the entry view as runs, with its timeline row', () => {
    expect(render(MINI, { entry: r('rain'), timeline: true })).toBe(
      [
        'Rain · Harbor Town · sent on 2 of 3 replies',
        '  t2  sent (always on)',
        '  t4  its group «weather» picked Storm instead',
        '  t6  sent (always on)',
        '',
        'TIMELINE  t2–t6, one column per reply',
        '        t2 t4 t6',
        '  Rain  ✓  g  ✓',
        '  ✓ sent   g lost its group',
      ].join('\n'),
    );
  });

  test('the first reply has nothing to compare with; a turn not in the trace says so', () => {
    expect(renderTurn(MINI, { turn: 2 })).toContain('\nNo earlier reply in this trace to compare with.\n');
    expect(renderTurn(MINI, { turn: 99 })).toBe('t99 is not in this trace.');
    // A document holding one turn (as --json --turn emits) has no previous reply either.
    expect(renderTurn({ ...MINI, turns: [MINI.turns[1]!] })).toContain('No earlier reply in this trace to compare with.');
  });
});

describe('names, ids, titles and text', () => {
  const LONG = genTrace({ answers: 60, entries: 25, withText: true });
  const TITLES = ['Old Mill', 'Lighthouse Keeper', 'Ferry Timetable', 'Night Market Rules', 'Hidden Door', 'Signal Router'];
  const KEYS = ['«mill»', '«grain»', '«ferry»', '«boat»', '«light»', '«weather»', '«hidden»', '«r15»', '«r16»'];
  const views = (doc: TraceDocument, o: object): string =>
    [
      render(doc, { ...o, view: 'report', timeline: true, changes: 'all' }),
      ...doc.turns.slice(0, 12).map((t) => renderTurn(doc, { ...o, turn: t.index })),
      renderEntry(doc, r(ID.mill), o),
      renderEntry(doc, r(ID.rain), o),
      renderEntry(doc, r(ID.door), o),
    ].join('\n');

  test('names first; book:id only with ids', () => {
    const plain = views(LONG, {});
    expect(plain).toContain('Old Mill');
    expect(plain).not.toContain(`${BOOK}:`);
    expect(views(LONG, { ids: true })).toContain(`Old Mill (${BOOK}:${ID.mill})`);
  });

  test('titles off: entries by #id (one book read), and no keys, group or outlet names', () => {
    for (const out of [views(LONG, { titles: false }), views(genTrace({ answers: 60, entries: 25, titles: false }), {})]) {
      for (const t of TITLES) expect(out).not.toContain(t);
      for (const k of KEYS) expect(out).not.toContain(k);
      expect(out).toContain(`#${ID.mill}`);
      expect(out).not.toContain(`«Harbor Town» #`);
    }
  });

  test('with ids the title is cut, never the id; with several books an untitled entry names its book', () => {
    const long = genTrace({ answers: 6, entries: 25 });
    const out = renderTurn(long, { ids: true, width: 60 });
    expect(out).toContain(`(${BOOK}:${ID.mill})`);
    const twoBooks: TraceDocument = {
      ...MINI,
      run: { ...MINI.run, books: [...MINI.run.books, { binding: 'quay', name: 'Quay', scope: 'global', entries: 0, settings: {} }] },
    };
    expect(renderTurn(twoBooks, { titles: false })).toContain('«Harbor Town» #mill');
    expect(renderTurn(MINI, { titles: false })).toContain('  #mill ');
  });

  test('entry text only with withText, and only where the document carries it', () => {
    expect(views(LONG, {})).not.toContain('Made-up text');
    const withText = views(LONG, { withText: true });
    expect(withText).toContain('│ Made-up text of Old Mill.');
    expect(views(genTrace({ answers: 60, entries: 25 }), { withText: true })).not.toContain('Made-up text');
  });
});

describe('unavailable turns are listed, never skipped', () => {
  const doc = genTrace({ answers: 50, entries: 25, unavailable: [3] });
  const t = doc.turns[3]!;

  test('in CHANGES, the header, the turn view, the entry runs and the timeline', () => {
    const report = render(doc, { view: 'report', changes: 'all', timeline: true });
    expect(report).toContain(' · 1 could not be rebuilt (t8)');
    expect(report).toContain('t2 = the reply at message 2.');
    expect(report).toContain('  t8  could not be rebuilt: extended with Continue, which a replay cannot rebuild');
    expect(renderTurn(doc, { turn: t.index })).toBe('t8 · could not be rebuilt: extended with Continue, which a replay cannot rebuild');
    expect(renderEntry(doc, r(ID.town))).toContain('  t8        could not be rebuilt:');
    expect(renderTimeline(doc, { last: 10 })).not.toContain('could not be rebuilt'); // t8 is outside the last 10
    expect(renderTimeline(doc, { width: 160 })).toContain('- could not be rebuilt');
  });
});

describe('which view', () => {
  test('render picks the view from the options and from run.filter', () => {
    expect(render(MINI)).toStartWith('Harbor Town · 8 entries');
    expect(render(MINI, { turn: 6 })).toStartWith('t6 · ');
    expect(render(MINI, { entry: r('mill') })).toStartWith('Mill · Harbor Town · sent on 1 of 3 replies');
    const narrowed: TraceDocument = {
      ...MINI,
      run: { ...MINI.run, filter: { refs: [r('mill')] } },
      turns: MINI.turns.map((t) => ({ ...t, entries: t.entries.filter((d) => d.ref.entry === 'mill') })),
    };
    expect(render(narrowed)).toStartWith('Mill · Harbor Town · sent on 1 of 3 replies');
    expect(render(narrowed, { view: 'report' })).toStartWith('Mill · Harbor Town');
  });

  test('--last N narrows the report to the last N turns', () => {
    const doc = genTrace({ answers: 60, entries: 25 });
    expect(renderReport(doc, { last: 10 })).toContain('10 replies replayed (t102–t120)');
  });
});

describe('determinism and the document alone', () => {
  test('the generator is deterministic and its traces validate', () => {
    expect(genTrace({ answers: 30, seed: 4 })).toEqual(genTrace({ answers: 30, seed: 4 }));
    for (const doc of [
      genTrace(),
      genTrace({ answers: 12, entries: 30, withText: true, unavailable: [0, 5] }),
      genTrace({ answers: 20, titles: false, budget: 6000 }),
    ]) {
      expect(validateTrace(doc)).toEqual([]);
    }
  });

  test('the same document, parsed back from JSON, renders the same bytes', () => {
    const doc = genTrace({ answers: 80 });
    const back = JSON.parse(JSON.stringify(doc)) as TraceDocument;
    for (const o of [{ view: 'report' as const, timeline: true }, { view: 'turn' as const }, { entry: r(ID.keeper), timeline: true }]) {
      expect(render(back, o)).toBe(render(doc, o));
    }
  });

  test('values another producer may add are said plainly, not dropped', () => {
    const odd = handTrace([[{ ...notMentioned('fog'), reason: 'tide_too_low' as never }, sent('town', 'tide' as never, ['x'])]]);
    const out = renderTurn(odd);
    expect(out).toContain('stopped at match (tide_too_low)');
    expect(out).toContain('fired (tide)');
  });
});
