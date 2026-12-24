// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 draft of 2026-12-24 (PR #10, f9995f5); not a producer; will change or go when
// the text settles (lead's note D-323). Three things a reader of a Trace 0.3 document needs, written from the draft's
// text only:
// - `validateSchema`: the draft schema (a path, never vendored) with ajv's 2020 dialect from rp-core's devDependencies,
//   `strict: false` (with `strict: true` the draft schema does not compile; that is reported, not worked around);
// - `checks`: the cheap §7 checks on one document (and, given the preset, the "with the preset" ones);
// - `compare`: the §6.2 procedure on two documents, with the §6.3 list rules.
// Each finding names the spec sentence it rests on.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { NORMATIVE_DATA } from '../../src/mors/preset/diagnostics.ts';
import { hmacHex, keyId, type Json, type Obj } from './map.ts';

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const eq = (a: unknown, b: unknown): boolean => canonicalJson(a ?? null) === canonicalJson(b ?? null);
const isRedacted = (v: unknown): v is { $redacted: { length: number; digest?: string } } => isObj(v) && Object.keys(v).length === 1 && isObj(v.$redacted);

// ---------------------------------------------------------------------------------------------------- schema

export type SchemaVerdict = { valid: boolean; errors: Array<{ path: string; message: string }>; strictCompile: string };

type AjvValidate = ((d: unknown) => boolean) & { errors?: Array<{ instancePath: string; message?: string; params?: unknown }> | null };
type AjvCtor = new (o: object) => { compile(s: unknown): AjvValidate };

/** Validates with ajv 2020 (strict false, allErrors); also says whether the schema compiles under strict true. */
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

// ---------------------------------------------------------------------------------------------------- §7 checks

export type Finding = { check: string; at: string; message: string; reading?: string };
export type CheckResult = { findings: Finding[]; skipped: Array<{ check: string; why: string }> };

const KIND_MEMBERS: Record<string, { turn: string[]; part?: [string, string[]] }> = {
  lore: { turn: ['entries', 'deliveries', 'budget'] },
  assembly: { turn: ['seed', 'target', 'gen', 'clock', 'model', 'selections', 'assembly'], part: ['assembly', ['options', 'snapshot', 'blocks', 'messages', 'writes', 'draws', 'picks', 'staged', 'removed', 'diagnostics']] },
  'assembly.reads': { turn: [], part: ['assembly', ['reads']] },
  'assembly.transforms': { turn: [], part: ['assembly', ['transforms', 'unmatched', 'when_false']] },
  'assembly.units': { turn: [], part: ['assembly', ['budget']] },
  commit: { turn: ['reply', 'commit'], part: ['commit', ['status', 'R', 'captures', 'stripped', 'commit', 'state_after', 'stored', 'display', 'diagnostics']] },
  'commit.reads': { turn: [], part: ['commit', ['reads']] },
  'commit.transforms': { turn: [], part: ['commit', ['transforms', 'unmatched', 'when_false']] },
};

const ROOTS = ['opt', 'turn', 'chat', 'global', 'char', 'user', 'card', 'persona', 'gen', 'model', 'history', 'time', 'group', 'source'];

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

function setPath(v: Json | undefined, keys: string[], value: Json): Json | undefined {
  if (keys.length === 0) return value;
  if (!isObj(v)) return undefined;
  const inner = setPath(v[keys[0]!], keys.slice(1), value);
  if (inner === undefined) return undefined;
  return { ...v, [keys[0]!]: inner };
}

