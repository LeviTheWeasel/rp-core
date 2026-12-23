// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The expression parser of MORS Logic (MORS Preset 0.1 spec §7.2, §7.3, §7.5, §7.8, revision MORS 7d8c3aa; lead's
// note D-272). It turns the text of one tag (or a `when` condition) into an AST with source offsets and reports
// load-time errors: syntax, chained comparisons, bad string escapes (`\u{…}` with other than 1–6 hex digits,
// outside 0..10FFFF, surrogates; item N-7.2-1), unknown roots, unknown functions, wrong arity, and `choice_label`
// / `choice_text` whose option id is not a string literal. The precedence ladder is §7.2's: ternary < or < and <
// not < comparison < `~` < `+ -` < `* / %` < unary minus < postfix < primary. Postfix (`.name`, `[expr]`)
// applies to names, calls, lists and parenthesised expressions, not to literals: `1.x` and `'abc'[0]` are parse
// errors at the `.` or `[` (§7.2, item G27; the position is an rp-core reading).
//
// After `.` a member name may be a reserved word (`opt.in`; a reading, feedback item). Sums, products,
// concatenations and `and`/`or` are n-ary chains, so a long chain is not deep; the nesting depth counts what §7.8
// (rev 4, D-4) lists: parentheses, list and index brackets, call arguments, ternary branches, and the operand of a
// prefix `-` or `not`; an expression nested deeper than 64 parses to a `too_deep` node that fails with `logic.limit` when it is
// evaluated, as §7.8 makes limits runtime errors. `matches()` patterns given as a literal must compile as an
// ECMAScript pattern with the `u` flag (the flag `matches` runs with), must use no lookaround and no
// backreferences (§7.5, item N-7.5-1), no number above 1,000 in a braced quantifier (§7.5 rev3, N-7.5-4) and no
// product above 1,000 along a chain of nested braced quantifiers (§7.5 rev 4, D-RE2; functions.ts repeatCountError);
// the §10.4 portable check of a literal pattern is checkStatic's. End-of-input errors point just after the last
// character that is not whitespace (§14 rev 4, P3-11).

import { compileError, FUNCTION_ARITY, translatePattern } from './functions.ts';
import type { Value } from './values.ts';

/** The roots of §7.3. */
export const ROOTS: ReadonlySet<string> = new Set([
  'opt',
  'turn',
  'chat',
  'global',
  'char',
  'user',
  'card',
  'persona',
  'gen',
  'model',
  'history',
  'time',
  'group',
  'source',
]);

/** Reserved words (§7.2). */
export const RESERVED: ReadonlySet<string> = new Set(['and', 'or', 'not', 'in', 'true', 'false', 'null']);

/** The random functions (§7.7), forbidden in conditions and transform tags (§7.8). */
export const RANDOM_FUNCTIONS: ReadonlySet<string> = new Set(['random', 'weighted', 'randint', 'roll', 'pick']);

/** The nesting limit of §7.8, used for template tags and expressions separately. */
export const MAX_DEPTH = 64;

export type CmpOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'not in';
export type ArithOp = '+' | '-' | '*' | '/' | '%';

/** One step of a path after its root. */
export type Seg = { kind: 'member'; name: string; pos: number } | { kind: 'index'; index: Expr; pos: number };

