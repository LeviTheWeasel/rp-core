// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Loading a MORS Preset v0 file: JSON text → schema check (§3; D-270) → static checks that need no template
// parsing (§3, §4, §5, §6.3, §9.2, §9.4, §11) → a LoadedPreset with diagnostics (§14; lead's note D-269, D-271).
// Checks that need MORS Logic (template parse errors, roots, functions, writes, `when` purity, option `when`
// reading only `opt` and acyclic, `choice_label` / `choice_text` ids) and the regex checks (capture portability,
// transform profile) live in check.ts; they run last as LoadHooks (`checkTemplates`, `checkPatterns`, overridable)
// and may mark items invalid. checkTemplates also leaves every compiled unit in `LoadedPreset.compiled`.
//
// Static checks the schema can't express are reported as `preset.invalid` with `data.check` naming the check
// (D-271): duplicate_id, duplicate_variable, duplicate_group, unknown_group, group_cycle, duplicate_choice,
// choice_range, option_range, option_default, placement_switch, history_blocks, capture_var. Lints use their §14
// codes: `logic.type` (a variable default that doesn't match its declared type, §9.2; a capture `var` with key
// segments into a variable not declared as a map), `block.depth_without_history` (§5.4, static form),
// `lore.unbound_anchor` (§6.3: no before_character / after_character placed), `foreign_template` (§11.1).
//
// An engine may still run a preset with errors (§7.8). Items the loader can't run are listed in
// `LoadedPreset.invalid`: the later of two items sharing an id; extra history blocks; options without any valid
// value; captures writing undeclared chat variables. Other static errors leave the item running: a placement switch
// whose option is not a single choice falls back to the switch's `default` (else sequence), a refused option
// default falls back to the implicit default, a dangling group reference has no effect (groups carry no semantics).

import { checkPatterns as checkPatternsImpl, checkTemplates as checkTemplatesImpl, type CompiledPreset } from './check.ts';
import { Diagnostics, type MorsDiagnostic, type MorsPos } from './diagnostics.ts';
import { lineStarts, posAt as logicPosAt } from './logic/eval.ts';
import { checkOptionValue, choiceBounds, effectiveDefault, implicitDefault, optionDecls } from './options.ts';
import { presetSchema, type SchemaError } from './schema.ts';
import type { Block, OptionDecl, Placement, PlacementSwitch, Preset, Variable, VariableScope, VariableType } from './types.ts';

// ---------------------------------------------------------------------------------------------------- types

export type LoadedPreset = {
  preset: Preset;
  /** Options as the resolver sees them: explicit options, then block toggles (§4.4); later duplicates left out. */
  options: OptionDecl[];
  optionById: ReadonlyMap<string, OptionDecl>;
  /** Declared variables per scope; the first declaration of a name wins. */
  variables: Readonly<Record<VariableScope, ReadonlyMap<string, Variable>>>;
  /** Index into `preset.blocks` of the history block (the first one, if a broken file has several). */
  historyBlock: number | undefined;
  /**
   * Items that must not run. Blocks, captures and transforms by index into their arrays (ids may be duplicated in
   * a broken file); options by id (`options` has unique ids). Hooks add to these sets.
   */
  invalid: { blocks: Set<number>; captures: Set<number>; transforms: Set<number>; options: Set<string> };
  /** Every load diagnostic, in the order found (schema, static checks, then hooks). */
  diagnostics: MorsDiagnostic[];
  /** True when any diagnostic is an error: a validator rejects the preset (§7.8). */
  hasErrors: boolean;
  /** Every template, condition and transform tag compiled by checkTemplates (absent when a custom hook replaced it). */
  compiled?: CompiledPreset;
};

/**
 * Checks that need more than this file: Logic-based template checks (§7.8) and regex checks (§10.4). Each runs on
 * a schema-valid preset after the static checks, reports through `diags` and may add to `loaded.invalid`.
 */
export type LoadHooks = {
  checkTemplates?: (loaded: LoadedPreset, diags: Diagnostics) => void;
  checkPatterns?: (loaded: LoadedPreset, diags: Diagnostics) => void;
};

export type PresetLoad =
  /** The text is not JSON. */
  | { status: 'not_json'; message: string; diagnostics: MorsDiagnostic[] }
  /** JSON, but not a `mors.preset` document (not an object, or `format` is not "mors.preset"). */
  | { status: 'not_preset'; message: string; diagnostics: MorsDiagnostic[] }
  /** A `mors.preset` document that fails the schema; static checks did not run. */
  | { status: 'invalid_shape'; diagnostics: MorsDiagnostic[] }
  /** Schema-valid; `loaded.hasErrors` tells whether static checks or hooks found errors. */
  | { status: 'loaded'; loaded: LoadedPreset; diagnostics: MorsDiagnostic[] };

