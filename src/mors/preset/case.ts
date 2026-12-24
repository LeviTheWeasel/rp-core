// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The conformance case format `mors.preset.case` 0.1 (tests/FORMAT.md, vendored at test/fixtures/mors/tests/FORMAT.md,
// MORS 7d8c3aa; lead's note .notes/preset-v0-decisions.md D-277; MORS Preset 0.1 spec §4–§10, §14, §15; rev2 items
// IN1, ST8, ST10, ST12, N-9.4-5, N-15-2): one JSON file holds a preset reference, every input of one generation
// and, optionally, what the run must produce. This file reads and validates a case, maps it to assembly inputs
// (assemble.ts), runs it, and compares the run with `expect`, field by field, only for the fields `expect` lists.
//
// Shape (see CaseDocument): format, version, id, description?, preset {path} (relative to the case file) or
// {inline}, engine {state_level, allow_overrides, transform_timeout_ms}, options (stored selections), global, state?
// (the state before the first history message, {chat, picks}), card, persona, group, lore {anchors (the Preset lore
// anchors and the append slots personality_append / scenario_append, §6.3), named, at_depth, joiner}, channels,
// author_note (a string, or null / absent when the host leaves the note out: P63-5, FORMAT `author_note` since ff1831c), memory, history [{id, role, kind?, name?, content | swipes + active, commit?,
// manual?, raw?}], model, gen {type, group, speaker, target?}, seed ("<decimal>" or "0x…"), clock {instant, zone},
// budget? {limit_tokens, tokenizer: "codepoints/4"}, reply? {text, includes_prefill, status, reasoning?}, expect?.
//
// FORMAT runner rules at MORS c7b9747 (validateCase, rulings rev7): `engine.state_level` is REQUIRED (a case without it
// is a case error; runCase on a document given directly still defaults to S2); `card.examples` is a list of dialogues,
// "never one text" (a string is a case error, reading R7-10; the assembly API keeps accepting a string); every lore
// entry has an `id`, unique among the case's entries of one `binding` (an entry without `binding` is in the binding
// "input", so with no `binding` anywhere the ids are unique among all entries), and `binding`, when given, is a
// non-empty string carried to the assembly with the entry; `reply.id`, when given, is a string (it names the produced
// message in a trace, and nothing here compares it; a continue with a target gives no other id than the target's,
// reading R7-12). `expect.turn` (a part of a MORS Trace 0.3 turn) is not compared
// by this runner: runCase records `turn` in `notRun`, runCaseFile reports the case as skipped and never compares it,
// and compareCase returns a `/turn` difference, so such a case is never counted as passed; a member listed both flat
// and under `turn` (Trace 0.3 Annex A: `turn.assembly.<m>` or `turn.commit.<m>`, `diagnostics` at any level of the
// turn) is a case error.
//
// The snapshot comes from the `replay` hook (state.ts, §9.6) over the history up to the baseline (§8.2): the case's
// `state` when it has one (IN1; a partial `state.chat` is completed from the declared defaults), else the declared
// defaults, then each message's commit (the active swipe's, for swipes) and manual commits in order. A malformed
// commit is a case error; an op that no longer applies is skipped and reported as `state.replay` (ST10), and those
// diagnostics come between the load's and the assembly's. For `continue` the snapshot also holds the target's own
// template part and picks, then its manual commits (ST8, W2-20 a: state.ts continueSnapshot), and the commit hook
// gets the target's baseline, commit and manual commits (`continued`). The commit stage (§9.3–§9.5: captures, strip,
// stored and display text) runs through the `commit` hook when the case has a reply: a `stopped` reply is kept (stored, no commit: `commit` null, `state_after` the
// unchanged state; ST12), and with `includes_prefill` the assembled prefill is removed from the reply's start before
// captures (N-9.4-5; a reply that does not start with it is a case error). A history message may carry `raw`, its
// raw reply text, which a `continue` re-reads (§9.4); without it the content is used. The default hooks
// (defaultCaseHooks) are state.ts's; a caller passing hooks replaces them all.
//
// Transforms (§10, D-276) are wired the same way for every case: the prompt effect runs inside the assembly
// (transforms.ts `createPromptTransforms`, unless the hooks carry their own `applyPromptTransforms`), each history
// message reading the state for the history that ends at it (the `replay` hook over that prefix, from the case's
// `state`) when the case is at S2 and has a replay hook, else the assembly's snapshot (S0 and S1: the current
// state); lore entries read the snapshot. The `stored` effect runs in the commit stage after the captures' strip and
// tidy, and `display` on the stored text, reading the state after the reply's commit (state.ts `commitReply`). The
// case's `engine.transform_timeout_ms` is the budget of every transform and capture step (default 100 ms, at most
// 60 000). With that wiring, the prompt effect's transform records (§15, N-15-2) are put in the result under
// `assembly.extensions["rp-core"].transforms.prompt` when any transform applied (CaseAssemblyExtension).
//
// Comparison (compareCase): `messages` compares role and content of the whole list; `blocks` the listed fields of
// each listed block, by id; `draws`, `writes`, `picks`, `removed` the listed fields of each item, the lists having
// the same length; `diagnostics` as a multiset over the listed fields (code, level, id, path, pos, data), with no
// extra diagnostics, a listed `pos` compared on each member it lists (line, col, offset: FORMAT since c9710e5), a listed `data`
// compared only on the §14 normative members of its code that it lists
// (diagnostics.ts NORMATIVE_DATA: `option.invalid_selection` reason; `capture.error` capture, match, op, reason;
// `logic.limit` limit; `preset.invalid` check; `lore.unbound_anchor` slot, fallback, rev 5 P4-2), every other member being informative (§14 rev3, N-7.8-3 / W2-39); `options`, `snapshot`, `staged` and the commit-stage fields (`commit`, `state_after`,
// `stored`, `display`) by JSON equality (an expected `commit.capture_error` object is compared on the fields it
// lists, so its prose `message` may be left out; without it, the run's commit must carry none), and `captures` (the
// commit stage's capture trace, D-278: id, ran, matches, ranges, ops, no_match, regex; `no_match` is false for a
// capture that matched, as the FORMAT record has it) the listed fields of each item, in document order, the lists having the same length. The null rule
// (FORMAT at MORS c7b9747): a field listed as null in an expected item means "absent", except where the specification
// defines null as a value of that field (`lore.unbound_anchor`'s `data.fallback`, an operation's `value` (a capture
// op's inside `ops`, and a listed `writes[].value`), a block's `reason`): there null is that value and compares by JSON equality (an engine that omits the member differs; a block
// without a reason is read as `reason: null`, Trace 0.3 §2.5 "a `null` reason means no reason"). Blocks that share an
// id (an invalid repeat) match in document order: the k-th expected item with an id compares with the k-th block
// with that id. The
// diagnostics of a run are the load's, then the replay's, then the assembly's, then the commit stage's. A preset
// refused at load (§7.8: not JSON, not a preset, schema errors) is a result too: the run has only the load
// diagnostics, `expect.diagnostics` is compared with them (further `schema` diagnostics are not extra when a `schema`
// item is listed: FORMAT since ff1831c, from rp-core's 2026-12-23 proposal) and any other listed expectation is a difference
// (CaseRun.refused). Annotations are never compared: a `reading` field on an expected item (messages, blocks, draws,
// writes, picks, removed, diagnostics, captures) and a top-level `readings` map (JSON pointer into `expect` → the reading an expectation
// rests on) are for people.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  assemble,
  AssemblyInputError,
  generationHistory,
  INSTANT,
  type AssemblyCard,
  type AssemblyHooks,
  type AssemblyLore,
  type AssemblyPersona,
  type AssemblyResult,
  type Clock,
  type ExampleDialogue,
  type GenInfo,
  type HistoryMessage,
  type ModelInfo,
  type Snapshot,
} from './assemble.ts';
import { countCodepointsQuarter } from './budget.ts';
import { normativeDataDiffs, type MorsDiagnostic } from './diagnostics.ts';
import { loadPresetText, loadPresetValue, type LoadedPreset } from './load.ts';
import { parseSeed } from './logic/index.ts';
import { isObject, pointerToken } from './schema.ts';
import { activeSwipeIndex, caseStartState, commitCaseReply, continueSnapshot, initialSnapshot, replayCaseHistory, StateInputError, type CaseReplay, type ContinueTarget, type StateHooks } from './state.ts';
import { createPromptTransforms, type PromptTransformOptions, type TransformRecord } from './transforms.ts';
import { GENERATION_TYPES, LORE_ANCHORS, LORE_APPEND_SLOTS, ROLES, type GenerationType, type JsonValue, type LoreAnchor, type LoreAppendSlot, type Role, type StateLevel } from './types.ts';

