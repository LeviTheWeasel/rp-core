// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 conformance cases (`mors.lore.case`, Lore §8, tests/FORMAT.md with the rp-core proposals of
// 2026-12-23) run against rp-core's lore engine. Test tooling only (lead's ruling "Portable mode", option D): rp-core
// has no portable evaluator, so a case runs through the SillyTavern-mode engine (src/lore/**) unchanged. The adapter
// maps what that engine can represent and reports everything else as `unsupported`, with one reason per feature:
//
// - books: `mors.lore` → LoreBook. The binding id is the source key, except one `persona` and one `character` book,
//   which take '@persona' / '@card' so the engine gathers them in its own order; session books follow by rank.
//   mode always → constant; keyword keys → keys (per-key case/whole-word flags must agree within an entry: the engine
//   has them per entry); regex triggers → '/pattern/flags'; secondary → secondary + logic; probability → 0–100;
//   group (select weight) → groups + groupWeight, the name scoped to the book or its namespace (Lore §6.6);
//   recursion → preventRecursion / excludeRecursion; window.min_messages → delay; timing → sticky / cooldown;
//   budget_exempt → ignoreBudget; scan depth / whole_words → scanDepth / wholeWords; max_recursion 0 → not recursive,
//   3 or "unlimited" → recursive (the engine stops after 3 loops, deviation G-5). Profile `keyword` → not recursive
//   (Keyword runs §6 without the Extended steps, so there is no step 7).
// - chat: newest first, "{name}: {text}" when include_names; `activated` on message i → past fires at chat length i
//   (all fresh), and message i counts as a scan; chat length = message_count, else the chat's length.
// - costs: the engine counts the joined accepted text; `count` splits it back into the entries' texts and adds their
//   case costs (fixed, or ⌈code points ÷ 4⌉ after name substitution), joiners free; a text it cannot split is an
//   error, never a guess. The engine's strict `total < budget` check stays.
// - seed: the decimal u64 string's low 32 bits (the engine's seed is 32-bit, so roll values never match Lore §6.7).
// - placement: placeLoreRefs/placeLore; `placed.outlets` (absent = all) decides which `named` outlets are sent, an
//   unsent one stops its entries at placement (unbound_outlet, as the engine's trace says); `author_note: false`
//   drops the Author's Note slots (their entries stop at placement, `dropped`), and only `author_note` decides them
//   (`placed.slots` names ordinary slots). Decisions come from explain's mapVerdict (Trace 0.2), refs as
//   "binding/entry".
//   Diagnostics: only regex keys that did not compile (lore.invalid / regex_pattern); the engine has no others.
// Represented with the engine's own behaviour (the difference then shows in the comparison): manual mode → an entry
// with no keys (0.1 cases make no explicit requests); a book `joiner` is ignored (the engine joins with "\n");
// an ordinary slot missing from `placed.slots` is not sent and its entries stop at placement (unbound_slot), never
// moved (the engine sends a lore slot only where the preset names it; no Lore §5.1 fallback, no diagnostic).
// Not representable (→ unsupported): tag triggers and emits, prefix keys, mixed key flags in one entry, group select
// order/score, window.max_messages, greetings, retrieval and evidence, priority with a budget, scan sources other
// than chat (and lore), mixed include_names, max_recursion other than 0/3/"unlimited", per-book budgets,
// budget.max_entries, slots the engine lacks, duplicate entry ids, two persona or character books, timers with a
// message_count other than the chat length, two entries with the same text and different costs (the engine's count
// sees texts, not entries).
//
// Comparison (compareLoreCase) follows the preset comparator: only listed members compare; by_slot / texts per key
// (absent = [] / ""); decisions and rolls by `entry` / `address` (a ref naming several entries compares each of
// them); diagnostics as a multiset with no extra allowed; `null` in an expected item = must not be produced;
// `reading`, `requires` and the top-level `readings` are never compared, and a decision field gated by a `requires`
// capability rp-core's producer does not claim (TRACE_CAPABILITIES) is left out.
// Difference paths are JSON pointers into the case (/expect/...).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { mapVerdict, truncRoll } from '../../explain/map.ts';
import { TRACE_CAPABILITIES } from '../../explain/producer.ts';
import type { TraceDecision, TraceRef } from '../../explain/types.ts';
import type { ChatRole, LoreBook, LoreEntry, LorePosition } from '../../formats/native.ts';
import { CARD_BOOK_KEY, PERSONA_BOOK_KEY, entryKey, runLore, type LoreSource } from '../../lore/engine.ts';
import { placeLore, placeLoreRefs } from '../../lore/place.ts';
import type { PastFire } from '../../lore/timers.ts';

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
  budget?: { tokens?: number; max_entries?: number };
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
  | { status: 'skipped'; reason: string };
