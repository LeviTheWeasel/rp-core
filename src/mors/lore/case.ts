// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 (revision 6) conformance cases (`mors.lore.case`, Lore §8, tests/FORMAT.md) run against rp-core's
// lore engine. Test tooling only (lead's ruling "Portable mode", option D): rp-core has no portable evaluator, so a
// case runs through the SillyTavern-mode engine (src/lore/**) unchanged. The adapter maps what that engine can
// represent and reports everything else as `unsupported`, with one reason per feature:
//
// - static checks (portable cases only; native snapshots keep the native behaviour): before mapping, check.ts runs
//   the schema, Lore §3.1, §3.2 and the §6.8 lints over the bound books. A book that is not bound leaves the run, and
//   its entries are not checked and get no decisions (§3.1). An invalid entry is taken out of the engine input and
//   gets the decision {result: stopped, stage: eligibility, reason: invalid}, plus `regex_errors` (the failing
//   patterns as written) when it failed `regex_pattern`; no pass, matched_keys, via or cost (Lore §6.9, Trace 0.2 rev 2
//   T1; LS-47). An entry without a usable id gets no decision at all (§3.1, L2-8). Its diagnostics are check.ts's
//   (`lore.invalid` per entry and check, LS-44; `lore.lint` on valid and invalid entries alike, LS-46 / LS-8, §6.2
//   `empty_match`), with levels; an id-less entry's carry `ref` = the binding id and `index` (FORMAT diagnostics).
//   A portable regex trigger reaches the engine as the RE2 translation `matches()` uses (translatePattern), so it
//   keeps its ECMAScript meaning (Lore §6.2); a pattern with no exact translation (`^` / `$` under `m`) or one the
//   engine (re2js) still refuses is an rp-core limit: the case is unsupported. R6-12 (an adapter limit, not a reading
//   of the text): the engine joins the chat newest first, so a trigger with an anchor (an unescaped `^` or `$` outside
//   a character class, any flags) on an enabled `triggered` entry sees a different start or end of the buffer once the
//   entry's scan buffer holds more than one chat message; such a case is unsupported. The lore buffer likewise: the
//   engine appends it in acceptance order (`order` descending), §6 step 7 in (pass, binding rank, id) order, so a
//   non-Keyword case with such an entry is unsupported when two or more activated entries can feed the buffer and a
//   pass p ≥ 1 runs (portableUnsupported). A pattern that matches across a message boundary without an
//   anchor (`\n`, `\s`, `[^…]`, …) cannot be told apart statically: that difference shows in the comparison (KNOWN).
// - books: `mors.lore` → LoreBook. The binding id is the source key, except one `persona` and one `character` book,
//   which take '@persona' / '@card' so the engine gathers them in its own order; session books follow by rank.
//   mode always → constant; keyword keys → keys (per-key case/whole-word flags must agree within an entry: the engine
//   has them per entry); regex triggers → '/pattern/flags' (portable: the pattern's RE2 translation, `s` folded
//   in); secondary → secondary + logic; probability → 0–100; group → groups + groupWeight, the name scoped to the
//   book or its namespace (Lore §6.6), when the group's effective `select` is `weight` (LS-8: the select of its
//   first valid member, §6 step 6; check.ts); portable, the namespace and the names after NFC, once per entry, so the
//   reported `group.name` is the NFC name (Lore §6.6, §6.9 since revision 5; L4-11), and a name ending in whitespace
//   makes the case unsupported (R7-9, adapter limit: the engine trims group names); recursion → preventRecursion / excludeRecursion; window.min_messages →
//   delay (portable: its stop is reported as `window`, Trace §1); timing → sticky / cooldown; budget_exempt →
//   ignoreBudget; scan depth / whole_words → scanDepth / wholeWords; max_recursion 3 or "unlimited" → recursive (the
//   engine stops after 3 loops, deviation G-5); max_recursion 0: portable (L2-19, approved mapping), the book stays
//   recursive (it feeds the lore buffer) and each entry whose effective max_recursion is 0 gets excludeRecursion,
//   its stop then relabelled `recursion_limit`; native, a non-recursive book. Profile `keyword` → not recursive
//   (Keyword runs §6 without the Extended steps, so there is no step 7), and (portable) Lore §4.2 suppression: an
//   entry that uses probability below 1, a group, timers, a regex or tag trigger, or an at_depth / named slot leaves
//   the engine input and stops at eligibility with `unsupported_condition`, one `lore.unsupported` per entry and
//   feature (§6.8, was R5-9; precedence §6.9, was R5-5: invalid > disabled > unsupported_condition >
//   manual_not_requested); `emits` are not followed (no diagnostic); every other slot but before/after_character falls
//   back (C3-1), except the Author's Note slots while `author_note` is false (below). `lore` in `sources` is accepted and changes
//   nothing (LS-18: text recursion never depended on it). Defaults are not a use of a condition (LS-50): an empty
//   `greetings` and zero sticky / cooldown need nothing the engine lacks.
// - chat: newest first (the engine's join, src/lore/scan.ts; Lore §6 step 1 joins oldest first, a documented adapter
//   difference: report), "{name}: {text}" when include_names, each text as stored (portable: never trimmed, §6 step
//   1; native cases keep the engine's trim); `activated` on message i → past fires at chat length i,
//   and message i counts as a scan; chat length = message_count, else the chat's length. The list is the admitted
//   set, taken as given (LS-63). A listed entry that was sticky at message i (in the engine's message unit, from the
//   fires before it) is a sticky reinjection (why 'sticky'), which starts no window: stickiness cannot renew itself
//   (LS-64). Sticky candidates are reported at pass 0 (§6.9 is silent; report).
// - costs: the engine counts the joined accepted text; `count` splits it back into the entries' texts and adds their
//   case costs (fixed, or ⌈code points ÷ 4⌉ after name substitution), joiners free; a text it cannot split is an
//   error, never a guess. The engine's strict `total < budget` check stays; a portable case in which it, or the
//   engine's walk order, changes which entries are admitted is unsupported (budgetWalkDiffers). Fixed costs must list every entry of
//   every bound book, else the case is invalid (FORMAT `cost`, since revision 3; was R4-2; D4-3). A merged
//   `context_fraction` budget is ⌊fraction × context.tokens⌋ with the product computed as an IEEE-754 double (Lore §6
//   step 8: 0.29 of 100 is 28); without `context` the case is unsupported, never silently unlimited (D4-11).
// - seed: the decimal u64 string's low 32 bits (the engine's seed is 32-bit, so roll values never match Lore §6.7).
// - placement: placeLoreRefs/placeLore; `at_depth` is always placed (FORMAT `placed`, L2-15); `placed.outlets`
//   (absent = all) decides which `named` outlets are sent, an unsent one stops its entries at placement
//   (unbound_outlet) and, portable, is reported once with `lore.unbound_anchor` {slot: "named:<outlet>", fallback:
//   null}; `author_note: false` drops the Author's Note slots: their entries stop at placement with `unbound_slot`
//   (placement status unbound, requested: their slot), no diagnostic, never a fallback (Lore §5, FORMAT
//   `author_note`; P63-3/-4/-6), and only `author_note` decides them (`placed.slots` names ordinary slots), in every
//   profile, Keyword included (Lore §4.2 since revision 4, L3-18; R5-10, which let them fall back under Keyword, is
//   superseded). Portable (L2-40, C3-1): an unplaced ordinary slot, and under Keyword any slot Keyword lacks (the
//   Author's Note slots only while `author_note` is true), falls back to after_character, else before_character, else
//   its entries are dropped (loreFallbackSlot, shared with the preset assembly); fallen entries are appended after the
//   target's own, slots in LORE_SLOT_ORDER, delivered with placement {requested: own slot, status: remapped}; one
//   `lore.unbound_anchor` {slot, fallback} per such slot with admitted entries, empty ones included (§5.1 since
//   revision 4; was R5-8). Decisions come from explain's
//   mapVerdict (Trace 0.2), refs as "binding/entry"; a matched regex trigger is listed by its pattern as written
//   (§6.9). Portable decisions are then read as Lore 0.1 revision 6 says (portableDecision: `window`, manual entries as
//   `manual_not_requested` (L2-33), exclude_recursion / recursion_limit / secondary_logic relabels (L2-19, §6 step 7,
//   R5-13, text since Lore 0.1 revision 5), the pass in which the entry became a candidate and the keys it matched then (T3-7)); portable `passes`
//   follows the step 7 rule (portablePasses, L2-18). Both use the engine's explain-only `candidate` (D-290
//   exception, rev5). Native cases keep the engine's
//   count and passes. Diagnostics: portable, check.ts's plus the adapter's; native, regex keys that did not compile
//   (lore.invalid / regex_pattern, level error); every diagnostic carries `level` (D4-2). `cost` is on every
//   decision that reached admission (explain's mapping; Trace 0.2 rev 3 §2, L2-36).
// Represented with the engine's own behaviour (the difference then shows in the comparison): a book `joiner` is
// ignored (the engine joins with "\n"); the engine judges window (`delay`) and cooldown before matching, so an entry
// whose keys never match, or that fails `secondary`, is reported at eligibility where §6.9 reports it at match (a
// known difference, report); a group loser that the engine draws again in a later loop (its group had no admitted
// winner yet) and that loses again keeps its first pass (T3-7), but the second draw happened (known difference); a
// weighted group draw follows the engine's rule and stream, not §6.7, and so does a draw whose survivors all weigh 0
// (U4, after L3-11 a group can reach one: an invalid member had a weight, or the group is in a namespace, or the
// weighted members did not match): §6.7 gives it to the first survivor in (binding rank, id) order, the engine to the
// first in its gather order (kind, `order` descending, source, position; sticky first), and it still consumes a value
// of its own stream, which is the Annex A row "Zero total weight in a group" (Lore 0.1 revision 5; L4-10: §6.7 draws
// nothing, and a case's `"u": null` at that `lgroup` address compares clean, as the adapter reports no group roll), so
// the outcome differs only when those orders differ, and it shows in the comparison like any other group draw (KNOWN at
// reconcile).
// Not representable because the engine's outcome differs, not only its report (→ unsupported, portable only;
// portableUnsupported, budgetWalkDiffers): a budget walk that admits another set than §6 step 8 replayed over the
// engine's activated set (the engine walks by `order` descending, sticky first, loop by loop, with a strict
// `total < budget` check; §6 step 8 walks once across passes by `order` ascending, "at most what is left"); a budget walk the engine stops at the first overflow (`budget_overflowed`; portable skips
// and continues, Trace §1); an entry removed at steps 4–6 that the engine judges again and lets pass in a later
// loop (a secondary failure or group loser activated, or stopped at chance or the budget; §6 step 7: not
// reconsidered); and any budget cut (the overflowing entry itself or one skipped after it) in a non-Keyword run
// while the step 7 rule could have run another pass: the engine ends recursion at its first overflow and feeds only
// admitted entries, where Lore runs the budget once after the last pass and its lore buffer holds every activated
// entry, admitted or not (§6 step 8; §7 "Recursion and budget"). This replaces reading R5-3 (dropped), which capped
// the portable `passes` at the engine's count, and completes C-1 (D-314), whose check saw only the entries skipped
// after the overflow, not the overflowing entry itself.
// Not representable (→ unsupported): tag triggers and emits, prefix keys, mixed key flags in one entry, a group
// whose effective select is order/score, window.max_messages, non-empty greetings, retrieval and evidence, priority
// with a budget, scan sources other than chat (and lore), mixed include_names, max_recursion other than
// 0/3/"unlimited", per-book budgets, budget.max_entries, slots the engine lacks, duplicate entry ids (native cases;
// portable ones are invalid first), two persona or character books, timers with a message_count other than the chat
// length, two entries with the same text and different costs (the engine's count sees texts, not entries). Under
// Extended, a condition the engine lacks makes the case unsupported (Lore §4.2 suppression is the Keyword answer).
//
// Comparison (compareLoreCase) follows the preset comparator: only listed members compare; by_slot / texts per key
// (absent = [] / ""); decisions and rolls by `entry` / `address` (a ref naming several entries compares each of
// them); diagnostics as a multiset with no extra allowed; `null` in an expected item = must not be produced;
// `reading`, `requires` and the top-level `readings` are never compared, and a decision field gated by a `requires`
// capability the run does not claim is left out: native cases use the producer's TRACE_CAPABILITIES, portable cases
// PORTABLE_CAPABILITIES (Trace 0.2 rev 4 §1: PORTABLE_REQUIRED are always claimed under `portable`).
// Difference paths are JSON pointers into the case (/expect/...).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { mapVerdict, truncRoll } from '../../explain/map.ts';
import { TRACE_CAPABILITIES } from '../../explain/producer.ts';
import type { TraceAnchor, TraceAnchorName, TraceDecision, TraceRef } from '../../explain/types.ts';
import type { ChatRole, LoreBook, LoreEntry, LorePosition } from '../../formats/native.ts';
import { CARD_BOOK_KEY, DEFAULT_LORE_ORDER, MAX_RECURSION, PERSONA_BOOK_KEY, entryKey, runLore, type LoreSource, type LoreVerdict } from '../../lore/engine.ts';
import { placeLore, placeLoreRefs, type LoreRef } from '../../lore/place.ts';
import { isSticky, timerState, type PastFire } from '../../lore/timers.ts';
import { translatePattern } from '../preset/logic/functions.ts';
import { AUTHOR_NOTE_SLOTS, LORE_APPEND_SLOTS, LORE_SLOT_ORDER, loreFallbackSlot } from '../preset/types.ts';
import { checkLoreBooks, groupKey, type LoreCheckResult } from './check.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export type LoreCaseMessage = { id: string; name: string; role: ChatRole; text: string; activated?: string[] };
export type LoreCaseBook = { binding: string; kind: 'chat' | 'persona' | 'character' | 'global'; rank: number; book: { path?: string; inline?: unknown } };
export type LoreCaseExpect = {
  by_slot?: Record<string, string[]>;
  texts?: Record<string, string>;
  decisions?: Obj[];
  rolls?: Obj[];
  passes?: number;
  budget_used?: number;
  diagnostics?: Obj[];
};
export type LoreCaseDocument = {
  format: 'mors.lore.case';
  version: string;
  id: string;
  description?: string;
  policy?: string;
  profile?: string;
  books: LoreCaseBook[];
  chat: LoreCaseMessage[];
  greeting?: number;
  message_count?: number;
  sources?: Obj;
  evidence?: unknown[];
  seed?: string;
  cost?: { kind: 'fixed'; costs: Record<string, number> } | { kind: 'codepoints/4' };
  budget?: { tokens?: number; context_fraction?: number; max_entries?: number };
  context?: { tokens: number };
  placed?: { slots?: string[]; outlets?: string[] };
  author_note?: boolean;
  names?: { char: string; user: string };
  expect?: LoreCaseExpect;
  readings?: Record<string, string>;
};

