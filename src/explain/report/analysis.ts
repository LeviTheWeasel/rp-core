// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// What the report computes from a MORS Trace 0.2 document, as data (D-265): the rows (one per
// entry, books in run.books order, entries in the order the turns decided them), their names,
// per-entry statistics, ROOM, the SUGGESTIONS, the CHANGES and an entry's runs. No words here
// beyond names; the views lay these out with src/explain/words.ts. Reads the document only.

import type { TraceBook, TraceDecision, TraceDocument, TraceRef, TraceTurn } from '../types.ts';
import { outcomeShort, say, unitWord, type WordsContext } from '../words.ts';
import {
  BUDGET_FULL,
  COME_AND_GO_MIN_PAIRS,
  COME_AND_GO_SHARE,
  COMMON_KEY_SHARE,
  COMMON_MIN_REPLIES,
  COMMON_SHOWN,
  COSTLY_SHARE,
  CUT_SHOWN,
  LARGE_SHARE,
  PAIR_JACCARD,
  PAIR_MIN_REPLIES,
  PAIR_MIN_SAVING,
  PAIR_TOGETHER,
  RECURSION_SHARE,
  USUAL_SHARE,
  WAKERS_SHOWN,
  WIDTH_DEFAULT,
  WIDTH_MIN,
  jaccard,
  median,
} from './heuristics.ts';
import { cut, fit, flat, unbreakable, width } from './width.ts';

// ---- options ----------------------------------------------------------------------------------------

export interface ReportOptions {
  /** Terminal columns W (resolveWidth); every line is cut to it. Default 100, never under 40. */
  width?: number;
  /** ANSI colour: ✗ red, ⚠ yellow, section heads bold. Default off. */
  color?: boolean;
  /** --ids: show book:id after names, and message numbers. */
  ids?: boolean;
  /** false (--no-titles): name entries by id and hide keys, group and outlet names. Default true. */
  titles?: boolean;
  /** CHANGES: the last RECENT_CHANGES changed replies (default) or every one. */
  changes?: 'recent' | 'all';
  /** Only the last N turns of the document. */
  last?: number;
  /** Add the timeline after the report or the entry view. */
  timeline?: boolean;
  /** --with-text: print entry text where the document carries it. */
  withText?: boolean;
  /**
   * A wider document the shown one was narrowed from (the run before --entry kept one entry): its
   * titles name the entries the shown one has no decision for (wakers, group winners).
   */
  titlesFrom?: TraceDocument;
}

export interface Resolved {
  width: number;
  color: boolean;
  ids: boolean;
  /** Names, keys, group and outlet names are hidden. */
  hide: boolean;
  changes: 'recent' | 'all';
  last?: number;
  timeline: boolean;
  withText: boolean;
  titlesFrom?: TraceDocument;
}

export function resolve(doc: TraceDocument, o: ReportOptions): Resolved {
  return {
    width: Math.max(WIDTH_MIN, Math.floor(o.width ?? WIDTH_DEFAULT)),
    color: o.color === true,
    ids: o.ids === true,
    hide: o.titles === false || doc.run.includes_titles === false,
    changes: o.changes ?? 'recent',
    ...(o.last !== undefined && o.last > 0 ? { last: Math.floor(o.last) } : {}),
    timeline: o.timeline === true,
    withText: o.withText === true,
    ...(o.titlesFrom !== undefined ? { titlesFrom: o.titlesFrom } : {}),
  };
}

// ---- the model --------------------------------------------------------------------------------------

export const refKey = (r: TraceRef): string => `${r.binding}\u0000${r.entry}`;
export const isOk = (t: TraceTurn): boolean => t.status !== 'unavailable';

export interface Row {
  ref: TraceRef;
  key: string;
  /** The name the view prints (ids appended with --ids). */
  name: string;
  /** The name without the id (--ids), for cutting it while the id stays whole. */
  label: string;
  /** The id suffix --ids appends to the label (empty without --ids). */
  idTag: string;
}