/** The largest per-step regex budget a case may ask for (one minute). */
const MAX_TIMEOUT_MS = 60_000;

// ---------------------------------------------------------------------------------------------------- types

export type CaseHistoryMessage = {
  id: string;
  role: Role;
  kind?: string;
  name?: string;
  content?: string;
  swipes?: Array<{ content: string; commit?: unknown; [k: string]: unknown }>;
  active?: number;
  commit?: unknown;
  manual?: unknown;
  reasoning?: string;
  [k: string]: unknown;
};

export type CaseReply = { text: string; includes_prefill?: boolean; status?: 'completed' | 'stopped' | 'failed'; reasoning?: string | null; id?: string };

export type CaseExpect = {
  messages?: Array<{ role: Role; content: string }>;
  blocks?: Array<Record<string, unknown> & { id: string }>;
  draws?: Array<Record<string, unknown>>;
  writes?: Array<Record<string, unknown>>;
  picks?: Array<Record<string, unknown>>;
  removed?: Array<Record<string, unknown>>;
  options?: Record<string, JsonValue>;
  snapshot?: JsonValue;
  staged?: JsonValue;
  diagnostics?: Array<Record<string, unknown>>;
  commit?: JsonValue;
  state_after?: JsonValue;
  stored?: string;
  display?: string;
  captures?: Array<Record<string, unknown>>;
  /** A part of a MORS Trace 0.3 turn (FORMAT): never compared here; a case listing it is skipped. */
  turn?: JsonValue;
  [k: string]: unknown;
};

export type CaseDocument = {
  format: 'mors.preset.case';
  version: '0.1';
  id: string;
  description?: string;
  preset: { path: string } | { inline: unknown };
  engine?: { state_level?: StateLevel; allow_overrides?: boolean; transform_timeout_ms?: number };
  options?: Record<string, unknown>;
  global?: Record<string, JsonValue>;
  state?: { chat?: Record<string, JsonValue>; picks?: Record<string, JsonValue> };
  card: AssemblyCard;
  persona: AssemblyPersona;
  group?: { members: string[]; active: string[] } | null;
  lore?: AssemblyLore;
  channels?: Record<string, string>;
  /** The note's text; null or absent: the host leaves the Author's Note out (§6.3; P63-5, FORMAT `author_note` since ff1831c). */
  author_note?: string | null;
  memory?: string;
  history?: CaseHistoryMessage[];
  model?: ModelInfo;
  gen?: GenInfo;
  seed: string;
  clock?: Clock;
  budget?: { limit_tokens?: number | null; tokenizer?: 'codepoints/4' };
  reply?: CaseReply;
  expect?: CaseExpect;
  /** Annotations, never compared: JSON pointer into `expect` → the reading of the spec or note it rests on. */
  readings?: Record<string, string>;
};

/**
 * The assembly's rp-core extension as a case run fills it: with the case's own prompt-effect wiring, the prompt
 * transform records (§15, N-15-2: per transform, the history ids and `lore:<id>` it ran on), present when any
 * transform applied.
 */
export type CaseAssemblyExtension = AssemblyResult['extensions']['rp-core'];

/** A problem with the case itself (not a MORS diagnostic). */
export type CaseError = { path: string; message: string };

/** What the commit stage hook returns (state.ts / transforms.ts). */
export type CommitStage = {
  commit?: JsonValue;
  state_after?: JsonValue;
  stored?: string;
  display?: string;
  diagnostics: MorsDiagnostic[];
  [k: string]: unknown;
};

export type CaseHooks = AssemblyHooks &
  StateHooks & {
    /**
     * §9.6: the snapshot for a history (the case's `state`, else the declared defaults, then each message's commit in
     * order), alone or with the replay's diagnostics (`state.replay`, ST10). May throw StateInputError.
     */
    replay?: (loaded: LoadedPreset, history: readonly CaseHistoryMessage[], doc: CaseDocument) => Snapshot | CaseReplay | Promise<Snapshot | CaseReplay>;
    /**
     * §9.4–§9.5 and the stored / display effects for the case's reply; `hooks` are the case's hooks (applyStored,
     * applyDisplay, match); `continued` is the extended message's baseline and commit for a `continue` (ST8).
     */
    commit?: (args: {
      loaded: LoadedPreset;
      doc: CaseDocument;
      assembly: AssemblyResult;
      history: readonly CaseHistoryMessage[];
      hooks: CaseHooks;
      continued?: ContinueTarget;
    }) => CommitStage | Promise<CommitStage>;
  };

