// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The evaluator of MORS Logic (MORS Preset 0.1 spec §7.1–§7.8, §9.2–§9.3, vendored at MORS c9710e5, revision 5; lead's note D-272; rev2 item
// G17: `#each` over a map in UTF-16 key order). It runs a compiled template (or a condition) against an environment of
// read-only roots, the turn/chat/pick stores, the shared draw stream and the shared limit counters of one assembly, and
// logs every read, write and draw.
//
// - Only evaluated code runs: an untaken branch, a short-circuited operand or an unchosen ternary side reads
//   nothing and draws nothing.
// - Writes and picks of one template go to a local overlay first: later reads in the same template see them,
//   and they reach the stores only when the template completes. A template that hits a limit (§7.8: 10 000 loop
//   iterations and 10 000 draws per assembly, nesting depth 64, 1 MiB of UTF-8 output; any value, a map built
//   by `#set` included, at most 1 MiB; rp-core adds 64 Mi units of function input per assembly, LIMITS.work)
//   contributes no output and its writes and picks are dropped; the draws it took stay taken, so later draw
//   indices do not move.
// - At state level S0 (`chatReadOnly`) chat writes and picks are not kept even inside the template.
// - The trace keeps read values and turn-write values as traceValue() summaries above 1024 units.
// - A `#set` into a declared variable whose type does not fit stores the value anyway and reports `logic.type`
//   (§9.2). `turn.<name>.<key>` / `chat.<name>.<key>` create missing intermediate maps; a non-map in the way
//   skips the write with `logic.type`.
// - `#each` over a map iterates its values in key order (code points, as `keys`); over anything else it
//   iterates nothing and reports `logic.type`.
// Runtime type problems never abort: they give null or false and a `logic.type` warning with the position.

import type { MorsDiagnostic, MorsPos } from '../diagnostics.ts';
import { callFunction, type ChoiceInfo, type FnContext } from './functions.ts';
import type { Expr, Seg, SetTarget } from './parse.ts';
import { drawU } from './rng.ts';
import type { TNode } from './scan.ts';
import {
  asNumber,
  equals,
  fitsType,
  isList,
  isMap,
  keysByUtf16,
  mapGet,
  mapWith,
  newMap,
  define,
  numberText,
  OUTPUT_LIMIT_BYTES,
  outputBytes,
  outputText,
  overLimit,
  TooLarge,
  truthy,
  typeName,
  utf8Length,
  weight,
  type Value,
  type ValueMap,
  type VarType,
} from './values.ts';

/**
 * Per-assembly limits (§7.8), plus `work` (rp-core reading, not in §7.8): the units of input every function call
 * and every `~` concatenation reads (a string counts its length, a list or map its size, see `weight`), summed over
 * the assembly. Without it, a short template inside the §7.8 limits can run `replace` on a 1 MiB string ten
 * thousand times (minutes of CPU). The count is deterministic, unlike a clock; 64 Mi units is far above what a
 * preset that does not build long strings in a loop ever reads.
 */
export const LIMITS = { loops: 10_000, draws: 10_000, depth: 64, outputBytes: OUTPUT_LIMIT_BYTES, work: 64 * 1024 * 1024 } as const;

/** The counters one assembly shares across every template and condition it evaluates. */
export type LogicRun = {
  /** The generation's 64-bit seed (§7.7). */
  seed: bigint;
  /** Draws taken so far; the next draw has this index. */
  draws: number;
  /** Loop iterations so far. */
  loops: number;
  /** Units of input read by function calls and concatenations so far (LIMITS.work). */
  work: number;
};

/** A fresh run for one assembly. */
export function createRun(seed: bigint): LogicRun {
  return { seed, draws: 0, loops: 0, work: 0 };
}

/** A variable store (turn variables, chat state with staging, or picks). */
export interface Store {
  get(name: string): Value | undefined;
  set(name: string, value: Value): void;
  names(): string[];
}

/** A store in memory; insertion order is kept. */
export class MemoryStore implements Store {
  private readonly map = new Map<string, Value>();

  constructor(initial?: Record<string, Value> | Iterable<[string, Value]>) {
    if (!initial) return;
    const entries = Symbol.iterator in Object(initial) ? (initial as Iterable<[string, Value]>) : Object.entries(initial);
    for (const [k, v] of entries) this.map.set(k, v);
  }

