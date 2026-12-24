// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core preset check <file> [--json]` (lead's note .notes/preset-v0-decisions.md D-279; MORS Preset 0.1 spec,
// vendored at test/fixtures/mors/spec/preset/0.1/spec.md, §3, §4, §7.8, §10.4, §14): load a MORS preset file,
// validate it (schema, static checks, MORS Logic and regex checks; src/mors/preset) and print its diagnostics.
// Nothing in the preset is evaluated or written anywhere.
//
// `rp-core preset run <case.json> [--json]` (D-277, D-279; spec §5, §6, §8, §9.3, §9.6; tests/FORMAT.md; rev2 items
// IN1, ST10, ST12, N-9.4-5, N-5.3-1): run one `mors.preset.case` file (src/mors/preset/case.ts): the history's commits
// replayed from the case's `state` or the defaults (ops that no longer apply are `state.replay` diagnostics), the
// assembly, then the commit stage when the case has a reply and this build has it.
// Text mode prints the message list (index, role, origin, content indented) and the block decisions (an
// `override_applied` / `override_blocked` reason is named once, as `override applied|blocked`; N-5.3-1), then the
// diagnostics as in check; with a commit stage, each capture (matches and ops, or why not), the state after the
// reply (or why it was discarded) and the stored text (a kept stopped reply has one too); display text, if any, is
// shown through the §11.4 floor (sanitize.ts). Every id and value from the case is shown terminal-safe. While a case
// runs, SIGINT, SIGTERM and SIGHUP kill the regex child before the CLI exits. --json prints the
// whole result; its display text is raw and listed under "untrusted". Exit 0 without error-level diagnostics, 1
// with any, 5 when the case can't be read, is not a valid case or can't run (its preset unreadable or invalid in
// shape, a malformed history commit, a history that needs replay, a reply that does not start with the prefill it
// says it includes), 64 for a flag mistake.
//
// Output: text mode prints one line per diagnostic on stdout, `level code id path line:col message`, with `-` for
// a field the diagnostic does not have, and a summary line on stderr (`<file>: N errors, N warnings, N info`, then
// `; profiles Core, Logic, …` with the §13 profiles the loader derived (W7) when the file passed the schema).
// Control and bidirectional-override characters in those lines are shown escaped (`\n`, `\u001b`), since ids,
// values and messages come from the file. --json prints the diagnostics as one JSON array on stdout (the
// `MorsDiagnostic` shape: code, level, message, id?, path?, pos?, data?).
// A file that fails the schema gets its schema errors, then any reserved names (Preset §12, the one static check that
// runs on a refused file), and no other check (the others need a valid shape); a stderr line says so.
// Exit 0 with no error-level diagnostic, 1 with any (schema violations included), 5 when the file can't be read or
// is not a `mors.preset` document (not UTF-8, not JSON, or no `"format": "mors.preset"`; --json still prints the
// one diagnostic saying why), 64 for a flag mistake (main.ts).
//
// `rp-core preset test <case.json|dir>... [--json]` (D-277, D-279): run every case named, and every `*.case.json`
// under each directory named (recursively, in code-point order of the relative path; dot entries skipped), and
// compare each run with the case's `expect` (case.ts compareCase). Text mode prints one line per case on stdout,
// `PASS <file> <id>`, `FAIL <file> <id>: <path>: <message>` with the first difference's expected and actual values
// (JSON, cut at 300 characters) and how many more differences there are, or `SKIP <file> <id>: no expect`
// (`SKIP <file> <id>: expect lists turn, …` for a case whose expect lists `turn`, FORMAT: never compared); a case
// that can't be read, is not a valid case or can't run is a FAIL with its first error. The counts go to stderr.
// --json prints one array: {file, case, status: pass | fail | skip, reason?, errors?, differences?} per case, every
// difference included. Exit 0 when every compared case passed, 1 when any case failed, 5 when a path can't be read,
// a directory holds no case file or no case has `expect`, 64 for a flag mistake.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkPreset, type MorsDiagnostic } from '../mors/preset/index.ts';
import { canonicalJson, runCaseFile, type CaseDifference, type CaseError, type CaseHooks } from '../mors/preset/case.ts';
import type { MessageOrigin } from '../mors/preset/assemble.ts';
import { sanitizeDisplay } from '../mors/preset/sanitize.ts';
import { regexRunner } from '../mors/preset/regex/runner.ts';
import type { CaptureTrace } from '../mors/preset/state.ts';
import type { Profile } from '../mors/preset/types.ts';
import { CliError } from './commands.ts';
import type { Io } from './io.ts';
import { EXIT } from './oneshot.ts';

