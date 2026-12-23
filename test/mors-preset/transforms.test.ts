// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Transforms of MORS Preset 0.1 (spec §10, §10.1–§10.4, §14, §15; lead's note D-275, D-276), one small preset per
// rule, all written for this test: document order inside an effect, independent effects, inputs (system history
// messages match none), depth for prompt / display (stored ignores it), find tags inserted as escaped literals
// (with and without `u`), replacement tokens against ECMAScript `String.prototype.replace`, `trim`, `when` and tags
// read the state of each message, `enabled` / `on_edit`, the per-message time budget, `transform.error` for a
// transform that can't run on a message (TR6), `transform.not_portable` from load (info for a declared-native
// transform that passes, N-10.4-1; against `requires.transforms: "portable"`, I5/W9), the lore input, the default
// prompt hook of assemble.ts and its prompt-effect records (N-15-2).

import { describe, expect, test } from 'bun:test';
import { assemble, type AssemblyInput, type AssemblyResult, type PromptTransformTarget } from '../../src/mors/preset/assemble.ts';
import { loadPreset, type LoadedPreset } from '../../src/mors/preset/index.ts';
import {
  applyEffect,
  applyStored,
  createPromptTransforms,
  displayText,
  listTransforms,
  textEffect,
  type TransformContext,
  type TransformTarget,
} from '../../src/mors/preset/transforms.ts';
import { runCaseFile } from '../../src/mors/preset/case.ts';
import { Diagnostics } from '../../src/mors/preset/diagnostics.ts';
import { join } from 'node:path';

type Doc = Record<string, unknown>;

