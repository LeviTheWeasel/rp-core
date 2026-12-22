// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The entry view (D-265 item 4): one entry over the replies, as runs of the same outcome, one
// run per line: "t2–t330  sent every reply (the chat mentioned «mill»)", "t332  didn't fit:
// needs 1 100, 900 left".

import type { TraceDecision, TraceRef } from '../types.ts';
import { count, outcomeShort, say, stopSentence, turnRange, viaSentence, viaShort } from '../words.ts';
import { entryRuns, refKey, unavailableWhy, type EntryRun, type Model } from './analysis.ts';
import { flat, type Line, padEnd, prose, width } from './width.ts';
import { textLines } from './turn.ts';

const INDENT = '  ';

const span = (xs: readonly number[]): string => {
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  return lo === hi ? count(lo) : `${count(lo)}–${count(hi)}`;
};

/** One decision standing for a run of sent turns: the last one, with every key and waker of the run. */
function merged(ds: readonly TraceDecision[]): TraceDecision {
  const last = ds.at(-1)!;
  const keys = [...new Set(ds.flatMap((d) => d.matched_keys ?? []))];
  const by = new Map<string, TraceRef>();
  for (const d of ds) for (const w of d.woken_by ?? []) by.set(refKey(w), w);
  return {
    ...last,
    ...(keys.length > 0 ? { matched_keys: keys } : {}),
    ...(by.size > 0 ? { woken_by: [...by.values()] } : {}),
  };
}

function runWords(m: Model, run: EntryRun): string {
  const first = run.turns[0]!;
  switch (run.kind) {
    case 'unavailable':
      return say.unavailable(unavailableWhy(first));
    case 'absent':
      return say.notInBooks;
    case 'sent': {
      // One run whichever way it fired, so the runs show the gaps; the ways are counted when several.
      const ways = new Map<string, number>();
      for (const d of run.decisions) ways.set(viaShort(d), (ways.get(viaShort(d)) ?? 0) + 1);
      if (ways.size > 1) {
        // Who pulled it in, when the trace says: the wakers of the run's recursion sends.
        const wakers = merged(run.decisions.filter((d) => (d.woken_by ?? []).length > 0)).woken_by ?? [];
        const by = wakers.length > 0 ? say.byWakers(wakers.slice(0, 2).map((w) => m.nameOf(w)), wakers.length - 2) : undefined;
        return say.sentWays([...ways], by);
      }
      const sentence = viaSentence(merged(run.decisions), m.ctx(run.turns.at(-1)));
      return run.turns.length === 1 ? say.sentOnce(sentence) : say.sentEvery(sentence);
    }
    case 'stop': {
      const sentences = run.decisions.map((d, i) => stopSentence(d, m.ctx(run.turns[i])));
      if (new Set(sentences).size === 1) return sentences[0]!;
      const d = run.decisions[0]!;
      if (d.reason === 'budget_cut') {
        const needs = run.decisions.flatMap((x) => (x.cost ? [x.cost.units] : []));
        const left = run.decisions.flatMap((x) => (x.cost?.left !== undefined ? [x.cost.left] : []));
        if (needs.length > 0 && left.length > 0) return say.budgetRun(span(needs), span(left));
      }
      return say.stopRun(outcomeShort(d), run.turns.length);
    }
    default: {
      const unknown: never = run.kind;
      return String(unknown);
    }
  }
}

/** The entry view of `ref`. */
export function entryLines(m: Model, ref: TraceRef): Line[] {
  const key = refKey(ref);
  const row = m.rows.find((r) => r.key === key);
  if (!row) return [say.entryMissing(m.nameOf(ref))];
  const sent = m.ok.filter((t) => m.at(t, key)?.result === 'delivered').length;
  const book = flat(m.doc.run.books.find((b) => b.binding === ref.binding)?.name ?? '') || ref.binding;
  const lines: Line[] = [{ head: say.entryHead(row.name, book, sent, m.ok.length), hang: 2 }];

  const withText = [...m.turns].reverse().map((t) => m.at(t, key)).find((d) => d?.text !== undefined);
  if (withText) lines.push(...textLines(m, withText, INDENT));

  const runs = entryRuns(m, key);
  const labels = runs.map((r) => turnRange(r.turns[0]!.index, r.turns.at(-1)!.index));
  const w = Math.max(0, ...labels.map(width));
  runs.forEach((r, i) => {
    const cols = `${INDENT}${padEnd(labels[i]!, w)}  `;
    lines.push(prose(cols + runWords(m, r), width(cols), cols.length));
  });
  return lines;
}
