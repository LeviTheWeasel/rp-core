// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The vendored MORS material in test/fixtures/mors/ (rulings "Vendoring"; items N-vendor-golden, N-schema-flags):
// every file VENDOR.md lists still has its recorded sha256, no file sits there unlisted, the spec and schema are the
// ones the 2026-12-23 revision named (MORS 7d8c3aa, spec/preset/0.1/spec.md and schemas/preset/0.1/schema.json), and
// src/mors/preset/schema-0.1.json is a byte copy of the vendored schema. tools/vendor-mors.ts writes VENDOR.md.

import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MORS = join(import.meta.dir, '..', 'fixtures', 'mors');
const SRC_SCHEMA = join(import.meta.dir, '..', '..', 'src', 'mors', 'preset', 'schema-0.1.json');

/** The hashes the revision brief gives for the two normative files. */
const PINNED: Record<string, string> = {
  'spec/preset/0.1/spec.md': 'aa00a8c6da3753f708b824640a0766039c79013ec8b98a1d26b4e1b35914ae03',
  'schemas/preset/0.1/schema.json': 'bb2a0a13510101ee6bdf1233fce6003e2c9dc8ba1d0acb1c80df7b7dcadabe92',
};

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

/** `| \`path\` | licence | \`sha256\` |` rows of the Files table. */
function listed(): Map<string, string> {
  const text = readFileSync(join(MORS, 'VENDOR.md'), 'utf8');
  const out = new Map<string, string>();
  for (const m of text.matchAll(/^\| `([^`]+)` \| [^|]+ \| `([0-9a-f]{64})` \|$/gm)) out.set(m[1]!, m[2]!);
  return out;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('vendored MORS material', () => {
  const files = listed();

  test('VENDOR.md names the upstream commit and lists the files', () => {
    const text = readFileSync(join(MORS, 'VENDOR.md'), 'utf8');
    expect(text).toMatch(/^- Commit: `[0-9a-f]{40}`/m);
    expect(text).toMatch(/^## Local changes$/m);
    expect(files.size).toBeGreaterThanOrEqual(20);
    for (const p of Object.keys(PINNED)) expect(files.has(p)).toBe(true);
    expect(files.has('tests/preset/logic-cases.json')).toBe(true);
    expect(files.has('examples/preset/lantern.json')).toBe(true);
    expect(files.has('LICENSE.md')).toBe(true);
  });

  test('every listed file has its recorded sha256', () => {
    const wrong = [...files].filter(([p, h]) => sha256(join(MORS, p)) !== h).map(([p]) => p);
    expect(wrong).toEqual([]);
  });

  test('no file is there unlisted', () => {
    const present = walk(MORS)
      .map((p) => relative(MORS, p).split('\\').join('/'))
      .filter((p) => p !== 'VENDOR.md')
      .sort();
    expect(present).toEqual([...files.keys()].sort());
  });

  test('the spec and schema are the ones the revision named', () => {
    for (const [p, h] of Object.entries(PINNED)) expect({ p, h: files.get(p) }).toEqual({ p, h });
  });

  test('src/mors/preset/schema-0.1.json is a byte copy of the vendored schema', () => {
    expect(readFileSync(SRC_SCHEMA).equals(readFileSync(join(MORS, 'schemas', 'preset', '0.1', 'schema.json')))).toBe(true);
  });
});
