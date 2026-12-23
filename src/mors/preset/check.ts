// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The load-time checks of a MORS preset that need MORS Logic or the regex checker (spec §4.3, §7.8, §9.4, §10.3,
// §10.4; lead's note D-271, D-272, D-275). They run as the loader's hooks (load.ts), after the schema and the
// static checks, and compile every unit the preset holds once, so an assembler can reuse the compiled units.
//
// Templates (`checkTemplates`):
// - every block `content` is a template: parse errors, unknown roots and functions, writes to read-only roots,
//   writes to undeclared `chat` variables, `choice_label` / `choice_text` whose first argument is not a string
//   literal naming a choice option, chained comparisons, literal `matches()` patterns outside the portable
//   profile, and `source` outside a wrapper block (a block with both `source` and `content`);
// - every `when` (blocks, options, captures, transforms) is an expression that must not call `random`,
//   `weighted`, `randint`, `roll` or `pick` and must not read `turn`; an option `when` reads only `opt`; capture
//   and transform `when` read only `opt` and `chat`. A block `when` is decided before evaluation (§8.1 step 4),
//   so `source` is not bound there (rp-core reading);
// - every output tag in a transform `find` or `replace` reads only `opt`, `chat`, `global`, `char`, `user`, with
//   the same bans; control tags, empty tags and unterminated tags are load errors, and so is a tag in `find` that
//   stands where an atom may not (inside a character class, an escape, a group name or opener, or quantifier braces;
//   §10.3 rev 4, P3-16: judged by the `u` syntax, comments included; §7.1 rev 4, P3-18: in a run of three or more `{`
//   the leftmost `{{` starts the tag; regex/escape.ts `scanFindTags`);
// - option `when` conditions must not form a cycle (§4.3). The static check follows `opt.<name>` reads; any other
//   use of `opt` is itself a load error in an option `when` (§4.3 rev3, W2-3: computed members `opt[x]` are
//   `computed_option_member`, a bare `opt` as in `len(opt)` is `bare_option_root`, §4.3 rev 4), so the resolver's
//   run-time cycle guard is never reached by a valid option. One diagnostic per strongly connected component:
//   `data.cycle` is one walk through it, `data.members` every option in it;
// - every unit (block content and `when`, option `when`, capture and transform `when`, find and replace tags) gets the
//   §4.1 lint (rev 4, P3-30/D-6): `==` / `!=` between a multi-select `opt.<id>` and a string literal is a
//   `logic.type` warning at the operator, on either side (§4.1 rev 5; the old reading R4-13), and leaves the item valid.
// All of these are `logic.parse` errors (§14) with the item id, a JSON pointer and a position in the string; a
// static option cycle is `preset.invalid` with `data.check: "option_cycle"`. The item they occur in is marked
// invalid (§7.8: an item is invalid when an engine that runs the preset skips it, "a load error in one of its
// expressions or templates"): blocks are skipped, options read as inactive, captures and transforms are disabled. A `#set` with key segments into a variable declared as neither `map` nor `any`
// is a `logic.type` lint (`data.check: "set_var_type"`), as the capture `var` lint in load.ts.
//
// Patterns (`checkPatterns`, §9.4, §10.4; the profile itself is regex/portable.ts):
// - a capture pattern that does not compile is `preset.invalid` (`regex_pattern`, §14 rev3); one that compiles but is
//   outside the portable profile (rules 1–4, or not valid under `u` / newer than ES2018: `rules` holds `syntax`,
//   R15) is `preset.invalid` (`capture_not_portable`, D-275). Both disable the capture;
// - a transform `find` that does not compile (output tags replaced by one literal character, comment tags by
//   nothing) is `preset.invalid` (`regex_pattern`) and disables the transform; a find with tag errors is not
//   compiled again here (checkTemplates has reported it and disabled the transform); a transform outside the profile
//   gets `transform.not_portable` (warning) whatever its `profile` says, and still runs (D-275); a passing transform
//   declared `profile: "native"` gets `transform.not_portable` at level info (N-10.4-1);
// - `requires.transforms: "portable"` while some valid transform is not portable is `transform.not_portable`
//   (warning) at `/requires/transforms`, `data.transforms` listing them (I5/W9; §10.4: "while a valid transform
//   isn't", so an invalid transform does not count).

