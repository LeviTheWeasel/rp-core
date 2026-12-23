// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The per-turn rebuild behind `rp-core explain`, both modes, and the read-only inputs they take.
//
// Recorded (D-250): a session's past answers. The session is never opened (no lock, no recovery, no
// write): its journal is read as `turnId()` reads it, folded as SessionImpl folds it, and each answer
// is rebuilt by previewRequest, the function session.preview({turn, explain: true}) itself calls,
// with the answer's stored seed and time, its path's stored fires and today's config, preset, books
// and narrator caps. So explain and the preview give equal verdicts by construction, and explain
// works while a chat or the TUI holds the session.
//
// Replayed (D-251): a SillyTavern chat file (or a RoleCall story export, D-262) and the card, books,
// persona and preset it was played with, all read by pure converters or read-only library lookups;
// nothing is created under the home (no Engine, no session, no library import). Every assistant
// answer on the chat's active path is rebuilt by buildRequest over the chat folded at the message it
// answers, with the fires the replay simulated for the earlier answers (what a live turn commits:
// trace.lore.fired of the sent request, unsent outlet entries included, cut ones not), so sticky,
// cooldown and delay run as they would have in rp-core. ST chats carry no seeds: each answer's seed
// is derived from the run seed and its path index (replaySeed). The Compendium is off, the token
// correction is 1 (no samples).
//
// Both modes (D-257…D-264): an answer that cannot be rebuilt is listed as an unavailable turn under
// --all / --last (refused under --turn); the entries the Compendium routed out of a book are decided
// `routed`; a bound book another book is read in place of is listed with shadowed_by; what reading
// the inputs found is one list of LoadFinding (the stderr line and the run diagnostic, side by side);
// run.source says where the chat came from.

import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { NOTES_BOOK_KEY } from '../agents/compendium/notes.ts';
import { EMPTY_SEED } from '../agents/compendium/types.ts';
import { Refusal, type Connection, type RefusalCode } from '../engine/api.ts';
import { routeTo, type Route } from '../engine/admit.ts';
import { buildRequest, loadLibrary, replyLimits, requestLorebooks, tokenLimit, type SessionLibrary } from '../engine/request.ts';
import { previewRequest, type PreviewCtx } from '../engine/session.ts';
import { ImportError, readImportFile, type ImportedKind } from '../formats/import.ts';
import { loadFromLibrary, type LibraryKind } from '../formats/library.ts';
import {
  BUILTIN_PRESET,
  canonicalId,
  validateCharacter,
  validateLoreBook,
  validatePersona,
  validatePreset,
  type Character,
  type ImportWarning,
  type LoreBook,
  type Persona,
  type Preset,
  type Validation,
} from '../formats/native.ts';
import { readStoryChat } from '../formats/rolecall-archive.ts';
import { StoryImportError } from '../formats/rolecall-import.ts';
import { parseStChat, StChatError } from '../formats/st-chat.ts';
import { isRecord } from '../formats/wire.ts';
import { CARD_BOOK_KEY, MAX_RECURSION, PERSONA_BOOK_KEY, type LoreSource } from '../lore/engine.ts';
import { chatLengthAt } from '../lore/timers.ts';
import { budgetUnits, traceForSent } from '../prompt/assemble.ts';
import { DEFAULT_NOTE_DEPTH, DEFAULT_NOTE_ROLE, loreHashes, loreSources, shadowedCastBooks, shadowedSessionBooks } from '../prompt/assemble/lore.ts';
import { contextWindow, DEFAULT_REMOTE_WINDOW, LORE_SHARE, loreBudget, replyReserve } from '../prompt/budget.ts';
import { splitmix32 } from '../prompt/rng.ts';
import { defaultCounter, type TokenCounter } from '../prompt/tokens.ts';
import { SCRIPT_CAPS } from '../providers/scripted.ts';
import { DEFAULT_SESSION_CONFIG, type Entry, type EntryInput, type SessionConfig, type SessionHeader, type Trace } from '../session/entries.ts';
import { currentConfig, foldView, foldViewAt, mergePatch } from '../session/fold.ts';
import { readSessionFile, SessionNotFoundError, type OpenNotice } from '../session/log.ts';
import { buildTree, type TreeIndex } from '../session/tree.ts';
import type { PathView } from '../session/view.ts';
import { packageVersion } from '../version.ts';
import {
  buildTrace,
  buildTraceTurn,
  mergeBooks,
  shadowedDiagnostics,
  traceBooks,
  UNAVAILABLE_CODES,
  unavailableTurn,
  type ShadowedBook,
  type TraceTurnInput,
} from './build.ts';
import type { NotePlace } from './map.ts';
import { TRACE_POLICY, traceProducer } from './producer.ts';
import type { TraceBook, TraceCost, TraceDiagnostic, TraceDocument, TraceGeneration, TraceMode, TraceSource, TraceTurn } from './types.ts';

/**
 * Diagnostics rp-core puts on the first built turn of a document, whichever turns it holds: a note
 * about the whole run that the schema has no run-level place for (the seeds were derived). A saved
 * trace narrowed to fewer turns moves it to its first built turn (cli/explain.ts), as a live run
 * of the narrower choice puts it there.
 */
export const FIRST_TURN_CODES: ReadonlySet<string> = new Set(['replay.simulated_seed']);

/** The read-only engine context explain needs: connections, the home's library, the clock's zone, the counter. */
export type ExplainCtx = PreviewCtx;

/** An answer asked for that has no decisions in the trace, and why (a stderr notice, D-250, D-251, D-263). */
export interface ExplainSkip {
  index: number;
  messageId: string;
  reason: string;
}

/**
 * One thing found while reading the inputs, or said about the run as a whole (D-261): the line
 * printed on stderr and the diagnostic run.diagnostics carries, made together so they cannot drift.
 */
export interface LoadFinding {
  /**
   * The stderr line, without the `rp-core: ` prefix, exactly as explain printed it before 0.2.
   * Absent: nothing is printed for this finding (one stderr line that names two fields gives two
   * diagnostics, the second without text; a run note such as the source's was never on stderr).
   */
  text?: string;
  diagnostic: TraceDiagnostic;
}

export type ExplainOutcome =
  | {
      ok: true;
      trace: TraceDocument;
      /**
       * Answers asked for that could not be explained, for the stderr notices. Under --all / --last
       * each one is also an unavailable turn in the trace (D-263).
       */
      skipped: ExplainSkip[];
      /**
       * What reading the inputs found, and the run's source notes, in order. run.diagnostics is these
       * findings' diagnostics followed by the run's accounting.book_shadowed ones.
       */
      findings: LoadFinding[];
      /** The findings' stderr lines (`findings` with a text, in order). */
      notices: string[];
      /**
       * With `previous` and one answer asked for: the same run with the previous answer that could be
       * rebuilt (the nearest one before it on the path) as a turn before the asked one. Absent when
       * there is none. The human view reads it for "Changed since the previous answer"; --json keeps
       * `trace`.
       */
      withPrevious?: TraceDocument;
    }
  | { ok: false; code: RefusalCode | 'context_length_exceeded' | 'preset_invalid' | 'assemble_failed'; message: string };

