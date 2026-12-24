// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles. The re-check's schema and case probes, kept as one tool (ported from the review's scratch scripts):
//   mutations       single-member mutations of the two published examples (Lantern, and the Harbor Town example
//                   relabelled 0.3), each with the draft schema's verdict: what the schema accepts or rejects that the
//                   text says otherwise about;
//   defs            single records validated against one `$defs` entry of the schema (records the examples never hold);
//   cases-shape     every `expect` item of a cases directory against the schema's record definition for that member
//                   (Annex A's alias `level` → `severity`), plus every `null` an expected item holds (N-1);
//   example-expect  the Lantern case's `expect` against the published full example, member by member (FORMAT's
//                   conventions: listed fields only, blocks by id, the diagnostics union).
// Read-only; prints one line per probe. The verdicts are the schema's, not the text's: read them against the spec.
//
//   bun tools/trace03/schema-probes.ts <mutations|defs|cases-shape|example-expect|all> --draft <extract root>
//                                      [--cases <dir>]
//
// <extract root> holds the draft tree (schemas/trace/0.3/schema.json, examples/trace, tests/preset/cases).

import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

type Any = any; // probes poke arbitrary members
type Validate = ((d: unknown) => boolean) & { errors?: Array<{ instancePath: string; message?: string }> | null };
type AjvInstance = { addSchema(s: unknown): void; getSchema(ref: string): Validate | undefined; compile(s: unknown): Validate; errorsText(e: unknown): string };
type AjvCtor = new (o: object) => AjvInstance;

const requireFromRoot = createRequire(resolve(import.meta.dir, '../../package.json'));
const Ajv2020 = (requireFromRoot('ajv/dist/2020') as { default: AjvCtor }).default;

const argv = process.argv.slice(2);
const mode = argv[0];
const opt = (name: string): string | undefined => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const draft = opt('--draft');
if (draft === undefined || mode === undefined || !['mutations', 'defs', 'cases-shape', 'example-expect', 'all'].includes(mode)) {
  console.error('usage: bun tools/trace03/schema-probes.ts <mutations|defs|cases-shape|example-expect|all> --draft <extract root> [--cases <dir>]');
  process.exit(2);
}
const casesDir = opt('--cases') ?? join(draft, 'tests/preset/cases');
const load = (p: string): Any => JSON.parse(readFileSync(join(draft, p), 'utf8'));
const schema = load('schemas/trace/0.3/schema.json');
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(schema);
const ID = String(schema.$id);
const V = ajv.getSchema(ID)!;
const def = (name: string): Validate | undefined => ajv.getSchema(`${ID}#/$defs/${name}`);
const at = (pointer: string): Validate | undefined => ajv.getSchema(`${ID}#${pointer}`);
const errs = (f: Validate, n = 2): string => (f.errors ?? []).slice(0, n).map((e) => `${e.instancePath} ${e.message ?? ''}`).join(' | ');

// ---------------------------------------------------------------------------------------------------- mutations

