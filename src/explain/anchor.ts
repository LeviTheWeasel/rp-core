// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The Open Lorebook trace v0 Anchor (spec §2): where an entry asked to go, or where a delivery
// landed. Its own file so the prompt layer (the destination log of D-247, built during assembly)
// can name it without importing the whole trace document; explain/types.ts re-exports it.
// Field for field with the schema's Anchor: `depth` is required for at_depth, `outlet` for named;
// both may also ride on other anchors (the author's note carries its depth and role).

export type TraceAnchorName =
  | 'before_character'
  | 'after_character'
  | 'before_examples'
  | 'after_examples'
  | 'before_scenario'
  | 'after_scenario'
  | 'author_note_top'
  | 'author_note_bottom'
  | 'at_depth'
  | 'named'
  | 'personality_append'
  | 'scenario_append'
  | 'other';

export interface TraceAnchor {
  anchor: TraceAnchorName;
  /** An integer ≥ 0. */
  depth?: number;
  role?: 'system' | 'user' | 'assistant';
  /** Non-empty. */
  outlet?: string;
}

/** The spec's own name for it. */
export type Anchor = TraceAnchor;
