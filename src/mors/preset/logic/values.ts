// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Values of MORS Logic (MORS Preset 0.1 spec §7.4, §7.5 and §7.6, revision MORS 7d8c3aa; lead's note D-272):
// null, booleans, numbers (IEEE-754 doubles), strings, lists and maps with string keys. Truthiness, equality with
// numeric strings, ordering, membership, arithmetic and the output form live here, so every caller (templates,
// conditions, functions, captures) agrees on them.
//
// Numeric strings are ASCII `^[+-]?[0-9]+(\.[0-9]+)?$` with leading zeros allowed (§7.4, item FB1). `keys()` and
// `#each` over a map use UTF-16 code unit order, the order of map output (§7.5, §7.1, item G17).
// Readings where §7.4/§7.6 are silent (each is a feedback item): a string of that form whose number is not finite
// (about 310 digits or more) is not numeric, so it compares as text and never turns into "Infinity" (item
// N-7.4-1); `%` is ECMAScript remainder; a non-finite arithmetic result is null; numbers are output with
// ECMAScript Number::toString; lists and maps compare element by element with this module's equality; map output
// is RFC 8785 (members sorted by UTF-16 code units).
// Maps are plain objects whose members are always read with Object.hasOwn, so keys such as `__proto__` or
// `constructor` are ordinary data.

/** A MORS Logic value. Maps are plain objects; their members are only ever read as own properties. */
export type Value = null | boolean | number | string | Value[] | ValueMap;
export type ValueMap = { [key: string]: Value };

/** The 1 MiB per-block output limit (§7.8), also applied to any single string a template builds. */
export const OUTPUT_LIMIT_BYTES = 1_048_576;

export function isList(v: unknown): v is Value[] {
  return Array.isArray(v);
}

export function isMap(v: unknown): v is ValueMap {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** A member of a map, or undefined when the map has no such own key. */
export function mapGet(m: ValueMap, key: string): Value | undefined {
  return Object.hasOwn(m, key) ? (m[key] as Value) : undefined;
}

/** A new map with `key` set (defined as an own data property, so `__proto__` is a plain key). */
export function mapWith(m: ValueMap, key: string, value: Value): ValueMap {
  const out: ValueMap = {};
  for (const k of Object.keys(m)) define(out, k, m[k] as Value);
  define(out, key, value);
  return out;
}

/** An empty map. */
export function newMap(): ValueMap {
  return {};
}

/** Sets an own data property (safe for every key, `__proto__` included). */
export function define(m: ValueMap, key: string, value: Value): void {
  Object.defineProperty(m, key, { value, enumerable: true, writable: true, configurable: true });
}

/** Map keys sorted by UTF-16 code units, as RFC 8785 sorts members (§7.5 `keys`, §7.1 `#each` over a map). */
export function keysByUtf16(m: ValueMap): string[] {
  return Object.keys(m).sort();
}

/**
 * Compares two strings by code point (not by UTF-16 unit, which differs for astral characters). Logic no longer
 * uses it (G17); it orders lore slots.
 */
export function compareCodePoints(a: string, b: string): number {
  const ia = a[Symbol.iterator]();
  const ib = b[Symbol.iterator]();
  for (;;) {
    const x = ia.next();
    const y = ib.next();
    if (x.done) return y.done ? 0 : -1;
    if (y.done) return 1;
    const cx = x.value.codePointAt(0) as number;
    const cy = y.value.codePointAt(0) as number;
    if (cx !== cy) return cx < cy ? -1 : 1;
  }
}

/** Converts a JSON value (from a preset, a case or a store) into a Value; anything else becomes null. */
export function fromJson(v: unknown): Value {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (Array.isArray(v)) return v.map(fromJson);
  if (typeof v === 'object') {
    const out: ValueMap = {};
    for (const k of Object.keys(v as object)) define(out, k, fromJson((v as Record<string, unknown>)[k]));
    return out;
  }
  return null;
}

const NUMERIC = /^[+-]?[0-9]+(\.[0-9]+)?$/;

/**
 * A numeric string per §7.4: `[+-]?digits[.digits]`, ASCII digits, leading zeros allowed (FB1); its number must be
 * finite (N-7.4-1, rp-core reading).
 */
export function isNumericString(v: unknown): v is string {
  return typeof v === 'string' && NUMERIC.test(v) && Number.isFinite(Number(v));
}

/** The number a number or numeric string stands for; undefined for anything else. */
export function asNumber(v: Value | undefined): number | undefined {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && NUMERIC.test(v)) {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/** Truthiness (§7.4): null, false, 0, "", "0", "false" (ASCII case-insensitive), [] and {} are falsy. */
export function truthy(v: Value | undefined): boolean {
  if (v === null || v === undefined) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') return !(v === '' || v === '0' || (v.length === 5 && v.toLowerCase() === 'false'));
  if (Array.isArray(v)) return v.length > 0;
  return Object.keys(v).length > 0;
}

/** Equality (§7.4): numbers and numeric strings compare as numbers; else by type and value; containers element-wise. */
export function equals(a: Value, b: Value): boolean {
  const na = asNumber(a);
  const nb = asNumber(b);
  if (na !== undefined && nb !== undefined) return na === nb;
  if (a === null || b === null) return a === b;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return a === b;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!equals(a[i] as Value, b[i] as Value)) return false;
    return true;
  }
  if (Array.isArray(b) || typeof b !== 'object') return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) {
    if (!Object.hasOwn(b, k)) return false;
    if (!equals(a[k] as Value, b[k] as Value)) return false;
  }
  return true;
}

