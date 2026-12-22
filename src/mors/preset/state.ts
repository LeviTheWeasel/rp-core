// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Chat state of MORS Preset v0 (spec §9.2–§9.7, §7.7 `pick`; lead's note .notes/preset-v0-decisions.md D-274, D-275,
// D-278): declared defaults, commits, the snapshot of a history by replay, the commit stage of an accepted reply
// (captures, strip, tidy, stored transforms), reprocess and manual commits. Everything here is a pure function of its
// inputs, except that capture patterns run in the regex child process (regex/runner.ts) under a time budget.
//
// - State is `{chat, picks}` (assemble.ts `Snapshot`): chat variables as JSON values, and the reserved pick entries
//   (§7.7) in their own map, never visible as `chat.*`.
// - A commit is `{template, picks, captures, capture_error?}`: the staged template writes of the assembly in
//   evaluation order (`set` ops), the staged picks, then the capture ops (resolved: templates expanded, `as`
//   applied, JSON parsed) or `null` when the capture step failed (§9.4 step 3, §9.5).
// - The state for a history (§9.6) is the declared defaults, then, for each message in path order: its commit (for a
//   message with swipes, the active swipe's), then its manual commits (§9.7). A `continue` or a reprocess replaces
//   the message's commit, so a history carries one commit per message (or swipe).
// - Commit stage (§9.3–§9.5): `quiet`, `impersonate` and replies that are not `completed` commit nothing. Otherwise
//   captures (§9.4) run over the raw reply R: every capture whose `when` is truthy (reading `opt` and the baseline
//   plus staged writes), in document order, finds all its matches in the same R (one regex job for the reply); ops
//   run captures in document order, matches in text order, ops in listed order on a working copy; any failing op
//   cancels every capture op of the reply (template writes and picks still commit, `capture.error`); then the union
//   of the match ranges of `strip: true` captures is removed from R even when an op failed; then, only when
//   something was removed, the tidy: trailing spaces and tabs on the lines that contained a removed range, runs of
//   three or more line breaks to two, leading and trailing whitespace trimmed; then the `stored` transforms, and the
//   `display` transforms on the stored text, both reading the state after the commit (hooks `applyStored` /
//   `applyDisplay`, default transforms.ts `textEffect`). A regex step that times out or fails makes the whole
//   capture set fail with nothing stripped (`capture.error` and `transform.timeout`, D-275).
// - Replay problems: in replaySnapshot a template op that does not apply is skipped, and a capture part or a manual
//   commit that does not apply is skipped whole; the case hook (replayCaseHistory) makes either a case error.
// - Op semantics (rp-core reading, D-274): a declared-type mismatch only warns (`logic.type`); an op fails only when
//   it is impossible: push / remove / pop / shift on a non-list (null counts as an empty list), `add` with a
//   non-numeric operand (null is not numeric), `append` to a non-string (null counts as "") or of a non-string,
//   an `as` conversion that fails (`number`: a numeric string; `bool`: true / false / 1 / 0, ASCII
//   case-insensitive; `json`: must parse), `merge` of non-objects (null is not an object), a failed or invalid
//   `patch` (RFC 6902 in full), a non-map on the way of a nested `var`. `unset` sets null. pop / shift on an empty
//   list do nothing. `merge` is a deep merge of objects; lists of objects merge element by element on `key`
//   (equal `key` values deep-merge, others are appended), other lists are replaced.
// - Capture templates: `$0`, `$1`…`$99` (the ECMAScript rule for two digits), `$<name>` (unknown → ""), `$$`; nothing
//   else (regex/runner.ts `expandTemplate`, dialect `capture`). Zero-length matches advance as ECMAScript global
//   matching does (one code point with `u`, one code unit without); they remove nothing.
// - `continue` (§8.2, §9.4, §9.5, taken literally): the continue assembly starts from the message's baseline, the
//   captures re-run over the raw original followed by the raw continuation, and the new commit replaces the
//   message's commit, so template writes and picks of the original assembly that the continue assembly does not
//   repeat are lost.
// - R is the reply text as given (a prefill the list ended with is not prepended; rp-core reading).
// - Reprocess (§9.7): captures steps 1–3 over the message's current text, against its baseline plus its own template
//   writes; the capture part of its commit is replaced; nothing is stripped; on failure the old commit stays.
// - Manual commits (§9.7): resolved ops on chat variables, atomic, recorded with the state before and after.
// Captured text is data: it is never parsed as MORS Logic.

import type { AssemblyResult, Snapshot } from './assemble.ts';
import type { CaseDocument, CaseHistoryMessage, CommitStage } from './case.ts';
import { Diagnostics, type MorsDiagnostic } from './diagnostics.ts';
import type { LoadedPreset } from './load.ts';
import { compileExpr, createRun, evalExpr, MemoryStore, type CompiledExpr } from './logic/index.ts';
import { asNumber, define, equals, fitsType, fromJson, isMap, isNumericString, mapGet, mapWith, newMap, typeName, truthy, type Value, type ValueMap, type VarType } from './logic/values.ts';
import { jsonEqual } from './schema.ts';
import { DEFAULT_STEP_BUDGET_MS, expandTemplate, regexRunner, runJobSafely, type JobResult, type MatchStep, type RegexJob, type RegexMatch } from './regex/runner.ts';
import { textEffect } from './transforms.ts';
import type { Capture, CaptureConversion, CaptureOp, GenerationType, JsonValue, OptionValues, StateLevel } from './types.ts';

/** Strict JSON equality (RFC 6902 `test`): the schema interpreter's `jsonEqual`, re-exported for the state API. */
export { jsonEqual };

// ---------------------------------------------------------------------------------------------------- types

/** A resolved state operation: what a commit carries and what replay applies. `var` is `chat.<name>(.<key>)*`. */
export type CommitOp =
  | { op: 'set' | 'push' | 'remove'; var: string; value: JsonValue }
  | { op: 'append'; var: string; value: string }
  | { op: 'add'; var: string; value: number }
  | { op: 'unset' | 'pop' | 'shift'; var: string }
  | { op: 'merge'; var: string; value: JsonValue; key?: string }
  | { op: 'patch'; var: string; value: JsonValue };

export type CommitOpName = CommitOp['op'];

/** Why the capture step of a reply failed (§9.4 step 3). `match` and `op` are 0-based; absent for a regex failure. */
export type CaptureError = { capture: string; match?: number; op?: number; reason: string; message: string };

/** The commit of one reply (§9.5), attached to that reply (that swipe). */
export type Commit = {
  /** The staged template writes, in evaluation order. */
  template: CommitOp[];
  /** The staged picks (§7.7). */
  picks: Record<string, JsonValue>;
  /** The capture ops in §9.4 order; null when the capture step failed. */
  captures: CommitOp[] | null;
  capture_error?: CaptureError;
};

/** A change the user made to chat variables (§9.7), attached to the message that was last. */
export type ManualCommit = { ops: CommitOp[] };

/** A message of a history as state replay sees it (case history messages have this shape). */
export type StateMessage = {
  id?: string;
  commit?: unknown;
  manual?: unknown;
  swipes?: ReadonlyArray<{ commit?: unknown; manual?: unknown; [k: string]: unknown }>;
  active?: number;
  [k: string]: unknown;
};

