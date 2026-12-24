// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 (revision 6) static validation: the schema, the static checks of §3.1, the reserved connection names
// of §3.2 and the lints of §6.8 (`lore.lint`). A library with no engine behind it: it answers which books are bound,
// which entries are invalid and why, and the diagnostics a validator (or an engine loading the books) reports. The
// Lore case adapter (case.ts) runs it for `portable` cases before it maps the books onto the SillyTavern-mode engine;
// native snapshots keep the native behaviour (lead's rulings, rev4).
//
// - Schema: schema-0.1.json is a byte copy of test/fixtures/mors/schemas/lore/0.1/schema.json (vendored from MORS),
//   run by the shared interpreter (src/mors/preset/schema.ts). The book is checked with `entries` set aside: a
//   failure there is a book-level `lore.invalid` / `schema` (ref: the binding) and the book is not bound (§3.1). Each
//   entry is checked against `#/$defs/Entry`; a failure makes that entry invalid. LS-89: `budget_units` (tokens and
//   context_fraction together) is a schema failure, never a static check of its own.
// - §3.1 checks: `duplicate_id` (every sharer, same ref), `regex_pattern` (§6.2: a repeated flag, LS-90; ES syntax
//   with `u`; no lookaround or backreference; the braced-quantifier rules of Preset §7.5 through the helper the
//   Preset `matches()` uses, repeatCountError, E-2/D-RE2; a portable pattern, §10.4, as `matches()` checks it),
//   `window_range`, `zero_weights`, `reserved_name` (§3.2, LS-91).
// - Lints (LS-46, LS-8, §6.2): `unknown_parent`, `parent_cycle`, `group_select`, `empty_match`, level warning. A lint
//   never touches validity, and it is reported whether or not the entry is invalid for another reason (Lore 0.1
//   revision 3, §6.8; this supersedes rp-core's reading R4-19, which kept lints to valid entries).
// - Levels: `lore.invalid` is an error, `lore.lint` a warning (§6.8; D4-2).
// - An entry without a usable id (missing, not a string or empty) has no ref (§3.1): each of its findings carries
//   the binding as `ref` and its position in `entries` as `index` (FORMAT diagnostics; Trace §3 names it by
//   `data.binding` and `data.index`). This supersedes R4-7's `<binding>/#<index>` ref. Its lints take the same shape
//   (§3.1 and the §6.8 table since Lore 0.1 revision 4; was reading R5-6).
//
// Text since Lore 0.1 revision 3 (formerly rp-core readings): an unbound book's entries are not checked, get no
// decisions and no findings of their own, only its book-level findings are reported (§3.1; was R4-4); `group_select`
// is one lint per member whose `select` differs, with that member's ref (§6 step 6; was R4-9); an entry both disabled
// and invalid is invalid (§6 step 3, §6.9; was R4-10); one `lore.invalid` per (entry, check), a reserved name that the
// schema also rejects failing both checks (§3.2; was R4-6); a group's effective `select` is that of its first member,
// in (binding rank, id) order, that is valid apart from `zero_weights` (§3.1, §6 step 6; was R4-8); a repeated regex
// flag fails `regex_pattern` and its pattern is listed in `regex_errors` (§6.2, §6.9; was R4-11). rp-core's details:
// - Two reserved names in one entry give one `reserved_name` finding (at the first path); a book-level finding
//   likewise counts once per (book, check). The binding id breaks a rank tie in the group order (§6.5).
// - A flag outside `imsu` is a schema failure, and the schema check alone looks at which letters are allowed (text since
//   Lore 0.1 revision 5, §3.1: "Flags that are not a string, or hold a letter outside `imsu`, fail the schema only";
//   L4-8: no `regex_pattern`, no `empty_match`, no `regex_errors` for `a` + `v` or `a*` + `g`).
// - R7-1 (reading; the text contradicts itself): a repeated letter, whatever the letter, is still a repeated flag, so
//   `iiv` and `gg` fail both checks (`schema` and `regex_pattern`, one finding each) and the pattern is listed in
//   `regex_errors`. §3.1 ("or its flags repeat a letter (6.2); the entry is invalid"), §6.2, §6.9 ("its flags repeat a
//   letter") and the schema's own description ("a repeated flag fails the static check regex_pattern (spec 6.2); any
//   other letter fails only this schema") support it; §3.1's next sentence ("hold a letter outside `imsu`, fail the
//   schema only"), the revision 5 changelog and the editors' checker say schema only. Reported, not changed.
// - R7-2 (reading): the pattern of a trigger whose flags fail the schema (a letter outside `imsu`, or flags that are
//   not a string, read as no flags) is still checked, so `(` with flags `g` fails `schema` and `regex_pattern`, with
//   `regex_errors ["("]`: §3.1's "fail the schema only" is about the flags, and a pattern that "doesn't compile or
//   isn't allowed" fails `regex_pattern` (§3.1, §6.9) whatever its flags. The editors' checker drops the whole trigger;
//   reported. `empty_match` is the exception the text makes: "(flags that fail the schema don't)" (§6.2).
//
// Text since Lore 0.1 revision 4 (formerly rp-core readings R5-1, R5-7; R5-2 superseded):
// - Group members (§6 step 6; was R5-1): every entry of a bound book whose `activation.group.names` is an array that
//   lists the group among its string items, valid or not (an array that also holds non-string items fails `schema`,
//   and its string items still count); id-less members sort last (they are never valid). A group with no member valid
//   apart from `zero_weights` has no `select` and gives no `group_select` (and no `zero_weights`); `group_select` goes
//   to every member, valid or not, whose select differs, once per entry however many of its groups it differs from.
// - `zero_weights` (§3.1, L3-11): a group of a book without a namespace whose `select` is `weight` and whose members,
//   valid or not, ALL have weight exactly 0 (absent = 100), a group of one member included: every member is invalid,
//   each entry once however many such groups it is in. Tested as "every weight is 0", never as a sum (a schema-invalid
//   negative weight could make a sum 0). This supersedes R5-2, which summed and flagged the valid members only.
// - `empty_match` (§6.2; was R5-7): checked for each regex trigger whose pattern passes `regex_pattern`; the pattern
//   runs with its flags plus `u` (ECMAScript semantics) on ""; a match gives one lint per entry. The check is
//   profile-agnostic (§6.8), so a Keyword run that suppresses the entry (§4.2) still reports the lint, and it does not
//   look at the schema: a trigger with `pattern: ""` fails `schema` (the entry is invalid) and also gets the lint.
//
// Text since Lore 0.1 revision 5 (formerly rp-core readings R6-11, R6-13; L4-9, L4-8):
// - A member whose `weight` is not a number (a schema failure) counts as the default 100 (§3.1: "A member whose
//   `weight` is not a number counts as the default 100"; was R6-11), so its group is not a zero_weights group. A
//   group with no `select` (no member valid apart from this check) is not checked (§3.1).
// - `empty_match` is checked for a trigger "whose pattern and flags follow these rules (flags that fail the schema
//   don't)" (§6.2; was R6-13): a `pattern` that passes `regex_pattern` and `flags` absent or a string of allowed
//   letters (`imsu`), none repeated. Non-string flags, or flags such as `g`, give no lint.
//
// Readings (rp-core; R4-5 from the lead's rulings for Lore 0.1 revision 2, R7-n above for revision 5/6):
// - R4-5: parents resolve over every entry of the book with a string id as written (valid or not, enabled or not), so
//   a parent naming a duplicated id is not unknown. `parent_cycle` is reported for each entry ON a cycle (a
//   self-parent counts); an entry whose chain only leads into a cycle gets none.
// Groups and lints are computed over the members the checker can see: the books passed in one call.

