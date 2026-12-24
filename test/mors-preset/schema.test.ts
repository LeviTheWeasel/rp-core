// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The MORS Preset 0.1 schema (spec §3; lead's note D-270; item N-schema-flags): the vendored file
// (test/fixtures/mors/schemas/preset/0.1/schema.json, MORS c7b9747, byte-identical since revision 6: strict root, `$schema`) is the upstream one byte for byte,
// the src copy src/mors/preset/schema-0.1.json is identical to it (both also checked by vendor.test.ts), the interpreter in
// src/mors/preset/schema.ts handles exactly the keywords the Preset and Lore 0.1 schemas use (the shared interpreter:
// revision 4 brings `maximum`, the Lore schema also `default`), and it agrees with ajv (draft 2020-12,
// strict off) on Lantern, on every preset of the vendored conformance tests, on a table of hand-broken documents and
// on several hundred seeded random mutations of Lantern. Two rules schema 0.1 leaves to the text (flags at most once,
// §9.4 / §10; a capture pattern of at most 1,000 UTF-16 code units, §10.4 rule 1) are pinned as load-level
// `preset.invalid` at the end.

import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020, { type ValidateFunction } from 'ajv/dist/2020';
import { checkPreset } from '../../src/mors/preset/index.ts';
import { compileSchema, presetSchema, SchemaCompileError, SUPPORTED_KEYWORDS } from '../../src/mors/preset/schema.ts';

const MORS = join(import.meta.dir, '..', 'fixtures', 'mors');
const SCHEMA_PATH = join(MORS, 'schemas', 'preset', '0.1', 'schema.json');
const SRC_SCHEMA_PATH = join(import.meta.dir, '..', '..', 'src', 'mors', 'preset', 'schema-0.1.json');
const LANTERN_PATH = join(MORS, 'examples', 'preset', 'lantern.json');
const CASE_PRESETS = join(MORS, 'tests', 'preset', 'presets');
const LORE_SCHEMA_PATH = join(MORS, 'schemas', 'lore', '0.1', 'schema.json');
const SCHEMA_SHA256 = '9ea1709c88f83d8adf0002a674f478d87e8ef53c869eb552a8857cefdb68d87f';

const schemaJson = (): Record<string, unknown> => JSON.parse(readFileSync(SCHEMA_PATH, 'utf8')) as Record<string, unknown>;
const lantern = (): Record<string, any> => JSON.parse(readFileSync(LANTERN_PATH, 'utf8')) as Record<string, any>;

let ajvCompiled: ValidateFunction | undefined;
const ajvValid = (doc: unknown): boolean => {
  ajvCompiled ??= new Ajv2020({ strict: false, allErrors: true }).compile(schemaJson());
  return ajvCompiled(doc) as boolean;
};
const ours = presetSchema();

describe('the vendored schema', () => {
  test('is the upstream file, unedited', () => {
    expect(createHash('sha256').update(readFileSync(SCHEMA_PATH)).digest('hex')).toBe(SCHEMA_SHA256);
  });

  test('the src copy is byte-identical to it', () => {
    expect(readFileSync(SRC_SCHEMA_PATH).equals(readFileSync(SCHEMA_PATH))).toBe(true);
  });

  test('Lantern validates in both validators', () => {
    expect(ours.validate(lantern())).toEqual([]);
    expect(ajvValid(lantern())).toBe(true);
  });

  test('revision 4 shapes validate in both validators: trim [""], the new effort levels, bias at its bounds, delivery', () => {
    const cases: [string, (d: Record<string, any>) => void][] = [
      ['trim with an empty string', (d) => (d.transforms[0].trim = [''])],
      ...(['auto', 'min', 'low', 'medium', 'high', 'max'] as const).map((e): [string, (d: Record<string, any>) => void] => [`effort ${e}`, (d) => (d.sampling.reasoning_effort = e)]),
      ['bias at both bounds, a leading space kept', (d) => (d.sampling.bias = [{ text: ' tavern', value: -100 }, { text: 'ale', value: 100 }, { text: 'x', value: 0.5 }])],
      ['empty bias list', (d) => (d.sampling.bias = [])],
      ['delivery with both hints', (d) => (d.delivery = { merge_system_messages: true, names_field: false })],
      ['empty delivery', (d) => (d.delivery = {})],
    ];
    for (const [name, mutate] of cases) {
      const d = lantern();
      mutate(d);
      expect({ name, ours: ours.validate(d), ajv: ajvValid(d) }).toEqual({ name, ours: [], ajv: true });
    }
  });
});