/** An expression node; `pos` is a UTF-16 offset into the template (or condition) source. */
export type Expr =
  | { k: 'lit'; value: Value; pos: number }
  | { k: 'list'; items: Expr[]; pos: number }
  /**
   * A name and its member/index chain. `local` = a loop variable or `loop`, not a §7.3 root. `next` (roots only) is
   * the offset of the token right after the name (the end-of-input offset when the name is last): where a bare
   * `opt` in an option `when` is reported (§4.3).
   */
  | { k: 'path'; root: string; local: boolean; segs: Seg[]; pos: number; next?: number }
  /** A member/index chain on something that is not a name (a call, a literal, a parenthesis). */
  | { k: 'post'; base: Expr; segs: Seg[]; pos: number }
  | { k: 'call'; fn: string; args: Expr[]; pos: number }
  | { k: 'neg'; e: Expr; pos: number }
  | { k: 'not'; e: Expr; pos: number }
  /** Left-associative chain: `first op1 rest[0] op2 rest[1] …` (sum, product). */
  | { k: 'arith'; first: Expr; ops: ArithOp[]; rest: Expr[]; pos: number; opPos: number[] }
  | { k: 'concat'; parts: Expr[]; pos: number }
  | { k: 'cmp'; op: CmpOp; l: Expr; r: Expr; pos: number }
  | { k: 'and'; parts: Expr[]; pos: number }
  | { k: 'or'; parts: Expr[]; pos: number }
  | { k: 'tern'; c: Expr; a: Expr; b: Expr; pos: number }
  /** An expression nested deeper than MAX_DEPTH: evaluating it is a `logic.limit`. */
  | { k: 'too_deep'; pos: number };

/** A load-time error found while parsing (offset into the source). */
/**
 * A load error of the parser. `rule` marks a static-rule error (§7.8: an unknown root or function, wrong arity, a
 * write to a read-only root, a `choice_label` / `choice_text` without a literal id, a `matches()` literal that is
 * not allowed): the text parsed. Without it the error is a syntax error: the text does not parse (§13; §7.8 rev 5 defines parse
 * errors as "text that the grammar of 7.2, or the tag syntax and nesting of 7.1, rejects": the old reading R4-1 is
 * now the text).
 */
export type ParseError = { message: string; offset: number; rule?: true };

type Tok =
  | { t: 'num'; v: number; pos: number }
  | { t: 'str'; v: string; pos: number }
  | { t: 'name'; v: string; pos: number }
  | { t: 'kw'; v: string; pos: number }
  | { t: 'op'; v: string; pos: number }
  | { t: 'eof'; pos: number };

class Fail extends Error {
  constructor(
    readonly offset: number,
    message: string,
  ) {
    super(message);
  }
}

class TooDeep extends Error {
  constructor(readonly offset: number) {
    super('too deep');
  }
}

const OPS2 = ['==', '!=', '<=', '>='];
const OPS1 = '<>+-*/%~?:()[],.=';

const NUMBER = /[0-9]+(\.[0-9]+)?/y;
const NAME = /[A-Za-z][A-Za-z0-9_]*/y;
const U_ESCAPE = /u\{([0-9A-Fa-f]*)\}/y;

/** Tokenizes `src` (whose first character sits at `base` in the whole source). */
function tokenize(src: string, base: number): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const pos = base + i;
    if (c >= '0' && c <= '9') {
      NUMBER.lastIndex = i;
      const m = NUMBER.exec(src) as RegExpExecArray;
      const v = Number(m[0]);
      if (!Number.isFinite(v)) throw new Fail(pos, 'number literal is too large');
      toks.push({ t: 'num', v, pos });
      i += m[0].length;
      continue;
    }
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')) {
      NAME.lastIndex = i;
      const m = NAME.exec(src) as RegExpExecArray;
      toks.push(RESERVED.has(m[0]) ? { t: 'kw', v: m[0], pos } : { t: 'name', v: m[0], pos });
      i += m[0].length;
      continue;
    }
    if (c === "'" || c === '"') {
      const { value, end } = readString(src, i, base);
      toks.push({ t: 'str', v: value, pos });
      i = end;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (OPS2.includes(two)) {
      toks.push({ t: 'op', v: two, pos });
      i += 2;
      continue;
    }
    if (OPS1.includes(c)) {
      toks.push({ t: 'op', v: c, pos });
      i++;
      continue;
    }
    throw new Fail(pos, `unexpected character ${JSON.stringify(c)}`);
  }
  // §14 (rev4, P3-11): an error at the end of an expression points just after its last character that is not
  // whitespace, so trailing whitespace (`"opt "`, `"1 + "`) does not move the end-of-input position. Whitespace is the
  // tokenizer's own test above; an all-whitespace source ends at `base`.
  let end = src.length;
  while (end > 0 && /\s/.test(src[end - 1] as string)) end--;
  toks.push({ t: 'eof', pos: base + end });
  return toks;
}