import loreSchemaJson from './schema-0.1.json' with { type: 'json' };
import { compileError, repeatCountError, translatePattern } from '../preset/logic/functions.ts';
import { compareCodePoints } from '../preset/logic/values.ts';
import { RESERVED_MEMBER_NAMES } from '../preset/load.ts';
import { checkPortable } from '../preset/regex/portable.ts';
import { compileSchema, isObject, pointerToken, type SchemaError } from '../preset/schema.ts';

/** The checks `lore.invalid` names (Lore §6.8). */
export type LoreInvalidCheck = 'schema' | 'reserved_name' | 'duplicate_id' | 'regex_pattern' | 'window_range' | 'zero_weights';
/** The checks `lore.lint` names (Lore §6.8). */
export type LoreLintCheck = 'unknown_parent' | 'parent_cycle' | 'group_select' | 'empty_match';

export type LoreDiagnostic = {
  code: 'lore.invalid' | 'lore.lint';
  level: 'error' | 'warning';
  check: LoreInvalidCheck | LoreLintCheck;
  /** An entry ref `<binding>/<id>`, or the binding id for a book-level finding or an entry without a usable id. */
  ref: string;
  /** The entry's position in `entries` (from 0), only for an entry without a usable id (§3.1, §6.8; L2-8). */
  index?: number;
  /** JSON pointer into the book of the first offending member (informative; conformance compares no path). */
  path?: string;
  message: string;
};

