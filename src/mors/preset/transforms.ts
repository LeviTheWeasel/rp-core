// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Transforms of a MORS preset (MORS Preset 0.1 §10, §10.1–§10.4, §11, §14, §15; lead's note D-275, D-276): find-
// and-replace rules over message text, in three independent effects.
//
// - Effects (§10.1, §10.2): `stored`, `prompt` and `display` are separate pipelines. Each one starts from the text
//   the caller passes (the stored text of the message); inside one effect the transforms run in document order,
//   each on the previous one's output. `g` replaces every match, otherwise the first.
// - Filters, in this order: the transform is valid (no load errors) and `enabled`; it lists the effect; it lists
//   the target's input (`assistant`, `user`, `reasoning`, `lore`; a system or narrator history message has no
//   input and matches no transform, rp-core reading); `depth` (prompt and display only, inclusive bounds on the
//   distance from the end, 0 = latest; `stored` ignores depth; a lore entry has no distance and is never filtered
//   by depth, rp-core reading); for `stored` re-runs on edit, `on_edit` (default true); then `when`.
// - State (§10.3, D-276): `when` and every `{{ expr }}` tag read `opt`, `chat` (and tags also `global`, `char`,
//   `user`) against the state for the history that ends at that message, that message's own commit included. The
//   caller gives that state per target (`TransformTarget.state`); without one the context's state is used (the
//   current state, the S1 reading of §10.3). Declared chat defaults sit under every state. Tags are evaluated
//   once per message and effect, before the message's regex job runs, so every match of that message sees the
//   same values.
// - `find` tags: each output tag's text is inserted escaped inside `(?:…)` (regex/escape.ts), so a value never
//   changes the pattern's structure; a pattern that does not compile once the values are in skips the transform
//   for that message with `transform.error` (§10.3, TR6; `data.check: "find_pattern"`). Since tags may stand only
//   where an atom may (W2-26, checked at load), no find that loads is known to reach that path; it stays as a guard.
//   A find made only of tags whose output tags all give "" does nothing for that message: its replace tags are not
//   evaluated and nothing is replaced (§10.2 / §10.3 rev 5, P4-11; the old reading R4-16 is now the text; not
//   recording the transform as applied is rp-core's, informative).
// - `replace` (§10.3): `$0` / `$&` / `{{match}}` (after `trim`), `$1`…`$99`, `$<name>`, `$$` follow the runner's
//   ECMAScript rules (regex/runner.ts `expandTemplate`); name tokens (§6.4) and output tags become literal text.
// - Time budget (§10.4, D-275): one message's pipeline for one effect is one job of the shared regex runner (a child
//   process); each transform on each message is one step with its own budget (`timeoutMs`, default 100 ms). A step
//   over budget, or whose output passes the runner's size cap, is skipped for that message with
//   `transform.timeout` (§10.4); a step that could not run (its pattern no longer compiles, the child process died,
//   the runner could not start) is skipped with `transform.error` (§14, TR6; `data.check: "runner"`, `data.failure`).
//   Either way the pipeline goes on with the text as it was before that step. A message with no transform to run
//   never reaches the child process.
// - Records (§15): per effect, every transform that applied to some target, with the messages it ran on (history
//   id, else `#index`; lore entries `lore:<id or index>`), its match count, and the messages it was skipped on
//   (`timed_out` for `transform.timeout`, `failed` for `transform.error`). The prompt hook hands its records to
//   `PromptTransformOptions.onRecords` (N-15-2), so a case runner can put them in its result.
// - `transform.not_portable` is a load diagnostic (check.ts); `listTransforms` surfaces it per transform with the
//   other flags (`on_edit`, `enabled`, validity). Non-portable and `native` transforms run (D-275).
//
// Entry points: `applyEffect(effect, targets | text, ctx)`, `applyStored(text, ctx)`, `displayText(text, ctx)` (raw
// display text: it is untrusted HTML, and only a view for people passes it through sanitize.ts), `textEffect` (the
// commit stage's stored / display hook shape), `listTransforms`, and the assembly hook `applyPromptTransforms` /
// `createPromptTransforms` (assemble.ts `ApplyPromptTransforms`). Nothing here evaluates anything but MORS Logic;
// message text is data and is never parsed.

