// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Public entry points of MORS Logic (MORS Preset 0.1 spec §7, vendored at MORS ca59428, revision 3; lead's note D-272).
//
// - compileTemplate(src, opts): tag scan, whitespace rules, node tree, load errors (`logic.parse`) and the
//   template's static facts.
// - compileExpr(src, opts): the same for a `when` condition (one expression, no tags).
// - checkStatic(facts, ctx): the load-time checks that need the preset around the template (§7.8): random
//   functions and `turn` reads in conditions and transform tags, the roots each kind of condition may read,
//   any use of `opt` other than `opt.<id>` in an option `when` (§4.3 rev3, W2-3: a computed member `opt[x]` at
//   its `[`, a bare `opt` as in `len(opt)` at the token after it; reading R3-1), writes to undeclared chat variables, `choice_label` / `choice_text` ids that name no choice option,
//   `source` outside wrappers, literal `matches()` patterns that are not portable (§10.4). A literal pattern with
//   lookaround, backreferences (§7.5, item N-7.5-1) or a braced number above 1,000 (§7.5 rev3, N-7.5-4) is already
//   a parse error.
// - evalTemplate(template, env) / evalExpr(expr, env): evaluation with the shared draw stream and limits.
// Name substitution in data (§6.4) is not done here: it is applied to data before it becomes a root value.

import type { MorsDiagnostic, MorsPos } from '../diagnostics.ts';
import { evalExpression, evalNodes, lineStarts, posAt, type EvalResult, type LogicEnv } from './eval.ts';
import { parseExpression, RANDOM_FUNCTIONS, type Expr, type ParseError, type Seg } from './parse.ts';
import { applyWhitespace, buildTree, scan, type TNode } from './scan.ts';
import type { Value } from './values.ts';

export { createRun, LIMITS, MemoryStore, type DrawRecord, type EvalResult, type LogicEnv, type LogicRun, type PickRecord, type ReadRecord, type RootName, type Store, type WriteRecord } from './eval.ts';
export { FUNCTION_ARITY, translatePattern, type ChoiceInfo } from './functions.ts';
export { MAX_DEPTH, RANDOM_FUNCTIONS, RESERVED, ROOTS } from './parse.ts';
export { drawU, parseSeed, seedHex, splitmix64 } from './rng.ts';
export {
  asNumber,
  canonicalText,
  equals,
  fitsType,
  fromJson,
  isMap,
  isNumericString,
  keysByUtf16,
  outputText,
  truthy,
  type Value,
  type ValueMap,
  type VarType,
} from './values.ts';

/** What a compiled unit reads, writes and calls, found statically (positions are in the unit's source). */
export type StaticFacts = {
  /**
   * Root reads; `name` is the first member (`chat.mood` → mood) when it is a plain `.name`; `computed` is the
   * position of the first segment when it is an index (`opt[x]`); `bare` is the position of the token after the
   * root when the root has no member or index at all (`len(opt)`; the end of the source when the root is last).
   */
  reads: Array<{ root: string; name?: string; computed?: MorsPos; bare?: MorsPos; pos: MorsPos }>;
  /** `#set` targets. */
  writes: Array<{ scope: 'turn' | 'chat'; name: string; keys: string[]; pos: MorsPos }>;
  /** Calls to random functions (`random`, `weighted`, `randint`, `roll`, `pick`). */
  random: Array<{ fn: string; pos: MorsPos }>;
  /** Option ids named by `choice_label` / `choice_text` (string literals). */
  choiceRefs: Array<{ fn: 'choice_label' | 'choice_text'; option: string; pos: MorsPos }>;
  /** Literal `matches()` patterns. */
  patterns: Array<{ pattern: string; pos: MorsPos }>;
  /** Functions called (distinct, first-call order). */
  functions: string[];
};

/** A compiled template. Run it only when `compileTemplate` returned ok. */
export type CompiledTemplate = {
  src: string;
  nodes: TNode[];
  facts: StaticFacts;
  lineStarts: number[];
  id?: string;
  path?: string;
};

/** A compiled expression (a `when` condition). */
export type CompiledExpr = {
  src: string;
  expr: Expr;
  facts: StaticFacts;
  lineStarts: number[];
  id?: string;
  path?: string;
};

