#!/usr/bin/env bun
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Vendors MORS material into test/fixtures/mors/, mirroring the upstream paths, and rewrites
// test/fixtures/mors/VENDOR.md (commits, dates, licence map, every file with its source commit and sha256). Files are
// read with `git show <commit>:<path>` from a MORS checkout, never from its working tree, so the result depends only
// on the commits. Every listed path comes from `--commit` unless an `--at <path>@<sha>` names another commit for it
// (repeatable), so normative texts can come from one commit while the fixtures still come from a branch that has not
// caught up. The path is one PATHS lists, or a file or directory (ending in `/`) under a directory PATHS lists; the
// most specific `--at` wins, so `--at tests/preset/@A --at tests/preset/cases/x.case.json@B` takes x from B and the
// rest of tests/preset/ from A. Files under the target that the list no longer names are removed.
// The "Local changes" section of an existing VENDOR.md is kept as it is.
//
//   bun tools/vendor-mors.ts --mors <path to a MORS checkout> --commit <sha> [--at <path>@<sha> ...]
//                            [--note <one line for VENDOR.md>]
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
  'spec/lore/0.1/spec.md',
  'schemas/lore/0.1/schema.json',
  'spec/trace/0.2/spec.md',
  'schemas/trace/0.2/schema.json',
  'examples/preset/lantern.json',
  'examples/trace/harbor-town.json',
  'tests/FORMAT.md',
  'tests/README.md',
  'tests/preset/',
  'tests/lore/',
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

