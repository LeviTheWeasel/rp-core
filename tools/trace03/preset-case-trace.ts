// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 draft of 2026-12-24 (PR #10, f9995f5); not a producer; will change or go when
// the text settles (lead's note D-323). Runs one `mors.preset.case` through rp-core's case runner with the opt-in
// observers and writes the run as a Trace 0.3 document (map.ts), then the schema verdict and the cheap §7 checks
// (checks.ts) on stderr.
//
//   bun tools/trace03/preset-case-trace.ts <case.json> --schema <schema.json> [--align <example.json>]
//       [--redact <key>] [--preset-checks] [--out <file>]
//
// --align copies from the example exactly the inputs a case lacks (reply.message_id, run.seed, run.mode, run.cost,
// run.settings, message_count). --redact writes the shareable form of §3.7 with HMAC-SHA256 digests under <key>.
// --preset-checks also runs the §7 checks marked "with the preset" (the case's preset file). The document goes to
// stdout in canonical form (RFC 8785), or to --out. The draft schema is read from --schema; it is not vendored.

import { writeFileSync } from 'node:fs';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { checks, validateSchema } from './checks.ts';
import { traceCaseFile, type Obj } from './map.ts';

const args = process.argv.slice(2);
let schema: string | undefined;
let align: string | undefined;
let redactKey: string | undefined;
let out: string | undefined;
let presetChecks = false;
const files: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === '--schema') schema = args[++i];
  else if (a === '--align') align = args[++i];
  else if (a === '--redact') redactKey = args[++i];
  else if (a === '--out') out = args[++i];
  else if (a === '--preset-checks') presetChecks = true;
  else files.push(a);
}
if (files.length !== 1 || schema === undefined) {
  console.error('usage: bun tools/trace03/preset-case-trace.ts <case.json> --schema <schema.json> [--align <example.json>] [--redact <key>] [--preset-checks] [--out <file>]');
  process.exit(2);
}
const example = align ? (JSON.parse(await Bun.file(align).text()) as Obj) : undefined;
const r = await traceCaseFile(files[0]!, { ...(example ? { align: example } : {}), ...(redactKey !== undefined ? { redactKey } : {}) });
const text = `${canonicalJson(r.doc)}\n`;
if (out) writeFileSync(out, text);
else process.stdout.write(text);
const verdict = validateSchema(r.doc, schema);
const c = verdict.valid ? checks(r.doc, presetChecks ? (r.presetValue as Obj) : undefined) : { findings: [], skipped: [{ check: '*', why: 'the document fails the schema (§7: not checked further)' }] };
console.error(JSON.stringify({ case: r.caseDoc.id, schema: { valid: verdict.valid, errors: verdict.errors, strict_true: verdict.strictCompile }, checks: c }, null, 2));
