// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Option resolution, MORS Preset 0.1 §4 and §8.1 step 1 (lead's note D-273). For every option, explicit or a block
// toggle (§4.4): take the stored selection, else the effective default; validate it (§4.2) and fall back to the
// effective default with `option.invalid_selection` when it breaks the declaration; then apply `when` (§4.3).
// Revision 7d8c3aa: a choice's `max` defaults to `max(1, min)` (§4; N-4-1), so `min: 2` alone is a multi-select;
// the reasons are the §4.2 names `count`, `duplicate`, `unknown`, `range`, `type` (N-4-2).
// `resolveOptions` takes any `WhenEvaluator`; `logicWhenEvaluator` / `resolvePresetOptions` decide `when` with
// MORS Logic (the compiled `when`s the loader left in `LoadedPreset.compiled`).
//
// rp-core readings, where §4 is silent (each is a feedback item):
// - A valid multi-select is normalised to declaration order (§4.1, §4.2). Duplicates, a single choice stored as a
//   list, a multi choice stored as a string, unknown values, counts outside min/max, numbers outside
//   minimum/maximum or not integer, and text over `max_length` (code points) are invalid. A non-integer for an
//   `integer` option has no §4.2 reason of its own; rp-core reports it as `range` (N-4-2).
// - The fallback is the *effective* default: the declared default when it is valid, else the implicit one (first
//   `min` choices; toggle false; text ""; number `minimum` if declared, else 0).
// - `when` is decided lazily in dependency order: an option's `when` sees other options' effective values,
//   inactivity included. The resolver doesn't parse expressions; it hands the evaluator a view whose members
//   resolve on first read. A cycle met at run time reads the option on the cycle as inactive and is reported once.
// - `option.invalid_selection` is not reported for an inactive option. Stored selections for ids that are not
//   options are ignored. An option the loader marked invalid (no valid value, a load error in its `when`, a
//   duplicate id) reads as inactive.

import { isPortableMatchPattern, type CompiledPreset } from './check.ts';
import type { Diagnostics } from './diagnostics.ts';
import { compileExpr, createRun, evalExpr, MemoryStore, truthy, type ChoiceInfo, type CompiledExpr, type Value } from './logic/index.ts';
import { codePointLength } from './schema.ts';
import {
  CHOICE_MIN_DEFAULT,
  type ChoiceOption,
  type InvalidSelectionReason,
  type NumberOption,
  type Option,
  type OptionDecl,
  type OptionValue,
  type OptionValues,
  type Preset,
  type Selections,
  type TextOption,
} from './types.ts';

// ---------------------------------------------------------------------------------------------------- declarations

/** min/max of a choice option with the spec defaults: `min` 1, `max` `max(1, min)` (§4; N-4-1). */
export function choiceBounds(o: ChoiceOption): { min: number; max: number } {
  const min = o.min ?? CHOICE_MIN_DEFAULT;
  return { min, max: o.max ?? Math.max(1, min) };
}

/** True for a choice whose value is a list (`max > 1`, §4.1). */
export function isMultiChoice(o: Option): o is ChoiceOption {
  return o.type === 'choice' && choiceBounds(o).max > 1;
}

/**
 * The option declarations in resolver order: explicit options in declaration order, then a synthesised toggle
 * for each block with `toggle`, in block order (§4.4). `skip` names ids to leave out (the loader passes the
 * later duplicates of an id).
 */
export function optionDecls(preset: Preset, skip: ReadonlySet<string> = new Set()): OptionDecl[] {
  const out: OptionDecl[] = [];
  (preset.options ?? []).forEach((option, i) => {
    if (!skip.has(`/options/${i}`)) out.push({ id: option.id, option, path: `/options/${i}`, blockToggle: false });
  });
  preset.blocks.forEach((b, i) => {
    if (!b.toggle || skip.has(`/blocks/${i}`)) return;
    const option: Option = { id: b.id, type: 'toggle', label: b.toggle.label ?? b.title ?? b.id, default: b.toggle.default };
    if (b.group !== undefined) option.group = b.group;
    out.push({ id: b.id, option, path: `/blocks/${i}`, blockToggle: true });
  });
  return out;
}

