// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Logic, the 2026-12-23 revision of MORS Preset 0.1 (MORS 7d8c3aa): focused tests for each Logic decision of
// the revision, one describe per item id. The vendored Logic table (regenerated for the revision, MORS branch
// tests-rev2) now covers these too; the focused tests stay as rp-core's own pins of each decision.
//
// - G1 (§7.1 Whitespace): block `{{#set x}}` and `{{/set}}` lines are standalone; `#raw` keeps a line.
// - FB1 (§7.4 Numeric strings): `[+-]?[0-9]+(\.[0-9]+)?`, so `+5` is numeric.
// - N-7.4-1 (§7.4): rp-core reading where the text is silent: a numeric-looking string whose number is not finite
//   (about 310+ digits) is not numeric, so "Infinity" never reaches output.
// - G17 (§7.5 keys, §7.1 Loops): `keys()` and `#each` over a map follow UTF-16 code unit order.
// - G27 (§7.2 grammar): postfix applies to names, calls, lists and parenthesised expressions, not to literals.
// - I3 (§4.3, §7.8 roots table): computed members of `opt` (`opt[x]`) in an option `when` are a load error (and,
//   since rev3 W2-3, a bare `opt` too; preset-rev3-logic.test.ts has the edges).
// - N-7.5-1 (§7.5 matches): a literal pattern with lookaround or backreferences is a load error; a computed one is
//   checked at run time wherever matches() runs (block content, option and capture `when`).
// - N-7.7-1 (§7.7): dice notation may omit N (`d6` = `1d6`).
// - N-7.2-1 (§7.2): `\u{…}` takes 1–6 hex digits.
// - N-7.5-2 (§7.5 get): `get(map, key, d?)` on a list is a wrong-type argument (null + logic.type, never `d`).

import { describe, expect, test } from 'bun:test';
import {
  asNumber,
  compileExpr,
  compileTemplate,
  createRun,
  evalExpr,
  evalTemplate,
  fromJson,
  isNumericString,
  keysByUtf16,
  MemoryStore,
  type EvalResult,
  type StaticContext,
  type Value,
} from '../../src/mors/preset/logic/index.ts';
import { compareCodePoints } from '../../src/mors/preset/logic/values.ts';
import { runCase, type CaseDocument } from '../../src/mors/preset/case.ts';
import { isPortableMatchPattern } from '../../src/mors/preset/check.ts';

type Pos = { line: number; col: number };

function env(roots: Record<string, unknown> = {}, seed = 42n): Parameters<typeof evalTemplate>[1] & { turn: MemoryStore } {
  const r: Record<string, Value> = {};
  for (const k of Object.keys(roots)) r[k] = fromJson(roots[k]);
  return { run: createRun(seed), roots: r, turn: new MemoryStore(), chat: new MemoryStore(), picks: new MemoryStore(), id: 't' };
}

/** Compiles and runs a template; fails the test when it does not compile. */
function run(src: string, roots: Record<string, unknown> = {}): EvalResult & { turn: MemoryStore } {
  const c = compileTemplate(src, { id: 't' });
  expect(c.diagnostics).toEqual([]);
  const e = env(roots);
  return { ...evalTemplate(c.template, e), turn: e.turn };
}

const out = (src: string, roots: Record<string, unknown> = {}): string => run(src, roots).output;

/** The codes and positions of a run's diagnostics. */
const diags = (r: { diagnostics: Array<{ code: string; pos?: { line: number; col: number } }> }): Array<[string, Pos | undefined]> =>
  r.diagnostics.map((d) => [d.code, d.pos ? { line: d.pos.line, col: d.pos.col } : undefined]);

/** The load errors of a template (it must not compile). */
function loadErrors(src: string): Array<[string, Pos | undefined]> {
  const c = compileTemplate(src, { id: 't' });
  expect(c.ok).toBe(false);
  return diags(c);
}

