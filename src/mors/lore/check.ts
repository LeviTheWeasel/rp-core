// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 (revision 2) static validation: the schema, the static checks of §3.1, the reserved connection names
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
// - Lints (LS-46, LS-8): `unknown_parent`, `parent_cycle`, `group_select`, level warning; they never touch validity,
//   and only valid entries get them (R4-19).
// - Levels: `lore.invalid` is an error, `lore.lint` a warning (§6.8; D4-2).
//
// Readings (rp-core, 2026-12-23; the lead's rulings for Lore 0.1 revision 2):
// - R4-4: an unbound book takes no further part: its entries are not checked, get no decisions and no diagnostics
//   of their own; only its book-level findings are reported.
// - R4-5: parents resolve over every entry of the book with a string id as written (valid or not, enabled or not), so
//   a parent naming a duplicated id is not unknown. `parent_cycle` is reported for each entry ON a cycle (a
//   self-parent counts); an entry whose chain only leads into a cycle gets none.
// - R4-6: one `lore.invalid` per (entry, check): a reserved name that is also a schema failure gives both findings
//   (different checks); two reserved names in one entry give one `reserved_name` finding (at the first path). A
//   book-level finding likewise counts once per (book, check).
// - R4-7: an entry with no usable id (missing, not a string, or empty) has the ref `<binding>/#<index>`.
// - R4-8: a group's effective `select` is the `select` of its first member, in (binding rank, binding id, entry id)
//   order, that is valid apart from `zero_weights` (§6 step 6 and §3.1 depend on each other; this breaks the loop).
//   `zero_weights` applies only to a group of a book without a namespace whose effective `select` is `weight`, when
//   the weights of those members total 0; a one-member group with weight 0 is invalid by the letter of §3.1.
// - R4-9: `group_select` is one lint per member whose `select` differs from its group's effective one, with that
//   member's ref (once per entry, whatever the number of groups).
// - R4-10: an entry both disabled and invalid is invalid (it never enters the run).
// - R4-11: a repeated regex flag fails `regex_pattern`, and its pattern is listed in `regex_errors`. A flag outside
//   `imsu` is a schema failure, and the schema check alone looks at which letters are allowed; a repeated one (even
//   `gg`) is still a repeated flag, so `gg` fails both checks (one finding per check, R4-6).
// - R4-19: lints are reported for valid entries only (§6.8: a lint is "a finding that leaves the entry valid"): an
//   invalid entry (a `zero_weights` member included) gets no `unknown_parent`, `parent_cycle` or `group_select`. It
//   still counts as a parent target (R4-5) and as a cycle member for the valid entries on the cycle.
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
export type LoreLintCheck = 'unknown_parent' | 'parent_cycle' | 'group_select';

export type LoreDiagnostic = {
  code: 'lore.invalid' | 'lore.lint';
  level: 'error' | 'warning';
  check: LoreInvalidCheck | LoreLintCheck;
  /** An entry ref `<binding>/<id>`, or the binding id for a book-level finding. */
  ref: string;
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
  /** The ref of each entry, by index: `<binding>/<id>`, or `<binding>/#<index>` without a usable id (R4-7). */
  refs: string[];
  /** Invalid entries by index; an index not here is valid. Empty for an unbound book. */
  invalid: Map<number, LoreEntryFinding>;
};

export type LoreGroupInfo = {
  /** The effective `select` (R4-8). */
  select: string;
  /** The members counted for it, in (binding rank, binding id, entry id) order. */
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
const LINT_ORDER: readonly LoreLintCheck[] = ['unknown_parent', 'parent_cycle', 'group_select'];

const BOOK_SCHEMA = compileSchema(loreSchemaJson);
const ENTRY_SCHEMA = compileSchema({ $defs: (loreSchemaJson as { $defs: unknown }).$defs, $ref: '#/$defs/Entry' });

type Obj = Record<string, unknown>;

/** The key of a group: its scope (a namespace, or the binding of a book without one) and its name, after NFC (§6.6). */
export function groupKey(namespace: string | undefined, binding: string, name: string): string {
  const scope = namespace !== undefined ? `ns:${namespace.normalize('NFC')}` : `b:${binding}`;
  return `${scope}\u0001${name.normalize('NFC')}`;
}

/** An entry's usable id: a non-empty string (R4-7). */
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
 * schema's (R4-11) and is not looked at here; a repeated letter is, whatever the letter (`gg` fails both checks).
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
  refs: string[];
  ids: (string | undefined)[];
  entries: unknown[];
  /** entry index → check → first path and message */
  found: Map<number, Map<LoreInvalidCheck, { path?: string; message: string }>>;
  regexErrors: Map<number, string[]>;
  lints: Map<number, Map<LoreLintCheck, string>>;
  book: { check: LoreInvalidCheck; path?: string; message: string }[];
  namespace: string | undefined;
};

