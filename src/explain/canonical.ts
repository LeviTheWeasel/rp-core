// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The canonical form of a trace (spec §4, D-260): RFC 8785, the JSON Canonicalization Scheme. Keys
// sorted by UTF-16 code units (JavaScript's default sort, as RFC 8785 §3.2.3 says), no insignificant
// whitespace, numbers in ECMAScript's shortest round-trip form, strings with JSON's minimal escapes,
// arrays in their own order. Two runs with the same inputs and seed must give the same bytes (D-252),
// and another producer must be able to give them too, so nothing here may depend on insertion order.
// Nothing is rewritten: roll.value is truncated when the decision is made (explain/map.ts).
//
// RFC 8785 takes I-JSON (RFC 7493), which has no lone surrogates: a string holding one is a producer
// bug and throws here. Strings from books and files are scrubbed (scrubStrings, U+FFFD) when the
// document is built, so data never reaches the throw.

import type { TraceDocument } from './types.ts';

/**
 * Canonical JSON of any JSON value. Object members whose value is undefined are left out (as JSON.stringify
 * does); a non-finite number, a bigint, a function, a symbol or a string with a lone surrogate is not
 * I-JSON and throws.
 */
export function canonicalJson(value: unknown): string {
  return write(value, '$');
}

/** A trace in canonical form. Does not modify `doc`. */
export function canonicalTrace(doc: TraceDocument): string {
  return canonicalJson(doc);
}

/** A surrogate that is not half of a pair (String.prototype.isWellFormed is ES2024, past this build's lib). */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Whether `text` holds a lone surrogate. */
export function hasLoneSurrogate(text: string): boolean {
  LONE_SURROGATE.lastIndex = 0;
  return LONE_SURROGATE.test(text);
}

/** `text` with every lone surrogate replaced by U+FFFD (the same string when there is none). */
export function wellFormed(text: string): string {
  return hasLoneSurrogate(text) ? text.replace(LONE_SURROGATE, '\uFFFD') : text;
}

/**
 * A copy of a JSON value with every string, object keys included, made well-formed (wellFormed).
 * Values that hold no lone surrogate come back as they are (the same objects), so the copy is cheap.
 */
export function scrubStrings<T>(value: T): T {
  return scrub(value) as T;
}

function scrub(value: unknown): unknown {
  if (typeof value === 'string') return wellFormed(value);
  if (Array.isArray(value)) {
    let out: unknown[] | undefined;
    value.forEach((v, i) => {
      const s = scrub(v);
      if (s !== v) (out ??= value.slice())[i] = s;
    });
    return out ?? value;
  }
  if (value !== null && typeof value === 'object') {
    let changed = false;
    const entries = Object.entries(value).map(([k, v]) => {
      const sk = wellFormed(k);
      const sv = scrub(v);
      if (sk !== k || sv !== v) changed = true;
      return [sk, sv] as const;
    });
    return changed ? Object.fromEntries(entries) : value;
  }
  return value;
}

function write(value: unknown, path: string): string {
  switch (typeof value) {
    case 'string':
      return string(value, path);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError(`canonical JSON: ${path} is ${String(value)}, not a JSON number`);
      // ECMAScript Number-to-string is the shortest form that round-trips; -0 becomes 0.
      return JSON.stringify(value);
    case 'object': {
      if (value === null) return 'null';
      if (Array.isArray(value)) {
        return `[${value.map((x, i) => (x === undefined ? 'null' : write(x, `${path}[${i}]`))).join(',')}]`;
      }
      const obj = value as Record<string, unknown>;
      // UTF-16 code unit order: the default sort (RFC 8785 §3.2.3).
      const keys = Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort();
      return `{${keys.map((k) => `${string(k, `${path} key`)}:${write(obj[k], `${path}.${k}`)}`).join(',')}}`;
    }
    case 'undefined':
    case 'bigint':
    case 'function':
    case 'symbol':
      throw new TypeError(`canonical JSON: ${path} is a ${typeof value}, not a JSON value`);
    // The eight cases above are every result typeof has; TypeScript cannot narrow an `unknown` to
    // never here, so the guard is a runtime one.
    default:
      throw new TypeError(`canonical JSON: ${path} has an unknown type ${typeof value}`);
  }
}

/** A JSON string: JSON.stringify's minimal escapes are RFC 8785's; a lone surrogate is not I-JSON. */
function string(text: string, path: string): string {
  if (hasLoneSurrogate(text)) throw new TypeError(`canonical JSON: ${path} holds a lone surrogate (not I-JSON)`);
  return JSON.stringify(text);
}