describe('G1: block #set and /set lines are standalone (§7.1)', () => {
  test('LF', () => {
    const r = run('A\n{{#set turn.x}}\nhi\n{{/set}}\nB');
    expect(r.output).toBe('A\nB');
    expect(r.turn.get('x')).toBe('hi');
  });
  test('CRLF and CR', () => {
    expect(out('A\r\n{{#set turn.x}}\r\nhi\r\n{{/set}}\r\nB')).toBe('A\r\nB');
    expect(out('A\r{{#set turn.x}}\rhi\r{{/set}}\rB')).toBe('A\rB');
  });
  test('indented tags with trailing whitespace (U+00A0 included)', () => {
    expect(out('A\n  {{#set turn.x}}  \nhi\n\t{{/set}}  \nB')).toBe('A\nB');
  });
  test('a ~ on a standalone block #set still takes the previous line break', () => {
    expect(out('A\n{{~#set turn.x}}\nhi\n{{/set}}\nB')).toBe('AB');
  });
  test('a #raw tag on the /set line makes it non-standalone', () => {
    expect(out('A\n{{#set turn.x}}\nhi\n{{/set}}{{#raw}}{{/raw}}\nB')).toBe('A\n\nB');
  });
  test('text on the line keeps it', () => {
    expect(out('A\n{{#set turn.x}}hi{{/set}}.\nB')).toBe('A\n.\nB');
  });
  test('a block #set with only whitespace content stays empty', () => {
    const r = run('A\n{{#set turn.x}}\n{{/set}}\nB');
    expect(r.output).toBe('A\nB');
    expect(r.turn.get('x')).toBe('');
  });
});

describe('FB1: a leading plus sign makes a numeric string (§7.4)', () => {
  test('isNumericString and asNumber', () => {
    expect(isNumericString('+5')).toBe(true);
    expect(isNumericString('+2.5')).toBe(true);
    expect(isNumericString('-0')).toBe(true);
    expect(asNumber('+3')).toBe(3);
    for (const s of ['++1', '+ 1', '+', '+-1', '+.5', '+1.', ' +1']) expect([s, isNumericString(s)]).toEqual([s, false]);
  });
  test('equality, ordering, arithmetic, number(), indexing', () => {
    expect(out("{{ '+1' == 1 }} {{ '+0' == 0 }} {{ '+1' == '1.0' }}")).toBe('true true true');
    expect(out("{{ '+2' < 3 }} {{ '+3' * 2 }} {{ -'+3' }} {{ number('+5') }} {{ '+7' % 4 }}")).toBe('true 6 -3 5 3');
    expect(out("{{ global.l['+1'] }}", { global: { l: ['a', 'b'] } })).toBe('b');
  });
  test("'+0' is numeric but stays truthy", () => {
    expect(out("{{ has('+0') }} {{ '+0' ? 'y' : 'n' }}")).toBe('true y');
  });
  test("'++1' and '+ 1' are not numeric", () => {
    expect(out("{{ '++1' == 1 }} {{ '+ 1' == 1 }} [{{ number('++1') }}]")).toBe('false false []');
    const r = run("[{{ '++1' < 2 }}]");
    expect(r.output).toBe('[false]');
    expect(r.diagnostics.map((d) => d.code)).toEqual(['logic.type']);
  });
});

describe('N-7.4-1: a numeric string whose number is not finite is not numeric (rp-core reading)', () => {
  const huge = '9'.repeat(400);
  const other = '8'.repeat(400);
  test('helpers', () => {
    expect(isNumericString(huge)).toBe(false);
    expect(asNumber(huge)).toBeUndefined();
    expect(asNumber('-' + huge)).toBeUndefined();
    // The largest doubles are still numeric.
    expect(asNumber('1' + '0'.repeat(308))).toBe(1e308);
    expect(isNumericString('0.' + '1'.repeat(400))).toBe(true);
  });
  test('number() gives null instead of Infinity; equality is by text; arithmetic warns', () => {
    const roots = { global: { a: huge, b: other } };
    expect(out('[{{ number(global.a) }}]', roots)).toBe('[]');
    expect(out('{{ global.a == global.b }} {{ global.a == global.a }}', roots)).toBe('false true');
    const r = run('[{{ global.a + 1 }}]', roots);
    expect(r.output).toBe('[]');
    expect(r.diagnostics.map((d) => d.code)).toEqual(['logic.type']);
  });
});