/** Which answers to explain. */
export interface TurnChoice<T> {
  /** One answer; absent with `all` and `last` absent: the latest answer on the active path. */
  turn?: T;
  /** Every answer on the active path, oldest first. */
  all?: boolean;
  /**
   * The newest `last` answers on the active path, oldest first (a positive integer; implies `all`,
   * excludes `turn`). Every earlier answer is still rebuilt where its fires feed the timers.
   */
  last?: number;
  /** Put each delivered or fired-empty entry's text on its decision. */
  withText?: boolean;
  /** With one answer: also give `withPrevious` (the previous answer that could be rebuilt, then this one). */
  previous?: boolean;
}

// ---- shared ------------------------------------------------------------------------------------

/** Where the author's note sits (note_before / note_after anchors). */
const notePlace = (config: SessionConfig): NotePlace => ({
  depth: config.authorNote?.depth ?? DEFAULT_NOTE_DEPTH,
  role: config.authorNote?.role ?? DEFAULT_NOTE_ROLE,
});

/** run.cost (D-252): the tokenizer rp-core counts with (run.cost.scale is set by buildTrace). */
const costOf = (counter: TokenCounter): TraceCost =>
  counter.id === 'chars' ? { method: 'chars' } : { method: 'tokenizer', tokenizer: counter.id };

/** What one turn's lore run read, in the shape the trace builder takes. */
interface BooksRead {
  /** The books read, as read (Compendium entries routed out, shadowed books left out), in source order. */
  sources: LoreSource[];
  /** Per binding the Compendium routed entries out of: the book as bound (D-258). */
  routedFrom: Record<string, LoreBook>;
  /** The bound books left out because a book of the same name is read in their place. */
  shadowed: ShadowedBook[];
}

/**
 * The books a request's lore run read, as it read them, the books as bound before the Compendium
 * routed entries out of them (D-142, D-258), and the bound books it left out because another book of
 * the same name stands in for them (a world is read once by name, as in ST). The same functions
 * buildRequest and assemble call.
 */
function booksRead(header: SessionHeader, library: SessionLibrary, config: SessionConfig, view: PathView): BooksRead {
  const read = requestLorebooks(library, config, view);
  const sources = loreSources(header.cast, read.lorebooks);
  const keys = new Set(sources.map((s) => s.key));
  const routedFrom: Record<string, LoreBook> = {};
  library.sources.forEach((s, i) => {
    const r = read.routed[i];
    if (r !== undefined && r !== s && keys.has(s.key)) routedFrom[s.key] = s.book;
  });
  // As loreSources decides it: session books first, then the persona's and the card's own books.
  const books = read.lorebooks.filter((s) => s.key !== NOTES_BOOK_KEY);
  const session = shadowedSessionBooks(books);
  const own = shadowedCastBooks(header.cast, books.filter((s) => !session.has(s.key)));
  const persona = header.cast.persona?.book;
  const card = header.cast.character.book;
  const shadowed: ShadowedBook[] = [
    ...(persona && own.persona !== undefined ? [{ key: PERSONA_BOOK_KEY, book: persona, by: own.persona }] : []),
    ...(card && own.card !== undefined ? [{ key: CARD_BOOK_KEY, book: card, by: own.card }] : []),
    // The book as bound (before routing): its entry count is the whole book's.
    ...[...session].map(([key, by]) => ({ key, book: (library.sources.find((s) => s.key === key) ?? books.find((s) => s.key === key))!.book, by })),
  ];
  return { sources, routedFrom, shadowed };
}

/** The greeting the path starts with, when it starts with one. */
function greetingIndex(path: PathView['path']): number | undefined {
  const first = path[0];
  return first?.role === 'assistant' && first.gen?.kind === 'greeting' ? first.swipe.index : undefined;
}

/** What one rebuilt request gives the turn builder (both modes). */
interface Rebuilt {
  built: Extract<ReturnType<typeof buildRequest>, { ok: true }>;
  sent: Trace;
  upTo: string;
}

function turnInput(
  r: Rebuilt,
  at: { index: number; messageId: string; generation: TraceGeneration; greetingIndex?: number; seed: number },
  books: BooksRead,
  config: SessionConfig,
  counter: TokenCounter,
  withText: boolean,
): TraceTurnInput {
  const asm = r.built.asm;
  const factor = asm.loreUse?.factor ?? r.built.tokenFactor;
  return {
    index: at.index,
    messageId: at.messageId,
    chatLength: chatLengthAt(r.built.view, r.upTo),
    generation: at.generation,
    ...(at.greetingIndex !== undefined ? { greetingIndex: at.greetingIndex } : {}),
    seed: at.seed,
    sources: books.sources,
    ...(Object.keys(books.routedFrom).length > 0 ? { routedFrom: books.routedFrom } : {}),
    verdicts: asm.verdicts ?? [],
    ...(asm.lorePasses !== undefined ? { passes: asm.lorePasses } : {}),
    fired: asm.loreFired ?? [],
    ...(r.sent.lore.unsent ? { unsent: r.sent.lore.unsent } : {}),
    destinations: asm.loreDestinations ?? [],
    // 1:1 with the messages sent (traceForSent's rows): rp-core's shaped message list (D-247).
    srcs: r.built.shaped.messages.map((m) => m.src),
    note: notePlace(config),
    budget: { limit: r.sent.lore.budget, used: asm.loreUse?.used ?? 0 },
    units: (text) => budgetUnits(text, counter, factor),
    costScale: factor,
    withText,
  };
}

/** What one explained turn adds to run.settings (D-264). */
interface TurnSettings {
  window: number;
  reserve: number;
  /** The lore budget the turn had (Infinity: none). */
  budget: number;
}

/** The run.settings values that are the mode's, not a turn's (D-264). */
interface ModeSettings {
  time_zone: string;
  speaker_names: string;
  chat_author_note: boolean;
  chat_books: boolean;
}

/**
 * run.settings (D-251, D-264): the window and reserve, the newest turn's lore budget (null: none;
 * each turn's own is its budget.limit), and the settings the spec asks a replay to state. Per-book
 * values (scan depth, recursion) are in run.books[].settings; the cost scale in run.cost.scale.
 */
function settingsOf(newest: TurnSettings, mode: ModeSettings): Record<string, unknown> {
  return {
    window: newest.window,
    budget: Number.isFinite(newest.budget) && newest.budget >= 0 ? newest.budget : null,
    reserve: newest.reserve,
    budget_share: LORE_SHARE,
    include_names: true,
    max_recursion: MAX_RECURSION,
    ...mode,
  };
}

/** One answer as explained: a turn with decisions (books and settings set), or an unavailable one. */
interface Explained {
  turn: TraceTurn;
  books?: TraceBook[];
  shadowed?: readonly ShadowedBook[];
  settings?: TurnSettings;
}

/** What a run's document says beside its turns. */
interface RunBase {
  mode: TraceMode;
  seed?: string;
  counter: TokenCounter;
  includesText: boolean;
  source: TraceSource;
  findings: readonly LoadFinding[];
  settings: ModeSettings;
  /** A diagnostic the first turn with decisions carries first (one of FIRST_TURN_CODES). */
  firstTurn?: TraceDiagnostic;
  /**
   * The books (and, in file mode, the room) the run would read, for a document with no turn built
   * (every answer unavailable, or no answer at all): run.books and run.settings are still stated.
   */
  idle?: () => Idle;
}

