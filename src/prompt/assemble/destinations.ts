// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The lore destination log (D-247), explain only: one record per place a lore bucket's joined text
// lands in the request that is sent. A bucket is what lore/place.ts groups (a slot's entries, an
// outlet's, the author's note's top or bottom, one depth entry, the top / bottom / recap texts); a
// place is a message of the assembled request (its src, as the shaped request names it, split on
// '+') or the prefill. A bucket used twice (an outlet named in two blocks, {{lore::before}} in two
// blocks, an outlet macro in the author's note and a slot) gives two records; a bucket that lands
// nowhere (its block dropped out, its insert was blank, an outlet macro whose text a {{setvar}}
// swallowed) gives none. Nothing here decides what is sent: assemble notes where it put a bucket,
// and settleDestinations keeps the notes whose message the sent request really holds.

import { ownPlaceAnchor, type TraceAnchor } from '../../explain/anchor.ts';
import type { ChatRole } from '../../formats/native.ts';
import type { LorePlacement, LorePlacementRefs, LoreRef, LoreSlotName } from '../../lore/place.ts';
import type { PromptMsg } from '../../providers/types.ts';
import { normDepth } from '../depth.ts';
import { messageText } from '../shape.ts';
import type { SlotRef } from './slots.ts';

export interface LoreDestination {
  /** The bucket's anchor in trace v0 terms (the author's note: with its depth and role). */
  at: TraceAnchor;
  /** The assembled message's src ('prefill' for the prefill, which is no message). */
  src: string;
  /** The bucket's entries in join order. */
  refs: LoreRef[];
  /** The bucket's entry texts joined with '\n': no wi_format, example headers or note text around them. */
  text: string;
}

/** The src of a destination that is the prefill (the request carries it outside its messages). */
export const PREFILL_DESTINATION = 'prefill';

/** One lore bucket: what place.ts groups and joins. */
export type LoreBucket =
  | { kind: 'slot'; name: LoreSlotName }
  | { kind: 'outlet'; name: string }
  | { kind: 'note'; side: 'top' | 'bottom'; depth: number; role: ChatRole }
  | { kind: 'depth'; depth: number; role: ChatRole }
  | { kind: 'own'; place: 'top' | 'bottom' | 'recap' };

/**
 * The trace anchor of a bucket (D-247): the slots and the author's note by name, an outlet as
 * `named`, a depth entry `at_depth` with its depth as depth.ts places it. top / bottom / recap are
 * RoleCall and Compendium places: prompt_top, prompt_bottom, and `other` labelled 'recap' (D-258).
 */
export function bucketAnchor(b: LoreBucket): TraceAnchor {
  switch (b.kind) {
    case 'slot': {
      const name = b.name;
      switch (name) {
        case 'before':
          return { anchor: 'before_character' };
        case 'after':
          return { anchor: 'after_character' };
        case 'examples_before':
          return { anchor: 'before_examples' };
        case 'examples_after':
          return { anchor: 'after_examples' };
        default: {
          const never: never = name;
          return never;
        }
      }
    }
    case 'outlet':
      return { anchor: 'named', outlet: b.name };
    case 'note':
      return { anchor: b.side === 'top' ? 'author_note_top' : 'author_note_bottom', depth: normDepth(b.depth), role: b.role };
    case 'depth':
      return { anchor: 'at_depth', depth: normDepth(b.depth), role: b.role };
    case 'own':
      return ownPlaceAnchor(b.place);
    default: {
      const never: never = b;
      return never;
    }
  }
}

const SLOT_NAMES: readonly string[] = ['before', 'after', 'examples_before', 'examples_after'] satisfies LoreSlotName[];

/** A bucket with something in it: its anchor, refs and joined text. */
export interface FilledBucket {
  at: TraceAnchor;
  refs: LoreRef[];
  text: string;
}

/** The bucket a preset slot ({{lore::x}} or {{outlet::x}}) takes, or null when it is no lore bucket or is empty. */
export function slotBucket(ref: SlotRef, place: LorePlacement, refs: LorePlacementRefs): FilledBucket | null {
  if (ref.kind === 'outlet') return outletBucket(ref.name, place, refs);
  if (ref.kind !== 'lore') return null;
  const name = ref.name.toLowerCase();
  if (!SLOT_NAMES.includes(name)) return null;
  const slot = name as LoreSlotName;
  return filled({ kind: 'slot', name: slot }, refs.slots[slot], place.slots[slot]);
}

/** An outlet's bucket (names as written, trimmed; own names only, like loreSlotValue), or null when empty. */
export function outletBucket(name: string, place: LorePlacement, refs: LorePlacementRefs): FilledBucket | null {
  if (!Object.hasOwn(place.outlets, name) || !Object.hasOwn(refs.outlets, name)) return null;
  return filled({ kind: 'outlet', name }, refs.outlets[name]!, place.outlets[name]!);
}

/** A bucket from its refs and texts (same length, same order), or null when it holds nothing. */
export function filled(b: LoreBucket, refs: readonly LoreRef[], texts: readonly string[]): FilledBucket | null {
  if (texts.length === 0) return null;
  return { at: bucketAnchor(b), refs: [...refs], text: texts.join('\n') };
}

/**
 * Where assemble put a bucket: the message object itself when assemble holds it (a preset block,
 * lore:top / bottom / recap), else the src of the message made later (a depth insert), and with
 * `needle` only a message whose text holds it (an outlet macro: evaluated is not printed). Several
 * candidates (the messages of one block): the first that holds the needle.
 */
export interface Landing {
  src: string;
  msg?: PromptMsg;
  needle?: string;
}

export interface PendingDestination extends FilledBucket {
  land: Landing[];
}

/**
 * The records of the request as sent: each pending destination at the first of its candidates the
 * request holds, dropped when it holds none. Ordered by message, then by the order assemble noted
 * them (template order within a block); the prefill comes after every message.
 */
export function settleDestinations(pending: readonly PendingDestination[], messages: readonly PromptMsg[], prefill: string | null): LoreDestination[] {
  const out: { at: number; seq: number; d: LoreDestination }[] = [];
  pending.forEach((p, seq) => {
    for (const land of p.land) {
      const at = landedAt(land, messages, prefill);
      if (at < 0) continue;
      out.push({ at, seq, d: { at: p.at, src: land.src, refs: p.refs, text: p.text } });
      return;
    }
  });
  return out.sort((a, b) => a.at - b.at || a.seq - b.seq).map((x) => x.d);
}

/** Index of the message a landing is (messages.length for the prefill), or -1 when it is not sent. */
function landedAt(land: Landing, messages: readonly PromptMsg[], prefill: string | null): number {
  const holds = (text: string): boolean => land.needle === undefined || text.includes(land.needle);
  if (land.src === PREFILL_DESTINATION && land.msg === undefined) return prefill !== null && holds(prefill) ? messages.length : -1;
  if (land.msg !== undefined) {
    const i = messages.indexOf(land.msg);
    return i >= 0 && holds(messageText(land.msg)) ? i : -1;
  }
  return messages.findIndex((m) => m.src === land.src && holds(messageText(m)));
}