/** The cheap §7 checks (and those "with the preset" when `preset` is given). */
export function checks(doc: Obj, preset?: Obj): CheckResult {
  const findings: Finding[] = [];
  const skipped: Array<{ check: string; why: string }> = [];
  const add = (check: string, at: string, message: string, reading?: string): void => void findings.push({ check, at, message, ...(reading ? { reading } : {}) });
  const producer = (doc.producer ?? {}) as Obj;
  const records = (producer.records as string[] | undefined) ?? ['lore'];
  const run = (doc.run ?? {}) as Obj;
  const turns = (doc.turns as Obj[] | undefined) ?? [];
  const events = doc.events as Obj[] | undefined;
  const books = new Set(((run.books as Obj[] | undefined) ?? []).map((b) => b.binding as string));
  const level = ((run.settings as Obj | undefined)?.state_level ?? ((producer.implements as Obj | undefined)?.preset as Obj | undefined)?.state) as string | undefined;
  const includesText = run.includes_text === true;
  const narratorOmitted = run.narrator === 'omitted';

  // records (§2.1, §3.1)
  for (const k of records) {
    if (k.includes('.') && !k.startsWith('agents') && !records.includes(k.split('.')[0]!)) add('records', '/producer/records', `${k} is claimed without ${k.split('.')[0]}`);
  }
  if (records.includes('assembly') && run.preset === undefined) add('records', '/run/preset', 'assembly is claimed and run.preset is absent');
  turns.forEach((t, i) => {
    if ((t.status ?? 'ok') !== 'ok') return;
    const preview = (t.mode ?? run.mode) === 'preview';
    for (const [kind, spec] of Object.entries(KIND_MEMBERS)) {
      const claimed = records.includes(kind);
      if (kind === 'commit' && preview) continue;
      if (claimed) {
        for (const m of spec.turn) if (t[m] === undefined) add('records', `/turns/${i}/${m}`, `${kind} is claimed and turn member ${m} is absent`);
        if (spec.part) {
          const part = t[spec.part[0]] as Obj | undefined;
          if (part) for (const m of spec.part[1]) if (part[m] === undefined) add('records', `/turns/${i}/${spec.part[0]}/${m}`, `${kind} is claimed and ${m} is absent`);
        }
      } else if (spec.part && !['seed', 'target', 'gen', 'clock', 'model', 'selections', 'reply'].includes(spec.part[0])) {
        const part = t[spec.part[0]] as Obj | undefined;
        if (part && kind.includes('.')) for (const m of spec.part[1]) if (part[m] !== undefined) add('records', `/turns/${i}/${spec.part[0]}/${m}`, `${m} is present and ${kind} is not claimed`);
        if (!kind.includes('.') && t[spec.part[0]] !== undefined) add('records', `/turns/${i}/${spec.part[0]}`, `${spec.part[0]} is present and ${kind} is not claimed`);
      }
    }
    if (!records.includes('lore')) for (const m of ['entries', 'deliveries', 'budget']) if (t[m] !== undefined) add('records', `/turns/${i}/${m}`, `${m} is present and lore is not claimed`);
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
  if (events) for (let i = 1; i < events.length; i++) if ((events[i]!.seq as number) < (events[i - 1]!.seq as number)) add('seq', `/events/${i}`, 'events are not in seq order');

  // ref_unresolved (§7): every Ref's binding in run.books.
  const walkRefs = (v: unknown, at: string): void => {
    if (Array.isArray(v)) return v.forEach((x, i) => walkRefs(x, `${at}/${i}`));
    if (!isObj(v)) return;
    if (typeof v.binding === 'string' && typeof v.entry === 'string' && Object.keys(v).length === 2) {
      if (!books.has(v.binding)) add('ref_unresolved', at, `binding "${v.binding}" is not in run.books`, '§2.9 "a runner that traces a case whose entry has none writes the binding \\"input\\"" vs §7 ref_unresolved "A ref names a binding that is not in run.books"');
      return;
    }
    for (const [k, x] of Object.entries(v)) if (k !== 'extensions' && k !== 'info') walkRefs(x, `${at}/${k}`);
  };
  turns.forEach((t, i) => walkRefs(t, `/turns/${i}`));

  turns.forEach((t, i) => {
    const at = `/turns/${i}`;
    const a = t.assembly as Obj | undefined;
    const c = t.commit as Obj | undefined;
    if (a) {
      const msgs = (a.messages as Obj[]) ?? [];
      const blocks = (a.blocks as Obj[]) ?? [];
      // message_index
      msgs.forEach((m, k) => {
        if (m.index !== k) add('message_index', `${at}/assembly/messages/${k}`, `index ${String(m.index)} is not its position ${k}`);
      });
      // origin_mismatch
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
      // read_root
      for (const [list, where] of [
        [a.reads as Obj[] | undefined, 'assembly'],
        [c?.reads as Obj[] | undefined, 'commit'],
      ] as const) {
        (list ?? []).forEach((r, k) => {
          if (typeof r.path !== 'string') return;
          const root = /^[A-Za-z_][A-Za-z0-9_]*/.exec(r.path)?.[0] ?? '';
          const p = `${at}/${where}/reads/${k}`;
          if (!ROOTS.includes(root)) return add('read_root', p, `path ${r.path} does not start at a root`);
          if ('block' in r && r.unit === 'when' && (root === 'turn' || root === 'source')) add('read_root', p, `${root} in a block when`);
          if (('capture' in r || 'transform' in r) && r.unit === 'when' && !['opt', 'chat'].includes(root)) add('read_root', p, `${root} in a capture or transform when`);
          if ('transform' in r && r.unit !== 'when' && !['opt', 'chat', 'global', 'char', 'user'].includes(root)) add('read_root', p, `${root} in transform tags`);
        });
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
        for (const d of pickDraws) if (!picks.some((p) => p.block === d.block && eq(p.pos, d.pos) && eq(p.value, d.result))) add('pick_mismatch', `${at}/assembly/draws`, `pick draw at ${canonicalJson(d.pos)} in ${String(d.block)} has no picks record`);
        for (const p of picks) if (!pickDraws.some((d) => p.block === d.block && eq(p.pos, d.pos) && eq(p.value, d.result))) add('pick_mismatch', `${at}/assembly/picks`, `pick ${String(p.key)} has no pick draw`);
      }
      // staged_mismatch: both readings (critic §4.3).
      const writes = ((a.writes as Obj[]) ?? []).filter((w) => w.staged === true);
      const staged = (a.staged ?? {}) as Obj;
      const fold = (start: Obj): Obj | 'unfoldable' => {
        const out: Obj = {};
        const cur: Obj = { ...start };
        for (const w of writes) {
          const { name, keys } = writeTarget(w.target as string);
          const v = setPath(cur[name], keys, w.value as Json);
          if (v === undefined) return 'unfoldable';
          cur[name] = v;
          out[name] = v;
        }
        return out;
      };
      const fromNothing = fold({});
      if (fromNothing === 'unfoldable' || !eq(fromNothing, staged.chat ?? {})) add('staged_mismatch', `${at}/assembly/staged`, 'staged.chat is not the fold of the staged writes from nothing (the literal reading)', '§7 "staged.chat is not the fold of the staged writes in order (§2.5)"');
      const snap = ((a.snapshot as Obj | undefined)?.chat ?? {}) as Obj;
      const fromSnapshot = fold(snap);
      if (fromSnapshot === 'unfoldable' || !eq(fromSnapshot, staged.chat ?? {})) add('staged_mismatch', `${at}/assembly/staged`, 'staged.chat is not the fold of the staged writes over the snapshot (the §2.5 reading: "for a write into a key path, the variable\'s whole value")');
      const pickMap: Obj = {};
      for (const p of (a.picks as Obj[]) ?? []) pickMap[p.key as string] = p.value as Json;
      if (!eq(pickMap, staged.picks ?? {})) add('staged_mismatch', `${at}/assembly/staged/picks`, 'staged.picks is not the staged picks');
      // removal_mismatch
      for (const r of (a.removed as Obj[]) ?? []) {
        if (r.kind === 'history' && msgs.some((m) => isObj(m.origin) && m.origin.history === r.id)) add('removal_mismatch', `${at}/assembly/removed`, `removed message ${String(r.id)} is the origin of a message`);
      }
      // continue_mismatch
      if (t.generation === 'continue') {
        if (!isObj(t.reply) || t.reply.message_id !== t.target) add('continue_mismatch', `${at}/reply`, 'reply.message_id is not target');
        const last = msgs[msgs.length - 1];
        if (!last || !isObj(last.origin) || !('continue' in last.origin)) add('continue_mismatch', `${at}/assembly/messages`, 'the list does not end with the {continue} origin');
      }
      transformChecks(add, `${at}/assembly`, a, ['prompt'], preset);
    }
    if (c) {
      const R = c.R;
      const caps = (c.captures as Obj[]) ?? [];
      // capture_mismatch
      caps.forEach((cap, k) => {
        const p = `${at}/commit/captures/${k}`;
        const matches = (cap.matches as unknown[]) ?? [];
        const ranges = (cap.ranges as number[][]) ?? [];
        if (cap.no_match !== (matches.length === 0)) add('capture_mismatch', p, 'no_match is not "matches is empty"');
        if (matches.length !== ranges.length) add('capture_mismatch', p, 'matches and ranges differ in length');
        const len = typeof R === 'string' ? R.length : isRedacted(R) ? R.$redacted.length : 0;
        for (let j = 0; j < ranges.length; j++) {
          const [s, e] = ranges[j]!;
          if (!(s! >= 0 && s! <= e! && e! <= len)) add('capture_mismatch', p, `range [${s}, ${e}) lies outside R (length ${len})`, t.generation === 'continue' ? '§2.6 ranges "for a continue, of the target\'s raw reply followed by the raw continuation" vs §7 "a range lies outside R"' : undefined);
          if (j > 0 && s! < ranges[j - 1]![0]!) add('capture_mismatch', p, 'ranges are not in text order');
        }
      });
      if (preset) {
        const ids = ((preset.captures as Obj[] | undefined) ?? []).map((x) => x.id);
        if (c.status === 'committed' && !eq(ids, caps.map((x) => x.id))) add('capture_mismatch', `${at}/commit/captures`, 'the captures are not every capture once, in document order');
      }
      // stripped_mismatch (with the preset)
      if (preset && c.status === 'committed') {
        const commit = c.commit as Obj | null;
        const strip = new Set(((preset.captures as Obj[] | undefined) ?? []).filter((x) => x.strip !== false).map((x) => x.id));
        let want: number[][] = [];
        if (commit && commit.captures !== null) {
          const rs = caps.filter((x) => strip.has(x.id)).flatMap((x) => (x.ranges as number[][]) ?? []).sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]!);
          for (const r of rs) {
            const last = want[want.length - 1];
            if (last && r[0]! <= last[1]!) last[1] = Math.max(last[1]!, r[1]!);
            else want.push([r[0]!, r[1]!]);
          }
        } else want = [];
        if (!eq(want, c.stripped)) add('stripped_mismatch', `${at}/commit/stripped`, `stripped ${canonicalJson(c.stripped)} is not the merged union ${canonicalJson(want)}`);
      } else if (!preset) skipped.push({ check: 'stripped_mismatch', why: 'needs the preset' });
      // commit_mismatch
      if (c.status === 'committed' && isObj(c.commit) && a) {
        const commit = c.commit;
        const tmpl = ((a.writes as Obj[]) ?? []).filter((w) => w.staged === true).map((w) => ({ op: 'set', var: w.target, value: w.value }));
        if (!eq(commit.template, tmpl)) add('commit_mismatch', `${at}/commit/commit/template`, 'commit.template is not the staged chat writes as set operations', t.generation === 'continue' ? '§2.6 "for a continue, the commit the target holds afterwards" (Preset §9.4: the target\'s template part, then the new writes) vs §7 commit_mismatch' : undefined);
        const sp = ((a.staged as Obj | undefined)?.picks ?? {}) as Obj;
        if (t.generation === 'continue') {
          for (const [k, v] of Object.entries(sp)) if (!eq((commit.picks as Obj | undefined)?.[k], v)) add('commit_mismatch', `${at}/commit/commit/picks`, `a staged pick ${k} is not in commit.picks`);
        } else if (!eq(commit.picks, sp)) add('commit_mismatch', `${at}/commit/commit/picks`, 'commit.picks is not staged.picks');
        if (commit.captures !== null && !eq(commit.captures, caps.flatMap((x) => (x.ops as Json[]) ?? []))) add('commit_mismatch', `${at}/commit/commit/captures`, "commit.captures is not the captures' ops in document order");
      }
      transformChecks(add, `${at}/commit`, c, ['stored', 'display'], preset);
    }
    // commit_status
    if (c) {
      if ((t.generation === 'quiet' || t.generation === 'impersonate') && !(c.status === 'discarded' && c.reason === t.generation)) add('commit_status', `${at}/commit`, `a ${String(t.generation)} turn whose commit stage is not discarded with that reason`);
      if (t.reply === null && c.status !== 'discarded') add('commit_status', `${at}/reply`, 'reply is null while the stage is not discarded');
      if (t.reply !== null && t.reply !== undefined && c.status === 'discarded') add('commit_status', `${at}/reply`, 'reply is not null while the stage is discarded');
    }
    // replayable
    if (run.replayable === true && c && (c.R === undefined || isRedacted(c.R))) add('replayable', `${at}/commit/R`, 'replayable: R is absent or redacted');
  });

  // redaction (§3.7, §7)
  const method = (run.redaction as Obj | undefined)?.method;
  const walkRedaction = (v: unknown, at: string, textual: boolean): void => {
    if (isRedacted(v)) {
      if (v.$redacted.digest !== undefined && method !== 'hmac-sha256') add('redaction', at, 'a digest is present while run.redaction.method is not hmac-sha256');
      if (includesText && !narratorOmitted && run.summarise_above === undefined) add('redaction', at, 'a redaction object where neither includes_text, narrator nor summarise_above allows one');
      return;
    }
    if (typeof v === 'string') {
      if (textual && !includesText) add('redaction', at, 'with includes_text false, a text is plain');
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => walkRedaction(x, `${at}/${i}`, textual));
    if (isObj(v)) for (const [k, x] of Object.entries(v)) walkRedaction(x, `${at}/${k}`, textual);
  };
  const choiceVals = new Map<string, Set<string>>();
  if (preset) for (const o of (preset.options as Obj[] | undefined) ?? []) if (o.type === 'choice') choiceVals.set(o.id as string, new Set(((o.choices as Obj[]) ?? []).map((x) => x.value as string)));
  const optionMap = (m: unknown, at: string): void => {
    if (!isObj(m)) return;
    for (const [k, v] of Object.entries(m)) {
      const keep = choiceVals.get(k);
      const each = (x: unknown, p: string): void => {
        if (typeof x === 'string' && keep?.has(x)) return;
        if (Array.isArray(x)) return x.forEach((y, i) => each(y, `${p}/${i}`));
        walkRedaction(x, p, true);
      };
      if (!preset && !includesText) continue;
      each(v, `${at}/${k}`);
    }
  };
  if (!includesText && !preset) skipped.push({ check: 'redaction (options, selections, opt reads)', why: 'needs the preset to tell kept choice values from texts (critic P9)' });
  walkRedaction(run.start_state, '/run/start_state', true);
  turns.forEach((t, i) => {
    const at = `/turns/${i}`;
    if (isObj(t.gen)) walkRedaction(t.gen.speaker, `${at}/gen/speaker`, true);
    optionMap(t.selections, `${at}/selections`);
    const a = t.assembly as Obj | undefined;
    if (a) {
      optionMap(a.options, `${at}/assembly/options`);
      for (const k of ['snapshot', 'staged'] as const) walkRedaction(a[k], `${at}/assembly/${k}`, true);
      ((a.messages as Obj[]) ?? []).forEach((m, k) => walkRedaction(m.content, `${at}/assembly/messages/${k}/content`, true));
      ((a.reads as Obj[]) ?? []).forEach((r, k) => {
        const opt = typeof r.path === 'string' ? /^opt\.([^.[\]]+)/.exec(r.path)?.[1] : undefined;
        if (opt !== undefined) {
          if (preset) optionMap({ [opt]: r.value as Json }, `${at}/assembly/reads/${k}/value`);
          return;
        }
        walkRedaction(r.value, `${at}/assembly/reads/${k}/value`, true);
      });
      ((a.writes as Obj[]) ?? []).forEach((w, k) => walkRedaction(w.value, `${at}/assembly/writes/${k}/value`, true));
      ((a.draws as Obj[]) ?? []).forEach((d, k) => walkRedaction(d.result, `${at}/assembly/draws/${k}/result`, true));
      ((a.picks as Obj[]) ?? []).forEach((p, k) => walkRedaction(p.value, `${at}/assembly/picks/${k}/value`, true));
    }
    const c = t.commit as Obj | undefined;
    if (c) {
      for (const k of ['R', 'stored', 'display'] as const) if (!(k === 'R' && run.replayable === true)) walkRedaction(c[k], `${at}/commit/${k}`, true);
      ((c.captures as Obj[]) ?? []).forEach((cap, k) => {
        walkRedaction(cap.matches, `${at}/commit/captures/${k}/matches`, true);
        ((cap.ops as Obj[]) ?? []).forEach((op, j) => walkRedaction(op.value, `${at}/commit/captures/${k}/ops/${j}/value`, true));
      });
      if (isObj(c.commit)) {
        for (const part of ['template', 'captures'] as const) ((c.commit[part] as Obj[] | null) ?? []).forEach((op, j) => walkRedaction(op.value, `${at}/commit/commit/${part}/${j}/value`, true));
        walkRedaction(c.commit.picks, `${at}/commit/commit/picks`, true);
      }
      walkRedaction(c.state_after, `${at}/commit/state_after`, true);
      ((c.reads as Obj[]) ?? []).forEach((r, k) => {
        if (typeof r.path === 'string' && /^opt\./.test(r.path)) {
          if (preset) optionMap({ [/^opt\.([^.[\]]+)/.exec(r.path)![1]!]: r.value as Json }, `${at}/commit/reads/${k}/value`);
          return;
        }
        walkRedaction(r.value, `${at}/commit/reads/${k}/value`, true);
      });
    }
  });

  skipped.push({ check: 'state_drift', why: 'needs the chat that run.inputs.chat fingerprints (one turn, no earlier commit stage in the document)' });
  if (!records.includes('lore')) skipped.push({ check: 'accounting, delivery_mismatch, lore_origin', why: 'lore is not claimed' });
  if (!preset) skipped.push({ check: 'block_order, transform order', why: 'needs the preset' });
  skipped.push({ check: 'read_root (a source read outside a wrapper block)', why: 'not implemented in this experiment' });
  skipped.push({ check: 'transform_mismatch (target order: lore slots, then the path)', why: 'not implemented in this experiment; needs the lore input and the chat besides the preset' });
  return { findings, skipped };
}