import type { Diagnostics, MorsDiagnostic } from './diagnostics.ts';
import type { LoadedPreset } from './load.ts';
import { compileExpr, compileTemplate, type CompiledExpr, type CompiledTemplate, type StaticContext, type StaticFacts } from './logic/index.ts';
import { lineStarts, posAt as logicPosAt } from './logic/eval.ts';
import { parseReplaceTemplate, scanFindTags, type FindTemplate, type ReplaceTemplatePart, type TagScanError } from './regex/escape.ts';
import { checkPortable, type PortableReport } from './regex/portable.ts';
import { choiceBounds } from './options.ts';

// ---------------------------------------------------------------------------------------------------- types

/** A transform `find` split into pattern text and tags; `exprs[k]` is the compiled `scan.tags[k]` (undefined for a comment tag). */
export type CompiledFind = { scan: FindTemplate; exprs: Array<CompiledExpr | undefined> };

/** A transform `replace` split into parts; `exprs[k]` is the compiled k-th part with `t: "expr"`. */
export type CompiledReplace = { parts: ReplaceTemplatePart[]; exprs: CompiledExpr[] };

/**
 * Every unit of a preset, compiled once at load. Arrays are indexed like the preset's arrays; options by id. A unit
 * that had load errors is still here, but its item is in `LoadedPreset.invalid` and must not run.
 */
export type CompiledPreset = {
  blocks: Array<{ content?: CompiledTemplate; when?: CompiledExpr }>;
  options: Map<string, CompiledExpr>;
  captures: Array<{ when?: CompiledExpr; report?: PortableReport }>;
  transforms: Array<{ when?: CompiledExpr; find?: CompiledFind; replace?: CompiledReplace; report?: PortableReport }>;
};

// ---------------------------------------------------------------------------------------------------- helpers

/** The failed portable rules of a report, as one clause: `rule 2: …; syntax: …`. */
function portableReasons(r: PortableReport): string {
  return r.reasons.map((x) => `${x.rule === 'syntax' ? 'syntax' : `rule ${x.rule}`}: ${x.message}`).join('; ');
}

/** The portable-profile test for a `matches()` pattern (no tags; Logic runs patterns with the `u` flag). */
export function isPortableMatchPattern(pattern: string): boolean {
  return checkPortable(pattern, { kind: 'capture', flags: 'u' }).portable;
}


function tagError(e: TagScanError, text: string, id: string, path: string): MorsDiagnostic {
  return { code: 'logic.parse', level: 'error', message: e.message, id, path, pos: logicPosAt(lineStarts(text), e.offset), data: { check: e.check } };
}

/** Option ids whose `when` reads them, by name (`opt.x`); `opt[x]` and a bare `opt` are load errors of their own (W2-3). */
function optionDeps(facts: StaticFacts, known: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const r of facts.reads) if (r.root === 'opt' && r.name !== undefined && known.has(r.name) && !out.includes(r.name)) out.push(r.name);
  return out;
}

/** Strongly connected components with a cycle (size > 1, or a self-loop), in the order of their first member. */
function cycles(nodes: readonly string[], edges: ReadonlyMap<string, readonly string[]>): string[][] {
  let next = 0;
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const out: string[][] = [];
  const visit = (v: string): void => {
    index.set(v, next);
    low.set(v, next);
    next++;
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v) ?? []) {
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || (edges.get(v) ?? []).includes(v)) out.push(nodes.filter((n) => comp.includes(n)));
    }
  };
  for (const n of nodes) if (!index.has(n)) visit(n);
  return out.sort((a, b) => nodes.indexOf(a[0]!) - nodes.indexOf(b[0]!));
}

/** The shortest walk from the component's first member back to itself, following `when` reads (BFS). */
function cyclePath(comp: readonly string[], edges: ReadonlyMap<string, readonly string[]>): string[] {
  const start = comp[0]!;
  const prev = new Map<string, string>();
  const queue: string[] = [start];
  while (queue.length > 0) {
    const v = queue.shift()!;
    for (const w of edges.get(v) ?? []) {
      if (!comp.includes(w)) continue;
      if (w === start) {
        const path = [start];
        for (let x: string | undefined = v; x !== undefined && x !== start; x = prev.get(x)) path.splice(1, 0, x);
        return [...path, start];
      }
      if (!prev.has(w)) {
        prev.set(w, v);
        queue.push(w);
      }
    }
  }
  return [start, start];
}