function mutations(): void {
  const lantern = load('examples/trace/lantern-turn.json');
  const harbor = { ...load('examples/trace/harbor-town.json'), version: '0.3' };
  const t0 = (d: Any): Any => d.turns[0];
  const list: Array<[string, Any, (d: Any) => void]> = [
    ['lantern: records absent, no policy (claims lore by default)', lantern, (d) => delete d.producer.records],
    ['lantern: records + "lore", no policy', lantern, (d) => d.producer.records.push('lore')],
    ['lantern: records without lore, policy present', lantern, (d) => (d.producer.policy = 'portable')],
    ['lantern: turn has assembly and prompt', lantern, (d) => (t0(d).prompt = { messages: [], diagnostics: [] })],
    ['lantern: prompt only, with a {block} origin message', lantern, (d) => { t0(d).prompt = { messages: [t0(d).assembly.messages[0]], diagnostics: [] }; delete t0(d).assembly; }],
    ['lantern: assembly message with {native} origin', lantern, (d) => (t0(d).assembly.messages[0].origin = { native: 'sys' })],
    ['lantern: unavailable turn with a prompt', lantern, (d) => { const t = t0(d); t.status = 'unavailable'; t.diagnostics = []; delete t.assembly; delete t.commit; t.prompt = { messages: [], diagnostics: [] }; }],
    ['lantern: seed "042"', lantern, (d) => (t0(d).seed = '042')],
    ['lantern: seed 2^64 (20 digits)', lantern, (d) => (t0(d).seed = '18446744073709551616')],
    ['lantern: seed 21 digits', lantern, (d) => (t0(d).seed = '100000000000000000000')],
    ['lantern: message_id ""', lantern, (d) => (t0(d).message_id = '')],
    ['lantern: requested_target ""', lantern, (d) => (t0(d).requested_target = '')],
    ['lantern: commit.reasoning absent', lantern, (d) => delete t0(d).commit.reasoning],
    ['lantern: reasoning {R:"x", stored:null, display:null}', lantern, (d) => (t0(d).commit.reasoning = { R: 'x', stored: null, display: null })],
    ['lantern: old removal {kind:history, id}', lantern, (d) => (t0(d).assembly.removed = [{ kind: 'history', id: 'm0' }])],
    ['lantern: range removal {kind:history, from, to, count}', lantern, (d) => (t0(d).assembly.removed = [{ kind: 'history', from: 'm0', to: 'm1', count: 2, units: 10 }])],
    ['lantern: old unmatched ["x"]', lantern, (d) => (t0(d).assembly.unmatched = ['sign_prompt_trim'])],
    ['lantern: unmatched with info', lantern, (d) => (t0(d).assembly.unmatched = [{ transform: 'x', effect: 'prompt', info: {} }])],
    ['lantern: settings.state_level "S3"', lantern, (d) => (d.run.settings.state_level = 'S3')],
    ['lantern: settings without context_limit', lantern, (d) => delete d.run.settings.context_limit],
    ['lantern: run.start_state absent', lantern, (d) => delete d.run.start_state],
    ['lantern: digest upper-case hex', lantern, (d) => (t0(d).gen.speaker = { $redacted: { length: 4, digest: `hmac-sha256:${'A'.repeat(64)}` } })],
    ['lantern: digest sha256:<64>', lantern, (d) => (t0(d).gen.speaker = { $redacted: { length: 4, digest: `sha256:${'a'.repeat(64)}` } })],
    ['lantern: held-pick read with keys', lantern, (d) => t0(d).assembly.reads.push({ block: 'greeting_rule', unit: 'content', pick: 'k', keys: ['a'], value: 1, pos: { line: 1, col: 1, offset: 0 } })],
    ['lantern: read with keys []', lantern, (d) => (t0(d).assembly.reads[0].keys = [])],
    ['lantern: turn.preset', lantern, (d) => (t0(d).preset = { id: 'x', digest: 'sha256:00' })],
    ['lantern: send event', lantern, (d) => (d.events = [{ seq: 2, kind: 'send', message_id: 'm3', sent: 'a', stored: 'a', diagnostics: [] }])],
    ['lantern: hide event', lantern, (d) => (d.events = [{ seq: 2, kind: 'hide', message_id: 'm3', hidden: true }])],
    ['lantern: reprocess before null, text', lantern, (d) => (d.events = [{ seq: 2, kind: 'reprocess', message_id: 'm2', text: 't', captures: [], before: null, after: null, diagnostics: [] }])],
    ['lantern: includes_keys "no"', lantern, (d) => (d.run.includes_keys = 'no')],
    ['lantern: generation preview with a commit stage', lantern, (d) => (t0(d).generation = 'preview')],
    ['lantern: records claim prompt beside assembly', lantern, (d) => d.producer.records.push('prompt')],
    ['lantern: settings without state_level', lantern, (d) => delete d.run.settings.state_level],
    ['lantern: assembly without reads', lantern, (d) => delete t0(d).assembly.reads],
    ['lantern: events and a turn without seq', lantern, (d) => { d.events = [{ seq: 2, kind: 'delete', message_id: 'm1' }]; delete t0(d).seq; }],
    ['lantern: a digest under method length', lantern, (d) => { d.run.redaction = { method: 'length' }; t0(d).commit.stored = { $redacted: { length: 3, digest: `hmac-sha256:${'0'.repeat(64)}` } }; }],
    ['harbor 0.3: matched_keys redacted, includes_keys false', harbor, (d) => { d.run.includes_keys = false; const e = d.turns.flatMap((t: Any) => t.entries ?? []).find((x: Any) => x.matched_keys); e.matched_keys = [{ $redacted: { length: 3 } }]; }],
    ['harbor 0.3: Book.name redacted', harbor, (d) => (d.run.books[0].name = { $redacted: { length: 3 } })],
    ['harbor 0.3: implements.lore.profile core', harbor, (d) => (d.producer.implements = { lore: { profile: 'core' } })],
    ['harbor 0.3: policy removed', harbor, (d) => delete d.producer.policy],
    ['harbor 0.3: Decision with info', harbor, (d) => (d.turns[0].entries[0].info = { x: 1 })],
  ];
  for (const [name, src, mut] of list) {
    const d = structuredClone(src);
    mut(d);
    const ok = V(d);
    console.log(`${ok ? 'VALID  ' : 'INVALID'}  ${name}${ok ? '' : `  <- ${errs(V)}`}`);
  }
}

