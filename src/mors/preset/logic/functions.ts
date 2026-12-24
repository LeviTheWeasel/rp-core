// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The functions of MORS Logic (MORS Preset 0.1 spec §7.5 and §7.7, vendored at MORS c9710e5, revision 5; lead's note D-272).
// Every function is pure except the random ones, which take draws from the shared stream through the context. A
// wrong number of arguments is a load error (parse.ts checks FUNCTION_ARITY); a wrong argument type at run time
// returns null and reports `logic.type`.
//
// Revision items: `keys` is sorted by UTF-16 code units (G17); `get(map, key, d?)` takes a map only, so a list is
// a wrong-type argument (null + `logic.type`, not `d`; N-7.5-2); dice notation is `^N?dS([+-]M)?$`, an omitted
// N meaning 1 (`d6` = `1d6`; N-7.7-1).
// Edge rules where §7.5 is silent (rp-core readings, each a feedback item): `round` is half away from zero and
// `digits` may be negative; `split(s, '')` splits into code points; `slice` adds the length to negative
// indices and then clamps; `lower`/`upper` are locale-independent; `trim` trims ECMAScript whitespace;
// `replace(s, '', b)` returns `s`; `get(map, key, d)` returns `d` only when the key is absent; `min`/`max` take
// numbers or one list and give null when empty; `choice_text` skips choices without `text`; `len` of a number or
// bool is null. Degenerate random calls (`random()`, `random([])`, `pick([], k)`, `weighted` with mismatched
// lengths, a negative weight or a zero total, `randint` with lo > hi or non-integers, `roll` with bad notation,
// N > 100, S > 1000 or a modifier above 1000 (rev3, D-2)) consume no draw and return null with `logic.type`. A die maps u to 1 + floor(u·S).
//
// `matches(s, pattern)` is an ECMAScript test with the `u` flag. It must answer synchronously and never hang,
// so it runs on re2js (linear time): the pattern is first checked with the ECMAScript parser, then translated
// to RE2 syntax with ECMAScript's meaning (`.`, `\s`, `\u{…}`, `[^]`, named groups); for a yes/no test the
// two engines agree on every pattern that translates. §7.5 allows no lookaround and no backreferences: a literal
// pattern that uses them is a load error (parse.ts, N-7.5-1); a computed one returns false with `logic.type` and
// `data.reason: "needs_backtracking"`. Since rev3 (N-7.5-4) §7.5 also allows no number above 1,000 in a braced
// quantifier (`{m}`, `{m,}`, `{m,n}`, leading zeros ignored; transforms and captures keep §10.4's 1,000,000), and
// since rev 4 (D-RE2) no product of counts above 1,000 along a chain of nested braced quantifiers (repeatCountError,
// shared with the Lore static check; §7.5 rev 5 states the old readings R4-15): a literal pattern is a load error (`logic.parse` at the
// literal), a computed one false with `logic.type` and `data.reason` `count_too_large` or `product_too_large`. The
// matcher is re2js (linear), so the time budget §7.5 asks of a backtracking matcher does not apply.

import { RE2JS } from 're2js';
import { CHOICE_SEPARATOR_DEFAULT } from '../types.ts';
import {
  asNumber,
  equals,
  isList,
  isMap,
  keysByUtf16,
  mapGet,
  OUTPUT_LIMIT_BYTES,
  outputText,
  truthy,
  typeName,
  weight,
  type Value,
} from './values.ts';

