// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Loading a MORS Preset 0.1 file: JSON text → schema check (§3; D-270) → static checks that need no template
// parsing (§3, §4, §5, §9.2, §9.4, §11, §12) → the Logic and regex hooks → the checks that need the hooks' results
// (§6.3 anchor lint, §5.4 depth lint, §13 profiles) → a LoadedPreset with diagnostics (§14; lead's note D-269, D-271).
// Checks that need MORS Logic (template parse errors, roots, functions, writes, `when` purity, option `when`
// reading only `opt` and acyclic, `choice_label` / `choice_text` ids) and the regex checks (capture portability,
// transform profile) live in check.ts; they run last as LoadHooks (`checkTemplates`, `checkPatterns`, overridable)
// and may mark items invalid. checkTemplates also leaves every compiled unit in `LoadedPreset.compiled`.
//
// Static checks the schema can't express are reported as `preset.invalid` with `data.check` naming the check
// (D-271): duplicate_id, duplicate_variable, duplicate_group, unknown_group, group_cycle, duplicate_choice,
// choice_range, number_range, option_default, placement_switch, history_blocks, duplicate_source (Preset rev 7/8,
// P6-13), capture_var, reserved_name (the names of §14, N-7.8-3/W2-39; a file that is not JSON or not a
// `mors.preset` is `schema`, §14 rev 4). A file the schema refuses is still checked for reserved names and for
// nothing else (§12 rev 7, P6-25); one that is not JSON or not a `mors.preset` is not (reading R7-5). Lints use
// their §14 codes: `logic.type` (a variable default that doesn't match its declared type, §9.2; a capture `var` with
// key segments into a variable not declared as a map), `block.override_ignored` (§5.3 rev 4, D-6: `override` on a
// history block), `block.depth_without_history` (§5.4 / §14 rev 4, D-10: at load, without a valid history block),
// `lore.unbound_anchor` (§6.3: no valid block places before_character / after_character), `foreign_template` (§11.1).
//
// Revision 7d8c3aa (MORS Preset 0.1, vendored at test/fixtures/mors/spec/preset/0.1/spec.md):
// - §12 (W7): every object member NAME equal to a reserved name (`api_key`, `apiKey`, `secret_key`, `access_token`,
//   `password`, `proxy`, `proxy_password`, `reverse_proxy`, `endpoint`, `custom_url`, `api_url`, `base_url`) is
//   `preset.invalid` with `data.check: "reserved_name"`, at any depth, `native` and `extensions` included; values
//   are never checked. Nothing is marked invalid for it. Since rev3 (W2-36) two places hold names the creator
//   chooses and are not checked: the keys of a placement switch's `cases` and anything inside a variable's `default`.
// - §13 (W7; rev3 W2-37): `LoadedPreset.profiles` is derived from what the preset uses, by the §13 table, whatever
//   `requires.profiles` declares; a derived set is cumulative (State brings Logic), and `evaluate: "normal"` does
//   not count. A declared `requires.profiles` that leaves out a derived profile gets one `preset.profiles`
//   warning (rev3; §13 rev 4 states both points, and D4-4 at deriveProfiles; §7.8 / §13 rev 5 state the old reading
//   R4-1).
// - §4 (N-4-1): a choice's `max` defaults to `max(1, min)`; §4.2 (N-4-2): `option_default` reasons use its names.
// - §6.3 (N-6.3-1): the anchor lint counts only valid blocks, so it runs after the hooks.
// - §7.8 (N-7.8-5): a placement switch whose `by` is not a single choice is listed in `invalid.switches`; it
//   uses its `default`, else `sequence`, and never reads `cases`.
// - §11.1 (N-11-1): `when` is skipped only on options, blocks, captures and transforms; `find` only at
//   `/transforms/i/find`; `pattern` only at `/captures/i/pattern`.
//
// An engine may still run a preset with errors (§7.8). Items the loader can't run are listed in
// `LoadedPreset.invalid`: the later of two items sharing an id; the later of two blocks with the same source (§5 rev 7,
// an extra history block included); options without any valid
// value; captures writing undeclared chat variables; placement switches whose option is not a single choice (the
// block runs, on the switch's `default`, else sequence). Other static errors leave the item running: a refused
// option default falls back to the implicit default, a dangling group reference has no effect (groups carry no
// semantics), a reserved member name changes nothing at run time.

