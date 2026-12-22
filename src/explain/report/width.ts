// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Terminal columns for the explain report (D-265 item 6): every line is measured with
// Bun.stringWidth and kept within the width as the last step, so the terminal never wraps a line.
// Table rows and the timeline are cut with "…"; prose lines wrap at spaces onto indented lines. Cuts
// fall between grapheme clusters, so a cut never splits an accent or a CJK character. Colour is
// added after the cut and is invisible to the measure.

import { WIDTH_DEFAULT, WIDTH_MIN } from './heuristics.ts';

// flat lives with the words (quote() needs it); the views import it from here.
export { flat } from '../words.ts';

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Terminal columns a plain string takes. */
export const width = (s: string): number => Bun.stringWidth(s);

/** `s` cut to at most `n` columns, ending in "…" when anything was cut. */
export function cut(s: string, n: number): string {
  if (width(s) <= n) return s;
  if (n <= 0) return '';
  let out = '';
  let w = 0;
  for (const { segment } of graphemes.segment(s)) {
    const sw = width(segment);
    if (w + sw > n - 1) break;
    out += segment;
    w += sw;
  }
  return `${out}…`;
}

/** `s` cut to `n` columns, then padded with spaces to exactly `n`. */
export function fit(s: string, n: number): string {
  const c = cut(s, n);
  return c + ' '.repeat(Math.max(0, n - width(c)));
}

/** `s` right-aligned in `n` columns (never cut). */
export const padStart = (s: string, n: number): string => ' '.repeat(Math.max(0, n - width(s))) + s;

/** `s` left-aligned in `n` columns (never cut). */
export const padEnd = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - width(s)));

/**
 * The report width W: `COLUMNS` when it is a positive integer, else the terminal's columns, else
 * 100; never under 40.
 */
export function resolveWidth(env: { COLUMNS?: string | undefined }, columns?: number): number {
  const fromEnv = env.COLUMNS !== undefined && /^\d+$/.test(env.COLUMNS.trim()) ? Number(env.COLUMNS.trim()) : 0;
  const w = fromEnv > 0 ? fromEnv : columns !== undefined && columns > 0 ? Math.floor(columns) : WIDTH_DEFAULT;
  return Math.max(WIDTH_MIN, w);
}

/** Colour only on a terminal and without NO_COLOR (https://no-color.org: any non-empty value). */
export function wantColor(env: { NO_COLOR?: string | undefined }, tty: boolean): boolean {
  return tty && (env.NO_COLOR === undefined || env.NO_COLOR === '');
}

/**
 * A report line: plain text (cut to the width), a section head (bold when coloured; with `hang` it
 * wraps like prose instead of being cut), or prose that wraps at spaces onto continuation lines
 * indented by `hang` columns. Prose is for sentences a reader has to finish (suggestions, notes, what
 * changed); table rows and the timeline stay cut.
 */
export type Line = string | { head: string; hang?: number } | { wrap: string; hang: number; keep?: number };

/**
 * A prose line: wraps at the width, continuation lines start `hang` columns in. The first `keep`
 * characters (table columns before the sentence) are never broken: only cut, as a plain line is.
 */
export const prose = (text: string, hang: number, keep = 0): Line => (keep > 0 ? { wrap: text, hang, keep } : { wrap: text, hang });

/** A continuation line keeps at least this many columns for its words. */
export const WRAP_MIN_COLUMNS = 24;

/** At most this many terminal lines per prose line; the last one ends in "…". */
export const WRAP_MAX_LINES = 6;

/** A space a line never breaks at; printed as a plain space. */
const NBSP = '\u00a0';

/**
 * `s` as one unbreakable piece for wrap(): an item of a list (an entry name, "✓ Rain",
 * "Dry Dock 941 (cut 105 ×)"), so a break never leaves half a name to read as another. A piece
 * longer than a whole line still breaks at its spaces.
 */
export const unbreakable = (s: string): string => s.replace(/ /g, NBSP);

/**
 * The spaces wrap() must not break at: inside a grouped number ("1 214"), before a unit
 * ("93 %", "63 ×"), in "(+5 more)", "(cut 63 ×)", "~540 tokens" and "< 1 %", and inside a quoted
 * key («salt marsh»).
 */
