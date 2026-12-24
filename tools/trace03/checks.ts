// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323). Three things a reader of a Trace 0.3 document needs, written from the draft's text
// only:
// - `validateSchema`: the draft schema, read from a path given by the caller (never vendored), with ajv's 2020 dialect
//   from rp-core's devDependencies, `strict: false` (whether it compiles with `strict: true` is reported, not worked
//   around);
// - `checks`: the §7 checks on one document (given the preset, the "with the preset" ones; given the input files as a
//   state callback, `state_drift`), with per-item skips and a separate `warnings` list (the test `key_id`, reading
//   N-46: a warning is never a finding);
// - `compare`: the §6.2 procedure on two documents, with the §6.1 classes and the §6.3 list rules.
// Each finding names the spec sentence it rests on.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { hmacHex, keyId, normativeData, TEST_KEY_ID, type Json, type Key, type Obj } from './map.ts';

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const eq = (a: unknown, b: unknown): boolean => canonicalJson(a ?? null) === canonicalJson(b ?? null);
type Redacted = { $redacted: { length: number; digest?: string } };
const isRedacted = (v: unknown): v is Redacted => isObj(v) && Object.keys(v).length === 1 && isObj(v.$redacted);

// ---------------------------------------------------------------------------------------------------- schema

export type SchemaVerdict = { valid: boolean; errors: Array<{ path: string; message: string }>; strictCompile: string };

type AjvValidate = ((d: unknown) => boolean) & { errors?: Array<{ instancePath: string; message?: string; params?: unknown }> | null };
type AjvCtor = new (o: object) => { compile(s: unknown): AjvValidate };

/** Validates with ajv 2020 (strict false, allErrors) against the schema at `schemaPath`; also says whether it compiles under strict true. */
export function validateSchema(doc: unknown, schemaPath: string): SchemaVerdict {
  const require = createRequire(resolve(import.meta.dir, '../../package.json'));
  const Ajv2020 = (require('ajv/dist/2020') as { default: AjvCtor }).default;
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as unknown;
  const validate = new Ajv2020({ strict: false, allErrors: true }).compile(schema);
  const valid = validate(doc);
  const errors = (validate.errors ?? []).map((e) => ({ path: e.instancePath, message: `${e.message ?? ''} ${JSON.stringify(e.params ?? {})}` }));
  let strictCompile = 'compiles';
  try {
    new Ajv2020({ strict: true, allErrors: true }).compile(schema);
  } catch (e) {
    strictCompile = `does not compile: ${(e as Error).message}`;
  }
  return { valid, errors, strictCompile };
}

// ---------------------------------------------------------------------------------------------------- helpers

/**
 * Equality of two values of one document: redaction objects of one key compare by digest; otherwise unknown. `summarised`
 * (the document sets `summarise_above`): two redaction objects whose lengths differ by two or more may stand for one
 * string, one per string (its text) and one summarised (its RFC 8785 form, quotes and escapes included), so they are
 * unknown, not different; §6.3's "They differ when their lengths differ" does not say which form each object takes.
 */
type Tri = 'equal' | 'differs' | 'unknown';
function triEq(a: unknown, b: unknown, summarised = false): Tri {
  const ra = isRedacted(a);
  const rb = isRedacted(b);
  if (ra && rb) {
    if (a.$redacted.length !== b.$redacted.length) return summarised && Math.abs(a.$redacted.length - b.$redacted.length) >= 2 ? 'unknown' : 'differs';
    if (a.$redacted.digest !== undefined && b.$redacted.digest !== undefined) return a.$redacted.digest === b.$redacted.digest ? 'equal' : 'differs';
    return 'unknown';
  }
  if (ra || rb) {
    const [red, plain] = ra ? [a as Redacted, b] : [b as Redacted, a];
    // A value that itself holds redaction objects (a list redacted item by item) has no text to measure.
    if (holdsRedaction(plain)) return 'unknown';
    return plainForms(plain).some((t) => t.length === red.$redacted.length) ? 'unknown' : 'differs';
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return 'differs';
    return combine(a.map((x, i) => triEq(x, b[i], summarised)));
  }
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    if (!eq(ka, kb)) return 'differs';
    return combine(ka.map((k) => triEq(a[k], b[k], summarised)));
  }
  return eq(a, b) ? 'equal' : 'differs';
}
/** Whether a value holds a redaction object at any depth. */
const holdsRedaction = (v: unknown): boolean => isRedacted(v) || (Array.isArray(v) ? v.some(holdsRedaction) : isObj(v) && Object.values(v).some(holdsRedaction));
const combine = (l: Tri[]): Tri => (l.includes('differs') ? 'differs' : l.includes('unknown') ? 'unknown' : 'equal');

/**
 * The texts a redaction object may stand for (§3.7, §3.6): a string as a text (`includes_text: false`) or in its RFC
 * 8785 form (a summarised value); any other value in its RFC 8785 form (a map inside a value, or a summarised value).
 */
function plainForms(v: unknown): string[] {
  if (typeof v === 'string') return [v, canonicalJson(v)];
  return [canonicalJson(v as Json)];
}

/**
 * The chat variable a staged write sets, and its key path, parsed by segments: `.name`, `["key"]` (a JSON string, as
 * the engine writes string keys) or `[3]`. An unparsable rest is kept as one segment.
 */