  get(name: string): Value | undefined {
    return this.map.get(name);
  }

  set(name: string, value: Value): void {
    this.map.set(name, value);
  }

  names(): string[] {
    return [...this.map.keys()];
  }

  /** The contents as a plain object (members defined as own properties). */
  toObject(): ValueMap {
    const out = newMap();
    for (const [k, v] of this.map) define(out, k, v);
    return out;
  }
}

/** The read-only roots (§7.3). `turn` and `chat` come from the stores; `loop` and loop names are local. */
export type RootName = 'opt' | 'global' | 'char' | 'user' | 'card' | 'persona' | 'gen' | 'model' | 'history' | 'time' | 'group' | 'source';

/** Everything a template may read or change. */
export type LogicEnv = {
  run: LogicRun;
  roots: Partial<Record<RootName, Value>>;
  turn: Store;
  /** Chat state as this assembly sees it: the snapshot plus writes staged so far. */
  chat: Store;
  /** Pick entries (§7.7), committed plus staged; never visible as `chat.*`. */
  picks: Store;
  /**
   * State level S0 (§9.6): chat writes and picks are ignored, also inside the template that makes them, so a later
   * read sees the default and every `pick` draws again (whether a write is visible never depends on block
   * boundaries). The writes and picks are still logged, as not staged.
   */
  chatReadOnly?: boolean;
  /**
   * Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent. Called when `pick` returns the
   * value the pick map holds (§7.7: no draw, no pick record): the key, the held value, the call's position and `after`,
   * how many reads this evaluation had recorded at that moment.
   */
  onHeldPick?: (h: { key: string; value: Value; pos: MorsPos; after: number }) => void;
  /** Choice options by id, for `choice_label` / `choice_text`. */
  choices?: Readonly<Record<string, ChoiceInfo>>;
  /** Declared types of chat / turn variables (§9.2). */
  chatTypes?: Readonly<Record<string, VarType>>;
  turnTypes?: Readonly<Record<string, VarType>>;
  /** The portable-profile check (§10.4) for `matches` patterns computed at run time. */
  isPortable?: (pattern: string) => boolean;
  /** The block (or option, capture, transform) id and JSON pointer reported in diagnostics. */
  id?: string;
  path?: string;
};

/** Values above this weight (about one unit per character, list item or map member) are traced as a summary. */
export const TRACE_VALUE_LIMIT = 1024;

/** Characters of a long string kept in its trace summary. */
const TRACE_PREVIEW = 256;

/**
 * A value as the trace records it: itself, or, above TRACE_VALUE_LIMIT, a summary map `{truncated: true, type,
 * length, preview?}` (a string keeps its first 256 UTF-16 units as `preview`; `length` counts UTF-16 units, list
 * items or map members). The trace thus never keeps every intermediate of a long string a template builds.
 */
export function traceValue(v: Value): Value {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (weight(v) <= TRACE_VALUE_LIMIT) return v;
  const m = newMap();
  define(m, 'truncated', true);
  if (typeof v === 'string') {
    let end = TRACE_PREVIEW;
    const c = v.charCodeAt(end - 1);
    if (c >= 0xd800 && c <= 0xdbff) end--;
    define(m, 'type', 'string');
    define(m, 'length', v.length);
    define(m, 'preview', v.slice(0, end));
  } else if (isList(v)) {
    define(m, 'type', 'list');
    define(m, 'length', v.length);
  } else {
    define(m, 'type', 'map');
    define(m, 'length', Object.keys(v).length);
  }
  return m;
}

/** A read in the trace; `value` is traceValue() of what was read. */
export type ReadRecord = { pos: MorsPos; path: string; value: Value };
export type WriteRecord = { pos: MorsPos; target: string; scope: 'turn' | 'chat'; name: string; keys: string[]; value: Value; staged: boolean };
export type DrawRecord = { index: number; fn: string; pos: MorsPos; u: number; result: Value };
export type PickRecord = { pos: MorsPos; key: string; value: Value; drawn: true };

