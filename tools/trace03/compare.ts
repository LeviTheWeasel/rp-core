// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 draft of 2026-12-24 (PR #10, f9995f5); not a producer; will change or go when
// the text settles (lead's note D-323). Compares two Trace 0.3 documents by the draft's §6.2 procedure (coverage,
// alignment, inputs first, decisions with the §6.3 list rules, measured values) and runs the cheap §7 checks on both
// (checks.ts). Prints one JSON report.
//
//   bun tools/trace03/compare.ts <a.json> <b.json> [--schema <schema.json>] [--key <hmac key>] [--preset <preset.json>]
//
// --key lets the comparator compute digests of plain texts against redaction objects (§6.3). --preset enables the §7
// checks marked "with the preset". --schema adds each document's schema verdict.

import { checks, compare, validateSchema } from './checks.ts';
import type { Obj } from './map.ts';

const args = process.argv.slice(2);
let schema: string | undefined;
let key: string | undefined;
let presetPath: string | undefined;
const files: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === '--schema') schema = args[++i];
  else if (a === '--key') key = args[++i];
  else if (a === '--preset') presetPath = args[++i];
  else files.push(a);
}
if (files.length !== 2) {
  console.error('usage: bun tools/trace03/compare.ts <a.json> <b.json> [--schema <schema.json>] [--key <hmac key>] [--preset <preset.json>]');
  process.exit(2);
}
const [A, B] = (await Promise.all(files.map((f) => Bun.file(f).text()))).map((t) => JSON.parse(t) as Obj) as [Obj, Obj];
const preset = presetPath ? (JSON.parse(await Bun.file(presetPath).text()) as Obj) : undefined;
const report = {
  a: files[0],
  b: files[1],
  ...(schema ? { schema: { a: validateSchema(A, schema), b: validateSchema(B, schema) } } : {}),
  comparison: compare(A, B, key),
  checks: { a: checks(A, preset), b: checks(B, preset) },
};
console.log(JSON.stringify(report, null, 2));