/** Reads a string literal starting at the quote `src[start]`; returns its value and the index after it. */
function readString(src: string, start: number, base: number): { value: string; end: number } {
  const quote = src[start];
  let out = '';
  let i = start + 1;
  while (i < src.length) {
    const c = src[i] as string;
    if (c === quote) return { value: out, end: i + 1 };
    if (c !== '\\') {
      out += c;
      i++;
      continue;
    }
    const e = src[i + 1];
    const at = base + i;
    if (e === '\\' || e === "'" || e === '"') out += e;
    else if (e === 'n') out += '\n';
    else if (e === 't') out += '\t';
    else if (e === 'u') {
      U_ESCAPE.lastIndex = i + 1;
      const m = U_ESCAPE.exec(src);
      if (!m) throw new Fail(at, 'a \\u escape must be written \\u{hex}');
      const hex = m[1] as string;
      if (hex === '') throw new Fail(at, 'empty \\u{} escape');
      // §7.2: 1–6 hex digits, leading zeros included (`\u{000041}` is "A", `\u{0000041}` is an error).
      if (hex.length > 6) throw new Fail(at, `\\u{${hex}} has ${hex.length} hex digits; \\u{…} takes 1–6 hex digits`);
      const cp = parseInt(hex, 16);
      if (cp > 0x10ffff) throw new Fail(at, `\\u{${hex}} is outside 0..10FFFF`);
      if (cp >= 0xd800 && cp <= 0xdfff) throw new Fail(at, `\\u{${hex}} is a surrogate`);
      out += String.fromCodePoint(cp);
      i += 1 + m[0].length;
      continue;
    } else if (e === undefined) throw new Fail(at, 'unterminated string');
    else throw new Fail(at, `unknown escape \\${e}`);
    i += 2;
  }
  throw new Fail(base + start, 'unterminated string');
}

/** Static context for parsing: names bound by enclosing `#each` (plus `loop`). */
export type Scope = { locals: ReadonlySet<string> };

class Parser {
  private i = 0;
  private depth = 0;
  readonly errors: ParseError[] = [];

  constructor(
    private readonly toks: Tok[],
    private readonly scope: Scope,
  ) {}

  private peek(n = 0): Tok {
    return this.toks[Math.min(this.i + n, this.toks.length - 1)] as Tok;
  }

  private next(): Tok {
    const t = this.peek();
    if (this.i < this.toks.length - 1) this.i++;
    return t;
  }

  private isOp(v: string, n = 0): boolean {
    const t = this.peek(n);
    return t.t === 'op' && t.v === v;
  }

  private isKw(v: string, n = 0): boolean {
    const t = this.peek(n);
    return t.t === 'kw' && t.v === v;
  }

  private expectOp(v: string): Tok {
    const t = this.peek();
    if (t.t !== 'op' || t.v !== v) throw new Fail(t.pos, `expected '${v}' but found ${describe(t)}`);
    return this.next();
  }

  private enter(pos: number): void {
    if (++this.depth > MAX_DEPTH) throw new TooDeep(pos);
  }

  private leave(): void {
    this.depth--;
  }

  atEnd(): boolean {
    return this.peek().t === 'eof';
  }

  expectEnd(): void {
    const t = this.peek();
    if (t.t !== 'eof') throw new Fail(t.pos, `unexpected ${describe(t)}`);
  }

  peekTok(): Tok {
    return this.peek();
  }

  nextTok(): Tok {
    return this.next();
  }

  expr(): Expr {
    const c = this.or();
    if (!this.isOp('?')) return c;
    const pos = this.next().pos;
    this.enter(pos);
    const a = this.expr();
    this.expectOp(':');
    const b = this.expr();
    this.leave();
    return { k: 'tern', c, a, b, pos: exprPos(c) };
  }