/** Every keyword the schema file uses, walking only through schema positions. */
function keywordsOf(s: unknown, out = new Set<string>()): Set<string> {
  if (typeof s !== 'object' || s === null) return out;
  for (const [k, v] of Object.entries(s)) {
    out.add(k);
    if (k === 'properties' || k === '$defs') for (const sub of Object.values(v as object)) keywordsOf(sub, out);
    else if (['items', 'additionalProperties', 'not', 'if', 'then', 'else', 'propertyNames'].includes(k)) keywordsOf(v, out);
    else if (k === 'anyOf' || k === 'oneOf' || k === 'allOf') for (const sub of v as unknown[]) keywordsOf(sub, out);
  }
  return out;
}

describe('the interpreter', () => {
  test('supports exactly the keywords the Preset and Lore schemas use (their union)', () => {
    const lore = JSON.parse(readFileSync(LORE_SCHEMA_PATH, 'utf8')) as unknown;
    const union = new Set([...keywordsOf(schemaJson()), ...keywordsOf(lore)]);
    expect([...union].sort()).toEqual([...SUPPORTED_KEYWORDS].sort());
  });

  test('an unknown keyword anywhere throws at compile time, even where no instance reaches', () => {
    expect(() => compileSchema({ type: 'object', exclusiveMaximum: 3 })).toThrow(SchemaCompileError);
    expect(() => compileSchema({ $defs: { unused: { patternProperties: {} } } })).toThrow(/patternProperties/);
    expect(() => compileSchema({ oneOf: [{ type: 'string' }, { allOf: [] }] })).toThrow(/allOf/);
    expect(() => compileSchema({ properties: { a: { examples: [1] } } })).toThrow(/"examples"/);
  });

  test('maximum bounds numbers inclusively; default is an annotation that fills nothing in', () => {
    const range = compileSchema({ type: 'number', minimum: -100, maximum: 100 });
    expect(range.isValid(100)).toBe(true);
    expect(range.isValid(-100)).toBe(true);
    expect(range.isValid(100.5)).toBe(false);
    expect(range.validate(101)).toEqual([expect.objectContaining({ path: '', keyword: 'maximum' })]);
    expect(compileSchema({ maximum: 1 }).isValid('a string')).toBe(true);
    expect(() => compileSchema({ maximum: '1' })).toThrow(/maximum must be a number/);
    const withDefault = compileSchema({ type: 'object', properties: { n: { type: 'integer', default: 3 } } });
    const doc: Record<string, unknown> = {};
    expect(withDefault.validate(doc)).toEqual([]);
    expect(doc).toEqual({});
    expect(withDefault.isValid({ n: 'x' })).toBe(false);
  });

  test('refuses non-local and dangling $ref, nested $id, bad patterns and malformed keyword values', () => {
    expect(() => compileSchema({ $ref: 'https://example.org/s.json' })).toThrow(/local \$ref/);
    expect(() => compileSchema({ $ref: '#/$defs/missing' })).toThrow(/does not resolve/);
    expect(() => compileSchema({ properties: { a: { $id: 'x' } } })).toThrow(/\$id/);
    expect(() => compileSchema({ pattern: '(' })).toThrow(/does not compile/);
    expect(() => compileSchema({ type: 'float' })).toThrow(/bad type/);
    expect(() => compileSchema({ required: 'a' })).toThrow(/required/);
    expect(() => compileSchema({ anyOf: [] })).toThrow(/non-empty/);
    expect(() => compileSchema(3)).toThrow(SchemaCompileError);
  });

  test('boolean schemas, integer, code-point lengths, JSON equality, if/then/else, not, oneOf', () => {
    expect(compileSchema(true).validate(42)).toEqual([]);
    expect(compileSchema(false).validate(42)).toHaveLength(1);
    const integer = compileSchema({ type: 'integer', minimum: 0 });
    expect(integer.isValid(2)).toBe(true);
    expect(integer.isValid(2.0)).toBe(true);
    expect(integer.isValid(2.5)).toBe(false);
    expect(integer.isValid(-1)).toBe(false);
    const len = compileSchema({ type: 'string', minLength: 2 });
    expect(len.isValid('😀😀')).toBe(true); // four UTF-16 units, two code points
    expect(len.isValid('😀')).toBe(false); // two UTF-16 units, one code point
    expect(len.isValid('')).toBe(false);
    expect(() => compileSchema({ maxLength: 2 })).toThrow(/maxLength/); // schema 0.1 no longer uses it
    const uniq = compileSchema({ uniqueItems: true });
    expect(uniq.isValid([{ a: 1, b: 2 }, { b: 2, a: 1 }])).toBe(false);
    expect(uniq.isValid([1, '1'])).toBe(true);
    expect(compileSchema({ const: { a: [1, 2] } }).isValid({ a: [1, 2] })).toBe(true);
    const cond = compileSchema({ if: { properties: { k: { const: 'd' } } }, then: { required: ['n'] }, else: { not: { required: ['n'] } } });
    expect(cond.isValid({ k: 'd', n: 1 })).toBe(true);
    expect(cond.isValid({ k: 'd' })).toBe(false);
    expect(cond.isValid({ k: 's', n: 1 })).toBe(false);
    expect(cond.isValid({ k: 's' })).toBe(true);
    const one = compileSchema({ oneOf: [{ type: 'number' }, { type: 'integer' }] });
    expect(one.isValid(1.5)).toBe(true);
    expect(one.validate(1)[0]!.message).toMatch(/more than one/);
    expect(compileSchema({ pattern: '^(?!.*(.).*\\1)[gimsu]*$' }).isValid('gg')).toBe(false);
    expect(compileSchema({ propertyNames: { pattern: '^[a-z]+$' } }).validate({ ok: 1, Bad: 2 })).toEqual([
      expect.objectContaining({ path: '/Bad', keyword: 'propertyNames' }),
    ]);
  });

  test('errors carry RFC 6901 pointers', () => {
    const s = compileSchema({ properties: { 'a/b': { properties: { 'c~d': { type: 'string' } } } } });
    expect(s.validate({ 'a/b': { 'c~d': 1 } })[0]!.path).toBe('/a~1b/c~0d');
  });
});