describe('G17: keys() and #each over a map use UTF-16 code unit order (§7.5, §7.1)', () => {
  const roots = { global: { m: { '\u{1F600}': 'astral', '｡': 'bmp', b: 'b', B: 'B' } } };
  test('keys()', () => {
    expect(out('{{ keys(global.m) }}', roots)).toBe('B, b, \u{1F600}, ｡');
  });
  test('#each over a map', () => {
    expect(out('{{#each v in global.m}}{{ v }} {{/each}}', roots)).toBe('B b astral bmp ');
  });
  test('keys() agrees with map output order', () => {
    expect(out('{{ keys(global.m) == keys(global.m) }}|{{ global.m }}', roots)).toBe('true|{"B":"B","b":"b","😀":"astral","｡":"bmp"}');
  });
  test('keysByUtf16 sorts like JavaScript; compareCodePoints (lore slot order) is unchanged', () => {
    expect(keysByUtf16({ '｡': 1, '\u{1F600}': 2 })).toEqual(['\u{1F600}', '｡']);
    expect(['\u{1F600}', '｡'].sort(compareCodePoints)).toEqual(['｡', '\u{1F600}']);
  });
});

describe('G27: postfix does not apply to literals (§7.2)', () => {
  test('member or index on a literal is a parse error at the . or [', () => {
    expect(loadErrors('[{{ 1.x }}]')).toEqual([['logic.parse', { line: 1, col: 6 }]]);
    expect(loadErrors('[{{ null.x }}]')).toEqual([['logic.parse', { line: 1, col: 9 }]]);
    expect(loadErrors('[{{ true.x }}]')).toEqual([['logic.parse', { line: 1, col: 9 }]]);
    expect(loadErrors('[{{ false[0] }}]')).toEqual([['logic.parse', { line: 1, col: 10 }]]);
    expect(loadErrors("[{{ 'abc'[0] }}]")).toEqual([['logic.parse', { line: 1, col: 10 }]]);
    expect(loadErrors('[{{ "abc".x }}]')).toEqual([['logic.parse', { line: 1, col: 10 }]]);
    expect(loadErrors('[{{ 1.5.x }}]')).toEqual([['logic.parse', { line: 1, col: 8 }]]);
    expect(loadErrors('[{{ -1.x }}]')).toEqual([['logic.parse', { line: 1, col: 7 }]]);
  });
  test("a '.' with no name after it keeps the general error at the next token", () => {
    expect(loadErrors('{{ 1. }}')).toEqual([['logic.parse', { line: 1, col: 6 }]]);
  });
  test('the message says why', () => {
    const c = compileTemplate('{{ 1.x }}');
    expect(c.diagnostics[0]?.message).toMatch(/literal/);
  });
  test('in a condition too', () => {
    const c = compileExpr('true.x');
    expect(diags(c)).toEqual([['logic.parse', { line: 1, col: 5 }]]);
  });
  test('parenthesised literals, lists, calls and names keep postfix', () => {
    const r = run("[{{ (1).x }}][{{ ('abc')[0] }}][{{ [1, 2][1] }}][{{ split('a,b', ',')[0] }}][{{ global.l[0] }}]", { global: { l: ['z'] } });
    expect(r.output).toBe('[][][2][a][z]');
    expect(r.diagnostics.map((d) => d.code)).toEqual(['logic.type', 'logic.type']);
  });
  test('a literal followed by an operator is unaffected', () => {
    expect(out("{{ 1 + 2 }} {{ 'a' ~ 'b' }} {{ 1 in [1] }}")).toBe('3 ab true');
  });
});

describe('I3: computed opt members in an option when are a load error (§4.3)', () => {
  const ow: StaticContext = { kind: 'option_when' };
  const check = (src: string, ctx: StaticContext = ow) => compileExpr(src, { id: 'o', path: '/options/0/when', check: ctx });
  test("opt['p'] and opt[x]", () => {
    const a = check("opt['p']");
    expect(a.ok).toBe(false);
    expect(a.diagnostics.map((d) => [d.code, d.pos?.col, (d.data as { check?: string } | undefined)?.check, d.id, d.path])).toEqual([
      ['logic.parse', 4, 'computed_option_member', 'o', '/options/0/when'],
    ]);
    const b = check("opt.a and opt[opt.k ~ '']");
    expect(b.diagnostics.map((d) => [d.code, d.pos?.col, (d.data as { check?: string }).check])).toEqual([['logic.parse', 14, 'computed_option_member']]);
  });
  test('named members, and indexing into a named member, stay legal', () => {
    expect(check("opt.a and opt.l[0] == 'x' and opt.m['k']").diagnostics).toEqual([]);
  });
  test('a bare opt is a load error too since rev3 (W2-3; reading R3-1: at the token after it)', () => {
    expect(check('len(opt) > 0').diagnostics.map((d) => [d.code, d.pos?.col, (d.data as { check?: string }).check])).toEqual([
      ['logic.parse', 8, 'bare_option_root'],
    ]);
  });
  test('other kinds of unit may still use computed opt members', () => {
    expect(check("opt['p']", { kind: 'condition' }).diagnostics).toEqual([]);
    expect(check("opt['p']", { kind: 'capture_when' }).diagnostics).toEqual([]);
    expect(compileTemplate("{{ opt['p'] }}", { check: { kind: 'template' } }).diagnostics).toEqual([]);
  });
});