/** rp-core's result in the expectation shape (every member filled). */
export type LoreActual = {
  by_slot: Record<string, string[]>;
  texts: Record<string, string>;
  decisions: Obj[];
  rolls: { address: string[]; u: number }[];
  passes: number;
  budget_used: number;
  diagnostics: Obj[];
};
export type LoreCaseRun =
  | { status: 'ran'; actual: LoreActual }
  | { status: 'unsupported'; reasons: string[] }
  | { status: 'skipped'; reason: string }
  /** The case itself is invalid (FORMAT), e.g. fixed costs that leave out an entry of a bound book. */
  | { status: 'invalid'; reasons: string[] };
export type LoreCaseDifference = { path: string; message: string; expected?: unknown; actual?: unknown };

/**
 * The native policy whose snapshots this engine is meant to reproduce: exactly the SillyBunny build rp-core follows,
 * as the MORS editors named it (ca59428). Not a prefix: `native:sillytavern@<version>` is reserved for captures of
 * upstream SillyTavern, which may differ from the fork, so those are skipped until rp-core is checked against them.
 * `portable` cases run too (report only).
 */
export const NATIVE_POLICY = 'native:sillybunny@3021edcae';

/**
 * The Trace 0.2 values that are not optional under `portable` (Trace 0.2 rev 4 §1: "Under the `portable` policy,
 * `invalid`, `window`, `greeting`, `manual_not_requested` and `unsupported_condition` are not optional"; FORMAT
 * `requires`: a portable producer "is taken to claim" them). rp-core produces `invalid` (check.ts), `window` (the
 * engine's `delay` stop for `window.min_messages`), `manual_not_requested` (a manual entry the engine did not fire)
 * and `unsupported_condition` (Keyword suppression, Lore §4.2); `greeting` is claimed by the rule, and a case that
 * needs a non-empty `greetings` stays unsupported.
 */
export const PORTABLE_REQUIRED: readonly string[] = ['reason.invalid', 'reason.window', 'reason.greeting', 'reason.manual_not_requested', 'reason.unsupported_condition'];
/**
 * What a portable run claims: PORTABLE_REQUIRED plus the optional values rp-core really produces there (the regex
 * via comes from the engine, as for the native producer). Native cases are compared under TRACE_CAPABILITIES.
 */
export const PORTABLE_CAPABILITIES: readonly string[] = [...PORTABLE_REQUIRED, 'via.regex'];

/**
 * Decision precedence at eligibility (Lore §6.9 table order, step 3; was reading R5-5): the first that applies wins.
 * `invalid` (check.ts, before the engine) > `disabled` > `unsupported_condition` (suppressed, §4.2) >
 * `manual_not_requested`. Every synthesized eligibility stop in this file goes through eligibilityStop.
 */
export const ELIGIBILITY_PRECEDENCE = ['invalid', 'disabled', 'unsupported_condition', 'manual_not_requested'] as const;
type EligibilityStop = (typeof ELIGIBILITY_PRECEDENCE)[number];
const eligibilityStop = (facts: Partial<Record<EligibilityStop, boolean>>): EligibilityStop | undefined => ELIGIBILITY_PRECEDENCE.find((r) => facts[r] === true);

/** Lore §4.1: the slots a Keyword engine supports; §4.2 makes every other slot fall back (at_depth/named: suppressed). */
const KEYWORD_SLOTS: ReadonlySet<string> = new Set(['before_character', 'after_character']);
/** Lore §4.2 feature names in the order of §6.8's `lore.unsupported` row. */
const FEATURE_ORDER = ['secondary', 'window', 'greetings', 'probability', 'group', 'timing', 'regex', 'tag', 'slot'] as const;
/** The engine outlet a slot without an ST position falls back through (never a real outlet name: U+0001). */
const SLOT_OUTLET = '\u0001slot:';

// ---------------------------------------------------------------------------------------------------- reading

