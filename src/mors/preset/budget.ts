// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Budget trimming of an assembled MORS message list (MORS Preset 0.1 §8.3, §8.1 step 7, MORS 7d8c3aa; lead's note
// D-273). The `trimmed` block reasons (N-8.3-2) are set by assemble.ts from the removals listed here.
// When the list is longer than the host's limit, the oldest history messages go one by one (never below
// `keep_min_messages`, default 2), then example dialogues whole, last first, in the preset's `trim_order` (default
// history, then examples). After every removal the list is laid out again by the caller, so depth insertions keep
// their depth counted from the end of the history that is left. If the list is still too long, `overflow` is set
// (the assembler reports `budget.overflow`). Every removal is listed.
//
// §8.3 has never had conformance cases and is silent on several points (Preset 0.1 rev 6, MORS 08fc454); rp-core's
// readings, each with a unit test (test/mors-preset/preset-rev6.test.ts, assemble.test.ts §8.3), reported to the
// editors in the rev 6 notes:
// - R6-2 (counter): a message costs ⌈n ÷ 4⌉, n its content's Unicode code points as written (not normalised), and
//   the list costs the sum over its messages; roles and message framing cost nothing (countCodepointsQuarter,
//   countTokens). FORMAT defines `codepoints/4` only for Lore cases; this copies that rule ("Tokens are counted per
//   message content").
// - R6-3 (the limit): the host's limit only, in a case its `budget.limit_tokens`; the preset's `reply_tokens` and
//   `context_tokens` and the case's `model.context` are neither subtracted nor applied; no limit, no trimming
//   (assemble.ts step 7; budgetPolicy reads only `keep_min_messages` and `trim_order`).
// - R6-4 (stop): "exceeds" is strictly greater, and trimming stops as soon as the list fits (checked after every
//   removal of either kind).
// - R6-5 (`trim_order`): a kind left out is never trimmed; `[]` trims nothing (then `budget.overflow`).
// - R6-6 (`keep_min_messages`): counts the running history block's chat messages only, the generation target excluded
//   (§8.2); depth insertions standing in the history are not history messages; a greeting is an ordinary history
//   message (assemble.ts passes `historyCount`).
// - Example units (text since Preset rev 7, P6-13; R6-7 is moot): "A unit is one dialogue of the examples block (a
//   preset has at most one, 5)", so unit k is dialogue k of `card.examples` and "last first" takes the highest unit
//   first. A wrapper, an overridden examples block and a `keep_empty` "" message are one message with no units and are
//   never trimmed (assemble.ts `exampleUnitCount`). The trace lists the history removals as one range (assemble.ts
//   removalItems; FORMAT at MORS c7b9747).
// - R6-8 (laying out again): the caller lays the whole list out from scratch for each trim state; insertions are never
//   removed; at the top of a shortened history ties sort as at any layout: slot, depth (deepest first), `order`, kind
//   (preset block, card depth prompt, lore), document order (assemble.ts render).
// - R6-9 (continue): the partial text is counted, never removed, and costs its stored text as is (no prompt transform,
//   no name prefix) (assemble.ts `partial`).
// - R6-10 (overflow): `budget.overflow` is a warning with no id and no path, informative `data {tokens, limit}`; the
//   emitted list is the trimmed one, with every allowed removal made and listed.
//
// Token counts are the host's. The counter is pluggable (BudgetPolicy.count); conformance cases use
// countCodepointsQuarter.

import type { Budget } from './types.ts';

/** Tokens of one message's content. */
export type TokenCounter = (text: string) => number;

/** The deterministic counter of conformance cases: Unicode code points divided by 4, rounded up (reading R6-2). */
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
 * host's (reading R6-3): `reply_tokens` and `context_tokens` are hints and are not read.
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
  /** Still longer than the limit after every allowed removal. */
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
  // R6-5: only the kinds `trim_order` lists, in its order, each exhausted before the next. R6-4: "exceeds" is `>`, and
  // the loop stops as soon as the list fits.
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
      // R6-8: laid out again from scratch after each removal.
      messages = render(state());
      tokens = countTokens(messages, policy.count);
    }
  }
  return { messages, state: state(), removed, tokens, overflow: tokens > policy.limit };
}