function transformChecks(add: (check: string, at: string, message: string, reading?: string) => void, at: string, part: Obj, effects: string[], preset?: Obj): void {
  const records = (part.transforms as Obj[] | undefined) ?? [];
  const unmatched = (part.unmatched as string[] | undefined) ?? [];
  const wf = (part.when_false as Obj[] | undefined) ?? [];
  for (const u of unmatched) {
    if (records.some((r) => r.transform === u) || wf.some((w) => w.transform === u)) add('transform_mismatch', `${at}/unmatched`, `${u} is in unmatched and has a record or a when_false item`);
  }
  const keys = new Set<string>();
  for (const w of wf) {
    const k = `${String(w.transform)}|${String(w.effect)}`;
    if (keys.has(k)) add('transform_mismatch', `${at}/when_false`, `two when_false items share ${k}`);
    keys.add(k);
    if (!effects.includes(w.effect as string)) add('transform_mismatch', `${at}/when_false`, `a when_false item has effect ${String(w.effect)}, which the stage does not run`);
    const on = (w.on as Json[]) ?? [];
    const set = new Set(on.map((x) => canonicalJson(x)));
    if (set.size !== on.length) add('transform_mismatch', `${at}/when_false`, `${String(w.transform)} lists a target twice`);
    for (const r of records) if (r.transform === w.transform && r.effect === w.effect && set.has(canonicalJson(r.on))) add('transform_mismatch', `${at}/when_false`, `${String(w.transform)} has a record on a when_false target`);
  }
  if (preset) {
    const order = ((preset.transforms as Obj[] | undefined) ?? []).map((t) => t.id as string);
    const pos = (id: unknown): number => order.indexOf(id as string);
    for (let i = 1; i < unmatched.length; i++) if (pos(unmatched[i]) < pos(unmatched[i - 1])) add('transform_mismatch', `${at}/unmatched`, 'unmatched is not in document order');
    for (let i = 1; i < wf.length; i++) {
      const ea = effects.indexOf(wf[i - 1]!.effect as string);
      const eb = effects.indexOf(wf[i]!.effect as string);
      if (eb < ea || (eb === ea && pos(wf[i]!.transform) < pos(wf[i - 1]!.transform))) add('transform_mismatch', `${at}/when_false`, 'when_false is not in document order');
    }
    for (let i = 1; i < records.length; i++) {
      const a = records[i - 1]!;
      const b = records[i]!;
      if (eq(a.on, b.on) && a.effect === b.effect && pos(b.transform) < pos(a.transform)) add('transform_mismatch', `${at}/transforms`, 'records of one target are not in document order');
    }
  }
}

