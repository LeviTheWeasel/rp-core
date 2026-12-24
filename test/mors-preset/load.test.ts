// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Loading MORS Preset 0.1 files (spec §3, §4, §5, §6.3, §9, §11, §12, §13, §14; lead's note D-269, D-270, D-271):
// JSON and format refusals, schema errors as `preset.invalid` with pointers, and every static check that needs no
// template parsing, each shown firing and not firing. Also the hooks the Logic and regex checks plug into.
// Revision 7d8c3aa: choice `max` default (N-4-1), §4.2 reason names (N-4-2), the anchor lint over valid blocks only
// (N-6.3-1), invalid placement switches (N-7.8-5), the §11.1 skip list (N-11-1), §12 reserved member names and §13
// derived profiles (W7).

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import { type LoadedPreset, loadPresetText, loadPresetValue, posAt, type PresetLoad } from '../../src/mors/preset/load.ts';
import { type CaseDocument, runCase } from '../../src/mors/preset/case.ts';

const LANTERN = readFileSync(join(import.meta.dir, '..', 'fixtures', 'mors', 'examples', 'preset', 'lantern.json'), 'utf8');

type Doc = Record<string, any>;

/** A minimal valid preset: a content block, an after_character lore anchor and a history block. */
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

const checks = (l: LoadedPreset | PresetLoad): string[] => {
  const list: MorsDiagnostic[] = 'diagnostics' in l ? l.diagnostics : [];
  return list.map((d) => `${d.code}:${String(d.data?.check ?? '')}`);
};

const only = (l: LoadedPreset, check: string): MorsDiagnostic[] => l.diagnostics.filter((d) => d.data?.check === check);

describe('refusals before the schema', () => {
  // §14 (rev 4): `schema` covers a file that is not JSON or not a MORS preset; `status` tells them apart.
  test('not JSON', () => {
    const r = loadPresetText('{ "format": "mors.preset", ');
    expect(r.status).toBe('not_json');
    expect(checks(r)).toEqual(['preset.invalid:schema']);
  });

  test('JSON that is not a mors.preset document', () => {
    for (const doc of ['[]', '"x"', 'null', '{"name": "A card", "description": "x"}', '{"format": "mors.lore"}']) {
      const r = loadPresetText(doc);
      expect(r.status).toBe('not_preset');
      expect(checks(r)).toEqual(['preset.invalid:schema']);
    }
  });
});

describe('schema errors', () => {
  test('become preset.invalid with a JSON pointer, the keyword and the item id', () => {
    const d = base();
    d.blocks[0].role = 'narrator';
    const r = loadPresetValue(d);
    expect(r.status).toBe('invalid_shape');
    expect(r.diagnostics).toEqual([
      expect.objectContaining({ code: 'preset.invalid', level: 'error', path: '/blocks/0/role', id: 'main', data: expect.objectContaining({ check: 'schema', keyword: 'enum' }) }),
    ]);
  });

  test('static checks do not run on a schema-invalid document', () => {
    const d = base();
    d.options = [{ id: 'main', type: 'toggle', label: 'Dup' }]; // a duplicate id…
    d.version = '9';
    const r = loadPresetValue(d);
    expect(r.status).toBe('invalid_shape');
    expect(checks(r)).toEqual(['preset.invalid:schema']); // …is not reported
  });

  test('the schema already covers a history block with content and a named anchor without outlet', () => {
    const a = base();
    a.blocks[2].content = '{{ source }}';
    expect(loadPresetValue(a).status).toBe('invalid_shape');
    const b = base();
    b.blocks.push({ id: 'named', source: { from: 'lore', anchor: 'named' } });
    expect(loadPresetValue(b).status).toBe('invalid_shape');
    const c = base();
    c.blocks.push({ id: 'named', source: { from: 'lore', anchor: 'named', outlet: 'side' } });
    expect(checks(load(c))).toEqual([]);
  });
});

describe('Lantern', () => {
  test('loads without diagnostics', () => {
    const r = loadPresetText(LANTERN);
    expect(r.status).toBe('loaded');
    if (r.status !== 'loaded') return;
    const l = r.loaded;
    expect(l.diagnostics).toEqual([]);
    expect(l.hasErrors).toBe(false);
    expect(l.options.map((o) => o.id)).toEqual(['pov', 'muses', 'mood_tracker', 'signboard', 'language', 'length', 'plan_place', 'planning', 'raw_example']);
    expect(l.options.filter((o) => o.blockToggle).map((o) => [o.id, o.path, o.option])).toEqual([
      ['planning', '/blocks/17', { id: 'planning', type: 'toggle', label: 'Ask for a short plan first', default: false }],
      ['raw_example', '/blocks/23', { id: 'raw_example', type: 'toggle', label: 'raw_example', default: false }],
    ]);
    expect(l.historyBlock).toBe(14);
    expect([...l.variables.chat.keys()]).toEqual(['mood', 'rumours', 'visits']);
    expect([...l.variables.turn.keys()]).toEqual(['muse_line']);
    expect(l.invalid).toEqual({ blocks: new Set(), captures: new Set(), transforms: new Set(), options: new Set(), switches: new Set() });
  });

  test('§13 (W7): the derived profiles are Core, Logic, State and Transforms', () => {
    const r = loadPresetText(LANTERN);
    if (r.status !== 'loaded') throw new Error(r.status);
    expect(r.loaded.profiles).toEqual(['core', 'logic', 'state', 'transforms']);
  });
});