describe('N-7.5-1: literal matches() patterns with lookaround or backreferences are load errors (§7.5)', () => {
  test('lookahead, lookbehind, backreferences', () => {
    expect(loadErrors("{{ matches('x', '(?=x)') }}")).toEqual([['logic.parse', { line: 1, col: 17 }]]);
    expect(loadErrors("{{ matches('aa', '(a)\\\\1') }}")).toEqual([['logic.parse', { line: 1, col: 18 }]]);
    expect(loadErrors("{{ matches('x', '(?<!a)x') }}")).toEqual([['logic.parse', { line: 1, col: 17 }]]);
    expect(loadErrors("{{ matches('aa', '(?<n>a)\\\\k<n>') }}")).toEqual([['logic.parse', { line: 1, col: 18 }]]);
  });
  test('in a condition too', () => {
    expect(diags(compileExpr("matches(chat.s, '(?!a)')"))).toEqual([['logic.parse', { line: 1, col: 17 }]]);
  });
  test('the message names the reason', () => {
    expect(compileTemplate("{{ matches('x', '(?=x)') }}").diagnostics[0]?.message).toMatch(/lookaround/);
  });
  test('a computed pattern is checked at run time: false + logic.type', () => {
    for (const p of ['(?=x)', '(a)\\1']) {
      const r = run("{{ matches('aa', global.p) }}", { global: { p } });
      expect(r.output).toBe('false');
      expect(r.diagnostics.map((d) => [d.code, (d.data as { reason?: string }).reason])).toEqual([['logic.type', 'needs_backtracking']]);
    }
  });
  test('named groups, classes and escapes are not backreferences', () => {
    expect(out("{{ matches('ab', '(?<n>a)b') }} {{ matches('a1', '(a)\\\\d') }} {{ matches('\\u{0}', '\\\\0') }}")).toBe('true true true');
  });
  test('a literal pattern must be portable (§10.4); one that does not compile is reported once', () => {
    const check = { kind: 'template' as const, isPortable: isPortableMatchPattern };
    const codes = (src: string): Array<[string, string | undefined, number | undefined]> =>
      compileTemplate(src, { check }).diagnostics.map((d) => [d.code, (d.data as { check?: string } | undefined)?.check, d.pos?.col]);
    expect(codes("{{ matches('aa', '(?:a+){2}') }}")).toEqual([['logic.parse', 'pattern_not_portable', 18]]);
    // rev3 (N-7.5-4): a braced number above 1,000 is now §7.5's own parse error, which comes first (one report).
    expect(codes("{{ matches('a', 'a{1000001}') }}")).toEqual([['logic.parse', undefined, 17]]);
    expect(codes("{{ matches('a', '[') }}")).toHaveLength(1);
    expect(codes("{{ matches('a', '(?i)a') }}")).toHaveLength(1);
  });
  // Review fix: §7.5 "`pattern` must be portable (§10.4) … a computed one at run time (… `false` + `logic.type`)"
  // holds wherever matches() runs, so an option `when` and a capture `when` check a computed pattern as block content
  // does. `(?:a+){2}` fails rule 2 (a counted repeat over a group that can repeat, R1).
  test('a computed non-portable pattern is false + logic.type in block content, option when and capture when alike', async () => {
    const doc = {
      format: 'mors.preset.case',
      version: '0.1',
      id: 'matches-portable',
      preset: {
        inline: {
          format: 'mors.preset',
          version: '0.1',
          id: 'org.example.matches-portable',
          name: 'Matches portable',
          options: [
            { id: 'pat', type: 'text', label: 'Pattern', default: '(?:a+){2}' },
            { id: 'dep', type: 'toggle', label: 'Dependent', default: true, when: "matches('aaaa', opt.pat)" },
          ],
          variables: [{ name: 'n', scope: 'chat', type: 'number', default: 0 }],
          blocks: [{ id: 'sys', content: "C={{ matches('aaaa', opt.pat) }} dep={{ opt.dep }}" }],
          captures: [{ id: 'c', pattern: 'X', when: "matches('aaaa', opt.pat)", ops: [{ op: 'add', var: 'chat.n', value: '1' }] }],
        },
      },
      engine: { state_level: 'S2' },
      card: { name: 'Mara', description: 'd', personality: '', scenario: '', tags: [] },
      persona: { name: 'Ilya', description: '', pronouns: null },
      history: [{ id: 'm1', role: 'user', content: 'hi' }],
      model: { id: 'x', context: 32000, prefill: true, system_role: true, reasoning: false },
      gen: { type: 'normal' },
      seed: '42',
      reply: { text: 'X', status: 'completed' },
    } as unknown as CaseDocument;
    const r = await runCase(doc, { baseDir: '.' });
    expect(r.errors).toEqual([]);
    // The option `when` is false, so the dependent toggle falls back to off (§4.3).
    expect(r.assembly!.messages[0]!.content).toBe('C=false dep=false');
    const notPortable = r.diagnostics.filter((d) => d.code === 'logic.type' && (d.data as { reason?: string } | undefined)?.reason === 'not_portable');
    expect(notPortable.map((d) => d.path).sort()).toEqual(['/blocks/0/content', '/captures/0/when', '/options/1/when']);
    // The capture did not run, so nothing was committed.
    const stage = r.commit as unknown as { commit: { captures: unknown[] }; state_after: { chat: { n: number } } };
    expect(stage.commit.captures).toEqual([]);
    expect(stage.state_after.chat.n).toBe(0);
  });
});