export type EvalResult = {
  /** The template's output (untrimmed); "" when a limit was hit. */
  output: string;
  /** Writes in evaluation order; empty when a limit was hit (they were rolled back). */
  writes: WriteRecord[];
  reads: ReadRecord[];
  /** Draws taken, also when a limit was hit (they stay consumed). */
  draws: DrawRecord[];
  /** Picks drawn and staged; empty when a limit was hit. */
  picks: PickRecord[];
  diagnostics: MorsDiagnostic[];
  limitHit: boolean;
  /** Which limit, when one was hit. */
  limit?: LimitKind;
};

/** What the evaluator needs from a compiled unit. */
export type Unit = { src: string; lineStarts: number[] };

type LimitKind = 'loops' | 'draws' | 'depth' | 'output' | 'size' | 'work';

class LimitHit extends Error {
  constructor(
    readonly kind: LimitKind,
    readonly offset: number,
  ) {
    super(kind);
  }
}

/** Offsets of line starts (after `\r\n`, `\n` or `\r`). */
export function lineStarts(src: string): number[] {
  const starts = [0];
  for (let i = 0; i < src.length; i++) {
    const c = src.charCodeAt(i);
    if (c === 10) starts.push(i + 1);
    else if (c === 13) {
      if (src.charCodeAt(i + 1) === 10) i++;
      starts.push(i + 1);
    }
  }
  return starts;
}

/** 1-based line and column (UTF-16 units) of an offset. */
export function posAt(starts: number[], offset: number): MorsPos {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((starts[mid] as number) <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, col: offset - (starts[lo] as number) + 1, offset };
}

class Out {
  readonly parts: string[] = [];
  private bytes = 0;

  constructor(private readonly onOver: (offset: number) => never) {}

  add(s: string, offset: number): void {
    if (s === '') return;
    this.bytes += utf8Length(s);
    if (this.bytes > LIMITS.outputBytes) this.onOver(offset);
    this.parts.push(s);
  }

  text(): string {
    return this.parts.join('');
  }
}

const LIMIT_TEXT: Record<LimitHit['kind'], string> = {
  loops: 'more than 10000 loop iterations in this assembly',
  draws: 'more than 10000 random draws in this assembly',
  depth: 'nesting deeper than 64',
  output: 'more than 1 MiB of output',
  size: 'a value larger than 1 MiB',
  work: 'functions in this assembly read more than 64 Mi characters',
};

class Evaluator implements FnContext {
  readonly reads: ReadRecord[] = [];
  readonly writes: WriteRecord[] = [];
  readonly draws: DrawRecord[] = [];
  readonly picks: PickRecord[] = [];
  readonly diagnostics: MorsDiagnostic[] = [];
  private readonly turnOver = new Map<string, Value>();
  private readonly chatOver = new Map<string, Value>();
  private readonly pickOver = new Map<string, Value>();
  private readonly scopes: Array<Map<string, Value>> = [];
  readonly isPortable?: (pattern: string) => boolean;

  constructor(
    private readonly unit: Unit,
    private readonly env: LogicEnv,
  ) {
    if (env.isPortable) this.isPortable = env.isPortable;
  }

  pos(offset: number): MorsPos {
    return posAt(this.unit.lineStarts, offset);
  }

  warn(offset: number, message: string, data?: Record<string, unknown>): void {
    const d: MorsDiagnostic = { code: 'logic.type', level: 'warning', message, pos: this.pos(offset) };
    if (this.env.id !== undefined) d.id = this.env.id;
    if (this.env.path !== undefined) d.path = this.env.path;
    if (data) d.data = data;
    this.diagnostics.push(d);
  }

  limitDiagnostic(hit: LimitHit): void {
    const d: MorsDiagnostic = {
      code: 'logic.limit',
      level: 'error',
      message: `Limit exceeded: ${LIMIT_TEXT[hit.kind]}; the block contributes nothing.`,
      pos: this.pos(hit.offset),
      data: { limit: hit.kind },
    };
    if (this.env.id !== undefined) d.id = this.env.id;
    if (this.env.path !== undefined) d.path = this.env.path;
    this.diagnostics.push(d);
  }

