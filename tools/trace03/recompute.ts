// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles. An independent recomputation of the draft's two Lantern examples, written from the spec text and
// sharing no code with map.ts or src/ (its own RFC 8785 writer, its own §3.7 redaction), so that it can check both the
// examples and the mapper:
// - the digests of `run.inputs` and `run.preset.digest` (§2.2, Annex A) from the case and the preset;
// - the shareable form of §3.7 applied to the full example under the published test key, compared with the published
//   redacted example (every difference listed, and the redaction objects counted by place).
// Uses only the published test key `mors-trace-0.3-test-key-not-secret`.
//
//   bun tools/trace03/recompute.ts --draft <extract root> [--case <case.json>] [--json]
//
// <extract root> holds the draft tree (tests/preset/cases, examples/preset, examples/trace). --case defaults to
// tests/preset/cases/lantern.case.json in it.

import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type J = null | boolean | number | string | J[] | { [k: string]: J };
type O = { [k: string]: J };

/** RFC 8785, written fresh: keys by UTF-16 code units, ECMAScript numbers, JSON string escaping. */
export function jcs(v: J): string {
  if (v === null || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('non-finite number');
    return JSON.stringify(v);
  }
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(jcs).join(',')}]`;
  const ks = Object.keys(v).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${ks.map((k) => `${JSON.stringify(k)}:${jcs(v[k]!)}`).join(',')}}`;
}

const TEST_KEY = Buffer.from('mors-trace-0.3-test-key-not-secret', 'ascii');
const sha = (s: string): string => `sha256:${createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex')}`;
const hm = (s: string): string => createHmac('sha256', TEST_KEY).update(Buffer.from(s, 'utf8')).digest('hex');
const fixSurrogates = (s: string): string => s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�');
const isO = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---------------------------------------------------------------------------------------------------- arguments

const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const root = opt('--draft');
if (root === undefined) {
  console.error('usage: bun tools/trace03/recompute.ts --draft <extract root> [--case <case.json>] [--json]');
  process.exit(2);
}
const load = (p: string): J => JSON.parse(readFileSync(p, 'utf8')) as J;
const caseDoc = load(opt('--case') ?? join(root, 'tests/preset/cases/lantern.case.json')) as O;
const preset = load(join(root, 'examples/preset/lantern.json')) as O;
const full = load(join(root, 'examples/trace/lantern-turn.json')) as O;
const pub = load(join(root, 'examples/trace/lantern-turn.redacted.json')) as O;

// ---------------------------------------------------------------------------------------------------- digests

const digests: Array<{ example: string; name: string; match: boolean; published: string | null; recomputed: string }> = [];
for (const [label, t] of [['lantern-turn.json', full], ['lantern-turn.redacted.json', pub]] as const) {
  const run = t.run as O;
  const want: Record<string, string | undefined> = { ...(run.inputs as Record<string, string>), preset: (run.preset as O).digest as string };
  const got: Record<string, string> = {};
  for (const k of ['card', 'persona', 'lore', 'global', 'author_note', 'memory', 'channels', 'group']) got[k] = sha(jcs(caseDoc[k] ?? null));
  got.chat = sha(jcs(caseDoc.history ?? null));
  got.preset = sha(jcs(preset));
  for (const k of new Set([...Object.keys(want), ...Object.keys(got)])) digests.push({ example: label, name: k, match: want[k] === got[k], published: want[k] ?? null, recomputed: got[k] ?? '-' });
}

// ---------------------------------------------------------------------------------------------------- §3.7 redaction