// ---------------------------------------------------------------------------------------------------- defs

function defs(): void {
  const committed = { status: 'committed', R: 'x', captures: [], stripped: [], commit: { template: [], picks: {}, captures: [] }, state_after: { chat: {}, picks: {} }, stored: 'x', display: 'x' };
  const list: Array<[string, string, unknown]> = [
    ['Decision delivered without pass/matched_keys', 'Decision', { ref: { binding: 'b', entry: 'e' }, result: 'delivered', via: 'key', placement: { requested: { anchor: 'after_character' }, status: 'bound', delivery: 0 } }],
    ['Decision match stop without matched_keys', 'Decision', { ref: { binding: 'b', entry: 'e' }, result: 'stopped', stopped_at: 'match', reason: 'no_key_match', pass: 0 }],
    ['Decision budget_cut with group', 'Decision', { ref: { binding: 'b', entry: 'e' }, result: 'stopped', stopped_at: 'admission', reason: 'budget_cut', via: 'key', pass: 0, matched_keys: ['x'], cost: { units: 3 }, group: { name: 'g' } }],
    ['Capture ran:false with matches, no_match false, ops', 'CaptureRecord', { id: 'c', ran: false, no_match: false, matches: ['x'], ranges: [[5, 2]], ops: [{ op: 'set', var: 'chat.x', value: 1 }] }],
    ['Range [5,2]', 'Range', [5, 2]],
    ['Origin native in an assembly message', 'MessageRecord', { index: 0, role: 'system', content: 'x', origin: { native: 'sys' } }],
    ['Unmatched with info', 'Unmatched', { transform: 't', effect: 'prompt', info: {} }],
    ['agent_run event with info', 'Event', { seq: 1, kind: 'agent_run', run: {}, info: {} }],
    ['turn.target ""', 'Turn', { index: 0, chat_length: 0, generation: 'swipe', target: '' }],
    ['Unavailable turn with a prompt', 'Turn', { index: 0, chat_length: 0, generation: 'normal', status: 'unavailable', diagnostics: [], prompt: { messages: [], diagnostics: [] } }],
    ['Discarded commit with reasoning stored', 'CommitStage', { status: 'discarded', reason: 'failed', R: null, captures: [], stripped: [], commit: null, state_after: { chat: {}, picks: {} }, stored: null, display: null, reasoning: { R: 'r', stored: 's', display: 'd' }, diagnostics: [] }],
    ['Committed commit with reasoning {R:null, …}', 'CommitStage', { ...committed, reasoning: { R: null, stored: null, display: null }, diagnostics: [] }],
    ['quiet turn committed', 'Turn', { index: 0, chat_length: 0, generation: 'quiet', reply: { message_id: 'm' }, commit: { ...committed, reasoning: null, diagnostics: [] } }],
    ['normal turn with target "m1"', 'Turn', { index: 0, chat_length: 0, generation: 'normal', target: 'm1' }],
    ['TransformRecord on lore, input assistant, effect display', 'TransformRecord', { transform: 't', effect: 'display', input: 'assistant', on: { lore: { binding: 'b', entry: 'e' } }, result: 'matched', matches: 1 }],
  ];
  for (const [name, d, x] of list) {
    const f = def(d);
    if (!f) {
      console.log(`no $defs/${d}  ${name}`);
      continue;
    }
    console.log(`${f(x) ? 'ACCEPTS' : 'rejects'}  ${name}${f.errors ? `  :: ${ajv.errorsText(f.errors).slice(0, 150)}` : ''}`);
  }
}