/** What a run with no built turn says of its books and room. */
interface Idle {
  books: TraceBook[];
  shadowed: readonly ShadowedBook[];
  settings?: TurnSettings;
}

/** The books a run reads at the path's end, as a built turn would list them (no turn needed). */
function idleBooks(header: SessionHeader, library: SessionLibrary, config: SessionConfig, view: PathView): Omit<Idle, 'settings'> {
  const read = booksRead(header, library, config, view);
  // trace.loreHashes hashes the books as loaded, before routing (buildRequest's booksAsLoaded).
  const hashes = loreHashes(loreSources(header.cast, library.sources));
  return { books: traceBooks(read.sources, hashes, { routedFrom: read.routedFrom, shadowed: read.shadowed }), shadowed: read.shadowed };
}

/**
 * The document of `items`, in path order: run.books merged over the turns with decisions (shadowed
 * books listed with shadowed_by), run.settings from the newest of them, run.diagnostics = the
 * findings, then accounting.book_shadowed once per shadowed binding.
 */
function documentOf(base: RunBase, items: readonly Explained[]): TraceDocument {
  const built = items.filter((i) => i.books !== undefined);
  // No turn built: the books and room the run would have read stand in for the turns'.
  const idle = built.length === 0 ? base.idle?.() : undefined;
  const reads: readonly Omit<Explained, 'turn'>[] = idle ? [idle] : built;
  const shadowed = new Map<string, ShadowedBook>();
  for (const i of reads) for (const s of i.shadowed ?? []) if (!shadowed.has(s.key)) shadowed.set(s.key, s);
  // A binding shadowed on one turn and read on another has decisions: not shadowed in the run.
  const read = new Set(reads.flatMap((i) => i.books!.filter((b) => b.shadowed_by === undefined).map((b) => b.binding)));
  const newest = reads.at(-1)?.settings;
  const diagnostics = [...base.findings.map((f) => f.diagnostic), ...shadowedDiagnostics([...shadowed.values()].filter((s) => !read.has(s.key)))];
  const first = built[0];
  const turns = items.map((i) => (i === first && base.firstTurn ? { ...i.turn, diagnostics: [base.firstTurn, ...(i.turn.diagnostics ?? [])] } : i.turn));
  return buildTrace(
    traceProducer(),
    {
      mode: base.mode,
      ...(base.seed !== undefined ? { seed: base.seed } : {}),
      books: mergeBooks(reads.map((i) => i.books!)),
      cost: costOf(base.counter),
      ...(newest ? { settings: settingsOf(newest, base.settings) } : {}),
      includes_text: base.includesText,
      source: base.source,
      ...(diagnostics.length > 0 ? { diagnostics } : {}),
    },
    turns,
  );
}

/** The answers a choice picks among the model answers (by path index), or why none. */
function pick<T>(
  answers: readonly { index: number; id: string }[],
  choice: TurnChoice<T>,
  match: (a: { index: number; id: string }, turn: T) => boolean,
  what: (turn: T) => string,
): { ok: true; picked: { index: number; id: string }[] } | { ok: false; code: 'not_found' | 'invalid_params'; message: string } {
  if (choice.last !== undefined) {
    if (choice.turn !== undefined) return { ok: false, code: 'invalid_params', message: 'last and turn exclude each other' };
    if (!Number.isSafeInteger(choice.last) || choice.last < 1) return { ok: false, code: 'invalid_params', message: 'last must be a positive integer' };
    return { ok: true, picked: answers.slice(-choice.last) };
  }
  if (choice.all) return { ok: true, picked: [...answers] };
  if (choice.turn !== undefined) {
    const turn = choice.turn;
    const a = answers.find((x) => match(x, turn));
    return a ? { ok: true, picked: [a] } : { ok: false, code: 'not_found', message: `${what(turn)} is not a model answer on the active path` };
  }
  const last = answers.at(-1);
  return last ? { ok: true, picked: [last] } : { ok: false, code: 'not_found', message: 'there is no model answer on the active path yet' };
}

/** Whether a choice asks for several answers (then an answer that cannot be rebuilt is listed, not refused). */
const many = <T>(choice: TurnChoice<T>): boolean => choice.all === true || choice.last !== undefined;

/** The diagnostic of an answer that cannot be rebuilt because its request cannot be built (D-263). */
function unbuildable(code: string, message: string): Omit<TraceDiagnostic, 'severity'> {
  return code === 'context_length_exceeded'
    ? { code: UNAVAILABLE_CODES.contextExceeded, message: `The request cannot be built: ${message}`, data: { code } }
    : { code: UNAVAILABLE_CODES.unbuildable, message: `The request cannot be built (${code}): ${message}`, data: { code } };
}

/** A diagnostic code made of the schema's characters ([a-z0-9_] words joined by dots). */
const codeWord = (code: string): string => code.toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'unknown';

// ---- load findings (D-261) ----------------------------------------------------------------------

/** The scan depth SillyTavern scans every world at (books' own scan settings are ignored). */
const ST_SCAN_DEPTH = 2;

/** import.book_setting_ignored for one field (D-261): a book's own scan setting the policy does not read. */
function settingIgnored(field: string, value: unknown, binding: string | undefined, prefix: string): TraceDiagnostic {
  return {
    code: 'import.book_setting_ignored',
    severity: 'warning',
    message: `${prefix}the book's ${field} ${JSON.stringify(value)} is ignored: SillyTavern scans every world at its global depth ${ST_SCAN_DEPTH} with recursion on, and rp-core does the same.`,
    data: { field, value, ...(binding !== undefined ? { binding } : {}) },
  };
}

/**
 * The book-scan settings a book keeps in extras (an ST world's scan_depth / recursive_scanning),
 * which the policy ignores: for books read without an import (a library id, the session's books, a
 * persona file), where no import warning names them. No stderr line, as before.
 */
function extrasFindings(binding: string, book: LoreBook | undefined): LoadFinding[] {
  const extras = book?.extras;
  if (!extras) return [];
  const out: LoadFinding[] = [];
  const depth = extras['scan_depth'];
  if (typeof depth === 'number' && Number.isSafeInteger(depth) && depth >= 0 && depth !== ST_SCAN_DEPTH) {
    out.push({ diagnostic: settingIgnored('scan_depth', depth, binding, `${binding}: `) });
  }
  if (extras['recursive_scanning'] === false) out.push({ diagnostic: settingIgnored('recursive_scanning', false, binding, `${binding}: `) });
  return out;
}

/**
 * One import warning → its findings (D-261): the stderr line `text`, and the diagnostics. A book's
 * ignored scan settings (`not_honoured` with data.fields) are one line and one diagnostic per field;
 * a RoleCall preset's merged macro line (data.macros) one diagnostic per macro. With a `binding` (the
 * warning came from reading that book), every diagnostic carries `data.binding`: Trace 0.2 revision 3 §3,
 * "A finding about a whole book carries `data.binding`" (an entry-level one from the same book carries it
 * too, which `data` allows). The stderr line `text` is unchanged.
 */
