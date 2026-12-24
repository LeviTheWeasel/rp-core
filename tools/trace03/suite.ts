// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323). Runs every `mors.preset.case` of a cases directory (the draft's own, with
// `--cases`: the r2 tree pins the cases by commit) through the mapper (map.ts) and, for each case, in memory:
// - `compareCase` (src/mors/preset/case.ts), the engine's case verdict. The draft's history removal is one range
//   `{kind: "history", from, to, count}` (§2.5, FORMAT); the rev 6 engine lists one item per message, so the suite
//   folds the engine's list in memory before it compares (tools only, no engine change), and also reports the
//   unfolded verdict; a case that still lists one history item per message (the 08fc454 tree) is compared unfolded.
//   A case with `expect.turn` (FORMAT) is reported as not run, never as passed: neither `compareCase` nor this suite
//   compares a trace part there; a member listed both flat and under `turn` is a case error (FORMAT);
// - the draft schema verdict (ajv 2020, strict false, as checks.ts);
// - the §7 checks (checks.ts), "with the preset" (the case's preset) and "with the input files": the case history is
//   the chat that `run.inputs.chat` fingerprints, and the suite gives `state_drift` the state §3.6 defines for the
//   turn (one rule: the path's commits and manual commits; for a continue with a target, the path before the target,
//   then the target's template part and picks, then its manual commits, not its capture part). The state comes from
//   rp-core's replay (Preset §9.6), so on rp-core's own trace the check is a self-check;
// - the Annex A round trip: the case's `expect` compared against the trace's members by §6.5 (Annex A's mapping, the
//   case format's conventions; `null` in an item compares by JSON equality where the member's type allows `null`,
//   reading N-1), which must reproduce the folded `compareCase` verdict; and a sensitivity check (each listed member
//   of the trace altered once must give a difference), so that an empty comparison is not one that looks at nothing.
// A case whose preset is refused: §3.2 "A refused preset" (the trace claims neither `assembly` nor `commit`, load
// diagnostics in `run.diagnostics`, no `run.preset`, `run.inputs.preset` the file's digest). The suite writes that
// trace (`refusedDoc`) and reports its schema verdict, its §7 findings and the round trip of its diagnostics.
//
//   bun tools/trace03/suite.ts --schema <schema.json> [--cases <dir>] [--json <report.json>] [--only <id>]
//                              [--redact <key> | --key-hex <hex> | --key-file <path> | --key-env <NAME>]
//                              [--summarise-above <n>]
//
// --redact (the key's UTF-8 bytes), --key-hex, --key-file (the file's bytes) or --key-env (a variable's UTF-8 bytes; the
// last two keep the key out of shell history and `ps`; a key under 32 bytes gets a warning, the test key excepted)
// also maps every case in the shareable form of §3.7 (HMAC digests,
// `includes_keys: false`), with `run.summarise_above` when --summarise-above is given, and reports its schema verdict,
// §7 findings, skips and warnings (the round trip needs plain values, so it runs on the full-text form only). Four
// synthetic probes (inline variants of a fixture, see `probes`) exercise rules the cases do not reach.
//
// Nothing is written but the optional JSON report (small: verdicts, ids, findings).

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { compareCase, validateCase, type CaseDocument, type CaseExpect, type CaseRun } from '../../src/mors/preset/case.ts';
import { normativeDataDiffs } from '../../src/mors/preset/diagnostics.ts';
import type { LoadedPreset } from '../../src/mors/preset/load.ts';
import { parseSeed } from '../../src/mors/preset/logic/index.ts';
import { checks, type CheckResult, type Finding } from './checks.ts';
import { caseInputs, keyOption, keyWarning, mapRun, runObserved, runObservedDoc, TARGET, type Json, type Key, type Obj } from './map.ts';

// ---------------------------------------------------------------------------------------------------- arguments

const USAGE = 'usage: bun tools/trace03/suite.ts --schema <schema.json> [--cases <dir>] [--json <report.json>] [--only <id>] [--redact <key> | --key-hex <hex> | --key-file <path> | --key-env <NAME>] [--summarise-above <n>]';
const args = process.argv.slice(2);
let schemaPath: string | undefined;
let casesDir = resolve(import.meta.dir, '../../test/fixtures/mors/tests/preset/cases');
let jsonOut: string | undefined;
let only: string | undefined;
let redactKey: Key | undefined;
let summariseAbove: number | undefined;
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === '--schema') schemaPath = args[++i];
  else if (a === '--cases') casesDir = resolve(args[++i]!);
  else if (a === '--json') jsonOut = args[++i];
  else if (a === '--only') only = args[++i];
  else if (a === '--redact') redactKey = args[++i];
  else if (a === '--key-hex') {
    const hex = args[++i] ?? '';
    if (!/^([0-9a-fA-F]{2})+$/.test(hex)) {
      console.error('--key-hex: an even number of hex digits');
      process.exit(2);
    }
    redactKey = Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
  } else if (a === '--key-file' || a === '--key-env') redactKey = keyOption(a, args[++i]);
  else if (a === '--summarise-above') {
    summariseAbove = Number(args[++i]);
    if (!Number.isInteger(summariseAbove) || summariseAbove < 0) {
      console.error('--summarise-above: a whole number of bytes');
      process.exit(2);
    }
  }
}
if (schemaPath === undefined) {
  console.error(USAGE);
  process.exit(2);
}
if (redactKey !== undefined && keyWarning(redactKey)) console.error(`warning: ${keyWarning(redactKey)}`);

