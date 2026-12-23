// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Loading MORS Preset v0 files (spec §3, §4, §5, §6.3, §9, §11, §14; lead's note D-269, D-270, D-271): JSON and
// format refusals, schema errors as `preset.invalid` with pointers, and every static check that needs no template
// parsing, each shown firing and not firing. Also the hooks the Logic and regex checks plug into.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import { type LoadedPreset, loadPresetText, loadPresetValue, posAt, type PresetLoad } from '../../src/mors/preset/load.ts';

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
  test('not JSON', () => {
    const r = loadPresetText('{ "format": "mors.preset", ');
    expect(r.status).toBe('not_json');
    expect(checks(r)).toEqual(['preset.invalid:json']);
  });

  test('JSON that is not a mors.preset document', () => {
    for (const doc of ['[]', '"x"', 'null', '{"name": "A card", "description": "x"}', '{"format": "mors.lore"}']) {
      const r = loadPresetText(doc);
      expect(r.status).toBe('not_preset');
      expect(checks(r)).toEqual(['preset.invalid:format']);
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
    expect(l.invalid).toEqual({ blocks: new Set(), captures: new Set(), transforms: new Set(), options: new Set() });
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
    // min 2 with the default max 1 is a range error too.
    expect(only(withOption({ id: 'c', type: 'choice', label: 'C', choices: two, min: 2 }), 'choice_range')).toHaveLength(1);
  });

  test('a number option that allows no value is invalid', () => {
    expect(withOption({ id: 'n', type: 'number', label: 'N', minimum: 5, maximum: 1 }).invalid.options).toEqual(new Set(['n']));
    const l = withOption({ id: 'n', type: 'number', label: 'N', minimum: 0.2, maximum: 0.8, integer: true });
    expect(checks(l)).toEqual(['preset.invalid:option_range']);
    expect(checks(withOption({ id: 'n', type: 'number', label: 'N', minimum: 0.2, maximum: 1.8, integer: true, default: 1 }))).toEqual([]);
  });

  test('declared defaults must satisfy the declaration', () => {
    const three = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }];
    const bad: [Doc, string][] = [
      [{ id: 'o', type: 'choice', label: 'O', choices: three, default: 'z' }, 'unknown_value'],
      [{ id: 'o', type: 'choice', label: 'O', choices: three, default: ['a', 'b'] }, 'count'],
      [{ id: 'o', type: 'choice', label: 'O', choices: three, min: 2, max: 3, default: 'a' }, 'count'],
      [{ id: 'o', type: 'choice', label: 'O', choices: three, default: [] }, 'count'],
      [{ id: 'o', type: 'number', label: 'O', minimum: 1, maximum: 10, default: 11 }, 'range'],
      [{ id: 'o', type: 'number', label: 'O', integer: true, default: 2.5 }, 'integer'],
      [{ id: 'o', type: 'text', label: 'O', max_length: 3, default: 'four' }, 'max_length'],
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
    expect(only(l, 'option_default').map((x) => [x.path, x.data])).toEqual([['/options/0', { check: 'option_default', reason: 'integer', implicit: true }]]);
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
    expect(checks(load(doc('single', { a: { position: 'sequence' }, b: { position: 'depth', depth: 0 } })))).toEqual([]);
  });

  test('the switch must name a choice option with max 1', () => {
    for (const by of ['nothing', 'multi', 'flag', 'tog']) {
      const l = load(doc(by));
      expect(only(l, 'placement_switch').map((x) => [x.path, x.id])).toEqual([['/blocks/3/placement/by', 'moving']]);
      expect(l.invalid.blocks.size).toBe(0); // falls back to the switch default at run time
    }
  });

  test('cases name only values of that option', () => {
    const l = load(doc('single', { a: { position: 'sequence' }, z: { position: 'sequence' } }));
    expect(only(l, 'placement_switch').map((x) => [x.path, x.data?.value])).toEqual([['/blocks/3/placement/cases/z', 'z']]);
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

  test('a lone <% or %> is not a template', () => {
    const d = base();
    d.blocks[0].content = 'Discount: 50%> or <%';
    expect(checks(load(d))).toEqual([]);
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
