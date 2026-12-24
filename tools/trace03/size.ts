// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323).
//
// Size measurement for the draft's size rules (§2.5 one history removal item and transform records only on the
// messages that stay; §3.6 `summarise_above`; §3.7 the shareable form). Builds the synthetic Lantern chat of
// synth-chat.ts as one case per sampled turn, in memory, runs each through the case runner with the observers and the
// mapper (map.ts `mapRun`, `redact`, `summarise`), and measures the canonical (RFC 8785) UTF-8 bytes of the turn and
// of each member in these forms, the shareable one first:
//   hmac+s256    the shareable form of §3.7 ("What a bug report can carry"): `includes_text`, `includes_titles` and
//                `includes_keys` false, HMAC-SHA256 under the draft's published test key, `summarise_above: 256`
//   length+s256  the same with `run.redaction.method: "length"` (no digests)
//   full         `includes_text: true`
//   hmac, length, full+s256   the same without or with summarising, to show what summarising does
// No document is written to disk: everything is measured in memory and only the numbers are printed (JSON on stdout;
// progress and checks on stderr).
//
//   bun tools/trace03/size.ts [--turns 10,50,100] [--windows 16384,64512,0] [--rumours 5,1] [--schema <schema.json>]
//                             [--check-memo] [--check-mapper] [--tidy] [--accumulator] [--pretty]
//                             [--totals [--lore-full <B>] [--lore-hmac <B>] [--lore-length <B>]]
//
// A window of 0 means no limit: `budget.limit_tokens: null` (so `run.settings.context_limit: null`) and
// `model.context: null`; nothing is removed, the whole history is in the prompt.
// --totals adds, per window, rate and form, the least-squares fit of the per-turn size over the sampled turns t ≥ 100
// and the document totals at 277 and 500 turns (`total`), with the lore part per turn added. Defaults, measured on a
// private chat (aggregate numbers only): 78 463 B with text, titles and keys for the full forms (Trace 0.2); for the
// shareable forms, without text or titles and with `includes_keys: false` (lore-size.ts), 15 358 B with HMAC digests
// and 9 968 B with `method: "length"`. The default turns include 277, so the fit uses t = 100, 200, 277, 300, 400, 500.
// --schema validates every form of the smallest sampled turn against the draft schema.
// --check-memo compares the memoised replay hook with the case runner's own at the two smallest turns.
// --check-mapper compares the composed shareable form (map, redact, summarise) with map.ts's own (`mapRun` with
// `redactKey` and `summariseAbove`) at the smallest turn, outside `extensions`.
// --tidy adds one synthetic prompt transform with a `when` that matches every history message (an imported clean-up
// script's typical shape): its records and reads now stay only on the messages the budget keeps.
// --accumulator runs the template-accumulator preset (synth-chat.ts `withLedger`): a chat list rewritten every turn.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { defaultCaseHooks, runCase, type CaseDocument, type CaseHistoryMessage, type CaseHooks } from '../../src/mors/preset/case.ts';
import type { MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import type { LoadedPreset } from '../../src/mors/preset/load.ts';
import type { PresetObserver } from '../../src/mors/preset/observe.ts';
import type { Snapshot } from '../../src/mors/preset/assemble.ts';
import { caseStartState, initialSnapshot, replaySnapshot, StateInputError, type StateMessage } from '../../src/mors/preset/state.ts';
import { validateSchema } from './checks.ts';
import { mapRun, redact, summarise, type Json, type Obj, type Observed } from './map.ts';
import type { CaseRun } from '../../src/mors/preset/case.ts';
import { caseFor, synthChat, withLedger, type SynthChat } from './synth-chat.ts';

export const TEST_KEY = 'mors-trace-0.3-test-key-not-secret';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bytes = (v: unknown): number => (v === undefined ? 0 : Buffer.byteLength(canonicalJson(v), 'utf8'));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ---------------------------------------------------------------------------------------------------- running

/**
 * A memoising §9.6 replay hook: the case runner asks for the snapshot of every prefix of one history (the prompt
 * effect's per-message state, case.ts), which replayCaseHistory recomputes from the start each time (O(n²)). This keeps
 * the state after each prefix and extends it one message at a time, with replaySnapshot, as replayStates does.
 */
export function memoReplay(): NonNullable<CaseHooks['replay']> {
  let hist: readonly CaseHistoryMessage[] = [];
  let states: Snapshot[] = [];
  let diags: MorsDiagnostic[][] = [];
  let docRef: unknown;
  return (loaded: LoadedPreset, history: readonly CaseHistoryMessage[], doc: CaseDocument) => {
    const m = Math.min(history.length, hist.length);
    if (docRef !== doc || (m > 0 && history[m - 1] !== hist[m - 1]) || states.length === 0) {
      docRef = doc;
      hist = history;
      states = [caseStartState(loaded, doc) ?? initialSnapshot(loaded)];
      diags = [[]];
    } else if (history.length > hist.length) hist = history;
    for (let i = states.length - 1; i < history.length; i++) {
      const r = replaySnapshot(loaded, [history[i] as StateMessage], states[i]);
      const first = r.errors[0];
      if (first) throw new StateInputError(`replaying the history's commits: ${first.message}`, first.path.replace(/^\/history\/0/, `/history/${i}`));
      states.push(r.snapshot);
      diags.push([...diags[i]!, ...r.diagnostics.map((d) => ({ ...d, path: (d.path ?? '').replace(/^\/history\/0/, `/history/${i}`) }))]);
    }
    return { snapshot: states[history.length]!, diagnostics: diags[history.length]! };
  };
}

/** Runs one in-memory case with the observers (the same collection as map.ts runObserved) and maps it. */
export async function traceCase(
  doc: CaseDocument,
  opts: { memo?: boolean } = {},
): Promise<{ doc: Obj; loaded: LoadedPreset; ms: number; restored: number; restoredWritten: number; run: CaseRun; observed: Observed; presetValue: unknown }> {
  const observed: Observed = { transforms: [], captureWhen: [], heldPicks: [], loreTargets: [], layout: [] };
  const observe: PresetObserver = {
    transform: (o) => observed.transforms.push(o),
    captureWhen: (c) => observed.captureWhen.push({ ...c, reads: c.reads.map((x) => ({ pos: x.pos as unknown as Obj, path: x.path, value: x.value })) }),
    heldPick: (h) => observed.heldPicks.push({ ...h, pos: h.pos as unknown as Obj, value: h.value as Json }),
    loreTargets: (list) => (observed.loreTargets = list.map((t) => ({ ...t }))),
    layout: (d) => (observed.layout = d),
  };
  const hooks: CaseHooks = { ...defaultCaseHooks(), observe, ...(opts.memo !== false ? { replay: memoReplay() } : {}) };
  const t0 = performance.now();
  const run = await runCase(doc, { hooks });
  const ms = performance.now() - t0;
  if (!run.ran) throw new Error(`case ${doc.id} did not run: ${JSON.stringify(run.errors)}`);
  const presetValue = 'inline' in doc.preset ? doc.preset.inline : undefined;
  const r = mapRun(doc, run, observed, presetValue);
  delete r.doc.extensions;
  const { restored, restoredWritten } = unsummariseReads(r.doc);
  return { doc: r.doc, loaded: r.loaded!, ms, restored, restoredWritten, run, observed, presetValue };
}

const SUMMARY = (v: unknown): boolean => isObj(v) && v.truncated === true && typeof v.type === 'string' && typeof v.length === 'number';
const typeOf = (v: unknown): string => (Array.isArray(v) ? 'list' : isObj(v) ? 'map' : typeof v === 'string' ? 'string' : 'other');
const sizeOf = (v: unknown): number => (Array.isArray(v) ? v.length : isObj(v) ? Object.keys(v).length : typeof v === 'string' ? v.length : -1);

/**
 * rp-core's evaluator records a summary instead of a read value heavier than 1024 units (logic/eval.ts traceValue);
 * the draft summarises nothing without `summarise_above` (§3.6), and a read's value is the whole chain's (§2.5). For a
 * read of a plain chat variable (`chat.<name>`), the value is put back from the snapshot when that is the value read:
 * - no write of the assembly touched the variable (`restored`); or
 * - a write did, but the summary's type and length are the snapshot's and not the staged value's, so the read came
 *   before the write (`restoredWritten`: the accumulator's `push(chat.ledger, …)` inside its own `set`).
 */
export function unsummariseReads(doc: Obj): { restored: number; restoredWritten: number } {
  let restored = 0;
  let restoredWritten = 0;
  for (const turn of doc.turns as Obj[]) {
    const a = turn.assembly as Obj | undefined;
    if (!a) continue;
    const chat = ((a.snapshot as Obj | undefined)?.chat ?? {}) as Obj;
    const staged = ((a.staged as Obj | undefined)?.chat ?? {}) as Obj;
    const written = new Set(((a.writes ?? []) as Obj[]).map((w) => String(w.target)));
    for (const r of (a.reads ?? []) as Obj[]) {
      const m = /^chat\.([A-Za-z_][A-Za-z0-9_]*)$/.exec(typeof r.path === 'string' ? r.path : '');
      if (!m || !SUMMARY(r.value) || chat[m[1]!] === undefined) continue;
      const name = m[1]!;
      const snap = chat[name]!;
      if (!written.has(`chat.${name}`)) {
        r.value = clone(snap);
        restored++;
        continue;
      }
      const sum = r.value as Obj;
      const st = staged[name];
      if (sum.type === typeOf(snap) && sum.length === sizeOf(snap) && (st === undefined || sizeOf(st) !== sizeOf(snap))) {
        r.value = clone(snap);
        restoredWritten++;
      }
    }
  }
  return { restored, restoredWritten };
}

/** The Lantern preset with one more prompt transform, `tidy`, whose `when` holds and whose `find` matches every message. */
export function withTidy(preset: unknown): unknown {
  const p = clone(preset) as Obj;
  (p.transforms as Obj[]).push({ id: 'tidy', name: 'Tidy (synthetic)', when: 'opt.mood_tracker', find: '^(\\S)', replace: '$1', inputs: ['assistant', 'user'], effects: ['prompt'], profile: 'portable' });
  return p;
}

// ---------------------------------------------------------------------------------------------------- variants

/** `method: "length"`: every redaction object loses its digest; `run.redaction` names the method only. */
export function toLengthMethod(doc: Obj): void {
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (isObj(v)) {
      if (isObj(v.$redacted)) delete v.$redacted.digest;
      else Object.values(v).forEach(walk);
    }
  };
  walk(doc.turns);
  walk((doc.run as Obj).start_state);
  walk((doc.run as Obj).diagnostics);
  (doc.run as Obj).redaction = { method: 'length' };
}

