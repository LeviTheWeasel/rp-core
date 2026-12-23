// Ported from Bunraku:src/core/lore/engine/{engine,recursion,groups,budget,scan,types}.ts@702d8120
// (itself RoleCall's lorebook engine, apps/rc/src/lib/lorebook, rebuilt with derived timers and a
// seeded rng).
// Copyright (C) 2026 Coneja-Chibi; changes Copyright (C) 2026 the rp-core authors.
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The lore engine (ARCHITECTURE.md §10.3, D-7, D-45, D-46). Pure: books, scan text, past fires,
// a seed and a token counter in; what fired, what the budget cut and (on request) one verdict per
// entry out. Placement is lore/place.ts; assemble puts the result into slots and depth inserts.
//
// SillyTavern semantics (world-info.js checkWorldInfo, SillyBunny's shipped defaults):
// 1. Gather the enabled entries in ST's "character first" order (getSortedEntries): the persona's
//    book, the card's book, then every session book as ONE group (ST merges its global worlds into
//    one list before sorting), each group sorted by `order` descending (missing order = 100),
//    stable (ties keep source order, then book order). M3: the notes book ('@notes', §5.8) is its
//    own group right after the card's, wherever it sits in `sources`; so the budget cuts notes
//    after the card's entries and before the session books'.
// 2. Loop 0 (direct): delay not reached → skipped; sticky window open → fires as 'sticky'; cooling
//    down → skipped; constant → fires; otherwise primary keys over the entry's scan text
//    (scanText of `scan` at entry.scanDepth ?? book.scanDepth ?? 2), then secondary keys with
//    `logic` (and_any by default).
// 3. Inclusion groups among the entries activated in this loop: a group already represented by an
//    earlier loop's entry → the rest lose ('group-lost'); a sticky member wins; else one weighted
//    pick by groupWeight (default 100) on the seeded sub-stream 'lore.group'.
// 4. Then, sticky first and otherwise in gather order: once the budget has overflowed only
//    ignoreBudget entries go on; the probability roll comes first (probability 0–100, default 100,
//    sticky always passes; sub-stream 'lore.prob') — a failed roll is 'chance' — and only then the
//    budget: the entry's expanded text (expand()) is accepted while count(all accepted text so far,
//    each entry followed by '\n') stays below `budget`; the first that does not fit sets the
//    overflow and is 'budget-cut'. ignoreBudget entries skip the check, but their text is accepted
//    text and counts against the entries after them, as in ST. Far below the
//    budget the sum of the entries' own counts decides (one count per entry); within a margin of it
//    the joined text is counted exactly, so the cut is exact and the cost stays linear.
// 5. Recursion (when the book is recursive, default true): accepted entries without
//    preventRecursion add their text to a recursion buffer; the next loop matches the entries not
//    yet activated against chat text + buffer (excludeRecursion entries: chat text only, so they
//    cannot be woken by recursion). At most 3 recursion loops (§10.3; SillyBunny's shipped
//    max_recursion_steps 0 is unlimited — a named deviation, test/golden/st/README.md G-5); stop
//    when a loop adds nothing.
// Defaults are SillyBunny's shipped settings: scanDepth 2, caseSensitive false, wholeWords true,
// recursive true, budget 25 % of the window (the caller passes tokens).
// Sources (adapt): Bunraku src/core/lore/engine/{engine,recursion,groups,budget,scan,types}.ts
// (RoleCall's pipeline with derived timers and seeded rng); reorder to ST's "probability before
// budget" and one `order` axis; drop per-book budgets, special/emotion triggers, side effects,
// boosts, character filters and the key index.
// CONTRACT FILE: signatures are fixed; the lore agent implements the bodies.
//
// Implementation notes (where the steps above needed a reading; ST world-info.js is the judge):
// - Delay is checked first, before sticky and constant, as ST does: a delayed constant waits too.
//   Sticky is checked before constant (ST checks constant first) so that a sticky constant entry
//   records 'sticky' inside its window; a 'constant' fire there would restart the derived window.
// - "Not yet activated" is ST's rule: a later loop skips only entries already accepted or that
//   failed their roll (and, here, entries blocked by delay or cooldown, which cannot change within
//   a run). A group loser is looked at again in the next loop; if its group got a member accepted
//   meanwhile it loses again, else the group is drawn again among that loop's members.
// - In recursion loops an excludeRecursion entry, or any entry of a book with recursive:false, is
//   not looked at again (ST skips excludeRecursion entries in recursion scans; per book, a
//   non-recursive book neither feeds the buffer nor is woken by it).
// - Draws: 'lore.prob' is index-addressed — the entry at position k of the gather order (disabled
//   entries hold their place) always reads the k-th value of the stream, so a roll never depends on
//   which other entries rolled, nor on the loop it happens in. 'lore.group' gives one value per
//   contested group, consumed in the order groups are met (loop by loop, sticky first, then gather
//   order), so a group draw depends only on the groups met before it.
// - Entries skipped after the overflow are never rolled nor expanded; they still count as cut by
//   the budget ('budget-cut', listed in `cut` with their raw content).
// - A group loser looked at again in a recursion loop matched by the chat text alone says 'key' /
//   'secondary', not 'recursion': only an entry the recursion text woke is a 'recursion' fire.
// - Verdicts: an entry's verdict is the last decision about it, `loop` the last loop it was judged
//   in. An entry the recursion text would have woken after the last allowed loop keeps
//   'no-key-match' with detail.recursionLimit (MAX_RECURSION). Reporting-only (D-246, explain): `via`
//   on a fire (= why) and on a chance / group-lost / budget-cut skip (how that same decision's
//   activation triggered); detail.group on group-lost (the group whose resolution removed the entry,
//   the first one met for an entry in several, and the member that won it); result.passes = the
//   scan loops that ran; `room` on a budget-cut (explain-only detail, D-290 exception, rev4: the
//   unclamped limit − used for Trace `cost.left`). None of them feeds back into a decision. 'regex-error' replaces
//   'no-key-match' / 'secondary-logic' when a key of the entry failed to compile (the likely
//   cause); the other reasons stand, with regexErrors listed. 'exclude-recursion'
//   is said only when a recursion loop ran and its text would have woken the entry.
// - wokenBy (reporting only, explain only, D-259): the engine keeps the entries whose expanded text
//   went into the recursion buffer, in acceptance order (exactly the texts the buffer holds: a loop
//   that overflowed or fed nothing adds none). A recursion activation is then attributed with a
//   KeyMatcher of its own, so the run's matcher and its caches see the same calls as without
//   explain; nothing is counted, expanded or drawn for it. The keys looked for are the entry's
//   matched primary keys and its matched and_any/and_all secondary keys (a not_any/not_all key is a
//   condition against, never what woke it), minus the keys its chat text alone holds. Each fed text
//   is matched alone: a key that matches only across the join of two texts (a regex spanning the
//   '\n' between them, or between the chat and the buffer) names no one, and wokenBy is left out
//   when no text names anyone. A '^'/'$' regex key without the m flag anchors to one fed text here
//   but to the whole buffer in the real scan, so a text that starts or ends with the key may be
//   named though the buffer matched elsewhere.
// - Book `match: 'stem'` (the notes book, any book that asks) matches non-regex keys by word stems
//   (lore/keys.ts, text/normalize.ts); the entry's caseSensitive and wholeWords do not apply there.
// - Entries with meta.type are ordinary entries here. From M5a the engine takes the Compendium
//   entries of readable library books out of the sources before a run (agents/compendium/library.ts
//   routeBooks, D-76/D-142): they reach the prompt through the Compendium block. A plain engine call,
//   an 'off' book and a disabled Compendium keep them as lore.

