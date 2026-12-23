// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Preset 0.1 revision 3 (MORS ca59428): focused tests for the Logic and load rows of the revision, one
// describe per item id, with the edge positions the readings fix.
//
// - W2-3 (§4.3, §7.8 roots table): in an option `when`, any use of `opt` other than `opt.<id>` is a load error.
//   §4.3 (rev 4 states reading R3-1): a bare `opt` is reported at the token after it (just after it when it is last).
// - W2-37 (§13): `evaluate: "normal"` does not count; derived sets are cumulative; `preset.profiles` when a declared
//   `requires.profiles` leaves out a used profile. §13 rev 4 states both (invalid items count; compared as written)
//   and adds that a unit that does not parse adds nothing (D4-4; §7.8 / §13 rev 5 state the old reading R4-1: preset-rev4.test.ts, load.test.ts).
// - W2-36 (§12): reserved names are not checked in placement-switch `cases` keys or inside a variable's `default`.
//   §12 rev 4 ("valid or not"; was reading R3-4): an invalid switch keeps the exemption.
// - N-7.5-4 (§7.5): `matches()` allows no number above 1,000 in a braced quantifier (literal: `logic.parse` at the
//   literal; computed: false + `logic.type`); transforms and captures keep §10.4's 1,000,000.
// - D-1 (§7.1): `#set` target keys are 1–64 characters. D-2 (§7.7): dice modifier at most 1000. D-3 (§7.4):
//   `null in map` is a silent false.

import { describe, expect, test } from 'bun:test';
import {
  compileExpr,
  compileTemplate,
  createRun,
  evalTemplate,
  fromJson,
  MemoryStore,
  translatePattern,
  type StaticContext,
  type Value,
} from '../../src/mors/preset/logic/index.ts';
import { isPortableMatchPattern } from '../../src/mors/preset/check.ts';
import { checkPortable } from '../../src/mors/preset/regex/portable.ts';
import { loadPresetValue, type LoadedPreset } from '../../src/mors/preset/load.ts';

type Doc = Record<string, any>;
type Row = [string, number | undefined, number | undefined, string | undefined];

const data = (d: { data?: unknown }): Record<string, unknown> => (d.data ?? {}) as Record<string, unknown>;

/** code, line, col, data.check of each diagnostic. */
const rows = (ds: Array<{ code: string; pos?: { line: number; col: number }; data?: unknown }>): Row[] =>
  ds.map((d) => [d.code, d.pos?.line, d.pos?.col, data(d).check as string | undefined]);

const optionWhen = (src: string, ctx: StaticContext = { kind: 'option_when' }) => compileExpr(src, { id: 'o', path: '/options/0/when', check: ctx });

function env(roots: Record<string, unknown> = {}) {
  const r: Record<string, Value> = {};
  for (const k of Object.keys(roots)) r[k] = fromJson(roots[k]);
  return { run: createRun(42n), roots: r, turn: new MemoryStore(), chat: new MemoryStore(), picks: new MemoryStore(), id: 't' };
}

/** Compiles (must compile clean) and runs a template. */
function run(src: string, roots: Record<string, unknown> = {}) {
  const c = compileTemplate(src, { id: 't' });
  expect(c.diagnostics).toEqual([]);
  return evalTemplate(c.template, env(roots));
}