// ---------------------------------------------------------------------------------------------------- broken documents

type Mutate = (d: Record<string, any>) => void;

/** [name, mutation, a pointer our interpreter must report (exact or as a prefix of an error path)]. */
const BROKEN: [string, Mutate, string][] = [
  ['wrong format', (d) => (d.format = 'mors.lore'), '/format'],
  ['wrong version', (d) => (d.version = '0.2'), '/version'],
  ['missing id', (d) => delete d.id, ''],
  ['empty name', (d) => (d.name = ''), '/name'],
  ['no blocks', (d) => (d.blocks = []), '/blocks'],
  ['blocks missing', (d) => delete d.blocks, ''],
  ['authors not strings', (d) => (d.authors = [1]), '/authors/0'],
  ['unknown requires member', (d) => (d.requires.speed = 'fast'), '/requires/speed'],
  ['unknown profile', (d) => (d.requires.profiles = ['core', 'magic']), '/requires/profiles/1'],
  ['duplicate profile', (d) => (d.requires.profiles = ['core', 'core']), '/requires/profiles'],
  ['state level S3', (d) => (d.requires.state = 'S3'), '/requires/state'],
  ['group without label', (d) => delete d.groups[0].label, '/groups/0'],
  ['group id with a capital', (d) => (d.groups[1].id = 'Company'), '/groups/1/id'],
  ['group id too long', (d) => (d.groups[1].id = `a${'b'.repeat(64)}`), '/groups/1/id'],
  ['option of unknown type', (d) => (d.options[0].type = 'slider'), '/options/0'],
  ['choice option without choices', (d) => delete d.options[0].choices, '/options/0'],
  ['choice option with no choices', (d) => (d.options[0].choices = []), '/options/0/choices'],
  ['choice without a label', (d) => delete d.options[0].choices[0].label, '/options/0/choices/0'],
  ['choice value not an id', (d) => (d.options[0].choices[0].value = 'Second Present'), '/options/0/choices/0/value'],
  ['choice min negative', (d) => (d.options[1].min = -1), '/options/1/min'],
  ['choice max zero', (d) => (d.options[1].max = 0), '/options/1/max'],
  ['choice max not an integer', (d) => (d.options[1].max = 1.5), '/options/1/max'],
  ['choice default list with duplicates', (d) => (d.options[1].default = ['cook', 'cook']), '/options/1/default'],
  ['choice default a number', (d) => (d.options[1].default = 3), '/options/1/default'],
  ['choice display unknown', (d) => (d.options[1].display = 'wheel'), '/options/1/display'],
  ['toggle default a string', (d) => (d.options[2].default = 'true'), '/options/2'],
  ['toggle with choices', (d) => (d.options[2].choices = []), '/options/2'],
  ['option with an empty when', (d) => (d.options[3].when = ''), '/options/3'],
  ['text max_length zero', (d) => (d.options[4].max_length = 0), '/options/4'],
  ['number step zero', (d) => (d.options[5].step = 0), '/options/5'],
  ['number default a string', (d) => (d.options[5].default = '250'), '/options/5'],
  ['variable of unknown scope', (d) => (d.variables[0].scope = 'world'), '/variables/0/scope'],
  ['variable of unknown type', (d) => (d.variables[0].type = 'string'), '/variables/0/type'],
  ['variable without a name', (d) => delete d.variables[0].name, '/variables/0'],
  ['block without content or source', (d) => delete d.blocks[1].content, '/blocks/1'],
  ['block without id', (d) => delete d.blocks[0].id, '/blocks/0'],
  ['block of unknown role', (d) => (d.blocks[2].role = 'narrator'), '/blocks/2/role'],
  ['history block with content', (d) => (d.blocks[14].content = '{{ source }}'), '/blocks/14'],
  ['history block with a separator', (d) => (d.blocks[14].source.separator = '---'), '/blocks/14/source'],
  ['unknown source', (d) => (d.blocks[6].source = { from: 'card.creator_notes' }), '/blocks/6/source'],
  ['lore named without outlet', (d) => (d.blocks[5].source = { from: 'lore', anchor: 'named' }), '/blocks/5/source'],
  ['lore outlet on a fixed anchor', (d) => (d.blocks[5].source.outlet = 'x'), '/blocks/5/source'],
  ['lore without anchor', (d) => delete d.blocks[5].source.anchor, '/blocks/5/source'],
  ['channel without name', (d) => delete d.blocks[12].source.name, '/blocks/12/source'],
  ['depth placement without depth', (d) => delete d.blocks[15].placement.depth, '/blocks/15/placement'],
  ['sequence placement with depth', (d) => (d.blocks[15].placement = { position: 'sequence', depth: 0 }), '/blocks/15/placement'],
  ['negative depth', (d) => (d.blocks[15].placement.depth = -1), '/blocks/15/placement'],
  ['placement switch with no cases', (d) => (d.blocks[17].placement.cases = {}), '/blocks/17/placement'],
  ['placement switch case key not an id', (d) => (d.blocks[17].placement.cases['Last User'] = { position: 'sequence' }), '/blocks/17/placement'],
  ['empty on', (d) => (d.blocks[20].on = []), '/blocks/20/on'],
  ['on with an unknown type', (d) => (d.blocks[20].on = ['retry']), '/blocks/20/on/0'],
  ['on with a duplicate', (d) => (d.blocks[22].on = ['normal', 'normal']), '/blocks/22/on'],
  ['toggle without default', (d) => (d.blocks[17].toggle = { label: 'x' }), '/blocks/17/toggle'],
  ['evaluate at an unknown phase', (d) => (d.blocks[0].evaluate = 'first'), '/blocks/0/evaluate'],
  ['override of an unknown field', (d) => (d.blocks[1].override = 'card.creator_notes'), '/blocks/1/override'],
  ['unknown block member', (d) => (d.blocks[1].priority = 3), '/blocks/1/priority'],
  ['capture without ops', (d) => (d.captures[0].ops = []), '/captures/0/ops'],
  ['capture flag g', (d) => (d.captures[0].flags = 'g'), '/captures/0/flags'],
  ['capture op unknown', (d) => (d.captures[0].ops[0].op = 'increment'), '/captures/0/ops/0'],
  ['capture var outside chat', (d) => (d.captures[0].ops[0].var = 'turn.mood'), '/captures/0/ops/0'],
  ['capture set without value', (d) => delete d.captures[0].ops[0].value, '/captures/0/ops/0'],
  ['capture add with as', (d) => (d.captures[0].ops[0] = { op: 'add', var: 'chat.visits', value: '$1', as: 'number' }), '/captures/0/ops/0'],
  // N-9.4-4: `as` on `append` fails the schema; the file is then refused whole (§7.8, state.test.ts).
  ['capture append with as', (d) => (d.captures[0].ops[0] = { op: 'append', var: 'chat.mood', value: '$1', as: 'text' }), '/captures/0/ops/0'],
  ['capture unset with value', (d) => (d.captures[0].ops[0] = { op: 'unset', var: 'chat.mood', value: '' }), '/captures/0/ops/0'],
  ['capture merge with empty key', (d) => (d.captures[0].ops[0] = { op: 'merge', var: 'chat.mood', value: '{}', key: '' }), '/captures/0/ops/0'],
  ['transform flag y', (d) => (d.transforms[0].flags = 'gy'), '/transforms/0/flags'],
  ['transform without inputs', (d) => (d.transforms[0].inputs = []), '/transforms/0/inputs'],
  ['transform unknown effect', (d) => (d.transforms[0].effects = ['render']), '/transforms/0/effects/0'],
  ['transform empty find', (d) => (d.transforms[0].find = ''), '/transforms/0/find'],
  ['transform depth negative', (d) => (d.transforms[1].depth = { min: -1 }), '/transforms/1/depth/min'],
  ['transform depth unknown member', (d) => (d.transforms[1].depth = { from: 1 }), '/transforms/1/depth/from'],
  ['sampling unknown sampler', (d) => (d.sampling.mirostat = 2), '/sampling/mirostat'],
  ['sampling effort unknown', (d) => (d.sampling.reasoning_effort = 'maximal'), '/sampling/reasoning_effort'],
  // Revision 4 (E1–E3): `sampling.bias` entries are {text, value} with a non-empty text and −100 ≤ value ≤ 100;
  // `delivery` has two boolean members and nothing else.
  ['sampling bias value above 100', (d) => (d.sampling.bias = [{ text: ' tavern', value: 101 }]), '/sampling/bias/0/value'],
  ['sampling bias value below -100', (d) => (d.sampling.bias = [{ text: ' tavern', value: -100.5 }]), '/sampling/bias/0/value'],
  ['sampling bias empty text', (d) => (d.sampling.bias = [{ text: '', value: 5 }]), '/sampling/bias/0/text'],
  ['sampling bias without value', (d) => (d.sampling.bias = [{ text: 'x' }]), '/sampling/bias/0'],
  ['sampling bias as token ids', (d) => (d.sampling.bias = [123, 456]), '/sampling/bias/0'],
  ['sampling bias unknown member', (d) => (d.sampling.bias = [{ text: 'x', value: 1, token: 3 }]), '/sampling/bias/0/token'],
  ['delivery unknown member', (d) => (d.delivery = { merge_system_messages: true, squash: true }), '/delivery/squash'],
  ['delivery hint not a boolean', (d) => (d.delivery = { names_field: 'yes' }), '/delivery/names_field'],
  ['budget reply tokens zero', (d) => (d.budget.reply_tokens = 0), '/budget/reply_tokens'],
  ['budget trim order unknown', (d) => (d.budget.trim_order = ['lore']), '/budget/trim_order/0'],
  ['native key without a version', (d) => (d.native.sillytavern = {}), '/native/sillytavern'],
  ['extensions key without a vendor', (d) => (d.extensions.note = 1), '/extensions/note'],
];

