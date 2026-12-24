// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Preset 0.1 revision 4 (MORS ff1831c, spec commit 5a435d8): focused tests for the rows of the revision that
// change rp-core, one describe per item id, with the edges and positions the readings (R4-n) fixed. Revision 5
// (MORS c9710e5) states the readings R4-12, R4-13, R4-15, R4-16, R4-17, R4-3 and R4-1 as text; the labels below
// say so. The rev 5 rows themselves are in preset-rev5.test.ts.
//
// - D-6 (§5.3, §14): `block.override_ignored` at `/blocks/<i>/override`, on each block with a `history` source
//   that carries `override` (§5.3 rev 5; was R4-12), load only.
// - §4.1 lint (P3-30/D-6): `==` / `!=` between a multi-select `opt.<id>` and a string literal is a `logic.type`
//   warning at the operator (§4.1 rev 5; was R4-13); the item stays valid.
// - D-RE2 (§7.5): the product rule of nested braced quantifiers (repeatCountError, shared with Lore; §7.5 rev 5,
//   was R4-15).
// - D-5 (§7.8): `size` is the UTF-8 length of the output form (7.6).
// - D-7 (§10.3): a find made only of tags whose output tags all give "" does nothing (§10.2/§10.3 rev 5; was R4-16).
// - D-10 (§14): `block.depth_without_history` at load without a valid history block (§14 rev 5; was R4-17).
// - P3-11 (§14): end-of-input positions ignore trailing whitespace.
// - P63-12 (§6.3): dropped lore entries are not transformed; §6.3 rev 5 (was R4-3): entries empty at join time are
//   left out.
// D-11 (merge null), P3-3 (continue stored/display state) and D4-4 (§13; §7.8 rev 5, was R4-1) are tested in
// state.test.ts and load.test.ts, next to the rules they change.

import { describe, expect, test } from 'bun:test';
import { assemble, type AssemblyInput, type AssemblyResult, type PromptTransformTarget } from '../../src/mors/preset/assemble.ts';
import { isPortableMatchPattern } from '../../src/mors/preset/check.ts';
import { Diagnostics } from '../../src/mors/preset/diagnostics.ts';
import { loadPresetValue, type LoadedPreset } from '../../src/mors/preset/load.ts';
import {
  compileExpr,
  compileTemplate,
  createRun,
  evalTemplate,
  fromJson,
  MATCHES_MAX_COUNT,
  MemoryStore,
  repeatCountError,
  translatePattern,
  type StaticContext,
  type Value,
} from '../../src/mors/preset/logic/index.ts';
import { jsonBytes, OUTPUT_LIMIT_BYTES, outputBytes, outputText, canonicalText } from '../../src/mors/preset/logic/values.ts';
import { createPromptTransforms, displayText, type TransformRecord } from '../../src/mors/preset/transforms.ts';

type Doc = Record<string, any>;
type Row = [string, number | undefined, number | undefined, string | undefined];

const data = (d: { data?: unknown }): Record<string, unknown> => (d.data ?? {}) as Record<string, unknown>;
const rows = (ds: Array<{ code: string; pos?: { line: number; col: number }; data?: unknown }>): Row[] =>
  ds.map((d) => [d.code, d.pos?.line, d.pos?.col, data(d).check as string | undefined]);

