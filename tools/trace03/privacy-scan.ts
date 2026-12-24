// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles. The re-check's privacy scan, kept as a tool: runs case files through map.ts in the full form and in
// the shareable form of §3.7 (the published test key only; `includes_keys: false`; also with `summarise_above: 256`)
// and reports, per run of cases:
// - leaks: a plain string of the shareable form equal to (or, for texts of 8 or more characters, containing) a text
//   the redaction replaced elsewhere in the same document;
// - known-plaintext pairs: a redaction object whose text stays plain in another member of the same document (anyone
//   can match its digest);
// - the plain string members by path (with up to four short samples), diagnostic `data` members left plain, strings
//   in `extensions`, diagnostic messages left, `[?]` read paths and read paths with a plain string key;
// - how many `run.inputs` digests are the digest of a trivial value (`null`, `{}`, `[]`, `""`) per input name.
// Samples come from the case files given (the draft's published cases); point it only at cases you may print.
//
//   bun tools/trace03/privacy-scan.ts <cases dir | case.json> [...]

import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson } from '../../src/explain/canonical.ts';
import { splitStringKeys, traceCaseFile, type Json, type Obj } from './map.ts';
const KEY = 'mors-trace-0.3-test-key-not-secret';
const dirs = process.argv.slice(2);
if (dirs.length === 0) {
  console.error('usage: bun tools/trace03/privacy-scan.ts <cases dir | case.json> [...]');
  process.exit(2);
}
const files: string[] = [];
for (const d of dirs) {
  if (d.endsWith('.json')) files.push(d);
  else for (const f of readdirSync(d).filter((x) => x.endsWith('.case.json'))) files.push(join(d, f));
}
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isRed = (v: unknown): boolean => isObj(v) && Object.keys(v).length === 1 && '$redacted' in v;
const norm = (p: string): string => p.replace(/\/\d+/g, '/#');

type Hit = { case: string; path: string; plain: string; secret: string; secretAt: string };
const leaks: Hit[] = [];
const pairs: Array<{ case: string; redactedAt: string; plainAt: string; value: string }> = [];
const plainTally = new Map<string, { n: number; cases: Set<string>; samples: Set<string> }>();
const extStrings = new Map<string, Set<string>>();
let docs = 0;
let redObjs = 0;
let msgs = 0;
let qkeys = 0;
let bracketPaths = 0;
const dataPlain = new Map<string, Set<string>>();
const errors: string[] = [];
let summarised = 0;
const trivial: Record<string, string> = {};
for (const v of ['null', '{}', '[]', '""']) trivial[`sha256:${createHash('sha256').update(v).digest('hex')}`] = v;
const inputDigests: Record<string, Record<string, number>> = {};

