// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 (revision 2) conformance cases (`mors.lore.case`, Lore §8, tests/FORMAT.md) run against rp-core's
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
//   engine (re2js) still refuses is an rp-core limit: the case is unsupported.
// - books: `mors.lore` → LoreBook. The binding id is the source key, except one `persona` and one `character` book,
//   which take '@persona' / '@card' so the engine gathers them in its own order; session books follow by rank.
//   mode always → constant; keyword keys → keys (per-key case/whole-word flags must agree within an entry: the engine
//   has them per entry); regex triggers → '/pattern/flags' (portable: the pattern's RE2 translation, `s` folded
//   in); secondary → secondary + logic; probability → 0–100; group → groups + groupWeight, the name scoped to the
//   book or its namespace (Lore §6.6), when the group's effective `select` is `weight` (LS-8: the select of its
//   first valid member, R4-8; check.ts); recursion → preventRecursion / excludeRecursion; window.min_messages →
//   delay (portable: its stop is reported as `window`, Trace §1); timing → sticky / cooldown; budget_exempt →
//   ignoreBudget; scan depth / whole_words → scanDepth / wholeWords; max_recursion 0 → not recursive, 3 or
//   "unlimited" → recursive (the engine stops after 3 loops, deviation G-5). Profile `keyword` → not recursive
//   (Keyword runs §6 without the Extended steps, so there is no step 7). `lore` in `sources` is accepted and changes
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
//   error, never a guess. The engine's strict `total < budget` check stays. Fixed costs must list every entry of
//   every bound book, else the case is invalid (FORMAT `cost`; "needs" read statically, R4-2; D4-3). A merged
//   `context_fraction` budget is ⌊fraction × context.tokens⌋ with the product computed as an IEEE-754 double (Lore §6
//   step 8: 0.29 of 100 is 28); without `context` the case is unsupported, never silently unlimited (D4-11).
// - seed: the decimal u64 string's low 32 bits (the engine's seed is 32-bit, so roll values never match Lore §6.7).
// - placement: placeLoreRefs/placeLore; `placed.outlets` (absent = all) decides which `named` outlets are sent, an
//   unsent one stops its entries at placement (unbound_outlet, as the engine's trace says); `author_note: false`
//   drops the Author's Note slots: their entries stop at placement with `unbound_slot` (placement status unbound,
//   requested: their slot), no diagnostic, never a fallback (Lore §5, FORMAT `author_note`; P63-3/-4/-6), and only
//   `author_note` decides them (`placed.slots` names ordinary slots). Decisions come from explain's mapVerdict
//   (Trace 0.2), refs as "binding/entry"; a matched regex trigger is listed by its pattern as written (§6.9).
//   Diagnostics: portable, check.ts's; native, regex keys that did not compile (lore.invalid / regex_pattern, level
//   error); every diagnostic carries `level` (D4-2).
// Represented with the engine's own behaviour (the difference then shows in the comparison): manual mode → an entry
// with no keys (0.1 cases make no explicit requests); a book `joiner` is ignored (the engine joins with "\n");
// an ordinary slot missing from `placed.slots` is not sent and its entries stop at placement (unbound_slot), never
// moved (the engine sends a lore slot only where the preset names it; no Lore §5.1 fallback, no diagnostic).
// Not representable (→ unsupported): tag triggers and emits, prefix keys, mixed key flags in one entry, a group
// whose effective select is order/score, window.max_messages, non-empty greetings, retrieval and evidence, priority
// with a budget, scan sources other than chat (and lore), mixed include_names, max_recursion other than
// 0/3/"unlimited", per-book budgets, budget.max_entries, slots the engine lacks, duplicate entry ids (native cases;
// portable ones are invalid first), two persona or character books, timers with a message_count other than the chat
// length, two entries with the same text and different costs (the engine's count sees texts, not entries). Lore §4.2
// suppression is not done (no `lore.unsupported`): a case that needs it stays unsupported (report).
//
// Comparison (compareLoreCase) follows the preset comparator: only listed members compare; by_slot / texts per key
// (absent = [] / ""); decisions and rolls by `entry` / `address` (a ref naming several entries compares each of
// them); diagnostics as a multiset with no extra allowed; `null` in an expected item = must not be produced;
// `reading`, `requires` and the top-level `readings` are never compared, and a decision field gated by a `requires`
// capability the run does not claim is left out: native cases use the producer's TRACE_CAPABILITIES, portable cases
// PORTABLE_CAPABILITIES (Trace §1: `unsupported_condition` is required under `portable`).
// Difference paths are JSON pointers into the case (/expect/...).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { mapVerdict, truncRoll } from '../../explain/map.ts';
import { TRACE_CAPABILITIES } from '../../explain/producer.ts';
import type { TraceAnchor, TraceAnchorName, TraceDecision, TraceRef } from '../../explain/types.ts';
import type { ChatRole, LoreBook, LoreEntry, LorePosition } from '../../formats/native.ts';
import { CARD_BOOK_KEY, PERSONA_BOOK_KEY, entryKey, runLore, type LoreSource } from '../../lore/engine.ts';
import { placeLore, placeLoreRefs } from '../../lore/place.ts';
import { isSticky, timerState, type PastFire } from '../../lore/timers.ts';
import { translatePattern } from '../preset/logic/functions.ts';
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
 * The policy-optional Trace 0.2 values the adapter claims for `portable` cases (Trace §1: "A producer under the
 * `portable` policy that suppresses an entry … reports it at eligibility with `unsupported_condition`", and it
 * "reports both bounds of `window` with `window`", so a portable run claims both: the engine's `delay` stop for
 * `window.min_messages` is reported as `window`; the regex via comes from the engine, as for the native producer).
 * Native cases are compared under the producer's TRACE_CAPABILITIES.
 */
