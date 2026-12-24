// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323). It runs one `mors.preset.case` through rp-core's case runner
// (src/mors/preset/case.ts) with the opt-in observers (src/mors/preset/observe.ts) and maps the run to a Trace 0.3
// document: one turn with `assembly` and, when the case has a reply, `commit`. Nothing here is used by src/.
//
// Where each member comes from is recorded in the run's `extensions["rp-core.trace03"]`:
// - `engine`: members the engine produces (the CaseRun, or an observer);
// - `mapped`: members copied or renamed from the case's inputs (Annex A of the draft) or from the CaseRun's shapes;
// - `tool_derived`: members the tool computes because the engine drops them outside the five observer sites;
// - `placeholders`: values that nothing gives, with what the tool wrote;
// - `readings`: where the text does not decide and the tool picked a reading, each with the review's working id;
// - `notes`: engine remainders and other remarks.
//
// Spec sections cited are the draft's (Trace 0.3) unless said otherwise.

import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { canonicalJson, scrubStrings, wellFormed } from '../../src/explain/canonical.ts';
import type { LoreEntry, MessageOrigin, PromptTransformTarget } from '../../src/mors/preset/assemble.ts';
import { defaultCaseHooks, readCaseFile, runCase, type CaseDocument, type CaseRun } from '../../src/mors/preset/case.ts';
import { NORMATIVE_DATA, type MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import type { LoadedPreset } from '../../src/mors/preset/load.ts';
import { parseSeed } from '../../src/mors/preset/logic/index.ts';
import { compareCodePoints } from '../../src/mors/preset/logic/values.ts';
import type { LaidDetail, PresetObserver, TransformObservation } from '../../src/mors/preset/observe.ts';
import { activeSwipeIndex, caseStartState, continueSnapshot, initialSnapshot, replayCaseHistory, type CaptureTrace } from '../../src/mors/preset/state.ts';
import { AUTHOR_NOTE_SLOTS, LORE_ANCHORS, LORE_APPEND_SLOTS, loreFallbackSlot, type Placement, type PlacementSwitch } from '../../src/mors/preset/types.ts';

// ---------------------------------------------------------------------------------------------------- types

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Obj = { [k: string]: Json };
export type Ref = { binding: string; entry: string };
/** A redaction key: a string is taken as its UTF-8 bytes (the published test key is ASCII), or raw bytes. */
export type Key = string | Uint8Array;

/** What the observers collected during one case run. */
export type Observed = {
  transforms: TransformObservation[];
  captureWhen: Array<{ capture: string; index: number; reads: Array<{ pos: Obj; path: string; value: unknown }>; value: boolean }>;
  heldPicks: Array<{ block: string; key: string; value: Json; pos: Obj; readIndex: number }>;
  loreTargets: Array<{ index: number; entry: LoreEntry; slot: string }>;
  layout: ReadonlyArray<LaidDetail | undefined>;
};

/** A reading the tool takes where the text does not decide: `ref` is the review's working id (N-n). */
export type Reading = { ref: string; at: string; reading: string };

export type Provenance = {
  engine: string[];
  mapped: string[];
  tool_derived: Record<string, string>;
  placeholders: Record<string, string>;
  readings: Reading[];
  notes: string[];
  /** Notes that quote read paths: dropped under redaction (§3.7: no texts in `extensions`; computed keys are texts). */
  pathNotes: string[];
};

export type MapResult = { doc: Obj; run: CaseRun; caseDoc: CaseDocument; loaded?: LoadedPreset; observed: Observed; provenance: Provenance; presetValue?: unknown };

export type MapOptions = {
  /**
   * Accepted for the brief's "inputs-aligned" run and ignored: every input the example holds is mapped from the case
   * under Annex A of aba2f60, so the aligned run equals the strict run by construction (see `alignmentReport`).
   */
  align?: Obj;
  /** The HMAC key: write the shareable form of §3.7 ("What a bug report can carry") with `hmac-sha256` digests. */
  redactKey?: Key;
  /** `run.summarise_above` (§3.6): values whose RFC 8785 form is longer than this many UTF-8 bytes become one redaction object. */
  summariseAbove?: number;
};

const EXT = 'rp-core.trace03';
export const TARGET = 'MORS Trace 0.3 revised draft (PR #10, aba2f60)';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const sha256 = (v: unknown): string => `sha256:${createHash('sha256').update(canonicalJson(scrubStrings(v)), 'utf8').digest('hex')}`;
/** A redaction object (§3.7 "a map with the single member `$redacted`"). */
export const isRedaction = (v: unknown): boolean => isObj(v) && Object.keys(v).length === 1 && isObj(v.$redacted);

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

/** A lore ref (§2.9): a case entry without `binding` is named with the binding "input"; entry ids are required (FORMAT). */
function ref(entry: LoreEntry | undefined, where: string): Ref {
  if (entry?.id === undefined || entry.id === '') throw new Error(`${where}: a lore entry without an id (tests/FORMAT.md requires one; §2.9)`);
  const b = (entry as { binding?: unknown }).binding;
  return { binding: typeof b === 'string' && b !== '' ? b : 'input', entry: entry.id };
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

export const SUMMARY = (v: unknown): boolean => isObj(v) && v.truncated === true && typeof v.type === 'string' && typeof v.length === 'number';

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

/**
 * The transform part of one stage (§2.5 "Transform records"): records, reads, `when_false`, `unmatched`. Targets are
 * ordered by `cmp` (then by transform in document order); effects in the order given. `unmatched` is per transform
 * and effect: the `when` was truthy (or absent) on at least one target and no target has a record for that effect.
 * It coexists with a `when_false` item of the same transform and effect.
 */
export function transformPart(obs: TransformObservation[], targetOf: (o: TransformObservation) => Obj, cmp: (a: TransformObservation, b: TransformObservation) => number, effects: string[]): { records: Obj[]; reads: Obj[]; when_false: Obj[]; unmatched: Obj[] } {
  const records: Obj[] = [];
  const reads: Obj[] = [];
  const when_false: Obj[] = [];
  const truthy = new Map<string, { index: number; transform: string; effect: number }>();
  const recorded = new Set<string>();
  effects.forEach((effect, ei) => {
    const list = obs.filter((o) => o.effect === effect).sort((a, b) => cmp(a, b) || a.index - b.index);
    const wf = new Map<number, { transform: string; on: Obj[] }>();
    for (const o of list) {
      const on = targetOf(o);
      for (const unit of ['when', 'find', 'replace'] as const) {
        for (const r of o.reads[unit]) reads.push({ transform: o.transform, effect: o.effect, on, unit, path: r.path, value: clone(r.value) as Json, pos: r.pos as unknown as Obj });
      }
      const k = `${o.index}|${effect}`;
      if (o.outcome === 'when_false') {
        const w = wf.get(o.index) ?? { transform: o.transform, on: [] };
        if (!w.on.some((t) => canonicalJson(t) === canonicalJson(on))) w.on.push(on);
        wf.set(o.index, w);
        continue;
      }
      if (!truthy.has(k)) truthy.set(k, { index: o.index, transform: o.transform, effect: ei });
      if (o.outcome === 'no_match') continue;
      recorded.add(k);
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
    for (const [, w] of [...wf.entries()].sort((a, b) => a[0] - b[0])) when_false.push({ transform: w.transform, effect, on: w.on });
  });
  // Document order; a transform listed for two effects (commit stage) gives `stored` before `display` (reading N-38).
  const unmatched = [...truthy.entries()]
    .filter(([k]) => !recorded.has(k))
    .map(([, x]) => x)
    .sort((a, b) => a.index - b.index || a.effect - b.effect)
    .map((x): Obj => ({ transform: x.transform, effect: effects[x.effect]! }));
  return { records, reads, when_false, unmatched };
}

/** The lore slots in §2.5's record order: the `LoreAnchor` list with `named` outlets at its place, then the append slots, then `at_depth`. */
/**
 * The order of two prompt-transform targets that is not lore against lore: lore targets first, then the history and
 * the continue's partial (index history.length) by index, so the partial sorts after the history whatever order the
 * observations arrive in. Undefined when both are lore (the caller orders them by slot). Antisymmetric.
 */
export function promptKindOrder(pa: Pick<PromptTransformTarget, 'kind' | 'index'>, pb: Pick<PromptTransformTarget, 'kind' | 'index'>): number | undefined {
  const la = pa.kind === 'lore';
  const lb = pb.kind === 'lore';
  if (la && lb) return undefined;
  if (la !== lb) return la ? -1 : 1;
  return pa.index - pb.index;
}

function slotRank(slot: string): number {
  if (slot.startsWith('named:')) return LORE_ANCHORS.indexOf('named');
  const a = (LORE_ANCHORS as readonly string[]).indexOf(slot);
  if (a >= 0) return a;
  const p = (LORE_APPEND_SLOTS as readonly string[]).indexOf(slot);
  if (p >= 0) return LORE_ANCHORS.length + p;
  return LORE_ANCHORS.length + LORE_APPEND_SLOTS.length; // at_depth
}

/**
 * Splits a read path's computed string keys out (§2.5, §3.7): `chat.inv["lamp"]` → `chat.inv[?]` with keys ["lamp"].
 * Numeric keys stay. A string key is the JSON string the engine writes (src/mors/preset/logic/eval.ts).
 */
export function splitStringKeys(path: string): { path: string; keys: string[] } {
  let out = '';
  const keys: string[] = [];
  let i = 0;
  while (i < path.length) {
    if (path[i] === '[' && path[i + 1] === '"') {
      let j = i + 2;
      while (j < path.length && path[j] !== '"') j += path[j] === '\\' ? 2 : 1;
      if (path[j + 1] === ']') {
        keys.push(JSON.parse(path.slice(i + 1, j + 1)) as string);
        out += '[?]';
        i = j + 2;
        continue;
      }
    }
    out += path[i];
    i++;
  }
  return { path: out, keys };
}

// ---------------------------------------------------------------------------------------------------- mapping

/** Maps an observed case run to a Trace 0.3 document. */
export function mapRun(caseDoc: CaseDocument, run: CaseRun, observed: Observed, presetValue: unknown, opts: MapOptions = {}): MapResult {
  const prov: Provenance = { engine: [], mapped: [], tool_derived: {}, placeholders: {}, readings: [], notes: [], pathNotes: [] };
  const loaded = run.loaded;
  if (!run.ran || !loaded || !run.assembly) throw new Error(`the case did not run: ${JSON.stringify(run.errors)}`);
  const ext = run.assembly.extensions['rp-core'];
  const history = caseDoc.history ?? [];
  const gen = caseDoc.gen ?? { type: 'normal' as const };
  const level = caseDoc.engine?.state_level ?? 'S2';
  const hasCommit = run.commit !== undefined;
  const redacting = opts.redactKey !== undefined;

  // ---- producer (no `policy`: §2.1 "MAY be absent" without lore)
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
    implements: { preset: { profiles: ['core', 'logic', 'state', 'transforms'], state: level, library_only: true, transforms: 'portable' } },
    records,
  };

  // ---- diagnostics by place (§2.8: state.replay of the snapshot and assembly.prefill_unsupported in assembly.diagnostics)
  const all = run.diagnostics;
  const loadN = loaded.diagnostics.length;
  const asmD = run.assembly.diagnostics;
  const comD = run.commit?.diagnostics ?? [];
  const middle = all.slice(loadN, all.length - comD.length);
  const replayD = middle.slice(0, middle.length - asmD.length - (middle.some((d) => d.code === 'assembly.prefill_unsupported') ? 1 : 0));
  const prefillD = middle.filter((d) => d.code === 'assembly.prefill_unsupported');

  // ---- run
  const seed = parseSeed(caseDoc.seed);
  if (seed === undefined) throw new Error(`the case seed ${JSON.stringify(caseDoc.seed)} is not a 64-bit seed (§3.3)`);
  const seedDec = seed.toString();
  const startState = caseStartState(loaded, caseDoc) ?? initialSnapshot(loaded);
  const settings: Obj = {
    state_level: level,
    allow_overrides: caseDoc.engine?.allow_overrides !== false,
    context_limit: caseDoc.budget?.limit_tokens ?? null,
  };
  if (caseDoc.engine?.transform_timeout_ms !== undefined) settings.transform_timeout_ms = caseDoc.engine.transform_timeout_ms;
  // §2.2 / Annex A: each input is the digest of the case member; an absent member is digested as null (reading N-31).
  const INPUTS: Array<[string, string]> = [
    ['card', 'card'],
    ['persona', 'persona'],
    ['chat', 'history'],
    ['lore', 'lore'],
    ['global', 'global'],
    ['author_note', 'author_note'],
    ['memory', 'memory'],
    ['channels', 'channels'],
    ['group', 'group'],
  ];
  const inputs: Obj = {};
  const absent: string[] = [];
  for (const [name, member] of INPUTS) {
    const v = (caseDoc as Record<string, unknown>)[member];
    if (v === undefined) absent.push(member);
    inputs[name] = sha256(v ?? null);
  }
  prov.readings.push({
    ref: 'N-31',
    at: '/run/inputs',
    reading: `an absent case member is digested as the JSON value null (tests/FORMAT.md "Absent: null" for author_note, extended to every input name); absent in this case: ${absent.length > 0 ? absent.join(', ') : 'none'}`,
  });
  const runObj: Obj = {
    mode: 'replayed',
    seed: seedDec,
    books: [],
    cost: { method: 'tokenizer', tokenizer: caseDoc.budget?.tokenizer ?? 'codepoints/4' },
    settings,
    includes_text: true,
    includes_titles: true,
    diagnostics: all.slice(0, loadN).map(diag),
    preset: { id: loaded.preset.id, ...(loaded.preset.preset_version !== undefined ? { preset_version: loaded.preset.preset_version } : {}), digest: sha256(presetValue) },
    inputs,
    start_state: clone(startState) as unknown as Obj,
    replayable: true,
    narrator: 'marked',
  };
  if (gen.type === 'quiet' || gen.type === 'impersonate') {
    prov.readings.push({ ref: 'N-3', at: '/run/mode', reading: `"replayed" as Annex A says ("A case runner writes run.mode: \\"replayed\\""), although §3.2 says a replay holds no impersonate or quiet turns; this turn is ${gen.type}` });
  }
  prov.mapped.push(
    '/run/mode (Annex A: "replayed")',
    '/run/seed (seed, decimal: §3.3)',
    '/run/cost (budget.tokenizer, else codepoints/4: Annex A)',
    '/run/settings/context_limit (budget.limit_tokens, else null: Annex A)',
    '/run/settings/state_level, /run/settings/allow_overrides (engine: Annex A)',
    '/run/preset',
    '/run/inputs',
    '/run/start_state',
    '/run/diagnostics',
  );
  if (settings.transform_timeout_ms !== undefined) prov.mapped.push('/run/settings/transform_timeout_ms (engine.transform_timeout_ms)');

  // ---- turn
  const target = ext.target;
  const targetId = target ? (history[target.index]?.id ?? null) : null;
  if (target && targetId === null) throw new Error('the target has no id (§2.9 "Every chat message a trace names has an id")');
  const index = target ? target.index : history.length;
  const turn: Obj = {
    id: caseDoc.id,
    seq: 1,
    index,
    chat_length: index,
    generation: gen.type,
    seed: seedDec,
    target: targetId,
    requested_target: gen.target ?? null,
  };
  prov.placeholders['/turns/0/id'] = 'the case id: a label the producer chooses';
  const model = caseDoc.model ?? {};
  turn.gen = { group: gen.group === true, speaker: gen.speaker ?? caseDoc.card.name };
  turn.clock = caseDoc.clock ? { instant: caseDoc.clock.instant, zone: caseDoc.clock.zone } : null;
  turn.model = { id: model.id ?? null, context: model.context ?? null, prefill: model.prefill === true, system_role: model.system_role !== false, reasoning: model.reasoning === true };
  turn.selections = clone((caseDoc.options ?? {}) as Obj);
  prov.mapped.push(
    '/turns/0/seed',
    '/turns/0/requested_target (gen.target: Annex A)',
    '/turns/0/gen',
    '/turns/0/clock',
    '/turns/0/model',
    '/turns/0/selections',
    '/turns/0/generation',
    '/turns/0/index, /turns/0/chat_length (the target\'s position when there is a target, else the history length: §2.3, Preset §8.2)',
  );
  prov.engine.push('/turns/0/target (the engine\'s resolution, Preset §8.2)');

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
  const loreRefOf = (entry: LoreEntry | undefined, where: string): Ref => {
    const r = ref(entry, where);
    if (r.binding === 'input') inputBinding = true;
    return r;
  };
  const kept = new Set<string>();
  const messages = run.assembly.messages.map((m, k): Obj => {
    const o = ext.origins[k]! as MessageOrigin;
    const d = observed.layout[k];
    let origin: Obj;
    switch (o.from) {
      case 'block':
        if (d && 'examples' in d) origin = 'separator' in d ? { examples: d.examples, dialogue: d.dialogue, separator: true } : { examples: d.examples, dialogue: d.dialogue, message: d.message };
        else if (d && 'lore' in d) origin = { block: o.block, lore: d.lore.map((e) => loreRefOf(e, `message ${k}`)) as unknown as Json[] };
        else origin = { block: o.block };
        break;
      case 'history': {
        const h = history[o.index];
        if (o.message === undefined) throw new Error(`message ${k}: a history message without an id (§2.9)`);
        origin = { history: o.message };
        kept.add(o.message);
        if (h?.swipes !== undefined) origin.swipe = activeSwipeIndex(h);
        break;
      }
      case 'card.depth_prompt':
        origin = { depth_prompt: true };
        break;
      case 'lore': {
        const e = d && 'lore' in d ? d.lore[0] : caseDoc.lore?.at_depth?.[o.index];
        origin = { lore: loreRefOf(e, `message ${k}`) as unknown as Json };
        break;
      }
      case 'continue': {
        const id = o.message ?? targetId;
        if (id === null || id === undefined) throw new Error(`message ${k}: a continue origin without an id (§2.9)`);
        origin = { continue: id };
        kept.add(id);
        break;
      }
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
    if (SUMMARY(r.value)) {
      prov.notes.push(`assembly block read ${i} holds rp-core's traceValue summary, not the raw value (known limit)`);
      prov.pathNotes.push(`assembly block read ${i} is ${r.path}`);
    }
    blockReads.push({ block: r.block, unit: r.unit, path: r.path, value: clone(r.value) as Json, pos: r.pos as unknown as Obj });
  });
  pushHeld(Number.POSITIVE_INFINITY);

  // Prompt transforms (§2.5): only on targets in `messages` (lore entries; chat messages that are a {history} or
  // {continue} origin). Order: lore by slot (LoreAnchor list with named outlets at its place, by code point; then the
  // append slots; then at_depth; fallen-back entries under the slot they fell back to, after its own), within a slot
  // the case's order; then chat messages in path order.
  const placedAnchors = new Set<string>();
  loaded.preset.blocks.forEach((b, i) => {
    const src = b.source as { from?: string; anchor?: string } | undefined;
    if (!loaded.invalid.blocks.has(i) && src?.from === 'lore' && src.anchor !== undefined && src.anchor !== 'named') placedAnchors.add(src.anchor);
  });
  const fallbackSlot = loreFallbackSlot((s) => placedAnchors.has(s));
  const placeOf = (slot: string): { slot: string; fell: boolean } => {
    if (slot.startsWith('named:') || slot === 'at_depth' || (LORE_APPEND_SLOTS as readonly string[]).includes(slot) || (AUTHOR_NOTE_SLOTS as readonly string[]).includes(slot)) return { slot, fell: false };
    if (placedAnchors.has(slot) || fallbackSlot === null) return { slot, fell: false };
    return { slot: fallbackSlot, fell: true };
  };
  const loreByIndex = new Map(observed.loreTargets.map((t) => [t.index, { ...t, place: placeOf(t.slot) }]));
  if ([...loreByIndex.values()].some((t) => t.place.fell)) prov.tool_derived['/turns/0/assembly/transforms (lore target order)'] = 'the slot an entry fell back to (Preset §6.3), from the valid blocks that place lore anchors; the observer reports the slot the entry was given';
  const loreKey = (i: number): [number, string, number, number] => {
    const t = loreByIndex.get(i);
    if (!t) return [Number.MAX_SAFE_INTEGER, '', 0, i];
    return [slotRank(t.place.slot), t.place.slot.startsWith('named:') ? t.place.slot.slice(6) : '', t.place.fell ? 1 : 0, i];
  };
  const promptObs = observed.transforms.filter((o) => {
    if (o.effect !== 'prompt') return false;
    const p = o.prompt!;
    if (p.kind === 'lore') return true;
    if (p.id === undefined) throw new Error(`prompt transform ${o.transform}: a history target without an id (§2.9)`);
    return kept.has(p.id);
  });
  const dropped = observed.transforms.filter((o) => o.effect === 'prompt' && o.prompt!.kind !== 'lore').length - promptObs.filter((o) => o.prompt!.kind !== 'lore').length;
  if (dropped > 0) prov.notes.push(`${dropped} prompt-transform observations on chat messages the budget removed are not recorded (§2.5: no record, no read, no when_false target)`);
  const promptTarget = (o: TransformObservation): Obj => {
    const p = o.prompt!;
    if (p.kind === 'lore') return { lore: loreRefOf(loreByIndex.get(p.index)?.entry, `prompt transform ${o.transform}`) as unknown as Json };
    const hm = history.find((x) => x.id === p.id);
    const on: Obj = { message: p.id! };
    if (hm?.swipes !== undefined) on.swipe = activeSwipeIndex(hm);
    return on;
  };
  const promptCmp = (a: TransformObservation, b: TransformObservation): number => {
    const pa = a.prompt!;
    const pb = b.prompt!;
    const k = promptKindOrder(pa, pb);
    if (k !== undefined) return k;
    const ka = loreKey(pa.index);
    const kb = loreKey(pb.index);
    return ka[0] - kb[0] || compareCodePoints(ka[1], kb[1]) || ka[2] - kb[2] || ka[3] - kb[3];
  };
  const ap = transformPart(promptObs, promptTarget, promptCmp, ['prompt']);
  // A continue's partial text is a prompt-transform target of the engine since rp-core rev7 (Preset rev 8 §8.2, P6-20):
  // its records name the target message (kept above through the `continue` origin) and sort after the history.
  if (inputBinding) prov.mapped.push('lore refs: binding "input" for a case lore entry without one (§2.9)');

  // Removals (§2.5): the engine writes the history messages as one range item at the place of the first, and examples
  // items by their index (since rp-core rev7, FORMAT at MORS c7b9747); copied as they are.
  const removed: Obj[] = ext.removed.map((r): Obj => {
    if (r.kind === 'examples') return { kind: 'examples', index: r.index };
    if (r.from === undefined || r.to === undefined) throw new Error('a removed history range without ids (§2.9)');
    return { kind: 'history', from: r.from, to: r.to, count: r.count };
  });
  if (removed.length > 0) prov.mapped.push('/turns/0/assembly/removed (the engine\'s removals as they are: the history as one {kind, from, to, count}, examples by index)');
  if (level === 'S0' && ext.picks.length > 0) prov.notes.push('S0: rp-core lists the picks it ignored (logic/eval.ts pickSet); §2.5 says an S0 engine stages nothing, so picks is written [].');

  const assemblyReads = mergeReads(scrubStrings([...blockReads, ...ap.reads]));
  const summaryMerged = assemblyReads.filter((r) => r.count !== undefined && SUMMARY(r.value)).length;
  if (summaryMerged > 0) prov.notes.push(`${summaryMerged} merged assembly reads hold rp-core's summary: reads of different raw values may have merged (§2.5 "the same value before summarising"; known limit)`);
  const assembly: Obj = {
    options: clone(ext.options) as Obj,
    snapshot: clone(ext.snapshot) as unknown as Obj,
    blocks,
    messages,
    reads: assemblyReads,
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
  prov.mapped.push('/turns/0/assembly/reads/*/count (post-pass merge, §2.5)');

  // ---- commit
  if (run.commit) {
    const c = run.commit;
    const reply = caseDoc.reply!;
    const lastMsg = run.assembly.messages[run.assembly.messages.length - 1];
    const text = reply.includes_prefill === true && lastMsg?.role === 'assistant' && reply.text.startsWith(lastMsg.content) ? reply.text.slice(lastMsg.content.length) : reply.text;
    // §2.6: for a failed or stopped generation, the text received before it ended; null when no text came back.
    const R = reply.status === 'failed' && text === '' ? null : text;
    if (reply.status === 'failed') prov.mapped.push(`/turns/0/commit/R (a failed reply: the text received${R === null ? ', "" read as no text, so null' : ''})`);
    const quietType = gen.type === 'quiet' || gen.type === 'impersonate' ? gen.type : undefined;
    const keptStopped = quietType === undefined && c.status === 'discarded' && c.discarded === 'stopped' && c.stored !== undefined;
    const status = quietType === undefined && c.status === 'committed' ? 'committed' : keptStopped ? 'kept_stopped' : 'discarded';
    if (quietType !== undefined && c.status === 'committed') prov.notes.push(`the engine committed a ${quietType} reply; written discarded (§1.4)`);
    const commitObj = (c.commit ?? null) as Obj | null;
    const failed = commitObj !== null && commitObj.captures === null;
    const captures = status === 'committed'
      ? ((c.captures ?? []) as CaptureTrace[]).map((t): Obj => ({ id: t.id, ran: t.ran, no_match: t.matches.length === 0, matches: [...t.matches], ranges: t.ranges.map((r) => [r[0], r[1]]), ops: failed ? [] : (clone(t.ops) as unknown as Json[]) }))
      : [];
    if (failed && ((c.captures ?? []) as CaptureTrace[]).some((t) => t.ops.length > 0)) prov.notes.push('captures: step 3 failed; rp-core keeps the ops resolved up to the failing one per capture (state.ts runCaptures), §2.6 says []; written [].');
    if (((c.captures ?? []) as CaptureTrace[]).some((t) => t.matches.length === 0 && t.no_match !== true)) prov.notes.push('captures: a capture with no matches and no no_match (matching failed before it): written no_match true (§2.6).');
    const cobs = observed.transforms.filter((o) => o.effect === 'stored' || o.effect === 'display');
    const INPUT_ORDER = ['assistant', 'reasoning'];
    const cp = transformPart(cobs, () => ({ reply: true }), (a, b) => INPUT_ORDER.indexOf(a.input as string) - INPUT_ORDER.indexOf(b.input as string), ['stored', 'display']);
    if (cp.unmatched.length > 0) prov.readings.push({ ref: 'N-38', at: '/turns/0/commit/unmatched', reading: 'document order of the transforms; a transform listed for both effects gives its stored item before its display item, as when_false does' });
    const captureReads: Obj[] = [];
    for (const w of [...observed.captureWhen].sort((a, b) => a.index - b.index)) {
      for (const r of w.reads) captureReads.push({ capture: w.capture, unit: 'when', path: r.path, value: clone(r.value) as Json, pos: r.pos });
    }
    let reasoning: Json = null;
    if (typeof reply.reasoning === 'string') {
      // §2.6: stored and display are null when nothing is stored (a discarded turn).
      const kept = status === 'discarded' ? null : reply.reasoning;
      reasoning = { R: reply.reasoning, stored: kept, display: kept };
      prov.mapped.push('/turns/0/commit/reasoning/R (reply.reasoning: Annex A)');
      prov.tool_derived['/turns/0/commit/reasoning/stored, display'] = status === 'discarded'
        ? 'null: the turn is discarded, nothing is stored (§2.6)'
        : "R unchanged: rp-core's case runner runs no transform with input reasoning (a preset that has one would change them)";
    } else prov.mapped.push('/turns/0/commit/reasoning (null: the reply has no reasoning, Annex A)');
    const stage: Obj = {
      status,
      ...(status === 'discarded' ? { reason: quietType ?? (c.discarded as string | undefined) ?? 'failed' } : {}),
      R,
      reasoning,
      captures,
      stripped: ((c.stripped as Array<[number, number]> | undefined) ?? []).map((r) => [r[0], r[1]]),
      commit: clone(commitObj),
      state_after: clone((c.state_after ?? null) as Obj),
      stored: c.stored ?? null,
      display: c.display ?? null,
      reads: mergeReads(scrubStrings([...captureReads, ...cp.reads])),
      transforms: cp.records,
      unmatched: cp.unmatched,
      when_false: cp.when_false,
      diagnostics: comD.map(diag),
    };
    // §2.3 / §2.9: a continue with a target whose stage is not discarded names the target; else the case's reply.id,
    // else "reply". (CaseReply in src has no `id` yet; FORMAT 0.1 at aba2f60 does.)
    const replyId = (reply as { id?: unknown }).id;
    const messageId = gen.type === 'continue' && targetId !== null ? targetId : typeof replyId === 'string' && replyId !== '' ? replyId : 'reply';
    turn.reply = status === 'discarded' ? null : { message_id: messageId };
    turn.commit = stage;
    prov.engine.push('/turns/0/commit (status, captures, stripped, commit, state_after, stored, display, transforms; capture when reads via the captureWhen observer)');
    prov.mapped.push(
      '/turns/0/commit/R (reply.text, prefill removed when includes_prefill: Annex A)',
      '/turns/0/commit/status, reason (Annex A; quiet and impersonate give discarded with that reason, §1.4)',
      `/turns/0/reply (${gen.type === 'continue' && targetId !== null ? 'the target: §2.3' : typeof replyId === 'string' ? 'reply.id: Annex A' : '"reply": §2.9, the case has no reply.id'})`,
    );
  }

  // ---- document
  let doc: Obj = {
    $schema: 'https://mors-rp.org/schemas/trace/0.3/schema.json',
    format: 'mors.trace',
    version: '0.3',
    producer,
    run: runObj,
    turns: [turn],
  };
  // §3.7: strings are valid Unicode (lone surrogates → U+FFFD) before any length or digest is computed.
  doc = scrubStrings(doc);
  // Summarising measures and digests the full value as recorded, before the $redacted escape (reading N-39).
  const full = opts.summariseAbove !== undefined ? clone(doc) : undefined;
  const escaped = escapeRecorded(doc, opts.redactKey);
  if (escaped > 0) {
    prov.readings.push({
      ref: 'N-39',
      at: 'recorded values',
      reading: `${escaped} recorded map(s) with the single member $redacted written as a redaction object of their RFC 8785 form, at any depth inside a value, ${redacting ? 'with an HMAC digest under the redaction key' : 'with length only (no key: the value is lost)'}; a value that is summarised, or a map redacted whole, is measured and digested on its text as recorded, not on the escaped form`,
    });
  }
  if (opts.summariseAbove !== undefined && full !== undefined) {
    const { values } = summarise(doc, full, opts.summariseAbove, redacting ? 'hmac-sha256' : 'length', opts.redactKey ?? '');
    prov.readings.push({
      ref: 'N-18',
      at: '/run/summarise_above',
      reading: `summarised (${values} value(s)): a value of a read, a turn write or a state's chat variable whose RFC 8785 form is longer than ${opts.summariseAbove} UTF-8 bytes, measured on the full value (strings in their RFC 8785 form, quotes included), before per-string redaction; pick values in states are not variables and stay`,
    });
  }
  if (opts.redactKey !== undefined) {
    redact(doc, loaded, opts.redactKey);
    prov.readings.push(
      { ref: 'N-40', at: 'reads', reading: 'a bare model or time read stays plain, like model.* and time.* (§3.7); a bare gen read holds gen.speaker, a text, so it is redacted as a value (a map, whole)' },
      { ref: 'N-41', at: 'diagnostics data', reading: 'only the normative data members of the code stay plain (Preset §14 via rp-core, and §2.8 for this spec\'s codes); every other data string is a redaction object' },
    );
  }
  if (opts.align !== undefined) prov.notes.push('--align: nothing copied; every input the example holds is mapped from the case (Annex A), so the aligned run equals the strict run by construction');
  const extObj: Obj = {
    engine: prov.engine,
    mapped: prov.mapped,
    tool_derived: prov.tool_derived,
    placeholders: prov.placeholders,
    readings: prov.readings as unknown as Json[],
    notes: redacting ? prov.notes : [...prov.notes, ...prov.pathNotes],
    note: `Experiment against the ${TARGET}; not a producer.`,
  };
  doc.extensions = { [EXT]: extObj };
  const out: MapResult = { doc, run, caseDoc, loaded, observed, provenance: prov };
  if (presetValue !== undefined) out.presetValue = presetValue;
  return out;
}

/**
 * The brief's "inputs-aligned" comparison. Under aba2f60 every input of the example is mapped from the case, so
 * nothing is copied (`aligned` is empty) and the aligned run is the strict run. This lists the §6.1 input members
 * where the strict run and the example still differ, so that "nothing to copy" is checked, not assumed.
 */
export function alignmentReport(doc: Obj, example: Obj): { aligned: string[]; note: string; input_differences: Array<{ member: string; ours: Json | null; example: Json | null }> } {
  const diffs: Array<{ member: string; ours: Json | null; example: Json | null }> = [];
  const cmp = (a: unknown, b: unknown, member: string): void => {
    if (a === undefined && b === undefined) return;
    if (a === undefined || b === undefined || canonicalJson(a) !== canonicalJson(b)) diffs.push({ member, ours: (a ?? null) as Json, example: (b ?? null) as Json });
  };
  const run = (doc.run ?? {}) as Obj;
  const exRun = (example.run ?? {}) as Obj;
  for (const k of ['preset', 'books', 'inputs', 'start_state', 'seed', 'cost']) cmp(run[k], exRun[k], `/run/${k}`);
  const s = (run.settings ?? {}) as Obj;
  const es = (exRun.settings ?? {}) as Obj;
  for (const k of ['state_level', 'allow_overrides', 'context_limit', 'window', 'budget']) cmp(s[k], es[k], `/run/settings/${k}`);
  const turns = (doc.turns ?? []) as Obj[];
  const exTurns = (example.turns ?? []) as Obj[];
  turns.forEach((t, i) => {
    const e = exTurns[i] ?? {};
    for (const k of ['index', 'chat_length', 'generation', 'greeting_index', 'message_id', 'seed', 'requested_target', 'reply', 'preset', 'gen', 'clock', 'model', 'selections']) cmp(t[k], e[k], `/turns/${i}/${k}`);
    const c = (t.commit ?? {}) as Obj;
    const ec = (e.commit ?? {}) as Obj;
    for (const k of ['status', 'reason', 'R']) cmp(c[k], ec[k], `/turns/${i}/commit/${k}`);
    cmp((c.reasoning as Obj | null | undefined)?.R, (ec.reasoning as Obj | null | undefined)?.R, `/turns/${i}/commit/reasoning/R`);
  });
  return { aligned: [], note: 'nothing to copy: every input the example holds is mapped from the case under Annex A of aba2f60, so the aligned run equals the strict run by construction', input_differences: diffs };
}

// ---------------------------------------------------------------------------------------------------- redaction (§3.7)

const keyBytes = (key: Key): Buffer => (typeof key === 'string' ? Buffer.from(key, 'utf8') : Buffer.from(key));

export function hmacHex(key: Key, text: string): string {
  return createHmac('sha256', keyBytes(key)).update(text, 'utf8').digest('hex');
}

/** §3.7: `run.redaction.key_id`, the first 16 hex digits of HMAC-SHA256 of "mors.trace.key_id" under the key. */
export function keyId(key: Key): string {
  return hmacHex(key, 'mors.trace.key_id').slice(0, 16);
}

/** The `key_id` of the published test key `mors-trace-0.3-test-key-not-secret` (§3.7: a validator warns on it). */
export const TEST_KEY_ID = '1a7d6d4517c9b9fa';

/**
 * A key kept off the command line (where shell history and `ps` would show it): `--key-file <path>` reads the file's
 * bytes (one trailing newline dropped); `--key-env <NAME>` reads the environment variable's UTF-8 bytes.
 */
export function keyOption(flag: '--key-file' | '--key-env', arg: string | undefined): Key {
  if (arg === undefined || arg === '') throw new Error(`${flag}: a ${flag === '--key-file' ? 'path' : 'variable name'}`);
  if (flag === '--key-env') {
    const v = process.env[arg];
    if (v === undefined || v === '') throw new Error(`--key-env: ${arg} is not set`);
    return v;
  }
  const b = readFileSync(arg);
  const n = b.length > 0 && b[b.length - 1] === 0x0a ? (b.length > 1 && b[b.length - 2] === 0x0d ? b.length - 2 : b.length - 1) : b.length;
  return new Uint8Array(b.subarray(0, n));
}

/** §3.7 "A key is at least 32 random bytes": a warning for a shorter key, the published test key excepted. */
export function keyWarning(key: Key): string | undefined {
  const n = typeof key === 'string' ? Buffer.byteLength(key, 'utf8') : key.length;
  if (n >= 32 || keyId(key) === TEST_KEY_ID) return undefined;
  return `the redaction key is ${n} bytes; §3.7 asks for at least 32 random bytes`;
}

/** One redaction object: length in UTF-16 code units, digest over the UTF-8 bytes (lone surrogates as U+FFFD). */
export function redactText(text: string, key: Key): Obj {
  const t = wellFormed(text);
  return { $redacted: { length: t.length, digest: `hmac-sha256:${hmacHex(key, t)}` } };
}

function redactionObject(text: string, method: 'hmac-sha256' | 'length', key: Key): Obj {
  const t = wellFormed(text);
  return { $redacted: method === 'hmac-sha256' ? { length: t.length, digest: `hmac-sha256:${hmacHex(key, t)}` } : { length: t.length } };
}

/** The redaction objects that escapeRecorded wrote, each with the recorded `$redacted` map it stands for. */
const ESCAPED = new WeakMap<object, Json>();
/** A value with every escaped map put back as recorded: the text that a whole-map redaction digests. */
const unescaped = (v: Json): Json => {
  if (isObj(v) && ESCAPED.has(v)) return ESCAPED.get(v)!;
  if (Array.isArray(v)) return v.map(unescaped);
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unescaped(x as Json)]));
  return v;
};

/**
 * A recorded value under §3.7: strings redacted, numbers/booleans/null kept, list items each, a map whole as its
 * RFC 8785 text (as recorded: an escaped `$redacted` map inside it counts as its original text). A redaction object
 * already in place (a summarised or escaped value) stays.
 */
export function redactValue(v: Json, key: Key, keep: (s: string) => boolean = () => false): Json {
  if (isRedaction(v)) return v;
  if (typeof v === 'string') return keep(v) ? v : redactText(v, key);
  if (Array.isArray(v)) return v.map((x) => redactValue(x, key, keep));
  if (isObj(v)) return redactText(canonicalJson(unescaped(v)), key);
  return v;
}

/**
 * §3.7 "A recorded value that is a map with the single member `$redacted` is always written as a redaction object of
 * its RFC 8785 form": over every recorded value (reads, writes, draws, picks, states, options, selections,
 * operations), at any depth. Returns how many were written.
 */
function escapeRecorded(doc: Obj, key: Key | undefined): number {
  let n = 0;
  const esc = (v: Json): Json => {
    if (Array.isArray(v)) return v.map(esc);
    if (isObj(v)) {
      if (isRedaction(v)) {
        n++;
        const o = redactionObject(canonicalJson(v), key !== undefined ? 'hmac-sha256' : 'length', key ?? '');
        ESCAPED.set(o, v);
        return o;
      }
      const o: Obj = {};
      for (const [k, x] of Object.entries(v)) o[k] = esc(x as Json);
      return o;
    }
    return v;
  };
  const members = (m: Json | undefined): void => {
    if (isObj(m)) for (const k of Object.keys(m)) m[k] = esc(m[k] as Json);
  };
  const state = (s: Json | undefined): void => {
    if (!isObj(s)) return;
    members(s.chat as Json);
    members(s.picks as Json);
  };
  const ops = (l: Json | undefined): void => {
    if (Array.isArray(l)) for (const op of l) if (isObj(op) && op.value !== undefined) op.value = esc(op.value as Json);
  };
  const field = (l: Json | undefined, k: string): void => {
    if (Array.isArray(l)) for (const r of l) if (isObj(r) && r[k] !== undefined) r[k] = esc(r[k] as Json);
  };
  const run = doc.run as Obj;
  state(run.start_state as Json);
  for (const t of doc.turns as Obj[]) {
    members(t.selections as Json);
    const a = t.assembly as Obj | undefined;
    if (a) {
      members(a.options as Json);
      state(a.snapshot as Json);
      state(a.staged as Json);
      field(a.reads as Json, 'value');
      field(a.writes as Json, 'value');
      field(a.draws as Json, 'result');
      field(a.picks as Json, 'value');
    }
    const c = t.commit as Obj | undefined;
    if (c) {
      for (const cap of (c.captures as Obj[] | undefined) ?? []) ops(cap.ops as Json);
      if (isObj(c.commit)) {
        ops(c.commit.template as Json);
        ops(c.commit.captures as Json);
        members(c.commit.picks as Json);
      }
      state(c.state_after as Json);
      field(c.reads as Json, 'value');
    }
  }
  return n;
}

/** Each member's value of a map of ids (state chat, pick maps, options). */
function redactMembers(m: Json | undefined, key: Key, keepFor: (name: string) => (s: string) => boolean = () => () => false): void {
  if (!isObj(m)) return;
  for (const k of Object.keys(m)) m[k] = redactValue(m[k] as Json, key, keepFor(k));
}

function redactState(s: Json | undefined, key: Key): void {
  if (!isObj(s)) return;
  redactMembers(s.chat as Json, key);
  redactMembers(s.picks as Json, key);
}

function redactOps(ops: Json | undefined, key: Key): void {
  if (!Array.isArray(ops)) return;
  for (const op of ops) if (isObj(op) && op.value !== undefined) op.value = redactValue(op.value as Json, key);
}

/** The normative `data` members of this spec's codes (§2.8); Preset §14's come from rp-core's NORMATIVE_DATA. */
const TRACE_NORMATIVE: Readonly<Record<string, readonly string[]>> = {
  'trace.inputs_changed': ['cause'],
  'accounting.book_shadowed': ['binding'],
  'import.book_setting_ignored': ['binding', 'field'],
  'trace.invalid': ['check'],
};
export const normativeData = (code: unknown): readonly string[] => {
  const c = typeof code === 'string' ? code : '';
  return NORMATIVE_DATA[c] ?? TRACE_NORMATIVE[c] ?? (c.startsWith('import.') ? ['binding'] : []);
};

/** §2.8 with `includes_text: false`: no `message`; normative `data` stays; every other data string is a text (reading N-41). */
function redactDiagnostics(list: Json | undefined, key: Key): void {
  if (!Array.isArray(list)) return;
  for (const d of list) {
    if (!isObj(d)) continue;
    delete d.message;
    const kept = normativeData(d.code);
    if (isObj(d.data)) for (const k of Object.keys(d.data)) if (!kept.includes(k)) d.data[k] = redactValue(d.data[k] as Json, key);
  }
}

/** A read under §3.7: plain input-root reads, kept choice values, `[?]` with `keys` for computed string keys. */
function redactRead(r: Obj, key: Key, keepChoice: (id: string) => (s: string) => boolean): void {
  const path = typeof r.path === 'string' ? r.path : '';
  // §3.7: gen.type, gen.group, model.* and time.* stay plain; bare model and time too (reading N-40). A bare gen read
  // holds gen.speaker, a text, so it is a value like any other (a map: redacted whole).
  const plain = /^(gen\.type|gen\.group)$|^(model|time)([.[]|$)/.test(path);
  const opt = /^opt\.([^.[\]]+)/.exec(path)?.[1];
  if (!plain) r.value = redactValue(r.value as Json, key, opt !== undefined ? keepChoice(opt) : () => false);
  if (typeof r.path === 'string') {
    const s = splitStringKeys(r.path);
    if (s.keys.length > 0) {
      r.path = s.path;
      r.keys = s.keys.map((k) => redactText(k, key));
    }
  }
}

/**
 * Writes the shareable form of §3.7 ("What a bug report can carry"): `includes_text: false`, `includes_titles: false`,
 * `includes_keys: false`, `narrator: "omitted"`, `replayable: false`, HMAC digests (`summarise_above` is the caller's
 * option, applied before this). Ids stay, and the values of choice options stay in `options`, in `selections` and in
 * the values of reads whose path is `opt.<choice option>…`, when they are among the option's declared values.
 */
export function redact(doc: Obj, loaded: LoadedPreset, key: Key): void {
  const choices = new Map<string, Set<string>>();
  for (const d of loaded.options) if (d.option.type === 'choice') choices.set(d.id, new Set(d.option.choices.map((c) => c.value)));
  const keepChoice = (id: string) => (s: string) => choices.get(id)?.has(s) === true;
  const run = doc.run as Obj;
  run.includes_text = false;
  run.includes_titles = false;
  run.includes_keys = false;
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
      for (const r of (a.reads as Obj[] | undefined) ?? []) redactRead(r, key, keepChoice);
      for (const w of a.writes as Obj[]) w.value = redactValue(w.value as Json, key);
      for (const d of a.draws as Obj[]) d.result = redactValue(d.result as Json, key);
      for (const p of a.picks as Obj[]) p.value = redactValue(p.value as Json, key);
      redactDiagnostics(a.diagnostics as Json, key);
    }
    const c = turn.commit as Obj | undefined;
    if (c) {
      for (const k of ['R', 'stored', 'display'] as const) if (typeof c[k] === 'string') c[k] = redactText(c[k] as string, key);
      if (isObj(c.reasoning)) for (const k of ['R', 'stored', 'display'] as const) if (typeof c.reasoning[k] === 'string') c.reasoning[k] = redactText(c.reasoning[k] as string, key);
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
      for (const r of (c.reads as Obj[] | undefined) ?? []) redactRead(r, key, keepChoice);
      redactDiagnostics(c.diagnostics as Json, key);
    }
  }
}

