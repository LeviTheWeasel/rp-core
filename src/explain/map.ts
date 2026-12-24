// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// One lore verdict → one trace 0.2 decision (D-248, D-258, D-259, D-260), and an entry's position →
// the anchor it asks for (D-247). This is the normative mapping: one exhaustive switch over every
// reason the engine can give, with a `never` check, so a new LoreFireReason or LoreSkipReason fails
// to compile until it has a stage and a trace reason here. Nothing in this file decides anything
// about lore; it only renames (and truncates a roll for the document).

import type { LorePosition } from '../formats/native.ts';
import type { LoreFireReason, LoreSkipReason, LoreVerdict } from '../lore/engine.ts';
import { parseRegexKey } from '../lore/keys.ts';
import { normDepth } from '../prompt/depth.ts';
import { ownPlaceAnchor } from './anchor.ts';
import type { TraceAnchor, TraceDecision, TraceRef, TraceRoll, TraceVia } from './types.ts';

/**
 * The reporting-only fields of D-246 (`via`, `detail.group`) and D-259 (`wokenBy`), typed here as
 * optional so this module reads them the same whether or not the engine's own LoreVerdict declares
 * them yet.
 */
type GroupDetail = { name: string; winner?: { book: string; id: string } };
export type ExplainVerdict = LoreVerdict & {
  via?: LoreFireReason;
  detail?: LoreVerdict['detail'] & { group?: GroupDetail };
  /** Explain only (D-259): the entries accepted earlier whose expanded text woke this one by recursion. */
  wokenBy?: readonly { book: string; id: string }[];
};

/** Decimal places roll.value keeps (spec §2: truncated toward zero). */
export const ROLL_DECIMALS = 10;

/**
 * A drawn value truncated toward zero to ROLL_DECIMALS places (D-260): the exact binary value's
 * decimal expansion (toFixed(100) is exact for a double in [0, 1)) cut after the tenth place. Not
 * Math.trunc(v * 1e10) / 1e10, whose product rounds (0.73 → 0.73, though its binary value is
 * 0.72999…). The result is ≤ v, so a draw below 1 stays below 1. The pass rule was decided on v.
 */
export function truncRoll(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) >= 1e21) return value;
  const s = value.toFixed(100);
  const dot = s.indexOf('.');
  return Number(dot < 0 ? s : s.slice(0, dot + 1 + ROLL_DECIMALS));
}

/** What the verdict alone does not know: the turn's placement facts for this entry. */
export interface DecisionContext {
  /**
   * Its value in the turn's `trace.lore.unsent` ('{{outlet::name}}' or '{{lore::slot}}'), or for an empty-text entry in
   * assemble's explain-only `loreUnplacedEmpty` (rev6): fired, but nothing took the text.
   */
  unsent?: string;
  /**
   * Its position is an outlet with a blank name (ST position 7 without outletName): no `{{outlet::}}`
   * can name it, so its text goes nowhere, as in ST, though assemble lists only named outlets as unsent.
   */
  blankOutlet?: boolean;
  /** It fired with an expanded text of '' (a router entry that only wakes others). */
  emptyText?: boolean;
  /**
   * Indices of the turn's deliveries that carry its text, in delivery order. A fired entry that is
   * neither empty nor unsent and has none was dropped while the request was built (D-258).
   */
  deliveries?: readonly number[];
  /** The single delivery that carries its text: the same as `deliveries: [delivery]` (kept for callers that know one). */
  delivery?: number;
  /** The anchor its position asks for (anchorOfPosition: Author's Note anchors without depth or role, Trace §2 rev 4). */
  requested?: TraceAnchor;
  /**
   * The entry's primary keys as written (its `keys`, in book order). Trace 0.2 rev 2 §2: `matched_keys`
   * lists only matched primary keys, each once; the engine's `matched` also holds the secondary keys
   * of a passed secondary filter, so this list picks the primary ones out (a key listed both as
   * primary and secondary matched as primary: it is the same text under the same options). Without
   * it the engine's list is only deduplicated.
   */
  primaryKeys?: readonly string[];
}