// ---------------------------------------------------------------------------------------------------- measuring

export type Members = Record<string, number>;

/**
 * The history ids a turn's `removed` names: a `{kind: "history", from, to, count}` range (§2.5) covers the history
 * messages from `from` to `to` in path order (`historyIds`). Throws when a range does not fit the history.
 */
export function removedHistoryIds(removed: Obj[], historyIds: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const r of removed) {
    if (r.kind !== 'history') continue;
    if (typeof r.id === 'string') {
      out.add(r.id);
      continue;
    }
    const i = historyIds.indexOf(String(r.from));
    const j = historyIds.indexOf(String(r.to));
    if (i < 0 || j < i || j - i + 1 !== r.count) throw new Error(`removed range ${JSON.stringify(r)} does not fit the history`);
    for (let k = i; k <= j; k++) out.add(historyIds[k]!);
  }
  return out;
}

/** Bytes of each member of the (only) turn, plus derived parts. Each figure is the member's canonical value. */
export function measure(doc: Obj, historyIds: readonly string[]): { doc: number; run: number; turn: number; members: Members; counts: Record<string, number> } {
  const turn = (doc.turns as Obj[])[0]!;
  const a = (turn.assembly ?? {}) as Obj;
  const c = (turn.commit ?? {}) as Obj;
  const msgs = (a.messages ?? []) as Obj[];
  const removedItems = (a.removed ?? []) as Obj[];
  const removedIds = removedHistoryIds(removedItems, historyIds);
  // A record's or a read's `on` is one target; a when_false item's `on` lists its targets (§2.5).
  const targetsOf = (x: Obj): Obj[] => (Array.isArray(x.on) ? (x.on as Json[]).filter((t): t is Obj => isObj(t)) : isObj(x.on) ? [x.on as Obj] : []);
  const onRemoved = (x: Obj): boolean => targetsOf(x).some((t) => typeof t.message === 'string' && removedIds.has(t.message as string));
  const contentBy: Record<string, number> = { history: 0, lore: 0, other: 0 };
  for (const m of msgs) {
    const o = m.origin as Obj;
    const k = 'history' in o ? 'history' : 'lore' in o ? 'lore' : 'other';
    contentBy[k]! += bytes(m.content);
  }
  const content = contentBy.history! + contentBy.lore! + contentBy.other!;
  const transformsA = bytes(a.transforms) + bytes(a.unmatched) + bytes(a.when_false);
  const reads = (a.reads ?? []) as Obj[];
  const tr = (a.transforms ?? []) as Obj[];
  const wf = (a.when_false ?? []) as Obj[];
  const onRemovedBytes = [...tr, ...reads, ...wf].filter(onRemoved).reduce((s, x) => s + bytes(x) + 1, 0);
  const historyTargets = (xs: Obj[]): number => xs.filter((x) => targetsOf(x).some((t) => typeof t.message === 'string')).reduce((s, x) => s + bytes(x) + 1, 0);
  const cc = (c.commit ?? {}) as Obj;
  const { assembly: _a, commit: _c, ...identity } = turn;
  const members: Members = {
    identity: bytes(identity),
    'assembly.options': bytes(a.options),
    'assembly.snapshot': bytes(a.snapshot),
    'assembly.blocks': bytes(a.blocks),
    'assembly.messages': bytes(a.messages),
    'assembly.messages content': content,
    'assembly.messages content {history}': contentBy.history!,
    'assembly.messages content {lore}': contentBy.lore!,
    'assembly.messages content other': contentBy.other!,
    'assembly.messages records (without content)': bytes(a.messages) - content,
    'assembly.reads': bytes(a.reads),
    'assembly.writes': bytes(a.writes),
    'assembly.draws+picks': bytes(a.draws) + bytes(a.picks),
    'assembly.staged': bytes(a.staged),
    'assembly.removed': bytes(a.removed),
    'assembly.transforms+unmatched+when_false': transformsA,
    'assembly transform records/reads/when_false on history messages': historyTargets(tr) + historyTargets(reads) + historyTargets(wf),
    'assembly transform records/reads/when_false on removed messages': onRemovedBytes,
    'assembly.diagnostics': bytes(a.diagnostics),
    'commit.R+stored+display': bytes(c.R) + bytes(c.stored) + bytes(c.display),
    'commit.reasoning': bytes(c.reasoning),
    'commit.captures': bytes(c.captures),
    'commit.commit': bytes(c.commit),
    'commit.commit.template': bytes(cc.template),
    'commit.state_after': bytes(c.state_after),
    'commit.reads': bytes(c.reads),
    'commit.transforms+unmatched+when_false': bytes(c.transforms) + bytes(c.unmatched) + bytes(c.when_false),
  };
  const docBytes = bytes(doc);
  const turnBytes = bytes(turn);
  const snapChat = (a.snapshot as Obj | undefined)?.chat as Obj | undefined;
  const fullList = (v: unknown): number => (Array.isArray(v) ? v.length : -1);
  return {
    doc: docBytes,
    run: docBytes - turnBytes,
    turn: turnBytes,
    members,
    counts: {
      messages: msgs.length,
      history_in_prompt: msgs.filter((m) => 'history' in (m.origin as Obj)).length,
      removed_items: removedItems.length,
      removed: removedIds.size,
      reads: reads.length,
      transform_records: tr.length,
      transform_records_on_removed: tr.filter(onRemoved).length,
      rumours: fullList(snapChat?.rumours),
      ledger: fullList(snapChat?.ledger),
    },
  };
}