describe('broken documents fail in both validators', () => {
  test('the table has at least 40 rows', () => {
    expect(BROKEN.length).toBeGreaterThanOrEqual(40);
  });

  for (const [name, mutate, path] of BROKEN) {
    test(name, () => {
      const d = lantern();
      mutate(d);
      const errors = ours.validate(d);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.path === path || e.path.startsWith(`${path}/`))).toBe(true);
      expect(ours.isValid(d)).toBe(false);
      expect(ajvValid(d)).toBe(false);
    });
  }
});

describe('presets of the vendored conformance tests', () => {
  test('every preset gets the same verdict from both validators', () => {
    const files = existsSync(CASE_PRESETS) ? readdirSync(CASE_PRESETS).filter((f) => f.endsWith('.json')) : [];
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const f of files) {
      const doc = JSON.parse(readFileSync(join(CASE_PRESETS, f), 'utf8')) as unknown;
      expect({ f, ours: ours.isValid(doc) }).toEqual({ f, ours: ajvValid(doc) });
    }
  });
});

// ---------------------------------------------------------------------------------------------------- mutations

/** A small seeded PRNG (mulberry32) so the mutation corpus is the same on every run. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every string an enum or const of the schema allows: mutations land on discriminators often. */
function schemaStrings(s: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(s)) s.forEach((x) => schemaStrings(x, out));
  else if (typeof s === 'object' && s !== null)
    for (const [k, v] of Object.entries(s)) {
      if (k === 'enum' && Array.isArray(v)) v.forEach((x) => typeof x === 'string' && out.add(x));
      else if (k === 'const' && typeof v === 'string') out.add(v);
      else schemaStrings(v, out);
    }
  return out;
}