  /** Flushes the overlay into the stores (the template completed). */
  commit(): void {
    for (const [k, v] of this.turnOver) this.env.turn.set(k, v);
    for (const [k, v] of this.chatOver) this.env.chat.set(k, v);
    for (const [k, v] of this.pickOver) this.env.picks.set(k, v);
  }

  // FnContext ----------------------------------------------------------------------------------------------

  draw(fn: string, offset: number): { u: number; done(result: Value): void } {
    const run = this.env.run;
    if (run.draws >= LIMITS.draws) throw new LimitHit('draws', offset);
    const index = run.draws++;
    const rec: DrawRecord = { index, fn, pos: this.pos(offset), u: drawU(run.seed, index), result: null };
    this.draws.push(rec);
    return {
      u: rec.u,
      done(result: Value) {
        rec.result = result;
      },
    };
  }

  pickGet(key: string): Value | undefined {
    return this.pickOver.has(key) ? this.pickOver.get(key) : this.env.picks.get(key);
  }

  pickSet(key: string, value: Value, offset: number): void {
    if (!this.env.chatReadOnly) this.pickOver.set(key, value);
    this.picks.push({ pos: this.pos(offset), key, value, drawn: true });
  }

  pickHeld(key: string, value: Value, offset: number): void {
    // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent.
    this.env.onHeldPick?.({ key, value, pos: this.pos(offset), after: this.reads.length });
  }

  choice(id: string): ChoiceInfo | undefined {
    const c = this.env.choices;
    return c && Object.hasOwn(c, id) ? c[id] : undefined;
  }

  optValue(id: string): Value {
    const opt = this.env.roots.opt;
    return isMap(opt) ? (mapGet(opt, id) ?? null) : null;
  }

  checkSize(v: Value): Value {
    // §7.8 (rev 4, D-5): a string by its UTF-8 length, a list or map by the UTF-8 length of its output form (7.6).
    if (typeof v === 'string' ? overLimit(v) : (isList(v) || isMap(v)) && outputBytes(v) > OUTPUT_LIMIT_BYTES) throw new LimitHit('size', -1);
    return v;
  }

  // Templates ----------------------------------------------------------------------------------------------

  nodes(nodes: TNode[], out: Out): void {
    for (const n of nodes) this.node(n, out);
  }

  private node(n: TNode, out: Out): void {
    switch (n.k) {
      case 'text':
        out.add(n.text, n.pos);
        return;
      case 'out':
        out.add(this.text(this.expr(n.expr), n.pos), n.pos);
        return;
      case 'if': {
        for (const b of n.branches) {
          if (truthy(this.expr(b.cond))) {
            this.nodes(b.body, out);
            return;
          }
        }
        if (n.otherwise) this.nodes(n.otherwise, out);
        return;
      }
      case 'each':
        this.each(n, out);
        return;
      case 'set':
        this.write(n.target, this.expr(n.value));
        return;
      case 'setblock': {
        const body = new Out((o) => {
          throw new LimitHit('size', o);
        });
        this.nodes(n.body, body);
        this.write(n.target, body.text().trim());
        return;
      }
      case 'too_deep':
        throw new LimitHit('depth', n.pos);
    }
  }

  private text(v: Value, offset: number): string {
    try {
      return outputText(v);
    } catch (e) {
      if (e instanceof TooLarge) throw new LimitHit('output', offset);
      throw e;
    }
  }

  private each(n: Extract<TNode, { k: 'each' }>, out: Out): void {
    const v = this.expr(n.list);
    let items: Value[];
    if (isList(v)) items = v;
    else if (isMap(v)) items = keysByUtf16(v).map((k) => v[k] as Value);
    else {
      this.warn(n.pos, `#each needs a list or a map, got ${typeName(v)}`);
      return;
    }
    const run = this.env.run;
    const scope = new Map<string, Value>();
    this.scopes.push(scope);
    try {
      items.forEach((item, index) => {
        if (run.loops >= LIMITS.loops) throw new LimitHit('loops', n.pos);
        run.loops++;
        const loop = newMap();
        define(loop, 'index', index);
        define(loop, 'first', index === 0);
        define(loop, 'last', index === items.length - 1);
        define(loop, 'length', items.length);
        scope.set(n.name, item);
        scope.set('loop', loop);
        this.nodes(n.body, out);
      });
    } finally {
      this.scopes.pop();
    }
  }