export function importFindings(text: string, w: ImportWarning, binding?: string): LoadFinding[] {
  const found = importFindingsOf(text, w, binding);
  if (binding === undefined) return found;
  return found.map((f) => ({ ...f, diagnostic: { ...f.diagnostic, data: { ...f.diagnostic.data, binding } } }));
}

function importFindingsOf(text: string, w: ImportWarning, binding: string | undefined): LoadFinding[] {
  const data = w.data;
  const each = (list: TraceDiagnostic[]): LoadFinding[] => list.map((diagnostic, i) => (i === 0 ? { text, diagnostic } : { diagnostic }));
  const prefix = text.slice(0, text.length - w.message.length);
  if (w.code === 'not_honoured' && Array.isArray(data?.['fields'])) {
    const fields = (data['fields'] as unknown[]).filter((f): f is Record<string, unknown> => isRecord(f) && typeof f['field'] === 'string');
    if (fields.length > 0) return each(fields.map((f) => settingIgnored(f['field'] as string, f['value'], binding, prefix)));
  }
  if (w.code === 'unknown_macro' && Array.isArray(data?.['macros'])) {
    const names = (data['macros'] as unknown[]).filter((m): m is string => typeof m === 'string');
    if (names.length > 0) return each(names.map((macro) => ({ code: 'import.unknown_macro', severity: 'warning', message: text, data: { macro } })));
  }
  const diagnostic = ((): TraceDiagnostic => {
    switch (w.code) {
      case 'unknown_field':
        return { code: 'import.field_kept', severity: 'info', message: text, ...(data ? { data } : {}) };
      case 'unknown_macro':
        return { code: 'import.unknown_macro', severity: 'warning', message: text, ...(data ? { data } : {}) };
      case 'rc_export':
      case 'rc_signs':
        return { code: 'import.preset_rules', severity: 'info', message: text, data: { ...data, rules: 'rolecall' } };
      default:
        return { code: `import.${codeWord(w.code)}`, severity: 'info', message: text, ...(data ? { data } : {}) };
    }
  })();
  return [{ text, diagnostic }];
}

// ---- recorded (D-250) ---------------------------------------------------------------------------

/** A session as explain reads it: the journal, folded as SessionImpl folds it, without opening it. */
export interface RecordedSession {
  sessionId: string;
  /** The current header (session-level persona changes applied). */
  header: SessionHeader;
  entries: readonly Entry[];
  tree: TreeIndex;
  config: SessionConfig;
  library: SessionLibrary;
  view: PathView;
  version: number;
  /** What the journal reader said about lines it skipped (a torn tail, a bad line). */
  notices: string[];
  /** The same notices with their codes (journal.<code> in run.diagnostics). */
  journal: OpenNotice[];
}

/**
 * Read a session's journal without the lock (the session may be open elsewhere) and fold it as an
 * open session would: the current header and config, the books loaded read-only from the library,
 * the view folded with their seed. Refusal session_not_found when there is no such session.
 */
export function readRecordedSession(home: string, sessionId: string): RecordedSession {
  let file: ReturnType<typeof readSessionFile>;
  try {
    file = readSessionFile(home, sessionId);
  } catch (e) {
    if (e instanceof SessionNotFoundError) throw new Refusal('session_not_found', e.message);
    throw e;
  }
  const { header, entries } = file;
  const tree = buildTree(entries);
  const config = currentConfig(header, entries);
  const library = loadLibrary(home, config, header.cast);
  const view = foldView(header, entries, tree, { library: library.seed });
  return {
    sessionId,
    header,
    entries,
    tree,
    config,
    library,
    view,
    version: tree.version,
    notices: file.notices.map((n) => n.message),
    journal: [...file.notices],
  };
}

/**
 * What a recorded run found before rebuilding anything (D-261, D-262): the journal's notices, the
 * session books that were not read (accounting.book_missing, also on stderr), the scan settings the
 * books read keep in extras, and where the chat came from.
 */
function recordedFindings(s: RecordedSession): { findings: LoadFinding[]; source: TraceSource } {
  const findings: LoadFinding[] = s.journal.map((n) => ({
    text: n.message,
    diagnostic: { code: `journal.${codeWord(n.code)}`, severity: 'warning', message: n.message, ...(n.line !== undefined ? { data: { line: n.line } } : {}) },
  }));
  for (const k of s.library.notices) {
    const n = k.notice;
    if (n.code === 'lorebook_missing') {
      const name = k.key.startsWith('lorebook_missing:') ? k.key.slice('lorebook_missing:'.length) : undefined;
      findings.push({ text: n.message, diagnostic: { code: 'accounting.book_missing', severity: 'warning', message: n.message, ...(name !== undefined ? { data: { name } } : {}) } });
    } else {
      findings.push({ text: n.message, diagnostic: { code: `import.${codeWord(n.code)}`, severity: 'warning', message: n.message } });
    }
  }
  for (const src of loreSources(s.header.cast, s.library.sources)) findings.push(...extrasFindings(src.key, src.book));
  const source: TraceSource = { engine: 'rp-core', version: packageVersion(), format: 'rp-core-journal' };
  const from = s.header.imported?.from;
  if (from !== undefined) {
    findings.push({
      diagnostic: {
        code: 'source.imported',
        severity: 'info',
        message: `The session was imported from ${from === 'rolecall' ? 'RoleCall' : 'SillyTavern'}: its imported answers were not written by rp-core and have no stored trace.`,
        data: { from },
      },
    });
  }
  return { findings, source };
}

/**
 * Explain past answers of a session (run.mode "recorded"). `turn` is a full message id (the CLI
 * resolves a prefix first). An answer without a stored trace (imported), extended with Continue, or
 * whose request cannot be built today (the window shrank) is refused by `turn` and listed as an
 * unavailable turn by `all` / `last` (D-263).
 */