/** A row's name cut and padded to `n` columns; with --ids the title is cut, the id kept whole. */
export function fitName(row: Row, n: number): string {
  if (row.idTag === '' || width(row.name) <= n || width(row.idTag) + 2 > n) return fit(row.name, n);
  return fit(cut(row.label, n - width(row.idTag)) + row.idTag, n);
}

export interface Model {
  doc: TraceDocument;
  o: Resolved;
  /** The turns shown (the last N with --last). */
  turns: TraceTurn[];
  ok: TraceTurn[];
  rows: Row[];
  /** The books entries are read from (shadowed books left out). */
  books: TraceBook[];
  unit: string;
  at(turn: TraceTurn, key: string): TraceDecision | undefined;
  nameOf(ref: TraceRef): string;
  ctx(turn?: TraceTurn): WordsContext;
}

const bookName = (doc: TraceDocument, binding: string): string =>
  flat(doc.run.books.find((b) => b.binding === binding)?.name ?? '') || binding;

export function buildModel(doc: TraceDocument, o: Resolved): Model {
  const turns = o.last !== undefined ? doc.turns.slice(-o.last) : doc.turns;
  const ok = turns.filter(isOk);

  // Rows over the whole document, so a narrowed view keeps the book's order and names.
  const order = new Map<string, Map<string, TraceRef>>();
  for (const b of doc.run.books) if (b.shadowed_by === undefined) order.set(b.binding, new Map());
  const titles = new Map<string, string>();
  // A wider document's titles first: they name entries the shown document has no decision for.
  for (const t of o.titlesFrom?.turns ?? []) {
    for (const d of t.entries) {
      const title = d.title !== undefined ? flat(d.title) : '';
      if (title) titles.set(refKey(d.ref), title);
    }
  }
  for (const t of doc.turns) {
    for (const d of t.entries) {
      let book = order.get(d.ref.binding);
      if (!book) order.set(d.ref.binding, (book = new Map()));
      if (!book.has(d.ref.entry)) book.set(d.ref.entry, d.ref);
      const title = d.title !== undefined ? flat(d.title) : '';
      if (title) titles.set(refKey(d.ref), title);
    }
  }
  if (doc.run.filter) {
    const keep = new Set(doc.run.filter.refs.map(refKey));
    for (const book of order.values()) for (const [id, r] of book) if (!keep.has(refKey(r))) book.delete(id);
  }
  const refs = [...order.values()].flatMap((m) => [...m.values()]);

  // Names: the title, else «book» #id (#id alone when one book is read); a title two entries share
  // gets its id too.
  const read = doc.run.books.filter((b) => b.shadowed_by === undefined);
  const oneBook = read.length === 1 ? read[0]!.binding : undefined;
  const untitled = (r: TraceRef): string => (r.binding === oneBook ? say.bareId(flat(r.entry)) : say.unnamed(bookName(doc, r.binding), flat(r.entry)));
  const base = new Map<string, string>();
  const seen = new Map<string, number>();
  for (const r of refs) {
    const title = o.hide ? undefined : titles.get(refKey(r));
    const n = title ?? untitled(r);
    base.set(refKey(r), n);
    seen.set(n, (seen.get(n) ?? 0) + 1);
  }
  const labelOf = (r: TraceRef): string => {
    const key = refKey(r);
    const n = base.get(key);
    if (n === undefined) {
      const title = o.hide ? undefined : titles.get(key);
      return title ?? untitled(r);
    }
    return (seen.get(n) ?? 0) > 1 && !o.hide ? say.twin(n, flat(r.entry)) : n;
  };
  const idTag = (r: TraceRef): string => (o.ids ? say.idTag(`${flat(r.binding)}:${flat(r.entry)}`) : '');
  const named = (r: TraceRef): string => labelOf(r) + idTag(r);
  const rows = refs.map((r) => ({ ref: r, key: refKey(r), name: named(r), label: labelOf(r), idTag: idTag(r) }));

  const index = new Map<TraceTurn, Map<string, TraceDecision>>();
  const at = (t: TraceTurn, key: string): TraceDecision | undefined => {
    let m = index.get(t);
    if (!m) {
      m = new Map(t.entries.map((d) => [refKey(d.ref), d]));
      index.set(t, m);
    }
    return m.get(key);
  };

  const depth = (binding: string): number | undefined => {
    const own = doc.run.books.find((b) => b.binding === binding)?.settings?.['scan_depth'];
    if (typeof own === 'number') return own;
    const run = doc.run.settings?.['scan_depth'];
    return typeof run === 'number' ? run : undefined;
  };
  const unit = unitWord(doc.run.cost.method);
  return {
    doc,
    o,
    turns,
    ok,
    rows,
    books: doc.run.books.filter((b) => b.shadowed_by === undefined),
    unit,
    at,
    nameOf: named,
    // A name inside a sentence is one piece for the wrap, so a break never splits it.
    ctx: (turn) => ({ name: (r) => unbreakable(named(r)), hideKeys: o.hide, scanDepth: depth, unit, ...(turn ? { turn } : {}) }),
  };
}