  private read(scope: 'turn' | 'chat', name: string): Value | undefined {
    const over = scope === 'turn' ? this.turnOver : this.chatOver;
    if (over.has(name)) return over.get(name);
    return (scope === 'turn' ? this.env.turn : this.env.chat).get(name);
  }

  private write(t: SetTarget, value: Value): void {
    let whole = value;
    if (t.keys.length > 0) {
      const cur = this.read(t.scope, t.name) ?? null;
      const r = setPath(cur, t.keys, value);
      if (r === undefined) {
        this.warn(t.pos, `cannot write ${t.scope}.${t.name}.${t.keys.join('.')}: a value on the way is not a map`);
        return;
      }
      whole = this.checkSizeAt(r, t.pos);
    }
    const types = t.scope === 'chat' ? this.env.chatTypes : this.env.turnTypes;
    const declared = types && Object.hasOwn(types, t.name) ? types[t.name] : undefined;
    if (!fitsType(whole, declared)) {
      this.warn(t.pos, `${t.scope}.${t.name} is declared ${declared} but gets a ${typeName(whole)}; stored anyway`);
    }
    const ignored = t.scope === 'chat' && this.env.chatReadOnly === true;
    if (!ignored) (t.scope === 'turn' ? this.turnOver : this.chatOver).set(t.name, whole);
    this.writes.push({
      pos: this.pos(t.pos),
      target: [t.scope, t.name, ...t.keys].join('.'),
      scope: t.scope,
      name: t.name,
      keys: t.keys,
      // A chat write's value is the commit's template op (§9.3), so it is kept whole; a turn write's is trace only.
      value: t.scope === 'chat' ? value : traceValue(value),
      staged: t.scope === 'chat' && !ignored,
    });
  }

  // Expressions --------------------------------------------------------------------------------------------

  expr(e: Expr): Value {
    switch (e.k) {
      case 'lit':
        return e.value;
      case 'list':
        return this.checkSizeAt(
          e.items.map((x) => this.expr(x)),
          e.pos,
        );
      case 'path':
        return this.path(e);
      case 'post': {
        let v = this.expr(e.base);
        for (const s of e.segs) v = this.seg(v, s).value;
        return v;
      }
      case 'call':
        return this.call(e);
      case 'neg': {
        const v = this.expr(e.e);
        const n = asNumber(v);
        if (n === undefined) {
          this.warn(e.pos, `cannot negate a ${typeName(v)}`);
          return null;
        }
        return -n;
      }
      case 'not':
        return !truthy(this.expr(e.e));
      case 'arith':
        return this.arith(e);
      case 'concat': {
        // Built piece by piece so that a long result fails before it is joined.
        const parts: string[] = [];
        let size = 0;
        for (const p of e.parts) {
          const t = this.text(this.expr(p), e.pos);
          size += t.length;
          if (size > OUTPUT_LIMIT_BYTES) throw new LimitHit('size', e.pos);
          parts.push(t);
        }
        this.charge(size, e.pos);
        return this.checkSizeAt(parts.join(''), e.pos);
      }
      case 'cmp':
        return this.cmp(e);
      case 'and':
        for (const p of e.parts) if (!truthy(this.expr(p))) return false;
        return true;
      case 'or':
        for (const p of e.parts) if (truthy(this.expr(p))) return true;
        return false;
      case 'tern':
        return truthy(this.expr(e.c)) ? this.expr(e.a) : this.expr(e.b);
      case 'too_deep':
        throw new LimitHit('depth', e.pos);
    }
  }

  /** Counts units of work against LIMITS.work. */
  private charge(units: number, offset: number): void {
    const run = this.env.run;
    run.work = (run.work ?? 0) + units;
    if (run.work > LIMITS.work) throw new LimitHit('work', offset);
  }

  private checkSizeAt(v: Value, offset: number): Value {
    try {
      return this.checkSize(v);
    } catch (err) {
      if (err instanceof LimitHit) throw new LimitHit('size', offset);
      throw err;
    }
  }

