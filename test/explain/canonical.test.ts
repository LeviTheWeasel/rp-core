// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// explain/canonical.ts (spec §4): code point key order (not UTF-16 units), no whitespace, shortest
// round-trip numbers, roll.value rounded to 10 decimals, arrays in their own order, idempotence.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson, canonicalTrace, compareCodePoints, roundRoll } from '../../src/explain/canonical.ts';
import type { TraceDocument } from '../../src/explain/types.ts';

const EXAMPLE = join(import.meta.dir, '..', 'fixtures', 'standards', 'trace-harbor-town.json');

describe('key order by code point', () => {
  test('an astral key sorts after U+E000–U+FFFF, unlike the default UTF-16 sort', () => {
    const astral = '\u{1F600}'; // surrogates D83D DE00
    const high = '～'; // a BMP code point above the surrogate range
    expect([astral, high].sort()).toEqual([astral, high]); // UTF-16 order: 0xD83D < 0xFF5E
    expect([astral, high].sort(compareCodePoints)).toEqual([high, astral]); // code point order: 0xFF5E < 0x1F600
    expect(canonicalJson({ [astral]: 1, [high]: 2 })).toBe(`{"${high}":2,"${astral}":1}`);
  });

  test('prefixes first, ASCII by code point (uppercase before lowercase), equal strings compare 0', () => {
    expect(canonicalJson({ b: 1, a: 2, B: 3, ab: 4, '': 5 })).toBe('{"":5,"B":3,"a":2,"ab":4,"b":1}');
    expect(compareCodePoints('a\u{10000}', 'a\u{10000}')).toBe(0);
    expect(compareCodePoints('a', 'a\u{10000}')).toBe(-1);
    expect(compareCodePoints('\u{10001}', '\u{10000}x')).toBe(1);
  });

  test('nested objects are sorted, arrays keep their order, no whitespace', () => {
    expect(canonicalJson({ z: [3, 1, { y: true, x: null }], a: { d: 'q', c: [] } })).toBe('{"a":{"c":[],"d":"q"},"z":[3,1,{"x":null,"y":true}]}');
  });
});

describe('values', () => {
  test('numbers in shortest round-trip form', () => {
    expect(canonicalJson([1, 1.5, 0.1 + 0.2, -0, 1e21, 1e-7, 100, 2 ** 53])).toBe('[1,1.5,0.30000000000000004,0,1e+21,1e-7,100,9007199254740992]');
  });

  test('non-JSON values throw; undefined members are left out', () => {
    expect(() => canonicalJson({ a: Number.NaN })).toThrow(/a is NaN/);
    expect(() => canonicalJson([Infinity])).toThrow();
    expect(() => canonicalJson({ a: 1n })).toThrow();
    expect(() => canonicalJson(undefined)).toThrow();
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });

  test('strings use JSON escapes; non-ASCII stays as UTF-8 text', () => {
    expect(canonicalJson({ s: 'мельница "mill"\n\t\u0001' })).toBe('{"s":"мельница \\"mill\\"\\n\\t\\u0001"}');
  });
});

describe('roll.value rounding', () => {
  test('rounded to 10 decimals from the exact binary value', () => {
    expect(roundRoll(0.159910392934)).toBe(0.1599103929);
    expect(roundRoll(0.12345678905)).toBe(0.1234567891);
    expect(roundRoll(0.5)).toBe(0.5);
    // The largest mulberry32 draw stays below 1 after rounding.
    expect(roundRoll(1 - 2 ** -32)).toBe(0.9999999998);
  });

  test('only roll.value is rounded, everything else is kept as is', () => {
    const doc = traceWith({ value: 0.123456789012345, needed: 0.123456789012345 }, 0.123456789012345);
    const out = JSON.parse(canonicalTrace(doc)) as TraceDocument;
    expect(out.turns[0]!.entries[0]!.roll).toEqual({ value: 0.123456789, needed: 0.123456789012345 });
    expect(out.turns[0]!.entries[0]!.cost).toEqual({ units: 0.123456789012345 });
    // The input is not modified.
    expect(doc.turns[0]!.entries[0]!.roll!.value).toBe(0.123456789012345);
  });
});

describe('idempotence and determinism', () => {
  test('canonical(parse(canonical(x))) = canonical(x) for the worked example', () => {
    const doc = JSON.parse(readFileSync(EXAMPLE, 'utf8')) as TraceDocument;
    const once = canonicalTrace(doc);
    expect(canonicalTrace(JSON.parse(once) as TraceDocument)).toBe(once);
    expect(once).not.toContain('\n');
    expect(once.startsWith('{"format":"open-lorebook-trace","producer":{"deviations":[')).toBe(true);
  });

  test('insertion order does not matter', () => {
    const a = { x: 1, y: { p: 1, q: 2 } };
    const b = { y: { q: 2, p: 1 }, x: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });
});

function traceWith(roll: { value: number; needed: number }, units: number): TraceDocument {
  return {
    format: 'open-lorebook-trace',
    version: '0.1',
    producer: { name: 'rp-core', policy: 'native:sillytavern@sillybunny-3021edcae' },
    run: { mode: 'replayed', seed: '0', books: [], cost: { method: 'tokenizer', tokenizer: 'o200k' } },
    turns: [
      {
        index: 1,
        chat_length: 1,
        generation: 'normal',
        budget: { used: 0, overflowed: false },
        entries: [{ ref: { binding: 'b', entry: 'e' }, result: 'delivered', via: 'key', roll, cost: { units } }],
        deliveries: [],
      },
    ],
  };
}