export function readLoreCase(file: string): { doc?: LoreCaseDocument; errors: string[] } {
  let doc: unknown;
  try {
    doc = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    return { errors: [`cannot read the case: ${(e as Error).message}`] };
  }
  const errors: string[] = [];
  if (!isObj(doc) || doc.format !== 'mors.lore.case' || doc.version !== '0.1') errors.push('not a mors.lore.case 0.1 document');
  else {
    if (typeof doc.id !== 'string') errors.push('/id must be a string');
    if (!Array.isArray(doc.books) || !doc.books.every((b) => isObj(b) && typeof b.binding === 'string' && isObj(b.book))) errors.push('/books must be a list of bindings');
    else
      doc.books.forEach((b, i) => {
        const book = (b as Obj).book as Obj;
        if (typeof book.path !== 'string' && !isObj(book.inline)) errors.push(`/books/${i}/book needs a "path" (string) or an "inline" book`);
      });
    if (!Array.isArray(doc.chat) || !doc.chat.every((m) => isObj(m) && typeof m.text === 'string')) errors.push('/chat must be a list of messages');
  }
  return errors.length ? { errors } : { doc: doc as LoreCaseDocument, errors };
}

/** Every `*.case.json` under the given files and directories, sorted per directory. */
export const findLoreCaseFiles = (p: string): string[] =>
  statSync(p).isDirectory() ? readdirSync(p).sort().flatMap((n) => findLoreCaseFiles(join(p, n))) : p.endsWith('.case.json') ? [p] : [];

function loadBook(b: LoreCaseBook, baseDir: string): Obj {
  const raw = b.book.inline ?? JSON.parse(readFileSync(resolve(baseDir, b.book.path!), 'utf8'));
  if (!isObj(raw) || raw.format !== 'mors.lore' || !Array.isArray(raw.entries)) throw new Error(`binding ${b.binding}: not a mors.lore book`);
  return raw;
}

// ---------------------------------------------------------------------------------------------------- mapping

const SLOTS: Record<string, LorePosition> = {
  before_character: 'before',
  after_character: 'after',
  before_examples: 'examples_before',
  after_examples: 'examples_after',
  author_note_top: 'note_before',
  author_note_bottom: 'note_after',
  prompt_top: 'top',
  prompt_bottom: 'bottom',
};
const GROUP_SEP = '\u0001';
const KIND_ORDER = ['persona', 'character'];

type Mapped = {
  sources: LoreSource[];
  bindingOf: Map<string, string>;
  keyOf: Map<string, string>;
  /** Engine entry key (entryKey) → the mapped entry. */
  entryOf: Map<string, LoreEntry>;
  /** Engine regex key ('/pattern/flags') → the pattern as written. */
  patternOf: Map<string, string>;
  reasons: string[];
  includeNames: boolean;
  /** Engine entry key → the entry's MORS slot as written (`at_depth` and `named` included). */
  slotOf: Map<string, string>;
  /** Engine entry key → what Lore §6 step 7 asks about the entry (portable `passes`, L2-18; L2-19; L2-33). */
  factOf: Map<string, EntryFacts>;
  /** Entries Lore §4.2 suppresses (profile keyword), left out of the engine input, with their decision. */
  suppressed: { ref: string; features: string[]; reason: 'disabled' | 'unsupported_condition' }[];
};

/** The raw entry's facts for the step 7 rule and the relabels, from the MORS entry (not the engine's mapping). */
type EntryFacts = {
  manual: boolean;
  /** `triggered`, with a keyword or regex trigger and `triggerable_by_lore` not false: could be woken by text. */
  wakeable: boolean;
  /** `recursion.triggerable_by_lore` is false. */
  lockedOut: boolean;
  /** `recursion.can_trigger` is not false: once activated, its content joins the lore buffer (§6 step 7). */
  canTrigger: boolean;
  /**
   * R6-12: an enabled `triggered` entry with an anchored regex trigger (`^` / `$`) in a non-Keyword run, so the lore
   * buffer may be matched by it (a lore-buffer match decides `exclude_recursion` / `recursion_limit` too, so
   * `triggerable_by_lore` and `max_recursion` do not take it out).
   */
  anchoredLore: boolean;
  /** Effective max_recursion (entry, book, 3); "unlimited" capped at the engine's MAX_RECURSION (G-5). */
  maxRec: number;
};

/** A binding with its book as the engine should see it (unbound books and invalid entries already left out). */
type BoundBook = { b: LoreCaseBook; book: Obj };

/** Lore §4.2 features an entry uses that a Keyword engine does not implement (probability, group, timing, regex, tag, slot). */
function keywordFeatures(e: Obj): string[] {
  const a = isObj(e.activation) ? e.activation : {};
  const triggers = Array.isArray(a.triggers) ? (a.triggers as unknown[]).filter(isObj) : [];
  const t = isObj(a.timing) ? a.timing : {};
  const slot = isObj(e.placement) ? e.placement.slot : undefined;
  const uses: Record<string, boolean> = {
    probability: typeof a.probability === 'number' && a.probability < 1,
    group: a.group !== undefined,
    timing: (typeof t.sticky === 'number' && t.sticky > 0) || (typeof t.cooldown === 'number' && t.cooldown > 0),
    regex: triggers.some((x) => x.type === 'regex'),
    tag: triggers.some((x) => x.type === 'tag'),
    slot: slot === 'at_depth' || slot === 'named',
  };
  return FEATURE_ORDER.filter((f) => uses[f] === true);
}