/** The ECMAScript (flag `u`) compile error of a pattern, or undefined when it compiles. */
export function compileError(pattern: string): string | undefined {
  try {
    new RegExp(pattern, 'u');
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Arity of each function: `min` arguments, at most `max` (undefined = no upper bound). */
export const FUNCTION_ARITY: Readonly<Record<string, { min: number; max?: number }>> = {
  len: { min: 1, max: 1 },
  has: { min: 1, max: 1 },
  default: { min: 2, max: 2 },
  lower: { min: 1, max: 1 },
  upper: { min: 1, max: 1 },
  trim: { min: 1, max: 1 },
  contains: { min: 2, max: 2 },
  starts_with: { min: 2, max: 2 },
  ends_with: { min: 2, max: 2 },
  replace: { min: 3, max: 3 },
  matches: { min: 2, max: 2 },
  split: { min: 2, max: 2 },
  join: { min: 2, max: 2 },
  number: { min: 1, max: 1 },
  text: { min: 1, max: 1 },
  round: { min: 1, max: 2 },
  min: { min: 1 },
  max: { min: 1 },
  abs: { min: 1, max: 1 },
  push: { min: 2, max: 2 },
  remove: { min: 2, max: 2 },
  slice: { min: 2, max: 3 },
  keys: { min: 1, max: 1 },
  get: { min: 2, max: 3 },
  choice_label: { min: 2, max: 2 },
  choice_text: { min: 1, max: 1 },
  random: { min: 0 },
  weighted: { min: 2, max: 2 },
  randint: { min: 2, max: 2 },
  roll: { min: 1, max: 1 },
  pick: { min: 2, max: 2 },
};

/** A choice option as `choice_label` / `choice_text` need it. */
export type ChoiceInfo = {
  choices: ReadonlyArray<{ value: string; label: string; text?: string }>;
  /** Joins `choice_text` of several selections; default "\n\n". */
  separator?: string;
};

/** What a function call may use from the evaluator. */
export interface FnContext {
  /** Reports `logic.type` at `pos` (the call's offset). */
  warn(pos: number, message: string, data?: Record<string, unknown>): void;
  /** Takes the next draw (throws the evaluator's limit error past 10 000); `done` records the result. */
  draw(fn: string, pos: number): { u: number; done(result: Value): void };
  /** The value stored under a pick key (staged or committed), or undefined. */
  pickGet(key: string): Value | undefined;
  /** Stages a pick. */
  pickSet(key: string, value: Value, pos: number): void;
  /** Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: the pick map answered. */
  pickHeld?(key: string, value: Value, pos: number): void;
  /** The choice option with this id, or undefined. */
  choice(id: string): ChoiceInfo | undefined;
  /** The effective value of an option (`opt.<id>`). */
  optValue(id: string): Value;
  /** Optional portable-profile check (§10.4) for `matches` patterns. */
  isPortable?: (pattern: string) => boolean;
  /** Throws the evaluator's size limit error when a built value is too large. */
  checkSize(v: Value): Value;
}

/** Arguments as the implementations see them; missing optional arguments are undefined at run time. */
type Args = [Value, Value, Value, ...Value[]];
type Fn = (args: Args, ctx: FnContext, pos: number) => Value;

const bad = (ctx: FnContext, pos: number, fn: string, what: string): null => {
  ctx.warn(pos, `${fn}(): ${what}`);
  return null;
};

const str = (v: unknown): v is string => typeof v === 'string';

/** Integer value of a number or numeric string, else undefined. */
function asInt(v: Value): number | undefined {
  const n = asNumber(v);
  return n !== undefined && Number.isInteger(n) ? n : undefined;
}

function codePoints(s: string): string[] {
  return Array.from(s);
}

function round(n: number, digits: number): number {
  if (!Number.isFinite(n)) return n;
  const sign = n < 0 ? -1 : 1;
  const a = Math.abs(n);
  if (digits >= 0) {
    if (digits > 100 || a >= 1e21) return n;
    // toFixed rounds the exact binary value and takes the larger candidate on a tie: half away from zero on |n|.
    return sign * Number(a.toFixed(digits));
  }
  const f = 10 ** -digits;
  if (!Number.isFinite(f)) return 0;
  return sign * Math.round(a / f) * f || 0;
}

function sliceIndex(i: number, len: number): number {
  const j = i < 0 ? i + len : i;
  return Math.min(Math.max(j, 0), len);
}

const IMPL: Record<string, Fn> = {
  len([x], ctx, pos) {
    if (x === null) return 0;
    if (str(x)) return codePoints(x).length;
    if (isList(x)) return x.length;
    if (isMap(x)) return Object.keys(x).length;
    return bad(ctx, pos, 'len', `cannot measure a ${typeName(x)}`);
  },
  has([x]) {
    return truthy(x as Value);
  },
  lower([s], ctx, pos) {
    return str(s) ? s.toLowerCase() : bad(ctx, pos, 'lower', `expected a string, got ${typeName(s)}`);
  },
  upper([s], ctx, pos) {
    return str(s) ? s.toUpperCase() : bad(ctx, pos, 'upper', `expected a string, got ${typeName(s)}`);
  },
  trim([s], ctx, pos) {
    return str(s) ? s.trim() : bad(ctx, pos, 'trim', `expected a string, got ${typeName(s)}`);
  },
  contains([s, t], ctx, pos) {
    return str(s) && str(t) ? s.includes(t) : bad(ctx, pos, 'contains', 'expected two strings');
  },
  starts_with([s, t], ctx, pos) {
    return str(s) && str(t) ? s.startsWith(t) : bad(ctx, pos, 'starts_with', 'expected two strings');
  },
  ends_with([s, t], ctx, pos) {
    return str(s) && str(t) ? s.endsWith(t) : bad(ctx, pos, 'ends_with', 'expected two strings');
  },
  replace([s, a, b], ctx, pos) {
    if (!str(s) || !str(a) || !str(b)) return bad(ctx, pos, 'replace', 'expected three strings');
    if (a === '') return s;
    // Size first: the result must not be built when it would pass the limit.
    let count = 0;
    for (let i = s.indexOf(a); i !== -1; i = s.indexOf(a, i + a.length)) count++;
    if (s.length + count * (b.length - a.length) > OUTPUT_LIMIT_BYTES) return ctx.checkSize('x'.repeat(OUTPUT_LIMIT_BYTES + 1));
    return ctx.checkSize(s.split(a).join(b));
  },
  matches([s, p], ctx, pos) {
    if (!str(s) || !str(p)) return bad(ctx, pos, 'matches', 'expected a string and a pattern string');
    return testPattern(s, p, ctx, pos);
  },
  split([s, sep], ctx, pos) {
    if (!str(s) || !str(sep)) return bad(ctx, pos, 'split', 'expected two strings');
    return sep === '' ? codePoints(s) : s.split(sep);
  },
  join([list, sep], ctx, pos) {
    if (!isList(list) || !str(sep)) return bad(ctx, pos, 'join', 'expected a list and a separator string');
    let size = 0;
    const parts = list.map((x) => {
      const t = outputText(x);
      size += t.length + sep.length;
      if (size > OUTPUT_LIMIT_BYTES + sep.length) ctx.checkSize('x'.repeat(OUTPUT_LIMIT_BYTES + 1));
      return t;
    });
    return ctx.checkSize(parts.join(sep));
  },
  number([x]) {
    return asNumber(x as Value) ?? null;
  },
  text([x]) {
    return outputText(x as Value);
  },
  round([n, d], ctx, pos) {
    const v = asNumber(n as Value);
    if (v === undefined) return bad(ctx, pos, 'round', `expected a number, got ${typeName(n)}`);
    const digits = d === undefined ? 0 : asInt(d);
    if (digits === undefined) return bad(ctx, pos, 'round', 'digits must be an integer');
    return round(v, digits);
  },
  min(args, ctx, pos) {
    return extreme(args, ctx, pos, 'min', (a, b) => a < b);
  },
  max(args, ctx, pos) {
    return extreme(args, ctx, pos, 'max', (a, b) => a > b);
  },
  abs([n], ctx, pos) {
    const v = asNumber(n as Value);
    return v === undefined ? bad(ctx, pos, 'abs', `expected a number, got ${typeName(n)}`) : Math.abs(v);
  },
  push([list, x], ctx, pos) {
    if (!isList(list)) return bad(ctx, pos, 'push', `expected a list, got ${typeName(list)}`);
    return ctx.checkSize([...list, x as Value]);
  },
  remove([list, x], ctx, pos) {
    if (!isList(list)) return bad(ctx, pos, 'remove', `expected a list, got ${typeName(list)}`);
    return list.filter((y) => !equals(y, x as Value));
  },
  slice([list, start, end], ctx, pos) {
    if (!isList(list)) return bad(ctx, pos, 'slice', `expected a list, got ${typeName(list)}`);
    const s = asInt(start as Value);
    const e = end === undefined || end === null ? list.length : asInt(end);
    if (s === undefined || e === undefined) return bad(ctx, pos, 'slice', 'indices must be integers');
    return list.slice(sliceIndex(s, list.length), sliceIndex(e, list.length));
  },
  keys([m], ctx, pos) {
    return isMap(m) ? keysByUtf16(m) : bad(ctx, pos, 'keys', `expected a map, got ${typeName(m)}`);
  },
  get([c, key, d], ctx, pos) {
    // §7.5 `get(map, key, d?)`: a list (or anything else) is a wrong-type argument; use `list[i]` (N-7.5-2).
    if (!isMap(c)) return bad(ctx, pos, 'get', `expected a map, got ${typeName(c)}`);
    if (!str(key)) return bad(ctx, pos, 'get', 'a map key must be a string');
    const v = mapGet(c, key);
    return v === undefined ? (d === undefined ? null : d) : v;
  },
  choice_label([id, value], ctx, pos) {
    const opt = str(id) ? ctx.choice(id) : undefined;
    if (!opt) return bad(ctx, pos, 'choice_label', `no choice option ${JSON.stringify(id)}`);
    const c = str(value) ? opt.choices.find((ch) => ch.value === value) : undefined;
    return c ? c.label : bad(ctx, pos, 'choice_label', `option ${id} has no choice ${JSON.stringify(value)}`);
  },
  choice_text([id], ctx, pos) {
    const opt = str(id) ? ctx.choice(id) : undefined;
    if (!opt) return bad(ctx, pos, 'choice_text', `no choice option ${JSON.stringify(id)}`);
    const v = ctx.optValue(id as string);
    const selected = v === null ? [] : isList(v) ? v : [v];
    const texts = opt.choices.filter((c) => selected.some((s) => s === c.value) && c.text !== undefined).map((c) => c.text as string);
    return texts.join(opt.separator ?? CHOICE_SEPARATOR_DEFAULT);
  },
  random(args, ctx, pos) {
    const items = args.length === 1 && isList(args[0]) ? (args[0] as Value[]) : args;
    if (items.length === 0) return bad(ctx, pos, 'random', 'nothing to choose from (no draw taken)');
    const d = ctx.draw('random', pos);
    const r = items[Math.floor(d.u * items.length)] as Value;
    d.done(r);
    return r;
  },
  weighted([list, ws], ctx, pos) {
    if (!isList(list) || !isList(ws) || list.length !== ws.length || list.length === 0) {
      return bad(ctx, pos, 'weighted', 'expected a list and a weight list of the same non-zero length (no draw taken)');
    }
    const weights = ws.map((w) => asNumber(w));
    if (weights.some((w) => w === undefined || w < 0)) return bad(ctx, pos, 'weighted', 'weights must be non-negative numbers (no draw taken)');
    const total = (weights as number[]).reduce((a, b) => a + b, 0);
    if (!(total > 0) || !Number.isFinite(total)) return bad(ctx, pos, 'weighted', 'the weights sum to zero (no draw taken)');
    const d = ctx.draw('weighted', pos);
    const target = d.u * total;
    let acc = 0;
    let chosen = -1;
    for (let i = 0; i < list.length; i++) {
      acc += weights[i] as number;
      if (acc > target) {
        chosen = i;
        break;
      }
    }
    // Rounding can leave the running sum just under u·total: take the last element with a positive weight.
    if (chosen < 0) for (let i = list.length - 1; i >= 0; i--) if ((weights[i] as number) > 0) { chosen = i; break; }
    const r = list[chosen] as Value;
    d.done(r);
    return r;
  },
  randint([lo, hi], ctx, pos) {
    const a = asInt(lo as Value);
    const b = asInt(hi as Value);
    if (a === undefined || b === undefined) return bad(ctx, pos, 'randint', 'bounds must be integers (no draw taken)');
    if (a > b) return bad(ctx, pos, 'randint', 'lo is greater than hi (no draw taken)');
    if (!Number.isSafeInteger(b - a + 1)) return bad(ctx, pos, 'randint', 'the range is too large (no draw taken)');
    const d = ctx.draw('randint', pos);
    const r = a + Math.floor(d.u * (b - a + 1));
    d.done(r);
    return r;
  },
  roll([dice], ctx, pos) {
    // §7.7: `N` may be omitted for 1 (N-7.7-1).
    const m = str(dice) ? /^([0-9]*)d([0-9]+)(?:([+-])([0-9]+))?$/.exec(dice) : null;
    if (!m) return bad(ctx, pos, 'roll', `bad dice notation ${JSON.stringify(dice)} (no draw taken)`);
    const n = m[1] === '' ? 1 : Number(m[1]);
    const s = Number(m[2]);
    const mod = m[3] === undefined ? 0 : (m[3] === '-' ? -1 : 1) * Number(m[4]);
    // §7.7 (rev3, D-2): `0 ≤ M ≤ 1000`, read as |M| ≤ 1000 for either sign of the modifier.
    if (n < 1 || n > 100 || s < 1 || s > 1000 || !(Math.abs(mod) <= 1000)) {
      return bad(ctx, pos, 'roll', `dice out of range in ${JSON.stringify(dice)}: 1 ≤ N ≤ 100, 1 ≤ S ≤ 1000, M ≤ 1000 (no draw taken)`);
    }
    let total = mod;
    for (let i = 0; i < n; i++) {
      const d = ctx.draw('roll', pos);
      const face = 1 + Math.floor(d.u * s);
      d.done(face);
      total += face;
    }
    return total;
  },
  pick([list, key], ctx, pos) {
    if (!isList(list) || list.length === 0) return bad(ctx, pos, 'pick', 'expected a non-empty list (no draw taken)');
    if (!str(key)) return bad(ctx, pos, 'pick', 'the key must be a string (no draw taken)');
    const held = ctx.pickGet(key);
    if (held !== undefined && list.some((x) => equals(x, held))) {
      ctx.pickHeld?.(key, held, pos); // observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent.
      return held;
    }
    const d = ctx.draw('pick', pos);
    const r = list[Math.floor(d.u * list.length)] as Value;
    d.done(r);
    ctx.pickSet(key, r, pos);
    return r;
  },
};

function extreme(args: Value[], ctx: FnContext, pos: number, fn: string, better: (a: number, b: number) => boolean): Value {
  const items = args.length === 1 && isList(args[0]) ? (args[0] as Value[]) : args;
  if (items.length === 0) return null;
  let best: number | undefined;
  for (const x of items) {
    const n = asNumber(x);
    if (n === undefined) return bad(ctx, pos, fn, `expected numbers, got ${typeName(x)}`);
    if (best === undefined || better(n, best)) best = n;
  }
  return best as number;
}

/** Calls a (non-lazy) function with evaluated arguments. */
export function callFunction(fn: string, args: Value[], ctx: FnContext, pos: number): Value {
  const impl = Object.hasOwn(IMPL, fn) ? IMPL[fn] : undefined;
  if (!impl) return bad(ctx, pos, fn, 'unknown function');
  return impl(args as Args, ctx, pos);
}

// ---------------------------------------------------------------------------------------------------------
// matches(): ECMAScript (u) patterns on re2js.

const ES_SPACE = '\\t\\n\\x{b}\\f\\r \\x{a0}\\x{1680}\\x{2000}-\\x{200a}\\x{2028}\\x{2029}\\x{202f}\\x{205f}\\x{3000}\\x{feff}';
/** The complement of ES_SPACE as explicit ranges, for `\S` inside a character class (`[\s\S]`, `[^\S]`). */
const ES_NON_SPACE =
  '\\x{0}-\\x{8}\\x{e}-\\x{1f}\\x{21}-\\x{9f}\\x{a1}-\\x{167f}\\x{1681}-\\x{1fff}\\x{200b}-\\x{2027}\\x{202a}-\\x{202e}' +
  '\\x{2030}-\\x{205e}\\x{2060}-\\x{2fff}\\x{3001}-\\x{fefe}\\x{ff00}-\\x{10ffff}';

/** The outcome of translating an ECMAScript (flag `u`) pattern to RE2 syntax. */
/** The flags of a Lore regex trigger that change what translatePattern writes (`matches()` passes none). */
export type TranslateFlags = { dotAll?: boolean; multiline?: boolean };

export type Translation =
  | { ok: true; re2: string }
  | { ok: false; reason: 'needs_backtracking' | 'count_too_large' | 'product_too_large' | 'unsupported'; detail: string };

/**
 * §7.5: the largest number a braced quantifier may hold in a `matches()` pattern (rev3, N-7.5-4), and (rev 4, D-RE2)
 * the largest product of counts along a chain of nested braced quantifiers.
 */
export const MATCHES_MAX_COUNT = 1000;

/** A braced quantifier at `lastIndex` (sticky). */
const BRACED = /\{([0-9]+)(?:,([0-9]*))?\}/y;

/** Why a pattern's braced quantifiers are refused, and where (the UTF-16 offset of the quantifier's `{`). */
export type RepeatCountError = { reason: 'count_too_large' | 'product_too_large'; detail: string; offset: number };

/**
 * The braced-quantifier rules of MORS Preset §7.5 (rev 4, D-RE2), which MORS Lore §6.2 applies to regex triggers too
 * (E-2): no number above 1,000 in a braced quantifier, and along any chain of nested braced quantifiers a product of
 * counts of at most 1,000. The count of `{n}` and `{n,}` is n, of `{m,n}` it is n (the larger number); a count of 0
 * counts as 1. Shared by `matches()` (translatePattern, at load and at run time) and the Lore static check.
 *
 * §7.5 rev 5 states the old readings R4-15 ("groups, concatenation and alternation pass the chain through, and the
 * quantifiers `*`, `+` and `?` between two braced quantifiers neither count nor break it"; one `logic.parse` "however
 * many rules it breaks"); which `data.reason` a computed pattern reports is informative. An unbraced quantifier is
 * transparent: it neither counts nor breaks the chain, so
 * `(?:(?:a{100})*){11}` is refused like `(?:a{100}){11}`. A group's value is the largest product of any chain inside
 * it, and it reaches the enclosing group even when the group itself has no quantifier, so `(?:(?:a{100})){11}` and
 * `(?:x(?:a{100})y){11}` are refused (1,100). The single-number rule runs first: when some braced number is above
 * 1,000 that is the one error (`count_too_large`, the first such quantifier); otherwise the first quantifier whose
 * product passes 1,000 (`product_too_large`). Numbers ignore leading zeros, and a digit run too long for a double is
 * Infinity (refused).
 *
 * The pattern is read with the syntax of the `u` flag: escapes (`\u{…}`, `\p{…}`, `\k<…>` included) and character
 * classes are single atoms, and an unescaped `{` outside a class starts a braced quantifier when one follows (a `{`
 * that does not, which only a pattern without `u` may hold, is a literal character). The caller checks that the
 * pattern compiles; nothing here compiles it, and re2js is not a stand-in (it drops `x{0}` before its own count).
 */
export function repeatCountError(p: string): RepeatCountError | undefined {
  type Frame = { max: number };
  const stack: Frame[] = [{ max: 1 }];
  const top = (): Frame => stack[stack.length - 1]!;
  let last = 1; // the value of the latest atom: 1, or a closed group's value, or a braced repeat's product
  let tooLarge: RepeatCountError | undefined;
  let product: RepeatCountError | undefined;
  const atom = (v: number): void => {
    last = v;
    top().max = Math.max(top().max, v);
  };
  let i = 0;
  while (i < p.length) {
    const c = p[i]!;
    if (c === '\\') {
      const rest = p.slice(i + 1);
      const m = /^(?:u\{[0-9A-Fa-f]*\}|u[0-9A-Fa-f]{4}|x[0-9A-Fa-f]{2}|c[A-Za-z]|[pP]\{[^}]*\}|k<[^>]*>)/.exec(rest);
      i += 1 + (m ? m[0].length : rest.length > 0 ? 1 : 0);
      atom(1);
      continue;
    }
    if (c === '[') {
      // A class runs to the first unescaped `]` (`[]` and `[^]` are complete classes, as in ECMAScript).
      let j = i + 1;
      if (p[j] === '^') j++;
      while (j < p.length && p[j] !== ']') j += p[j] === '\\' ? 2 : 1;
      i = j + 1;
      atom(1);
      continue;
    }
    if (c === '(') {
      // The opener: `(`, `(?:`, `(?=`, `(?!`, `(?<=`, `(?<!` or `(?<name>`.
      const m = /^\((?:\?(?::|=|!|<=|<!|<[^>]*>))?/.exec(p.slice(i))!;
      i += m[0].length;
      stack.push({ max: 1 });
      last = 1;
      continue;
    }
    if (c === ')') {
      i++;
      if (stack.length > 1) {
        const f = stack.pop()!;
        atom(f.max);
      } else atom(1);
      continue;
    }
    if (c === '|') {
      i++;
      last = 1;
      continue;
    }
    if (c === '*' || c === '+' || c === '?') {
      i++; // transparent (§7.5 rev 5; was R4-15); a lazy `?` after a quantifier lands here too
      continue;
    }
    if (c === '{') {
      BRACED.lastIndex = i;
      const q = BRACED.exec(p);
      if (q) {
        const lo = Number(q[1]);
        const hi = q[2] === undefined || q[2] === '' ? undefined : Number(q[2]);
        if (tooLarge === undefined && (lo > MATCHES_MAX_COUNT || (hi !== undefined && hi > MATCHES_MAX_COUNT))) {
          tooLarge = { reason: 'count_too_large', detail: q[0], offset: i };
        }
        const count = Math.max(hi ?? lo, 1);
        const v = count * last;
        if (product === undefined && v > MATCHES_MAX_COUNT) {
          product = { reason: 'product_too_large', detail: `${q[0]} (the counts along a chain of nested braced quantifiers multiply to ${v})`, offset: i };
        }
        atom(v);
        i += q[0].length;
        continue;
      }
    }
    i++;
    atom(1);
  }
  return tooLarge ?? product;
}

/**
 * Translates a pattern that already compiles as ECMAScript with the `u` flag into RE2 syntax with the same
 * meaning for a yes/no test. Lookaround and backreferences cannot be expressed (needs_backtracking). Braced
 * quantifiers follow repeatCountError (§7.5: a number above MATCHES_MAX_COUNT is count_too_large; rev 4, D-RE2, a
 * product of nested counts above it is product_too_large). One reason per pattern: the first problem in the pattern,
 * where a repeat-count problem sits at its quantifier (a number above 1,000 is preferred over a product problem).
 * `\s` and `\S` become the ECMAScript whitespace set and its complement, spelled out (also inside a character class).
 *
 * `matches()` has no flags (implicit `u` only). A Lore regex trigger (§6.2) carries its own: `i` is the caller's (RE2's
 * case-insensitive flag), `dotAll` (`s`) makes `.` every code point, and `multiline` (`m`) cannot be expressed for
 * `^` / `$`: ECMAScript ends a line at \n, \r, U+2028 and U+2029, RE2 only at \n, so an anchor outside a class under
 * `m` is `unsupported` (the caller's limit, never a different meaning).
 */
export function translatePattern(p: string, flags: TranslateFlags = {}): Translation {
  let out = '';
  let i = 0;
  let inClass = false;
  const hex = (cp: number): string => `\\x{${cp.toString(16)}}`;
  const rc = repeatCountError(p);
  while (i < p.length) {
    // Both walks read the same structure, so `i` reaches the refused quantifier's `{` exactly.
    if (rc && i >= rc.offset) return { ok: false, reason: rc.reason, detail: rc.detail };
    const c = p[i] as string;
    if (c === '\\') {
      const e = p[i + 1] as string;
      if (e === 'u') {
        const braced = /^u\{([0-9A-Fa-f]+)\}/.exec(p.slice(i + 1));
        if (braced) {
          out += hex(parseInt(braced[1] as string, 16));
          i += 1 + braced[0].length;
          continue;
        }
        const four = /^u([0-9A-Fa-f]{4})(?:\\u([0-9A-Fa-f]{4}))?/.exec(p.slice(i + 1)) as RegExpExecArray;
        const hi = parseInt(four[1] as string, 16);
        const lo = four[2] === undefined ? -1 : parseInt(four[2], 16);
        if (hi >= 0xd800 && hi <= 0xdbff && lo >= 0xdc00 && lo <= 0xdfff) {
          out += hex((hi - 0xd800) * 0x400 + (lo - 0xdc00) + 0x10000);
          i += 1 + four[0].length;
        } else {
          out += hex(hi);
          i += 6;
        }
        continue;
      }
      if (e === 'c') {
        out += hex((p.charCodeAt(i + 2) as number) % 32);
        i += 3;
        continue;
      }
      if (e === '0') {
        out += hex(0);
        i += 2;
        continue;
      }
      if (e >= '1' && e <= '9') return { ok: false, reason: 'needs_backtracking', detail: 'backreference' };
      if (e === 'k') return { ok: false, reason: 'needs_backtracking', detail: 'named backreference' };
      if (e === 's') {
        out += inClass ? ES_SPACE : `[${ES_SPACE}]`;
        i += 2;
        continue;
      }
      if (e === 'S') {
        out += inClass ? ES_NON_SPACE : `[^${ES_SPACE}]`;
        i += 2;
        continue;
      }
      if (e === 'b' && inClass) {
        out += hex(8);
        i += 2;
        continue;
      }
      if (e === 'p' || e === 'P') {
        const m = /^[pP]\{([^}]*)\}/.exec(p.slice(i + 1)) as RegExpExecArray;
        const value = (m[1] as string).replace(/^(?:Script|sc|General_Category|gc)=/, '');
        out += `\\${e}{${value}}`;
        i += 1 + m[0].length;
        continue;
      }
      out += c + e;
      i += 2;
      continue;
    }
    if (inClass) {
      if (c === ']') inClass = false;
      out += c === '[' ? '\\[' : c;
      i++;
      continue;
    }
    if (c === '[') {
      if (p.startsWith('[^]', i)) {
        out += '[\\x{0}-\\x{10ffff}]';
        i += 3;
        continue;
      }
      if (p.startsWith('[]', i)) {
        out += '[^\\x{0}-\\x{10ffff}]';
        i += 2;
        continue;
      }
      inClass = true;
      out += c;
      i++;
      if (p[i] === '^') {
        out += '^';
        i++;
      }
      // A `]` right after `[` or `[^` closes an empty class in ECMAScript (handled above for the bare forms).
      continue;
    }
    if (c === '(' && p[i + 1] === '?') {
      if (p.startsWith('(?=', i) || p.startsWith('(?!', i) || p.startsWith('(?<=', i) || p.startsWith('(?<!', i)) {
        return { ok: false, reason: 'needs_backtracking', detail: 'lookaround' };
      }
      if (p.startsWith('(?<', i)) {
        out += '(?P<';
        i += 3;
        continue;
      }
    }
    if (c === '{') {
      // Under `u` (the pattern already compiled) an unescaped `{` outside a class always starts a braced quantifier:
      // `\{`, `\u{…}`, `\p{…}` were consumed as escapes above, and a lone `{` is a syntax error. §7.5 (rev3,
      // N-7.5-4): every number in it is at most 1,000; leading zeros are ignored (`{01001}` is 1001), and a digit
      // run too long for a double compares as Infinity, so it is refused too.
      BRACED.lastIndex = i;
      const q = BRACED.exec(p);
      if (q) {
        // The counts were checked by repeatCountError above.
        // RE2 reads a number with a leading zero (`{0003}`) as literal text, ECMAScript as the number: the numbers
        // are written out without leading zeros.
        const lo = String(Number(q[1]));
        out += q[2] === undefined ? `{${lo}}` : `{${lo},${q[2] === '' ? '' : String(Number(q[2]))}}`;
        i += q[0].length;
        continue;
      }
    }
    if (c === '.') {
      out += flags.dotAll ? '[\\x{0}-\\x{10ffff}]' : '[^\\n\\r\\x{2028}\\x{2029}]';
      i++;
      continue;
    }
    if ((c === '^' || c === '$') && flags.multiline) {
      return { ok: false, reason: 'unsupported', detail: `"${c}" under the m flag (ECMAScript line terminators include \\r, U+2028 and U+2029)` };
    }
    out += c;
    i++;
  }
  return { ok: true, re2: out };
}

const cache = new Map<string, RE2JS | { reason: string; detail: string }>();

function compiled(p: string): RE2JS | { reason: string; detail: string } {
  const hit = cache.get(p);
  if (hit) return hit;
  let r: RE2JS | { reason: string; detail: string };
  const err = compileError(p);
  if (err) r = { reason: 'invalid', detail: err };
  else {
    const t = translatePattern(p);
    if (!t.ok) r = { reason: t.reason, detail: t.detail };
    else {
      try {
        r = RE2JS.compile(t.re2);
      } catch (e) {
        r = { reason: 'unsupported', detail: (e as Error).message };
      }
    }
  }
  if (cache.size > 512) cache.clear();
  cache.set(p, r);
  return r;
}

function testPattern(s: string, p: string, ctx: FnContext, pos: number): Value {
  const c = compiled(p);
  if (!(c instanceof RE2JS)) {
    ctx.warn(pos, `matches(): pattern ${c.reason === 'invalid' ? 'does not compile' : 'cannot be run'} (${c.detail})`, { reason: c.reason });
    return false;
  }
  if (ctx.isPortable && !ctx.isPortable(p)) {
    ctx.warn(pos, 'matches(): the pattern is not portable (§10.4)', { reason: 'not_portable' });
    return false;
  }
  return c.test(s);
}

