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
// Token counts are the host's. The counter is pluggable: conformance cases use `codepoints/4` rounded up per
// message (countCodepointsQuarter), summed over the messages' contents; roles and message framing count nothing
// (rp-core reading: framing is the adapter's).

import type { Budget } from './types.ts';

/** Tokens of one message's content. */
export type TokenCounter = (text: string) => number;

/** The deterministic counter of conformance cases: Unicode code points divided by 4, rounded up. */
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

/** The policy for a preset's `budget` (defaults: keep 2 history messages, trim history then examples). */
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
  for (const kind of policy.trimOrder) {
    while (tokens > policy.limit) {
      if (kind === 'history') {
        if (historyCount - historyDropped <= policy.keepMinMessages) break;
        removed.push({ kind: 'history', index: historyDropped });
        historyDropped++;
      } else {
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
      messages = render(state());
      tokens = countTokens(messages, policy.count);
    }
  }
  return { messages, state: state(), removed, tokens, overflow: tokens > policy.limit };
}