/** Why one entry is invalid. */
export type LoreEntryFinding = {
  /** The failed checks, in the order of INVALID_ORDER, each once. */
  checks: LoreInvalidCheck[];
  /** For `regex_pattern`: the failing trigger patterns as written, in trigger order, each once. */
  regexErrors: string[];
};

export type LoreBookCheck = {
  binding: string;
  rank: number;
  /** False when the book fails the schema outside `entries` or holds a reserved name outside an entry. */
  bound: boolean;
  /** The ref of each entry, by index: `<binding>/<id>`, or undefined for an entry without a usable id (§3.1). */
  refs: (string | undefined)[];
  /** Invalid entries by index; an index not here is valid. Empty for an unbound book. */
  invalid: Map<number, LoreEntryFinding>;
};

export type LoreGroupInfo = {
  /** The group's `select` (§3.1, §6 step 6). A group with no member valid apart from zero_weights is not listed. */
  select: string;
  /** Its valid members (valid apart from `zero_weights`), in (binding rank, binding id, entry id) order. */
  members: string[];
};

export type LoreCheckResult = {
  books: LoreBookCheck[];
  diagnostics: LoreDiagnostic[];
  /** Groups by groupKey(). */
  groups: Map<string, LoreGroupInfo>;
};

export type LoreBookInput = { binding: string; rank: number; doc: unknown };

const INVALID_ORDER: readonly LoreInvalidCheck[] = ['schema', 'reserved_name', 'duplicate_id', 'regex_pattern', 'window_range', 'zero_weights'];
const LINT_ORDER: readonly LoreLintCheck[] = ['unknown_parent', 'parent_cycle', 'group_select', 'empty_match'];

const BOOK_SCHEMA = compileSchema(loreSchemaJson);
const ENTRY_SCHEMA = compileSchema({ $defs: (loreSchemaJson as { $defs: unknown }).$defs, $ref: '#/$defs/Entry' });

type Obj = Record<string, unknown>;

/** The key of a group: its scope (a namespace, or the binding of a book without one) and its name, after NFC (§6.6). */
export function groupKey(namespace: string | undefined, binding: string, name: string): string {
  const scope = namespace !== undefined ? `ns:${namespace.normalize('NFC')}` : `b:${binding}`;
  return `${scope}\u0001${name.normalize('NFC')}`;
}

/** An entry's usable id: a non-empty string (§3.1). */
const usableId = (e: unknown): string | undefined => (isObject(e) && typeof e.id === 'string' && e.id !== '' ? e.id : undefined);

const schemaMessage = (errors: SchemaError[]): string => {
  const e = errors[0]!;
  return `${e.path === '' ? 'the value' : e.path} ${e.message}`;
};

/**
 * Why a regex trigger fails `regex_pattern` (Lore §6.2, Preset §7.5, §10.4), or undefined when it is allowed. The
 * order fixes only the message: a repeated flag, ES syntax with `u` (the trigger's own flags never change validity),
 * the braced-quantifier rules (repeatCountError, shared with `matches()`), lookaround and backreferences, then the
 * portable profile checked as `matches()` checks it (a pattern whose flags are `u`). Which letters are allowed is the
 * schema's (§3.1, §6.2; was R4-11) and is not looked at here; a repeated letter is, whatever the letter (R7-1: `gg` and
 * `iiv` fail both checks).
 */
export function loreRegexProblem(pattern: string, flags = ''): string | undefined {
  const seen = new Set<string>();
  for (const f of flags) {
    if (seen.has(f)) return `the flag "${f}" is repeated`;
    seen.add(f);
  }
  const err = compileError(pattern);
  if (err !== undefined) return `the pattern does not compile: ${err}`;
  const rc = repeatCountError(pattern);
  if (rc) {
    return rc.reason === 'count_too_large'
      ? `${rc.detail}: a braced quantifier allows at most 1,000`
      : `${rc.detail}: nested braced quantifiers allow a product of at most 1,000`;
  }
  const t = translatePattern(pattern);
  if (!t.ok && t.reason === 'needs_backtracking') return `the pattern uses ${t.detail}, which is not allowed`;
  const p = checkPortable(pattern, { kind: 'capture', flags: 'u' });
  if (!p.portable) return `the pattern is not portable (${p.reasons.map((r) => (r.rule === 'syntax' ? `syntax: ${r.message}` : `rule ${r.rule}: ${r.message}`)).join('; ')})`;
  return undefined;
}

