// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The turn view (D-265 item 3): one reply, "changed since the previous reply" first (against the
// previous ok turn in the document, when it is there), then Sent and Not sent, each entry with one
// sentence. Many entries not sent for the same short reason fold into one line.

import type { TraceDecision, TraceTurn } from '../types.ts';
import {
  anchorShort,
  count,
  generationWords,
  noteKind,
  outcomeShort,
  say,
  stopSentence,
  turnLabel,
  viaSentence,
} from '../words.ts';
import { diffTurns, fitName, isOk, unavailableWhy, type Model, type Row } from './analysis.ts';
import { NAME_MAX, NAME_MIN, NAME_SHARE, PLACE_MAX, TURN_FOLD } from './heuristics.ts';
import { fit, flat, type Line, padStart, prose, unbreakable, width } from './width.ts';

const INDENT = '  ';

/**
 * Turn notes the view leaves out: facts about how the producer ran (the seeds of a replay were
 * derived), which say nothing about the book. --json keeps them.
 */
const QUIET_NOTES: ReadonlySet<string> = new Set(['replay.simulated_seed']);

/** Where a sent entry landed, in a few words: "after the character", "in the chat, depth 4 (+1 more place)". */
function placeWords(m: Model, t: TraceTurn, d: TraceDecision): string {
  const all = d.placement?.deliveries ?? (d.placement?.delivery !== undefined ? [d.placement.delivery] : []);
  const first = all[0];
  const at = first !== undefined ? (t.deliveries.find((x) => x.index === first) ?? t.deliveries[first]) : undefined;
  const ctx = m.ctx(t);
  if (at) {
    let place = at.in === 'prefill' ? say.inPrefill : anchorShort(at.at, ctx);
    if (m.o.ids && at.message !== undefined) place += `, ${say.inMessage(at.message + 1)}`;
    if (all.length > 1) place += ` ${say.morePlaces(all.length - 1)}`;
    return place;
  }
  return d.placement ? anchorShort(d.placement.requested, ctx) : '';
}

/** The decision's text under its line (--with-text, and only where the document carries it). */
export function textLines(m: Model, d: TraceDecision, indent: string): Line[] {
  if (!m.o.withText || d.text === undefined) return [];
  if (d.text === '') return [`${indent}${say.emptyText}`];
  return d.text.split('\n').map((l) => `${indent}│ ${flat(l)}`);
}

/** The ✓/✗ lines between two ok turns, names padded to `nameW`. */
export function diffLines(m: Model, prev: TraceTurn, t: TraceTurn, nameW: number): Line[] {
  const { added, removed } = diffTurns(m, prev, t);
  const ctx = m.ctx(t);
  return [
    ...added.map((a) => {
      const cols = `${INDENT}✓ ${fitName(a.row, nameW)}  `;
      return prose(cols + viaSentence(a.d, ctx), width(cols), cols.length);
    }),
    ...removed.map((r) => {
      const cols = `${INDENT}✗ ${fitName(r.row, nameW)}  `;
      return prose(cols + stopSentence(r.d, ctx), width(cols), cols.length);
    }),
  ];
}

const nameWidth = (m: Model, rows: readonly Row[]): number =>
  Math.max(1, Math.min(Math.max(NAME_MIN, ...rows.map((r) => width(r.name))), NAME_MAX, Math.floor(NAME_SHARE * m.o.width)));

/** The turn view of the turn with `index` (by turn.index; default the last turn shown). */
export function turnLines(m: Model, index?: number): Line[] {
  const pos = index === undefined ? m.turns.length - 1 : m.turns.findLastIndex((t) => t.index === index);
  const t = m.turns[pos];
  if (t === undefined) return [index === undefined ? say.noReplies : say.turnMissing(turnLabel(index))];
  const label = turnLabel(t.index);
  if (!isOk(t)) return [{ head: say.turnUnavailable(label, unavailableWhy(t)), hang: 2 }];

  const rows = m.rows.filter((r) => m.at(t, r.key));
  const sent = rows.filter((r) => m.at(t, r.key)!.result === 'delivered');
  const notSent = rows.filter((r) => m.at(t, r.key)!.result !== 'delivered');
  const nameW = nameWidth(m, rows);
  const ctx = m.ctx(t);

  const extra: string[] = [];
  if (t.generation !== 'normal') extra.push(generationWords(t.generation));
  if (m.o.ids && t.message_id !== undefined) extra.push(flat(t.message_id));
  const lines: Line[] = [{ head: say.turnHead(label, sent.length, notSent.length, extra), hang: 2 }, ''];

  // Changed since the previous reply.
  const prev = m.turns.slice(0, pos).findLast(isOk);
  if (prev) {
    lines.push({ head: say.changedSince(turnLabel(prev.index)) });
    const diff = diffLines(m, prev, t, nameW);
    lines.push(...(diff.length > 0 ? diff : [INDENT + say.nothingChanged]));
  } else lines.push(say.noPrevious);
  lines.push('');

  // Sent: the name, the size and the place in columns; the sentence wraps under its own column.
  lines.push({ head: say.sent(sent.length) });
  const sizes = sent.map((r) => {
    const c = m.at(t, r.key)!.cost;
    return c ? count(c.units) : '';
  });
  const places = sent.map((r) => placeWords(m, t, m.at(t, r.key)!));
  const sizeW = Math.max(0, ...sizes.map(width));
  const placeW = Math.min(PLACE_MAX, Math.max(0, ...places.map(width)));
  sent.forEach((r, i) => {
    const d = m.at(t, r.key)!;
    const size = sizeW > 0 ? `${padStart(sizes[i]!, sizeW)}  ` : '';
    const place = placeW > 0 ? `${fit(places[i]!, placeW)}  ` : '';
    const cols = `${INDENT}${fitName(r, nameW)}  ${size}${place}`;
    lines.push(prose(cols + viaSentence(d, ctx), width(cols), cols.length));
    lines.push(...textLines(m, d, `${INDENT}${' '.repeat(nameW)}  `));
  });
  lines.push('');

  lines.push({ head: say.notSent(notSent.length) });
  const byShort = new Map<string, Row[]>();
  for (const r of notSent) {
    const short = outcomeShort(m.at(t, r.key)!);
    byShort.set(short, [...(byShort.get(short) ?? []), r]);
  }
  const folded: Line[] = [];
  for (const r of notSent) {
    const d = m.at(t, r.key)!;
    const group = byShort.get(outcomeShort(d))!;
    if (group.length > TURN_FOLD) {
      if (group[0] === r) {
        const sentences = new Set(group.map((g) => stopSentence(m.at(t, g.key)!, ctx)));
        const sentence = sentences.size === 1 ? [...sentences][0]! : outcomeShort(d);
        folded.push(prose(INDENT + say.folded(group.length, sentence, group.map((g) => unbreakable(g.name))), INDENT.length + 2));
      }
      continue;
    }
    const cols = `${INDENT}${fitName(r, nameW)}  `;
    lines.push(prose(cols + stopSentence(d, ctx), width(cols), cols.length));
  }
  lines.push(...folded);

  const b = t.budget;
  if (b) {
    lines.push(
      prose(typeof b.limit === 'number' ? say.budgetLine(count(b.used), count(b.limit), m.unit, b.overflowed) : say.noBudgetLine(count(b.used), m.unit), 2),
    );
  }
  for (const d of t.diagnostics ?? []) {
    if (QUIET_NOTES.has(d.code)) continue;
    lines.push(prose(say.note(m.o.hide || d.message === undefined ? noteKind(d.code) : flat(d.message)), 2));
  }
  return lines;
}
