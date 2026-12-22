// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// What `rp-core explain` and the --stdio method lore/explain do to a finished trace before handing it
// out (D-252, D-256): narrow it to one entry (--entry / `entry`), and scrub the secrets this process
// knows from every string in it. Both outputs go through the same two functions, so the CLI's
// --json and the method's result are the same document. Nothing here decides anything about lore.

import type { TraceDocument, TraceRef } from './types.ts';

/**
 * `book:id` → a ref, split at the first ':' (a binding never holds one: library ids are slugs and
 * the reserved keys are '@card', '@persona', '@notes'; an entry id may). Null when either side is empty.
 */
export function parseEntryRef(text: string): TraceRef | null {
  const at = text.indexOf(':');
  if (at <= 0 || at === text.length - 1) return null;
  return { binding: text.slice(0, at), entry: text.slice(at + 1) };
}

/** `binding:entry`, as rp-core labels an entry everywhere else (entryLabel). */
export const refLabel = (r: TraceRef): string => `${r.binding}:${r.entry}`;

/** Whether any turn of `doc` has a decision for `ref`. */
export function hasEntry(doc: TraceDocument, ref: TraceRef): boolean {
  return doc.turns.some((t) => t.entries.some((d) => d.ref.binding === ref.binding && d.ref.entry === ref.entry));
}

/**
 * The document narrowed to one entry: each turn keeps that entry's decision only, and the
 * diagnostics about it or about the whole turn. Deliveries stay whole, so `placement.delivery`
 * still indexes them, and they carry refs and units, never text. The narrowing breaks the spec's
 * complete accounting on purpose, so the document says so in `extensions` (feedback: the spec has
 * no way to declare a filtered trace).
 */
export function selectEntry(doc: TraceDocument, ref: TraceRef): TraceDocument {
  const same = (r: TraceRef | undefined): boolean => r === undefined || (r.binding === ref.binding && r.entry === ref.entry);
  return {
    ...doc,
    turns: doc.turns.map((t) => {
      const diagnostics = t.diagnostics?.filter((d) => same(d.ref));
      const { diagnostics: _all, ...rest } = t;
      return {
        ...rest,
        entries: t.entries.filter((d) => same(d.ref)),
        ...(diagnostics !== undefined && diagnostics.length > 0 ? { diagnostics } : {}),
      };
    }),
    extensions: withRpCore(doc, { entry: { binding: ref.binding, entry: ref.entry } }),
  };
}

/** doc.extensions with fields added to its own 'rp-core' object (other producers' keys kept). */
function withRpCore(doc: TraceDocument, add: Record<string, unknown>): Record<string, unknown> {
  const own = doc.extensions?.['rp-core'];
  return { ...doc.extensions, 'rp-core': { ...(own !== null && typeof own === 'object' ? own : {}), ...add } };
}

/**
 * The document with the answers it leaves out (skipped by `all`: no stored trace, continued, a
 * request that cannot be built) named in `extensions['rp-core'].skipped`, for a reader with no
 * stderr (lore/explain): the schema has no turn-level failure (feedback), so a client would
 * otherwise not know a turn is missing. Unchanged when nothing was skipped.
 */
export function withSkipped(doc: TraceDocument, skipped: readonly { index: number; messageId: string; reason: string }[]): TraceDocument {
  if (skipped.length === 0) return doc;
  return { ...doc, extensions: withRpCore(doc, { skipped: skipped.map((x) => ({ index: x.index, message_id: x.messageId, reason: x.reason })) }) };
}

/**
 * Every string value of `doc` (object keys left as they are: they are the schema's names and the
 * producer's settings) passed through `redact`, as preview's output and the protocol's events are
 * (§13). A copy; `doc` is not modified.
 */
export function redactTrace(doc: TraceDocument, redact: (text: string) => string): TraceDocument {
  return redactValue(doc, redact) as TraceDocument;
}

function redactValue(value: unknown, redact: (text: string) => string): unknown {
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.map((v) => redactValue(v, redact));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactValue(v, redact);
    return out;
  }
  return value;
}
