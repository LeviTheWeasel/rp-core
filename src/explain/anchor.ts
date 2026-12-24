// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The MORS Trace 0.2 Anchor (spec §2): where an entry asked to go, or where a delivery
// landed. Its own file so the prompt layer (the destination log of D-247, built during assembly)
// can name it without importing the whole trace document; explain/types.ts re-exports it.
// Field for field with the schema's Anchor: `depth` is required for at_depth, `outlet` for named;
// both may also ride on other anchors: a delivery's `at` for the author's note carries its depth and role, a
// `requested` author's note anchor carries neither (Trace §2 rev 4).

/** Every anchor name the schema knows, in its order (tests and the words module walk it). */
export const TRACE_ANCHOR_NAMES = [
  'before_character',
  'after_character',
  'before_examples',
  'after_examples',
  'before_scenario',
  'after_scenario',
  'author_note_top',
  'author_note_bottom',
  'at_depth',
  'named',
  'personality_append',
  'scenario_append',
  'prompt_top',
  'prompt_bottom',
  'before_chat',
  'other',
] as const;
export type TraceAnchorName = (typeof TRACE_ANCHOR_NAMES)[number];

export interface TraceAnchor {
  anchor: TraceAnchorName;
  /** An integer ≥ 0. */
  depth?: number;
  role?: 'system' | 'user' | 'assistant';
  /** Non-empty. */
  outlet?: string;
  /** Non-empty: names a producer-only place on an `other` anchor (rp-core: 'recap'). */
  label?: string;
}

/** The spec's own name for it. */
export type Anchor = TraceAnchor;

/**
 * The anchor of rp-core's own lore places (D-258): the prompt's top and bottom have 0.2 names; the
 * recap slot is rp-core's alone, so it is `other` with a label. Entry positions (explain/map.ts)
 * and destination buckets (prompt/assemble/destinations.ts) both name them here, so a decision's
 * requested anchor and its delivery's anchor cannot drift apart.
 */
export function ownPlaceAnchor(place: 'top' | 'bottom' | 'recap'): TraceAnchor {
  switch (place) {
    case 'top':
      return { anchor: 'prompt_top' };
    case 'bottom':
      return { anchor: 'prompt_bottom' };
    case 'recap':
      return { anchor: 'other', label: 'recap' };
    default: {
      const unknown: never = place;
      throw new Error(`unmapped lore place ${String(unknown)}`);
    }
  }
}