// ---- per-entry statistics ---------------------------------------------------------------------------

export interface EntryStat {
  row: Row;
  /** Ok turns that decided this entry. */
  reached: number;
  sent: number;
  sentTurns: TraceTurn[];
  /** Via values of the sent decisions, with counts. */
  vias: Map<string, number>;
  /** Short outcome phrases of the turns it was not sent, with counts. */
  shorts: Map<string, number>;
  /** Turns it fired but had no place (stopped at placement). */
  placementStops: { turn: TraceTurn; d: TraceDecision }[];
  /** Sizes it had wherever the trace gives one. */
  costs: number[];
  size?: number;
  /** Via constant on every turn that decided it. */
  constant: boolean;
  /** Turns a budget stop (cut or overflowed) kept it out. */
  budgetStops: number;
  /** Turns it reached match (not stopped at eligibility). */
  matchTurns: number;
  /** For each key seen matching it: on how many turns. */
  keyTurns: Map<string, number>;
  /**
   * For each key seen matching it in the chat's own text: on how many turns. A key at an
   * exclude_recursion stop or on a recursion send matched other entries' text, not the chat (on
   * those turns the chat was read and did not mention the entry), so it is not counted.
   */
  chatKeyTurns: Map<string, number>;
  /** Turns it stopped at exclude_recursion. */
  excluded: number;
  /** Switched off on every turn that decided it. */
  off: boolean;
  /** Sent by key, secondary or regex at least once. */
  byKey: number;
  /** Turns it was routed elsewhere (sent another way), and turns it fired empty (a router). */
  routed: number;
  empty: number;
}

const bump = <K>(m: Map<K, number>, k: K, by = 1): void => {
  m.set(k, (m.get(k) ?? 0) + by);
};

export function entryStats(m: Model): EntryStat[] {
  return m.rows.map((row) => {
    const s: EntryStat = {
      row,
      reached: 0,
      sent: 0,
      sentTurns: [],
      vias: new Map(),
      shorts: new Map(),
      placementStops: [],
      costs: [],
      constant: true,
      budgetStops: 0,
      matchTurns: 0,
      keyTurns: new Map(),
      chatKeyTurns: new Map(),
      excluded: 0,
      off: true,
      byKey: 0,
      routed: 0,
      empty: 0,
    };
    for (const t of m.ok) {
      const d = m.at(t, row.key);
      if (!d) continue;
      s.reached++;
      if (d.via !== 'constant') s.constant = false;
      if (d.reason !== 'disabled') s.off = false;
      if (d.cost) s.costs.push(d.cost.units);
      if (d.stopped_at !== 'eligibility') {
        s.matchTurns++;
        for (const k of new Set(d.matched_keys ?? [])) bump(s.keyTurns, k);
        if (d.reason !== 'exclude_recursion' && d.via !== 'recursion' && d.via !== 'tag') {
          for (const k of new Set(d.matched_keys ?? [])) bump(s.chatKeyTurns, k);
        }
      }
      if (d.result === 'delivered') {
        s.sent++;
        s.sentTurns.push(t);
        bump(s.vias, d.via ?? '');
        if (d.via === 'key' || d.via === 'secondary' || d.via === 'regex') s.byKey++;
      } else {
        bump(s.shorts, outcomeShort(d));
        if (d.stopped_at === 'placement') s.placementStops.push({ turn: t, d });
        if (d.reason === 'budget_cut' || d.reason === 'budget_overflowed') s.budgetStops++;
        if (d.reason === 'exclude_recursion') s.excluded++;
        if (d.reason === 'routed') s.routed++;
        if (d.result === 'fired_empty') s.empty++;
      }
    }
    if (s.reached === 0) {
      s.constant = false;
      s.off = false;
    }
    const size = median(s.costs);
    if (size !== undefined) s.size = size;
    return s;
  });
}

