// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The whole load of a MORS preset with MORS Logic and the regex checks wired in (spec §4.3, §7.8, §9.4, §10.3, §10.4,
// §14; lead's note D-271, D-272, D-275): Lantern loads with no diagnostic at all and every unit compiled; a table of
// broken presets (one mistake each) gives the expected code, level, id, JSON pointer, position and `data.check`, and
// marks the expected item invalid; a table of near misses loads clean. Option `when` is decided by MORS Logic.
// Presets here are written for this test; Lantern is the CC0 example of the spec. Revision 7d8c3aa (MORS Preset 0.1):
// computed members in an option `when` are a load error (§4.3; I3); a passing transform declared native is info
// (§10.4; N-10.4-1).

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkPreset, Diagnostics, loadPreset, resolvePresetOptions, type LoadedPreset, type MorsDiagnostic } from '../../src/mors/preset/index.ts';

const LANTERN = readFileSync(join(import.meta.dir, '..', 'fixtures', 'mors', 'examples', 'preset', 'lantern.json'), 'utf8');

type Doc = Record<string, any>;

/** A clean preset: three options, two chat variables, a content block, an after_character anchor and a history block. */
const base = (): Doc => ({
  format: 'mors.preset',
  version: '0.1',
  id: 'test.check',
  name: 'Check',
  options: [
    { id: 'k', type: 'choice', label: 'K', choices: [{ value: 'a', label: 'A', text: 'Text A' }, { value: 'b', label: 'B' }] },
    { id: 'flag', type: 'toggle', label: 'Flag' },
    { id: 't', type: 'text', label: 'T' },
  ],
  variables: [
    { name: 'mood', scope: 'chat', type: 'text' },
    { name: 'v', scope: 'chat' },
  ],
  blocks: [
    { id: 'main', content: 'Hello.' },
    { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
    { id: 'history', source: { from: 'history' } },
  ],
});

function load(doc: Doc): LoadedPreset {
  const r = loadPreset(doc);
  if (r.status !== 'loaded') throw new Error(`expected a loaded preset, got ${r.status}: ${JSON.stringify(r.diagnostics)}`);
  return r.loaded;
}

/** A diagnostic as one comparable line: `level code id path line:col check`. */
const line = (d: MorsDiagnostic): string =>
  [d.level, d.code, d.id ?? '-', d.path ?? '-', d.pos ? `${d.pos.line}:${d.pos.col}` : '-', String(d.data?.check ?? '-')].join(' ');

const invalidOf = (l: LoadedPreset): string[] => [
  ...[...l.invalid.blocks].map((i) => `block:${l.preset.blocks[i]!.id}`),
  ...[...l.invalid.options].map((id) => `option:${id}`),
  ...[...l.invalid.captures].map((i) => `capture:${l.preset.captures![i]!.id}`),
  ...[...l.invalid.transforms].map((i) => `transform:${l.preset.transforms![i]!.id}`),
];

const capture = (extra: Doc): Doc => ({ id: 'cap', pattern: 'x', ops: [{ op: 'unset', var: 'chat.v' }], ...extra });
const transform = (extra: Doc): Doc => ({ id: 'tr', find: 'x', inputs: ['assistant'], effects: ['display'], ...extra });

describe('Lantern', () => {
  test('loads with no diagnostic of any level, nothing invalid, every unit compiled', () => {
    const r = checkPreset(LANTERN);
    expect(r.status).toBe('loaded');
    expect(r.ok).toBe(true);
    expect(r.diagnostics).toEqual([]);
    expect(r.counts).toEqual({ error: 0, warning: 0, info: 0 });
    const l = r.loaded!;
    expect(invalidOf(l)).toEqual([]);
    const c = l.compiled!;
    // Every block content and when is compiled, at its index.
    l.preset.blocks.forEach((b, i) => {
      expect(c.blocks[i]?.content?.src).toBe(b.content);
      expect(c.blocks[i]?.when?.src).toBe(b.when);
    });
    expect([...c.options.keys()]).toEqual(['signboard']);
    expect(c.options.get('signboard')!.facts.reads.map((x) => `${x.root}.${x.name}`)).toEqual(['opt.mood_tracker']);
    // The display transform's replace reads chat.mood through one output tag; its find has no tags.
    const sign = c.transforms[0]!;
    expect(sign.when?.src).toBe('opt.signboard');
    expect(sign.find!.scan.tags).toEqual([]);
    expect(sign.replace!.parts.map((p) => p.t)).toEqual(['tpl', 'expr', 'tpl']);
    expect(sign.replace!.exprs.map((e) => e.facts.reads.map((x) => `${x.root}.${x.name}`))).toEqual([['chat.mood']]);
    // Its position is the tag's position inside the replace string.
    const replace = l.preset.transforms![0]!.replace!;
    expect(sign.replace!.exprs[0]!.facts.reads[0]!.pos.offset).toBe(replace.indexOf('chat.mood'));
    // Both captures and all three transforms are portable.
    expect(c.captures.map((x) => x.report!.portable)).toEqual([true, true]);
    expect(c.transforms.map((x) => x.report!.portable)).toEqual([true, true, true]);
  });

  test('option when is decided by MORS Logic, in dependency order', () => {
    const l = load(JSON.parse(LANTERN) as Doc);
    const run = (sel: Record<string, unknown>) => {
      const diags = new Diagnostics();
      return { ...resolvePresetOptions(l, sel, diags), diags: diags.list };
    };
    const d = run({});
    expect(d.values).toEqual({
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
    expect(d.diags).toEqual([]);
    // signboard's when reads opt.mood_tracker: off → signboard is inactive (false) whatever is stored.
    const off = run({ mood_tracker: false, signboard: true });
    expect([off.values.mood_tracker, off.values.signboard]).toEqual([false, false]);
    expect(off.info.find((x) => x.id === 'signboard')).toEqual({ id: 'signboard', value: false, active: false, from: 'inactive' });
    // A multi-select is normalised to declaration order; an invalid one falls back with a warning.
    expect(run({ muses: ['liar', 'cartographer'] }).values.muses).toEqual(['cartographer', 'liar']);
    expect(run({ muses: ['cook', 'cook'] }).diags.map(line)).toEqual(['warning option.invalid_selection muses /options/1 - -']);
  });
});

/** One mistake each: the expected diagnostics (as `line`) and the items made invalid. */
const BROKEN: Array<{ name: string; edit: (d: Doc) => void; diags: string[]; invalid: string[] }> = [
  // §7.8 load errors in a block's template.
  { name: 'parse error', edit: (d) => (d.blocks[0].content = 'Hi {{ 1 + }}'), diags: ['error logic.parse main /blocks/0/content 1:10 -'], invalid: ['block:main'] },
  { name: 'unknown root (line 2)', edit: (d) => (d.blocks[0].content = 'a\n{{ foo.bar }}'), diags: ['error logic.parse main /blocks/0/content 2:4 -'], invalid: ['block:main'] },
  { name: 'unknown function', edit: (d) => (d.blocks[0].content = '{{ frob(1) }}'), diags: ['error logic.parse main /blocks/0/content 1:4 -'], invalid: ['block:main'] },
  { name: 'experimental function', edit: (d) => (d.blocks[0].content = '{{ x_acme_thing(1) }}'), diags: ['error logic.parse main /blocks/0/content 1:4 -'], invalid: ['block:main'] },
  { name: 'write to a read-only root', edit: (d) => (d.blocks[0].content = '{{#set opt.k = 1}}'), diags: ['error logic.parse main /blocks/0/content 1:8 -'], invalid: ['block:main'] },
  {
    name: 'write to an undeclared chat variable',
    edit: (d) => (d.blocks[0].content = 'x\n{{#set chat.nope = 1}}'),
    diags: ['error logic.parse main /blocks/0/content 2:8 undeclared_chat_variable'],
    invalid: ['block:main'],
  },
  { name: 'choice_label without a literal id', edit: (d) => (d.blocks[0].content = "{{ choice_label(opt.t, 'a') }}"), diags: ['error logic.parse main /blocks/0/content 1:17 -'], invalid: ['block:main'] },
  {
    name: 'choice_label naming a toggle',
    edit: (d) => (d.blocks[0].content = "{{ choice_label('flag', 'a') }}"),
    diags: ['error logic.parse main /blocks/0/content 1:17 not_a_choice_option'],
    invalid: ['block:main'],
  },
  {
    name: 'choice_text naming no option',
    edit: (d) => (d.blocks[0].content = "{{ choice_text('nope') }}"),
    diags: ['error logic.parse main /blocks/0/content 1:16 not_a_choice_option'],
    invalid: ['block:main'],
  },
  { name: 'chained comparison', edit: (d) => (d.blocks[0].content = '{{ 1 < 2 < 3 }}'), diags: ['error logic.parse main /blocks/0/content 1:10 -'], invalid: ['block:main'] },
  {
    name: 'source outside a wrapper',
    edit: (d) => (d.blocks[0].content = '{{ source }}'),
    diags: ['error logic.parse main /blocks/0/content 1:4 source_outside_wrapper'],
    invalid: ['block:main'],
  },
  {
    name: 'literal matches() pattern outside the portable profile',
    edit: (d) => (d.blocks[0].content = "{{ matches(opt.t, '(a+)+') }}"),
    diags: ['error logic.parse main /blocks/0/content 1:19 pattern_not_portable'],
    invalid: ['block:main'],
  },
  // Block when: decided before evaluation, so no draws, no turn, no source (rp-core reading for source).
  { name: 'random in a block when', edit: (d) => (d.blocks[0].when = 'random(1, 2) == 1'), diags: ['error logic.parse main /blocks/0/when 1:1 random_in_condition'], invalid: ['block:main'] },
  { name: 'pick in a block when', edit: (d) => (d.blocks[0].when = "opt.flag and pick(['a'], 'k') == 'a'"), diags: ['error logic.parse main /blocks/0/when 1:14 random_in_condition'], invalid: ['block:main'] },
  { name: 'turn in a block when', edit: (d) => (d.blocks[0].when = 'turn.x'), diags: ['error logic.parse main /blocks/0/when 1:1 turn_in_condition'], invalid: ['block:main'] },
  {
    name: 'source in a wrapper when',
    edit: (d) => (d.blocks[0] = { id: 'main', source: { from: 'card.scenario' }, when: 'source', content: '{{ source }}' }),
    diags: ['error logic.parse main /blocks/0/when 1:1 source_outside_wrapper'],
    invalid: ['block:main'],
  },
  // Option when: opt only, parse errors, cycles.
  { name: 'option when reading chat', edit: (d) => (d.options[1].when = 'chat.v'), diags: ['error logic.parse flag /options/1/when 1:1 root_not_allowed'], invalid: ['option:flag'] },
  { name: 'option when parse error', edit: (d) => (d.options[1].when = 'opt.k =='), diags: ['error logic.parse flag /options/1/when 1:9 -'], invalid: ['option:flag'] },
  {
    name: 'option when cycle',
    edit: (d) => {
      d.options[1].when = "opt.t != ''";
      d.options[2].when = 'opt.flag';
    },
    diags: ['error preset.invalid flag /options/1/when 1:1 option_cycle'],
    invalid: ['option:flag', 'option:t'],
  },
  { name: 'option when reading itself', edit: (d) => (d.options[1].when = 'not opt.flag'), diags: ['error preset.invalid flag /options/1/when 1:5 option_cycle'], invalid: ['option:flag'] },
  // Captures.
  {
    name: 'capture when reading turn and char',
    edit: (d) => (d.captures = [capture({ when: 'turn.a or char' })]),
    diags: ['error logic.parse cap /captures/0/when 1:1 turn_in_condition', 'error logic.parse cap /captures/0/when 1:11 root_not_allowed'],
    invalid: ['capture:cap'],
  },
  { name: 'capture not portable', edit: (d) => (d.captures = [capture({ pattern: 'x(a+)+' })]), diags: ['error preset.invalid cap /captures/0/pattern 1:2 capture_not_portable'], invalid: ['capture:cap'] },
  {
    name: 'capture with \\p{L} and no u flag (W2-29)',
    edit: (d) => (d.captures = [capture({ pattern: 'x\\p{L}+' })]),
    diags: ['error preset.invalid cap /captures/0/pattern 1:2 capture_not_portable'],
    invalid: ['capture:cap'],
  },
  { name: 'capture pattern that does not compile', edit: (d) => (d.captures = [capture({ pattern: '(' })]), diags: ['error preset.invalid cap /captures/0/pattern - regex_pattern'], invalid: ['capture:cap'] },
  // Transforms.
  { name: 'random in a transform when', edit: (d) => (d.transforms = [transform({ when: 'randint(1, 2) == 1' })]), diags: ['error logic.parse tr /transforms/0/when 1:1 random_in_condition'], invalid: ['transform:tr'] },
  {
    name: 'turn in a find tag',
    edit: (d) => (d.transforms = [transform({ find: 'a{{ turn.x }}b' })]),
    diags: ['error logic.parse tr /transforms/0/find 1:5 turn_in_condition'],
    invalid: ['transform:tr'],
  },
  {
    name: 'a find tag inside a character class',
    edit: (d) => (d.transforms = [transform({ find: '[{{ chat.v }}]' })]),
    diags: ['error logic.parse tr /transforms/0/find 1:2 tag_in_class'],
    invalid: ['transform:tr'],
  },
  {
    name: 'a find tag inside a group name (W2-26)',
    edit: (d) => (d.transforms = [transform({ find: '(?<{{ chat.v }}>a)' })]),
    diags: ['error logic.parse tr /transforms/0/find 1:4 tag_in_group_name'],
    invalid: ['transform:tr'],
  },
  {
    name: 'a find tag inside quantifier braces (W2-26)',
    edit: (d) => (d.transforms = [transform({ find: 'a{1,{{ chat.v }}}' })]),
    diags: ['error logic.parse tr /transforms/0/find 1:5 tag_in_quantifier'],
    invalid: ['transform:tr'],
  },
  {
    name: 'a comment tag inside an escape (W2-26, §10.3 rev 4)',
    edit: (d) => (d.transforms = [transform({ find: '\\x4{{// note }}1' })]),
    diags: ['error logic.parse tr /transforms/0/find 1:4 tag_in_escape'],
    invalid: ['transform:tr'],
  },
  {
    name: 'control tags in replace',
    edit: (d) => (d.transforms = [transform({ replace: '{{#if opt.flag}}y{{/if}}' })]),
    diags: ['error logic.parse tr /transforms/0/replace 1:1 control_tag', 'error logic.parse tr /transforms/0/replace 1:18 control_tag'],
    invalid: ['transform:tr'],
  },
  {
    name: 'a replace tag reading card (line 2)',
    edit: (d) => (d.transforms = [transform({ replace: 'x\n  {{ card.name }}' })]),
    diags: ['error logic.parse tr /transforms/0/replace 2:6 root_not_allowed'],
    invalid: ['transform:tr'],
  },
  {
    name: 'pick in a replace tag',
    edit: (d) => (d.transforms = [transform({ replace: "{{ pick(['a'], 'k') }}" })]),
    diags: ['error logic.parse tr /transforms/0/replace 1:4 random_in_condition'],
    invalid: ['transform:tr'],
  },
  { name: 'find pattern that does not compile', edit: (d) => (d.transforms = [transform({ find: '(' })]), diags: ['error preset.invalid tr /transforms/0/find - regex_pattern'], invalid: ['transform:tr'] },
  // Warnings: the item still runs.
  { name: 'transform outside the portable profile', edit: (d) => (d.transforms = [transform({ find: 'q(.*)+x' })]), diags: ['warning transform.not_portable tr /transforms/0/find 1:2 -'], invalid: [] },
  { name: 'transform with group-wrapped wildcards side by side (W2-32)', edit: (d) => (d.transforms = [transform({ find: 'q(.)*(.)*' })]), diags: ['warning transform.not_portable tr /transforms/0/find 1:6 -'], invalid: [] },
  { name: 'transform with \\u{…} and no u flag (W2-29)', edit: (d) => (d.transforms = [transform({ find: 'q\\u{41}' })]), diags: ['warning transform.not_portable tr /transforms/0/find 1:2 -'], invalid: [] },
  // N-10.4-1: a transform declared native that passes the portable checks is reported at level info (§10.4).
  { name: 'transform declared native', edit: (d) => (d.transforms = [transform({ profile: 'native' })]), diags: ['info transform.not_portable tr /transforms/0/profile - -'], invalid: [] },
  { name: 'set into a text variable', edit: (d) => (d.blocks[0].content = '{{#set chat.mood.k = 1}}'), diags: ['warning logic.type main /blocks/0/content 1:8 set_var_type'], invalid: [] },
];

describe('broken presets', () => {
  for (const c of BROKEN) {
    test(c.name, () => {
      const d = base();
      c.edit(d);
      const l = load(d);
      expect(l.diagnostics.map(line)).toEqual(c.diags);
      expect(invalidOf(l)).toEqual(c.invalid);
      expect(l.hasErrors).toBe(c.diags.some((x) => x.startsWith('error ')));
      for (const x of l.diagnostics) expect(x.message).toMatch(/^[A-Z"'(a-z].*[.)]$/);
    });
  }

  test('the option cycle names one walk and every member', () => {
    const d = base();
    d.options[0].when = 'opt.flag';
    d.options[1].when = 'opt.t or opt.k';
    d.options[2].when = 'opt.flag';
    const [diag] = load(d).diagnostics;
    expect(diag!.data).toEqual({ check: 'option_cycle', cycle: ['k', 'flag', 'k'], members: ['k', 'flag', 't'] });
  });
});

/** Things that look close to a mistake but are allowed. */
const CLEAN: Array<{ name: string; edit: (d: Doc) => void }> = [
  { name: 'turn writes and draws in content', edit: (d) => (d.blocks[0].content = "{{#set turn.x = random(1, 2)}}{{ turn.x }} {{ pick(['a', 'b'], 'k') }} {{ roll('2d6') }}") },
  { name: 'a declared chat write, also into a map', edit: (d) => (d.blocks[0].content = '{{#set chat.mood = "calm"}}{{#set chat.v.k = 1}}') },
  { name: 'choice_label and choice_text on a choice option', edit: (d) => (d.blocks[0].content = "{{ choice_label('k', opt.k) }} {{ choice_text('k') }}") },
  { name: 'source in a wrapper', edit: (d) => (d.blocks[0] = { id: 'main', source: { from: 'card.scenario' }, content: '<s>{{ source }}</s>' }) },
  { name: 'a portable literal matches() pattern', edit: (d) => (d.blocks[0].content = "{{ matches(opt.t, '^[a-z]{1,8}$') }}") },
  { name: 'a block when reading options, chat, model and history', edit: (d) => (d.blocks[0].when = "opt.flag and chat.mood != 'x' and model.prefill and history.count < 3") },
  { name: 'an option when reading options', edit: (d) => (d.options[2].when = "opt.flag and opt.k == 'a'") },
  { name: 'capture when reading opt and chat', edit: (d) => (d.captures = [capture({ when: 'opt.flag and chat.v', pattern: '\\[V:([^\\]]{1,20})\\]' })]) },
  {
    name: 'transform tags reading opt, chat, global, char and user; match, names and groups in replace',
    edit: (d) => (d.transforms = [transform({ find: '{{ char }}: ({{ chat.mood }})', replace: '{{match}} $1 {{user}} <BOT> {{ opt.t ~ global.x }} $$' })]),
  },
  { name: '<% %> in a regex source is not a template', edit: (d) => (d.transforms = [transform({ find: '<%[^%]{0,10}%>' })]) },
];

describe('near misses load clean', () => {
  for (const c of CLEAN) {
    test(c.name, () => {
      const d = base();
      c.edit(d);
      const l = load(d);
      expect(l.diagnostics.map(line)).toEqual([]);
      expect(invalidOf(l)).toEqual([]);
    });
  }
});

describe('option when at run time', () => {
  test('I3: computed members in an option when are a load error, so a cycle through them never reaches the resolver', () => {
    const d = base();
    d.options[1].when = "opt['t'] != null";
    d.options[2].when = "opt['flag']";
    const l = load(d);
    expect(l.diagnostics.map(line)).toEqual(['error logic.parse flag /options/1/when 1:4 computed_option_member', 'error logic.parse t /options/2/when 1:4 computed_option_member']);
    expect(invalidOf(l)).toEqual(['option:flag', 'option:t']);
    const diags = new Diagnostics();
    const r = resolvePresetOptions(l, { flag: true, t: 'x' }, diags);
    expect([r.values.flag, r.values.t]).toEqual([false, null]);
    expect(diags.list).toEqual([]);
  });

  test('a run-time type problem in an option when is a logic.type with the option id and position', () => {
    const d = base();
    d.options[1].when = "opt.k < 'b'";
    const l = load(d);
    const diags = new Diagnostics();
    const r = resolvePresetOptions(l, { flag: true }, diags);
    expect(r.values.flag).toBe(false);
    expect(diags.list.map(line)).toEqual(['warning logic.type flag /options/1/when 1:7 -']);
  });

  test('an option invalid at load reads as inactive and its when is never run', () => {
    const d = base();
    d.options[1].when = 'chat.v';
    const diags = new Diagnostics();
    const r = resolvePresetOptions(load(d), { flag: true }, diags);
    expect(r.values.flag).toBe(false);
    expect(diags.list).toEqual([]);
  });
});