function mapBooks(doc: LoreCaseDocument, bound: BoundBook[], checked: LoreCheckResult | undefined, fallsBack: (slot: string) => boolean): Mapped {
  const why = new Map<string, string[]>();
  const no = (feature: string, ref: string): void => void (why.get(feature) ?? why.set(feature, []).get(feature)!).push(ref);
  const bindingOf = new Map<string, string>();
  const keyOf = new Map<string, string>();
  const entryOf = new Map<string, LoreEntry>();
  const patternOf = new Map<string, string>();
  const slotOf = new Map<string, string>();
  const factOf = new Map<string, EntryFacts>();
  const suppressed: Mapped['suppressed'] = [];
  const names = new Set<boolean>();
  const order = bound.map(({ b, book }, i) => ({ b, book, i }));
  for (const kind of KIND_ORDER) if (order.filter((o) => o.b.kind === kind).length > 1) no(`two ${kind} books (the engine has one '@${kind === 'character' ? 'card' : kind}')`, kind);
  order.sort((x, y) => KIND_ORDER.indexOf(y.b.kind) - KIND_ORDER.indexOf(x.b.kind) || x.b.rank - y.b.rank || x.i - y.i);
  const sources = order.map(({ b, book }) => {
    const key = b.kind === 'persona' ? PERSONA_BOOK_KEY : b.kind === 'character' ? CARD_BOOK_KEY : b.binding;
    const bookKey = key;
    bindingOf.set(key, b.binding);
    keyOf.set(b.binding, key);
    const meta = isObj(book.book) ? book.book : {};
    const scan = isObj(book.scan) ? book.scan : {};
    if (scan.budget !== undefined) no('per-book budget (Lore §6 step 8)', b.binding);
    const recursion = (v: unknown, ref: string): boolean => {
      if (v === undefined || v === 3 || v === 'unlimited') return true;
      if (v !== 0) no('max_recursion other than 0, 3 or "unlimited"', ref);
      return false;
    };
    // Keyword has no step 7 (§4.1: section 6 without the Extended steps), whatever the book's max_recursion says.
    const keyword = doc.profile === 'keyword';
    const bookRecursive = keyword ? false : recursion(scan.max_recursion, b.binding);
    // Portable (L2-19, approved mapping): every Extended book takes part in recursion, so a max_recursion 0 book still
    // feeds the lore buffer (feeding depends only on `can_trigger`, step 7); an entry whose effective max_recursion
    // is 0 is kept from being woken by the engine's excludeRecursion, and its stop is relabelled `recursion_limit`
    // below. Native snapshots keep the engine's reading (max_recursion 0 = a non-recursive book).
    const recursive = keyword ? false : checked ? bookRecursive || scan.max_recursion === 0 : bookRecursive;
    const namespace = typeof meta.namespace === 'string' ? meta.namespace : undefined;
    const scope = namespace !== undefined ? `ns:${namespace}` : `b:${b.binding}`;
    const seen = new Set<string>();
    const entries = (book.entries as Obj[]).flatMap((e): LoreEntry[] => {
      const id = String(e.id);
      const ref = `${b.binding}/${id}`;
      if (seen.has(id)) no('duplicate entry ids (Lore §3.1)', ref);
      seen.add(id);
      // Lore §4.2 (C3-1), profile keyword, portable only: an entry that uses a condition Keyword lacks is suppressed:
      // it leaves the engine input and stops at eligibility (precedence §6.9: a disabled one stays `disabled`).
      if (checked && keyword) {
        const features = keywordFeatures(e);
        if (features.length) {
          suppressed.push({ ref, features, reason: eligibilityStop({ disabled: e.enabled === false, unsupported_condition: true }) as 'disabled' | 'unsupported_condition' });
          return [];
        }
      }
      const a = isObj(e.activation) ? e.activation : {};
      const es = isObj(a.scan) ? a.scan : {};
      const out: LoreEntry = { id, content: String(e.content ?? ''), keys: [], position: 'after' };
      if (typeof e.title === 'string') out.title = e.title;
      if (e.enabled === false) out.enabled = false;
      if (a.mode === 'always') out.constant = true;
      // Keys: the engine's case/whole-word flags are per entry, so every key of the entry must agree.
      const flags = new Set<string>();
      const key = (k: unknown): string => {
        const p = isObj(k) ? k : { text: k };
        if (p.prefix === true) no('prefix keys (Lore §6.1)', ref);
        flags.add(`${p.case_sensitive === true}|${String(p.whole_words ?? '')}`);
        return String(p.text);
      };
      for (const t of Array.isArray(a.triggers) ? (a.triggers as Obj[]) : []) {
        if (t.type === 'keyword') out.keys.push(...(t.keys as unknown[]).map(key));
        // Escape every unescaped '/' for the '/pattern/flags' form; an escape pair (`\\x`) is copied as it is, so
        // `://` and a literal backslash before a slash both survive.
        else if (t.type === 'regex') {
          const pattern = String(t.pattern);
          let source = pattern;
          let flags = String(t.flags ?? '');
          if (checked) {
            // Portable: the trigger means what it means in ECMAScript with `u` (Lore §6.2), so the engine gets the
            // RE2 translation `matches()` uses (`\s`, `.`, `\u{…}`, `[^]` …), with `s` folded into it; `^` / `$`
            // under `m` have no exact RE2 form and make the case unsupported. Native cases keep the engine's reading.
            const tr = translatePattern(pattern, { dotAll: flags.includes('s'), multiline: flags.includes('m') });
            if (!tr.ok) no(`a regex trigger with no exact RE2 form (${tr.detail})`, ref);
            else source = tr.re2;
            flags = flags.replace(/[su]/g, '');
          }
          const k = `/${source.replace(/\\.|\//g, (m) => (m === '/' ? '\\/' : m))}/${flags}`;
          patternOf.set(k, pattern);
          out.keys.push(k);
        } else no('tag triggers', ref);
      }
      if (isObj(a.secondary)) {
        out.secondary = (a.secondary.keys as unknown[]).map(key);
        out.logic = a.secondary.logic as LoreEntry['logic'];
      }
      if (a.mode === 'manual') out.keys = []; // no explicit request in a 0.1 case: never a candidate
      if (flags.size > 1) no('keys with different case/whole-word flags in one entry', ref);
      const [cs, ww] = [...flags][0]?.split('|') ?? [];
      if (cs === 'true') out.caseSensitive = true;
      const wholeWords = ww ? ww === 'true' : ((es.whole_words ?? scan.whole_words) as boolean | undefined);
      if (wholeWords !== undefined) out.wholeWords = wholeWords;
      const depth = es.depth ?? scan.depth;
      if (depth !== undefined) out.scanDepth = depth === 'all' ? Infinity : Number(depth);
      // R6-12 (adapter limit): the engine joins the chat newest first (Lore §6 step 1: oldest first), so an anchored
      // regex trigger sees another start or end of the buffer once it holds more than one chat message. Only an
      // enabled `triggered` entry evaluates its triggers (a disabled or manual one never does). The lore buffer has
      // the same problem (see `anchoredLore` below and portableUnsupported).
      const anchored =
        checked !== undefined &&
        e.enabled !== false &&
        a.mode === 'triggered' &&
        (Array.isArray(a.triggers) ? (a.triggers as unknown[]) : []).some((t) => isObj(t) && t.type === 'regex' && typeof t.pattern === 'string' && hasAnchor(t.pattern));
      if (anchored) {
        const inScan = depth === 'all' ? doc.chat.length : Math.min(depth === undefined ? 2 : Number(depth), doc.chat.length);
        if (inScan > 1) no('a regex trigger with `^` or `$` over more than one chat message (the engine joins the chat newest first)', ref);
      }
      names.add((es.include_names ?? scan.include_names ?? true) !== false);
      const srcs = (es.sources ?? scan.sources ?? ['chat']) as string[];
      if (!srcs.includes('chat')) no('scan sources that leave out chat (the engine always scans the chat)', ref);
      if (srcs.some((s) => s !== 'chat' && s !== 'lore')) no('scan sources other than chat and lore', ref);
      const effMax = es.max_recursion ?? scan.max_recursion;
      if (checked && !keyword) {
        // Portable: 0, 3 and "unlimited" per entry are all representable (see `recursive`).
        if (es.max_recursion !== undefined) recursion(es.max_recursion, ref);
        if (effMax === 0) out.excludeRecursion = true;
      } else if (!keyword && es.max_recursion !== undefined && recursion(es.max_recursion, ref) !== recursive) no('per-entry max_recursion', ref);
      if (typeof a.probability === 'number') out.probability = Math.round(a.probability * 1e6) / 1e4; // 0.29 → 29, not 28.999…
      if (isObj(a.group)) {
        // LS-8: the group's effective select (its first valid member's, §6 step 6) decides, when the checker ran; a
        // native case keeps the entry's own select.
        for (const n of a.group.names as string[]) {
          const select = checked?.groups.get(groupKey(namespace, b.binding, n))?.select ?? String(a.group.select ?? 'weight');
          if (select !== 'weight') no(`group select "${select}"`, ref);
        }
        // L4-11 (Lore §6.6, §6.7, §6.9 since revision 5): portable group names and namespaces compare by code points
        // after NFC, so the engine gets the NFC key (groupKey, the checker's), once per entry however many spellings
        // it lists; the reported `group.name` is then the NFC name. The engine trims every group string
        // (src/lore/engine.ts makeItem); R7-9 (adapter limit): a key the trim would change (a name ending in
        // whitespace: the key starts with its scope, so only its end can move) would merge with another group, which
        // §6.6 keeps apart, so the case is unsupported. Native snapshots keep the engine's raw, trimmed names.
        const keys = (a.group.names as string[]).map((n) => (checked ? groupKey(namespace, b.binding, n) : `${scope}${GROUP_SEP}${n}`));
        if (checked && keys.some((k) => k !== k.trim())) no('a group name that ends in whitespace (the engine trims group names)', ref);
        out.groups = [...new Set(keys)];
        if (typeof a.group.weight === 'number') out.groupWeight = a.group.weight;
      }
      // Keyword does not follow `emits` (§4.2, second exception: no diagnostic).
      if (!keyword && Array.isArray(a.emits) && a.emits.length) no('emits (tag chaining)', ref);
      if (isObj(a.recursion)) {
        if (a.recursion.can_trigger === false) out.preventRecursion = true;
        if (a.recursion.triggerable_by_lore === false) out.excludeRecursion = true;
      }
      if (isObj(a.window)) {
        if (a.window.max_messages !== undefined) no('window.max_messages', ref);
        if (typeof a.window.min_messages === 'number') out.delay = a.window.min_messages;
      }
      if (isObj(a.timing)) {
        if (typeof a.timing.sticky === 'number') out.sticky = a.timing.sticky;
        if (typeof a.timing.cooldown === 'number') out.cooldown = a.timing.cooldown;
        // LS-50: zero sticky / cooldown is the default, not a use of timers.
        const timed = (out.sticky ?? 0) > 0 || (out.cooldown ?? 0) > 0;
        if (timed && doc.message_count !== undefined && doc.message_count !== doc.chat.length) no('timers with a message_count other than the chat length', ref);
      }
      // LS-50: an empty `greetings` list is the same as none (Lore §4.2).
      if (Array.isArray(a.greetings) && a.greetings.length > 0) no('greetings', ref);
      if (a.retrieval === true) no('retrieval', ref);
      if (a.budget_exempt === true) out.ignoreBudget = true;
      if (typeof e.priority === 'number' && e.priority !== 0 && (doc.budget?.tokens !== undefined || doc.budget?.context_fraction !== undefined)) no('priority with a budget', ref);
      if (typeof e.order === 'number') out.order = e.order;
      const pl = isObj(e.placement) ? e.placement : { slot: 'after_character' };
      const slot = String(pl.slot);
      if (slot === 'at_depth') out.position = { depth: Number(pl.depth), role: (pl.role as ChatRole | undefined) ?? 'system' };
      else if (slot === 'named') out.position = { outlet: String(pl.name) };
      else if (SLOTS[slot]) out.position = SLOTS[slot];
      // A slot with no ST position that falls back anyway (§5.1, §4.2) only needs a bucket of its own: an outlet
      // no preset can name, which the adapter moves to the fallback slot.
      else if (fallsBack(slot)) out.position = { outlet: `${SLOT_OUTLET}${slot}` };
      else no(`slot ${slot} (no ST-mode position)`, ref);
      const k = entryKey(bookKey, id);
      entryOf.set(k, out);
      slotOf.set(k, slot);
      const rec = isObj(a.recursion) ? a.recursion : {};
      const routes = Array.isArray(a.triggers) && (a.triggers as unknown[]).some((t) => isObj(t) && (t.type === 'keyword' || t.type === 'regex'));
      factOf.set(k, {
        manual: a.mode === 'manual',
        wakeable: a.mode === 'triggered' && routes && rec.triggerable_by_lore !== false,
        lockedOut: rec.triggerable_by_lore === false,
        canTrigger: rec.can_trigger !== false,
        anchoredLore: anchored && !keyword,
        maxRec: effMax === undefined ? 3 : effMax === 'unlimited' ? MAX_RECURSION : Number(effMax),
      });
      return [out];
    });
    const lb: LoreBook = { name: String(meta.name ?? b.binding), recursive, entries };
    return { key, book: lb };
  });
  if (doc.evidence?.length) no('retrieval evidence (Lore §6.3)', 'evidence');
  if (doc.budget?.context_fraction !== undefined) {
    if (doc.budget.tokens !== undefined) no('a merged budget with both tokens and context_fraction', 'budget');
    else if (doc.context?.tokens === undefined) no('a context_fraction budget without the context size (FORMAT `context`)', 'budget');
  }
  if (doc.budget?.max_entries !== undefined) no('budget.max_entries', 'budget');
  if (names.size > 1) no('include_names differs between entries', 'scan');
  const reasons = [...why].map(([f, refs]) => `${f}: ${[...new Set(refs)].join(', ')}`);
  return { sources, bindingOf, keyOf, entryOf, patternOf, reasons, includeNames: !names.has(false), slotOf, factOf, suppressed };
}