/** The most common of a count map (first seen wins a tie). */
export function mostCommon(m: ReadonlyMap<string, number>): string | undefined {
  let best: string | undefined;
  let n = 0;
  for (const [k, c] of m) if (c > n) [best, n] = [k, c];
  return best;
}

// ---- ROOM -------------------------------------------------------------------------------------------

export interface RoomFacts {
  /** Budget limits of the ok turns (null ones left out). */
  limit?: number;
  limitLow?: number;
  limitHigh?: number;
  unlimited: boolean;
  window?: number;
  /** Median used/limit over the ok turns with a limit. */
  fill?: number;
  /** Turns where the budget was full and something was cut. */
  full: TraceTurn[];
  alwaysOn: EntryStat[];
  alwaysOnUnits: number;
  /** Always-on entries not sent on some reply for a reason other than their group, and on how many replies. */
  missedEntries: number;
  missedReplies: number;
  /** Always-on entries that only ever lost to their group (they take turns). */
  grouped: number;
}

export function room(m: Model, stats: readonly EntryStat[]): RoomFacts {
  const limits: number[] = [];
  const fills: number[] = [];
  let unlimited = m.ok.length > 0;
  for (const t of m.ok) {
    const lim = t.budget?.limit;
    if (typeof lim === 'number') {
      unlimited = false;
      limits.push(lim);
      if (lim > 0) fills.push((t.budget?.used ?? 0) / lim);
    }
  }
  const newest = [...m.ok].reverse().find((t) => typeof t.budget?.limit === 'number')?.budget?.limit;
  const setting = m.doc.run.settings?.['budget'];
  const limit = typeof newest === 'number' ? newest : typeof setting === 'number' ? setting : undefined;
  const window = m.doc.run.settings?.['window'];
  const full = m.ok.filter((t) => t.budget?.overflowed === true || t.entries.some((d) => d.stopped_at === 'admission'));
  const alwaysOn = stats.filter((s) => s.constant && s.sent > 0);
  const missedTurns = new Set<TraceTurn>();
  let missedEntries = 0;
  let grouped = 0;
  for (const s of alwaysOn) {
    if (s.sent === s.reached) continue;
    const misses = m.ok.flatMap((t) => {
      const d = m.at(t, s.row.key);
      return d && d.result !== 'delivered' ? [{ t, d }] : [];
    });
    if (misses.every((x) => x.d.reason === 'group_lost')) {
      grouped++;
      continue;
    }
    missedEntries++;
    for (const x of misses) if (x.d.reason !== 'group_lost') missedTurns.add(x.t);
  }
  const fill = median(fills);
  return {
    ...(limit !== undefined ? { limit } : {}),
    ...(limits.length > 0 ? { limitLow: Math.min(...limits), limitHigh: Math.max(...limits) } : {}),
    unlimited,
    ...(typeof window === 'number' && window > 0 ? { window } : {}),
    ...(fill !== undefined ? { fill } : {}),
    full,
    alwaysOn,
    alwaysOnUnits: alwaysOn.reduce((a, s) => a + (s.size ?? 0), 0),
    missedEntries,
    missedReplies: missedTurns.size,
    grouped,
  };
}

// ---- SUGGESTIONS ------------------------------------------------------------------------------------

export interface Pair {
  a: EntryStat;
  b: EntryStat;
  keys: string[];
  together: number;
}