export function explainRecorded(ctx: ExplainCtx, s: RecordedSession, choice: TurnChoice<string> = {}): ExplainOutcome {
  const withText = choice.withText === true;
  const path = s.view.path;
  // Every model answer on the path, traced or not: a traceless one is named when it is refused or listed.
  const answers: { index: number; id: string }[] = [];
  path.forEach((m, index) => {
    if (m.role === 'assistant' && m.parent !== null && m.gen?.kind === 'model') answers.push({ index, id: m.id });
  });
  const chosen = pick(answers, choice, (a, id) => a.id === id, (id) => `message ${id}`);
  if (!chosen.ok) return chosen;
  const source = {
    ctx,
    sessionId: s.sessionId,
    header: s.header,
    entries: s.entries,
    tree: s.tree,
    library: s.library,
    view: s.view,
    config: s.config,
    version: s.version,
    nextSeed: (): number => {
      throw new Error('explain rebuilds past answers only');
    },
    now: (): string => {
      throw new Error('explain rebuilds past answers only');
    },
  };
  const gIndex = greetingIndex(path);
  const greeting = gIndex !== undefined ? { greetingIndex: gIndex } : {};

  /** One answer rebuilt, or why it cannot be (an unavailable turn and the refusal --turn gives). */
  const rebuild = (a: { index: number; id: string }): { ok: true; item: Explained } | { ok: false; item: Explained; skip: ExplainSkip; refusal: { code: Extract<ExplainOutcome, { ok: false }>['code']; message: string } } => {
    const m = path[a.index]!;
    const stored = s.tree.msgs.get(a.id)?.trace;
    const generation: TraceGeneration = m.swipe.index > 0 ? 'swipe' : 'normal';
    const unavailable = (diagnostic: Omit<TraceDiagnostic, 'severity'>): Explained => ({
      turn: unavailableTurn({
        index: a.index,
        messageId: a.id,
        chatLength: chatLengthAt(s.view, m.parent!),
        generation,
        ...greeting,
        ...(stored ? { seed: stored.seed } : {}),
        diagnostic,
      }),
    });
    // A continued answer keeps its reply's trace, but its text also carries what the continue's own
    // lore scan sent, and that scan cannot be rebuilt (D-250): explaining the reply alone would
    // pass for the whole answer's lore.
    const continued = (s.tree.edits.get(a.id) ?? []).some((e) => e.reason === 'continue');
    if (!stored || continued) {
      const reason = !stored
        ? 'it has no stored trace (imported, not generated by rp-core), so its request cannot be rebuilt'
        : "it was extended with Continue, and the continue's own lore scan cannot be rebuilt";
      const diagnostic = !stored
        ? { code: UNAVAILABLE_CODES.notRecorded, message: 'This answer has no stored trace (imported, not generated by rp-core), so its request cannot be rebuilt.' }
        : { code: UNAVAILABLE_CODES.continueSkipped, message: "This answer was extended with Continue, and the continue's own lore scan cannot be rebuilt." };
      return { ok: false, item: unavailable(diagnostic), skip: { index: a.index, messageId: a.id, reason }, refusal: { code: 'not_found', message: `message ${a.id}: ${reason}` } };
    }
    // Admission refusing today's inputs (no narrator connection, a missing preset) throws: no turn can be rebuilt.
    const core = previewRequest(source, { turn: a.id, explain: true });
    if (!core.ok) {
      return {
        ok: false,
        item: unavailable(unbuildable(core.code, core.message)),
        skip: { index: a.index, messageId: a.id, reason: `its request cannot be built today (${core.code}: ${core.message})` },
        refusal: core,
      };
    }
    const read = booksRead(s.header, s.library, s.config, core.built.view);
    const notice = core.notices.find((n) => n.code === 'preview_inputs_changed')?.message;
    const gen = s.tree.msgs.get(a.id)?.gen;
    const causes = causesOf(stored, core.built.asm.trace, core.sent, notice, gen?.connection, gen?.model, `${core.plan.primary.conn.id}:${core.plan.primary.model}`);
    const input = turnInput(
      { built: core.built, sent: core.sent, upTo: core.plan.upTo },
      { index: a.index, messageId: a.id, generation: core.plan.kind === 'swipe' ? 'swipe' : 'normal', ...greeting, seed: stored.seed },
      read,
      s.config,
      ctx.counter,
      withText,
    );
    const turn = buildTraceTurn({
      ...input,
      recomputed: true,
      stored: {
        fired: stored.lore.fired,
        ...(stored.lore.unsent ? { unsent: stored.lore.unsent } : {}),
        ...(notice ? { cause: notice } : {}),
        ...(causes.length > 0 ? { causes } : {}),
      },
    });
    return {
      ok: true,
      item: {
        turn,
        books: traceBooks(read.sources, core.built.asm.trace.loreHashes, { routedFrom: read.routedFrom, shadowed: read.shadowed }),
        shadowed: read.shadowed,
        settings: { window: core.built.window, reserve: core.built.reserve, budget: core.sent.lore.budget },
      },
    };
  };

  const items: Explained[] = [];
  const skipped: ExplainSkip[] = [];
  let previous: Explained | undefined;
  try {
    for (const a of chosen.picked) {
      const r = rebuild(a);
      if (!r.ok) {
        if (!many(choice)) return { ok: false, ...r.refusal };
        skipped.push(r.skip);
      }
      items.push(r.item);
    }
    if (choice.previous && !many(choice)) {
      const at = answers.findIndex((a) => a.id === chosen.picked[0]!.id);
      for (let i = at - 1; i >= 0 && previous === undefined; i--) {
        const r = rebuild(answers[i]!);
        if (r.ok) previous = r.item;
      }
    }
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, code: e.code, message: e.message };
    throw e;
  }
  const { findings, source: chatSource } = recordedFindings(s);
  const base: RunBase = {
    mode: 'recorded',
    // A recorded run has no run seed (D-258): each turn carries its stored one.
    counter: ctx.counter,
    includesText: withText,
    source: chatSource,
    findings,
    settings: { time_zone: ctx.timeZone, speaker_names: 'cast', chat_author_note: true, chat_books: true },
    // No answer built: the books the session reads; its room needs a built request (the narrator's route).
    idle: () => idleBooks(s.header, s.library, s.config, s.view),
  };
  return outcome(base, items, skipped, previous);
}

/** The outcome of a run: the document, and with a previous answer the two-turn one. */
function outcome(base: RunBase, items: readonly Explained[], skipped: ExplainSkip[], previous: Explained | undefined): ExplainOutcome {
  const trace = documentOf(base, items);
  const findings = [...base.findings];
  return {
    ok: true,
    trace,
    skipped,
    findings,
    notices: findings.flatMap((f) => (f.text !== undefined ? [f.text] : [])),
    ...(previous ? { withPrevious: documentOf(base, [previous, ...items]) } : {}),
  };
}

/**
 * trace.inputs_changed's data.cause (D-258), as the spec names the causes: 'preset', 'book:<binding>'
 * (each book whose hash changed, added or gone), 'window', 'model' read off the stored trace and the
 * rebuilt one, and 'history' when the preview's notice names the history (an edit or a hidden
 * message; the journal decides that, and only the notice carries it). Other causes the notice names
 * (the Compendium, inserts, shaping…) have no spec name and stay in its text.
 */
function causesOf(past: Trace, now: Trace, sent: Trace, notice: string | undefined, conn: string | undefined, model: string | undefined, nowModel: string): string[] {
  if (notice === undefined) return [];
  const out: string[] = [];
  if (past.presetHash !== now.presetHash) out.push('preset');
  const was = past.loreHashes ?? {};
  const is = now.loreHashes ?? {};
  for (const k of [...new Set([...Object.keys(was), ...Object.keys(is)])].sort()) if (was[k] !== is[k]) out.push(`book:${k}`);
  if (past.window !== sent.window || past.reserve !== sent.reserve) out.push('window');
  if (notice.includes('the history (')) out.push('history');
  if (conn !== undefined && `${conn}:${model ?? '?'}` !== nowModel) out.push('model');
  return out;
}

// ---- replayed (D-251): the inputs --------------------------------------------------------------