/** The value of an inactive option (§4.3): `false` for a toggle, `null` otherwise. */
export function inactiveValue(o: Option): OptionValue {
  return o.type === 'toggle' ? false : null;
}

/** The implicit default (§4; D-273): first `min` choices, toggle false, text "", number `minimum` if declared else 0. */
export function implicitDefault(o: Option): OptionValue {
  switch (o.type) {
    case 'choice': {
      const { min, max } = choiceBounds(o);
      const first = Object.freeze(o.choices.slice(0, min).map((c) => c.value));
      return max > 1 ? first : (first[0] ?? null);
    }
    case 'toggle':
      return false;
    case 'text':
      return '';
    case 'number':
      return o.minimum ?? 0;
  }
}

/**
 * Validates a value against an option's declaration and normalises it (§4.1, §4.2). `form` is "stored" for a
 * host's stored selection and "default" for the declared default: a declared choice default may be written as a
 * string or a list whatever `max` is (the schema allows both), a stored selection must have the value's shape.
 */
export function checkOptionValue(
  o: Option,
  raw: unknown,
  form: 'stored' | 'default' = 'stored',
): { ok: true; value: OptionValue } | { ok: false; reason: InvalidSelectionReason } {
  switch (o.type) {
    case 'choice':
      return checkChoice(o, raw, form);
    case 'toggle':
      return typeof raw === 'boolean' ? { ok: true, value: raw } : { ok: false, reason: 'type' };
    case 'text':
      return checkText(o, raw);
    case 'number':
      return checkNumber(o, raw);
  }
}

function checkChoice(o: ChoiceOption, raw: unknown, form: 'stored' | 'default'): { ok: true; value: OptionValue } | { ok: false; reason: InvalidSelectionReason } {
  const { min, max } = choiceBounds(o);
  const multi = max > 1;
  let list: unknown[];
  if (form === 'default') list = Array.isArray(raw) ? raw : raw === null ? [] : [raw];
  else if (multi) {
    if (!Array.isArray(raw)) return { ok: false, reason: 'type' };
    list = raw;
  } else {
    if (raw === null) list = [];
    else if (typeof raw === 'string') list = [raw];
    else return { ok: false, reason: 'type' };
  }
  if (!list.every((x) => typeof x === 'string')) return { ok: false, reason: 'type' };
  const order = o.choices.map((c) => c.value);
  if (list.some((x) => !order.includes(x as string))) return { ok: false, reason: 'unknown' };
  if (new Set(list).size !== list.length) return { ok: false, reason: 'duplicate' };
  if (list.length < min || list.length > max) return { ok: false, reason: 'count' };
  if (!multi) return { ok: true, value: (list[0] as string | undefined) ?? null };
  return { ok: true, value: Object.freeze(order.filter((v) => list.includes(v))) };
}

function checkText(o: TextOption, raw: unknown): { ok: true; value: OptionValue } | { ok: false; reason: InvalidSelectionReason } {
  if (typeof raw !== 'string') return { ok: false, reason: 'type' };
  if (o.max_length !== undefined && codePointLength(raw) > o.max_length) return { ok: false, reason: 'range' };
  return { ok: true, value: raw };
}

function checkNumber(o: NumberOption, raw: unknown): { ok: true; value: OptionValue } | { ok: false; reason: InvalidSelectionReason } {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return { ok: false, reason: 'type' };
  if (o.integer === true && !Number.isInteger(raw)) return { ok: false, reason: 'range' }; // rp-core reading (N-4-2)
  if ((o.minimum !== undefined && raw < o.minimum) || (o.maximum !== undefined && raw > o.maximum)) return { ok: false, reason: 'range' };
  return { ok: true, value: raw };
}

/**
 * The effective default (D-273): the declared default when it satisfies the declaration, else the implicit one.
 * `declaredOk` is false when a declared default was refused (the loader reports that as `option_default`).
 */
export function effectiveDefault(o: Option): { value: OptionValue; declaredOk: boolean } {
  if (o.default === undefined) return { value: implicitDefault(o), declaredOk: true };
  const r = checkOptionValue(o, o.default, 'default');
  return r.ok ? { value: r.value, declaredOk: true } : { value: implicitDefault(o), declaredOk: false };
}

