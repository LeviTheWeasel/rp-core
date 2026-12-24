// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// One explained turn → one trace 0.2 turn (D-247, D-249, D-250, D-258), and the turns → one
// document. The facts come from the request a turn builds (verdicts, the accepted entries with their
// texts, the unsent map, the destination log, the srcs of the messages sent); this file only arranges
// them: one decision per entry of every book the lore run read, books in source order, entries in
// book order (complete accounting, the entries the Compendium routed out included), one delivery per
// destination, and the turn's diagnostics. A turn that cannot be built is listed as unavailable
// (D-263). Both modes (recorded, replayed) and the golden check call it, so a trace says the same
// whichever way it was made. Nothing here decides anything about lore.

import { NOTES_BOOK_KEY } from '../agents/compendium/notes.ts';
import type { LoreBook, LoreEntry } from '../formats/native.ts';
import { CARD_BOOK_KEY, entryLabel, PERSONA_BOOK_KEY, type LoreSource, type LoreVerdict } from '../lore/engine.ts';
import { DEFAULT_SCAN_DEPTH } from '../lore/scan.ts';
import { PREFILL_DESTINATION, type LoreDestination } from '../prompt/assemble/destinations.ts';
import { scrubStrings } from './canonical.ts';
import { anchorOfPosition, mapVerdict, refOf } from './map.ts';
import {
  TRACE_FORMAT,
  TRACE_VERSION,
  type TraceBook,
  type TraceDecision,
  type TraceDelivery,
  type TraceDiagnostic,
  type TraceDocument,
  type TraceGeneration,
  type TraceProducer,
  type TraceRun,
  type TraceScope,
  type TraceTurn,
} from './types.ts';

/** An accepted entry and its expanded text (AssembleResult.loreFired), in acceptance order. */
export interface FiredText {
  book: string;
  id: string;
  text: string;
}

/** What the turn's stored trace says was sent (recorded mode, D-250): the drift check reads it. */
export interface StoredLore {
  /** The answer's own trace.lore.fired (unsent entries included). */
  fired: readonly { book: string; id: string }[];
  /** The answer's own trace.lore.unsent. */
  unsent?: Readonly<Record<string, string>>;
  /**
   * Which input changed since the answer was written, as the preview names it
   * (preview_inputs_changed), when it names one: appended to the diagnostic's message.
   */
  cause?: string;
  /**
   * The same causes as the spec names them (D-258): 'preset', 'book:<binding>', 'window', 'history',
   * 'model'. They go into the diagnostic's data.cause; a cause with no such name stays in `cause` only.
   */
  causes?: readonly string[];
}

export interface TraceTurnInput {
  /** Position on the active path of the answer explained (hidden messages included). */
  index: number;
  messageId?: string;
  /** The chat length the scan saw (visible messages through the message it answers). */
  chatLength: number;
  generation: TraceGeneration;
  greetingIndex?: number;
  /** The turn's u32 seed. */
  seed: number;
  /** Recorded mode: the decisions were recomputed (D-45). */
  recomputed?: boolean;
  /**
   * The books the lore run read, as it read them (Compendium entries routed out, shadowed books left
   * out), in source order: the order the verdicts come in.
   */
  sources: readonly LoreSource[];
  /**
   * Per binding the Compendium routed entries out of (D-142): the book as bound, before routing.
   * Its entries that the book read (`sources`) lacks, by id, are decided `routed` (a switched-off one
   * `disabled`), in their place in book order; the others take the verdicts as usual (D-258).
   */
  routedFrom?: Readonly<Record<string, LoreBook>>;
  /** One per entry of `sources`, in the same order (runLore with explain). */
  verdicts: readonly LoreVerdict[];
  /** The run's scan loops (D-246). */
  passes?: number;
  /** The accepted entries with their expanded texts. */
  fired: readonly FiredText[];
  /** trace.lore.unsent of the request built. */
  unsent?: Readonly<Record<string, string>>;
  /**
   * The request's fired empty-text entries whose slot or outlet nothing took (assemble's
   * `loreUnplacedEmpty`, rev6): they get the unbound stop like an unsent entry (Lore §5.1). Kept apart
   * from `unsent`, so the drift check and `lore_unsent` read the stored map unchanged.
   */
  unplacedEmpty?: Readonly<Record<string, string>>;
  /** The destination log of the request built (D-247). */
  destinations: readonly LoreDestination[];
  /** The srcs of the messages sent, in order (trace.blocks; shaping joins merged ones with '+'). */
  srcs: readonly string[];
  /** The lore budget the run had and what it used, in budget units. */
  budget: { limit: number; used: number };
  /** A text in budget units (the counter with the turn's correction): a delivery's units. */
  units(text: string): number;
  /** Recorded mode: the stored record, for the drift check (D-250). */
  stored?: StoredLore;
  /**
   * The turn's cost scale (the model's correction factor its units carry). buildTrace keeps it as
   * turn.cost_scale only when it differs from run.cost.scale.
   */
  costScale?: number;
  /** Put each delivered or fired-empty entry's text on its decision (--with-text). */
  withText: boolean;
  /** Diagnostics the caller already has for this turn (they come first). */
  diagnostics?: readonly TraceDiagnostic[];
}