/** The hooks a case runs with unless the caller passes others: state.ts replay and commit stage. */
export function defaultCaseHooks(): CaseHooks {
  return { replay: replayCaseHistory, commit: commitCaseReply };
}

export type CaseRun = {
  /** False when the case could not run, or its reply could not be committed (errors say why). */
  ran: boolean;
  errors: CaseError[];
  loaded?: LoadedPreset;
  assembly?: AssemblyResult;
  commit?: CommitStage;
  /** Load, replay (`state.replay`), assembly and commit-stage diagnostics, plus `assembly.prefill_unsupported` for a model without prefill. */
  diagnostics: MorsDiagnostic[];
  /** Stages the case asked for that this build can't run (`turn`: the case's `expect.turn`, which is not compared). */
  notRun: string[];
  /** The preset was refused at load (not JSON, not a preset, or schema errors; §7.8): `ran` is false and nothing
   * was assembled, but the load diagnostics are the run's result and `expect.diagnostics` is compared with them. */
  refused?: true;
};

export type CaseDifference = { path: string; message: string; expected?: unknown; actual?: unknown };

// ---------------------------------------------------------------------------------------------------- reading

const isObj = isObject;
const isStr = (v: unknown): v is string => typeof v === 'string';

/** Validates a parsed case document. Returns the errors (empty when the document is a usable case). */
export function validateCase(doc: unknown): CaseError[] {
  const errs: CaseError[] = [];
  const err = (path: string, message: string): void => void errs.push({ path, message });
  if (!isObj(doc)) return [{ path: '', message: 'a case is a JSON object.' }];
  if (doc.format !== 'mors.preset.case') err('/format', 'format must be "mors.preset.case".');
  if (doc.version !== '0.1') err('/version', 'version must be "0.1".');
  if (!isStr(doc.id) || doc.id === '') err('/id', 'id must be a non-empty string.');
  if (doc.description !== undefined && !isStr(doc.description)) err('/description', 'description must be a string.');
  const p = doc.preset;
  if (!isObj(p) || (isStr(p.path) ? 'inline' in p : !('inline' in p))) err('/preset', 'preset must be {"path": "<file>"} or {"inline": {…}}.');
  // FORMAT (MORS c7b9747): "`state_level` (REQUIRED: the level to run at)".
  const engine = doc.engine;
  if (engine === undefined) err('/engine', 'engine is missing; it must give state_level (S0, S1 or S2).');
  else {
    if (!isObj(engine)) err('/engine', 'engine must be an object.');
    else {
      if (engine.state_level === undefined) err('/engine/state_level', 'state_level is missing; it must be S0, S1 or S2.');
      else if (!['S0', 'S1', 'S2'].includes(engine.state_level as string)) err('/engine/state_level', 'state_level must be S0, S1 or S2.');
      if (engine.allow_overrides !== undefined && typeof engine.allow_overrides !== 'boolean') err('/engine/allow_overrides', 'allow_overrides must be a boolean.');
      if (engine.transform_timeout_ms !== undefined && !(typeof engine.transform_timeout_ms === 'number' && engine.transform_timeout_ms > 0 && engine.transform_timeout_ms <= MAX_TIMEOUT_MS)) {
        err('/engine/transform_timeout_ms', `transform_timeout_ms must be a positive number of at most ${MAX_TIMEOUT_MS}.`);
      }
    }
  }
  for (const k of ['options', 'global', 'channels'] as const) if (doc[k] !== undefined && !isObj(doc[k])) err(`/${k}`, `${k} must be an object.`);
  if (isObj(doc.channels)) for (const [k, v] of Object.entries(doc.channels)) if (!isStr(v)) err(`/channels/${pointerToken(k)}`, 'a channel text must be a string.');
  if (doc.author_note !== undefined && doc.author_note !== null && !isStr(doc.author_note)) err('/author_note', 'author_note must be a string, or null when the host leaves the note out.');
  if (doc.memory !== undefined && !isStr(doc.memory)) err('/memory', 'memory must be a string.');
  if (doc.state !== undefined) {
    if (!isObj(doc.state)) err('/state', 'state must be {"chat": {…}, "picks": {…}}.');
    else for (const k of ['chat', 'picks']) if (doc.state[k] !== undefined && !isObj(doc.state[k])) err(`/state/${k}`, `state.${k} must be an object.`);
  }
  // card
  const card = doc.card;
  if (!isObj(card)) err('/card', card === undefined ? 'card is missing.' : 'card must be an object.');
  else {
    if (!isStr(card.name)) err('/card/name', 'card.name must be a string.');
    for (const k of ['description', 'personality', 'scenario', 'system_prompt', 'post_history_instructions']) if (card[k] !== undefined && !isStr(card[k])) err(`/card/${k}`, `card.${k} must be a string.`);
    if (card.tags !== undefined && !(Array.isArray(card.tags) && card.tags.every(isStr))) err('/card/tags', 'card.tags must be a list of strings.');
    const dp = card.depth_prompt;
    if (dp !== undefined && !(isObj(dp) && Number.isInteger(dp.depth) && (dp.depth as number) >= 0 && isStr(dp.prompt) && (dp.role === undefined || ROLES.includes(dp.role as Role)) && (dp.order === undefined || typeof dp.order === 'number'))) {
      err('/card/depth_prompt', 'card.depth_prompt must be {depth: integer ≥ 0, prompt: string, role?, order?}.');
    }
    // FORMAT: "`card.examples` is a list of dialogues … never one text" (reading R7-10: a string is a case error, as a
    // missing `state_level` is; the assembly API still splits a host's example string, assemble.ts splitExamples).
    const ex = card.examples;
    if (ex !== undefined) {
      if (!Array.isArray(ex)) err('/card/examples', isStr(ex) ? 'card.examples must be a list of dialogues, never one text.' : 'card.examples must be a list of dialogues.');
      else ex.forEach((d, i) => checkMessages(d, `/card/examples/${i}`, err));
    }
  }
  const persona = doc.persona;
  if (!isObj(persona)) err('/persona', persona === undefined ? 'persona is missing.' : 'persona must be an object.');
  else {
    if (!isStr(persona.name)) err('/persona/name', 'persona.name must be a string.');
    if (persona.description !== undefined && !isStr(persona.description)) err('/persona/description', 'persona.description must be a string.');
    const pr = persona.pronouns;
    if (pr !== undefined && pr !== null && !(isObj(pr) && isStr(pr.subject) && isStr(pr.object) && isStr(pr.possessive))) err('/persona/pronouns', 'persona.pronouns must be {subject, object, possessive} or null.');
  }
  const group = doc.group;
  if (group !== undefined && group !== null && !(isObj(group) && Array.isArray(group.members) && group.members.every(isStr) && Array.isArray(group.active) && group.active.every(isStr))) {
    err('/group', 'group must be {members: [names], active: [names]} or null.');
  }
  // lore
  const lore = doc.lore;
  if (lore !== undefined) {
    if (!isObj(lore)) err('/lore', 'lore must be an object.');
    else {
      // FORMAT (MORS c7b9747): "Each entry has an `id`, unique among the case's entries of one binding (among all of
      // them, when no entry carries `binding`)", and "a runner uses `"input"` when it is absent".
      const seen = new Map<string, string>();
      if (lore.joiner !== undefined && !isStr(lore.joiner)) err('/lore/joiner', 'lore.joiner must be a string.');
      for (const k of ['anchors', 'named'] as const) {
        const v = lore[k];
        if (v === undefined) continue;
        if (!isObj(v)) err(`/lore/${k}`, `lore.${k} must be an object of entry lists.`);
        else for (const [name, list] of Object.entries(v)) checkEntries(list, `/lore/${k}/${pointerToken(name)}`, err, false, seen);
        if (k === 'anchors' && isObj(v)) {
          for (const name of Object.keys(v)) {
            if (name === 'named' || !(LORE_ANCHORS.includes(name as LoreAnchor) || LORE_APPEND_SLOTS.includes(name as LoreAppendSlot))) {
              err(`/lore/anchors/${pointerToken(name)}`, `"${name}" is not a lore anchor or append slot (named outlets go under lore.named; at-depth entries under lore.at_depth).`);
            }
          }
        }
      }
      if (lore.at_depth !== undefined) checkEntries(lore.at_depth, '/lore/at_depth', err, true, seen);
    }
  }
  // history
  const ids = new Set<string>();
  if (doc.history !== undefined) {
    if (!Array.isArray(doc.history)) err('/history', 'history must be a list of messages.');
    else
      doc.history.forEach((m, i) => {
        const at = `/history/${i}`;
        if (!isObj(m)) return err(at, 'a history message must be an object.');
        if (!isStr(m.id) || m.id === '') err(`${at}/id`, 'a history message needs an id.');
        else if (ids.has(m.id)) err(`${at}/id`, `duplicate message id "${m.id}".`);
        else ids.add(m.id);
        if (!ROLES.includes(m.role as Role)) err(`${at}/role`, 'role must be system, user or assistant.');
        if (m.name !== undefined && !isStr(m.name)) err(`${at}/name`, 'name must be a string.');
        const hasContent = m.content !== undefined;
        const hasSwipes = m.swipes !== undefined;
        if (hasContent === hasSwipes) err(at, 'a history message has either content or swipes.');
        if (hasContent && !isStr(m.content)) err(`${at}/content`, 'content must be a string.');
        if (hasSwipes) {
          if (!Array.isArray(m.swipes) || m.swipes.length === 0 || !m.swipes.every((s) => isObj(s) && isStr(s.content))) err(`${at}/swipes`, 'swipes must be a non-empty list of {content}.');
          else if (m.active !== undefined && !(Number.isInteger(m.active) && (m.active as number) >= 0 && (m.active as number) < m.swipes.length)) err(`${at}/active`, 'active must index a swipe.');
        }
      });
  }
  // model, gen, seed, clock
  if (doc.model !== undefined && !isObj(doc.model)) err('/model', 'model must be an object.');
  const gen = doc.gen;
  if (gen !== undefined) {
    if (!isObj(gen)) err('/gen', 'gen must be an object.');
    else {
      if (!GENERATION_TYPES.includes(gen.type as GenerationType)) err('/gen/type', `gen.type must be one of ${GENERATION_TYPES.join(', ')}.`);
      if (gen.group !== undefined && typeof gen.group !== 'boolean') err('/gen/group', 'gen.group must be a boolean.');
      if (gen.speaker !== undefined && !isStr(gen.speaker)) err('/gen/speaker', 'gen.speaker must be a string.');
      if (gen.target !== undefined && gen.target !== null && !(isStr(gen.target) && ids.has(gen.target))) err('/gen/target', 'gen.target must be the id of a history message.');
    }
  }
  if (!isStr(doc.seed) || parseSeed(doc.seed) === undefined) {
    err('/seed', `${doc.seed === undefined ? 'seed is missing; it' : 'seed'} must be a string: a decimal or 0x hex 64-bit unsigned integer.`);
  }
  const clock = doc.clock;
  if (clock !== undefined) {
    if (!(isObj(clock) && isStr(clock.instant) && isStr(clock.zone))) err('/clock', 'clock must be {instant, zone}.');
    else if (!INSTANT.test(clock.instant)) err('/clock/instant', 'clock.instant must be an ISO 8601 date-time with an offset (Z or ±HH:MM).');
  }
  const budget = doc.budget;
  if (budget !== undefined) {
    if (!isObj(budget)) err('/budget', 'budget must be an object.');
    else {
      if (budget.limit_tokens !== undefined && budget.limit_tokens !== null && !(Number.isInteger(budget.limit_tokens) && (budget.limit_tokens as number) >= 0)) err('/budget/limit_tokens', 'limit_tokens must be an integer ≥ 0 or null.');
      if (budget.tokenizer !== undefined && budget.tokenizer !== 'codepoints/4') err('/budget/tokenizer', 'the only case tokenizer is "codepoints/4".');
    }
  }
  const reply = doc.reply;
  if (reply !== undefined) {
    if (!isObj(reply) || !isStr(reply.text)) err('/reply', 'reply must be {text, includes_prefill?, status?, reasoning?, id?}.');
    else {
      if (reply.status !== undefined && !['completed', 'stopped', 'failed'].includes(reply.status as string)) err('/reply/status', 'reply.status must be completed, stopped or failed.');
      if (reply.id !== undefined && !(isStr(reply.id) && reply.id !== '')) err('/reply/id', 'reply.id must be a non-empty string.');
      // FORMAT: for a continue with a target the produced message is the target, and "such a case gives no other
      // `reply.id`". FORMAT does not name the outcome; a different id is read as a case error (reading R7-12).
      const g = doc.gen;
      if (isStr(reply.id) && reply.id !== '' && isObj(g) && g.type === 'continue' && isStr(g.target) && g.target !== '' && reply.id !== g.target) err('/reply/id', 'a continue with a target gives no other reply.id than the target\'s id (FORMAT; reading R7-12).');
    }
  }
  if (doc.expect !== undefined && !isObj(doc.expect)) err('/expect', 'expect must be an object.');
  else if (isObj(doc.expect) && doc.expect.turn !== undefined) {
    if (!isObj(doc.expect.turn)) err('/expect/turn', 'expect.turn must be an object (a part of a MORS Trace 0.3 turn).');
    else for (const m of turnCollisions(doc.expect as CaseExpect)) err(`/expect/${m}`, `${m} is listed both flat and under expect.turn (FORMAT: a case error).`);
  }
  if (doc.readings !== undefined && !(isObj(doc.readings) && Object.values(doc.readings).every(isStr))) err('/readings', 'readings must be an object of strings (JSON pointer into expect → reading).');
  return errs;
}