export type LoreCaseDifference = { path: string; message: string; expected?: unknown; actual?: unknown };

/**
 * The native policy whose snapshots this engine is meant to reproduce: exactly the SillyBunny build rp-core follows,
 * as the MORS editors named it (ca59428). Not a prefix: `native:sillytavern@<version>` is reserved for captures of
 * upstream SillyTavern, which may differ from the fork, so those are skipped until rp-core is checked against them.
 * `portable` cases run too (report only).
 */
export const NATIVE_POLICY = 'native:sillybunny@3021edcae';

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

type Mapped = { sources: LoreSource[]; bindingOf: Map<string, string>; keyOf: Map<string, string>; reasons: string[]; includeNames: boolean };

function mapBooks(doc: LoreCaseDocument, books: Obj[]): Mapped {
  const why = new Map<string, string[]>();
  const no = (feature: string, ref: string): void => void (why.get(feature) ?? why.set(feature, []).get(feature)!).push(ref);
  const bindingOf = new Map<string, string>();
  const keyOf = new Map<string, string>();
  const names = new Set<boolean>();
  const order = doc.books.map((b, i) => ({ b, book: books[i] as Obj, i }));
  for (const kind of KIND_ORDER) if (order.filter((o) => o.b.kind === kind).length > 1) no(`two ${kind} books (the engine has one '@${kind === 'character' ? 'card' : kind}')`, kind);
  order.sort((x, y) => KIND_ORDER.indexOf(y.b.kind) - KIND_ORDER.indexOf(x.b.kind) || x.b.rank - y.b.rank || x.i - y.i);
  const sources = order.map(({ b, book }) => {
    const key = b.kind === 'persona' ? PERSONA_BOOK_KEY : b.kind === 'character' ? CARD_BOOK_KEY : b.binding;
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
    const scope = typeof meta.namespace === 'string' ? `ns:${meta.namespace}` : `b:${b.binding}`;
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
        else if (t.type === 'regex') out.keys.push(`/${String(t.pattern).replace(/\\.|\//g, (m) => (m === '/' ? '\\/' : m))}/${String(t.flags ?? '')}`);
        else no('tag triggers', ref);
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
      if (!srcs.includes('chat') || srcs.some((s) => s !== 'chat' && s !== 'lore')) no('scan sources other than chat and lore', ref);
      if (!keyword && es.max_recursion !== undefined && recursion(es.max_recursion, ref) !== recursive) no('per-entry max_recursion', ref);
      if (typeof a.probability === 'number') out.probability = Math.round(a.probability * 1e6) / 1e4; // 0.29 → 29, not 28.999…
      if (isObj(a.group)) {
        if ((a.group.select ?? 'weight') !== 'weight') no(`group select "${String(a.group.select)}"`, ref);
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
        if (doc.message_count !== undefined && doc.message_count !== doc.chat.length) no('timers with a message_count other than the chat length', ref);
      }
      if (Array.isArray(a.greetings)) no('greetings', ref);
      if (a.retrieval === true) no('retrieval', ref);
      if (a.budget_exempt === true) out.ignoreBudget = true;
      if (typeof e.priority === 'number' && e.priority !== 0 && doc.budget?.tokens !== undefined) no('priority with a budget', ref);
      if (typeof e.order === 'number') out.order = e.order;
      const pl = isObj(e.placement) ? e.placement : { slot: 'after_character' };
      const slot = String(pl.slot);
      if (slot === 'at_depth') out.position = { depth: Number(pl.depth), role: (pl.role as ChatRole | undefined) ?? 'system' };
      else if (slot === 'named') out.position = { outlet: String(pl.name) };
      else if (SLOTS[slot]) out.position = SLOTS[slot];
      else no(`slot ${slot} (no ST-mode position)`, ref);
      return out;
    });
    const lb: LoreBook = { name: String(meta.name ?? b.binding), recursive, entries };
    return { key, book: lb };
  });
  if (doc.evidence?.length) no('retrieval evidence (Lore §6.3)', 'evidence');
  if (doc.budget?.max_entries !== undefined) no('budget.max_entries', 'budget');
  if (names.size > 1) no('include_names differs between entries', 'scan');
  const reasons = [...why].map(([f, refs]) => `${f}: ${[...new Set(refs)].join(', ')}`);
  return { sources, bindingOf, keyOf, reasons, includeNames: !names.has(false) };
}