describe('§3 one id namespace', () => {
  test('a clean preset reports nothing', () => {
    expect(checks(load(base()))).toEqual([]);
  });

  test('the first item keeps an id; later ones are invalid', () => {
    const d = base();
    d.options = [{ id: 'main', type: 'toggle', label: 'Same id as a block' }];
    d.captures = [{ id: 'history', pattern: 'x', ops: [{ op: 'unset', var: 'chat.v' }] }];
    d.variables = [{ name: 'v', scope: 'chat' }];
    d.transforms = [{ id: 'main', find: 'x', inputs: ['assistant'], effects: ['display'] }];
    const l = load(d);
    expect(only(l, 'duplicate_id').map((x) => [x.path, x.id, x.data?.first])).toEqual([
      ['/blocks/0/id', 'main', '/options/0'],
      ['/captures/0/id', 'history', '/blocks/2'],
      ['/transforms/0/id', 'main', '/options/0'],
    ]);
    expect(l.invalid.blocks).toEqual(new Set([0]));
    expect(l.invalid.captures).toEqual(new Set([0]));
    expect(l.invalid.transforms).toEqual(new Set([0]));
    expect(l.hasErrors).toBe(true);
  });

  test('a block toggle shares the namespace: its implicit option is dropped with the block', () => {
    const d = base();
    d.options = [{ id: 'main', type: 'text', label: 'Text' }];
    d.blocks[0].toggle = { default: true };
    const l = load(d);
    expect(only(l, 'duplicate_id')).toHaveLength(1);
    expect(l.options.map((o) => [o.id, o.option.type])).toEqual([['main', 'text']]);
  });

  test('two options with one id: the second is left out of the option list', () => {
    const d = base();
    d.options = [
      { id: 'o', type: 'toggle', label: 'A' },
      { id: 'o', type: 'text', label: 'B' },
    ];
    const l = load(d);
    expect(only(l, 'duplicate_id').map((x) => x.path)).toEqual(['/options/1/id']);
    expect(l.options.map((o) => o.option.label)).toEqual(['A']);
  });
});

describe('§3, §9.2 variables', () => {
  test('names are unique per scope; the same name in two scopes is fine', () => {
    const d = base();
    d.variables = [
      { name: 'x', scope: 'chat', type: 'number', default: 1 },
      { name: 'x', scope: 'turn' },
      { name: 'x', scope: 'chat', type: 'text', default: 'second' },
    ];
    const l = load(d);
    expect(only(l, 'duplicate_variable').map((x) => [x.path, x.id])).toEqual([['/variables/2/name', 'x']]);
    expect(l.variables.chat.get('x')!.default).toBe(1);
    expect(l.variables.turn.has('x')).toBe(true);
  });

  test('a default that does not match the declared type is a logic.type warning; null and any never mismatch', () => {
    const d = base();
    d.variables = [
      { name: 'a', scope: 'chat', type: 'number', default: '3' },
      { name: 'b', scope: 'chat', type: 'list', default: {} },
      { name: 'c', scope: 'chat', type: 'map', default: [] },
      { name: 'd', scope: 'turn', type: 'bool', default: 0 },
      { name: 'e', scope: 'chat', type: 'text', default: null },
      { name: 'f', scope: 'chat', type: 'any', default: [1] },
      { name: 'g', scope: 'chat', type: 'map', default: { k: 1 } },
      { name: 'h', scope: 'global', type: 'text' },
    ];
    const l = load(d);
    expect(l.diagnostics.map((x) => [x.code, x.level, x.id, x.path])).toEqual([
      ['logic.type', 'warning', 'a', '/variables/0/default'],
      ['logic.type', 'warning', 'b', '/variables/1/default'],
      ['logic.type', 'warning', 'c', '/variables/2/default'],
      ['logic.type', 'warning', 'd', '/variables/3/default'],
    ]);
    expect(l.hasErrors).toBe(false);
  });
});

describe('groups', () => {
  test('references resolve; duplicates and cycles are errors', () => {
    const d = base();
    d.groups = [
      { id: 'g1', label: 'One' },
      { id: 'g2', label: 'Two', parent: 'g1' },
      { id: 'g1', label: 'Again' },
      { id: 'c1', label: 'C1', parent: 'c2' },
      { id: 'c2', label: 'C2', parent: 'c1' },
      { id: 'orphan', label: 'O', parent: 'nowhere' },
    ];
    d.options = [{ id: 'o', type: 'toggle', label: 'O', group: 'missing_o' }];
    d.blocks[0].group = 'missing_b';
    d.blocks[1].group = 'g2';
    d.transforms = [{ id: 't', find: 'x', inputs: ['user'], effects: ['prompt'], group: 'missing_t' }];
    const l = load(d);
    expect(only(l, 'duplicate_group').map((x) => x.path)).toEqual(['/groups/2/id']);
    expect(only(l, 'unknown_group').map((x) => [x.path, x.data?.group])).toEqual([
      ['/groups/5/parent', 'nowhere'],
      ['/options/0/group', 'missing_o'],
      ['/blocks/0/group', 'missing_b'],
      ['/transforms/0/group', 'missing_t'],
    ]);
    expect(only(l, 'group_cycle').map((x) => [x.id, x.data?.cycle])).toEqual([['c1', ['c1', 'c2', 'c1']]]);
    // Groups have no semantics: nothing becomes invalid.
    expect(l.invalid.blocks.size + l.invalid.options.size + l.invalid.transforms.size).toBe(0);
  });

  test('a self-parent is a cycle', () => {
    const d = base();
    d.groups = [{ id: 'g', label: 'G', parent: 'g' }];
    expect(only(load(d), 'group_cycle').map((x) => x.data?.cycle)).toEqual([['g', 'g']]);
  });
});

