// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Every threshold of the explain report in one place (D-265 item 2). The SUGGESTIONS are
// heuristics over the trace, not decisions the engine made, and the report labels them so; these
// numbers say when one is worth a line. test/explain/report-heuristics.test.ts pins each on made-up
// traces.

// ---- width ------------------------------------------------------------------------------------------

/** W when neither COLUMNS nor the terminal says. */
export const WIDTH_DEFAULT = 100;
/** The narrowest W the report lays out for. */
export const WIDTH_MIN = 40;

// ---- the book report --------------------------------------------------------------------------------

/** The report aims to fit this many lines before CHANGES (acceptance B3); ENTRIES folds to stay under it. */
export const REPORT_LINES = 50;
/** ENTRIES never folds below this many rows to make room. */
export const ENTRY_ROWS_MIN = 10;
/** Books with more entries than this fold the entries sent on every reply into one line. */
export const FOLD_ENTRIES_OVER = 15;
/** ENTRIES name column: at least this, at most min(NAME_MAX, NAME_SHARE × W). */
export const NAME_MIN = 12;
export const NAME_MAX = 48;
export const NAME_SHARE = 0.4;
/** Below this many columns the reason column of ENTRIES is left out. */
export const REASON_MIN = 12;

/** ROOM: the last full replies named. */
export const FULL_LAST = 3;

/** At most this many suggestions, each at most SUGGESTION_LINES lines. */
export const SUGGESTIONS_MAX = 5;
export const SUGGESTION_LINES = 3;

/** Same keywords: Jaccard of the keys seen matching each entry, at least. */
export const PAIR_JACCARD = 0.5;
/** Same keywords: sent together on at least this share of the replies where either was sent. */
export const PAIR_TOGETHER = 0.85;
/** Same keywords: sent together on at least this many replies (fewer is chance). */
export const PAIR_MIN_REPLIES = 3;
/** Same keywords: the smaller entry of a pair is at least this share of the budget (less saves too little for a slot). */
export const PAIR_MIN_SAVING = 0.01;
/** Same keywords: pairs named; the rest are counted. */
export const PAIRS_SHOWN = 2;

/** Budget pressure: the usual (median) fill at or over this share of the budget. */
export const BUDGET_FULL = 0.9;
/** Budget pressure: entries cut most often, named. */
export const CUT_SHOWN = 3;

/** Recursion: worth a line when at least this share of the sent entries came in by recursion. */
export const RECURSION_SHARE = 0.25;
/** Recursion: top wakers named (from woken_by). */
export const WAKERS_SHOWN = 2;

/** Costly always-on entries: one entry's size at or over this share of the budget. */
export const COSTLY_SHARE = 0.1;

/** Common keys: a key matched on at least this share of the replies the entry reached match. */
export const COMMON_KEY_SHARE = 0.6;
/** Common keys: only entries at least this share of the budget. */
export const LARGE_SHARE = 0.05;
/** Common keys: only entries that reached match on at least this many replies. */
export const COMMON_MIN_REPLIES = 5;
/** Common keys: entries named, largest first. */
export const COMMON_SHOWN = 2;
/** Common keys: replies listed after "it reached the model on". */
export const REACHED_SHOWN = 4;

/** Entries listed by name on a fold or never-sent line before the line is cut. */
export const NAMES_SHOWN = 12;

/** CHANGES: an entry whose sent state flips on more than this share of reply pairs comes and goes. */
export const COME_AND_GO_SHARE = 0.1;
/** CHANGES: come-and-go entries are folded only on chats with at least this many reply pairs. */
export const COME_AND_GO_MIN_PAIRS = 20;
/** CHANGES: an entry's usual state is "sent" when it was sent on more than this share of the replies. */
export const USUAL_SHARE = 0.5;
/** CHANGES: changed replies shown by default (--changes all shows every one). */
export const RECENT_CHANGES = 15;

// ---- the turn view ----------------------------------------------------------------------------------

/** Not sent: more than this many entries with the same short reason fold into one line. */
export const TURN_FOLD = 8;
/** Sent: the place column is at most this wide. */
export const PLACE_MAX = 28;

// ---- the timeline -----------------------------------------------------------------------------------

/** Name column: at most min(TIMELINE_NAME_MAX, TIMELINE_NAME_SHARE × W). */
export const TIMELINE_NAME_MAX = 24;
export const TIMELINE_NAME_SHARE = 0.3;
/** Bucket share glyphs: █ every reply, ▆ at least MOST, ▃ at least SOME, ▁ any, · none. */
export const SHARE_MOST = 2 / 3;
export const SHARE_SOME = 1 / 3;

// ---- small helpers ----------------------------------------------------------------------------------

/** The median of a non-empty list (the lower middle for an even count, so it is a value that occurred). */
export function median(xs: readonly number[]): number | undefined {
  if (xs.length === 0) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
}

/** |A ∩ B| / |A ∪ B|; 0 when both are empty. */
export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let both = 0;
  for (const x of a) if (b.has(x)) both++;
  const either = a.size + b.size - both;
  return either === 0 ? 0 : both / either;
}