import type { PromptTransformContext, PromptTransformTarget, Snapshot } from './assemble.ts';
import { isPortableMatchPattern } from './check.ts';
import { Diagnostics, type MorsDiagnostic } from './diagnostics.ts';
import type { LoadedPreset } from './load.ts';
import { createRun, evalExpr, fromJson, MemoryStore, outputText, truthy, type ChoiceInfo, type CompiledExpr, type LogicEnv, type ReadRecord, type RootName, type Value } from './logic/index.ts';
import type { PresetObserver, TransformObservation } from './observe.ts';
import { OUTPUT_LIMIT_BYTES, outputBytes, TooLarge } from './logic/values.ts';
import { choiceInfo } from './options.ts';
import { buildFindPattern } from './regex/escape.ts';
import { DEFAULT_STEP_BUDGET_MS, regexRunner, runJobSafely, type RegexRunner, type ReplacePart, type ReplaceStep } from './regex/runner.ts';
import type { JsonValue, OptionValue, Transform, TransformEffect, TransformInput } from './types.ts';

// ---------------------------------------------------------------------------------------------------- types

/** One text an effect runs on. */
export type TransformTarget = {
  /** The input it is (§10.1); null for a system / narrator message, which no transform matches. */
  input: TransformInput | null;
  text: string;
  /** Distance from the end of the history (0 = latest); null or absent for lore entries. Ignored by `stored`. */
  distance?: number | null;
  /** The message or lore entry id, for the trace and diagnostics. */
  id?: string;
  /** The name used in records and diagnostics; default the id, else `#<index in the call>` (lore: `lore:<…>`). */
  ref?: string;
  /** The state for the history that ends at this message, its commit included (§10.3); default `ctx.state`. */
  state?: Partial<Snapshot>;
};

export type TransformContext = {
  loaded: LoadedPreset;
  /** Effective option values (§4). */
  options: Readonly<Record<string, OptionValue>>;
  /** Character and persona names (`char`, `user`, name tokens). */
  char: string;
  user: string;
  global?: Record<string, JsonValue>;
  /** The state used for targets that carry none (S1: the current state). Declared defaults sit under it. */
  state?: Partial<Snapshot>;
  /** Budget per transform per message, in milliseconds (default 100). */
  timeoutMs?: number;
  /** The runner; default the process-wide one. */
  runner?: RegexRunner;
  /** Where run-time diagnostics go; a fresh collector when absent (the result carries them either way). */
  diagnostics?: Diagnostics;
  /** `stored` only: this is a re-run after the user edited the message, so only `on_edit` transforms run. */
  edit?: boolean;
  /** Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent (observe.ts). */
  observe?: PresetObserver;
};

/** What one transform did in one effect (§15; D-278 `transforms: {effect: [...]}`). */
export type TransformRecord = {
  id: string;
  /** Messages (id, else `#index`; lore entries `lore:<id or index>`) it ran on and finished in time. */
  messages: string[];
  /** How many matches it replaced, over all messages. */
  replaced: number;
  /** Messages where it was skipped with `transform.timeout` (time budget or output size). */
  timed_out?: string[];
  /** Messages where it was skipped with `transform.error` (pattern did not compile with the tag values in, runner failure). */
  failed?: string[];
};

export type EffectResult = {
  /** One text per target, in order. */
  texts: string[];
  /** Transforms that ran on at least one target, in document order. */
  transforms: TransformRecord[];
  /** Run-time diagnostics of this call (also added to `ctx.diagnostics` when given). */
  diagnostics: MorsDiagnostic[];
};

/** A transform as an integrator sees it: its flags and what the load said about it. */
export type TransformInfo = {
  id: string;
  index: number;
  effects: TransformEffect[];
  inputs: TransformInput[];
  enabled: boolean;
  /** `stored`: re-run when the user edits the message (default true). rp-core does not edit messages itself. */
  on_edit: boolean;
  /** False when the transform had load errors and never runs. */
  valid: boolean;
  /** Passes the four rules of §10.4 (tags removed). */
  portable: boolean;
  /** The `transform.not_portable` load diagnostic, when there is one (non-portable or declared `native`). */
  not_portable?: MorsDiagnostic;
};