/** UTF-8 byte length of a string (lone surrogates count 3, as their U+FFFD replacement would). */
export function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        n += 4;
        i++;
      } else n += 3;
    } else n += 3;
  }
  return n;
}

/** Whether a string is over the 1 MiB limit (cheap for short strings). */
export function overLimit(s: string): boolean {
  if (s.length * 3 <= OUTPUT_LIMIT_BYTES) return false;
  if (s.length > OUTPUT_LIMIT_BYTES) return true;
  return utf8Length(s) > OUTPUT_LIMIT_BYTES;
}

/** Thrown when producing an output text would pass the size limit. */
export class TooLarge extends Error {
  constructor() {
    super('value too large');
  }
}

/** Number output: ECMAScript Number::toString (the §7.6 form for integers below 2^53); -0 prints as "0". */
export function numberText(n: number): string {
  return String(n);
}

/**
 * Output text of a value (§7.6): strings as they are, numbers via numberText, `true`/`false`, null as nothing,
 * lists as their items' output joined by ", ", maps as RFC 8785 JSON. Throws TooLarge past `limit` UTF-16
 * units (a structure with shared parts can be exponentially large when written out).
 */
export function outputText(v: Value, limit = OUTPUT_LIMIT_BYTES): string {
  const parts: string[] = [];
  let size = 0;
  const push = (s: string): void => {
    size += s.length;
    if (size > limit) throw new TooLarge();
    parts.push(s);
  };
  const walk = (x: Value): void => {
    if (x === null) return;
    if (typeof x === 'string') push(x);
    else if (typeof x === 'number') push(numberText(x));
    else if (typeof x === 'boolean') push(x ? 'true' : 'false');
    else if (Array.isArray(x)) {
      x.forEach((item, i) => {
        if (i > 0) push(', ');
        walk(item);
      });
    } else writeJson(x, push);
  };
  walk(v);
  return parts.join('');
}

/** RFC 8785 canonical JSON of a value (members sorted by UTF-16 code units, ECMAScript numbers and strings). */
export function canonicalText(v: Value, limit = OUTPUT_LIMIT_BYTES): string {
  const parts: string[] = [];
  let size = 0;
  writeJson(v, (s) => {
    size += s.length;
    if (size > limit) throw new TooLarge();
    parts.push(s);
  });
  return parts.join('');
}

function writeJson(v: Value, push: (s: string) => void): void {
  if (v === null) push('null');
  else if (typeof v === 'boolean') push(v ? 'true' : 'false');
  else if (typeof v === 'number') push(Number.isFinite(v) ? numberText(v) : 'null');
  else if (typeof v === 'string') push(JSON.stringify(v));
  else if (Array.isArray(v)) {
    push('[');
    v.forEach((item, i) => {
      if (i > 0) push(',');
      writeJson(item, push);
    });
    push(']');
  } else {
    push('{');
    // RFC 8785 §3.2.3: sort by UTF-16 code units, which is JavaScript's default string order.
    Object.keys(v)
      .sort()
      .forEach((k, i) => {
        if (i > 0) push(',');
        push(JSON.stringify(k));
        push(':');
        writeJson(v[k] as Value, push);
      });
    push('}');
  }
}

/** Declared variable types (§9.2). */
export type VarType = 'text' | 'number' | 'bool' | 'list' | 'map' | 'any';

/** Whether `v` fits a declared type; null fits every type (it is every variable's implicit default). */
export function fitsType(v: Value, type: VarType | undefined): boolean {
  if (type === undefined || type === 'any' || v === null) return true;
  switch (type) {
    case 'text':
      return typeof v === 'string';
    case 'number':
      return typeof v === 'number';
    case 'bool':
      return typeof v === 'boolean';
    case 'list':
      return Array.isArray(v);
    case 'map':
      return isMap(v);
  }
}

/** The name of a value's type, for messages. */
export function typeName(v: Value | undefined): string {
  if (v === undefined || v === null) return 'null';
  if (Array.isArray(v)) return 'list';
  if (typeof v === 'object') return 'map';
  if (typeof v === 'boolean') return 'bool';
  if (typeof v === 'number') return 'number';
  return 'string';
}

/**
 * The size of a value in "units" (string length, plus one per list item or map member), memoised per container,
 * so a structure with shared parts is measured in time proportional to its distinct nodes.
 */
const weights = new WeakMap<object, number>();
export function weight(v: Value): number {
  if (v === null || typeof v !== 'object') return typeof v === 'string' ? v.length + 1 : 1;
  const known = weights.get(v);
  if (known !== undefined) return known;
  let w = 1;
  if (Array.isArray(v)) for (const x of v) w += weight(x);
  else for (const k of Object.keys(v)) w += k.length + weight(v[k] as Value);
  weights.set(v, w);
  return w;
}