function load(transforms: unknown[], extra: Doc = {}): LoadedPreset {
  const r = loadPreset({
    format: 'mors.preset',
    version: '0.1',
    id: 'test.transforms',
    name: 'Transforms',
    blocks: [{ id: 'history', source: { from: 'history' } }],
    transforms,
    ...extra,
  });
  if (r.status !== 'loaded') throw new Error(`${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

function clean(transforms: unknown[], extra: Doc = {}): LoadedPreset {
  const l = load(transforms, extra);
  if (l.hasErrors) throw new Error(JSON.stringify(l.diagnostics.filter((d) => d.level === 'error')));
  return l;
}

const ctx = (loaded: LoadedPreset, more: Partial<TransformContext> = {}): TransformContext => ({ loaded, options: {}, char: 'Mara', user: 'Ilya', ...more });

/** A transform with defaults filled in for brevity. */
const T = (id: string, find: string, replace: string, more: Doc = {}): Doc => ({ id, find, replace, inputs: ['assistant'], effects: ['display'], ...more });

const VARS = [
  { name: 'mood', scope: 'chat', type: 'text', default: 'quiet' },
  { name: 'word', scope: 'chat', type: 'text', default: '' },
];

// ---------------------------------------------------------------------------------------------------- §10.2

describe('§10.2 order and effects', () => {
  test('document order inside an effect: each transform works on the previous output', async () => {
    const l = clean([T('one', 'a', 'b'), T('two', 'b', 'c')]);
    expect((await displayText('a', ctx(l))).text).toBe('c');
    const r = clean([T('two', 'b', 'c'), T('one', 'a', 'b')]);
    expect((await displayText('a', ctx(r))).text).toBe('b');
  });

  test('without g only the first match is replaced; g (the default) replaces all', async () => {
    const l = clean([T('all', 'x', 'y'), T('first', 'z', 'w', { flags: '' })]);
    expect((await displayText('xx zz', ctx(l))).text).toBe('yy wz');
  });

  test('effects are independent pipelines from the stored text', async () => {
    const l = clean([
      T('stored_only', 'cat', 'dog', { effects: ['stored'] }),
      T('prompt_only', 'dog', 'wolf', { effects: ['prompt'] }),
      T('display_only', 'cat', 'kitten', { effects: ['display'] }),
      T('both', 'sun', 'moon', { effects: ['prompt', 'display'] }),
    ]);
    const c = ctx(l);
    const stored = (await applyStored('cat sun', c)).text;
    expect(stored).toBe('dog sun');
    // Prompt and display both start from the stored text; neither sees the other's output.
    expect((await applyEffect('prompt', stored, c)).texts).toEqual(['wolf moon']);
    expect((await displayText(stored, c)).text).toBe('dog moon');
    // The display transform on "cat" never runs: the stored text no longer has it.
    expect((await displayText('cat', c)).text).toBe('kitten');
  });

  test('the result lists the transforms that ran, with messages and match counts', async () => {
    const l = clean([T('a', 'x', 'y'), T('b', 'q', 'r')]);
    const r = await applyEffect('display', [{ input: 'assistant', text: 'xx', id: 'm1' }, { input: 'assistant', text: 'x' }], ctx(l));
    expect(r.texts).toEqual(['yy', 'y']);
    expect(r.transforms).toEqual([
      { id: 'a', messages: ['m1', '#1'], replaced: 3 },
      { id: 'b', messages: ['m1', '#1'], replaced: 0 },
    ]);
  });

  test('enabled: false never runs; on_edit: false runs on creation but not on an edit re-run', async () => {
    const l = clean([
      T('off', 'a', 'X', { enabled: false, effects: ['stored'] }),
      T('once', 'b', 'Y', { on_edit: false, effects: ['stored'] }),
      T('always', 'c', 'Z', { effects: ['stored'] }),
    ]);
    expect((await applyStored('abc', ctx(l))).text).toBe('aYZ');
    expect((await applyStored('abc', ctx(l, { edit: true }))).text).toBe('abZ');
    const info = listTransforms(l);
    expect(info.map((t) => [t.id, t.enabled, t.on_edit, t.valid])).toEqual([
      ['off', false, true, true],
      ['once', true, false, true],
      ['always', true, true, true],
    ]);
  });

  test('a transform with load errors never runs', async () => {
    const l = load([T('bad', 'a', '{{ turn.x }}'), T('good', 'a', 'b')]);
    expect(l.invalid.transforms.has(0)).toBe(true);
    expect(listTransforms(l)[0]!.valid).toBe(false);
    expect((await displayText('a', ctx(l))).text).toBe('b');
  });
});

// ---------------------------------------------------------------------------------------------------- §10.1 inputs, depth

describe('§10.1 inputs and depth', () => {
  test('inputs: user, assistant, reasoning, lore; a system message (input null) matches nothing', async () => {
    const l = clean([
      T('u', 'x', 'U', { inputs: ['user'] }),
      T('a', 'x', 'A', { inputs: ['assistant'] }),
      T('r', 'x', 'R', { inputs: ['reasoning'] }),
      T('l', 'x', 'L', { inputs: ['lore'] }),
    ]);
    const targets: TransformTarget[] = [
      { input: 'user', text: 'x' },
      { input: 'assistant', text: 'x' },
      { input: 'reasoning', text: 'x' },
      { input: 'lore', text: 'x' },
      { input: null, text: 'x' },
    ];
    expect((await applyEffect('display', targets, ctx(l))).texts).toEqual(['U', 'A', 'R', 'L', 'x']);
  });

  test('depth limits prompt and display to [min, max] from the end; stored ignores depth', async () => {
    const l = clean([T('mid', 'x', 'y', { effects: ['prompt', 'display', 'stored'], depth: { min: 1, max: 2 } })]);
    const targets: TransformTarget[] = [0, 1, 2, 3].map((d) => ({ input: 'assistant', text: 'x', distance: d }));
    expect((await applyEffect('prompt', targets, ctx(l))).texts).toEqual(['x', 'y', 'y', 'x']);
    expect((await applyEffect('display', targets, ctx(l))).texts).toEqual(['x', 'y', 'y', 'x']);
    expect((await applyEffect('stored', targets, ctx(l))).texts).toEqual(['y', 'y', 'y', 'y']);
  });

  test('a lore entry has no distance and is not filtered by depth (rp-core reading)', async () => {
    const l = clean([T('old', 'x', 'y', { inputs: ['lore', 'assistant'], effects: ['prompt'], depth: { min: 2 } })]);
    const r = await applyEffect('prompt', [{ input: 'lore', text: 'x', distance: null }, { input: 'assistant', text: 'x', distance: 0 }], ctx(l));
    expect(r.texts).toEqual(['y', 'x']);
    expect(r.transforms[0]!.messages).toEqual(['lore:0']);
  });

  test('the new reply is distance 0 for display', async () => {
    const l = clean([T('latest', 'x', 'y', { depth: { max: 0 } })]);
    expect((await displayText('x', ctx(l))).text).toBe('y');
    expect((await displayText('x', { ...ctx(l), distance: 1 })).text).toBe('x');
  });
});

// ---------------------------------------------------------------------------------------------------- §10.3 find tags

describe('§10.3 find tags are escaped literals', () => {
  const META = 'a.b*c+d?(e)[f]{2}|g/h^i$j\\k';

  test('a value full of metacharacters matches only itself, with and without u', async () => {
    for (const flags of ['g', 'gu']) {
      const l = clean([T('w', '{{ chat.word }}', '<$&>', { flags })], { variables: VARS });
      const c = ctx(l, { state: { chat: { word: META } } });
      // "aXb" would match an unescaped `a.b`; only the literal value is wrapped.
      const text = `aXbbbcd(e)ff ${META}`;
      expect((await displayText(text, c)).text).toBe(`aXbbbcd(e)ff <${META}>`);
    }
  });

  test('astral characters and a lone backslash in a value under u', async () => {
    const l = clean([T('w', 'x{{ chat.word }}', '[$&]', { flags: 'gu' })], { variables: VARS });
    const c = ctx(l, { state: { chat: { word: '😀\\' } } });
    expect((await displayText('x😀\\ x😀', c)).text).toBe('[x😀\\] x😀');
  });

  test('pattern text around the tag stays regex syntax', async () => {
    const l = clean([T('w', '\\b{{ chat.word }}s?\\b', '*', { flags: 'gi' })], { variables: VARS });
    const c = ctx(l, { state: { chat: { word: 'Cat' } } });
    expect((await displayText('cat cats catalog CAT', c)).text).toBe('* * catalog *');
  });

  test('an empty value before a quantifier: the group (?:) still compiles and matches the empty string (rp-core reading)', async () => {
    const l = clean([T('q', '{{ chat.word }}+', 'Q'), T('next', 'x', 'N')], { variables: VARS });
    const diags = new Diagnostics();
    const r = await displayText('xx', ctx(l, { diagnostics: diags }));
    // `(?:)+` matches between every two characters: the value never changes the pattern's structure.
    expect(r.text).toBe('QNQNQ');
    expect(r.diagnostics).toEqual([]);
    expect(r.transforms[0]).toMatchObject({ id: 'q', messages: ['#0'], replaced: 3 });
    // With a value the same transform runs: `(?:y)+`.
    expect((await displayText('xyyy', ctx(l, { state: { chat: { word: 'y' } } }))).text).toBe('NQ');
  });

  test('a quantifier after a tag repeats the whole value (rp-core reading: the value is one atom)', async () => {
    const l = clean([T('q', 'x{{ chat.word }}+', '<$&>')], { variables: VARS });
    expect((await displayText('xabbb', ctx(l, { state: { chat: { word: 'ab' } } }))).text).toBe('<xab>bb');
    expect((await displayText('xababx', ctx(l, { state: { chat: { word: 'ab' } } }))).text).toBe('<xabab>x');
    expect((await displayText('xxx', ctx(l, { state: { chat: { word: '' } } }))).text).toBe('<x><x><x>');
  });

  test('a digit value after a backreference does not extend it (§10.3: a value never changes the structure)', async () => {
    const l = clean([T('b', '(a)\\1{{ chat.word }}', '[X]')], { variables: VARS });
    expect((await displayText('aa0 a\b', ctx(l, { state: { chat: { word: '0' } } }))).text).toBe('[X] a\b');
  });

  test('a tag inside a character class is a load error (§10.3)', () => {
    const l = load([T('c', '[{{ chat.word }}]', '')], { variables: VARS });
    expect(l.diagnostics.some((d) => d.code === 'logic.parse' && (d.data as { check?: string } | undefined)?.check === 'tag_in_class')).toBe(true);
    expect(l.invalid.transforms.has(0)).toBe(true);
  });

  test('a tag where an atom may not stand is one load error at its {{ and disables the transform (§10.3, W2-26)', () => {
    for (const [find, check, col] of [
      ['(?<{{ chat.word }}>a)', 'tag_in_group_name', 4],
      ['(?{{ chat.word }}:a)', 'tag_in_group', 3],
      ['a{2,{{ chat.word }}}', 'tag_in_quantifier', 5],
      ['\\x{{ chat.word }}', 'tag_in_escape', 3],
      ['\\c{{ chat.word }}', 'tag_in_escape', 3],
      ['\\u{{ chat.word }}', 'tag_in_escape', 3],
      ['a{2{{// note }}}', 'tag_in_quantifier', 4],
    ] as const) {
      const l = load([T('c', find, '')], { variables: VARS, requires: { transforms: 'portable' } });
      // One diagnostic: no compile error for the same mistake, no per-transform transform.not_portable (reading
      // §10.4 rev 4: a find with a load error gets no portable verdict; critic M-3) and nothing at /requires/transforms (only valid transforms count, W2-34).
      const mine = l.diagnostics.filter((d) => d.path?.startsWith('/transforms') || d.path?.startsWith('/requires'));
      expect([find, mine.map((d) => [d.code, d.level, d.id, d.path, `${d.pos?.line}:${d.pos?.col}`, (d.data as { check?: string } | undefined)?.check])]).toEqual([
        find,
        [['logic.parse', 'error', 'c', '/transforms/0/find', `1:${col}`, check]],
      ]);
      expect(l.invalid.transforms.has(0)).toBe(true);
    }
  });

  test('at run time the old silent meanings are gone: a valid tag next to an escape is an atom of its own', async () => {
    // `\x41` is complete, so the tag after it is an atom: the value is matched literally after "A".
    const l = clean([T('x', '\\x41{{ chat.word }}', '<$&>')], { variables: VARS });
    expect((await displayText('A2 A', ctx(l, { state: { chat: { word: '2' } } }))).text).toBe('<A2> A');
  });
});

// ---------------------------------------------------------------------------------------------------- §10.3 replacement

describe('§10.3 replacement tokens', () => {
  const run1 = async (find: string, replace: string, text: string, more: Doc = {}) => {
    const l = clean([T('t', find, replace, more)], { variables: VARS });
    return (await displayText(text, ctx(l, { state: { chat: { word: '$1 and $&' } } }))).text;
  };

  test('tokens that ECMAScript shares give the same result as String.prototype.replace', async () => {
    const rows: Array<[string, string, string]> = [
      ['(\\w)(\\w)', '$2$1', 'abcd'],
      ['b', '[$&]', 'abc'],
      ['b', '$$', 'abc'],
      ['(?<x>b)', '<$<x>>', 'abc'],
      ['(?<x>b)', '<$<nope>>', 'abc'],
      ['(b)', '$10', 'abc'],
      ['(b)', '$2', 'abc'],
      ['(a)(b)?', '[$2]', 'ac'],
      ['b', '$', 'abc'],
      ['b', '$x', 'abc'],
      ['(b)', '$<x>', 'abc'],
    ];
    for (const [find, replace, text] of rows) {
      expect(await run1(find, replace, text)).toBe(text.replace(new RegExp(find, 'g'), replace));
    }
  });

  test('where MORS differs from ECMAScript: $0 and {{match}} are the whole match; $` and $\' are literal', async () => {
    expect(await run1('b', '[$0]', 'abc')).toBe('a[b]c');
    expect('abc'.replace(/b/g, '[$0]')).toBe('a[$0]c');
    expect(await run1('b', '[{{match}}|{{ match }}]', 'abc')).toBe('a[b|b]c');
    expect(await run1('b', "[$`$']", 'abc')).toBe("a[$`$']c");
  });

  test('name tokens become the names; {{ char }} is an output tag reading the char root', async () => {
    expect(await run1('x', '{{char}}/{{USER}}/<BOT>/<CHAR>/<USER>/{{ char }}', 'x')).toBe('Mara/Ilya/Mara/Mara/Ilya/Mara');
  });

  test('output tag values are inserted literally: a value holding $1 or $& is not expanded', async () => {
    expect(await run1('(b)', '{{ chat.word }}', 'abc')).toBe('a$1 and $&c');
  });

  test('every match of a message gets the same tag values (evaluated once per message and effect)', async () => {
    const l = clean([T('t', 'x', '{{ chat.mood }}')], { variables: VARS });
    const r = await displayText('x x x', ctx(l, { state: { chat: { mood: 'calm' } } }));
    expect(r.text).toBe('calm calm calm');
  });

  test('trim removes its strings from the whole match before $&, $0 and {{match}}; groups are untouched', async () => {
    const out = await run1('\\[(\\w+)\\]', '$0|$&|{{match}}|$1', 'x [ab] y', { trim: ['[', ']'] });
    expect(out).toBe('x ab|ab|ab|ab y');
    // Order matters and text outside the match is never touched.
    expect(await run1('aab', '<$&>', 'aab aa', { trim: ['ab', 'a'] })).toBe('<> aa');
    expect(await run1('aab', '<$&>', 'aab aa', { trim: ['a', 'ab'] })).toBe('<b> aa');
  });
});