/** One trace turn (spec §2) from what the request built for it. */
export function buildTraceTurn(input: TraceTurnInput): TraceTurn {
  const diagnostics: TraceDiagnostic[] = [...(input.diagnostics ?? [])];
  const texts = new Map<string, string>();
  for (const f of input.fired) texts.set(entryLabel(f.book, f.id), f.text);
  const unsent = input.unsent ?? {};
  const unplaced = input.unplacedEmpty ?? {};

  // Deliveries in the destination log's order (by message, then template order). A destination
  // with no refs cannot be one (the schema wants at least one entry); assemble never makes one.
  const deliveries: TraceDelivery[] = [];
  const deliveredIn = new Map<string, number[]>();
  for (const d of input.destinations) {
    if (d.refs.length === 0) continue;
    const index = deliveries.length;
    const entries = d.refs.map(refOf);
    const prefill = d.src === PREFILL_DESTINATION;
    const message = prefill ? undefined : messageIndex(d, input.srcs, entries, diagnostics);
    deliveries.push({
      index,
      at: { ...d.at },
      ...(prefill ? { in: 'prefill' as const } : {}),
      ...(message !== undefined ? { message } : {}),
      entries,
      units: input.units(d.text),
    });
    for (const r of d.refs) {
      const label = entryLabel(r.book, r.id);
      const list = deliveredIn.get(label);
      if (list === undefined) deliveredIn.set(label, [index]);
      else if (list.at(-1) !== index) list.push(index);
    }
  }

  // Complete accounting: the verdicts walk the books entry by entry; a verdict out of line would
  // put a decision on the wrong entry, so it is an error, never a guess. A book the Compendium
  // routed entries out of is walked as bound, its routed entries decided here (no verdict).
  const decisions: TraceDecision[] = [];
  let k = 0;
  for (const source of input.sources) {
    const whole = input.routedFrom?.[source.key];
    const read = whole === undefined ? null : new Set(source.book.entries.map((e) => e.id));
    for (const entry of whole?.entries ?? source.book.entries) {
      if (read !== null && !read.has(entry.id)) {
        decisions.push(routedDecision(source.key, entry));
        continue;
      }
      const v = input.verdicts[k++];
      if (v === undefined || v.book !== source.key || v.id !== entry.id) {
        throw new Error(`explain: the verdicts do not line up with book ${source.key} at entry ${entry.id}`);
      }
      const label = entryLabel(v.book, v.id);
      const text = v.fired ? texts.get(label) : undefined;
      const landed = deliveredIn.get(label);
      const pos = entry.position;
      const blankOutlet = typeof pos === 'object' && 'outlet' in pos && pos.outlet.trim() === '';
      const d = mapVerdict(v, {
        ...((unsent[label] ?? unplaced[label]) !== undefined ? { unsent: unsent[label] ?? unplaced[label] } : {}),
        ...(blankOutlet ? { blankOutlet: true } : {}),
        ...(text === '' ? { emptyText: true } : {}),
        ...(landed !== undefined ? { deliveries: landed } : {}),
        requested: anchorOfPosition(entry.position),
        primaryKeys: entry.keys,
      });
      if (input.withText && (d.result === 'delivered' || d.result === 'fired_empty')) d.text = text ?? '';
      decisions.push(d);
    }
  }
  if (k !== input.verdicts.length) throw new Error(`explain: ${input.verdicts.length - k} verdicts name no entry of the books read`);

  if (input.stored) {
    const drift = driftOf(input.stored, input.fired, unsent);
    if (drift) diagnostics.push(drift);
  }

  const limit = input.budget.limit;
  return {
    index: input.index,
    ...(input.messageId !== undefined ? { message_id: input.messageId } : {}),
    chat_length: input.chatLength,
    generation: input.generation,
    ...(input.greetingIndex !== undefined ? { greeting_index: input.greetingIndex } : {}),
    seed: String(input.seed >>> 0),
    ...(input.recomputed ? { recomputed: true } : {}),
    ...(input.passes !== undefined && input.passes >= 1 ? { passes: input.passes } : {}),
    ...(input.costScale !== undefined && Number.isFinite(input.costScale) && input.costScale > 0 ? { cost_scale: input.costScale } : {}),
    message_count: input.srcs.length,
    budget: {
      limit: Number.isFinite(limit) && limit >= 0 ? limit : null,
      used: input.budget.used,
      // ST stops at the first entry that does not fit: any budget-cut entry means the budget overflowed.
      overflowed: input.verdicts.some((v) => v.why === 'budget-cut'),
    },
    entries: decisions,
    deliveries,
    ...(diagnostics.length > 0 ? { diagnostics } : {}),
  };
}