describe('§4 options', () => {
  const withOption = (o: Doc): LoadedPreset => {
    const d = base();
    d.options = [o];
    return load(d);
  };

  test('choice values are unique within an option', () => {
    const l = withOption({ id: 'c', type: 'choice', label: 'C', choices: [{ value: 'a', label: 'A' }, { value: 'a', label: 'A again' }] });
    expect(only(l, 'duplicate_choice').map((x) => x.path)).toEqual(['/options/0/choices/1/value']);
  });

  test('0 ≤ min ≤ max ≤ choices; an option without a valid count is invalid', () => {
    const two = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
    expect(only(withOption({ id: 'c', type: 'choice', label: 'C', choices: two, max: 3 }), 'choice_range')).toHaveLength(1);
    const l = withOption({ id: 'c', type: 'choice', label: 'C', choices: two, min: 2, max: 1 });
    expect(only(l, 'choice_range').map((x) => x.data)).toEqual([{ check: 'choice_range', min: 2, max: 1, choices: 2 }]);
    expect(l.invalid.options).toEqual(new Set(['c']));
    // min defaults to 1, max to 1; min 0 max 2 of two choices is fine.
    expect(checks(withOption({ id: 'c', type: 'choice', label: 'C', choices: two }))).toEqual([]);
    expect(checks(withOption({ id: 'c', type: 'choice', label: 'C', choices: two, min: 0, max: 2 }))).toEqual([]);
    // N-4-1: max defaults to max(1, min), so min 2 without max is a valid multi-select of two…
    const m2 = withOption({ id: 'c', type: 'choice', label: 'C', choices: two, min: 2 });
    expect(checks(m2)).toEqual([]);
    expect(m2.invalid.options.size).toBe(0);
    // …and min 2 over a single choice is still out of range (max 2 > 1 choice).
    expect(only(withOption({ id: 'c', type: 'choice', label: 'C', choices: [two[0]], min: 2 }), 'choice_range').map((x) => x.data)).toEqual([
      { check: 'choice_range', min: 2, max: 2, choices: 1 },
    ]);
  });

  test('a number option that allows no value is invalid', () => {
    expect(withOption({ id: 'n', type: 'number', label: 'N', minimum: 5, maximum: 1 }).invalid.options).toEqual(new Set(['n']));
    const l = withOption({ id: 'n', type: 'number', label: 'N', minimum: 0.2, maximum: 0.8, integer: true });
    expect(checks(l)).toEqual(['preset.invalid:number_range']);
    expect(checks(withOption({ id: 'n', type: 'number', label: 'N', minimum: 0.2, maximum: 1.8, integer: true, default: 1 }))).toEqual([]);
  });

  test('declared defaults must satisfy the declaration', () => {
    const three = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }];
    const bad: [Doc, string][] = [
      // N-4-2: the §4.2 reason names; a non-integer and a text over max_length are `range` (rp-core reading).
      [{ id: 'o', type: 'choice', label: 'O', choices: three, default: 'z' }, 'unknown'],
      [{ id: 'o', type: 'choice', label: 'O', choices: three, default: ['a', 'b'] }, 'count'],
      [{ id: 'o', type: 'choice', label: 'O', choices: three, min: 2, max: 3, default: 'a' }, 'count'],
      [{ id: 'o', type: 'choice', label: 'O', choices: three, default: [] }, 'count'],
      [{ id: 'o', type: 'number', label: 'O', minimum: 1, maximum: 10, default: 11 }, 'range'],
      [{ id: 'o', type: 'number', label: 'O', integer: true, default: 2.5 }, 'range'],
      [{ id: 'o', type: 'text', label: 'O', max_length: 3, default: 'four' }, 'range'],
    ];
    for (const [o, reason] of bad) {
      const l = withOption(o);
      expect(only(l, 'option_default').map((x) => [x.path, x.data?.reason])).toEqual([['/options/0/default', reason]]);
      expect(l.invalid.options.size).toBe(0); // it still runs, on the implicit default
    }
    const good: Doc[] = [
      { id: 'o', type: 'choice', label: 'O', choices: three, default: 'b' },
      { id: 'o', type: 'choice', label: 'O', choices: three, default: ['b'] }, // a list of one for max 1: the schema allows both forms
      { id: 'o', type: 'choice', label: 'O', choices: three, min: 0, max: 3, default: 'c' }, // a string for a multi choice
      { id: 'o', type: 'choice', label: 'O', choices: three, min: 0, max: 2, default: ['c', 'a'] }, // any order
      { id: 'o', type: 'choice', label: 'O', choices: three, min: 0, default: [] },
      { id: 'o', type: 'number', label: 'O', minimum: 1, maximum: 10, default: 10 },
      { id: 'o', type: 'text', label: 'O', max_length: 2, default: '😀😀' }, // code points
      { id: 'o', type: 'toggle', label: 'O', default: true },
    ];
    for (const o of good) expect(checks(withOption(o))).toEqual([]);
  });

  test('the implicit default must be valid too', () => {
    // No default: number falls back to minimum (0.5, not an integer) → the option has no valid default.
    const l = withOption({ id: 'n', type: 'number', label: 'N', minimum: 0.5, maximum: 3, integer: true });
    expect(only(l, 'option_default').map((x) => [x.path, x.data])).toEqual([['/options/0', { check: 'option_default', reason: 'range', implicit: true }]]);
    // No minimum and a negative maximum: the implicit 0 is out of range.
    expect(only(withOption({ id: 'n', type: 'number', label: 'N', maximum: -1 }), 'option_default')).toHaveLength(1);
    expect(checks(withOption({ id: 'n', type: 'number', label: 'N', minimum: -5, maximum: -1 }))).toEqual([]);
  });
});