type Ref = { parent: any; key: string | number };

function nodes(v: unknown, parent: any = null, key: string | number = '', out: Ref[] = []): Ref[] {
  if (parent !== null) out.push({ parent, key });
  if (Array.isArray(v)) v.forEach((x, i) => nodes(x, v, i, out));
  else if (typeof v === 'object' && v !== null) for (const [k, x] of Object.entries(v)) nodes(x, v, k, out);
  return out;
}

describe('random mutations of Lantern', () => {
  test('the interpreter and ajv agree on 600 seeded mutations', () => {
    const rnd = prng(0x5eed);
    const pickOf = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const strings = [...schemaStrings(schemaJson()), '', 'x', 'a', 'Bad Id', 'chat.x', 'chat.mood.k', 'turn.x', '😀', 'ims', 'gg', 'gimsu', 'y', 'S2', '#/x', 'sillytavern@1', 'vendor.name'];
    const values: (() => unknown)[] = [
      () => null,
      () => true,
      () => false,
      () => 0,
      () => -1,
      () => 1,
      () => 1.5,
      () => 2,
      () => 1000,
      () => pickOf(strings),
      () => pickOf(strings),
      () => pickOf(strings),
      () => [],
      () => [pickOf(strings)],
      () => ['a', 'a'],
      () => ({}),
      () => ({ [pickOf(strings)]: pickOf(strings) }),
      () => ({ position: 'depth', depth: 1 }),
      () => ({ from: pickOf(strings) }),
    ];
    const memberNames = ['x', 'extra', 'default', 'content', 'source', 'depth', 'outlet', 'id', 'when', 'min', 'max', 'as', 'key', 'value', 'separator', 'names', 'toggle'];
    let valid = 0;
    let invalid = 0;
    const disagreements: string[] = [];
    for (let n = 0; n < 600; n++) {
      const doc = lantern();
      const steps = rnd() < 0.6 ? 1 : 2 + Math.floor(rnd() * 2);
      const log: string[] = [];
      for (let s = 0; s < steps; s++) {
        const all = nodes(doc);
        const at = pickOf(all);
        const op = Math.floor(rnd() * 6);
        const target = at.parent[at.key];
        if (op === 0) {
          if (Array.isArray(at.parent)) at.parent.splice(at.key as number, 1);
          else delete at.parent[at.key];
          log.push(`delete ${String(at.key)}`);
        } else if (op === 1 || op === 2) {
          at.parent[at.key] = values[Math.floor(rnd() * values.length)]!();
          log.push(`set ${String(at.key)}=${JSON.stringify(at.parent[at.key])}`);
        } else if (op === 3 && typeof target === 'object' && target !== null && !Array.isArray(target)) {
          const name = pickOf(memberNames);
          target[name] = values[Math.floor(rnd() * values.length)]!();
          log.push(`add ${name}=${JSON.stringify(target[name])}`);
        } else if (op === 4 && Array.isArray(target) && target.length > 0) {
          target.push(JSON.parse(JSON.stringify(pickOf(target))));
          log.push(`dup item of ${String(at.key)}`);
        } else {
          // Graft another node's value here (moves real shapes into the wrong places).
          const from = pickOf(all);
          at.parent[at.key] = JSON.parse(JSON.stringify(from.parent[from.key] ?? null));
          log.push(`graft into ${String(at.key)}`);
        }
      }
      const a = ours.isValid(doc);
      const full = ours.validate(doc).length === 0;
      const b = ajvValid(doc);
      if (a !== b || full !== a) disagreements.push(`#${n} [${log.join('; ')}] ours=${a}/${full} ajv=${b}`);
      if (b) valid++;
      else invalid++;
    }
    expect(disagreements).toEqual([]);
    // The corpus must exercise both verdicts.
    expect(valid).toBeGreaterThan(40);
    expect(invalid).toBeGreaterThan(300);
  });
});