/** One capture in the commit-stage trace (D-278). */
export type CaptureTrace = {
  id: string;
  /** False when the capture did not run: `invalid` (load errors) or `when_false`. */
  ran: boolean;
  reason?: 'invalid' | 'when_false';
  /** The matched texts, in text order. */
  matches: string[];
  /** UTF-16 ranges [start, end) of the matches in R. */
  ranges: Array<[number, number]>;
  /** The ops resolved from the matches, in order (up to and including a failing one). */
  ops: CommitOp[];
  /** The capture ran and its pattern matched nothing (§9.4). */
  no_match?: true;
  /** The regex step timed out or failed. */
  regex?: 'timed_out' | 'error';
};

/** What the `stored` / `display` transform hooks see (§10.1; D-276: the state after the reply's commit). */
export type TextTransformContext = {
  loaded: LoadedPreset;
  effect: 'stored' | 'display';
  input: 'assistant';
  options: OptionValues;
  char: string;
  user: string;
  global: Record<string, JsonValue>;
  /** The state for the history ending at this reply, its commit included. */
  state: Snapshot;
  /** Distance from the end of the history (the reply being committed is 0). */
  distance: number;
  /** Per-transform time budget in milliseconds. */
  budgetMs: number;
};

export type TextTransformResult = string | { text: string; diagnostics?: readonly MorsDiagnostic[]; trace?: unknown };

/** A transform effect on one assistant text (default: transforms.ts `textEffect`). */
export type ApplyTextTransforms = (text: string, ctx: TextTransformContext) => TextTransformResult | Promise<TextTransformResult>;

/** Leaves the text as it is (for callers that want the commit stage without transforms). */
export const identityTextTransforms: ApplyTextTransforms = (text) => text;

/** The default `stored` and `display` hook: the preset's transforms (transforms.ts). */
export const presetTextTransforms: ApplyTextTransforms = (text, ctx) => textEffect(text, ctx);

/** Runs a regex job (the capture matching). Default: the process-wide regex child (regex/runner.ts). */
export type RegexMatcher = (job: RegexJob) => Promise<JobResult>;

export type StateHooks = {
  /** The `stored` effect (§10.1) on the stripped reply; default the preset's transforms. */
  applyStored?: ApplyTextTransforms;
  /** The `display` effect on the stored reply, reading the state after the commit; default the preset's transforms. */
  applyDisplay?: ApplyTextTransforms;
  match?: RegexMatcher;
};