/** The forms, the shareable one first. */
export const FORMS = ['hmac+s256', 'length+s256', 'full', 'hmac', 'length', 'full+s256'] as const;

export type Row = {
  /** budget.limit_tokens, or null for no limit. */
  window: number | null;
  rumourEvery: number;
  turn: number;
  ms: number;
  /** Reads whose rp-core summary was replaced by the snapshot's full value (unsummariseReads). */
  restored: number;
  restoredWritten: number;
  forms: Record<string, ReturnType<typeof measure> & { summarised?: number }>;
};

/** The six forms of one traced case: the full trace `full` (mapped, reads restored) and its variants. */
export function forms(full: Obj, loaded: LoadedPreset): Record<string, { doc: Obj; summarised?: number }> {
  const hmac = clone(full);
  redact(hmac, loaded, TEST_KEY);
  const length = clone(hmac);
  toLengthMethod(length);
  const s256 = (d: Obj, method: 'hmac-sha256' | 'length'): { doc: Obj; summarised: number } => {
    const s = clone(d);
    const { values } = summarise(s, full, 256, method, TEST_KEY);
    return { doc: s, summarised: values };
  };
  const out: Record<string, { doc: Obj; summarised?: number }> = {
    'hmac+s256': s256(hmac, 'hmac-sha256'),
    'length+s256': s256(length, 'length'),
    full: { doc: full },
    hmac: { doc: hmac },
    length: { doc: length },
    'full+s256': s256(full, 'hmac-sha256'),
  };
  return out;
}