// ---------------------------------------------------------------------------------------------------- §10.3 state

describe('§10.3 when and tags read each message\'s state', () => {
  const l = clean(
    [
      T('mood', '<sign>([^<]{1,50})</sign>', '[{{ chat.mood }}: $1]', { effects: ['prompt', 'display'] }),
      T('calm_only', 'storm', 'breeze', { effects: ['prompt', 'display'], when: "chat.mood == 'calm'" }),
      T('opt_gate', 'rain', 'drizzle', { effects: ['prompt', 'display'], when: 'opt.soft' }),
    ],
    { variables: VARS, options: [{ id: 'soft', type: 'toggle', label: 'Soft', default: true }] },
  );

  test('each target reads its own state; a target without one reads the context state, defaults underneath', async () => {
    const targets: TransformTarget[] = [
      { input: 'assistant', text: '<sign>A</sign> storm', distance: 2, state: { chat: { mood: 'calm' } } },
      { input: 'assistant', text: '<sign>B</sign> storm', distance: 1, state: { chat: { mood: 'tense' } } },
      { input: 'assistant', text: '<sign>C</sign> storm', distance: 0 },
    ];
    const r = await applyEffect('display', targets, ctx(l, { options: { soft: true } }));
    expect(r.texts).toEqual(['[calm: A] breeze', '[tense: B] storm', '[quiet: C] storm']);
    const r2 = await applyEffect('display', targets, ctx(l, { options: { soft: true }, state: { chat: { mood: 'calm' } } }));
    expect(r2.texts[2]).toBe('[calm: C] breeze');
  });

  // §7.8 / §14 (rev 4 states it; was reading R3-15): a tag value over 1 MiB of output text is `logic.limit` with `data.limit: "size"`
  // (a value a template builds, not a block's output); the transform is skipped for that message.
  test('a tag whose text is over 1 MiB skips the transform with logic.limit, data.limit "size"', async () => {
    const big = clean([T('big', 'x', '{{ chat.word }}')], { variables: [{ name: 'word', scope: 'chat', type: 'list', default: [] }] });
    const word = Array.from({ length: 300_000 }, () => 'ab');
    const r = await displayText('x', ctx(big, { state: { chat: { word } } }));
    expect(r.text).toBe('x');
    expect(r.diagnostics.map((d) => [d.code, d.id, d.data])).toEqual([['logic.limit', 'big', { limit: 'size' }]]);
  });

  test('when reads opt', async () => {
    expect((await displayText('rain', ctx(l, { options: { soft: true } }))).text).toBe('drizzle');
    expect((await displayText('rain', ctx(l, { options: { soft: false } }))).text).toBe('rain');
  });

  test('the prompt hook takes per-message states from stateFor; without it every message reads the snapshot', async () => {
    const hist = [
      { id: 'm0', role: 'assistant' as const, content: '<sign>A</sign>' },
      { id: 'm1', role: 'user' as const, content: 'hi' },
      { id: 'm2', role: 'assistant' as const, content: '<sign>B</sign>' },
    ];
    const moods: Record<string, string> = { m0: 'calm', m1: 'calm', m2: 'tense' };
    const seen: Array<[string | undefined, number | null]> = [];
    const hook = createPromptTransforms({
      stateFor: (t: PromptTransformTarget) => {
        seen.push([t.id, t.distance]);
        return { chat: { mood: moods[t.id!]! } };
      },
    });
    const base = { card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: hist, model: {}, gen: { type: 'normal' as const }, seed: '1', snapshot: { chat: { mood: 'tense' }, picks: {} } };
    const r = await assemble({ loaded: l, ...base, hooks: { applyPromptTransforms: hook } });
    expect(r.messages.map((m) => m.content)).toEqual(['[calm: A]', 'hi', '[tense: B]']);
    expect(seen).toEqual([['m0', 2], ['m1', 1], ['m2', 0]]);
    const d = await assemble({ loaded: l, ...base });
    expect(d.messages.map((m) => m.content)).toEqual(['[tense: A]', 'hi', '[tense: B]']);
  });

  test('display of a new reply reads the state after its commit (the caller passes it)', async () => {
    const before = await displayText('<sign>Fog</sign>', ctx(l, { state: { chat: { mood: 'busy' } } }));
    const after = await displayText('<sign>Fog</sign>', ctx(l, { state: { chat: { mood: 'uneasy' } } }));
    expect([before.text, after.text]).toEqual(['[busy: Fog]', '[uneasy: Fog]']);
  });

  test('a run-time type problem in a tag is reported with the transform id and position', async () => {
    const m = clean([T('t', 'x', '{{ chat.word + 1 }}')], { variables: VARS });
    const r = await displayText('x', ctx(m, { state: { chat: { word: 'abc' } } }));
    expect(r.diagnostics.map((d) => [d.code, d.id, d.path])).toEqual([['logic.type', 't', '/transforms/0/replace']]);
    expect(r.diagnostics[0]!.pos).toBeDefined();
  });
});