// ---------------------------------------------------------------------------------------------------- resolution

/**
 * Decides an option's `when`. `opt` is a view of every option's effective value; its members resolve on first
 * read (so read only what the expression reads, never enumerate or copy the view). Returns truthiness (§7.4).
 */
export type WhenEvaluator = (expr: string, opt: OptionValues, optionId: string) => boolean;

/** What the resolver needs from a loaded preset (a `LoadedPreset` satisfies it). */
export type OptionSource = {
  options: readonly OptionDecl[];
  /** Ids of options the loader marked invalid; they read as inactive. */
  invalid: { options: ReadonlySet<string> };
};

export type OptionInfo = {
  id: string;
  value: OptionValue;
  active: boolean;
  /** Where the value came from: the stored selection, the effective default (nothing stored or the stored one was invalid), or inactivity. */
  from: 'stored' | 'default' | 'invalid_selection' | 'inactive';
};

export type OptionResolution = {
  /** Effective values, options first then block toggles, in declaration order. */
  values: OptionValues;
  /** One entry per option, same order. */
  info: OptionInfo[];
};

/**
 * Resolves every option (§8.1 step 1). Diagnostics (`option.invalid_selection` for active options, in declaration
 * order; one `preset.invalid` with `data.check: "option_cycle"` when a cycle of `when` is met) go to `diags`.
 */
export function resolveOptions(src: OptionSource, selections: Selections, evalWhen: WhenEvaluator, diags: Diagnostics): OptionResolution {
  type Pre = { decl: OptionDecl; value: OptionValue; from: 'stored' | 'default' | 'invalid_selection'; reason?: InvalidSelectionReason; stored?: unknown };
  const pre = new Map<string, Pre>();
  for (const decl of src.options) {
    const o = decl.option;
    const fallback = effectiveDefault(o).value;
    if (!Object.hasOwn(selections, decl.id) || selections[decl.id] === undefined) {
      pre.set(decl.id, { decl, value: fallback, from: 'default' });
      continue;
    }
    const stored = selections[decl.id];
    const r = checkOptionValue(o, stored, 'stored');
    pre.set(decl.id, r.ok ? { decl, value: r.value, from: 'stored' } : { decl, value: fallback, from: 'invalid_selection', reason: r.reason, stored });
  }

  const active = new Map<string, boolean>();
  const resolving: string[] = [];
  let cycleReported = false;
  const view: Record<string, OptionValue> = {};

  const valueOf = (id: string): OptionValue => {
    const p = pre.get(id)!;
    return isActive(id) ? p.value : inactiveValue(p.decl.option);
  };

  const isActive = (id: string): boolean => {
    const known = active.get(id);
    if (known !== undefined) return known;
    const p = pre.get(id)!;
    if (resolving.includes(id)) {
      if (!cycleReported) {
        cycleReported = true;
        const cycle = [...resolving.slice(resolving.indexOf(id)), id];
        diags.add({
          code: 'preset.invalid',
          message: `The "when" conditions of options ${cycle.map((c) => `"${c}"`).join(' → ')} form a cycle; the option is read as inactive inside the cycle.`,
          id,
          path: `${p.decl.path}/when`,
          data: { check: 'option_cycle', cycle },
        });
      }
      return false;
    }
    let result: boolean;
    if (src.invalid.options.has(id)) result = false;
    else if (p.decl.option.when === undefined) result = true;
    else {
      resolving.push(id);
      try {
        result = evalWhen(p.decl.option.when, view, id);
      } finally {
        resolving.pop();
      }
    }
    active.set(id, result);
    return result;
  };

  for (const id of pre.keys()) Object.defineProperty(view, id, { enumerable: true, configurable: false, get: () => valueOf(id) });
  Object.freeze(view);

  const values: Record<string, OptionValue> = {};
  const info: OptionInfo[] = [];
  for (const [id, p] of pre) {
    const on = isActive(id);
    const value = on ? p.value : inactiveValue(p.decl.option);
    values[id] = value;
    info.push({ id, value, active: on, from: on ? p.from : 'inactive' });
    if (on && p.from === 'invalid_selection') {
      diags.add({
        code: 'option.invalid_selection',
        message: `The stored selection for option "${id}" is invalid (${REASON_TEXT[p.reason!]}); its default is used.`,
        id,
        path: p.decl.path,
        data: { reason: p.reason, stored: p.stored as unknown, value },
      });
    }
  }
  return { values: Object.freeze(values), info };
}

