// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core explain --report <trace.json>` (D-265 item 8): a saved MORS Trace read back for the human
// views, with no engine. Only `format: "mors.trace"`, `version: "0.2"` is taken, checked by this
// small hand-written structural check (ajv stays test-only): the fields the views read have the
// types they read them as, no object carries a field the schema does not allow, no turn decides an
// entry twice, and a delivered decision names its delivery. It is not the schema: a document that
// passes may still break a rule the schema states (a value range, a count, an enum another producer
// extended), and the views render it and --json re-emits it as read.

import { readFileSync } from 'node:fs';
import { scrubStrings } from './canonical.ts';
import { TRACE_FORMAT, TRACE_VERSION, type TraceDocument } from './types.ts';

/** Why a saved trace cannot be read: no such file (not_found), or not a 0.2 trace (invalid_params). */
export type TraceReadFailure = { ok: false; code: 'not_found' | 'invalid_params'; message: string };

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** The keys each object may have (the schema's additionalProperties: false). */
const KEYS = {
  // `$schema` (Trace 0.2 revision 4 §2): a schema URL for editors and validators; readers ignore it.
  top: ['$schema', 'format', 'version', 'producer', 'run', 'turns', 'extensions'],
  run: ['mode', 'seed', 'books', 'cost', 'settings', 'includes_text', 'source', 'includes_titles', 'filter', 'diagnostics'],
  book: ['binding', 'name', 'scope', 'revision', 'digest', 'entries', 'settings', 'shadowed_by'],
  turn: [
    'index', 'message_id', 'chat_length', 'generation', 'greeting_index', 'seed', 'recomputed', 'passes', 'budget',
    'entries', 'deliveries', 'diagnostics', 'mode', 'status', 'cost_scale', 'message_count',
  ],
  decision: [
    'ref', 'title', 'result', 'stopped_at', 'reason', 'via', 'matched_keys', 'pass', 'roll', 'group', 'cost', 'timers',
    'placement', 'regex_errors', 'text', 'policy_notes', 'woken_by',
  ],
} as const;

/** The first key of `v` the schema does not allow at `path`, as a problem, or null. */
function unknownKey(v: Record<string, unknown>, allowed: readonly string[], path: string): string | null {
  const extra = Object.keys(v).find((k) => !allowed.includes(k));
  return extra === undefined ? null : `${path} has a field the 0.2 schema does not allow: ${JSON.stringify(extra)}`;
}

/** The first problem with a ref at `path`, or null. */
function refProblem(v: unknown, path: string): string | null {
  if (!isObj(v)) return `${path} is not an object`;
  if (!isStr(v['binding']) || !isStr(v['entry'])) return `${path} needs a binding and an entry (strings)`;
  return null;
}

/** The first problem with an optional list of diagnostics at `path`, or null. */
function diagnosticsProblem(v: unknown, path: string): string | null {
  if (v === undefined) return null;
  if (!Array.isArray(v)) return `${path} is not an array`;
  for (const [i, d] of v.entries()) {
    if (!isObj(d) || !isStr(d['code']) || !isStr(d['severity'])) return `${path}[${i}] needs a code and a severity (strings)`;
    if (d['message'] !== undefined && !isStr(d['message'])) return `${path}[${i}].message is not a string`;
    if (d['ref'] !== undefined) {
      const p = refProblem(d['ref'], `${path}[${i}].ref`);
      if (p) return p;
    }
  }
  return null;
}

function runProblem(run: unknown): string | null {
  if (!isObj(run)) return 'run is not an object';
  const extra = unknownKey(run, KEYS.run, 'run');
  if (extra) return extra;
  if (!isStr(run['mode'])) return 'run.mode is not a string';
  if (!isObj(run['cost'])) return 'run.cost is not an object';
  if (!Array.isArray(run['books'])) return 'run.books is not an array';
  for (const [i, b] of run['books'].entries()) {
    if (!isObj(b) || !isStr(b['binding']) || !isStr(b['name']) || !isStr(b['scope'])) return `run.books[${i}] needs a binding, a name and a scope (strings)`;
    const p = unknownKey(b, KEYS.book, `run.books[${i}]`);
    if (p) return p;
  }
  if (run['settings'] !== undefined && !isObj(run['settings'])) return 'run.settings is not an object';
  if (run['filter'] !== undefined) {
    const f = run['filter'];
    if (!isObj(f) || !Array.isArray(f['refs'])) return 'run.filter.refs is not an array';
    for (const [i, r] of f['refs'].entries()) {
      const p = refProblem(r, `run.filter.refs[${i}]`);
      if (p) return p;
    }
  }
  return diagnosticsProblem(run['diagnostics'], 'run.diagnostics');
}

function turnProblem(t: unknown, at: string): string | null {
  if (!isObj(t)) return `${at} is not an object`;
  const extra = unknownKey(t, KEYS.turn, at);
  if (extra) return extra;
  if (!isCount(t['index'])) return `${at}.index is not a whole number`;
  if (!isCount(t['chat_length'])) return `${at}.chat_length is not a whole number`;
  if (!isStr(t['generation'])) return `${at}.generation is not a string`;
  if (!Array.isArray(t['entries'])) return `${at}.entries is not an array`;
  const decided = new Set<string>();
  for (const [i, d] of t['entries'].entries()) {
    const path = `${at}.entries[${i}]`;
    if (!isObj(d)) return `${path} is not an object`;
    const extra = unknownKey(d, KEYS.decision, path);
    if (extra) return extra;
    const p = refProblem(d['ref'], `${path}.ref`);
    if (p) return p;
    const ref = d['ref'] as Record<string, string>;
    const key = `${ref['binding']}\u0000${ref['entry']}`;
    if (decided.has(key)) return `${path} decides ${ref['binding']}:${ref['entry']} a second time in the turn`;
    decided.add(key);
    if (!isStr(d['result'])) return `${path}.result is not a string`;
    const placement = d['placement'];
    if (placement !== undefined && !(isObj(placement) && isObj(placement['requested']) && isStr(placement['requested']['anchor']) && isStr(placement['status']))) {
      return `${path}.placement needs a requested anchor and a status`;
    }
    if (d['matched_keys'] !== undefined && !(Array.isArray(d['matched_keys']) && d['matched_keys'].every(isStr))) return `${path}.matched_keys is not a list of strings`;
    if (d['result'] === 'delivered' && !(isObj(placement) && isCount(placement['delivery']))) return `${path} was delivered but names no delivery (placement.delivery)`;
  }
  if (!Array.isArray(t['deliveries'])) return `${at}.deliveries is not an array`;
  for (const [i, d] of t['deliveries'].entries()) {
    const path = `${at}.deliveries[${i}]`;
    if (!isObj(d) || !isCount(d['index']) || !isObj(d['at']) || !isStr(d['at']['anchor']) || !Array.isArray(d['entries'])) {
      return `${path} needs an index, an anchor (at.anchor) and entries`;
    }
    for (const [j, r] of d['entries'].entries()) {
      const p = refProblem(r, `${path}.entries[${j}]`);
      if (p) return p;
    }
  }
  return diagnosticsProblem(t['diagnostics'], `${at}.diagnostics`);
}

/**
 * The first reason `value` is not a MORS Trace 0.2 document the views can read, or null. A trace of
 * another version is named as such, so the refusal says what was given.
 */
export function traceProblem(value: unknown): string | null {
  if (!isObj(value)) return 'not a MORS trace (not a JSON object)';
  if (value['format'] !== TRACE_FORMAT) return `not a MORS trace (format is ${JSON.stringify(value['format'] ?? null)}, not "${TRACE_FORMAT}")`;
  if (value['version'] !== TRACE_VERSION) return `a MORS trace of version ${JSON.stringify(value['version'] ?? null)}: only ${TRACE_VERSION} is read`;
  const extra = unknownKey(value, KEYS.top, 'the trace');
  if (extra) return extra;
  const producer = value['producer'];
  if (!isObj(producer) || !isStr(producer['name']) || !isStr(producer['policy'])) return 'producer needs a name and a policy (strings)';
  const run = runProblem(value['run']);
  if (run) return run;
  if (!Array.isArray(value['turns'])) return 'turns is not an array';
  for (const [i, t] of value['turns'].entries()) {
    const p = turnProblem(t, `turns[${i}]`);
    if (p) return p;
  }
  if (value['extensions'] !== undefined && !isObj(value['extensions'])) return 'extensions is not an object';
  if (value['$schema'] !== undefined && !isStr(value['$schema'])) return '$schema is not a string';
  return null;
}

/** JSON text → a 0.2 trace document, or why it is not one (invalid_params). `name` is the file as given. */
export function parseTrace(text: string, name: string): { ok: true; doc: TraceDocument } | TraceReadFailure {
  let value: unknown;
  try {
    // A UTF-8 byte order mark is not JSON, but editors write one.
    value = JSON.parse(text.startsWith('﻿') ? text.slice(1) : text);
  } catch (e) {
    return { ok: false, code: 'invalid_params', message: `${name} is not JSON (${e instanceof Error ? e.message : String(e)})` };
  }
  const problem = traceProblem(value);
  if (problem !== null) return { ok: false, code: 'invalid_params', message: `${name}: ${problem}` };
  // JSON may escape a lone surrogate; I-JSON (and so the canonical form --json re-emits) may not hold
  // one: U+FFFD stands in, as for strings from books and files (D-260).
  return { ok: true, doc: scrubStrings(value as TraceDocument) };
}

/** Read a saved trace file: not_found when there is no such file, invalid_params when it is not a 0.2 trace. */
export function readTraceFile(path: string): { ok: true; doc: TraceDocument } | TraceReadFailure {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { ok: false, code: 'not_found', message: `no such file: ${path}` };
    if (code === 'EISDIR') return { ok: false, code: 'invalid_params', message: `${path} is a directory, not a trace file` };
    return { ok: false, code: 'invalid_params', message: `cannot read ${path}: ${e instanceof Error ? e.message : String(e)}` };
  }
  return parseTrace(text, path);
}