type Draft = {
  binding: string;
  rank: number;
  doc: Obj;
  bound: boolean;
  refs: (string | undefined)[];
  ids: (string | undefined)[];
  entries: unknown[];
  /** entry index → check → first path and message */
  found: Map<number, Map<LoreInvalidCheck, { path?: string; message: string }>>;
  regexErrors: Map<number, string[]>;
  /** entry index → lint check → message and (informative) path */
  lints: Map<number, Map<LoreLintCheck, { path: string; message: string }>>;
  book: { check: LoreInvalidCheck; path?: string; message: string }[];
  namespace: string | undefined;
};

const addFound = (d: Draft, i: number, check: LoreInvalidCheck, message: string, path?: string): void => {
  const m = d.found.get(i) ?? d.found.set(i, new Map()).get(i)!;
  if (!m.has(check)) m.set(check, { ...(path !== undefined ? { path } : {}), message });
};
/** One lint per (entry, check) (§6.8); `path` defaults to the entry. */
const addLint = (d: Draft, i: number, check: LoreLintCheck, message: string, path = `/entries/${i}`): void => {
  const m = d.lints.get(i) ?? d.lints.set(i, new Map()).get(i)!;
  if (!m.has(check)) m.set(check, { path, message });
};
/** An entry's label in messages: its id, or `#<index>` without one. */
const label = (d: Draft, i: number): string => d.ids[i] ?? `#${i}`;

/**
 * Lore §6.2 `empty_match`: whether a regex trigger that passes `regex_pattern` (and whose flags are a subset of
 * `imsu`, none repeated: §6.2 "flags that fail the schema don't", was R6-13) finds a match in "" when run with its
 * flags plus `u`, as ECMAScript runs it.
 */
export function matchesEmpty(pattern: string, flags = ''): boolean {
  if (!/^[imsu]*$/.test(flags) || loreRegexProblem(pattern, flags) !== undefined) return false;
  try {
    return new RegExp(pattern, flags.includes('u') ? flags : `${flags}u`).test('');
  } catch {
    return false;
  }
}

