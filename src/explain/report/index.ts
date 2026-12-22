// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The human views of `rp-core explain` (D-265), rendered from a MORS Trace 0.2 document alone:
// the book report, the turn view, the entry view and the timeline. Nothing here imports an engine
// module (test/explain/report-imports.test.ts reads the imports), so `explain --report trace.json`
// prints what the live run printed, and another MORS producer's trace renders the same way.
// Output is plain lines joined by "\n", without a final newline, each at most `width` columns.

import type { TraceDocument, TraceRef } from '../types.ts';
import { buildModel, resolve, type ReportOptions } from './analysis.ts';
import { entryLines } from './entry.ts';
import { reportLines } from './report.ts';
import { timelineLines } from './timeline.ts';
import { turnLines } from './turn.ts';
import { say } from '../words.ts';
import { finish, type Line } from './width.ts';

export type { ReportOptions } from './analysis.ts';
export { isOk } from './analysis.ts';
export { resolveWidth, wantColor } from './width.ts';

export type ReportView = 'report' | 'turn' | 'entry';

export interface RenderOptions extends ReportOptions {
  /**
   * Which view. Default: 'entry' with `entry` (or a document filtered to one entry), 'turn' with
   * `turn`, else 'report'. The CLI passes it: --all/--last → report, --turn or no flag → turn.
   */
  view?: ReportView;
  /** The turn view's turn, by turn.index (default: the last turn of the document). */
  turn?: number;
  /** The entry view's entry (default: the document's run.filter, when it names one entry). */
  entry?: TraceRef;
}

const out = (doc: TraceDocument, o: ReportOptions, lines: Line[]): string => {
  const r = resolve(doc, o);
  // --with-text on a trace made without it: say why no text shows.
  const hint = r.withText && doc.run.includes_text !== true ? [say.noTextInTrace] : [];
  return finish([...lines, ...hint], r.width, r.color);
};

/** The book report: header, ROOM, SUGGESTIONS, ENTRIES, CHANGES (and the timeline with `timeline`). */
export function renderReport(doc: TraceDocument, o: ReportOptions = {}): string {
  const m = buildModel(doc, resolve(doc, o));
  const lines = reportLines(m);
  if (m.o.timeline) lines.push('', ...timelineLines(m));
  return out(doc, o, lines);
}

/** The turn view of the turn with index `turn` (default: the last turn). */
export function renderTurn(doc: TraceDocument, o: ReportOptions & { turn?: number } = {}): string {
  const m = buildModel(doc, resolve(doc, o));
  return out(doc, o, turnLines(m, o.turn));
}

/** The entry view of `ref` (and its timeline row with `timeline`). */
export function renderEntry(doc: TraceDocument, ref: TraceRef, o: ReportOptions = {}): string {
  const m = buildModel(doc, resolve(doc, o));
  const lines = entryLines(m, ref);
  const row = m.rows.find((r) => r.ref.binding === ref.binding && r.ref.entry === ref.entry);
  if (m.o.timeline && row) lines.push('', ...timelineLines(m, [row]));
  return out(doc, o, lines);
}

/** The timeline alone: every entry, or the one `entry`. */
export function renderTimeline(doc: TraceDocument, o: ReportOptions & { entry?: TraceRef } = {}): string {
  const m = buildModel(doc, resolve(doc, o));
  const rows = o.entry ? m.rows.filter((r) => r.ref.binding === o.entry!.binding && r.ref.entry === o.entry!.entry) : m.rows;
  return out(doc, o, timelineLines(m, rows));
}

/** The view the options ask for. */
export function render(doc: TraceDocument, o: RenderOptions = {}): string {
  const only = doc.run.filter?.refs.length === 1 ? doc.run.filter.refs[0] : undefined;
  const entry = o.entry ?? only;
  const view: ReportView = o.view ?? (o.entry ? 'entry' : o.turn !== undefined ? 'turn' : entry ? 'entry' : 'report');
  switch (view) {
    case 'entry':
      if (entry) return renderEntry(doc, entry, o);
      return renderReport(doc, o);
    case 'turn':
      return renderTurn(doc, o);
    case 'report':
      // A document narrowed to one entry has no book to report on: show that entry.
      return only ? renderEntry(doc, only, o) : renderReport(doc, o);
    default: {
      const unknown: never = view;
      throw new Error(`unknown view ${String(unknown)}`);
    }
  }
}
