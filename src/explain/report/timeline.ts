// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The timeline (D-265 item 5): a row per entry, never wider than the terminal. With room for one
// column per reply, each cell is the reply's glyph from the words module; with more replies than
// columns, replies are bucketed and each cell shows the share sent (█ ▆ ▃ ▁ ·), or b when anything
// in the bucket did not fit the budget. A ruler, the bucket size and the legend (built from the
// glyphs actually used, wrapped to the width) are printed every time.

import type { TraceTurn } from '../types.ts';
import {
  GLYPH_ABSENT,
  GLYPH_BUDGET,
  GLYPH_LEGEND,
  GLYPH_UNAVAILABLE,
  SHARE_GLYPHS,
  SHARE_LEGEND,
  outcomeGlyph,
  say,
  turnLabel,
  turnRange,
} from '../words.ts';
import { fitName, isOk, type Model, type Row } from './analysis.ts';
import { SHARE_MOST, SHARE_SOME, TIMELINE_NAME_MAX, TIMELINE_NAME_SHARE } from './heuristics.ts';
import { padEnd, width, type Line } from './width.ts';

const INDENT = '  ';
const GAP = '  ';

/** A bucket's cell for one row. */
function shareGlyph(m: Model, row: Row, turns: readonly TraceTurn[]): string {
  const decided = turns.filter(isOk).flatMap((t) => {
    const d = m.at(t, row.key);
    return d ? [d] : [];
  });
  if (decided.length === 0) return turns.some(isOk) ? GLYPH_ABSENT : GLYPH_UNAVAILABLE;
  if (decided.some((d) => d.reason === 'budget_cut' || d.reason === 'budget_overflowed')) return GLYPH_BUDGET;
  const share = decided.filter((d) => d.result === 'delivered').length / decided.length;
  if (share >= 1) return SHARE_GLYPHS[0];
  if (share >= SHARE_MOST) return SHARE_GLYPHS[1];
  if (share >= SHARE_SOME) return SHARE_GLYPHS[2];
  if (share > 0) return SHARE_GLYPHS[3];
  return SHARE_GLYPHS[4];
}

/** Labels placed along `cols` columns of `cw` columns each: the first, the last, and one in the middle when it fits. */
function ruler(labels: readonly string[], cols: number, cw: number): string {
  const total = cols * cw;
  const out: string[] = Array.from({ length: total }, () => ' ');
  const place = (s: string, at: number): boolean => {
    const start = Math.max(0, Math.min(at, total - width(s)));
    for (let i = Math.max(0, start - 1); i < Math.min(total, start + width(s) + 1); i++) if (out[i] !== ' ') return false;
    [...s].forEach((ch, i) => (out[start + i] = ch));
    return true;
  };
  place(labels[0]!, 0);
  if (labels.length > 1) place(labels.at(-1)!, total - width(labels.at(-1)!));
  if (labels.length > 2) {
    const mid = Math.floor(labels.length / 2);
    place(labels[mid]!, Math.floor((mid / labels.length) * total));
  }
  return out.join('').trimEnd();
}

/** The legend items wrapped into lines of at most `w` columns. */
function legendLines(items: readonly string[], w: number): Line[] {
  const lines: Line[] = [];
  let cur = '';
  for (const it of items) {
    const next = cur ? `${cur}   ${it}` : `${INDENT}${it}`;
    if (cur && width(next) > w) {
      lines.push(cur);
      cur = `${INDENT}${it}`;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** The timeline of `rows` (default: every entry) over the turns shown. */
export function timelineLines(m: Model, rows: readonly Row[] = m.rows): Line[] {
  const W = m.o.width;
  const turns = m.turns;
  if (turns.length === 0 || rows.length === 0) return [{ head: say.timeline }, INDENT + say.timelineEmpty];

  const nameW = Math.max(1, Math.min(Math.max(...rows.map((r) => width(r.name))), TIMELINE_NAME_MAX, Math.floor(TIMELINE_NAME_SHARE * W)));
  const room = Math.max(1, W - INDENT.length - nameW - GAP.length);
  const n = turns.length;
  const bucket = Math.ceil(n / room);
  const cols = Math.ceil(n / bucket);
  const groups = Array.from({ length: cols }, (_, i) => turns.slice(i * bucket, (i + 1) * bucket));
  const labels = groups.map((g) => turnLabel(g[0]!.index));
  const lead = INDENT + ' '.repeat(nameW) + GAP;

  let cw = 1;
  let header: string;
  if (bucket === 1) {
    const lw = Math.max(...labels.map(width)) + 1;
    if (n * lw <= room) {
      cw = lw;
      header = labels.map((l) => padEnd(l, cw)).join('').trimEnd();
    } else {
      cw = n * 2 <= room ? 2 : 1;
      header = ruler(labels, cols, cw);
    }
  } else header = ruler(labels, cols, cw);

  const used = new Set<string>();
  const body: Line[] = rows.map((row) => {
    const cells = groups.map((g) => {
      const glyph = bucket === 1 ? (isOk(g[0]!) ? outcomeGlyph(m.at(g[0]!, row.key)) : GLYPH_UNAVAILABLE) : shareGlyph(m, row, g);
      used.add(glyph);
      return padEnd(glyph, cw);
    });
    return `${INDENT}${fitName(row, nameW)}${GAP}${cells.join('')}`;
  });

  const first = turns[0]!.index;
  const last = turns.at(-1)!.index;
  const table = bucket === 1 ? GLYPH_LEGEND : SHARE_LEGEND;
  const order = bucket === 1 ? Object.keys(GLYPH_LEGEND) : Object.keys(SHARE_LEGEND);
  const items = [...order, GLYPH_ABSENT]
    .filter((g, i, all) => used.has(g) && all.indexOf(g) === i)
    .map((g) => say.legendItem(g, table[g] ?? SHARE_LEGEND[g] ?? g));
  return [
    { head: `${say.timeline}  ${say.timelineHead(turnRange(first, last), bucket)}` },
    lead + header,
    ...body,
    ...legendLines(items, W),
  ];
}