  private or(): Expr {
    const first = this.and();
    if (!this.isKw('or')) return first;
    const parts = [first];
    while (this.isKw('or')) {
      this.next();
      parts.push(this.and());
    }
    return { k: 'or', parts, pos: exprPos(first) };
  }

  private and(): Expr {
    const first = this.not();
    if (!this.isKw('and')) return first;
    const parts = [first];
    while (this.isKw('and')) {
      this.next();
      parts.push(this.not());
    }
    return { k: 'and', parts, pos: exprPos(first) };
  }

  private not(): Expr {
    if (this.isKw('not')) {
      const pos = this.next().pos;
      this.enter(pos);
      const e = this.not();
      this.leave();
      return { k: 'not', e, pos };
    }
    return this.cmp();
  }

  private cmpOp(): { op: CmpOp; pos: number; width: number } | undefined {
    const t = this.peek();
    if (t.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(t.v)) return { op: t.v as CmpOp, pos: t.pos, width: 1 };
    if (t.t === 'kw' && t.v === 'in') return { op: 'in', pos: t.pos, width: 1 };
    if (t.t === 'kw' && t.v === 'not' && this.isKw('in', 1)) return { op: 'not in', pos: t.pos, width: 2 };
    return undefined;
  }

  private cmp(): Expr {
    const l = this.concat();
    const op = this.cmpOp();
    if (!op) return l;
    for (let n = 0; n < op.width; n++) this.next();
    const r = this.concat();
    const again = this.cmpOp();
    if (again) throw new Fail(again.pos, 'comparisons do not chain; use and');
    return { k: 'cmp', op: op.op, l, r, pos: op.pos };
  }

  private concat(): Expr {
    const first = this.sum();
    if (!this.isOp('~')) return first;
    const parts = [first];
    while (this.isOp('~')) {
      this.next();
      parts.push(this.sum());
    }
    return { k: 'concat', parts, pos: exprPos(first) };
  }

  private sum(): Expr {
    return this.chain(['+', '-'], () => this.product());
  }

  private product(): Expr {
    return this.chain(['*', '/', '%'], () => this.unary());
  }

  private chain(ops: string[], sub: () => Expr): Expr {
    const first = sub();
    const t = this.peek();
    if (!(t.t === 'op' && ops.includes(t.v))) return first;
    const node = { k: 'arith' as const, first, ops: [] as ArithOp[], rest: [] as Expr[], pos: exprPos(first), opPos: [] as number[] };
    for (;;) {
      const o = this.peek();
      if (!(o.t === 'op' && ops.includes(o.v))) break;
      this.next();
      node.ops.push(o.v as ArithOp);
      node.opPos.push(o.pos);
      node.rest.push(sub());
    }
    return node;
  }

  private unary(): Expr {
    if (this.isOp('-')) {
      const pos = this.next().pos;
      this.enter(pos);
      const e = this.unary();
      this.leave();
      return { k: 'neg', e, pos };
    }
    return this.postfix();
  }

