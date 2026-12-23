// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// A JSON Schema 2020-12 interpreter for exactly the keywords the MORS Preset 0.1 and Lore 0.1 schemas use (spec §3:
// "the JSON Schema is normative for shape"; lead's note D-270; Preset rev 4 adds `maximum`, the Lore schema also uses
// `default`). The schema is schema-0.1.json, a byte copy of
// test/fixtures/mors/schemas/preset/0.1/schema.json (vendored from MORS; item N-schema-flags). ajv stays a test-only
// dependency; the tests run this interpreter and ajv over the same corpus and require the same verdict. Compiling a
// schema walks every subschema first and throws on any keyword outside SUPPORTED_KEYWORDS, so a future schema can
// never be checked by half.
//
// Semantics follow the 2020-12 core and validation vocabularies: boolean schemas; `$ref` to a local JSON pointer
// (`#/...`), evaluated next to its sibling keywords; `pattern` / `propertyNames` patterns as ECMAScript regular
// expressions with the `u` flag, unanchored; `minLength` in code points; `const`, `enum` and `uniqueItems` by JSON
// equality; `type: "integer"` for any number with a zero fractional part. `$schema`, `$id`, `title` and
// `description` and `default` are annotations (`default` never fills a value in). Errors carry an RFC 6901 pointer into the instance.
//
// Schema 0.1 leaves two rules to the text, and load checks them (check.ts): flags at most once each (§9.4, §10) and
// a capture pattern of at most 1,000 UTF-16 code units (§10.4 rule 1, captures must be portable). `maxLength` is
// therefore no longer a supported keyword.

import presetSchemaJson from './schema-0.1.json' with { type: 'json' };

/** Every keyword this interpreter understands. */
export const SUPPORTED_KEYWORDS: readonly string[] = [
  '$defs',
  '$id',
  '$ref',
  '$schema',
  'additionalProperties',
  'default',
  'anyOf',
  'const',
  'description',
  'else',
  'enum',
  'exclusiveMinimum',
  'if',
  'items',
  'maximum',
  'minItems',
  'minLength',
  'minProperties',
  'minimum',
  'not',
  'oneOf',
  'pattern',
  'properties',
  'propertyNames',
  'required',
  'then',
  'title',
  'type',
  'uniqueItems',
];

const KNOWN = new Set(SUPPORTED_KEYWORDS);
const TYPES = new Set(['null', 'boolean', 'object', 'array', 'number', 'integer', 'string']);

export type SchemaError = {
  /** RFC 6901 pointer into the instance ("" is the root). */
  path: string;
  /** The keyword that failed. */
  keyword: string;
  /** Pointer into the schema, `#/...`. */
  schemaPath: string;
  /** One plain sentence. */
  message: string;
};

/** A schema the interpreter can't handle: an unknown keyword, a non-local `$ref`, a malformed keyword value. */
export class SchemaCompileError extends Error {
  constructor(
    message: string,
    readonly schemaPath: string,
  ) {
    super(`${message} (at ${schemaPath})`);
    this.name = 'SchemaCompileError';
  }
}

type Schema = boolean | Record<string, unknown>;

export type CompiledSchema = {
  /** The instance's errors; [] when it validates. */
  validate(instance: unknown): SchemaError[];
  /** True when the instance validates (stops at the first error). */
  isValid(instance: unknown): boolean;
};

// ---------------------------------------------------------------------------------------------------- helpers

/** One RFC 6901 reference token: `~` → `~0`, `/` → `~1`. */
export function pointerToken(seg: string | number): string {
  return String(seg).replace(/~/g, '~0').replace(/\//g, '~1');
}

const child = (path: string, seg: string | number): string => `${path}/${pointerToken(seg)}`;

/** A plain JSON object (not null, not a list). */
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** JSON equality: numbers by value, objects regardless of key order. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => jsonEqual(x, b[i]));
  if (isObject(a)) {
    if (!isObject(b)) return false;
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    return ka.every((k) => Object.hasOwn(b, k) && jsonEqual(a[k], b[k]));
  }
  return false;
}

/** Length in code points, as JSON Schema counts string length. */
export function codePointLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) i++;
    }
    n++;
  }
  return n;
}