/** Runs one sampled turn and measures the six forms. */
export async function measureTurn(chat: SynthChat, preset: unknown, window: number | null, rumourEvery: number, turn: number, schema?: string): Promise<Row> {
  const doc = caseFor({ chat, turn, preset, window });
  const historyIds = (doc.history ?? []).map((m) => String(m.id));
  const { doc: full, loaded, ms, restored, restoredWritten } = await traceCase(doc);
  const out: Row['forms'] = {};
  for (const [name, f] of Object.entries(forms(full, loaded))) {
    out[name] = { ...measure(f.doc, historyIds), ...(f.summarised !== undefined ? { summarised: f.summarised } : {}) };
    if (schema) {
      const v = validateSchema(f.doc, schema);
      process.stderr.write(`schema: ${name} t=${turn} W=${window ?? 'none'}: ${v.valid ? 'valid' : JSON.stringify(v.errors.slice(0, 5))}\n`);
    }
  }
  return { window, rumourEvery, turn, ms: Math.round(ms), restored, restoredWritten, forms: out };
}

/**
 * --check-mapper: the composed shareable form (map, restore reads, redact, summarise) against map.ts's own
 * (`mapRun` with `redactKey` and `summariseAbove: 256`, which summarises before redacting), outside `extensions`.
 * Meaningful only where no read was restored (map.ts keeps rp-core's read summaries).
 */