export function writeTarget(t: string): { name: string; keys: string[] } {
  const segs: string[] = [];
  const seg = /^(?:\.?([A-Za-z_][A-Za-z0-9_]*)|\[("(?:[^"\\]|\\.)*"|-?[0-9]+)\])/;
  let rest = t;
  while (rest.length > 0) {
    const m = seg.exec(rest);
    if (!m) {
      segs.push(rest);
      break;
    }
    segs.push(m[1] ?? (m[2]!.startsWith('"') ? (JSON.parse(m[2]!) as string) : m[2]!));
    rest = rest.slice(m[0].length);
  }
  return { name: segs[1] ?? '', keys: segs.slice(2) };
}

/** Sets a key path; `undefined` when a step is not a map, and `'redacted'` when it meets a redaction object. */
function setPath(v: Json | undefined, keys: string[], value: Json): Json | undefined | 'redacted' {
  if (keys.length === 0) return value;
  if (isRedacted(v)) return 'redacted';
  if (!isObj(v)) return undefined;
  const inner = setPath(v[keys[0]!], keys.slice(1), value);
  if (inner === undefined || inner === 'redacted') return inner;
  return { ...v, [keys[0]!]: inner };
}

/** JSON-pointer order of §4 (RFC 8785): member names by UTF-16 code units, list items by index. */
export function pointerOrder(a: string, b: string): number {
  const sa = a.split('/');
  const sb = b.split('/');
  for (let i = 0; i < Math.min(sa.length, sb.length); i++) {
    const x = sa[i]!;
    const y = sb[i]!;
    if (x === y) continue;
    const nx = /^[0-9]+$/.test(x);
    const ny = /^[0-9]+$/.test(y);
    if (nx && ny) return Number(x) - Number(y);
    return x < y ? -1 : 1;
  }
  return sa.length - sb.length;
}

// ---------------------------------------------------------------------------------------------------- §7 checks

export type Severity = 'error' | 'info';
export type Finding = { check: string; at: string; message: string; severity: Severity; reading?: string };
export type Skip = { check: string; why: string; at?: string };
export type CheckResult = { findings: Finding[]; skipped: Skip[]; warnings: string[] };
/**
 * §7: a document that fails the schema "gets `trace.invalid` with check `schema`" and is not checked further. One
 * finding per schema error (the first 20), at the error's path.
 */
export function schemaFailure(errors: ReadonlyArray<{ path: string; message: string }>): CheckResult {
  const list = errors.length > 0 ? errors.slice(0, 20) : [{ path: '', message: 'the document fails the schema' }];
  return {
    findings: list.map((e) => ({ check: 'schema', at: e.path, message: e.message, severity: 'error' as Severity })),
    skipped: [{ check: '*', why: 'the document fails the schema (§7: not checked further)' }],
    warnings: [],
  };
}
/**
 * The input files a validator may hold (§7 "with the input files"), given as what the checks need from them: `state`
 * returns the state §3.6 defines for a turn's history (from the chat that `run.inputs.chat` fingerprints), or
 * `undefined` when the caller cannot compute it.
 */
export type CheckInputs = { state?: (turn: Obj, index: number) => Json | undefined };
export type CheckOptions = { inputs?: CheckInputs };

const ASSEMBLY_TURN = ['seed', 'target', 'gen', 'clock', 'model', 'selections'];
const ASSEMBLY_MEMBERS = ['options', 'snapshot', 'blocks', 'messages', 'writes', 'draws', 'picks', 'staged', 'removed', 'diagnostics'];
const COMMIT_MEMBERS = ['status', 'R', 'captures', 'stripped', 'commit', 'state_after', 'stored', 'display', 'reasoning', 'diagnostics'];
const DOT_KINDS: Record<string, [string, string[]]> = {
  'assembly.reads': ['assembly', ['reads']],
  'assembly.transforms': ['assembly', ['transforms', 'unmatched', 'when_false']],
  'assembly.units': ['assembly', ['budget']],
  'commit.reads': ['commit', ['reads']],
  'commit.transforms': ['commit', ['transforms', 'unmatched', 'when_false']],
};

const ROOTS = ['opt', 'turn', 'chat', 'global', 'char', 'user', 'card', 'persona', 'gen', 'model', 'history', 'time', 'group', 'source'];
/**
 * §3.7: reads of `gen.type`, `gen.group`, `model.*` and `time.*` stay plain; bare `model` and `time` too (reading N-40).
 * A bare `gen` read holds `gen.speaker`, a text, so it is checked as a value.
 */
const PLAIN_READ = /^(gen\.type|gen\.group)$|^(model|time)([.[]|$)/;
const TARGETLESS = new Set(['normal', 'impersonate', 'quiet']);
const U64_MAX = 18446744073709551615n;

/** The §7 checks; those "with the preset" when `preset` is given, and `state_drift` when `opts.inputs.state` is. */
export function checks(doc: Obj, preset?: Obj, opts: CheckOptions = {}): CheckResult {
  const findings: Finding[] = [];
  const skipped: Skip[] = [];
  const warnings: string[] = [];
  const add = (check: string, at: string, message: string, reading?: string, severity: Severity = 'error'): void => void findings.push({ check, at, message, severity, ...(reading ? { reading } : {}) });
  const skip = (check: string, why: string, at?: string): void => void skipped.push({ check, why, ...(at !== undefined ? { at } : {}) });
  const producer = (doc.producer ?? {}) as Obj;
  const records = (producer.records as string[] | undefined) ?? ['lore'];
  const claims = (k: string): boolean => records.includes(k);
  const run = (doc.run ?? {}) as Obj;
  const settings = (run.settings ?? {}) as Obj;
  const turns = (doc.turns as Obj[] | undefined) ?? [];
  const events = doc.events as Obj[] | undefined;
  const tri = (x: unknown, y: unknown): Tri => triEq(x, y, typeof run.summarise_above === 'number');
  const level = (settings.state_level ?? ((producer.implements as Obj | undefined)?.preset as Obj | undefined)?.state) as string | undefined;

  // N-46: the SHOULD warning on the published test key is a warning, never a finding.
  if ((run.redaction as Obj | undefined)?.key_id === TEST_KEY_ID) warnings.push(`run.redaction.key_id is ${TEST_KEY_ID}, the published test key's (§3.7): for examples and tests only (reading N-46: a warning, not a §7 finding)`);

  // records (§2.1, §3.1, §3.4, §3.6)
  for (const k of records) {
    if (k.includes('.') && !k.startsWith('agents') && !claims(k.split('.')[0]!)) add('records', '/producer/records', `${k} is claimed without ${k.split('.')[0]}`);
  }
  if (claims('prompt') && claims('assembly')) add('records', '/producer/records', 'prompt and assembly are both claimed');
  if (claims('assembly')) {
    if (run.start_state === undefined) add('records', '/run/start_state', 'assembly is claimed and run.start_state is absent (§3.6)');
    for (const m of ['state_level', 'allow_overrides', 'context_limit']) if (settings[m] === undefined) add('records', `/run/settings/${m}`, `assembly is claimed and run.settings lacks ${m} (§3.4)`);
  }
  if (claims('events') && events === undefined) add('records', '/events', 'events is claimed and the document has no events');
  if (!claims('events') && events !== undefined) add('records', '/events', 'events are present and events is not claimed');
  turns.forEach((t, i) => {
    const at = `/turns/${i}`;
    const preview = (t.mode ?? run.mode) === 'preview';
    if (preview && t.commit !== undefined) add('records', `${at}/commit`, 'a turn whose mode is preview has a commit stage');
    if (isObj(t.assembly) && t.preset === undefined && run.preset === undefined) add('records', `${at}/preset`, 'a turn that records an assembly has neither turn.preset nor run.preset');
    if (isObj(t.assembly)) for (const m of ASSEMBLY_TURN) if (t[m] === undefined) add('records', `${at}/${m}`, `a turn that records an assembly lacks ${m} (§2.1, §2.3)`);
    if ((t.status ?? 'ok') !== 'ok') return;
    const part = (name: string): Obj | undefined => (isObj(t[name]) ? (t[name] as Obj) : undefined);
    // Base kinds: their parts.
    const base: Array<[string, string[], string[]]> = [
      ['lore', ['entries', 'deliveries', 'budget'], []],
      ['assembly', ['assembly'], ASSEMBLY_MEMBERS],
      ['prompt', ['prompt'], ['messages', 'diagnostics']],
      ['commit', ['commit'], COMMIT_MEMBERS],
    ];
    for (const [kind, parts, members] of base) {
      if (kind === 'commit' && preview) continue;
      if (claims(kind)) {
        for (const p of parts) if (t[p] === undefined) add('records', `${at}/${p}`, `${kind} is claimed and ${p} is absent`);
        if (kind === 'commit' && t.reply === undefined) add('records', `${at}/reply`, 'commit is claimed and turn member reply is absent');
        const p = part(parts[0]!);
        if (p && kind !== 'lore') for (const m of members) if (p[m] === undefined) add('records', `${at}/${parts[0]}/${m}`, `${kind} is claimed and ${m} is absent`);
      } else for (const p of parts) if (t[p] !== undefined) add('records', `${at}/${p}`, `${p} is present and ${kind} is not claimed`);
    }
    // Kinds with a dot: members of their part.
    for (const [kind, [parent, members]] of Object.entries(DOT_KINDS)) {
      const p = part(parent);
      if (!p) continue;
      for (const m of members) {
        if (claims(kind) && p[m] === undefined) add('records', `${at}/${parent}/${m}`, `${kind} is claimed and ${m} is absent`);
        if (!claims(kind) && p[m] !== undefined) add('records', `${at}/${parent}/${m}`, `${m} is present and ${kind} is not claimed`);
      }
    }
    const a = part('assembly');
    if (a && claims('assembly.units')) {
      ((a.messages as Obj[] | undefined) ?? []).forEach((m, k) => m.units === undefined && add('records', `${at}/assembly/messages/${k}/units`, 'assembly.units is claimed and a message has no units'));
      ((a.blocks as Obj[] | undefined) ?? []).forEach((b, k) => b.ran === true && b.units === undefined && add('records', `${at}/assembly/blocks/${k}/units`, 'assembly.units is claimed and a block that ran has no units'));
      ((a.removed as Obj[] | undefined) ?? []).forEach((r, k) => r.units === undefined && add('records', `${at}/assembly/removed/${k}/units`, 'assembly.units is claimed and a removal has no units'));
    }
  });
  (events ?? []).forEach((e, i) => {
    const at = `/events/${i}`;
    const want: Array<[string, string[], string[]]> = [
      ['commit.reads', ['reprocess', 'edit', 'send'], ['reads']],
      ['commit.transforms', ['edit', 'send'], ['transforms', 'unmatched', 'when_false']],
    ];
    for (const [kind, kinds, members] of want) {
      if (!kinds.includes(e.kind as string)) continue;
      for (const m of members) {
        if (claims(kind) && e[m] === undefined) add('records', `${at}/${m}`, `${kind} is claimed and a ${String(e.kind)} event has no ${m}`);
        if (!claims(kind) && e[m] !== undefined) add('records', `${at}/${m}`, `${m} is present on a ${String(e.kind)} event and ${kind} is not claimed`);
      }
    }
  });

  // seq (§3.2)
  const seqs: Array<{ at: string; seq: unknown }> = [...turns.map((t, i) => ({ at: `/turns/${i}`, seq: t.seq })), ...(events ?? []).map((e, i) => ({ at: `/events/${i}`, seq: e.seq }))];
  const seen = new Set<unknown>();
  for (const s of seqs) {
    if (s.seq === undefined) {
      if (events && events.length > 0) add('seq', s.at, 'a document with events has a turn or event without seq');
      continue;
    }
    if (seen.has(s.seq)) add('seq', s.at, `seq ${String(s.seq)} is shared`);
    seen.add(s.seq);
  }
  for (const [list, name] of [
    [turns, 'turns'],
    [events ?? [], 'events'],
  ] as const) {
    for (let i = 1; i < list.length; i++) {
      const p = list[i - 1]!.seq;
      const q = list[i]!.seq;
      if (typeof p === 'number' && typeof q === 'number' && q < p) add('seq', `/${name}/${i}`, `${name} are not in seq order`);
    }
  }

  // turn_inputs (§2.3, §3.3)
  const seedOk = (s: unknown): boolean => typeof s === 'string' && /^(0|[1-9][0-9]*)$/.test(s) && BigInt(s) <= U64_MAX;
  if (run.seed !== undefined && !seedOk(run.seed)) add('turn_inputs', '/run/seed', `run.seed ${JSON.stringify(run.seed)} is not a decimal without leading zeros of at most 2^64 - 1`);
  turns.forEach((t, i) => {
    const at = `/turns/${i}`;
    if (t.seed !== undefined && !seedOk(t.seed)) add('turn_inputs', `${at}/seed`, `turn.seed ${JSON.stringify(t.seed)} is not a decimal without leading zeros of at most 2^64 - 1`);
    if (t.target !== undefined && t.target !== null) {
      if (TARGETLESS.has(t.generation as string)) add('turn_inputs', `${at}/target`, `target is not null on a ${String(t.generation)} turn`);
      else if (t.generation === 'preview') skip('turn_inputs', '§2.3 does not say whether a preview turn (generation "preview") has a target (N-30); the target is not checked', `${at}/target`);
    }
    if (t.message_id !== undefined && isObj(t.reply) && t.reply.message_id !== undefined && t.message_id !== t.reply.message_id) add('turn_inputs', `${at}/message_id`, `message_id ${JSON.stringify(t.message_id)} and reply.message_id ${JSON.stringify(t.reply.message_id)} differ`);
  });

  // ref_unresolved (§2.9, §3.5): only on a trace that claims lore.
  if (claims('lore')) {
    const books = new Set(((run.books as Obj[] | undefined) ?? []).map((b) => b.binding as string));
    const filter = isObj(run.filter) && Array.isArray(run.filter.refs) ? new Set((run.filter.refs as Json[]).map((r) => canonicalJson(r))) : undefined;
    const isRef = (v: unknown): v is Obj => isObj(v) && typeof v.binding === 'string' && typeof v.entry === 'string' && Object.keys(v).length === 2;
    const walkRefs = (v: unknown, at: string, out: Array<{ at: string; ref: Obj }>): void => {
      if (Array.isArray(v)) return v.forEach((x, i) => walkRefs(x, `${at}/${i}`, out));
      if (!isObj(v)) return;
      if (isRef(v)) return void out.push({ at, ref: v });
      for (const [k, x] of Object.entries(v)) if (k !== 'extensions' && k !== 'info') walkRefs(x, `${at}/${k}`, out);
    };
    turns.forEach((t, i) => {
      const at = `/turns/${i}`;
      const all: Array<{ at: string; ref: Obj }> = [];
      walkRefs(t, at, all);
      for (const r of all) if (!books.has(r.ref.binding as string)) add('ref_unresolved', r.at, `binding "${String(r.ref.binding)}" is not in run.books`);
      if (!Array.isArray(t.entries)) return;
      const decided = new Set((t.entries as Obj[]).map((e) => canonicalJson(e.ref as Json)));
      const named: Array<{ at: string; ref: Obj }> = [];
      ((t.deliveries as Obj[] | undefined) ?? []).forEach((d, k) => walkRefs(d.entries, `${at}/deliveries/${k}/entries`, named));
      (t.entries as Obj[]).forEach((e, k) => {
        walkRefs(e.woken_by, `${at}/entries/${k}/woken_by`, named);
        if (isObj(e.group)) walkRefs(e.group.winner, `${at}/entries/${k}/group/winner`, named);
      });
      for (const p of ['assembly', 'prompt'] as const) {
        const part = t[p] as Obj | undefined;
        if (!part) continue;
        ((part.messages as Obj[] | undefined) ?? []).forEach((m, k) => isObj(m.origin) && walkRefs(m.origin.lore, `${at}/${p}/messages/${k}/origin/lore`, named));
        for (const l of ['transforms', 'when_false'] as const) ((part[l] as Obj[] | undefined) ?? []).forEach((r, k) => walkRefs(r.on, `${at}/${p}/${l}/${k}/on`, named));
      }
      for (const r of named) {
        const c = canonicalJson(r.ref as Json);
        if (decided.has(c)) continue;
        if (filter && !filter.has(c)) continue;
        add('ref_unresolved', r.at, `entry ${r.ref.binding as string}/${r.ref.entry as string} has no decision on this turn`);
      }
    });
  } else skip('ref_unresolved', 'the trace does not claim lore (§7: "On a trace that claims lore"; §2.9)');

  turns.forEach((t, i) => {
    const at = `/turns/${i}`;
    const a = t.assembly as Obj | undefined;
    const c = t.commit as Obj | undefined;
    const continueWithTarget = t.generation === 'continue' && t.target !== null && t.target !== undefined;
    for (const p of ['assembly', 'prompt'] as const) {
      const part = t[p] as Obj | undefined;
      if (!part) continue;
      ((part.messages as Obj[] | undefined) ?? []).forEach((m, k) => {
        if (m.index !== k) add('message_index', `${at}/${p}/messages/${k}`, `index ${String(m.index)} is not its position ${k}`);
      });
    }
    if (isObj(t.prompt) && t.generation === 'continue') skip('continue_mismatch', 'not applied to prompt.messages: §7 does not scope it, and a native list may end otherwise (N-5)', `${at}/prompt`);
    if (a) {
      const msgs = (a.messages as Obj[]) ?? [];
      const blocks = (a.blocks as Obj[]) ?? [];
      // origin_mismatch (in an assembly)
      const listedBy = new Map<number, string[]>();
      for (const b of blocks) {
        const ms = (b.messages as number[] | undefined) ?? [];
        for (let k = 1; k < ms.length; k++) if (ms[k]! <= ms[k - 1]!) add('origin_mismatch', `${at}/assembly/blocks`, `block ${String(b.id)}'s messages are not ascending`);
        for (const k of ms) listedBy.set(k, [...(listedBy.get(k) ?? []), b.id as string]);
      }
      const historyBlock = preset ? ((preset.blocks as Obj[]).find((b) => isObj(b.source) && b.source.from === 'history')?.id as string | undefined) : undefined;
      msgs.forEach((m, k) => {
        const o = (m.origin ?? {}) as Obj;
        const by = listedBy.get(k) ?? [];
        const none = 'depth_prompt' in o || ('lore' in o && !('block' in o)) || 'continue' in o || 'channel' in o;
        if (none) {
          if (by.length > 0) add('origin_mismatch', `${at}/assembly/messages/${k}`, `a message with origin ${Object.keys(o)[0]} is listed by ${by.join(', ')}`);
          return;
        }
        if (by.length !== 1) return add('origin_mismatch', `${at}/assembly/messages/${k}`, `listed by ${by.length} blocks`);
        if ('block' in o && o.block !== by[0]) add('origin_mismatch', `${at}/assembly/messages/${k}`, `origin block ${String(o.block)} but listed by ${by[0]}`);
        if ('examples' in o && o.examples !== by[0]) add('origin_mismatch', `${at}/assembly/messages/${k}`, `origin examples ${String(o.examples)} but listed by ${by[0]}`);
        if ('history' in o && historyBlock !== undefined && by[0] !== historyBlock) add('origin_mismatch', `${at}/assembly/messages/${k}`, `a history message listed by ${by[0]}`);
      });
      // block_order (with the preset)
      if (preset) {
        const ids = (preset.blocks as Obj[]).map((b) => b.id);
        if (!eq(ids, blocks.map((b) => b.id))) add('block_order', `${at}/assembly/blocks`, 'blocks are not every block once in document order');
      }
      // draw_index
      ((a.draws as Obj[]) ?? []).forEach((d, k) => {
        if (d.index !== k) add('draw_index', `${at}/assembly/draws/${k}`, `index ${String(d.index)} is not ${k}`);
      });
      // pick_mismatch (S1, S2)
      if (level === 'S1' || level === 'S2') {
        const limited = new Set(blocks.filter((b) => b.reason === 'limit').map((b) => b.id));
        const picks = (a.picks as Obj[]) ?? [];
        const pickDraws = ((a.draws as Obj[]) ?? []).filter((d) => d.fn === 'pick' && !limited.has(d.block));
        const same = (p: Obj, d: Obj): Tri => (p.block === d.block && eq(p.pos, d.pos) ? tri(p.value, d.result) : 'differs');
        for (const d of pickDraws) {
          const r = combineAny(picks.map((p) => same(p, d)));
          if (r === 'differs') add('pick_mismatch', `${at}/assembly/draws`, `pick draw at ${canonicalJson(d.pos)} in ${String(d.block)} has no picks record`);
          else if (r === 'unknown') skip('pick_mismatch', 'a redacted pick value or draw result without a digest', `${at}/assembly/draws`);
        }
        for (const p of picks) {
          const r = combineAny(pickDraws.map((d) => same(p, d)));
          if (r === 'differs') add('pick_mismatch', `${at}/assembly/picks`, `pick ${String(p.key)} has no pick draw`);
          else if (r === 'unknown') skip('pick_mismatch', 'a redacted pick value or draw result without a digest', `${at}/assembly/picks`);
        }
      }
      // staged_mismatch: the fold over snapshot.chat, restricted to the variables written.
      const writes = ((a.writes as Obj[]) ?? []).filter((w) => w.staged === true);
      const staged = (a.staged ?? {}) as Obj;
      const cur: Obj = { ...(((a.snapshot as Obj | undefined)?.chat ?? {}) as Obj) };
      const folded: Obj = {};
      let foldSkip: string | undefined;
      for (const w of writes) {
        const { name, keys } = writeTarget(w.target as string);
        const v = setPath(cur[name], keys, w.value as Json);
        if (v === 'redacted') {
          foldSkip = `a write into a key path of ${name}, whose value is a redaction object`;
          break;
        }
        if (v === undefined) {
          add('staged_mismatch', `${at}/assembly/writes`, `the write to ${String(w.target)} does not fold: a step of its key path is not a map`);
          foldSkip = 'unfoldable';
          break;
        }
        cur[name] = v;
        folded[name] = v;
      }
      if (foldSkip === undefined) {
        const r = tri(folded, staged.chat ?? {});
        if (r === 'differs') add('staged_mismatch', `${at}/assembly/staged/chat`, 'staged.chat is not the fold of the staged writes, in order, over snapshot.chat, restricted to the variables written');
        else if (r === 'unknown') skip('staged_mismatch', 'a redacted or summarised value whose digest the validator cannot form (§7)', `${at}/assembly/staged/chat`);
      } else if (foldSkip !== 'unfoldable') skip('staged_mismatch', foldSkip, `${at}/assembly/staged/chat`);
      const pickMap: Obj = {};
      for (const p of (a.picks as Obj[]) ?? []) pickMap[p.key as string] = p.value as Json;
      const rp = tri(pickMap, staged.picks ?? {});
      if (rp === 'differs') add('staged_mismatch', `${at}/assembly/staged/picks`, 'staged.picks is not the staged picks');
      else if (rp === 'unknown') skip('staged_mismatch', 'a redacted pick value without a digest', `${at}/assembly/staged/picks`);
      // removal_mismatch (§2.5)
      const kept = new Set<string>();
      for (const m of msgs) if (isObj(m.origin)) for (const k of ['history', 'continue'] as const) if (typeof m.origin[k] === 'string') kept.add(m.origin[k] as string);
      const historyRemovals = ((a.removed as Obj[]) ?? []).filter((r) => r.kind === 'history');
      if (historyRemovals.length > 1) add('removal_mismatch', `${at}/assembly/removed`, `the assembly has ${historyRemovals.length} history removal items`);
      const ends = new Set(historyRemovals.flatMap((r) => [r.from, r.to]).filter((x): x is string => typeof x === 'string'));
      msgs.forEach((m, k) => {
        if (isObj(m.origin) && typeof m.origin.history === 'string' && ends.has(m.origin.history)) add('removal_mismatch', `${at}/assembly/messages/${k}/origin`, `the {history} origin ${m.origin.history} is the from or to of a history removal`);
      });
      const targets: Array<{ at: string; id: string }> = [];
      ((a.transforms as Obj[] | undefined) ?? []).forEach((r, k) => isObj(r.on) && typeof r.on.message === 'string' && targets.push({ at: `${at}/assembly/transforms/${k}/on`, id: r.on.message }));
      ((a.reads as Obj[] | undefined) ?? []).forEach((r, k) => isObj(r.on) && typeof r.on.message === 'string' && targets.push({ at: `${at}/assembly/reads/${k}/on`, id: r.on.message }));
      ((a.when_false as Obj[] | undefined) ?? []).forEach((w, k) => ((w.on as Json[] | undefined) ?? []).forEach((o, j) => isObj(o) && typeof o.message === 'string' && targets.push({ at: `${at}/assembly/when_false/${k}/on/${j}`, id: o.message })));
      for (const x of targets) {
        if (ends.has(x.id)) add('removal_mismatch', x.at, `a transform target ${x.id} is the from or to of a history removal`);
        else if (!kept.has(x.id)) add('removal_mismatch', x.at, `a transform target ${x.id} is the {history} or {continue} origin of no message`);
      }
      const dialogues = new Set(msgs.filter((m) => isObj(m.origin) && 'examples' in m.origin).map((m) => (m.origin as Obj).dialogue));
      for (const r of (a.removed as Obj[]) ?? []) if (r.kind === 'examples' && dialogues.has(r.index)) add('removal_mismatch', `${at}/assembly/removed`, `removed example dialogue ${String(r.index)} is the dialogue of an {examples} origin`);
      // continue_mismatch (§2.6 Continue)
      if (t.generation === 'continue') {
        if (continueWithTarget) {
          const last = msgs[msgs.length - 1];
          if (!last || !isObj(last.origin) || last.origin.continue === undefined) add('continue_mismatch', `${at}/assembly/messages`, 'on a continue with a target, the list does not end with the {continue} origin');
          if (isObj(t.reply) && c?.status !== 'discarded' && t.reply.message_id !== t.target) add('continue_mismatch', `${at}/reply`, 'the commit stage is not discarded and reply.message_id is not target');
        } else msgs.forEach((m, k) => isObj(m.origin) && 'continue' in m.origin && add('continue_mismatch', `${at}/assembly/messages/${k}`, 'a continue without a target has a message with the {continue} origin'));
      }
      transformChecks(add, skip, `${at}/assembly`, a, ['prompt'], 'assembly', preset, msgs);
    }
    // read_root
    for (const [list, where] of [
      [a?.reads as Obj[] | undefined, 'assembly'],
      [c?.reads as Obj[] | undefined, 'commit'],
    ] as const) {
      (list ?? []).forEach((r, k) => readRoot(add, r, `${at}/${where}/reads/${k}`));
    }
    if (c) {
      const R = c.R;
      const caps = (c.captures as Obj[]) ?? [];
      captureChecks(add, skip, `${at}/commit/captures`, caps, R, !continueWithTarget);
      if (preset) {
        const ids = ((preset.captures as Obj[] | undefined) ?? []).map((x) => x.id);
        if (c.status === 'committed' && !eq(ids, caps.map((x) => x.id))) add('capture_mismatch', `${at}/commit/captures`, 'the captures are not every capture once, in document order');
      }
      // stripped_mismatch (with the preset): empty ranges left out, touching ranges joined (§2.6).
      if (preset && c.status === 'committed') {
        const commit = c.commit as Obj | null;
        const strip = new Set(((preset.captures as Obj[] | undefined) ?? []).filter((x) => x.strip !== false).map((x) => x.id));
        const want: number[][] = [];
        if (commit && commit.captures !== null) {
          const rs = caps
            .filter((x) => strip.has(x.id))
            .flatMap((x) => (x.ranges as number[][]) ?? [])
            .filter((r) => r[0]! < r[1]!)
            .sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]!);
          for (const r of rs) {
            const last = want[want.length - 1];
            if (last && r[0]! <= last[1]!) last[1] = Math.max(last[1]!, r[1]!);
            else want.push([r[0]!, r[1]!]);
          }
        }
        if (!eq(want, c.stripped)) add('stripped_mismatch', `${at}/commit/stripped`, `stripped ${canonicalJson(c.stripped as Json)} is not the merged union ${canonicalJson(want)}`);
      }
      // commit_mismatch
      if (c.status === 'committed' && isObj(c.commit) && a) {
        const commit = c.commit;
        const tmpl = ((a.writes as Obj[]) ?? []).filter((w) => w.staged === true).map((w) => ({ op: 'set', var: w.target, value: w.value }));
        const have = (commit.template as Json[] | undefined) ?? [];
        const r = continueWithTarget ? (have.length < tmpl.length ? 'differs' : tri(have.slice(have.length - tmpl.length), tmpl)) : tri(have, tmpl);
        if (r === 'differs') add('commit_mismatch', `${at}/commit/commit/template`, continueWithTarget ? 'commit.template does not end with the staged chat writes as set operations (a continue with a target: the target\'s template part followed by them, Preset §9.4)' : 'commit.template is not the staged chat writes as set operations in evaluation order');
        else if (r === 'unknown') skip('commit_mismatch', 'a redacted value without a digest', `${at}/commit/commit/template`);
        const sp = ((a.staged as Obj | undefined)?.picks ?? {}) as Obj;
        if (continueWithTarget) {
          for (const [k, v] of Object.entries(sp)) {
            const rk = tri((commit.picks as Obj | undefined)?.[k], v);
            if (rk === 'differs') add('commit_mismatch', `${at}/commit/commit/picks`, `a staged pick ${k} is not in commit.picks`);
            else if (rk === 'unknown') skip('commit_mismatch', 'a redacted pick value without a digest', `${at}/commit/commit/picks/${k}`);
          }
        } else {
          const rk = tri(commit.picks, sp);
          if (rk === 'differs') add('commit_mismatch', `${at}/commit/commit/picks`, 'commit.picks is not staged.picks');
          else if (rk === 'unknown') skip('commit_mismatch', 'a redacted pick value without a digest', `${at}/commit/commit/picks`);
        }
        if (commit.captures !== null) {
          const rc = tri(commit.captures, caps.flatMap((x) => (x.ops as Json[]) ?? []));
          if (rc === 'differs') add('commit_mismatch', `${at}/commit/commit/captures`, "commit.captures is not the captures' ops in document order");
          else if (rc === 'unknown') skip('commit_mismatch', 'a redacted operation value without a digest', `${at}/commit/commit/captures`);
        }
      }
      transformChecks(add, skip, `${at}/commit`, c, ['stored', 'display'], 'commit', preset);
      // commit_status
      if ((t.generation === 'quiet' || t.generation === 'impersonate') && !(c.status === 'discarded' && c.reason === t.generation)) add('commit_status', `${at}/commit`, `a ${String(t.generation)} turn whose commit stage is not discarded with that reason`);
      if (t.reply === null && c.status !== 'discarded') add('commit_status', `${at}/reply`, 'reply is null while the stage is not discarded');
      if (t.reply !== null && t.reply !== undefined && c.status === 'discarded') add('commit_status', `${at}/reply`, 'reply is not null while the stage is discarded');
      // replayable (§3.7: every model output in full; the reasoning text read as one, reading N-24)
      if (run.replayable === true) {
        if (c.R === undefined || isRedacted(c.R)) add('replayable', `${at}/commit/R`, 'replayable: R is absent or redacted');
        if (isObj(c.reasoning) && isRedacted(c.reasoning.R)) add('replayable', `${at}/commit/reasoning/R`, 'replayable: the reasoning text is redacted', 'N-24: §3.7 "every model output (R, …)" does not name the reasoning text; §2.6 calls it "an input like R"');
      }
    }
    // state_drift (§3.6), with the input files
    if (a && isObj(a.snapshot)) {
      const want = opts.inputs?.state?.(t, i);
      if (want === undefined) skip('state_drift', opts.inputs?.state ? 'the caller cannot compute the state for this turn' : 'needs the chat that run.inputs.chat fingerprints (§7 "with the input files")', `${at}/assembly/snapshot`);
      else {
        const r = tri(a.snapshot, want);
        const severity: Severity = level === 'S2' ? 'error' : 'info';
        if (r === 'differs') add('state_drift', `${at}/assembly/snapshot`, `the snapshot differs from the state its history defines (${severity === 'error' ? 'S2: an error' : 'below S2: info'})`, undefined, severity);
        else if (r === 'unknown') skip('state_drift', 'a redacted or summarised value whose digest the validator cannot form (§7)', `${at}/assembly/snapshot`);
      }
    }
  });
  (events ?? []).forEach((e, i) => {
    const at = `/events/${i}`;
    if (e.kind === 'reprocess') captureChecks(add, skip, `${at}/captures`, (e.captures as Obj[]) ?? [], undefined, false);
    if (e.kind === 'edit' || e.kind === 'send') transformChecks(add, skip, at, e, ['stored'], 'event', preset);
    ((e.reads as Obj[] | undefined) ?? []).forEach((r, k) => readRoot(add, r, `${at}/reads/${k}`));
  });

  redactionChecks(doc, preset, add, skip);

  if (!claims('lore')) skip('accounting, delivery_mismatch, lore_origin', 'lore is not claimed');
  else skip('accounting, delivery_mismatch, lore_origin', 'not implemented in this experiment (rp-core\'s case traces claim no lore)');
  if (!preset) skip('block_order, capture order, stripped_mismatch, transform document order, redaction of choice values', 'needs the preset');
  skip('read_root (with the preset: source outside the content of a wrapper)', 'not implemented in this experiment');
  skip('transform_mismatch (with the preset and the input files: record order across lore slots)', 'not implemented: needs the lore input; the order of chat-message targets and the continue target is checked from the trace');
  return { findings, skipped, warnings };
}

