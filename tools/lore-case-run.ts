// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Runs MORS `mors.lore.case` files through rp-core's lore engine (src/mors/lore/case.ts, test tooling) and prints
// rp-core's actual result in the case's expectation shape, or why the case is unsupported or skipped, plus the
// differences when the case has expectations. One JSON document per case.
//
//   bun tools/lore-case-run.ts [--out <dir>] <case.json | directory>...
//
// --out writes <dir>/<case-id>.json instead of printing.

import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runLoreCaseFile } from '../src/mors/lore/case.ts';

const args = process.argv.slice(2);
let out: string | undefined;
const files: string[] = [];
const walk = (p: string): string[] =>
  statSync(p).isDirectory() ? readdirSync(p).sort().flatMap((n) => walk(join(p, n))) : p.endsWith('.case.json') ? [p] : [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') out = args[++i];
  else files.push(...walk(args[i]!));
}
if (files.length === 0) {
  console.error('usage: bun tools/lore-case-run.ts [--out <dir>] <case.json | directory>...');
  process.exit(2);
}
if (out) mkdirSync(out, { recursive: true });
let failed = 0;
for (const f of files) {
  const r = runLoreCaseFile(f);
  const id = r.doc?.id ?? f;
  const doc: Record<string, unknown> = { id, policy: r.doc?.policy ?? 'portable' };
  if (r.errors.length) doc.errors = r.errors;
  if (r.run?.status === 'ran') doc.actual = r.run.actual;
  else if (r.run?.status === 'unsupported') doc.unsupported = r.run.reasons;
  else if (r.run?.status === 'skipped') doc.skipped = r.run.reason;
  if (r.differences) doc.differences = r.differences;
  if (r.errors.length || r.differences?.length) failed++;
  const text = `${JSON.stringify(doc, null, 2)}\n`;
  if (out) writeFileSync(join(out, `${String(id).replace(/[^\w.-]/g, '_')}.json`), text);
  else process.stdout.write(text);
}
if (out) console.error(`${files.length} cases written to ${out}${failed ? `, ${failed} with errors or differences` : ''}`);
process.exit(failed ? 1 : 0);
