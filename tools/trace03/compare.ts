// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323). Compares two Trace 0.3 documents by the draft's §6.2 procedure (coverage,
// alignment, inputs first, decisions with the §6.3 list rules, measured values) and runs the §7 checks on both
// (checks.ts). Prints one JSON report.
//
//   bun tools/trace03/compare.ts <a.json> <b.json> [--schema <schema.json>]
//       [--key <hmac key> | --key-hex <hex> | --key-file <path> | --key-env <NAME>]
//       [--preset <preset.json>] [--case <case.json>]
//
// --key (UTF-8 bytes), --key-hex, --key-file (the file's bytes) or --key-env (a variable's UTF-8 bytes; the last two keep
// the key out of shell history and `ps`) lets the comparator compute digests of plain texts against redaction objects
// (§6.3). --preset enables the §7 checks marked "with the preset". --case gives the checks the input files of a
// `mors.preset.case` (`state_drift` from its history; map.ts `caseInputs`). --schema adds each document's schema
// verdict (the schema is read from the path; it is not vendored). The §7 warnings (the published test key, reading
// N-46) are listed apart from the findings.

import { checks, compare, schemaFailure, validateSchema } from './checks.ts';
import { caseInputs, keyOption, keyWarning, runObserved, type Key, type Obj } from './map.ts';

const USAGE = 'usage: bun tools/trace03/compare.ts <a.json> <b.json> [--schema <schema.json>] [--key <hmac key> | --key-hex <hex> | --key-file <path> | --key-env <NAME>] [--preset <preset.json>] [--case <case.json>]';
const args = process.argv.slice(2);
let schema: string | undefined;
let key: Key | undefined;
let presetPath: string | undefined;
let casePath: string | undefined;
const files: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === '--schema') schema = args[++i];
  else if (a === '--key') key = args[++i];
  else if (a === '--key-hex') {
    const hex = args[++i] ?? '';
    if (!/^([0-9a-fA-F]{2})+$/.test(hex)) {
      console.error('--key-hex: an even number of hex digits');
      process.exit(2);
    }
    key = Buffer.from(hex, 'hex');
  } else if (a === '--key-file' || a === '--key-env') key = keyOption(a, args[++i]);
  else if (a === '--preset') presetPath = args[++i];
  else if (a === '--case') casePath = args[++i];
  else files.push(a);
}
if (files.length !== 2) {
  console.error(USAGE);
  process.exit(2);
}
const [A, B] = (await Promise.all(files.map((f) => Bun.file(f).text()))).map((t) => JSON.parse(t) as Obj) as [Obj, Obj];
const preset = presetPath ? (JSON.parse(await Bun.file(presetPath).text()) as Obj) : undefined;
let inputs: ReturnType<typeof caseInputs> | undefined;
if (casePath) {
  const { caseDoc, run } = await runObserved(casePath);
  inputs = caseInputs(caseDoc, run.loaded);
}
const check = (d: Obj) => {
  const v = schema ? validateSchema(d, schema) : undefined;
  if (v && !v.valid) return schemaFailure(v.errors);
  return checks(d, preset, inputs ? { inputs } : {});
};
const report = {
  a: files[0],
  b: files[1],
  ...(schema ? { schema: { a: validateSchema(A, schema), b: validateSchema(B, schema) } } : {}),
  ...(key !== undefined && keyWarning(key) ? { warnings: [keyWarning(key)] } : {}),
  comparison: compare(A, B, key),
  checks: { a: check(A), b: check(B) },
};
console.log(JSON.stringify(report, null, 2));