  private postfix(): Expr {
    const parenthesised = this.isOp('(');
    const base = this.primary();
    if (base.k === 'lit' && !parenthesised) {
      // §7.2: postfix applies to names, calls, lists and parenthesised expressions, not to literals.
      // A '.' with no member name after it (`1.`) keeps the general error at the token after the '.'.
      const t = this.peek();
      if (t.t === 'op' && t.v === '.') {
        const n = this.peek(1);
        if (n.t !== 'name' && n.t !== 'kw') throw new Fail(n.pos, `expected a member name after '.' but found ${describe(n)}`);
      }
      if (t.t === 'op' && (t.v === '.' || t.v === '[')) {
        throw new Fail(t.pos, `'${t.v}' cannot follow a literal; postfix applies to names, calls, lists and parentheses, as in (1)${t.v === '.' ? '.x' : '[0]'}`);
      }
      return base;
    }
    const segs: Seg[] = [];
    for (;;) {
      if (this.isOp('.')) {
        const pos = this.next().pos;
        const t = this.next();
        // A member name may be a reserved word (`opt.in`): ids allow them (schema Id pattern).
        if (t.t !== 'name' && t.t !== 'kw') throw new Fail(t.pos, `expected a member name after '.' but found ${describe(t)}`);
        segs.push({ kind: 'member', name: t.v, pos });
      } else if (this.isOp('[')) {
        const pos = this.next().pos;
        this.enter(pos);
        const index = this.expr();
        this.leave();
        this.expectOp(']');
        segs.push({ kind: 'index', index, pos });
      } else break;
    }
    if (base.k === 'path' && base.segs.length === 0) return segs.length ? { ...base, segs } : base;
    return segs.length ? { k: 'post', base, segs, pos: exprPos(base) } : base;
  }

  private primary(): Expr {
    const t = this.next();
    switch (t.t) {
      case 'num':
        return { k: 'lit', value: t.v, pos: t.pos };
      case 'str':
        return { k: 'lit', value: t.v, pos: t.pos };
      case 'kw':
        if (t.v === 'true') return { k: 'lit', value: true, pos: t.pos };
        if (t.v === 'false') return { k: 'lit', value: false, pos: t.pos };
        if (t.v === 'null') return { k: 'lit', value: null, pos: t.pos };
        throw new Fail(t.pos, `unexpected '${t.v}'`);
      case 'name':
        if (this.isOp('(')) return this.call(t.v, t.pos);
        return this.name(t.v, t.pos);
      case 'op':
        if (t.v === '(') {
          this.enter(t.pos);
          const e = this.expr();
          this.leave();
          this.expectOp(')');
          return e;
        }
        if (t.v === '[') {
          this.enter(t.pos);
          const items: Expr[] = [];
          if (!this.isOp(']')) {
            items.push(this.expr());
            while (this.isOp(',')) {
              this.next();
              items.push(this.expr());
            }
          }
          this.leave();
          this.expectOp(']');
          return { k: 'list', items, pos: t.pos };
        }
        throw new Fail(t.pos, `unexpected '${t.v}'`);
      case 'eof':
        throw new Fail(t.pos, 'expression expected');
    }
  }

  private name(v: string, pos: number): Expr {
    if (this.scope.locals.has(v)) return { k: 'path', root: v, local: true, segs: [], pos };
    if (!ROOTS.has(v)) {
      // Recorded and parsing goes on, so one tag can report several errors.
      this.errors.push({ offset: pos, message: v === 'loop' ? "'loop' is only bound inside #each" : `unknown root '${v}'`, rule: true });
    }
    return { k: 'path', root: v, local: false, segs: [], pos, next: this.peek().pos };
  }

