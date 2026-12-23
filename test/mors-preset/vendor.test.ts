// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The vendored MORS material in test/fixtures/mors/ (rulings "Vendoring"; items N-vendor-golden, N-schema-flags):
// every file VENDOR.md lists still has its recorded sha256 and a source commit the "Source commits" list names, no
// file sits there unlisted, the normative texts are the ones the briefs named (the Preset spec and schema of Preset 0.1
// revision 3, whose hashes the rev3 brief gives, and the Lore spec and schema of the Lore 0.1 revision, all from MORS
// main ca59428), and src/mors/preset/schema-0.1.json is a byte copy of the vendored schema.
// tools/vendor-mors.ts writes VENDOR.md (per-file source commits: `--at <path>@<sha>`).

import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MORS = join(import.meta.dir, '..', 'fixtures', 'mors');
const SRC_SCHEMA = join(import.meta.dir, '..', '..', 'src', 'mors', 'preset', 'schema-0.1.json');

/** The hashes the briefs give for the normative files, with the commit each comes from. */
const PINNED: Record<string, { sha256: string; commit: string }> = {
  'spec/preset/0.1/spec.md': { sha256: '0c803aa7f315186f196690993c98bcba377d5b0d885e917bba1d888823031d26', commit: 'ca59428' },
  'schemas/preset/0.1/schema.json': { sha256: 'ae3363486289854593dc5e29bd6a0b683359fa6e863185297c344afdccc2b64d', commit: 'ca59428' },
  'spec/lore/0.1/spec.md': { sha256: '0e0411dc5e5f73c8858bbebab5aea748be71ff374a623fe2da310907fc597d39', commit: 'ca59428' },
  'schemas/lore/0.1/schema.json': { sha256: 'ce31a12bdf78e40cb6d642063a32a65223856d0c036ca37f0472ab9b49ce59dd', commit: 'ca59428' },
};

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

type Row = { sha256: string; commit: string };

/** `| \`path\` | licence | \`commit\` | \`sha256\` |` rows of the Files table. */
function listed(): Map<string, Row> {
  const text = readFileSync(join(MORS, 'VENDOR.md'), 'utf8');
  const out = new Map<string, Row>();
  for (const m of text.matchAll(/^\| `([^`]+)` \| [^|]+ \| `([0-9a-f]{7})` \| `([0-9a-f]{64})` \|$/gm)) out.set(m[1]!, { commit: m[2]!, sha256: m[3]! });
  return out;
}

/** Short → full sha of the "Source commits" list. */
function sourceCommits(): Map<string, string> {
  const text = readFileSync(join(MORS, 'VENDOR.md'), 'utf8');
  const out = new Map<string, string>();
  for (const m of text.matchAll(/^- `([0-9a-f]{7})` = `([0-9a-f]{40})` /gm)) out.set(m[1]!, m[2]!);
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

  test('every listed file names a source commit from the list, and the default commit is on it', () => {
    const commits = sourceCommits();
    const text = readFileSync(join(MORS, 'VENDOR.md'), 'utf8');
    const def = /^- Commit: `([0-9a-f]{40})`/m.exec(text)![1]!;
    expect(commits.get(def.slice(0, 7))).toBe(def);
    for (const [short, full] of commits) expect(full.startsWith(short)).toBe(true);
    const unknown = [...files].filter(([, r]) => !commits.has(r.commit)).map(([p]) => p);
    expect(unknown).toEqual([]);
  });

  test('every listed file has its recorded sha256', () => {
    const wrong = [...files].filter(([p, r]) => sha256(join(MORS, p)) !== r.sha256).map(([p]) => p);
    expect(wrong).toEqual([]);
  });

  test('no file is there unlisted', () => {
    const present = walk(MORS)
      .map((p) => relative(MORS, p).split('\\').join('/'))
      .filter((p) => p !== 'VENDOR.md')
      .sort();
    expect(present).toEqual([...files.keys()].sort());
  });

  test('the normative texts are the ones the briefs named, from the named commits', () => {
    for (const [p, want] of Object.entries(PINNED)) expect({ p, row: files.get(p) }).toEqual({ p, row: want });
  });

  test('src/mors/preset/schema-0.1.json is a byte copy of the vendored schema', () => {
    expect(readFileSync(SRC_SCHEMA).equals(readFileSync(join(MORS, 'schemas', 'preset', '0.1', 'schema.json')))).toBe(true);
  });
});