// ---------------------------------------------------------------------------------------------------- rules left to the text

describe('rules schema 0.1 leaves to the text are load errors', () => {
  /** Lantern with one change: schema-valid in both validators, then `preset.invalid` at load. */
  const loadErrors = (mutate: Mutate): string[] => {
    const d = lantern();
    mutate(d);
    expect(ours.validate(d)).toEqual([]);
    expect(ajvValid(d)).toBe(true);
    return checkPreset(d)
      .diagnostics.filter((x) => x.level === 'error')
      .map((x) => `${x.code} ${x.path ?? ''} ${String(x.data?.check ?? '')}`);
  };

  test('a repeated capture flag (§9.4: a subset of "imsu"; schema 0.1 no longer checks repeats)', () => {
    expect(loadErrors((d) => (d.captures[0].flags = 'ii'))).toEqual(['preset.invalid /captures/0/pattern regex_pattern']);
  });

  test('a repeated transform flag (§10: each flag at most once)', () => {
    expect(loadErrors((d) => (d.transforms[0].flags = 'gg'))).toEqual(['preset.invalid /transforms/0/find regex_pattern']);
  });

  test('a capture pattern over 1,000 UTF-16 code units is not portable (§10.4 rule 1; captures must be portable)', () => {
    expect(loadErrors((d) => (d.captures[0].pattern = 'a'.repeat(1001)))).toEqual(['preset.invalid /captures/0/pattern capture_not_portable']);
    // 1,000 code points but 1,001 UTF-16 code units: the text counts units (the old schema counted code points).
    expect(loadErrors((d) => (d.captures[0].pattern = `${'a'.repeat(999)}\u{1F600}`))).toEqual(['preset.invalid /captures/0/pattern capture_not_portable']);
    expect(loadErrors((d) => (d.captures[0].pattern = 'a'.repeat(1000)))).toEqual([]);
    expect(loadErrors((d) => (d.captures[0].pattern = `${'a'.repeat(998)}\u{1F600}`))).toEqual([]);
  });
});