  private call(fn: string, pos: number): Expr {
    this.expectOp('(');
    this.enter(pos);
    const args: Expr[] = [];
    if (!this.isOp(')')) {
      args.push(this.expr());
      while (this.isOp(',')) {
        this.next();
        args.push(this.expr());
      }
    }
    this.leave();
    this.expectOp(')');
    const arity = FUNCTION_ARITY[fn];
    if (!arity || !Object.hasOwn(FUNCTION_ARITY, fn)) {
      this.errors.push({
        offset: pos,
        message: /^x_[a-z0-9]+_/.test(fn) ? `experimental function '${fn}' is not supported` : `unknown function '${fn}'`,
        rule: true,
      });
    } else if (args.length < arity.min || (arity.max !== undefined && args.length > arity.max)) {
      const want =
        arity.max === undefined ? `at least ${arity.min}` : arity.min === arity.max ? `${arity.min}` : `${arity.min} to ${arity.max}`;
      this.errors.push({ offset: pos, message: `${fn}() takes ${want} argument${want === '1' ? '' : 's'}, not ${args.length}`, rule: true });
    }
    if ((fn === 'choice_label' || fn === 'choice_text') && args.length > 0) {
      const a = args[0] as Expr;
      if (a.k !== 'lit' || typeof a.value !== 'string') {
        this.errors.push({ offset: exprPos(a), message: `${fn}() needs the option id as a string literal`, rule: true });
      }
    }
    if (fn === 'matches' && args.length === 2) {
      const p = args[1] as Expr;
      if (p.k === 'lit' && typeof p.value === 'string') {
        const err = compileError(p.value);
        if (err) this.errors.push({ offset: p.pos, message: `matches() pattern does not compile: ${err}`, rule: true });
        else {
          // §7.5: no lookaround and no backreferences, and (rev3, N-7.5-4) no number above 1,000 in a braced
          // quantifier, so the test runs in linear time. One error per literal: the first problem in the pattern.
          const t = translatePattern(p.value);
          if (!t.ok && t.reason === 'needs_backtracking') {
            this.errors.push({ offset: p.pos, message: `matches() pattern uses ${t.detail}, which matches() does not allow (it must run in linear time)`, rule: true });
          } else if (!t.ok && t.reason === 'count_too_large') {
            this.errors.push({ offset: p.pos, message: `matches() pattern has ${t.detail}: matches() allows at most 1,000 in a braced quantifier`, rule: true });
          } else if (!t.ok && t.reason === 'product_too_large') {
            // §7.5 (rev 4, D-RE2): the product rule, checked at load for a literal (logic.parse at the literal).
            this.errors.push({ offset: p.pos, message: `matches() pattern has ${t.detail}: matches() allows a product of at most 1,000`, rule: true });
          }
        }
      }
    }
    return { k: 'call', fn, args, pos };
  }
}

function describe(t: Tok): string {
  switch (t.t) {
    case 'eof':
      return 'the end of the expression';
    case 'num':
      return `number ${t.v}`;
    case 'str':
      return 'a string';
    default:
      return `'${t.v}'`;
  }
}

/** The source offset of an expression's first token. */
export function exprPos(e: Expr): number {
  switch (e.k) {
    case 'arith':
      return exprPos(e.first);
    case 'concat':
    case 'and':
    case 'or':
      return exprPos(e.parts[0] as Expr);
    case 'cmp':
      return exprPos(e.l);
    case 'tern':
      return exprPos(e.c);
    case 'post':
      return exprPos(e.base);
    default:
      return e.pos;
  }
}

/** Result of parsing one expression: the node (undefined after a syntax error) and the load errors. */
export type ParsedExpr = { expr: Expr | undefined; errors: ParseError[] };

/** Parses a whole expression. `base` is the offset of `src[0]` in the template. */
export function parseExpression(src: string, base: number, scope: Scope): ParsedExpr {
  return run(src, base, scope, (p) => {
    const e = p.expr();
    p.expectEnd();
    return e;
  });
}

function run<T>(src: string, base: number, scope: Scope, body: (p: Parser) => T): { expr: T | undefined; errors: ParseError[] } {
  let p: Parser | undefined;
  try {
    p = new Parser(tokenize(src, base), scope);
    const e = body(p);
    return { expr: e, errors: p.errors };
  } catch (err) {
    if (err instanceof TooDeep) {
      return { expr: { k: 'too_deep', pos: err.offset } as unknown as T, errors: p?.errors ?? [] };
    }
    if (err instanceof Fail) return { expr: undefined, errors: [...(p?.errors ?? []), { offset: err.offset, message: err.message }] };
    throw err;
  }
}

/** A `#set` target: `turn.<name>` or `chat.<name>` plus `.<key>` segments. */
export type SetTarget = { scope: 'turn' | 'chat'; name: string; keys: string[]; pos: number };

/** §7.1 Targets (rev3, D-1): a key is 1 to 64 characters of `[A-Za-z0-9_]`, the grammar of capture `var` keys. */
const KEY = /^[A-Za-z0-9_]{1,64}$/;