// ---------------------------------------------------------------------------------------------------- info

/** Every transform of the preset with its flags and load verdicts, in document order. */
export function listTransforms(loaded: LoadedPreset): TransformInfo[] {
  return (loaded.preset.transforms ?? []).map((t, i) => {
    const report = loaded.compiled?.transforms[i]?.report;
    const notPortable = loaded.diagnostics.find((d) => d.code === 'transform.not_portable' && d.id === t.id && d.path?.startsWith(`/transforms/${i}/`));
    const info: TransformInfo = {
      id: t.id,
      index: i,
      effects: [...t.effects],
      inputs: [...t.inputs],
      enabled: t.enabled !== false,
      on_edit: t.on_edit !== false,
      valid: !loaded.invalid.transforms.has(i),
      portable: report?.portable ?? false,
    };
    if (notPortable) info.not_portable = notPortable;
    return info;
  });
}

// ---------------------------------------------------------------------------------------------------- state

type Env = { roots: Partial<Record<RootName, Value>>; chat: MemoryStore; picks: MemoryStore };

/** The Logic environment for one target: declared chat defaults, then the target's (or context's) state. */
function envFor(ctx: TransformContext, choices: Readonly<Record<string, ChoiceInfo>>, state: Partial<Snapshot> | undefined): Env & { choices: Readonly<Record<string, ChoiceInfo>> } {
  const chat = new MemoryStore();
  for (const [name, v] of ctx.loaded.variables.chat) chat.set(name, fromJson(v.default ?? null));
  for (const [k, v] of Object.entries(state?.chat ?? {})) chat.set(k, fromJson(v));
  const picks = new MemoryStore(Object.entries(state?.picks ?? {}).map(([k, v]) => [k, fromJson(v)] as [string, Value]));
  const roots: Partial<Record<RootName, Value>> = {
    opt: fromJson(ctx.options),
    global: fromJson(ctx.global ?? {}),
    char: ctx.char,
    user: ctx.user,
  };
  return { roots, chat, picks, choices };
}

function logicEnv(env: Env & { choices: Readonly<Record<string, ChoiceInfo>> }): LogicEnv {
  // Conditions and transform tags cannot draw, read `turn` or write (checked at load); the run and the turn store
  // are there only because the evaluator takes them.
  return { run: createRun(0n), roots: env.roots, turn: new MemoryStore(), chat: env.chat, picks: env.picks, choices: env.choices, isPortable: isPortableMatchPattern };
}

// ---------------------------------------------------------------------------------------------------- core

function messageRef(t: TransformTarget, index: number): string {
  if (t.ref !== undefined) return t.ref;
  if (t.input === 'lore') return `lore:${t.id ?? index}`;
  return t.id ?? `#${index}`;
}

function inDepth(t: Transform, distance: number | null | undefined, effect: TransformEffect): boolean {
  if (effect === 'stored' || t.depth === undefined) return true;
  if (distance === null || distance === undefined) return true;
  if (t.depth.min !== undefined && distance < t.depth.min) return false;
  if (t.depth.max !== undefined && distance > t.depth.max) return false;
  return true;
}

/** Evaluates one output tag to text; a value past the output limit is reported and gives undefined. */
function tagText(unit: CompiledExpr, env: LogicEnv, diags: Diagnostics, local: MorsDiagnostic[], sink?: ReadRecord[]): string | undefined {
  const r = evalExpr(unit, env);
  for (const d of r.diagnostics) local.push(diags.add(d));
  // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: the tag's reads.
  if (sink) for (const x of r.reads) sink.push(x);
  if (r.limitHit) return undefined;
  try {
    // §7.8 (rev 4, D-5): the 1 MiB bound is the UTF-8 length of the value's output form (7.6).
    if (outputBytes(r.value) > OUTPUT_LIMIT_BYTES) throw new TooLarge();
    return outputText(r.value);
  } catch (e) {
    if (!(e instanceof TooLarge)) throw e;
    local.push(
      diags.add({
        code: 'logic.limit',
        message: 'A transform tag produced more than 1 MiB of text; the transform is skipped for this message.',
        // §7.8: a tag's value is a value a template builds, not a block's output ("which also bounds the text of each
        // transform tag", `size`).
        data: { limit: 'size' },
        ...(unit.id !== undefined ? { id: unit.id } : {}),
        ...(unit.path !== undefined ? { path: unit.path } : {}),
      }),
    );
    return undefined;
  }
}