// ---------------------------------------------------------------------------------------------------- templates

/** The Logic checks of §4.3 and §7.8 (see the header). Fills `loaded.compiled`. */
export function checkTemplates(loaded: LoadedPreset, diags: Diagnostics): void {
  const { preset } = loaded;
  const chatVars = [...loaded.variables.chat.keys()];
  const choiceOptions = loaded.options.filter((d) => d.option.type === 'choice').map((d) => d.id);
  // §4.1 (rev 4): multi-select options for the equality lint. Rev 5 states the old reading R4-13: "A choice option is
  // multi-select when its `max` (declared, or the default `max(1, min)`) is above 1, whether or not the option is
  // valid" (an invalid one: `choice_range`).
  const multiOptions = loaded.options.filter((d) => d.option.type === 'choice' && choiceBounds(d.option).max > 1).map((d) => d.id);
  const compiled: CompiledPreset = { blocks: [], options: new Map(), captures: [], transforms: [] };
  loaded.compiled = compiled;

  /** Reports the diagnostics of one unit and returns whether it had errors. */
  const report = (list: MorsDiagnostic[]): boolean => {
    for (const d of list) diags.add(d);
    return list.some((d) => d.level === 'error');
  };
  // `at`: the expression is a tag inside a longer text (find, replace); positions are reported in that text.
  const expr = (
    src: string,
    kind: StaticContext['kind'],
    id: string,
    path: string,
    extra: Partial<StaticContext> = {},
    at?: { offset: number; lineStarts: number[] },
  ): { unit: CompiledExpr; bad: boolean } => {
    const r = compileExpr(src, { id, path, ...(at ? { at } : {}), check: { kind, choiceOptions, multiOptions, isPortable: isPortableMatchPattern, ...(kind === 'condition' ? { wrapper: false } : {}), ...extra } });
    return { unit: r.expr, bad: report(r.diagnostics) };
  };

  // Blocks: content (a template) and when (a condition).
  preset.blocks.forEach((b, i) => {
    const unit: CompiledPreset['blocks'][number] = {};
    compiled.blocks[i] = unit;
    let bad = false;
    if (b.when !== undefined) {
      const r = expr(b.when, 'condition', b.id, `/blocks/${i}/when`);
      unit.when = r.unit;
      bad ||= r.bad;
    }
    if (b.content !== undefined) {
      const path = `/blocks/${i}/content`;
      const r = compileTemplate(b.content, {
        id: b.id,
        path,
        check: { kind: 'template', chatVars, choiceOptions, multiOptions, wrapper: b.source !== undefined, isPortable: isPortableMatchPattern },
      });
      unit.content = r.template;
      bad = report(r.diagnostics) || bad;
      setTypeLints(loaded, r.template.facts, b.id, path, diags);
    }
    if (bad) loaded.invalid.blocks.add(i);
  });

  // Options: `when` reads opt only; the reads by name form a graph that must be acyclic.
  const known = new Set(loaded.options.map((d) => d.id));
  const deps = new Map<string, string[]>();
  for (const decl of loaded.options) {
    const when = decl.option.when;
    if (decl.blockToggle || when === undefined) continue;
    const r = expr(when, 'option_when', decl.id, `${decl.path}/when`);
    compiled.options.set(decl.id, r.unit);
    if (r.bad) loaded.invalid.options.add(decl.id);
    deps.set(decl.id, optionDeps(r.unit.facts, known));
  }
  const order = loaded.options.map((d) => d.id);
  for (const cycle of cycles(order, deps)) {
    const shown = cyclePath(cycle, deps);
    const first = loaded.optionById.get(cycle[0]!)!;
    const read = compiled.options.get(first.id)!.facts.reads.find((x) => x.root === 'opt' && x.name === shown[1]);
    diags.add({
      code: 'preset.invalid',
      message: `The "when" conditions of options ${shown.map((c) => `"${c}"`).join(' → ')} form a cycle; options on it read as inactive.`,
      id: first.id,
      path: `${first.path}/when`,
      ...(read ? { pos: read.pos } : {}),
      data: { check: 'option_cycle', cycle: shown, members: cycle },
    });
    for (const id of cycle) loaded.invalid.options.add(id);
  }

  // Captures: when reads opt and chat.
  (preset.captures ?? []).forEach((c, i) => {
    const unit: CompiledPreset['captures'][number] = {};
    compiled.captures[i] = unit;
    if (c.when === undefined) return;
    const r = expr(c.when, 'capture_when', c.id, `/captures/${i}/when`);
    unit.when = r.unit;
    if (r.bad) loaded.invalid.captures.add(i);
  });

  // Transforms: when, and the output tags of find and replace.
  (preset.transforms ?? []).forEach((t, i) => {
    const unit: CompiledPreset['transforms'][number] = {};
    compiled.transforms[i] = unit;
    let bad = false;
    if (t.when !== undefined) {
      const r = expr(t.when, 'transform_when', t.id, `/transforms/${i}/when`);
      unit.when = r.unit;
      bad ||= r.bad;
    }
    const findPath = `/transforms/${i}/find`;
    const scan = scanFindTags(t.find);
    for (const e of scan.errors) bad = report([tagError(e, t.find, t.id, findPath)]) || bad;
    const findStarts = lineStarts(t.find);
    const findExprs: Array<CompiledExpr | undefined> = scan.tags.map((tag) => {
      if (tag.kind !== 'output') return undefined;
      const r = expr(tag.expr, 'transform', t.id, findPath, {}, { offset: tag.exprOffset, lineStarts: findStarts });
      bad ||= r.bad;
      return r.unit;
    });
    unit.find = { scan, exprs: findExprs };
    const replace = t.replace ?? '';
    const replacePath = `/transforms/${i}/replace`;
    const rt = parseReplaceTemplate(replace);
    for (const e of rt.errors) bad = report([tagError(e, replace, t.id, replacePath)]) || bad;
    const replaceExprs: CompiledExpr[] = [];
    const replaceStarts = lineStarts(replace);
    for (const part of rt.parts) {
      if (part.t !== 'expr') continue;
      const r = expr(part.tag.expr, 'transform', t.id, replacePath, {}, { offset: part.tag.exprOffset, lineStarts: replaceStarts });
      bad ||= r.bad;
      replaceExprs.push(r.unit);
    }
    unit.replace = { parts: rt.parts, exprs: replaceExprs };
    if (bad) loaded.invalid.transforms.add(i);
  });
}