import { checkPatterns as checkPatternsImpl, checkTemplates as checkTemplatesImpl, type CompiledPreset } from './check.ts';
import { Diagnostics, type MorsDiagnostic, type MorsPos } from './diagnostics.ts';
import { lineStarts, posAt as logicPosAt } from './logic/eval.ts';
import { compileExpr, compileTemplate, type CompiledTemplate, type StaticFacts } from './logic/index.ts';
import { checkOptionValue, choiceBounds, effectiveDefault, implicitDefault, optionDecls } from './options.ts';
import { parseReplaceTemplate, scanFindTags } from './regex/escape.ts';
import { pointerToken, presetSchema, type SchemaError } from './schema.ts';
import { PROFILES, type Block, type OptionDecl, type Placement, type PlacementSwitch, type Preset, type Profile, type Variable, type VariableScope, type VariableType } from './types.ts';

// ---------------------------------------------------------------------------------------------------- types

export type LoadedPreset = {
  preset: Preset;
  /** Options as the resolver sees them: explicit options, then block toggles (§4.4); later duplicates left out. */
  options: OptionDecl[];
  optionById: ReadonlyMap<string, OptionDecl>;
  /** Declared variables per scope; the first declaration of a name wins. */
  variables: Readonly<Record<VariableScope, ReadonlyMap<string, Variable>>>;
  /** Index into `preset.blocks` of the history block (the first one, if a broken file has several; valid or not). */
  historyBlock: number | undefined;
  /**
   * Items that must not run. Blocks, captures and transforms by index into their arrays (ids may be duplicated in
   * a broken file); options by id (`options` has unique ids). Hooks add to these sets. `switches` holds the indexes
   * of blocks whose placement switch is invalid (its `by` is not a single choice, §7.8; N-7.8-5): the block runs,
   * placed by the switch's `default`, else `sequence`, and its `cases` are never read.
   */
  invalid: { blocks: Set<number>; captures: Set<number>; transforms: Set<number>; options: Set<string>; switches: Set<number> };
  /**
   * The §13 profiles the preset uses, derived from the document (W7, rev3 W2-37), in the order Core, Logic, State,
   * Transforms. Derived whether or not `requires.profiles` is declared; cumulative (State brings Logic); Core is
   * always there (every preset has blocks).
   */
  profiles: Profile[];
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
  /** A `mors.preset` document that fails the schema; of the static checks only `reserved_name` ran (§12 rev 7). */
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
    return { status: 'not_json', message, diagnostics: [diag('preset.invalid', message, { path: '', data: { check: 'schema' } })] };
  }
  return loadPresetValue(doc, hooks);
}

