// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 draft of 2026-12-24 (PR #10, f9995f5); not a producer; will change or go when
// the text settles (lead's note D-323).
//
// Size measurement for the draft's "too large to compare?" question (§8 "A shared text pool"). Builds the synthetic
// Lantern chat of synth-chat.ts as one case per sampled turn, in memory, runs each through the case runner with the
// observers and the mapper (map.ts `mapRun`, `redact`), and measures the canonical (RFC 8785) UTF-8 bytes of the turn
// and of each member in these forms:
//   full    `includes_text: true`
//   hmac    `includes_text: false`, the shareable form of §3.7, HMAC-SHA256 under the draft's published test key
//   length  the same with `run.redaction.method: "length"` (no digests)
// each without and with `run.summarise_above: 256` (§3.6). No document is written to disk: everything is measured in
// memory and only the numbers are printed (JSON on stdout; progress and checks on stderr).
//
//   bun tools/trace03/size.ts [--turns 10,50,100] [--windows 16384,64512] [--rumours 5,1] [--schema <schema.json>]
//                             [--check-memo] [--tidy] [--pretty] [--totals [--lore-full <B>] [--lore-bare <B>]]
//
// --totals adds, per window, rate and form, the least-squares fit of the per-turn size over the sampled turns t ≥ 100
// and the document totals at 277 and 500 turns (`total`), with the lore part per turn added (defaults: 78 463 B with
// text and titles for the full form, 8 947 B without either for the shareable forms; Trace 0.2 measurements of a
// private chat, aggregate numbers only). The default turns include 277 so the fit uses t = 100, 200, 277, 300, 400, 500.
//
// --schema validates the full and hmac documents of the smallest sampled turn against the draft schema.
// --check-memo compares the memoised replay hook with the case runner's own at the two smallest turns.
// --tidy adds one synthetic prompt transform with a `when` that matches every history message (an imported clean-up
// script's typical shape), to measure records and reads on targets the budget then removes (u-critic N19).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalJson, wellFormed } from '../../src/explain/canonical.ts';
import { defaultCaseHooks, runCase, type CaseDocument, type CaseHistoryMessage, type CaseHooks } from '../../src/mors/preset/case.ts';
import type { MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import type { LoadedPreset } from '../../src/mors/preset/load.ts';
import type { PresetObserver } from '../../src/mors/preset/observe.ts';
import type { Snapshot } from '../../src/mors/preset/assemble.ts';
import { caseStartState, initialSnapshot, replaySnapshot, StateInputError, type StateMessage } from '../../src/mors/preset/state.ts';
import { validateSchema } from './checks.ts';
import { hmacHex, keyId, mapRun, redact, type Json, type Obj, type Observed } from './map.ts';
import { caseFor, synthChat, type SynthChat } from './synth-chat.ts';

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
export async function traceCase(doc: CaseDocument, opts: { memo?: boolean } = {}): Promise<{ doc: Obj; loaded: LoadedPreset; ms: number; restored: number }> {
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
  const restored = unsummariseReads(r.doc);
  return { doc: r.doc, loaded: r.loaded!, ms, restored };
}

const SUMMARY = (v: unknown): boolean => isObj(v) && v.truncated === true && typeof v.type === 'string' && typeof v.length === 'number';

/**
 * rp-core's evaluator records a summary instead of a read value heavier than 1024 units (logic/eval.ts traceValue);
 * the draft summarises nothing without `summarise_above` (§3.6), and a read's value is the whole chain's (§2.5). For a
 * read of a plain chat variable (`chat.<name>`) that no write of the assembly touched, the value is the snapshot's, so
 * the full value is put back from there. Returns the number of reads restored.
 */
export function unsummariseReads(doc: Obj): number {
  let n = 0;
  for (const turn of doc.turns as Obj[]) {
    const a = turn.assembly as Obj | undefined;
    if (!a) continue;
    const chat = ((a.snapshot as Obj | undefined)?.chat ?? {}) as Obj;
    const written = new Set(((a.writes ?? []) as Obj[]).map((w) => String(w.target)));
    for (const r of (a.reads ?? []) as Obj[]) {
      const m = /^chat\.([A-Za-z_][A-Za-z0-9_]*)$/.exec(typeof r.path === 'string' ? r.path : '');
      if (m && SUMMARY(r.value) && !written.has(`chat.${m[1]}`) && chat[m[1]!] !== undefined) {
        r.value = clone(chat[m[1]!]!);
        n++;
      }
    }
  }
  return n;
}

/** The Lantern preset with one more prompt transform, `tidy`, whose `when` holds and whose `find` matches every message. */
export function withTidy(preset: unknown): unknown {
  const p = clone(preset) as Obj;
  (p.transforms as Obj[]).push({ id: 'tidy', name: 'Tidy (synthetic)', when: 'opt.mood_tracker', find: '^(\\S)', replace: '$1', inputs: ['assistant', 'user'], effects: ['prompt'], profile: 'portable' });
  return p;
}

// ---------------------------------------------------------------------------------------------------- variants

function redactionObject(text: string, method: 'hmac-sha256' | 'length', key: string): Obj {
  const t = wellFormed(text);
  return { $redacted: method === 'hmac-sha256' ? { length: t.length, digest: `hmac-sha256:${hmacHex(key, t)}` } : { length: t.length } };
}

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

/**
 * §3.6 "Large values": with `summarise_above: n`, the values of reads, `turn` writes and the variable values of states
 * whose RFC 8785 form (taken in the full document `full`) is longer than n UTF-8 bytes become one redaction object
 * over that form. The draft does not say what a summarised list becomes (one object, or its places kept) nor what
 * method a full trace uses; this takes one object, and the trace's own method (`hmac-sha256` under the test key for a
 * full trace, which then states `run.redaction`).
 */
export function summarise(target: Obj, full: Obj, n: number, method: 'hmac-sha256' | 'length', key: string): { values: number } {
  let values = 0;
  const run = target.run as Obj;
  run.summarise_above = n;
  if (run.redaction === undefined) run.redaction = method === 'hmac-sha256' ? { method, key_id: keyId(key) } : { method };
  const one = (fullV: unknown, set: (v: Json) => void): void => {
    if (fullV === undefined) return;
    const text = canonicalJson(fullV);
    if (Buffer.byteLength(text, 'utf8') > n) {
      set(redactionObject(text, method, key));
      values++;
    }
  };
  const state = (t: unknown, f: unknown): void => {
    if (!isObj(t) || !isObj(f) || !isObj(t.chat) || !isObj(f.chat)) return;
    const tc = t.chat as Obj;
    for (const k of Object.keys(f.chat)) one((f.chat as Obj)[k], (v) => (tc[k] = v));
  };
  const reads = (t: unknown, f: unknown): void => {
    if (!Array.isArray(t) || !Array.isArray(f)) return;
    t.forEach((r, i) => one((f[i] as Obj | undefined)?.value, (v) => ((r as Obj).value = v)));
  };
  state(run.start_state, (full.run as Obj).start_state);
  (target.turns as Obj[]).forEach((turn, i) => {
    const ft = (full.turns as Obj[])[i]!;
    const a = turn.assembly as Obj | undefined;
    const fa = ft.assembly as Obj | undefined;
    if (a && fa) {
      state(a.snapshot, fa.snapshot);
      state(a.staged, fa.staged);
      reads(a.reads, fa.reads);
      (a.writes as Obj[]).forEach((w, j) => {
        const fw = (fa.writes as Obj[])[j]!;
        if (typeof fw.target === 'string' && fw.target.startsWith('turn.')) one(fw.value, (v) => (w.value = v));
      });
    }
    const c = turn.commit as Obj | undefined;
    const fc = ft.commit as Obj | undefined;
    if (c && fc) {
      state(c.state_after, fc.state_after);
      reads(c.reads, fc.reads);
    }
  });
  return { values };
}

// ---------------------------------------------------------------------------------------------------- measuring

export type Members = Record<string, number>;

/** Bytes of each member of the (only) turn, plus derived parts. Each figure is the member's canonical value. */
export function measure(doc: Obj): { doc: number; run: number; turn: number; members: Members; counts: Record<string, number> } {
  const turn = (doc.turns as Obj[])[0]!;
  const a = (turn.assembly ?? {}) as Obj;
  const c = (turn.commit ?? {}) as Obj;
  const msgs = (a.messages ?? []) as Obj[];
  const removedIds = new Set(((a.removed ?? []) as Obj[]).filter((r) => r.kind === 'history').map((r) => r.id as string));
  const onRemoved = (x: Obj): boolean => isObj(x.on) && typeof (x.on as Obj).message === 'string' && removedIds.has((x.on as Obj).message as string);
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
  const onRemovedBytes = tr.filter(onRemoved).reduce((s, x) => s + bytes(x) + 1, 0) + reads.filter(onRemoved).reduce((s, x) => s + bytes(x) + 1, 0) + wf.filter(onRemoved).reduce((s, x) => s + bytes(x) + 1, 0);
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
    'assembly.writes+draws+picks': bytes(a.writes) + bytes(a.draws) + bytes(a.picks),
    'assembly.staged': bytes(a.staged),
    'assembly.removed': bytes(a.removed),
    'assembly.transforms+unmatched+when_false': transformsA,
    'assembly transform records/reads on removed messages': onRemovedBytes,
    'assembly.diagnostics': bytes(a.diagnostics),
    'commit.R+stored+display': bytes(c.R) + bytes(c.stored) + bytes(c.display),
    'commit.captures': bytes(c.captures),
    'commit.commit': bytes(c.commit),
    'commit.state_after': bytes(c.state_after),
    'commit.reads': bytes(c.reads),
    'commit.transforms+unmatched+when_false': bytes(c.transforms) + bytes(c.unmatched) + bytes(c.when_false),
  };
  const docBytes = bytes(doc);
  const turnBytes = bytes(turn);
  const snapChat = (a.snapshot as Obj | undefined)?.chat as Obj | undefined;
  return {
    doc: docBytes,
    run: docBytes - turnBytes,
    turn: turnBytes,
    members,
    counts: {
      messages: msgs.length,
      history_in_prompt: msgs.filter((m) => 'history' in (m.origin as Obj)).length,
      removed: removedIds.size,
      reads: reads.length,
      transform_records: tr.length,
      transform_records_on_removed: tr.filter(onRemoved).length,
      rumours: Array.isArray(snapChat?.rumours) ? (snapChat!.rumours as unknown[]).length : 0,
    },
  };
}