/** `#set` with key segments into a declared variable that is neither a map nor `any` (§7.1, §9.2): a lint. */
function setTypeLints(loaded: LoadedPreset, facts: StaticFacts, id: string, path: string, diags: Diagnostics): void {
  for (const w of facts.writes) {
    if (w.keys.length === 0) continue;
    const v = loaded.variables[w.scope].get(w.name);
    if (!v || v.type === undefined || v.type === 'any' || v.type === 'map') continue;
    diags.add({
      code: 'logic.type',
      message: `This writes into ${w.scope}.${w.name}.${w.keys.join('.')}, but ${w.scope} variable "${w.name}" is declared as ${v.type}, not a map.`,
      id,
      path,
      pos: w.pos,
      data: { check: 'set_var_type', type: v.type },
    });
  }
}

// ---------------------------------------------------------------------------------------------------- patterns

/** The regex checks of §9.4 and §10.4 (see the header). */
export function checkPatterns(loaded: LoadedPreset, diags: Diagnostics): void {
  const { preset } = loaded;
  const compiled = loaded.compiled;

  (preset.captures ?? []).forEach((c, i) => {
    const r = checkPortable(c.pattern, { kind: 'capture', flags: c.flags ?? '' });
    if (compiled?.captures[i]) compiled.captures[i]!.report = r;
    const path = `/captures/${i}/pattern`;
    if (!r.valid) {
      diags.add({
        code: 'preset.invalid',
        message: `The pattern of capture "${c.id}" is not a valid ECMAScript pattern: ${[...r.flagErrors, ...r.tagErrors, r.syntaxError].filter(Boolean).join('; ')}.`,
        id: c.id,
        path,
        data: { check: 'regex_pattern' },
      });
      loaded.invalid.captures.add(i);
      return;
    }
    if (!r.portable) {
      diags.add({
        code: 'preset.invalid',
        message: `The pattern of capture "${c.id}" is outside the portable profile (${portableReasons(r)}); captures must be portable.`,
        id: c.id,
        path,
        ...(r.reasons[0]?.offset !== undefined ? { pos: logicPosAt(lineStarts(c.pattern), r.reasons[0].offset) } : {}),
        data: { check: 'capture_not_portable', rules: r.reasons.map((x) => x.rule) },
      });
      loaded.invalid.captures.add(i);
    }
  });

  const reports: PortableReport[] = [];
  (preset.transforms ?? []).forEach((t, i) => {
    const r = checkPortable(t.find, { kind: 'transform', flags: t.flags ?? 'g' });
    reports[i] = r;
    if (compiled?.transforms[i]) compiled.transforms[i]!.report = r;
    const path = `/transforms/${i}/find`;
    // Tag errors are reported by checkTemplates (logic.parse) and disable the transform; with a misplaced tag left in
    // the text the compile check means nothing, so only flag errors and a tag-free pattern that doesn't compile are
    // reported here (one mistake, one error).
    if (r.flagErrors.length > 0 || (r.syntaxError !== undefined && r.tagErrors.length === 0)) {
      diags.add({
        code: 'preset.invalid',
        message: `The find pattern of transform "${t.id}" is not a valid ECMAScript pattern: ${[...r.flagErrors, r.tagErrors.length === 0 ? r.syntaxError : undefined].filter(Boolean).join('; ')}.`,
        id: t.id,
        path,
        data: { check: 'regex_pattern' },
      });
      loaded.invalid.transforms.add(i);
      return;
    }
    // §10.4 (rev 4, R3-17): every transform that fails the portable checks is reported, valid or not, "except one
    // whose `find` cannot be checked: a tag where an atom may not stand, a control, empty or unterminated tag, or a
    // pattern that does not compile". A transform invalid for another reason (its `when`, a duplicate id) keeps its
    // report.
    if (!r.valid) return;
    if (!r.portable || t.profile === 'native') {
      const message = !r.portable
        ? `Transform "${t.id}" is outside the portable profile (${portableReasons(r)}); engines may refuse it.`
        : `Transform "${t.id}" is declared native but passes the portable checks.`;
      diags.add({
        code: 'transform.not_portable',
        // §10.4: `profile: "native"` on a passing transform is allowed (info).
        ...(r.portable ? { level: 'info' as const } : {}),
        message,
        id: t.id,
        // §14 (rev 4, P3-31): the `find` string for a pattern problem. §14 rev 5 (P4-12): "the `profile` member for
        // the info-level `transform.not_portable` (a passing transform declared `native`)".
        path: !r.portable ? path : `/transforms/${i}/profile`,
        ...(r.reasons[0]?.offset !== undefined ? { pos: logicPosAt(lineStarts(t.find), r.reasons[0].offset) } : {}),
        data: { portable: r.portable, rules: r.reasons.map((x) => x.rule), ...(t.profile !== undefined ? { declared: t.profile } : {}) },
      });
    }
  });

  // I5/W9: the preset says its transforms are portable while some valid one is not (§10.4). Built after
  // the loop: checkTemplates and the loop above have marked every invalid transform by now.
  const notPortable = (preset.transforms ?? []).filter((t, i) => !reports[i]!.portable && !loaded.invalid.transforms.has(i)).map((t) => t.id);
  if (preset.requires?.transforms === 'portable' && notPortable.length > 0) {
    const one = notPortable.length === 1;
    diags.add({
      code: 'transform.not_portable',
      message: `requires.transforms is "portable", but ${one ? 'transform' : 'transforms'} ${notPortable.map((id) => `"${id}"`).join(', ')} ${one ? 'is' : 'are'} not portable.`,
      path: '/requires/transforms',
      data: { requires: 'portable', transforms: notPortable },
    });
  }
}