/** Loads a parsed document. */
export function loadPresetValue(doc: unknown, hooks: LoadHooks = {}): PresetLoad {
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc) || (doc as Record<string, unknown>).format !== 'mors.preset') {
    const message = 'The document is not a MORS preset: it needs to be a JSON object with "format": "mors.preset".';
    return { status: 'not_preset', message, diagnostics: [diag('preset.invalid', message, { path: '/format', data: { check: 'schema' } })] };
  }
  const schemaErrors = presetSchema().validate(doc);
  // §7.8 (rev 4, P3-28): "A file that is not JSON or fails the schema is refused as a whole: nothing in it runs."
  // §12 (rev 7, P6-25): "A file that fails the schema is still checked for reserved names and for nothing else: a
  // reserved name that the schema also rejects fails both checks (as in MORS Lore §3.2), and no other static check runs
  // on a refused file." The schema items come first, then the reserved names in document order; the two exempt places
  // are matched by pointer as on a valid file. Reading R7-5: a JSON document that is not a `mors.preset` (no object, or
  // no `"format": "mors.preset"`, above) stays schema-only: it is not a MORS preset at all (a SillyTavern chat preset
  // carries `reverse_proxy` and `proxy_password`), and the editors' checker does not class it as one. Asked in the notes.
  if (schemaErrors.length > 0) {
    const diags = new Diagnostics();
    reservedNames(doc, diags);
    return { status: 'invalid_shape', diagnostics: [...schemaErrors.map((e) => schemaDiag(doc as Record<string, unknown>, e)), ...diags.list] };
  }
  const preset = doc as Preset;
  const diags = new Diagnostics();
  const loaded = staticChecks(preset, diags);
  (hooks.checkTemplates ?? checkTemplates)(loaded, diags);
  (hooks.checkPatterns ?? checkPatterns)(loaded, diags);
  characterAnchorLint(loaded, diags);
  depthWithoutHistoryLint(loaded, diags);
  loaded.profiles = deriveProfiles(loaded);
  profilesLint(loaded, diags);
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

/**
 * The source a block places, as §5 compares it (Preset rev 7/8): `from`, plus `anchor` and `outlet` for `lore` and
 * `name` for `channel`; `separator` and `names` don't count. Undefined for a block without a source. Parts are joined
 * by U+0000, which no `from` or anchor holds; an outlet or channel name is JSON-quoted, so no two keys collide.
 */
export function sourceKey(b: Block): string | undefined {
  const s = b.source;
  if (s === undefined) return undefined;
  if (s.from === 'lore') return `lore\u0000${s.anchor}\u0000${s.outlet === undefined ? '' : JSON.stringify(s.outlet)}`;
  if (s.from === 'channel') return `channel\u0000${JSON.stringify(s.name)}`;
  return s.from;
}

// ---------------------------------------------------------------------------------------------------- static checks