const base = (): Doc => ({
  format: 'mors.preset',
  version: '0.1',
  id: 'test.rev4',
  name: 'Rev4',
  blocks: [
    { id: 'main', content: 'Hello.' },
    { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
    { id: 'history', source: { from: 'history' } },
  ],
});

function load(doc: Doc): LoadedPreset {
  const r = loadPresetValue(doc);
  if (r.status !== 'loaded') throw new Error(`expected a loaded preset, got ${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

const of = (l: LoadedPreset, code: string) => l.diagnostics.filter((d) => d.code === code);

function env(roots: Record<string, unknown> = {}) {
  const r: Record<string, Value> = {};
  for (const k of Object.keys(roots)) r[k] = fromJson(roots[k]);
  return { run: createRun(42n), roots: r, turn: new MemoryStore(), chat: new MemoryStore(), picks: new MemoryStore(), id: 't' };
}

function run(src: string, roots: Record<string, unknown> = {}) {
  const c = compileTemplate(src, { id: 't' });
  expect(c.diagnostics).toEqual([]);
  return evalTemplate(c.template, env(roots));
}

function assembleWith(loaded: LoadedPreset, input: Partial<AssemblyInput> = {}): Promise<AssemblyResult> {
  return assemble({ loaded, card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: [], model: { prefill: true }, gen: { type: 'normal' }, seed: '42', ...input });
}

// ---------------------------------------------------------------------------------------------------- D-6

describe('D-6: block.override_ignored (§5.3, §14; §5.3 rev 5 states the old reading R4-12)', () => {
  test('override on the history block: one warning at /blocks/<i>/override; nothing changes in the assembly', async () => {
    const plain = base();
    const d = base();
    d.blocks[2].override = 'card.post_history';
    const l = load(d);
    expect(of(l, 'block.override_ignored').map((x) => [x.level, x.id, x.path])).toEqual([['warning', 'history', '/blocks/2/override']]);
    expect(l.hasErrors).toBe(false);
    const input = { card: { name: 'Mara', post_history_instructions: 'Post' }, history: [{ id: 'u', role: 'user' as const, content: 'hi' }] };
    const a = await assembleWith(l, input);
    const b = await assembleWith(load(plain), input);
    expect(a.messages).toEqual(b.messages);
    expect(a.diagnostics).toEqual(b.diagnostics);
    const rec = a.extensions['rp-core'].blocks.find((x) => x.id === 'history')!;
    expect(rec.reason).toBeUndefined();
    expect(JSON.stringify(rec)).not.toContain('override');
  });

  test('each history block that carries override warns (an extra, invalid one too); other blocks do not', () => {
    const d = base();
    d.blocks[2].override = 'card.system_prompt';
    d.blocks.push({ id: 'history2', source: { from: 'history' }, override: 'card.post_history' });
    d.blocks.push({ id: 'post', content: 'P', override: 'card.post_history' });
    const l = load(d);
    expect(of(l, 'block.override_ignored').map((x) => [x.id, x.path])).toEqual([
      ['history', '/blocks/2/override'],
      ['history2', '/blocks/3/override'],
    ]);
  });
});

// ---------------------------------------------------------------------------------------------------- §4.1 lint

describe('§4.1: == / != between a multi-select opt.<id> and a string literal (logic.type; §4.1 rev 5 states the old reading R4-13)', () => {
  const OPTIONS = [
    { id: 'muses', type: 'choice', label: 'M', max: 2, choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }] },
    { id: 'pov', type: 'choice', label: 'P', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
    { id: 'pair', type: 'choice', label: 'Two', min: 2, choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
    // Invalid (max above the number of choices): still multi-select by its declared max.
    { id: 'broken', type: 'choice', label: 'X', max: 3, choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
  ];
  const withBlock = (block: Doc): LoadedPreset => {
    const d = base();
    d.options = OPTIONS;
    d.blocks.unshift(block);
    return load(d);
  };
  const lints = (l: LoadedPreset) => of(l, 'logic.type').filter((x) => data(x).check === 'multi_select_equality');

  test('either order, at the operator; the item stays valid and == is never true', async () => {
    const l = withBlock({ id: 'b', content: "{{ opt.muses == 'a' }}|{{ 'a' != opt.muses }}" });
    expect(lints(l).map((x) => [x.level, x.id, x.path, x.pos?.col, data(x).option])).toEqual([
      ['warning', 'b', '/blocks/0/content', 14, 'muses'],
      ['warning', 'b', '/blocks/0/content', 31, 'muses'],
    ]);
    expect(l.invalid.blocks.has(0)).toBe(false);
    expect(l.hasErrors).toBe(true); // `broken` is a choice_range error of its own
    const r = await assembleWith(l, { selections: { muses: ['a'], broken: ['a'] } });
    expect(r.messages[0]!.content).toBe('false|true');
  });

  test('in a when, an option when, a capture when and a transform tag', () => {
    const d = base();
    d.options = [...OPTIONS, { id: 'gate', type: 'toggle', label: 'G', when: "opt.pair == 'a'" }];
    d.blocks[0].when = "opt.muses != 'b'";
    d.variables = [{ name: 'v', scope: 'chat' }];
    d.captures = [{ id: 'c', pattern: 'x', when: "opt.muses == 'a'", ops: [{ op: 'unset', var: 'chat.v' }] }];
    d.transforms = [{ id: 't', find: "{{ opt.broken == 'a' ? 'x' : 'y' }}", inputs: ['assistant'], effects: ['display'] }];
    const l = load(d);
    expect(lints(l).map((x) => [x.path, x.pos?.line, x.pos?.col, data(x).option])).toEqual([
      ['/blocks/0/when', 1, 11, 'muses'],
      ['/options/4/when', 1, 10, 'pair'],
      ['/captures/0/when', 1, 11, 'muses'],
      ['/transforms/0/find', 1, 15, 'broken'],
    ]);
    expect([...l.invalid.captures, ...l.invalid.transforms, ...l.invalid.options].filter((x) => x !== 'broken')).toEqual([]);
  });

  test('not linted: single choice, in / not in, null, a list, a computed string, opt[...], a deeper member', () => {
    const l = withBlock({
      id: 'b',
      content: "{{ opt.pov == 'a' }}{{ 'a' in opt.muses }}{{ 'a' not in opt.muses }}{{ opt.muses == null }}{{ opt.muses == ['a'] }}{{ opt.muses == 'a' ~ '' }}{{ opt['muses'] == 'a' }}{{ opt.muses.x == 'a' }}{{ opt.muses < 'a' }}",
    });
    expect(lints(l)).toEqual([]);
  });

  test('parentheses fold: (opt.muses) == (\'a\') is linted', () => {
    const l = withBlock({ id: 'b', content: "{{ (opt.muses) == ('a') }}" });
    expect(lints(l).map((x) => x.pos?.col)).toEqual([16]);
  });

  test('checkStatic gives nothing without multiOptions, and the lint never makes a unit fail to compile', () => {
    const ctx: StaticContext = { kind: 'condition', multiOptions: ['muses'] };
    const r = compileExpr("opt.muses == 'a'", { check: ctx });
    expect(r.ok).toBe(true);
    expect(rows(r.diagnostics)).toEqual([['logic.type', 1, 11, 'multi_select_equality']]);
    expect(compileExpr("opt.muses == 'a'", { check: { kind: 'condition' } }).diagnostics).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------- D-RE2

describe('D-RE2: braced quantifiers multiply to at most 1,000 along a nested chain (§7.5; §7.5 rev 5 states the old reading R4-15)', () => {
  const REFUSED = [
    '(?:a{100}){11}',
    '(?:(?:a{10}){10}){11}',
    '(?:(?:a{100})*){11}',
    '(?:(?:a{1000})?){2}',
    '(?:a{2,}){600}',
    '(?:a{1,600}){2}',
    '(?:a{600}|b){2}',
    '((a{40}){5}){6}',
    // The critic's three: a closed group's value reaches the enclosing group without a quantifier of its own, and a
    // count of 0 counts as 1 (re2js drops `x{0}` and would accept the last one).
    '(?:(?:a{100})){11}',
    '(?:x(?:a{100})y){11}',
    '(?:(?:a{1000}){0}){2}',
    '(?<n>(?:a{100}))+(?:b(?<m>a{500}){3})',
  ];
  const ALLOWED = [
    '(?:a{10}){100}',
    '(?:a{0}){1000}',
    '(?:a{1000}){0}',
    '(?:a{600})(?:b{600})',
    '(?<n>a{10}){100}',
    '(?:a{10}b{100}){10}',
    'a{1000}b{1000}c{1000}',
    '(?:[{]{999}){1}',
    '(?:\\{{999}){1}',
    '(?:\\u{1F600}{10}){100}',
    '(?:\\p{L}{10}){100}',
    '((?:a{500})|b{2}){2}',
  ];

  test('translatePattern: product_too_large for every refused row, ok for every allowed row', () => {
    for (const p of REFUSED) {
      const t = translatePattern(p);
      expect([p, t.ok ? 'ok' : t.reason]).toEqual([p, 'product_too_large']);
    }
    for (const p of ALLOWED) {
      const t = translatePattern(p);
      expect([p, t.ok ? 'ok' : `${t.reason}: ${t.detail}`]).toEqual([p, 'ok']);
    }
  });

  test('repeatCountError: the quantifier that passes 1,000, its offset and the product', () => {
    expect(repeatCountError('(?:a{100}){11}')).toEqual({ reason: 'product_too_large', detail: expect.stringContaining('{11}') as unknown as string, offset: 10 });
    expect(repeatCountError('(?:a{100}){11}')!.detail).toContain('1100');
    expect(repeatCountError('(?:(?:a{1000}){0}){2}')).toMatchObject({ reason: 'product_too_large', offset: 18 });
    expect(repeatCountError('(?:x(?:a{100})y){11}')).toMatchObject({ reason: 'product_too_large', offset: 16 });
    expect(repeatCountError('(?:a{10}){100}')).toBeUndefined();
    expect(MATCHES_MAX_COUNT).toBe(1000);
  });

  test('the single-number rule runs first: one error per pattern, at the first number above 1,000', () => {
    expect(repeatCountError('(?:a{100}){11}b{1001}')).toEqual({ reason: 'count_too_large', detail: '{1001}', offset: 15 });
    expect(translatePattern('(?:a{100}){11}b{1001}')).toEqual({ ok: false, reason: 'count_too_large', detail: '{1001}' });
    expect(repeatCountError('(?:a{2}){1001}')).toMatchObject({ reason: 'count_too_large', detail: '{1001}' });
    // The earliest problem in the pattern wins over lookaround or a backreference.
    expect(translatePattern('(?:a{100}){11}(?=x)')).toMatchObject({ ok: false, reason: 'product_too_large' });
    expect(translatePattern('(?=x)(?:a{100}){11}')).toMatchObject({ ok: false, reason: 'needs_backtracking' });
  });

  test('a literal pattern is logic.parse at the literal, at load', () => {
    const loadRows = (src: string): Row[] => rows(compileTemplate(src, { id: 't', check: { kind: 'template', isPortable: isPortableMatchPattern } }).diagnostics);
    expect(loadRows("{{ matches('a', '(?:a{10}){100}') }}")).toEqual([]);
    for (const p of ['(?:a{100}){11}', '(?:(?:a{100})){11}', '(?:x(?:a{100})y){11}', '(?:(?:a{1000}){0}){2}']) {
      expect([p, loadRows(`{{ matches('a', '${p}') }}`)]).toEqual([p, [['logic.parse', 1, 17, undefined]]]);
    }
    expect(compileTemplate("{{ matches('a', '(?:a{100}){11}') }}").diagnostics[0]?.message).toMatch(/multiply to 1100/);
    expect(rows(compileExpr("matches(chat.s, '(?:a{100}){11}')").diagnostics)).toEqual([['logic.parse', 1, 17, undefined]]);
  });

  test('a computed pattern: false + logic.type (reason product_too_large) at the call; allowed ones run', () => {
    for (const p of ['(?:a{100}){11}', '(?:(?:a{1000}){0}){2}', '(?:(?:a{100})){11}']) {
      const r = run("{{ matches('a', global.p) }}", { global: { p } });
      expect([p, r.output, r.diagnostics.map((d) => [d.code, d.pos?.col, data(d).reason])]).toEqual([p, 'false', [['logic.type', 4, 'product_too_large']]]);
    }
    const ok = run("{{ matches(global.s, '^(?:a{10}){100}$') }}", { global: { s: 'a'.repeat(1000) } });
    expect([ok.output, ok.diagnostics]).toEqual(['true', []]);
  });
});

// ---------------------------------------------------------------------------------------------------- D-5

describe('D-5: size is the UTF-8 length of the output form (§7.6, §7.8)', () => {
  test('outputBytes and jsonBytes agree with outputText and canonicalText', () => {
    const samples: unknown[] = [
      null,
      true,
      false,
      0,
      -0,
      1e21,
      0.5,
      'abc',
      'é漢😀',
      ['a', null, 'b', 3, true],
      [['x', 'y'], { k: 'v' }],
      { b: 1, a: [1, 'two', null], 'é"\\': 'q\n\t\u0001\u007f' },
      { '': {}, x: [] },
      [],
      {},
    ];
    const utf8 = (s: string) => new TextEncoder().encode(s).length;
    for (const s of samples) {
      const v = fromJson(s);
      expect([s, outputBytes(v)]).toEqual([s, utf8(outputText(v))]);
      expect([s, jsonBytes(v)]).toEqual([s, utf8(canonicalText(v))]);
    }
    // Lone surrogates: escaped (6 bytes) in JSON, U+FFFD (3 bytes) as text.
    const lone = fromJson({ k: '\ud800' });
    expect(jsonBytes(lone)).toBe(utf8(JSON.stringify({ k: '\ud800' })));
    expect(outputBytes(fromJson('\udc00'))).toBe(3);
  });

  test('a list of 349,526 one-letter strings (1,048,576 bytes) passes; one more is logic.limit size', () => {
    const at = 349_525; // push makes it 349,526: 349,526 + 2 × 349,525 = 1,048,576
    const ok = run("{{#set turn.l = push(global.l, 'a')}}{{ len(turn.l) }}", { global: { l: Array(at).fill('a') } });
    expect([ok.output, ok.diagnostics]).toEqual([String(at + 1), []]);
    const over = run("{{#set turn.l = push(global.l, 'a')}}{{ len(turn.l) }}", { global: { l: Array(at + 1).fill('a') } });
    expect(over.limitHit).toBe(true);
    expect(over.diagnostics.map((d) => [d.code, data(d).limit])).toEqual([['logic.limit', 'size']]);
  });

  test('a map whose JSON is just over 1 MiB fails while its old weight (UTF-16 + 1 per key) was under', () => {
    const n = OUTPUT_LIMIT_BYTES - 8; // {"a":"…"} is n + 8 bytes
    const ok = run('{{#set turn.m.a = global.s}}{{ len(turn.m.a) }}', { global: { s: 'x'.repeat(n) } });
    expect([ok.output, ok.diagnostics]).toEqual([String(n), []]);
    const over = run('{{#set turn.m.a = global.s}}{{ len(turn.m.a) }}', { global: { s: 'x'.repeat(n + 1) } });
    expect(over.diagnostics.map((d) => [d.code, data(d).limit])).toEqual([['logic.limit', 'size']]);
    // Escapes count: 300,000 quotes are 600,000 bytes of JSON; twice that does not fit.
    const q = run('{{#set turn.m.a = global.s}}{{ len(turn.m.a) }}', { global: { s: '"'.repeat(600_000) } });
    expect(q.diagnostics.map((d) => [d.code, data(d).limit])).toEqual([['logic.limit', 'size']]);
  });

  test('non-ASCII text counts 2 to 4 bytes per character in a list', () => {
    const items = Array(200_000).fill('é'); // 2 bytes each: 400,000 + 2 × 199,999 = 799,998
    expect(run("{{#set turn.l = push(global.l, 'é')}}", { global: { l: items } }).diagnostics).toEqual([]);
    const wide = Array(200_000).fill('😀'); // 4 bytes each: 800,000 + 399,998 > 1 MiB
    expect(run("{{#set turn.l = push(global.l, 'a')}}", { global: { l: wide } }).diagnostics.map((d) => data(d).limit)).toEqual(['size']);
  });

  test('a shared structure is measured once per node and capped', () => {
    let v: Value = ['ab'];
    for (let i = 0; i < 40; i++) v = [v, v];
    expect(outputBytes(v)).toBe(OUTPUT_LIMIT_BYTES + 1);
    expect(jsonBytes(v)).toBe(OUTPUT_LIMIT_BYTES + 1);
  });
});

// ---------------------------------------------------------------------------------------------------- D-7

describe('D-7: a find made only of tags whose output tags all give "" does nothing (§10.2, §10.3; rev 5 states the old reading R4-16)', () => {
  const loadT = (transforms: unknown[]): LoadedPreset =>
    load({ ...base(), variables: [{ name: 'name', scope: 'chat', type: 'text', default: '' }], transforms });
  const ctx = (loaded: LoadedPreset, name: string, diagnostics = new Diagnostics()) => ({ loaded, options: {}, char: 'Mara', user: 'Ilya', state: { chat: { name } }, diagnostics });

  test('an empty value: text unchanged, no record, the replace tags are not evaluated', async () => {
    const l = loadT([{ id: 'mask', find: '{{ chat.name }}', replace: '[{{ 1 / 0 }}]', inputs: ['assistant'], effects: ['display'] }]);
    expect(l.hasErrors).toBe(false);
    const empty = await displayText('abc', ctx(l, ''));
    expect(empty.text).toBe('abc');
    expect(empty.diagnostics).toEqual([]);
    expect(empty.transforms).toEqual([]);
    // With a value the transform runs (and the replace tag reports its division by zero).
    const named = await displayText('Ansel waves', ctx(l, 'Ansel'));
    expect(named.text).toBe('[] waves');
    expect(named.diagnostics.map((d) => d.code)).toEqual(['logic.type']);
    expect(named.transforms).toMatchObject([{ id: 'mask', messages: ['#0'], replaced: 1 }]);
  });

  test('several tags and comments: does nothing only when every output tag gives ""', async () => {
    const l = loadT([{ id: 'two', find: '{{ chat.name }}{{// note }}{{ chat.name ~ "" }}', replace: 'X', inputs: ['assistant'], effects: ['display'] }]);
    expect((await displayText('abc', ctx(l, ''))).text).toBe('abc');
    expect((await displayText('AnAn and An', ctx(l, 'An'))).text).toBe('X and An');
    const c = loadT([{ id: 'comment', find: '{{// only a comment }}', replace: 'X', inputs: ['assistant'], effects: ['display'] }]);
    const r = await displayText('abc', ctx(c, ''));
    expect([r.text, r.transforms]).toEqual(['abc', []]);
  });

  test('pattern text around an empty tag still runs (not "made only of tags")', async () => {
    const l = loadT([{ id: 'q', find: '{{ chat.name }}+', replace: 'Q', inputs: ['assistant'], effects: ['display'] }]);
    expect((await displayText('xx', ctx(l, ''))).text).toBe('QxQxQ');
  });
});

// ---------------------------------------------------------------------------------------------------- D-10

describe('D-10: block.depth_without_history at load needs a valid history block (§5.4, §14; §14 rev 5 states the old reading R4-17)', () => {
  const depth = (l: LoadedPreset) => of(l, 'block.depth_without_history').map((x) => [x.id, x.path]);
  const DEEP = { id: 'deep', content: 'x', placement: { position: 'depth', depth: 1 } };

  test('an invalid history block counts as absent (a `when` that does not parse, a duplicate id)', () => {
    const a = base();
    a.blocks[2].when = '1 +';
    a.blocks.push(DEEP);
    expect(depth(load(a))).toEqual([['deep', '/blocks/3/placement']]);
    const b = base();
    b.blocks[2].id = 'main';
    b.blocks.push(DEEP);
    expect(depth(load(b))).toEqual([['deep', '/blocks/3/placement']]);
    const valid = base();
    valid.blocks.push(DEEP);
    expect(depth(load(valid))).toEqual([]);
  });

  test('a valid first history block and an extra one: no warning', () => {
    const d = base();
    d.blocks.push({ id: 'history2', source: { from: 'history' } }, DEEP);
    expect(depth(load(d))).toEqual([]);
  });

  test('a switch counts once; an invalid switch only by its default; an invalid depth block still counts', () => {
    const d = base();
    d.blocks.splice(2, 1);
    d.options = [{ id: 'where', type: 'choice', label: 'W', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] }];
    d.blocks.push(
      { id: 'sw', content: 'x', placement: { by: 'where', cases: { a: { position: 'depth', depth: 1 }, b: { position: 'depth', depth: 2 } } } },
      { id: 'bad_case', content: 'x', placement: { by: 'nosuch', cases: { a: { position: 'depth', depth: 1 } } } },
      { id: 'bad_default', content: 'x', placement: { by: 'nosuch', cases: { a: { position: 'sequence' } }, default: { position: 'depth', depth: 0 } } },
      { id: 'broken', content: '{{ 1 + }}', placement: { position: 'depth', depth: 3 } },
    );
    expect(depth(load(d))).toEqual([
      ['sw', '/blocks/2/placement'],
      ['bad_default', '/blocks/4/placement'],
      ['broken', '/blocks/5/placement'],
    ]);
  });
});

// ---------------------------------------------------------------------------------------------------- P3-11

describe('P3-11: an error at the end of an expression points just after its last non-whitespace character (§14)', () => {
  const optionWhen = (src: string) => compileExpr(src, { id: 'o', path: '/options/0/when', check: { kind: 'option_when' } });
  test('bare opt with trailing whitespace', () => {
    expect(rows(optionWhen('opt').diagnostics)).toEqual([['logic.parse', 1, 4, 'bare_option_root']]);
    expect(rows(optionWhen('opt ').diagnostics)).toEqual([['logic.parse', 1, 4, 'bare_option_root']]);
    expect(rows(optionWhen('opt  \n ').diagnostics)).toEqual([['logic.parse', 1, 4, 'bare_option_root']]);
    expect(rows(optionWhen('(opt)').diagnostics)).toEqual([['logic.parse', 1, 5, 'bare_option_root']]);
    expect(optionWhen('(opt).a').diagnostics).toEqual([]);
  });
  test('every end-of-input error of a standalone expression', () => {
    expect(rows(compileExpr('1 + ').diagnostics)).toEqual([['logic.parse', 1, 4, undefined]]);
    expect(rows(compileExpr('chat.x and\n\t').diagnostics)).toEqual([['logic.parse', 1, 11, undefined]]);
    expect(rows(compileExpr('   ').diagnostics)).toEqual([['logic.parse', 1, 1, undefined]]);
    // Templates already trim the tag head: unchanged.
    expect(rows(compileTemplate('{{ 1 + }}').diagnostics)).toEqual([['logic.parse', 1, 7, undefined]]);
  });
});

// ---------------------------------------------------------------------------------------------------- P63-12, §6.3 rev 5

describe('P63-12: dropped lore entries are not transformed (§6.3); entries empty at join time are left out (§6.3 rev 5; was R4-3)', () => {
  const lore = (more: Doc = {}) => ({
    anchors: { prompt_top: [{ content: 'P' }], author_note_top: [{ content: 'T' }], ...more },
    named: { side: [{ content: 'S1' }, { content: 'S2' }] },
    at_depth: [{ depth: 0, content: 'D' }],
  });
  const seen = (into: PromptTransformTarget[]) => (targets: readonly PromptTransformTarget[]) => {
    into.push(...targets.filter((t) => t.kind === 'lore'));
    return targets.map((t) => t.text);
  };
  const noAnchors = () => load({ ...base(), blocks: [{ id: 'main', content: 'M' }, { id: 'history', source: { from: 'history' } }] });

  test('without a character anchor and with the note left out, only the at-depth entry is transformed; refs keep their index', async () => {
    const targets: PromptTransformTarget[] = [];
    const r = await assembleWith(noAnchors(), { author_note: null, lore: lore(), hooks: { applyPromptTransforms: seen(targets) } });
    expect(targets.map((t) => [t.text, t.index])).toEqual([['D', 4]]);
    // The unbound report still counts the entries of the dropped slots.
    expect(r.diagnostics.filter((d) => d.code === 'lore.unbound_anchor').map((d) => [data(d).slot, data(d).fallback, data(d).entries])).toEqual([
      ['prompt_top', null, 1],
      ['named:side', null, 2],
    ]);
  });

  test('an ordinary anchor that falls back, and Author\'s Note entries riding a note that is in, are transformed', async () => {
    const targets: PromptTransformTarget[] = [];
    const r = await assembleWith(load(base()), { author_note: 'N', lore: lore(), hooks: { applyPromptTransforms: seen(targets) } });
    expect(targets.map((t) => t.text).sort()).toEqual(['D', 'P', 'T']);
    expect(r.messages.map((m) => m.content)).toContain('P');
  });

  test('a transform error on a dropped entry is not reported, and records name entries by their full-list index', async () => {
    const d: Doc = { ...base(), blocks: [{ id: 'main', content: 'M' }, { id: 'history', source: { from: 'history' } }] };
    d.transforms = [{ id: 'mark', find: 'x', replace: '{{ 1 / 0 }}y', inputs: ['lore'], effects: ['prompt'] }];
    const l = load(d);
    const records: TransformRecord[][] = [];
    const hook = createPromptTransforms({ onRecords: (r) => void records.push(r) });
    const entries = { anchors: { prompt_top: [{ content: 'x' }], author_note_top: [{ content: 'x' }] }, named: { side: [{ content: 'x' }] }, at_depth: [{ depth: 0, content: 'x' }] };
    const r = await assembleWith(l, { author_note: null, lore: entries, hooks: { applyPromptTransforms: hook } });
    expect(r.diagnostics.filter((x) => x.code === 'logic.type').length).toBe(1);
    expect(records).toEqual([[expect.objectContaining({ id: 'mark', messages: ['lore:3'], replaced: 1 })]]);
  });

  test('records name an entry of another binding as lore:<binding>:<id> (FORMAT: one id in two bindings)', async () => {
    const d: Doc = { ...base(), blocks: [{ id: 'main', content: 'M' }, { id: 'history', source: { from: 'history' } }] };
    d.transforms = [{ id: 'mark', find: 'x', replace: 'y', inputs: ['lore'], effects: ['prompt'] }];
    const records: TransformRecord[][] = [];
    const hook = createPromptTransforms({ onRecords: (r) => void records.push(r) });
    const entries = { at_depth: [{ depth: 0, id: 'e1', content: 'x' }, { depth: 0, id: 'e1', binding: 'harbour', content: 'x' }, { depth: 0, id: 'e2', binding: 'input', content: 'x' }] };
    await assembleWith(load(d), { author_note: null, lore: entries, hooks: { applyPromptTransforms: hook } });
    expect(records).toEqual([[expect.objectContaining({ id: 'mark', messages: ['lore:e1', 'lore:harbour:e1', 'lore:e2'] })]]);
  });

  test('§6.3 rev 5 (was R4-3): an entry whose text is "" at join time is not joined (no stray joiner); whitespace is text', async () => {
    const l = load(base());
    const r = await assembleWith(l, { lore: { joiner: '|', anchors: { after_character: [{ content: 'A' }, { content: '' }, { content: 'B' }] } } });
    expect(r.messages.map((m) => m.content)).toEqual(['Hello.', 'A|B']);
    // Emptied by a prompt transform: left out too.
    const t = await assembleWith(l, {
      lore: { joiner: '|', anchors: { after_character: [{ content: 'A' }, { content: 'gone' }, { content: 'B' }] } },
      hooks: { applyPromptTransforms: (ts) => ts.map((x) => (x.text === 'gone' ? '' : x.text)) },
    });
    expect(t.messages.map((m) => m.content)).toEqual(['Hello.', 'A|B']);
    const w = await assembleWith(l, { lore: { joiner: '|', anchors: { after_character: [{ content: 'A' }, { content: ' ' }, { content: 'B' }] } } });
    expect(w.messages.map((m) => m.content)).toEqual(['Hello.', 'A| |B']);
    // Append and Author's Note slots join the same way.
    const an = load({ ...base(), blocks: [{ id: 'an', source: { from: 'author_note' } }, { id: 'p', content: '{{ card.personality }}' }] });
    const s = await assembleWith(an, {
      author_note: 'N',
      card: { name: 'Mara', personality: 'Kind.' },
      lore: { joiner: '|', anchors: { author_note_top: [{ content: '' }, { content: 'T' }], personality_append: [{ content: 'P1' }, { content: '' }, { content: 'P2' }] } },
    });
    expect(s.messages.map((m) => m.content)).toEqual(['T\nN', 'Kind.\n\nP1|P2']);
  });
});