/**
 * The decision of an entry the Compendium took out of the lore run (D-258): it reaches the prompt
 * another way (the Compendium block, or {{recap}} for a library arc), so it stops at eligibility
 * with `routed`; a switched-off one would not have been read either way, so it says `disabled`.
 */
function routedDecision(binding: string, entry: LoreEntry): TraceDecision {
  return {
    ref: { binding, entry: entry.id },
    ...(entry.title !== undefined ? { title: entry.title } : {}),
    result: 'stopped',
    stopped_at: 'eligibility',
    reason: entry.enabled === false ? 'disabled' : 'routed',
  };
}

// ---- turns that cannot be built (D-263) ----------------------------------------------------------

/** The codes an unavailable turn's diagnostic carries (D-263). */
export const UNAVAILABLE_CODES = {
  /** An answer extended with Continue: its own scan cannot be rebuilt. */
  continueSkipped: 'replay.continue_skipped',
  /** An imported answer with no stored trace. */
  notRecorded: 'turn.not_recorded',
  /** The request no longer fits the context window. */
  contextExceeded: 'turn.context_exceeded',
  /** Any other reason the request cannot be built (data.code says which). */
  unbuildable: 'turn.unbuildable',
} as const;
export type UnavailableCode = (typeof UNAVAILABLE_CODES)[keyof typeof UNAVAILABLE_CODES];

export interface UnavailableTurnInput {
  /** Position on the active path of the answer. */
  index: number;
  messageId?: string;
  /** The chat length the scan would have seen. */
  chatLength: number;
  generation: TraceGeneration;
  greetingIndex?: number;
  /** The turn's u32 seed, when one is known (the stored one, or the derived one in a replay). */
  seed?: number;
  /** Why the turn cannot be built: severity defaults to warning. */
  diagnostic: Omit<TraceDiagnostic, 'severity'> & { severity?: TraceDiagnostic['severity'] };
}

/**
 * A turn listed instead of left out (D-263, spec §3 Accounting): status unavailable, no entries, no
 * deliveries, no budget, and the diagnostic that says why.
 */
export function unavailableTurn(input: UnavailableTurnInput): TraceTurn {
  const { severity, ...rest } = input.diagnostic;
  return {
    index: input.index,
    ...(input.messageId !== undefined ? { message_id: input.messageId } : {}),
    chat_length: input.chatLength,
    generation: input.generation,
    ...(input.greetingIndex !== undefined ? { greeting_index: input.greetingIndex } : {}),
    ...(input.seed !== undefined ? { seed: String(input.seed >>> 0) } : {}),
    status: 'unavailable',
    entries: [],
    deliveries: [],
    diagnostics: [{ ...rest, severity: severity ?? 'warning' }],
  };
}

