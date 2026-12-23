// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The vendored MORS material in test/fixtures/mors/ (rulings "Vendoring"; items N-vendor-golden, N-schema-flags):
// every file VENDOR.md lists still has its recorded sha256 and a source commit the "Source commits" list names, no
// file sits there unlisted, the normative texts are the ones the briefs named (the 2026-12-23 brief gives the hashes of
// Lore 0.1 revision 2, Preset 0.1 revision 4 and Trace 0.2 revision 2, specs and schemas, and of tests/FORMAT.md, all
// from MORS main ff1831c, spec commit 5a435d8), and src/mors/preset/schema-0.1.json is a byte copy of the vendored
// schema. The Trace schema and its example are vendored since rev4 (they were hand copies in test/fixtures/standards/).
// tools/vendor-mors.ts writes VENDOR.md (per-file source commits: `--at <path>@<sha>`).

import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MORS = join(import.meta.dir, '..', 'fixtures', 'mors');
const SRC_SCHEMA = join(import.meta.dir, '..', '..', 'src', 'mors', 'preset', 'schema-0.1.json');

/** The hashes the briefs give for the normative files, with the commit each comes from. */
const PINNED: Record<string, { sha256: string; commit: string }> = {
  'spec/lore/0.1/spec.md': { sha256: 'ce9d6b8c88e0d2d6a1cf312c76de993e4d3a580b726cf4f7604c74df40f6a8d7', commit: 'ff1831c' },
  'schemas/lore/0.1/schema.json': { sha256: '341b2da5f32de8a5849eb80ca57984379df2c3378e5d991b2c3db874020985e0', commit: 'ff1831c' },
  'spec/preset/0.1/spec.md': { sha256: '61636f289ee32c62a3b2df812fd6640aa41894ab370561a355edd900f14ac259', commit: 'ff1831c' },
  'schemas/preset/0.1/schema.json': { sha256: 'd5214919a675928daad0439469564932b69cfec59c810893c095cb7ab74953a8', commit: 'ff1831c' },
  'spec/trace/0.2/spec.md': { sha256: 'f277025c48c1cf2e8039b2caef9fc071e154c30efe9e7f29ee08b2e8c919c2bc', commit: 'ff1831c' },
  'schemas/trace/0.2/schema.json': { sha256: 'ac5b70012bd80dd05d74a11e6fc99233242d06afb9b04c7445a43d956e1ed6d6', commit: 'ff1831c' },
  'tests/FORMAT.md': { sha256: '0effd667234c1659f61860b15c3f43a44528809fb599089bbda0f0ccc8e729bb', commit: 'ff1831c' },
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
    expect(files.has('examples/trace/harbor-town.json')).toBe(true);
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