function staticChecks(preset: Preset, diags: Diagnostics): LoadedPreset {
  const invalid = { blocks: new Set<number>(), captures: new Set<number>(), transforms: new Set<number>(), options: new Set<string>(), switches: new Set<number>() };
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
        err('number_range', `Option "${o.id}" allows no value: minimum ${o.minimum ?? '-'}, maximum ${o.maximum ?? '-'}${o.integer ? ', integer' : ''}.`, at, o.id);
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
      err('option_default', `Option "${o.id}" has no valid default (the implicit default ${JSON.stringify(def.value)} does not satisfy its declaration: ${fb.reason}); declare one.`, at, o.id, {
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
      invalid.switches.add(i); // §7.8: the switch uses its default, else sequence (N-7.8-5)
      return;
    }
    const values = new Set(decl.option.choices.map((c) => c.value));
    for (const key of Object.keys(p.cases)) {
      if (!values.has(key)) err('placement_switch', `Block "${b.id}" has a placement case "${key}", which is not a value of option "${p.by}".`, `${at}/cases/${key}`, b.id, { by: p.by, value: key });
    }
  });

  // §5 (Preset rev 7/8, P6-13): "Each source is placed by at most one block. A block's source is its `source.from`,
  // together with `anchor` and `outlet` for `lore` and `name` for `channel` (`separator` and `names` don't count). …
  // A block whose source is the same as an earlier block's is invalid and skipped (7.8), whether or not either of them
  // runs: `preset.invalid` with the check `history_blocks` for an extra history block, and `duplicate_source` for any
  // other source." One pass over every block in document order, at the later block's `source` (§14), id = its id.
  // Reading R7-3: the earliest block with a source owns it even when that block is itself invalid for another reason
  // (a repeated id, a template error found later by the hooks): "the same as an earlier block's" names no validity,
  // and the editors' checker keys every block. Then no block places that source (for `lore`, §6.3 "An anchor counts as
  // placed when a valid block names it": the entries fall back, or a named outlet's are dropped). Asked in the notes.
  // Reading R7-4: the skipped block's toggle stays an option; §3 drops the toggle only of "a block skipped as the later
  // of two sharing an id" (options.ts optionDecls). Asked in the notes.
  // A channel name is compared by code points as written, not normalised (the text is silent; notes).
  let historyBlock: number | undefined;
  const sourceOwner = new Map<string, number>();
  preset.blocks.forEach((b, i) => {
    const key = sourceKey(b);
    if (key === undefined) return;
    const first = sourceOwner.get(key);
    if (first === undefined) {
      sourceOwner.set(key, i);
      if (b.source!.from === 'history') historyBlock = i;
      return;
    }
    const firstId = preset.blocks[first]!.id;
    if (b.source!.from === 'history') err('history_blocks', `Block "${b.id}" is a second history block; a preset has at most one (the first is "${firstId}").`, `/blocks/${i}/source`, b.id);
    else err('duplicate_source', `Block "${b.id}" places the same source as block "${firstId}"; each source is placed by at most one block.`, `/blocks/${i}/source`, b.id, { first: `/blocks/${first}` });
    invalid.blocks.add(i);
  });

  // §5.3 (rev 4, D-6): "The history block can't be overridden: `override` on it is ignored, and validators warn
  // (`block.override_ignored`)", at `/blocks/<i>/override` (§14). §5.3 rev 5 states the old reading R4-12: "once for
  // each block with a `history` source that carries `override`, an extra history block included" (an invalid one
  // too: its override is ignored as well). A load diagnostic only; assembly never applies it (assemble.ts skips the history block) and
  // reports nothing more.
  preset.blocks.forEach((b, i) => {
    if (b.source?.from !== 'history' || b.override === undefined) return;
    diags.add({
      code: 'block.override_ignored',
      message: `Block "${b.id}" is the history block; history can't be overridden, so its override ("${b.override}") is ignored.`,
      id: b.id,
      path: `/blocks/${i}/override`,
      data: { override: b.override },
    });
  });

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

  // §12: connection data is forbidden; validators check the reserved member names at any depth.
  reservedNames(preset, diags);

  return {
    preset,
    options,
    optionById,
    variables,
    historyBlock,
    invalid,
    profiles: [],
    diagnostics: diags.list,
    hasErrors: diags.hasErrors,
  };
}

// ---------------------------------------------------------------------------------------------------- §6.3

/**
 * §6.3 (rev 4, P3-30): "Validators warn (with the same code) when a preset places neither `before_character` nor
 * `after_character`" (§14: `lore.unbound_anchor` "also at load"). An anchor is placed when a valid block names it, so
 * this runs after the hooks, which may mark blocks invalid (N-6.3-1). §14 names no path for it: `/blocks`.
 */
function characterAnchorLint(loaded: LoadedPreset, diags: Diagnostics): void {
  const anchors = new Set(loaded.preset.blocks.flatMap((b, i) => (b.source?.from === 'lore' && !loaded.invalid.blocks.has(i) ? [b.source.anchor] : [])));
  if (anchors.has('before_character') || anchors.has('after_character')) return;
  diags.add({
    code: 'lore.unbound_anchor',
    message: 'No valid block places the before_character or the after_character lore anchor, so unplaced lore has nowhere to fall back to.',
    path: '/blocks',
    data: { check: 'no_character_anchor' },
  });
}

// ---------------------------------------------------------------------------------------------------- §5.4

/**
 * §14 (rev 4, D-10; rev 5 states the old reading R4-17): `block.depth_without_history` "also at load, once for each
 * block with a depth placement, valid or not, in a preset without a valid history block (a placement switch counts
 * once, when one of its cases or its `default` is a depth placement; one whose `by` is not a single choice counts
 * only by its `default`, 7.8)" (§5.4: "An invalid history block counts as absent"). Validity is known only after the
 * hooks, so this runs after them. A block in `invalid.switches` (its `by` is not a single choice) uses its `default`,
 * else `sequence`, and never reads `cases` (§7.8), so only that placement counts for it. At
 * `/blocks/<i>/placement`; informative `data.check: "static"`.
 */