// ---------------------------------------------------------------------------------------------------- schema (compiled once)

type AjvValidate = ((d: unknown) => boolean) & { errors?: Array<{ instancePath: string; message?: string; params?: unknown }> | null };
type AjvCtor = new (o: object) => { compile(s: unknown): AjvValidate };
const requireFromRoot = createRequire(resolve(import.meta.dir, '../../package.json'));
const Ajv2020 = (requireFromRoot('ajv/dist/2020') as { default: AjvCtor }).default;
const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as unknown;
const validate = new Ajv2020({ strict: false, allErrors: true }).compile(schema);
let strictCompile = 'compiles';
try {
  new Ajv2020({ strict: true, allErrors: true }).compile(schema);
} catch (e) {
  strictCompile = `does not compile: ${(e as Error).message}`;
}
const schemaVerdict = (doc: unknown): { valid: boolean; errors: Array<{ path: string; message: string }> } => {
  const valid = validate(doc);
  return { valid, errors: (validate.errors ?? []).map((e) => ({ path: e.instancePath, message: `${e.message ?? ''} ${JSON.stringify(e.params ?? {})}` })) };
};

// ---------------------------------------------------------------------------------------------------- helpers

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown): boolean => canonicalJson(a ?? null) === canonicalJson(b ?? null);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const READING = 'reading';

type Diff = { path: string; expected?: unknown; actual?: unknown };

/**
 * One listed field of an expected item against the trace item (§6.5): "a `null` inside an expected item means the
 * member must be absent, except a block's `reason`, which is always present in a trace (§2.5), so a `null` reason
 * means 'no reason'". Reading N-1: where the member's type allows `null`, a `null` in the trace is equal too (JSON
 * equality); read literally, the rule would fail a correct trace that writes the member as `null`. `pos` compares
 * the members the expected item lists (FORMAT).
 */
function fieldDiffers(k: string, expected: unknown, actual: Record<string, unknown> | undefined, isBlock = false): boolean {
  const has = actual !== undefined && Object.hasOwn(actual, k);
  if (isBlock && k === 'reason') return !(has && same(expected, actual![k]));
  if (expected === null) return has && actual![k] !== null;
  if (k === 'pos' && isObj(expected)) return !isObj(actual?.[k]) || Object.keys(expected).some((m) => m !== READING && !same(expected[m], (actual![k] as Record<string, unknown>)[m]));
  return !has || !same(expected, actual![k]);
}

function itemDiffs(name: string, expected: Array<Record<string, unknown>>, actual: unknown, out: Diff[]): void {
  const list = Array.isArray(actual) ? (actual as Array<Record<string, unknown>>) : [];
  if (!Array.isArray(actual)) out.push({ path: `/${name}`, expected: 'a list', actual });
  if (expected.length !== list.length) out.push({ path: `/${name}`, expected: expected.length, actual: list.length });
  expected.forEach((e, i) => {
    for (const k of Object.keys(e)) if (k !== READING && fieldDiffers(k, e[k], list[i])) out.push({ path: `/${name}/${i}/${k}`, expected: e[k], actual: list[i]?.[k] });
  });
}

/** One expected diagnostic against one trace diagnostic: Annex A's alias `level` → `severity`; listed fields only. */
function diagMatches(e: Record<string, unknown>, d: Record<string, unknown>): boolean {
  for (const [k, v] of Object.entries(e)) {
    if (k === READING) continue;
    if (k === 'level') {
      if (!same(v, d.severity)) return false;
    } else if (k === 'data') {
      if (normativeDataDiffs(e.code ?? d.code, v, d.data, same).length > 0) return false;
    } else if (k === 'pos' && isObj(v)) {
      if (!isObj(d.pos) || Object.keys(v).some((m) => m !== READING && !same(v[m], (d.pos as Record<string, unknown>)[m]))) return false;
    } else if (v === null ? Object.hasOwn(d, k) && d[k] !== null : !same(v, d[k])) return false;
  }
  return true;
}

/**
 * Annex A / §6.5: a case's `expect` compared against the trace. Paths are those of compareCase, so the two lists can
 * be set side by side. `refused`: the preset was refused (FORMAT: "lists only `diagnostics`").
 */