  private local(name: string): Value | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const s = this.scopes[i] as Map<string, Value>;
      if (s.has(name)) return s.get(name);
    }
    return undefined;
  }

  private path(e: Extract<Expr, { k: 'path' }>): Value {
    if (e.local) {
      let v = this.local(e.root) ?? null;
      for (const s of e.segs) v = this.seg(v, s).value;
      return v;
    }
    let v: Value;
    let segs: Seg[] = e.segs;
    let path = e.root;
    if (e.root === 'turn' || e.root === 'chat') {
      const first = segs[0];
      if (first && first.kind === 'member') {
        v = this.read(e.root, first.name) ?? null;
        path += '.' + first.name;
        segs = segs.slice(1);
      } else {
        const store = e.root === 'turn' ? this.env.turn : this.env.chat;
        const over = e.root === 'turn' ? this.turnOver : this.chatOver;
        const m = newMap();
        for (const k of store.names()) define(m, k, store.get(k) as Value);
        for (const [k, x] of over) define(m, k, x);
        v = m;
      }
    } else {
      const roots = this.env.roots;
      v = Object.hasOwn(roots, e.root) ? (roots[e.root as RootName] ?? null) : null;
    }
    for (const s of segs) {
      const r = this.seg(v, s);
      v = r.value;
      path += r.label;
    }
    this.reads.push({ pos: this.pos(e.pos), path, value: traceValue(v) });
    return v;
  }

  private seg(v: Value, s: Seg): { value: Value; label: string } {
    if (s.kind === 'member') {
      const label = '.' + s.name;
      if (v === null) return { value: null, label };
      if (isMap(v)) return { value: mapGet(v, s.name) ?? null, label };
      this.warn(s.pos, `a ${typeName(v)} has no member '${s.name}'`);
      return { value: null, label };
    }
    const k = this.expr(s.index);
    const label = `[${typeof k === 'string' ? JSON.stringify(k) : this.text(k, s.pos)}]`;
    if (v === null) return { value: null, label };
    if (isList(v)) {
      const i = asNumber(k);
      if (i === undefined || !Number.isInteger(i)) {
        this.warn(s.pos, `a list index must be an integer, got ${typeName(k)}`);
        return { value: null, label };
      }
      const j = i < 0 ? i + v.length : i;
      return { value: j >= 0 && j < v.length ? (v[j] as Value) : null, label };
    }
    if (isMap(v)) {
      if (typeof k !== 'string') {
        this.warn(s.pos, `a map key must be a string, got ${typeName(k)}`);
        return { value: null, label };
      }
      return { value: mapGet(v, k) ?? null, label };
    }
    this.warn(s.pos, `cannot index a ${typeName(v)}`);
    return { value: null, label };
  }

  private call(e: Extract<Expr, { k: 'call' }>): Value {
    if (e.fn === 'default') {
      const x = this.expr(e.args[0] as Expr);
      return x !== null && x !== '' ? x : this.expr(e.args[1] as Expr);
    }
    const args = e.args.map((a) => this.expr(a));
    let units = 0;
    for (const a of args) units += weight(a);
    this.charge(units, e.pos);
    try {
      return callFunction(e.fn, args, this, e.pos);
    } catch (err) {
      if (err instanceof TooLarge) throw new LimitHit('size', e.pos);
      if (err instanceof LimitHit && err.offset < 0) throw new LimitHit(err.kind, e.pos);
      throw err;
    }
  }

  private arith(e: Extract<Expr, { k: 'arith' }>): Value {
    let acc: Value = this.expr(e.first);
    let failed = false;
    e.ops.forEach((op, i) => {
      const rv = this.expr(e.rest[i] as Expr);
      if (failed) return;
      const a = asNumber(acc);
      const b = asNumber(rv);
      const at = e.opPos[i] as number;
      if (a === undefined || b === undefined) {
        this.warn(at, `'${op}' needs numbers, got ${typeName(a === undefined ? acc : rv)}`);
        acc = null;
        failed = true;
        return;
      }
      if ((op === '/' || op === '%') && b === 0) {
        this.warn(at, op === '/' ? 'division by zero' : 'remainder by zero');
        acc = null;
        failed = true;
        return;
      }
      const r = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : a % b;
      if (!Number.isFinite(r)) {
        this.warn(at, `'${op}' overflows`);
        acc = null;
        failed = true;
        return;
      }
      acc = r;
    });
    return acc;
  }

  private cmp(e: Extract<Expr, { k: 'cmp' }>): Value {
    const l = this.expr(e.l);
    const r = this.expr(e.r);
    switch (e.op) {
      case '==':
        return equals(l, r);
      case '!=':
        return !equals(l, r);
      case 'in':
      case 'not in': {
        const m = this.member(l, r, e.pos);
        if (m === undefined) return false;
        return e.op === 'in' ? m : !m;
      }
      default: {
        const a = asNumber(l);
        const b = asNumber(r);
        if (a === undefined || b === undefined) {
          this.warn(e.pos, `'${e.op}' compares numbers only, got ${typeName(a === undefined ? l : r)}`);
          return false;
        }
        return e.op === '<' ? a < b : e.op === '<=' ? a <= b : e.op === '>' ? a > b : a >= b;
      }
    }
  }

  /** Membership; undefined for a type problem (reported). */
  private member(x: Value, y: Value, offset: number): boolean | undefined {
    if (isList(y)) return y.some((el) => equals(x, el));
    if (isMap(y)) {
      if (typeof x === 'string') return Object.hasOwn(y, x);
      if (typeof x === 'number') return Object.hasOwn(y, numberText(x));
      // §7.4 (rev3, D-3): "`null in` a map or string is false", with no diagnostic, as for a string; so
      // `null not in map` is true.
      if (x === null) return false;
      this.warn(offset, `a map key must be a string, got ${typeName(x)}`);
      return undefined;
    }
    if (typeof y === 'string') {
      if (x === null) return false;
      if (typeof x === 'string') return y.includes(x);
      if (typeof x === 'number') return y.includes(numberText(x));
      this.warn(offset, `cannot look for a ${typeName(x)} in a string`);
      return undefined;
    }
    this.warn(offset, `'in' needs a list, a map or a string, got ${typeName(y)}`);
    return undefined;
  }
}