function depthWithoutHistoryLint(loaded: LoadedPreset, diags: Diagnostics): void {
  const { preset } = loaded;
  if (preset.blocks.some((b, i) => b.source?.from === 'history' && !loaded.invalid.blocks.has(i))) return;
  preset.blocks.forEach((b, i) => {
    const p = b.placement;
    const ps = loaded.invalid.switches.has(i) && isSwitch(p) ? [p.default ?? { position: 'sequence' as const }] : placements(b);
    if (!ps.some((x) => x.position === 'depth')) return;
    diags.add({
      code: 'block.depth_without_history',
      message: `Block "${b.id}" can be placed at a depth, but the preset has no valid history block; its insertions would go after the last sequence message before any trailing assistant messages.`,
      id: b.id,
      path: `/blocks/${i}/placement`,
      data: { check: 'static' },
    });
  });
}

// ---------------------------------------------------------------------------------------------------- §11.1

/** Top-level members whose strings are opaque data (§12), and `$schema`, a schema URL for editors (§3, revision 6). */
const NOT_TEXT = new Set(['$schema', 'native', 'extensions']);
/** Strings that are not text (N-11-1): `when` of an item, a transform's `find`, a capture's `pattern`. */
const NOT_TEXT_AT = /^\/(?:(?:options|blocks|captures|transforms)\/\d+\/when|transforms\/\d+\/find|captures\/\d+\/pattern)$/;
const FOREIGN = /<%[\s\S]*?%>/g;

/**
 * Reports `foreign_template` (§11.1) once per string that holds `<%` … `%>`, at the first occurrence. Scanned:
 * every string in the document (block content, choice text and labels, option and block labels, transform
 * replacements, capture values, variable defaults, descriptions, …) except `$schema` (a URL engines ignore, §3),
 * `native` and `extensions` (opaque round-trip data, §12), the `when` expressions of options, blocks, captures and transforms, and the regex sources
 * (a transform's `find`, a capture's `pattern`), where `<%` is a pattern to match, not a template. A member named
 * `when`, `find` or `pattern` anywhere else (inside a variable default, say) is text like any other (N-11-1).
 * Nothing is ever evaluated.
 */
function foreignTemplates(preset: Preset, diags: Diagnostics): void {
  const walk = (v: unknown, path: string, id: string | undefined): void => {
    if (typeof v === 'string') {
      if (NOT_TEXT_AT.test(path)) return;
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
      v.forEach((x, i) => walk(x, `${path}/${i}`, id));
      return;
    }
    if (typeof v === 'object' && v !== null) {
      const own = itemId(v, path, id);
      for (const [k, x] of Object.entries(v)) {
        if (path === '' && NOT_TEXT.has(k)) continue;
        walk(x, `${path}/${pointerToken(k)}`, own);
      }
    }
  };
  walk(preset, '', undefined);
}

/** The id a diagnostic inside `v` carries: `v.id` when `v` is an item of a top-level array (`/blocks/3`), else `id`. */
function itemId(v: object, path: string, id: string | undefined): string | undefined {
  const own = (v as Record<string, unknown>).id;
  return typeof own === 'string' && path.split('/').length === 3 ? own : id;
}

// ---------------------------------------------------------------------------------------------------- §12

/** The member names §12 reserves for connection data. */
export const RESERVED_MEMBER_NAMES: ReadonlySet<string> = new Set([
  'api_key',
  'apiKey',
  'secret_key',
  'access_token',
  'password',
  'proxy',
  'proxy_password',
  'reverse_proxy',
  'endpoint',
  'custom_url',
  'api_url',
  'base_url',
]);