function expectAgainstTrace(expect: CaseExpect, doc: Obj, refused: boolean): Diff[] {
  const out: Diff[] = [];
  const run = (doc.run ?? {}) as Obj;
  const turn = ((doc.turns as Obj[] | undefined) ?? [])[0] ?? {};
  const a = turn.assembly as Obj | undefined;
  const c = turn.commit as Obj | undefined;
  // Diagnostics: "the union of run.diagnostics, turn.diagnostics and each stage's diagnostics, as a multiset".
  if (expect.diagnostics) {
    const left = [
      ...((run.diagnostics as Obj[] | undefined) ?? []),
      ...((turn.diagnostics as Obj[] | undefined) ?? []),
      ...((a?.diagnostics as Obj[] | undefined) ?? []),
      ...((c?.diagnostics as Obj[] | undefined) ?? []),
    ] as Array<Record<string, unknown>>;
    for (const e of expect.diagnostics) {
      const i = left.findIndex((d) => diagMatches(e, d));
      if (i < 0) out.push({ path: '/diagnostics', expected: e });
      else left.splice(i, 1);
    }
    const isSchema = (d: Record<string, unknown>): boolean => d.code === 'preset.invalid' && isObj(d.data) && d.data.check === 'schema';
    const schemaListed = refused && expect.diagnostics.some((e) => isSchema(e));
    for (const d of left) if (!(schemaListed && isSchema(d))) out.push({ path: '/diagnostics', actual: d });
  }
  if (refused || !a) {
    for (const k of Object.keys(expect)) if (k !== 'diagnostics' && expect[k] !== undefined) out.push({ path: `/${k}`, expected: expect[k] });
    return out;
  }
  if (expect.messages) {
    const msgs = (a.messages as Obj[] | undefined) ?? [];
    if (expect.messages.length !== msgs.length) out.push({ path: '/messages', expected: expect.messages.length, actual: msgs.length });
    expect.messages.forEach((m, i) => {
      const got = msgs[i];
      if (!got || got.role !== m.role || got.content !== m.content) out.push({ path: `/messages/${i}`, expected: m, actual: got });
    });
  }
  if (expect.blocks) {
    const blocks = (a.blocks as Obj[] | undefined) ?? [];
    for (const e of expect.blocks) {
      const got = blocks.find((b) => b.id === e.id);
      if (!got) {
        out.push({ path: `/blocks/${e.id}` });
        continue;
      }
      for (const k of Object.keys(e)) if (k !== READING && fieldDiffers(k, e[k], got, true)) out.push({ path: `/blocks/${e.id}/${k}`, expected: e[k], actual: got[k] });
    }
  }
  for (const k of ['draws', 'writes', 'picks', 'removed'] as const) if (expect[k]) itemDiffs(k, expect[k], a[k], out);
  for (const k of ['options', 'snapshot', 'staged'] as const) if (expect[k] !== undefined && !same(expect[k], a[k])) out.push({ path: `/${k}`, expected: expect[k], actual: a[k] });
  for (const k of ['commit', 'state_after', 'stored', 'display', 'captures'] as const) {
    if (expect[k] === undefined) continue;
    if (!c) {
      out.push({ path: `/${k}`, expected: expect[k] });
      continue;
    }
    if (k === 'captures') itemDiffs('captures', expect.captures!, c.captures, out);
    else if (k === 'commit' && isObj(expect.commit) && isObj(expect.commit.capture_error)) {
      const { capture_error: expErr, ...expRest } = expect.commit as Record<string, unknown>;
      const { capture_error: gotErr, ...gotRest } = (isObj(c.commit) ? c.commit : {}) as Record<string, unknown>;
      if (!same(expRest, gotRest)) out.push({ path: '/commit', expected: expect.commit, actual: c.commit });
      else for (const f of Object.keys(expErr as object)) if (f !== READING && fieldDiffers(f, (expErr as Record<string, unknown>)[f], isObj(gotErr) ? gotErr : undefined)) out.push({ path: `/commit/capture_error/${f}` });
    } else if (!same(expect[k], c[k])) out.push({ path: `/${k}`, expected: expect[k], actual: c[k] });
  }
  return out;
}

/** The trace member an `expect` key maps to (Annex A). */
function traceMember(doc: Obj, k: string): { part: Obj; key: string } | undefined {
  const turn = (doc.turns as Obj[])[0]!;
  const part = (['captures', 'commit', 'state_after', 'stored', 'display'].includes(k) ? turn.commit : turn.assembly) as Obj | undefined;
  return part ? { part, key: k } : undefined;
}

/** Alters one trace member so that a comparison that looks at it must see a difference. */
function mutate(doc: Obj, k: string, expect: CaseExpect): boolean {
  if (k === 'diagnostics') {
    const run = doc.run as Obj;
    run.diagnostics = [...((run.diagnostics as Obj[] | undefined) ?? []), { code: 'suite.mutant', severity: 'error' }];
    return true;
  }
  const m = traceMember(doc, k);
  if (!m) return false;
  const v = m.part[m.key];
  if (k === 'blocks') {
    const id = expect.blocks?.[0]?.id;
    const b = ((v as Obj[]) ?? []).find((x) => x.id === id);
    if (!b) return false;
    b.ran = !b.ran;
    return true;
  }
  if (Array.isArray(v)) {
    if (v.length > 0) v.pop();
    else v.push({ mutant: true });
  } else if (isObj(v)) (v as Obj).__mutant = true;
  else if (typeof v === 'string') m.part[m.key] = `${v}x`;
  else m.part[m.key] = 'mutant';
  return true;
}

/**
 * §3.6 History-correct state, from the chat that `run.inputs.chat` fingerprints (the case history), as checks.ts
 * `CheckInputs.state` takes it: map.ts `caseInputs` (one rule for every tool, a continue with a target included). Here
 * the replay's error is kept, for the report.
 */
const caseState = (caseDoc: CaseDocument, loaded: LoadedPreset): ((turn: Obj) => Json | undefined) => caseInputs(caseDoc, loaded).stateOrThrow;

/** The state of `caseState` against the trace's snapshot, for the report (the check's own verdict is in the findings). */
function stateDrift(state: (turn: Obj) => Json | undefined, doc: Obj): { rule: string; equal: boolean; why?: string } {
  const turn = (doc.turns as Obj[])[0]!;
  const rule = turn.generation === 'continue' && turn.target !== null ? 'continue with a target: path before it, then its template part and picks, then its manual commits' : 'the path: commits, then manual commits';
  try {
    const want = state(turn);
    return { rule, equal: same(want, (turn.assembly as Obj).snapshot) };
  } catch (e) {
    return { rule, equal: false, why: (e as Error).message };
  }
}

