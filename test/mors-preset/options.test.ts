// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Option resolution (MORS Preset 0.1 §4, §8.1 step 1; lead's note D-273): stored selections, validation and the
// fallback to the effective default with `option.invalid_selection`, normalisation of multi-selects to declaration
// order, implicit defaults, `when` in dependency order with inactivity, cycles, block toggles. `when` expressions are
// decided by a stub evaluator here (a table from expression text to a function of the option view), so these tests
// don't depend on MORS Logic. Revision 7d8c3aa: choice `max` defaults to `max(1, min)` (N-4-1); reasons use the §4.2
// names (N-4-2).

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Diagnostics } from '../../src/mors/preset/diagnostics.ts';
import { type LoadedPreset, loadPresetText, loadPresetValue } from '../../src/mors/preset/load.ts';
import {
  checkOptionValue,
  effectiveDefault,
  implicitDefault,
  inactiveValue,
  isMultiChoice,
  type OptionResolution,
  resolveOptions,
  type WhenEvaluator,
} from '../../src/mors/preset/options.ts';
import type { Option, OptionValues, Selections } from '../../src/mors/preset/types.ts';

type Doc = Record<string, any>;

const lantern = (): LoadedPreset => {
  const r = loadPresetText(readFileSync(join(import.meta.dir, '..', 'fixtures', 'mors', 'examples', 'preset', 'lantern.json'), 'utf8'));
  if (r.status !== 'loaded') throw new Error(r.status);
  return r.loaded;
};

/**
 * A preset with these options, loaded without the Logic and regex hooks: the resolver is tested here with stub `when`
 * evaluators whose expressions are labels, not MORS Logic (the Logic checks of option `when` are in lantern-check).
 */
