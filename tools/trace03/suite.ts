// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 draft of 2026-12-24 (PR #10, f9995f5); not a producer; will change or go when
// the text settles (lead's note D-323). Runs every vendored `mors.preset.case` through the mapper (map.ts) and, for
// each case, in memory:
// - the draft schema verdict (ajv 2020, strict false, as checks.ts);
// - the cheap §7 checks (checks.ts, with the case's preset for the "with the preset" checks), plus `state_drift`
//   (§3.6), which needs the chat: the suite has it (the case history that `run.inputs.chat` fingerprints);
// - the Annex A round trip: the case's `expect` compared against the trace's members by §6.5 (Annex A's mapping, the
//   case format's conventions), which must reproduce `compareCase`'s verdict (src/mors/preset/case.ts) on the
//   engine's own result; and a sensitivity check (each listed member of the trace altered once must give a
//   difference), so that an empty comparison is not a comparison that looks at nothing.
// A case whose preset is refused has no assembly. The draft gives no shape for that run; the suite writes two
// readings (see `refusedDocs`) and reports their schema verdicts and the round trip of their diagnostics.
//
//   bun tools/trace03/suite.ts --schema <schema.json> [--cases <dir>] [--json <report.json>] [--only <id>] [--redact <key>]
//
// --redact also maps every case in the shareable form of §3.7 (HMAC under <key>) and reports its schema verdict and §7
// findings (the round trip needs plain values, so it runs on the full-text form only). Four synthetic probes (inline
// variants of a vendored fixture, see `probes`) exercise rules the vendored cases do not reach.
//
// Nothing is written but the optional JSON report (small: verdicts, ids, findings).

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { compareCase, validateCase, type CaseDocument, type CaseExpect, type CaseRun } from '../../src/mors/preset/case.ts';
import { normativeDataDiffs } from '../../src/mors/preset/diagnostics.ts';
import { replayCaseHistory } from '../../src/mors/preset/state.ts';
import { checks, type Finding } from './checks.ts';
import { mapRun, runObserved, runObservedDoc, type Json, type Obj } from './map.ts';

// ---------------------------------------------------------------------------------------------------- arguments

const args = process.argv.slice(2);
let schemaPath: string | undefined;
let casesDir = resolve(import.meta.dir, '../../test/fixtures/mors/tests/preset/cases');
let jsonOut: string | undefined;
let only: string | undefined;
let redactKey: string | undefined;
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === '--schema') schemaPath = args[++i];
  else if (a === '--cases') casesDir = resolve(args[++i]!);
  else if (a === '--json') jsonOut = args[++i];
  else if (a === '--only') only = args[++i];
  else if (a === '--redact') redactKey = args[++i];
}
if (schemaPath === undefined) {
  console.error('usage: bun tools/trace03/suite.ts --schema <schema.json> [--cases <dir>] [--json <report.json>] [--only <id>] [--redact <key>]');
  process.exit(2);
}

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
 * means 'no reason'". `pos` compares the members the expected item lists (FORMAT).
 */