export type Suggestion =
  | { kind: 'placement'; items: EntryStat[] }
  | { kind: 'pairs'; pairs: Pair[]; saves: number }
  | { kind: 'budget'; full: boolean; fill?: number; cut: number; n: number; top: EntryStat[] }
  | { kind: 'recursion'; k: number; n: number; units: number; turn: TraceTurn; wakers: TraceRef[] }
  | { kind: 'costly'; items: EntryStat[] }
  | { kind: 'common'; stat: EntryStat; keys: string[]; share: number; excluding: boolean }
  | { kind: 'never'; items: EntryStat[]; off: number };

/** Every suggestion that applies, most actionable first (the view shows SUGGESTIONS_MAX). */
export function suggestions(m: Model, stats: readonly EntryStat[], r: RoomFacts): Suggestion[] {
  const out: Suggestion[] = [];
  const n = m.ok.length;
  if (n === 0) return out;

  // 1. Fired, but the preset never placed it: a preset bug, the most actionable finding.
  const placed = stats.filter((s) => s.placementStops.length > 0);
  if (placed.length > 0) out.push({ kind: 'placement', items: placed });

  // 2. Pairs with the same keywords that arrive together.
  // A pair whose smaller entry is under PAIR_MIN_SAVING of the budget saves too little for a slot.
  const pairs = samePairs(stats).filter((p) => r.limit === undefined || Math.min(p.a.size ?? 0, p.b.size ?? 0) >= PAIR_MIN_SAVING * r.limit);
  if (pairs.length > 0) {
    out.push({ kind: 'pairs', pairs, saves: pairs.reduce((a, p) => a + Math.min(p.a.size ?? 0, p.b.size ?? 0), 0) });
  }

  // 3. Budget pressure.
  const fullMostly = r.fill !== undefined && r.fill >= BUDGET_FULL;
  if (fullMostly || r.full.length > 0) {
    const top = stats
      .filter((s) => s.budgetStops > 0)
      .sort((a, b) => b.budgetStops - a.budgetStops)
      .slice(0, CUT_SHOWN);
    out.push({ kind: 'budget', full: fullMostly, ...(r.fill !== undefined ? { fill: r.fill } : {}), cut: r.full.length, n, top });
  }

  // 4. Recursion share on the newest reply, with the top wakers over all replies.
  const last = m.ok.at(-1)!;
  const sentLast = last.entries.filter((d) => d.result === 'delivered');
  const pulled = sentLast.filter((d) => d.via === 'recursion' || d.via === 'tag');
  if (pulled.length > 0 && pulled.length / sentLast.length >= RECURSION_SHARE) {
    const wakers = new Map<string, { ref: TraceRef; n: number }>();
    for (const t of m.ok) {
      for (const d of t.entries) {
        if (d.result !== 'delivered') continue;
        for (const w of d.woken_by ?? []) {
          const k = refKey(w);
          const e = wakers.get(k) ?? { ref: w, n: 0 };
          e.n++;
          wakers.set(k, e);
        }
      }
    }
    const top = [...wakers.values()].sort((a, b) => b.n - a.n).slice(0, WAKERS_SHOWN).map((w) => w.ref);
    out.push({
      kind: 'recursion',
      k: pulled.length,
      n: sentLast.length,
      units: pulled.reduce((a, d) => a + (d.cost?.units ?? 0), 0),
      turn: last,
      wakers: top,
    });
  }

  // 5. Always-on entries that take a large share of the budget (by size only, never by title words).
  if (r.limit !== undefined && r.limit > 0) {
    const limit = r.limit;
    const costly = r.alwaysOn.filter((s) => (s.size ?? 0) >= COSTLY_SHARE * limit).sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
    if (costly.length > 0) out.push({ kind: 'costly', items: costly });

    // 6. Large entries woken by keys the chat itself mentions on most replies (keys matched in other
    // entries' text, by recursion or at an exclude_recursion stop, say nothing about the chat).
    const common = stats
      .filter((s) => (s.size ?? 0) >= LARGE_SHARE * limit && s.byKey > 0 && s.matchTurns >= COMMON_MIN_REPLIES)
      .map((s) => {
        const keys = [...s.chatKeyTurns]
          .filter(([, c]) => c >= COMMON_KEY_SHARE * s.matchTurns)
          .sort((a, b) => b[1] - a[1])
          .map(([k]) => k);
        const share = keys.length > 0 ? (s.chatKeyTurns.get(keys[0]!) ?? 0) / s.matchTurns : 0;
        return { s, keys, share };
      })
      .filter((x) => x.keys.length > 0)
      // Entries that ignore other entries yet wake on everyday keys first (the surprising case), then by weight.
      .sort((a, b) => Number(b.s.excluded > 0) - Number(a.s.excluded > 0) || (b.s.size ?? 0) * b.s.sent - (a.s.size ?? 0) * a.s.sent)
      .slice(0, COMMON_SHOWN);
    for (const c of common) out.push({ kind: 'common', stat: c.s, keys: c.keys, share: c.share, excluding: c.s.excluded > 0 });
  }

  // 7. Entries never sent (the switched-off ones only counted; routed ones and empty routers are
  // not meant to be sent as lore).
  // Entries the placement suggestion already names are left out.
  const never = stats.filter((s) => s.reached > 0 && s.sent === 0 && s.routed + s.empty < s.reached && s.placementStops.length === 0);
  const off = never.filter((s) => s.off).length;
  const items = never.filter((s) => !s.off);
  if (items.length > 0) out.push({ kind: 'never', items, off });
  return out;
}

