// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// One lore verdict → one trace v0 decision (D-248), and an entry's position → the anchor it asks for
// (D-247). This is the normative mapping: one exhaustive switch over every reason the engine can give,
// with a `never` check, so a new LoreFireReason or LoreSkipReason fails to compile until it has a
// stage and a trace reason here. Nothing in this file decides anything about lore; it only renames.

import type { ChatRole, LorePosition } from '../formats/native.ts';
import type { LoreFireReason, LoreSkipReason, LoreVerdict } from '../lore/engine.ts';
import { normDepth } from '../prompt/depth.ts';
import type { TraceAnchor, TraceDecision, TraceRef, TraceVia } from './types.ts';

/**
 * The reporting-only fields of D-246 (`via`, `detail.group`), typed here as optional so this module reads
 * them the same whether or not the engine's own LoreVerdict declares them yet.
 */
type GroupDetail = { name: string; winner?: { book: string; id: string } };
export type ExplainVerdict = LoreVerdict & {
  via?: LoreFireReason;
  detail?: LoreVerdict['detail'] & { group?: GroupDetail };
};

/** What the verdict alone does not know: the turn's placement facts for this entry. */
export interface DecisionContext {
  /** Its value in the turn's `trace.lore.unsent` ('{{outlet::name}}' or '{{lore::slot}}'): fired, but nothing took the text. */
  unsent?: string;
  /**
   * Its position is an outlet with a blank name (ST position 7 without outletName): no `{{outlet::}}`
   * can name it, so its text goes nowhere, as in ST, though assemble lists only named outlets as unsent.
   */
  blankOutlet?: boolean;
  /** It fired with an expanded text of '' (a router entry that only wakes others). */
  emptyText?: boolean;
  /** Index of the turn's delivery that carries its text (the first, when it lands in several). */
  delivery?: number;
  /** The anchor its position asks for (anchorOfPosition, with the author's note depth and role). */
  requested?: TraceAnchor;
}

/** The position of the author's note insert, for the anchors of note_before / note_after entries. */
export interface NotePlace {
  depth: number;
  role: ChatRole;
}

/** The trace anchor an entry's position asks for (D-247). */
export function anchorOfPosition(position: LorePosition, note?: NotePlace): TraceAnchor {
  if (typeof position === 'string') {
    switch (position) {
      case 'before':
        return { anchor: 'before_character' };
      case 'after':
        return { anchor: 'after_character' };
      case 'examples_before':
        return { anchor: 'before_examples' };
      case 'examples_after':
        return { anchor: 'after_examples' };
      case 'note_before':
        return { anchor: 'author_note_top', ...notePlace(note) };
      case 'note_after':
        return { anchor: 'author_note_bottom', ...notePlace(note) };
      // RoleCall/Compendium positions with no v0 anchor (prompt top, prompt bottom, before the chat):
      // 'other' until the spec has names for them (feedback).
      case 'top':
      case 'bottom':
      case 'recap':
        return { anchor: 'other' };
      default: {
        const unknown: never = position;
        throw new Error(`unmapped lore position ${String(unknown)}`);
      }
    }
  }
  if ('depth' in position) {
    // The schema wants an integer ≥ 0; native books may hold any number, so normalise as injectAtDepth does.
    return { anchor: 'at_depth', depth: normDepth(position.depth), role: position.role ?? 'system' };
  }
  const outlet = position.outlet.trim();
  // A blank outlet name is valid ST data (position 7 without outletName) but `named` needs a name: 'other'.
  return outlet === '' ? { anchor: 'other' } : { anchor: 'named', outlet };
}

function notePlace(note: NotePlace | undefined): { depth?: number; role?: ChatRole } {
  return note ? { depth: normDepth(note.depth), role: note.role } : {};
}

/** The verdict's book and entry as a trace ref. */
export function refOf(v: { book: string; id: string }): TraceRef {
  return { binding: v.book, entry: v.id };
}

