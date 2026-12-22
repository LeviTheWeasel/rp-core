// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// What `rp-core explain` and the --stdio method lore/explain do to a finished trace before handing it
// out (D-252, D-256, D-258): narrow it to one entry (--entry / `entry`, run.filter), leave the titles
// out (--no-titles / `titles: false`, run.includes_titles), and scrub the secrets this process knows
// from every string in it. Both outputs go through the same functions, so the CLI's --json and the
// method's result are the same document. Nothing here decides anything about lore.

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
 * diagnostics about it or about the whole turn. Deliveries, run.books and run.diagnostics stay
 * whole, so `placement.delivery` still indexes them, and deliveries carry refs and units, never
 * text. run.filter declares the narrowing (spec §3: accounting covers the listed refs only).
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
    run: { ...doc.run, filter: { refs: [{ binding: ref.binding, entry: ref.entry }] } },
  };
}

/**
 * The document without entry titles (D-265 --no-titles): run.includes_titles false and no decision
 * carries a title. A copy; `doc` is not modified. Matched keys, group names and outlet names stay in
 * the document (the spec's includes_titles covers titles only); a human view hides them itself.
 */
export function withoutTitles(doc: TraceDocument): TraceDocument {
  return {
    ...doc,
    run: { ...doc.run, includes_titles: false },
    turns: doc.turns.map((t) => ({
      ...t,
      entries: t.entries.map((d) => {
        if (d.title === undefined) return d;
        const { title: _title, ...rest } = d;
        return rest;
      }),
    })),
  };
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