export interface PresetCheckArgs {
  file: string;
  json: boolean;
  io: Io;
}

const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029]/g;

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

/** The §13 profile names as the spec writes them. */
const PROFILE_NAMES: Readonly<Record<Profile, string>> = { core: 'Core', logic: 'Logic', state: 'State', transforms: 'Transforms' };

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * While a case runs, a signal (Ctrl-C, SIGTERM, SIGHUP) kills the regex child before this process exits with the
 * usual 128 + signal number; without it, a child in the middle of a long regex would outlive the CLI for a moment
 * (its watchdog notices within ≈ 100 ms). Returns the function that removes the handlers.
 */
function killRegexChildOnSignal(): () => void {
  const codes = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const;
  const handlers = Object.entries(codes).map(([sig, code]) => {
    const h = () => {
      regexRunner().close();
      process.exit(code);
    };
    process.on(sig as NodeJS.Signals, h);
    return [sig, h] as const;
  });
  return () => {
    for (const [sig, h] of handlers) process.off(sig as NodeJS.Signals, h);
  };
}

export function cmdPresetCheck(args: PresetCheckArgs): number {
  const { io, file, json } = args;
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(file);
  } catch (e) {
    throw new CliError(`cannot read ${terminalSafe(file)}: ${terminalSafe(errText(e))}`, EXIT.refused);
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    const message = 'the file is not UTF-8 text.';
    if (json) io.out.write(`${JSON.stringify([{ code: 'preset.invalid', level: 'error', message, path: '', data: { check: 'utf8' } }])}\n`);
    io.err.write(`rp-core: ${terminalSafe(file)}: ${message}\n`);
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
    if (r.status === 'invalid_shape') io.err.write('rp-core: schema errors are listed first, then reserved names; the other checks run once the schema errors are fixed\n');
    const profiles = r.loaded ? `; profiles ${r.loaded.profiles.map((p) => PROFILE_NAMES[p]).join(', ')}` : '';
    io.err.write(`${terminalSafe(file)}: ${plural(error, 'error', 'errors')}, ${plural(warning, 'warning', 'warnings')}, ${info} info${profiles}\n`);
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
  const unhook = killRegexChildOnSignal();
  let r: Awaited<ReturnType<typeof runCaseFile>>;
  try {
    r = await runCaseFile(file, args.hooks);
  } finally {
    unhook();
  }
  if (r.errors.length > 0 || !r.run || !r.run.assembly) {
    // A refused preset (case with `expect`) comes back without errors of its own: they are the run's.
    const errs = r.errors.length > 0 ? r.errors : (r.run?.errors ?? []);
    if (json) io.out.write(`${JSON.stringify({ case: r.doc?.id ?? r.id ?? null, errors: errs, diagnostics: r.run?.diagnostics ?? [] })}\n`);
    for (const e of errs) io.err.write(`rp-core: ${terminalSafe(file)}: ${e.path === '' ? '' : `${terminalSafe(e.path)}: `}${terminalSafe(e.message)}\n`);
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
    // `override_applied` / `override_blocked` with the override named says the same thing twice: name it once.
    const reason = (b.reason === 'override_applied' || b.reason === 'override_blocked') && b.override ? '' : (b.reason ?? '');
    const what = [b.ran ? 'ran' : 'skipped', b.phase !== 'normal' ? b.phase : '', reason, b.override ? `override ${b.override}` : ''].filter((x) => x !== '').join(' ');
    io.out.write(`  ${terminalSafe(b.id.padEnd(width))}  ${terminalSafe(what)}${where}\n`);
  }
  if (ext.removed.length > 0) {
    io.out.write('removed by the budget:\n');
    for (const x of ext.removed) {
      // The history removals are one range of the oldest messages (§8.3, FORMAT); a dialogue by its place in card.examples.
      const line =
        x.kind === 'history'
          ? `history ${x.count === 1 ? 'message' : 'messages'} ${x.from ?? '(no id)'}${x.count === 1 ? '' : ` to ${x.to ?? '(no id)'}`} (${x.count})`
          : `examples dialogue ${x.index + 1}`;
      io.out.write(`  ${terminalSafe(line)}\n`);
    }
  }
  if (run.commit) {
    const caps = Array.isArray(run.commit.captures) ? (run.commit.captures as CaptureTrace[]) : [];
    if (caps.length > 0) {
      io.out.write('captures:\n');
      for (const c of caps) {
        const what = !c.ran
          ? `skipped ${c.reason ?? ''}`.trim()
          : c.regex !== undefined
            ? c.regex.replace('_', ' ')
            : c.no_match
              ? 'no match'
              : `${plural(c.matches.length, 'match', 'matches')}, ${plural(c.ops.length, 'op', 'ops')}`;
        io.out.write(`  ${terminalSafe(c.id)}  ${what}\n`);
      }
    }
    if (typeof run.commit.discarded === 'string') io.out.write(`commit: discarded (${terminalSafe(run.commit.discarded)})\n`);
    else if (run.commit.state_after !== undefined) io.out.write(`state after:\n${indented(canonicalJson(run.commit.state_after))}\n`);
    if (run.commit.stored !== undefined) io.out.write(`stored:\n${indented(run.commit.stored)}\n`);
    if (run.commit.display !== undefined) io.out.write(`display (sanitised):\n${indented(sanitizeDisplay(run.commit.display))}\n`);
  }
  for (const d of run.diagnostics) io.out.write(`${diagnosticLine(d)}\n`);
  for (const s of run.notRun) io.err.write(s === 'turn' ? `rp-core: ${terminalSafe(file)}: expect.turn (a MORS Trace 0.3 part) is not compared by this runner\n` : `rp-core: ${terminalSafe(file)}: the ${s} stage is not available in this build\n`);
  const counts = { error: 0, warning: 0, info: 0 };
  for (const d of run.diagnostics) counts[d.level]++;
  io.err.write(`${terminalSafe(file)}: ${plural(counts.error, 'error', 'errors')}, ${plural(counts.warning, 'warning', 'warnings')}, ${counts.info} info\n`);
  return errors > 0 ? EXIT.error : EXIT.done;
}