/** Map one verdict to its decision (D-248). The caller adds `text` (--with-text) and nothing else. */
export function mapVerdict(verdict: LoreVerdict, ctx: DecisionContext = {}): TraceDecision {
  const v = verdict as ExplainVerdict;
  const base: TraceDecision = { ref: refOf(v), ...(v.title !== undefined ? { title: v.title } : {}), result: 'stopped' };
  const why: LoreFireReason | LoreSkipReason = v.why;
  switch (why) {
    case 'constant':
    case 'key':
    case 'secondary':
    case 'sticky':
    case 'recursion':
      return withErrors(fired(base, v, why, ctx), v);
    case 'disabled':
      return { ...base, stopped_at: 'eligibility', reason: 'disabled' };
    case 'delay':
      return { ...base, stopped_at: 'eligibility', reason: 'delay', ...timer('delay_left', v.detail?.remaining) };
    case 'cooldown':
      return { ...base, stopped_at: 'eligibility', reason: 'cooldown', ...timer('cooldown_left', v.detail?.remaining) };
    case 'no-key-match':
      return withErrors(
        { ...base, stopped_at: 'match', reason: v.detail?.recursionLimit !== undefined ? 'recursion_limit' : 'no_key_match', ...matchFacts(v) },
        v,
      );
    case 'secondary-logic':
      return withErrors({ ...base, stopped_at: 'match', reason: 'secondary_logic', ...matchFacts(v) }, v);
    case 'regex-error':
      return withErrors({ ...base, stopped_at: 'match', reason: 'regex_error', ...matchFacts(v) }, v);
    case 'exclude-recursion':
      return withErrors({ ...base, stopped_at: 'match', reason: 'exclude_recursion', ...matchFacts(v) }, v);
    case 'chance':
      return withErrors(
        { ...base, stopped_at: 'selection', reason: 'chance', via: viaOf(v), ...matchFacts(v), ...rollOf(v) },
        v,
      );
    case 'group-lost':
      return withErrors(
        { ...base, stopped_at: 'selection', reason: 'group_lost', via: viaOf(v), ...matchFacts(v), ...groupOf(v) },
        v,
      );
    case 'budget-cut':
      return withErrors(
        {
          ...base,
          stopped_at: 'admission',
          reason: v.detail?.overflowed ? 'budget_overflowed' : 'budget_cut',
          via: viaOf(v),
          ...matchFacts(v),
          cost: {
            units: v.detail?.cost ?? v.tokens,
            ...(v.detail?.left !== undefined ? { left: v.detail.left } : {}),
          },
        },
        v,
      );
    default: {
      const unmapped: never = why;
      throw new Error(`unmapped lore reason ${String(unmapped)}`);
    }
  }
}

/** A fired entry: delivered, fired empty, or stopped at placement when no part of the request took it. */
function fired(base: TraceDecision, v: ExplainVerdict, why: LoreFireReason, ctx: DecisionContext): TraceDecision {
  const requested = ctx.requested ?? requestedFromUnsent(ctx.unsent) ?? { anchor: 'other' as const };
  const common: TraceDecision = {
    ...base,
    via: why,
    ...matchFacts(v),
    ...rollOf(v),
    ...(why === 'sticky' ? timer('sticky_left', v.detail?.remaining) : {}),
    cost: { units: v.tokens },
  };
  // Empty text first: assemble never lists an empty entry as unsent (there was nothing to send).
  if (ctx.emptyText) return { ...common, result: 'fired_empty', placement: { requested, status: 'empty' } };
  if (ctx.unsent !== undefined || ctx.blankOutlet) {
    return {
      ...common,
      result: 'stopped',
      stopped_at: 'placement',
      reason: ctx.blankOutlet || ctx.unsent?.startsWith('{{outlet::') ? 'unbound_outlet' : 'unbound_slot',
      placement: { requested, status: 'unbound' },
    };
  }
  return {
    ...common,
    result: 'delivered',
    placement: { requested, status: 'bound', ...(ctx.delivery !== undefined ? { delivery: ctx.delivery } : {}) },
  };
}

/** The named anchor an unsent outlet value names, when the caller passed no requested anchor. */
function requestedFromUnsent(unsent: string | undefined): TraceAnchor | undefined {
  const m = unsent === undefined ? null : /^\{\{outlet::([\s\S]*)\}\}$/.exec(unsent);
  const name = m?.[1]?.trim();
  return name ? { anchor: 'named', outlet: name } : undefined;
}

/** matched_keys and pass for every entry that reached matching (the example omits both at eligibility). */
function matchFacts(v: ExplainVerdict): { matched_keys: string[]; pass: number } {
  return { matched_keys: [...v.matched], pass: v.loop };
}

/**
 * How an entry stopped after match triggered (D-246 `via`). An engine without the field leaves only a
 * guess: a later loop woke it by recursion, a matched key by key, nothing matched means constant or
 * sticky (constant is the likelier one). The schema requires `via` at these stages, so guess rather
 * than drop it; the engine sets `via` for every such verdict, so the guess is a fallback only.
 */
function viaOf(v: ExplainVerdict): TraceVia {
  if (v.via !== undefined) return v.via;
  if (v.loop > 0) return 'recursion';
  return v.matched.length > 0 ? 'key' : 'constant';
}

/** A roll, only when one was drawn (probability 0 fails without a draw, so there is no value). */
function rollOf(v: ExplainVerdict): { roll?: { value: number; needed: number } } {
  const d = v.detail;
  return d?.rolled !== undefined && d.needed !== undefined ? { roll: { value: d.rolled, needed: d.needed } } : {};
}

function groupOf(v: ExplainVerdict): { group?: { name: string; winner?: TraceRef } } {
  const g = v.detail?.group;
  if (g === undefined) return {};
  return { group: { name: g.name, ...(g.winner ? { winner: refOf(g.winner) } : {}) } };
}

function timer(
  key: 'sticky_left' | 'cooldown_left' | 'delay_left',
  remaining: number | undefined,
): { timers?: { sticky_left?: number; cooldown_left?: number; delay_left?: number } } {
  return remaining === undefined ? {} : { timers: { [key]: Math.max(0, Math.trunc(remaining)) } };
}

/** '/re/' keys of the entry that did not compile, on any decision that reached matching. */
function withErrors(d: TraceDecision, v: ExplainVerdict): TraceDecision {
  return v.regexErrors !== undefined && v.regexErrors.length > 0 ? { ...d, regex_errors: [...v.regexErrors] } : d;
}