function checkMessages(v: unknown, at: string, err: (p: string, m: string) => void): void {
  if (!Array.isArray(v) || !v.every((m) => isObj(m) && ROLES.includes(m.role as Role) && isStr(m.content))) err(at, 'a dialogue must be a list of {role, content}.');
}

/** The binding a case lore entry belongs to (FORMAT: `"input"` when it carries none). */
export function caseEntryBinding(e: { binding?: unknown }): string {
  return typeof e.binding === 'string' && e.binding !== '' ? e.binding : 'input';
}

/**
 * The flat `expect` members also listed under `expect.turn`, by Trace 0.3 Annex A: the assembly members under
 * `turn.assembly`, the commit-stage members under `turn.commit`, and `diagnostics` under the turn or either stage
 * (the flat member is their union).
 */
export function turnCollisions(expect: CaseExpect): string[] {
  const t = expect.turn;
  if (!isObj(t)) return [];
  const under = (stage: string, m: string): boolean => isObj(t[stage]) && (t[stage] as Record<string, unknown>)[m] !== undefined;
  const out: string[] = [];
  for (const m of TURN_ASSEMBLY) if (expect[m] !== undefined && under('assembly', m)) out.push(m);
  for (const m of TURN_COMMIT) if (expect[m] !== undefined && under('commit', m)) out.push(m);
  if (expect.diagnostics !== undefined && (t.diagnostics !== undefined || under('assembly', 'diagnostics') || under('commit', 'diagnostics'))) out.push('diagnostics');
  return out;
}
const TURN_ASSEMBLY = ['options', 'snapshot', 'blocks', 'messages', 'draws', 'writes', 'picks', 'staged', 'removed'] as const;
const TURN_COMMIT = ['captures', 'commit', 'state_after', 'stored', 'display'] as const;