type Planned = { index: number; transform: Transform; step: ReplaceStep; reads?: TransformObservation['reads'] };

/**
 * Applies one effect to a list of targets (or to one text, as an assistant message at distance 0). Every target is
 * one regex job; the result has one text per target.
 */
export async function applyEffect(effect: TransformEffect, targets: readonly TransformTarget[] | string, ctx: TransformContext): Promise<EffectResult> {
  const list: readonly TransformTarget[] = typeof targets === 'string' ? [{ input: 'assistant', text: targets, distance: 0 }] : targets;
  const diags = ctx.diagnostics ?? new Diagnostics();
  const local: MorsDiagnostic[] = [];
  const { loaded } = ctx;
  const transforms = loaded.preset.transforms ?? [];
  const compiled = loaded.compiled?.transforms ?? [];
  const budget = ctx.timeoutMs ?? DEFAULT_STEP_BUDGET_MS;
  const choices = choiceInfo(loaded.options);
  const records = new Map<number, TransformRecord>();
  const record = (i: number): TransformRecord => {
    let r = records.get(i);
    if (!r) {
      r = { id: transforms[i]!.id, messages: [], replaced: 0 };
      records.set(i, r);
    }
    return r;
  };

  // The transforms that may run in this effect at all.
  const candidates: number[] = [];
  transforms.forEach((t, i) => {
    if (loaded.invalid.transforms.has(i) || t.enabled === false || !t.effects.includes(effect)) return;
    if (effect === 'stored' && ctx.edit === true && t.on_edit === false) return;
    if (!compiled[i]?.find) return; // not compiled (a custom load hook): nothing safe to run
    candidates.push(i);
  });

  // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: per target, one observation
  // per transform that passed the filters, handed over in document order once the target is done.
  // The two helpers are hoisted out of the target loop, so nothing is allocated per target without an observer.
  const observe = ctx.observe?.transform;
  type Seen = { list: TransformObservation[]; target: TransformTarget; k: number; ref: string; input: TransformObservation['input'] };
  const note = (seen: Seen, i: number, reads: TransformObservation['reads'], outcome: TransformObservation['outcome'], matches?: number, emptyFind?: boolean): void => {
    const o: TransformObservation = { effect, transform: transforms[i]!.id, index: i, target: seen.target, targetIndex: seen.k, ref: seen.ref, input: seen.input, outcome, reads };
    if (matches !== undefined) o.matches = matches;
    if (emptyFind) o.empty_find = true;
    seen.list.push(o);
  };
  const flush = (seen: Seen | undefined): void => {
    if (!seen) return;
    seen.list.sort((a, b) => a.index - b.index);
    for (const o of seen.list) observe!(o);
  };
  const texts: string[] = [];
  for (let k = 0; k < list.length; k++) {
    const target = list[k]!;
    const ref = messageRef(target, k);
    const input = target.input;
    const mine = input === null ? [] : candidates.filter((i) => transforms[i]!.inputs.includes(input) && inDepth(transforms[i]!, target.distance, effect));
    if (mine.length === 0) {
      texts.push(target.text);
      continue;
    }
    const seen: Seen | undefined = observe ? { list: [], target, k, ref, input: input! } : undefined;
    const env = logicEnv(envFor(ctx, choices, target.state ?? ctx.state));
    const planned: Planned[] = [];
    for (const i of mine) {
      const t = transforms[i]!;
      const unit = compiled[i]!;
      const reads: TransformObservation['reads'] | undefined = seen ? { when: [], find: [], replace: [] } : undefined;
      if (unit.when) {
        const r = evalExpr(unit.when, env);
        for (const d of r.diagnostics) local.push(diags.add(d));
        if (reads) reads.when = r.reads;
        if (!truthy(r.value)) {
          if (reads) note(seen!, i, reads, 'when_false');
          continue;
        }
      }
      // Tags in find, once per message and effect.
      const find = unit.find!;
      const values: string[] = [];
      let ok = true;
      for (const e of find.exprs) {
        if (e === undefined) {
          values.push('');
          continue;
        }
        const v = tagText(e, env, diags, local, reads?.find);
        if (v === undefined) {
          ok = false;
          break;
        }
        values.push(v);
      }
      // §10.2 rev 7 (the old reading R6-1 is now the text): replace tags are evaluated "unless its `find` has already
      // skipped it for that message (its tags exceeded a limit, 7.8, or the pattern does not compile after
      // interpolation, 10.3)", so a find tag that hits a limit skips the transform and its replace tags.
      if (!ok) {
        if (reads) note(seen!, i, reads, 'limit');
        continue;
      }
      // §10.3 rev 5 (P4-11; the old reading R4-16 is now the text): "A `find` made only of tags (output and comment
      // tags, nothing else; a `find` of comment tags only included) whose output tags all give `""` does nothing for
      // that message: its `replace` tags are not evaluated (10.2) and nothing is replaced." So no `(?:)` run and no
      // report from the replace tags; the find tags already reported their own problems ("Each of these evaluations
      // reports its own run-time problems", §10.2). The transform is not recorded as applied to that message (§15
      // records are informative). A find with any pattern text (`{{ x }}+`) still runs.
      if (find.scan.parts.every((p) => p.t === 'tag') && find.scan.tags.every((tag, k) => tag.kind !== 'output' || values[k] === '')) {
        if (reads) note(seen!, i, reads, 'no_match', 0, true);
        continue;
      }
      const pattern = buildFindPattern(find.scan, values);
      const flags = t.flags ?? 'g';
      try {
        // Compiling only checks syntax; matching happens in the child under the budget.
        new RegExp(pattern, flags);
      } catch (e) {
        // §10.2 rev 7 (was R6-1), as above: a find that does not compile after interpolation skips the transform for
        // this message (§10.3, `transform.error`) before its replace tags are evaluated.
        const rec = record(i);
        (rec.failed ??= []).push(ref);
        local.push(
          diags.add({
            code: 'transform.error',
            message: `The find pattern of transform "${t.id}" does not compile with its tag values in (${(e as Error).message}); the transform is skipped for this message.`,
            id: t.id,
            path: `/transforms/${i}/find`,
            data: { check: 'find_pattern', effect, message: ref, pattern },
          }),
        );
        if (reads) note(seen!, i, reads, 'error');
        continue;
      }
      // Replacement parts: author template text, the whole match, literal names and tag values.
      const parts: ReplacePart[] = [];
      const rep = unit.replace ?? { parts: [{ t: 'tpl' as const, s: t.replace ?? '' }], exprs: [] };
      let e = 0;
      for (const p of rep.parts) {
        if (p.t === 'tpl') parts.push({ t: 'tpl', s: p.s });
        else if (p.t === 'match') parts.push({ t: 'match' });
        else if (p.t === 'name') parts.push({ t: 'lit', s: p.which === 'char' ? ctx.char : ctx.user });
        else {
          const v = tagText(rep.exprs[e++]!, env, diags, local, reads?.replace);
          if (v === undefined) {
            ok = false;
            break;
          }
          parts.push({ t: 'lit', s: v });
        }
      }
      if (!ok) {
        if (reads) note(seen!, i, reads, 'limit');
        continue;
      }
      const step: ReplaceStep = { kind: 'replace', id: t.id, pattern, flags, parts };
      if (t.trim && t.trim.length > 0) step.trim = [...t.trim];
      const p: Planned = { index: i, transform: t, step };
      if (reads) p.reads = reads;
      planned.push(p);
    }
    if (planned.length === 0) {
      flush(seen);
      texts.push(target.text);
      continue;
    }
    const runner = ctx.runner ?? regexRunner();
    const job = await runJobSafely((j) => runner.run(j), { text: target.text, steps: planned.map((p) => p.step), stepBudgetMs: budget });
    for (const o of job.steps) {
      const p = planned[o.index]!;
      const rec = record(p.index);
      if (o.status === 'ok') {
        rec.messages.push(ref);
        rec.replaced += o.replaced ?? 0;
        if (p.reads) note(seen!, p.index, p.reads, (o.replaced ?? 0) > 0 ? 'matched' : 'no_match', o.replaced ?? 0);
        continue;
      }
      const ms = Math.round(o.ms * 10) / 10;
      if (o.status === 'error') {
        (rec.failed ??= []).push(ref);
        local.push(
          diags.add({
            code: 'transform.error',
            message: `Transform "${p.transform.id}" could not run on ${ref} (${effect}): ${o.error ?? 'the regex process failed'}; it is skipped for that message.`,
            id: p.transform.id,
            path: `/transforms/${p.index}`,
            data: { check: 'runner', effect, message: ref, status: 'error', failure: o.failure ?? 'exception', ms },
          }),
        );
        if (p.reads) note(seen!, p.index, p.reads, 'error');
        continue;
      }
      if (p.reads) note(seen!, p.index, p.reads, 'timeout');
      (rec.timed_out ??= []).push(ref);
      local.push(
        diags.add({
          code: 'transform.timeout',
          message:
            o.status === 'too_large'
              ? `Transform "${p.transform.id}" would make ${ref} too long (${effect}): ${o.error ?? 'over the output size limit'}; it is skipped for that message.`
              : `Transform "${p.transform.id}" ran longer than ${budget} ms on ${ref} (${effect}); it is skipped for that message.`,
          id: p.transform.id,
          path: `/transforms/${p.index}`,
          data: { effect, message: ref, budget_ms: budget, ms, ...(o.status === 'too_large' ? { status: 'too_large' } : {}) },
        }),
      );
    }
    flush(seen);
    texts.push(job.text);
  }
  const out = [...records.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
  return { texts, transforms: out, diagnostics: local };
}

/** The `stored` effect on one new or edited message text (default input `assistant`). Returns the stored text. */
export async function applyStored(
  text: string,
  ctx: TransformContext & { input?: TransformInput; id?: string },
): Promise<EffectResult & { text: string }> {
  const target: TransformTarget = { input: ctx.input ?? 'assistant', text };
  if (ctx.id !== undefined) target.id = ctx.id;
  const r = await applyEffect('stored', [target], ctx);
  return { ...r, text: r.texts[0]! };
}

/**
 * The `display` effect on one message's stored text: the raw display text (untrusted HTML; sanitise it before a
 * person sees it). Defaults: input `assistant`, distance 0 (the reply just committed), state `ctx.state` (for a new
 * reply: the state after its commit, §10.3).
 */
export async function displayText(
  text: string,
  ctx: TransformContext & { input?: TransformInput; distance?: number; id?: string },
): Promise<EffectResult & { text: string }> {
  const target: TransformTarget = { input: ctx.input ?? 'assistant', text, distance: ctx.distance ?? 0 };
  if (ctx.id !== undefined) target.id = ctx.id;
  const r = await applyEffect('display', [target], ctx);
  return { ...r, text: r.texts[0]! };
}

// ---------------------------------------------------------------------------------------------------- commit-stage hooks

/** What a commit stage hands a text hook (the shape of state.ts `TextTransformContext`, declared here structurally). */
export type TextHookContext = {
  loaded: LoadedPreset;
  effect: 'stored' | 'display';
  input: TransformInput;
  options: Readonly<Record<string, OptionValue>>;
  char: string;
  user: string;
  global: Record<string, JsonValue>;
  /** The state for the history ending at this message, its commit included. */
  state: Partial<Snapshot>;
  distance: number;
  budgetMs: number;
  id?: string;
  /** Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent. */
  observe?: PresetObserver;
};

/**
 * One effect on one text as a commit-stage hook (state.ts `applyStored` / `applyDisplay`): returns the text, this
 * call's diagnostics (the caller adds them to its collector) and the transform records as `trace`. Display text is
 * returned raw.
 */
export async function textEffect(text: string, c: TextHookContext): Promise<{ text: string; diagnostics: MorsDiagnostic[]; trace: TransformRecord[] }> {
  const target: TransformTarget = { input: c.input, text, distance: c.distance, state: c.state };
  if (c.id !== undefined) target.id = c.id;
  const r = await applyEffect(c.effect, [target], {
    loaded: c.loaded,
    options: c.options,
    char: c.char,
    user: c.user,
    global: c.global,
    state: c.state,
    timeoutMs: c.budgetMs,
    ...(c.observe ? { observe: c.observe } : {}), // observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent.
  });
  return { text: r.texts[0]!, diagnostics: r.diagnostics, trace: r.transforms };
}

// ---------------------------------------------------------------------------------------------------- the assembly hook

export type PromptTransformOptions = {
  /**
   * The state for the history that ends at a history target, its commit included (§10.3 S2); also asked for a
   * continue's partial text (kind `continue`: the history through the target, its commit and manual commits included;
   * reading R7-7). Return undefined (or omit the function) to use the assembly's snapshot: exact for the latest
   * message, the S1 reading for older ones. Lore entries always read the assembly's snapshot (§10.3).
   */
  stateFor?: (target: PromptTransformTarget, ctx: PromptTransformContext) => Partial<Snapshot> | undefined | Promise<Partial<Snapshot> | undefined>;
  timeoutMs?: number;
  runner?: RegexRunner;
  /**
   * Receives the prompt-effect transform records of each call (§15, N-15-2): one call per assembly, in document
   * order, history messages by id (else `#<history index>`), lore entries as `lore:<id>` (else `lore:<lore index>`).
   * An empty list when no transform applied.
   */
  onRecords?: (records: TransformRecord[], ctx: PromptTransformContext) => void;
  /**
   * Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: each observation also carries
   * the assembler's target (`prompt`).
   */
  observe?: PresetObserver;
};

/** Builds the `applyPromptTransforms` hook of assemble.ts. */
export function createPromptTransforms(opts: PromptTransformOptions = {}): (targets: readonly PromptTransformTarget[], ctx: PromptTransformContext) => Promise<string[]> {
  return async (targets, ctx) => {
    if (!(ctx.loaded.preset.transforms ?? []).some((t) => t.effects.includes('prompt'))) {
      opts.onRecords?.([], ctx);
      return targets.map((t) => t.text);
    }
    const list: TransformTarget[] = [];
    for (const t of targets) {
      const x: TransformTarget = { input: t.input, text: t.text, distance: t.distance };
      if (t.id !== undefined) x.id = t.id;
      // Records name a target by its own list: `#<history index>`, `lore:<lore index>` when it has no id (a continue's
      // partial text is `#<its index in the branch>`, just after the history).
      if (t.id === undefined) x.ref = t.kind === 'lore' ? `lore:${t.index}` : `#${t.index}`;
      // An entry of a binding other than "input" is `lore:<binding>:<id>`: FORMAT lets one id stand in two bindings,
      // and `lore:<id>` alone would name both.
      else if (t.kind === 'lore' && t.binding !== undefined && t.binding !== 'input') x.ref = `lore:${t.binding}:${t.id}`;
      // Reading R7-7: the partial text of a continue reads the state a history message reads (§10.3).
      if ((t.kind === 'history' || t.kind === 'continue') && opts.stateFor) {
        const s = await opts.stateFor(t, ctx);
        if (s !== undefined) x.state = s;
      }
      list.push(x);
    }
    const tctx: TransformContext = {
      loaded: ctx.loaded,
      options: ctx.options,
      char: ctx.char,
      user: ctx.user,
      global: ctx.global,
      state: ctx.snapshot,
      diagnostics: ctx.diagnostics,
    };
    if (opts.timeoutMs !== undefined) tctx.timeoutMs = opts.timeoutMs;
    if (opts.runner !== undefined) tctx.runner = opts.runner;
    const watch = opts.observe?.transform; // observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent.
    if (watch) tctx.observe = { ...opts.observe, transform: (o) => watch({ ...o, prompt: targets[o.targetIndex]! }) };
    const r = await applyEffect('prompt', list, tctx);
    opts.onRecords?.(r.transforms, ctx);
    return r.texts;
  };
}

/** The default prompt hook: every history message reads the assembly's snapshot, budget 100 ms. */
export const applyPromptTransforms = createPromptTransforms();