const made: string[] = [];
const red = (text: string, where: string): O => {
  const t = fixSurrogates(text);
  made.push(where);
  return { $redacted: { length: t.length, digest: `hmac-sha256:${hm(t)}` } };
};
const value = (v: J, where: string): J => {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return red(v, where);
  if (Array.isArray(v)) return v.map((x, i) => value(x, `${where}/${i}`));
  return red(jcs(v), `${where} (map)`);
};
const choice = new Map(((preset.options as O[] | undefined) ?? []).filter((o) => o.type === 'choice').map((o) => [o.id as string, new Set((o.choices as O[]).map((c) => c.value as string))]));
const declared = (id: string, v: J): boolean => {
  const ch = choice.get(id);
  if (!ch) return false;
  return (typeof v === 'string' && ch.has(v)) || (Array.isArray(v) && v.every((x) => typeof x === 'string' && ch.has(x)));
};
const optVal = (id: string, v: J, where: string): J => (declared(id, v) ? v : value(v, where));
const structOpts = (m: J, where: string): J => Object.fromEntries(Object.entries(m as O).map(([k, v]) => [k, optVal(k, v, `${where}/${k}`)]));
const structMap = (m: J, where: string): J => Object.fromEntries(Object.entries(m as O).map(([k, v]) => [k, value(v, `${where}/${k}`)]));
const state = (s: J, where: string): J => ({ ...(s as O), chat: structMap((s as O).chat!, `${where}/chat`), picks: structMap((s as O).picks!, `${where}/picks`) });
const PLAIN_READ = /^(gen\.type|gen\.group)$|^(model|time)([.[]|$)/;
const read = (r: O, where: string): O => {
  const out: O = { ...r };
  if (typeof r.path === 'string') {
    const m = /^opt\.([A-Za-z0-9_-]+)/.exec(r.path);
    if (m && choice.has(m[1]!)) {
      if (!declared(m[1]!, r.value!)) out.value = value(r.value!, `${where}/value`);
    } else if (!PLAIN_READ.test(r.path) && 'value' in r) out.value = value(r.value!, `${where}/value`);
    if (Array.isArray(r.keys)) out.keys = r.keys.map((k, i) => red(k as string, `${where}/keys/${i}`));
  } else if ('value' in r) out.value = value(r.value!, `${where}/value`);
  return out;
};
const ops = (l: J, where: string): J => (l as O[]).map((o, i) => ('value' in o ? { ...o, value: value(o.value!, `${where}/${i}/value`) } : o));
const textOrNull = (t: J, where: string): J => (t === null ? null : red(t as string, where));

const e = structuredClone(full) as O;
const er = e.run as O;
const fr = full.run as O;
Object.assign(er, { includes_text: false, includes_titles: false, includes_keys: false, narrator: 'omitted', replayable: false, redaction: { method: 'hmac-sha256', key_id: hm('mors.trace.key_id').slice(0, 16) } });
er.start_state = state(fr.start_state!, '/run/start_state');
er.books = ((fr.books as O[] | undefined) ?? []).map((b, i) => ({ ...b, ...(typeof b.name === 'string' ? { name: red(b.name, `/run/books/${i}/name`) } : {}) }));
e.turns = (full.turns as O[]).map((t, ti) => {
  const P = `/turns/${ti}`;
  const o = structuredClone(t);
  if (isO(t.gen) && typeof t.gen.speaker === 'string') (o.gen as O).speaker = red(t.gen.speaker, `${P}/gen/speaker`);
  if (t.selections) o.selections = structOpts(t.selections, `${P}/selections`);
  for (const k of ['entries', 'deliveries', 'events']) if (Array.isArray(t[k]) && (t[k] as J[]).length > 0) throw new Error(`not handled: ${k}`);
  const a = t.assembly as O | undefined;
  if (a) {
    const A = `${P}/assembly`;
    const oa = o.assembly as O;
    oa.options = structOpts(a.options!, `${A}/options`);
    oa.snapshot = state(a.snapshot!, `${A}/snapshot`);
    oa.staged = state(a.staged!, `${A}/staged`);
    oa.messages = (a.messages as O[]).map((m, i) => ({ ...m, content: red(m.content as string, `${A}/messages/${i}/content`) }));
    oa.reads = (a.reads as O[]).map((r, i) => read(r, `${A}/reads/${i}`));
    oa.writes = (a.writes as O[]).map((w, i) => ({ ...w, value: value(w.value!, `${A}/writes/${i}/value`) }));
    oa.draws = (a.draws as O[]).map((d, i) => ({ ...d, result: value(d.result!, `${A}/draws/${i}/result`) }));
    oa.picks = (a.picks as O[]).map((p, i) => ({ ...p, value: value(p.value!, `${A}/picks/${i}/value`) }));
    if ((a.diagnostics as J[]).length > 0) throw new Error('not handled: assembly diagnostics');
  }
  const c = t.commit as O | undefined;
  if (c) {
    const C = `${P}/commit`;
    const oc = o.commit as O;
    oc.R = textOrNull(c.R!, `${C}/R`);
    oc.stored = textOrNull(c.stored!, `${C}/stored`);
    oc.display = textOrNull(c.display!, `${C}/display`);
    if (isO(c.reasoning)) oc.reasoning = Object.fromEntries(Object.entries(c.reasoning).map(([k, v]) => [k, textOrNull(v, `${C}/reasoning/${k}`)]));
    oc.captures = (c.captures as O[]).map((x, i) => ({ ...x, matches: (x.matches as string[]).map((m, j) => red(m, `${C}/captures/${i}/matches/${j}`)), ops: ops(x.ops!, `${C}/captures/${i}/ops`) }));
    if (isO(c.commit)) oc.commit = { ...c.commit, template: ops(c.commit.template!, `${C}/commit/template`), picks: structMap(c.commit.picks!, `${C}/commit/picks`), captures: c.commit.captures === null ? null : ops(c.commit.captures!, `${C}/commit/captures`) };
    oc.state_after = state(c.state_after!, `${C}/state_after`);
    oc.reads = (c.reads as O[]).map((r, i) => read(r, `${C}/reads/${i}`));
    if ((c.diagnostics as J[]).length > 0) throw new Error('not handled: commit diagnostics');
  }
  return o;
});
e.extensions = pub.extensions!; // producer notes: informative

const diffs: Array<{ at: string; recomputed: string; published: string }> = [];
const cmp = (x: J | undefined, y: J | undefined, p: string): void => {
  if (JSON.stringify(x) === JSON.stringify(y)) return;
  if (x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y) && !('$redacted' in x) && !('$redacted' in y)) {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) cmp((x as O)[k], (y as O)[k], `${p}/${k}`);
  } else diffs.push({ at: p, recomputed: String(JSON.stringify(x)).slice(0, 160), published: String(JSON.stringify(y)).slice(0, 160) });
};
cmp(e, pub, '');
let published = 0;
const walk = (v: J): void => {
  if (v && typeof v === 'object') {
    if (!Array.isArray(v) && Object.keys(v).length === 1 && '$redacted' in v) {
      published++;
      return;
    }
    for (const x of Object.values(v)) walk(x);
  }
};
walk(pub);
const byPlace: Record<string, number> = {};
for (const w of made) {
  const k = w.replace(/\/\d+/g, '/#').replace(/\/(chat|picks|options|selections)\/[^/]+/g, '/$1/*').replace(/ \(map\)$/, '');
  byPlace[k] = (byPlace[k] ?? 0) + 1;
}
const report = {
  digests: { compared: digests.length, differ: digests.filter((d) => !d.match) },
  key_id: { recomputed: (er.redaction as O).key_id, published: ((pub.run as O).redaction as O | undefined)?.key_id ?? null },
  redaction_objects: { recomputed: made.length, published, by_place: byPlace },
  differences: diffs,
};
if (args.includes('--json')) process.stdout.write(`${JSON.stringify(report, null, 1)}\n`);
else {
  console.log(`digests: ${digests.length} compared, ${report.digests.differ.length} differ`);
  for (const d of report.digests.differ) console.log(`  DIFF ${d.example} ${d.name}: published ${d.published}, recomputed ${d.recomputed}`);
  console.log(`key_id: recomputed ${report.key_id.recomputed}, published ${report.key_id.published}`);
  console.log(`redaction objects: recomputed ${made.length}, published ${published}`);
  console.log(`differences recomputed vs published: ${diffs.length}`);
  for (const d of diffs) console.log(`  DIFF ${d.at}: ${d.recomputed} | ${d.published}`);
  for (const [k, v] of Object.entries(byPlace)) console.log(`  ${v}\t${k}`);
}
