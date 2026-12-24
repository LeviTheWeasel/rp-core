// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323). Runs one `mors.preset.case` through rp-core's case runner with the opt-in
// observers and writes the run as a Trace 0.3 document (map.ts), then the schema verdict and the cheap §7 checks
// (checks.ts) on stderr.
//
//   bun tools/trace03/preset-case-trace.ts <case> --schema <schema.json> [--cases <dir>] [--align <example.json>]
//       [--redact <key> | --key-hex <hex> | --key-file <path> | --key-env <NAME>] [--summarise-above <n>]
//       [--preset-checks] [--out <file>]
//
// <case> is a case file; with --cases, a file name, a name without `.case.json`, or a case id in that directory (for
// the draft's own cases, `--cases <extract>/tests/preset/cases lantern`).
// --align reads the example and reports the §6.1 inputs where the strict run differs from it; it copies nothing:
// under aba2f60 every input the example holds is mapped from the case, so the aligned run is the strict run.
// --redact writes the shareable form of §3.7 with HMAC-SHA256 digests under <key> (its UTF-8 bytes); --key-hex takes
// the key as hex bytes; --key-file (the file's bytes) and --key-env (a variable's UTF-8 bytes) keep it off the command
// line, where shell history and `ps` show it. A key shorter than 32 bytes gets a warning (§3.7), the published test
// key excepted. --summarise-above sets `run.summarise_above` (§3.6). --preset-checks also runs the §7 checks
// marked "with the preset" (the case's preset file); `state_drift` ("with the input files") always runs, from the case's
// history (map.ts `caseInputs`). The document goes to stdout in canonical form (RFC 8785), or to --out. The draft
// schema is read from --schema; it is not vendored. Warnings (the published test key, §3.7; reading N-46) are printed
// in their own list, never among the findings.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { checks, schemaFailure, validateSchema } from './checks.ts';
import { alignmentReport, caseInputs, keyOption, keyWarning, traceCaseFile, type Key, type Obj } from './map.ts';

const USAGE = 'usage: bun tools/trace03/preset-case-trace.ts <case> --schema <schema.json> [--cases <dir>] [--align <example.json>] [--redact <key> | --key-hex <hex> | --key-file <path> | --key-env <NAME>] [--summarise-above <n>] [--preset-checks] [--out <file>]';
const args = process.argv.slice(2);
let schema: string | undefined;
let align: string | undefined;
let redactKey: Key | undefined;
let summariseAbove: number | undefined;
let casesDir: string | undefined;
let out: string | undefined;
let presetChecks = false;
const files: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === '--schema') schema = args[++i];
  else if (a === '--align') align = args[++i];
  else if (a === '--redact') redactKey = args[++i];
  else if (a === '--key-hex') {
    const hex = args[++i] ?? '';
    if (!/^([0-9a-fA-F]{2})+$/.test(hex)) {
      console.error('--key-hex: an even number of hex digits');
      process.exit(2);
    }
    redactKey = Buffer.from(hex, 'hex');
  } else if (a === '--key-file' || a === '--key-env') redactKey = keyOption(a, args[++i]);
  else if (a === '--summarise-above') summariseAbove = Number(args[++i]);
  else if (a === '--cases') casesDir = args[++i];
  else if (a === '--out') out = args[++i];
  else if (a === '--preset-checks') presetChecks = true;
  else files.push(a);
}
if (files.length !== 1 || schema === undefined || (summariseAbove !== undefined && !(Number.isInteger(summariseAbove) && summariseAbove >= 0))) {
  console.error(USAGE);
  process.exit(2);
}

/** A case path: as given, or a name or id in --cases. */
function casePath(name: string): string {
  if (casesDir === undefined) return name;
  for (const f of [join(casesDir, name), join(casesDir, `${name}.case.json`)]) if (existsSync(f)) return f;
  for (const f of readdirSync(casesDir).filter((x) => x.endsWith('.json'))) {
    try {
      if ((JSON.parse(readFileSync(join(casesDir, f), 'utf8')) as { id?: unknown }).id === name) return join(casesDir, f);
    } catch {
      /* not a case */
    }
  }
  console.error(`no case ${JSON.stringify(name)} in ${casesDir}`);
  process.exit(2);
}

const keyWarn = redactKey !== undefined ? keyWarning(redactKey) : undefined;
const example = align ? (JSON.parse(await Bun.file(align).text()) as Obj) : undefined;
const r = await traceCaseFile(casePath(files[0]!), { ...(example ? { align: example } : {}), ...(redactKey !== undefined ? { redactKey } : {}), ...(summariseAbove !== undefined ? { summariseAbove } : {}) });
const text = `${canonicalJson(r.doc)}\n`;
if (out) writeFileSync(out, text);
else process.stdout.write(text);
const verdict = validateSchema(r.doc, schema);
const c = verdict.valid
  ? checks(r.doc, presetChecks ? (r.presetValue as Obj) : undefined, { inputs: caseInputs(r.caseDoc, r.loaded) })
  : schemaFailure(verdict.errors);
const warnings: string[] = [...c.warnings, ...(keyWarn ? [keyWarn] : [])];
if ((r.doc.run as Obj).includes_text === true || (r.doc.run as Obj).replayable === true) warnings.push('includes_text or replayable is true: the trace holds the story; warn before sharing it (§3.7)');
console.error(
  JSON.stringify(
    {
      case: r.caseDoc.id,
      schema: { valid: verdict.valid, errors: verdict.errors, strict_true: verdict.strictCompile },
      checks: { findings: c.findings, skipped: c.skipped },
      warnings,
      ...(example ? { align: alignmentReport(r.doc, example) } : {}),
    },
    null,
    2,
  ),
);