/** A copy of `cur` with `keys` set to `value`; undefined when a non-map is in the way. */
function setPath(cur: Value, keys: string[], value: Value): Value | undefined {
  const base = cur === null ? newMap() : cur;
  if (!isMap(base)) return undefined;
  const [k, ...rest] = keys as [string, ...string[]];
  if (rest.length === 0) return mapWith(base, k, value);
  const child = setPath(mapGet(base, k) ?? null, rest, value);
  return child === undefined ? undefined : mapWith(base, k, child);
}

/** Evaluates template nodes. The environment's stores receive the writes only when the template completes. */
export function evalNodes(unit: Unit, nodes: TNode[], env: LogicEnv): EvalResult {
  const ev = new Evaluator(unit, env);
  const out = new Out((o) => {
    throw new LimitHit('output', o);
  });
  try {
    ev.nodes(nodes, out);
  } catch (err) {
    if (!(err instanceof LimitHit)) throw err;
    ev.limitDiagnostic(err.offset < 0 ? new LimitHit(err.kind, 0) : err);
    return { output: '', writes: [], reads: ev.reads, draws: ev.draws, picks: [], diagnostics: ev.diagnostics, limitHit: true, limit: err.kind };
  }
  ev.commit();
  return { output: out.text(), writes: ev.writes, reads: ev.reads, draws: ev.draws, picks: ev.picks, diagnostics: ev.diagnostics, limitHit: false };
}

/** Evaluates one expression (a condition). Same logging and limits as templates; no writes are possible. */
export function evalExpression(unit: Unit, expr: Expr, env: LogicEnv): EvalResult & { value: Value } {
  const ev = new Evaluator(unit, env);
  try {
    const value = ev.expr(expr);
    ev.commit();
    return { value, output: '', writes: [], reads: ev.reads, draws: ev.draws, picks: ev.picks, diagnostics: ev.diagnostics, limitHit: false };
  } catch (err) {
    if (!(err instanceof LimitHit)) throw err;
    ev.limitDiagnostic(err.offset < 0 ? new LimitHit(err.kind, 0) : err);
    return { value: null, output: '', writes: [], reads: ev.reads, draws: ev.draws, picks: [], diagnostics: ev.diagnostics, limitHit: true, limit: err.kind };
  }
}
