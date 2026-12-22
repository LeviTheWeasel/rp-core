// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core preset check <file> [--json]` (lead's note .notes/preset-v0-decisions.md D-279; MORS Preset v0 spec §3,
// §4, §7.8, §10.4, §14): load a MORS preset file, validate it (schema, static checks, MORS Logic and regex checks;
// src/mors/preset) and print its diagnostics. Nothing in the preset is evaluated or written anywhere.
//
// Output: text mode prints one line per diagnostic on stdout, `level code id path line:col message`, with `-` for
// a field the diagnostic does not have, and a summary line on stderr (`<file>: N errors, N warnings, N info`).
// Control and bidirectional-override characters in those lines are shown escaped (`\n`, `\u001b`), since ids,
// values and messages come from the file. --json prints the diagnostics as one JSON array on stdout (the
// `MorsDiagnostic` shape: code, level, message, id?, path?, pos?, data?).
// Exit 0 with no error-level diagnostic, 1 with any (schema violations included), 5 when the file can't be read or
// is not a `mors.preset` document (not UTF-8, not JSON, or no `"format": "mors.preset"`; --json still prints the
// one diagnostic saying why), 64 for a flag mistake (main.ts).

import { readFileSync } from 'node:fs';
import { checkPreset, type MorsDiagnostic } from '../mors/preset/index.ts';
import { CliError } from './commands.ts';
import type { Io } from './io.ts';
import { EXIT } from './oneshot.ts';

export interface PresetCheckArgs {
  file: string;
  json: boolean;
  io: Io;
}

const UNSAFE = /[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g;

/** A string from the file made safe for one terminal line. */
export function terminalSafe(s: string): string {
  return s.replace(UNSAFE, (c) => (c === '\n' ? '\\n' : c === '\t' ? '\\t' : c === '\r' ? '\\r' : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
}

/** One diagnostic as a text line: `level code id path line:col message`. */
export function diagnosticLine(d: MorsDiagnostic): string {
  const pos = d.pos ? `${d.pos.line}:${d.pos.col}` : '-';
  const path = d.path === undefined ? '-' : d.path === '' ? '/' : d.path;
  return [d.level, d.code, d.id ?? '-', path, pos, d.message].map((x) => terminalSafe(x)).join(' ');
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function cmdPresetCheck(args: PresetCheckArgs): number {
  const { io, file, json } = args;
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(file);
  } catch (e) {
    throw new CliError(`cannot read ${file}: ${e instanceof Error ? e.message : String(e)}`, EXIT.refused);
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    const message = 'The file is not UTF-8 text.';
    if (json) io.out.write(`${JSON.stringify([{ code: 'preset.invalid', level: 'error', message, path: '', data: { check: 'json' } }])}\n`);
    io.err.write(`rp-core: ${file}: ${message}\n`);
    return EXIT.refused;
  }
  const r = checkPreset(text);
  if (json) io.out.write(`${JSON.stringify(r.diagnostics)}\n`);
  if (r.status === 'not_json' || r.status === 'not_preset') {
    io.err.write(`rp-core: ${terminalSafe(file)}: ${terminalSafe(r.message ?? 'not a MORS preset')}\n`);
    return EXIT.refused;
  }
  if (!json) {
    for (const d of r.diagnostics) io.out.write(`${diagnosticLine(d)}\n`);
    const { error, warning, info } = r.counts;
    io.err.write(`${terminalSafe(file)}: ${plural(error, 'error', 'errors')}, ${plural(warning, 'warning', 'warnings')}, ${info} info\n`);
  }
  return r.ok ? EXIT.done : EXIT.error;
}