/** Book-level schema and reserved names; per entry: schema, reserved names, ids, regex triggers, window. */
function checkOne(input: LoreBookInput): Draft {
  const doc = isObject(input.doc) ? input.doc : {};
  const entries = isObject(input.doc) && Array.isArray(input.doc.entries) ? (input.doc.entries as unknown[]) : [];
  const ids = entries.map(usableId);
  const d: Draft = {
    binding: input.binding,
    rank: input.rank,
    doc,
    bound: true,
    refs: ids.map((id) => (id === undefined ? undefined : `${input.binding}/${id}`)),
    ids,
    entries,
    found: new Map(),
    regexErrors: new Map(),
    lints: new Map(),
    book: [],
    namespace: undefined,
  };

  // §3.1: the book outside `entries`.
  const outside = isObject(input.doc) && Array.isArray(input.doc.entries) ? { ...input.doc, entries: [] } : input.doc;
  const bookErrors = BOOK_SCHEMA.validate(outside);
  if (bookErrors.length) d.book.push({ check: 'schema', path: bookErrors[0]!.path, message: schemaMessage(bookErrors) });

  // §3.2: reserved member names at any depth, except inside book.state and activation.when.
  const walk = (v: unknown, path: string, entry: number | undefined): void => {
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, `${path}/${i}`, entry === undefined && path === '/entries' ? i : entry));
      return;
    }
    if (!isObject(v)) return;
    for (const [k, x] of Object.entries(v)) {
      const at = `${path}/${pointerToken(k)}`;
      if (at === '/book/state' || (entry !== undefined && at === `/entries/${entry}/activation/when`)) continue;
      if (RESERVED_MEMBER_NAMES.has(k)) {
        const message = `The member name "${k}" is reserved for connection data, which a lorebook must not hold (Lore §3.2).`;
        if (entry === undefined) {
          if (!d.book.some((b) => b.check === 'reserved_name')) d.book.push({ check: 'reserved_name', path: at, message });
        } else addFound(d, entry, 'reserved_name', message, at);
      }
      walk(x, at, entry);
    }
  };
  walk(input.doc, '', undefined);

  if (d.book.length) {
    // §3.1 (L2-11): an unbound book's entries are not checked, so a reserved name the walk found inside an entry is
    // not reported either; only the book-level findings are.
    d.bound = false;
    d.found.clear();
    return d;
  }
  const meta = isObject(doc.book) ? doc.book : {};
  d.namespace = typeof meta.namespace === 'string' ? meta.namespace : undefined;

  // Per entry: schema, window_range, regex_pattern.
  entries.forEach((e, i) => {
    const errs = ENTRY_SCHEMA.validate(e);
    if (errs.length) addFound(d, i, 'schema', schemaMessage(errs), `/entries/${i}${errs[0]!.path}`);
    if (!isObject(e)) return;
    const a = isObject(e.activation) ? e.activation : undefined;
    if (!a) return;
    if (isObject(a.window) && typeof a.window.min_messages === 'number' && typeof a.window.max_messages === 'number' && a.window.min_messages > a.window.max_messages) {
      addFound(d, i, 'window_range', `window.min_messages (${a.window.min_messages}) is greater than max_messages (${a.window.max_messages})`, `/entries/${i}/activation/window`);
    }
    if (Array.isArray(a.triggers)) {
      const failing: string[] = [];
      (a.triggers as unknown[]).forEach((t, k) => {
        if (!isObject(t) || t.type !== 'regex' || typeof t.pattern !== 'string') return;
        // R7-2: flags that fail the schema do not exempt the pattern (non-string flags are read as none).
        const flags = typeof t.flags === 'string' ? t.flags : '';
        const why = loreRegexProblem(t.pattern, flags);
        if (why === undefined) {
          // §6.2 `empty_match`: at the first trigger that matches "" (one lint per entry); flags that are present but
          // not a string fail the schema, so they give no lint (§6.2 since revision 5; was R6-13).
          if ((t.flags === undefined || typeof t.flags === 'string') && matchesEmpty(t.pattern, flags)) addLint(d, i, 'empty_match', `Regex trigger ${k} finds a match in the empty string (Lore §6.2).`, `/entries/${i}/activation/triggers/${k}`);
          return;
        }
        addFound(d, i, 'regex_pattern', `Regex trigger ${k}: ${why} (Lore §6.2).`, `/entries/${i}/activation/triggers/${k}`);
        if (!failing.includes(t.pattern)) failing.push(t.pattern);
      });
      if (failing.length) d.regexErrors.set(i, failing);
    }
  });

  // duplicate_id: every entry that shares an id (whatever else is wrong with it).
  const byId = new Map<string, number[]>();
  ids.forEach((id, i) => id !== undefined && (byId.get(id) ?? byId.set(id, []).get(id)!).push(i));
  for (const [id, is] of byId) if (is.length > 1) for (const i of is) addFound(d, i, 'duplicate_id', `${is.length} entries share the id "${id}" (Lore §3.1).`, `/entries/${i}/id`);

  // LS-46 lints: parents over every entry with a usable id (R4-5).
  const parents = entries.map((e) => (isObject(e) && typeof e.parent === 'string' ? e.parent : undefined));
  const succ = parents.map((p) => (p === undefined ? [] : (byId.get(p) ?? [])));
  parents.forEach((p, i) => {
    if (p === undefined) return;
    if (!byId.has(p)) {
      addLint(d, i, 'unknown_parent', `parent "${p}" names no entry of the book; the parent is ignored (Lore §3.1).`);
      return;
    }
    // On a cycle iff the entry can reach itself through parents.
    const seen = new Set<number>();
    const todo = [...succ[i]!];
    while (todo.length) {
      const j = todo.pop()!;
      if (j === i) {
        addLint(d, i, 'parent_cycle', `the parents of "${label(d, i)}" form a cycle; the parent is ignored (Lore §3.1).`);
        break;
      }
      if (seen.has(j)) continue;
      seen.add(j);
      todo.push(...succ[j]!);
    }
  });
  return d;
}

/**
 * Checks the books of one run together (groups span the books of a namespace). Book order is the input order;
 * `rank` is the binding rank (§6.5).
 */