describe('§5.4 placement switches', () => {
  const doc = (by: string, cases: Doc = { a: { position: 'sequence' } }): Doc => {
    const d = base();
    d.options = [
      { id: 'single', type: 'choice', label: 'S', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      { id: 'multi', type: 'choice', label: 'M', min: 0, max: 2, choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      { id: 'flag', type: 'toggle', label: 'F' },
    ];
    d.blocks.push({ id: 'moving', content: 'x', placement: { by, cases } });
    d.blocks.push({ id: 'tog', content: 'y', toggle: { default: true } });
    return d;
  };

  test('a single choice with its own values is fine', () => {
    const l = load(doc('single', { a: { position: 'sequence' }, b: { position: 'depth', depth: 0 } }));
    expect(checks(l)).toEqual([]);
    expect(l.invalid.switches.size).toBe(0);
  });

  test('the switch must name a choice option with max 1', () => {
    for (const by of ['nothing', 'multi', 'flag', 'tog']) {
      const l = load(doc(by));
      expect(only(l, 'placement_switch').map((x) => [x.path, x.id])).toEqual([['/blocks/3/placement/by', 'moving']]);
      expect(l.invalid.blocks.size).toBe(0); // the block still runs…
      expect(l.invalid.switches).toEqual(new Set([3])); // …N-7.8-5: on the switch's default, else sequence, never a case
    }
  });

  test('N-4-1, N-7.8-5: a choice with min 2 and no max is a multi-select, so a switch over it is invalid', () => {
    const d = doc('pair');
    d.options.push({ id: 'pair', type: 'choice', label: 'P', min: 2, choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] });
    const l = load(d);
    expect(only(l, 'placement_switch').map((x) => x.data?.by)).toEqual(['pair']);
    expect(l.invalid.switches).toEqual(new Set([3]));
  });

  test('cases name only values of that option; an unknown case key leaves the switch running', () => {
    const l = load(doc('single', { a: { position: 'sequence' }, z: { position: 'sequence' } }));
    expect(only(l, 'placement_switch').map((x) => [x.path, x.data?.value])).toEqual([['/blocks/3/placement/cases/z', 'z']]);
    expect(l.invalid.switches.size).toBe(0);
  });
});

describe('§5 history blocks', () => {
  test('a second history block is an error and is not run', () => {
    const d = base();
    d.blocks.push({ id: 'history_again', source: { from: 'history', names: 'always' } });
    const l = load(d);
    expect(only(l, 'history_blocks').map((x) => [x.path, x.id])).toEqual([['/blocks/3/source', 'history_again']]);
    expect(l.historyBlock).toBe(2);
    expect(l.invalid.blocks).toEqual(new Set([3]));
  });

  test('depth placements without a history block warn at load time', () => {
    const d = base();
    d.blocks.splice(2, 1);
    d.blocks.push({ id: 'deep', content: 'x', placement: { position: 'depth', depth: 2 } });
    d.blocks.push({ id: 'seq', content: 'x', placement: { position: 'sequence' } });
    d.options = [{ id: 'where', type: 'choice', label: 'W', choices: [{ value: 'top', label: 'T' }, { value: 'deep', label: 'D' }] }];
    d.blocks.push({ id: 'switch_seq', content: 'x', placement: { by: 'where', cases: { top: { position: 'sequence' } } } });
    d.blocks.push({ id: 'switch_deep', content: 'x', placement: { by: 'where', cases: { top: { position: 'sequence' } }, default: { position: 'depth', depth: 0 } } });
    const l = load(d);
    expect(l.historyBlock).toBeUndefined();
    expect(l.diagnostics.map((x) => [x.code, x.level, x.id])).toEqual([
      ['block.depth_without_history', 'warning', 'deep'],
      ['block.depth_without_history', 'warning', 'switch_deep'],
    ]);
    const withHistory = base();
    withHistory.blocks.push({ id: 'deep', content: 'x', placement: { position: 'depth', depth: 2 } });
    expect(checks(load(withHistory))).toEqual([]);
  });
});

describe('§6.3 character anchors', () => {
  test('a preset that places neither before_character nor after_character gets a warning', () => {
    const d = base();
    d.blocks[1].source.anchor = 'prompt_top';
    const l = load(d);
    expect(l.diagnostics.map((x) => [x.code, x.level, x.data?.check])).toEqual([['lore.unbound_anchor', 'warning', 'no_character_anchor']]);
    d.blocks[1].source.anchor = 'before_character';
    expect(checks(load(d))).toEqual([]);
  });

  test('N-6.3-1: only valid blocks place an anchor (a duplicate id, or a block a hook marks invalid, does not)', () => {
    const dup = base();
    dup.blocks[1].id = 'main'; // the lore block loses its id to the content block and is invalid
    expect(load(dup).diagnostics.map((x) => [x.code, x.data?.check])).toEqual([
      ['preset.invalid', 'duplicate_id'],
      ['lore.unbound_anchor', 'no_character_anchor'],
    ]);
    const broken = base();
    broken.blocks[1].when = 'nosuchroot.x'; // a load error in its when: checkTemplates marks the block invalid
    expect(load(broken).diagnostics.map((x) => x.code)).toEqual(['logic.parse', 'lore.unbound_anchor']);
    // The lint follows the hooks: a custom hook that invalidates the block counts too.
    const r = loadPresetValue(base(), { checkTemplates: (l) => void l.invalid.blocks.add(1), checkPatterns: () => {} });
    if (r.status !== 'loaded') throw new Error(r.status);
    expect(checks(r)).toEqual(['lore.unbound_anchor:no_character_anchor']);
  });
});

describe('§9.4 capture variables', () => {
  const withCapture = (vars: Doc[], ops: Doc[]): LoadedPreset => {
    const d = base();
    d.variables = vars;
    d.captures = [{ id: 'cap', pattern: '\\[X:([a-z]{1,9})\\]', ops }];
    return load(d);
  };

  test('declared chat variables, with key segments into maps', () => {
    const vars = [
      { name: 'mood', scope: 'chat', type: 'text' },
      { name: 'stats', scope: 'chat', type: 'map', default: {} },
      { name: 'free', scope: 'chat' },
    ];
    expect(checks(withCapture(vars, [{ op: 'set', var: 'chat.mood', value: '$1' }, { op: 'add', var: 'chat.stats.HP', value: '1' }, { op: 'set', var: 'chat.free.a.b', value: '$1' }]))).toEqual([]);
  });

  test('an undeclared chat variable (or a turn variable) disables the capture', () => {
    const l = withCapture([{ name: 'mood', scope: 'turn' }], [{ op: 'set', var: 'chat.mood', value: '$1' }, { op: 'unset', var: 'chat.other' }]);
    expect(only(l, 'capture_var').map((x) => [x.path, x.id])).toEqual([
      ['/captures/0/ops/0/var', 'cap'],
      ['/captures/0/ops/1/var', 'cap'],
    ]);
    expect(l.invalid.captures).toEqual(new Set([0]));
  });

  test('key segments into a variable declared as something other than a map warn', () => {
    const l = withCapture([{ name: 'mood', scope: 'chat', type: 'text' }], [{ op: 'set', var: 'chat.mood.k', value: '$1' }]);
    expect(l.diagnostics.map((x) => [x.code, x.level, x.data?.check])).toEqual([['logic.type', 'warning', 'capture_var_type']]);
    expect(l.invalid.captures.size).toBe(0);
  });
});

describe('§11.1 foreign templates', () => {
  test('reported once per string, with the position of the first <%, in every text the preset sends or shows', () => {
    const d = base();
    d.blocks[0].content = 'Line one\nHi <%= user %> and <% if (x) { %>';
    d.blocks[0].title = 'A <% title %>';
    d.options = [
      {
        id: 'c',
        type: 'choice',
        label: 'Pick <%- x %>',
        choices: [{ value: 'a', label: 'A', text: 'Choice <% a %> text' }],
      },
    ];
    d.variables = [{ name: 'v', scope: 'chat', default: { nested: ['<% deep %>'] } }];
    d.transforms = [{ id: 't', find: '<%[^%]{0,50}%>', replace: '<% kept %>', inputs: ['assistant'], effects: ['display'], when: 'true' }];
    d.captures = [{ id: 'cap', pattern: '<%(x)%>', ops: [{ op: 'set', var: 'chat.v', value: '<% $1 %>' }] }];
    d.native = { 'sillytavern@1.13': { prompt: '<% native %>' } };
    d.extensions = { 'vendor.x': '<% ext %>' };
    const l = load(d);
    const ft = l.diagnostics.filter((x) => x.code === 'foreign_template');
    expect(ft.map((x) => [x.path, x.id, x.pos, x.data?.count])).toEqual([
      ['/blocks/0/content', 'main', { line: 2, col: 4, offset: 12 }, 2],
      ['/blocks/0/title', 'main', { line: 1, col: 3, offset: 2 }, 1],
      ['/options/0/label', 'c', { line: 1, col: 6, offset: 5 }, 1],
      ['/options/0/choices/0/text', 'c', { line: 1, col: 8, offset: 7 }, 1],
      ['/variables/0/default/nested/0', undefined, { line: 1, col: 1, offset: 0 }, 1],
      ['/transforms/0/replace', 't', { line: 1, col: 1, offset: 0 }, 1],
      ['/captures/0/ops/0/value', 'cap', { line: 1, col: 1, offset: 0 }, 1],
    ]);
    expect(ft.every((x) => x.level === 'warning')).toBe(true);
    expect(l.hasErrors).toBe(false);
  });

  test('N-11-1: `when`, `find` and `pattern` are skipped only where they are expressions or regex sources', () => {
    const d = base();
    d.blocks[0].when = 'true';
    d.variables = [{ name: 'v', scope: 'chat', default: { when: '<% a %>', find: '<% b %>', pattern: '<% c %>' } }];
    d.options = [{ id: 'o', type: 'choice', label: 'O', choices: [{ value: 'when', label: 'W', text: '<% d %>' }] }];
    d.captures = [{ id: 'cap', pattern: '<%(x)%>', when: 'true', ops: [{ op: 'set', var: 'chat.v', value: '$1' }] }];
    d.transforms = [{ id: 't', find: '<%x%>', inputs: ['assistant'], effects: ['display'], when: 'true' }];
    const ft = load(d).diagnostics.filter((x) => x.code === 'foreign_template');
    expect(ft.map((x) => x.path)).toEqual(['/variables/0/default/when', '/variables/0/default/find', '/variables/0/default/pattern', '/options/0/choices/0/text']);
  });

  test('a lone <% or %> is not a template', () => {
    const d = base();
    d.blocks[0].content = 'Discount: 50%> or <%';
    expect(checks(load(d))).toEqual([]);
  });
});

describe('§3 the strict root (Preset 0.1 revision 6, MORS 7262d41 and d5e48c4)', () => {
  // §3: "The schema allows no members it does not define, at the top level as everywhere else: an app's own data goes
  // in `native` or `extensions` (§12), so a misspelt member is a schema violation instead of being ignored." §7.8: a
  // file that fails the schema is refused as a whole, nothing in it runs.
  const caseOf = (preset: unknown): CaseDocument => ({
    format: 'mors.preset.case',
    version: '0.1',
    id: 'strict-root',
    preset: { inline: preset },
    card: { name: 'Mara', description: 'A lamplighter.' },
    persona: { name: 'Ivo' },
    history: [{ id: 'm1', role: 'user', name: 'Ivo', content: 'Evening.' }],
    seed: '7',
  });

  test('a misspelt top-level member gives exactly one preset.invalid schema at its pointer, and nothing runs', async () => {
    const d = base();
    d.blokcs = d.blocks;
    const r = loadPresetValue(d);
    expect(r.status).toBe('invalid_shape');
    expect(r.diagnostics.map((x) => [x.code, x.level, x.path, x.data?.check])).toEqual([['preset.invalid', 'error', '/blokcs', 'schema']]);
    expect('loaded' in r).toBe(false);
    const run = await runCase(caseOf(d));
    expect(run.refused).toBe(true);
    expect(run.ran).toBe(false);
    expect(run.assembly).toBeUndefined();
    expect(run.diagnostics.map((x) => `${x.code}:${String(x.data?.check)}:${x.path}`)).toEqual(['preset.invalid:schema:/blokcs']);
  });

  test('a top-level reserved name fails the schema and is still a reserved name (§12 rev 7, P6-25; was U3)', () => {
    const d = base();
    d.api_key = 'x';
    const r = loadPresetValue(d);
    expect(r.status).toBe('invalid_shape');
    expect(r.diagnostics.map((x) => [x.code, x.path, x.data?.check])).toEqual([
      ['preset.invalid', '/api_key', 'schema'],
      ['preset.invalid', '/api_key', 'reserved_name'],
    ]);
  });

  test('`$schema` is a member the schema defines: the preset loads and runs, and its value is not template text', async () => {
    const d = { $schema: 'https://example.org/<% not a template %>/preset.json', ...base() };
    const r = loadPresetValue(d);
    expect(r.status).toBe('loaded');
    if (r.status !== 'loaded') return;
    expect(r.loaded.hasErrors).toBe(false);
    expect(r.diagnostics.filter((x) => x.code === 'foreign_template')).toEqual([]);
    const run = await runCase(caseOf(d));
    expect(run.refused).toBeUndefined();
    expect(run.ran).toBe(true);
    expect(run.assembly!.messages.map((m) => m.content)).toEqual(['Hello.', 'Evening.']);
  });

  test('an `extensions` key outside "<vendor>.<name>" (lower case) is a schema violation; a well-formed key loads', () => {
    for (const key of ['Vendor', 'vendor', 'Vendor.x', 'vendor x.y']) {
      const d = base();
      d.extensions = { [key]: 1 };
      const r = loadPresetValue(d);
      expect(r.status).toBe('invalid_shape');
      expect(r.diagnostics.map((x) => [x.code, x.data?.check])).toEqual([['preset.invalid', 'schema']]);
      expect(r.diagnostics[0]!.path!.startsWith('/extensions')).toBe(true);
    }
    for (const key of ['vendor.x', 'a-b_c.d.e-f', 'v0.n_1']) {
      const d = base();
      d.extensions = { [key]: { anything: [1, 'two'] } };
      expect(loadPresetValue(d).status).toBe('loaded');
    }
  });
});

describe('§12 reserved member names (W7; rev3 W2-36)', () => {
  // rev3 (W2-36): the keys of a placement switch's `cases` and anything inside a variable's `default` are names the
  // creator chooses and are not checked; every other place, native and extensions included, still is.
  test('every member named like connection data is preset.invalid, at any depth, native and extensions included, except the two exempt places', () => {
    const d = base();
    // Preset 0.1 revision 6 makes the root strict, so a top-level `api_key` is now a schema violation (see "the strict
    // root" below); the probe sits one level down, inside `native`, where the schema allows any member.
    d.native = { 'sillytavern@1.13': { api_key: 'x', proxy: { password: 'p' } } };
    d.extensions = { 'vendor.x': [{ base_url: 'u' }, { endpoint: null }] };
    d.variables = [{ name: 'v', scope: 'chat', default: { apiKey: 1, nested: [{ access_token: 't' }] } }];
    d.options = [{ id: 'conn', type: 'choice', label: 'C', choices: [{ value: 'proxy', label: 'P' }, { value: 'other', label: 'O' }] }];
    d.blocks.push({ id: 'moving', content: 'x', placement: { by: 'conn', cases: { proxy: { position: 'sequence' } } } });
    const l = load(d);
    expect(only(l, 'reserved_name').map((x) => [x.code, x.level, x.path, x.id ?? null, x.data?.name])).toEqual([
      ['preset.invalid', 'error', '/native/sillytavern@1.13/api_key', null, 'api_key'],
      ['preset.invalid', 'error', '/native/sillytavern@1.13/proxy', null, 'proxy'],
      ['preset.invalid', 'error', '/native/sillytavern@1.13/proxy/password', null, 'password'],
      ['preset.invalid', 'error', '/extensions/vendor.x/0/base_url', null, 'base_url'],
      ['preset.invalid', 'error', '/extensions/vendor.x/1/endpoint', null, 'endpoint'],
    ]);
    // The switch block and the variable default produce nothing.
    expect(only(l, 'reserved_name').filter((x) => x.path?.startsWith('/blocks/') || x.path?.startsWith('/variables/'))).toEqual([]);
    expect(l.hasErrors).toBe(true);
    // Nothing is skipped at run time: the names are a validator error, not a broken item.
    expect(l.invalid.blocks.size + l.invalid.options.size + l.invalid.switches.size).toBe(0);
  });

  test('every listed name; values, other spellings and longer names are not checked', () => {
    const names = ['api_key', 'apiKey', 'secret_key', 'access_token', 'password', 'proxy', 'proxy_password', 'reverse_proxy', 'endpoint', 'custom_url', 'api_url', 'base_url'];
    const d = base();
    d.extensions = { 'vendor.x': Object.fromEntries(names.map((n) => [n, 1])) };
    expect(only(load(d), 'reserved_name').map((x) => x.data?.name)).toEqual(names);
    const clean = base();
    clean.extensions = { 'vendor.x': { note: 'api_key', API_KEY: 1, Password: 2, api_key_hint: 3, list: ['password', 'proxy'] } };
    clean.blocks[0].content = 'Your password, your proxy, your endpoint.';
    expect(checks(load(clean))).toEqual([]);
  });

  test('a ~ or / on the way to a reserved name is escaped in the pointer', () => {
    const d = base();
    d.extensions = { 'vendor.x': { 'a/b~c': { password: 1 } } };
    expect(only(load(d), 'reserved_name').map((x) => x.path)).toEqual(['/extensions/vendor.x/a~1b~0c/password']);
  });
});

describe('§13 derived profiles (W7)', () => {
  const profiles = (edit: (d: Doc) => void, hooks?: Parameters<typeof loadPresetValue>[1]): string[] => {
    const d = base();
    edit(d);
    const r = loadPresetValue(d, hooks);
    if (r.status !== 'loaded') throw new Error(`${r.status}: ${JSON.stringify(r.diagnostics)}`);
    return r.loaded.profiles;
  };

  test('options, blocks, sources, output tags, #if, comments, #raw and non-random functions are Core', () => {
    expect(profiles(() => {})).toEqual(['core']);
    expect(
      profiles((d) => {
        d.options = [{ id: 'o', type: 'toggle', label: 'O' }];
        d.blocks[0].content = '{{#if opt.o}}{{ upper(user) }}{{/if}}{{// note }}{{#raw}}{{ x }}{{/raw}}';
        d.blocks[0].when = 'len(char) > 0';
      }),
    ).toEqual(['core']);
  });

  test('#set turn.*, #each, evaluate, random, weighted, randint and roll are Logic', () => {
    const logic = (edit: (d: Doc) => void): string[] =>
      profiles((d) => {
        d.variables = [{ name: 'n', scope: 'turn' }];
        edit(d);
      });
    expect(logic(() => {})).toEqual(['core']); // a turn declaration alone is not a use
    expect(logic((d) => void (d.blocks[0].content = '{{#set turn.n = 1}}'))).toEqual(['core', 'logic']);
    expect(logic((d) => void (d.blocks[0].content = '{{#set turn.n}}x{{/set}}'))).toEqual(['core', 'logic']);
    expect(logic((d) => void (d.blocks[0].content = "{{#if true}}{{#each x in ['a']}}{{ x }}{{/each}}{{/if}}"))).toEqual(['core', 'logic']);
    expect(logic((d) => void (d.blocks[0].evaluate = 'early'))).toEqual(['core', 'logic']);
    // rev3 (W2-37): a member present with its default value does not count.
    expect(logic((d) => void (d.blocks[0].evaluate = 'normal'))).toEqual(['core']);
    expect(logic((d) => void (d.blocks[0].evaluate = 'late'))).toEqual(['core', 'logic']);
    for (const call of ["random(['a', 'b'])", "weighted(['a'], [1])", 'randint(1, 6)', "roll('1d6')"]) {
      expect(logic((d) => void (d.blocks[0].content = `{{ ${call} }}`))).toEqual(['core', 'logic']);
    }
    // A draw in a transform replace tag counts too.
    expect(logic((d) => void (d.transforms = [{ id: 't', find: 'x', replace: "{{ random(['a']) }}", inputs: ['assistant'], effects: ['display'] }]))).toEqual([
      'core',
      'logic',
      'transforms',
    ]);
  });

  // rev3 (W2-37): derived sets are cumulative, so State always brings Logic.
  test('chat variables, any read or write of chat, captures, pick and requires.state above S0 are State (and Logic)', () => {
    expect(profiles((d) => void (d.variables = [{ name: 'm', scope: 'chat' }]))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].content = '{{ chat.m }}'))).toEqual(['core', 'logic', 'state']);
    expect(
      profiles((d) => {
        d.variables = [{ name: 'm', scope: 'chat' }];
        d.blocks[0].content = "{{#set chat.m = 'x'}}";
      }),
    ).toEqual(['core', 'logic', 'state']);
    expect(
      profiles((d) => {
        d.variables = [{ name: 'm', scope: 'chat' }];
        d.captures = [{ id: 'cap', pattern: 'x', ops: [{ op: 'unset', var: 'chat.m' }] }];
      }),
    ).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].content = "{{ pick(['a', 'b'], 'k') }}"))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.requires = { state: 'S1' }))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.requires = { state: 'S0' }))).toEqual(['core']);
    expect(profiles((d) => void (d.variables = [{ name: 'g', scope: 'global' }]))).toEqual(['core']);
  });

  test('transforms are Transforms; an empty list is not a use', () => {
    expect(profiles((d) => void (d.transforms = [{ id: 't', find: 'x', inputs: ['assistant'], effects: ['display'] }]))).toEqual(['core', 'transforms']);
    expect(profiles((d) => void (d.transforms = []))).toEqual(['core']);
    expect(profiles((d) => void (d.captures = []))).toEqual(['core']);
  });

  test('derived from the document, whatever requires.profiles declares, and without the default hooks', () => {
    expect(profiles((d) => void (d.requires = { profiles: ['core', 'logic', 'state', 'transforms'] }))).toEqual(['core']);
    // A declared superset gets no preset.profiles warning.
    const sup = base();
    sup.requires = { profiles: ['core', 'logic', 'state', 'transforms'] };
    expect(load(sup).diagnostics.filter((x) => x.code === 'preset.profiles')).toEqual([]);
    const noHooks = { checkTemplates: () => {}, checkPatterns: () => {} };
    expect(profiles((d) => void (d.blocks[0].content = "{{ roll('2d6') }}"), noHooks)).toEqual(['core', 'logic']);
    // §13 rev 4 (D4-4; §7.8 / §13 rev 5 state the old reading R4-1): a template or expression that does not parse adds nothing of its own; "does not
    // parse" is a syntax error. A static-rule error (§7.8: unknown root or function, arity, a read-only write, a
    // disallowed matches() literal) still parsed, so the unit's uses count.
    expect(profiles((d) => void (d.blocks[0].content = "{{ roll('2d6') }}{{ nosuchroot }}"))).toEqual(['core', 'logic']);
    expect(profiles((d) => void (d.blocks[0].content = "{{ chat.x }}{{ len(1, 2) }}"))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].content = "{{ chat.x }}{{ foo.y }}"))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].content = "{{ chat.x }}{{ nofn(1) }}"))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].content = '{{ chat.x }}{{ matches(chat.y, "a(?=b)") }}'))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].content = '{{ chat.x }}{{ matches(chat.y, "(?:a{100}){11}") }}'))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].when = 'chat.x == nofn(1)'))).toEqual(['core', 'logic', 'state']);
    expect(profiles((d) => void (d.blocks[0].content = "{{ chat.x }}{{ 'a\\q' }}"))).toEqual(['core']); // unknown escape: syntax
    expect(profiles((d) => void (d.blocks[0].content = "{{ roll('2d6') }}{{ 1 + }}"))).toEqual(['core']);
    expect(profiles((d) => void (d.blocks[0].content = "{{#each x in [1]}}{{ x }}{{/each}}{{#if}}"))).toEqual(['core']);
    expect(profiles((d) => void (d.blocks[0].when = "roll('2d6') > 3"))).toEqual(['core', 'logic']); // random_in_condition: static
    expect(profiles((d) => void (d.blocks[0].when = "roll('2d6') >"))).toEqual(['core']);
    // An item still counts by presence when its unit does not parse (a transform), and each tag is its own expression.
    expect(
      profiles((d) => void (d.transforms = [{ id: 't', find: "{{ chat.a }}{{ 1 + }}", inputs: ['assistant'], effects: ['display'] }])),
    ).toEqual(['core', 'logic', 'state', 'transforms']);
    expect(
      profiles((d) => void (d.transforms = [{ id: 't', find: "x", replace: "{{ chat.a ~ }}", inputs: ['assistant'], effects: ['display'] }])),
    ).toEqual(['core', 'transforms']);
    // Without the default hooks the units are compiled here and the same rule holds.
    expect(profiles((d) => void (d.blocks[0].content = "{{ roll('2d6') }}{{ 1 + }}"), noHooks)).toEqual(['core']);
  });
});