// ---------------------------------------------------------------------------------------------------- §6 compare

export type Difference = { member: string; a: unknown; b: unknown; note?: string };
export type TurnReport = { index: number; inputs_differ: Difference[]; decisions: Difference[]; decisions_follow_from_inputs: boolean; measured: Difference[] | 'not compared'; not_comparable: string[] };
export type CompareReport = {
  coverage: { compared: string[]; only_a: string[]; only_b: string[] };
  alignment: { turns: [number, number]; events: [number, number]; differ: boolean };
  run_inputs_differ: Difference[];
  run_decisions: Difference[];
  run_not_comparable: string[];
  turns: TurnReport[];
  first_divergence?: Difference;
};

// `run.cost` is not here: §6.1 "The counter" makes it an input only on a turn where it changed a decision (costMatters).
const RUN_INPUTS = ['preset', 'books', 'inputs', 'start_state', 'settings', 'seed', 'filter'];
const TURN_INPUTS = ['index', 'chat_length', 'generation', 'greeting_index', 'message_count', 'message_id', 'seed', 'target', 'reply', 'gen', 'clock', 'model', 'selections'];
const COMMIT_INPUTS = ['status', 'reason', 'R'];

/** Value equality under §6.3, with redaction objects; `key` lets the comparator digest plain texts. */
function compareValues(a: unknown, b: unknown, ctx: { keyA?: string; keyB?: string; key?: string }, path: string, out: Difference[], nc: string[]): void {
  const ra = isRedacted(a);
  const rb = isRedacted(b);
  if (ra || rb) {
    if (ra && rb) {
      if (a.$redacted.length !== b.$redacted.length) return void out.push({ member: path, a, b });
      if (a.$redacted.digest !== undefined && b.$redacted.digest !== undefined && ctx.keyA !== undefined && ctx.keyA === ctx.keyB) {
        if (a.$redacted.digest !== b.$redacted.digest) out.push({ member: path, a, b });
        return;
      }
      return void nc.push(path);
    }
    const [red, text] = ra ? [a as { $redacted: { length: number; digest?: string } }, b] : [b as { $redacted: { length: number; digest?: string } }, a];
    const plain = typeof text === 'string' ? text : isObj(text) ? canonicalJson(text) : undefined;
    if (plain !== undefined && plain.length !== red.$redacted.length) return void out.push({ member: path, a, b, note: 'lengths differ (critic N8: §6.3 calls this not comparable)' });
    if (plain !== undefined && ctx.key !== undefined && red.$redacted.digest !== undefined && keyId(ctx.key) === (ra ? ctx.keyA : ctx.keyB)) {
      if (`hmac-sha256:${hmacHex(ctx.key, plain)}` !== red.$redacted.digest) out.push({ member: path, a, b });
      return;
    }
    return void nc.push(path);
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return void out.push({ member: `${path} (length)`, a: a.length, b: b.length });
    a.forEach((x, i) => compareValues(x, b[i], ctx, `${path}/${i}`, out, nc));
    return;
  }
  if (isObj(a) && isObj(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === 'info') continue;
      if (!(k in a) || !(k in b)) {
        out.push({ member: `${path}/${k}`, a: a[k], b: b[k], note: 'absent in one trace' });
        continue;
      }
      compareValues(a[k], b[k], ctx, `${path}/${k}`, out, nc);
    }
    return;
  }
  if (!eq(a, b)) out.push({ member: path, a, b });
}