/** Every value of a repeatable `--name value` flag. */
function args(name: string): string[] {
  const out: string[] = [];
  process.argv.forEach((a, i) => {
    if (a === `--${name}` && process.argv[i + 1] !== undefined) out.push(process.argv[i + 1]!);
  });
  return out;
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

type CommitInfo = { sha: string; date: string; subject: string };

function main(): void {
  const mors = arg('mors');
  const commitArg = arg('commit');
  if (!mors || !commitArg) {
    console.error('usage: bun tools/vendor-mors.ts --mors <MORS checkout> --commit <sha> [--at <path>@<sha> ...] [--note <text>]');
    process.exit(2);
  }
  const commits = new Map<string, CommitInfo>();
  const resolve = (ref: string): string => {
    const sha = git(mors, ['rev-parse', '--verify', `${ref}^{commit}`]).toString().trim();
    if (!commits.has(sha)) {
      const date = git(mors, ['show', '-s', '--format=%cI', sha]).toString().trim();
      const subject = git(mors, ['show', '-s', '--format=%s', sha]).toString().trim();
      commits.set(sha, { sha, date, subject });
    }
    return sha;
  };
  const commit = resolve(commitArg);
  const override = new Map<string, string>();
  const atArgs: string[] = [];
  for (const a of args('at')) {
    const k = a.lastIndexOf('@');
    const path = k > 0 ? a.slice(0, k) : '';
    if (!PATHS.some((p) => path === p || (p.endsWith('/') && path.startsWith(p))))
      throw new Error(`--at ${a}: the path must be one PATHS lists, or lie under a directory it lists (${PATHS.join(', ')})`);
    const sha = resolve(a.slice(k + 1));
    override.set(path, sha);
    atArgs.push(`--at ${path}@${sha}`);
  }

  // A path `under` a key: the key itself, or inside it when the key is a directory.
  const under = (path: string, key: string): boolean => path === key || (key.endsWith('/') && path.startsWith(key));
  const files: Array<{ path: string; commit: string }> = [];
  for (const p of [...PATHS, ...[...override.keys()].filter((k) => !PATHS.includes(k))]) {
    const from = override.get(p) ?? commit;
    const listed = git(mors, ['ls-tree', '-r', '--name-only', from, '--', p]).toString().split('\n').filter(Boolean);
    if (listed.length === 0) throw new Error(`${p} does not exist at ${from}`);
    // A file a more specific --at covers is taken from that commit instead.
    const mine = (f: string): boolean => ![...override.keys()].some((k) => k !== p && k.length > p.length && under(k, p) && under(f, k));
    for (const f of listed.filter(mine)) files.push({ path: f, commit: from });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const dup = files.find((f, i) => i > 0 && files[i - 1]!.path === f.path);
  if (dup) throw new Error(`${dup.path} is listed twice`);

  const rows: string[] = [];
  for (const f of files) {
    const bytes = git(mors, ['show', `${f.commit}:${f.path}`]);
    const dest = join(OUT, f.path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, bytes);
    rows.push(`| \`${f.path}\` | ${licenceOf(f.path)} | \`${f.commit.slice(0, 7)}\` | \`${createHash('sha256').update(bytes).digest('hex')}\` |`);
  }
  const wanted = new Set(files.map((f) => f.path));
  for (const p of walk(OUT)) {
    const rel = relative(OUT, p).split('\\').join('/');
    if (rel !== 'VENDOR.md' && !wanted.has(rel)) rmSync(p);
  }
  const used = [commit, ...[...new Set(override.values())].filter((c) => c !== commit)];
  const commitLines = used
    .map((c) => {
      const info = commits.get(c)!;
      return `- \`${c.slice(0, 7)}\` = \`${c}\` (${info.subject}), committed ${info.date}${c === commit ? '; every file not listed with another commit' : ''}`;
    })
    .join('\n');

  const note = arg('note');
  const md = `# Vendored MORS material

This directory mirrors files of the MORS repository, at their upstream paths (so relative paths inside them, such as
a case's \`"../../../examples/preset/lantern.json"\`, resolve unchanged). rp-core follows MORS here: the files are
never edited in place; a change goes upstream and comes back by re-vendoring. Each file comes from the commit its row
names.

- Upstream: ${UPSTREAM}
- Commit: \`${commit}\` (the default source commit)${note ? `\n- Note: ${note}` : ''}

Source commits:

${commitLines}

## Licences

As upstream \`LICENSE.md\` assigns them (copyright 2026 The MORS contributors):

- \`spec/\`: CC BY 4.0 (\`LICENSES/CC-BY-4.0.txt\`). Attribution: *MORS — Measurable Open Roleplay Standard,
  https://mors-rp.org, CC BY 4.0*.
- \`schemas/\`, \`tests/\`, \`examples/\`: CC0 1.0 (\`LICENSES/CC0-1.0.txt\`).
- \`LICENSE.md\` (an upstream root Markdown file): CC BY 4.0. \`LICENSES/\` is copied whole, so it also holds the
  Apache-2.0 text that upstream uses for its \`tools/\` (none of which is vendored).

The name "MORS" is not covered by these licences (upstream \`TRADEMARK.md\`, not vendored).

## Files

Every vendored file with its source commit and sha256. test/mors-preset/vendor.test.ts re-hashes each one, fails on
a file here that is not listed or a commit the list above does not name, and checks that
src/mors/preset/schema-0.1.json is a byte copy of the vendored Preset schema; test/mors-lore/check.test.ts checks
that src/mors/lore/schema-0.1.json is a byte copy of the vendored Lore schema.

| File | Licence | Commit | sha256 |
|---|---|---|---|
${rows.join('\n')}

## Local changes

${keptLocalChanges()}
## Re-vendoring

From the rp-core root, with a MORS checkout that has the commits. This set was made with:

\`\`\`sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit ${commit}${atArgs.map((a) => ` \\\n  ${a}`).join('')}
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
cp test/fixtures/mors/schemas/lore/0.1/schema.json src/mors/lore/schema-0.1.json
\`\`\`

The tool copies the listed paths with \`git show <commit>:<path>\` (never the checkout's working tree), removes
vendored files the commits no longer have, and rewrites this file, keeping the "Local changes" section. Then run
\`TMPDIR=$HOME/.cache bun test test/mors-preset test/mors-lore\` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts, and the KNOWN and UNSUPPORTED lists
in test/mors-lore/cases.test.ts.
`;
  writeFileSync(VENDOR_MD, md);
  console.log(`vendored ${files.length} files from ${commit}`);
}

main();
