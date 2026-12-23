#!/usr/bin/env bun
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Vendors MORS material into test/fixtures/mors/, mirroring the upstream paths, and rewrites
// test/fixtures/mors/VENDOR.md (commit, date, licence map, every file with its sha256). Files are read with
// `git show <commit>:<path>` from a MORS checkout, never from its working tree, so the result depends only on the
// commit. Files under the target that the list no longer names are removed. The "Local changes" section of an
// existing VENDOR.md is kept as it is.
//
//   bun tools/vendor-mors.ts --mors <path to a MORS checkout> --commit <sha> [--note <one line for VENDOR.md>]
//
// test/mors-preset/vendor.test.ts re-hashes every file VENDOR.md lists.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const UPSTREAM = 'https://github.com/mors-rp/mors';
const ROOT = join(import.meta.dir, '..');
const OUT = join(ROOT, 'test', 'fixtures', 'mors');
const VENDOR_MD = join(OUT, 'VENDOR.md');

/** What is vendored: a file, or a directory taken whole (every file under it at the commit). */
const PATHS = [
  'LICENSE.md',
  'LICENSES/',
  'spec/preset/0.1/spec.md',
  'schemas/preset/0.1/schema.json',
  'examples/preset/lantern.json',
  'tests/FORMAT.md',
  'tests/README.md',
  'tests/preset/',
];

/** Licence of each vendored path, as upstream LICENSE.md assigns it. */
const LICENCES: [prefix: string, licence: string][] = [
  ['spec/', 'CC BY 4.0'],
  ['schemas/', 'CC0 1.0'],
  ['tests/', 'CC0 1.0'],
  ['examples/', 'CC0 1.0'],
  ['LICENSES/', 'the licence texts themselves'],
  ['LICENSE.md', 'CC BY 4.0 (a Markdown file in the upstream root)'],
];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function git(repo: string, args: string[]): Buffer {
  return execFileSync('git', ['-C', repo, ...args], { maxBuffer: 64 * 1024 * 1024 });
}

function licenceOf(path: string): string {
  const hit = LICENCES.find(([p]) => path === p || path.startsWith(p));
  if (!hit) throw new Error(`no licence known for ${path}`);
  return hit[1];
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function keptLocalChanges(): string {
  if (!existsSync(VENDOR_MD)) return 'None.\n';
  const text = readFileSync(VENDOR_MD, 'utf8');
  const m = /\n## Local changes\n\n([\s\S]*?)(?=\n## |$)/.exec(text);
  return m ? `${m[1]!.trimEnd()}\n` : 'None.\n';
}

function main(): void {
  const mors = arg('mors');
  const commitArg = arg('commit');
  if (!mors || !commitArg) {
    console.error('usage: bun tools/vendor-mors.ts --mors <MORS checkout> --commit <sha> [--note <text>]');
    process.exit(2);
  }
  const commit = git(mors, ['rev-parse', '--verify', `${commitArg}^{commit}`]).toString().trim();
  const date = git(mors, ['show', '-s', '--format=%cI', commit]).toString().trim();
  const subject = git(mors, ['show', '-s', '--format=%s', commit]).toString().trim();

  const files: string[] = [];
  for (const p of PATHS) {
    const listed = git(mors, ['ls-tree', '-r', '--name-only', commit, '--', p]).toString().split('\n').filter(Boolean);
    if (listed.length === 0) throw new Error(`${p} does not exist at ${commit}`);
    files.push(...listed);
  }
  files.sort();

  const rows: string[] = [];
  for (const f of files) {
    const bytes = git(mors, ['show', `${commit}:${f}`]);
    const dest = join(OUT, f);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, bytes);
    rows.push(`| \`${f}\` | ${licenceOf(f)} | \`${createHash('sha256').update(bytes).digest('hex')}\` |`);
  }
  const wanted = new Set(files);
  for (const p of walk(OUT)) {
    const rel = relative(OUT, p).split('\\').join('/');
    if (rel !== 'VENDOR.md' && !wanted.has(rel)) rmSync(p);
  }

  const note = arg('note');
  const md = `# Vendored MORS material

This directory mirrors files of the MORS repository at one commit, at their upstream paths (so relative paths inside
them, such as a case's \`"../../../examples/preset/lantern.json"\`, resolve unchanged). rp-core follows MORS here:
the files are never edited in place; a change goes upstream and comes back by re-vendoring.

- Upstream: ${UPSTREAM}
- Commit: \`${commit}\` (${subject})
- Commit date: ${date}${note ? `\n- Note: ${note}` : ''}

## Licences

As upstream \`LICENSE.md\` assigns them (copyright 2026 The MORS contributors):

- \`spec/\`: CC BY 4.0 (\`LICENSES/CC-BY-4.0.txt\`). Attribution: *MORS — Measurable Open Roleplay Standard,
  https://mors-rp.org, CC BY 4.0*.
- \`schemas/\`, \`tests/\`, \`examples/\`: CC0 1.0 (\`LICENSES/CC0-1.0.txt\`).
- \`LICENSE.md\` (an upstream root Markdown file): CC BY 4.0. \`LICENSES/\` is copied whole, so it also holds the
  Apache-2.0 text that upstream uses for its \`tools/\` (none of which is vendored).

The name "MORS" is not covered by these licences (upstream \`TRADEMARK.md\`, not vendored).

## Files

Every vendored file with its sha256. test/mors-preset/vendor.test.ts re-hashes each one, fails on a file here that
is not listed, and checks that src/mors/preset/schema-0.1.json is a byte copy of the vendored schema.

| File | Licence | sha256 |
|---|---|---|
${rows.join('\n')}

## Local changes

${keptLocalChanges()}
## Re-vendoring

From the rp-core root, with a MORS checkout that has the commit:

\`\`\`sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit <sha>
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
\`\`\`

The tool copies the listed paths with \`git show <commit>:<path>\` (never the checkout's working tree), removes
vendored files the commit no longer has, and rewrites this file, keeping the "Local changes" section. Then run
\`TMPDIR=$HOME/.cache bun test test/mors-preset\` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts.
`;
  writeFileSync(VENDOR_MD, md);
  console.log(`vendored ${files.length} files from ${commit}`);
}

main();