// ---------------------------------------------------------------------------------------------------- §10.4

describe('§10.4 budget and portability', () => {
  test('a transform over budget is skipped for that message with transform.timeout; the rest still run', async () => {
    const l = load([T('slow', '(a+)+$', 'X'), T('after', 'b', 'B')]);
    const diags = new Diagnostics();
    const text = 'a'.repeat(30) + 'b';
    const r = await applyEffect('display', [{ input: 'assistant', text, id: 'm9' }, { input: 'assistant', text: 'aa' }], ctx(l, { timeoutMs: 50, diagnostics: diags }));
    expect(r.texts).toEqual(['a'.repeat(30) + 'B', 'X']);
    expect(r.diagnostics.map((d) => [d.code, d.level, d.id, (d.data as { message: string }).message])).toEqual([['transform.timeout', 'warning', 'slow', 'm9']]);
    expect(r.transforms[0]).toEqual({ id: 'slow', messages: ['#1'], replaced: 1, timed_out: ['m9'] });
    expect(r.transforms[1]).toEqual({ id: 'after', messages: ['m9', '#1'], replaced: 1 });
  }, 20_000);

  test('transform.not_portable comes from load; listTransforms surfaces it and the transform still runs', async () => {
    const l = load([T('nested', '(a+)+', 'X'), T('declared', 'b', 'B', { profile: 'native' }), T('fine', 'c', 'C', { profile: 'portable' })]);
    const warn = l.diagnostics.filter((d) => d.code === 'transform.not_portable');
    // N-10.4-1: `profile: "native"` on a passing transform is allowed (info).
    expect(warn.map((d) => [d.id, d.level, d.path])).toEqual([
      ['nested', 'warning', '/transforms/0/find'],
      ['declared', 'info', '/transforms/1/profile'],
    ]);
    const info = listTransforms(l);
    expect(info.map((t) => [t.id, t.portable, t.not_portable?.code ?? null, t.valid])).toEqual([
      ['nested', false, 'transform.not_portable', true],
      ['declared', true, 'transform.not_portable', true],
      ['fine', true, null, true],
    ]);
    expect((await displayText('aab c', ctx(l))).text).toBe('XB C');
  });

  test('requires.transforms "portable" with a transform that is not: transform.not_portable at /requires/transforms (I5/W9)', () => {
    const ts = [T('nested', '(a+)+', 'X'), T('fine', 'c', 'C'), T('annexb', 'a\\-b', 'X', { profile: 'native' })];
    const l = load(ts, { requires: { transforms: 'portable' } });
    const np = l.diagnostics.filter((d) => d.code === 'transform.not_portable');
    expect(np.map((d) => [d.id ?? null, d.level, d.path])).toEqual([
      ['nested', 'warning', '/transforms/0/find'],
      ['annexb', 'warning', '/transforms/2/find'],
      [null, 'warning', '/requires/transforms'],
    ]);
    expect(np[2]!.data).toEqual({ requires: 'portable', transforms: ['nested', 'annexb'] });
    expect(np[1]!.data).toMatchObject({ portable: false, rules: ['syntax'], declared: 'native' });
    // Declared native, or every transform portable: nothing at /requires.
    expect(load(ts, { requires: { transforms: 'native' } }).diagnostics.filter((d) => d.path === '/requires/transforms')).toEqual([]);
    expect(load([T('fine', 'c', 'C')], { requires: { transforms: 'portable' } }).diagnostics.filter((d) => d.code === 'transform.not_portable')).toEqual([]);
  });

  test('requires.transforms "portable" counts only valid transforms (§10.4, W2-34)', () => {
    const invalid = [
      // Invalid through its `when` (a load error there); the per-transform warning stays.
      T('bad_when', '(a+)+', 'X', { when: 'turn.x' }),
      // A duplicate id: the second one is invalid.
      T('dup', 'c', 'C'),
      T('dup', '(b+)+', 'X'),
      // A find that does not compile, and one with a misplaced tag (no per-transform report either, §10.4).
      T('broken', '(a+)+(', 'X'),
      T('tagged', '(a+)+{2,{{ chat.word }}}', 'X'),
    ];
    const l = load(invalid, { variables: VARS, requires: { transforms: 'portable' } });
    expect(l.diagnostics.filter((d) => d.path === '/requires/transforms')).toEqual([]);
    expect([...l.invalid.transforms].sort()).toEqual([0, 2, 3, 4]);
    expect(l.diagnostics.filter((d) => d.code === 'transform.not_portable').map((d) => [d.id, d.path])).toEqual([
      ['bad_when', '/transforms/0/find'],
      ['dup', '/transforms/2/find'],
    ]);
    // One valid transform that is not portable brings the requires-level warning back, listing only that one.
    const more = load([...invalid, T('valid', '(c+)+', 'X')], { variables: VARS, requires: { transforms: 'portable' } });
    const req = more.diagnostics.filter((d) => d.path === '/requires/transforms');
    expect(req.map((d) => [d.code, d.level, d.data])).toEqual([['transform.not_portable', 'warning', { requires: 'portable', transforms: ['valid'] }]]);
    // A disabled transform is still a valid one, so it counts.
    const off = load([T('off', '(c+)+', 'X', { enabled: false })], { requires: { transforms: 'portable' } });
    expect(off.diagnostics.filter((d) => d.path === '/requires/transforms').map((d) => (d.data as { transforms: string[] }).transforms)).toEqual([['off']]);
  });

  test('a find that does not compile with its tag values in is skipped for that message with transform.error (TR6)', async () => {
    // Since W2-26 no find that passes load fails to compile at run time (a tag stands only where an atom may, its
    // value is one escaped atom, comments are nothing in both), so the defensive path is reached through a compiled
    // find edited after load: `(?<` + tag + `>a)` builds `(?<(?:mood)>a)`.
    const l = clean([T('named', '{{ chat.word }}', 'X'), T('next', 'a', 'B')], { variables: VARS });
    const scan = l.compiled!.transforms[0]!.find!.scan;
    scan.parts = [{ t: 'text', s: '(?<', offset: 0 }, scan.parts[0]!, { t: 'text', s: '>a)', offset: 15 }];
    const diags = new Diagnostics();
    const r = await applyEffect('display', [{ input: 'assistant', text: 'aa', id: 'm1' }], ctx(l, { state: { chat: { word: 'mood' } }, diagnostics: diags }));
    expect(r.texts).toEqual(['BB']);
    expect(r.diagnostics.map((d) => [d.code, d.level, d.id, d.path])).toEqual([['transform.error', 'warning', 'named', '/transforms/0/find']]);
    expect(r.diagnostics[0]!.data).toMatchObject({ check: 'find_pattern', effect: 'display', message: 'm1', pattern: '(?<(?:mood)>a)' });
    expect(r.transforms).toEqual([
      { id: 'named', messages: [], replaced: 0, failed: ['m1'] },
      { id: 'next', messages: ['m1'], replaced: 2 },
    ]);
    expect(diags.list).toEqual(r.diagnostics);
  });

  test('runner statuses: error is transform.error, too_large stays transform.timeout (TR6, §10.4)', async () => {
    const l = clean([T('one', 'a', 'A'), T('two', 'b', 'B'), T('three', 'c', 'C')]);
    const fake = {
      run: async (job: { text: string; steps: Array<{ id?: string; kind: 'replace' }> }) => ({
        text: job.text.replace('c', 'C'),
        steps: [
          { index: 0, id: 'one', kind: 'replace', status: 'error', failure: 'exited', ms: 3, error: 'the regex child process exited while running this step' },
          { index: 1, id: 'two', kind: 'replace', status: 'too_large', ms: 2 },
          { index: 2, id: 'three', kind: 'replace', status: 'ok', ms: 1, text: job.text.replace('c', 'C'), replaced: 1 },
        ],
        ms: 6,
        timedOut: false,
        kills: 1,
      }),
    } as unknown as TransformContext['runner'];
    const r = await applyEffect('display', [{ input: 'assistant', text: 'abc', id: 'm2' }], ctx(l, { runner: fake! }));
    expect(r.texts).toEqual(['abC']);
    expect(r.diagnostics.map((d) => [d.code, d.level, d.id, d.path, (d.data as { status?: string }).status ?? null])).toEqual([
      ['transform.error', 'warning', 'one', '/transforms/0', 'error'],
      ['transform.timeout', 'warning', 'two', '/transforms/1', 'too_large'],
    ]);
    expect(r.diagnostics[0]!.data).toMatchObject({ check: 'runner', failure: 'exited', effect: 'display', message: 'm2' });
    expect(r.transforms).toEqual([
      { id: 'one', messages: [], replaced: 0, failed: ['m2'] },
      { id: 'two', messages: [], replaced: 0, timed_out: ['m2'] },
      { id: 'three', messages: ['m2'], replaced: 1 },
    ]);
    // A runner that cannot start: every planned transform is transform.error (failure unavailable).
    const dead = { run: () => Promise.reject(new Error('no child')) } as unknown as TransformContext['runner'];
    const d = await applyEffect('display', [{ input: 'assistant', text: 'abc' }], ctx(l, { runner: dead! }));
    expect(d.texts).toEqual(['abc']);
    expect(d.diagnostics.map((x) => [x.code, (x.data as { failure?: string }).failure])).toEqual([
      ['transform.error', 'unavailable'],
      ['transform.error', 'unavailable'],
      ['transform.error', 'unavailable'],
    ]);
  });

  test('a message with nothing to run never starts a regex job', async () => {
    const l = clean([T('t', 'x', 'y', { inputs: ['user'] })]);
    const calls: unknown[] = [];
    const fake = { run: (job: unknown) => (calls.push(job), Promise.reject(new Error('not expected'))) } as unknown as TransformContext['runner'];
    const r = await applyEffect('display', [{ input: 'assistant', text: 'x' }, { input: null, text: 'x' }], ctx(l, { runner: fake! }));
    expect(r.texts).toEqual(['x', 'x']);
    expect(calls).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------- assembly hook

describe('the prompt hook in assembly', () => {
  const run = (loaded: LoadedPreset, input: Partial<AssemblyInput> = {}): Promise<AssemblyResult> =>
    assemble({ loaded, card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: [], model: {}, gen: { type: 'normal' }, seed: '1', ...input });

  test('lore input: entry text is name-substituted, then transformed, then joined', async () => {
    const l = clean([T('lore_short', '\\{\\{char\\}\\}|Mara', 'M.', { inputs: ['lore'], effects: ['prompt'] })], {
      blocks: [{ id: 'lore', source: { from: 'lore', anchor: 'before_character' } }, { id: 'history', source: { from: 'history' } }],
    });
    const r = await run(l, { lore: { anchors: { before_character: [{ id: 'e1', content: '{{char}} owns the inn.' }, { id: 'e2', content: 'Rain.' }] } } });
    expect(r.messages.map((m) => m.content)).toEqual(['M. owns the inn.\nRain.']);
  });

  test('prompt transforms run on history by distance; system messages and the names prefix are untouched', async () => {
    const l = clean([T('old', 'x', 'y', { inputs: ['assistant', 'user'], effects: ['prompt'], depth: { min: 1 } })], {
      blocks: [{ id: 'history', source: { from: 'history', names: 'always' } }],
    });
    const r = await run(l, {
      history: [
        { role: 'user', content: 'x' },
        { role: 'system', content: 'x' },
        { role: 'assistant', content: 'x' },
      ],
    });
    expect(r.messages.map((m) => `${m.role}:${m.content}`)).toEqual(['user:Ilya: y', 'system:x', 'assistant:Mara: x']);
  });

  test('the prompt hook hands its transform records to onRecords: history ids and lore:<id> (§15, N-15-2)', async () => {
    const l = clean(
      [
        T('short', 'Mara', 'M.', { inputs: ['lore', 'assistant'], effects: ['prompt'] }),
        T('never', 'zzz', 'Z', { inputs: ['user'], effects: ['prompt'] }),
        T('disp', 'x', 'y', { inputs: ['assistant'], effects: ['display'] }),
      ],
      { blocks: [{ id: 'lore', source: { from: 'lore', anchor: 'before_character' } }, { id: 'history', source: { from: 'history' } }] },
    );
    const seen: unknown[] = [];
    const hook = createPromptTransforms({ onRecords: (records) => seen.push(records) });
    const r = await run(l, {
      hooks: { applyPromptTransforms: hook },
      lore: { anchors: { before_character: [{ id: 'inn', content: 'Mara owns the inn.' }, { content: 'Rain.' }] } },
      history: [
        { role: 'user', content: 'Hi Mara', id: 'u1' },
        { role: 'assistant', content: 'Mara nods.', id: 'a1' },
        { role: 'assistant', content: 'Mara waits.' },
      ],
    });
    expect(r.messages.map((m) => m.content)).toEqual(['M. owns the inn.\nRain.', 'Hi Mara', 'M. nods.', 'M. waits.']);
    // One call per assembly. A record lists every message the transform ran on, matches or not; a lore entry without
    // an id is named by its place in the lore list, a history message without one by its history index.
    expect(seen).toEqual([
      [
        { id: 'short', messages: ['a1', '#2', 'lore:inn', 'lore:1'], replaced: 3 },
        { id: 'never', messages: ['u1'], replaced: 0 },
      ],
    ]);
    // A preset without prompt transforms reports an empty list.
    const none: unknown[] = [];
    await run(clean([T('disp', 'x', 'y')]), { hooks: { applyPromptTransforms: createPromptTransforms({ onRecords: (rs) => none.push(rs) }) }, history: [{ role: 'assistant', content: 'x' }] });
    expect(none).toEqual([[]]);
  });

  test('Lantern: the default hook takes the old sign off the greeting, as the case expects', async () => {
    const r = await runCaseFile(join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'preset', 'cases', 'lantern.case.json'));
    expect(r.errors).toEqual([]);
    expect(r.run!.assembly!.messages[11]!.content).toBe('The door of the Lantern bangs open. Mara looks up from the bar.');
    expect((r.differences ?? []).filter((d) => d.path.startsWith('/messages'))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------- commit-stage hook

describe('textEffect (the commit stage hook shape)', () => {
  test('stored and display on one reply: text, this call\'s diagnostics and the records as trace', async () => {
    const l = clean(
      [
        T('dots', '\\.{4,12}', '...', { effects: ['stored'], inputs: ['assistant', 'user'] }),
        T('sign', '<sign>([^<]{1,300})</sign>', '<div title="Mood: {{ chat.mood }}">$1</div>', { effects: ['display'] }),
      ],
      { variables: VARS },
    );
    const base = { loaded: l, input: 'assistant' as const, options: {}, char: 'Mara', user: 'Ilya', global: {}, state: { chat: { mood: 'uneasy' }, picks: {} }, distance: 0, budgetMs: 100 };
    const s = await textEffect('<sign>Fog.</sign> Hm.......', { ...base, effect: 'stored' });
    expect(s).toEqual({ text: '<sign>Fog.</sign> Hm...', diagnostics: [], trace: [{ id: 'dots', messages: ['#0'], replaced: 1 }] });
    const d = await textEffect(s.text, { ...base, effect: 'display' });
    expect(d.text).toBe('<div title="Mood: uneasy">Fog.</div> Hm...');
  });
});