function typeMatches(t: string, v: unknown): boolean {
  switch (t) {
    case 'null':
      return v === null;
    case 'boolean':
      return typeof v === 'boolean';
    case 'object':
      return isObject(v);
    case 'array':
      return Array.isArray(v);
    case 'number':
      return typeof v === 'number' && Number.isFinite(v);
    case 'integer':
      return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v);
    case 'string':
      return typeof v === 'string';
    default:
      return false;
  }
}

const describe = (v: unknown): string =>
  v === null ? 'null' : Array.isArray(v) ? 'an array' : isObject(v) ? 'an object' : typeof v === 'string' ? 'a string' : typeof v === 'number' ? 'a number' : typeof v === 'boolean' ? 'a boolean' : typeof v;

const show = (v: unknown): string => {
  const s = JSON.stringify(v);
  return s === undefined ? String(v) : s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

// ---------------------------------------------------------------------------------------------------- compile

/**
 * Compiles a schema. Throws `SchemaCompileError` on any keyword outside SUPPORTED_KEYWORDS (anywhere in the
 * schema, reachable or not), on a `$ref` that is not a local pointer or doesn't resolve, and on keyword values of
 * the wrong shape.
 */
export function compileSchema(root: unknown): CompiledSchema {
  if (typeof root !== 'boolean' && !isObject(root)) throw new SchemaCompileError('a schema must be an object or a boolean', '#');
  const regexes = new Map<string, RegExp>();
  check(root as Schema, '#', true, regexes);

  const resolve = (ref: string, at: string): Schema => {
    if (!ref.startsWith('#')) throw new SchemaCompileError(`only local $ref is supported, got ${show(ref)}`, at);
    let node: unknown = root;
    const pointer = ref.slice(1);
    if (pointer !== '') {
      if (!pointer.startsWith('/')) throw new SchemaCompileError(`$ref ${show(ref)} is not a JSON pointer`, at);
      for (const raw of pointer.slice(1).split('/')) {
        const seg = decodeURIComponent(raw).replace(/~1/g, '/').replace(/~0/g, '~');
        if (!isObject(node) || !Object.hasOwn(node, seg)) throw new SchemaCompileError(`$ref ${show(ref)} does not resolve`, at);
        node = node[seg];
      }
    }
    if (typeof node !== 'boolean' && !isObject(node)) throw new SchemaCompileError(`$ref ${show(ref)} is not a schema`, at);
    return node as Schema;
  };
  // Resolve every $ref once, up front, so a bad one fails at compile time.
  const refs = new Map<string, Schema>();
  collectRefs(root as Schema, '#', (ref, at) => refs.set(ref, resolve(ref, at)));

  const ctx: Ctx = { refs, regexes, stopAtFirst: false };
  return {
    validate(instance) {
      const errors: SchemaError[] = [];
      run(root as Schema, '#', instance, '', { ...ctx, stopAtFirst: false }, errors);
      return errors;
    },
    isValid(instance) {
      const errors: SchemaError[] = [];
      run(root as Schema, '#', instance, '', { ...ctx, stopAtFirst: true }, errors);
      return errors.length === 0;
    },
  };
}

const SCHEMA_VALUED = ['additionalProperties', 'items', 'not', 'if', 'then', 'else', 'propertyNames'];
const SCHEMA_MAPS = ['properties', '$defs'];
const SCHEMA_LISTS = ['anyOf', 'oneOf'];

function check(s: Schema, at: string, isRoot: boolean, regexes: Map<string, RegExp>): void {
  if (typeof s === 'boolean') return;
  if (!isObject(s)) throw new SchemaCompileError('a schema must be an object or a boolean', at);
  for (const [k, v] of Object.entries(s)) {
    const here = child(at, k);
    if (!KNOWN.has(k)) throw new SchemaCompileError(`unsupported keyword ${show(k)}`, here);
    switch (k) {
      case '$schema':
      case 'title':
      case 'description':
        if (typeof v !== 'string') throw new SchemaCompileError(`${k} must be a string`, here);
        break;
      case '$id':
        if (!isRoot) throw new SchemaCompileError('$id is only supported on the root schema', here);
        if (typeof v !== 'string') throw new SchemaCompileError('$id must be a string', here);
        break;
      case '$ref':
        if (typeof v !== 'string') throw new SchemaCompileError('$ref must be a string', here);
        break;
      case 'default':
        break;
      case 'type': {
        const list = Array.isArray(v) ? v : [v];
        if (list.length === 0 || !list.every((t) => typeof t === 'string' && TYPES.has(t))) throw new SchemaCompileError(`bad type ${show(v)}`, here);
        break;
      }
      case 'enum':
        if (!Array.isArray(v)) throw new SchemaCompileError('enum must be an array', here);
        break;
      case 'const':
        break;
      case 'required':
        if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new SchemaCompileError('required must be an array of strings', here);
        break;
      case 'minLength':
      case 'minItems':
      case 'minProperties':
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) throw new SchemaCompileError(`${k} must be a non-negative integer`, here);
        break;
      case 'minimum':
      case 'maximum':
      case 'exclusiveMinimum':
        if (typeof v !== 'number' || !Number.isFinite(v)) throw new SchemaCompileError(`${k} must be a number`, here);
        break;
      case 'uniqueItems':
        if (typeof v !== 'boolean') throw new SchemaCompileError('uniqueItems must be a boolean', here);
        break;
      case 'pattern':
        if (typeof v !== 'string') throw new SchemaCompileError('pattern must be a string', here);
        try {
          regexes.set(v, new RegExp(v, 'u'));
        } catch (e) {
          throw new SchemaCompileError(`pattern does not compile: ${(e as Error).message}`, here);
        }
        break;
      default:
        if (SCHEMA_VALUED.includes(k)) check(v as Schema, here, false, regexes);
        else if (SCHEMA_MAPS.includes(k)) {
          if (!isObject(v)) throw new SchemaCompileError(`${k} must be an object`, here);
          for (const [name, sub] of Object.entries(v)) check(sub as Schema, child(here, name), false, regexes);
        } else if (SCHEMA_LISTS.includes(k)) {
          if (!Array.isArray(v) || v.length === 0) throw new SchemaCompileError(`${k} must be a non-empty array`, here);
          v.forEach((sub, i) => check(sub as Schema, child(here, i), false, regexes));
        }
    }
  }
}