describe('hooks', () => {
  test('the Logic and regex hooks run last, on the loaded preset, and may mark items invalid', () => {
    const calls: string[] = [];
    const r = loadPresetValue(base(), {
      checkTemplates(loaded, diags) {
        calls.push(`templates:${loaded.preset.blocks.length}`);
        diags.add({ code: 'logic.parse', message: 'bad', id: 'main', path: '/blocks/0/content', pos: { line: 1, col: 1, offset: 0 } });
        loaded.invalid.blocks.add(0);
      },
      checkPatterns(loaded) {
        calls.push(`patterns:${loaded.invalid.blocks.size}`);
      },
    });
    expect(calls).toEqual(['templates:3', 'patterns:1']);
    if (r.status !== 'loaded') throw new Error(r.status);
    expect(r.loaded.hasErrors).toBe(true);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['logic.parse']);
  });

  test('without hooks the placeholders change nothing', () => {
    const l = load(base());
    expect(l.hasErrors).toBe(false);
    expect(l.diagnostics).toEqual([]);
  });
});

describe('posAt', () => {
  test('1-based line and column, 0-based UTF-16 offset', () => {
    expect(posAt('ab\ncd', 0)).toEqual({ line: 1, col: 1, offset: 0 });
    expect(posAt('ab\ncd', 4)).toEqual({ line: 2, col: 2, offset: 4 });
    expect(posAt('😀x', 2)).toEqual({ line: 1, col: 3, offset: 2 });
  });
});