describe('N-7.7-1: dice notation may omit N (§7.7)', () => {
  test("roll('d6') is roll('1d6')", () => {
    const a = run("[{{ roll('d6') }}]");
    const b = run("[{{ roll('1d6') }}]");
    expect(a.output).toBe('[5]');
    expect(a.output).toBe(b.output);
    expect(a.draws.length).toBe(1);
    expect(a.diagnostics).toEqual([]);
  });
  test('with a modifier', () => {
    expect(out("{{ roll('d20+3') }}")).toBe(out("{{ roll('1d20+3') }}"));
    expect(out("{{ roll('d1-1') }}")).toBe('0');
  });
  test('bad forms still take no draw', () => {
    for (const d of ['d', 'dd6', 'D6', 'd0', '0d6', 'd1001', ' d6', 'd6+']) {
      const r = run(`[{{ roll('${d}') }}]`);
      expect([d, r.output, r.draws.length, r.diagnostics.map((x) => x.code)]).toEqual([d, '[]', 0, ['logic.type']]);
    }
  });
});

describe('N-7.2-1: \\u{…} takes 1–6 hex digits (§7.2)', () => {
  test('six digits, leading zeros included', () => {
    expect(out("{{ '\\u{000041}' }}{{ '\\u{10FFFF}' == '\\u{10ffff}' }}")).toBe('Atrue');
  });
  test('seven or more digits are a load error', () => {
    expect(loadErrors("{{ '\\u{0000041}' }}")).toEqual([['logic.parse', { line: 1, col: 5 }]]);
    expect(loadErrors("{{ '\\u{000000041}' }}")).toEqual([['logic.parse', { line: 1, col: 5 }]]);
  });
  test('the message names the limit', () => {
    expect(compileTemplate("{{ '\\u{0000041}' }}").diagnostics[0]?.message).toMatch(/1.6 hex digits/);
  });
});

describe('N-7.5-2: get() takes a map (§7.5)', () => {
  test('a list is a wrong-type argument: null + logic.type, never the default', () => {
    const r = run("{{ get([1, 2], 1) }}|{{ get([1, 2], -1) }}|{{ get([1, 2], 5, 'd') }}");
    expect(r.output).toBe('||');
    expect(diags(r)).toEqual([
      ['logic.type', { line: 1, col: 4 }],
      ['logic.type', { line: 1, col: 25 }],
      ['logic.type', { line: 1, col: 47 }],
    ]);
  });
  test('maps are unchanged', () => {
    expect(out("{{ get(global.m, 'a') }}|{{ get(global.m, 'zz', 'd') }}", { global: { m: { a: 'x' } } })).toBe('x|d');
  });
  test('the value of a get() on a list in a condition is null', () => {
    const c = compileExpr('get([1], 0)');
    const r = evalExpr(c.expr, env());
    expect(r.value).toBeNull();
    expect(r.diagnostics.map((d) => d.code)).toEqual(['logic.type']);
  });
});
