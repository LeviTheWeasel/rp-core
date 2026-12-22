// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core preset check <file> [--json]` (lead's note .notes/preset-v0-decisions.md D-279; MORS Preset v0 spec §3,
// §4, §7.8, §10.4, §14): load a MORS preset file, validate it (schema, static checks, MORS Logic and regex checks;
// src/mors/preset) and print its diagnostics. Nothing in the preset is evaluated or written anywhere.
//
// `rp-core preset run <case.json> [--json]` (D-277, D-279; spec §5, §6, §8): run one `mors.preset.case` file
// (src/mors/preset/case.ts): the assembly, then the commit stage when the case has a reply and this build has it.
// Text mode prints the message list (index, role, origin, content indented) and the block decisions, then the
// diagnostics as in check; display text, if any, is shown through the §11.4 floor (sanitize.ts). --json prints the
// whole result; its display text is raw and listed under "untrusted". Exit 0 without error-level diagnostics, 1
// with any, 5 when the case can't be read, is not a valid case or can't run (its preset unreadable or invalid in
// shape, a history that needs replay), 64 for a flag mistake.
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
import { runCaseFile, type CaseHooks } from '../mors/preset/case.ts';
import type { MessageOrigin } from '../mors/preset/assemble.ts';
import { sanitizeDisplay } from '../mors/preset/sanitize.ts';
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

// ---------------------------------------------------------------------------------------------------- run

export interface PresetRunArgs {
  file: string;
  json: boolean;
  io: Io;
  /** Hooks for the state and transform stages (tests; the default is the case runner's). */
  hooks?: CaseHooks;
}

function originLabel(o: MessageOrigin | undefined): string {
  if (!o) return '-';
  switch (o.from) {
    case 'block':
      return o.block;
    case 'history':
      return `history${o.message !== undefined ? `:${o.message}` : `#${o.index}`}`;
    case 'card.depth_prompt':
      return 'card.depth_prompt';
    case 'lore':
      return `lore${o.entry !== undefined ? `:${o.entry}` : `#${o.index}`}`;
    case 'continue':
      return 'continue';
  }
}

/** Text shown indented, one terminal-safe line per line of the text. */
function indented(text: string, pad = '    '): string {
  return text
    .split(/\r\n|\n|\r/)
    .map((l) => `${pad}${terminalSafe(l)}`)
    .join('\n');
}

export async function cmdPresetRun(args: PresetRunArgs): Promise<number> {
  const { io, file, json } = args;
  const r = await runCaseFile(file, args.hooks);
  if (r.errors.length > 0 || !r.run || !r.run.assembly) {
    if (json) io.out.write(`${JSON.stringify({ case: r.doc?.id ?? null, errors: r.errors, diagnostics: r.run?.diagnostics ?? [] })}\n`);
    for (const e of r.errors) io.err.write(`rp-core: ${terminalSafe(file)}: ${e.path === '' ? '' : `${terminalSafe(e.path)}: `}${terminalSafe(e.message)}\n`);
    return EXIT.refused;
  }
  const run = r.run;
  const a = run.assembly!;
  const ext = a.extensions['rp-core'];
  const errors = run.diagnostics.filter((d) => d.level === 'error').length;
  if (json) {
    const out: Record<string, unknown> = { case: r.doc!.id, messages: a.messages, diagnostics: run.diagnostics, extensions: a.extensions, not_run: run.notRun };
    if (run.commit) {
      out.commit = run.commit;
      if (run.commit.display !== undefined) out.untrusted = ['commit.display'];
    }
    io.out.write(`${JSON.stringify(out)}\n`);
    return errors > 0 ? EXIT.error : EXIT.done;
  }
  io.out.write(`case ${terminalSafe(r.doc!.id)}: ${a.messages.length} ${a.messages.length === 1 ? 'message' : 'messages'}\n`);
  a.messages.forEach((m, i) => {
    io.out.write(`#${i + 1} ${m.role} [${terminalSafe(originLabel(ext.origins[i]))}]\n${indented(m.content)}\n`);
  });
  io.out.write('blocks:\n');
  const width = Math.max(...ext.blocks.map((b) => b.id.length), 2);
  for (const b of ext.blocks) {
    const where = b.messages.length > 0 ? ` -> #${b.messages.map((n) => n + 1).join(',')}` : '';
    const what = [b.ran ? 'ran' : 'skipped', b.phase !== 'normal' ? b.phase : '', b.reason ?? '', b.override ? `override ${b.override}` : ''].filter((x) => x !== '').join(' ');
    io.out.write(`  ${b.id.padEnd(width)}  ${what}${where}\n`);
  }
  if (ext.removed && ext.removed.length > 0) {
    io.out.write('removed by the budget:\n');
    for (const x of ext.removed) io.out.write(`  ${x.kind === 'history' ? `history ${x.message ?? `#${x.index}`}` : `examples ${x.block} dialogue ${x.dialogue + 1}`}\n`);
  }
  if (run.commit) {
    if (run.commit.stored !== undefined) io.out.write(`stored:\n${indented(run.commit.stored)}\n`);
    if (run.commit.display !== undefined) io.out.write(`display (sanitised):\n${indented(sanitizeDisplay(run.commit.display))}\n`);
  }
  for (const d of run.diagnostics) io.out.write(`${diagnosticLine(d)}\n`);
  for (const s of run.notRun) io.err.write(`rp-core: ${terminalSafe(file)}: the ${s} stage is not available in this build\n`);
  const counts = { error: 0, warning: 0, info: 0 };
  for (const d of run.diagnostics) counts[d.level]++;
  io.err.write(`${terminalSafe(file)}: ${plural(counts.error, 'error', 'errors')}, ${plural(counts.warning, 'warning', 'warnings')}, ${counts.info} info\n`);
  return errors > 0 ? EXIT.error : EXIT.done;
}