// ---------------------------------------------------------------------------------------------------- hooks

/**
 * Template checks of §4.3 and §7.8 (parse errors, unknown roots and functions, writes to read-only roots or
 * undeclared chat variables, `choice_label` / `choice_text` ids, random calls, `pick` or `turn` reads in `when`
 * conditions and transform tags, option `when` reading only `opt` and without cycles), with MORS Logic (check.ts).
 */
export function checkTemplates(loaded: LoadedPreset, diags: Diagnostics): void {
  checkTemplatesImpl(loaded, diags);
}

/** Regex checks of §9.4 and §10.4 (capture portability, transform profile), with regex/portable.ts (check.ts). */
export function checkPatterns(loaded: LoadedPreset, diags: Diagnostics): void {
  checkPatternsImpl(loaded, diags);
}

// ---------------------------------------------------------------------------------------------------- entry points

/** Parses JSON text and loads it. */
export function loadPresetText(text: string, hooks: LoadHooks = {}): PresetLoad {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    const message = `The file is not valid JSON: ${(e as Error).message}`;
    return { status: 'not_json', message, diagnostics: [diag('preset.invalid', message, { path: '', data: { check: 'json' } })] };
  }
  return loadPresetValue(doc, hooks);
}

/** Loads a parsed document. */
export function loadPresetValue(doc: unknown, hooks: LoadHooks = {}): PresetLoad {
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc) || (doc as Record<string, unknown>).format !== 'mors.preset') {
    const message = 'The document is not a MORS preset: it needs to be a JSON object with "format": "mors.preset".';
    return { status: 'not_preset', message, diagnostics: [diag('preset.invalid', message, { path: '/format', data: { check: 'format' } })] };
  }
  const schemaErrors = presetSchema().validate(doc);
  if (schemaErrors.length > 0) {
    return { status: 'invalid_shape', diagnostics: schemaErrors.map((e) => schemaDiag(doc as Record<string, unknown>, e)) };
  }
  const preset = doc as Preset;
  const diags = new Diagnostics();
  const loaded = staticChecks(preset, diags);
  (hooks.checkTemplates ?? checkTemplates)(loaded, diags);
  (hooks.checkPatterns ?? checkPatterns)(loaded, diags);
  loaded.hasErrors = diags.hasErrors;
  return { status: 'loaded', loaded, diagnostics: loaded.diagnostics };
}

// ---------------------------------------------------------------------------------------------------- helpers

function diag(code: string, message: string, extra: Partial<MorsDiagnostic> = {}): MorsDiagnostic {
  return new Diagnostics().add({ code, message, ...extra });
}

const ITEM_ARRAYS = ['options', 'blocks', 'captures', 'transforms', 'groups'] as const;

function schemaDiag(doc: Record<string, unknown>, e: SchemaError): MorsDiagnostic {
  const d: Omit<MorsDiagnostic, 'level'> = {
    code: 'preset.invalid',
    message: `${e.path === '' ? 'The document' : e.path} ${e.message}.`,
    path: e.path,
    data: { check: 'schema', keyword: e.keyword, schemaPath: e.schemaPath },
  };
  const m = /^\/([a-z]+)\/(\d+)(?:\/|$)/.exec(e.path);
  if (m && (ITEM_ARRAYS as readonly string[]).includes(m[1]!)) {
    const arr = doc[m[1]!];
    const item = Array.isArray(arr) ? arr[Number(m[2])] : undefined;
    if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string') d.id = (item as Record<string, unknown>).id as string;
  }
  return diag(d.code, d.message, d);
}

/**
 * 1-based line and column (UTF-16 units) and the 0-based UTF-16 offset of `offset` in `text`. Lines end at "\n",
 * "\r\n" or "\r", as MORS Logic counts them, so every position the loader reports agrees with Logic's.
 */
export function posAt(text: string, offset: number): MorsPos {
  return logicPosAt(lineStarts(text), Math.min(Math.max(offset, 0), text.length));
}