function checkEntries(v: unknown, at: string, err: (p: string, m: string) => void, depth: boolean, seen: Map<string, string>): void {
  if (!Array.isArray(v)) return err(at, 'must be a list of lore entries.');
  v.forEach((e, i) => {
    const p = `${at}/${i}`;
    if (!isObj(e) || !isStr(e.content)) return err(p, 'a lore entry needs content (a string).');
    if (e.binding !== undefined && !(isStr(e.binding) && e.binding !== '')) err(`${p}/binding`, 'binding must be a non-empty string (the id of the book the entry came from).');
    if (!isStr(e.id) || e.id === '') err(`${p}/id`, e.id === undefined ? 'a lore entry needs an id (FORMAT).' : 'id must be a non-empty string.');
    else {
      const key = `${caseEntryBinding(e)}\u0000${e.id}`;
      const first = seen.get(key);
      if (first !== undefined) err(`${p}/id`, `duplicate lore entry id "${e.id}" in the binding "${caseEntryBinding(e)}" (first at ${first}).`);
      else seen.set(key, p);
    }
    if (e.order !== undefined && typeof e.order !== 'number') err(`${p}/order`, 'order must be a number.');
    if (depth) {
      if (!(Number.isInteger(e.depth) && (e.depth as number) >= 0)) err(`${p}/depth`, 'depth must be an integer ≥ 0.');
      if (e.role !== undefined && !ROLES.includes(e.role as Role)) err(`${p}/role`, 'role must be system, user or assistant.');
    }
  });
}

/** Reads a case file: JSON, then validateCase. */
export function readCaseFile(file: string): { doc?: CaseDocument; id?: string; errors: CaseError[] } {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
  } catch (e) {
    return { errors: [{ path: '', message: `cannot read the case: ${e instanceof Error ? e.message : String(e)}` }] };
  }
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    return { errors: [{ path: '', message: `the case is not JSON: ${(e as Error).message}` }] };
  }
  const errors = validateCase(doc);
  if (errors.length === 0) return { doc: doc as CaseDocument, errors };
  // The id, when there is one, still names the case in reports.
  return isObj(doc) && isStr(doc.id) ? { id: doc.id, errors } : { errors };
}

// ---------------------------------------------------------------------------------------------------- running

/** The text of a history message: its content, or the active swipe (default the last). */
export function messageText(m: CaseHistoryMessage): string {
  if (m.content !== undefined) return m.content;
  const sw = m.swipes ?? [];
  return sw[activeSwipeIndex(m)]?.content ?? '';
}

/** A case history message as the assembler sees it. */
export function toHistoryMessage(m: CaseHistoryMessage): HistoryMessage {
  const h: HistoryMessage = { id: m.id, role: m.role, content: messageText(m) };
  if (m.name !== undefined) h.name = m.name;
  if (m.kind !== undefined) h.kind = m.kind;
  return h;
}

/** A replay hook's result as {snapshot, diagnostics}. */
function replayResult(r: Snapshot | CaseReplay): CaseReplay {
  return isObj(r) && 'snapshot' in r ? { snapshot: r.snapshot, diagnostics: r.diagnostics ?? [] } : { snapshot: r as Snapshot, diagnostics: [] };
}

function carriesState(m: CaseHistoryMessage): boolean {
  if (m.commit !== undefined || m.manual !== undefined) return true;
  const sw = m.swipes?.[activeSwipeIndex(m)];
  return sw?.commit !== undefined;
}

