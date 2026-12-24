// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323).
//
// The lore part's size per turn in the shareable form of §3.7, for size.ts's `--lore-hmac` and `--lore-length`. A
// preset case produces no lore part, so it is measured on a replayed chat with rp-core's Trace 0.2 explain replay (src/explain/replay.ts
// `explainReplayed`, the same calls as `rp-core explain --card … --lore … --preset … --chat … --all --json`), in
// memory, and then rewritten as Trace 0.3 writes it with `includes_text: false`, `includes_titles: false` and
// `includes_keys: false`: matched keys (`matched_keys`), failing patterns (`regex_errors`), group names (`group.name`)
// and book names (`Book.name`) become redaction objects, as do the other texts the lore part carries
// (`policy_notes[].detail`, diagnostic `message`). Redaction objects are measured with HMAC-SHA256 digests under a
// random key made for the run and never printed (the size does not depend on the key), and with `method: "length"`.
//
// Prints aggregate numbers only (per-turn means, medians, extremes, totals and counts): never an id, a key, a name or
// any other content of the chat, the card, the book or the preset. Nothing is written to disk.
//
//   bun tools/trace03/lore-size.ts --card <card> --lore <book> [--lore <book> …] [--preset <st-preset>] --chat <chat.jsonl>
//                                  [--persona <persona>] [--window <tokens>]

import { createHmac, randomBytes } from 'node:crypto';
import { canonicalJson, wellFormed } from '../../src/explain/canonical.ts';
import { withoutTitles } from '../../src/explain/output.ts';
import { explainReplayed, readReplayInputs } from '../../src/explain/replay.ts';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bytes = (v: unknown): number => (v === undefined ? 0 : Buffer.byteLength(canonicalJson(v), 'utf8'));

type Method = 'hmac-sha256' | 'length';

/** A §3.7 redaction object for a text (UTF-16 length; digest under `key` with HMAC). */
export function redactionOf(text: string, method: Method, key: Buffer): Record<string, unknown> {
  const t = wellFormed(text); // §3.7: lone surrogates become U+FFFD before the length and the digest
  const r: Record<string, unknown> = { length: t.length };
  if (method === 'hmac-sha256') r.digest = `hmac-sha256:${createHmac('sha256', key).update(t, 'utf8').digest('hex')}`;
  return { $redacted: r };
}

/** The lore members of a 0.2 turn (the 0.3 lore part): `passes`, `budget`, `entries`, `deliveries`, `diagnostics`. */
export const LORE_MEMBERS = ['passes', 'budget', 'entries', 'deliveries', 'diagnostics'] as const;

export type BookStrings = { matched_keys: number; regex_errors: number; group_names: number; details: number; messages: number };

/**
 * Rewrites a 0.2 turn (already without text and titles) as the 0.3 shareable form with `includes_keys: false`, in
 * place, and counts the strings it redacted.
 */
export function shareTurn(turn: Record<string, unknown>, method: Method, key: Buffer, count: BookStrings): void {
  const red = (s: unknown): unknown => (typeof s === 'string' ? redactionOf(s, method, key) : s);
  for (const d of (turn.entries ?? []) as Array<Record<string, unknown>>) {
    if (Array.isArray(d.matched_keys)) {
      count.matched_keys += d.matched_keys.length;
      d.matched_keys = d.matched_keys.map(red);
    }
    if (Array.isArray(d.regex_errors)) {
      count.regex_errors += d.regex_errors.length;
      d.regex_errors = d.regex_errors.map(red);
    }
    if (isObj(d.group) && typeof d.group.name === 'string') {
      count.group_names++;
      d.group.name = red(d.group.name);
    }
    for (const n of (d.policy_notes ?? []) as Array<Record<string, unknown>>) {
      if (typeof n.detail === 'string') {
        count.details++;
        n.detail = red(n.detail);
      }
    }
  }
  for (const g of (turn.diagnostics ?? []) as Array<Record<string, unknown>>) {
    if (typeof g.message === 'string') {
      count.messages++;
      g.message = red(g.message);
    }
  }
}