function withOptions(options: Doc[], blocks: Doc[] = []): LoadedPreset {
  const noHooks = { checkTemplates: () => {}, checkPatterns: () => {} };
  const r = loadPresetValue({
    format: 'mors.preset',
    version: '0.1',
    id: 'test.options',
    name: 'Options',
    options,
    blocks: [{ id: 'main', content: 'x' }, { id: 'lore', source: { from: 'lore', anchor: 'after_character' } }, ...blocks],
  }, noHooks);
  if (r.status !== 'loaded') throw new Error(`${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

/** A stub `when` evaluator: expression text → a function of the option view. Records every call. */
function stub(table: Record<string, (opt: OptionValues) => boolean>): WhenEvaluator & { calls: string[] } {
  const calls: string[] = [];
  const f = ((expr: string, opt: OptionValues, id: string) => {
    calls.push(`${id}:${expr}`);
    const fn = table[expr];
    if (!fn) throw new Error(`no stub for ${expr}`);
    return fn(opt);
  }) as WhenEvaluator & { calls: string[] };
  f.calls = calls;
  return f;
}

const truthy = (v: unknown): boolean => !(v === null || v === false || v === 0 || v === '' || (Array.isArray(v) && v.length === 0));

function resolve(l: LoadedPreset, sel: Selections, evalWhen: WhenEvaluator = stub({})): OptionResolution & { diags: Diagnostics } {
  const diags = new Diagnostics();
  return { ...resolveOptions(l, sel, evalWhen, diags), diags };
}

const LANTERN_WHEN = { 'opt.mood_tracker': (o: OptionValues) => truthy(o.mood_tracker) };

const ABC = [
  { value: 'a', label: 'A', text: 'Text A' },
  { value: 'b', label: 'B' },
  { value: 'c', label: 'C', text: 'Text C' },
];

describe('Lantern', () => {
  test('defaults: declared defaults, block toggles last, signboard active through mood_tracker', () => {
    const r = resolve(lantern(), {}, stub(LANTERN_WHEN));
    expect(r.values).toEqual({
      pov: 'third_past',
      muses: ['cook'],
      mood_tracker: true,
      signboard: true,
      language: '',
      length: 250,
      plan_place: 'system',
      planning: false,
      raw_example: false,
    });
    expect(Object.keys(r.values)).toEqual(['pov', 'muses', 'mood_tracker', 'signboard', 'language', 'length', 'plan_place', 'planning', 'raw_example']);
    expect(r.info.every((i) => i.active && i.from === 'default')).toBe(true);
    expect(r.diags.list).toEqual([]);
  });

  test('turning the mood tracker off makes the signboard inactive whatever is stored', () => {
    const r = resolve(lantern(), { mood_tracker: false, signboard: true }, stub(LANTERN_WHEN));
    expect(r.values.signboard).toBe(false);
    expect(r.info.find((i) => i.id === 'signboard')).toEqual({ id: 'signboard', value: false, active: false, from: 'inactive' });
  });

  test('stored selections: multi-select normalised to declaration order, block toggles stored by block id', () => {
    const r = resolve(lantern(), { muses: ['liar', 'cartographer'], pov: 'second_present', planning: true, length: 600, language: 'French' }, stub(LANTERN_WHEN));
    expect(r.values.muses).toEqual(['cartographer', 'liar']);
    expect(r.values.pov).toBe('second_present');
    expect(r.values.planning).toBe(true);
    expect(r.values.length).toBe(600);
    expect(r.values.language).toBe('French');
    expect(r.info.find((i) => i.id === 'muses')!.from).toBe('stored');
    expect(r.diags.list).toEqual([]);
  });

  test('min 0: an empty multi-selection is valid', () => {
    expect(resolve(lantern(), { muses: [] }, stub(LANTERN_WHEN)).values.muses).toEqual([]);
  });
});

describe('§4.2 invalid selections fall back to the effective default', () => {
  const l = (): LoadedPreset =>
    withOptions([
      { id: 'single', type: 'choice', label: 'S', choices: ABC, default: 'b' },
      { id: 'multi', type: 'choice', label: 'M', choices: ABC, min: 1, max: 2, default: ['c'] },
      { id: 'flag', type: 'toggle', label: 'F', default: true },
      { id: 'words', type: 'text', label: 'W', max_length: 3, default: 'hi' },
      { id: 'n', type: 'number', label: 'N', minimum: 1, maximum: 10, integer: true, default: 5 },
    ]);

  const cases: [string, Selections, string, unknown, string][] = [
    // N-4-2: the reason names of §4.2 (unknown, range); a non-integer is `range` too (rp-core reading).
    ['unknown value', { single: 'z' }, 'single', 'b', 'unknown'],
    ['a list for a single choice', { single: ['a'] }, 'single', 'b', 'type'],
    ['null for a single choice with min 1', { single: null }, 'single', 'b', 'count'],
    ['a number for a single choice', { single: 1 }, 'single', 'b', 'type'],
    ['too many', { multi: ['a', 'b', 'c'] }, 'multi', ['c'], 'count'],
    ['too few', { multi: [] }, 'multi', ['c'], 'count'],
    ['a duplicate (not silently deduplicated)', { multi: ['a', 'a'] }, 'multi', ['c'], 'duplicate'],
    ['a string for a multi choice', { multi: 'a' }, 'multi', ['c'], 'type'],
    ['an unknown value in a list', { multi: ['a', 'zz'] }, 'multi', ['c'], 'unknown'],
    ['a non-string in a list', { multi: ['a', 1] }, 'multi', ['c'], 'type'],
    ['a string for a toggle', { flag: 'false' }, 'flag', true, 'type'],
    ['null for a toggle', { flag: null }, 'flag', true, 'type'],
    ['a number for a toggle', { flag: 0 }, 'flag', true, 'type'],
    ['a number for text', { words: 12 }, 'words', 'hi', 'type'],
    ['text over max_length (code points)', { words: '😀😀😀😀' }, 'words', 'hi', 'range'],
    ['a numeric string for a number', { n: '5' }, 'n', 5, 'type'],
    ['a boolean for a number', { n: true }, 'n', 5, 'type'],
    ['below minimum', { n: 0 }, 'n', 5, 'range'],
    ['above maximum', { n: 11 }, 'n', 5, 'range'],
    ['not an integer', { n: 2.5 }, 'n', 5, 'range'],
  ];
  for (const [name, sel, id, fallback, reason] of cases) {
    test(name, () => {
      const r = resolve(l(), sel);
      expect(r.values[id]).toEqual(fallback as never);
      expect(r.info.find((i) => i.id === id)!.from).toBe('invalid_selection');
      expect(r.diags.list).toEqual([
        {
          code: 'option.invalid_selection',
          level: 'warning',
          message: expect.stringContaining(`"${id}"`),
          id,
          path: `/options/${['single', 'multi', 'flag', 'words', 'n'].indexOf(id)}`,
          data: { reason, stored: sel[id], value: fallback },
        },
      ]);
    });
  }

  test('valid edge values are kept', () => {
    const r = resolve(l(), { multi: ['c', 'a'], words: '😀😀😀', n: 10, flag: false, single: 'c' });
    expect(r.values).toEqual({ single: 'c', multi: ['a', 'c'], flag: false, words: '😀😀😀', n: 10 });
    expect(r.diags.list).toEqual([]);
  });

  test('undefined counts as nothing stored; ids that are not options are ignored', () => {
    const r = resolve(l(), { single: undefined, ghost: 'x' });
    expect(r.values.single).toBe('b');
    expect(r.info.find((i) => i.id === 'single')!.from).toBe('default');
    expect(r.diags.list).toEqual([]);
  });

  test('several invalid options report in declaration order', () => {
    const r = resolve(l(), { n: 99, single: 'z' });
    expect(r.diags.list.map((d) => d.id)).toEqual(['single', 'n']);
  });
});

describe('effective and implicit defaults', () => {
  test('no default: the first min choices, false, "", minimum or 0', () => {
    const l = withOptions([
      { id: 'one', type: 'choice', label: 'O', choices: ABC },
      { id: 'none', type: 'choice', label: 'N', choices: ABC, min: 0 },
      { id: 'two', type: 'choice', label: 'T', choices: ABC, min: 2, max: 3 },
      { id: 'zero_multi', type: 'choice', label: 'Z', choices: ABC, min: 0, max: 3 },
      { id: 'flag', type: 'toggle', label: 'F' },
      { id: 'words', type: 'text', label: 'W' },
      { id: 'n', type: 'number', label: 'N' },
      { id: 'm', type: 'number', label: 'M', minimum: 3, maximum: 9 },
    ]);
    expect(resolve(l, {}).values).toEqual({ one: 'a', none: null, two: ['a', 'b'], zero_multi: [], flag: false, words: '', n: 0, m: 3 });
  });

  test('a refused declared default gives way to the implicit default, also as the fallback', () => {
    const l = withOptions([{ id: 'c', type: 'choice', label: 'C', choices: ABC, min: 2, max: 3, default: 'a' }]);
    expect(l.diagnostics.map((d) => d.data?.check)).toEqual(['option_default']);
    expect(resolve(l, {}).values.c).toEqual(['a', 'b']);
    expect(resolve(l, { c: ['z'] }).values.c).toEqual(['a', 'b']);
  });

  test('helpers', () => {
    const multi: Option = { id: 'm', type: 'choice', label: 'M', choices: ABC, min: 0, max: 3, default: 'c' };
    expect(isMultiChoice(multi)).toBe(true);
    expect(isMultiChoice({ id: 's', type: 'choice', label: 'S', choices: ABC })).toBe(false);
    expect(effectiveDefault(multi)).toEqual({ value: ['c'], declaredOk: true });
    expect(implicitDefault(multi)).toEqual([]);
    expect(inactiveValue(multi)).toBeNull();
    expect(inactiveValue({ id: 't', type: 'toggle', label: 'T' })).toBe(false);
    // A declared default may be a string or a list whatever max is; a stored selection may not.
    expect(checkOptionValue(multi, 'c', 'default')).toEqual({ ok: true, value: ['c'] });
    expect(checkOptionValue(multi, 'c', 'stored')).toEqual({ ok: false, reason: 'type' });
    const single: Option = { id: 's', type: 'choice', label: 'S', choices: ABC, min: 0 };
    expect(checkOptionValue(single, ['b'], 'default')).toEqual({ ok: true, value: 'b' });
    expect(checkOptionValue(single, ['b'], 'stored')).toEqual({ ok: false, reason: 'type' });
    expect(checkOptionValue(single, null, 'stored')).toEqual({ ok: true, value: null });
  });

  test('N-4-1: max defaults to max(1, min)', () => {
    const pair: Option = { id: 'p', type: 'choice', label: 'P', choices: ABC, min: 2 };
    expect(isMultiChoice(pair)).toBe(true);
    expect(implicitDefault(pair)).toEqual(['a', 'b']);
    expect(checkOptionValue(pair, ['c', 'a'], 'stored')).toEqual({ ok: true, value: ['a', 'c'] });
    expect(checkOptionValue(pair, ['a', 'b', 'c'], 'stored')).toEqual({ ok: false, reason: 'count' });
    expect(checkOptionValue(pair, 'a', 'stored')).toEqual({ ok: false, reason: 'type' });
    // min 0 or 1 keeps max 1: a single choice.
    expect(isMultiChoice({ id: 'z', type: 'choice', label: 'Z', choices: ABC, min: 0 })).toBe(false);
    expect(isMultiChoice({ id: 'o', type: 'choice', label: 'O', choices: ABC, min: 1 })).toBe(false);
    const l = withOptions([pair]);
    expect(l.diagnostics).toEqual([]);
    expect(resolve(l, {}).values.p).toEqual(['a', 'b']);
  });
});

describe('§4.3 when, in dependency order', () => {
  // `a` is declared first but depends on `b`, which depends on `c`. In declaration order `a` would see `b`'s raw
  // value (true); in dependency order it sees `b` inactive (false).
  const chain = (): LoadedPreset =>
    withOptions([
      { id: 'a', type: 'toggle', label: 'A', default: true, when: 'opt.b' },
      { id: 'b', type: 'toggle', label: 'B', default: true, when: 'opt.c' },
      { id: 'c', type: 'toggle', label: 'C', default: false },
    ]);
  const chainWhen = { 'opt.b': (o: OptionValues) => truthy(o.b), 'opt.c': (o: OptionValues) => truthy(o.c) };

  test('an option gated on an inactive option is inactive', () => {
    const ev = stub(chainWhen);
    const r = resolve(chain(), {}, ev);
    expect(r.values).toEqual({ a: false, b: false, c: false });
    expect(r.info.map((i) => i.active)).toEqual([false, false, true]);
    // Each when is evaluated once, b's first because a reads it.
    expect(ev.calls).toEqual(['a:opt.b', 'b:opt.c']);
  });

  test('turning c on activates the chain', () => {
    expect(resolve(chain(), { c: true }, stub(chainWhen)).values).toEqual({ a: true, b: true, c: true });
  });

  test('an inactive option reads null for every type except toggle; no invalid_selection is reported for it', () => {
    const l = withOptions([
      { id: 'gate', type: 'toggle', label: 'G' },
      { id: 'ch', type: 'choice', label: 'C', choices: ABC, min: 0, max: 3, when: 'opt.gate' },
      { id: 'tx', type: 'text', label: 'T', when: 'opt.gate' },
      { id: 'nu', type: 'number', label: 'N', when: 'opt.gate' },
      { id: 'tg', type: 'toggle', label: 'T', default: true, when: 'opt.gate' },
    ]);
    const r = resolve(l, { ch: 'not a list', nu: 'nope', tg: true }, stub({ 'opt.gate': (o) => truthy(o.gate) }));
    expect(r.values).toEqual({ gate: false, ch: null, tx: null, nu: null, tg: false });
    expect(r.diags.list).toEqual([]);
  });

  test('the evaluator sees a frozen view of effective values', () => {
    const l = withOptions([
      { id: 'gate', type: 'choice', label: 'G', choices: ABC, min: 0, max: 3, default: ['c', 'a'] },
      { id: 'dep', type: 'toggle', label: 'D', when: 'peek' },
    ]);
    let seen: unknown;
    let frozen = false;
    resolve(
      l,
      {},
      stub({
        peek: (o) => {
          seen = o.gate;
          frozen = Object.isFrozen(o) && Object.isFrozen(o.gate);
          return true;
        },
      }),
    );
    expect(seen).toEqual(['a', 'c']);
    expect(frozen).toBe(true);
  });

  test('a cycle met at run time reads the option on it as inactive and is reported once', () => {
    const l = withOptions([
      { id: 'x', type: 'toggle', label: 'X', default: true, when: 'opt.y' },
      { id: 'y', type: 'toggle', label: 'Y', default: true, when: 'opt.x' },
      { id: 'z', type: 'toggle', label: 'Z', default: true, when: 'opt.x' },
    ]);
    const r = resolve(l, {}, stub({ 'opt.y': (o) => truthy(o.y), 'opt.x': (o) => truthy(o.x) }));
    // x asks y, y asks x (on the stack: inactive) → y false → x false → z false.
    expect(r.values).toEqual({ x: false, y: false, z: false });
    expect(r.diags.list.map((d) => [d.code, d.id, d.data])).toEqual([['preset.invalid', 'x', { check: 'option_cycle', cycle: ['x', 'y', 'x'] }]]);
  });

  test('an option the loader marked invalid reads as inactive and its when is not evaluated', () => {
    const l = withOptions([
      { id: 'bad', type: 'choice', label: 'B', choices: ABC, min: 3, max: 2, when: 'never' },
      { id: 'n', type: 'number', label: 'N', minimum: 2, maximum: 1 },
    ]);
    expect([...l.invalid.options]).toEqual(['bad', 'n']);
    const ev = stub({});
    const r = resolve(l, { bad: ['a'], n: 3 }, ev);
    expect(r.values).toEqual({ bad: null, n: null });
    expect(ev.calls).toEqual([]);
    expect(r.diags.list).toEqual([]);
    // A hook (the Logic check of `when`) can mark an option invalid too.
    const m = withOptions([{ id: 't', type: 'toggle', label: 'T', default: true, when: 'broken(' }]);
    m.invalid.options.add('t');
    expect(resolve(m, {}, ev).values.t).toBe(false);
  });
});

describe('§4.4 block toggles', () => {
  test('are toggle options with the block id; stored values validated like any toggle', () => {
    const l = withOptions([{ id: 'opt_a', type: 'toggle', label: 'A' }], [{ id: 'extra', content: 'x', toggle: { default: true, label: 'Extra' }, group: 'g' }]);
    expect(l.options.at(-1)).toEqual({ id: 'extra', path: '/blocks/2', blockToggle: true, option: { id: 'extra', type: 'toggle', label: 'Extra', default: true, group: 'g' } });
    expect(resolve(l, {}).values).toEqual({ opt_a: false, extra: true });
    expect(resolve(l, { extra: false }).values.extra).toBe(false);
    const r = resolve(l, { extra: 'off' });
    expect(r.values.extra).toBe(true);
    expect(r.diags.list.map((d) => [d.code, d.id, d.path])).toEqual([['option.invalid_selection', 'extra', '/blocks/2']]);
  });

  test('an option when may read a block toggle', () => {
    const l = withOptions([{ id: 'detail', type: 'toggle', label: 'D', default: true, when: 'opt.extra' }], [{ id: 'extra', content: 'x', toggle: { default: false } }]);
    expect(resolve(l, {}, stub({ 'opt.extra': (o) => truthy(o.extra) })).values).toEqual({ detail: false, extra: false });
    expect(resolve(l, { extra: true }, stub({ 'opt.extra': (o) => truthy(o.extra) })).values).toEqual({ detail: true, extra: true });
  });
});