/** The files (or library ids) of a file-mode run. */
export interface ReplayRefs {
  /** The home library ids are read from (read only). */
  home: string;
  /** A card file (PNG or JSON) or a library character id. */
  card: string;
  /** Lorebook files (world info, character_book, a card's embedded book, a Compendium export) or library ids, in order. */
  lore?: readonly string[];
  /** A native persona JSON file; absent: the chat's user name, no description. */
  persona?: string;
  /** 'builtin', an ST chat-completion preset file or a library preset id; absent: builtin. */
  preset?: string;
  /** The SillyTavern chat export (.jsonl), or a RoleCall story export (.rolecall, a ZIP; D-262). */
  chat: string;
  /** Which chat of a RoleCall story export: 'main' (default) or one chat id prefix. */
  storyChat?: string;
  /** For `~/` in refs. */
  env?: Record<string, string | undefined>;
}

/** The chat a file-mode run replays, whichever format it was read from. */
export interface ReplayChat {
  /** The entries an import would write: every version, parents first, hides and the head. */
  entries: readonly EntryInput[];
  created?: string;
  /** The user's name in the chat (the persona's when no persona file is given). */
  userName?: string;
  /** The character the chat was played with. */
  characterName?: string;
  /** Where the chat came from, as the file says (D-262; --source-engine may name another engine). */
  source: TraceSource;
}

/** What a file-mode run reads, all in memory. */
export interface ReplayInputs {
  character: Character;
  persona: Persona;
  /** The lorebooks with their binding keys (a library id, or canonicalId of a file book's name). */
  books: LoreSource[];
  preset: Preset;
  chat: ReplayChat;
  /** What reading the inputs found, in input order (card, books, preset, persona, chat, the cast name). */
  findings: LoadFinding[];
  /** The findings' stderr lines (`findings` with a text, in order). */
  notices: string[];
}

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** It was meant as a path (a separator or a file extension), not as a library id (cli/refs.ts' rule). */
const looksLikePath = (ref: string): boolean => /[/\\]/.test(ref) || /\.(json|png|jsonl|rolecall)$/i.test(ref);

function expandHome(ref: string, env: Record<string, string | undefined>): string {
  const home = env.HOME;
  if (!home) return ref;
  if (ref === '~') return home;
  return ref.startsWith('~/') ? `${home}${ref.slice(1)}` : ref;
}

function firstError<T>(v: Validation<T>): string {
  if (v.ok) return '';
  const e = v.errors[0];
  return `${e?.path || '(root)'}: ${e?.message ?? 'invalid'}`;
}

/**
 * A ref as cli/refs.ts resolves it, but read-only: an existing file is converted (readImportFile,
 * nothing saved), anything else is a library id read from the home. `key` is the library id, or
 * for a file the library name the import would give it (canonicalId of its name). `warnings` are the
 * conversion's (a library id has none).
 */
function readRef<T>(
  home: string,
  ref: string,
  kind: ImportedKind,
  dir: LibraryKind,
  validate: (v: unknown) => Validation<T>,
  env: Record<string, string | undefined>,
): { key: string; value: T; file: boolean; typed: string; warnings: ImportWarning[] } {
  const typed = ref.trim();
  if (typed === '') throw new Refusal('invalid_params', `which ${kind}? give a file or a library id`);
  const file = expandHome(typed, env);
  if (isFile(file)) {
    let r;
    try {
      r = readImportFile(resolve(file), { expect: kind });
    } catch (e) {
      if (e instanceof ImportError) throw new Refusal('invalid_params', `cannot read ${typed}: ${e.message}`);
      throw e;
    }
    const v = validate(r.value);
    if (!v.ok) throw new Refusal('invalid_params', `${typed} is not a valid ${kind} (${firstError(v)})`);
    return { key: canonicalId(r.name), value: v.value, file: true, typed, warnings: r.warnings };
  }
  if (looksLikePath(typed)) throw new Refusal('not_found', `no such file: ${typed}`);
  let raw: unknown = null;
  try {
    raw = loadFromLibrary(home, dir, typed);
  } catch (e) {
    if (!errText(e).startsWith('invalid library id')) throw new Refusal('invalid_params', `library ${kind} ${typed} cannot be read: ${errText(e)}`);
  }
  if (raw === null) throw new Refusal('not_found', `no file and no library ${kind} named ${JSON.stringify(typed)}`);
  const v = validate(raw);
  if (!v.ok) throw new Refusal('invalid_params', `library ${kind} ${typed} is invalid (${firstError(v)})`);
  return { key: typed, value: v.value, file: false, typed, warnings: [] };
}

/**
 * A ref's findings: its conversion's warnings (`<ref as typed>: <message>`, as printed before 0.2). `binding` names
 * the book the warnings are about; `about` keeps it to the warnings that are (a card's own fields are not its book's).
 */
const refFindings = (r: { typed: string; warnings: readonly ImportWarning[] }, binding?: string, about: (w: ImportWarning) => boolean = () => true): LoadFinding[] =>
  r.warnings.flatMap((w) => importFindings(`${r.typed}: ${w.message}`, w, about(w) ? binding : undefined));

/** A card warning about its embedded book: its path runs through `character_book` or `character_books` (card.ts). */
const inCardBook = (w: ImportWarning): boolean => /(^|[.[/])character_books?([.[\]/]|$)/.test(w.path);

/**
 * Read a file-mode run's inputs, writing nothing (D-251). A missing file or library id is
 * Refusal not_found, anything unreadable or invalid Refusal invalid_params.
 */
export function readReplayInputs(refs: ReplayRefs): ReplayInputs {
  const env = refs.env ?? {};
  const findings: LoadFinding[] = [];
  const card = readRef(refs.home, refs.card, 'character', 'characters', validateCharacter, env);
  const character = card.value;
  // A card's only book-level finding is its own book's (`@card`); a library card's book keeps them in extras.
  findings.push(...(card.file ? refFindings(card, CARD_BOOK_KEY, inCardBook) : extrasFindings(CARD_BOOK_KEY, character.book)));

  // Binding keys: a library id as is; a file book under the id an import would give it, with the
  // import's numeric suffix when an earlier book of this run took that id (D-249).
  const books: LoreSource[] = [];
  const taken = new Set<string>();
  for (const ref of refs.lore ?? []) {
    const r = readRef<LoreBook>(refs.home, ref, 'lorebook', 'lorebooks', validateLoreBook, env);
    let key = r.key;
    if (r.file) for (let n = 2; taken.has(key); n++) key = `${r.key}-${n}`;
    else if (taken.has(key)) continue; // the same library book twice is read once, as loadLorebooks does
    taken.add(key);
    books.push({ key, book: r.value });
    findings.push(...(r.file ? refFindings(r, key) : extrasFindings(key, r.value)));
  }

  let preset = BUILTIN_PRESET;
  if (refs.preset !== undefined && refs.preset.trim() !== 'builtin') {
    const r = readRef(refs.home, refs.preset, 'preset', 'presets', validatePreset, env);
    preset = r.value;
    findings.push(...refFindings(r));
  }

  const read = readChat(expandHome(refs.chat.trim(), env), refs.storyChat);
  const chatFindings = read.warnings.flatMap((w) => importFindings(`chat: ${w.message}`, w));

  let persona: Persona = { name: read.chat.userName ?? 'User', description: '' };
  if (refs.persona !== undefined) {
    const file = expandHome(refs.persona.trim(), env);
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    } catch (e) {
      throw new Refusal(isFile(file) ? 'invalid_params' : 'not_found', `cannot read the persona ${refs.persona}: ${errText(e)}`);
    }
    const v = validatePersona(raw);
    if (!v.ok) throw new Refusal('invalid_params', `${refs.persona} is not a valid persona (${firstError(v)})`);
    persona = v.value;
    findings.push(...extrasFindings(PERSONA_BOOK_KEY, persona.book));
  }
  findings.push(...chatFindings);
  if (read.chat.characterName !== undefined && read.chat.characterName !== character.name) {
    const text = `the chat was played with "${read.chat.characterName}", the card is "${character.name}": the scan names each answer by the card's name`;
    findings.push({ text, diagnostic: { code: 'replay.character_name_differs', severity: 'info', message: text } });
  }
  return { character, persona, books, preset, chat: read.chat, findings, notices: findings.flatMap((f) => (f.text !== undefined ? [f.text] : [])) };
}

/** A ZIP's local file header: a RoleCall story export is a ZIP, an ST chat is JSONL text. */
const isZip = (bytes: Uint8Array): boolean => bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

/** The chat file, as an ST JSONL chat or a RoleCall story export (by its bytes, D-262). */
function readChat(file: string, storyChat: string | undefined): { chat: ReplayChat; warnings: ImportWarning[] } {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(file);
  } catch (e) {
    throw new Refusal('not_found', `cannot read the chat ${file}: ${errText(e)}`);
  }
  if (isZip(bytes)) {
    try {
      const story = readStoryChat(bytes, storyChat !== undefined ? { chat: storyChat } : {});
      return {
        chat: {
          entries: story.entries,
          created: story.created,
          userName: story.userName,
          characterName: story.characterName,
          source: { engine: 'rolecall', ...(story.appVersion ? { version: story.appVersion } : {}), format: 'rolecall-story' },
        },
        warnings: story.warnings,
      };
    } catch (e) {
      if (e instanceof StoryImportError) throw new Refusal('invalid_params', `${file}: ${e.message}`);
      throw e;
    }
  }
  try {
    const st = parseStChat(bytes);
    return {
      chat: {
        entries: st.entries,
        ...(st.created !== undefined ? { created: st.created } : {}),
        ...(st.userName !== undefined ? { userName: st.userName } : {}),
        ...(st.characterName !== undefined ? { characterName: st.characterName } : {}),
        source: { engine: st.source, format: 'st-chat-jsonl' },
      },
      warnings: st.warnings,
    };
  } catch (e) {
    if (e instanceof StChatError) throw new Refusal('invalid_params', `${file}: ${e.message}`);
    throw e;
  }
}