const stats = (xs: number[]): { mean: number; median: number; min: number; max: number; sum: number } => {
  const s = [...xs].sort((a, b) => a - b);
  const sum = s.reduce((a, b) => a + b, 0);
  return { mean: Math.round(sum / Math.max(1, s.length)), median: s[Math.floor(s.length / 2)] ?? 0, min: s[0] ?? 0, max: s[s.length - 1] ?? 0, sum };
};

function args(name: string): string[] {
  const out: string[] = [];
  process.argv.forEach((a, i) => {
    if (a === name && process.argv[i + 1] !== undefined) out.push(process.argv[i + 1]!);
  });
  return out;
}

async function main(): Promise<void> {
  const one = (n: string): string | undefined => args(n)[0];
  const card = one('--card');
  const chat = one('--chat');
  if (card === undefined || chat === undefined) throw new Error('give --card and --chat (and --lore, --preset)');
  const preset = one('--preset');
  const persona = one('--persona');
  const window = one('--window');
  const inputs = readReplayInputs({
    home: '/nonexistent-rp-core-home',
    card,
    lore: args('--lore'),
    ...(preset !== undefined ? { preset } : {}),
    ...(persona !== undefined ? { persona } : {}),
    chat,
    env: { HOME: process.env.HOME },
  });
  const r = explainReplayed(inputs, { all: true, withText: false, ...(window !== undefined ? { window: Number(window) } : {}) });
  if (!r.ok) throw new Error('the replay refused the inputs');
  const doc = withoutTitles(r.trace) as unknown as Record<string, unknown>;
  const turns = doc.turns as Array<Record<string, unknown>>;
  const docBytes = bytes(doc);
  const runPart = docBytes - bytes(turns);
  const key = randomBytes(32);

  const turn02 = turns.map((t) => bytes(t));
  const lore02 = turns.map((t) => LORE_MEMBERS.reduce((s, m) => s + bytes(t[m]), 0));
  const forms: Record<string, unknown> = {};
  for (const method of ['hmac-sha256', 'length'] as const) {
    const count: BookStrings = { matched_keys: 0, regex_errors: 0, group_names: 0, details: 0, messages: 0 };
    const copies = turns.map((t) => JSON.parse(JSON.stringify(t)) as Record<string, unknown>);
    for (const t of copies) shareTurn(t, method, key, count);
    const run = JSON.parse(JSON.stringify(doc.run)) as Record<string, unknown>;
    for (const b of (run.books ?? []) as Array<Record<string, unknown>>) if (typeof b.name === 'string') b.name = redactionOf(b.name, method, key);
    forms[method] = {
      turn: stats(copies.map((t) => bytes(t))),
      lore_members: stats(copies.map((t) => LORE_MEMBERS.reduce((s, m) => s + bytes(t[m]), 0))),
      entries: stats(copies.map((t) => bytes(t.entries))),
      deliveries: stats(copies.map((t) => bytes(t.deliveries))),
      books: bytes(run.books),
      redacted_per_turn: Object.fromEntries(Object.entries(count).map(([k, v]) => [k, Math.round((v / Math.max(1, turns.length)) * 10) / 10])),
    };
  }
  const out = {
    turns: turns.length,
    unavailable: turns.filter((t) => t.status === 'unavailable').length,
    books: ((doc.run as Record<string, unknown>).books as unknown[]).length,
    decisions_per_turn: stats(turns.map((t) => ((t.entries ?? []) as unknown[]).length)),
    deliveries_per_turn: stats(turns.map((t) => ((t.deliveries ?? []) as unknown[]).length)),
    trace02_no_text_no_titles: { doc: docBytes, run_part: runPart, turn: stats(turn02), lore_members: stats(lore02), per_turn_as_round_one: Math.round((docBytes - runPart) / Math.max(1, turns.length)) },
    trace03_shareable_includes_keys_false: forms,
  };
  process.stdout.write(`${JSON.stringify(out, null, 1)}\n`);
}

if (import.meta.main) await main();
