// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Observers for the Trace 0.3 draft experiment (tools/trace03); no effect when absent.
//
// MORS Trace 0.3 (draft PR #10, f9995f5) asks a trace for data that the engine computes and then drops: the reads of
// transform `when` expressions and tags with the per-target outcome, the reads of capture `when` expressions, the
// picks that the pick map answers (no draw, so no draw or pick record), and the identity of the lore entries and the
// example dialogue messages behind each prompt message. The engine does not produce Trace 0.3 (the draft is not
// settled; lead's note D-323). These optional callbacks hand that data to the experiment's tool, which maps it. Every
// callback is optional, every call site is guarded, and with no observer the engine's outputs are unchanged.
//
// Where they hang: `AssemblyHooks.observe` (assemble.ts), `StateHooks.observe` (state.ts) and so `CaseHooks.observe`
// (case.ts), `PromptTransformOptions.observe` and `TransformContext.observe` (transforms.ts),
// `CaptureRunArgs.observe` (state.ts), `LogicEnv.onHeldPick` (logic/eval.ts, set by the assembler).

import type { LoreEntry, PromptTransformTarget } from './assemble.ts';
import type { MorsPos } from './diagnostics.ts';
import type { ReadRecord } from './logic/index.ts';
import type { TransformTarget } from './transforms.ts';
import type { JsonValue, TransformEffect, TransformInput } from './types.ts';

/**
 * What one transform did on one target in one effect, for every target on which it passed the filters of Preset
 * §10.2 (input, effect, depth, `enabled`, `on_edit`). `outcome`:
 * - `when_false`: its `when` was falsy;
 * - `matched`: the runner replaced `matches` (> 0) matches;
 * - `no_match`: it ran and found nothing (`matches` 0), or its `find` was made only of tags that all gave "" (§10.3:
 *   "does nothing for that message"; `empty_find` true, the runner never saw it);
 * - `limit`: a `find` or `replace` tag exceeded a limit (§7.8), so it was skipped for this target;
 * - `error`: `transform.error` (the pattern did not compile with its tag values in, or the runner failed);
 * - `timeout`: `transform.timeout` (§10.4: over its budget or over the output size cap).
 * `reads` are the reads of its `when`, `find` tags and `replace` tags on this target, as the evaluator recorded them
 * (values as `traceValue` gives them); a unit that was not evaluated has none.
 */
export type TransformObservation = {
  effect: TransformEffect;
  transform: string;
  /** The transform's index in the preset. */
  index: number;
  /** The target as `applyEffect` received it, its index in that call, and its record name (`messageRef`). */
  target: TransformTarget;
  targetIndex: number;
  ref: string;
  input: TransformInput;
  outcome: 'when_false' | 'matched' | 'no_match' | 'limit' | 'error' | 'timeout';
  matches?: number;
  empty_find?: true;
  reads: { when: ReadRecord[]; find: ReadRecord[]; replace: ReadRecord[] };
  /** Prompt effect only: the assembler's target (history index or lore index, Preset §6.3). */
  prompt?: PromptTransformTarget;
};

/** The identity of one laid prompt message beyond the assembler's `MessageOrigin`. */
export type LaidDetail =
  /**
   * A block message: the lore entries its source text carries, in text order (none when the message's content is "",
   * when the block's `content` never reads `source`, or when an applied override drops the source); an `at_depth`
   * entry's message: itself. Known limit: a `content` that reads `source` but does not output it still lists them.
   */
  | { lore: LoreEntry[] }
  /** An example message: the examples block, the dialogue's index in the card's examples, its index in the dialogue. */
  | { examples: string; dialogue: number; message: number }
  /** The separator before a dialogue. */
  | { examples: string; dialogue: number; separator: true };

/** Observers for the Trace 0.3 draft experiment (tools/trace03); no effect when absent. */
export type PresetObserver = {
  /** Drop sites 1 and 2 (transforms.ts): one call per transform and target that passed the filters, per effect. */
  transform?: (o: TransformObservation) => void;
  /** Drop site 3 (state.ts): the reads of a capture's `when` and its truth, for each valid capture that has one. */
  captureWhen?: (c: { capture: string; index: number; reads: ReadRecord[]; value: boolean }) => void;
  /**
   * Drop site 4 (logic/functions.ts via the assembler): a `pick` the pick map answered (Preset §7.7: no draw). `pos`
   * is the start of the call; `readIndex` is where it falls in the assembly's read list (the number of block reads
   * recorded before it).
   */
  heldPick?: (h: { block: string; key: string; value: JsonValue; pos: MorsPos; readIndex: number }) => void;
  /**
   * Drop site 5 (assemble.ts): the lore entries the prompt transforms saw, with their lore index (the
   * `PromptTransformTarget.index` of a lore target) and slot (`anchor`, `named:<outlet>` or `at_depth`), in target
   * order. Called once per assembly.
   */
  loreTargets?: (list: ReadonlyArray<{ index: number; entry: LoreEntry; slot: string }>) => void;
  /** Drop site 5 (assemble.ts): one detail per message of the final list (after the budget), aligned with it. */
  layout?: (details: ReadonlyArray<LaidDetail | undefined>) => void;
};