function fieldDiffers(k: string, expected: unknown, actual: Record<string, unknown> | undefined, isBlock = false): boolean {
  const has = actual !== undefined && Object.hasOwn(actual, k);
  if (isBlock && k === 'reason') return !(has && same(expected, actual![k]));
  if (expected === null) return has;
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

/** §3.6 History-correct state: the snapshot against the §9.6 state of the turn's path, from the chat. */
function stateDrift(caseDoc: CaseDocument, run: CaseRun, doc: Obj): Array<{ reading: string; equal: boolean; why?: string }> {
  const loaded = run.loaded!;
  const history = caseDoc.history ?? [];
  const turn = (doc.turns as Obj[])[0]!;
  const snapshot = (turn.assembly as Obj).snapshot;
  const index = turn.index as number;
  const readings: Array<{ name: string; upto: number }> = turn.generation === 'continue'
    ? [
        { name: 'path through the target (its commit, then its manual commits)', upto: index + 1 },
        { name: 'path before the target', upto: index },
      ]
    : [{ name: 'the whole path', upto: index }];
  return readings.map((r) => {
    try {
      const s = replayCaseHistory(loaded, history.slice(0, r.upto), caseDoc).snapshot;
      return { reading: r.name, equal: same(s, snapshot) };
    } catch (e) {
      return { reading: r.name, equal: false, why: (e as Error).message };
    }
  });
}

/**
 * A refused preset: the draft does not say what a trace of it is. Two readings: (a) nothing ran, so no kind is
 * claimed and the load diagnostics are `run.diagnostics`; (b) `assembly` is claimed and the turn is `unavailable`
 * (§3.2), with the load diagnostics on the run and an empty turn `diagnostics` (the schema asks for the member; no
 * code says why).
 */
function refusedDocs(caseDoc: CaseDocument, run: CaseRun, presetValue: unknown): Record<string, Obj> {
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
  const base = (records: string[], turnExtra: Obj): Obj => {
    const runObj: Obj = { mode: 'preview', seed: '0', books: [], cost: { method: 'tokenizer', tokenizer: 'codepoints/4' }, includes_text: true, diagnostics };
    const id = isObj(presetValue) && typeof presetValue.id === 'string' && presetValue.id !== '' ? presetValue.id : undefined;
    if (id !== undefined && presetValue !== undefined) runObj.preset = { id, digest: `sha256:${new Bun.CryptoHasher('sha256').update(canonicalJson(presetValue)).digest('hex')}` };
    return { format: 'mors.trace', version: '0.3', producer: { name: 'rp-core', version: '0', policy: 'portable', records }, run: runObj, turns: [{ index: history.length, chat_length: history.length, generation: caseDoc.gen?.type ?? 'normal', seq: 1, ...turnExtra }] };
  };
  return { a_no_kind: base([], {}), b_unavailable: base(['assembly'], { status: 'unavailable', diagnostics: [] }) };
}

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

type CaseReport = {
  id: string;
  file: string;
  generation: string;
  budget: boolean;
  reply: boolean;
  refused: boolean;
  schema?: { valid: boolean; errors: Array<{ path: string; message: string }> };
  refusedReadings?: Record<string, { valid: boolean; errors: string[]; checks: Finding[]; annexA: Diff[] }>;
  findings: Finding[];
  stateDrift?: Array<{ reading: string; equal: boolean; why?: string }>;
  caseDiffs: string[];
  traceDiffs: string[];
  sameVerdict: boolean;
  samePaths: boolean;
  insensitive: string[];
  notes: string[];
  toolDerived: number;
  coverage?: Record<string, number>;
  redacted?: { valid: boolean; errors: string[]; findings: Finding[] };
  error?: string;
};

/**
 * Synthetic probes: inline variants of the vendored fixture `hawser-budget-examples-01` (CC0 MORS test material), for
 * the two predictions of the review (critic §4.5) that no vendored case reaches.
 * - `probe-keypath-write` (A-13): a declared map `m` with default `{j: 1}` and a block that writes `chat.m.k`; §2.5
 *   stages the variable's whole value, so the §7 `staged_mismatch` fold must start from the snapshot.
 * - `probe-two-examples` (A-11): a second examples block and a limit that trims dialogues of both; the `removed`
 *   items `{kind: "examples", index}` do not say which block lost the dialogue.
 * - `probe-continue-no-target`: a continue whose history ends with a user message (no target, Preset §8.2), for the
 *   §7 `continue_mismatch` rule.
 * - `probe-quiet`: a quiet generation with a reply, for the §7 `commit_status` rule and §3.2.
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
  // A continue whose history ends with a user message: Preset §8.2 gives it no target (nothing to extend).
  const cont = clone(base);
  cont.id = 'probe-continue-no-target';
  delete cont.budget;
  delete cont.expect;
  cont.gen = { ...(cont.gen ?? { type: 'normal' }), type: 'continue', target: null };
  // A quiet generation: the commit stage is discarded with reason quiet (Preset §9.3), R still recorded.
  const quiet = clone(base);
  quiet.id = 'probe-quiet';
  delete quiet.budget;
  delete quiet.expect;
  quiet.gen = { ...(quiet.gen ?? { type: 'normal' }), type: 'quiet' };
  return [keypath, two, cont, quiet];
}

const files = readdirSync(casesDir).filter((f) => f.endsWith('.json')).sort();
const reports: CaseReport[] = [];
for (const f of files) {
  const file = join(casesDir, f);
  let rep: CaseReport | undefined;
  try {
    const { caseDoc, run, observed, presetValue } = await runObserved(file);
    if (only !== undefined && caseDoc.id !== only) continue;
    rep = { id: caseDoc.id, file: f, generation: caseDoc.gen?.type ?? 'normal', budget: caseDoc.budget !== undefined, reply: caseDoc.reply !== undefined, refused: run.refused === true, findings: [], caseDiffs: [], traceDiffs: [], sameVerdict: false, samePaths: false, insensitive: [], notes: [], toolDerived: 0 };
    const expect = caseDoc.expect ?? {};
    rep.caseDiffs = compareCase(expect, run).map((d) => d.path);
    if (run.refused) {
      rep.refusedReadings = {};
      let first: Diff[] | undefined;
      for (const [name, doc] of Object.entries(refusedDocs(caseDoc, run, presetValue))) {
        const v = schemaVerdict(doc);
        const annexA = expectAgainstTrace(expect, doc, true);
        first ??= annexA;
        rep.refusedReadings[name] = { valid: v.valid, errors: v.errors.map((e) => `${e.path} ${e.message}`), checks: v.valid ? checks(doc).findings : [], annexA };
      }
      rep.traceDiffs = (first ?? []).map((d) => d.path);
    } else {
      const m = mapRun(caseDoc, run, observed, presetValue);
      rep.notes = m.provenance.notes;
      rep.toolDerived = Object.keys(m.provenance.tool_derived).length;
      rep.coverage = coverage(m.doc);
      rep.schema = schemaVerdict(m.doc);
      const preset = isObj(presetValue) ? (presetValue as Obj) : undefined;
      rep.findings = checks(m.doc, preset).findings;
      rep.stateDrift = stateDrift(caseDoc, run, m.doc);
      rep.traceDiffs = expectAgainstTrace(expect, m.doc, false).map((d) => d.path);
      // Sensitivity: each listed member altered once must give a difference.
      for (const k of Object.keys(expect)) {
        if (expect[k] === undefined) continue;
        const doc = clone(m.doc);
        if (!mutate(doc, k, expect)) continue;
        if (expectAgainstTrace(expect, doc, false).length === rep.traceDiffs.length) rep.insensitive.push(k);
      }
      if (redactKey !== undefined) {
        const r = mapRun(caseDoc, run, observed, presetValue, { redactKey });
        const v = schemaVerdict(r.doc);
        rep.redacted = { valid: v.valid, errors: v.errors.map((e) => `${e.path} ${e.message}`), findings: v.valid ? checks(r.doc, preset).findings : [] };
      }
    }
    rep.sameVerdict = (rep.caseDiffs.length === 0) === (rep.traceDiffs.length === 0);
    rep.samePaths = same([...rep.caseDiffs].sort(), [...rep.traceDiffs].sort());
  } catch (e) {
    rep ??= { id: f, file: f, generation: '?', budget: false, reply: false, refused: false, findings: [], caseDiffs: [], traceDiffs: [], sameVerdict: false, samePaths: false, insensitive: [], notes: [], toolDerived: 0 };
    rep.error = (e as Error).stack ?? String(e);
  }
  reports.push(rep);
}

// ---------------------------------------------------------------------------------------------------- probes

type ProbeReport = { id: string; caseErrors: unknown[]; schema?: { valid: boolean; errors: string[] }; findings: Finding[]; removed?: Json; engineRemoved?: unknown; staged?: Json; snapshot?: Json; writes?: Json; error?: string };
const probeReports: ProbeReport[] = [];
const baseFile = join(casesDir, 'hawser-budget-examples-01.case.json');
if (only === undefined || only.startsWith('probe-')) {
  try {
    const base = (await runObserved(baseFile)).caseDoc;
    for (const doc of probes(base)) {
      if (only !== undefined && doc.id !== only) continue;
      const pr: ProbeReport = { id: doc.id, caseErrors: validateCase(doc), findings: [] };
      try {
        const { caseDoc, run, observed, presetValue } = await runObservedDoc(doc, casesDir);
        const m = mapRun(caseDoc, run, observed, presetValue);
        const v = schemaVerdict(m.doc);
        pr.schema = { valid: v.valid, errors: v.errors.map((e) => `${e.path} ${e.message}`) };
        pr.findings = checks(m.doc, presetValue as Obj).findings;
        const a = (m.doc.turns as Obj[])[0]!.assembly as Obj;
        pr.removed = a.removed!;
        pr.engineRemoved = run.assembly!.extensions['rp-core'].removed ?? [];
        pr.staged = a.staged!;
        pr.snapshot = a.snapshot!;
        pr.writes = a.writes!;
      } catch (e) {
        pr.error = (e as Error).message;
      }
      probeReports.push(pr);
    }
  } catch (e) {
    probeReports.push({ id: 'probes', caseErrors: [], findings: [], error: `no base fixture: ${(e as Error).message}` });
  }
}

// ---------------------------------------------------------------------------------------------------- summary

const ran = reports.filter((r) => !r.refused && r.error === undefined);
const byCheck = new Map<string, Map<string, Finding[]>>();
for (const r of ran) {
  for (const f of r.findings) {
    const key = f.check === 'staged_mismatch' ? `${f.check} (${f.message.includes('from nothing') ? 'from nothing' : f.message.includes('over the snapshot') ? 'over the snapshot' : 'picks'})` : f.check;
    const m = byCheck.get(key) ?? new Map<string, Finding[]>();
    m.set(r.id, [...(m.get(r.id) ?? []), f]);
    byCheck.set(key, m);
  }
}
const drift = (pred: (r: CaseReport) => boolean) => ran.filter(pred).map((r) => r.id);
const summary = {
  draft: 'MORS Trace 0.3 draft, PR #10 f9995f5',
  cases: reports.length,
  ran: ran.length,
  refused: reports.filter((r) => r.refused).map((r) => r.id),
  errors: reports.filter((r) => r.error !== undefined).map((r) => ({ id: r.id, error: r.error!.split('\n')[0] })),
  schema: {
    strict_true: strictCompile,
    valid: ran.filter((r) => r.schema?.valid).length,
    invalid: ran.filter((r) => r.schema && !r.schema.valid).map((r) => ({ id: r.id, errors: r.schema!.errors })),
    refused_readings: Object.fromEntries(['a_no_kind', 'b_unavailable'].map((n) => [n, { valid: reports.filter((r) => r.refusedReadings?.[n]?.valid).map((r) => r.id), invalid: reports.filter((r) => r.refusedReadings && !r.refusedReadings[n]?.valid).map((r) => ({ id: r.id, errors: r.refusedReadings![n]?.errors })) }])),
  },
  checks: Object.fromEntries([...byCheck.entries()].sort().map(([k, m]) => [k, { cases: m.size, ids: [...m.keys()], findings: [...m.values()].reduce((s, l) => s + l.length, 0), sample: [...m.values()][0]![0] }])),
  state_drift: {
    normal_drift: drift((r) => r.generation !== 'continue' && r.stateDrift!.some((d) => !d.equal)),
    continue_through_target_drift: drift((r) => r.generation === 'continue' && !r.stateDrift![0]!.equal),
    continue_before_target_drift: drift((r) => r.generation === 'continue' && !r.stateDrift![1]!.equal),
    continue_any_reading_holds: drift((r) => r.generation === 'continue' && r.stateDrift!.some((d) => d.equal)),
    errors: ran.filter((r) => r.stateDrift?.some((d) => d.why)).map((r) => ({ id: r.id, why: r.stateDrift!.map((d) => d.why).filter(Boolean) })),
  },
  annex_a: {
    compareCase_pass: reports.filter((r) => r.caseDiffs.length === 0).length,
    trace_pass: reports.filter((r) => r.error === undefined && r.traceDiffs.length === 0).length,
    same_verdict: reports.filter((r) => r.sameVerdict).length,
    same_paths: reports.filter((r) => r.samePaths).length,
    differ: reports.filter((r) => !r.samePaths).map((r) => ({ id: r.id, compareCase: r.caseDiffs, trace: r.traceDiffs })),
    insensitive: reports.filter((r) => r.insensitive.length > 0).map((r) => ({ id: r.id, members: r.insensitive })),
  },
  mapper_notes: Object.fromEntries(
    [...new Set(ran.flatMap((r) => r.notes))].sort().map((n) => [n, ran.filter((r) => r.notes.includes(n)).map((r) => r.id)]),
  ),
  tool_derived_placements: ran.reduce((s, r) => s + r.toolDerived, 0),
  coverage: Object.fromEntries(
    [...new Set(ran.flatMap((r) => Object.keys(r.coverage ?? {})))].sort().map((k) => [k, { cases: ran.filter((r) => (r.coverage?.[k] ?? 0) > 0).length, items: ran.reduce((s, r) => s + (r.coverage?.[k] ?? 0), 0) }]),
  ),
  ...(redactKey !== undefined
    ? {
        redacted: {
          valid: ran.filter((r) => r.redacted?.valid).length,
          invalid: ran.filter((r) => r.redacted && !r.redacted.valid).map((r) => ({ id: r.id, errors: r.redacted!.errors })),
          checks: Object.fromEntries(
            [...new Set(ran.flatMap((r) => (r.redacted?.findings ?? []).map((f) => f.check)))].sort().map((c) => [c, ran.filter((r) => r.redacted?.findings.some((f) => f.check === c)).map((r) => r.id)]),
          ),
          differs_from_full_text: ran.filter((r) => r.redacted && !same(r.redacted.findings.map((f) => [f.check, f.at]), r.findings.map((f) => [f.check, f.at]))).map((r) => ({ id: r.id, full: r.findings.map((f) => `${f.check} ${f.at}`), redacted: r.redacted!.findings.map((f) => `${f.check} ${f.at}`) })),
        },
      }
    : {}),
  probes: probeReports,
};

const text = JSON.stringify({ summary, cases: reports }, null, 1);
if (jsonOut) writeFileSync(jsonOut, `${text}\n`);
const brief = { ...summary, mapper_notes: Object.fromEntries(Object.entries(summary.mapper_notes).map(([k, v]) => [k, v.length > 6 ? `${v.length} cases` : v])) };
console.log(JSON.stringify(brief, (k, v: Json) => (k === 'errors' && Array.isArray(v) && v.length > 4 ? [...v.slice(0, 4), `… ${v.length - 4} more`] : v), 1));