/** A case or caller input that state functions can't use (a malformed commit, a commit that does not apply). */
export class StateInputError extends Error {
  constructor(
    message: string,
    readonly path: string,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------------------------------- defaults

const clone = (v: JsonValue | Value | undefined): Value => fromJson(v ?? null);

/** Declared chat variables with their defaults (null when none), in declaration order (§9.2). */
export function defaultChatState(loaded: LoadedPreset): Record<string, JsonValue> {
  const out = newMap();
  for (const [name, v] of loaded.variables.chat) define(out, name, clone(v.default));
  return out as Record<string, JsonValue>;
}

/** The state of an empty history: declared defaults, no picks. */
export function initialSnapshot(loaded: LoadedPreset): Snapshot {
  return { chat: defaultChatState(loaded), picks: {} };
}

function chatTypes(loaded: LoadedPreset): Record<string, VarType> {
  const out: Record<string, VarType> = {};
  for (const [name, v] of loaded.variables.chat) out[name] = v.type ?? 'any';
  return out;
}

function copySnapshot(s: Snapshot): { chat: ValueMap; picks: ValueMap } {
  return { chat: clone(s.chat) as ValueMap, picks: clone(s.picks) as ValueMap };
}

// ---------------------------------------------------------------------------------------------------- ops

const VAR_PATH = /^chat\.[a-z][a-z0-9_]{0,63}(\.[A-Za-z0-9_]{1,64})*$/;
const OP_NAMES: readonly CommitOpName[] = ['set', 'push', 'remove', 'append', 'add', 'unset', 'pop', 'shift', 'merge', 'patch'];

type OpResult = { ok: true; chat: ValueMap; warning?: string } | { ok: false; reason: string; message: string };

const fail = (reason: string, message: string): { ok: false; reason: string; message: string } => ({ ok: false, reason, message });

/** The value at `keys` inside `v`: null when missing; undefined when a non-map is on the way. */
function getPath(v: Value, keys: readonly string[]): Value | undefined {
  let cur: Value = v;
  for (const k of keys) {
    if (cur === null) return null;
    if (!isMap(cur)) return undefined;
    cur = mapGet(cur, k) ?? null;
  }
  return cur;
}

/** `v` with `keys` set to `value`, creating maps for null or missing members; undefined when a non-map is in the way. */
function setPath(v: Value, keys: readonly string[], value: Value): Value | undefined {
  if (keys.length === 0) return value;
  const base = v === null ? newMap() : v;
  if (!isMap(base)) return undefined;
  const [k, ...rest] = keys as [string, ...string[]];
  const child = setPath(mapGet(base, k) ?? null, rest, value);
  return child === undefined ? undefined : mapWith(base, k, child);
}

/**
 * Applies one resolved op to chat variables (a copy is returned; the input is not changed). `types` are the declared
 * types: a top-level value that does not fit its type is stored anyway, with a warning (§9.2).
 */
export function applyCommitOp(chat: ValueMap, op: CommitOp, types: Readonly<Record<string, VarType>> = {}): OpResult {
  if (!VAR_PATH.test(op.var)) return fail('var', `"${op.var}" is not a chat variable path.`);
  const [, name, ...keys] = op.var.split('.') as [string, string, ...string[]];
  const top = mapGet(chat, name) ?? null;
  const cur = getPath(top, keys);
  if (cur === undefined) return fail('not_a_map', `${op.var}: a value on the way is not a map.`);
  let next: Value;
  switch (op.op) {
    case 'set':
      next = clone(op.value);
      break;
    case 'unset':
      next = null;
      break;
    case 'push':
      if (cur !== null && !Array.isArray(cur)) return fail('not_a_list', `push onto ${op.var}, which holds a ${typeName(cur)}, not a list.`);
      next = [...(cur ?? []), clone(op.value)];
      break;
    case 'remove': {
      if (cur !== null && !Array.isArray(cur)) return fail('not_a_list', `remove from ${op.var}, which holds a ${typeName(cur)}, not a list.`);
      const v = clone(op.value);
      next = cur === null ? null : cur.filter((x) => !equals(x, v));
      break;
    }
    case 'pop':
    case 'shift':
      if (cur !== null && !Array.isArray(cur)) return fail('not_a_list', `${op.op} from ${op.var}, which holds a ${typeName(cur)}, not a list.`);
      next = cur === null || cur.length === 0 ? cur : op.op === 'pop' ? cur.slice(0, -1) : cur.slice(1);
      break;
    case 'append':
      if (typeof op.value !== 'string') return fail('not_text', `append to ${op.var} needs text, got a ${typeName(clone(op.value))}.`);
      if (cur !== null && typeof cur !== 'string') return fail('not_text', `append to ${op.var}, which holds a ${typeName(cur)}, not text.`);
      next = (cur ?? '') + op.value;
      break;
    case 'add': {
      const a = asNumber(cur);
      const b = asNumber(clone(op.value));
      if (a === undefined) return fail('not_numeric', `add to ${op.var}, which holds a ${typeName(cur)}${typeof cur === 'string' ? ' that is not numeric' : ''}.`);
      if (b === undefined) return fail('not_numeric', `add ${JSON.stringify(op.value)} to ${op.var}: not a number.`);
      next = a + b;
      if (!Number.isFinite(next)) return fail('not_numeric', `add to ${op.var} gives a number out of range.`);
      break;
    }
    case 'merge': {
      const v = clone(op.value);
      if (!isMap(cur)) return fail('not_an_object', `merge into ${op.var}, which holds a ${typeName(cur)}, not a map.`);
      if (!isMap(v)) return fail('not_an_object', `merge into ${op.var} needs a JSON object, got a ${typeName(v)}.`);
      next = deepMerge(cur, v, op.key);
      break;
    }
    case 'patch': {
      const r = jsonPatch(cur, clone(op.value));
      if (!r.ok) return fail('patch', `patch of ${op.var}: ${r.message}`);
      next = r.value;
      break;
    }
    default:
      return fail('op', `unknown op "${String((op as { op: unknown }).op)}".`);
  }
  const whole = setPath(top, keys, next);
  if (whole === undefined) return fail('not_a_map', `${op.var}: a value on the way is not a map.`);
  const out = mapWith(chat, name, whole);
  const declared = Object.hasOwn(types, name) ? types[name] : undefined;
  if (!fitsType(whole, declared)) return { ok: true, chat: out, warning: `chat.${name} is declared ${declared} but gets a ${typeName(whole)}; stored anyway` };
  return { ok: true, chat: out };
}

/**
 * Deep merge of two maps (rp-core reading of §9.4 `merge`): members of `source` replace those of `target`, except
 * that two maps merge recursively and, with `key`, two lists whose elements are all maps merge element by element:
 * a source element whose `key` member equals (§7.4) that of a target element deep-merges into it, any other is
 * appended. Other lists are replaced.
 */
export function deepMerge(target: ValueMap, source: ValueMap, key?: string): ValueMap {
  const out = clone(target) as ValueMap;
  for (const k of Object.keys(source)) {
    const s = source[k] as Value;
    const t = mapGet(out, k);
    if (isMap(t) && isMap(s)) define(out, k, deepMerge(t, s, key));
    else if (key !== undefined && Array.isArray(t) && Array.isArray(s) && t.every(isMap) && s.every(isMap)) define(out, k, mergeList(t as ValueMap[], s as ValueMap[], key));
    else define(out, k, clone(s));
  }
  return out;
}

function mergeList(target: ValueMap[], source: ValueMap[], key: string): Value[] {
  const out: ValueMap[] = target.map((x) => clone(x) as ValueMap);
  for (const e of source) {
    const ek = mapGet(e, key);
    const i = ek === undefined ? -1 : out.findIndex((x) => Object.hasOwn(x, key) && equals(x[key] as Value, ek));
    if (i >= 0) out[i] = deepMerge(out[i]!, e, key);
    else out.push(clone(e) as ValueMap);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- RFC 6902


class PatchError extends Error {}

/** RFC 6901: "" → []; otherwise "/"-separated reference tokens with ~1 → "/" and ~0 → "~". */
function parsePointer(p: unknown): string[] {
  if (typeof p !== 'string') throw new PatchError('a path must be a string');
  if (p === '') return [];
  if (!p.startsWith('/')) throw new PatchError(`"${p}" is not a JSON pointer`);
  return p
    .slice(1)
    .split('/')
    .map((t) => {
      if (/~[^01]|~$/.test(t)) throw new PatchError(`"${p}" has a bad ~ escape`);
      return t.replace(/~1/g, '/').replace(/~0/g, '~');
    });
}

const ARRAY_INDEX = /^(0|[1-9][0-9]*)$/;

function arrayIndex(token: string, len: number, allowEnd: boolean): number {
  if (!ARRAY_INDEX.test(token)) throw new PatchError(`"${token}" is not an array index`);
  const i = Number(token);
  if (i > len || (!allowEnd && i === len)) throw new PatchError(`index ${i} is out of range`);
  return i;
}

/** The value at a pointer (must exist). */
function pointerGet(doc: Value, tokens: readonly string[]): Value {
  let cur = doc;
  for (const t of tokens) {
    if (Array.isArray(cur)) cur = cur[arrayIndex(t, cur.length, false)] as Value;
    else if (isMap(cur)) {
      if (!Object.hasOwn(cur, t)) throw new PatchError(`no member "${t}"`);
      cur = cur[t] as Value;
    } else throw new PatchError(`cannot step into a ${typeName(cur)}`);
  }
  return cur;
}

/** `doc` with the container at `tokens[:-1]` replaced by `edit(container, lastToken)`. Copies along the path. */
function pointerEdit(doc: Value, tokens: readonly string[], edit: (parent: Value, last: string) => Value): Value {
  if (tokens.length === 1) return edit(doc, tokens[0]!);
  const [t, ...rest] = tokens as [string, ...string[]];
  if (Array.isArray(doc)) {
    const i = arrayIndex(t, doc.length, false);
    const out = [...doc];
    out[i] = pointerEdit(doc[i] as Value, rest, edit);
    return out;
  }
  if (isMap(doc)) {
    if (!Object.hasOwn(doc, t)) throw new PatchError(`no member "${t}"`);
    return mapWith(doc, t, pointerEdit(doc[t] as Value, rest, edit));
  }
  throw new PatchError(`cannot step into a ${typeName(doc)}`);
}

function patchAdd(doc: Value, tokens: readonly string[], value: Value): Value {
  if (tokens.length === 0) return value;
  return pointerEdit(doc, tokens, (parent, last) => {
    if (Array.isArray(parent)) {
      const i = last === '-' ? parent.length : arrayIndex(last, parent.length, true);
      const out = [...parent];
      out.splice(i, 0, value);
      return out;
    }
    if (isMap(parent)) return mapWith(parent, last, value);
    throw new PatchError(`cannot add a member to a ${typeName(parent)}`);
  });
}

function patchRemove(doc: Value, tokens: readonly string[]): Value {
  if (tokens.length === 0) throw new PatchError('cannot remove the whole document');
  return pointerEdit(doc, tokens, (parent, last) => {
    if (Array.isArray(parent)) {
      const i = arrayIndex(last, parent.length, false);
      return [...parent.slice(0, i), ...parent.slice(i + 1)];
    }
    if (isMap(parent)) {
      if (!Object.hasOwn(parent, last)) throw new PatchError(`no member "${last}"`);
      const out = newMap();
      for (const k of Object.keys(parent)) if (k !== last) define(out, k, parent[k] as Value);
      return out;
    }
    throw new PatchError(`cannot remove from a ${typeName(parent)}`);
  });
}

/** RFC 6902 JSON Patch over a value: add, remove, replace, move, copy, test. All or nothing. */
export function jsonPatch(doc: Value, patch: Value): { ok: true; value: Value } | { ok: false; message: string } {
  if (!Array.isArray(patch)) return { ok: false, message: 'a JSON Patch is an array of operations' };
  let cur = doc;
  try {
    patch.forEach((raw, n) => {
      if (!isMap(raw)) throw new PatchError(`operation ${n} is not an object`);
      const op = mapGet(raw, 'op');
      const path = parsePointer(mapGet(raw, 'path'));
      const need = (): Value => {
        if (!Object.hasOwn(raw, 'value')) throw new PatchError(`operation ${n} (${String(op)}) has no value`);
        return clone(raw.value as Value);
      };
      switch (op) {
        case 'add':
          cur = patchAdd(cur, path, need());
          break;
        case 'remove':
          pointerGet(cur, path);
          cur = patchRemove(cur, path);
          break;
        case 'replace': {
          const v = need();
          pointerGet(cur, path);
          cur = path.length === 0 ? v : patchAdd(patchRemove(cur, path), path, v);
          break;
        }
        case 'move': {
          const from = parsePointer(mapGet(raw, 'from'));
          const v = pointerGet(cur, from);
          if (from.length < path.length && from.every((t, i) => t === path[i])) throw new PatchError(`operation ${n}: cannot move a value into itself`);
          if (from.length === path.length && from.every((t, i) => t === path[i])) break;
          cur = patchAdd(patchRemove(cur, from), path, v);
          break;
        }
        case 'copy': {
          const from = parsePointer(mapGet(raw, 'from'));
          cur = patchAdd(cur, path, clone(pointerGet(cur, from)));
          break;
        }
        case 'test':
          if (!jsonEqual(pointerGet(cur, path), need())) throw new PatchError(`operation ${n}: test failed`);
          break;
        default:
          throw new PatchError(`operation ${n}: unknown op ${JSON.stringify(op ?? null)}`);
      }
    });
  } catch (e) {
    if (e instanceof PatchError) return { ok: false, message: e.message };
    throw e;
  }
  return { ok: true, value: cur };
}

// ---------------------------------------------------------------------------------------------------- captures: ops

/** The `as` conversion of captured text (§9.4); undefined when it fails. Without `as` the text is kept. */
export function convertCaptured(text: string, as: CaptureConversion | undefined): Value | undefined {
  switch (as ?? 'text') {
    case 'text':
      return text;
    case 'number':
      return isNumericString(text) ? Number(text) : undefined;
    case 'bool': {
      const l = text.toLowerCase();
      return l === 'true' || l === '1' ? true : l === 'false' || l === '0' ? false : undefined;
    }
    case 'json':
      try {
        return fromJson(JSON.parse(text));
      } catch {
        return undefined;
      }
  }
  return undefined;
}

/** A capture op with its value template expanded for one match and converted: the op a commit carries. */
export function resolveCaptureOp(op: CaptureOp, m: RegexMatch): { ok: true; op: CommitOp } | { ok: false; reason: string; message: string } {
  const view = { match: m.match, captures: m.captures, groups: m.groups ?? undefined };
  switch (op.op) {
    case 'unset':
    case 'pop':
    case 'shift':
      return { ok: true, op: { op: op.op, var: op.var } };
    case 'add': {
      const text = expandTemplate(op.value, view, 'capture');
      const n = asNumber(text);
      if (n === undefined) return fail('not_numeric', `add ${JSON.stringify(text)} to ${op.var}: not a number.`);
      return { ok: true, op: { op: 'add', var: op.var, value: n } };
    }
    case 'merge':
    case 'patch': {
      const text = expandTemplate(op.value, view, 'capture');
      const v = convertCaptured(text, 'json');
      if (v === undefined) return fail('json', `${op.op} into ${op.var}: ${JSON.stringify(text)} is not JSON.`);
      const out: CommitOp = op.op === 'merge' ? { op: 'merge', var: op.var, value: v as JsonValue, ...(op.key !== undefined ? { key: op.key } : {}) } : { op: 'patch', var: op.var, value: v as JsonValue };
      return { ok: true, op: out };
    }
    default: {
      const text = expandTemplate(op.value, view, 'capture');
      const v = convertCaptured(text, op.as);
      if (v === undefined) return fail(`as_${op.as}`, `${op.op} ${op.var}: ${JSON.stringify(text)} does not convert to ${op.as}.`);
      if (op.op === 'append') {
        if (typeof v !== 'string') return fail('not_text', `append to ${op.var} needs text, got a ${typeName(v)}.`);
        return { ok: true, op: { op: 'append', var: op.var, value: v } };
      }
      return { ok: true, op: { op: op.op, var: op.var, value: v as JsonValue } };
    }
  }
}

/** Applies ops in order, all or nothing. */
export function applyCommitOps(
  chat: ValueMap,
  ops: readonly CommitOp[],
  types: Readonly<Record<string, VarType>> = {},
): { ok: true; chat: ValueMap; warnings: Array<{ index: number; message: string }> } | { ok: false; index: number; reason: string; message: string } {
  let cur = chat;
  const warnings: Array<{ index: number; message: string }> = [];
  for (let i = 0; i < ops.length; i++) {
    const r = applyCommitOp(cur, ops[i]!, types);
    if (!r.ok) return { ok: false, index: i, reason: r.reason, message: r.message };
    if (r.warning) warnings.push({ index: i, message: r.warning });
    cur = r.chat;
  }
  return { ok: true, chat: cur, warnings };
}

// ---------------------------------------------------------------------------------------------------- commits

/** The template part and picks of a commit from an assembly's staged writes (§9.3, §9.5); nothing at S0. */
export function stagedCommitParts(assembly: AssemblyResult, level: StateLevel = 'S2'): Pick<Commit, 'template' | 'picks'> {
  const ext = assembly.extensions['rp-core'];
  if (level === 'S0') return { template: [], picks: {} };
  const template: CommitOp[] = ext.writes.filter((w) => w.staged && w.target.startsWith('chat.')).map((w) => ({ op: 'set', var: w.target, value: clone(w.value) as JsonValue }));
  const picks = newMap();
  for (const p of ext.picks) define(picks, p.key, clone(ext.staged.picks[p.key] ?? p.value));
  return { template, picks: picks as Record<string, JsonValue> };
}

/**
 * Applies a commit to a state: template ops (one that does not apply is skipped), picks, then the capture ops all
 * or nothing. Returns the new state and what did not apply.
 */
export function applyCommit(state: Snapshot, commit: Commit, types: Readonly<Record<string, VarType>> = {}): { state: Snapshot; problems: string[] } {
  const s = copySnapshot(state);
  const problems: string[] = [];
  let chat = s.chat;
  commit.template.forEach((op, i) => {
    const r = applyCommitOp(chat, op, types);
    if (r.ok) chat = r.chat;
    else problems.push(`template op ${i}: ${r.message}`);
  });
  for (const k of Object.keys(commit.picks)) define(s.picks, k, clone(commit.picks[k]));
  if (commit.captures) {
    const r = applyCommitOps(chat, commit.captures, types);
    if (r.ok) chat = r.chat;
    else problems.push(`capture op ${r.index}: ${r.message} (no capture op applied)`);
  }
  return { state: { chat: chat as Record<string, JsonValue>, picks: s.picks as Record<string, JsonValue> }, problems };
}

/** Applies a manual commit (atomic). */
export function applyManual(state: Snapshot, manual: ManualCommit, types: Readonly<Record<string, VarType>> = {}): { state: Snapshot; problems: string[] } {
  const r = applyCommitOps(clone(state.chat) as ValueMap, manual.ops, types);
  if (!r.ok) return { state, problems: [`manual op ${r.index}: ${r.message} (no op of this manual commit applied)`] };
  return { state: { chat: r.chat as Record<string, JsonValue>, picks: { ...state.picks } }, problems: [] };
}

function opErrors(v: unknown, at: string, declared: ReadonlySet<string> | undefined): Array<{ path: string; message: string }> {
  const errs: Array<{ path: string; message: string }> = [];
  if (!isMap(v)) return [{ path: at, message: 'an op is an object {op, var, value?}.' }];
  if (!OP_NAMES.includes(v.op as CommitOpName)) errs.push({ path: `${at}/op`, message: `op must be one of ${OP_NAMES.join(', ')}.` });
  if (typeof v.var !== 'string' || !VAR_PATH.test(v.var)) errs.push({ path: `${at}/var`, message: 'var must be chat.<name> with optional .<key> segments.' });
  else if (declared && !declared.has(v.var.split('.')[1]!)) errs.push({ path: `${at}/var`, message: `chat.${v.var.split('.')[1]} is not a declared chat variable.` });
  const op = v.op as string;
  const hasValue = Object.hasOwn(v, 'value');
  if (['unset', 'pop', 'shift'].includes(op)) {
    if (hasValue) errs.push({ path: `${at}/value`, message: `${op} takes no value.` });
  } else if (OP_NAMES.includes(op as CommitOpName) && !hasValue) errs.push({ path: `${at}/value`, message: `${op} needs a value.` });
  if (op === 'append' && hasValue && typeof v.value !== 'string') errs.push({ path: `${at}/value`, message: 'append takes text.' });
  if (op === 'add' && hasValue && typeof v.value !== 'number') errs.push({ path: `${at}/value`, message: 'add takes a number.' });
  if (v.key !== undefined && (op !== 'merge' || typeof v.key !== 'string')) errs.push({ path: `${at}/key`, message: 'key is a string, for merge only.' });
  for (const k of Object.keys(v)) if (!['op', 'var', 'value', 'key'].includes(k)) errs.push({ path: `${at}/${k}`, message: `unknown member "${k}".` });
  return errs;
}

function opList(v: unknown, at: string, declared: ReadonlySet<string> | undefined, errs: Array<{ path: string; message: string }>): CommitOp[] {
  if (!Array.isArray(v)) {
    errs.push({ path: at, message: 'must be a list of ops.' });
    return [];
  }
  v.forEach((op, i) => errs.push(...opErrors(op, `${at}/${i}`, declared)));
  return v as CommitOp[];
}

/**
 * Reads a commit as a history carries it: `{template?, picks?, captures?, capture_error?}` (missing parts are empty;
 * `captures: null` is a failed capture step). `declared` limits `var` to declared chat variables.
 */
export function readCommit(v: unknown, at = '', declared?: ReadonlySet<string>): { commit?: Commit; errors: Array<{ path: string; message: string }> } {
  const errs: Array<{ path: string; message: string }> = [];
  if (!isMap(v)) return { errors: [{ path: at, message: 'a commit is an object {template, picks, captures, capture_error?}.' }] };
  const template = v.template === undefined ? [] : opList(v.template, `${at}/template`, declared, errs);
  let picks: Record<string, JsonValue> = {};
  if (v.picks !== undefined) {
    if (!isMap(v.picks)) errs.push({ path: `${at}/picks`, message: 'picks must be an object.' });
    else picks = v.picks as Record<string, JsonValue>;
  }
  const captures = v.captures === undefined ? [] : v.captures === null ? null : opList(v.captures, `${at}/captures`, declared, errs);
  for (const k of Object.keys(v)) if (!['template', 'picks', 'captures', 'capture_error'].includes(k)) errs.push({ path: `${at}/${k}`, message: `unknown member "${k}".` });
  if (errs.length > 0) return { errors: errs };
  const commit: Commit = { template, picks, captures };
  if (v.capture_error !== undefined) commit.capture_error = v.capture_error as unknown as CaptureError;
  return { commit, errors: [] };
}

/** Reads manual commits: one `{ops}` or a list of them. */
export function readManual(v: unknown, at = '', declared?: ReadonlySet<string>): { manual: ManualCommit[]; errors: Array<{ path: string; message: string }> } {
  const errs: Array<{ path: string; message: string }> = [];
  const list = Array.isArray(v) ? v : [v];
  const out: ManualCommit[] = [];
  list.forEach((m, i) => {
    const p = Array.isArray(v) ? `${at}/${i}` : at;
    if (!isMap(m)) return void errs.push({ path: p, message: 'a manual commit is {ops: [...]}.' });
    for (const k of Object.keys(m)) if (k !== 'ops') errs.push({ path: `${p}/${k}`, message: `unknown member "${k}".` });
    out.push({ ops: opList(m.ops, `${p}/ops`, declared, errs) });
  });
  return { manual: out, errors: errs };
}

/** The index of a message's active swipe: `active`, else the last swipe (-1 when it has none). */
export function activeSwipeIndex(m: { swipes?: readonly unknown[]; active?: number }): number {
  return m.active ?? (m.swipes?.length ?? 0) - 1;
}

/** The commit and manual commits that count for one message (§9.5: for swipes, the active swipe's). */
function messageState(m: StateMessage, at: string): { commit?: unknown; manual?: unknown; at: string } {
  if (m.swipes !== undefined) {
    const i = activeSwipeIndex(m);
    const sw = m.swipes[i];
    return { commit: sw?.commit, manual: sw?.manual, at: `${at}/swipes/${i}` };
  }
  return { commit: m.commit, manual: m.manual, at };
}

/**
 * The state for a history (§9.6): the declared defaults, then each message's commit and manual commits in path
 * order. With swipes, the active swipe's commit and manual commits count; a message with swipes must not carry
 * them itself. Malformed commits are errors; ops that do not apply are reported in `problems` and skipped (a
 * capture part or a manual commit all or nothing).
 */
export function replaySnapshot(
  loaded: LoadedPreset,
  history: readonly StateMessage[],
  base?: Snapshot,
): { snapshot: Snapshot; errors: Array<{ path: string; message: string }>; problems: Array<{ path: string; message: string }> } {
  const types = chatTypes(loaded);
  const declared = new Set(loaded.variables.chat.keys());
  let state = base ?? initialSnapshot(loaded);
  const errors: Array<{ path: string; message: string }> = [];
  const problems: Array<{ path: string; message: string }> = [];
  history.forEach((m, i) => {
    const at = `/history/${i}`;
    if (m.swipes !== undefined) {
      if (m.commit !== undefined) errors.push({ path: `${at}/commit`, message: 'a message with swipes carries its commits on the swipes.' });
      if (m.manual !== undefined) errors.push({ path: `${at}/manual`, message: 'a message with swipes carries its manual commits on the swipes.' });
    }
    const s = messageState(m, at);
    if (s.commit !== undefined && s.commit !== null) {
      const r = readCommit(s.commit, `${s.at}/commit`, declared);
      errors.push(...r.errors);
      if (r.commit) {
        const a = applyCommit(state, r.commit, types);
        state = a.state;
        for (const p of a.problems) problems.push({ path: `${s.at}/commit`, message: p });
      }
    }
    if (s.manual !== undefined && s.manual !== null) {
      const r = readManual(s.manual, `${s.at}/manual`, declared);
      errors.push(...r.errors);
      if (r.errors.length === 0) {
        for (const man of r.manual) {
          const a = applyManual(state, man, types);
          state = a.state;
          for (const p of a.problems) problems.push({ path: `${s.at}/manual`, message: p });
        }
      }
    }
  });
  return { snapshot: state, errors, problems };
}

/**
 * The state after each message of a history (§9.6; §10.3 reads it for the prompt and display effects): entry `i` is
 * the state for the history that ends at message `i`, its commits included. Same rules as replaySnapshot.
 */
export function replayStates(
  loaded: LoadedPreset,
  history: readonly StateMessage[],
): { states: Snapshot[]; errors: Array<{ path: string; message: string }>; problems: Array<{ path: string; message: string }> } {
  const states: Snapshot[] = [];
  const errors: Array<{ path: string; message: string }> = [];
  const problems: Array<{ path: string; message: string }> = [];
  let state = initialSnapshot(loaded);
  history.forEach((m, i) => {
    const r = replaySnapshot(loaded, [m], state);
    const fix = (x: { path: string; message: string }) => ({ path: x.path.replace(/^\/history\/0/, `/history/${i}`), message: x.message });
    errors.push(...r.errors.map(fix));
    problems.push(...r.problems.map(fix));
    state = r.snapshot;
    states.push(state);
  });
  return { states, errors, problems };
}

// ---------------------------------------------------------------------------------------------------- strip and tidy

const BREAK = /\r\n|\r|\n/g;

/** The union of non-empty ranges, sorted, clamped to [0, length]. */
function mergeRanges(ranges: ReadonlyArray<readonly [number, number]>, length = Infinity): Array<[number, number]> {
  const sorted = ranges
    .map(([s, e]) => [Math.max(0, s), Math.min(length, e)] as [number, number])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  return merged;
}

/**
 * Removes the union of `ranges` (UTF-16 [start, end)) from `text`, then, only when something was removed, tidies
 * (§9.4 step 4, D-274): trailing spaces and tabs on the lines that contained a removed range, runs of three or more
 * line breaks to two, leading and trailing whitespace trimmed. Empty ranges remove nothing.
 */
export function stripAndTidy(text: string, ranges: ReadonlyArray<readonly [number, number]>): { text: string; removed: boolean } {
  const merged = mergeRanges(ranges, text.length);
  if (merged.length === 0) return { text, removed: false };
  let out = '';
  let at = 0;
  const points: number[] = [];
  for (const [s, e] of merged) {
    out += text.slice(at, s);
    points.push(out.length);
    at = e;
  }
  out += text.slice(at);
  // Trailing spaces and tabs on the lines that hold a removal point.
  const lines: Array<{ start: number; end: number; brk: string }> = [];
  let start = 0;
  for (const m of out.matchAll(BREAK)) {
    lines.push({ start, end: m.index, brk: m[0] });
    start = m.index + m[0].length;
  }
  lines.push({ start, end: out.length, brk: '' });
  let pi = 0;
  let tidied = '';
  for (const l of lines) {
    let affected = false;
    while (pi < points.length && points[pi]! <= l.end + (l.brk === '\r\n' ? 1 : 0)) {
      if (points[pi]! >= l.start) affected = true;
      pi++;
    }
    const body = out.slice(l.start, l.end);
    tidied += (affected ? trimEndSpacesTabs(body) : body) + l.brk;
  }
  tidied = tidied.replace(/(?:\r\n|\r|\n){3,}/g, (run) => (run.match(BREAK) ?? []).slice(0, 2).join(''));
  return { text: tidied.trim(), removed: true };
}

/** `s` without trailing spaces and tabs, in linear time (a backtracking `/[ \t]+$/` is quadratic on long runs). */
function trimEndSpacesTabs(s: string): string {
  let e = s.length;
  while (e > 0 && (s.charCodeAt(e - 1) === 32 || s.charCodeAt(e - 1) === 9)) e--;
  return s.slice(0, e);
}

// ---------------------------------------------------------------------------------------------------- captures

export type CaptureRunArgs = {
  loaded: LoadedPreset;
  /** The raw text R the captures read. */
  text: string;
  /** The working copy's start: the baseline plus staged writes. */
  chat: Record<string, JsonValue>;
  options: OptionValues;
  /** S0: matches are found (and stripped by the caller) but no op is applied. */
  level?: StateLevel;
  budgetMs?: number;
  match?: RegexMatcher;
};

export type CaptureRun = {
  /** Steps 1–3 completed: the ops in §9.4 order (empty at S0). */
  ok: boolean;
  ops: CommitOp[];
  /** The working copy after the ops (unchanged when !ok). */
  chat: Record<string, JsonValue>;
  error?: CaptureError;
  trace: CaptureTrace[];
  /** Ranges of `strip: true` captures; empty when a regex step timed out or failed. */
  strip: Array<[number, number]>;
  diagnostics: MorsDiagnostic[];
};

function captureWhen(loaded: LoadedPreset, i: number, c: Capture): CompiledExpr | null | undefined {
  if (c.when === undefined) return undefined;
  const compiled = loaded.compiled?.captures[i]?.when;
  if (compiled) return compiled;
  const r = compileExpr(c.when, { id: c.id, path: `/captures/${i}/when`, check: { kind: 'capture_when' } });
  return r.ok ? r.expr : null;
}

/** §9.4 steps 1–3 (and the strip ranges of step 4) over one text. */
export async function runCaptures(args: CaptureRunArgs): Promise<CaptureRun> {
  const { loaded, text } = args;
  const captures = loaded.preset.captures ?? [];
  const diags = new Diagnostics();
  const types = chatTypes(loaded);
  const level = args.level ?? 'S2';
  const budget = args.budgetMs ?? DEFAULT_STEP_BUDGET_MS;
  const trace: CaptureTrace[] = [];
  const start = clone(args.chat) as ValueMap;
  const env = {
    run: createRun(0n),
    roots: { opt: fromJson(args.options) },
    turn: new MemoryStore(),
    chat: new MemoryStore(Object.entries(start) as Array<[string, Value]>),
    picks: new MemoryStore(),
    chatTypes: types,
  };
  // Step 1: which captures run.
  const active: Array<{ index: number; capture: Capture; trace: CaptureTrace }> = [];
  captures.forEach((c, i) => {
    const t: CaptureTrace = { id: c.id, ran: false, matches: [], ranges: [], ops: [] };
    trace.push(t);
    const when = captureWhen(loaded, i, c);
    if (loaded.invalid.captures.has(i) || when === null) {
      t.reason = 'invalid';
      return;
    }
    if (when) {
      const r = evalExpr(when, { ...env, id: c.id, path: `/captures/${i}/when` });
      for (const d of r.diagnostics) diags.add(d);
      if (!truthy(r.value)) {
        t.reason = 'when_false';
        return;
      }
    }
    t.ran = true;
    active.push({ index: i, capture: c, trace: t });
  });
  const out: CaptureRun = { ok: true, ops: [], chat: start as Record<string, JsonValue>, trace, strip: [], diagnostics: diags.list };
  if (active.length === 0) return out;
  // Matching: one job for the reply, one match step per capture.
  const steps: MatchStep[] = active.map((a) => ({ kind: 'match', id: a.capture.id, pattern: a.capture.pattern, flags: a.capture.flags ?? '' }));
  const job = await runJobSafely(args.match ?? ((j) => regexRunner().run(j)), { text, steps, stepBudgetMs: budget });
  const bad = job.steps.find((s) => s.status !== 'ok');
  if (bad) {
    const a = active[bad.index]!;
    a.trace.regex = bad.status === 'timed_out' ? 'timed_out' : 'error';
    if (bad.status === 'timed_out') {
      diags.add({ code: 'transform.timeout', message: `Capture ${a.capture.id} ran longer than its ${budget} ms budget and was stopped.`, id: a.capture.id, path: `/captures/${a.index}/pattern`, data: { budget_ms: budget } });
    }
    const reason = bad.status === 'timed_out' ? 'timeout' : 'regex_error';
    const message = bad.status === 'timed_out' ? `the pattern of ${a.capture.id} timed out` : `the pattern of ${a.capture.id} failed: ${bad.error ?? 'error'}`;
    out.ok = false;
    out.error = { capture: a.capture.id, reason, message };
    diags.add({ code: 'capture.error', message: `The captures of this reply failed (${message}); no capture op is applied and nothing is stripped.`, id: a.capture.id, path: `/captures/${a.index}`, data: { reason } });
    return out;
  }
  active.forEach((a, k) => {
    const matches = job.steps[k]!.matches ?? [];
    a.trace.matches = matches.map((m) => m.match);
    a.trace.ranges = matches.map((m) => [m.index, m.end]);
    if (matches.length === 0) a.trace.no_match = true;
    if (a.capture.strip !== false) for (const m of matches) out.strip.push([m.index, m.end]);
  });
  // Steps 2–3: ops on a working copy, all or nothing.
  if (level === 'S0') {
    for (const a of active) {
      if (a.trace.matches.length > 0 && a.capture.ops.length > 0) {
        diags.add({ code: 'state.unsupported', message: `This engine runs without chat state (S0): the ops of capture ${a.capture.id} are ignored; its matches are still stripped.`, id: a.capture.id, path: `/captures/${a.index}` });
      }
    }
    return out;
  }
  let chat = start;
  const warnings: MorsDiagnostic[] = [];
  outer: for (let k = 0; k < active.length; k++) {
    const a = active[k]!;
    const matches = job.steps[k]!.matches ?? [];
    for (let mi = 0; mi < matches.length; mi++) {
      for (let oi = 0; oi < a.capture.ops.length; oi++) {
        const spec = a.capture.ops[oi]!;
        const path = `/captures/${a.index}/ops/${oi}`;
        const resolved = resolveCaptureOp(spec, matches[mi]!);
        let applied: OpResult;
        if (resolved.ok) {
          a.trace.ops.push(resolved.op);
          applied = applyCommitOp(chat, resolved.op, types);
        } else applied = resolved;
        if (!applied.ok) {
          out.ok = false;
          out.error = { capture: a.capture.id, match: mi, op: oi, reason: applied.reason, message: applied.message };
          diags.add({
            code: 'capture.error',
            message: `Capture ${a.capture.id}, match ${mi + 1}, op ${oi + 1} (${spec.op}) failed: ${applied.message} No capture op of this reply is applied.`,
            id: a.capture.id,
            path,
            data: { match: mi, op: oi, reason: applied.reason },
          });
          break outer;
        }
        out.ops.push((resolved as { op: CommitOp }).op);
        if (applied.warning) warnings.push({ code: 'logic.type', level: 'warning', message: `Capture ${a.capture.id}: ${applied.warning}.`, id: a.capture.id, path });
        chat = applied.chat;
      }
    }
  }
  if (out.ok) {
    out.chat = chat as Record<string, JsonValue>;
    for (const w of warnings) diags.add(w);
  } else out.ops = [];
  return out;
}

// ---------------------------------------------------------------------------------------------------- commit stage

export type ReplyStatus = 'completed' | 'stopped' | 'failed';

export type CommitReplyArgs = {
  loaded: LoadedPreset;
  /** The assembly that produced the reply (its snapshot is the baseline; its staged writes and picks commit). */
  assembly: AssemblyResult;
  gen: { type: GenerationType };
  reply: { text: string; status?: ReplyStatus };
  /** For `continue`: the raw text of the message being extended (the captures read it followed by the reply). */
  original?: string;
  level?: StateLevel;
  char: string;
  user: string;
  global?: Record<string, JsonValue>;
  /** Per-step regex budget and per-transform budget, in milliseconds (default 100). */
  budgetMs?: number;
  hooks?: StateHooks;
};

export type CommitOutcome = {
  status: 'committed' | 'discarded';
  /** Why nothing was committed. */
  discarded?: 'quiet' | 'impersonate' | 'stopped' | 'failed';
  /** The reply's commit (null when discarded). For `continue` it replaces the extended message's commit. */
  commit: Commit | null;
  /** `continue`: the id (or index) of the message whose commit this one replaces. */
  replaces?: string | number;
  /** The baseline the commit applies to. */
  state_before: Snapshot;
  /** The state for the history ending at this reply (picks included). Unchanged when discarded. */
  state_after: Snapshot;
  /** The raw text R the captures read. */
  raw?: string;
  /** The stored message: stripped, tidied, then the `stored` transforms. */
  stored?: string;
  /** The display text of the stored message (raw, untrusted: sanitise before a person sees it). */
  display?: string;
  captures: CaptureTrace[];
  /** The union of removed ranges in R. */
  stripped: Array<[number, number]>;
  transforms?: { stored?: unknown; display?: unknown };
  diagnostics: MorsDiagnostic[];
};

async function runText(hook: ApplyTextTransforms | undefined, text: string, ctx: TextTransformContext, diags: Diagnostics): Promise<{ text: string; trace?: unknown }> {
  const r = await (hook ?? presetTextTransforms)(text, ctx);
  if (typeof r === 'string') return { text: r };
  for (const d of r.diagnostics ?? []) diags.add(d);
  return { text: r.text, ...(r.trace !== undefined ? { trace: r.trace } : {}) };
}

/** The commit stage of one reply (§9.3–§9.5, §9.4 steps 1–5). */
export async function commitReply(args: CommitReplyArgs): Promise<CommitOutcome> {
  const { loaded, assembly } = args;
  const ext = assembly.extensions['rp-core'];
  const level = args.level ?? 'S2';
  const diags = new Diagnostics();
  const before: Snapshot = { chat: clone(ext.snapshot.chat) as Record<string, JsonValue>, picks: clone(ext.snapshot.picks) as Record<string, JsonValue> };
  const status = args.reply.status ?? 'completed';
  const discard = args.gen.type === 'quiet' || args.gen.type === 'impersonate' ? args.gen.type : status !== 'completed' ? status : undefined;
  if (discard !== undefined) {
    return { status: 'discarded', discarded: discard, commit: null, state_before: before, state_after: before, captures: [], stripped: [], diagnostics: diags.list };
  }
  const types = chatTypes(loaded);
  const parts = stagedCommitParts(assembly, level);
  const staged = applyCommit(before, { ...parts, captures: [] }, types).state;
  const raw = args.gen.type === 'continue' && args.original !== undefined ? args.original + args.reply.text : args.reply.text;
  const budget = args.budgetMs ?? DEFAULT_STEP_BUDGET_MS;
  const cap = await runCaptures({ loaded, text: raw, chat: staged.chat, options: ext.options, level, budgetMs: budget, ...(args.hooks?.match ? { match: args.hooks.match } : {}) });
  for (const d of cap.diagnostics) diags.add(d);
  const commit: Commit = { ...parts, captures: cap.ok ? (level === 'S0' ? [] : cap.ops) : null };
  if (cap.error) commit.capture_error = cap.error;
  const after = applyCommit(before, commit, types).state;
  const stripped = stripAndTidy(raw, cap.strip);
  const ctx = (effect: 'stored' | 'display'): TextTransformContext => ({
    loaded,
    effect,
    input: 'assistant',
    options: ext.options,
    char: args.char,
    user: args.user,
    global: args.global ?? {},
    state: after,
    distance: 0,
    budgetMs: budget,
  });
  const stored = await runText(args.hooks?.applyStored, stripped.text, ctx('stored'), diags);
  const out: CommitOutcome = {
    status: 'committed',
    commit,
    state_before: before,
    state_after: after,
    raw,
    stored: stored.text,
    captures: cap.trace,
    stripped: mergeRanges(cap.strip),
    diagnostics: diags.list,
  };
  const transforms: { stored?: unknown; display?: unknown } = {};
  if (stored.trace !== undefined) transforms.stored = stored.trace;
  const d = await runText(args.hooks?.applyDisplay, stored.text, ctx('display'), diags);
  out.display = d.text;
  if (d.trace !== undefined) transforms.display = d.trace;
  if (Object.keys(transforms).length > 0) out.transforms = transforms;
  if (args.gen.type === 'continue' && ext.target) out.replaces = ext.target.id ?? ext.target.index;
  return out;
}

// ---------------------------------------------------------------------------------------------------- §9.7

export type ReprocessArgs = {
  loaded: LoadedPreset;
  /** The state before the message (its baseline). */
  baseline: Snapshot;
  /** The message's current commit. */
  commit: Commit;
  /** The message's current stored text, as edited. */
  text: string;
  options: OptionValues;
  level?: StateLevel;
  budgetMs?: number;
  match?: RegexMatcher;
};

export type ReprocessOutcome = {
  /** `replaced`: the capture part was replaced; `kept`: a capture failed and the old commit stays. */
  status: 'replaced' | 'kept';
  commit: Commit;
  /** State after the message with its old commit, and with the commit now in force (the trace's before / after). */
  before: Snapshot;
  after: Snapshot;
  captures: CaptureTrace[];
  diagnostics: MorsDiagnostic[];
};

/**
 * Reprocess (§9.7): captures steps 1–3 over the message's current text against its baseline plus its own template
 * writes; the capture part of the commit is replaced, the template part and picks kept. Nothing is stripped.
 */
export async function reprocess(args: ReprocessArgs): Promise<ReprocessOutcome> {
  const types = chatTypes(args.loaded);
  const before = applyCommit(args.baseline, args.commit, types).state;
  const working = applyCommit(args.baseline, { template: args.commit.template, picks: args.commit.picks, captures: [] }, types).state;
  const cap = await runCaptures({
    loaded: args.loaded,
    text: args.text,
    chat: working.chat,
    options: args.options,
    ...(args.level !== undefined ? { level: args.level } : {}),
    ...(args.budgetMs !== undefined ? { budgetMs: args.budgetMs } : {}),
    ...(args.match ? { match: args.match } : {}),
  });
  if (!cap.ok) return { status: 'kept', commit: args.commit, before, after: before, captures: cap.trace, diagnostics: cap.diagnostics };
  const commit: Commit = { template: args.commit.template, picks: args.commit.picks, captures: args.level === 'S0' ? [] : cap.ops };
  return { status: 'replaced', commit, before, after: applyCommit(args.baseline, commit, types).state, captures: cap.trace, diagnostics: cap.diagnostics };
}

/**
 * A manual commit (§9.7): ops on declared chat variables, applied all or nothing to `state` (the state after the
 * message that was last). Ops on undeclared variables or that do not apply give no commit and a reason.
 */
export function manualCommit(
  loaded: LoadedPreset,
  state: Snapshot,
  ops: readonly CommitOp[],
): { ok: true; commit: ManualCommit; before: Snapshot; after: Snapshot; diagnostics: MorsDiagnostic[] } | { ok: false; errors: Array<{ path: string; message: string }> } {
  const declared = new Set(loaded.variables.chat.keys());
  const errors: Array<{ path: string; message: string }> = [];
  ops.forEach((op, i) => errors.push(...opErrors(op, `/ops/${i}`, declared)));
  if (errors.length > 0) return { ok: false, errors };
  const types = chatTypes(loaded);
  const r = applyCommitOps(clone(state.chat) as ValueMap, ops, types);
  if (!r.ok) return { ok: false, errors: [{ path: `/ops/${r.index}`, message: r.message }] };
  const diagnostics: MorsDiagnostic[] = r.warnings.map((w) => ({ code: 'logic.type', level: 'warning', message: `Manual op ${w.index + 1}: ${w.message}.`, path: `/ops/${w.index}` }));
  const commit: ManualCommit = { ops: ops.map((o) => clone(o as unknown as JsonValue) as unknown as CommitOp) };
  return { ok: true, commit, before: state, after: { chat: r.chat as Record<string, JsonValue>, picks: { ...state.picks } }, diagnostics };
}

// ---------------------------------------------------------------------------------------------------- case hooks

/** The case hook for §9.6: replays the baseline history's commits; a malformed or non-applying commit is a case error. */
export function replayCaseHistory(loaded: LoadedPreset, history: readonly CaseHistoryMessage[]): Snapshot {
  const r = replaySnapshot(loaded, history as readonly StateMessage[]);
  const first = r.errors[0] ?? r.problems[0];
  if (first) throw new StateInputError(`replaying the history's commits: ${first.message}`, first.path);
  return r.snapshot;
}

/** The raw text of a case history message: `raw` (of the active swipe, for swipes), else its text. */
function rawText(m: CaseHistoryMessage): string {
  if (m.swipes !== undefined) {
    const sw = m.swipes[activeSwipeIndex(m)];
    const r = sw?.raw;
    return typeof r === 'string' ? r : (sw?.content ?? '');
  }
  return typeof m.raw === 'string' ? m.raw : (m.content ?? '');
}

/** The case hook for the commit stage (§9.3–§9.5): captures, strip and tidy, stored and display transforms. */
export async function commitCaseReply(args: {
  loaded: LoadedPreset;
  doc: CaseDocument;
  assembly: AssemblyResult;
  history: readonly CaseHistoryMessage[];
  hooks?: StateHooks;
}): Promise<CommitStage> {
  const { doc, assembly } = args;
  const reply = doc.reply!;
  const ext = assembly.extensions['rp-core'];
  const gen = doc.gen ?? { type: 'normal' as const };
  const target = ext.target ? args.history[ext.target.index] : undefined;
  const out = await commitReply({
    loaded: args.loaded,
    assembly,
    gen,
    reply: { text: reply.text, status: reply.status ?? 'completed' },
    ...(gen.type === 'continue' && target ? { original: rawText(target) } : {}),
    level: doc.engine?.state_level ?? 'S2',
    char: doc.card.name,
    user: doc.persona.name,
    global: doc.global ?? {},
    ...(doc.engine?.transform_timeout_ms !== undefined ? { budgetMs: doc.engine.transform_timeout_ms } : {}),
    ...(args.hooks ? { hooks: args.hooks } : {}),
  });
  const stage: CommitStage = {
    status: out.status,
    commit: out.commit as unknown as JsonValue,
    state_after: out.state_after as unknown as JsonValue,
    captures: out.captures,
    diagnostics: out.diagnostics,
  };
  if (out.discarded) stage.discarded = out.discarded;
  if (out.replaces !== undefined) stage.replaces = out.replaces;
  if (out.raw !== undefined) stage.raw = out.raw;
  if (out.stored !== undefined) stage.stored = out.stored;
  if (out.display !== undefined) stage.display = out.display;
  if (out.stripped.length > 0) stage.stripped = out.stripped;
  if (out.transforms) stage.transforms = out.transforms;
  return stage;
}