/** Any candidate equal: equal; none can be: differs; else unknown. */
const combineAny = (l: Tri[]): Tri => (l.includes('equal') ? 'equal' : l.includes('unknown') ? 'unknown' : 'differs');

function readRoot(add: (check: string, at: string, message: string, reading?: string) => void, r: Obj, p: string): void {
  if (typeof r.path !== 'string') return;
  const root = /^[A-Za-z_][A-Za-z0-9_]*/.exec(r.path)?.[0] ?? '';
  if (!ROOTS.includes(root)) return add('read_root', p, `path ${r.path} does not start at a root`);
  if ('block' in r && r.unit === 'when' && (root === 'turn' || root === 'source')) add('read_root', p, `${root} in a block when`);
  if (('capture' in r || 'transform' in r) && r.unit === 'when' && !['opt', 'chat'].includes(root)) add('read_root', p, `${root} in a capture or transform when`);
  if ('transform' in r && r.unit !== 'when' && !['opt', 'chat', 'global', 'char', 'user'].includes(root)) add('read_root', p, `${root} in transform tags`);
}

/**
 * capture_mismatch on a list of capture records; `R` bounds the ranges only on a turn that is not a continue with a
 * target (a continue's ranges run over the target's raw reply followed by R, a reprocess's over the stored text).
 */