export async function checkMapper(doc: CaseDocument): Promise<{ equal: boolean; restored: number }> {
  const t = await traceCase(doc);
  const composed = forms(t.doc, t.loaded)['hmac+s256']!.doc;
  const own = mapRun(doc, t.run, t.observed, t.presetValue, { redactKey: TEST_KEY, summariseAbove: 256 }).doc;
  delete own.extensions;
  return { equal: canonicalJson(composed) === canonicalJson(own), restored: t.restored + t.restoredWritten };
}

// ---------------------------------------------------------------------------------------------------- fit

/** Least squares y = a + b·x. */
export function linfit(xs: number[], ys: number[]): { a: number; b: number } {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  return { a: my - b * mx, b };
}

/**
 * The document total for T turns: the run part once, plus the sum over t = 1…T of the per-turn size, interpolated
 * linearly between the sampled turns (constant before the first, the fitted line after the last), plus T times the
 * lore part (measured separately: the lore part is not produced by a preset case).
 */
export function total(points: Array<{ turn: number; bytes: number }>, run: number, T: number, lorePerTurn: number): number {
  const ps = [...points].sort((x, y) => x.turn - y.turn);
  const tail = ps.filter((p) => p.turn >= 100);
  const fit = linfit(tail.map((p) => p.turn), tail.map((p) => p.bytes));
  const at = (t: number): number => {
    if (t <= ps[0]!.turn) return ps[0]!.bytes;
    for (let i = 1; i < ps.length; i++) {
      const p = ps[i - 1]!;
      const q = ps[i]!;
      if (t <= q.turn) return p.bytes + ((q.bytes - p.bytes) * (t - p.turn)) / (q.turn - p.turn);
    }
    return fit.a + fit.b * t;
  };
  let s = run;
  for (let t = 1; t <= T; t++) s += at(t) + lorePerTurn;
  return s;
}