/**
 * The trace anchor an entry's position asks for (D-247), as `requested`: Trace 0.2 revision 4 §2, "Author's note
 * anchors in `at` carry `depth` and `role` (the note's place in the chat); in `requested` they carry neither." The
 * delivery's `at` (destinations.ts) keeps the note's place.
 */
export function anchorOfPosition(position: LorePosition): TraceAnchor {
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
        return { anchor: 'author_note_top' };
      case 'note_after':
        return { anchor: 'author_note_bottom' };
      // RoleCall/Compendium positions: the prompt's top and bottom, and the recap slot (D-258).
      case 'top':
      case 'bottom':
      case 'recap':
        return ownPlaceAnchor(position);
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
  // A blank outlet name is valid ST data (position 7 without outletName) but `named` needs a name:
  // 'other' with no label, as the spec prescribes.
  return outlet === '' ? { anchor: 'other' } : { anchor: 'named', outlet };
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
      return fired(base, v, why, ctx);
    case 'disabled':
      return { ...base, stopped_at: 'eligibility', reason: 'disabled' };
    case 'delay':
      return { ...base, stopped_at: 'eligibility', reason: 'delay', ...timer('delay_left', v.detail?.remaining) };
    case 'cooldown':
      return { ...base, stopped_at: 'eligibility', reason: 'cooldown', ...timer('cooldown_left', v.detail?.remaining) };
    case 'no-key-match':
      // Trace 0.2 rev 2 §2: "On `no_key_match`, `pass` is 0", whatever loop re-judged the entry last
      // (the engine's `loop` stays its own: the last loop it was judged in). recursion_limit keeps the
      // loop that would have run.
      return v.detail?.recursionLimit !== undefined
        ? { ...base, stopped_at: 'match', reason: 'recursion_limit', ...matchFacts(v, ctx) }
        : { ...base, stopped_at: 'match', reason: 'no_key_match', ...matchFacts(v, ctx), pass: 0 };
    case 'secondary-logic':
      return { ...base, stopped_at: 'match', reason: 'secondary_logic', ...matchFacts(v, ctx) };
    case 'regex-error':
      return withErrors({ ...base, stopped_at: 'match', reason: 'regex_error', ...matchFacts(v, ctx) }, v);
    case 'exclude-recursion':
      return { ...base, stopped_at: 'match', reason: 'exclude_recursion', ...matchFacts(v, ctx) };
    case 'chance':
      return { ...base, stopped_at: 'selection', reason: 'chance', ...afterMatch(v, ctx), ...rollOf(v) };
    case 'group-lost':
      return { ...base, stopped_at: 'selection', reason: 'group_lost', ...afterMatch(v, ctx), ...groupOf(v) };
    case 'budget-cut':
      return {
        ...base,
        stopped_at: 'admission',
        reason: v.detail?.overflowed ? 'budget_overflowed' : 'budget_cut',
        ...afterMatch(v, ctx),
        // Trace 0.2 rev 2 §2 `left`: the room of the budget, limit − used, negative when budget-exempt
        // text went past the limit (Trace 0.2 rev 3 §2; was R4-18). From the engine's explain-only `room`, never from
        // `detail.left` (clamped at 0 and one less: the most an entry could still add).
        cost: {
          units: v.detail?.cost ?? v.tokens,
          ...(v.room !== undefined ? { left: v.room } : {}),
        },
      };
    default: {
      const unmapped: never = why;
      throw new Error(`unmapped lore reason ${String(unmapped)}`);
    }
  }
}

/**
 * A fired entry: delivered, fired empty, or stopped at placement: unbound when no part of the
 * request took it, dropped when it was taken but its text is in no message sent (D-258).
 */