function captureChecks(add: (check: string, at: string, message: string, reading?: string) => void, skip: (check: string, why: string, at?: string) => void, at: string, caps: Obj[], R: unknown, bound: boolean): void {
  caps.forEach((cap, k) => {
    const p = `${at}/${k}`;
    const matches = (cap.matches as unknown[]) ?? [];
    const ranges = (cap.ranges as number[][]) ?? [];
    if (cap.no_match !== (matches.length === 0)) add('capture_mismatch', p, 'no_match is not "matches is empty"');
    if (matches.length !== ranges.length) add('capture_mismatch', p, 'matches and ranges differ in length');
    const len = !bound ? undefined : typeof R === 'string' ? R.length : isRedacted(R) ? R.$redacted.length : undefined;
    for (let j = 0; j < ranges.length; j++) {
      const [s, e] = ranges[j]!;
      if (!(s! <= e!)) add('capture_mismatch', p, `range [${s}, ${e}) ends before it starts`, 'a tool sanity check: §7 no longer states it; a range is [start, end) (§2.9)');
      if (len !== undefined && e! > len) add('capture_mismatch', p, `range [${s}, ${e}) lies outside R (length ${len})`);
      if (j > 0 && s! < ranges[j - 1]![0]!) add('capture_mismatch', p, 'ranges are not in text order');
    }
    if (bound && R === null && ranges.length > 0) add('capture_mismatch', p, 'R is null and a capture has ranges');
    if (bound && R === undefined && ranges.length > 0) skip('capture_mismatch', 'the R bound: R is absent', p);
  });
}