function collectRefs(s: Schema, at: string, visit: (ref: string, at: string) => void): void {
  if (typeof s === 'boolean') return;
  for (const [k, v] of Object.entries(s)) {
    const here = child(at, k);
    if (k === '$ref') visit(v as string, here);
    else if (SCHEMA_VALUED.includes(k)) collectRefs(v as Schema, here, visit);
    else if (SCHEMA_MAPS.includes(k)) for (const [name, sub] of Object.entries(v as Record<string, Schema>)) collectRefs(sub, child(here, name), visit);
    else if (SCHEMA_LISTS.includes(k)) (v as Schema[]).forEach((sub, i) => collectRefs(sub, child(here, i), visit));
  }
}

// ---------------------------------------------------------------------------------------------------- validate

type Ctx = { refs: Map<string, Schema>; regexes: Map<string, RegExp>; stopAtFirst: boolean };

/** Validates `v` against `s`, appending errors. Returns true when no error was added. */
function run(s: Schema, at: string, v: unknown, path: string, ctx: Ctx, out: SchemaError[]): boolean {
  if (s === true) return true;
  if (s === false) {
    out.push({ path, keyword: 'false', schemaPath: at, message: 'no value is allowed here' });
    return false;
  }
  const start = out.length;
  const fail = (keyword: string, message: string, p = path): void => {
    out.push({ path: p, keyword, schemaPath: child(at, keyword), message });
  };
  const done = (): boolean => ctx.stopAtFirst && out.length > start;

  if (s.$ref !== undefined) {
    const target = ctx.refs.get(s.$ref as string);
    if (target === undefined) throw new SchemaCompileError(`$ref ${show(s.$ref)} was not resolved`, at);
    run(target, s.$ref as string, v, path, ctx, out);
    if (done()) return false;
  }

  if (s.type !== undefined) {
    const types = (Array.isArray(s.type) ? s.type : [s.type]) as string[];
    if (!types.some((t) => typeMatches(t, v))) {
      fail('type', `must be ${types.map((t) => (t === 'integer' ? 'an integer' : t === 'object' ? 'an object' : t === 'array' ? 'an array' : t === 'null' ? 'null' : `a ${t}`)).join(' or ')}, got ${describe(v)}`);
      if (done()) return false;
    }
  }
  if (Object.hasOwn(s, 'const') && !jsonEqual(v, s.const)) {
    fail('const', `must be ${show(s.const)}`);
    if (done()) return false;
  }
  if (s.enum !== undefined && !(s.enum as unknown[]).some((e) => jsonEqual(v, e))) {
    fail('enum', `must be one of ${(s.enum as unknown[]).map(show).join(', ')}`);
    if (done()) return false;
  }

  if (typeof v === 'string') {
    if (s.minLength !== undefined && codePointLength(v) < (s.minLength as number)) {
      fail('minLength', (s.minLength as number) === 1 ? 'must not be empty' : `must be at least ${s.minLength} characters long`);
      if (done()) return false;
    }
    if (s.pattern !== undefined && !(ctx.regexes.get(s.pattern as string) as RegExp).test(v)) {
      fail('pattern', `must match ${s.pattern as string}`);
      if (done()) return false;
    }
  }

  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < (s.minimum as number)) {
      fail('minimum', `must be at least ${s.minimum}`);
      if (done()) return false;
    }
    if (s.maximum !== undefined && v > (s.maximum as number)) {
      fail('maximum', `must be at most ${s.maximum}`);
      if (done()) return false;
    }
    if (s.exclusiveMinimum !== undefined && v <= (s.exclusiveMinimum as number)) {
      fail('exclusiveMinimum', `must be greater than ${s.exclusiveMinimum}`);
      if (done()) return false;
    }
  }

  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < (s.minItems as number)) {
      fail('minItems', (s.minItems as number) === 1 ? 'must not be empty' : `must have at least ${s.minItems} items`);
      if (done()) return false;
    }
    if (s.uniqueItems === true) {
      outer: for (let i = 1; i < v.length; i++)
        for (let j = 0; j < i; j++)
          if (jsonEqual(v[i], v[j])) {
            fail('uniqueItems', `items ${j} and ${i} are equal; items must be unique`);
            break outer;
          }
      if (done()) return false;
    }
    if (s.items !== undefined) {
      for (let i = 0; i < v.length; i++) {
        run(s.items as Schema, child(at, 'items'), v[i], child(path, i), ctx, out);
        if (done()) return false;
      }
    }
  }

  if (isObject(v)) {
    if (s.required !== undefined) {
      for (const name of s.required as string[]) {
        if (!Object.hasOwn(v, name)) {
          fail('required', `${show(name)} is required`);
          if (done()) return false;
        }
      }
    }
    if (s.minProperties !== undefined && Object.keys(v).length < (s.minProperties as number)) {
      fail('minProperties', (s.minProperties as number) === 1 ? 'must not be empty' : `must have at least ${s.minProperties} members`);
      if (done()) return false;
    }
    const props = (s.properties ?? {}) as Record<string, Schema>;
    for (const [name, value] of Object.entries(v)) {
      if (s.propertyNames !== undefined) {
        const sub: SchemaError[] = [];
        run(s.propertyNames as Schema, child(at, 'propertyNames'), name, child(path, name), ctx, sub);
        if (sub.length > 0) {
          out.push({ path: child(path, name), keyword: 'propertyNames', schemaPath: child(at, 'propertyNames'), message: `member name ${show(name)} is not allowed (${sub[0]!.message})` });
          if (done()) return false;
        }
      }
      if (Object.hasOwn(props, name)) {
        run(props[name]!, child(child(at, 'properties'), name), value, child(path, name), ctx, out);
        if (done()) return false;
      } else if (s.additionalProperties !== undefined) {
        if (s.additionalProperties === false) {
          out.push({ path: child(path, name), keyword: 'additionalProperties', schemaPath: child(at, 'additionalProperties'), message: `unknown member ${show(name)}` });
        } else {
          run(s.additionalProperties as Schema, child(at, 'additionalProperties'), value, child(path, name), ctx, out);
        }
        if (done()) return false;
      }
    }
  }

  if (s.anyOf !== undefined) {
    const branches = s.anyOf as Schema[];
    const tries = branches.map((b, i) => {
      const e: SchemaError[] = [];
      run(b, child(child(at, 'anyOf'), i), v, path, ctx, e);
      return e;
    });
    if (!tries.some((e) => e.length === 0)) {
      fail('anyOf', describeAlternatives(branches, 'must match at least one of'));
      if (!ctx.stopAtFirst) out.push(...bestBranch(tries, path));
      if (done()) return false;
    }
  }

  if (s.oneOf !== undefined) {
    const branches = s.oneOf as Schema[];
    const tries = branches.map((b, i) => {
      const e: SchemaError[] = [];
      run(b, child(child(at, 'oneOf'), i), v, path, { ...ctx, stopAtFirst: false }, e);
      return e;
    });
    const passing = tries.flatMap((e, i) => (e.length === 0 ? [i] : []));
    if (passing.length === 0) {
      fail('oneOf', describeAlternatives(branches, 'must match one of'));
      if (!ctx.stopAtFirst) out.push(...bestBranch(tries, path));
      if (done()) return false;
    } else if (passing.length > 1) {
      fail('oneOf', `matches more than one of the allowed shapes (${passing.join(', ')}); it must match exactly one`);
      if (done()) return false;
    }
  }

  if (s.not !== undefined) {
    const e: SchemaError[] = [];
    run(s.not as Schema, child(at, 'not'), v, path, { ...ctx, stopAtFirst: true }, e);
    if (e.length === 0) {
      fail('not', describeNot(s.not as Schema));
      if (done()) return false;
    }
  }

  if (s.if !== undefined) {
    const e: SchemaError[] = [];
    run(s.if as Schema, child(at, 'if'), v, path, { ...ctx, stopAtFirst: true }, e);
    const branch = e.length === 0 ? 'then' : 'else';
    if (s[branch] !== undefined) {
      run(s[branch] as Schema, child(at, branch), v, path, ctx, out);
      if (done()) return false;
    }
  }

  return out.length === start;
}

