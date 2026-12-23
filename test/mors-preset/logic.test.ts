// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Logic (MORS Preset 0.1 spec §7; lead's note D-272): runs the vendored MORS Logic table
// test/fixtures/mors/tests/preset/logic-cases.json (format `mors.preset.logic-cases` 0.1, MORS tests-rev5 004a020;
// see test/fixtures/mors/VENDOR.md), plus a few focused tests where a table row is awkward (static facts, the store
// contract, the SplitMix64 helpers, purity of reads).
//
// Table rows: {id, template, kind?: 'template' | 'expr' | 'rng', inputs?, seed?, check?, expect}. A row without
// `expect.diagnostics` expects none. Inputs may hold {"$range": n} (the list 0..n-1) and {"$repeat": [s, n]}
// (s repeated n times) so that limit rows stay small on disk.
//
// §7.5 makes every matches() pattern portable (§10.4), wherever it runs, so every row runs with the portable check:
// a literal pattern at load (in the row's `check` context, or a `template` context that adds nothing else) and a
// computed one at run time.
//
// KNOWN_STALE lists the rows whose vendored expectation rp-core knowingly does not meet, each with the decision and
// why the row is stale. Every listed row must FAIL (the test asserts it), so a row that starts passing is noticed;
// every other row must pass. The list is empty: no vendored row contradicts Preset 0.1 revision 5 (MORS main
// c9710e5; the table itself from MORS tests-rev5 004a020, 646 rows), and every row passes. Row-level `note` and
// `reading` are annotations and are never compared; a row's diagnostic `data` is compared only on the §14 normative
// members of its code (diagnostics.ts NORMATIVE_DATA).

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isPortableMatchPattern } from '../../src/mors/preset/check.ts';
import { NORMATIVE_DATA, type MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import {
  checkStatic,
  compileExpr,
  compileTemplate,
  createRun,
  drawU,
  evalExpr,
  evalTemplate,
  fromJson,
  MemoryStore,
  parseSeed,
  seedHex,
  splitmix64,
  translatePattern,
  type ChoiceInfo,
  type EvalResult,
  type LogicEnv,
  type StaticContext,
  type Value,
  type VarType,
} from '../../src/mors/preset/logic/index.ts';

type Row = {
  id: string;
  kind?: 'template' | 'expr' | 'rng';
  template?: string;
  seed?: string;
  k?: number;
  inputs?: Record<string, unknown>;
  check?: StaticContext;
  note?: string;
  reading?: string;
  expect: Record<string, unknown>;
};

const TABLE = JSON.parse(readFileSync(join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'preset', 'logic-cases.json'), 'utf8')) as {
  defaults: { seed: string; roots: Record<string, unknown> };
  rows: Row[];
};

type Known = { decision: string; why: string };

/** Rows of the vendored table with a stale expectation (see the header). */
const KNOWN_STALE: Record<string, Known> = {};

/** Expands {"$range": n} and {"$repeat": [s, n]} anywhere in an input value. */
function expand(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(expand);
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o);
    if (keys.length === 1 && keys[0] === '$range') return Array.from({ length: o.$range as number }, (_, i) => i);
    if (keys.length === 1 && keys[0] === '$repeat') {
      const [s, n] = o.$repeat as [string, number];
      return s.repeat(n);
    }
    const out: Record<string, unknown> = {};
    for (const k of keys) Object.defineProperty(out, k, { value: expand(o[k]), enumerable: true, writable: true, configurable: true });
    return out;
  }
  return v;
}

const ROOT_KEYS = ['opt', 'global', 'char', 'user', 'card', 'persona', 'gen', 'model', 'history', 'time', 'group', 'source'] as const;

function buildEnv(row: Row): { env: LogicEnv; chat: MemoryStore; turn: MemoryStore; picks: MemoryStore } {
  const inputs = (expand(row.inputs ?? {}) ?? {}) as Record<string, unknown>;
  const seed = parseSeed(row.seed ?? TABLE.defaults.seed);
  if (seed === undefined) throw new Error(`bad seed in ${row.id}`);
  const run = createRun(seed);
  run.draws = (inputs.draws_before as number | undefined) ?? 0;
  run.loops = (inputs.loops_before as number | undefined) ?? 0;
  const roots: LogicEnv['roots'] = {};
  for (const k of ROOT_KEYS) {
    const v = k in inputs ? inputs[k] : TABLE.defaults.roots[k];
    if (v !== undefined) roots[k] = fromJson(v);
  }
  const store = (k: string): MemoryStore => new MemoryStore((fromJson(inputs[k] ?? {}) as Record<string, Value>) ?? {});
  const chat = store('chat');
  const turn = store('turn');
  const picks = store('picks');
  const env: LogicEnv = { run, roots, chat, turn, picks, id: 't', isPortable: isPortableMatchPattern };
  if (inputs.choices) env.choices = inputs.choices as Record<string, ChoiceInfo>;
  if (inputs.chatTypes) env.chatTypes = inputs.chatTypes as Record<string, VarType>;
  if (inputs.turnTypes) env.turnTypes = inputs.turnTypes as Record<string, VarType>;
  return { env, chat, turn, picks };
}