const typeOk = (t: VariableType | undefined, v: unknown): boolean => {
  if (v === null || v === undefined || t === undefined || t === 'any') return true;
  switch (t) {
    case 'text':
      return typeof v === 'string';
    case 'number':
      return typeof v === 'number';
    case 'bool':
      return typeof v === 'boolean';
    case 'list':
      return Array.isArray(v);
    case 'map':
      return typeof v === 'object' && !Array.isArray(v);
  }
};

const isSwitch = (p: Placement | PlacementSwitch | undefined): p is PlacementSwitch => p !== undefined && 'by' in p;

function placements(b: Block): Placement[] {
  const p = b.placement;
  if (p === undefined) return [{ position: 'sequence' }];
  if (!isSwitch(p)) return [p];
  return [...Object.values(p.cases), p.default ?? { position: 'sequence' }];
}

// ---------------------------------------------------------------------------------------------------- static checks

function staticChecks(preset: Preset, diags: Diagnostics): LoadedPreset {
  const invalid = { blocks: new Set<number>(), captures: new Set<number>(), transforms: new Set<number>(), options: new Set<string>() };
  const err = (check: string, message: string, path: string, id?: string, data: Record<string, unknown> = {}): void => {
    diags.add({ code: 'preset.invalid', message, path, ...(id !== undefined ? { id } : {}), data: { check, ...data } });
  };

  // §3: one id namespace for options, blocks (and so block toggles), captures and transforms. The first item with
  // an id keeps it; later ones are invalid.
  const firstId = new Map<string, string>();
  const skipDecls = new Set<string>();
  const kinds = [
    ['options', preset.options ?? []],
    ['blocks', preset.blocks],
    ['captures', preset.captures ?? []],
    ['transforms', preset.transforms ?? []],
  ] as const;
  for (const [kind, items] of kinds) {
    (items as readonly { id: string }[]).forEach((item, i) => {
      const path = `/${kind}/${i}`;
      const first = firstId.get(item.id);
      if (first === undefined) {
        firstId.set(item.id, path);
        return;
      }
      err('duplicate_id', `The id "${item.id}" is already used at ${first}; options, blocks, captures and transforms share one namespace.`, `${path}/id`, item.id, { first });
      if (kind === 'options' || kind === 'blocks') skipDecls.add(path);
      if (kind === 'blocks') invalid.blocks.add(i);
      if (kind === 'captures') invalid.captures.add(i);
      if (kind === 'transforms') invalid.transforms.add(i);
    });
  }

  // §3, §9.2: variable names unique per scope; defaults of the declared type.
  const variables: Record<VariableScope, Map<string, Variable>> = { turn: new Map(), chat: new Map(), global: new Map() };
  (preset.variables ?? []).forEach((v, i) => {
    const scope = variables[v.scope];
    if (scope.has(v.name)) {
      err('duplicate_variable', `The ${v.scope} variable "${v.name}" is declared twice.`, `/variables/${i}/name`, v.name);
      return;
    }
    scope.set(v.name, v);
    if (!typeOk(v.type, v.default)) {
      diags.add({
        code: 'logic.type',
        message: `The default of ${v.scope} variable "${v.name}" is not a ${v.type}.`,
        id: v.name,
        path: `/variables/${i}/default`,
        data: { check: 'variable_default', type: v.type },
      });
    }
  });

  // Groups: unique ids, references that resolve, parents without cycles. Groups carry no semantics (§3).
  const groupIds = new Map<string, number>();
  (preset.groups ?? []).forEach((g, i) => {
    if (groupIds.has(g.id)) err('duplicate_group', `The group id "${g.id}" is used twice.`, `/groups/${i}/id`, g.id);
    else groupIds.set(g.id, i);
  });
  const groupRef = (g: string | undefined, path: string, id: string): void => {
    if (g !== undefined && !groupIds.has(g)) err('unknown_group', `"${id}" names the group "${g}", which the preset does not declare.`, path, id, { group: g });
  };
  (preset.groups ?? []).forEach((g, i) => groupRef(g.parent, `/groups/${i}/parent`, g.id));
  (preset.options ?? []).forEach((o, i) => groupRef(o.group, `/options/${i}/group`, o.id));
  preset.blocks.forEach((b, i) => groupRef(b.group, `/blocks/${i}/group`, b.id));
  (preset.transforms ?? []).forEach((t, i) => groupRef(t.group, `/transforms/${i}/group`, t.id));
  const groups = preset.groups ?? [];
  const inCycle = new Set<string>();
  groups.forEach((g, i) => {
    if (groupIds.get(g.id) !== i) return;
    const seen: string[] = [g.id];
    let cur = g.parent;
    while (cur !== undefined && groupIds.has(cur)) {
      if (cur === g.id) {
        if (!seen.some((s) => inCycle.has(s))) {
          seen.forEach((s) => inCycle.add(s));
          err('group_cycle', `The parents of group "${g.id}" form a cycle (${[...seen, g.id].join(' → ')}).`, `/groups/${i}/parent`, g.id, { cycle: [...seen, g.id] });
        }
        break;
      }
      if (seen.includes(cur)) break; // a cycle that doesn't pass through g; reported from its own members
      seen.push(cur);
      cur = groups[groupIds.get(cur)!]!.parent;
    }
  });

  // §4: options.
  const options = optionDecls(preset, skipDecls);
  const optionById = new Map(options.map((d) => [d.id, d]));
  for (const decl of options) {
    if (decl.blockToggle) continue;
    const o = decl.option;
    const at = decl.path;
    if (o.type === 'choice') {
      const values = o.choices.map((c) => c.value);
      values.forEach((v, j) => {
        if (values.indexOf(v) !== j) err('duplicate_choice', `Option "${o.id}" declares the choice value "${v}" twice.`, `${at}/choices/${j}/value`, o.id, { value: v });
      });
      const { min, max } = choiceBounds(o);
      if (!(min <= max && max <= o.choices.length)) {
        err('choice_range', `Option "${o.id}" needs 0 ≤ min ≤ max ≤ number of choices; it has min ${min}, max ${max} and ${o.choices.length} choices.`, at, o.id, { min, max, choices: o.choices.length });
        invalid.options.add(o.id);
        continue;
      }
    }
    if (o.type === 'number') {
      const lo = o.minimum ?? -Infinity;
      const hi = o.maximum ?? Infinity;
      const empty = lo > hi || (o.integer === true && Math.ceil(lo) > Math.floor(hi));
      if (empty) {
        err('option_range', `Option "${o.id}" allows no value: minimum ${o.minimum ?? '-'}, maximum ${o.maximum ?? '-'}${o.integer ? ', integer' : ''}.`, at, o.id);
        invalid.options.add(o.id);
        continue;
      }
    }
    const def = effectiveDefault(o);
    if (!def.declaredOk) {
      const r = checkOptionValue(o, o.default, 'default');
      err('option_default', `The default of option "${o.id}" does not satisfy its declaration (${r.ok ? '' : r.reason}); the implicit default is used.`, `${at}/default`, o.id, {
        reason: r.ok ? undefined : r.reason,
        fallback: implicitDefault(o) as unknown,
      });
    }
    // The value the option falls back to must itself be valid (e.g. a number option without a default whose
    // implicit default 0 or `minimum` is not an integer or lies outside the range).
    const fb = checkOptionValue(o, def.value, 'default');
    if (!fb.ok) {
      err('option_default', `Option "${o.id}" has no valid default (the implicit default ${JSON.stringify(def.value)} is ${fb.reason === 'range' ? 'out of range' : fb.reason}); declare one.`, at, o.id, {
        reason: fb.reason,
        implicit: true,
      });
    }
  }

  // §5.4: placement switches name a single choice option and only its values.
  preset.blocks.forEach((b, i) => {
    const p = b.placement;
    if (!isSwitch(p)) return;
    const at = `/blocks/${i}/placement`;
    const decl = optionById.get(p.by);
    if (!decl || decl.option.type !== 'choice' || choiceBounds(decl.option).max !== 1) {
      const what = !decl ? 'is not an option' : decl.option.type !== 'choice' ? `is a ${decl.option.type} option` : 'is a multi-select choice';
      err('placement_switch', `Block "${b.id}" switches placement by "${p.by}", which ${what}; it must be a choice option with max 1.`, `${at}/by`, b.id, { by: p.by });
      return;
    }
    const values = new Set(decl.option.choices.map((c) => c.value));
    for (const key of Object.keys(p.cases)) {
      if (!values.has(key)) err('placement_switch', `Block "${b.id}" has a placement case "${key}", which is not a value of option "${p.by}".`, `${at}/cases/${key}`, b.id, { by: p.by, value: key });
    }
  });

  // §5: at most one history block (the schema already forbids `content` on it).
  let historyBlock: number | undefined;
  preset.blocks.forEach((b, i) => {
    if (b.source?.from !== 'history') return;
    if (historyBlock === undefined) {
      historyBlock = i;
      return;
    }
    err('history_blocks', `Block "${b.id}" is a second history block; a preset has at most one (the first is "${preset.blocks[historyBlock]!.id}").`, `/blocks/${i}/source`, b.id);
    invalid.blocks.add(i);
  });

  // §5.4, static form: depth placements without a history block.
  if (historyBlock === undefined) {
    preset.blocks.forEach((b, i) => {
      if (placements(b).some((p) => p.position === 'depth')) {
        diags.add({
          code: 'block.depth_without_history',
          message: `Block "${b.id}" can be placed at a depth, but the preset has no history block; it would go to the end of the sequence.`,
          id: b.id,
          path: `/blocks/${i}/placement`,
          data: { check: 'static' },
        });
      }
    });
  }

  // §6.3: validators SHOULD warn when a preset places neither before_character nor after_character.
  const anchors = new Set(preset.blocks.flatMap((b) => (b.source?.from === 'lore' ? [b.source.anchor] : [])));
  if (!anchors.has('before_character') && !anchors.has('after_character')) {
    diags.add({
      code: 'lore.unbound_anchor',
      message: 'The preset places neither the before_character nor the after_character lore anchor, so unplaced lore has nowhere to fall back to.',
      path: '/blocks',
      data: { check: 'no_character_anchor' },
    });
  }

  // §9.4: capture ops write declared chat variables (`chat.<name>` plus `.<key>` segments into a map).
  (preset.captures ?? []).forEach((c, i) => {
    c.ops.forEach((op, j) => {
      const [, name, ...keys] = op.var.split('.');
      const v = variables.chat.get(name!);
      const at = `/captures/${i}/ops/${j}/var`;
      if (!v) {
        err('capture_var', `Capture "${c.id}" writes "${op.var}", but "${name}" is not a declared chat variable.`, at, c.id, { var: op.var });
        invalid.captures.add(i);
      } else if (keys.length > 0 && v.type !== undefined && v.type !== 'any' && v.type !== 'map') {
        diags.add({
          code: 'logic.type',
          message: `Capture "${c.id}" writes into "${op.var}", but chat variable "${name}" is declared as ${v.type}, not a map.`,
          id: c.id,
          path: at,
          data: { check: 'capture_var_type', type: v.type },
        });
      }
    });
  });

  // §11.1: `<% … %>` is literal text; report it in every string the preset sends or shows.
  foreignTemplates(preset, diags);

  return {
    preset,
    options,
    optionById,
    variables,
    historyBlock,
    invalid,
    diagnostics: diags.list,
    hasErrors: diags.hasErrors,
  };
}