function fired(base: TraceDecision, v: ExplainVerdict, why: LoreFireReason, ctx: DecisionContext): TraceDecision {
  const requested = ctx.requested ?? requestedFromUnsent(ctx.unsent) ?? { anchor: 'other' as const };
  const common: TraceDecision = {
    ...base,
    via: why === 'key' ? keyVia(v) : why,
    ...matchFacts(v, ctx),
    ...rollOf(v),
    ...(why === 'sticky' ? timer('sticky_left', v.detail?.remaining) : {}),
    cost: { units: v.tokens },
    ...wokenBy(v, why),
  };
  // The unbound stop first, empty text or not (rev6, matching the portable lore case): Lore §5.1, "A trace reports
  // dropped entries at placement with `unbound_outlet` / `unbound_slot`", and Trace §2, `empty` for a `fired_empty`
  // entry "wherever it was placed". An empty entry reaches here as unsent through assemble's explain-only
  // `loreUnplacedEmpty` (build.ts `unplacedEmpty`; trace.lore.unsent still leaves it out), or with a blank outlet
  // name: either way unbound_outlet / unbound_slot, no longer fired_empty.
  if (ctx.unsent !== undefined || ctx.blankOutlet) {
    return {
      ...common,
      result: 'stopped',
      stopped_at: 'placement',
      reason: ctx.blankOutlet || ctx.unsent?.startsWith('{{outlet::') ? 'unbound_outlet' : 'unbound_slot',
      placement: { requested, status: 'unbound' },
    };
  }
  if (ctx.emptyText) return { ...common, result: 'fired_empty', placement: { requested, status: 'empty' } };
  const ds = deliveriesOf(ctx);
  const first = ds[0];
  if (first === undefined) {
    return { ...common, result: 'stopped', stopped_at: 'placement', reason: 'dropped', placement: { requested, status: 'dropped' } };
  }
  return {
    ...common,
    result: 'delivered',
    placement: { requested, status: 'bound', delivery: first, ...(ds.length > 1 ? { deliveries: ds } : {}) },
  };
}

/** The context's deliveries, in order and once each. */
function deliveriesOf(ctx: DecisionContext): number[] {
  const all = ctx.deliveries ?? (ctx.delivery !== undefined ? [ctx.delivery] : []);
  return [...new Set(all)];
}

/** The named anchor an unsent outlet value names, when the caller passed no requested anchor. */
function requestedFromUnsent(unsent: string | undefined): TraceAnchor | undefined {
  const m = unsent === undefined ? null : /^\{\{outlet::([\s\S]*)\}\}$/.exec(unsent);
  const name = m?.[1]?.trim();
  return name ? { anchor: 'named', outlet: name } : undefined;
}

/** via, matched_keys, pass and woken_by of a stop after match (selection, admission). */
function afterMatch(v: ExplainVerdict, ctx: DecisionContext): Pick<TraceDecision, 'via' | 'matched_keys' | 'pass' | 'woken_by'> {
  const via = viaOf(v);
  return { via, ...matchFacts(v, ctx), ...wokenBy(v, via) };
}

/**
 * matched_keys and pass for every entry that reached matching (the example omits both at eligibility).
 * Trace 0.2 rev 2 §2: matched_keys lists the matched primary keys as written, in book order, each
 * once; secondary keys are not listed (DecisionContext.primaryKeys picks them out). The engine lists
 * them in key order, so keeping the first occurrence keeps book order.
 */
function matchFacts(v: ExplainVerdict, ctx: DecisionContext): { matched_keys: string[]; pass: number } {
  return { matched_keys: matchedPrimary(v.matched, ctx.primaryKeys), pass: v.loop };
}

/** The matched keys that are primary keys of the entry (all of them without the list), once each. */
function matchedPrimary(matched: readonly string[], primaryKeys?: readonly string[]): string[] {
  const primary = primaryKeys === undefined ? undefined : new Set(primaryKeys);
  return [...new Set(primary === undefined ? matched : matched.filter((k) => primary.has(k)))];
}