/** Where a unit sits and how it is used; `check` runs checkStatic as part of compiling. */
export type CompileOptions = {
  id?: string;
  path?: string;
  check?: StaticContext;
  /**
   * compileExpr only: where `src` sits inside a longer text (a tag inside a transform's `find` or `replace`), so that
   * positions are reported in that text: the offset of `src[0]` and the text's line starts (lineStarts()).
   */
  at?: { offset: number; lineStarts: number[] };
};

/**
 * What kind of unit is checked and what the preset declares.
 * - `template`: block content (may draw, read `turn`, write `turn` / declared `chat`).
 * - `condition`: a block `when` (no random functions, no `turn`).
 * - `option_when`: an option `when` (reads `opt` only, and only as `opt.<id>`: no computed member, no bare `opt`).
 * - `capture_when`, `transform_when`: read `opt` and `chat` only.
 * - `transform`: an output tag in a transform's `find` / `replace` (reads `opt`, `chat`, `global`, `char`, `user`).
 */
export type StaticContext = {
  kind: 'template' | 'condition' | 'option_when' | 'capture_when' | 'transform_when' | 'transform';
  /** Declared chat variable names; when given, writes to other chat variables are errors. */
  chatVars?: Iterable<string>;
  /** Ids of choice options; when given, `choice_label` / `choice_text` must name one. */
  choiceOptions?: Iterable<string>;
  /** Whether `source` may be read (a wrapper block's content). Default: allowed. */
  wrapper?: boolean;
  /** The portable-profile check (§10.4); when given, literal `matches()` patterns must pass it. */
  isPortable?: (pattern: string) => boolean;
};

const ALLOWED_ROOTS: Partial<Record<StaticContext['kind'], ReadonlySet<string>>> = {
  option_when: new Set(['opt']),
  capture_when: new Set(['opt', 'chat']),
  transform_when: new Set(['opt', 'chat']),
  transform: new Set(['opt', 'chat', 'global', 'char', 'user']),
};

function emptyFacts(): StaticFacts {
  return { reads: [], writes: [], random: [], choiceRefs: [], patterns: [], functions: [] };
}

function collectExpr(e: Expr, facts: StaticFacts, at: (o: number) => MorsPos): void {
  const segs = (ss: Seg[]): void => {
    for (const s of ss) if (s.kind === 'index') collectExpr(s.index, facts, at);
  };
  switch (e.k) {
    case 'lit':
    case 'too_deep':
      return;
    case 'list':
      e.items.forEach((x) => collectExpr(x, facts, at));
      return;
    case 'path': {
      if (!e.local) {
        const first = e.segs[0];
        const r: StaticFacts['reads'][number] = { root: e.root, pos: at(e.pos) };
        if (first && first.kind === 'member') r.name = first.name;
        else if (first && first.kind === 'index') r.computed = at(first.pos);
        else if (!first && e.next !== undefined) r.bare = at(e.next);
        facts.reads.push(r);
      }
      segs(e.segs);
      return;
    }
    case 'post':
      collectExpr(e.base, facts, at);
      segs(e.segs);
      return;
    case 'call': {
      if (!facts.functions.includes(e.fn)) facts.functions.push(e.fn);
      if (RANDOM_FUNCTIONS.has(e.fn)) facts.random.push({ fn: e.fn, pos: at(e.pos) });
      const a0 = e.args[0];
      if ((e.fn === 'choice_label' || e.fn === 'choice_text') && a0 && a0.k === 'lit' && typeof a0.value === 'string') {
        facts.choiceRefs.push({ fn: e.fn, option: a0.value, pos: at(a0.pos) });
      }
      const a1 = e.args[1];
      if (e.fn === 'matches' && a1 && a1.k === 'lit' && typeof a1.value === 'string') facts.patterns.push({ pattern: a1.value, pos: at(a1.pos) });
      e.args.forEach((x) => collectExpr(x, facts, at));
      return;
    }
    case 'neg':
    case 'not':
      collectExpr(e.e, facts, at);
      return;
    case 'arith':
      collectExpr(e.first, facts, at);
      e.rest.forEach((x) => collectExpr(x, facts, at));
      return;
    case 'concat':
    case 'and':
    case 'or':
      e.parts.forEach((x) => collectExpr(x, facts, at));
      return;
    case 'cmp':
      collectExpr(e.l, facts, at);
      collectExpr(e.r, facts, at);
      return;
    case 'tern':
      collectExpr(e.c, facts, at);
      collectExpr(e.a, facts, at);
      collectExpr(e.b, facts, at);
      return;
  }
}

