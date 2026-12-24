// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The MORS Trace 0.2 document (spec §2) as TypeScript types, field for field with the
// vendored schema (test/fixtures/mors/schemas/trace/0.2/schema.json, Trace 0.2 revision 2, checked by
// test/explain/schema.test.ts).
// Names carry a Trace prefix because rp-core already has a `Trace` (the stored per-message record,
// session/entries.ts) and both meet in the explain builder. The vocabularies are `as const` lists
// so tests can walk them; the types are derived from the lists, never written twice.

export { TRACE_ANCHOR_NAMES, type Anchor, type TraceAnchor, type TraceAnchorName } from './anchor.ts';
import type { TraceAnchor } from './anchor.ts';

export const TRACE_FORMAT = 'mors.trace';
export const TRACE_VERSION = '0.2';

/** The five stages an entry passes through (spec §1), in order. */
export const TRACE_STAGES = ['eligibility', 'match', 'selection', 'admission', 'placement'] as const;
export type TraceStage = (typeof TRACE_STAGES)[number];

/** Every stop reason the schema knows, by the stage it belongs to (the schema's allOf rules). */
export const TRACE_STAGE_REASONS = {
  eligibility: [
    'disabled',
    // Revision 2 (T1): the schema or a static check made the entry invalid (Lore §3.1), so it never runs. The native
    // producer never emits it (the ST engine has no static checks; a broken regex key stays `regex_error` at match);
    // the Lore case adapter will, for portable cases.
    'invalid',
    'delay',
    'cooldown',
    'window',
    'generation_type',
    'character_filter',
    'greeting',
    'manual_not_requested',
    'unsupported_condition',
    'routed',
  ],
  match: ['no_key_match', 'secondary_logic', 'regex_error', 'exclude_recursion', 'recursion_limit'],
  selection: ['chance', 'group_lost'],
  admission: ['budget_cut', 'budget_overflowed'],
  placement: ['unbound_outlet', 'unbound_slot', 'disallowed_role', 'dropped'],
} as const satisfies Record<TraceStage, readonly string[]>;
export type TraceReason = (typeof TRACE_STAGE_REASONS)[TraceStage][number];

/** How an entry that passed match triggered. */
export const TRACE_VIAS = ['constant', 'key', 'secondary', 'regex', 'tag', 'recursion', 'sticky', 'semantic', 'manual'] as const;
export type TraceVia = (typeof TRACE_VIAS)[number];

export const TRACE_RESULTS = ['delivered', 'fired_empty', 'stopped'] as const;
export type TraceResult = (typeof TRACE_RESULTS)[number];

export const TRACE_MODES = ['recorded', 'replayed', 'preview'] as const;
export type TraceMode = (typeof TRACE_MODES)[number];

export const TRACE_SCOPES = ['card', 'persona', 'chat', 'global', 'session', 'other'] as const;
export type TraceScope = (typeof TRACE_SCOPES)[number];

export const TRACE_GENERATIONS = ['normal', 'continue', 'swipe', 'regenerate', 'impersonate', 'quiet', 'preview'] as const;
export type TraceGeneration = (typeof TRACE_GENERATIONS)[number];

export const TRACE_PLACEMENT_STATUSES = ['bound', 'unbound', 'remapped', 'disallowed', 'dropped', 'empty'] as const;
export type TracePlacementStatus = (typeof TRACE_PLACEMENT_STATUSES)[number];

export const TRACE_SEVERITIES = ['info', 'warning', 'error'] as const;
export type TraceSeverity = (typeof TRACE_SEVERITIES)[number];

export const TRACE_TURN_STATUSES = ['ok', 'unavailable'] as const;
export type TraceTurnStatus = (typeof TRACE_TURN_STATUSES)[number];

/** Where a delivery's text sits: a message of the request (the default) or the assistant prefill. */
export const TRACE_DELIVERY_IN = ['message', 'prefill'] as const;
export type TraceDeliveryIn = (typeof TRACE_DELIVERY_IN)[number];

export const TRACE_COST_METHODS = ['tokenizer', 'chars', 'fixed'] as const;
export type TraceCostMethod = (typeof TRACE_COST_METHODS)[number];

/** `portable`, or `native:<engine>[@<revision>]` (the schema's pattern). */
export type TracePolicy = 'portable' | `native:${string}`;

export interface TraceProducer {
  name: string;
  version?: string;
  policy: TracePolicy;
  /** Stable ids of documented deviations from the native engine (docs/LORE-DEVIATIONS.md). */
  deviations?: string[];
  /** Policy-optional reasons and vias this producer can emit ('reason.routed', 'via.regex'). */
  capabilities?: string[];
}

export interface TraceBook {
  /** Unique per run, stable across turns: rp-core's lore source key ('@card', '@persona', '@notes', a library id). */
  binding: string;
  name: string;
  scope: TraceScope;
  revision?: string;
  /** `<algorithm>:<hex>` over the book's RFC 8785 form (rp-core sets none). */
  digest?: string;
  /** Entries in the book, disabled and routed ones included. Absent: accounted per turn. */
  entries?: number;
  /** The book's own settings as the run read them (rp-core: scan_depth, recursion, match). */
  settings?: Record<string, unknown>;
  /** The binding read in this book's place; such a book has no decisions. */
  shadowed_by?: string;
}

