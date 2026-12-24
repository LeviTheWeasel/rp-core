// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The vendored MORS material in test/fixtures/mors/ (rulings "Vendoring"; items N-vendor-golden, N-schema-flags):
// every file VENDOR.md lists still has its recorded sha256 and a source commit the "Source commits" list names, no
// file sits there unlisted, the normative texts are the pinned ones, and src/mors/preset/schema-0.1.json is a byte
// copy of the vendored schema. The round-4 brief of 2026-12-24 gives the hashes of MORS d2088bd (Lore 0.1 revision 5,
// Preset 0.1 revision 7, Trace 0.2 revision 5); the brief asks to vendor from MORS `main`, which is now c7b9747 (the
// merge of the Trace 0.3 review: Lore revision 6, Preset revision 8, Trace 0.2 header, FORMAT), so the pins are
// c7b9747's (rulings rev7 "Target"): four files differ from the brief's table (Lore spec, Preset spec, Trace 0.2 spec,
// FORMAT), the three schemas are the brief's bytes. MORS tests/README at c7b9747 pins the same seven hashes.
// The Trace schema and its example are vendored since rev4 (they were hand copies in test/fixtures/standards/).
// tools/vendor-mors.ts writes VENDOR.md (per-file source commits: `--at <path>@<sha>`).

import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MORS = join(import.meta.dir, '..', 'fixtures', 'mors');
const SRC_SCHEMA = join(import.meta.dir, '..', '..', 'src', 'mors', 'preset', 'schema-0.1.json');

/** The hashes the briefs give for the normative files, with the commit each comes from. */
const PINNED: Record<string, { sha256: string; commit: string }> = {
  'spec/lore/0.1/spec.md': { sha256: '2a2dcbaef8dddec2c2565f048015bac7756cc72d11c8f3823dc5e25b460fb392', commit: 'c7b9747' },
  'schemas/lore/0.1/schema.json': { sha256: 'e269468a06898df7e69e1074d97de36db9adde701654c0e3723559b99a534c9a', commit: 'c7b9747' },
  'spec/preset/0.1/spec.md': { sha256: '41defc00f6b693c6d4e9561ff0fe42ae0734206e60a12302a5e3b261750c9229', commit: 'c7b9747' },
  'schemas/preset/0.1/schema.json': { sha256: '9ea1709c88f83d8adf0002a674f478d87e8ef53c869eb552a8857cefdb68d87f', commit: 'c7b9747' },
  'spec/trace/0.2/spec.md': { sha256: '4c20f81fe5b6b5560ce5492e3eac37c8b6aec4bb9df8160b3aef28f2f0ab7c94', commit: 'c7b9747' },
  'schemas/trace/0.2/schema.json': { sha256: 'f81debe663c7fdd0a474c8ccab4b9aa3287282dae7008ad0e2c7c9510f0658d6', commit: 'c7b9747' },
  'tests/FORMAT.md': { sha256: 'ec28e3d376fd0711ca2fab907811bd4b2e5634aea952bfe5ed6d885c03a3cf1d', commit: 'c7b9747' },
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