import { NOTES_BOOK_KEY } from '../agents/compendium/notes.ts';
import type { LoreBook, LoreEntry } from '../formats/native.ts';
import { subRng } from '../prompt/rng.ts';
import { KeyMatcher, secondaryPasses, type KeyOptions } from './keys.ts';
import { DEFAULT_SCAN_DEPTH, scanText } from './scan.ts';
import { cooldownLeft, delayLeft, isSticky, stickyLeft, timerState, type PastFire } from './timers.ts';

/** One book as the engine sees it. `key` names it in traces and timers: a library id, CARD_BOOK_KEY or PERSONA_BOOK_KEY. */
export interface LoreSource {
  key: string;
  book: LoreBook;
}

/** The card's embedded book and the persona's book. '@' cannot start a library id (canonicalId). */
export const CARD_BOOK_KEY = '@card';
export const PERSONA_BOOK_KEY = '@persona';

/** The books gathered as groups of their own, in gather order; every other source is a session book, gathered after them. */
const GATHER_GROUPS: readonly string[] = [PERSONA_BOOK_KEY, CARD_BOOK_KEY, NOTES_BOOK_KEY];

/** Default `order` of an entry that names none (ST's default insertion order). */
export const DEFAULT_LORE_ORDER = 100;
/** Recursion loops after the direct scan (Bunraku and RoleCall cap it at 3). */
export const MAX_RECURSION = 3;

/** ST's default inclusion-group weight (world-info.js DEFAULT_WEIGHT). */
export const DEFAULT_GROUP_WEIGHT = 100;

/** Tokens of slack per entry whose budget cost is estimated instead of counted (see runLore step 4). */
const BUDGET_SLACK = 3;

/** Why an entry fired (stored in trace.lore.fired[].why). [D-45] */
export type LoreFireReason = 'constant' | 'key' | 'secondary' | 'sticky' | 'recursion';
/** Why an entry did not (recomputed on request, never stored). [D-45] */
export type LoreSkipReason =
  | 'disabled'
  | 'no-key-match'
  | 'secondary-logic'
  | 'chance'
  | 'cooldown'
  | 'delay'
  | 'budget-cut'
  | 'exclude-recursion'
  | 'group-lost'
  | 'regex-error';