const addFound = (d: Draft, i: number, check: LoreInvalidCheck, message: string, path?: string): void => {
  const m = d.found.get(i) ?? d.found.set(i, new Map()).get(i)!;
  if (!m.has(check)) m.set(check, { ...(path !== undefined ? { path } : {}), message });
};
const addLint = (d: Draft, i: number, check: LoreLintCheck, message: string): void => {
  const m = d.lints.get(i) ?? d.lints.set(i, new Map()).get(i)!;
  if (!m.has(check)) m.set(check, message);
};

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
    refs: ids.map((id, i) => `${input.binding}/${id ?? `#${i}`}`),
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
    d.bound = false;
    return d; // R4-4: nothing of an unbound book's entries is checked or reported.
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
        const why = loreRegexProblem(t.pattern, typeof t.flags === 'string' ? t.flags : '');
        if (why === undefined) return;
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
        addLint(d, i, 'parent_cycle', `the parents of "${d.ids[i] ?? `#${i}`}" form a cycle; the parent is ignored (Lore §3.1).`);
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

  // Groups (§6 step 6, §3.1 zero_weights; R4-8, R4-9). Members: entries of bound books, valid so far.
  type Member = { d: Draft; i: number; id: string; select: string; weight: number };
  const groups = new Map<string, { namespaced: boolean; members: Member[] }>();
  for (const d of drafts) {
    if (!d.bound) continue;
    d.entries.forEach((e, i) => {
      if (d.found.has(i) || !isObject(e) || !isObject(e.activation)) return;
      const g = e.activation.group;
      if (!isObject(g) || !Array.isArray(g.names)) return;
      const m: Member = {
        d,
        i,
        id: d.ids[i]!,
        select: typeof g.select === 'string' ? g.select : 'weight',
        weight: typeof g.weight === 'number' ? g.weight : 100,
      };
      for (const n of new Set((g.names as unknown[]).filter((x): x is string => typeof x === 'string').map((x) => groupKey(d.namespace, d.binding, x)))) {
        const slot = groups.get(n) ?? groups.set(n, { namespaced: d.namespace !== undefined, members: [] }).get(n)!;
        slot.members.push(m);
      }
    });
  }
  const order = (x: Member, y: Member): number => x.d.rank - y.d.rank || compareCodePoints(x.d.binding, y.d.binding) || compareCodePoints(x.id, y.id);
  const info = new Map<string, LoreGroupInfo>();
  const zero: Member[] = [];
  for (const [key, g] of groups) {
    g.members.sort(order);
    const select = g.members[0]!.select;
    info.set(key, { select, members: g.members.map((m) => m.d.refs[m.i]!) });
    const name = key.slice(key.indexOf('\u0001') + 1);
    for (const m of g.members) {
      if (m.select !== select) addLint(m.d, m.i, 'group_select', `group "${name}": select "${m.select}" differs from "${select}", the select of its first valid member (Lore §6 step 6).`);
    }
    if (!g.namespaced && select === 'weight' && g.members.reduce((s, m) => s + m.weight, 0) === 0) zero.push(...g.members);
  }
  for (const m of zero) addFound(m.d, m.i, 'zero_weights', 'every member of a weighted group has weight 0 (Lore §3.1).', `/entries/${m.i}/activation/group`);

  // Results and diagnostics: per book, book-level findings, then per entry (invalid checks, then lints).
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
          diagnostics.push({ code: 'lore.invalid', level: 'error', check: c, ref: d.refs[i]!, ...(x.path !== undefined ? { path: x.path } : {}), message: x.message });
        }
      }
      // R4-19: a lint is a finding that leaves the entry valid (§6.8), so an invalid entry gets none: it never runs,
      // and its parent or select cannot matter.
      const l = f ? undefined : d.lints.get(i);
      if (l) for (const c of LINT_ORDER) if (l.has(c)) diagnostics.push({ code: 'lore.lint', level: 'warning', check: c, ref: d.refs[i]!, path: `/entries/${i}`, message: l.get(c)! });
    }
    return { binding: d.binding, rank: d.rank, bound: d.bound, refs: d.refs, invalid };
  });
  return { books, diagnostics, groups: info };
}

/** One book on its own (binding rank 0). */
export function checkLoreBook(doc: unknown, binding: string): LoreCheckResult {
  return checkLoreBooks([{ binding, rank: 0, doc }]);
}