// ---- replayed (D-251): the run ------------------------------------------------------------------

/** The session id the replay's in-memory header carries (never a file). */
const REPLAY_SESSION = 'explain';
/** The fixed epoch of a chat with no dates (parseStChat counts on from it). */
const EPOCH = '1970-01-01T00:00:00.000Z';
/** The policy's engine (run.source.engine equal to it: the trace shows what that engine sends). */
const POLICY_ENGINE = 'sillytavern';

/**
 * An answer's seed in a replay (D-251): the run seed folded to 32 bits, then mixed with the answer's
 * path index: splitmix32((fold + index) mod 2^32), fold = splitmix32((splitmix32(lo) ^ hi) mod 2^32).
 * The low half is mixed before the high half joins it, so seeds with equal halves (2^64 − 1,
 * 2^32 + 1) do not all fold to 0's sequence, as a plain lo ^ hi would.
 */
export function replaySeed(runSeed: bigint, index: number): number {
  const lo = Number(runSeed & 0xffffffffn);
  const hi = Number((runSeed >> 32n) & 0xffffffffn);
  const fold = splitmix32((splitmix32(lo) ^ hi) >>> 0);
  return splitmix32((fold + index) >>> 0);
}

export interface ReplayOptions extends TurnChoice<number> {
  /** The run seed, a u64 (--seed; default 0). */
  seed?: bigint;
  /** The context window (--window); else the preset's max context, else the engine's default. */
  window?: number;
  /**
   * The engine that wrote the chat (--source-engine), when the file's own signs do not say it
   * (D-262): run.source.engine. Anything but 'sillytavern' adds replay.policy_differs_from_source.
   */
  sourceEngine?: string;
  /** TEST SEAM: an answer's seed by path index instead of replaySeed (the live seeds of the same chat). */
  seedOf?: (index: number) => number;
  /** The counter (default o200k, as the engine's). */
  counter?: TokenCounter;
}

/** The connection a replay builds for: never called, only its caps (the window) matter. */
function replayConnection(window: number): Connection {
  return {
    id: 'replay',
    provider: {
      stream: () => {
        throw new Error('the explain replay sends nothing');
      },
    },
    caps: { ...SCRIPT_CAPS, contextLength: window },
    origin: 'replay:',
    local: false,
  };
}

/**
 * run.source of a replay (D-262) and its note: the chat's own source, or the engine --source-engine
 * names (the format stays the file's); replay.policy_differs_from_source when the engine is not the
 * policy's.
 */
function replaySource(chat: ReplayChat, named: string | undefined): { source: TraceSource; findings: LoadFinding[] } {
  const source: TraceSource =
    named === undefined || named === chat.source.engine ? chat.source : { engine: named, ...(chat.source.format !== undefined ? { format: chat.source.format } : {}) };
  if (source.engine === POLICY_ENGINE) return { source, findings: [] };
  const who =
    source.engine === 'unknown'
      ? 'The chat file has none of SillyTavern\'s own signs, so another engine may have written it'
      : `The chat was written by ${source.engine}, not SillyTavern`;
  return {
    source,
    findings: [
      {
        diagnostic: {
          code: 'replay.policy_differs_from_source',
          severity: 'warning',
          message: `${who}: this trace shows what SillyTavern's rules (as rp-core follows them) would send, not what the source engine sent.`,
          data: { source: source.engine, policy: TRACE_POLICY },
        },
      },
    ],
  };
}

/**
 * The window, reserve and lore budget a replayed request has, as buildRequest computes them (the
 * route's window shrunk by the preset and the config, the reply reserve from the narrator's and the
 * preset's max_tokens, the lore share of the rest; the Compendium is off in file mode): run.settings
 * of a replay that built no turn. test/explain/replay.test.ts checks it against a built turn's.
 */
function replayRoom(primary: Route, preset: Preset, config: SessionConfig): TurnSettings {
  const window = contextWindow({
    caps: primary.caps,
    local: primary.conn.local,
    preset,
    ...(config.window !== undefined ? { configWindow: config.window } : {}),
  });
  const limits = replyLimits(config.roles.narrator, preset.samplers);
  const maxOutput = tokenLimit(primary.caps.maxOutput);
  const wanted = limits.maxTokens !== undefined && maxOutput !== undefined ? Math.min(limits.maxTokens, maxOutput) : (limits.maxTokens ?? maxOutput);
  const reserve = replyReserve(window, wanted);
  return { window, reserve, budget: loreBudget(window, reserve) };
}