/** Runs a case: load the preset, decide the snapshot, assemble, and (with a reply and a commit hook) commit. */
export async function runCase(doc: CaseDocument, opts: { baseDir?: string; hooks?: CaseHooks } = {}): Promise<CaseRun> {
  const hooks = opts.hooks ?? defaultCaseHooks();
  const out: CaseRun = { ran: false, errors: [], diagnostics: [], notRun: [] };
  // FORMAT: "A runner that cannot compare `turn` reports a case that lists it as skipped": the case still runs (the
  // run shows what the engine does), and its `turn` is recorded as a stage this build does not have.
  if (isObj(doc.expect) && doc.expect.turn !== undefined) out.notRun.push('turn');
  // The preset.
  let load;
  if ('path' in doc.preset) {
    const file = resolve(opts.baseDir ?? '.', doc.preset.path);
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
    } catch (e) {
      out.errors.push({ path: '/preset/path', message: `cannot read the preset: ${e instanceof Error ? e.message : String(e)}` });
      return out;
    }
    load = loadPresetText(text);
  } else load = loadPresetValue(doc.preset.inline);
  out.diagnostics.push(...load.diagnostics);
  if (load.status !== 'loaded') {
    out.errors.push({ path: '/preset', message: load.status === 'invalid_shape' ? 'the preset fails the schema.' : load.message });
    out.refused = true;
    return out;
  }
  const loaded = load.loaded;
  out.loaded = loaded;
  const gen: GenInfo = doc.gen ?? { type: 'normal' };
  const caseHistory = doc.history ?? [];
  const history = caseHistory.map(toHistoryMessage);
  // The snapshot: the history's commits replayed from the case's `state` (IN1) or the defaults.
  let snapshot: Snapshot | undefined;
  let baseline: CaseHistoryMessage[] = [];
  let continued: ContinueTarget | undefined;
  try {
    const { history: before, target } = generationHistory(history, gen);
    baseline = caseHistory.slice(0, before.length);
    const continuing = gen.type === 'continue' && target !== undefined ? caseHistory[target.index]! : undefined;
    if (hooks.replay) {
      const r = replayResult(await hooks.replay(loaded, baseline, doc));
      snapshot = r.snapshot;
      out.diagnostics.push(...r.diagnostics);
      // ST8, W2-20 a (§8.2 rev3): a continue's snapshot also holds the target's own template part and picks, then
      // the target's manual commits.
      if (continuing) {
        const base = snapshot ?? initialSnapshot(loaded);
        const c = continueSnapshot(loaded, base, continuing, `/history/${target!.index}`);
        snapshot = c.snapshot;
        out.diagnostics.push(...c.diagnostics);
        continued = { baseline: base, commit: c.commit, manual: c.manual, manualAt: c.manualAt };
        if (typeof continuing.id === 'string') continued.id = continuing.id;
      }
    } else if (baseline.some(carriesState) || (continuing && carriesState(continuing))) {
      out.errors.push({ path: '/history', message: 'the history carries commits, and replaying them (§9.6) is not available in this build.' });
      out.notRun.push('replay');
      return out;
    } else snapshot = caseStartState(loaded, doc);
  } catch (e) {
    if (e instanceof StateInputError) {
      out.errors.push({ path: e.path, message: e.message });
      return out;
    }
    if (!(e instanceof AssemblyInputError)) throw e;
    out.errors.push({ path: '/gen/target', message: e.message });
    return out;
  }
  const limit = doc.budget?.limit_tokens;
  // REQUIRED in a case file (validateCase); S2 for a document given directly without one.
  const level = doc.engine?.state_level ?? 'S2';
  // The prompt effect (§10, D-276): per-message states at S2 when the state is replayed (from the case's `state`,
  // IN1), else the snapshot. Their replay diagnostics repeat the snapshot's and are dropped. A continue's partial text
  // (§8.2 rev 8) reads the state for the history through its target, the target's commit and manual commits included,
  // as a history message does (reading R7-7; §10.3).
  let applyPromptTransforms = hooks.applyPromptTransforms;
  let promptRecords: TransformRecord[] = [];
  if (applyPromptTransforms === undefined) {
    const popts: PromptTransformOptions = {};
    const replay = hooks.replay;
    if (replay && level === 'S2') {
      const states = new Map<number, Promise<Snapshot>>();
      popts.stateFor = (t) => {
        const through = t.kind === 'continue' && continued !== undefined ? baseline.length : baseline.length - 1;
        if (t.kind === 'lore' || t.index > through) return undefined;
        let s = states.get(t.index);
        if (s === undefined) {
          s = Promise.resolve(replay(loaded, caseHistory.slice(0, t.index + 1), doc)).then((r) => replayResult(r).snapshot);
          states.set(t.index, s);
        }
        return s;
      };
    }
    if (doc.engine?.transform_timeout_ms !== undefined) popts.timeoutMs = doc.engine.transform_timeout_ms;
    // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent.
    if (hooks.observe) popts.observe = hooks.observe;
    // N-15-2 (§15): the prompt-effect transform records go into the result.
    popts.onRecords = (records) => {
      promptRecords = records;
    };
    applyPromptTransforms = createPromptTransforms(popts);
  }
  let assembly: AssemblyResult;
  try {
    assembly = await assemble({
      loaded,
      selections: doc.options ?? {},
      ...(snapshot !== undefined ? { snapshot } : {}),
      global: doc.global ?? {},
      card: doc.card,
      persona: doc.persona,
      group: doc.group ?? null,
      lore: doc.lore ?? {},
      channels: doc.channels ?? {},
      // Absent = the host leaves the Author's Note out (P63-5, FORMAT `author_note` since ff1831c; was "" before §6.3 rev 01fa16b).
      author_note: doc.author_note ?? null,
      memory: doc.memory ?? '',
      history,
      model: doc.model ?? {},
      gen,
      seed: doc.seed,
      ...(doc.clock ? { clock: doc.clock } : {}),
      engine: { state_level: level, allow_overrides: doc.engine?.allow_overrides !== false },
      ...(limit !== undefined && limit !== null ? { budget: { limit_tokens: limit, count: countCodepointsQuarter } } : {}),
      hooks: { ...hooks, applyPromptTransforms },
    });
  } catch (e) {
    if (!(e instanceof AssemblyInputError)) throw e;
    out.errors.push({ path: '', message: e.message });
    return out;
  }
  if (promptRecords.length > 0) assembly.extensions['rp-core'].transforms = { prompt: promptRecords };
  out.ran = true;
  out.assembly = assembly;
  out.diagnostics.push(...assembly.diagnostics);
  const msgs = assembly.messages;
  if (doc.model?.prefill !== true && msgs.length > 0 && msgs[msgs.length - 1]!.role === 'assistant') {
    out.diagnostics.push({
      code: 'assembly.prefill_unsupported',
      level: 'warning',
      message: 'The list ends with an assistant message (a prefill), and the model has no prefill support; the adapter decides what to do with it.',
    });
  }
  if (doc.reply !== undefined) {
    if (hooks.commit) {
      let stage: CommitStage;
      try {
        stage = await hooks.commit({ loaded, doc, assembly, history: caseHistory, hooks, ...(continued ? { continued } : {}) });
      } catch (e) {
        // A reply the commit stage can't use (N-9.4-5: it does not start with the prefill it claims to include).
        if (!(e instanceof StateInputError)) throw e;
        out.ran = false;
        out.errors.push({ path: e.path, message: e.message });
        return out;
      }
      out.commit = stage;
      out.diagnostics.push(...stage.diagnostics);
    } else out.notRun.push('commit');
  }
  return out;
}