/** Errors of the failing branch that got furthest: the one whose errors don't include a discriminating const/enum. */
function bestBranch(tries: SchemaError[][], path: string): SchemaError[] {
  let best: SchemaError[] | undefined;
  let bestScore = Infinity;
  for (const e of tries) {
    // A branch that failed on a const/enum of a direct member (a discriminator such as `type` or `from`) or on the
    // value's own type is a poor guess; prefer branches that failed deeper.
    const shallow = e.filter((x) => x.path === path && x.keyword === 'type').length;
    const discriminator = e.filter((x) => (x.keyword === 'const' || x.keyword === 'enum') && x.path.startsWith(path) && x.path.slice(path.length).split('/').length === 2).length;
    const score = shallow * 1000 + discriminator * 100 + e.length;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best ?? [];
}

function describeAlternatives(branches: Schema[], lead: string): string {
  const names = branches.map((b) => (isObject(b) && typeof b.$ref === 'string' ? (b.$ref as string).replace(/^#\/\$defs\//, '') : isObject(b) && Array.isArray(b.required) ? `a shape with ${(b.required as string[]).join(', ')}` : 'a subschema'));
  return `${lead} the allowed shapes: ${names.join(', ')}`;
}

function describeNot(s: Schema): string {
  if (isObject(s) && Array.isArray(s.required) && Object.keys(s).length === 1) return `must not have ${(s.required as string[]).map(show).join(', ')} here`;
  return 'must not match the excluded shape';
}

// ---------------------------------------------------------------------------------------------------- the preset schema

let presetCompiled: CompiledSchema | undefined;

/** The MORS Preset 0.1 schema (a byte copy of the vendored upstream file, checked by test/mors-preset/vendor.test.ts). */
export const PRESET_SCHEMA: unknown = presetSchemaJson;

/** The compiled preset schema, compiled once. */
export function presetSchema(): CompiledSchema {
  presetCompiled ??= compileSchema(PRESET_SCHEMA);
  return presetCompiled;
}