// ---------------------------------------------------------------------------------------------------- running

const cp4 = (s: string): number => Math.ceil([...s].length / 4);

export function runLoreCase(doc: LoreCaseDocument, baseDir: string): LoreCaseRun {
  const policy = doc.policy ?? 'portable';
  if (policy !== 'portable' && policy !== NATIVE_POLICY) return { status: 'skipped', reason: `policy ${policy} is not implemented` };
  const m = mapBooks(doc, doc.books.map((b) => loadBook(b, baseDir)));
  if (m.reasons.length) return { status: 'unsupported', reasons: m.reasons };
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
    scans.push(i);
    for (const ref of msg.activated) {
      const [b, id] = split(ref);
      fires.push({ book: m.keyOf.get(b) ?? b, id, why: 'key', at: i });
    }
  });
  const seed = doc.seed === undefined ? 0 : Number(BigInt(doc.seed) & 0xffffffffn);
  const r = runLore({
    sources: m.sources,
    scan: [...chat].reverse().map((msg) => (m.includeNames ? `${msg.name}: ${msg.text.trim()}` : msg.text.trim())),
    chatLength: doc.message_count ?? chat.length,
    fires,
    scans,
    seed,
    budget: doc.budget?.tokens ?? Infinity,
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
    const d: TraceDecision = mapVerdict(v, {
      ...(h?.text === '' ? { emptyText: true } : {}),
      ...(outlet !== undefined && !outletSent(outlet) ? { unsent: `{{outlet::${outlet}}}` } : {}),
      ...(h && outlet === undefined && h.text !== '' && !isNote(h.entry.position) && !slotSent(morsSlot(h.entry.position)) ? { unsent: `{{lore::${morsSlot(h.entry.position)}}}` } : {}),
      ...(delivered.has(k) ? { deliveries: [0] } : {}),
    });
    const out: Obj = { entry: refStr(d.ref), result: d.result };
    if (d.stopped_at) out.stage = d.stopped_at;
    for (const f of ['reason', 'via', 'pass', 'matched_keys', 'roll', 'cost', 'timers'] as const) if (d[f] !== undefined) out[f] = d[f];
    if (d.woken_by) out.woken_by = d.woken_by.map(refStr);
    if (d.group) out.group = { name: d.group.name.split(GROUP_SEP).pop(), ...(d.group.winner ? { winner: refStr(d.group.winner) } : {}) };
    actual.decisions.push(out);
    if (v.detail?.rolled !== undefined) actual.rolls.push({ address: ['prob', label(v.book), v.id, String(v.loop)], u: truncRoll(v.detail.rolled) });
  }
  for (const e of r.regexErrors) actual.diagnostics.push({ code: 'lore.invalid', check: 'regex_pattern', ref: `${label(e.book)}/${e.id}` });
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
  return { doc, errors, run, ...(run.status === 'ran' && hasExpectations(doc.expect) ? { differences: compareLoreCase(doc.expect!, run.actual) } : {}) };
}