export interface LoreRunInput {
  /** In ST order: persona book, card book, then the session's books in config order. */
  sources: readonly LoreSource[];
  /** scanMessages(): chat messages, newest first, as "Name: text". */
  scan: readonly string[];
  /** chatLengthAt(): for delay and timers. */
  chatLength: number;
  /** pathFires(): every past fire on the path. */
  fires: readonly PastFire[];
  /**
   * pathScans(): chat lengths of the earlier scans on the path, for the cooldown that follows a
   * sticky window. Omitted: a scan at every chat length (the cooldown starts right at the window's end).
   */
  scans?: readonly number[];
  /** The turn's seed; groups and probability use sub-streams 'lore.group' and 'lore.prob' (D-44). */
  seed: number;
  /** Token budget, checked for entries without ignoreBudget (whose text still counts); Infinity = none. */
  budget: number;
  /** Token count of a text (the caller's counter, already scaled by the model's correction). */
  count(text: string): number;
  /**
   * With explain, optional: the same text counted without the model's correction (what a request's
   * rows show); each verdict then carries it as `rawTokens`.
   */
  rawCount?(text: string): number;
  /** Macro expansion of an entry's content, called once per entry that passes its roll. `key` is entryKey(). */
  expand(key: string, content: string): string;
  /** Also return one verdict per entry [D-45]. */
  explain?: boolean;
}

export interface LoreHit {
  book: string;
  id: string;
  entry: LoreEntry;
  /** Expanded text, as it will be placed (in `cut`, an entry skipped after the overflow keeps its raw content). */
  text: string;
  tokens: number;
  why: LoreFireReason;
  /** The keys that matched (empty for constant and sticky). */
  matched: string[];
  /** 0 = direct; 1–3 = the recursion loop it was woken in. */
  loop: number;
}

export interface LoreVerdict {
  book: string;
  id: string;
  title?: string;
  fired: boolean;
  why: LoreFireReason | LoreSkipReason;
  /**
   * How the entry triggered, reporting only [D-246]: on a fired verdict equal to `why`; on a skip
   * after activation (chance, group-lost, budget-cut) how the activation this verdict judged came
   * about; absent when the entry stopped before activation (eligibility or match).
   */
  via?: LoreFireReason;
  matched: string[];
  loop: number;
  /** Tokens of the entry's text (expanded when it got that far, else raw), as the budget counts them (`count`). */
  tokens: number;
  /** The same text counted by `rawCount` (without the model's correction), when the caller passed one. */
  rawTokens?: number;
  /**
   * chance: rolled/needed (0–1); cooldown/delay: remaining messages; a sticky fire: messages left in
   * its window; budget-cut: cost = the tokens the entry would have added (its separator included)
   * and left = the most an entry could still add (the check is strict: total < budget);
   * recursionLimit: the recursion text would have woken it, but recursion stops after that many loops.
   */
  /**
   * overflowed: a budget-cut entry that was never tried because an earlier entry had already overflowed
   * the budget (ST stops there); its cost is its own count, not what it would add.
   * group (group-lost, reporting only [D-246]): the inclusion group whose resolution removed the entry
   * and the member that won it: the drawn member, the (first) sticky member, or the member accepted
   * into the group in an earlier loop.
   */
  detail?: {
    rolled?: number;
    needed?: number;
    remaining?: number;
    cost?: number;
    left?: number;
    recursionLimit?: number;
    overflowed?: true;
    group?: { name: string; winner?: { book: string; id: string } };
  };
  /** '/re/' keys of this entry that did not compile. */
  regexErrors?: string[];
  /**
   * Reporting only, with explain [D-259]: on a verdict whose `via` is 'recursion' (fired, or stopped
   * after that activation: chance, group-lost, budget-cut), the entries accepted in earlier loops
   * whose expanded text fed the recursion buffer and holds a key that woke this one, in acceptance
   * order. Keys the entry's chat text alone holds and not_any/not_all secondary keys are left out.
   * Absent when no single fed text holds such a key (the match spans the join of two texts), and on
   * every other verdict. Never empty.
   */
  wokenBy?: { book: string; id: string }[];
  /**
   * Explain-only detail (D-290 exception, rev4): on a budget-cut verdict, the room of the budget when
   * the entry was tried (an overflowed one: when its turn came), limit − used, NOT clamped: it is
   * negative once budget-exempt (ignoreBudget) text went past the limit. Trace 0.2 §2
   * `cost.left` ("room" = limit − used, as the worked example has it, not `detail.left`'s limit − used − 1;
   * text since Trace 0.2 rev 3, was reading R4-18). No decision reads it; `detail.left` is unchanged.
   */
  room?: number;
  /**
   * Explain-only detail (D-290 exception, rev5): the entry's first candidacy, i.e. the first time it was judged past
   * matching (fired, or stopped at secondary-logic, chance, group-lost or budget-cut; a delay/cooldown stop when its
   * keys matched that loop's text, or it is constant or sticky, by a probe that reports nothing): the loop, the
   * verdict's `why` and the keys it matched then. Absent when the entry never got that far. The engine re-judges group
   * losers and secondary failures in later loops and keeps only the last verdict (whose `matched` may then include keys
   * found only in the lore buffer); this keeps the first look across those re-judgements (MORS Lore 0.1 rev 3 §6 step
   * 7 "has not been a candidate", "not reconsidered"; Trace 0.2 rev 3 §2 portable `pass` and `matched_keys`). No
   * decision reads it.
   */
  candidate?: { loop: number; why: LoreVerdict['why']; matched: string[] };
}