export interface TraceCost {
  method: TraceCostMethod;
  /** Required when method is 'tokenizer'. */
  tokenizer?: string;
  /** Run-wide correction factor every unit carries (> 0); turn.cost_scale overrides it per turn. */
  scale?: number;
}

/** Which engine produced the chat a trace is about. */
export interface TraceSource {
  /** Non-empty. */
  engine: string;
  version?: string;
  format?: string;
}

export interface TraceFilter {
  /** At least one: the entries the document was narrowed to. */
  refs: TraceRef[];
}

export interface TraceRun {
  mode: TraceMode;
  /** Unsigned 64-bit run seed as a decimal string. Required for replayed and preview; may be absent when recorded. */
  seed?: string;
  books: TraceBook[];
  cost: TraceCost;
  /** Effective settings as the producer resolved them (free-form; per-book values go in books[].settings). */
  settings?: Record<string, unknown>;
  includes_text?: boolean;
  /** Default true. */
  includes_titles?: boolean;
  source?: TraceSource;
  /** The document was narrowed to these entries; accounting covers them only. */
  filter?: TraceFilter;
  /** Findings made while reading the inputs, and other run-level notes. */
  diagnostics?: TraceDiagnostic[];
}

export interface TraceRef {
  binding: string;
  entry: string;
}

export interface TraceRoll {
  /** In [0, 1). */
  value: number;
  /** In [0, 1]. */
  needed: number;
}

export interface TraceGroup {
  name: string;
  winner?: TraceRef;
}

export interface TraceDecisionCost {
  units: number;
  /** The budget's room when the entry was tried: limit − used, negative after budget-exempt text (Trace 0.2 rev 2 §2). */
  left?: number;
}

export interface TraceTimers {
  sticky_left?: number;
  cooldown_left?: number;
  delay_left?: number;
}

export interface TracePlacement {
  requested: TraceAnchor;
  status: TracePlacementStatus;
  /** Index into the same turn's deliveries: the first one, when there are several. */
  delivery?: number;
  /** Every delivery that carries the entry, in delivery order (rp-core: only when more than one). */
  deliveries?: number[];
}

export interface TracePolicyNote {
  policy: string;
  rule: string;
  would: TraceResult;
  detail?: string;
}

export interface TraceDecision {
  ref: TraceRef;
  title?: string;
  result: TraceResult;
  /** Required when stopped, forbidden otherwise. */
  stopped_at?: TraceStage;
  reason?: TraceReason;
  /** Required once the entry passed match. */
  via?: TraceVia;
  /** The matched primary keys as written, in book order, each once; no secondary keys (Trace 0.2 rev 2 §2). */
  matched_keys?: string[];
  /** The scan pass, from 0 (the direct scan); 0 on no_key_match (Trace 0.2 rev 2 §2). */
  pass?: number;
  roll?: TraceRoll;
  group?: TraceGroup;
  /** Required at admission. */
  cost?: TraceDecisionCost;
  timers?: TraceTimers;
  placement?: TracePlacement;
  regex_errors?: string[];
  /** Only with run.includes_text. */
  text?: string;
  policy_notes?: TracePolicyNote[];
  /**
   * Only with via recursion (or tag): the entries selected in an earlier pass whose text woke this one
   * (under rp-core's policy only admitted entries feed recursion, so these were accepted). At least one.
   */
  woken_by?: TraceRef[];
}

export interface TraceDelivery {
  index: number;
  at: TraceAnchor;
  /** 'prefill': the text sits in the assistant prefill (then there is no `message`). Default 'message'. */
  in?: TraceDeliveryIn;
  /** Index of the request message the text landed in (the producer's own list, before provider adaptation). */
  message?: number;
  /** At least one, in the order their texts were joined. */
  entries: TraceRef[];
  units: number;
}

export interface TraceDiagnostic {
  code: string;
  severity: TraceSeverity;
  ref?: TraceRef;
  message?: string;
  /** Machine-readable facts (never a file path). */
  data?: Record<string, unknown>;
}

export interface TraceTurnBudget {
  /** null = no budget. */
  limit?: number | null;
  used: number;
  overflowed: boolean;
}

export interface TraceTurn {
  /** Position on the active path of the message being generated. */
  index: number;
  message_id?: string;
  chat_length: number;
  generation: TraceGeneration;
  greeting_index?: number;
  /** Unsigned 64-bit seed as a decimal string. */
  seed?: string;
  recomputed?: boolean;
  passes?: number;
  /** Required unless the turn is unavailable. */
  budget?: TraceTurnBudget;
  /** Default: run.mode (rp-core never mixes modes, so never sets it). */
  mode?: TraceMode;
  /** Default 'ok'. An unavailable turn has no entries and no deliveries, and diagnostics say why. */
  status?: TraceTurnStatus;
  /** The cost scale of this turn when it differs from run.cost.scale. */
  cost_scale?: number;
  /** Messages in the producer's own list for this request. */
  message_count?: number;
  /** One per entry of every book read, books in run.books order, entries in book order. */
  entries: TraceDecision[];
  /** In request order. */
  deliveries: TraceDelivery[];
  diagnostics?: TraceDiagnostic[];
}

export interface TraceDocument {
  /** The URL of the schema the document follows, for editors and validators; readers ignore it (§2, revision 4). */
  $schema?: string;
  format: typeof TRACE_FORMAT;
  version: typeof TRACE_VERSION;
  producer: TraceProducer;
  run: TraceRun;
  turns: TraceTurn[];
  extensions?: Record<string, unknown>;
}