/** Pairs whose observed keys overlap (Jaccard) and that are sent together on most replies either is sent. */
export function samePairs(stats: readonly EntryStat[]): Pair[] {
  const keyed = stats
    .map((s) => ({ s, keys: new Set(s.keyTurns.keys()), sent: new Set(s.sentTurns) }))
    .filter((x) => x.keys.size > 0 && x.sent.size > 0);
  const out: Pair[] = [];
  for (let i = 0; i < keyed.length; i++) {
    for (let j = i + 1; j < keyed.length; j++) {
      const a = keyed[i]!;
      const b = keyed[j]!;
      if (jaccard(a.keys, b.keys) < PAIR_JACCARD) continue;
      let both = 0;
      for (const t of a.sent) if (b.sent.has(t)) both++;
      const either = a.sent.size + b.sent.size - both;
      if (both < PAIR_MIN_REPLIES || both / either < PAIR_TOGETHER) continue;
      out.push({ a: a.s, b: b.s, keys: [...a.keys].filter((k) => b.keys.has(k)), together: both / either });
    }
  }
  return out.sort((x, y) => y.together - x.together);
}

// ---- CHANGES ----------------------------------------------------------------------------------------

export type ChangeItem =
  | { kind: 'start'; turn: TraceTurn; sent: number; total: number }
  | { kind: 'diff'; turn: TraceTurn; added: { row: Row; d: TraceDecision }[]; removed: { row: Row; d: TraceDecision }[] }
  | { kind: 'usual'; turn: TraceTurn; added: Row[]; removed: Row[] }
  | { kind: 'unavailable'; turn: TraceTurn };

export interface ChangeFacts {
  comeAndGo: Row[];
  items: ChangeItem[];
}