const REASON_TEXT: Record<InvalidSelectionReason, string> = {
  type: 'wrong type',
  unknown: 'a value the option does not declare',
  duplicate: 'a value selected twice',
  count: 'too few or too many selections',
  range: 'out of range, not an integer where one is required, or longer than max_length',
};

// ---------------------------------------------------------------------------------------------------- MORS Logic

/** The choice options by id, as `choice_label` / `choice_text` read them (§7.5). */
export function choiceInfo(options: readonly OptionDecl[]): Record<string, ChoiceInfo> {
  const out: Record<string, ChoiceInfo> = {};
  for (const d of options) {
    if (d.option.type !== 'choice') continue;
    const info: ChoiceInfo = { choices: d.option.choices.map((c) => ({ value: c.value, label: c.label, ...(c.text !== undefined ? { text: c.text } : {}) })) };
    if (d.option.separator !== undefined) info.separator = d.option.separator;
    Object.defineProperty(out, d.id, { value: info, enumerable: true });
  }
  return out;
}

/** What the Logic evaluator needs from a loaded preset (a `LoadedPreset` satisfies it). */
export type WhenSource = {
  options: readonly OptionDecl[];
  /** Compiled option `when`s by id (load.ts fills it); a missing one is compiled here. */
  compiled?: Pick<CompiledPreset, 'options'>;
};

/**
 * The `WhenEvaluator` backed by MORS Logic (§7): each option's compiled `when` is evaluated against `opt` (the lazy
 * view the resolver passes; Logic reads it member by member) and nothing else: no draws, no state. Run-time
 * problems (`logic.type`) go to `diags`, with the option id and the JSON pointer of its `when`. A `when` that does
 * not compile reads as false; the loader has already reported it and marked the option invalid.
 */
export function logicWhenEvaluator(src: WhenSource, diags: Diagnostics): WhenEvaluator {
  const byId = new Map(src.options.map((d) => [d.id, d]));
  const choices = choiceInfo(src.options);
  const cache = new Map<string, CompiledExpr | null>();
  const unitOf = (id: string, expr: string): CompiledExpr | null => {
    if (cache.has(id)) return cache.get(id)!;
    const path = `${byId.get(id)?.path ?? ''}/when`;
    let unit: CompiledExpr | null = src.compiled?.options.get(id) ?? null;
    if (unit === null || unit.src !== expr) {
      const r = compileExpr(expr, { id, path, check: { kind: 'option_when', isPortable: isPortableMatchPattern } });
      unit = r.ok ? r.expr : null;
    }
    cache.set(id, unit);
    return unit;
  };
  return (expr, opt, optionId) => {
    const unit = unitOf(optionId, expr);
    if (unit === null) return false;
    const r = evalExpr(unit, {
      run: createRun(0n),
      roots: { opt: opt as unknown as Value },
      turn: new MemoryStore(),
      chat: new MemoryStore(),
      picks: new MemoryStore(),
      choices,
      // §7.5: a computed matches() pattern must be portable here too (false + logic.type otherwise).
      isPortable: isPortableMatchPattern,
      id: optionId,
      path: unit.path ?? `${byId.get(optionId)?.path ?? ''}/when`,
    });
    for (const d of r.diagnostics) diags.add(d);
    return truthy(r.value);
  };
}

/** Resolves a loaded preset's options with MORS Logic deciding every `when` (§8.1 step 1). */
export function resolvePresetOptions(src: OptionSource & WhenSource, selections: Selections, diags: Diagnostics): OptionResolution {
  return resolveOptions(src, selections, logicWhenEvaluator(src, diags), diags);
}
