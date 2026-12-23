// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Who made a trace and under which semantics (D-252, D-253). rp-core follows SillyTavern's world info
// as SillyBunny 3021edcae implements it (PROVENANCE), with documented deviations. Their ids are public
// and stable: docs/LORE-DEVIATIONS.md mirrors both lists below, and an id that stops being true moves
// to RETIRED_LORE_DEVIATIONS instead of disappearing, so it is never reused for something else.
// rp-core does not implement the `portable` policy, so it never claims it.

import { packageVersion } from '../version.ts';
import type { TracePolicy, TraceProducer } from './types.ts';

export const PRODUCER_NAME = 'rp-core';

/**
 * The native engine and revision the lore engine follows, named as the MORS editors name the snapshots of that build
 * (MORS ca59428: `native:sillybunny@3021edcae`; `native:sillytavern@<version>` is kept for upstream SillyTavern).
 */
export const TRACE_POLICY: TracePolicy = 'native:sillybunny@3021edcae';

export interface LoreDeviation {
  /** Stable public id (schema pattern: dot-separated [a-z0-9_] words). */
  id: string;
  /** One line: what rp-core does and what the native engine does. */
  summary: string;
}

/** Deviations from SillyBunny 3021edcae that are true in the code today, in docs/LORE-DEVIATIONS.md order. */
export const LORE_DEVIATIONS: readonly LoreDeviation[] = [
  {
    id: 'recursion.max_steps_3',
    summary:
      'Recursion stops after 3 loops (SillyBunny\'s default max_recursion_steps 0 is unlimited); an entry the next loop would wake reports recursion_limit.',
  },
  {
    id: 'keys.unicode_boundary',
    summary:
      'Whole-word keys use a Unicode word boundary (letters, numbers, marks, underscore), checked code point by code point; ST\'s ASCII \\W boundary fires a Cyrillic key inside a longer word.',
  },
  {
    id: 'keys.spaceless_scripts',
    summary:
      'Letters of spaceless scripts (Han, Hiragana, Katakana, Thai) do not count as word glue, so a key next to them still matches as a whole word.',
  },
  {
    id: 'keys.regex_re2js',
    summary: "'/re/' keys run on re2js (linear time, no lookaround or backreferences); keys that need them work in ST but not here.",
  },
  {
    id: 'keys.regex_fallback_literal',
    summary:
      "A '/re/' key re2js refuses is matched as its pattern text without the slashes, under the entry's case and whole-word options; ST matches a JS-invalid key as the whole literal '/…/'.",
  },
  {
    id: 'keys.nfc',
    summary: 'Keys and scan text are NFC-normalised before matching, so a decomposed letter matches its composed form.',
  },
  {
    id: 'keys.regex_unescape_all',
    summary: "Every escaped '\\/' in a '/re/' key becomes '/'; ST's own replace unescaped only the first.",
  },
  {
    id: 'activation.sticky_before_constant',
    summary: 'Inside its sticky window a constant entry fires as sticky, not constant (windows are derived from fires); visible in via.',
  },
  {
    id: 'rng.seeded_streams',
    summary:
      'Probability and group draws come from seeded sub-streams (per turn seed) instead of Math.random: same distribution, reproducible.',
  },
  {
    id: 'budget.counter_correction',
    summary: "The budget counts o200k tokens scaled by the model's learned correction factor, not the model's own tokenizer.",
  },
  {
    id: 'budget.estimated_far_from_limit',
    summary:
      "Far from the budget, the sum of per-entry counts (plus 3 tokens of slack each) stands for the joined text's count; near it the joined text is counted exactly.",
  },
  {
    id: 'groups.no_override_or_scoring',
    summary: "ST's inclusion group override (priority) and group scoring are not honoured; members are drawn by weight only.",
  },
  {
    id: 'timers.path_derived',
    summary:
      "Sticky, cooldown and delay are derived from the fires on the active path, so a swipe, rewind or fork sees its own path's timers; ST keeps timed effects in chat metadata.",
  },
  {
    id: 'timers.rehide_shift',
    summary: "A message hidden after a fire shifts that fire's position (positions use today's hidden state); ST's stored effect start does not move.",
  },
  {
    id: 'placement.depth_unmerged',
    summary: 'At-depth entries with the same depth and role stay separate messages, one per entry; ST merges them into one message.',
  },
  {
    id: 'placement.examples_one_message',
    summary: "The examples slot is one system message of 'Name: text' lines; ST sends an [Example Chat] marker and one named message per line.",
  },
  {
    id: 'placement.examples_plain_text_kept',
    summary: "Example-positioned lore without 'Name:' lines is sent; ST keeps only the empty marker and drops the text.",
  },
  {
    id: 'eligibility.unhonoured_fields',
    summary:
      'Character filters, generation-type triggers, delay until recursion, vectorized activation, extra match sources and automation ids are not honoured (warned at import, kept in extras).',
  },
  {
    id: 'sources.notes_book',
    summary:
      "rp-core only: the Compendium notes book ('@notes', stem matching, scan depth 4, no recursion) is gathered as its own group after the card's book.",
  },
  {
    id: 'sources.compendium_routed',
    summary:
      "rp-core only: Compendium-typed entries of library books leave the lore run (they reach the prompt through the Compendium block, decided eligibility routed), and the block's minimum share shrinks the lore budget.",
  },
];

/** Former deviations, fixed in rp-core: never listed in a trace, kept so their ids are never reused. */
export const RETIRED_LORE_DEVIATIONS: readonly LoreDeviation[] = [
  {
    id: 'placement.tie_order',
    summary: 'Fixed: entries with equal order are placed in reverse acceptance order, as in ST (examples before the chat: acceptance order).',
  },
  {
    id: 'budget.ignore_budget_text',
    summary: 'Fixed: the text of an ignore-budget entry counts against the entries after it, as in ST.',
  },
  {
    id: 'timers.cooldown_start',
    summary: 'Fixed: the cooldown after a sticky window starts at the first scan at or after the window end, as in ST.',
  },
  {
    id: 'timers.hidden_messages',
    summary: 'Fixed: timers count visible messages only, as in ST (the remaining difference is timers.rehide_shift).',
  },
  {
    id: 'timers.continue_offset',
    summary: 'Fixed: the fires of a continue sit one message later, as in ST.',
  },
];

/**
 * The policy-optional values rp-core emits (D-258, Trace §1), in §1's order: `delay` (an entry still in its delay),
 * the `routed` reason (Compendium entries), `regex_error` (a broken '/re/' key that left the entry unmatched),
 * `budget_overflowed` (the cut that stops the budget pass) and the `regex` via (a match by '/re/' keys only). Trace 0.2
 * revision 3 made `delay`, `regex_error` and `budget_overflowed` policy-optional, so they are claimed here
 * (test/explain/acceptance-mapping.test.ts checks that every policy-optional value the real runs produce is claimed
 * and that nothing is claimed that they do not produce). Values every policy must know are not listed.
 */
export const TRACE_CAPABILITIES: readonly string[] = ['reason.delay', 'reason.routed', 'reason.regex_error', 'reason.budget_overflowed', 'via.regex'];

/** The trace producer (D-252, D-258): no policy_notes. */
export function traceProducer(): TraceProducer {
  return {
    name: PRODUCER_NAME,
    version: packageVersion(),
    policy: TRACE_POLICY,
    deviations: LORE_DEVIATIONS.map((d) => d.id),
    capabilities: [...TRACE_CAPABILITIES],
  };
}