const sha256 = (v: unknown): string => `sha256:${new Bun.CryptoHasher('sha256').update(canonicalJson(v ?? null)).digest('hex')}`;

/**
 * A refused preset (§3.2): "nothing runs. The trace claims neither `assembly` nor `commit` (nor their kinds with a
 * dot); its load diagnostics are in `run.diagnostics`; `run.preset` is absent; and `run.inputs.preset` holds the
 * file's digest (over its bytes when it is not JSON)." Every refused case's preset is inline JSON, so the digest is
 * over its RFC 8785 form. The other inputs as map.ts writes them (absent member: `null`, reading N-31). The turn is
 * listed with the case's inputs that are not assembly inputs; `run.mode` is "replayed" (Annex A).
 */
function refusedDoc(caseDoc: CaseDocument, run: CaseRun, presetValue: unknown): Obj {
  const history = caseDoc.history ?? [];
  const diagnostics = run.diagnostics.map((d) => {
    const o: Obj = { code: d.code, severity: d.level ?? 'warning' };
    if (d.message !== undefined) o.message = d.message;
    if (d.id !== undefined) o.id = d.id;
    if (d.path !== undefined) o.path = d.path;
    if (d.pos !== undefined) o.pos = d.pos as unknown as Obj;
    if (d.data !== undefined) o.data = clone(d.data) as Obj;
    return o;
  });
  const inputs: Obj = { preset: sha256(presetValue) };
  for (const [name, member] of [['card', 'card'], ['persona', 'persona'], ['chat', 'history'], ['lore', 'lore'], ['global', 'global'], ['author_note', 'author_note'], ['memory', 'memory'], ['channels', 'channels'], ['group', 'group']] as const) {
    inputs[name] = sha256((caseDoc as Record<string, unknown>)[member]);
  }
  const parsed = parseSeed(caseDoc.seed);
  if (parsed === undefined) throw new Error(`the case seed ${JSON.stringify(caseDoc.seed)} is not a 64-bit seed (§3.3)`);
  const seed = parsed.toString();
  const runObj: Obj = { mode: 'replayed', seed, books: [], cost: { method: 'tokenizer', tokenizer: caseDoc.budget?.tokenizer ?? 'codepoints/4' }, includes_text: true, includes_titles: true, inputs, diagnostics };
  return {
    format: 'mors.trace',
    version: '0.3',
    producer: { name: 'rp-core', version: '0', implements: { preset: { profiles: ['core', 'logic', 'state', 'transforms'], state: 'S2', library_only: true, transforms: 'portable' } }, records: [] },
    run: runObj,
    turns: [{ id: caseDoc.id, index: history.length, chat_length: history.length, generation: caseDoc.gen?.type ?? 'normal', seq: 1 }],
  };
}

/** The engine's `removed` with the history removals folded into one range (§2.5, FORMAT), for `compareCase`. */
function foldedRun(run: CaseRun): { run: CaseRun; interleaved: boolean } {
  const ext = run.assembly?.extensions['rp-core'];
  if (!run.assembly || !ext?.removed) return { run, interleaved: false };
  const removed: Array<Record<string, unknown>> = [];
  let range: Record<string, unknown> | undefined;
  let interleaved = false;
  let lastHistory = -2;
  (ext.removed as Array<Record<string, unknown>>).forEach((r, i) => {
    if (r.kind !== 'history') {
      removed.push(r);
      return;
    }
    if (!range) removed.push((range = { kind: 'history', from: r.id, to: r.id, count: 1 }));
    else {
      if (lastHistory !== i - 1) interleaved = true;
      range.to = r.id;
      range.count = (range.count as number) + 1;
    }
    lastHistory = i;
  });
  return { run: { ...run, assembly: { ...run.assembly, extensions: { ...run.assembly.extensions, 'rp-core': { ...ext, removed: removed as typeof ext.removed } } } }, interleaved };
}
const FOLD_NOTE = 'compareCase fold: the engine removed history messages that are not consecutive in its removal order; folded into one range at the first one (as map.ts writes the trace)';

/** How many items of each member kind a document holds (what the suite exercised). */
function coverage(doc: Obj): Record<string, number> {
  const turn = (doc.turns as Obj[])[0]!;
  const a = (turn.assembly ?? {}) as Obj;
  const c = (turn.commit ?? {}) as Obj;
  const len = (v: unknown): number => (Array.isArray(v) ? v.length : 0);
  const msgs = (a.messages as Obj[] | undefined) ?? [];
  const origin = (k: string, extra?: string) => msgs.filter((m) => isObj(m.origin) && k in m.origin && (extra === undefined || extra in m.origin)).length;
  const reads = [...((a.reads as Obj[] | undefined) ?? []), ...((c.reads as Obj[] | undefined) ?? [])];
  return {
    'assembly.reads': len(a.reads),
    'assembly.reads with pick': reads.filter((r) => 'pick' in r).length,
    'reads with count': reads.filter((r) => 'count' in r).length,
    'assembly.reads of transforms': ((a.reads as Obj[] | undefined) ?? []).filter((r) => 'transform' in r).length,
    'assembly.writes': len(a.writes),
    'assembly.draws': len(a.draws),
    'assembly.picks': len(a.picks),
    'assembly.removed': len(a.removed),
    'assembly.transforms': len(a.transforms),
    'assembly.when_false': len(a.when_false),
    'assembly.unmatched': len(a.unmatched),
    'origin {block}': origin('block'),
    'origin {block, lore}': origin('block', 'lore'),
    'origin {examples}': origin('examples'),
    'origin {history}': origin('history'),
    'origin {lore}': msgs.filter((m) => isObj(m.origin) && 'lore' in m.origin && !('block' in m.origin)).length,
    'origin {depth_prompt}': origin('depth_prompt'),
    'origin {continue}': origin('continue'),
    'commit.captures': len(c.captures),
    'commit.stripped': len(c.stripped),
    'commit.reads': len(c.reads),
    'commit.transforms': len(c.transforms),
    'commit.when_false': len(c.when_false),
    'commit.unmatched': len(c.unmatched),
  };
}

