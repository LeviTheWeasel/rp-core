// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 draft of 2026-12-24 (PR #10, f9995f5); not a producer; will change or go when
// the text settles (lead's note D-323). It runs one `mors.preset.case` through rp-core's case runner
// (src/mors/preset/case.ts) with the opt-in observers (src/mors/preset/observe.ts) and maps the run to a Trace 0.3
// document: one turn with `assembly` and, when the case has a reply, `commit`. Nothing here is used by src/.
//
// Where each member comes from is recorded in the run's `extensions["rp-core.trace03"]`:
// - `engine`: members the engine produces (the CaseRun, or an observer);
// - `mapped`: members copied or renamed from the case's inputs (Annex A of the draft) or from the CaseRun's shapes;
// - `tool_derived`: members the tool computes because the engine drops them outside the five observer sites;
// - `placeholders`: values that nothing gives (D2 of the review rulings), with what the tool wrote;
// - `aligned`: with `align`, the members copied from the example instead.
//
// Spec sections cited are the draft's (Trace 0.3) unless said otherwise.

import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { canonicalJson, wellFormed } from '../../src/explain/canonical.ts';
import type { LoreEntry, MessageOrigin } from '../../src/mors/preset/assemble.ts';
import { defaultCaseHooks, readCaseFile, runCase, type CaseDocument, type CaseRun } from '../../src/mors/preset/case.ts';
import type { MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import type { LoadedPreset } from '../../src/mors/preset/load.ts';
import { parseSeed } from '../../src/mors/preset/logic/index.ts';
import type { LaidDetail, PresetObserver, TransformObservation } from '../../src/mors/preset/observe.ts';
import { activeSwipeIndex, caseStartState, initialSnapshot, type CaptureTrace } from '../../src/mors/preset/state.ts';
import type { Placement, PlacementSwitch } from '../../src/mors/preset/types.ts';

// ---------------------------------------------------------------------------------------------------- types

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Obj = { [k: string]: Json };
export type Ref = { binding: string; entry: string };

/** What the observers collected during one case run. */
export type Observed = {
  transforms: TransformObservation[];
  captureWhen: Array<{ capture: string; index: number; reads: Array<{ pos: Obj; path: string; value: unknown }>; value: boolean }>;
  heldPicks: Array<{ block: string; key: string; value: Json; pos: Obj; readIndex: number }>;
  loreTargets: Array<{ index: number; entry: LoreEntry; slot: string }>;
  layout: ReadonlyArray<LaidDetail | undefined>;
};

export type Provenance = {
  engine: string[];
  mapped: string[];
  tool_derived: Record<string, string>;
  placeholders: Record<string, string>;
  aligned?: string[];
  notes: string[];
};

export type MapResult = { doc: Obj; run: CaseRun; caseDoc: CaseDocument; loaded?: LoadedPreset; observed: Observed; provenance: Provenance; presetValue?: unknown };

export type MapOptions = {
  /** The example to copy the inputs the case lacks from (D2: reply.message_id, run.seed, run.mode, run.cost, the run.settings members the case lacks, message_count). */
  align?: Obj;
  /** The HMAC key: write the `includes_text: false` form (§3.7) with `hmac-sha256` digests. */
  redactKey?: string;
};

const EXT = 'rp-core.trace03';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const sha256 = (v: unknown): string => `sha256:${createHash('sha256').update(canonicalJson(v), 'utf8').digest('hex')}`;

// ---------------------------------------------------------------------------------------------------- running

/** Runs a case file with the observers. */
export async function runObserved(file: string): Promise<{ caseDoc: CaseDocument; run: CaseRun; observed: Observed; presetValue?: unknown }> {
  const r = readCaseFile(file);
  if (!r.doc) throw new Error(`not a usable case: ${JSON.stringify(r.errors)}`);
  return runObservedDoc(r.doc, dirname(file));
}

/** Runs a case document (already read and valid) with the observers; `baseDir` resolves a preset path. */
export async function runObservedDoc(doc: CaseDocument, baseDir: string): Promise<{ caseDoc: CaseDocument; run: CaseRun; observed: Observed; presetValue?: unknown }> {
  const r = { doc };
  const observed: Observed = { transforms: [], captureWhen: [], heldPicks: [], loreTargets: [], layout: [] };
  const observe: PresetObserver = {
    transform: (o) => observed.transforms.push(o),
    captureWhen: (c) => observed.captureWhen.push({ ...c, reads: c.reads.map((x) => ({ pos: x.pos as unknown as Obj, path: x.path, value: x.value })) }),
    heldPick: (h) => observed.heldPicks.push({ ...h, pos: h.pos as unknown as Obj, value: h.value as Json }),
    loreTargets: (list) => (observed.loreTargets = list.map((t) => ({ ...t }))),
    layout: (d) => (observed.layout = d),
  };
  const run = await runCase(r.doc, { baseDir, hooks: { ...defaultCaseHooks(), observe } });
  let presetValue: unknown;
  if ('path' in r.doc.preset) {
    try {
      presetValue = JSON.parse(readFileSync(resolve(baseDir, r.doc.preset.path), 'utf8'));
    } catch {
      presetValue = undefined;
    }
  } else presetValue = r.doc.preset.inline;
  return { caseDoc: r.doc, run, observed, ...(presetValue !== undefined ? { presetValue } : {}) };
}

// ---------------------------------------------------------------------------------------------------- pieces

function ref(entry: LoreEntry | undefined, fallback: string): Ref {
  const b = (entry as { binding?: unknown } | undefined)?.binding;
  return { binding: typeof b === 'string' && b !== '' ? b : 'input', entry: entry?.id ?? fallback };
}

function diag(d: MorsDiagnostic): Obj {
  const o: Obj = { code: d.code, severity: d.level ?? 'warning' };
  if (d.message !== undefined) o.message = d.message;
  if (d.id !== undefined) o.id = d.id;
  if (d.path !== undefined) o.path = d.path;
  if (d.pos !== undefined) o.pos = d.pos as unknown as Obj;
  if (d.data !== undefined) o.data = clone(d.data) as Obj;
  return o;
}

/** The engine's placement resolution (assemble.ts resolvePlacement, §5.4), repeated for ran blocks that laid out no message. */
function resolvePlacement(loaded: LoadedPreset, i: number, options: Record<string, unknown>): Placement {
  const p = loaded.preset.blocks[i]!.placement as Placement | PlacementSwitch | undefined;
  if (p === undefined) return { position: 'sequence' };
  if ('by' in p) {
    const d = loaded.options.find((o) => o.id === p.by);
    const single = d !== undefined && d.option.type === 'choice' && (d.option.max ?? Math.max(1, d.option.min ?? 1)) === 1;
    const v = options[p.by];
    if (!loaded.invalid.switches.has(i) && single && typeof v === 'string' && Object.hasOwn(p.cases, v)) return p.cases[v]!;
    return p.default ?? { position: 'sequence' };
  }
  return p;
}

function placementOut(p: Placement): Obj {
  return p.position === 'depth' ? { position: 'depth', depth: p.depth ?? 0, order: p.order ?? 100 } : { position: 'sequence' };
}

const SUMMARY = (v: unknown): boolean => isObj(v) && v.truncated === true && typeof v.type === 'string' && typeof v.length === 'number';

/** Merges identical reads (same item, unit, target, path or pick, value and pos) into the first, with `count` (§2.5). */
export function mergeReads(list: Obj[]): Obj[] {
  const out: Obj[] = [];
  const at = new Map<string, Obj>();
  for (const r of list) {
    const { count: _c, ...key } = r;
    const k = canonicalJson(key);
    const first = at.get(k);
    if (first) first.count = ((first.count as number | undefined) ?? 1) + 1;
    else {
      at.set(k, r);
      out.push(r);
    }
  }
  return out;
}

/** The transform part of one stage (§2.5 "Transform records"): records, reads, when_false, unmatched. */
function transformPart(obs: TransformObservation[], targetOf: (o: TransformObservation) => Obj, order: (o: TransformObservation) => number, effects: string[]): { records: Obj[]; reads: Obj[]; when_false: Obj[]; unmatched: string[] } {
  const byEffect = effects.map((e) => obs.filter((o) => o.effect === e).sort((a, b) => order(a) - order(b) || a.index - b.index));
  const records: Obj[] = [];
  const reads: Obj[] = [];
  const when_false: Obj[] = [];
  const seen = new Map<number, string>();
  const hasOutcome = new Set<number>();
  for (const list of byEffect) {
    const wf = new Map<number, Obj[]>();
    for (const o of list) {
      seen.set(o.index, o.transform);
      const on = targetOf(o);
      for (const unit of ['when', 'find', 'replace'] as const) {
        for (const r of o.reads[unit]) reads.push({ transform: o.transform, effect: o.effect, on, unit, path: r.path, value: clone(r.value) as Json, pos: r.pos as unknown as Obj });
      }
      if (o.outcome === 'when_false') {
        const l = wf.get(o.index) ?? [];
        if (!l.some((t) => canonicalJson(t) === canonicalJson(on))) l.push(on);
        wf.set(o.index, l);
        hasOutcome.add(o.index);
        continue;
      }
      if (o.outcome === 'no_match') continue;
      hasOutcome.add(o.index);
      const rec: Obj = { transform: o.transform, effect: o.effect, input: o.input, on };
      if (o.outcome === 'matched') {
        rec.result = 'matched';
        rec.matches = o.matches ?? 0;
      } else {
        rec.result = 'skipped';
        rec.reason = o.outcome;
      }
      records.push(rec);
    }
    for (const [i, on] of [...wf.entries()].sort((a, b) => a[0] - b[0])) when_false.push({ transform: seen.get(i)!, effect: list[0]!.effect, on });
  }
  const unmatched = [...seen.entries()].sort((a, b) => a[0] - b[0]).filter(([i]) => !hasOutcome.has(i)).map(([, id]) => id);
  return { records, reads, when_false, unmatched };
}

// ---------------------------------------------------------------------------------------------------- mapping

/** Maps an observed case run to a Trace 0.3 document. */
export function mapRun(caseDoc: CaseDocument, run: CaseRun, observed: Observed, presetValue: unknown, opts: MapOptions = {}): MapResult {
  const prov: Provenance = { engine: [], mapped: [], tool_derived: {}, placeholders: {}, notes: [] };
  const loaded = run.loaded;
  if (!run.ran || !loaded || !run.assembly) throw new Error(`the case did not run: ${JSON.stringify(run.errors)}`);
  const ext = run.assembly.extensions['rp-core'];
  const history = caseDoc.history ?? [];
  const gen = caseDoc.gen ?? { type: 'normal' as const };
  const level = caseDoc.engine?.state_level ?? 'S2';
  const hasCommit = run.commit !== undefined;

  // ---- producer
  const records = ['assembly', 'assembly.reads', 'assembly.transforms', ...(hasCommit ? ['commit', 'commit.reads', 'commit.transforms'] : [])];
  let version = '0.1.0';
  try {
    version = (JSON.parse(readFileSync(resolve(import.meta.dir, '../../package.json'), 'utf8')) as { version: string }).version;
  } catch {
    /* keep */
  }
  const producer: Obj = {
    name: 'rp-core',
    version,
    policy: 'portable',
    implements: { preset: { profiles: ['core', 'logic', 'state', 'transforms'], state: 'S2', library_only: true, transforms: 'portable' } },
    records,
  };

  // ---- diagnostics by place
  const all = run.diagnostics;
  const loadN = loaded.diagnostics.length;
  const asmD = run.assembly.diagnostics;
  const comD = run.commit?.diagnostics ?? [];
  const middle = all.slice(loadN, all.length - comD.length);
  const replayD = middle.slice(0, middle.length - asmD.length - (middle.some((d) => d.code === 'assembly.prefill_unsupported') ? 1 : 0));
  const prefillD = middle.filter((d) => d.code === 'assembly.prefill_unsupported');
  if (replayD.length > 0) prov.notes.push('state.replay diagnostics (the snapshot, Preset §8.1 step 2) are written in assembly.diagnostics.');
  if (prefillD.length > 0) prov.notes.push('assembly.prefill_unsupported (case runner) is written in assembly.diagnostics.');

  // ---- run
  const seedDec = parseSeed(caseDoc.seed)?.toString() ?? caseDoc.seed;
  const startState = caseStartState(loaded, caseDoc) ?? initialSnapshot(loaded);
  const runObj: Obj = {
    mode: hasCommit ? 'replayed' : 'preview',
    seed: seedDec,
    books: [],
    cost: { method: 'tokenizer', tokenizer: 'codepoints/4' },
    settings: {
      state_level: level,
      allow_overrides: caseDoc.engine?.allow_overrides !== false,
      transform_timeout_ms: caseDoc.engine?.transform_timeout_ms ?? 100,
      context_limit: caseDoc.budget?.limit_tokens ?? null,
    },
    includes_text: true,
    includes_titles: true,
    diagnostics: all.slice(0, loadN).map(diag),
    preset: { id: loaded.preset.id, ...(loaded.preset.preset_version !== undefined ? { preset_version: loaded.preset.preset_version } : {}), digest: sha256(presetValue) },
    inputs: {
      card: sha256(caseDoc.card),
      persona: sha256(caseDoc.persona),
      chat: sha256(history),
      lore: sha256(caseDoc.lore ?? {}),
      global: sha256(caseDoc.global ?? {}),
    },
    start_state: clone(startState) as unknown as Obj,
    replayable: true,
    narrator: 'marked',
  };
  prov.placeholders['/run/mode'] = `${String(runObj.mode)}: §3.3 has no mode for one generation from a case's given inputs`;
  prov.placeholders['/run/seed'] = 'the case seed (decimal): a case gives only the turn seed';
  if (caseDoc.budget?.tokenizer === undefined) prov.placeholders['/run/cost'] = "codepoints/4, rp-core's counter: the case has no budget, so nothing names a counter (Annex A: budget → run.cost)";
  if (caseDoc.engine?.transform_timeout_ms === undefined) prov.placeholders['/run/settings/transform_timeout_ms'] = "100, rp-core's own default (FORMAT `engine.transform_timeout_ms` absent; MORS defines no default, Preset §10.4 says only \"at least 50 ms\"); §3.4 asks for it";
  else prov.mapped.push('/run/settings/transform_timeout_ms (engine.transform_timeout_ms)');
  if (caseDoc.budget?.limit_tokens == null) prov.placeholders['/run/settings/context_limit'] = 'null: the case has no budget; §3.4 asks for it';
  else prov.mapped.push('/run/settings/context_limit (budget.limit_tokens)');
  prov.notes.push('§3.4 "run.settings MUST hold the context window and the lore budget": no member names are given and a preset case runs no lore; not written.');
  prov.mapped.push('/run/preset', '/run/inputs', '/run/start_state', '/run/settings/state_level', '/run/settings/allow_overrides', '/run/diagnostics');

  // ---- turn
  const target = ext.target;
  const targetId = target ? (history[target.index]?.id ?? null) : null;
  const index = target ? target.index : history.length;
  const turn: Obj = {
    id: caseDoc.id,
    seq: 1,
    index,
    chat_length: history.length,
    generation: gen.type,
    seed: seedDec,
    message_count: run.assembly.messages.length,
    target: targetId,
  };
  prov.notes.push("turn.message_count: rp-core's 0.2 producer writes the length of its own list (src/explain/types.ts); the draft defines the member nowhere (critic N1).");
  const model = caseDoc.model ?? {};
  turn.gen = { group: gen.group === true, speaker: gen.speaker ?? caseDoc.card.name };
  turn.clock = caseDoc.clock ? { instant: caseDoc.clock.instant, zone: caseDoc.clock.zone } : null;
  turn.model = { id: model.id ?? null, context: model.context ?? null, prefill: model.prefill === true, system_role: model.system_role !== false, reasoning: model.reasoning === true };
  turn.selections = clone((caseDoc.options ?? {}) as Obj);
  prov.mapped.push('/turns/0/seed', '/turns/0/target', '/turns/0/gen', '/turns/0/clock', '/turns/0/model', '/turns/0/selections', '/turns/0/index', '/turns/0/chat_length', '/turns/0/generation');

  // ---- assembly
  const blocks = ext.blocks.map((b, i): Obj => {
    const o: Obj = { id: b.id, ran: b.ran, reason: b.reason ?? null };
    if (!b.ran) return o;
    o.phase = b.phase;
    if (b.placement) o.placement = placementOut(b.placement);
    else {
      o.placement = placementOut(resolvePlacement(loaded, i, ext.options));
      prov.tool_derived[`/turns/0/assembly/blocks/${i}/placement`] = 'the engine resolves it (assemble.ts evaluate) but keeps it only for blocks that laid out a message';
    }
    o.messages = [...b.messages];
    return o;
  });
  let inputBinding = false;
  const loreRefOf = (entry: LoreEntry | undefined, fallback: string): Ref => {
    const r = ref(entry, fallback);
    if (r.binding === 'input') inputBinding = true;
    if (entry?.id === undefined) prov.notes.push(`a lore entry without an id is named "${fallback}"`);
    return r;
  };
  const messages = run.assembly.messages.map((m, k): Obj => {
    const o = ext.origins[k]! as MessageOrigin;
    const d = observed.layout[k];
    let origin: Obj;
    switch (o.from) {
      case 'block':
        if (d && 'examples' in d) origin = 'separator' in d ? { examples: d.examples, dialogue: d.dialogue, separator: true } : { examples: d.examples, dialogue: d.dialogue, message: d.message };
        else if (d && 'lore' in d) origin = { block: o.block, lore: d.lore.map((e, j) => loreRefOf(e, `#${j}`)) as unknown as Json[] };
        else origin = { block: o.block };
        break;
      case 'history': {
        const h = history[o.index];
        origin = { history: o.message ?? `#${o.index}` };
        if (h?.swipes !== undefined) origin.swipe = activeSwipeIndex(h);
        if (o.message === undefined) prov.notes.push(`message ${k}: a history message without an id`);
        break;
      }
      case 'card.depth_prompt':
        origin = { depth_prompt: true };
        break;
      case 'lore': {
        const e = d && 'lore' in d ? d.lore[0] : caseDoc.lore?.at_depth?.[o.index];
        origin = { lore: loreRefOf(e, `#${o.index}`) as unknown as Json };
        break;
      }
      case 'continue':
        origin = { continue: o.message ?? String(targetId) };
        break;
    }
    return { index: k, role: m.role, content: m.content, origin };
  });

  // Reads: block reads with held picks placed by readIndex, then prompt-transform reads (§2.5 order).
  const blockReads: Obj[] = [];
  const held = [...observed.heldPicks].sort((a, b) => a.readIndex - b.readIndex);
  let h = 0;
  const pushHeld = (upto: number): void => {
    while (h < held.length && held[h]!.readIndex <= upto) {
      const x = held[h++]!;
      blockReads.push({ block: x.block, unit: 'content', pick: x.key, value: x.value, pos: x.pos });
    }
  };
  ext.reads.forEach((r, i) => {
    pushHeld(i);
    if (SUMMARY(r.value)) prov.notes.push(`assembly read ${i} (${r.path}) holds rp-core's traceValue summary, not the raw value`);
    blockReads.push({ block: r.block, unit: r.unit, path: r.path, value: clone(r.value) as Json, pos: r.pos as unknown as Obj });
  });
  pushHeld(Number.POSITIVE_INFINITY);

  // Prompt transforms: targets lore first (rp-core's lore index: the assembler's slot order, then at_depth), then
  // history in path order.
  const loreByIndex = new Map(observed.loreTargets.map((t) => [t.index, t]));
  const promptObs = observed.transforms.filter((o) => o.effect === 'prompt');
  const promptTarget = (o: TransformObservation): Obj => {
    const p = o.prompt!;
    if (p.kind === 'lore') return { lore: loreRefOf(loreByIndex.get(p.index)?.entry, `#${p.index}`) as unknown as Json };
    const hm = history.find((x) => x.id === p.id) ?? undefined;
    const on: Obj = { message: p.id ?? `#${p.index}` };
    if (hm?.swipes !== undefined) on.swipe = activeSwipeIndex(hm);
    return on;
  };
  const promptOrder = (o: TransformObservation): number => (o.prompt!.kind === 'lore' ? o.prompt!.index : 1e9 + o.prompt!.index);
  const ap = transformPart(promptObs, promptTarget, promptOrder, ['prompt']);
  if (observed.loreTargets.some((t) => t.slot.startsWith('named:'))) prov.notes.push('lore transform targets: named outlets are ordered after the append slots (rp-core LORE_SLOT_ORDER); §2.5 does not place them (A-24).');

  if (inputBinding) prov.notes.push('lore refs: a case lore entry without `binding` is named with the binding "input" (§2.9).');
  const removed = (ext.removed ?? []).map((r): Obj => (r.kind === 'history' ? { kind: 'history', id: r.id ?? '' } : { kind: 'examples', index: r.index }));
  if ((ext.removed ?? []).some((r) => r.kind === 'history' && r.id === undefined)) prov.notes.push('a removal of a history message without an id cannot be written (the schema requires id)');
  if (level === 'S0' && ext.picks.length > 0) prov.notes.push('S0: rp-core lists the picks it ignored (logic/eval.ts pickSet); §2.5 says an S0 engine stages nothing, so picks is written [].');

  const assembly: Obj = {
    options: clone(ext.options) as Obj,
    snapshot: clone(ext.snapshot) as unknown as Obj,
    blocks,
    messages,
    reads: mergeReads([...blockReads, ...ap.reads]),
    writes: ext.writes.map((w) => ({ block: w.block, target: w.target, value: clone(w.value) as Json, staged: w.staged, pos: w.pos as unknown as Obj })),
    draws: ext.draws.map((d) => ({ index: d.index, fn: d.fn, block: d.block, u: d.u, result: clone(d.result) as Json, pos: d.pos as unknown as Obj })),
    picks: level === 'S0' ? [] : ext.picks.map((p) => ({ block: p.block, key: p.key, value: clone(p.value) as Json, pos: p.pos as unknown as Obj })),
    staged: clone(ext.staged) as unknown as Obj,
    removed,
    transforms: ap.records,
    unmatched: ap.unmatched,
    when_false: ap.when_false,
    diagnostics: [...replayD, ...asmD, ...prefillD].map(diag),
  };
  turn.assembly = assembly;
  prov.engine.push(
    '/turns/0/assembly/options',
    '/turns/0/assembly/snapshot',
    '/turns/0/assembly/blocks (id, ran, reason, phase, placement of blocks with messages, messages)',
    '/turns/0/assembly/messages (role, content, origin kind; {block, lore} and {examples…} via the layout observer)',
    '/turns/0/assembly/reads (block reads; held picks via the heldPick observer; transform reads via the transform observer)',
    '/turns/0/assembly/writes',
    '/turns/0/assembly/draws',
    '/turns/0/assembly/picks',
    '/turns/0/assembly/staged',
    '/turns/0/assembly/removed',
    '/turns/0/assembly/transforms, unmatched, when_false (transform observer)',
    '/turns/0/assembly/diagnostics',
  );
  prov.mapped.push('/turns/0/assembly/reads/*/count (post-pass merge, §2.5)', '/turns/0/assembly/messages/*/origin lore refs: binding "input" when the case entry has none (§2.9)');

  // ---- commit
  if (run.commit) {
    const c = run.commit;
    const reply = caseDoc.reply!;
    const lastMsg = run.assembly.messages[run.assembly.messages.length - 1];
    const R = reply.status === 'failed' ? null : reply.includes_prefill === true && lastMsg?.role === 'assistant' && reply.text.startsWith(lastMsg.content) ? reply.text.slice(lastMsg.content.length) : reply.text;
    const kept = c.status === 'discarded' && c.discarded === 'stopped' && c.stored !== undefined;
    const status = c.status === 'committed' ? 'committed' : kept ? 'kept_stopped' : 'discarded';
    const commitObj = (c.commit ?? null) as Obj | null;
    const failed = commitObj !== null && commitObj.captures === null;
    const captures = status === 'committed'
      ? ((c.captures ?? []) as CaptureTrace[]).map((t): Obj => ({ id: t.id, ran: t.ran, no_match: t.matches.length === 0, matches: [...t.matches], ranges: t.ranges.map((r) => [r[0], r[1]]), ops: failed ? [] : (clone(t.ops) as unknown as Json[]) }))
      : [];
    if (failed && ((c.captures ?? []) as CaptureTrace[]).some((t) => t.ops.length > 0)) prov.notes.push('captures: step 3 failed; rp-core keeps the ops resolved up to the failing one per capture (state.ts runCaptures), §2.6 says []; written [].');
    if (((c.captures ?? []) as CaptureTrace[]).some((t) => t.matches.length === 0 && t.no_match !== true)) prov.notes.push('captures: a capture with no matches and no no_match (matching failed before it): written no_match true (§2.6).');
    const cobs = observed.transforms.filter((o) => o.effect === 'stored' || o.effect === 'display');
    const cp = transformPart(cobs, () => ({ reply: true }), () => 0, ['stored', 'display']);
    const captureReads: Obj[] = [];
    for (const w of [...observed.captureWhen].sort((a, b) => a.index - b.index)) {
      for (const r of w.reads) captureReads.push({ capture: w.capture, unit: 'when', path: r.path, value: clone(r.value) as Json, pos: r.pos });
    }
    const stage: Obj = {
      status,
      ...(status === 'discarded' ? { reason: (c.discarded as string | undefined) ?? 'failed' } : {}),
      R,
      captures,
      stripped: ((c.stripped as Array<[number, number]> | undefined) ?? []).map((r) => [r[0], r[1]]),
      commit: clone(commitObj),
      state_after: clone((c.state_after ?? null) as Obj),
      stored: c.stored ?? null,
      display: c.display ?? null,
      reads: mergeReads([...captureReads, ...cp.reads]),
      transforms: cp.records,
      unmatched: cp.unmatched,
      when_false: cp.when_false,
      diagnostics: comD.map(diag),
    };
    turn.reply = status === 'discarded' ? null : { message_id: gen.type === 'continue' && targetId !== null ? targetId : 'new-reply' };
    if (status !== 'discarded' && gen.type !== 'continue') prov.placeholders['/turns/0/reply/message_id'] = '"new-reply": the case names no id for the new message (FORMAT has no member for it)';
    turn.commit = stage;
    prov.engine.push('/turns/0/commit (status, captures, stripped, commit, state_after, stored, display, transforms; capture when reads via the captureWhen observer)');
    prov.mapped.push('/turns/0/commit/R (reply.text, prefill removed when includes_prefill: Annex A)', '/turns/0/commit/status (kept_stopped from a stopped reply the runner keeps)', '/turns/0/reply');
  }

  // ---- document
  const doc: Obj = {
    $schema: 'https://mors-rp.org/schemas/trace/0.3/schema.json',
    format: 'mors.trace',
    version: '0.3',
    producer,
    run: runObj,
    turns: [turn],
  };

  if (opts.align) alignInputs(doc, opts.align, prov);
  if (opts.redactKey !== undefined) redact(doc, loaded, opts.redactKey);
  const extObj: Obj = {
    engine: prov.engine,
    mapped: prov.mapped,
    tool_derived: prov.tool_derived,
    placeholders: prov.placeholders,
    notes: prov.notes,
    note: 'Experiment against the MORS Trace 0.3 draft of 2026-12-24 (PR #10, f9995f5); not a producer.',
  };
  if (prov.aligned) extObj.aligned = prov.aligned;
  doc.extensions = { [EXT]: extObj };
  const out: MapResult = { doc, run, caseDoc, loaded, observed, provenance: prov };
  if (presetValue !== undefined) out.presetValue = presetValue;
  return out;
}

/**
 * D2: the inputs-aligned run copies from the example exactly the inputs a case lacks: `run.mode`, `run.seed`,
 * `turn.message_count`, and, only where the strict run wrote a placeholder, `run.cost`, the `run.settings` members
 * `transform_timeout_ms` and `context_limit`, and `reply.message_id`. Settings the case gives stay as mapped; a
 * settings member the example leaves out is left out too (copying its absence).
 */
export function alignInputs(doc: Obj, example: Obj, prov: Provenance): void {
  const run = doc.run as Obj;
  const exRun = example.run as Obj;
  const turn = (doc.turns as Obj[])[0]!;
  const exTurn = ((example.turns as Obj[]) ?? [])[0] ?? {};
  const aligned: string[] = [];
  const copy = (to: Obj, from: Obj, key: string, path: string): void => {
    if (from[key] === undefined) delete to[key];
    else to[key] = clone(from[key]!);
    aligned.push(path);
    delete prov.placeholders[path];
  };
  const lacks = (path: string): boolean => prov.placeholders[path] !== undefined;
  copy(run, exRun, 'mode', '/run/mode');
  copy(run, exRun, 'seed', '/run/seed');
  if (lacks('/run/cost')) copy(run, exRun, 'cost', '/run/cost');
  const settings = (run.settings ?? {}) as Obj;
  const exSettings = (isObj(exRun.settings) ? exRun.settings : {}) as Obj;
  for (const k of ['transform_timeout_ms', 'context_limit']) if (lacks(`/run/settings/${k}`)) copy(settings, exSettings, k, `/run/settings/${k}`);
  run.settings = settings;
  copy(turn, exTurn as Obj, 'message_count', '/turns/0/message_count');
  if (isObj(turn.reply) && isObj((exTurn as Obj).reply) && lacks('/turns/0/reply/message_id')) {
    copy(turn.reply as Obj, (exTurn as Obj).reply as Obj, 'message_id', '/turns/0/reply/message_id');
  }
  prov.aligned = aligned;
}

// ---------------------------------------------------------------------------------------------------- redaction (§3.7)

export function hmacHex(key: string, text: string): string {
  return createHmac('sha256', Buffer.from(key, 'utf8')).update(text, 'utf8').digest('hex');
}

/** §3.7: `run.redaction.key_id`, the first 16 hex digits of HMAC-SHA256 of "mors.trace.key_id" under the key. */
export function keyId(key: string): string {
  return hmacHex(key, 'mors.trace.key_id').slice(0, 16);
}

/** One redaction object: length in UTF-16 code units, digest over the UTF-8 bytes (lone surrogates as U+FFFD). */
export function redactText(text: string, key: string): Obj {
  const t = wellFormed(text);
  return { $redacted: { length: t.length, digest: `hmac-sha256:${hmacHex(key, t)}` } };
}

/** A recorded value under §3.7: strings redacted, numbers/booleans/null kept, list items each, a map whole as its JCS text. */
export function redactValue(v: Json, key: string, keep: (s: string) => boolean = () => false): Json {
  if (typeof v === 'string') return keep(v) ? v : redactText(v, key);
  if (Array.isArray(v)) return v.map((x) => redactValue(x, key, keep));
  if (isObj(v)) return redactText(canonicalJson(v), key);
  return v;
}

/** Each member's value of a map of ids (state chat, pick maps, options). */
function redactMembers(m: Json | undefined, key: string, keepFor: (name: string) => (s: string) => boolean = () => () => false): void {
  if (!isObj(m)) return;
  for (const k of Object.keys(m)) m[k] = redactValue(m[k] as Json, key, keepFor(k));
}

function redactState(s: Json | undefined, key: string): void {
  if (!isObj(s)) return;
  redactMembers(s.chat as Json, key);
  redactMembers(s.picks as Json, key);
}

function redactOps(ops: Json | undefined, key: string): void {
  if (!Array.isArray(ops)) return;
  for (const op of ops) if (isObj(op) && op.value !== undefined) op.value = redactValue(op.value as Json, key);
}

/** Diagnostic data members kept under redaction (ids, codes and enums; Preset §14's normative members among them). */
const DATA_KEPT = new Set(['check', 'reason', 'limit', 'slot', 'fallback', 'capture', 'effect', 'status', 'failure', 'keyword', 'schemaPath', 'field', 'binding', 'required', 'engine', 'channel', 'match', 'op']);

function redactDiagnostics(list: Json | undefined, key: string): void {
  if (!Array.isArray(list)) return;
  for (const d of list) {
    if (!isObj(d)) continue;
    delete d.message;
    if (isObj(d.data)) for (const k of Object.keys(d.data)) if (!DATA_KEPT.has(k)) d.data[k] = redactValue(d.data[k] as Json, key);
  }
}

/**
 * Writes the shareable form of §3.7 ("What a bug report can carry"): `includes_text: false`, `includes_titles: false`,
 * `narrator: "omitted"`, `replayable: false`, HMAC digests. Ids stay, and the values of choice options stay in
 * `options`, in `selections` and in the values of reads whose path is `opt.<choice option>…`, when they are among the
 * option's declared values (a member-based reading of "the values of choice options").
 */
export function redact(doc: Obj, loaded: LoadedPreset, key: string): void {
  const choices = new Map<string, Set<string>>();
  for (const d of loaded.options) if (d.option.type === 'choice') choices.set(d.id, new Set(d.option.choices.map((c) => c.value)));
  const keepChoice = (id: string) => (s: string) => choices.get(id)?.has(s) === true;
  const run = doc.run as Obj;
  run.includes_text = false;
  run.includes_titles = false;
  run.replayable = false;
  run.narrator = 'omitted';
  run.redaction = { method: 'hmac-sha256', key_id: keyId(key) };
  redactState(run.start_state as Json, key);
  redactDiagnostics(run.diagnostics as Json, key);
  for (const turn of doc.turns as Obj[]) {
    if (isObj(turn.gen) && typeof turn.gen.speaker === 'string') turn.gen.speaker = redactText(turn.gen.speaker, key);
    redactMembers(turn.selections as Json, key, keepChoice);
    redactDiagnostics(turn.diagnostics as Json, key);
    const a = turn.assembly as Obj | undefined;
    if (a) {
      redactMembers(a.options as Json, key, keepChoice);
      redactState(a.snapshot as Json, key);
      redactState(a.staged as Json, key);
      for (const m of a.messages as Obj[]) m.content = redactText(m.content as string, key);
      for (const r of (a.reads as Obj[] | undefined) ?? []) {
        const path = typeof r.path === 'string' ? r.path : '';
        const opt = /^opt\.([^.[\]]+)/.exec(path)?.[1];
        r.value = redactValue(r.value as Json, key, opt !== undefined ? keepChoice(opt) : () => false);
      }
      for (const w of a.writes as Obj[]) w.value = redactValue(w.value as Json, key);
      for (const d of a.draws as Obj[]) d.result = redactValue(d.result as Json, key);
      for (const p of a.picks as Obj[]) p.value = redactValue(p.value as Json, key);
      redactDiagnostics(a.diagnostics as Json, key);
    }
    const c = turn.commit as Obj | undefined;
    if (c) {
      for (const k of ['R', 'stored', 'display'] as const) if (typeof c[k] === 'string') c[k] = redactText(c[k] as string, key);
      for (const cap of c.captures as Obj[]) {
        cap.matches = (cap.matches as string[]).map((s) => redactText(s, key));
        redactOps(cap.ops as Json, key);
      }
      if (isObj(c.commit)) {
        redactOps(c.commit.template as Json, key);
        redactOps(c.commit.captures as Json, key);
        redactMembers(c.commit.picks as Json, key);
        if (isObj(c.commit.capture_error) && typeof c.commit.capture_error.message === 'string') c.commit.capture_error.message = redactText(c.commit.capture_error.message, key);
      }
      redactState(c.state_after as Json, key);
      for (const r of (c.reads as Obj[] | undefined) ?? []) {
        const opt = /^opt\.([^.[\]]+)/.exec(typeof r.path === 'string' ? r.path : '')?.[1];
        r.value = redactValue(r.value as Json, key, opt !== undefined ? keepChoice(opt) : () => false);
      }
      redactDiagnostics(c.diagnostics as Json, key);
    }
  }
}

/** Runs and maps one case file. */
export async function traceCaseFile(file: string, opts: MapOptions = {}): Promise<MapResult> {
  const { caseDoc, run, observed, presetValue } = await runObserved(file);
  return mapRun(caseDoc, run, observed, presetValue, opts);
}
