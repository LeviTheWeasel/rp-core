// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Budget trimming of an assembled MORS message list (MORS Preset 0.1 §8.3, §8.1 step 7, revision 8, MORS c7b9747;
// lead's note D-273). The `trimmed` block reasons (N-8.3-2) are set by assemble.ts from the removals listed here.
// When the list is longer than the host's limit, the oldest history messages go one by one (never below
// `keep_min_messages`, default 2), then example dialogues whole, last first, in the preset's `trim_order` (default
// history, then examples). After every removal the list is laid out again by the caller, so depth insertions keep
// their depth counted from the end of the history that is left. If the list is still too long, `overflow` is set
// (the assembler reports `budget.overflow`). Every removal is listed.
//
// §8.3 is rewritten in Preset rev 7 (MORS c7b9747 carries rev 8, which leaves it as is) and now decides what rp-core's
// rev 6 readings said; their unit tests stay (test/mors-preset/preset-rev6.test.ts, assemble.test.ts §8.3) and are
// labelled by the text, with the rev 7 rows in test/mors-preset/preset-rev7.test.ts:
// - R6-2 (counter), now text: "Tokens are counted per message content … The list's size is the sum of its messages'
//   counts; roles and framing count nothing"; FORMAT fixes the case counter, a message costs ⌈n ÷ 4⌉ with n its
//   content's Unicode code points as written (countCodepointsQuarter, countTokens).
// - R6-3 (the limit), now text (P6-9): "the engine applies only the limit the host gives it, and without one it
//   removes nothing"; `reply_tokens`, `context_tokens` and a case's `model.context` are not applied (budgetPolicy
//   reads only `keep_min_messages` and `trim_order`).
// - R6-4 (stop), now text: "(a list exactly at the limit fits)", "removes units one at a time until it no longer
//   does".
// - R6-5 (`trim_order`), now text: "A kind that `trim_order` does not list is never removed, so `[]` removes nothing."
// - R6-6 (`keep_min_messages`), now text: history messages are "the chat messages the history block lays out (6.2)", a
//   greeting, a system message and an emptied message included; "Depth insertions are not history messages, and the
//   target … is not in the history" (assemble.ts passes `historyCount`, 0 when the history block does not run).
// - Example units, text since Preset rev 7 (P6-13; R6-7 moot): "A unit is one dialogue of the examples block (a
//   preset has at most one, 5)", so unit k is dialogue k of `card.examples` and "last first" takes the highest unit
//   first. A wrapper, an overridden examples block and a `keep_empty` "" message are one message with no units and are
//   never trimmed (assemble.ts `exampleUnitCount`). "A unit that costs nothing is still removed and listed." The trace
//   lists the history removals as one range (assemble.ts removalItems; FORMAT at MORS c7b9747).
// - R6-8 (laying out again), now text: "After each removal the list is laid out again from the start (8.1 step 6) …
//   nothing is evaluated again", and §5.4 orders the insertions at the top of the history deepest first, then by
//   `order` (assemble.ts render).
// - R6-9 (continue), superseded by §8.2 (P6-20): the partial costs its text "as the history would render it", prompt
//   transforms at distance 0 and the `names` prefix (assemble.ts `partial`, readings R7-6 and R7-7 there); it is still
//   counted and never removed.
// - R6-10 (overflow), now text: "the engine emits the trimmed list and reports `budget.overflow`", a warning with no id
//   and no path (§14). Its `data {tokens, limit}` is informative (§14 lists no normative member for it).
// - Reading R7-8 (A1): §8.3 says the engine reports `budget.overflow` "If the list still exceeds the limit when no unit
//   is left to remove". rp-core overflows when no unit it MAY remove is left: a kind `trim_order` does not list is never
//   removed, so its units do not keep the overflow away (with `["history"]` and dialogues left, or `[]`). The sentences
//   before it say so ("each until it has no unit left", "never removed"); the notes ask for the one-word fix ("no unit
//   it may remove").
//
// Token counts are the host's. The counter is pluggable (BudgetPolicy.count); conformance cases use
// countCodepointsQuarter.