function glue(s: string): string {
  return s
    .replace(/«[^»]*»/g, (q) => unbreakable(q))
    .replace(/(\d) (?=\d{3}(?!\d))/g, `$1${NBSP}`)
    .replace(/(\d) (?=[%×])/g, `$1${NBSP}`)
    .replace(/(\(cut|<) (?=\d)/g, `$1${NBSP}`)
    .replace(/(\(\+\d[\d\u00a0]*|~\d[\d\u00a0]*) /g, `$1${NBSP}`);
}

const spaced = (s: string): string => s.replace(/\u00a0/g, ' ');

/**
 * A glued piece too long for a line, in smaller pieces that each fit `room`: its numbers and quoted
 * keys stay whole while they fit; only what is longer than that breaks at every space.
 */
function apart(piece: string, room: number): string[] {
  const lead = /^ */.exec(piece)![0];
  const small = glue(spaced(piece.slice(lead.length)))
    .split(' ')
    .flatMap((x) => (width(x) > room ? x.split(NBSP) : [x]))
    .map((x, i) => (i === 0 ? lead + x : ` ${x}`));
  // Then as few pieces as will each fit a line, so the break falls as late in the item as it can.
  const out: string[] = [];
  for (const x of small) {
    const last = out.at(-1);
    if (last !== undefined && width((last + x).trimStart()) <= room) out[out.length - 1] = last + x;
    else out.push(x);
  }
  return out;
}

/**
 * `s` broken at spaces into lines of at most `w` columns, every line after the first starting with
 * `hang` spaces. Spacing inside a line is kept as written (columns stay aligned); the spaces at a
 * break are dropped. A word longer than a whole line is cut; past `maxLines` the last line ends in
 * " …" after a whole word. With `keep`, the first `keep` characters are table columns: when they
 * leave the sentence too little room beside them (under WRAP_MIN_COLUMNS), or when it would take
 * fewer lines that way, they get a line of their own and the sentence follows below, two columns in
 * from the columns' own indent.
 */
export function wrap(s: string, w: number, hang: number, maxLines = WRAP_MAX_LINES, keep = 0): string[] {
  if (width(s) <= w) return [spaced(s)];
  const head = s.slice(0, keep);
  if (head !== '') {
    // The sentence beside the columns, or on lines of its own under them: below when the columns
    // leave it too narrow a column, or when below takes fewer lines.
    const under = (/^ */.exec(head)?.[0].length ?? 0) + 2;
    const rest = s.slice(head.length).trimStart();
    const below = [spaced(cut(head, w).trimEnd()), ...(rest === '' || maxLines <= 1 ? [] : wrap(' '.repeat(under) + rest, w, under, maxLines - 1))];
    if (hang > w - WRAP_MIN_COLUMNS) return below;
    const beside = lines(s, w, hang, maxLines, head);
    return below.length < beside.length ? below : beside;
  }
  return lines(s, w, hang, maxLines, '');
}

/** wrap() with the sentence beside the kept columns `head` (or with none). */
function lines(s: string, w: number, hang: number, maxLines: number, head: string): string[] {
  // Continuation lines start at the hang while it leaves a readable column; else further left.
  const h = Math.max(0, Math.min(hang, w - WRAP_MIN_COLUMNS));
  // Each piece is a word with the spaces before it; the first keeps the line's own indent. The kept
  // columns are one piece, whatever spaces they hold; a glued piece too long for a line comes apart.
  const room = w - h;
  const words = (glue(s.slice(head.length)).match(/ *[^ ]+/g) ?? []).flatMap((p) => (width(p.trimStart()) > room ? apart(p, room) : [p]));
  const pieces = [...(head !== '' ? [head] : []), ...words];
  if (pieces.length === 0) return [cut(spaced(s), w)];
  const out: string[] = [];
  let parts: string[] = [];
  const lineOf = (ps: readonly string[]): string => cut(spaced(ps.join('')), w);
  for (const piece of pieces) {
    if (parts.length === 0 || width(parts.join('') + piece) <= w) {
      parts.push(piece);
      continue;
    }
    if (out.length === maxLines - 1) {
      // No line left: end this one after a whole word, with " …" for what does not show.
      while (parts.length > 1 && width(`${parts.join('')} …`) > w) parts.pop();
      const last = `${spaced(parts.join(''))} …`;
      out.push(width(last) <= w ? last : cut(last, w));
      return out;
    }
    out.push(lineOf(parts));
    parts = [' '.repeat(h) + piece.trimStart()];
  }
  out.push(lineOf(parts));
  return out;
}

const ESC = '\u001b[';
const bold = (s: string): string => `${ESC}1m${s}${ESC}22m`;
const red = (s: string): string => `${ESC}31m${s}${ESC}39m`;
const yellow = (s: string): string => `${ESC}33m${s}${ESC}39m`;

/**
 * A line with no control or bidi characters left (each becomes a space; the padding stays): the last
 * guard, so no string from a trace (a key, a code, a name another producer wrote) can send the
 * terminal an escape sequence or a line break, whichever view printed it.
 */
const inert = (s: string): string => s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ');

/** The terminal lines of one prose line or wrapping head, at width `w`, before colour. */
function wrapped(l: Exclude<Line, string>, w: number): string[] {
  if ('head' in l) return l.hang === undefined ? [cut(spaced(inert(l.head)), w)] : wrap(inert(l.head), w, l.hang);
  // The kept columns are measured again once inert() has taken out what it takes (bidi marks).
  const keep = l.keep ? inert(l.wrap.slice(0, l.keep)).length : 0;
  return wrap(inert(l.wrap), w, l.hang, WRAP_MAX_LINES, keep);
}

/** How many terminal lines `lines` take at width `w` (a prose line can take several). */
export function heightOf(lines: readonly Line[], w: number): number {
  return lines.reduce((n, l) => n + (typeof l === 'string' ? 1 : wrapped(l, w).length), 0);
}

/** The lines cut to W and, when asked, coloured: ✗ red, ⚠ yellow, section heads bold. */
export function finish(lines: readonly Line[], w: number, color: boolean): string {
  const paint = (text: string): string => (color ? text.replace(/✗/g, red('✗')).replace(/⚠/g, yellow('⚠')) : text);
  return lines
    .flatMap((l) => {
      if (typeof l === 'string') return [paint(cut(spaced(inert(l)), w).trimEnd())];
      if ('head' in l) return wrapped(l, w).map((t) => (color ? bold(t.trimEnd()) : t.trimEnd()));
      return wrapped(l, w).map((t) => paint(t.trimEnd()));
    })
    .join('\n');
}
