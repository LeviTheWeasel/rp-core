// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 §6.7 addressed rolls: recomputes every row of the vendored tests/lore/roll-vectors.json
// (`mors.lore.roll-cases`) here, in TypeScript, as one more independent check of the table. rp-core's lore engine does
// not use these rolls (it keeps its own `lore.prob` / `lore.group` streams; feedback/lore-0.1-notes.md section B), so
// this only checks the fixture and the formula: h = 64-bit FNV-1a of the address parts joined with U+0000 (UTF-8),
// x = mix64((seed XOR h) + 0x9E3779B97F4A7C15), which is splitmix64(seed XOR h, 0), and u = (x >> 11) / 2^53.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { splitmix64 } from '../../src/mors/preset/logic/rng.ts';

type Row = {
  id: string;
  kind: 'roll' | 'choice';
  address: string[];
  seed: string;
  members?: { ref: string; weight: number }[];
  expect: { h?: string; x?: string; u: number; winner?: string };
};

const FILE = join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'lore', 'roll-vectors.json');
const table = JSON.parse(readFileSync(FILE, 'utf8')) as { format: string; version: string; rows: Row[] };

const MASK = (1n << 64n) - 1n;
function fnv1a64(bytes: Uint8Array): bigint {
  let h = 0xcbf29ce484222325n;
  for (const b of bytes) h = ((h ^ BigInt(b)) * 0x100000001b3n) & MASK;
  return h;
}
/**
 * The fields of a row's `expect` that differ from the recomputed roll. FORMAT (c9710e5, answering rp-core's note
 * L2-35): kind `roll` lists `h`, `x` and `u`; kind `choice` lists `u` and `winner` and may add `h` and `x`, so `h` and
 * `x` are compared whenever listed, for either kind, as integers (BigInt of the `0x` hex text), and `u` by equality.
 */
function rowDiffs(row: Row): string[] {
  const out: string[] = [];
  const h = fnv1a64(new TextEncoder().encode(row.address.join('\u0000')));
  const x = splitmix64(BigInt(row.seed) ^ h, 0);
  const u = Number(x >> 11n) / 2 ** 53;
  if (u !== row.expect.u) out.push('u');
  for (const [k, v] of [['h', h], ['x', x]] as const) {
    const listed = row.expect[k];
    if (listed === undefined ? row.kind === 'roll' : BigInt(listed) !== v) out.push(k);
  }
  if (row.kind === 'choice') {
    const members = row.members!;
    const total = members.reduce((n, m) => n + m.weight, 0);
    let acc = 0;
    const winner = members.find((m) => (acc += m.weight) > u * total)?.ref;
    if (winner !== row.expect.winner) out.push('winner');
  }
  return out;
}

describe('MORS lore roll vectors (§6.7)', () => {
  test('the table is a mors.lore.roll-cases 0.1 document with rows', () => {
    expect([table.format, table.version]).toEqual(['mors.lore.roll-cases', '0.1']);
    expect(table.rows.length).toBeGreaterThanOrEqual(16);
  });
  for (const row of table.rows) {
    test(row.id, () => {
      expect(rowDiffs(row)).toEqual([]);
    });
  }
  test('a choice row that adds h and x is checked on them, as integers (FORMAT c9710e5)', () => {
    const roll = table.rows.find((r) => r.kind === 'roll')!;
    const choice = table.rows.find((r) => r.kind === 'choice')!;
    expect(rowDiffs(choice)).toEqual([]);
    // Read as a roll row, the same address without h and x is a difference (a roll row must list them).
    const asRoll: Row = { ...choice, kind: 'roll', expect: { u: choice.expect.u } };
    expect(rowDiffs(asRoll)).toEqual(['h', 'x']);
    const h = fnv1a64(new TextEncoder().encode(choice.address.join('\u0000')));
    const x = splitmix64(BigInt(choice.seed) ^ h, 0);
    const hex = (v: bigint): string => `0x${v.toString(16).padStart(16, '0')}`;
    expect(rowDiffs({ ...choice, expect: { ...choice.expect, h: hex(h), x: hex(x) } })).toEqual([]);
    // Integers, not strings: upper-case hex digits are the same number.
    expect(rowDiffs({ ...choice, expect: { ...choice.expect, h: hex(h).toUpperCase().replace('0X', '0x') } })).toEqual([]);
    expect(rowDiffs({ ...choice, expect: { ...choice.expect, h: hex(h ^ 1n), x: hex(x ^ 1n) } })).toEqual(['h', 'x']);
    // A roll row's h and x are required.
    expect(rowDiffs({ ...roll, expect: { u: roll.expect.u } })).toEqual(['h', 'x']);
  });
});