function collectNodes(nodes: TNode[], facts: StaticFacts, at: (o: number) => MorsPos): void {
  for (const n of nodes) {
    switch (n.k) {
      case 'text':
      case 'too_deep':
        break;
      case 'out':
        collectExpr(n.expr, facts, at);
        break;
      case 'if':
        for (const b of n.branches) {
          collectExpr(b.cond, facts, at);
          collectNodes(b.body, facts, at);
        }
        if (n.otherwise) collectNodes(n.otherwise, facts, at);
        break;
      case 'each':
        collectExpr(n.list, facts, at);
        collectNodes(n.body, facts, at);
        break;
      case 'set':
        facts.writes.push({ scope: n.target.scope, name: n.target.name, keys: n.target.keys, pos: at(n.target.pos) });
        collectExpr(n.value, facts, at);
        break;
      case 'setblock':
        facts.writes.push({ scope: n.target.scope, name: n.target.name, keys: n.target.keys, pos: at(n.target.pos) });
        collectNodes(n.body, facts, at);
        break;
    }
  }
}

function parseDiag(e: ParseError, starts: number[], opts: CompileOptions): MorsDiagnostic {
  const d: MorsDiagnostic = { code: 'logic.parse', level: 'error', message: sentence(e.message), pos: posAt(starts, e.offset) };
  if (opts.id !== undefined) d.id = opts.id;
  if (opts.path !== undefined) d.path = opts.path;
  return d;
}

/** One sentence: a capital first letter (not when it starts with a function name, `lower()`), a final full stop. */
function sentence(s: string): string {
  const t = /^[a-z_][a-z0-9_]*\(/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1);
  return /[.!?]$/.test(t) ? t : t + '.';
}

/**
 * The load-time checks of §7.8 that depend on where a unit is used and on the preset's declarations. Returns
 * `logic.parse` diagnostics (empty when the unit passes).
 */
export function checkStatic(facts: StaticFacts, ctx: StaticContext, where: { id?: string; path?: string } = {}): MorsDiagnostic[] {
  const out: MorsDiagnostic[] = [];
  const err = (pos: MorsPos, message: string, check: string): void => {
    const d: MorsDiagnostic = { code: 'logic.parse', level: 'error', message, pos, data: { check } };
    if (where.id !== undefined) d.id = where.id;
    if (where.path !== undefined) d.path = where.path;
    out.push(d);
  };
  const condition = ctx.kind !== 'template';
  if (condition) {
    for (const r of facts.random) err(r.pos, `${r.fn}() is not allowed here: conditions and transform tags must not draw.`, 'random_in_condition');
    for (const r of facts.reads) if (r.root === 'turn') err(r.pos, 'turn is not readable here: conditions and transform tags must not read turn variables.', 'turn_in_condition');
  }
  const allowed = ALLOWED_ROOTS[ctx.kind];
  if (allowed) {
    for (const r of facts.reads) {
      if (!allowed.has(r.root) && r.root !== 'turn') err(r.pos, `${r.root} is not readable here; only ${[...allowed].join(', ')}.`, 'root_not_allowed');
    }
  }
  if (ctx.kind === 'option_when') {
    for (const r of facts.reads) {
      if (r.root === 'opt' && r.computed) err(r.computed, 'an option when reads other options only as opt.<id>; computed members (opt[x]) are not allowed.', 'computed_option_member');
      // §4.3 (rev3, W2-3): `opt` alone (`len(opt)`, `'a' in opt`) is a load error too, because the order of the
      // options must be known before anything runs. Reading R3-1: reported at the token after `opt` (the token an
      // option `when` cannot accept there, as with the `[` of `opt[x]`), or at the end of the source when `opt`
      // is last (§14 end-of-input rule); one diagnostic per occurrence.
      // `(opt).a` is accepted: the parser folds a parenthesised name into a path, so it parses as `opt.a`, a named
      // member whose dependency is known statically (part of reading R3-1; feedback R3-1 and P3 item on it).
      if (r.root === 'opt' && r.bare) err(r.bare, 'an option when reads other options only as opt.<id>; opt alone (as in len(opt)) is not allowed.', 'bare_option_root');
    }
  }
  if (ctx.wrapper === false) for (const r of facts.reads) if (r.root === 'source') err(r.pos, 'source is only bound in wrapper blocks (a block with both source and content).', 'source_outside_wrapper');
  if (ctx.chatVars) {
    const declared = new Set(ctx.chatVars);
    for (const w of facts.writes) if (w.scope === 'chat' && !declared.has(w.name)) err(w.pos, `chat.${w.name} is not a declared chat variable.`, 'undeclared_chat_variable');
  }
  if (ctx.choiceOptions) {
    const ids = new Set(ctx.choiceOptions);
    for (const c of facts.choiceRefs) if (!ids.has(c.option)) err(c.pos, `${c.fn}(): '${c.option}' is not a choice option.`, 'not_a_choice_option');
  }
  if (ctx.isPortable) {
    for (const p of facts.patterns) if (!ctx.isPortable(p.pattern)) err(p.pos, 'matches() pattern is not portable (§10.4).', 'pattern_not_portable');
  }
  return out;
}

