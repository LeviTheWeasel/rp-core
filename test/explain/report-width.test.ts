// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Width (D-265 items 5–6; acceptance B3, B4): no line of any view is wider than W at W = 60, 100
// and 160 (W read from COLUMNS as the CLI reads it), the timeline never wraps, and on a generated
// 250-answer × 25-entry chat the book report has at most 50 lines before CHANGES. Also the width
// helpers: grapheme-safe cuts, wide characters, prose that wraps at spaces, the W rule, colour.
import { describe, expect, test } from 'bun:test';
import { render, renderEntry, renderTimeline, renderTurn, resolveWidth, wantColor } from '../../src/explain/report/index.ts';
import { REPORT_LINES } from '../../src/explain/report/heuristics.ts';
import { cut, finish, flat, prose, unbreakable, width, wrap, WRAP_MAX_LINES, WRAP_MIN_COLUMNS } from '../../src/explain/report/width.ts';
import { keyList, quote } from '../../src/explain/words.ts';
import { BOOK, ID, genTrace } from './gen-trace.ts';

const WIDTHS = [60, 100, 160];
const LONG = genTrace({ answers: 250, entries: 25 });
const SHORT = genTrace({ answers: 6, entries: 25, withText: true, seed: 3 });
const BIG = genTrace({ answers: 200, entries: 40, seed: 5 });
const plain = (s: string): string => s.replace(/\u001b\[[0-9;]*m/g, '');

function maxWidth(out: string): number {
  return Math.max(...out.split('\n').map((l) => width(plain(l))));
}

describe('no line wider than W', () => {
  for (const W of WIDTHS) {
    test(`W = ${W}`, () => {
      const width = resolveWidth({ COLUMNS: String(W) }, 80);
      expect(width).toBe(W);
      for (const doc of [LONG, SHORT, BIG]) {
        for (const o of [{}, { ids: true }, { titles: false }, { withText: true, color: true }]) {
          const outs = [
            render(doc, { ...o, width, view: 'report', timeline: true, changes: 'all' }),
            renderTurn(doc, { ...o, width }),
            renderTurn(doc, { ...o, width, turn: doc.turns[1]!.index }),
            renderEntry(doc, { binding: BOOK, entry: ID.mill }, { ...o, width, timeline: true }),
            renderEntry(doc, { binding: BOOK, entry: ID.keeper }, { ...o, width }),
            renderTimeline(doc, { ...o, width, last: 30 }),
          ];
          for (const out of outs) expect(maxWidth(out)).toBeLessThanOrEqual(W);
        }
      }
    });
  }

  test(`the report fits ${REPORT_LINES} lines before CHANGES on 250 answers × 25 entries`, () => {
    for (const W of WIDTHS) {
      for (const doc of [LONG, genTrace({ answers: 250, entries: 25, seed: 9 }), BIG]) {
        const lines = render(doc, { width: W, view: 'report' }).split('\n');
        const at = lines.findIndex((l) => l.startsWith('CHANGES'));
        expect(at).toBeGreaterThan(0);
        expect(at).toBeLessThanOrEqual(REPORT_LINES);
      }
    }
  });

  test('the timeline buckets replies into the columns it has', () => {
    for (const W of WIDTHS) {
      const out = renderTimeline(LONG, { width: W });
      const per = /each column = (\d+) replies/.exec(out);
      expect(per).not.toBeNull();
      expect(Number(per![1])).toBeGreaterThan(1);
      expect(maxWidth(out)).toBeLessThanOrEqual(W);
    }
    // At W = 40 even 30 replies need a bucket or a one-column-per-reply ruler, never a wrap.
    expect(maxWidth(renderTimeline(LONG, { width: 40, last: 30 }))).toBeLessThanOrEqual(40);
  });
});

describe('width helpers', () => {
  test('cut keeps whole graphemes and wide characters', () => {
    expect(cut('Harbor Town', 20)).toBe('Harbor Town');
    expect(cut('Harbor Town', 7)).toBe('Harbor…');
    expect(width(cut('港の灯台守の家', 6))).toBeLessThanOrEqual(6);
    expect(cut('港の灯台守の家', 6)).toBe('港の…');
    expect(cut('Café au port', 5)).toBe('Café…');
    expect(cut('abc', 0)).toBe('');
  });

  test('prose wraps at spaces under its hang, keeps inner spacing, never cuts a sentence short of the cap', () => {
    const s = '  ⚠ The lore budget is nearly full on most replies; something was cut on most of them.';
    const lines = wrap(s, 40, 4);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(width(l)).toBeLessThanOrEqual(40);
    for (const l of lines.slice(1)) expect(l.startsWith('    ') && l[4] !== ' ').toBe(true);
    expect(lines.map((l) => l.trim()).join(' ')).toBe(s.trim());
    // Spacing inside a line stays (aligned pair rows, "t12  ✓").
    expect(wrap('  t12  ✓ Rain: the chat mentioned «storm»', 80, 8)).toEqual(['  t12  ✓ Rain: the chat mentioned «storm»']);
    expect(wrap('  t12  ✓ Rain: the chat mentioned «storm» and more words after it', 40, 8)[0]).toStartWith('  t12  ✓ ');
    // A word longer than a line is cut; more lines than the cap end in "…".
    expect(wrap('x'.repeat(100), 40, 2)).toEqual([`${'x'.repeat(39)}…`]);
    const many = wrap(Array.from({ length: 80 }, (_, i) => `w${i}`).join(' '), 40, 2);
    expect(many.length).toBe(WRAP_MAX_LINES);
    expect(many.at(-1)!.endsWith('…')).toBe(true);
    // finish() wraps prose lines and cuts plain ones.
    const out = finish([prose('a '.repeat(40).trim(), 2), 'b '.repeat(40).trim()], 30, false).split('\n');
    expect(out.length).toBe(4);
    expect(out.at(-1)!.endsWith('…')).toBe(true);
  });

  test('a break never splits a number, a unit, a quoted key or a list item', () => {
    // Grouped thousands, "93 %", "63 ×", "(+5 more)", "~320 tokens", «a key with spaces».
    const s = 'Lore budget 10 000 tokens, usually 93 % full; cut 63 × on «salt marsh» (+5 more), saves ~320 tokens, needs 1 302, 467 left.';
    for (let w = 30; w <= 60; w++) {
      const lines = wrap(s, w, 2);
      for (const l of lines) expect(width(l)).toBeLessThanOrEqual(w);
      expect(lines.map((l) => l.trim()).join(' ')).toBe(s);
      for (const l of lines.slice(1)) expect(l.trim()).not.toMatch(/^(000|214|%|×|more\)|form»)/);
      for (const l of lines) expect(l).not.toMatch(/(«salt|~320|\(\+5)$/);
    }
    // List items made unbreakable stay whole (the output has plain spaces); a name longer than the
    // line still breaks at its spaces.
    const names = ['Harbor Town', 'Night Market Rules', 'Tide Tables', 'Customs House', 'Nets, Ropes and Sails'];
    for (let w = 30; w <= 80; w++) {
      const lines = wrap(`  Sent on every reply (5): ${names.map(unbreakable).join(', ')}`, w, 4);
      for (const n of names) expect([n, lines.some((l) => l.includes(n))]).toEqual([n, true]);
      for (const l of lines) expect(l).not.toContain('\u00a0');
    }
    expect(wrap(unbreakable('A very long entry name that is longer than the line'), 30, 2).length).toBeGreaterThan(1);
    // Past the cap the last line ends after a whole item, with " …".
    const many = wrap(Array.from({ length: 40 }, (_, i) => unbreakable(`Entry number ${i}`)).join(', '), 40, 2);
    expect(many.length).toBe(WRAP_MAX_LINES);
    expect(many.at(-1)!).toMatch(/Entry number \d+, …$|Entry number \d+ …$/);
  });

  test('table columns too wide for the sentence get their own line; the sentence goes under them', () => {
    const cols = '  Lighthouse Keeper Logbook (Ol…    316  after the character   ';
    const sentence = 'the chat mentioned «lamp», «lens», «keeper» and more of the same';
    const W = 80;
    expect(width(cols)).toBeGreaterThan(W - WRAP_MIN_COLUMNS);
    const lines = wrap(cols + sentence, W, width(cols), WRAP_MAX_LINES, cols.length);
    expect(lines[0]).toBe(cols.trimEnd());
    expect(lines[1]).toStartWith('    the chat mentioned');
    expect(lines.slice(1).map((l) => l.trim()).join(' ')).toBe(sentence);
    // Narrow enough columns keep the sentence beside them, continuing under its own column.
    const short = '  Rain   300  after the character   ';
    const beside = wrap(short + sentence, W, width(short), WRAP_MAX_LINES, short.length);
    expect(beside[0]).toStartWith(`${short}the chat`);
    for (const l of beside.slice(1)) expect(l).toStartWith(' '.repeat(width(short)));
  });

  test('a bidi mark in the columns does not move the break into the first word', () => {
    // The kept columns are measured after the mark is taken out.
    const cols = '  A long entry name here\u202e      ';
    const s = 'unconditionally sent because it is constant';
    const marked = finish([prose(cols + s, width(cols), cols.length)], 40, false);
    const clean = finish([prose(cols.replace('\u202e', '') + s, width(cols), cols.length - 1)], 40, false);
    expect(marked).toBe(clean);
    expect(marked).toContain('unconditionally');
    // Through the turn view: a made-up anchor with a mark prints as the same anchor without one.
    const mk = (anchor: string): typeof SHORT =>
      JSON.parse(JSON.stringify(SHORT), (k, v) => (k === 'at' && v && typeof v === 'object' && 'anchor' in v ? { ...v, anchor } : v));
    for (const W of [40, 60, 80]) expect(renderTurn(mk('odd\u202eplace'), { width: W })).toBe(renderTurn(mk('oddplace'), { width: W }));
  });

  test('the book report wraps its sentences without losing facts, at narrow widths too', () => {
    for (const W of [40, 50, 60, 80]) {
      const out = render(LONG, { width: W, view: 'report', changes: 'all' });
      const lines = out.split('\n');
      const one = lines.join(' ').replace(/\s+/g, ' ');
      // The header's count of replies that could not be rebuilt, and why, are not cut.
      expect(one).toMatch(/1 could not be rebuilt \(t\d+\)/);
      expect(one).toContain('which a replay cannot rebuild');
      expect(one).toContain('unchanged replies are not listed');
      lines.forEach((l, i) => {
        expect(l.trim()).not.toMatch(/^(%|×)/);
        // No grouped number split over two lines ("1" / "214").
        if (/\d$/.test(l)) expect(lines[i + 1]?.trim() ?? '').not.toMatch(/^\d{3}\b/);
      });
      // A suggestion's details start one step right of where its ⚠ sentence continues.
      const cutMost = lines.find((l) => l.trim().startsWith('Cut most often'));
      expect(cutMost).toStartWith('      Cut');
    }
    // The pairs table: "A ⇄ B" on one line, never broken inside a name.
    for (const W of [40, 50, 60, 100]) {
      const lines = render(LONG, { width: W, view: 'report' }).split('\n');
      expect(lines.some((l) => /^ {6}Ferry 700 {2}⇄ {2}Ferry Timetable 680/.test(l))).toBe(true);
    }
    const turn = renderTurn(LONG, { width: 60 }).split('\n').join(' ').replace(/\s+/g, ' ');
    expect(turn).toMatch(/Budget: [\d ]+ of [\d ]+ tokens, full: some entries did not fit\./);
  });

  test('flat removes line breaks, controls and bidi marks', () => {
    expect(flat('Old\nMill‮\t')).toBe('Old Mill');
    expect(flat('  a\u0007  b ')).toBe('a b');
  });

  test('W: COLUMNS, else the terminal, else 100; never under 40', () => {
    expect(resolveWidth({ COLUMNS: '120' }, 80)).toBe(120);
    expect(resolveWidth({ COLUMNS: 'wide' }, 80)).toBe(80);
    expect(resolveWidth({}, undefined)).toBe(100);
    expect(resolveWidth({ COLUMNS: '20' })).toBe(40);
    expect(resolveWidth({ COLUMNS: '0' }, 0)).toBe(100);
  });

  test('colour only on a terminal without NO_COLOR; heads bold, ✗ red, ⚠ yellow', () => {
    expect(wantColor({}, true)).toBe(true);
    expect(wantColor({ NO_COLOR: '1' }, true)).toBe(false);
    expect(wantColor({}, false)).toBe(false);
    const out = finish([{ head: 'ROOM' }, '  ✗ Mill', '  ⚠ Door'], 40, true);
    expect(out).toBe('\u001b[1mROOM\u001b[22m\n  \u001b[31m✗\u001b[39m Mill\n  \u001b[33m⚠\u001b[39m Door');
    expect(finish([{ head: 'ROOM' }, '  ✗ Mill'], 40, false)).toBe('ROOM\n  ✗ Mill');
  });
});

describe('book data never reaches the terminal raw', () => {
  // A made-up trace whose keys, group, outlet and code hold escape sequences and line breaks.
  const EVIL = '\u001b]0;pwned\u0007\u001b[2J\nkey';
  const doc = genTrace({ answers: 30, entries: 25, seed: 7 });
  const evil: typeof doc = JSON.parse(JSON.stringify(doc), (k, v) => {
    if (k === 'matched_keys' && Array.isArray(v)) return v.map((x: string) => `${x}${EVIL}`);
    if ((k === 'outlet' || k === 'name') && typeof v === 'string') return `${v}${EVIL}`;
    if (k === 'code' && typeof v === 'string' && v.startsWith('import.')) return `${v}${EVIL}`;
    return v;
  });

  test('no control character in any view, coloured or not, and no line wider than W', () => {
    for (const o of [{}, { ids: true }, { color: true }]) {
      const outs = [
        render(evil, { ...o, width: 100, view: 'report', timeline: true, changes: 'all' }),
        ...evil.turns.map((t) => renderTurn(evil, { ...o, width: 100, turn: t.index })),
        renderEntry(evil, { binding: BOOK, entry: ID.mill }, { ...o, width: 100, timeline: true }),
        renderEntry(evil, { binding: BOOK, entry: ID.door }, { ...o, width: 100 }),
      ];
      for (const out of outs) {
        // Colour codes (only with color) are the one escape allowed.
        expect(plain(out)).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
        expect(maxWidth(out)).toBeLessThanOrEqual(100);
      }
    }
    expect(render(evil, { view: 'report', changes: 'all' })).toContain('key');
  });

  test('quote and keyList flatten what they quote', () => {
    expect(quote(EVIL)).toBe('«]0;pwned [2J key»');
    expect(keyList([EVIL, 'b'])).toBe('«]0;pwned [2J key», «b»');
  });
});