/** Reads, runs and compares one case file. */
export async function runCaseFile(
  file: string,
  hooks?: CaseHooks,
): Promise<{ doc?: CaseDocument; id?: string; run?: CaseRun; errors: CaseError[]; differences?: CaseDifference[]; skipped?: 'turn' }> {
  const r = readCaseFile(file);
  if (!r.doc) return r.id !== undefined ? { id: r.id, errors: r.errors } : { errors: r.errors };
  const run = await runCase(r.doc, { baseDir: dirname(file), ...(hooks ? { hooks } : {}) });
  // A case that could not run reports why, turn or not (a refused preset is a result, below).
  if (!run.ran && !run.refused) return { doc: r.doc, run, errors: run.errors };
  // FORMAT: a case whose expect lists `turn` is skipped, never compared and never counted as passed.
  if (r.doc.expect?.turn !== undefined) return { doc: r.doc, run, errors: [], skipped: 'turn' };
  // A refused preset is a result too (§7.8): a case expecting it compares the load diagnostics.
  if (run.refused && r.doc.expect) return { doc: r.doc, run, errors: [], differences: compareCase(r.doc.expect, run) };
  if (!run.ran) return { doc: r.doc, run, errors: run.errors };
  return { doc: r.doc, run, errors: [], ...(r.doc.expect ? { differences: compareCase(r.doc.expect, run) } : {}) };
}

// ---------------------------------------------------------------------------------------------------- comparing