// ---------------------------------------------------------------------------------------------------- test

export interface PresetTestArgs {
  paths: readonly string[];
  json: boolean;
  io: Io;
  /** Hooks for every case (tests; the default is the case runner's). */
  hooks?: CaseHooks;
}

/** One case's verdict in `preset test`. */
export type PresetTestResult = {
  file: string;
  case: string | null;
  status: 'pass' | 'fail' | 'skip';
  /** Why a case is skipped besides having no `expect`: `turn` (FORMAT: a runner that cannot compare `turn` skips the case). */
  reason?: 'turn';
  errors?: CaseError[];
  differences?: CaseDifference[];
};

const CASE_SUFFIX = '.case.json';

/** The `*.case.json` files under a directory, recursively, sorted by relative path (code points); dot entries skipped. */
function caseFilesUnder(dir: string): string[] {
  const out: string[] = [];
  const walk = (rel: string): void => {
    const entries = readdirSync(join(dir, rel), { withFileTypes: true }).filter((e) => !e.name.startsWith('.'));
    for (const e of entries) {
      const r = rel === '' ? e.name : `${rel}/${e.name}`;
      if (e.isDirectory()) walk(r);
      else if (e.isFile() && e.name.endsWith(CASE_SUFFIX)) out.push(r);
    }
  };
  walk('');
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map((r) => join(dir, r));
}