export interface LoreRunResult {
  /** Accepted entries, in acceptance order (placement order is lore/place.ts's business). */
  fired: LoreHit[];
  /** Activated and rolled, but cut by the budget (plus the activated entries skipped after the overflow, unrolled). */
  cut: LoreHit[];
  /** Tokens used against the budget. */
  used: number;
  /** Every '/re/' key that did not compile, once per entry. */
  regexErrors: { book: string; id: string; key: string; message: string }[];
  /** With explain: one per entry of every source, sources in input order, entries in book order. */
  verdicts?: LoreVerdict[];
  /**
   * With explain [D-246]: the scan loops that ran (1 = the direct scan only). A loop counts once its
   * activation scan ran, even when it woke nothing; the recursion-limit probe after the last loop is
   * not a loop. Every verdict's `loop` is below it, except a detail.recursionLimit one (a loop that never ran).
   */
  passes?: number;
}

/** The key of an entry in maps, timers and expand(): book and id joined by U+0000 (neither can hold it in practice). */
export function entryKey(book: string, id: string): string {
  return `${book}\u0000${id}`;
}

/** 'book:id' — how the trace and the REPL name an entry (trace.lore.cut). */
export function entryLabel(book: string, id: string): string {
  return `${book}:${id}`;
}

// ---- internals ---------------------------------------------------------------------------------

/** One entry with its effective settings (entry → book → SillyBunny defaults). */
interface Item {
  /** Position in the gather order of every entry, disabled ones included: the 'lore.prob' draw index. */
  idx: number;
  /** Source index and the entry's index in its book (where its verdict goes). */
  src: number;
  pos: number;
  book: string;
  entry: LoreEntry;
  key: string;
  scanDepth: number;
  opts: KeyOptions;
  /** The book takes part in recursion (feeds the buffer, can be woken by it). */
  recursive: boolean;
  probability: number;
  groups: string[];
  weight: number;
  /** Non-blank secondary keys (ST ignores blank ones). */
  secondaryTotal: number;
}

/** An entry activated in one loop, before groups, roll and budget. */
interface Act {
  it: Item;
  why: LoreFireReason;
  matched: string[];
  sticky: boolean;
  /** Explain only: the fed entries a recursion activation is attributed to (LoreVerdict.wokenBy). */
  woken?: { book: string; id: string }[];
}

type Detail = NonNullable<LoreVerdict['detail']>;

const orderOf = (e: LoreEntry): number => e.order ?? DEFAULT_LORE_ORDER;

/** Skip reasons judged after the entry's route matched (LoreVerdict.candidate, explain-only). */
const PAST_MATCH: ReadonlySet<LoreVerdict['why']> = new Set(['secondary-logic', 'chance', 'group-lost', 'budget-cut']);

function makeItem(idx: number, src: number, pos: number, source: LoreSource, entry: LoreEntry): Item {
  const book = source.book;
  const p = entry.probability;
  const groups = [...new Set((entry.groups ?? []).map((g) => g.trim()).filter(Boolean))];
  return {
    idx,
    src,
    pos,
    book: source.key,
    entry,
    key: entryKey(source.key, entry.id),
    scanDepth: entry.scanDepth ?? book.scanDepth ?? DEFAULT_SCAN_DEPTH,
    opts: {
      caseSensitive: entry.caseSensitive ?? book.caseSensitive ?? false,
      wholeWords: entry.wholeWords ?? book.wholeWords ?? true,
      match: book.match === 'stem' ? 'stem' : 'literal',
    },
    recursive: book.recursive ?? true,
    // ST: a missing or non-numeric probability is 100.
    probability: p === undefined || !Number.isFinite(p) ? 100 : p,
    groups,
    weight: Math.max(0, entry.groupWeight ?? DEFAULT_GROUP_WEIGHT),
    secondaryTotal: (entry.secondary ?? []).filter((k) => k.trim() !== '').length,
  };
}