export const PORTABLE_CAPABILITIES: readonly string[] = ['reason.unsupported_condition', 'reason.window', 'via.regex'];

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
};

/** A binding with its book as the engine should see it (unbound books and invalid entries already left out). */
type BoundBook = { b: LoreCaseBook; book: Obj };

function mapBooks(doc: LoreCaseDocument, bound: BoundBook[], checked?: LoreCheckResult): Mapped {
  const why = new Map<string, string[]>();
  const no = (feature: string, ref: string): void => void (why.get(feature) ?? why.set(feature, []).get(feature)!).push(ref);
  const bindingOf = new Map<string, string>();
  const keyOf = new Map<string, string>();
  const entryOf = new Map<string, LoreEntry>();
  const patternOf = new Map<string, string>();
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
    const recursive = keyword ? false : recursion(scan.max_recursion, b.binding);
    const namespace = typeof meta.namespace === 'string' ? meta.namespace : undefined;
    const scope = namespace !== undefined ? `ns:${namespace}` : `b:${b.binding}`;
    const seen = new Set<string>();
    const entries = (book.entries as Obj[]).map((e): LoreEntry => {
      const id = String(e.id);
      const ref = `${b.binding}/${id}`;
      if (seen.has(id)) no('duplicate entry ids (Lore §3.1)', ref);
      seen.add(id);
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
      names.add((es.include_names ?? scan.include_names ?? true) !== false);
      const srcs = (es.sources ?? scan.sources ?? ['chat']) as string[];
      if (!srcs.includes('chat')) no('scan sources that leave out chat (the engine always scans the chat)', ref);
      if (srcs.some((s) => s !== 'chat' && s !== 'lore')) no('scan sources other than chat and lore', ref);
      if (!keyword && es.max_recursion !== undefined && recursion(es.max_recursion, ref) !== recursive) no('per-entry max_recursion', ref);
      if (typeof a.probability === 'number') out.probability = Math.round(a.probability * 1e6) / 1e4; // 0.29 → 29, not 28.999…
      if (isObj(a.group)) {
        // LS-8: the group's effective select (its first valid member's, R4-8) decides, when the checker ran; a
        // native case keeps the entry's own select.
        for (const n of a.group.names as string[]) {
          const select = checked?.groups.get(groupKey(namespace, b.binding, n))?.select ?? String(a.group.select ?? 'weight');
          if (select !== 'weight') no(`group select "${select}"`, ref);
        }
        out.groups = (a.group.names as string[]).map((n) => `${scope}${GROUP_SEP}${n}`);
        if (typeof a.group.weight === 'number') out.groupWeight = a.group.weight;
      }
      if (Array.isArray(a.emits) && a.emits.length) no('emits (tag chaining)', ref);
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
      else no(`slot ${slot} (no ST-mode position)`, ref);
      entryOf.set(entryKey(bookKey, id), out);
      return out;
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
  return { sources, bindingOf, keyOf, entryOf, patternOf, reasons, includeNames: !names.has(false) };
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
  // FORMAT `cost`: fixed costs must cover every entry the runner may need; rp-core reads that statically as every
  // entry of every bound book (R4-2; D4-3). A case that leaves one out is invalid.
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
  const m = mapBooks(doc, bound, checked);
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

  // Placement: what is sent, per slot key.
  const outletSent = (name: string): boolean => !doc.placed?.outlets || doc.placed.outlets.includes(name);
  const slotSent = (slot: string): boolean => !doc.placed?.slots || doc.placed.slots.includes(slot);
  // Author's Note slots are decided by `author_note` alone (FORMAT: `placed` lists the ordinary slots).
  const isNote = (p: LorePosition): boolean => p === 'note_before' || p === 'note_after';
  const morsSlot = (p: LorePosition): string =>
    typeof p === 'string' ? (Object.keys(SLOTS).find((k) => SLOTS[k] === p) ?? p) : 'depth' in p ? 'at_depth' : 'named';
  const requestedOf = (p: LorePosition): TraceAnchor =>
    typeof p === 'string' ? { anchor: morsSlot(p) as TraceAnchorName } : 'depth' in p ? { anchor: 'at_depth', depth: p.depth, role: p.role } : { anchor: 'named', outlet: p.outlet.trim() };
  const refs = placeLoreRefs(r.fired);
  const texts = placeLore(r.fired);
  const actual: LoreActual = { by_slot: {}, texts: {}, decisions: [], rolls: [], passes: r.passes ?? 0, budget_used: r.used, diagnostics: [] };
  const delivered = new Set<string>();
  const put = (slot: string, rs: { book: string; id: string }[], ts: string[]): void => {
    if (!rs.length) return;
    actual.by_slot[slot] = rs.map((x) => `${label(x.book)}/${x.id}`);
    actual.texts[slot] = ts.join('\n');
    for (const x of rs) delivered.add(entryKey(x.book, x.id));
  };
  for (const [mors, pos] of Object.entries(SLOTS)) {
    if (typeof pos !== 'string') continue;
    if (isNote(pos) ? doc.author_note === false : !slotSent(mors)) continue;
    const pick = <T>(p: { slots: Record<string, T[]>; noteBefore: T[]; noteAfter: T[]; top: T[]; bottom: T[] }): T[] =>
      pos === 'note_before' ? p.noteBefore : pos === 'note_after' ? p.noteAfter : pos === 'top' ? p.top : pos === 'bottom' ? p.bottom : (p.slots[pos] ?? []);
    put(mors, pick(refs), pick(texts));
  }
  for (const name of Object.keys(refs.outlets)) if (outletSent(name)) put(`named:${name}`, refs.outlets[name] ?? [], texts.outlets[name] ?? []);
  const depthKeys = new Map<string, number[]>();
  refs.depth.forEach((d, i) => void (depthKeys.get(`at_depth:${d.depth}:${d.role}`) ?? depthKeys.set(`at_depth:${d.depth}:${d.role}`, []).get(`at_depth:${d.depth}:${d.role}`)!).push(i));
  if (slotSent('at_depth')) for (const [slot, is] of depthKeys) put(slot, is.map((i) => refs.depth[i]!), is.map((i) => texts.depth[i]!.text));

  // Decisions (Trace 0.2 via explain's mapping), refs as "binding/entry".
  const refStr = (x: TraceRef): string => `${label(x.binding)}/${x.entry}`;
  const hit = new Map(r.fired.map((h) => [entryKey(h.book, h.id), h]));
  for (const v of r.verdicts ?? []) {
    const k = entryKey(v.book, v.id);
    const h = hit.get(k);
    const outlet = h && typeof h.entry.position === 'object' && 'outlet' in h.entry.position ? h.entry.position.outlet.trim() : undefined;
    // Author's Note entries while the note is left out: never placed, so `unbound_slot` with placement status
    // unbound, requested at their own slot; no diagnostic, no fallback (Lore §5; FORMAT `author_note`).
    const noteOut = h !== undefined && h.text !== '' && isNote(h.entry.position) && doc.author_note === false;
    const d: TraceDecision = mapVerdict(v, {
      ...(h?.text === '' ? { emptyText: true } : {}),
      ...(outlet !== undefined && !outletSent(outlet) ? { unsent: `{{outlet::${outlet}}}` } : {}),
      ...(h && outlet === undefined && h.text !== '' && !isNote(h.entry.position) && !slotSent(morsSlot(h.entry.position)) ? { unsent: `{{lore::${morsSlot(h.entry.position)}}}` } : {}),
      ...(noteOut ? { unsent: `{{lore::${morsSlot(h.entry.position)}}}` } : {}),
      // Every fired entry asked for its own slot (Trace §2 `placement.requested`), never `other`.
      ...(h ? { requested: requestedOf(h.entry.position) } : {}),
      ...(delivered.has(k) ? { deliveries: [0] } : {}),
      // Trace 0.2 rev 2 §2: matched_keys lists primary keys (triggers, then keys) only.
      ...(m.entryOf.get(k) !== undefined ? { primaryKeys: m.entryOf.get(k)!.keys } : {}),
    });
    const out: Obj = { entry: refStr(d.ref), result: d.result };
    if (d.stopped_at) out.stage = d.stopped_at;
    for (const f of ['reason', 'via', 'pass', 'matched_keys', 'roll', 'cost', 'timers'] as const) if (d[f] !== undefined) out[f] = d[f];
    // A lore case has no delivery records (FORMAT), so `placement` keeps `requested` and `status` only.
    if (d.placement) out.placement = { requested: d.placement.requested, status: d.placement.status };
    // Portable (Trace §1, Lore §6.9): both bounds of `window` are reported with `window`; `delay` and its
    // `delay_left` (a native message count) are never produced.
    if (checked && out.reason === 'delay') {
      out.reason = 'window';
      const { delay_left: _, ...rest } = (out.timers ?? {}) as Obj;
      if (Object.keys(rest).length) out.timers = rest;
      else delete out.timers;
    }
    // §6.9: a matched regex trigger is listed by its pattern as written, not by the engine's '/pattern/flags' key.
    if (d.matched_keys) out.matched_keys = d.matched_keys.map((x) => m.patternOf.get(x) ?? x);
    if (d.woken_by) out.woken_by = d.woken_by.map(refStr);
    if (d.group) out.group = { name: d.group.name.split(GROUP_SEP).pop(), ...(d.group.winner ? { winner: refStr(d.group.winner) } : {}) };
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