/**
 * R6-12: whether a regex pattern holds an anchor, an unescaped `^` or `$` outside a character class (ECMAScript with
 * `u`: an escape is a backslash and the next character; `]` right after `[` or `[^` closes the class).
 */
export function hasAnchor(pattern: string): boolean {
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\') i++;
    else if (inClass) inClass = c !== ']';
    else if (c === '[') {
      inClass = true;
      if (pattern[i + 1] === '^') i++;
    } else if (c === '^' || c === '$') return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------- portable passes

/**
 * Trace `passes` under `portable` (L2-18; Lore 0.1 rev 3 §6 step 7): "After a pass that activated at least one entry,
 * another pass runs if some entry could be woken in it: a `triggered` entry that has not been a candidate, is
 * enabled, valid and not suppressed, has a `tag` trigger, or a keyword or regex trigger while its
 * `recursion.triggerable_by_lore` is true, and whose effective `max_recursion` allows the pass." Computed from the
 * engine's verdicts (invalid and suppressed entries are not in the engine input; tag triggers make a case
 * unsupported). "Activated" = passed steps 3–6: fired or cut at the budget in that pass. "Has not been a candidate
 * before pass q": no candidate loop below q (the engine's explain-only `candidate`, D-290 exception rev5). Reading R5-4: an
 * entry the engine stopped at delay/cooldown counts as a candidate only when its route matched in pass 0 (the
 * engine's probe); whether it would have become one through the lore buffer in a later pass, rp-core cannot see.
 * Guard: every activated entry's pass stays below `passes` (the engine re-judges group losers and secondary
 * failures, which the rule does not). A run in which the engine cut an entry at the budget while another pass could
 * have run is unsupported before this count is used (portableUnsupported; R5-3, the cap at the engine's count, is
 * dropped). Profile keyword runs only pass 0.
 */
function portablePasses(verdicts: readonly LoreVerdict[], factOf: ReadonlyMap<string, EntryFacts>, keyword: boolean): number {
  if (keyword) return 1;
  const activated = verdicts.filter((v) => v.fired || v.why === 'budget-cut');
  let p = 0;
  for (;;) {
    if (!activated.some((v) => v.loop === p)) break;
    const q = p + 1;
    if (!wakeableIn(verdicts, factOf, q)) break;
    p = q;
  }
  return Math.max(p + 1, ...activated.map((v) => v.loop + 1));
}

/** Lore §6 step 7: whether some entry could be woken in pass q (the clause portablePasses quotes; reading R5-4). */
function wakeableIn(verdicts: readonly LoreVerdict[], factOf: ReadonlyMap<string, EntryFacts>, q: number): boolean {
  return verdicts.some((v) => {
    const f = factOf.get(entryKey(v.book, v.id));
    return f !== undefined && f.wakeable && v.why !== 'disabled' && q <= f.maxRec && !(v.candidate !== undefined && v.candidate.loop < q);
  });
}

/**
 * The portable reading of one engine decision (case shape), after explain's mapping. `firstKeys` turns the keys the
 * entry matched at its first candidacy into `matched_keys` (primary keys as written, each once; Trace §2).
 * - `delay` → `window` without `delay_left` (Trace §1, Lore §6.9: both bounds of `window` are `window`);
 * - L2-33: a valid, enabled `manual` entry the engine did not activate → eligibility / `manual_not_requested` (no
 *   pass, no matched_keys; precedence §6.9 (was R5-5): `disabled` stays; a sticky manual entry the engine activated keeps its
 *   activation, §6 step 3);
 * - §6 step 7 ("an entry removed at steps 4–6 is not reconsidered") with the engine's `candidate`: an entry whose
 *   first candidacy was a secondary failure stays `secondary_logic` at that pass with the keys it matched then,
 *   whatever the engine said about it later at match: a second look with the lore buffer (`exclude_recursion`, L2-19,
 *   or `secondary_logic` again with more keys) or the recursion-limit probe after its last loop (`recursion_limit`).
 *   A later verdict past matching (fired, chance, budget) makes the case unsupported first (runLoreCase);
 * - L2-19: an `exclude_recursion` of an entry whose effective max_recursion is 0 and that is triggerable by lore is
 *   `recursion_limit` at the pass that would have run (the approved max_recursion 0 mapping), even when the portable
 *   rule runs no such pass (was reading R5-13; text since Lore 0.1 revision 5: §6.9 `pass` is "the pass in which a
 *   route would make it a candidate (step 7), whether or not that pass runs", and §6 step 7 `recursion_limit` the same,
 *   so `pass` may equal `passes`); an `exclude_recursion` in a pass that did not run (pass ≥ the portable
 *   `passes`) is `no_key_match`, pass 0, matched_keys [] (§6.9 last paragraph);
 * - T3-7: a stop after the entry became a candidate (selection, admission) reports the pass in which it became one and
 *   the keys it matched then (Trace §2, portable), not the engine's last re-judgement.
 */
function portableDecision(out: Obj, v: LoreVerdict, f: EntryFacts | undefined, passes: number, firstKeys: (matched: readonly string[]) => string[]): Obj {
  if (out.reason === 'delay') {
    out.reason = 'window';
    const { delay_left: _, ...rest } = (out.timers ?? {}) as Obj;
    if (Object.keys(rest).length) out.timers = rest;
    else delete out.timers;
  }
  const head = { entry: out.entry, result: 'stopped' };
  if (f?.manual && !v.fired && !['disabled', 'group-lost', 'chance', 'budget-cut'].includes(v.why)) {
    return { ...head, stage: 'eligibility', reason: eligibilityStop({ manual_not_requested: true }) };
  }
  const c = v.candidate;
  if (c !== undefined && c.why === 'secondary-logic' && out.stage === 'match') {
    return { ...head, stage: 'match', reason: 'secondary_logic', pass: c.loop, matched_keys: firstKeys(c.matched) };
  }
  if (v.why === 'exclude-recursion') {
    if (f !== undefined && !f.lockedOut && f.maxRec === 0) return { ...out, reason: 'recursion_limit' };
    if (v.loop >= passes) return { ...head, stage: 'match', reason: 'no_key_match', pass: 0, matched_keys: [] };
    return out;
  }
  if (c !== undefined && (out.stage === 'selection' || out.stage === 'admission')) {
    out.pass = c.loop;
    if (out.matched_keys !== undefined) out.matched_keys = firstKeys(c.matched);
  }
  return out;
}

/**
 * Engine behaviour that changes a portable outcome, not only its report (→ the case is unsupported, never relabelled):
 * - the engine stops the budget walk at the first overflow (`budget_overflowed`), where the portable policy "skips an
 *   entry that does not fit and continues" (Trace 0.2 rev 4 §1), so a later entry that would fit is not admitted;
 * - the engine judges again an entry that was already removed at steps 4–6 (a secondary failure, a group loser) and
 *   lets it pass in a later loop (activated, or stopped at chance or the budget), where §6 step 7 says such an entry
 *   "is not reconsidered" (a group loser losing again keeps its first pass, T3-7);
 * - the engine ends recursion at its first overflow (any `budget-cut`: the overflowing entry, or one skipped after
 *   it) and feeds only admitted entries to the next loop, where Lore runs the budget once after the last pass and the
 *   lore buffer holds every activated entry, admitted or not (§6 step 8, §7 "Recursion and budget"). So a non-Keyword
 *   run with a cut in loop L is unsupported when some entry could still be woken in pass L + 1 (wakeableIn, the step
 *   7 rule): who wakes, and so the outcome, may differ. Keyword runs only pass 0. This replaces reading R5-3 (the
 *   portable `passes` capped at the engine's count, which hid that difference; dropped) and completes C-1 / D-314,
 *   whose `overflowed` check alone missed the overflowing entry itself.
 */
function portableUnsupported(
  verdicts: readonly LoreVerdict[],
  ref: (v: LoreVerdict) => string,
  factOf: ReadonlyMap<string, EntryFacts>,
  keyword: boolean,
  enginePasses: number,
): string[] {
  const overflowed = verdicts.filter((v) => v.detail?.overflowed).map(ref);
  const cuts = verdicts.filter((v) => v.why === 'budget-cut');
  const lastCut = Math.max(-1, ...cuts.map((v) => v.loop));
  const stopped = !keyword && cuts.length > 0 && wakeableIn(verdicts, factOf, lastCut + 1) ? cuts.map(ref) : [];
  // R6-12, lore buffer: §6 step 7 joins it in (pass, binding rank, id) order, the engine in acceptance order (`order`
  // descending within a loop), so an anchored trigger can see another first or last entry once two or more activated
  // entries can feed the buffers it reads (those activated before its own pass, or before any pass when it never
  // activated) and a pass p ≥ 1 runs (in either count).
  const feeders = verdicts.filter((v) => (v.fired || v.why === 'budget-cut') && factOf.get(entryKey(v.book, v.id))?.canTrigger === true);
  const laterPass = enginePasses > 1 || portablePasses(verdicts, factOf, keyword) > 1;
  const anchoredLore =
    !keyword && laterPass
      ? verdicts
          .filter((v) => {
            if (factOf.get(entryKey(v.book, v.id))?.anchoredLore !== true) return false;
            const until = v.fired || v.why === 'budget-cut' ? v.loop : Infinity;
            return feeders.filter((f) => f !== v && f.loop < until).length > 1;
          })
          .map(ref)
      : [];
  const again = verdicts
    .filter((v) => {
      const c = v.candidate;
      if (c === undefined || v.loop <= c.loop || (c.why !== 'secondary-logic' && c.why !== 'group-lost')) return false;
      if (['secondary-logic', 'no-key-match', 'exclude-recursion'].includes(v.why)) return false;
      return !(c.why === 'group-lost' && v.why === 'group-lost');
    })
    .map(ref);
  return [
    ...(overflowed.length ? [`the engine stops the budget walk after the first overflow, portable skips an entry that does not fit and continues (Trace §1): ${overflowed.join(', ')}`] : []),
    ...(again.length ? [`the engine judges again an entry already removed at steps 4–6, portable does not reconsider it (Lore §6 step 7): ${again.join(', ')}`] : []),
    ...(anchoredLore.length
      ? [`a regex trigger with \`^\` or \`$\` that may match the lore buffer while two or more entries feed it (the engine joins it in acceptance order, Lore §6 step 7 in (pass, binding rank, id) order): ${anchoredLore.join(', ')}`]
      : []),
    ...(stopped.length ? [`the engine stops recursion at the budget (its first overflow) and feeds only admitted entries, portable runs the budget once after the last pass while another pass could run (Lore §6 steps 7–8): ${stopped.join(', ')}`] : []),
  ];
}

/** Code point order (Lore §6.5 `id` ties), not UTF-16 unit order. */
function byCodePoints(x: string, y: string): number {
  const [a, b] = [[...x], [...y]];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const d = a[i]!.codePointAt(0)! - b[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return a.length - b.length;
}

/** What Lore §6 step 8 sorts and charges an activated entry by. */
type WalkFacts = { exempt: boolean; always: boolean; order: number; rank: number; id: string; cost: number };

/**
 * Lore §6 step 8 replayed over the engine's activated set (fired or cut at the budget; costs are fixed per entry in a
 * case): "Sort the selected set: `budget_exempt` first, then `mode == "always"`, then `priority` descending, then
 * `order` ascending, then binding rank, then `id`", one walk across all passes, skip-and-continue, exempt entries
 * charged without a check. `priority` is left out (priority with a budget makes a case unsupported). Returns the
 * verdicts whose admission differs from the engine's (empty when the sets agree or there is no merged limit). The
 * engine walks by `order` descending, sticky first, loop by loop (Annex A "Budget order"; §7 "Recursion and budget"),
 * which changes the outcome, not only the report, whenever the two walks admit different entries.
 */
function budgetWalkDiffers(verdicts: readonly LoreVerdict[], limit: number, factsOf: (v: LoreVerdict) => WalkFacts | undefined): LoreVerdict[] {
  if (!Number.isFinite(limit)) return [];
  const activated = verdicts.filter((v) => v.fired || v.why === 'budget-cut').map((v) => ({ v, f: factsOf(v) }));
  if (activated.some((a) => a.f === undefined)) return [];
  const cmp = (x: WalkFacts, y: WalkFacts): number =>
    Number(y.exempt) - Number(x.exempt) || Number(y.always) - Number(x.always) || x.order - y.order || x.rank - y.rank || byCodePoints(x.id, y.id);
  const sorted = [...activated].sort((a, b) => cmp(a.f!, b.f!));
  let left = limit;
  const admitted = new Set<LoreVerdict>();
  for (const { v, f } of sorted) {
    if (f!.exempt || f!.cost <= left) {
      admitted.add(v);
      left -= f!.cost;
    }
  }
  return activated.filter(({ v }) => admitted.has(v) !== v.fired).map(({ v }) => v);
}

// ---------------------------------------------------------------------------------------------------- running

const cp4 = (s: string): number => Math.ceil([...s].length / 4);

export function runLoreCase(doc: LoreCaseDocument, baseDir: string): LoreCaseRun {
  const policy = doc.policy ?? 'portable';
  if (policy !== 'portable' && policy !== NATIVE_POLICY) return { status: 'skipped', reason: `policy ${policy} is not implemented` };
  const raw = doc.books.map((b) => loadBook(b, baseDir));
  // Lore §3.1, §3.2, §6.8 before mapping, for portable cases only (native snapshots keep the native behaviour): an
  // unbound book leaves the run (its entries are not checked and get no decisions, §3.1); invalid entries leave the
  // engine input and are reported at eligibility with `invalid` (LS-47, Trace 0.2 rev 2 T1), except an entry without a
  // usable id, which has no ref and so no decision (§3.1; Trace §3).
  const checked = policy === 'portable' ? checkLoreBooks(doc.books.map((b, i) => ({ binding: b.binding, rank: b.rank, doc: raw[i] }))) : undefined;
  const bound: BoundBook[] = [];
  const boundRaw: { b: LoreCaseBook; book: Obj }[] = [];
  const invalidDecisions: Obj[] = [];
  doc.books.forEach((b, i) => {
    const book = raw[i]!;
    const c = checked?.books[i];
    if (c && !c.bound) return;
    boundRaw.push({ b, book });
    if (!c) {
      bound.push({ b, book });
      return;
    }
    for (const [j, f] of [...c.invalid].sort((x, y) => x[0] - y[0])) {
      if (c.refs[j] === undefined) continue;
      invalidDecisions.push({ entry: c.refs[j], result: 'stopped', stage: 'eligibility', reason: 'invalid', ...(f.regexErrors.length ? { regex_errors: [...f.regexErrors] } : {}) });
    }
    bound.push({ b, book: { ...book, entries: (book.entries as unknown[]).filter((_, j) => !c.invalid.has(j)) } });
  });
  // FORMAT `cost` (since revision 3; was R4-2, D4-3): fixed costs list every entry of every bound book, and "a case
  // that leaves one out is invalid".
  if (doc.cost?.kind === 'fixed') {
    const costs = isObj(doc.cost.costs) ? doc.cost.costs : {};
    const missing: string[] = [];
    for (const { b, book } of boundRaw) {
      for (const e of book.entries as unknown[]) {
        const id = isObj(e) && typeof e.id === 'string' && e.id !== '' ? e.id : undefined;
        if (id !== undefined && !Object.hasOwn(costs, `${b.binding}/${id}`) && !missing.includes(`${b.binding}/${id}`)) missing.push(`${b.binding}/${id}`);
      }
    }
    if (missing.length) return { status: 'invalid', reasons: [`fixed costs list no cost for ${missing.join(', ')} (FORMAT \`cost\`)`] };
  }
  // Placement facts (FORMAT `placed`, `author_note`). `at_depth` is always placed (FORMAT; Lore §5.1, L2-15).
  const keyword = doc.profile === 'keyword';
  const outletSent = (name: string): boolean => !doc.placed?.outlets || doc.placed.outlets.includes(name);
  const slotSent = (slot: string): boolean => slot === 'at_depth' || !doc.placed?.slots || doc.placed.slots.includes(slot);
  const isNoteSlot = (slot: string): boolean => (AUTHOR_NOTE_SLOTS as readonly string[]).includes(slot);
  const ordinary = (slot: string): boolean =>
    (LORE_SLOT_ORDER as readonly string[]).includes(slot) && !isNoteSlot(slot) && !(LORE_APPEND_SLOTS as readonly string[]).includes(slot);
  // Portable only (native snapshots keep the engine's ST behaviour: an unplaced slot is not sent): an ordinary slot
  // the case does not place falls back (Lore §5.1, L2-40), and under profile keyword so does every slot Keyword
  // does not support, the append slots included, and the Author's Note slots only while `author_note` is not false:
  // "While the host leaves its Author's Note out, the Author's Note slots' entries are dropped ... in every profile,
  // with no fallback and no diagnostic" (§4.2, L3-18; R5-10 superseded).
  const fallsBack = (slot: string): boolean =>
    checked !== undefined &&
    ((keyword && !KEYWORD_SLOTS.has(slot) && slot !== 'at_depth' && slot !== 'named' && !(isNoteSlot(slot) && doc.author_note === false)) || (ordinary(slot) && !slotSent(slot)));
  const fallbackTo = loreFallbackSlot(slotSent);
  const m = mapBooks(doc, bound, checked, fallsBack);
  if (m.reasons.length) return { status: 'unsupported', reasons: m.reasons };
  // Lore §6 step 8: a context_fraction budget is that fraction of the context size, "the product computed as an
  // IEEE-754 double, rounded down (so 0.29 of 100 is 28)" (D4-11; JS `*` is that product).
  const budget =
    doc.budget?.context_fraction !== undefined && doc.context?.tokens !== undefined ? Math.floor(doc.budget.context_fraction * doc.context.tokens) : (doc.budget?.tokens ?? Infinity);
  const label = (key: string): string => m.bindingOf.get(key) ?? key;
  const subst = (s: string): string => (doc.names ? s.replace(/\{\{char\}\}/gi, doc.names.char).replace(/\{\{user\}\}/gi, doc.names.user) : s);

  // Costs per text: the engine counts single texts and the joined accepted text (each entry + '\n').
  const fixed = doc.cost?.kind === 'fixed' ? doc.cost.costs : undefined;
  const costOf = (book: string, e: LoreEntry, text: string): number => fixed?.[`${label(book)}/${e.id}`] ?? cp4(text);
  // The engine's count sees texts, not entries: two entries whose texts match but whose costs differ can't be told
  // apart, so such a case is unsupported rather than costed wrongly.
  const textCost = new Map<string, number>();
  const clash = new Set<string>();
  const setCost = (text: string, cost: number, ref: string): void => {
    const had = textCost.get(text);
    if (had !== undefined && had !== cost) clash.add(ref);
    textCost.set(text, cost);
  };
  const expanded: string[] = [];
  for (const s of m.sources) for (const e of s.book.entries) {
    const cost = costOf(s.key, e, subst(e.content));
    setCost(e.content, cost, `${label(s.key)}/${e.id}`);
    setCost(subst(e.content), cost, `${label(s.key)}/${e.id}`);
  }
  if (clash.size) return { status: 'unsupported', reasons: [`two entries with the same text and different costs: ${[...clash].join(', ')}`] };
  const count = (s: string): number => {
    const own = textCost.get(s);
    if (own !== undefined) return own;
    let pos = 0;
    let sum = 0;
    for (const t of expanded) if (s.startsWith(`${t}\n`, pos)) [pos, sum] = [pos + t.length + 1, sum + (textCost.get(t) ?? 0)];
    // The engine joins accepted texts in expansion order (src/lore/engine.ts); anything else is an adapter error.
    if (pos !== s.length) throw new Error(`cannot split the text the engine counted into entry texts: ${JSON.stringify(s.slice(0, 80))}`);
    return sum;
  };
  const expand = (_key: string, content: string): string => {
    const text = subst(content);
    expanded.push(text);
    return text;
  };

  const chat = doc.chat;
  const split = (ref: string): [string, string] => {
    const i = ref.indexOf('/');
    return [ref.slice(0, i), ref.slice(i + 1)];
  };
  const fires: PastFire[] = [];
  const scans: number[] = [];
  chat.forEach((msg, i) => {
    if (!msg.activated) return;
    // LS-64: an entry that was sticky at this message is a sticky reinjection, which starts no new window (the
    // engine's own record of a reinjection; timers in its message unit, from the fires before this message).
    const state = timerState(fires, i, scans);
    scans.push(i);
    for (const ref of msg.activated) {
      const [b, id] = split(ref);
      const book = m.keyOf.get(b) ?? b;
      const e = m.entryOf.get(entryKey(book, id));
      fires.push({ book, id, why: e !== undefined && isSticky(state, entryKey(book, id), e.sticky) ? 'sticky' : 'key', at: i });
    }
  });
  const seed = doc.seed === undefined ? 0 : Number(BigInt(doc.seed) & 0xffffffffn);
  const r = runLore({
    sources: m.sources,
    // Lore §6 step 1: "each text as stored (not trimmed)" (portable; D5-7); native snapshots keep the engine's trim.
    scan: [...chat].reverse().map((msg) => {
      const text = checked ? msg.text : msg.text.trim();
      return m.includeNames ? `${msg.name}: ${text}` : text;
    }),
    chatLength: doc.message_count ?? chat.length,
    fires,
    scans,
    seed,
    budget,
    count,
    expand,
    explain: true,
  });

  if (checked) {
    const reasons = portableUnsupported(r.verdicts ?? [], (v) => `${label(v.book)}/${v.id}`, m.factOf, keyword, r.passes ?? 0);
    const rankOf = new Map(doc.books.map((b) => [b.binding, b.rank]));
    const walk = budgetWalkDiffers(r.verdicts ?? [], budget, (v) => {
      const e = m.entryOf.get(entryKey(v.book, v.id));
      return e === undefined
        ? undefined
        : { exempt: e.ignoreBudget === true, always: e.constant === true, order: e.order ?? DEFAULT_LORE_ORDER, rank: rankOf.get(label(v.book)) ?? 0, id: v.id, cost: costOf(v.book, e, subst(e.content)) };
    });
    if (walk.length) reasons.push(`the engine's budget walk (\`order\` descending, loop by loop, strict \`total < budget\`) admits another set than Lore §6 step 8 (one walk, \`order\` ascending, an entry fits at most what is left): ${walk.map((v) => `${label(v.book)}/${v.id}`).join(', ')}`);
    if (reasons.length) return { status: 'unsupported', reasons };
  }
  /** Trace §2 `matched_keys` from keys the engine matched: primary keys only, each once, a regex trigger as written. */
  const firstKeys = (k: string) => (matched: readonly string[]): string[] => {
    const primary = new Set(m.entryOf.get(k)?.keys ?? []);
    return [...new Set(matched.filter((x) => primary.has(x)))].map((x) => m.patternOf.get(x) ?? x);
  };

  // Placement: what is sent, per slot key.
  const morsSlot = (p: LorePosition): string =>
    typeof p === 'string' ? (Object.keys(SLOTS).find((k) => SLOTS[k] === p) ?? p) : 'depth' in p ? 'at_depth' : 'named';
  const slotOfHit = (k: string, p: LorePosition): string => m.slotOf.get(k) ?? morsSlot(p);
  const realOutlet = (p: LorePosition): string | undefined => (typeof p === 'object' && 'outlet' in p && !p.outlet.startsWith(SLOT_OUTLET) ? p.outlet.trim() : undefined);
  // Every fired entry asked for its own slot (Trace §2 `placement.requested`), never `other`; a fallen-back one too.
  const requestedOf = (p: LorePosition, slot: string): TraceAnchor =>
    typeof p === 'object' && 'depth' in p ? { anchor: 'at_depth', depth: p.depth, role: p.role } : realOutlet(p) !== undefined ? { anchor: 'named', outlet: realOutlet(p)! } : { anchor: slot as TraceAnchorName };
  const refs = placeLoreRefs(r.fired);
  const texts = placeLore(r.fired);
  const passes = checked ? portablePasses(r.verdicts ?? [], m.factOf, keyword) : (r.passes ?? 0);
  const actual: LoreActual = { by_slot: {}, texts: {}, decisions: [], rolls: [], passes, budget_used: r.used, diagnostics: [] };
  const delivered = new Set<string>();
  const lists = new Map<string, { rs: LoreRef[]; ts: string[] }>();
  const put = (slot: string, rs: LoreRef[], ts: string[]): void => {
    if (!rs.length) return;
    const l = lists.get(slot) ?? lists.set(slot, { rs: [], ts: [] }).get(slot)!;
    l.rs.push(...rs);
    l.ts.push(...ts);
  };
  /** The engine's sorted bucket of a MORS slot (empty texts are in none: placeLoreRefs leaves them out). */
  const own = (slot: string): [LoreRef[], string[]] => {
    const pos = SLOTS[slot];
    if (pos === undefined) return [refs.outlets[`${SLOT_OUTLET}${slot}`] ?? [], texts.outlets[`${SLOT_OUTLET}${slot}`] ?? []];
    const pick = <T>(x: { slots: Record<string, T[]>; noteBefore: T[]; noteAfter: T[]; top: T[]; bottom: T[] }): T[] =>
      pos === 'note_before' ? x.noteBefore : pos === 'note_after' ? x.noteAfter : pos === 'top' ? x.top : pos === 'bottom' ? x.bottom : (x.slots[pos as string] ?? []);
    return [pick(refs), pick(texts)];
  };
  const fallen: string[] = [];
  for (const slot of LORE_SLOT_ORDER) {
    if (fallsBack(slot)) fallen.push(slot);
    // Author's Note slots are decided by `author_note` alone (FORMAT: `placed` lists the ordinary slots).
    else if (isNoteSlot(slot) ? doc.author_note !== false : slotSent(slot)) put(slot, ...own(slot));
  }
  // Lore §5.1 / §4.2 (L2-40, C3-1): the entries of each fallen slot are appended after the target's own entries, the
  // slots in LORE_SLOT_ORDER (the Preset `LoreAnchor` list, then the append slots), each slot reported once with
  // `lore.unbound_anchor` {slot, fallback} when it has admitted entries, empty ones included (§5.1; was R5-8). Shares the
  // fallback rule with the preset assembly (loreFallbackSlot).
  const admittedIn = (slot: string): boolean => r.fired.some((h) => slotOfHit(entryKey(h.book, h.id), h.entry.position) === slot);
  for (const slot of fallen) {
    if (!admittedIn(slot)) continue;
    actual.diagnostics.push({ code: 'lore.unbound_anchor', level: 'warning', slot, fallback: fallbackTo });
    if (fallbackTo !== null) put(fallbackTo, ...own(slot));
  }
  const outletNames = new Set<string>();
  for (const h of r.fired) {
    const name = realOutlet(h.entry.position);
    if (name) outletNames.add(name);
  }
  for (const name of [...outletNames].sort()) {
    if (outletSent(name)) put(`named:${name}`, refs.outlets[name] ?? [], texts.outlets[name] ?? []);
    // A named outlet the case does not place is never moved (§5.1); reported once, portable only.
    else if (checked) actual.diagnostics.push({ code: 'lore.unbound_anchor', level: 'warning', slot: `named:${name}`, fallback: null });
  }
  refs.depth.forEach((d, i) => put(`at_depth:${d.depth}:${d.role}`, [refs.depth[i]!], [texts.depth[i]!.text]));
  for (const [slot, l] of lists) {
    actual.by_slot[slot] = l.rs.map((x) => `${label(x.book)}/${x.id}`);
    actual.texts[slot] = l.ts.join('\n');
    for (const x of l.rs) delivered.add(entryKey(x.book, x.id));
  }

  // Decisions (Trace 0.2 via explain's mapping), refs as "binding/entry".
  const refStr = (x: TraceRef): string => `${label(x.binding)}/${x.entry}`;
  const hit = new Map(r.fired.map((h) => [entryKey(h.book, h.id), h]));
  for (const v of r.verdicts ?? []) {
    const k = entryKey(v.book, v.id);
    const h = hit.get(k);
    const slot = h ? slotOfHit(k, h.entry.position) : '';
    const outlet = h ? realOutlet(h.entry.position) : undefined;
    const falls = h !== undefined && fallsBack(slot);
    // Not taken anywhere: an unsent outlet (unbound_outlet); a fallen slot with no fallback; a slot the case does not
    // place (native snapshots: no fallback) or an Author's Note slot while the note is left out (Lore §5; FORMAT
    // `author_note`: unbound_slot, placement status unbound, requested at its own slot, no diagnostic). Portable: an
    // empty entry too (Lore §5: it "goes through every step like any other"; FORMAT: `fired_empty` is for an admitted,
    // placed entry). Native snapshots keep the producer's view (assemble never lists an empty entry as unsent).
    let unsent: string | undefined;
    if (h && (checked !== undefined || h.text !== '')) {
      if (outlet !== undefined) unsent = outletSent(outlet) ? undefined : `{{outlet::${outlet}}}`;
      else if (falls) unsent = fallbackTo === null ? `{{lore::${slot}}}` : undefined;
      else if (slot !== 'at_depth' && (isNoteSlot(slot) ? doc.author_note === false : !slotSent(slot))) unsent = `{{lore::${slot}}}`;
    }
    const d: TraceDecision = mapVerdict(v, {
      ...(h?.text === '' && unsent === undefined ? { emptyText: true } : {}),
      ...(unsent !== undefined ? { unsent } : {}),
      ...(h ? { requested: requestedOf(h.entry.position, slot) } : {}),
      ...(delivered.has(k) ? { deliveries: [0] } : {}),
      // Trace 0.2 rev 2 §2: matched_keys lists primary keys (triggers, then keys) only.
      ...(m.entryOf.get(k) !== undefined ? { primaryKeys: m.entryOf.get(k)!.keys } : {}),
    });
    let out: Obj = { entry: refStr(d.ref), result: d.result };
    if (d.stopped_at) out.stage = d.stopped_at;
    for (const f of ['reason', 'via', 'pass', 'matched_keys', 'roll', 'cost', 'timers'] as const) if (d[f] !== undefined) out[f] = d[f];
    // A lore case has no delivery records (FORMAT), so `placement` keeps `requested` and `status` only; a fallen-back
    // entry that was delivered is `remapped` (Trace §1, Lore §5.1 / §4.2; L2-40).
    if (d.placement) out.placement = { requested: d.placement.requested, status: falls && delivered.has(k) ? 'remapped' : d.placement.status };
    // §6.9: a matched regex trigger is listed by its pattern as written, not by the engine's '/pattern/flags' key.
    if (d.matched_keys) out.matched_keys = d.matched_keys.map((x) => m.patternOf.get(x) ?? x);
    if (d.woken_by) out.woken_by = d.woken_by.map(refStr);
    if (d.group) out.group = { name: d.group.name.split(GROUP_SEP).pop(), ...(d.group.winner ? { winner: refStr(d.group.winner) } : {}) };
    if (checked) out = portableDecision(out, v, m.factOf.get(k), passes, firstKeys(k));
    actual.decisions.push(out);
    if (v.detail?.rolled !== undefined) actual.rolls.push({ address: ['prob', label(v.book), v.id, String(v.loop)], u: truncRoll(v.detail.rolled) });
  }
  if (checked) {
    // After the checker only an allowed pattern reaches the engine; one that re2js (RE2 syntax) still refuses is an
    // rp-core limit, never a diagnostic of the book.
    if (r.regexErrors.length) {
      return { status: 'unsupported', reasons: [`regex triggers the engine (re2js) cannot compile: ${[...new Set(r.regexErrors.map((e) => `${label(e.book)}/${e.id}`))].join(', ')}`] };
    }
    actual.decisions.push(...invalidDecisions);
    // Lore §4.2 (C3-1): a suppressed entry stops at eligibility; `lore.unsupported` once per entry and feature, only
    // for an entry whose decision is `unsupported_condition` (§6.8: a disabled one is reported `disabled`, an invalid
    // one never reached this list).
    for (const x of m.suppressed) {
      actual.decisions.push({ entry: x.ref, result: 'stopped', stage: 'eligibility', reason: x.reason });
      if (x.reason === 'unsupported_condition') for (const feature of x.features) actual.diagnostics.push({ code: 'lore.unsupported', level: 'warning', ref: x.ref, feature });
    }
    for (const x of checked.diagnostics) {
      actual.diagnostics.push({ code: x.code, level: x.level, check: x.check, ref: x.ref, ...(x.index !== undefined ? { index: x.index } : {}), ...(x.path !== undefined ? { path: x.path } : {}) });
    }
  } else {
    // Native snapshots: the engine finds a broken pattern when it evaluates it (once per entry and key).
    for (const e of r.regexErrors) actual.diagnostics.push({ code: 'lore.invalid', level: 'error', check: 'regex_pattern', ref: `${label(e.book)}/${e.id}` });
  }
  return { status: 'ran', actual };
}

// ---------------------------------------------------------------------------------------------------- comparing

const canon = (v: unknown): string => {
  if (v === undefined || v === null) return 'null';
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
};
const same = (a: unknown, b: unknown): boolean => canon(a) === canon(b);
const esc = (k: string): string => k.replace(/~/g, '~0').replace(/\//g, '~1');
const ANNOTATIONS = new Set(['reading', 'requires']);
/** The fields of an expected item that are compared: annotations never; a `requires`-gated field only when claimed. */
const comparedFields = (e: Obj, claimed: ReadonlySet<string>): string[] => {
  const requires = Array.isArray(e.requires) ? (e.requires as unknown[]).map(String) : [];
  const off = new Set(requires.filter((c) => !claimed.has(c)).map((c) => c.split('.')[0]!));
  return Object.keys(e).filter((k) => !ANNOTATIONS.has(k) && !off.has(k));
};
const fieldDiffs = (e: Obj, a: Obj | undefined, claimed: ReadonlySet<string> = new Set()): string[] =>
  comparedFields(e, claimed).filter((k) => !same(e[k], a?.[k]));

/**
 * Compares rp-core's result with a case's expectations. `capabilities` are the Trace 0.2 policy-optional values the
 * producer claims (default: rp-core's own); a decision field gated by an unclaimed `requires` entry is not compared.
 */
export function compareLoreCase(expect: LoreCaseExpect, actual: LoreActual, capabilities: readonly string[] = TRACE_CAPABILITIES): LoreCaseDifference[] {
  const claimed = new Set(capabilities);
  const diffs: LoreCaseDifference[] = [];
  const add = (path: string, message: string, expected: unknown, got: unknown): number => diffs.push({ path: `/expect${path}`, message, expected, actual: got });
  for (const [k, v] of Object.entries(expect.by_slot ?? {})) if (!same(v, actual.by_slot[k] ?? [])) add(`/by_slot/${esc(k)}`, `slot ${k} differs.`, v, actual.by_slot[k] ?? []);
  for (const [k, v] of Object.entries(expect.texts ?? {})) if (!same(v, actual.texts[k] ?? '')) add(`/texts/${esc(k)}`, `text of ${k} differs.`, v, actual.texts[k] ?? '');
  // Every actual item with the expected key is compared (a duplicate ref names several entries); a field is reported
  // once even when several of them differ on it.
  const byField = (name: 'decisions' | 'rolls', key: string, got: Obj[]): void =>
    (expect[name] ?? []).forEach((e, i) => {
      const as = got.filter((g) => same(g[key], e[key]));
      if (!as.length) {
        if (!(name === 'rolls' && e.u === null)) add(`/${name}/${i}`, `no ${name.slice(0, -1)} for ${canon(e[key])}.`, e, undefined);
        return;
      }
      const seen = new Set<string>();
      for (const a of as)
        for (const f of fieldDiffs(e, a, claimed)) {
          if (seen.has(f)) continue;
          seen.add(f);
          add(`/${name}/${i}/${f}`, `${name}[${i}].${f} differs.`, e[f], a[f]);
        }
    });
  byField('decisions', 'entry', actual.decisions);
  byField('rolls', 'address', actual.rolls);
  for (const k of ['passes', 'budget_used'] as const) if (expect[k] !== undefined && expect[k] !== actual[k]) add(`/${k}`, `${k} differs.`, expect[k], actual[k]);
  if (expect.diagnostics) {
    const left = [...actual.diagnostics];
    expect.diagnostics.forEach((e, i) => {
      const j = left.findIndex((d) => fieldDiffs(e, d, claimed).length === 0);
      if (j < 0) add(`/diagnostics/${i}`, `no diagnostic matches ${canon(e)}.`, e, undefined);
      else left.splice(j, 1);
    });
    for (const d of left) add('/diagnostics', `unexpected diagnostic ${canon(d)}.`, undefined, d);
  }
  return diffs;
}

/** An expectation that lists nothing (`{}`, or absent) is not compared: the case is reported, never passed. */
export const hasExpectations = (e: LoreCaseExpect | undefined): boolean => !!e && Object.keys(e).length > 0;

/** Reads, runs and (when it has expectations) compares one case file. */
export function runLoreCaseFile(file: string): { doc?: LoreCaseDocument; errors: string[]; run?: LoreCaseRun; differences?: LoreCaseDifference[] } {
  const { doc, errors } = readLoreCase(file);
  if (!doc) return { errors };
  let run: LoreCaseRun;
  try {
    run = runLoreCase(doc, dirname(file));
  } catch (e) {
    return { doc, errors: [(e as Error).message] };
  }
  if (run.status === 'invalid') return { doc, errors: run.reasons.map((x) => `invalid case: ${x}`), run };
  const capabilities = (doc.policy ?? 'portable') === 'portable' ? PORTABLE_CAPABILITIES : TRACE_CAPABILITIES;
  return { doc, errors, run, ...(run.status === 'ran' && hasExpectations(doc.expect) ? { differences: compareLoreCase(doc.expect!, run.actual, capabilities) } : {}) };
}