/**
 * How an entry stopped after match triggered (D-246 `via`). An engine without the field leaves only a
 * guess: a later loop woke it by recursion, a matched key by key, nothing matched means constant or
 * sticky (constant is the likelier one). The schema requires `via` at these stages, so guess rather
 * than drop it; the engine sets `via` for every such verdict, so the guess is a fallback only.
 */
function viaOf(v: ExplainVerdict): TraceVia {
  const via: LoreFireReason = v.via ?? (v.loop > 0 ? 'recursion' : v.matched.length > 0 ? 'key' : 'constant');
  return via === 'key' ? keyVia(v) : via;
}

/**
 * A key activation is `regex` when every key that matched is a '/re/' key and none of them failed to
 * compile (D-258, capability via.regex): the explain layer decides it from the keys as written, the
 * engine does not change for it. A mixed match, or a regex that fell back to its literal text, stays `key`.
 */
function keyVia(v: ExplainVerdict): 'key' | 'regex' {
  if (v.matched.length === 0) return 'key';
  const failed = new Set(v.regexErrors ?? []);
  return v.matched.every((k) => !failed.has(k) && parseRegexKey(k.trim()) !== null) ? 'regex' : 'key';
}

/**
 * woken_by (D-259): only on a decision whose activation was recursion (the schema forbids it
 * elsewhere), and only when the engine named at least one waker (a match across the join of two
 * texts names none).
 */
function wokenBy(v: ExplainVerdict, via: TraceVia): { woken_by?: TraceRef[] } {
  return via === 'recursion' && v.wokenBy !== undefined && v.wokenBy.length > 0 ? { woken_by: v.wokenBy.map(refOf) } : {};
}

/** A roll, only when one was drawn (probability 0 fails without a draw, so there is no value); value truncated (D-260). */
function rollOf(v: ExplainVerdict): { roll?: TraceRoll } {
  const d = v.detail;
  return d?.rolled !== undefined && d.needed !== undefined ? { roll: { value: truncRoll(d.rolled), needed: d.needed } } : {};
}

/**
 * The group as the engine named it. A native trace writes the engine's group string as is (SillyTavern trims names and
 * does not normalise them, so two spellings of one name are two groups there); Trace 0.2 §2 says `name` is "after NFC"
 * whatever the policy, which this producer does not apply (Lore 0.1 revision 5, L4-11: reported, not changed). The
 * Lore case adapter passes portable names to the engine after NFC already (src/mors/lore/case.ts).
 */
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

/**
 * The pattern of a '/pattern/flags' key as written: the text between the delimiters, before an escaped `\/` is
 * unescaped, without the flags; null when the key is not a delimited regex (parseRegexKey's rule). Reporting only
 * (Trace 0.2 revision 4 §2; was reading R5-12); kept here, not in src/lore, so the engine boundary of D-290 holds.
 */
function regexKeyPatternAsWritten(key: string): string | null {
  const m = /^\/([\w\W]+?)\/([gimsuy]*)$/.exec(key);
  return m && parseRegexKey(key) !== null ? (m[1] as string) : null;
}

/**
 * `regex_errors` (Trace 0.2 revision 4 §2): "present only on a `regex_error` stop and on an `invalid` stop" (the native
 * producer has no `invalid`), listing "failing patterns as written (without flags), in the entry's trigger order, each
 * once". A native '/re/' key is listed as "the text between its delimiters as written, before any unescaping"
 * (revision 4; was reading R5-12: `/mi(ll/i` lists `mi(ll`), deduplicated again after the flags go (`/a(/i` and `/a(/`
 * list `a(` once). The engine's order is primary keys, then secondary keys (those evaluated). Other decisions of an
 * entry with a broken key (a fire through another key, or the broken key's literal fallback, a chance or budget stop)
 * carry none.
 */
function withErrors(d: TraceDecision, v: ExplainVerdict): TraceDecision {
  if (v.regexErrors === undefined || v.regexErrors.length === 0) return d;
  return { ...d, regex_errors: [...new Set(v.regexErrors.map((k) => regexKeyPatternAsWritten(k.trim()) ?? k))] };
}