// ---------------------------------------------------------------------------------------------------- cases-shape

function casesShape(): void {
  const itemDef: Record<string, string> = { blocks: 'BlockRecord', captures: 'CaptureRecord', draws: 'DrawRecord', messages: 'MessageRecord', picks: 'PickRecord', writes: 'WriteRecord', diagnostics: 'Diagnostic' };
  const out: string[] = [];
  const nulls: string[] = [];
  for (const f of readdirSync(casesDir).filter((x) => x.endsWith('.json')).sort()) {
    const c = JSON.parse(readFileSync(join(casesDir, f), 'utf8')) as Any;
    const e = c.expect;
    if (!e) {
      out.push(`${f}: no expect`);
      continue;
    }
    for (const [m, v] of Object.entries(e) as Array<[string, Any]>) {
      if (itemDef[m]) {
        (v as Any[]).forEach((it, i) => {
          for (const [k, val] of Object.entries(it)) {
            if (k === 'reading') continue;
            const kk = m === 'diagnostics' && k === 'level' ? 'severity' : k;
            if (val === null) nulls.push(`${f} /expect/${m}/${i}/${k} = null`);
            const s = at(`/$defs/${itemDef[m]}/properties/${kk}`);
            if (!s) out.push(`${f} /expect/${m}/${i}/${k}: not a member of ${itemDef[m]}`);
            else if (val !== null && !s(val)) out.push(`${f} /expect/${m}/${i}/${k}: ${JSON.stringify(val).slice(0, 80)} fails ${itemDef[m]}.${kk}: ${ajv.errorsText(s.errors)}`);
          }
        });
      } else if (m === 'removed') {
        const s = def('Removal')!;
        (v as Any[]).forEach((it, i) => {
          if (!s(it)) out.push(`${f} /expect/removed/${i}: ${JSON.stringify(it)} fails Removal`);
        });
      } else if (['snapshot', 'staged', 'state_after'].includes(m)) {
        const s = def('State')!;
        if (!s(v)) out.push(`${f} /expect/${m}: fails State: ${ajv.errorsText(s.errors)}`);
      } else if (m === 'commit') {
        if (v === null) {
          nulls.push(`${f} /expect/commit = null (reply.status=${c.reply?.status}, gen=${c.gen?.type})`);
          continue;
        }
        const s = def('Commit')!;
        if (!s(v)) out.push(`${f} /expect/commit: fails Commit: ${ajv.errorsText(s.errors)}`);
        const walk = (x: unknown, p: string): void => {
          if (x === null) nulls.push(`${f} /expect/commit${p} = null`);
          else if (typeof x === 'object') for (const [k, y] of Object.entries(x as object)) walk(y, `${p}/${k}`);
        };
        walk(v, '');
      } else if (m === 'stored' || m === 'display') {
        if (v === null) nulls.push(`${f} /expect/${m} = null (reply.status=${c.reply?.status}, gen=${c.gen?.type})`);
        else if (typeof v !== 'string') out.push(`${f} /expect/${m}: not a string`);
      } else if (m === 'options') {
        if (typeof v !== 'object') out.push(`${f} /expect/options: not an object`);
      } else if (m === 'turn') {
        out.push(`${f} /expect/turn: present (FORMAT; a runner without a trace-part comparator reports the case as not run)`);
      } else out.push(`${f} /expect/${m}: unknown member`);
    }
  }
  console.log(out.join('\n') || 'no shape problems');
  console.log('--- nulls');
  console.log(nulls.join('\n') || '(none)');
}