/**
 * Reports every object member whose name is reserved for connection data (§12; W7) as `preset.invalid` with
 * `data.check: "reserved_name"` and `data.name`, at the member's JSON pointer, in document order. Every depth is
 * walked, `native`, `extensions` and unknown members included; names are compared exactly, values never checked.
 *
 * §12 (rev3, W2-36): "Two places hold names the creator chooses and are not checked: the keys of a placement
 * switch's `cases` … and anything inside a variable's `default`." The two places are matched by their exact
 * pointers (`/blocks/<i>/placement/cases`, `/variables/<i>/default`), so a `cases` or `default` member anywhere
 * else (`native`, `extensions`, unknown members) is still walked. §12 rev 4 ("valid or not"; was reading R3-4): a switch that is invalid (its `by`
 * is not a single choice, `invalid.switches`) is still a placement switch, so its `cases` keys stay exempt.
 */
const CASES_AT = /^\/blocks\/\d+\/placement\/cases$/;
const DEFAULT_AT = /^\/variables\/\d+\/default$/;

function reservedNames(preset: unknown, diags: Diagnostics): void {
  const walk = (v: unknown, path: string, id: string | undefined): void => {
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, `${path}/${i}`, id));
      return;
    }
    if (typeof v !== 'object' || v === null) return;
    const own = itemId(v, path, id);
    const caseKeys = CASES_AT.test(path);
    for (const [k, x] of Object.entries(v)) {
      const at = `${path}/${pointerToken(k)}`;
      if (DEFAULT_AT.test(at)) continue;
      if (RESERVED_MEMBER_NAMES.has(k) && !caseKeys) {
        diags.add({
          code: 'preset.invalid',
          message: `The member name "${k}" is reserved for connection data, which a MORS preset must not hold (§12).`,
          ...(own !== undefined ? { id: own } : {}),
          path: at,
          data: { check: 'reserved_name', name: k },
        });
      }
      walk(x, at, own);
    }
  };
  walk(preset, '', undefined);
}

// ---------------------------------------------------------------------------------------------------- §13

type TemplateNode = CompiledTemplate['nodes'][number];

const hasEach = (nodes: readonly TemplateNode[]): boolean =>
  nodes.some((n) => {
    switch (n.k) {
      case 'each':
        return true;
      case 'if':
        return n.branches.some((b) => hasEach(b.body)) || (n.otherwise !== undefined && hasEach(n.otherwise));
      case 'setblock':
        return hasEach(n.body);
      default:
        return false;
    }
  });

/**
 * The §13 profiles a preset uses (W7), by its derivation table:
 * - Core: options, blocks, sources, output tags, `#if`, comments, `#raw`, non-random functions. Always present.
 * - Logic: `#set turn.*`, `#each`, `evaluate` other than `"normal"` (rev3: a member present with its default value
 *   does not count), `random`, `weighted`, `randint`, `roll`.
 * - State: declared `chat` variables, any read or write of `chat` (in any unit: templates, every `when`, transform
 *   tags), a capture, `pick`, `requires.state` S1 or S2.
 * - Transforms: a transform.
 * The set is cumulative (§13 "a derived set includes the profiles a profile builds on (State brings Logic)"): State
 * adds Logic; Logic builds on Core, which is always in; Transforms builds on nothing.
 * §13 (rev 4): a member counts "whether or not its item is valid; a template or expression that does not parse adds
 * nothing of its own" (D4-4). §13 rev 5 says "a template or expression with a parse error (7.8) adds nothing of its
 * own, and one whose only load errors are of the other kinds … counts like any other", and §7.8 rev 5 defines parse
 * errors (the old reading R4-1 is now the text): a syntax error of the parser (tokens, string
 * escapes, tag structure; `parsed: false` on the compiled unit), not a static-rule error: §7.8 lists "parse errors"
 * apart from unknown roots or functions, wrong arity, writes to read-only roots, `choice_label` / `choice_text`
 * without a literal id and a literal `matches()` pattern that is not allowed (the parser reports those too, marked
 * `rule`), and the checks after it (a root the unit may not read, a random call in a condition, an undeclared chat
 * variable). A unit with only rule errors parsed, so its uses count. The unit's facts are dropped whole; its item still counts by presence (a capture, a transform). Each
 * tag of a transform's find or replace is its own expression. The facts are those `checkTemplates` compiled; without
 * that hook the units are compiled here, unchecked. Unlike `requires.transforms: "portable"`, where §10.4 counts only
 * valid transforms. `global` reads and declarations, and `turn` declarations without a `#set`, add nothing.
 */