// ---------------------------------------------------------------------------------------------------- main

function argNum(name: string, def: number): number {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
}

/** --totals: the fit over t ≥ 100 and the totals at 277 and 500 turns, per window, rate and form. */
export function totals(rows: Row[], lore: { full: number; hmac: number; length: number }): Array<Record<string, number | string | null>> {
  const out: Array<Record<string, number | string | null>> = [];
  const keys = [...new Set(rows.map((r) => `${r.window}/${r.rumourEvery}`))];
  for (const key of keys) {
    const rs = rows.filter((r) => `${r.window}/${r.rumourEvery}` === key).sort((a, b) => a.turn - b.turn);
    for (const form of Object.keys(rs[0]!.forms)) {
      const points = rs.map((r) => ({ turn: r.turn, bytes: r.forms[form]!.turn }));
      const tail = points.filter((p) => p.turn >= 100);
      if (tail.length < 2) continue;
      const fit = linfit(tail.map((p) => p.turn), tail.map((p) => p.bytes));
      const lorePart = form.startsWith('full') ? lore.full : form.startsWith('length') ? lore.length : lore.hmac;
      const run = rs[0]!.forms[form]!.run;
      out.push({ window: rs[0]!.window, rumourEvery: rs[0]!.rumourEvery, form, fit_turns: tail.map((p) => p.turn).join(','), a: Math.round(fit.a), b: Math.round(fit.b * 10) / 10, run, lore_per_turn: lorePart, total_277: total(points, run, 277, lorePart), total_500: total(points, run, 500, lorePart) });
    }
  }
  return out;
}

function argList(name: string, def: number[]): number[] {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1]!.split(',').map(Number) : def;
}

const kb = (n: number): string => `${(n / 1000).toFixed(1)} KB`;