/**
 * The index of the message sent a destination landed in (D-247): its src among the srcs sent, each
 * split on '+' (shaping joins merged messages' srcs). Unknown when the src is not there exactly once
 * (then the place is ambiguous or gone): a warning. The prefill is no message; the caller marks it
 * `in: 'prefill'` and never asks.
 */
function messageIndex(d: LoreDestination, srcs: readonly string[], entries: TraceDelivery['entries'], diagnostics: TraceDiagnostic[]): number | undefined {
  const ref = entries[0];
  const at: number[] = [];
  srcs.forEach((src, i) => {
    if (src.split('+').includes(d.src)) at.push(i);
  });
  if (at.length === 1) return at[0];
  diagnostics.push({
    code: 'delivery.message_unknown',
    severity: 'warning',
    ...(ref ? { ref } : {}),
    message:
      at.length === 0
        ? `No message sent has the source ${d.src}, so the message this text landed in is not known.`
        : `${at.length} messages sent have the source ${d.src}, so the message this text landed in is not known.`,
  });
  return undefined;
}

/** trace.inputs_changed (D-250): the delivered set recomputed today differs from the stored one. */
function driftOf(stored: StoredLore, fired: readonly FiredText[], unsent: Readonly<Record<string, string>>): TraceDiagnostic | null {
  const delivered = (list: readonly { book: string; id: string }[], skip: Readonly<Record<string, string>>): Set<string> =>
    new Set(list.map((f) => entryLabel(f.book, f.id)).filter((l) => !Object.hasOwn(skip, l)));
  const was = delivered(stored.fired, stored.unsent ?? {});
  const now = delivered(fired, unsent);
  const added = [...now].filter((l) => !was.has(l));
  const missing = [...was].filter((l) => !now.has(l));
  if (added.length === 0 && missing.length === 0) return null;
  const parts = [
    ...(added.length > 0 ? [`delivered now but not then: ${added.join(', ')}`] : []),
    ...(missing.length > 0 ? [`delivered then but not now: ${missing.join(', ')}`] : []),
  ];
  const causes = [...new Set(stored.causes ?? [])];
  return {
    code: 'trace.inputs_changed',
    severity: 'warning',
    message: `The recomputed lore differs from what this answer sent (${parts.join('; ')}).${stored.cause ? ` ${stored.cause}` : ''}`,
    ...(causes.length > 0 ? { data: { cause: causes } } : {}),
  };
}

// ---- books and the document ---------------------------------------------------------------------

/** The scope of a book by its source key (D-249). */
export function scopeOf(key: string): TraceScope {
  switch (key) {
    case CARD_BOOK_KEY:
      return 'card';
    case PERSONA_BOOK_KEY:
      return 'persona';
    case NOTES_BOOK_KEY:
      return 'other';
    default:
      return 'session';
  }
}

/** A bound book the lore run did not read, because the book `by` (a binding read) stands in for it. */
export interface ShadowedBook {
  key: string;
  book: LoreBook;
  by: string;
}

/** What else run.books needs to know about a turn's books (D-258). */
export interface BookFacts {
  /** Per binding, the book as bound before the Compendium routed entries out (entries counts the whole book). */
  routedFrom?: Readonly<Record<string, LoreBook>>;
  /** Bound books another book was read in place of: listed with shadowed_by, no decisions. */
  shadowed?: readonly ShadowedBook[];
}

/** books[].settings (D-264): the book's scan depth and recursion as the engine resolves them, and stem matching when set. */
export function bookSettings(book: LoreBook): Record<string, unknown> {
  return {
    scan_depth: book.scanDepth ?? DEFAULT_SCAN_DEPTH,
    recursion: book.recursive ?? true,
    ...(book.match === 'stem' ? { match: 'stem' } : {}),
  };
}

/**
 * The books one turn's lore run read, as run.books lists them (D-249, D-258): binding = the source
 * key, revision = rp-core's 16-hex book hash (`hashes`, trace.loreHashes), entries = the entries of
 * the book as bound (disabled and routed ones included), settings = its scan settings. The notes
 * book changes from turn to turn, so it has neither revision nor entries. Shadowed books are listed
 * with shadowed_by and their entry count: the persona's first, the card's after the persona's, a
 * session book right before the book read in its place.
 */