/**
 * Replay a chat turn by turn and explain its answers (run.mode "replayed"). `turn` is the path index
 * of an assistant answer; a greeting or a user message is refused (not_found). Every answer up to the
 * last one asked for is rebuilt, since each one's fires feed the next one's timers.
 */
export function explainReplayed(inputs: ReplayInputs, opts: ReplayOptions = {}): ExplainOutcome {
  const withText = opts.withText === true;
  const counter = opts.counter ?? defaultCounter();
  const runSeed = opts.seed ?? 0n;
  if (runSeed < 0n || runSeed > 0xffffffffffffffffn) return { ok: false, code: 'invalid_params', message: 'the seed must be an unsigned 64-bit integer' };
  if (opts.window !== undefined && !(Number.isSafeInteger(opts.window) && opts.window > 0)) {
    return { ok: false, code: 'invalid_params', message: 'the window must be a positive integer' };
  }
  const named = opts.sourceEngine?.trim();
  if (named === '') return { ok: false, code: 'invalid_params', message: 'the source engine must be a non-empty name' };
  const seedOf = opts.seedOf ?? ((index: number) => replaySeed(runSeed, index));

  // --window wins over the preset's max context (which may only shrink a window), so it goes.
  let preset = inputs.preset;
  if (opts.window !== undefined && preset.context?.maxContext !== undefined) {
    const { maxContext: _dropped, ...context } = preset.context;
    preset = { ...preset, context };
  }
  const config = mergePatch<SessionConfig>(DEFAULT_SESSION_CONFIG, {
    lorebooks: inputs.books.map((b) => b.key),
    // D-251: file mode runs with the Compendium off, so every entry of every book is lore.
    compendium: { enabled: false },
  });
  const header: SessionHeader = {
    t: 'session',
    v: 1,
    id: REPLAY_SESSION,
    created: inputs.chat.created ?? EPOCH,
    cast: { character: inputs.character, persona: inputs.persona },
    config,
  };
  const entries = inputs.chat.entries.map((e, i) => ({ ...e, seq: i + 1 }) as Entry);
  const tree = buildTree(entries);
  const head = foldView(header, entries, tree, { library: EMPTY_SEED });
  const path = head.path;
  const library: SessionLibrary = { sources: inputs.books, notices: [], seed: EMPTY_SEED };
  // The replay has no model caps: --window, else the preset's own max context (contextWindow only lets
  // a preset shrink the model's window, so the model's is set to it), else the engine's default.
  const presetWindow = inputs.preset.context?.maxContext;
  const window0 =
    opts.window ?? (typeof presetWindow === 'number' && Number.isFinite(presetWindow) && presetWindow > 0 ? Math.floor(presetWindow) : DEFAULT_REMOTE_WINDOW);
  const primary = routeTo(replayConnection(window0), 'replay');

  const answers: { index: number; id: string }[] = [];
  path.forEach((m, index) => {
    if (m.role === 'assistant' && m.parent !== null && m.gen?.kind === 'model') answers.push({ index, id: m.id });
  });
  const chosen = pick(answers, opts, (a, n) => a.index === n, (n) => `message ${n}`);
  if (!chosen.ok) return chosen;
  const wanted = new Set(chosen.picked.map((a) => a.index));
  const lastWanted = Math.max(...wanted);
  const listAll = many(opts);

  const gIndex = greetingIndex(path);
  const greeting = gIndex !== undefined ? { greetingIndex: gIndex } : {};
  const sim: PathView['fires'] = [];
  const items: Explained[] = [];
  const skipped: ExplainSkip[] = [];
  // With `previous`: how to explain the last answer before the asked one that could be built.
  let previous: (() => Explained) | undefined;
  for (const a of answers) {
    if (a.index > lastWanted) break;
    const m = path[a.index]!;
    const upTo = m.parent!;
    const seed = seedOf(a.index) >>> 0;
    // The chat up to the message answered, with the fires simulated so far in place of the stored
    // ones (an imported chat has none): pathFires stamps them by their place on this path.
    const view: PathView = { ...foldViewAt(header, tree, upTo, { library: EMPTY_SEED }), fires: [...sim] };
    const built = buildRequest({
      home: '',
      sessionId: REPLAY_SESSION,
      header,
      tree,
      view,
      plan: { kind: 'reply', upTo, primary, binding: config.roles.narrator, preset, config },
      seed,
      now: tree.msgs.get(m.id)?.ts ?? EPOCH,
      timeZone: 'UTC',
      counter,
      placements: [],
      library,
      explain: true,
      tokenFactor: 1,
    });
    if (!built.ok) {
      // As live: a turn whose request cannot be built never ran, so it fired nothing.
      if (wanted.has(a.index)) {
        const code = built.code === 'shape_failed' ? 'assemble_failed' : built.code;
        if (!listAll) return { ok: false, code, message: built.message };
        skipped.push({ index: a.index, messageId: a.id, reason: `its request cannot be built (${built.code}: ${built.message})` });
        items.push({
          turn: unavailableTurn({
            index: a.index,
            messageId: a.id,
            chatLength: chatLengthAt(view, upTo),
            generation: 'normal',
            ...greeting,
            seed,
            diagnostic: unbuildable(code, built.message),
          }),
        });
      }
      continue;
    }
    const sent = traceForSent(built.asm.trace, built.shaped.messages, built.shaped.prefill);
    // What a live turn commits: the accepted entries, unsent ones included (they fired), cut ones not.
    if (sent.lore.fired.length > 0) sim.push({ msgId: m.id, fired: sent.lore.fired, ...(sent.loreNames ? { names: sent.loreNames } : {}) });
    const explain = (): Explained => {
      const read = booksRead(header, library, config, built.view);
      const input = turnInput({ built, sent, upTo }, { index: a.index, messageId: a.id, generation: 'normal', ...greeting, seed }, read, config, counter, withText);
      return {
        turn: buildTraceTurn(input),
        books: traceBooks(read.sources, built.asm.trace.loreHashes, { routedFrom: read.routedFrom, shadowed: read.shadowed }),
        shadowed: read.shadowed,
        settings: { window: built.window, reserve: built.reserve, budget: sent.lore.budget },
      };
    };
    if (wanted.has(a.index)) items.push(explain());
    else if (opts.previous && !listAll) previous = explain;
  }
  const { source, findings: sourceFindings } = replaySource(inputs.chat, named);
  const base: RunBase = {
    mode: 'replayed',
    seed: runSeed.toString(),
    counter,
    includesText: withText,
    source,
    findings: [...inputs.findings, ...sourceFindings],
    settings: { time_zone: 'UTC', speaker_names: 'cast', chat_author_note: false, chat_books: false },
    idle: () => ({ ...idleBooks(header, library, config, head), settings: replayRoom(primary, preset, config) }),
    firstTurn: {
      code: 'replay.simulated_seed',
      severity: 'info',
      message: `The chat has no seeds: each answer's seed is derived from the run seed ${runSeed} and its path index.`,
    },
  };
  return outcome(base, items, skipped, previous?.());
}
