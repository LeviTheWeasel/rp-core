// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The canonical form of a trace (spec §4): keys sorted by Unicode code point, no insignificant
// whitespace, numbers in shortest round-trip form, `roll.value` rounded to 10 decimal places, arrays
// in their own order. Two runs with the same inputs and seed must give the same bytes (D-252), and
// another producer must be able to give them too, so nothing here may depend on insertion order.
//
// Code point, not UTF-16 unit: JavaScript's default sort compares UTF-16 code units, which puts an
// astral character (a surrogate pair, 0xD800–0xDBFF first) before U+E000–U+FFFF, the opposite of
// code point order. Keys are compared code point by code point instead.

import type { TraceDocument } from './types.ts';

/** Decimal places `roll.value` keeps in canonical form. */
export const ROLL_DECIMALS = 10;

/** -1 / 0 / 1 comparing two strings by Unicode code point (lone surrogates compare as their own value). */
export function compareCodePoints(a: string, b: string): number {
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const ca = a.codePointAt(i)!;
    const cb = b.codePointAt(j)!;
    if (ca !== cb) return ca < cb ? -1 : 1;
    i += ca > 0xffff ? 2 : 1;
    j += cb > 0xffff ? 2 : 1;
  }
  const restA = i < a.length;
  const restB = j < b.length;
  return restA === restB ? 0 : restA ? 1 : -1;
}

/**
 * Canonical JSON of any JSON value. Object members whose value is undefined are left out (as JSON.stringify
 * does); a non-finite number, a bigint, a function or a symbol is not JSON and throws.
 */
export function canonicalJson(value: unknown): string {
  return write(value, '$');
}

/** A trace in canonical form: `roll.value` rounded, then canonicalJson. Does not modify `doc`. */
export function canonicalTrace(doc: TraceDocument): string {
  return canonicalJson(roundRolls(doc));
}

/** `value` rounded to ROLL_DECIMALS places, from its exact binary value (toFixed), not via value × 10^n. */
export function roundRoll(value: number): number {
  return Number(value.toFixed(ROLL_DECIMALS));
}

/** A copy of the trace with every decision's roll.value rounded; everything else shared. */
function roundRolls(doc: TraceDocument): TraceDocument {
  if (!Array.isArray(doc.turns)) return doc;
  return {
    ...doc,
    turns: doc.turns.map((t) =>
      Array.isArray(t.entries)
        ? {
            ...t,
            entries: t.entries.map((d) =>
              d.roll && typeof d.roll.value === 'number' ? { ...d, roll: { ...d.roll, value: roundRoll(d.roll.value) } } : d,
            ),
          }
        : t,
    ),
  };
}

function write(value: unknown, path: string): string {
  switch (typeof value) {
    case 'string':
      // JSON.stringify gives the minimal escapes and escapes lone surrogates (well-formed stringify).
      return JSON.stringify(value);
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
      const keys = Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort(compareCodePoints);
      return `{${keys.map((k) => `${JSON.stringify(k)}:${write(obj[k], `${path}.${k}`)}`).join(',')}}`;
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