// ---------------------------------------------------------------------------------------------------- the run

type CheckSummary = { findings: Finding[]; skipped: Record<string, number>; warnings: string[] };
const checkSummary = (r: CheckResult): CheckSummary => {
  const skipped: Record<string, number> = {};
  for (const k of r.skipped) skipped[k.check] = (skipped[k.check] ?? 0) + 1;
  return { findings: r.findings, skipped, warnings: r.warnings };
};

type CaseReport = {
  id: string;
  file: string;
  generation: string;
  budget: boolean;
  reply: boolean;
  refused: boolean;
  /** FORMAT `expect.turn`: no comparator here, so the case is not run (never counted as passed). */
  notRun?: string;
  caseError?: string;
  schema?: { valid: boolean; errors: Array<{ path: string; message: string }> };
  refusedTrace?: { valid: boolean; errors: string[]; checks?: CheckSummary; annexA: Diff[] };
  checks?: CheckSummary;
  stateDrift?: { rule: string; equal: boolean; why?: string };
  /** compareCase on the engine's own result, history removals folded (§2.5); and unfolded, for the record. */
  caseDiffs: string[];
  caseDiffsUnfolded: string[];
  traceDiffs: string[];
  sameVerdict: boolean;
  samePaths: boolean;
  insensitive: string[];
  notes: string[];
  readings: string[];
  toolDerived: number;
  coverage?: Record<string, number>;
  redacted?: { valid: boolean; errors: string[]; checks?: CheckSummary; summarised?: number };
  error?: string;
};

/**
 * Synthetic probes: inline variants of the fixture `hawser-budget-examples-01` (CC0 MORS test material), for rules
 * no case reaches.
 * - `probe-keypath-write`: a declared map `m` with default `{j: 1}` and a block that writes `chat.m.k`; §2.5 stages
 *   the variable's whole value, and §7 `staged_mismatch` folds over `snapshot.chat`.
 * - `probe-two-examples`: a second examples block and a limit that trims dialogues. Preset rev 7 §5 makes the later
 *   block invalid (`preset.invalid`, `data.check: "duplicate_source"`) and skipped; rp-core (rev 6) runs both, so
 *   this is now a `duplicate_source` probe of the engine gap, not of the trace.
 * - `probe-continue-no-target`: a continue whose history ends with a user message (no target, Preset §8.2), for
 *   §7 `continue_mismatch` and `turn_inputs`.
 * - `probe-quiet`: a quiet generation with a reply, for §7 `commit_status` and §3.2 ("A replay holds no
 *   `impersonate` or `quiet` turns", reading N-3).
 */
function probes(base: CaseDocument): CaseDocument[] {
  const keypath = clone(base);
  keypath.id = 'probe-keypath-write';
  delete keypath.budget;
  delete keypath.expect;
  const kp = (keypath.preset as { inline: Obj }).inline;
  kp.variables = [{ name: 'm', scope: 'chat', type: 'map', default: { j: 1 } }];
  delete kp.budget;
  (kp.blocks as Obj[])[0]!.content = "{{#set chat.m.k = 'v'}}You are foreman of the ropewalk at Saltmere.";
  const two = clone(base);
  two.id = 'probe-two-examples';
  delete two.expect;
  const tp = (two.preset as { inline: Obj }).inline;
  const blocks = tp.blocks as Obj[];
  const at = blocks.findIndex((b) => b.id === 'samples');
  blocks.splice(at + 1, 0, { id: 'samples_gate', source: { from: 'examples', separator: '[Gate scene]', names: 'none' } });
  two.budget = { limit_tokens: 40, tokenizer: 'codepoints/4' };
  const cont = clone(base);
  cont.id = 'probe-continue-no-target';
  delete cont.budget;
  delete cont.expect;
  cont.gen = { ...(cont.gen ?? { type: 'normal' }), type: 'continue', target: null };
  const quiet = clone(base);
  quiet.id = 'probe-quiet';
  delete quiet.budget;
  delete quiet.expect;
  quiet.gen = { ...(quiet.gen ?? { type: 'normal' }), type: 'quiet' };
  return [keypath, two, cont, quiet];
}

/** FORMAT `expect.turn`: "A member listed both flat and under `turn` is a case error." */
function turnExpect(expect: CaseExpect): { notRun?: string; caseError?: string } {
  if (expect.turn === undefined) return {};
  const t = expect.turn;
  const both = isObj(t) ? Object.keys(t).filter((k) => k !== READING && expect[k] !== undefined) : [];
  if (both.length > 0) return { caseError: `expect lists ${both.join(', ')} both flat and under turn (FORMAT: a case error)`, notRun: 'case error' };
  return { notRun: 'expect.turn (FORMAT, Trace §6.5): this runner has no comparator for a trace part, so the case is not run (never counted as passed)' };
}