import type { Budget } from './types.ts';

/** Tokens of one message's content. */
export type TokenCounter = (text: string) => number;

/** The deterministic counter of conformance cases: Unicode code points divided by 4, rounded up (FORMAT; §8.3 rev 7). */
export const countCodepointsQuarter: TokenCounter = (text) => {
  let n = 0;
  for (const _ of text) n++;
  return Math.ceil(n / 4);
};

export type TrimKind = 'history' | 'examples';

export type BudgetPolicy = {
  /** The host's limit for the whole list, in tokens. */
  limit: number;
  keepMinMessages: number;
  trimOrder: TrimKind[];
  count: TokenCounter;
};

/**
 * The policy for a preset's `budget` (defaults: keep 2 history messages, trim history then examples). `limit` is the
 * host's (§8.3 rev 7, P6-9; was reading R6-3): `reply_tokens` and `context_tokens` are hints and are not read.
 */
export function budgetPolicy(budget: Budget | undefined, limit: number, count: TokenCounter = countCodepointsQuarter): BudgetPolicy {
  return {
    limit,
    keepMinMessages: budget?.history?.keep_min_messages ?? 2,
    trimOrder: budget?.trim_order ? [...budget.trim_order] : ['history', 'examples'],
    count,
  };
}

/** What has been removed so far: the oldest `historyDropped` history messages and these example units. */
export type TrimState = { historyDropped: number; examplesDropped: ReadonlySet<number> };

export type TrimRemoval = { kind: 'history'; index: number } | { kind: 'examples'; unit: number };

export type TrimResult<M> = {
  messages: M[];
  state: TrimState;
  removed: TrimRemoval[];
  /** Tokens of the final list. */
  tokens: number;
  /** Still longer than the limit after every allowed removal (reading R7-8: units of a kind not in `trim_order` don't count). */
  overflow: boolean;
};

/** Total tokens of a list. */
export function countTokens(messages: ReadonlyArray<{ content: string }>, count: TokenCounter): number {
  let n = 0;
  for (const m of messages) n += count(m.content);
  return n;
}

/**
 * Trims to the policy's limit. `historyCount` history messages (oldest first) and `exampleUnits` example
 * dialogues (in list order) can be removed; `render` lays the list out for a trim state.
 */
export function trimToBudget<M extends { content: string }>(opts: {
  policy: BudgetPolicy;
  historyCount: number;
  exampleUnits: number;
  render: (state: TrimState) => M[];
}): TrimResult<M> {
  const { policy, historyCount, exampleUnits, render } = opts;
  let historyDropped = 0;
  const examplesDropped = new Set<number>();
  const removed: TrimRemoval[] = [];
  const state = (): TrimState => ({ historyDropped, examplesDropped: new Set(examplesDropped) });
  let messages = render(state());
  let tokens = countTokens(messages, policy.count);
  // §8.3 rev 7 (were R6-5, R6-4): only the kinds `trim_order` lists, in its order, "each until it has no unit left or
  // the list fits"; "a list exactly at the limit fits", so `>`.
  for (const kind of policy.trimOrder) {
    while (tokens > policy.limit) {
      if (kind === 'history') {
        if (historyCount - historyDropped <= policy.keepMinMessages) break;
        removed.push({ kind: 'history', index: historyDropped });
        historyDropped++;
      } else {
        // §8.3: "last first" is the highest-numbered dialogue still in the list.
        let unit = -1;
        for (let u = exampleUnits - 1; u >= 0; u--) {
          if (!examplesDropped.has(u)) {
            unit = u;
            break;
          }
        }
        if (unit < 0) break;
        examplesDropped.add(unit);
        removed.push({ kind: 'examples', unit });
      }
      // §8.3 rev 7 (was R6-8): "After each removal the list is laid out again from the start (8.1 step 6)".
      messages = render(state());
      tokens = countTokens(messages, policy.count);
    }
  }
  // Reading R7-8: over the limit with every unit it may remove gone is `overflow`, units of unlisted kinds left or not.
  return { messages, state: state(), removed, tokens, overflow: tokens > policy.limit };
}