// ---------------------------------------------------------------------------------------------------- §11.1

/** Members whose strings are not text the preset sends or shows: opaque data, expressions, regex sources. */
const NOT_TEXT = new Set(['native', 'extensions']);
const NOT_TEXT_LEAF = new Set(['when', 'find', 'pattern']);
const FOREIGN = /<%[\s\S]*?%>/g;

/**
 * Reports `foreign_template` (§11.1) once per string that holds `<%` … `%>`, at the first occurrence. Scanned:
 * every string in the document (block content, choice text and labels, option and block labels, transform
 * replacements, capture values, variable defaults, descriptions, …) except `native` and `extensions` (opaque
 * round-trip data, §12), `when` expressions, and the regex sources `find` and `pattern` (where `<%` is a pattern
 * to match, not a template). Nothing is ever evaluated.
 */
function foreignTemplates(preset: Preset, diags: Diagnostics): void {
  const walk = (v: unknown, path: string, key: string | undefined, id: string | undefined): void => {
    if (typeof v === 'string') {
      if (key !== undefined && NOT_TEXT_LEAF.has(key)) return;
      const hits = [...v.matchAll(FOREIGN)];
      if (hits.length === 0) return;
      diags.add({
        code: 'foreign_template',
        message: 'This text contains a "<% … %>" template, which MORS never evaluates; it stays literal text.',
        ...(id !== undefined ? { id } : {}),
        path,
        pos: posAt(v, hits[0]!.index!),
        data: { count: hits.length },
      });
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, `${path}/${i}`, undefined, id));
      return;
    }
    if (typeof v === 'object' && v !== null) {
      const ownId = typeof (v as Record<string, unknown>).id === 'string' && path.split('/').length === 3 ? ((v as Record<string, unknown>).id as string) : id;
      for (const [k, x] of Object.entries(v)) {
        if (path === '' && NOT_TEXT.has(k)) continue;
        walk(x, `${path}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`, k, ownId);
      }
    }
  };
  walk(preset, '', undefined, undefined);
}