/** A value for one terminal line: JSON, cut. */
function shortJson(v: unknown, max = 300): string {
  const t = v === undefined ? '(absent)' : typeof v === 'string' ? JSON.stringify(v) : canonicalJson(v);
  return terminalSafe([...t].length > max ? `${[...t].slice(0, max).join('')}…` : t);
}

export async function cmdPresetTest(args: PresetTestArgs): Promise<number> {
  const { io, json } = args;
  // Every path first: a path that can't be read or a directory without cases refuses the whole run.
  const files: string[] = [];
  for (const p of args.paths) {
    let isDir: boolean;
    try {
      isDir = statSync(p).isDirectory();
    } catch (e) {
      throw new CliError(`cannot read ${terminalSafe(p)}: ${terminalSafe(errText(e))}`, EXIT.refused);
    }
    if (!isDir) {
      files.push(p);
      continue;
    }
    let found: string[];
    try {
      found = caseFilesUnder(p);
    } catch (e) {
      throw new CliError(`cannot read ${terminalSafe(p)}: ${terminalSafe(errText(e))}`, EXIT.refused);
    }
    if (found.length === 0) throw new CliError(`${terminalSafe(p)} holds no ${CASE_SUFFIX} file`, EXIT.refused);
    files.push(...found);
  }
  const results: PresetTestResult[] = [];
  const unhook = killRegexChildOnSignal();
  try {
  for (const file of files) {
    const r = await runCaseFile(file, args.hooks);
    const id = r.doc?.id ?? r.id ?? null;
    let res: PresetTestResult;
    if (r.errors.length > 0 || (!r.run?.ran && !r.run?.refused)) res = { file, case: id, status: 'fail', errors: r.errors.length > 0 ? r.errors : [{ path: '', message: 'the case did not run.' }] };
    else if (!r.doc?.expect) res = { file, case: id, status: 'skip' };
    else if (r.skipped === 'turn') res = { file, case: id, status: 'skip', reason: 'turn' };
    else {
      const differences = r.differences ?? [];
      res = differences.length === 0 ? { file, case: id, status: 'pass' } : { file, case: id, status: 'fail', differences };
    }
    results.push(res);
    if (json) continue;
    const head = `${res.status.toUpperCase()} ${terminalSafe(file)} ${terminalSafe(id ?? '-')}`;
    if (res.status === 'pass') io.out.write(`${head}\n`);
    else if (res.status === 'skip') io.out.write(`${head}: ${res.reason === 'turn' ? 'expect lists turn, which this runner does not compare' : 'no expect'}\n`);
    else if (res.errors) {
      const e = res.errors[0]!;
      io.out.write(`${head}: ${e.path === '' ? '' : `${terminalSafe(e.path)}: `}${terminalSafe(e.message)}\n`);
      if (res.errors.length > 1) io.out.write(`    (${plural(res.errors.length - 1, 'more error', 'more errors')})\n`);
    } else {
      const d = res.differences![0]!;
      io.out.write(`${head}: ${terminalSafe(d.path === '' ? '/' : d.path)}: ${terminalSafe(d.message)}\n`);
      if ('expected' in d) io.out.write(`    expected ${shortJson(d.expected)}\n`);
      if ('actual' in d) io.out.write(`    actual   ${shortJson(d.actual)}\n`);
      if (res.differences!.length > 1) io.out.write(`    (${plural(res.differences!.length - 1, 'more difference', 'more differences')})\n`);
    }
  }
  } finally {
    unhook();
  }
  const count = (s: PresetTestResult['status']): number => results.filter((x) => x.status === s).length;
  const passed = count('pass');
  const failed = count('fail');
  const skipped = count('skip');
  if (json) io.out.write(`${JSON.stringify(results)}\n`);
  else io.err.write(`${passed} passed, ${failed} failed, ${skipped} skipped\n`);
  if (failed > 0) return EXIT.error;
  if (passed === 0) {
    io.err.write(results.some((x) => x.reason === 'turn') ? 'rp-core: no case has an expect this runner compares (no expect, or expect.turn): nothing was compared\n' : 'rp-core: no case has expect: nothing was compared\n');
    return EXIT.refused;
  }
  return EXIT.done;
}