function transformChecks(add: (check: string, at: string, message: string, reading?: string) => void, skip: (check: string, why: string, at?: string) => void, at: string, part: Obj, effects: string[], stage: 'assembly' | 'commit' | 'event', preset?: Obj, msgs?: Obj[]): void {
  const records = (part.transforms as Obj[] | undefined) ?? [];
  const unmatched = (part.unmatched as Json[] | undefined) ?? [];
  const wf = (part.when_false as Obj[] | undefined) ?? [];
  unmatched.forEach((u, k) => {
    if (!isObj(u)) return add('transform_mismatch', `${at}/unmatched/${k}`, 'an unmatched item is not a {transform, effect} object');
    if (records.some((r) => r.transform === u.transform && r.effect === u.effect)) add('transform_mismatch', `${at}/unmatched/${k}`, `${String(u.transform)} (${String(u.effect)}) is in unmatched and has a record with the same transform and effect`);
  });
  const keys = new Set<string>();
  for (const w of wf) {
    // A stage that runs one effect (the assembly, an edit or send event) holds at most one item per transform.
    const k = effects.length === 1 ? String(w.transform) : `${String(w.transform)}|${String(w.effect)}`;
    if (keys.has(k)) add('transform_mismatch', `${at}/when_false`, `two when_false items share ${effects.length === 1 ? `transform ${String(w.transform)}` : `transform and effect ${k}`}`);
    keys.add(k);
    if (!effects.includes(w.effect as string)) add('transform_mismatch', `${at}/when_false`, `a when_false item has effect ${String(w.effect)}, which the stage does not run`);
    const on = (w.on as Json[]) ?? [];
    const set = new Set(on.map((x) => canonicalJson(x)));
    if (set.size !== on.length) add('transform_mismatch', `${at}/when_false`, `${String(w.transform)} lists a target twice`);
    for (const r of records) if (r.transform === w.transform && r.effect === w.effect && set.has(canonicalJson(r.on as Json))) add('transform_mismatch', `${at}/when_false`, `${String(w.transform)} has a record on a when_false target`);
  }
  // Target order of §2.5 for the assembly: lore entries first, then chat messages in path order, last the continue
  // target. Within the lore entries the order needs the lore input (skipped).
  if (stage === 'assembly' && msgs) {
    const pathPos = new Map<string, number>();
    msgs.forEach((m, k) => isObj(m.origin) && typeof m.origin.history === 'string' && pathPos.set(m.origin.history, k));
    const cont = msgs.find((m) => isObj(m.origin) && typeof m.origin.continue === 'string')?.origin as Obj | undefined;
    const rank = (o: unknown): number | undefined => {
      if (!isObj(o)) return undefined;
      if (isObj(o.lore)) return -1;
      if (typeof o.message === 'string') return cont && o.message === cont.continue ? Number.MAX_SAFE_INTEGER : pathPos.get(o.message);
      return undefined;
    };
    wf.forEach((w, k) => {
      const rs = ((w.on as Json[]) ?? []).map(rank);
      for (let j = 1; j < rs.length; j++) if (rs[j] !== undefined && rs[j - 1] !== undefined && rs[j]! < rs[j - 1]!) add('transform_mismatch', `${at}/when_false/${k}/on`, 'the targets of a when_false item are not in the target order of §2.5');
    });
    if (preset) {
      for (let j = 1; j < records.length; j++) {
        const p = rank(records[j - 1]!.on);
        const q = rank(records[j]!.on);
        if (p !== undefined && q !== undefined && q < p) add('transform_mismatch', `${at}/transforms/${j}`, 'transform records are not in the target order of §2.5 (lore entries, chat messages in path order, the continue target)');
      }
    }
  }
  if (preset) {
    const order = ((preset.transforms as Obj[] | undefined) ?? []).map((t) => t.id as string);
    const pos = (id: unknown): number => order.indexOf(id as string);
    let tie = false;
    for (let i = 1; i < unmatched.length; i++) {
      const u0 = unmatched[i - 1] as Obj;
      const u1 = unmatched[i] as Obj;
      if (!isObj(u0) || !isObj(u1)) continue;
      const d = pos(u1.transform) - pos(u0.transform);
      if (d < 0) add('transform_mismatch', `${at}/unmatched`, 'unmatched is not in document order');
      else if (d === 0) {
        tie = true;
        if (effects.indexOf(u1.effect as string) < effects.indexOf(u0.effect as string)) add('transform_mismatch', `${at}/unmatched`, 'one transform listed for both effects: display before stored', 'N-38: §2.5 gives document order only; the tool reads stored before display');
      }
    }
    if (tie) skip('transform_mismatch', 'unmatched lists one transform for two effects; their relative order is the tool\'s reading (N-38)', `${at}/unmatched`);
    for (let i = 1; i < wf.length; i++) {
      const ea = effects.indexOf(wf[i - 1]!.effect as string);
      const eb = effects.indexOf(wf[i]!.effect as string);
      if (eb < ea || (eb === ea && pos(wf[i]!.transform) < pos(wf[i - 1]!.transform))) add('transform_mismatch', `${at}/when_false`, 'when_false is not in document order');
    }
    // Within one target: in the commit stage and in events the stored effect first, and on one target input assistant
    // before reasoning (§2.5); then by transform in document order.
    const INPUTS = ['assistant', 'reasoning'];
    for (let i = 1; i < records.length; i++) {
      const a = records[i - 1]!;
      const b = records[i]!;
      if (!eq(a.on, b.on)) continue;
      const ea = effects.indexOf(a.effect as string);
      const eb = effects.indexOf(b.effect as string);
      const ia = INPUTS.indexOf(a.input as string);
      const ib = INPUTS.indexOf(b.input as string);
      if (eb < ea) add('transform_mismatch', `${at}/transforms/${i}`, 'on one target, a display record comes before a stored record');
      else if (eb === ea && stage !== 'assembly' && ib < ia) add('transform_mismatch', `${at}/transforms/${i}`, 'on one target and effect, a record with input reasoning comes before one with input assistant');
      else if (eb === ea && (stage === 'assembly' || ib === ia) && pos(b.transform) < pos(a.transform)) add('transform_mismatch', `${at}/transforms/${i}`, 'records of one target, effect and input are not in document order');
    }
  }
}