export function traceBooks(sources: readonly LoreSource[], hashes: Readonly<Record<string, string>> = {}, facts: BookFacts = {}): TraceBook[] {
  const out: TraceBook[] = sources.map((s) => {
    const notes = s.key === NOTES_BOOK_KEY;
    const revision = notes ? undefined : hashes[s.key];
    const whole = facts.routedFrom?.[s.key] ?? s.book;
    return {
      binding: s.key,
      name: s.book.name,
      scope: scopeOf(s.key),
      ...(revision !== undefined ? { revision } : {}),
      ...(notes ? {} : { entries: whole.entries.length }),
      settings: bookSettings(s.book),
    };
  });
  for (const sh of facts.shadowed ?? []) {
    if (out.some((b) => b.binding === sh.key)) continue;
    const book: TraceBook = { binding: sh.key, name: sh.book.name, scope: scopeOf(sh.key), entries: sh.book.entries.length, shadowed_by: sh.by };
    out.splice(shadowedAt(out, sh), 0, book);
  }
  return out;
}

/** Where a shadowed book goes in run.books: where loreSources would have read it. */
function shadowedAt(books: readonly TraceBook[], sh: ShadowedBook): number {
  if (sh.key === PERSONA_BOOK_KEY) return 0;
  if (sh.key === CARD_BOOK_KEY) return books[0]?.binding === PERSONA_BOOK_KEY ? 1 : 0;
  const by = books.findIndex((b) => b.binding === sh.by);
  return by >= 0 ? by : books.length;
}

/**
 * accounting.book_shadowed (D-258), once per run in run.diagnostics: a bound book with no decisions,
 * because a book of the same name was read in its place.
 */
export function shadowedDiagnostics(shadowed: readonly { key: string; by: string }[]): TraceDiagnostic[] {
  return shadowed.map(({ key, by }) => ({
    code: 'accounting.book_shadowed',
    severity: 'info',
    message: `Book ${key} was not read: ${by} has the same name and is read in its place (a world is read once by name, as in SillyTavern), so ${key}'s entries have no decisions.`,
    data: { binding: key, shadowed_by: by },
  }));
}

/**
 * run.books over several turns: every binding once, at its first reading, in source order. Turns
 * of one run read the same books, except that the notes book comes and goes with the notes; a book
 * first seen in a later turn goes right after the last book before it in that turn. A binding that
 * is shadowed on one turn and read on another is listed as read (it has decisions), in its place.
 */
export function mergeBooks(perTurn: readonly (readonly TraceBook[])[]): TraceBook[] {
  const out: TraceBook[] = [];
  for (const books of perTurn) {
    let at = -1;
    for (const b of books) {
      const i = out.findIndex((x) => x.binding === b.binding);
      if (i >= 0) {
        if (out[i]!.shadowed_by !== undefined && b.shadowed_by === undefined) out[i] = b;
        at = i;
        continue;
      }
      out.splice(at + 1, 0, b);
      at += 1;
    }
  }
  return out;
}

/**
 * The whole document (spec §2). run.cost.scale is always set: the caller's, else the newest
 * available turn's cost_scale, else 1; a turn keeps cost_scale only when it differs from it.
 * run.includes_titles defaults to true. Every string has its lone surrogates replaced by U+FFFD
 * (D-260), so the canonical form never meets one from a book or a file.
 */
export function buildTrace(producer: TraceProducer, run: TraceRun, turns: readonly TraceTurn[]): TraceDocument {
  const newest = [...turns].reverse().find((t) => t.status !== 'unavailable' && t.cost_scale !== undefined)?.cost_scale;
  const scale = run.cost.scale ?? newest ?? 1;
  const doc: TraceDocument = {
    format: TRACE_FORMAT,
    version: TRACE_VERSION,
    producer,
    run: { ...run, cost: { ...run.cost, scale }, includes_titles: run.includes_titles ?? true },
    turns: turns.map((t) => {
      if (t.cost_scale === undefined || t.cost_scale !== scale) return t;
      const { cost_scale: _same, ...rest } = t;
      return rest;
    }),
  };
  return scrubStrings(doc);
}