function diagKey(d: Obj): string {
  const data = isObj(d.data) ? d.data : {};
  const norm: Obj = {};
  for (const m of NORMATIVE_DATA[d.code as string] ?? []) if (data[m] !== undefined) norm[m] = data[m] as Json;
  return canonicalJson({ code: d.code, severity: d.severity, ref: d.ref ?? null, id: d.id ?? null, path: d.path ?? null, pos: d.pos ?? null, agent: d.agent ?? null, data: norm });
}

function compareDiagnostics(a: unknown, b: unknown, path: string, out: Difference[]): void {
  const ka = ((a as Obj[] | undefined) ?? []).map(diagKey).sort();
  const kb = ((b as Obj[] | undefined) ?? []).map(diagKey).sort();
  if (!eq(ka, kb)) out.push({ member: path, a: ka, b: kb, note: 'as a multiset over code, severity, ref, id, path, pos, agent and normative data (§6.3)' });
}

const MEASURED = new Set(['units', 'budget']);

/**
 * §6.1 "The counter": "`run.cost` is an input wherever it changed a decision: on a turn where either trace removed
 * messages (`removed` not empty), has a `trimmed` block, or has a lore `budget_cut` or `budget_overflowed` stop."
 */
function costMatters(t: Obj): boolean {
  const a = t.assembly as Obj | undefined;
  if (a && Array.isArray(a.removed) && a.removed.length > 0) return true;
  if (a && Array.isArray(a.blocks) && (a.blocks as Obj[]).some((b) => b.reason === 'trimmed')) return true;
  return Array.isArray(t.entries) && (t.entries as Obj[]).some((e) => e.reason === 'budget_cut' || e.reason === 'budget_overflowed');
}