/** JSON with object keys sorted, for equality. */
export function canonicalJson(v: unknown): string {
  if (v === undefined) return 'null';
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (isObj(v)) {
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

/** An item's annotation: the reading of the spec or note an expectation rests on. Not compared. */
const READING = 'reading';

const same = (a: unknown, b: unknown): boolean => canonicalJson(a ?? null) === canonicalJson(b ?? null);

/** JSON equality for a member whose null is a value (FORMAT null rule): the actual member must be present. */
const sameValue = (a: unknown, b: unknown): boolean => b !== undefined && canonicalJson(a) === canonicalJson(b);

/** Compares the fields an expected item lists with the actual item; returns the differing field names. The
 * annotation field `reading` (why the case author expects this item) is never compared. */
function fieldDiffs(expected: Record<string, unknown>, actual: Record<string, unknown> | undefined, valueFields: readonly string[] = []): string[] {
  const out: string[] = [];
  for (const k of Object.keys(expected)) {
    if (k === READING) continue;
    if (valueFields.includes(k) ? !sameValue(expected[k], actual?.[k]) : !same(expected[k], actual?.[k])) out.push(k);
  }
  return out;
}

/** Members of a listed record whose null is a value (FORMAT null rule: "an operation's value"): a write's `value`. */
const VALUE_FIELDS: Readonly<Record<string, readonly string[]>> = { writes: ['value'] };

/**
 * fieldDiffs for a diagnostic: a listed `data` is compared only on the §14 normative members of the code
 * (diagnostics.ts NORMATIVE_DATA) that it lists; its informative members are ignored (§14 rev3, N-7.8-3 / W2-39).
 */
function diagnosticDiffs(expected: Record<string, unknown>, actual: Record<string, unknown>): string[] {
  const { data, pos, ...rest } = expected;
  const out = fieldDiffs(rest, actual);
  if (pos !== undefined && posDiffers(pos, actual.pos)) out.push('pos');
  if (data !== undefined && normativeDataDiffs(expected.code ?? actual.code, data, actual.data, same, sameValue).length > 0) out.push('data');
  return out;
}

/**
 * Whether an expected `pos` differs from the actual one. FORMAT (c9710e5): `pos` is `{line, col, offset}` as Preset §14
 * defines them (`offset` the 0-based UTF-16 offset in the string `path` points to), and each member compares when
 * listed, so `{line, col}` checks those two and `{line, col, offset}` all three. This reverses the earlier decision
 * (docs/ARCHITECTURE.md, "`offset` is rp-core's own member, FORMAT does not know it") that compared line and col
 * only. A `pos` listed as null means "absent".
 */
export function posDiffers(expected: unknown, actual: unknown): boolean {
  if (!isObj(expected)) return !same(expected, actual);
  return Object.keys(expected).some((k) => k !== READING && !same(expected[k], isObj(actual) ? actual[k] : undefined));
}

function compareItems(name: string, expected: Array<Record<string, unknown>>, actual: ReadonlyArray<object>, diffs: CaseDifference[]): void {
  if (expected.length !== actual.length) diffs.push({ path: `/${name}`, message: `${actual.length} ${name}, expected ${expected.length}.`, expected: expected.length, actual: actual.length });
  expected.forEach((e, i) => {
    const a = actual[i] as Record<string, unknown> | undefined;
    for (const k of fieldDiffs(e, a, VALUE_FIELDS[name])) diffs.push({ path: `/${name}/${i}/${k}`, message: `${name}[${i}].${k} differs.`, expected: e[k], actual: a?.[k] });
  });
}

/** `diagnostics` as a multiset over the listed fields, with no extra diagnostic. */
function compareDiagnostics(expect: CaseExpect, run: CaseRun, diffs: CaseDifference[]): void {
  if (!expect.diagnostics) return;
  const left = [...run.diagnostics] as unknown as Array<Record<string, unknown>>;
  for (const e of expect.diagnostics) {
    const i = left.findIndex((d) => diagnosticDiffs(e, d).length === 0);
    if (i < 0) diffs.push({ path: '/diagnostics', message: `no diagnostic matches ${canonicalJson(e)}.`, expected: e });
    else left.splice(i, 1);
  }
  // FORMAT (adopted at ff1831c from rp-core's 2026-12-23 proposal): the text does not say how many diagnostics one schema violation gives
  // (rp-core reports a `oneOf` miss as a summary plus the closest shape's detail), so further `schema` diagnostics of
  // a refused preset are not extra when the case lists a `schema` item.
  const isSchema = (d: Record<string, unknown>): boolean => d.code === 'preset.invalid' && isObj(d.data) && d.data.check === 'schema';
  const schemaListed = run.refused === true && expect.diagnostics.some((e) => isSchema(e as Record<string, unknown>));
  for (const d of left) {
    if (schemaListed && isSchema(d)) continue;
    diffs.push({ path: '/diagnostics', message: `unexpected diagnostic ${String(d.code)}${d.id !== undefined ? ` (${String(d.id)})` : ''}: ${String(d.message)}`, actual: d });
  }
}

/** Compares a run with `expect` (see the header); an empty list means the case passes. */
export function compareCase(expect: CaseExpect, run: CaseRun): CaseDifference[] {
  const diffs: CaseDifference[] = [];
  // FORMAT: a runner that cannot compare `turn` "must not count it as passed".
  if (expect.turn !== undefined) diffs.push({ path: '/turn', message: 'expect.turn (a MORS Trace 0.3 part) is not compared by this runner, so the case cannot pass here.' });
  const a = run.assembly;
  if (!a && run.refused) {
    // A refused preset: only its load diagnostics exist; any other listed expectation is a difference.
    for (const k of Object.keys(expect) as Array<keyof CaseExpect>) {
      if (k !== 'diagnostics' && expect[k] !== undefined) diffs.push({ path: `/${k}`, message: `${k}: the preset was refused, so nothing was assembled.`, expected: expect[k] });
    }
    compareDiagnostics(expect, run, diffs);
    return diffs;
  }
  if (!a) return [{ path: '', message: 'the case did not run.' }];
  const ext = a.extensions['rp-core'];
  if (expect.messages) {
    const exp = expect.messages;
    if (exp.length !== a.messages.length) diffs.push({ path: '/messages', message: `${a.messages.length} messages, expected ${exp.length}.`, expected: exp.length, actual: a.messages.length });
    exp.forEach((m, i) => {
      const got = a.messages[i];
      if (!got || got.role !== m.role || got.content !== m.content) diffs.push({ path: `/messages/${i}`, message: `message ${i} differs.`, expected: { role: m.role, content: m.content }, actual: got });
    });
  }
  if (expect.blocks) {
    // FORMAT: "blocks that share an id (an invalid repeat) match in document order": the k-th expected item with an id
    // is the k-th block record with it (a later one is named `/blocks/<id>#<k+1>`). `reason` is a member whose null is a
    // value (Trace 0.3 §2.5: always present, null for no reason): the record's absent reason reads as null, and the
    // member compares by JSON equality.
    const nth = new Map<string, number>();
    for (const e of expect.blocks) {
      const k = nth.get(e.id) ?? 0;
      nth.set(e.id, k + 1);
      const at = k === 0 ? `/blocks/${e.id}` : `/blocks/${e.id}#${k + 1}`;
      const rec = ext.blocks.filter((b) => b.id === e.id)[k];
      if (!rec) {
        diffs.push({ path: at, message: k === 0 ? `no block "${e.id}".` : `no block number ${k + 1} with the id "${e.id}".` });
        continue;
      }
      const got = { ...rec, reason: rec.reason ?? null } as unknown as Record<string, unknown>;
      const { reason, ...rest } = e;
      const fields = fieldDiffs(rest, got);
      if (Object.hasOwn(e, 'reason') && !sameValue(reason, got.reason)) fields.push('reason');
      for (const f of fields) diffs.push({ path: `${at}/${f}`, message: `block ${e.id}${k === 0 ? '' : ` (number ${k + 1})`}: ${f} differs.`, expected: e[f], actual: got[f] });
    }
  }
  if (expect.draws) compareItems('draws', expect.draws, ext.draws, diffs);
  if (expect.writes) compareItems('writes', expect.writes, ext.writes, diffs);
  if (expect.picks) compareItems('picks', expect.picks, ext.picks, diffs);
  if (expect.removed) compareItems('removed', expect.removed, ext.removed ?? [], diffs);
  // FORMAT (MORS 08fc454): "`options`: the effective value of every option (Preset §4.1, §4.3), block toggles (Preset
  // §4.4) included, compared by JSON equality": the whole object, so a missing or an extra option is a difference.
  if (expect.options !== undefined && !same(expect.options, ext.options)) diffs.push({ path: '/options', message: 'the options differ.', expected: expect.options, actual: ext.options });
  if (expect.snapshot !== undefined && !same(expect.snapshot, ext.snapshot)) diffs.push({ path: '/snapshot', message: 'the snapshot differs.', expected: expect.snapshot, actual: ext.snapshot });
  if (expect.staged !== undefined && !same(expect.staged, ext.staged)) diffs.push({ path: '/staged', message: 'the staged writes differ.', expected: expect.staged, actual: ext.staged });
  compareDiagnostics(expect, run, diffs);
  for (const k of ['commit', 'state_after', 'stored', 'display', 'captures'] as const) {
    if (expect[k] === undefined) continue;
    if (!run.commit) diffs.push({ path: `/${k}`, message: `${k}: the commit stage did not run${run.notRun.includes('commit') ? ' (not available in this build)' : ''}.`, expected: expect[k] });
    else if (k === 'captures') {
      // FORMAT: a capture record is `{id, ran, no_match, matches, ranges, ops}`, and "one with no match, whether it ran
      // or not, has `no_match: true`"; the trace keeps `no_match` only when it is true (state.ts), so a capture that
      // matched has `no_match: false` in its record (MORS hawser-capture-idle-01 lists it). After a matching failure
      // the engine's records have `matches: []` and no `no_match` (Preset 0.1 at 08fc454 does not decide that record;
      // D-332), so the record is built from FORMAT's sentence: no match means `no_match: true` (D-334).
      const got = run.commit.captures;
      const records = (Array.isArray(got) ? (got as Array<Record<string, unknown>>) : []).map((c) => ({
        ...c,
        no_match: c.no_match === true || (Array.isArray(c.matches) && c.matches.length === 0),
      }));
      compareItems('captures', expect.captures!, records, diffs);
    } else if (k === 'commit' && isObj(expect.commit) && isObj(expect.commit.capture_error)) {
      // The commit by JSON equality, except `capture_error`, compared on the fields the expectation lists (its
      // `message` is the engine's prose, like a diagnostic's).
      const { capture_error: expErr, ...expRest } = expect.commit as Record<string, unknown>;
      const { capture_error: gotErr, ...gotRest } = run.commit.commit as unknown as Record<string, unknown>;
      if (!same(expRest, gotRest)) diffs.push({ path: '/commit', message: 'commit differs.', expected: expect.commit, actual: run.commit.commit });
      else for (const f of fieldDiffs(expErr as Record<string, unknown>, isObj(gotErr) ? gotErr : undefined)) diffs.push({ path: `/commit/capture_error/${f}`, message: `commit.capture_error.${f} differs.`, expected: (expErr as Record<string, unknown>)[f], actual: isObj(gotErr) ? gotErr[f] : undefined });
    } else if (!same(expect[k], run.commit[k])) diffs.push({ path: `/${k}`, message: `${k} differs.`, expected: expect[k], actual: run.commit[k] });
  }
  return diffs;
}

export type { ExampleDialogue };