export type Row = {
  window: number;
  rumourEvery: number;
  turn: number;
  ms: number;
  /** Reads whose rp-core summary was replaced by the snapshot's full value (unsummariseReads). */
  restored: number;
  forms: Record<string, ReturnType<typeof measure> & { summarised?: number }>;
};

/** Runs one sampled turn and measures the six forms. */
export async function measureTurn(chat: SynthChat, preset: unknown, window: number, rumourEvery: number, turn: number, schema?: string): Promise<Row> {
  const doc = caseFor({ chat, turn, preset, window });
  const { doc: full, loaded, ms, restored } = await traceCase(doc);
  const hmac = clone(full);
  redact(hmac, loaded, TEST_KEY);
  const length = clone(hmac);
  toLengthMethod(length);
  const forms: Row['forms'] = {};
  const variants: Array<[string, Obj, 'hmac-sha256' | 'length']> = [
    ['full', full, 'hmac-sha256'],
    ['hmac', hmac, 'hmac-sha256'],
    ['length', length, 'length'],
  ];
  for (const [name, d, method] of variants) {
    forms[name] = measure(d);
    const s = clone(d);
    const { values } = summarise(s, full, 256, method, TEST_KEY);
    forms[`${name}+s256`] = { ...measure(s), summarised: values };
    if (schema) {
      for (const [n2, dd] of [[name, d], [`${name}+s256`, s]] as Array<[string, Obj]>) {
        const v = validateSchema(dd, schema);
        if (!v.valid) process.stderr.write(`schema: ${n2} t=${turn} W=${window}: ${JSON.stringify(v.errors.slice(0, 5))}\n`);
        else process.stderr.write(`schema: ${n2} t=${turn} W=${window}: valid\n`);
      }
    }
  }
  return { window, rumourEvery, turn, ms: Math.round(ms), restored, forms };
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
export function totals(rows: Row[], loreFull: number, loreBare: number): Array<Record<string, number | string>> {
  const out: Array<Record<string, number | string>> = [];
  const keys = [...new Set(rows.map((r) => `${r.window}/${r.rumourEvery}`))];
  for (const key of keys) {
    const rs = rows.filter((r) => `${r.window}/${r.rumourEvery}` === key).sort((a, b) => a.turn - b.turn);
    for (const form of Object.keys(rs[0]!.forms)) {
      const points = rs.map((r) => ({ turn: r.turn, bytes: r.forms[form]!.turn }));
      const tail = points.filter((p) => p.turn >= 100);
      const fit = linfit(tail.map((p) => p.turn), tail.map((p) => p.bytes));
      const lore = form.startsWith('full') ? loreFull : loreBare;
      const run = rs[0]!.forms[form]!.run;
      out.push({ window: rs[0]!.window, rumourEvery: rs[0]!.rumourEvery, form, fit_turns: tail.map((p) => p.turn).join(','), a: Math.round(fit.a), b: Math.round(fit.b * 10) / 10, total_277: total(points, run, 277, lore), total_500: total(points, run, 500, lore) });
    }
  }
  return out;
}

function argList(name: string, def: number[]): number[] {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1]!.split(',').map(Number) : def;
}