/**
 * checkStatic, less a `pattern_not_portable` error on a literal pattern that already has a parse error (a pattern
 * that does not compile, or uses lookaround or backreferences, is reported once).
 */
function staticChecks(parsed: readonly MorsDiagnostic[], facts: StaticFacts, ctx: StaticContext, where: { id?: string; path?: string }): MorsDiagnostic[] {
  const taken = new Set(parsed.map((d) => d.pos?.offset));
  return checkStatic(facts, ctx, where).filter((d) => !((d.data as { check?: string } | undefined)?.check === 'pattern_not_portable' && taken.has(d.pos?.offset)));
}

/** Compiles a template: scan, whitespace rules, tree, parse errors, facts, and (with `opts.check`) checkStatic. */
export function compileTemplate(src: string, opts: CompileOptions = {}): { ok: boolean; template: CompiledTemplate; diagnostics: MorsDiagnostic[] } {
  const starts = lineStarts(src);
  const scanned = scan(src);
  const tree = buildTree(applyWhitespace(scanned.toks), { locals: new Set() });
  const errors = [...scanned.errors, ...tree.errors].sort((a, b) => a.offset - b.offset);
  const diagnostics = errors.map((e) => parseDiag(e, starts, opts));
  const facts = emptyFacts();
  collectNodes(tree.nodes, facts, (o) => posAt(starts, o));
  if (opts.check) diagnostics.push(...staticChecks(diagnostics, facts, opts.check, opts));
  const template: CompiledTemplate = { src, nodes: tree.nodes, facts, lineStarts: starts };
  if (opts.id !== undefined) template.id = opts.id;
  if (opts.path !== undefined) template.path = opts.path;
  return { ok: diagnostics.length === 0, template, diagnostics };
}

/** Compiles one expression (a `when` condition). */
export function compileExpr(src: string, opts: CompileOptions = {}): { ok: boolean; expr: CompiledExpr; diagnostics: MorsDiagnostic[] } {
  const starts = opts.at?.lineStarts ?? lineStarts(src);
  const r = parseExpression(src, opts.at?.offset ?? 0, { locals: new Set() });
  const diagnostics = r.errors.sort((a, b) => a.offset - b.offset).map((e) => parseDiag(e, starts, opts));
  const node: Expr = r.expr ?? { k: 'lit', value: null, pos: 0 };
  const facts = emptyFacts();
  collectExpr(node, facts, (o) => posAt(starts, o));
  if (opts.check) diagnostics.push(...staticChecks(diagnostics, facts, opts.check, opts));
  const expr: CompiledExpr = { src, expr: node, facts, lineStarts: starts };
  if (opts.id !== undefined) expr.id = opts.id;
  if (opts.path !== undefined) expr.path = opts.path;
  return { ok: diagnostics.length === 0, expr, diagnostics };
}

function withWhere<T extends { id?: string; path?: string }>(unit: T, env: LogicEnv): LogicEnv {
  if (env.id !== undefined || env.path !== undefined || (unit.id === undefined && unit.path === undefined)) return env;
  const e: LogicEnv = { ...env };
  if (unit.id !== undefined) e.id = unit.id;
  if (unit.path !== undefined) e.path = unit.path;
  return e;
}

/**
 * Evaluates a compiled template. On success the template's turn/chat writes and picks are in the env's stores;
 * when a limit is hit (`limitHit`), the output is "" and nothing was written, but the draws taken stay taken.
 */
export function evalTemplate(template: CompiledTemplate, env: LogicEnv): EvalResult {
  return evalNodes(template, template.nodes, withWhere(template, env));
}

/** Evaluates a compiled condition. */
export function evalExpr(expr: CompiledExpr, env: LogicEnv): EvalResult & { value: Value } {
  return evalExpression(expr, expr.expr, withWhere(expr, env));
}
