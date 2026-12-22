// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// One explained turn → one trace v0 turn (D-247, D-249, D-250), and the turns → one document. The
// facts come from the request a turn builds (verdicts, the accepted entries with their texts, the
// unsent map, the destination log, the srcs of the messages sent); this file only arranges them:
// one decision per entry of every book the lore run read, books in source order, entries in book
// order (complete accounting), one delivery per destination, and the turn's diagnostics. Both modes
// (recorded, replayed) and the golden check call it, so a trace says the same whichever way it was
// made. Nothing here decides anything about lore.

import { NOTES_BOOK_KEY } from '../agents/compendium/notes.ts';
import { CARD_BOOK_KEY, entryLabel, PERSONA_BOOK_KEY, type LoreSource, type LoreVerdict } from '../lore/engine.ts';
import { PREFILL_DESTINATION, type LoreDestination } from '../prompt/assemble/destinations.ts';
import { anchorOfPosition, mapVerdict, refOf, type NotePlace } from './map.ts';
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
   * (preview_inputs_changed), when it names one: the diagnostic's cause.
   */
  cause?: string;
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
  /** One per entry of `sources`, in the same order (runLore with explain). */
  verdicts: readonly LoreVerdict[];
  /** The run's scan loops (D-246). */
  passes?: number;
  /** The accepted entries with their expanded texts. */
  fired: readonly FiredText[];
  /** trace.lore.unsent of the request built. */
  unsent?: Readonly<Record<string, string>>;
  /** The destination log of the request built (D-247). */
  destinations: readonly LoreDestination[];
  /** The srcs of the messages sent, in order (trace.blocks; shaping joins merged ones with '+'). */
  srcs: readonly string[];
  /** Where the author's note sits (note_before / note_after anchors carry it). */
  note: NotePlace;
  /** The lore budget the run had and what it used, in budget units. */
  budget: { limit: number; used: number };
  /** A text in budget units (the counter with the turn's correction): a delivery's units. */
  units(text: string): number;
  /** Recorded mode: the stored record, for the drift check (D-250). */
  stored?: StoredLore;
  /** Entries the Compendium took out of the lore run before it ran (D-142): counted, not decided. */
  routed?: number;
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

  // Deliveries in the destination log's order (by message, then template order). A destination
  // with no refs cannot be one (the schema wants at least one entry); assemble never makes one.
  const deliveries: TraceDelivery[] = [];
  const firstDelivery = new Map<string, number>();
  for (const d of input.destinations) {
    if (d.refs.length === 0) continue;
    const index = deliveries.length;
    const entries = d.refs.map(refOf);
    const message = messageIndex(d, input.srcs, entries, diagnostics);
    deliveries.push({ index, at: { ...d.at }, ...(message !== undefined ? { message } : {}), entries, units: input.units(d.text) });
    for (const r of d.refs) {
      const label = entryLabel(r.book, r.id);
      if (!firstDelivery.has(label)) firstDelivery.set(label, index);
    }
  }

  // Complete accounting: the verdicts walk the books entry by entry; a verdict out of line would
  // put a decision on the wrong entry, so it is an error, never a guess.
  const decisions: TraceDecision[] = [];
  let k = 0;
  for (const source of input.sources) {
    for (const entry of source.book.entries) {
      const v = input.verdicts[k++];
      if (v === undefined || v.book !== source.key || v.id !== entry.id) {
        throw new Error(`explain: the verdicts do not line up with book ${source.key} at entry ${entry.id}`);
      }
      const label = entryLabel(v.book, v.id);
      const text = v.fired ? texts.get(label) : undefined;
      const delivery = firstDelivery.get(label);
      const pos = entry.position;
      const blankOutlet = typeof pos === 'object' && 'outlet' in pos && pos.outlet.trim() === '';
      const d = mapVerdict(v, {
        ...(unsent[label] !== undefined ? { unsent: unsent[label] } : {}),
        ...(blankOutlet ? { blankOutlet: true } : {}),
        ...(text === '' ? { emptyText: true } : {}),
        ...(delivery !== undefined ? { delivery } : {}),
        requested: anchorOfPosition(entry.position, input.note),
      });
      if (input.withText && (d.result === 'delivered' || d.result === 'fired_empty')) d.text = text ?? '';
      if (d.result === 'delivered' && delivery === undefined) {
        diagnostics.push({
          code: 'delivery.missing',
          severity: 'warning',
          ref: d.ref,
          message: 'It fired and its slot was taken, but its text is in no message of the request sent.',
        });
      }
      decisions.push(d);
    }
  }
  if (k !== input.verdicts.length) throw new Error(`explain: ${input.verdicts.length - k} verdicts name no entry of the books read`);

  if (input.routed !== undefined && input.routed > 0) {
    const n = input.routed;
    diagnostics.push({
      code: 'accounting.compendium_routed',
      severity: 'warning',
      message: `${n} Compendium entr${n === 1 ? 'y was' : 'ies were'} taken out of the lore run before it ran (they reach the prompt through the Compendium block) and ${n === 1 ? 'has' : 'have'} no decision here.`,
    });
  }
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
 * The index of the message sent a destination landed in (D-247): its src among the srcs sent, each
 * split on '+' (shaping joins merged messages' srcs). Unknown when the src is not there exactly once
 * (then the place is ambiguous or gone), and for the prefill, which is no message.
 */
function messageIndex(d: LoreDestination, srcs: readonly string[], entries: TraceDelivery['entries'], diagnostics: TraceDiagnostic[]): number | undefined {
  const ref = entries[0];
  if (d.src === PREFILL_DESTINATION) {
    diagnostics.push({
      code: 'delivery.message_unknown',
      severity: 'info',
      ...(ref ? { ref } : {}),
      message: "The text lands in the assistant prefill, which is not one of the request's messages.",
    });
    return undefined;
  }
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
  return {
    code: 'trace.inputs_changed',
    severity: 'warning',
    message: `The recomputed lore differs from what this answer sent (${parts.join('; ')}).${stored.cause ? ` ${stored.cause}` : ''}`,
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

/**
 * The books one turn's lore run read, as run.books lists them (D-249): binding = the source key,
 * revision = rp-core's 16-hex book hash (`hashes`, trace.loreHashes), entries = the entries the run
 * decided (disabled ones included). The notes book changes from turn to turn, so it has neither.
 */
export function traceBooks(sources: readonly LoreSource[], hashes: Readonly<Record<string, string>> = {}): TraceBook[] {
  return sources.map((s) => {
    const notes = s.key === NOTES_BOOK_KEY;
    const revision = notes ? undefined : hashes[s.key];
    return {
      binding: s.key,
      name: s.book.name,
      scope: scopeOf(s.key),
      ...(revision !== undefined ? { revision } : {}),
      ...(notes ? {} : { entries: s.book.entries.length }),
    };
  });
}

/**
 * run.books over several turns: every binding once, at its first reading, in source order. Turns
 * of one run read the same books, except that the notes book comes and goes with the notes; a book
 * first seen in a later turn goes right after the last book before it in that turn.
 */
export function mergeBooks(perTurn: readonly (readonly TraceBook[])[]): TraceBook[] {
  const out: TraceBook[] = [];
  for (const books of perTurn) {
    let at = -1;
    for (const b of books) {
      const i = out.findIndex((x) => x.binding === b.binding);
      if (i >= 0) {
        at = i;
        continue;
      }
      out.splice(at + 1, 0, b);
      at += 1;
    }
  }
  return out;
}

/** The whole document (spec §2). */
export function buildTrace(producer: TraceProducer, run: TraceRun, turns: readonly TraceTurn[]): TraceDocument {
  return { format: TRACE_FORMAT, version: TRACE_VERSION, producer, run, turns: [...turns] };
}