const mapOpts = (): { redactKey: Key; summariseAbove?: number } => ({ redactKey: redactKey!, ...(summariseAbove !== undefined ? { summariseAbove } : {}) });
const summarisedCount = (readings: Array<{ ref: string; reading: string }>): number | undefined => {
  const r = readings.find((x) => x.ref === 'N-18');
  const m = r?.reading.match(/summarised \((\d+) value/);
  return m ? Number(m[1]) : undefined;
};

const files = readdirSync(casesDir).filter((f) => f.endsWith('.json')).sort();
const reports: CaseReport[] = [];
for (const f of files) {
  const file = join(casesDir, f);
  let rep: CaseReport | undefined;
  if (only !== undefined && f !== only && f !== `${only}.case.json`) {
    // The id without running the engine (a file that does not parse is run, and fails, as before).
    let id: unknown;
    try {
      id = (JSON.parse(readFileSync(file, 'utf8')) as { id?: unknown }).id;
    } catch {
      id = undefined;
    }
    if (id !== undefined && id !== only) continue;
  }
  try {
    const { caseDoc, run, observed, presetValue } = await runObserved(file);
    if (only !== undefined && caseDoc.id !== only && f !== only && f !== `${only}.case.json`) continue;
    rep = { id: caseDoc.id, file: f, generation: caseDoc.gen?.type ?? 'normal', budget: caseDoc.budget !== undefined, reply: caseDoc.reply !== undefined, refused: run.refused === true, caseDiffs: [], caseDiffsUnfolded: [], traceDiffs: [], sameVerdict: false, samePaths: false, insensitive: [], notes: [], readings: [], toolDerived: 0 };
    const expect = caseDoc.expect ?? {};
    Object.assign(rep, turnExpect(expect));
    rep.caseDiffsUnfolded = compareCase(expect, run).map((d) => d.path);
    // The fold follows the case's shape: a tree whose cases still list one history item per message (08fc454) is
    // compared unfolded.
    const perMessage = (expect.removed ?? []).some((r) => r.kind === 'history' && r.id !== undefined);
    const folded = foldedRun(run);
    rep.caseDiffs = perMessage ? rep.caseDiffsUnfolded : compareCase(expect, folded.run).map((d) => d.path);
    if (run.refused) {
      const doc = refusedDoc(caseDoc, run, presetValue);
      const v = schemaVerdict(doc);
      const annexA = expectAgainstTrace(expect, doc, true);
      rep.refusedTrace = { valid: v.valid, errors: v.errors.map((e) => `${e.path} ${e.message}`), ...(v.valid ? { checks: checkSummary(checks(doc)) } : {}), annexA };
      rep.traceDiffs = annexA.map((d) => d.path);
    } else {
      const m = mapRun(caseDoc, run, observed, presetValue);
      rep.notes = [...m.provenance.notes, ...(folded.interleaved && !perMessage ? [FOLD_NOTE] : [])];
      rep.readings = m.provenance.readings.map((r) => r.ref);
      rep.toolDerived = Object.keys(m.provenance.tool_derived).length;
      rep.coverage = coverage(m.doc);
      rep.schema = schemaVerdict(m.doc);
      const preset = isObj(presetValue) ? (presetValue as Obj) : undefined;
      const state = caseState(caseDoc, run.loaded!);
      rep.checks = checkSummary(checks(m.doc, preset, { inputs: { state } }));
      rep.stateDrift = stateDrift(state, m.doc);
      rep.traceDiffs = expectAgainstTrace(expect, m.doc, false).map((d) => d.path);
      for (const k of Object.keys(expect)) {
        if (expect[k] === undefined || k === 'turn') continue;
        const doc = clone(m.doc);
        if (!mutate(doc, k, expect)) continue;
        if (expectAgainstTrace(expect, doc, false).length === rep.traceDiffs.length) rep.insensitive.push(k);
      }
      if (redactKey !== undefined) {
        const r = mapRun(caseDoc, run, observed, presetValue, mapOpts());
        const v = schemaVerdict(r.doc);
        const sum = summarisedCount(r.provenance.readings);
        rep.redacted = { valid: v.valid, errors: v.errors.map((e) => `${e.path} ${e.message}`), ...(v.valid ? { checks: checkSummary(checks(r.doc, preset, { inputs: { state } })) } : {}), ...(sum !== undefined ? { summarised: sum } : {}) };
      }
    }
    rep.sameVerdict = (rep.caseDiffs.length === 0) === (rep.traceDiffs.length === 0);
    rep.samePaths = same([...rep.caseDiffs].sort(), [...rep.traceDiffs].sort());
  } catch (e) {
    rep ??= { id: f, file: f, generation: '?', budget: false, reply: false, refused: false, caseDiffs: [], caseDiffsUnfolded: [], traceDiffs: [], sameVerdict: false, samePaths: false, insensitive: [], notes: [], readings: [], toolDerived: 0 };
    rep.error = (e as Error).stack ?? String(e);
  }
  reports.push(rep);
}

// ---------------------------------------------------------------------------------------------------- probes

type ProbeReport = {
  id: string;
  caseErrors: unknown[];
  schema?: { valid: boolean; errors: string[] };
  checks?: CheckSummary;
  stateDrift?: { rule: string; equal: boolean; why?: string };
  target?: Json;
  reply?: Json;
  commit?: { status?: Json; reason?: Json };
  runMode?: Json;
  readings?: string[];
  removed?: Json;
  engineRemoved?: unknown;
  blocks?: Json;
  loadDiagnostics?: Json;
  staged?: Json;
  snapshot?: Json;
  writes?: Json;
  redacted?: { valid: boolean; checks?: CheckSummary };
  error?: string;
};
const probeReports: ProbeReport[] = [];
const baseFile = join(casesDir, 'hawser-budget-examples-01.case.json');
if (only === undefined || only.startsWith('probe-')) {
  try {
    const base = (await runObserved(baseFile)).caseDoc;
    for (const doc of probes(base)) {
      if (only !== undefined && doc.id !== only) continue;
      const pr: ProbeReport = { id: doc.id, caseErrors: validateCase(doc) };
      try {
        const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc, casesDir);
        const m = mapRun(caseDoc, run, observed, presetValue);
        const v = schemaVerdict(m.doc);
        pr.schema = { valid: v.valid, errors: v.errors.map((e) => `${e.path} ${e.message}`) };
        const state = caseState(caseDoc, run.loaded!);
        pr.checks = checkSummary(checks(m.doc, presetValue as Obj, { inputs: { state } }));
        pr.stateDrift = stateDrift(state, m.doc);
        const t = (m.doc.turns as Obj[])[0]!;
        const a = t.assembly as Obj;
        const c = t.commit as Obj | undefined;
        pr.target = t.target ?? null;
        pr.reply = t.reply ?? null;
        if (c) pr.commit = { status: c.status ?? null, reason: c.reason ?? null };
        pr.runMode = (m.doc.run as Obj).mode ?? null;
        pr.readings = m.provenance.readings.map((r) => r.ref);
        pr.removed = a.removed!;
        pr.engineRemoved = run.assembly!.extensions['rp-core'].removed ?? [];
        pr.blocks = (a.blocks as Obj[]).filter((b) => String(b.id).startsWith('samples')) as unknown as Json;
        pr.loadDiagnostics = (m.doc.run as Obj).diagnostics ?? [];
        pr.staged = a.staged!;
        pr.snapshot = a.snapshot!;
        pr.writes = a.writes!;
        if (redactKey !== undefined) {
          const r = mapRun(caseDoc, run, observed, presetValue, mapOpts());
          const rv = schemaVerdict(r.doc);
          pr.redacted = { valid: rv.valid, ...(rv.valid ? { checks: checkSummary(checks(r.doc, presetValue as Obj, { inputs: { state } })) } : {}) };
        }
      } catch (e) {
        pr.error = (e as Error).message;
      }
      probeReports.push(pr);
    }
  } catch (e) {
    probeReports.push({ id: 'probes', caseErrors: [], error: `no base fixture: ${(e as Error).message}` });
  }
}