function checkDiagnostics(actual: MorsDiagnostic[], wanted: Array<{ code: string; pos?: { line: number; col: number; offset?: number }; data?: Record<string, unknown> }>): void {
  expect(actual.map((d) => d.code)).toEqual(wanted.map((d) => d.code));
  wanted.forEach((w, i) => {
    const a = actual[i] as MorsDiagnostic;
    expect(a.message.length).toBeGreaterThan(0);
    expect(a.level).toBe(w.code === 'logic.type' ? 'warning' : 'error');
    // FORMAT (c9710e5): `pos` is `{line, col, offset}` and each member compares when listed (posDiffers in
    // src/mors/preset/case.ts; this reverses the earlier line-and-col-only comparison).
    if (w.pos) {
      const listed = Object.keys(w.pos) as Array<keyof typeof w.pos>;
      expect(Object.fromEntries(listed.map((m) => [m, (a.pos as Record<string, unknown> | undefined)?.[m]]))).toEqual(w.pos);
    }
    // §14 rev3 (N-7.8-3 / W2-39): only the normative members of the code that the row lists are compared (in this
    // table, `logic.limit`'s `limit`); the table's `logic.parse` `check` and `logic.type` `reason` are informative.
    if (w.data) {
      const listed = (NORMATIVE_DATA[w.code] ?? []).filter((m) => Object.hasOwn(w.data!, m));
      const pick = (d: Record<string, unknown> | undefined): Record<string, unknown> => Object.fromEntries(listed.map((m) => [m, d?.[m] ?? null]));
      expect(pick(a.data)).toEqual(pick(w.data));
    }
  });
}

const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

function runRow(row: Row): void {
  const e = row.expect;
  if (row.kind === 'rng') {
    const seed = parseSeed(row.seed) as bigint;
    const x = splitmix64(seed, row.k as number);
    expect('0x' + x.toString(16).padStart(16, '0')).toBe(e.x as string);
    expect(drawU(seed, row.k as number)).toBe(e.u as number);
    return;
  }
  const src = row.template as string;
  // A `template` context adds only the portable check (its other checks need chatVars, choiceOptions or wrapper).
  const opts = { id: 't', check: { ...(row.check ?? { kind: 'template' as const }), isPortable: isPortableMatchPattern } };
  const compiled = row.kind === 'expr' ? compileExpr(src, opts) : compileTemplate(src, opts);
  const wanted = (e.diagnostics ?? []) as Array<{ code: string; pos?: { line: number; col: number }; data?: Record<string, unknown> }>;
  if (!compiled.ok) {
    checkDiagnostics(compiled.diagnostics, wanted);
    for (const k of ['output', 'value', 'output_length']) expect(k in e).toBe(false);
    return;
  }
  const { env, chat, turn, picks } = buildEnv(row);
  let r: EvalResult & { value?: Value };
  if ('expr' in compiled) r = evalExpr(compiled.expr, env);
  else r = evalTemplate(compiled.template, env);
  checkDiagnostics([...compiled.diagnostics, ...r.diagnostics], wanted);
  if ('output' in e) expect(r.output).toBe(e.output as string);
  if ('output_length' in e) expect(r.output.length).toBe(e.output_length as number);
  if ('value' in e) expect(plain(r.value)).toEqual(e.value);
  expect(r.limitHit).toBe('limit' in e);
  if ('limit' in e) expect(r.limit).toBe(e.limit as EvalResult['limit']);
  if ('writes' in e) {
    const ws = e.writes as Array<Record<string, unknown>>;
    expect(r.writes.length).toBe(ws.length);
    ws.forEach((w, i) => expect(plain(r.writes[i])).toMatchObject(w));
  }
  if ('draws' in e) {
    if (typeof e.draws === 'number') expect(r.draws.length).toBe(e.draws);
    else {
      const ds = e.draws as Array<Record<string, unknown>>;
      expect(r.draws.length).toBe(ds.length);
      ds.forEach((d, i) => expect(plain(r.draws[i])).toMatchObject(d));
    }
  }
  if ('run_draws' in e) expect(env.run.draws).toBe(e.run_draws as number);
  if ('picks' in e) {
    const ps = e.picks as Array<Record<string, unknown>>;
    expect(r.picks.map((p) => ({ key: p.key, value: p.value }))).toEqual(ps as Array<{ key: string; value: Value }>);
  }
  if ('reads' in e) {
    const rs = e.reads as Array<Record<string, unknown>>;
    expect(r.reads.length).toBe(rs.length);
    rs.forEach((x, i) => expect(plain(r.reads[i])).toMatchObject(x));
  }
  if ('chat_after' in e) expect(plain(chat.toObject())).toEqual(e.chat_after);
  if ('turn_after' in e) expect(plain(turn.toObject())).toEqual(e.turn_after);
  if ('picks_after' in e) expect(plain(picks.toObject())).toEqual(e.picks_after);
}