export function runLore(input: LoreRunInput): LoreRunResult {
  const explain = input.explain === true;
  const timers = timerState(input.fires, input.chatLength, input.scans);
  const matcher = new KeyMatcher();

  // Verdicts: one slot per entry of every source; the last decision about an entry wins.
  const verdicts: (LoreVerdict | undefined)[][] = input.sources.map((s) => new Array<LoreVerdict | undefined>(s.book.entries.length));
  const rawTokens = new Map<Item, number>();
  const raw = (it: Item): number => {
    let n = rawTokens.get(it);
    if (n === undefined) rawTokens.set(it, (n = input.count(it.entry.content)));
    return n;
  };
  /**
   * `more.text`: what `tokens` counted (the expanded text), when not the entry's own content;
   * `more.via`: how the judged activation triggered (reporting only, D-246); `more.woken`: who
   * woke it (reporting only, D-259).
   */
  const judge = (
    it: Item,
    fired: boolean,
    why: LoreVerdict['why'],
    loop: number,
    matched: string[],
    more: { tokens?: number; detail?: Detail; text?: string; via?: LoreFireReason; woken?: { book: string; id: string }[]; room?: number; candidate?: string[] } = {},
  ): void => {
    if (!explain) return;
    const v: LoreVerdict = { book: it.book, id: it.entry.id, fired, why, matched, loop, tokens: more.tokens ?? raw(it) };
    if (more.via !== undefined) v.via = more.via;
    if (more.room !== undefined) v.room = more.room;
    // candidate (explain-only, D-290 exception, rev5): the first look past matching survives re-judgements.
    const first = verdicts[it.src]?.[it.pos]?.candidate ?? (fired || PAST_MATCH.has(why) ? { loop, why, matched } : more.candidate ? { loop, why, matched: more.candidate } : undefined);
    if (first !== undefined) v.candidate = first;
    if (more.woken !== undefined && more.woken.length > 0) v.wokenBy = more.woken;
    if (input.rawCount) v.rawTokens = input.rawCount(more.text ?? it.entry.content);
    if (it.entry.title !== undefined) v.title = it.entry.title;
    if (more.detail) v.detail = more.detail;
    (verdicts[it.src] as (LoreVerdict | undefined)[])[it.pos] = v;
  };

  // Regex errors, once per entry and key.
  const regexErrors: LoreRunResult['regexErrors'] = [];
  const errorsOf = new Map<Item, Set<string>>();
  const noteErrors = (it: Item, errs: readonly { key: string; message: string }[]): void => {
    for (const e of errs) {
      let seen = errorsOf.get(it);
      if (!seen) errorsOf.set(it, (seen = new Set()));
      if (seen.has(e.key)) continue;
      seen.add(e.key);
      regexErrors.push({ book: it.book, id: it.entry.id, key: e.key, message: e.message });
    }
  };

  /** Primary keys, then secondary keys with the entry's logic. `probe`: an explain-only look that reports nothing. */
  const evaluate = (it: Item, text: string, probe = false): { ok: boolean; secondary: boolean; matched: string[] } => {
    const prim = matcher.match(it.entry.keys, text, it.opts);
    if (!probe) noteErrors(it, prim.regexErrors);
    if (prim.matched.length === 0) return { ok: false, secondary: false, matched: [] };
    if (it.secondaryTotal === 0) return { ok: true, secondary: false, matched: prim.matched };
    const sec = matcher.match(it.entry.secondary ?? [], text, it.opts);
    if (!probe) noteErrors(it, sec.regexErrors);
    const ok = secondaryPasses(it.entry.logic ?? 'and_any', sec.matched.length, it.secondaryTotal);
    return { ok, secondary: true, matched: ok ? [...prim.matched, ...sec.matched] : prim.matched };
  };

  // 1. Gather: the persona's book, the card's book, the notes book, then the session books merged
  // into one group; each group sorted by order descending, stable (source order, then book order).
  // Disabled entries keep a draw index.
  const groupOf = (key: string): number => {
    const g = GATHER_GROUPS.indexOf(key);
    return g < 0 ? GATHER_GROUPS.length : g; // a session book
  };
  const groups = new Map<number, { entry: LoreEntry; s: number; pos: number }[]>();
  input.sources.forEach((source, s) => {
    const g = groupOf(source.key);
    let list = groups.get(g);
    if (!list) groups.set(g, (list = []));
    source.book.entries.forEach((entry, pos) => (list as { entry: LoreEntry; s: number; pos: number }[]).push({ entry, s, pos }));
  });
  const items: Item[] = [];
  let idx = 0;
  for (const g of [...groups.keys()].sort((a, b) => a - b)) {
    const list = groups.get(g) as { entry: LoreEntry; s: number; pos: number }[];
    list.sort((a, b) => orderOf(b.entry) - orderOf(a.entry) || a.s - b.s || a.pos - b.pos);
    for (const { entry, s, pos } of list) {
      const it = makeItem(idx++, s, pos, input.sources[s] as LoreSource, entry);
      if (entry.enabled === false) judge(it, false, 'disabled', 0, []);
      else items.push(it);
    }
  }

  const probRng = subRng(input.seed, 'lore.prob');
  const probDraws: number[] = [];
  const probDraw = (i: number): number => {
    while (probDraws.length <= i) probDraws.push(probRng());
    return probDraws[i] as number;
  };
  const groupRng = subRng(input.seed, 'lore.group');

  const chatTexts = new Map<number, string>();
  const chatText = (depth: number): string => {
    let t = chatTexts.get(depth);
    if (t === undefined) chatTexts.set(depth, (t = scanText(input.scan, depth)));
    return t;
  };

  const done = new Set<Item>(); // accepted, failed roll, cut, or blocked by delay/cooldown
  const acceptedGroups = new Set<string>();
  // Reporting only (D-246): the first member accepted into each group, named as the winner when a
  // later loop's members lose to it. No decision reads it.
  const groupWinner = new Map<string, Item>();
  const fired: LoreHit[] = [];
  const cut: LoreHit[] = [];
  const recursion: string[] = [];
  // Reporting only (D-259): the entries whose text is in `recursion`, in acceptance order, and a
  // matcher of their own to attribute recursion activations to them. No decision reads either.
  const fedBy: { it: Item; text: string }[] = [];
  const attr = explain ? new KeyMatcher() : undefined;
  const wokenBy = (it: Item, matched: readonly string[]): { book: string; id: string }[] | undefined => {
    if (!attr) return undefined;
    const prim = new Set(it.entry.keys);
    const logic = it.entry.logic ?? 'and_any';
    const sec = logic === 'and_any' || logic === 'and_all' ? new Set(it.entry.secondary ?? []) : new Set<string>();
    const positive = matched.filter((k) => prim.has(k) || sec.has(k));
    const own = new Set(attr.match(positive, chatText(it.scanDepth), it.opts).matched);
    const keys = positive.filter((k) => !own.has(k));
    if (keys.length === 0) return undefined;
    const out = fedBy.filter((f) => attr.match(keys, f.text, it.opts).matched.length > 0).map((f) => ({ book: f.it.book, id: f.it.entry.id }));
    return out.length > 0 ? out : undefined;
  };
  const finite = Number.isFinite(input.budget);
  let overflow = false;
  let budgetText = '';
  // The budget check is count(budgetText + text + '\n') < budget (ST counts the joined text). That
  // count is taken only near the budget: `exact` is count(budgetText) as of the last exact count,
  // `pending` the entries accepted since, each estimated from its own count (+1 for its '\n').
  let exact = 0;
  let pendingTok = 0;
  let pendingN = 0;
  const usedNow = (): number => {
    if (pendingN > 0) {
      exact = input.count(budgetText);
      pendingTok = 0;
      pendingN = 0;
    }
    return exact;
  };
  const lostGroup = new Set<Item>(); // judged 'group-lost' in an earlier loop

  /** 3. Inclusion groups (ST filterByInclusionGroups); returns the survivors in their order. */
  const resolveGroups = (acts: Act[], loop: number): Act[] => {
    const grouped = new Map<string, Act[]>();
    for (const a of acts) {
      for (const g of a.it.groups) {
        let list = grouped.get(g);
        if (!list) grouped.set(g, (list = []));
        list.push(a);
      }
    }
    if (grouped.size === 0) return acts;
    const lost = new Set<Act>();
    // `g` and `winner` are reported only. The first group to remove an entry decided its fate: a
    // removed entry leaves every list, so no later group sees it.
    const lose = (a: Act, g: string, winner: Item | undefined): void => {
      if (lost.has(a)) return;
      lost.add(a);
      for (const list of grouped.values()) {
        const i = list.indexOf(a);
        if (i >= 0) list.splice(i, 1);
      }
      lostGroup.add(a.it);
      const group = { name: g, ...(winner ? { winner: { book: winner.book, id: winner.entry.id } } : {}) };
      judge(a.it, false, 'group-lost', loop, a.matched, { detail: { group }, via: a.why, woken: a.woken });
    };
    // A group with sticky members keeps only those, without a draw.
    const settled = new Set<string>();
    for (const [g, members] of grouped) {
      const sticky = members.find((a) => a.sticky);
      if (!sticky) continue;
      for (const a of [...members]) if (!a.sticky) lose(a, g, sticky.it);
      settled.add(g);
    }
    for (const [g, members] of grouped) {
      if (settled.has(g)) continue;
      if (acceptedGroups.has(g)) {
        for (const a of [...members]) lose(a, g, groupWinner.get(g));
        continue;
      }
      if (members.length <= 1) continue;
      // ST: roll in [0, total), the first member whose cumulative weight reaches it wins.
      const total = members.reduce((sum, a) => sum + a.it.weight, 0);
      const roll = groupRng() * total;
      let acc = 0;
      const winner = members.find((a) => (acc += a.it.weight) >= roll) ?? members[0];
      for (const a of [...members]) if (a !== winner) lose(a, g, winner?.it);
    }
    return acts.filter((a) => !lost.has(a));
  };

  let passes = 0;
  for (let loop = 0; loop <= MAX_RECURSION; loop++) {
    passes++;
    const recText = recursion.join('\n');
    const textFor = (it: Item): string => {
      const chat = chatText(it.scanDepth);
      if (loop === 0 || !recText) return chat;
      return chat ? `${chat}\n${recText}` : recText;
    };

    // 2. Activation.
    const acts: Act[] = [];
    for (const it of items) {
      if (done.has(it)) continue;
      const e = it.entry;
      if (loop > 0 && (!it.recursive || e.excludeRecursion)) {
        // Say why when recursion text would have woken it.
        if (explain && it.recursive && e.excludeRecursion) {
          const v = verdicts[it.src]?.[it.pos];
          if (v && (v.why === 'no-key-match' || v.why === 'secondary-logic') && !e.constant) {
            const r = evaluate(it, textFor(it), true);
            if (r.ok) judge(it, false, 'exclude-recursion', loop, r.matched);
          }
        }
        continue;
      }
      // Explain-only probe (candidate, D-290 exception, rev5): did the entry's route match before the timer stopped
      // it, and with which keys? It reports nothing and decides nothing (undefined: no route matched). The MORS
      // adapter reads a matched route as "has been a candidate" (reading R5-4).
      const routed = (): string[] | undefined => {
        if (e.constant === true || isSticky(timers, it.key, e.sticky)) return [];
        const r = evaluate(it, textFor(it), true);
        return r.matched.length > 0 ? r.matched : undefined;
      };
      const probed = (): { candidate?: string[] } => {
        const c = explain ? routed() : undefined;
        return c !== undefined ? { candidate: c } : {};
      };
      const delay = delayLeft(e.delay, input.chatLength);
      if (delay > 0) {
        done.add(it);
        judge(it, false, 'delay', loop, [], { detail: { remaining: delay }, ...probed() });
        continue;
      }
      if (isSticky(timers, it.key, e.sticky)) {
        acts.push({ it, why: 'sticky', matched: [], sticky: true });
        continue;
      }
      const cooldown = cooldownLeft(timers, it.key, e.sticky, e.cooldown);
      if (cooldown > 0) {
        done.add(it);
        judge(it, false, 'cooldown', loop, [], { detail: { remaining: cooldown }, ...probed() });
        continue;
      }
      if (e.constant) {
        acts.push({ it, why: 'constant', matched: [], sticky: false });
        continue;
      }
      // A group loser seen again matches the chat text by itself: a key fire, not a recursion one.
      if (loop > 0 && lostGroup.has(it)) {
        const c = evaluate(it, chatText(it.scanDepth));
        if (c.ok) {
          acts.push({ it, why: c.secondary ? 'secondary' : 'key', matched: c.matched, sticky: false });
          continue;
        }
      }
      const r = evaluate(it, textFor(it));
      if (!r.ok) {
        judge(it, false, r.matched.length > 0 ? 'secondary-logic' : 'no-key-match', loop, r.matched);
        continue;
      }
      if (loop > 0) acts.push({ it, why: 'recursion', matched: r.matched, sticky: false, woken: wokenBy(it, r.matched) });
      else acts.push({ it, why: r.secondary ? 'secondary' : 'key', matched: r.matched, sticky: false });
    }
    if (acts.length === 0) break;

    // Sticky entries first, then gather order (ST sorts each loop's activations so).
    acts.sort((a, b) => +b.sticky - +a.sticky || a.it.idx - b.it.idx);
    const kept = resolveGroups(acts, loop);

    // 4. Probability, then budget.
    const feed: string[] = [];
    const feedFrom: { it: Item; text: string }[] = [];
    for (const a of kept) {
      const it = a.it;
      const e = it.entry;
      if (overflow && !e.ignoreBudget) {
        // Never rolled nor expanded: the budget is spent.
        done.add(it);
        const tokens = raw(it);
        cut.push({ book: it.book, id: e.id, entry: e, text: e.content, tokens, why: a.why, matched: a.matched, loop });
        // `exact` is stale once ignoreBudget entries were accepted after the overflow (they only add
        // to `pending`), so under explain the accepted text is counted afresh and `left` is the room
        // now. No decision reads exact/pending after the overflow, and the final `used` is the same count.
        const usedThen = explain ? usedNow() : exact;
        judge(it, false, 'budget-cut', loop, a.matched, { tokens, detail: { cost: tokens, left: Math.max(0, input.budget - usedThen - 1), overflowed: true }, via: a.why, woken: a.woken, room: input.budget - usedThen });
        continue;
      }
      let rolled: number | undefined;
      let pass: boolean;
      if (a.sticky || it.probability >= 100) pass = true;
      else if (it.probability <= 0) pass = false;
      else {
        rolled = probDraw(it.idx);
        pass = rolled * 100 < it.probability;
      }
      const chance: Detail | undefined = rolled !== undefined || !pass ? { ...(rolled !== undefined ? { rolled } : {}), needed: Math.max(0, it.probability) / 100 } : undefined;
      if (!pass) {
        done.add(it);
        judge(it, false, 'chance', loop, a.matched, { ...(chance ? { detail: chance } : {}), via: a.why, woken: a.woken });
        continue;
      }

      const text = input.expand(it.key, e.content);
      const tokens = input.count(text);
      const hit: LoreHit = { book: it.book, id: e.id, entry: e, text, tokens, why: a.why, matched: a.matched, loop };
      done.add(it);
      if (!e.ignoreBudget) {
        const next = `${budgetText}${text}\n`;
        if (finite) {
          // The sum of per-entry counts and the count of the joined text differ only at the joins
          // and by the '\n' (a token or two each); BUDGET_SLACK per estimated entry covers that.
          const estimate = exact + pendingTok + tokens + 1;
          if (estimate + BUDGET_SLACK * (pendingN + 1) < input.budget) {
            pendingTok += tokens + 1;
            pendingN++;
          } else {
            const total = input.count(next);
            if (!(total < input.budget)) {
              const before = usedNow();
              overflow = true;
              cut.push(hit);
              judge(it, false, 'budget-cut', loop, a.matched, { tokens, detail: { cost: total - before, left: Math.max(0, input.budget - before - 1) }, text, via: a.why, woken: a.woken, room: input.budget - before });
              continue;
            }
            exact = total;
            pendingTok = 0;
            pendingN = 0;
          }
        }
        budgetText = next;
      } else {
        // An ignoreBudget entry skips the check, but its text joins the accepted text and so counts
        // against every entry after it (ST: acceptedContent = nextContent for every accepted entry).
        budgetText = `${budgetText}${text}\n`;
        if (finite) {
          pendingTok += tokens + 1;
          pendingN++;
        }
      }
      fired.push(hit);
      for (const g of it.groups) {
        acceptedGroups.add(g);
        if (!groupWinner.has(g)) groupWinner.set(g, it);
      }
      const detail = a.sticky ? { remaining: stickyLeft(timers, it.key, e.sticky) } : chance;
      judge(it, true, a.why, loop, a.matched, { tokens, ...(detail ? { detail } : {}), text, via: a.why, woken: a.woken });
      // 5. Recursion feed.
      if (it.recursive && !e.preventRecursion && text) {
        feed.push(text);
        if (explain) feedFrom.push({ it, text });
      }
    }

    if (overflow || feed.length === 0) break;
    recursion.push(feed.join('\n'));
    fedBy.push(...feedFrom);
    // The last allowed loop fed text: say which entries it would have woken (explain only).
    if (loop === MAX_RECURSION && explain) {
      const recText = recursion.join('\n');
      for (const it of items) {
        if (done.has(it) || !it.recursive || it.entry.excludeRecursion || it.entry.constant) continue;
        const v = verdicts[it.src]?.[it.pos];
        if (!v || (v.why !== 'no-key-match' && v.why !== 'secondary-logic')) continue;
        const chat = chatText(it.scanDepth);
        const r = evaluate(it, chat ? `${chat}\n${recText}` : recText, true);
        if (r.ok) judge(it, false, 'no-key-match', MAX_RECURSION + 1, r.matched, { detail: { recursionLimit: MAX_RECURSION } });
      }
    }
  }

  const used = !finite ? (budgetText ? input.count(budgetText) : 0) : usedNow();

  let verdictList: LoreVerdict[] | undefined;
  if (explain) {
    verdictList = [];
    const itemAt = new Map<string, Item>();
    for (const it of items) itemAt.set(`${it.src}:${it.pos}`, it);
    input.sources.forEach((source, s) => {
      source.book.entries.forEach((entry, pos) => {
        const it = itemAt.get(`${s}:${pos}`);
        let v = verdicts[s]?.[pos];
        if (!v) {
          // Every enabled entry is judged above; this only guards an impossible gap.
          v = { book: source.key, id: entry.id, fired: false, why: 'no-key-match', matched: [], loop: 0, tokens: input.count(entry.content) };
          if (input.rawCount) v.rawTokens = input.rawCount(entry.content);
          if (entry.title !== undefined) v.title = entry.title;
        }
        const errs = it ? errorsOf.get(it) : undefined;
        if (errs && errs.size > 0) {
          v.regexErrors = [...errs];
          // A key that failed to compile is the likely reason a key match failed.
          if (!v.fired && (v.why === 'no-key-match' || v.why === 'secondary-logic')) v.why = 'regex-error';
        }
        (verdictList as LoreVerdict[]).push(v);
      });
    });
  }

  return { fired, cut, used, regexErrors, ...(verdictList ? { verdicts: verdictList, passes } : {}) };
}