export function changes(m: Model): ChangeFacts {
  const sentSet = (t: TraceTurn): Set<string> => new Set(t.entries.filter((d) => d.result === 'delivered').map((d) => refKey(d.ref)));
  const sets = new Map(m.ok.map((t) => [t, sentSet(t)]));

  // Come-and-go: entries whose state flips on many reply pairs.
  const pairs = m.ok.length - 1;
  const comeAndGo: Row[] = [];
  if (pairs >= COME_AND_GO_MIN_PAIRS) {
    for (const row of m.rows) {
      let flips = 0;
      for (let i = 1; i < m.ok.length; i++) {
        if (sets.get(m.ok[i - 1]!)!.has(row.key) !== sets.get(m.ok[i]!)!.has(row.key)) flips++;
      }
      if (flips / pairs > COME_AND_GO_SHARE) comeAndGo.push(row);
    }
  }
  const folded = new Set(comeAndGo.map((r) => r.key));

  // The usual set: each entry in its usual state.
  const usual = new Set<string>();
  for (const row of m.rows) {
    const k = m.ok.filter((t) => sets.get(t)!.has(row.key)).length;
    if (m.ok.length > 0 && k / m.ok.length > USUAL_SHARE) usual.add(row.key);
  }
  const equal = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => a.size === b.size && [...a].every((x) => b.has(x));

  const items: ChangeItem[] = [];
  let prev: Set<string> | undefined;
  for (const t of m.turns) {
    if (!isOk(t)) {
      items.push({ kind: 'unavailable', turn: t });
      continue;
    }
    const set = sets.get(t)!;
    if (prev === undefined) {
      items.push({ kind: 'start', turn: t, sent: set.size, total: m.rows.filter((r) => m.at(t, r.key)).length });
    } else if (!equal(prev, set)) {
      const added = m.rows.filter((r) => set.has(r.key) && !prev!.has(r.key) && !folded.has(r.key));
      const removed = m.rows.filter((r) => !set.has(r.key) && prev!.has(r.key) && !folded.has(r.key));
      // Only come-and-go entries changed: nothing to list (they are folded at the top).
      if (added.length + removed.length === 0) {
        prev = set;
        continue;
      }
      // Back to the usual set: one line, naming what came back and what left.
      if (equal(set, usual)) items.push({ kind: 'usual', turn: t, added, removed });
      else {
        items.push({
          kind: 'diff',
          turn: t,
          added: added.map((row) => ({ row, d: m.at(t, row.key)! })),
          removed: removed.flatMap((row) => {
            const d = m.at(t, row.key);
            return d ? [{ row, d }] : [];
          }),
        });
      }
    }
    prev = set;
  }
  return { comeAndGo, items };
}

/** The ✓/✗ lines between two ok turns (the turn view's "changed since"). */
export function diffTurns(m: Model, prev: TraceTurn, t: TraceTurn): { added: { row: Row; d: TraceDecision }[]; removed: { row: Row; d: TraceDecision }[] } {
  const was = (row: Row): boolean => m.at(prev, row.key)?.result === 'delivered';
  const is = (row: Row): boolean => m.at(t, row.key)?.result === 'delivered';
  return {
    added: m.rows.filter((r) => is(r) && !was(r)).map((row) => ({ row, d: m.at(t, row.key)! })),
    removed: m.rows
      .filter((r) => was(r) && !is(r))
      .flatMap((row) => {
        const d = m.at(t, row.key);
        return d ? [{ row, d }] : [];
      }),
  };
}

// ---- an entry's runs --------------------------------------------------------------------------------

export interface EntryRun {
  kind: 'sent' | 'stop' | 'unavailable' | 'absent';
  /** Same class = same run: every sent turn is one class (whichever way it fired), a stop its reason's short phrase. */
  cls: string;
  turns: TraceTurn[];
  decisions: TraceDecision[];
}

export function entryRuns(m: Model, key: string): EntryRun[] {
  const runs: EntryRun[] = [];
  for (const t of m.turns) {
    const d = isOk(t) ? m.at(t, key) : undefined;
    const kind: EntryRun['kind'] = !isOk(t) ? 'unavailable' : d === undefined ? 'absent' : d.result === 'delivered' ? 'sent' : 'stop';
    const cls = d === undefined ? kind : d.result === 'delivered' ? 'sent' : `stop:${outcomeShort(d)}`;
    const last = runs.at(-1);
    if (last && last.cls === cls) {
      last.turns.push(t);
      if (d) last.decisions.push(d);
    } else runs.push({ kind, cls, turns: [t], decisions: d ? [d] : [] });
  }
  return runs;
}

/** The first diagnostic of an unavailable turn: the reason it could not be rebuilt. */
export function unavailableWhy(t: TraceTurn): string {
  const d = t.diagnostics?.[0];
  return say.unavailableWhy(d?.code, d?.message !== undefined ? flat(d.message) : undefined);
}