describe('MORS Logic table', () => {
  test('has enough rows and unique ids', () => {
    expect(TABLE.rows.length).toBeGreaterThanOrEqual(250);
    expect(new Set(TABLE.rows.map((r) => r.id)).size).toBe(TABLE.rows.length);
  });
  test('every known-stale row is in the table', () => {
    const ids = new Set(TABLE.rows.map((r) => r.id));
    expect(Object.keys(KNOWN_STALE).filter((id) => !ids.has(id))).toEqual([]);
  });
  for (const row of TABLE.rows) {
    const known = KNOWN_STALE[row.id];
    if (!known) test(row.id, () => runRow(row));
    else test(`${row.id} (stale: ${known.decision}, must fail)`, () => expect(() => runRow(row)).toThrow());
  }
});

describe('MORS Logic focused tests', () => {
  test('static facts list reads, writes, random calls, choice refs and literal patterns', () => {
    const src =
      "{{#set chat.v = chat.visits + 1}}{{#set turn.t.k = 1}}{{ pick(['a'], 'k') }}{{ choice_label('muses', 'x') }}{{#each m in opt.muses}}{{ m }}{{ loop.index }}{{/each}}{{ matches(user, '^I') }}";
    const c = compileTemplate(src, { id: 'b', path: '/blocks/0/content' });
    expect(c.ok).toBe(true);
    const f = c.template.facts;
    expect(f.writes.map((w) => [w.scope, w.name, w.keys])).toEqual([
      ['chat', 'v', []],
      ['turn', 't', ['k']],
    ]);
    expect(f.reads.map((r) => [r.root, r.name])).toEqual([
      ['chat', 'visits'],
      ['opt', 'muses'],
      ['user', undefined],
    ]);
    expect(f.random.map((r) => r.fn)).toEqual(['pick']);
    const at = src.indexOf("'muses'");
    expect(f.choiceRefs).toEqual([{ fn: 'choice_label', option: 'muses', pos: { line: 1, col: at + 1, offset: at } }]);
    expect(f.patterns.map((p) => p.pattern)).toEqual(['^I']);
    expect(f.functions).toEqual(['pick', 'choice_label', 'matches']);
  });

  test('checkStatic reports undeclared chat writes and non-portable literal patterns, with id and path', () => {
    const c = compileTemplate("{{#set chat.x = 1}}{{ matches(user, '(a+)+') }}", { id: 'b', path: '/blocks/2/content' });
    const ds = checkStatic(c.template.facts, { kind: 'template', chatVars: ['visits'], isPortable: (p) => !p.includes('+)+') }, { id: 'b', path: '/blocks/2/content' });
    expect(ds.map((d) => [d.code, d.id, d.path, (d.data as { check: string }).check])).toEqual([
      ['logic.parse', 'b', '/blocks/2/content', 'undeclared_chat_variable'],
      ['logic.parse', 'b', '/blocks/2/content', 'pattern_not_portable'],
    ]);
  });

  test('parse diagnostics carry id, path and a 0-based UTF-16 offset', () => {
    const c = compileTemplate('\u{1F600}{{ foo }}', { id: 'b', path: '/blocks/1/content' });
    expect(c.ok).toBe(false);
    expect(c.diagnostics).toEqual([
      expect.objectContaining({ code: 'logic.parse', level: 'error', id: 'b', path: '/blocks/1/content', pos: { line: 1, col: 6, offset: 5 } }),
    ]);
  });

  test('runtime diagnostics take the id and path of the compiled unit', () => {
    const c = compileTemplate('{{ 1 / 0 }}', { id: 'blk', path: '/blocks/0/content' });
    const r = evalTemplate(c.template, { run: createRun(1n), roots: {}, turn: new MemoryStore(), chat: new MemoryStore(), picks: new MemoryStore() });
    expect(r.diagnostics[0]).toMatchObject({ code: 'logic.type', id: 'blk', path: '/blocks/0/content' });
  });

  test('a shared run carries draws and loops across templates of one assembly', () => {
    const run = createRun(42n);
    const env = (): LogicEnv => ({ run, roots: {}, turn: new MemoryStore(), chat: new MemoryStore(), picks: new MemoryStore() });
    const a = compileTemplate("{{ random('x', 'y', 'z') }}").template;
    const b = compileTemplate("{{ pick(['friend', 'traveller', 'stranger', 'night owl'], 'n') }}").template;
    expect(evalTemplate(a, env()).output).toBe('z');
    const r = evalTemplate(b, env());
    expect(r.output).toBe('friend');
    expect(r.draws[0]?.index).toBe(1);
    expect(run.draws).toBe(2);
  });

  test('writes reach the stores only when the template completes', () => {
    const chat = new MemoryStore({ v: 1 });
    const c = compileTemplate('{{#set chat.v = 2}}{{ chat.v }}');
    const r = evalTemplate(c.template, { run: createRun(0n), roots: {}, turn: new MemoryStore(), chat, picks: new MemoryStore() });
    expect(r.output).toBe('2');
    expect(chat.get('v')).toBe(2);
  });

  test('seeds: decimal, hex, number, bigint; out of range is refused', () => {
    expect(parseSeed('42')).toBe(42n);
    expect(parseSeed('0x2A')).toBe(42n);
    expect(parseSeed(42)).toBe(42n);
    expect(parseSeed(2n ** 64n + 1n)).toBe(1n);
    expect(parseSeed('18446744073709551616')).toBeUndefined();
    expect(parseSeed(-1)).toBeUndefined();
    expect(parseSeed(1.5)).toBeUndefined();
    expect(seedHex(42n)).toBe('0x000000000000002a');
  });

  test('matches() translation keeps ECMAScript meaning on the linear engine', () => {
    expect(translatePattern('a.b')).toEqual({ ok: true, re2: 'a[^\\n\\r\\x{2028}\\x{2029}]b' });
    expect(translatePattern('(?<n>x)')).toEqual({ ok: true, re2: '(?P<n>x)' });
    expect(translatePattern('\\u{1F600}\\uD83D\\uDE00')).toEqual({ ok: true, re2: '\\x{1f600}\\x{1f600}' });
    expect(translatePattern('(?<!a)b')).toMatchObject({ ok: false, reason: 'needs_backtracking' });
    // \S inside a class is the spelled-out complement of the ECMAScript whitespace set.
    expect(translatePattern('[\\S]')).toMatchObject({ ok: true });
  });

  test('matches(): [\\s\\S], [^\\S] and \\S in a class agree with ECMAScript (flag u)', () => {
    const patterns = ['^[\\s\\S]*$', '^[^\\S]+$', '^[\\S]+$', '^[a\\S]$', '^[^a\\S]$', '[\\S\\d]', '^[\\S\\s]{2}$'];
    const texts = ['abc', ' ', '\u00a0', '\t\n', 'a b', '\u{1F600}', '\ufeff', 'x', '', '\u2028', '\u3000a', '\u0008'];
    for (const p of patterns) {
      const c = compileTemplate(`{{ matches(chat.s, ${JSON.stringify(p)}) }}`).template;
      for (const t of texts) {
        const r = evalTemplate(c, { run: createRun(1n), roots: {}, turn: new MemoryStore(), chat: new MemoryStore({ s: t }), picks: new MemoryStore() });
        expect([p, t, r.output]).toEqual([p, t, String(new RegExp(p, 'u').test(t))]);
        expect(r.diagnostics).toEqual([]);
      }
    }
  });

  test('evaluation is deterministic: same template, inputs and seed give the same result', () => {
    const c = compileTemplate("{{#each i in [1, 2, 3]}}{{ roll('2d6') }} {{ weighted(['a', 'b'], [1, 3]) }} {{/each}}").template;
    const run = (): EvalResult =>
      evalTemplate(c, { run: createRun(123456789n), roots: {}, turn: new MemoryStore(), chat: new MemoryStore(), picks: new MemoryStore() });
    expect(run()).toEqual(run());
  });
});