export function checkLoreBooks(inputs: readonly LoreBookInput[]): LoreCheckResult {
  const drafts = inputs.map(checkOne);

  // Groups (§6 step 6, §3.1 zero_weights). Members: entries of bound books whose group names list the group, valid or
  // not; `valid` means valid so far, i.e. apart from zero_weights. A non-number weight counts as 100 (§3.1 since
  // revision 5; was R6-11).
  type Member = { d: Draft; i: number; id: string | undefined; valid: boolean; select: string; weight: number };
  const groups = new Map<string, { namespaced: boolean; members: Member[] }>();
  for (const d of drafts) {
    if (!d.bound) continue;
    d.entries.forEach((e, i) => {
      if (!isObject(e) || !isObject(e.activation)) return;
      const g = e.activation.group;
      if (!isObject(g) || !Array.isArray(g.names)) return;
      const m: Member = {
        d,
        i,
        id: d.ids[i],
        valid: !d.found.has(i),
        select: typeof g.select === 'string' ? g.select : 'weight',
        weight: typeof g.weight === 'number' ? g.weight : 100,
      };
      for (const n of new Set((g.names as unknown[]).filter((x): x is string => typeof x === 'string').map((x) => groupKey(d.namespace, d.binding, x)))) {
        const slot = groups.get(n) ?? groups.set(n, { namespaced: d.namespace !== undefined, members: [] }).get(n)!;
        slot.members.push(m);
      }
    });
  }
  // (binding rank, binding id, entry id); an id-less member (never valid) sorts last, by book and index.
  const order = (x: Member, y: Member): number =>
    Number(x.id === undefined) - Number(y.id === undefined) ||
    x.d.rank - y.d.rank ||
    compareCodePoints(x.d.binding, y.d.binding) ||
    (x.id !== undefined && y.id !== undefined ? compareCodePoints(x.id, y.id) : x.i - y.i);
  const info = new Map<string, LoreGroupInfo>();
  const zero: Member[] = [];
  for (const [key, g] of groups) {
    g.members.sort(order);
    const valid = g.members.filter((m) => m.valid);
    // §6 step 6: no member valid apart from zero_weights, no select: nothing to differ from, and no zero_weights.
    if (!valid.length) continue;
    const select = valid[0]!.select;
    info.set(key, { select, members: valid.map((m) => m.d.refs[m.i]!) });
    const name = key.slice(key.indexOf('\u0001') + 1);
    for (const m of g.members) {
      if (m.select !== select) addLint(m.d, m.i, 'group_select', `group "${name}": select "${m.select}" differs from "${select}", the select of its first valid member (Lore §6 step 6).`, `/entries/${m.i}`);
    }
    // §3.1 (L3-11; R5-2 superseded): every member, valid or not, has weight exactly 0; then every member gets it.
    if (!g.namespaced && select === 'weight' && g.members.every((m) => m.weight === 0)) zero.push(...g.members);
  }
  for (const m of zero) addFound(m.d, m.i, 'zero_weights', 'every member of a weighted group has weight 0 (Lore §3.1).', `/entries/${m.i}/activation/group`);

  // Results and diagnostics: per book, book-level findings, then per entry (invalid checks, then lints). An entry
  // without a usable id is named by the binding and its index (§3.1, §6.8), for its lints too.
  const who = (d: Draft, i: number): { ref: string; index?: number } => (d.refs[i] !== undefined ? { ref: d.refs[i]! } : { ref: d.binding, index: i });
  const diagnostics: LoreDiagnostic[] = [];
  const books: LoreBookCheck[] = drafts.map((d) => {
    for (const b of d.book) diagnostics.push({ code: 'lore.invalid', level: 'error', check: b.check, ref: d.binding, ...(b.path !== undefined ? { path: b.path } : {}), message: b.message });
    const invalid = new Map<number, LoreEntryFinding>();
    for (let i = 0; i < d.entries.length; i++) {
      const f = d.found.get(i);
      if (f) {
        const checks = INVALID_ORDER.filter((c) => f.has(c));
        invalid.set(i, { checks, regexErrors: f.has('regex_pattern') ? (d.regexErrors.get(i) ?? []) : [] });
        for (const c of checks) {
          const x = f.get(c)!;
          diagnostics.push({ code: 'lore.invalid', level: 'error', check: c, ...who(d, i), ...(x.path !== undefined ? { path: x.path } : {}), message: x.message });
        }
      }
      // §6.8 (since Lore 0.1 revision 3): a lint is reported whether or not the entry is invalid for another reason.
      const l = d.lints.get(i);
      if (l) for (const c of LINT_ORDER) if (l.has(c)) diagnostics.push({ code: 'lore.lint', level: 'warning', check: c, ...who(d, i), ...l.get(c)! });
    }
    return { binding: d.binding, rank: d.rank, bound: d.bound, refs: d.refs, invalid };
  });
  return { books, diagnostics, groups: info };
}

/** One book on its own (binding rank 0). */
export function checkLoreBook(doc: unknown, binding: string): LoreCheckResult {
  return checkLoreBooks([{ binding, rank: 0, doc }]);
}