/**
 * Parses the head of `#set`: a target, then either the end (block form) or `=` and an expression.
 * `base` is the offset of `src[0]`.
 */
export function parseSetHead(
  src: string,
  base: number,
  scope: Scope,
): { target: SetTarget | undefined; value: Expr | undefined; inline: boolean; errors: ParseError[] } {
  const errors: ParseError[] = [];
  // The target is scanned by hand: key segments allow a leading digit or underscore (as capture `var`s do).
  const m = /^(\s*)([A-Za-z][A-Za-z0-9_]*)((?:\.[A-Za-z0-9_]+)*)/.exec(src);
  if (!m) return { target: undefined, value: undefined, inline: false, errors: [{ offset: base, message: '#set needs a target such as turn.name or chat.name' }] };
  const pos = base + (m[1] as string).length;
  const root = m[2] as string;
  const segs = (m[3] as string).split('.').slice(1);
  let target: SetTarget | undefined;
  if (root === 'turn' || root === 'chat') {
    if (segs.length === 0) errors.push({ offset: pos, message: `#set needs ${root}.<name>, not ${root} alone` });
    else if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(segs[0] as string)) errors.push({ offset: pos, message: `'${segs[0]}' is not a variable name` });
    else if (!segs.slice(1).every((s) => KEY.test(s))) {
      // §7.8/§14: a load error points at the first character of the token that cannot be accepted, here the first
      // key segment that breaks the key rule (not the start of the target).
      let off = pos + root.length + 1 + (segs[0] as string).length;
      for (const s of segs.slice(1)) {
        off += 1;
        if (!KEY.test(s)) break;
        off += s.length;
      }
      errors.push({ offset: off, message: 'bad key segment in #set target: a key is 1 to 64 characters of [A-Za-z0-9_]' });
    } else target = { scope: root, name: segs[0] as string, keys: segs.slice(1), pos };
  } else if (ROOTS.has(root) || root === 'loop' || scope.locals.has(root)) {
    errors.push({ offset: pos, message: `'${root}' is read-only; #set writes turn.* or chat.*`, rule: true });
  } else {
    errors.push({ offset: pos, message: `unknown root '${root}'`, rule: true });
  }
  const rest = src.slice(m[0].length);
  const restBase = base + m[0].length;
  if (/^\s*$/.test(rest)) return { target, value: undefined, inline: false, errors };
  const eq = /^\s*=(?!=)/.exec(rest);
  if (!eq) {
    errors.push({ offset: restBase + (rest.length - rest.trimStart().length), message: "expected '=' after the #set target" });
    return { target, value: undefined, inline: true, errors };
  }
  const parsed = parseExpression(rest.slice(eq[0].length), restBase + eq[0].length, scope);
  return { target, value: parsed.expr, inline: true, errors: [...errors, ...parsed.errors] };
}

/** Parses the head of `#each`: `name in expr`. */
export function parseEachHead(
  src: string,
  base: number,
  scope: Scope,
): { name: string | undefined; namePos: number; list: Expr | undefined; errors: ParseError[] } {
  const m = /^(\s*)([A-Za-z][A-Za-z0-9_]*)\s+in(?![A-Za-z0-9_])/.exec(src);
  if (!m) return { name: undefined, namePos: base, list: undefined, errors: [{ offset: base, message: '#each needs the form: name in expr' }] };
  const name = m[2] as string;
  const namePos = base + (m[1] as string).length;
  const errors: ParseError[] = [];
  if (RESERVED.has(name)) errors.push({ offset: namePos, message: `'${name}' is a reserved word` });
  else if (ROOTS.has(name) || name === 'loop') errors.push({ offset: namePos, message: `'${name}' cannot name a loop variable` });
  const parsed = parseExpression(src.slice(m[0].length), base + m[0].length, scope);
  return { name, namePos, list: parsed.expr, errors: [...errors, ...parsed.errors] };
}