// ---------------------------------------------------------------------------------------------------- example-expect

function exampleExpect(): void {
  const c = JSON.parse(readFileSync(join(casesDir, 'lantern.case.json'), 'utf8')).expect as Any;
  const t = load('examples/trace/lantern-turn.json');
  const T = t.turns[0];
  const A = T.assembly;
  const C = T.commit;
  const eq = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  let diffs = 0;
  const say = (s: string): void => {
    diffs++;
    console.log(s);
  };
  const sub = (exp: Any, got: Any, p: string): void => {
    for (const [k, v] of Object.entries(exp) as Array<[string, Any]>) {
      if (k === 'reading') continue;
      if (v === null && got?.[k] === undefined) continue;
      if (k === 'pos' && v && typeof v === 'object') {
        for (const [kk, vv] of Object.entries(v)) if (got?.pos?.[kk] !== vv) say(`DIFF ${p}/pos/${kk}`);
        continue;
      }
      if (!eq(v, got?.[k])) say(`DIFF ${p}/${k} ${JSON.stringify(v).slice(0, 80)} ${JSON.stringify(got?.[k]).slice(0, 80)}`);
    }
  };
  for (const m of ['draws', 'writes', 'picks', 'removed', 'captures']) {
    const g = (m === 'captures' ? C : A)[m] as Any[];
    if (c[m] && c[m].length !== g.length) say(`LEN ${m} expected ${c[m].length}, example ${g.length}`);
    (c[m] ?? []).forEach((it: Any, i: number) => sub(it, g[i], `${m}/${i}`));
  }
  (c.blocks ?? []).forEach((b: Any) => {
    const g = (A.blocks as Any[]).filter((x) => x.id === b.id);
    if (g.length !== 1) say(`BLOCK id count ${b.id} ${g.length}`);
    sub(b, g[0], `blocks/${b.id}`);
  });
  if ((c.messages ?? []).length !== A.messages.length) say('LEN messages');
  (c.messages ?? []).forEach((m: Any, i: number) => sub(m, A.messages[i], `messages/${i}`));
  for (const m of ['options', 'snapshot', 'staged']) if (c[m] && !eq(c[m], A[m])) say(`DIFF ${m}`);
  for (const m of ['commit', 'state_after', 'stored', 'display']) if (m in c && !eq(c[m], C[m])) say(`DIFF ${m}`);
  const diags = [...(t.run.diagnostics ?? []), ...(T.diagnostics ?? []), ...A.diagnostics, ...C.diagnostics];
  console.log(`diagnostics union ${diags.length}, expected ${(c.diagnostics ?? []).length}`);
  console.log(`blocks expected ${(c.blocks ?? []).length} of ${A.blocks.length}; ${diffs} difference(s)`);
}

const run: Record<string, () => void> = { mutations, defs, 'cases-shape': casesShape, 'example-expect': exampleExpect };
for (const [name, f] of Object.entries(run)) {
  if (mode !== 'all' && mode !== name) continue;
  if (mode === 'all') console.log(`=== ${name}`);
  f();
}