/** The measured `units` of an assembly (kind `assembly.units`): per message, per block by id, per removal. */
function unitsOf(a: Obj): Obj {
  const list = (l: unknown): Json[] => ((l as Obj[] | undefined) ?? []).map((x) => (x.units ?? null) as Json);
  const blocks: Obj = {};
  for (const b of (a.blocks as Obj[] | undefined) ?? []) if (b.units !== undefined) blocks[b.id as string] = b.units as Json;
  return { messages: list(a.messages), blocks, removed: list(a.removed) };
}

/** §6.2 on two documents. `key` (optional) lets the comparator compute digests of plain texts (§6.3). */
export function compare(A: Obj, B: Obj, key?: string): CompareReport {
  const recA = (((A.producer as Obj | undefined)?.records as string[] | undefined) ?? ['lore']);
  const recB = (((B.producer as Obj | undefined)?.records as string[] | undefined) ?? ['lore']);
  const compared = recA.filter((k) => recB.includes(k));
  const has = (k: string): boolean => compared.includes(k);
  const runA = (A.run ?? {}) as Obj;
  const runB = (B.run ?? {}) as Obj;
  const ctx = { keyA: (runA.redaction as Obj | undefined)?.key_id as string | undefined, keyB: (runB.redaction as Obj | undefined)?.key_id as string | undefined, ...(key !== undefined ? { key } : {}) };
  const turnsA = (A.turns as Obj[]) ?? [];
  const turnsB = (B.turns as Obj[]) ?? [];
  const evA = (A.events as Obj[] | undefined) ?? [];
  const evB = (B.events as Obj[] | undefined) ?? [];
  const report: CompareReport = {
    coverage: { compared, only_a: recA.filter((k) => !recB.includes(k)), only_b: recB.filter((k) => !recA.includes(k)) },
    alignment: { turns: [turnsA.length, turnsB.length], events: [evA.length, evB.length], differ: turnsA.length !== turnsB.length || evA.length !== evB.length },
    run_inputs_differ: [],
    run_decisions: [],
    run_not_comparable: [],
    turns: [],
  };
  const nc = report.run_not_comparable;
  for (const k of RUN_INPUTS) {
    if (runA[k] === undefined && runB[k] === undefined) continue;
    if (runA[k] === undefined || runB[k] === undefined) report.run_inputs_differ.push({ member: `/run/${k}`, a: runA[k], b: runB[k], note: 'absent in one trace (critic N4: §6 does not say how "not recorded" compares)' });
    else compareValues(runA[k], runB[k], ctx, `/run/${k}`, report.run_inputs_differ, nc);
  }
  compareDiagnostics(runA.diagnostics, runB.diagnostics, '/run/diagnostics', report.run_decisions);
  const sameCost = eq(runA.cost, runB.cost);
  const n = Math.min(turnsA.length, turnsB.length);
  for (let i = 0; i < n; i++) {
    const ta = turnsA[i]!;
    const tb = turnsB[i]!;
    const tr: TurnReport = { index: i, inputs_differ: [], decisions: [], decisions_follow_from_inputs: false, measured: [], not_comparable: [] };
    const at = `/turns/${i}`;
    if (costMatters(ta) || costMatters(tb)) {
      if (runA.cost === undefined || runB.cost === undefined) {
        if (runA.cost !== undefined || runB.cost !== undefined) tr.inputs_differ.push({ member: '/run/cost', a: runA.cost, b: runB.cost, note: `absent in one trace; an input on turn ${i} (§6.1 "The counter")` });
      } else compareValues(runA.cost, runB.cost, ctx, '/run/cost', tr.inputs_differ, tr.not_comparable);
    }
    for (const k of TURN_INPUTS) {
      if (ta[k] === undefined && tb[k] === undefined) continue;
      if (ta[k] === undefined || tb[k] === undefined) tr.inputs_differ.push({ member: `${at}/${k}`, a: ta[k], b: tb[k], note: 'absent in one trace (critic N4)' });
      else compareValues(ta[k], tb[k], ctx, `${at}/${k}`, tr.inputs_differ, tr.not_comparable);
    }
    const ca = ta.commit as Obj | undefined;
    const cb = tb.commit as Obj | undefined;
    if (has('commit') && ca && cb) for (const k of COMMIT_INPUTS) {
      if (ca[k] === undefined && cb[k] === undefined) continue;
      compareValues(ca[k], cb[k], ctx, `${at}/commit/${k}`, tr.inputs_differ, tr.not_comparable);
    }
    tr.decisions_follow_from_inputs = tr.inputs_differ.length > 0 || report.run_inputs_differ.length > 0 || report.alignment.differ;
    // Decisions.
    if (!eq(ta.status ?? 'ok', tb.status ?? 'ok')) tr.decisions.push({ member: `${at}/status`, a: ta.status ?? 'ok', b: tb.status ?? 'ok' });
    compareDiagnostics(ta.diagnostics, tb.diagnostics, `${at}/diagnostics`, tr.decisions);
    const aa = ta.assembly as Obj | undefined;
    const ab = tb.assembly as Obj | undefined;
    const measured: Difference[] = [];
    const stripMeasured = (v: unknown, p: string): unknown => {
      if (Array.isArray(v)) return v.map((x, j) => stripMeasured(x, `${p}/${j}`));
      if (!isObj(v)) return v;
      const o: Obj = {};
      for (const [k, x] of Object.entries(v)) {
        if (k === 'info') continue;
        if (MEASURED.has(k) && (k === 'units' || p.endsWith('/assembly'))) continue;
        o[k] = stripMeasured(x, `${p}/${k}`) as Json;
      }
      return o;
    };
    if (has('assembly') && aa && ab) {
      const members = ['options', 'snapshot', 'blocks', 'messages', 'writes', 'draws', 'picks', 'staged', 'removed', ...(has('assembly.reads') ? ['reads'] : []), ...(has('assembly.transforms') ? ['transforms', 'unmatched', 'when_false'] : [])];
      for (const k of members) {
        const p = `${at}/assembly/${k}`;
        if (k === 'blocks') {
          const byId = (l: unknown) => new Map(((l as Obj[]) ?? []).map((b) => [b.id as string, b]));
          const ma = byId(aa.blocks);
          const mb = byId(ab.blocks);
          for (const id of new Set([...ma.keys(), ...mb.keys()])) compareValues(stripMeasured(ma.get(id), p), stripMeasured(mb.get(id), p), ctx, `${p}[id=${id}]`, tr.decisions, tr.not_comparable);
          continue;
        }
        compareValues(stripMeasured(aa[k], p), stripMeasured(ab[k], p), ctx, p, tr.decisions, tr.not_comparable);
      }
      compareDiagnostics(aa.diagnostics, ab.diagnostics, `${at}/assembly/diagnostics`, tr.decisions);
      if (has('assembly.units')) {
        compareValues(aa.budget, ab.budget, ctx, `${at}/assembly/budget`, measured, tr.not_comparable);
        compareValues(unitsOf(aa), unitsOf(ab), ctx, `${at}/assembly/(units)`, measured, tr.not_comparable);
      }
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
        compareValues(va, vb, ctx, `${at}/commit/${k}`, tr.decisions, tr.not_comparable);
      }
      compareDiagnostics(ca.diagnostics, cb.diagnostics, `${at}/commit/diagnostics`, tr.decisions);
    }
    tr.measured = sameCost && eq(ta.cost_scale, tb.cost_scale) ? measured : 'not compared';
    report.turns.push(tr);
  }
  const first = [...report.run_inputs_differ, ...report.turns.flatMap((t) => [...t.inputs_differ, ...t.decisions])][0];
  if (first) report.first_divergence = first;
  return report;
}