// ---------------------------------------------------------------------------------------------------- summarising (§3.6)

/**
 * §3.6 "Large values": with `summarise_above: n`, the values of reads, `turn` writes and the variable values of states
 * whose RFC 8785 form (taken in the full document `full`) is longer than n UTF-8 bytes become one redaction object
 * over that form, "whatever its type: a summarised list does not keep the places of its items". `chat` writes and
 * operations stay whole. Pick values in states are not variables and stay (reading N-18). A trace without
 * `run.redaction` gets `{method}` set from `method` (`hmac-sha256` under `key`, or `length`).
 */
export function summarise(target: Obj, full: Obj, n: number, method: 'hmac-sha256' | 'length', key: Key): { values: number } {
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

/**
 * The input files of a case, as the §7 checks "with the input files" take them (checks.ts `CheckInputs`): `state`
 * gives the §3.6 history-correct state of a turn from the case's `history` and `state`, by one rule: for a turn that
 * is not a continue with a target, `run.start_state` (the case's `state`, else the defaults) then, for each message of
 * the path before the turn, its commit and its manual commits (Preset §9.6); for a continue with a target, that state
 * for the path before the target, then the target's template part and picks, then the target's manual commits, not
 * its capture part (Preset §8.2, §9.4). Both from rp-core's replay (state.ts `replayCaseHistory`, `continueSnapshot`):
 * for rp-core's own trace a self-check, for another producer's trace of the same case a real one. `undefined` when the
 * replay fails (the check skips it); `stateOrThrow` gives the error instead.
 */
export function caseInputs(caseDoc: CaseDocument, loaded: LoadedPreset | undefined): { state: (turn: Obj, index?: number) => Json | undefined; stateOrThrow: (turn: Obj) => Json | undefined } {
  const history = caseDoc.history ?? [];
  const stateOrThrow = (turn: Obj): Json | undefined => {
    if (!loaded || typeof turn.index !== 'number') return undefined;
    const index = turn.index;
    const base = replayCaseHistory(loaded, history.slice(0, index), caseDoc).snapshot ?? initialSnapshot(loaded);
    const targeted = turn.generation === 'continue' && turn.target !== null && turn.target !== undefined;
    const s = targeted ? continueSnapshot(loaded, base, history[index]!, `/history/${index}`).snapshot : base;
    return clone(s) as unknown as Json;
  };
  return {
    state: (turn) => {
      try {
        return stateOrThrow(turn);
      } catch {
        return undefined;
      }
    },
    stateOrThrow,
  };
}

/** Runs and maps one case file. */
export async function traceCaseFile(file: string, opts: MapOptions = {}): Promise<MapResult> {
  const { caseDoc, run, observed, presetValue } = await runObserved(file);
  return mapRun(caseDoc, run, observed, presetValue, opts);
}