function deriveProfiles(loaded: LoadedPreset): Profile[] {
  const { preset } = loaded;
  const facts: StaticFacts[] = [];
  let each = false;
  const c = loaded.compiled;
  // §13 (rev 4, D4-4): "a template or expression that does not parse adds nothing of its own".
  const add = (u: { parsed: boolean; facts: StaticFacts }): void => {
    if (u.parsed) facts.push(u.facts);
  };
  preset.blocks.forEach((b, i) => {
    const unit = c?.blocks[i];
    if (b.content !== undefined) {
      const t = unit?.content ?? compileTemplate(b.content).template;
      add(t);
      if (t.parsed) each ||= hasEach(t.nodes);
    }
    if (b.when !== undefined) add(unit?.when ?? compileExpr(b.when).expr);
  });
  for (const d of loaded.options) {
    if (d.option.when !== undefined) add(c?.options.get(d.id) ?? compileExpr(d.option.when).expr);
  }
  (preset.captures ?? []).forEach((cap, i) => {
    if (cap.when !== undefined) add(c?.captures[i]?.when ?? compileExpr(cap.when).expr);
  });
  (preset.transforms ?? []).forEach((t, i) => {
    const unit = c?.transforms[i];
    if (t.when !== undefined) add(unit?.when ?? compileExpr(t.when).expr);
    if (unit?.find && unit.replace) {
      for (const e of [...unit.find.exprs, ...unit.replace.exprs]) if (e) add(e);
      return;
    }
    for (const tag of scanFindTags(t.find).tags) if (tag.kind === 'output') add(compileExpr(tag.expr).expr);
    for (const part of parseReplaceTemplate(t.replace ?? '').parts) if (part.t === 'expr') add(compileExpr(part.tag.expr).expr);
  });

  const calls = new Set(facts.flatMap((f) => f.functions));
  const writes = facts.flatMap((f) => f.writes);
  const used = new Set<Profile>(['core']);
  if (each || writes.some((w) => w.scope === 'turn') || preset.blocks.some((b) => b.evaluate !== undefined && b.evaluate !== 'normal') || ['random', 'weighted', 'randint', 'roll'].some((f) => calls.has(f))) {
    used.add('logic');
  }
  if (
    loaded.variables.chat.size > 0 ||
    facts.some((f) => f.reads.some((r) => r.root === 'chat')) ||
    writes.some((w) => w.scope === 'chat') ||
    (preset.captures ?? []).length > 0 ||
    calls.has('pick') ||
    (preset.requires?.state !== undefined && preset.requires.state !== 'S0')
  ) {
    used.add('state');
  }
  if ((preset.transforms ?? []).length > 0) used.add('transforms');
  if (used.has('state')) used.add('logic');
  return PROFILES.filter((p) => used.has(p));
}

/**
 * §13: "Validators warn once (`preset.profiles`, at `/requires/profiles`) when a declared `requires.profiles` leaves
 * out a profile the preset uses. The declared list is compared as written with the derived set" (so `["core",
 * "state"]` warns about Logic, and `[]` about Core); one warning for all the missing profiles, with informative
 * `data.missing` in profile order (§14 names no normative data for it).
 */
function profilesLint(loaded: LoadedPreset, diags: Diagnostics): void {
  const declared = loaded.preset.requires?.profiles;
  if (declared === undefined) return;
  const missing = loaded.profiles.filter((p) => !declared.includes(p));
  if (missing.length === 0) return;
  const names = missing.map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  diags.add({
    code: 'preset.profiles',
    message: `requires.profiles leaves out ${names.join(', ')}, which the preset uses (§13; a derived set includes the profiles it builds on: State brings Logic).`,
    path: '/requires/profiles',
    data: { missing },
  });
}