async function main(): Promise<void> {
  const turns = argList('--turns', [10, 50, 100, 200, 277, 300, 400, 500]);
  const windows = argList('--windows', [16384, 64512]).map((w) => (w === 0 ? null : w));
  const rates = argList('--rumours', [5, 1]);
  const si = process.argv.indexOf('--schema');
  const schema = si >= 0 ? process.argv[si + 1] : undefined;
  const accumulator = process.argv.includes('--accumulator');
  const lantern = JSON.parse(readFileSync(resolve(import.meta.dir, '../../test/fixtures/mors/examples/preset/lantern.json'), 'utf8')) as unknown;
  let preset = process.argv.includes('--tidy') ? withTidy(lantern) : lantern;
  if (accumulator) preset = withLedger(preset);
  const maxT = Math.max(...turns);
  const smallest = Math.min(...turns);
  const sorted = [...turns].sort((x, y) => x - y);

  if (process.argv.includes('--check-memo')) {
    const chat = synthChat({ turns: maxT, rumourEvery: rates[0], accumulator });
    for (const t of sorted.slice(0, 2)) {
      const doc = caseFor({ chat, turn: t, preset, window: windows[0]! });
      const a = await traceCase(doc, { memo: true });
      const b = await traceCase(doc, { memo: false });
      process.stderr.write(`memo check t=${t}: ${canonicalJson(a.doc) === canonicalJson(b.doc) ? 'equal' : 'DIFFERENT'} (memo ${Math.round(a.ms)} ms, plain ${Math.round(b.ms)} ms)\n`);
    }
  }
  if (process.argv.includes('--check-mapper')) {
    const chat = synthChat({ turns: maxT, rumourEvery: rates[0], accumulator });
    const r = await checkMapper(caseFor({ chat, turn: smallest, preset, window: windows[0]! }));
    process.stderr.write(`mapper check t=${smallest}: composed shareable form ${r.equal ? 'equals' : 'DIFFERS FROM'} map.ts's own (reads restored: ${r.restored})\n`);
  }

  const rows: Row[] = [];
  for (const rate of rates) {
    const chat = synthChat({ turns: maxT, rumourEvery: rate, accumulator });
    for (const w of windows) {
      for (const t of turns) {
        const row = await measureTurn(chat, preset, w, rate, t, schema && t === smallest && rate === rates[0] && w === windows[0] ? schema : undefined);
        rows.push(row);
        const f = row.forms;
        const sh = f['hmac+s256']!;
        const fu = f.full!;
        const onRemoved = Math.max(...Object.values(f).map((x) => x.members['assembly transform records/reads/when_false on removed messages']!));
        process.stderr.write(
          `W=${w ?? 'none'} rumours 1/${rate} t=${t}: hmac+s256 ${kb(sh.turn)}, length+s256 ${kb(f['length+s256']!.turn)}, full ${kb(fu.turn)}` +
            ` | writes ${sh.members['assembly.writes']} B, staged ${sh.members['assembly.staged']} B, commit.template ${sh.members['commit.commit.template']} B (hmac+s256)` +
            ` | writes ${fu.members['assembly.writes']} B, staged ${fu.members['assembly.staged']} B, commit.template ${fu.members['commit.commit.template']} B (full)` +
            ` | removed ${fu.counts.removed} in ${fu.counts.removed_items} item(s), ${fu.members['assembly.removed']} B; on removed ${onRemoved} B | restored ${row.restored}+${row.restoredWritten}, ${row.ms} ms\n`,
        );
        if (onRemoved !== 0) process.stderr.write(`  WARNING: transform records, reads or when_false on removed messages: ${onRemoved} B (§2.5 says none)\n`);
      }
    }
  }
  const out: { rows: Row[]; totals?: ReturnType<typeof totals> } = { rows };
  if (process.argv.includes('--totals')) {
    out.totals = totals(rows, { full: argNum('--lore-full', 78463), hmac: argNum('--lore-hmac', 15358), length: argNum('--lore-length', 9968) });
    for (const x of out.totals) process.stderr.write(`W=${x.window ?? 'none'} rumours 1/${x.rumourEvery} ${x.form}: ${x.a} + ${x.b}·t B per turn (t = ${x.fit_turns}); totals with lore ${(Number(x.total_277) / 1e6).toFixed(1)} MB at 277, ${(Number(x.total_500) / 1e6).toFixed(1)} MB at 500\n`);
  }
  process.stdout.write(JSON.stringify(out, null, process.argv.includes('--pretty') ? 1 : 0) + '\n');
}

if (import.meta.main) await main();