function leaves(v: Json, p: string, out: Array<[string, string]>): void {
  if (typeof v === 'string') out.push([p, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${p}/${i}`, out));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) leaves(x as Json, `${p}/${k}`, out);
}

/** The texts the redaction replaced: walk full and red in parallel. */
function secrets(full: Json, red: Json, p: string, out: Map<string, string>): void {
  if (isRed(red)) {
    if (typeof full === 'string') out.set(full, p);
    else if (full !== undefined && full !== null) {
      const ls: Array<[string, string]> = [];
      leaves(full, p, ls);
      for (const [lp, s] of ls) out.set(s, lp);
      out.set(canonicalJson(full), p);
    }
    return;
  }
  if (Array.isArray(red) && Array.isArray(full)) red.forEach((x, i) => secrets(full[i] as Json, x, `${p}/${i}`, out));
  else if (isObj(red) && isObj(full)) {
    for (const [k, x] of Object.entries(red)) {
      if (k === 'path' && typeof full.path === 'string' && typeof x === 'string' && x.includes('[?]')) {
        for (const key of splitStringKeys(full.path).keys) out.set(key, `${p}/path (key)`);
        continue;
      }
      secrets(full[k] as Json, x as Json, `${p}/${k}`, out);
    }
  }
}

for (const f of files) {
  let full: Obj, red: Obj, redS: Obj, id: string;
  try {
    const a = await traceCaseFile(f, {});
    full = a.doc;
    id = a.caseDoc.id;
    red = (await traceCaseFile(f, { redactKey: KEY })).doc;
    redS = (await traceCaseFile(f, { redactKey: KEY, summariseAbove: 256 })).doc;
  } catch (e) {
    errors.push(`${f.split('/').pop()}: ${String(e).slice(0, 100)}`);
    continue;
  }
  docs++;
  for (const [k, v] of Object.entries((red.run as Obj).inputs as Obj)) {
    const t = trivial[String(v)] ?? 'other';
    inputDigests[k] ??= {};
    inputDigests[k][t] = (inputDigests[k][t] ?? 0) + 1;
  }
  const sec = new Map<string, string>();
  secrets(full as Json, red as Json, '', sec);
  const ls: Array<[string, string]> = [];
  leaves(red as Json, '', ls);
  // plaintexts of every redaction object in red (from full, same path)
  const plainOf = new Map<string, string>(); // redacted path -> plaintext
  const walkR = (fv: Json, rv: Json, p: string): void => {
    if (isRed(rv)) {
      redObjs++;
      plainOf.set(p, typeof fv === 'string' ? fv : canonicalJson(fv));
      return;
    }
    if (Array.isArray(rv) && Array.isArray(fv)) rv.forEach((x, i) => walkR(fv[i] as Json, x, `${p}/${i}`));
    else if (isObj(rv) && isObj(fv)) for (const [k, x] of Object.entries(rv)) walkR(fv[k] as Json, x as Json, `${p}/${k}`);
  };
  walkR(full as Json, red as Json, '');
  const plainSet = new Map<string, string>();
  for (const [p, s] of ls) {
    if (p.includes('/$redacted/')) continue;
    if (!p.startsWith('/extensions') && !p.startsWith('/$schema') && !p.startsWith('/producer')) {
      plainSet.set(s, p);
      const k = norm(p);
      const t = plainTally.get(k) ?? { n: 0, cases: new Set(), samples: new Set() };
      t.n++;
      t.cases.add(id);
      if (t.samples.size < 4) t.samples.add(s.slice(0, 40));
      plainTally.set(k, t);
    } else if (p.startsWith('/extensions')) {
      const k = norm(p);
      const set = extStrings.get(k) ?? new Set();
      set.add(s.slice(0, 160));
      extStrings.set(k, set);
    }
    if (p.endsWith('/message') && /diagnostics\/\d+\/message$/.test(p)) msgs++;
    if (/\/reads\/\d+\/path$/.test(p)) {
      if (s.includes('[?]')) qkeys++;
      if (s.includes('["')) bracketPaths++;
    }
    const dm = /diagnostics\/\d+\/data\/([^/]+)/.exec(p);
    if (dm) {
      const set = dataPlain.get(dm[1]!) ?? new Set();
      set.add(s.slice(0, 40));
      dataPlain.set(dm[1]!, set);
    }
    // leak: a plain string equal to, or (for long secrets) containing, a replaced text
    for (const [secret, at] of sec) {
      if (secret.length < 3) continue;
      if (s === secret || (secret.length >= 8 && s.includes(secret))) {
        leaks.push({ case: id, path: p, plain: s.slice(0, 60), secret: secret.slice(0, 60), secretAt: at });
      }
    }
  }
  for (const [rp, v] of plainOf) {
    const at = plainSet.get(v);
    if (at !== undefined && v.length > 0) pairs.push({ case: id, redactedAt: rp, plainAt: at, value: v.slice(0, 40) });
  }
  // summarised count in redS
  const ext = (redS.extensions as Obj)['rp-core.trace03'] as Obj;
  for (const r of (ext.readings as Obj[]) ?? []) if (r.ref === 'N-18') summarised += Number(/\((\d+) value/.exec(String(r.reading))?.[1] ?? 0);
}

const out = {
  files: files.length,
  docs,
  errors,
  redaction_objects: redObjs,
  diagnostic_messages_left: msgs,
  read_paths_with_qmark: qkeys,
  read_paths_with_plain_string_key: bracketPaths,
  summarised_values_at_256: summarised,
  leaks: leaks.slice(0, 60),
  leak_count: leaks.length,
  known_plaintext_pairs: pairs.slice(0, 60),
  pair_count: pairs.length,
  diagnostics_data_plain: Object.fromEntries([...dataPlain].map(([k, v]) => [k, [...v]])),
  plain_members: Object.fromEntries([...plainTally].sort().map(([k, v]) => [k, { n: v.n, cases: v.cases.size, samples: [...v.samples] }])),
  run_inputs_digests: inputDigests,
  extension_strings: Object.fromEntries([...extStrings].map(([k, v]) => [k, [...v].slice(0, 6)])),
};
console.log(JSON.stringify(out, null, 1));
