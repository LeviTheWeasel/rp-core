// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Public entry points of the MORS Preset 0.1 module (spec §3, §4, §7.8, §9, §14, vendored at
// test/fixtures/mors/spec/preset/0.1/spec.md; lead's note D-269, D-271, D-279; rev2 items ST8, ST10, IN1).
//
// - loadPreset(source): JSON text (a string) or a parsed document (anything else) → schema → static checks →
//   MORS Logic and regex checks (check.ts) → a PresetLoad. The loaded preset carries every compiled unit
//   (`loaded.compiled`) and the items that must not run (`loaded.invalid`).
// - checkPreset(source): the same, summarised for a validator: `ok` is false when the source is not a
//   `mors.preset` document or any diagnostic is an error (§7.8: validators MUST reject such a preset).
// - resolvePresetOptions(loaded, selections, diags): §4 option resolution with MORS Logic deciding `when`.
//
// - assemble(input): one generation (§5, §6, §8) → AssemblyResult (assemble.ts; D-273, D-278), with budget.ts (§8.3).
// - runCase / runCaseFile / compareCase: the conformance case format `mors.preset.case` 0.1 (case.ts; D-277).
// - sanitizeDisplay: the §11.4 floor for any view that shows display text (sanitize.ts).
// - State (state.ts; §9, D-274): replaySnapshot / replayStates (§9.6, with `state.replay` diagnostics, ST10),
//   continueSnapshot (§8.2, ST8), commitReply (§9.3–§9.5: captures, strip, tidy, stored and display), reprocess and
//   manualCommit (§9.7), the case hooks (replayCaseHistory from a case's `state`, IN1; commitCaseReply), and the
//   ops, conversions and RFC 6902 patch.
// - Transforms (transforms.ts; §10, D-275, D-276): applyEffect over targets, applyStored / displayText on one text,
//   textEffect (the commit stage's stored / display hook), the assembly's prompt hook (applyPromptTransforms,
//   createPromptTransforms with per-message states) and listTransforms.

import type { MorsDiagnostic, MorsLevel } from './diagnostics.ts';
import { loadPresetText, loadPresetValue, type LoadedPreset, type LoadHooks, type PresetLoad } from './load.ts';

export { checkPatterns, checkTemplates, isPortableMatchPattern, type CompiledFind, type CompiledPreset, type CompiledReplace } from './check.ts';
export { CODE_LEVELS, Diagnostics, type MorsDiagnostic, type MorsLevel, type MorsPos } from './diagnostics.ts';
export { loadPresetText, loadPresetValue, posAt, type LoadedPreset, type LoadHooks, type PresetLoad } from './load.ts';
export {
  effectiveDefault,
  implicitDefault,
  inactiveValue,
  logicWhenEvaluator,
  resolveOptions,
  resolvePresetOptions,
  type OptionInfo,
  type OptionResolution,
  type WhenEvaluator,
} from './options.ts';
export type * from './types.ts';
export {
  assemble,
  AssemblyInputError,
  clockFields,
  generationHistory,
  identityPromptTransforms,
  splitExamples,
  substituteNames,
  type ApplyPromptTransforms,
  type AssemblyCard,
  type AssemblyHooks,
  type AssemblyInput,
  type AssemblyLore,
  type AssemblyPersona,
  type AssemblyResult,
  type BlockReason,
  type BlockRecord,
  type CanonicalMessage,
  type Clock,
  type ExampleDialogue,
  type GenInfo,
  type HistoryMessage,
  type MessageOrigin,
  type ModelInfo,
  type PromptTransformContext,
  type PromptTransformTarget,
  type RpCoreAssembly,
  type Snapshot,
} from './assemble.ts';
export { budgetPolicy, countCodepointsQuarter, countTokens, trimToBudget, type BudgetPolicy, type TokenCounter } from './budget.ts';
export {
  canonicalJson,
  compareCase,
  defaultCaseHooks,
  readCaseFile,
  runCase,
  runCaseFile,
  validateCase,
  type CaseAssemblyExtension,
  type CaseDifference,
  type CaseDocument,
  type CaseError,
  type CaseExpect,
  type CaseHistoryMessage,
  type CaseHooks,
  type CaseRun,
  type CommitStage,
} from './case.ts';
export { sanitizeDisplay } from './sanitize.ts';
export {
  applyEffect,
  applyPromptTransforms,
  applyStored,
  createPromptTransforms,
  displayText,
  listTransforms,
  textEffect,
  type EffectResult,
  type PromptTransformOptions,
  type TextHookContext,
  type TransformContext,
  type TransformInfo,
  type TransformRecord,
  type TransformTarget,
} from './transforms.ts';
export {
  applyCommit,
  applyCommitOp,
  applyCommitOps,
  applyManual,
  caseStartState,
  commitCaseReply,
  commitReply,
  continueSnapshot,
  convertCaptured,
  deepMerge,
  defaultChatState,
  identityTextTransforms,
  initialSnapshot,
  jsonEqual,
  jsonPatch,
  manualCommit,
  presetTextTransforms,
  readCommit,
  readManual,
  replayCaseHistory,
  replaySnapshot,
  replayStates,
  reprocess,
  resolveCaptureOp,
  runCaptures,
  stagedCommitParts,
  StateInputError,
  stripAndTidy,
  type ApplyTextTransforms,
  type CaptureError,
  type CaptureRun,
  type CaptureTrace,
  type CaseReplay,
  type Commit,
  type CommitOp,
  type CommitOutcome,
  type CommitReplyArgs,
  type ContinueTarget,
  type ManualCommit,
  type RegexMatcher,
  type ReplayFailure,
  type ReplayResult,
  type ReplyStatus,
  type ReprocessArgs,
  type ReprocessOutcome,
  type StateHooks,
  type StateMessage,
  type TextTransformContext,
  type TextTransformResult,
} from './state.ts';

/**
 * Loads a preset. A string is JSON text; anything else is taken as the parsed document (to load a document that
 * is itself a JSON string, use loadPresetValue). `hooks` replace the Logic and regex checks (tests only).
 */
export function loadPreset(source: unknown, hooks: LoadHooks = {}): PresetLoad {
  return typeof source === 'string' ? loadPresetText(source, hooks) : loadPresetValue(source, hooks);
}

/** A validator's verdict on one preset. */
export type PresetCheck = {
  status: PresetLoad['status'];
  /** True when the document is a schema-valid `mors.preset` with no error-level diagnostic. */
  ok: boolean;
  /** Every diagnostic, in the order found. */
  diagnostics: MorsDiagnostic[];
  counts: Record<MorsLevel, number>;
  /** Why the source is not a preset at all (`not_json`, `not_preset`). */
  message?: string;
  /** The loaded preset (status `loaded`). */
  loaded?: LoadedPreset;
};

/** Loads and validates a preset (see loadPreset for `source`). */
export function checkPreset(source: unknown): PresetCheck {
  const r = loadPreset(source);
  const counts: Record<MorsLevel, number> = { error: 0, warning: 0, info: 0 };
  for (const d of r.diagnostics) counts[d.level]++;
  const out: PresetCheck = { status: r.status, ok: r.status === 'loaded' && counts.error === 0, diagnostics: r.diagnostics, counts };
  if (r.status === 'not_json' || r.status === 'not_preset') out.message = r.message;
  if (r.status === 'loaded') out.loaded = r.loaded;
  return out;
}