// ---------------------------------------------------------------------------------------------------- summary

const ran = reports.filter((r) => !r.refused && r.error === undefined);
const counted = reports.filter((r) => r.notRun === undefined && r.error === undefined);
const findingsBy = (pick: (r: CaseReport) => CheckSummary | undefined) => {
  const by = new Map<string, Array<{ id: string; at: string; severity: string; message: string; reading?: string }>>();
  for (const r of reports) for (const f of pick(r)?.findings ?? []) by.set(f.check, [...(by.get(f.check) ?? []), { id: r.id, at: f.at, severity: f.severity, message: f.message, ...(f.reading ? { reading: f.reading } : {}) }]);
  return Object.fromEntries([...by.entries()].sort().map(([k, l]) => [k, { findings: l.length, cases: [...new Set(l.map((x) => x.id))], items: l }]));
};
const skipsBy = (pick: (r: CaseReport) => CheckSummary | undefined) => {
  const by: Record<string, { items: number; cases: number }> = {};
  for (const r of reports) for (const [k, n] of Object.entries(pick(r)?.skipped ?? {})) by[k] = { items: (by[k]?.items ?? 0) + n, cases: (by[k]?.cases ?? 0) + 1 };
  return Object.fromEntries(Object.entries(by).sort());
};
const warningsOf = (pick: (r: CaseReport) => CheckSummary | undefined) => {
  const w = new Map<string, number>();
  for (const r of reports) for (const x of pick(r)?.warnings ?? []) w.set(x, (w.get(x) ?? 0) + 1);
  return Object.fromEntries(w);
};
const summary = {
  draft: TARGET,
  cases_dir: casesDir,
  cases: reports.length,
  mapped: ran.length,
  refused: reports.filter((r) => r.refused).map((r) => r.id),
  not_run: reports.filter((r) => r.notRun !== undefined).map((r) => ({ id: r.id, why: r.notRun, ...(r.caseError ? { case_error: r.caseError } : {}) })),
  errors: reports.filter((r) => r.error !== undefined).map((r) => ({ id: r.id, error: r.error!.split('\n')[0] })),
  compare_case: {
    note: 'compareCase on the engine result; folded = history removals as one {kind:"history", from, to, count} (§2.5, FORMAT), in memory',
    pass_folded: counted.filter((r) => r.caseDiffs.length === 0).length,
    pass_unfolded: counted.filter((r) => r.caseDiffsUnfolded.length === 0).length,
    fail_folded: counted.filter((r) => r.caseDiffs.length > 0).map((r) => ({ id: r.id, diffs: r.caseDiffs })),
    fold_changed: counted.filter((r) => !same(r.caseDiffs, r.caseDiffsUnfolded)).map((r) => r.id),
  },
  schema: {
    strict_true: strictCompile,
    valid: ran.filter((r) => r.schema?.valid).length,
    invalid: ran.filter((r) => r.schema && !r.schema.valid).map((r) => ({ id: r.id, errors: r.schema!.errors })),
    refused: { valid: reports.filter((r) => r.refusedTrace?.valid).map((r) => r.id), invalid: reports.filter((r) => r.refusedTrace && !r.refusedTrace.valid).map((r) => ({ id: r.id, errors: r.refusedTrace!.errors })) },
  },
  checks: {
    findings: findingsBy((r) => r.checks ?? r.refusedTrace?.checks),
    skipped: skipsBy((r) => r.checks ?? r.refusedTrace?.checks),
    warnings: warningsOf((r) => r.checks ?? r.refusedTrace?.checks),
  },
  state_drift: {
    computed: ran.filter((r) => r.stateDrift && !r.stateDrift.why).length,
    equal: ran.filter((r) => r.stateDrift?.equal).length,
    differ: ran.filter((r) => r.stateDrift && !r.stateDrift.equal).map((r) => ({ id: r.id, rule: r.stateDrift!.rule, why: r.stateDrift!.why })),
    continue_with_target: ran.filter((r) => r.stateDrift?.rule.startsWith('continue')).map((r) => `${r.id}: ${r.stateDrift!.equal ? 'equal' : 'differs'}`),
  },
  annex_a: {
    compareCase_pass: counted.filter((r) => r.caseDiffs.length === 0).length,
    trace_pass: counted.filter((r) => r.traceDiffs.length === 0).length,
    same_verdict: counted.filter((r) => r.sameVerdict).length,
    same_paths: counted.filter((r) => r.samePaths).length,
    of: counted.length,
    differ: counted.filter((r) => !r.samePaths).map((r) => ({ id: r.id, compareCase: r.caseDiffs, trace: r.traceDiffs })),
    insensitive: counted.filter((r) => r.insensitive.length > 0).map((r) => ({ id: r.id, members: r.insensitive })),
  },
  mapper_notes: Object.fromEntries([...new Set(ran.flatMap((r) => r.notes))].sort().map((n) => [n, ran.filter((r) => r.notes.includes(n)).map((r) => r.id)])),
  mapper_readings: Object.fromEntries([...new Set(ran.flatMap((r) => r.readings))].sort().map((n) => [n, ran.filter((r) => r.readings.includes(n)).length])),
  tool_derived_placements: ran.reduce((s, r) => s + r.toolDerived, 0),
  coverage: Object.fromEntries(
    [...new Set(ran.flatMap((r) => Object.keys(r.coverage ?? {})))].sort().map((k) => [k, { cases: ran.filter((r) => (r.coverage?.[k] ?? 0) > 0).length, items: ran.reduce((s, r) => s + (r.coverage?.[k] ?? 0), 0) }]),
  ),
  ...(redactKey !== undefined
    ? {
        redacted: {
          summarise_above: summariseAbove ?? null,
          valid: ran.filter((r) => r.redacted?.valid).length,
          invalid: ran.filter((r) => r.redacted && !r.redacted.valid).map((r) => ({ id: r.id, errors: r.redacted!.errors })),
          summarised_values: ran.reduce((s, r) => s + (r.redacted?.summarised ?? 0), 0),
          summarised_cases: ran.filter((r) => (r.redacted?.summarised ?? 0) > 0).map((r) => `${r.id}: ${r.redacted!.summarised}`),
          findings: findingsBy((r) => r.redacted?.checks),
          skipped: skipsBy((r) => r.redacted?.checks),
          warnings: warningsOf((r) => r.redacted?.checks),
          differs_from_full_text: ran.filter((r) => r.redacted?.checks && !same(r.redacted.checks.findings.map((f) => [f.check, f.at]), (r.checks?.findings ?? []).map((f) => [f.check, f.at]))).map((r) => ({ id: r.id, full: (r.checks?.findings ?? []).map((f) => `${f.check} ${f.at}`), redacted: r.redacted!.checks!.findings.map((f) => `${f.check} ${f.at}`) })),
        },
      }
    : {}),
  probes: probeReports.map((p) => ({ ...p, snapshot: undefined, staged: p.id === 'probe-keypath-write' ? p.staged : undefined, writes: p.id === 'probe-keypath-write' ? p.writes : undefined })),
};

const text = JSON.stringify({ summary, cases: reports }, null, 1);
if (jsonOut) writeFileSync(jsonOut, `${text}\n`);
const short = (v: unknown): unknown => (Array.isArray(v) && v.length > 8 ? [...v.slice(0, 8), `… ${v.length - 8} more`] : v);
const brief = {
  ...summary,
  checks: { ...summary.checks, findings: Object.fromEntries(Object.entries(summary.checks.findings).map(([k, v]) => [k, { findings: v.findings, cases: short(v.cases), sample: v.items[0] }])) },
  mapper_notes: Object.fromEntries(Object.entries(summary.mapper_notes).map(([k, v]) => [k, v.length > 6 ? `${v.length} cases` : v])),
};
console.log(JSON.stringify(brief, (k, v: Json) => (k === 'errors' && Array.isArray(v) && v.length > 4 ? [...v.slice(0, 4), `… ${v.length - 4} more`] : v), 1));
