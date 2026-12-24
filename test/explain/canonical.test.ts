// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// explain/canonical.ts (spec §4, D-260): RFC 8785. UTF-16 code unit key order, no whitespace,
// ECMAScript shortest numbers, JSON's minimal string escapes, arrays in their own order, nothing
// rewritten (roll.value is truncated by explain/map.ts), lone surrogates refused, and the scrub
// that keeps them out of a document. Vectors from RFC 8785 itself, no dependency.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson, canonicalTrace, hasLoneSurrogate, scrubStrings, wellFormed } from '../../src/explain/canonical.ts';
import type { TraceDocument } from '../../src/explain/types.ts';

const EXAMPLE = join(import.meta.dir, '..', 'fixtures', 'mors', 'examples', 'trace', 'harbor-town.json');

describe('key order by UTF-16 code units (RFC 8785 §3.2.3)', () => {
  test("the RFC's own sorting example", () => {
    // RFC 8785 §3.2.3: the keys below sort as written there (by UTF-16 code units).
    const input = { '€': 'Euro Sign', '\r': 'Carriage Return', 'דּ': 'Hebrew Letter Dalet With Dagesh', '1': 'One', '\u{1f600}': 'Emoji: Grinning Face', '\u0080': 'Control', 'ö': 'Latin Small Letter O With Diaeresis' };
    expect(canonicalJson(input)).toBe(
      '{"\\r":"Carriage Return","1":"One","\u0080":"Control","ö":"Latin Small Letter O With Diaeresis","€":"Euro Sign","\u{1f600}":"Emoji: Grinning Face","דּ":"Hebrew Letter Dalet With Dagesh"}',
    );
  });

  test('an astral key sorts before U+E000–U+FFFF (its high surrogate is smaller), unlike code point order', () => {
    const astral = '\u{1F600}'; // surrogates D83D DE00
    const high = '～'; // U+FF5E, above the surrogate range
    expect(canonicalJson({ [high]: 2, [astral]: 1 })).toBe(`{"${astral}":1,"${high}":2}`);
  });

  test('prefixes first, ASCII uppercase before lowercase', () => {
    expect(canonicalJson({ b: 1, a: 2, B: 3, ab: 4, '': 5 })).toBe('{"":5,"B":3,"a":2,"ab":4,"b":1}');
  });

  test('nested objects are sorted, arrays keep their order, no whitespace', () => {
    expect(canonicalJson({ z: [3, 1, { y: true, x: null }], a: { d: 'q', c: [] } })).toBe('{"a":{"c":[],"d":"q"},"z":[3,1,{"x":null,"y":true}]}');
  });
});

describe('values', () => {
  test('numbers in ECMAScript shortest round-trip form (RFC 8785 Appendix B samples)', () => {
    expect(canonicalJson([1, 1.5, 0.1 + 0.2, -0, 1e21, 1e-7, 100, 2 ** 53])).toBe('[1,1.5,0.30000000000000004,0,1e+21,1e-7,100,9007199254740992]');
    expect(canonicalJson([333333333.3333333, 1e23, 5e-324, 9007199254740991, 295147905179352830000, 4.5])).toBe(
      '[333333333.3333333,1e+23,5e-324,9007199254740991,295147905179352830000,4.5]',
    );
  });

  test('non-JSON values throw; undefined members are left out', () => {
    expect(() => canonicalJson({ a: Number.NaN })).toThrow(/a is NaN/);
    expect(() => canonicalJson([Infinity])).toThrow();
    expect(() => canonicalJson({ a: 1n })).toThrow();
    expect(() => canonicalJson(undefined)).toThrow();
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });

  test('strings use JSON escapes; non-ASCII stays as UTF-8 text', () => {
    expect(canonicalJson({ s: 'мельница "mill"\n\t\u0001\u001f\b\f\r\\/' })).toBe('{"s":"мельница \\"mill\\"\\n\\t\\u0001\\u001f\\b\\f\\r\\\\/"}');
    expect(canonicalJson('\u{1F600}')).toBe('"\u{1F600}"');
  });

  test('a lone surrogate is not I-JSON: it throws, in a value or a key (a producer bug)', () => {
    expect(() => canonicalJson({ s: 'a\ud800b' })).toThrow(/lone surrogate/);
    expect(() => canonicalJson(['\udc00'])).toThrow(/lone surrogate/);
    expect(() => canonicalJson({ ['k\udfff']: 1 })).toThrow(/lone surrogate/);
    expect(() => canonicalJson({ s: '😀' })).not.toThrow();
  });

  test('nothing is rewritten: a roll value and every other number stay as given', () => {
    const doc = traceWith({ value: 0.123456789012345, needed: 0.123456789012345 }, 0.123456789012345);
    const out = JSON.parse(canonicalTrace(doc)) as TraceDocument;
    expect(out.turns[0]!.entries[0]!.roll).toEqual({ value: 0.123456789012345, needed: 0.123456789012345 });
    expect(out.turns[0]!.entries[0]!.cost).toEqual({ units: 0.123456789012345 });
  });
});

describe('the lone-surrogate scrub', () => {
  test('lone surrogates become U+FFFD; pairs and plain text stay', () => {
    expect(hasLoneSurrogate('a\ud800b')).toBe(true);
    expect(hasLoneSurrogate('😀')).toBe(false);
    expect(wellFormed('a\ud800b')).toBe('a�b');
    expect(wellFormed('\udc00x😀\ud83d')).toBe('�x\u{1F600}�');
    expect(wellFormed('plain')).toBe('plain');
  });

  test('scrubStrings mends every string and key, leaves clean values as the same objects', () => {
    const clean = { a: [{ b: 'x' }], n: 1 };
    expect(scrubStrings(clean)).toBe(clean);
    const dirty = { a: ['ok', 't\ud800'], ['k\udc00']: { deep: '\ud83d' }, n: 2 };
    const out: unknown = scrubStrings(dirty);
    expect(out).toEqual({ a: ['ok', 't�'], ['k�']: { deep: '�' }, n: 2 });
    expect(dirty.a[1]).toBe('t\ud800');
    expect(() => canonicalJson(out)).not.toThrow();
  });
});

describe('idempotence and determinism', () => {
  test('canonical(parse(canonical(x))) = canonical(x) for the worked example', () => {
    const doc = JSON.parse(readFileSync(EXAMPLE, 'utf8')) as TraceDocument;
    const once = canonicalTrace(doc);
    expect(canonicalTrace(JSON.parse(once) as TraceDocument)).toBe(once);
    expect(once).not.toContain('\n');
    // harbor-town lists producer.capabilities since MORS 08fc454; sorted keys put it before deviations.
    expect(once.startsWith('{"format":"mors.trace","producer":{"capabilities":[')).toBe(true);
  });

  test('insertion order does not matter', () => {
    const a = { x: 1, y: { p: 1, q: 2 } };
    const b = { y: { q: 2, p: 1 }, x: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });
});

function traceWith(roll: { value: number; needed: number }, units: number): TraceDocument {
  return {
    format: 'mors.trace',
    version: '0.2',
    producer: { name: 'rp-core', policy: 'native:sillybunny@3021edcae' },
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