async function main(): Promise<void> {
  const turns = argList('--turns', [10, 50, 100, 200, 277, 300, 400, 500]);
  const windows = argList('--windows', [16384, 64512]);
  const rates = argList('--rumours', [5, 1]);
  const si = process.argv.indexOf('--schema');
  const schema = si >= 0 ? process.argv[si + 1] : undefined;
  const lantern = JSON.parse(readFileSync(resolve(import.meta.dir, '../../test/fixtures/mors/examples/preset/lantern.json'), 'utf8')) as unknown;
  const preset = process.argv.includes('--tidy') ? withTidy(lantern) : lantern;
  const maxT = Math.max(...turns);
  const smallest = Math.min(...turns);

  if (process.argv.includes('--check-memo')) {
    const chat = synthChat({ turns: maxT, rumourEvery: rates[0] });
    for (const t of [...turns].sort((x, y) => x - y).slice(0, 2)) {
      const doc = caseFor({ chat, turn: t, preset, window: windows[0]! });
      const a = await traceCase(doc, { memo: true });
      const b = await traceCase(doc, { memo: false });
      process.stderr.write(`memo check t=${t}: ${canonicalJson(a.doc) === canonicalJson(b.doc) ? 'equal' : 'DIFFERENT'} (memo ${Math.round(a.ms)} ms, plain ${Math.round(b.ms)} ms)\n`);
    }
  }

  const rows: Row[] = [];
  for (const rate of rates) {
    const chat = synthChat({ turns: maxT, rumourEvery: rate });
    for (const w of windows) {
      for (const t of turns) {
        const row = await measureTurn(chat, preset, w, rate, t, schema && t === smallest && rate === rates[0] ? schema : undefined);
        rows.push(row);
        process.stderr.write(`W=${w} rumours 1/${rate} t=${t} (restored ${row.restored}): full ${row.forms.full!.turn} B, hmac ${row.forms.hmac!.turn} B, length ${row.forms.length!.turn} B, ${row.ms} ms\n`);
      }
    }
  }
  const out: { rows: Row[]; totals?: ReturnType<typeof totals> } = { rows };
  if (process.argv.includes('--totals')) {
    out.totals = totals(rows, argNum('--lore-full', 78463), argNum('--lore-bare', 8947));
    for (const x of out.totals) process.stderr.write(`W=${x.window} rumours 1/${x.rumourEvery} ${x.form}: ${x.a} + ${x.b}·t B per turn (t = ${x.fit_turns}); totals with lore ${(Number(x.total_277) / 1e6).toFixed(1)} MB at 277, ${(Number(x.total_500) / 1e6).toFixed(1)} MB at 500\n`);
  }
  process.stdout.write(JSON.stringify(out, null, process.argv.includes('--pretty') ? 1 : 0) + '\n');
}

if (import.meta.main) await main();