const base = (): Doc => ({
  format: 'mors.preset',
  version: '0.1',
  id: 'test.preset',
  name: 'Test',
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

// ---------------------------------------------------------------------------------------------------- W2-3

describe('W2-3: an option when uses opt only as opt.<id> (§4.3)', () => {
  test('a bare opt is reported at the token after it', () => {
    expect(rows(optionWhen('len(opt) > 0').diagnostics)).toEqual([['logic.parse', 1, 8, 'bare_option_root']]);
    expect(rows(optionWhen('opt == null').diagnostics)).toEqual([['logic.parse', 1, 5, 'bare_option_root']]);
    expect(rows(optionWhen('keys(opt)').diagnostics)).toEqual([['logic.parse', 1, 9, 'bare_option_root']]);
    expect(rows(optionWhen('default(opt, 1)').diagnostics)).toEqual([['logic.parse', 1, 12, 'bare_option_root']]);
  });
  test('when opt is last, at the end of the source (§14 end-of-input rule)', () => {
    expect(rows(optionWhen('opt').diagnostics)).toEqual([['logic.parse', 1, 4, 'bare_option_root']]);
    expect(rows(optionWhen("'a' in opt").diagnostics)).toEqual([['logic.parse', 1, 11, 'bare_option_root']]);
    expect(rows(optionWhen('opt.a and\nopt').diagnostics)).toEqual([['logic.parse', 2, 4, 'bare_option_root']]);
  });
  test('id and path are the option when’s; the diagnostic is an error', () => {
    const d = optionWhen('len(opt) > 0').diagnostics[0];
    expect([d?.id, d?.path, d?.level]).toEqual(['o', '/options/0/when', 'error']);
  });
  test('one diagnostic per occurrence; computed and bare together give two', () => {
    expect(rows(optionWhen('opt.a and opt').diagnostics)).toEqual([['logic.parse', 1, 14, 'bare_option_root']]);
    expect(rows(optionWhen('len(opt) + len(opt) > 0').diagnostics)).toEqual([
      ['logic.parse', 1, 8, 'bare_option_root'],
      ['logic.parse', 1, 19, 'bare_option_root'],
    ]);
    expect(rows(optionWhen('opt[opt.k] or len(opt) > 0').diagnostics)).toEqual([
      ['logic.parse', 1, 4, 'computed_option_member'],
      ['logic.parse', 1, 22, 'bare_option_root'],
    ]);
  });
  test('a parenthesised opt: (opt).a is a named member, (opt) alone is bare at the closing parenthesis', () => {
    expect(optionWhen('(opt).a').diagnostics).toEqual([]);
    expect(rows(optionWhen('(opt)').diagnostics)).toEqual([['logic.parse', 1, 5, 'bare_option_root']]);
    expect(rows(optionWhen("(opt)['a']").diagnostics)).toEqual([['logic.parse', 1, 6, 'computed_option_member']]);
  });
  test('named members and indexes into a named member stay legal', () => {
    expect(optionWhen("opt.a and opt.l[0] == 'x' and opt.m['k']").diagnostics).toEqual([]);
  });
  test('other kinds of unit may still use a bare opt', () => {
    expect(optionWhen('len(opt) > 0', { kind: 'condition' }).diagnostics).toEqual([]);
    expect(optionWhen('len(opt) > 0', { kind: 'capture_when' }).diagnostics).toEqual([]);
    expect(optionWhen('len(opt) > 0', { kind: 'transform_when' }).diagnostics).toEqual([]);
    expect(compileTemplate('{{ len(opt) }}', { check: { kind: 'template' } }).diagnostics).toEqual([]);
  });
  test('at load: the option is invalid (inactive), the diagnostic carries the option when’s pointer', () => {
    const d = base();
    d.options = [
      { id: 'a', type: 'toggle', label: 'A', default: true },
      { id: 'b', type: 'toggle', label: 'B', when: 'len(opt) > 0' },
    ];
    const l = load(d);
    expect(l.diagnostics.map((x) => [x.code, x.id, x.path, x.pos?.col, data(x).check])).toEqual([['logic.parse', 'b', '/options/1/when', 8, 'bare_option_root']]);
    expect([...l.invalid.options]).toEqual(['b']);
  });
});

// ---------------------------------------------------------------------------------------------------- W2-37

describe('W2-37: profiles (§13)', () => {
  const profiles = (edit: (d: Doc) => void): { profiles: string[]; warn: Array<[string, string, string | undefined, unknown]> } => {
    const d = base();
    edit(d);
    const l = load(d);
    return {
      profiles: l.profiles,
      warn: l.diagnostics.filter((x) => x.code === 'preset.profiles').map((x) => [x.level, x.path ?? '', x.id, data(x).missing]),
    };
  };
  test('evaluate: "normal" does not count; "early" and "late" are Logic', () => {
    expect(profiles((d) => void (d.blocks[0].evaluate = 'normal')).profiles).toEqual(['core']);
    expect(profiles((d) => void (d.blocks[0].evaluate = 'early')).profiles).toEqual(['core', 'logic']);
  });
  test('State brings Logic; Transforms alone brings nothing', () => {
    expect(profiles((d) => void (d.blocks[0].when = "chat.m == 'x'")).profiles).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.transforms = [{ id: 't', find: 'x', inputs: ['assistant'], effects: ['display'] }])).profiles).toEqual(['core', 'transforms']);
  });
  test('a read of chat in a transform when or tag is State', () => {
    expect(
      profiles((d) => void (d.transforms = [{ id: 't', find: 'x', replace: '{{ chat.m }}', inputs: ['assistant'], effects: ['display'] }])).profiles,
    ).toEqual(['core', 'logic', 'state', 'transforms']);
  });
  test('§13: an invalid unit that parses still counts (a chat read in an option when, which may read only opt; §13 rev 5, was R4-1)', () => {
    const r = loadPresetValue({ ...base(), options: [{ id: 'o', type: 'toggle', label: 'O', when: "chat.m == 'x'" }] });
    if (r.status !== 'loaded') throw new Error(r.status);
    expect(r.loaded.invalid.options.has('o')).toBe(true);
    expect(r.loaded.profiles).toEqual(['core', 'logic', 'state']);
  });
  test('one warning at /requires/profiles listing every missing profile, in profile order', () => {
    const one = profiles((d) => {
      d.variables = [{ name: 'm', scope: 'chat' }];
      d.requires = { profiles: ['core', 'state'] };
    });
    expect(one.warn).toEqual([['warning', '/requires/profiles', undefined, ['logic']]]);
    const several = profiles((d) => {
      d.variables = [{ name: 'm', scope: 'chat' }];
      d.transforms = [{ id: 't', find: 'x', inputs: ['assistant'], effects: ['display'] }];
      d.requires = { profiles: ['core'] };
    });
    expect(several.warn).toEqual([['warning', '/requires/profiles', undefined, ['logic', 'state', 'transforms']]]);
  });
  test('an empty declared list warns about Core', () => {
    expect(profiles((d) => void (d.requires = { profiles: [] })).warn).toEqual([['warning', '/requires/profiles', undefined, ['core']]]);
  });
  test('no warning: the declared list covers the derived set, or requires.profiles is absent', () => {
    expect(profiles((d) => void (d.requires = { profiles: ['core'] })).warn).toEqual([]);
    expect(profiles((d) => void (d.requires = { profiles: ['transforms', 'core'] })).warn).toEqual([]);
    expect(profiles((d) => void (d.requires = { state: 'S1' })).warn).toEqual([]);
    expect(profiles((d) => void (d.requires = { profiles: ['core', 'logic', 'state'], state: 'S1' })).warn).toEqual([]);
  });
  test('a warning does not reject the preset', () => {
    const d = base();
    d.requires = { profiles: [] };
    expect(load(d).hasErrors).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------- W2-36

describe('W2-36: reserved names in cases keys and variable defaults are not checked (§12; rev 4 "valid or not", was R3-4)', () => {
  const reserved = (l: LoadedPreset): string[] => l.diagnostics.filter((x) => data(x).check === 'reserved_name').map((x) => x.path ?? '');
  const withSwitch = (by: string): Doc => {
    const d = base();
    d.options = [
      { id: 'conn', type: 'choice', label: 'C', choices: [{ value: 'proxy', label: 'P' }, { value: 'password', label: 'W' }] },
      { id: 'multi', type: 'choice', label: 'M', max: 2, choices: [{ value: 'proxy', label: 'P' }, { value: 'x', label: 'X' }] },
    ];
    d.blocks.push({ id: 'moving', content: 'x', placement: { by, cases: { proxy: { position: 'sequence' }, password: { position: 'sequence', order: 2 } } } });
    return d;
  };
  test('a choice value proxy as a cases key', () => {
    const l = load(withSwitch('conn'));
    expect(reserved(l)).toEqual([]);
    expect(l.hasErrors).toBe(false);
  });
  test('an invalid switch (by names a multi-select choice) keeps the exemption', () => {
    const l = load(withSwitch('multi'));
    expect(l.invalid.switches.size).toBe(1);
    expect(reserved(l)).toEqual([]);
  });
  test('anything inside a variable default, every scope, any depth', () => {
    const d = base();
    d.variables = [
      { name: 'story', scope: 'chat', type: 'map', default: { password: 'swordfish', nested: [{ api_key: 1 }] } },
      { name: 'g', scope: 'global', default: [{ proxy: { endpoint: 'x' } }] },
      { name: 't', scope: 'turn', default: { base_url: 'u' } },
    ];
    expect(reserved(load(d))).toEqual([]);
  });
  test('the same member names elsewhere are still checked: cases / default members inside native and extensions', () => {
    const d = base();
    d.native = { 'vendor@1': { placement: { cases: { proxy: 1 } } } };
    d.extensions = { 'vendor.x': { variables: [{ default: { password: 1 } }], default: { api_key: 2 } } };
    expect(reserved(load(d))).toEqual([
      '/native/vendor@1/placement/cases/proxy',
      '/extensions/vendor.x/variables/0/default/password',
      '/extensions/vendor.x/default/api_key',
    ]);
  });
});

// ---------------------------------------------------------------------------------------------------- N-7.5-4

describe('N-7.5-4: matches() allows no braced number above 1,000 (§7.5)', () => {
  const loadRows = (src: string): Row[] => rows(compileTemplate(src, { id: 't', check: { kind: 'template', isPortable: isPortableMatchPattern } }).diagnostics);
  test('translatePattern: count_too_large for any number above 1,000, leading zeros ignored', () => {
    for (const p of ['a{1001}', 'a{1001,}', 'a{0,1001}', 'a{01001}', 'a{1000000}', `a{${'9'.repeat(400)}}`, 'x(?:a{2}){1001}?']) {
      const t = translatePattern(p);
      expect([p, t.ok ? 'ok' : t.reason]).toEqual([p, 'count_too_large']);
    }
    expect(translatePattern('a{1001}')).toEqual({ ok: false, reason: 'count_too_large', detail: '{1001}' });
  });
  test('translatePattern: 1,000 and braces that are not quantifiers pass', () => {
    for (const p of ['a{1000}', 'a{1000,}', 'a{0,1000}', 'a{1000}?', 'a{0001000}', '\\{1001\\}', '[{1001}]', '\\u{1F600}', '\\p{L}{3}']) {
      const t = translatePattern(p);
      expect([p, t.ok]).toEqual([p, true]);
    }
  });
  test('a literal pattern is logic.parse at the literal (col of the quote)', () => {
    expect(loadRows("{{ matches('a', 'a{1001}') }}")).toEqual([['logic.parse', 1, 17, undefined]]);
    expect(loadRows("{{ matches('a', 'a{1001,}') }}")).toEqual([['logic.parse', 1, 17, undefined]]);
    expect(loadRows("{{ matches('a', 'a{0,1001}') }}")).toEqual([['logic.parse', 1, 17, undefined]]);
    // Allowed by §10.4 rule 4 (1,000,000), refused by §7.5: the row that shows the two bounds differ. One report.
    expect(loadRows("{{ matches('a', 'a{1000000}') }}")).toEqual([['logic.parse', 1, 17, undefined]]);
    expect(compileTemplate("{{ matches('a', 'a{1001}') }}").diagnostics[0]?.message).toMatch(/at most 1,000/);
  });
  test('in a condition too', () => {
    expect(rows(compileExpr("matches(chat.s, 'b{2000}')").diagnostics)).toEqual([['logic.parse', 1, 17, undefined]]);
  });
  test('a literal at 1,000 compiles and runs', () => {
    expect(run("{{ matches(global.s, '^a{1000}$') }}", { global: { s: 'a'.repeat(1000) } }).output).toBe('true');
    expect(run("{{ matches(global.s, '^a{1000,}$') }}", { global: { s: 'a'.repeat(999) } }).output).toBe('false');
    // Leading zeros are the number (ECMAScript), also on re2js, which would read `{0003}` as text.
    expect(run("{{ matches('aaa', '^a{0003}$') }} {{ matches('aaaa', '^a{02,003}$') }} {{ matches('aaaa', '^a{0002,}$') }}").output).toBe('true false true');
    expect(run("{{ matches('{1001}', '^\\\\{1001\\\\}$') }}").output).toBe('true');
  });
  test('a computed pattern: false + logic.type (reason count_too_large) at the call', () => {
    for (const p of ['a{1001}', 'a{1000000}', 'a{1001,}']) {
      const r = run("{{ matches('a', global.p) }}", { global: { p } });
      expect([p, r.output, r.diagnostics.map((d) => [d.code, d.pos?.col, data(d).reason])]).toEqual([p, 'false', [['logic.type', 4, 'count_too_large']]]);
    }
    const ok = run('{{ matches(global.s, global.p) }}', { global: { s: 'a'.repeat(1000), p: '^a{1000}$' } });
    expect([ok.output, ok.diagnostics]).toEqual(['true', []]);
  });
  test('the cap is §7.5’s own: the §10.4 profile (transforms, captures, the portable rule) keeps 1,000,000', () => {
    expect(isPortableMatchPattern('a{1001}')).toBe(true);
    expect(checkPortable('a{1000000}', { kind: 'capture', flags: 'u' }).portable).toBe(true);
    expect(checkPortable('a{1000001}', { kind: 'capture', flags: 'u' }).portable).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------- D-1, D-2, D-3

describe('D-1: #set target keys are 1–64 characters (§7.1)', () => {
  test('64 passes, 65 is logic.parse at the first bad key segment (§7.8/§14 position)', () => {
    const k64 = 'k'.repeat(64);
    const ok = compileTemplate(`{{#set turn.m.${k64} = 1}}`, { id: 't' });
    expect(ok.diagnostics).toEqual([]);
    // `{{#set ` is 7 characters: the target starts at col 8, `turn.m.` puts the key at col 15.
    expect(rows(compileTemplate(`{{#set turn.m.${k64}x = 1}}`, { id: 't' }).diagnostics)).toEqual([['logic.parse', 1, 15, undefined]]);
    // `chat.m.a.` puts the second key at col 17; the valid first key `a` is skipped.
    expect(rows(compileTemplate(`{{#set chat.m.a.${'0'.repeat(65)}}}x{{/set}}`, { id: 't' }).diagnostics)).toEqual([['logic.parse', 1, 17, undefined]]);
    expect(rows(compileTemplate(`{{#set chat.mood.${'x'.repeat(65)}.b = 1}}`, { id: 't' }).diagnostics)).toEqual([['logic.parse', 1, 18, undefined]]);
  });
});

describe('D-2: the dice modifier is at most 1000 (§7.7)', () => {
  test('±1000 rolls; ±1001 is null + logic.type with no draw', () => {
    const a = run("[{{ roll('1d6+1000') }}]");
    expect(a.draws.length).toBe(1);
    expect(Number(a.output.slice(1, -1))).toBeGreaterThanOrEqual(1001);
    expect(run("[{{ roll('d1-1000') }}]").output).toBe('[-999]');
    for (const d of ['1d6+1001', '1d6-1001', 'd6+99999999999999999999']) {
      const r = run(`[{{ roll('${d}') }}]`);
      expect([d, r.output, r.draws.length, r.diagnostics.map((x) => x.code)]).toEqual([d, '[]', 0, ['logic.type']]);
    }
  });
});

describe('D-3: null in a map is a silent false (§7.4)', () => {
  test('in / not in', () => {
    const r = run('{{ null in global.m }} {{ null not in global.m }} {{ null in global.s }}', { global: { m: { a: 1 }, s: 'null' } });
    expect([r.output, r.diagnostics]).toEqual(['false true false', []]);
  });
  test('other non-key types still warn', () => {
    const r = run('{{ true in global.m }}', { global: { m: { true: 1 } } });
    expect([r.output, r.diagnostics.map((d) => d.code)]).toEqual(['false', ['logic.type']]);
  });
});