/** redaction (§3.7, §7). */
function redactionChecks(doc: Obj, preset: Obj | undefined, add: (check: string, at: string, message: string, reading?: string) => void, skip: (check: string, why: string, at?: string) => void): void {
  const run = (doc.run ?? {}) as Obj;
  const includesText = run.includes_text === true;
  const includesKeys = run.includes_keys !== false;
  const narratorOmitted = run.narrator === 'omitted';
  const summarise = typeof run.summarise_above === 'number';
  const method = (run.redaction as Obj | undefined)?.method;
  const replayable = run.replayable === true;
  let undecided = 0;
  /** A redaction object found at `at`; `kind` says which settings may allow one there. */
  const object = (v: Redacted, at: string, kind: 'text' | 'value' | 'summarisable' | 'book' | 'plain-read'): void => {
    if (v.$redacted.digest !== undefined && method !== 'hmac-sha256') add('redaction', at, 'a digest is present while run.redaction.method is not hmac-sha256');
    if (kind === 'book') {
      if (includesKeys) add('redaction', at, 'a book string is a redaction object while includes_keys is not false');
      return;
    }
    if (kind === 'plain-read') {
      if (!summarise) add('redaction', at, 'a read of gen.type, gen.group, model.* or time.* is redacted; §3.7 says it stays plain', 'N-40: bare model and time read as their members; a bare gen read holds gen.speaker, a text');
      return;
    }
    if (!includesText || narratorOmitted || (kind === 'summarisable' && summarise)) return;
    if (kind === 'text') return add('redaction', at, 'a redaction object where neither includes_text, includes_keys, narrator nor summarise_above allows one');
    undecided++; // may be a recorded $redacted map (§3.7), which the validator cannot tell from the object alone
  };
  const text = (v: unknown, at: string, exempt = false): void => {
    if (v === undefined || v === null) return;
    if (isRedacted(v)) return object(v, at, 'text');
    if (typeof v === 'string' && !includesText && !exempt) add('redaction', at, 'with includes_text false, a text is plain');
  };
  /** A recorded value; `keep` keeps a string (a declared choice value); the top level may be summarised. */
  const value = (v: unknown, at: string, summarisable: boolean, keep: (s: string) => boolean = () => false, top = true): void => {
    if (v === undefined) return;
    if (isRedacted(v)) return object(v, at, summarisable && top ? 'summarisable' : 'value');
    if (typeof v === 'string') {
      if (!includesText && !keep(v)) add('redaction', at, 'with includes_text false, a text is plain');
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => value(x, `${at}/${i}`, summarisable, keep, false));
    if (isObj(v)) {
      if (!includesText) return add('redaction', at, 'with includes_text false, a map inside a value is plain (§3.7: "redacted whole")');
      for (const [k, x] of Object.entries(v)) value(x, `${at}/${k}`, summarisable, keep, false);
    }
  };
  const choiceVals = new Map<string, Set<string>>();
  if (preset) for (const o of (preset.options as Obj[] | undefined) ?? []) if (o.type === 'choice') choiceVals.set(o.id as string, new Set(((o.choices as Obj[]) ?? []).map((x) => x.value as string)));
  const keepChoice = (id: string) => (s: string) => choiceVals.get(id)?.has(s) === true;
  /** A map keyed by ids: each member's value is a value. */
  const members = (m: unknown, at: string, summarisable: boolean, keepFor: (k: string) => (s: string) => boolean = () => () => false): void => {
    if (!isObj(m)) return;
    for (const [k, v] of Object.entries(m)) value(v, `${at}/${k}`, summarisable, keepFor(k));
  };
  const optionsMap = (m: unknown, at: string): void => {
    if (!includesText && !preset) return;
    members(m, at, false, keepChoice);
  };
  const state = (s: unknown, at: string): void => {
    if (!isObj(s)) return;
    members(s.chat, `${at}/chat`, true);
    members(s.picks, `${at}/picks`, false);
  };
  const ops = (l: unknown, at: string): void => ((l as Obj[] | null | undefined) ?? []).forEach((op, j) => isObj(op) && value(op.value, `${at}/${j}/value`, false));
  const commitObj = (c: unknown, at: string): void => {
    if (!isObj(c)) return;
    ops(c.template, `${at}/template`);
    ops(c.captures, `${at}/captures`);
    members(c.picks, `${at}/picks`, false);
    if (isObj(c.capture_error)) text(c.capture_error.message, `${at}/capture_error/message`);
  };
  const reads = (l: unknown, at: string): void =>
    ((l as Obj[] | undefined) ?? []).forEach((r, k) => {
      const p = `${at}/${k}`;
      const path = typeof r.path === 'string' ? r.path : '';
      if (PLAIN_READ.test(path)) {
        if (isRedacted(r.value)) object(r.value, `${p}/value`, 'plain-read');
      } else {
        const opt = /^opt\.([^.[\]]+)/.exec(path)?.[1];
        if (opt !== undefined && !preset && !includesText) {
          /* the choice-value part needs the preset (skipped below) */
        } else value(r.value, `${p}/value`, true, opt !== undefined ? keepChoice(opt) : () => false);
      }
      if (!includesText && /\["/.test(path)) add('redaction', `${p}/path`, 'with includes_text false, a computed string key is plain in the path (§2.5: written [?], with keys)');
      ((r.keys as Json[] | undefined) ?? []).forEach((x, j) => text(x, `${p}/keys/${j}`));
    });
  const diagnostics = (l: unknown, at: string): void =>
    ((l as Obj[] | undefined) ?? []).forEach((d, k) => {
      if (!isObj(d.data)) return;
      const kept = normativeData(d.code);
      for (const [m, v] of Object.entries(d.data)) if (!kept.includes(m)) value(v, `${at}/${k}/data/${m}`, false);
    });

  if (!includesText && !preset) skip('redaction', 'options, selections and opt reads: needs the preset to tell kept choice values from texts (§3.7)');
  state(run.start_state, '/run/start_state');
  diagnostics(run.diagnostics, '/run/diagnostics');
  ((run.books as Obj[] | undefined) ?? []).forEach((b, k) => book(b.name, `/run/books/${k}/name`));
  function book(v: unknown, at: string): void {
    if (isRedacted(v)) return object(v, at, 'book');
    if (typeof v === 'string' && !includesKeys) add('redaction', at, 'with includes_keys false, a book string is plain');
  }
  ((doc.turns as Obj[] | undefined) ?? []).forEach((t, i) => {
    const at = `/turns/${i}`;
    if (isObj(t.gen)) text(t.gen.speaker, `${at}/gen/speaker`);
    optionsMap(t.selections, `${at}/selections`);
    diagnostics(t.diagnostics, `${at}/diagnostics`);
    ((t.entries as Obj[] | undefined) ?? []).forEach((e, k) => {
      ((e.matched_keys as Json[] | undefined) ?? []).forEach((x, j) => book(x, `${at}/entries/${k}/matched_keys/${j}`));
      ((e.regex_errors as Json[] | undefined) ?? []).forEach((x, j) => book(x, `${at}/entries/${k}/regex_errors/${j}`));
      if (isObj(e.group)) book(e.group.name, `${at}/entries/${k}/group/name`);
    });
    for (const p of ['assembly', 'prompt'] as const) {
      const part = t[p] as Obj | undefined;
      if (!part) continue;
      ((part.messages as Obj[]) ?? []).forEach((m, k) => text(m.content, `${at}/${p}/messages/${k}/content`));
      diagnostics(part.diagnostics, `${at}/${p}/diagnostics`);
    }
    const a = t.assembly as Obj | undefined;
    if (a) {
      optionsMap(a.options, `${at}/assembly/options`);
      state(a.snapshot, `${at}/assembly/snapshot`);
      state(a.staged, `${at}/assembly/staged`);
      reads(a.reads, `${at}/assembly/reads`);
      ((a.writes as Obj[]) ?? []).forEach((w, k) => value(w.value, `${at}/assembly/writes/${k}/value`, typeof w.target === 'string' && w.target.startsWith('turn.')));
      ((a.draws as Obj[]) ?? []).forEach((d, k) => value(d.result, `${at}/assembly/draws/${k}/result`, false));
      ((a.picks as Obj[]) ?? []).forEach((p, k) => value(p.value, `${at}/assembly/picks/${k}/value`, false));
    }
    const c = t.commit as Obj | undefined;
    if (c) {
      text(c.R, `${at}/commit/R`, replayable);
      text(c.stored, `${at}/commit/stored`);
      text(c.display, `${at}/commit/display`);
      if (isObj(c.reasoning)) {
        text(c.reasoning.R, `${at}/commit/reasoning/R`, replayable); // reading N-24: the reasoning text is a model output
        text(c.reasoning.stored, `${at}/commit/reasoning/stored`);
        text(c.reasoning.display, `${at}/commit/reasoning/display`);
      }
      ((c.captures as Obj[]) ?? []).forEach((cap, k) => {
        ((cap.matches as Json[]) ?? []).forEach((x, j) => text(x, `${at}/commit/captures/${k}/matches/${j}`));
        ops(cap.ops, `${at}/commit/captures/${k}/ops`);
      });
      commitObj(c.commit, `${at}/commit/commit`);
      state(c.state_after, `${at}/commit/state_after`);
      reads(c.reads, `${at}/commit/reads`);
      diagnostics(c.diagnostics, `${at}/commit/diagnostics`);
    }
  });
  ((doc.events as Obj[] | undefined) ?? []).forEach((e, i) => {
    const at = `/events/${i}`;
    for (const k of ['text', 'edited', 'sent', 'stored'] as const) text(e[k], `${at}/${k}`);
    if (e.kind === 'edit') text(e.before, `${at}/before`);
    if (e.kind === 'reprocess') {
      ((e.captures as Obj[] | undefined) ?? []).forEach((cap, k) => {
        ((cap.matches as Json[]) ?? []).forEach((x, j) => text(x, `${at}/captures/${k}/matches/${j}`));
        ops(cap.ops, `${at}/captures/${k}/ops`);
      });
      commitObj(e.before, `${at}/before`);
      commitObj(e.after, `${at}/after`);
    }
    if (e.kind === 'manual') {
      ops(e.ops, `${at}/ops`);
      members(e.before, `${at}/before`, false);
      members(e.after, `${at}/after`, false);
    }
    reads(e.reads, `${at}/reads`);
    diagnostics(e.diagnostics, `${at}/diagnostics`);
  });
  // With narrator "omitted", narrator text is plain: checked on the records that carry visibility "narrator" (messages,
  // reads, writes); the members without visibility (snapshot, staged, state_after, start_state, operations, capture
  // matches, events) do not say which of their values are narrator content.
  if (narratorOmitted) {
    const plainIn = (v: unknown): boolean => typeof v === 'string' || (Array.isArray(v) ? v.some(plainIn) : isObj(v) && !isRedacted(v) && Object.values(v).some(plainIn));
    const marked = (r: Obj, k: string, at: string): void => {
      if (r.visibility === 'narrator' && plainIn(r[k])) add('redaction', `${at}/${k}`, 'with narrator "omitted", narrator text is plain');
    };
    ((doc.turns as Obj[] | undefined) ?? []).forEach((t, i) => {
      for (const p of ['assembly', 'prompt'] as const) {
        const part = t[p] as Obj | undefined;
        ((part?.messages as Obj[] | undefined) ?? []).forEach((m, k) => marked(m, 'content', `/turns/${i}/${p}/messages/${k}`));
      }
      const a = t.assembly as Obj | undefined;
      ((a?.reads as Obj[] | undefined) ?? []).forEach((r, k) => marked(r, 'value', `/turns/${i}/assembly/reads/${k}`));
      ((a?.writes as Obj[] | undefined) ?? []).forEach((w, k) => marked(w, 'value', `/turns/${i}/assembly/writes/${k}`));
      (((t.commit as Obj | undefined)?.reads as Obj[] | undefined) ?? []).forEach((r, k) => marked(r, 'value', `/turns/${i}/commit/reads/${k}`));
    });
    if (includesText) skip('redaction', 'with narrator "omitted": a redaction object on a member that carries no visibility (snapshot, staged, state_after, run.start_state, operations, capture matches, events) may be narrator content, and a plain text there may not be; accepted, not decided');
  }
  if (undecided > 0) skip('redaction', `${undecided} redaction object(s) in recorded values of a full-text trace: each may be a recorded $redacted map (§3.7), which the object alone does not tell`);
  if (!includesText) skip('redaction', 'Diagnostic.message "built only from the code, ids, …" and texts in info, extensions and policy_notes.detail: not decidable by this tool');
}

// ---------------------------------------------------------------------------------------------------- §6 compare

export type Difference = { member: string; a: unknown; b: unknown; note?: string };
export type Whole = 'equal' | 'differs' | 'not comparable';
export type TurnReport = {
  index: number;
  seq?: number;
  inputs_differ: Difference[];
  inputs_not_comparable: string[];
  decisions: Difference[];
  decisions_follow_from_inputs: boolean;
  measured: Difference[] | 'not compared';
  not_comparable: string[];
  wholes: Record<string, Whole>;
  coverage?: string;
};
export type EventReport = { index: number; seq?: number; inputs_differ: Difference[]; inputs_not_comparable: string[]; decisions: Difference[]; decisions_follow_from_inputs: boolean; not_comparable: string[] };
export type CompareReport = {
  coverage: { compared: string[]; only_a: string[]; only_b: string[]; events_compared: boolean; not_compared: string[]; not_implemented: string[] };
  alignment: { turns: [number, number]; events: [number, number]; differ: boolean };
  run_inputs_differ: Difference[];
  run_inputs_not_comparable: string[];
  run_decisions: Difference[];
  run_not_comparable: string[];
  turns: TurnReport[];
  events: EventReport[];
  first_divergence?: Difference;
};

/** §3.4 names these `run.settings` members; `transform_timeout_ms` is informative (§6.1). */
const SETTINGS_INPUTS: Record<string, string> = { state_level: 'assembly', allow_overrides: 'assembly', context_limit: 'assembly', window: 'lore', budget: 'lore' };
// `run.cost` is not here: §6.1 "The counter" makes it an input only on a turn where it changed a decision (costMatters).
const RUN_INPUTS = ['preset', 'books', 'inputs', 'start_state', 'seed', 'filter'];
const TURN_INPUTS = ['index', 'chat_length', 'generation', 'greeting_index', 'message_id', 'seed', 'requested_target', 'reply', 'gen', 'clock', 'model', 'selections'];
const COMMIT_INPUTS = ['status', 'reason', 'R'];
/** §2.8 "Codes of this spec": informative in every place (§6.1). */
const thisSpecCode = (code: unknown): boolean => typeof code === 'string' && (code.startsWith('trace.') || code.startsWith('import.') || code.startsWith('replay.') || code === 'accounting.book_shadowed' || code === 'turn.context_exceeded');

type Ctx = { keyA?: string; keyB?: string; key?: Key; notCompared: string[]; sumA?: unknown; sumB?: unknown };

/**
 * Value equality under §6.3, with redaction objects; `key` lets the comparator digest plain texts. `top`: the value is a
 * member of the run, a turn, a stage or an event, where a member that one trace records and the other does not is
 * coverage (§6.2 step 1, §3.1); inside a value (a whole, a list item, a record of a list), a key that one side has and
 * the other lacks is a difference ("A whole … differs when a leaf differs", §6.3).
 */
function compareValues(a: unknown, b: unknown, ctx: Ctx, path: string, out: Difference[], nc: string[], top = true): void {
  if (a === undefined || b === undefined) {
    if (a === undefined && b === undefined) return;
    if (top) ctx.notCompared.push(path);
    else out.push({ member: path, a: a ?? null, b: b ?? null, note: `present in trace ${a === undefined ? 'b' : 'a'} only (inside a value: a difference, §6.3)` });
    return;
  }
  const ra = isRedacted(a);
  const rb = isRedacted(b);
  if (ra || rb) {
    if (ra && rb) {
      if (a.$redacted.length !== b.$redacted.length) {
        // One trace may hold a string redacted per string (its text) and the other the same string summarised (its RFC
        // 8785 form, two or more units longer): with different summarise_above, the lengths alone do not tell.
        if (!eq(ctx.sumA, ctx.sumB) && Math.abs(a.$redacted.length - b.$redacted.length) >= 2) return void nc.push(path);
        return void out.push({ member: path, a, b });
      }
      if (a.$redacted.digest !== undefined && b.$redacted.digest !== undefined && ctx.keyA !== undefined && ctx.keyA === ctx.keyB) {
        if (a.$redacted.digest !== b.$redacted.digest) out.push({ member: path, a, b });
        return;
      }
      return void nc.push(path);
    }
    const [red, text, redKeyId] = ra ? [a as Redacted, b, ctx.keyA] : [b as Redacted, a, ctx.keyB];
    // A value that itself holds redaction objects (a list redacted item by item, against the same list summarised) has
    // no text to measure or digest.
    if (holdsRedaction(text)) return void nc.push(path);
    const forms = plainForms(text).filter((t) => t.length === red.$redacted.length);
    if (forms.length === 0) return void out.push({ member: path, a, b, note: 'the text\'s length (or its RFC 8785 form\'s) is not length (§6.3)' });
    if (ctx.key !== undefined && red.$redacted.digest !== undefined && keyId(ctx.key) === redKeyId) {
      if (!forms.some((t) => `hmac-sha256:${hmacHex(ctx.key!, t)}` === red.$redacted.digest)) out.push({ member: path, a, b, note: 'digest recomputed with the key' });
      return;
    }
    return void nc.push(path);
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return void out.push({ member: `${path} (length)`, a: a.length, b: b.length });
    a.forEach((x, i) => compareValues(x, b[i], ctx, `${path}/${i}`, out, nc, false));
    return;
  }
  if (isObj(a) && isObj(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 'info') compareValues(a[k], b[k], ctx, `${path}/${k}`, out, nc, false);
    return;
  }
  if (!eq(a, b)) out.push({ member: path, a, b });
}

function diagKey(d: Obj): string {
  const data = isObj(d.data) ? d.data : {};
  const norm: Obj = {};
  for (const m of normativeData(d.code)) if (data[m] !== undefined) norm[m] = data[m] as Json;
  return canonicalJson({ code: d.code, severity: d.severity, ref: d.ref ?? null, id: d.id ?? null, path: d.path ?? null, pos: d.pos ?? null, agent: d.agent ?? null, data: norm });
}

function compareDiagnostics(a: unknown, b: unknown, path: string, out: Difference[]): void {
  const keys = (l: unknown) => ((l as Obj[] | undefined) ?? []).filter((d) => !thisSpecCode(d.code)).map(diagKey).sort();
  const ka = keys(a);
  const kb = keys(b);
  if (!eq(ka, kb)) out.push({ member: path, a: ka, b: kb, note: 'as a multiset over code, severity, ref, id, path, pos, agent and normative data; this spec\'s codes left out (§6.1, §6.3)' });
}

const MEASURED = new Set(['units', 'budget']);

/**
 * §6.1 "The counter": "`run.cost` is an input wherever it changed a decision: on a turn where either trace removed
 * messages (`removed` not empty), has a `trimmed` block, reports `budget.overflow`, or has a lore `budget_cut` or
 * `budget_overflowed` stop."
 */
function costMatters(t: Obj): boolean {
  const a = t.assembly as Obj | undefined;
  if (a && Array.isArray(a.removed) && a.removed.length > 0) return true;
  if (a && Array.isArray(a.blocks) && (a.blocks as Obj[]).some((b) => b.reason === 'trimmed')) return true;
  const diags = [t.diagnostics, a?.diagnostics].flatMap((l) => (Array.isArray(l) ? (l as Obj[]) : []));
  if (diags.some((d) => d.code === 'budget.overflow') || (a && isObj(a.budget) && a.budget.overflowed === true)) return true;
  return Array.isArray(t.entries) && (t.entries as Obj[]).some((e) => e.reason === 'budget_cut' || e.reason === 'budget_overflowed');
}

/** The measured `units` of an assembly (kind `assembly.units`): per message, per block by place, per removal. */
function unitsOf(a: Obj): Obj {
  const list = (l: unknown): Json[] => ((l as Obj[] | undefined) ?? []).map((x) => (x.units ?? null) as Json);
  return { messages: list(a.messages), blocks: list(a.blocks), removed: list(a.removed) };
}

/** Recorded timeouts of a stage (§6.1 Inputs): transform records with reason timeout, by transform, effect and target. */
const timeouts = (part: Obj | undefined): Json[] =>
  ((part?.transforms as Obj[] | undefined) ?? [])
    .filter((r) => r.reason === 'timeout')
    .map((r) => ({ transform: r.transform, effect: r.effect, on: r.on }) as Json)
    .sort((x, y) => (canonicalJson(x) < canonicalJson(y) ? -1 : 1));
const captureTimeout = (c: unknown): Json => (isObj(c) && isObj(c.capture_error) && c.capture_error.reason === 'timeout' ? (c.capture_error.capture as Json) : null);

const stripMeasured = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map((x) => stripMeasured(x));
  if (!isObj(v)) return v;
  const o: Obj = {};
  for (const [k, x] of Object.entries(v)) if (k !== 'info' && k !== 'units') o[k] = stripMeasured(x) as Json;
  return o;
};
/** `origin.native` is informative (§6.1). */
const dropNative = (msgs: unknown): unknown =>
  ((msgs as Obj[] | undefined) ?? []).map((m) => {
    if (!isObj(m.origin) || m.origin.native === undefined) return m;
    const { native: _n, ...origin } = m.origin;
    return { ...m, origin };
  });

/** §6.2 on two documents. `key` (optional) lets the comparator compute digests of plain texts (§6.3). */
export function compare(A: Obj, B: Obj, key?: Key): CompareReport {
  const recA = ((A.producer as Obj | undefined)?.records as string[] | undefined) ?? ['lore'];
  const recB = ((B.producer as Obj | undefined)?.records as string[] | undefined) ?? ['lore'];
  const compared = recA.filter((k) => recB.includes(k));
  const has = (k: string): boolean => compared.includes(k);
  const runA = (A.run ?? {}) as Obj;
  const runB = (B.run ?? {}) as Obj;
  const notCompared: string[] = [];
  const ctx: Ctx = { keyA: (runA.redaction as Obj | undefined)?.key_id as string | undefined, keyB: (runB.redaction as Obj | undefined)?.key_id as string | undefined, ...(key !== undefined ? { key } : {}), notCompared, sumA: runA.summarise_above, sumB: runB.summarise_above };
  const turnsA = (A.turns as Obj[]) ?? [];
  const turnsB = (B.turns as Obj[]) ?? [];
  const eventsCompared = has('events');
  const evA = eventsCompared ? ((A.events as Obj[] | undefined) ?? []) : [];
  const evB = eventsCompared ? ((B.events as Obj[] | undefined) ?? []) : [];
  const report: CompareReport = {
    coverage: { compared, only_a: recA.filter((k) => !recB.includes(k)), only_b: recB.filter((k) => !recA.includes(k)), events_compared: eventsCompared, not_compared: notCompared, not_implemented: has('lore') ? ['the lore part (§6.4)'] : [] },
    alignment: { turns: [turnsA.length, turnsB.length], events: [evA.length, evB.length], differ: turnsA.length !== turnsB.length || evA.length !== evB.length },
    run_inputs_differ: [],
    run_inputs_not_comparable: [],
    run_decisions: [],
    run_not_comparable: [],
    turns: [],
    events: [],
  };
  for (const k of RUN_INPUTS) compareValues(runA[k], runB[k], ctx, `/run/${k}`, report.run_inputs_differ, report.run_inputs_not_comparable);
  // §6.2 step 2: traces whose turn or event counts differ "differ in their inputs".
  if (turnsA.length !== turnsB.length) report.run_inputs_differ.push({ member: '/turns (count)', a: turnsA.length, b: turnsB.length, note: 'the traces do not align (§6.2 step 2)' });
  if (evA.length !== evB.length) report.run_inputs_differ.push({ member: '/events (count)', a: evA.length, b: evB.length, note: 'the traces do not align (§6.2 step 2)' });
  const sa = (runA.settings ?? {}) as Obj;
  const sb = (runB.settings ?? {}) as Obj;
  for (const [k, kind] of Object.entries(SETTINGS_INPUTS)) if (has(kind)) compareValues(sa[k], sb[k], ctx, `/run/settings/${k}`, report.run_inputs_differ, report.run_inputs_not_comparable);
  compareDiagnostics(runA.diagnostics, runB.diagnostics, '/run/diagnostics', report.run_decisions);
  const runDiffers = report.run_inputs_differ.length > 0 || report.run_inputs_not_comparable.length > 0 || report.alignment.differ;
  const sameCost = eq(runA.cost, runB.cost);
  const n = Math.min(turnsA.length, turnsB.length);
  for (let i = 0; i < n; i++) {
    const ta = turnsA[i]!;
    const tb = turnsB[i]!;
    const at = `/turns/${i}`;
    const tr: TurnReport = { index: i, ...(typeof ta.seq === 'number' ? { seq: ta.seq } : {}), inputs_differ: [], inputs_not_comparable: [], decisions: [], decisions_follow_from_inputs: false, measured: [], not_comparable: [], wholes: {} };
    const ua = (ta.status ?? 'ok') === 'unavailable';
    const ub = (tb.status ?? 'ok') === 'unavailable';
    if (ua !== ub) {
      tr.coverage = `unavailable in trace ${ua ? 'a' : 'b'} only: reported as coverage, not as a disagreement (§6.2 step 3)`;
      report.turns.push(tr);
      continue;
    }
    if (costMatters(ta) || costMatters(tb)) compareValues(runA.cost, runB.cost, ctx, '/run/cost', tr.inputs_differ, tr.inputs_not_comparable);
    for (const k of TURN_INPUTS) compareValues(ta[k], tb[k], ctx, `${at}/${k}`, tr.inputs_differ, tr.inputs_not_comparable);
    // "A turn's preset is turn.preset, else run.preset": the resolved preset is the input.
    const pa = ta.preset ?? runA.preset;
    const pb = tb.preset ?? runB.preset;
    if (ta.preset !== undefined || tb.preset !== undefined) compareValues(pa, pb, ctx, `${at}/preset`, tr.inputs_differ, tr.inputs_not_comparable);
    const ca = ta.commit as Obj | undefined;
    const cb = tb.commit as Obj | undefined;
    const aa = ta.assembly as Obj | undefined;
    const ab = tb.assembly as Obj | undefined;
    if (has('commit') && ca && cb) {
      for (const k of COMMIT_INPUTS) compareValues(ca[k], cb[k], ctx, `${at}/commit/${k}`, tr.inputs_differ, tr.inputs_not_comparable);
      const rsa = isObj(ca.reasoning) ? ca.reasoning.R : ca.reasoning === null ? null : undefined;
      const rsb = isObj(cb.reasoning) ? cb.reasoning.R : cb.reasoning === null ? null : undefined;
      compareValues(rsa, rsb, ctx, `${at}/commit/reasoning/R`, tr.inputs_differ, tr.inputs_not_comparable);
      if (has('commit.transforms')) compareValues(timeouts(ca), timeouts(cb), ctx, `${at}/commit/transforms (recorded timeouts)`, tr.inputs_differ, tr.inputs_not_comparable);
      compareValues(captureTimeout(ca.commit), captureTimeout(cb.commit), ctx, `${at}/commit/commit/capture_error (recorded timeout)`, tr.inputs_differ, tr.inputs_not_comparable);
    }
    if (has('assembly') && has('assembly.transforms') && aa && ab) compareValues(timeouts(aa), timeouts(ab), ctx, `${at}/assembly/transforms (recorded timeouts)`, tr.inputs_differ, tr.inputs_not_comparable);
    tr.decisions_follow_from_inputs = tr.inputs_differ.length > 0 || tr.inputs_not_comparable.length > 0 || runDiffers;
    // Decisions.
    compareValues(ta.target, tb.target, ctx, `${at}/target`, tr.decisions, tr.not_comparable);
    if (!eq(ta.status ?? 'ok', tb.status ?? 'ok')) tr.decisions.push({ member: `${at}/status`, a: ta.status ?? 'ok', b: tb.status ?? 'ok' });
    compareDiagnostics(ta.diagnostics, tb.diagnostics, `${at}/diagnostics`, tr.decisions);
    const whole = (k: string, va: unknown, vb: unknown, p: string): void => {
      const d0 = tr.decisions.length;
      const n0 = tr.not_comparable.length;
      compareValues(va, vb, ctx, p, tr.decisions, tr.not_comparable);
      tr.wholes[k] = tr.decisions.length > d0 ? 'differs' : tr.not_comparable.length > n0 ? 'not comparable' : 'equal';
    };
    const measured: Difference[] = [];
    if (has('assembly') && aa && ab) {
      const members = ['options', 'snapshot', 'blocks', 'messages', 'writes', 'draws', 'picks', 'staged', 'removed', ...(has('assembly.reads') ? ['reads'] : []), ...(has('assembly.transforms') ? ['transforms', 'unmatched', 'when_false'] : [])];
      for (const k of members) {
        const p = `${at}/assembly/${k}`;
        // blocks: item by item, in order (two blocks that share an id are told apart by their place).
        if (['options', 'snapshot', 'staged'].includes(k)) whole(`assembly/${k}`, aa[k], ab[k], p);
        else if (['messages', 'blocks', 'removed'].includes(k)) compareValues(stripMeasured(aa[k]), stripMeasured(ab[k]), ctx, p, tr.decisions, tr.not_comparable);
        else compareValues(aa[k], ab[k], ctx, p, tr.decisions, tr.not_comparable);
      }
      compareDiagnostics(aa.diagnostics, ab.diagnostics, `${at}/assembly/diagnostics`, tr.decisions);
      if (has('assembly.units')) {
        compareValues(aa.budget, ab.budget, ctx, `${at}/assembly/budget`, measured, tr.not_comparable);
        compareValues(unitsOf(aa), unitsOf(ab), ctx, `${at}/assembly/(units)`, measured, tr.not_comparable);
      }
    }
    if (has('prompt') && isObj(ta.prompt) && isObj(tb.prompt)) {
      compareValues(dropNative(ta.prompt.messages), dropNative(tb.prompt.messages), ctx, `${at}/prompt/messages`, tr.decisions, tr.not_comparable);
      compareDiagnostics(ta.prompt.diagnostics, tb.prompt.diagnostics, `${at}/prompt/diagnostics`, tr.decisions);
    }
    if (has('commit') && ca && cb) {
      const members = ['captures', 'stripped', 'commit', 'state_after', 'stored', 'display', ...(has('commit.reads') ? ['reads'] : []), ...(has('commit.transforms') ? ['transforms', 'unmatched', 'when_false'] : [])];
      for (const k of members) {
        let va = ca[k];
        let vb = cb[k];
        if (k === 'commit') {
          const drop = (c: unknown) => (isObj(c) && isObj(c.capture_error) ? { ...c, capture_error: { ...c.capture_error, message: null } } : c);
          va = drop(va) as Json;
          vb = drop(vb) as Json;
        }
        if (k === 'state_after' || k === 'commit') whole(`commit/${k}`, va, vb, `${at}/commit/${k}`);
        else compareValues(va, vb, ctx, `${at}/commit/${k}`, tr.decisions, tr.not_comparable);
      }
      for (const k of ['stored', 'display'] as const) {
        const va = isObj(ca.reasoning) ? ca.reasoning[k] : ca.reasoning === null ? null : undefined;
        const vb = isObj(cb.reasoning) ? cb.reasoning[k] : cb.reasoning === null ? null : undefined;
        compareValues(va, vb, ctx, `${at}/commit/reasoning/${k}`, tr.decisions, tr.not_comparable);
      }
      compareDiagnostics(ca.diagnostics, cb.diagnostics, `${at}/commit/diagnostics`, tr.decisions);
    }
    tr.measured = sameCost && eq(ta.cost_scale, tb.cost_scale) ? measured : 'not compared';
    tr.inputs_differ.sort((x, y) => pointerOrder(x.member, y.member));
    tr.decisions.sort((x, y) => pointerOrder(x.member, y.member));
    report.turns.push(tr);
  }
  const ne = Math.min(evA.length, evB.length);
  for (let i = 0; i < ne; i++) {
    const ea = evA[i]!;
    const eb = evB[i]!;
    const at = `/events/${i}`;
    const er: EventReport = { index: i, ...(typeof ea.seq === 'number' ? { seq: ea.seq } : {}), inputs_differ: [], inputs_not_comparable: [], decisions: [], decisions_follow_from_inputs: false, not_comparable: [] };
    const inputs = ['kind', 'message_id', 'swipe', 'hidden', ...(ea.kind === 'manual' ? ['ops'] : []), ...(ea.kind === 'edit' ? ['before', 'edited'] : []), ...(ea.kind === 'send' ? ['sent'] : []), ...(ea.kind === 'reprocess' ? ['text'] : [])];
    for (const k of inputs) compareValues(ea[k], eb[k], ctx, `${at}/${k}`, er.inputs_differ, er.inputs_not_comparable);
    if (ea.kind === eb.kind && (ea.kind === 'edit' || ea.kind === 'send')) compareValues(timeouts(ea), timeouts(eb), ctx, `${at}/transforms (recorded timeouts)`, er.inputs_differ, er.inputs_not_comparable);
    er.decisions_follow_from_inputs = er.inputs_differ.length > 0 || er.inputs_not_comparable.length > 0 || runDiffers;
    if (ea.kind === eb.kind) {
      const results = ['captures', ...(ea.kind === 'reprocess' || ea.kind === 'manual' ? ['before', 'after'] : []), 'stored', 'transforms', 'unmatched', 'when_false', 'reads'];
      for (const k of results) {
        if ((k === 'reads' && !has('commit.reads')) || (['transforms', 'unmatched', 'when_false'].includes(k) && !has('commit.transforms'))) continue;
        compareValues(ea[k], eb[k], ctx, `${at}/${k}`, er.decisions, er.not_comparable);
      }
      compareDiagnostics(ea.diagnostics, eb.diagnostics, `${at}/diagnostics`, er.decisions);
    }
    er.inputs_differ.sort((x, y) => pointerOrder(x.member, y.member));
    er.decisions.sort((x, y) => pointerOrder(x.member, y.member));
    report.events.push(er);
  }
  // §6.2 step 4: the run first, then turns and events in seq order (by position without seq), inputs before decisions.
  const steps: Array<{ seq: number; pos: number; diffs: Difference[] }> = [
    ...report.turns.map((t, k) => ({ seq: t.seq ?? k, pos: k, diffs: [...t.inputs_differ, ...t.decisions] })),
    ...report.events.map((e, k) => ({ seq: e.seq ?? turnsA.length + k, pos: turnsA.length + k, diffs: [...e.inputs_differ, ...e.decisions] })),
  ].sort((x, y) => x.seq - y.seq || x.pos - y.pos);
  report.run_inputs_differ.sort((x, y) => pointerOrder(x.member, y.member));
  const first = [...report.run_inputs_differ, ...report.run_decisions, ...steps.flatMap((s) => s.diffs)][0];
  if (first) report.first_divergence = first;
  return report;
}
