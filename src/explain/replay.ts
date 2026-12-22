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
// Replayed (D-251): a SillyTavern chat file and the card, books, persona and preset it was played
// with, all read by pure converters or read-only library lookups; nothing is created under the home
// (no Engine, no session, no library import). Every assistant answer on the chat's active path is
// rebuilt by buildRequest over the chat folded at the message it answers, with the fires the
// replay simulated for the earlier answers (what a live turn commits: trace.lore.fired of the sent
// request, unsent outlet entries included, cut ones not), so sticky, cooldown and delay run as they
// would have in rp-core. ST chats carry no seeds: each answer's seed is derived from the run seed
// and its path index (replaySeed). The Compendium is off, the token correction is 1 (no samples).

import { statSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NOTES_BOOK_KEY } from '../agents/compendium/notes.ts';
import { EMPTY_SEED } from '../agents/compendium/types.ts';
import { Refusal, type Connection, type RefusalCode } from '../engine/api.ts';
import { routeTo } from '../engine/admit.ts';
import { buildRequest, loadLibrary, requestLorebooks, type SessionLibrary } from '../engine/request.ts';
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
  type LoreBook,
  type Persona,
  type Preset,
  type Validation,
} from '../formats/native.ts';
import { parseStChat, StChatError, type StChat } from '../formats/st-chat.ts';
import { CARD_BOOK_KEY, MAX_RECURSION, PERSONA_BOOK_KEY, type LoreSource } from '../lore/engine.ts';
import { DEFAULT_SCAN_DEPTH } from '../lore/scan.ts';
import { chatLengthAt } from '../lore/timers.ts';
import { budgetUnits, traceForSent } from '../prompt/assemble.ts';
import { DEFAULT_NOTE_DEPTH, DEFAULT_NOTE_ROLE, loreSources, shadowedCastBooks, shadowedSessionBooks } from '../prompt/assemble/lore.ts';
import { DEFAULT_REMOTE_WINDOW, LORE_SHARE, loreBudget } from '../prompt/budget.ts';
import { splitmix32 } from '../prompt/rng.ts';
import { defaultCounter, type TokenCounter } from '../prompt/tokens.ts';
import { SCRIPT_CAPS } from '../providers/scripted.ts';
import { DEFAULT_SESSION_CONFIG, type Entry, type SessionConfig, type SessionHeader, type Trace } from '../session/entries.ts';
import { currentConfig, foldView, foldViewAt, mergePatch } from '../session/fold.ts';
import { readSessionFile, SessionNotFoundError } from '../session/log.ts';
import { buildTree, type TreeIndex } from '../session/tree.ts';
import type { PathView } from '../session/view.ts';
import { buildTrace, buildTraceTurn, mergeBooks, traceBooks, type TraceTurnInput } from './build.ts';
import type { NotePlace } from './map.ts';
import { traceProducer } from './producer.ts';
import type { TraceBook, TraceCost, TraceDiagnostic, TraceDocument, TraceGeneration, TraceTurn } from './types.ts';

/** The read-only engine context explain needs: connections, the home's library, the clock's zone, the counter. */
export type ExplainCtx = PreviewCtx;

/** An answer that is not in the trace, and why (a stderr notice, D-250, D-251). */
export interface ExplainSkip {
  index: number;
  messageId: string;
  reason: string;
}

export type ExplainOutcome =
  | {
      ok: true;
      trace: TraceDocument;
      /** Answers asked for (--all) that could not be explained. */
      skipped: ExplainSkip[];
      /** Notices for stderr (the chat's import warnings, a cast name that differs). */
      notices: string[];
    }
  | { ok: false; code: RefusalCode | 'context_length_exceeded' | 'preset_invalid' | 'assemble_failed'; message: string };

/** Which answers to explain. */
export interface TurnChoice<T> {
  /** One answer; absent with `all` absent: the latest answer on the active path. */
  turn?: T;
  /** Every answer on the active path, oldest first. */
  all?: boolean;
  /** Put each delivered or fired-empty entry's text on its decision. */
  withText?: boolean;
}

// ---- shared ------------------------------------------------------------------------------------

/** Where the author's note sits (note_before / note_after anchors). */
const notePlace = (config: SessionConfig): NotePlace => ({
  depth: config.authorNote?.depth ?? DEFAULT_NOTE_DEPTH,
  role: config.authorNote?.role ?? DEFAULT_NOTE_ROLE,
});

/** run.cost (D-252): the tokenizer rp-core counts with. */
const costOf = (counter: TokenCounter): TraceCost =>
  counter.id === 'chars' ? { method: 'chars' } : { method: 'tokenizer', tokenizer: counter.id };

/** A bound book the lore run did not read, and the book of the same name it read instead. */
interface Shadowed {
  key: string;
  by: string;
}

/**
 * The books a request's lore run read, as it read them, how many Compendium entries were routed
 * out of them first (D-142, D-249), and the bound books it left out because another book of the
 * same name stands in for them (a world is read once by name, as in ST). The same functions
 * buildRequest and assemble call.
 */
function booksRead(header: SessionHeader, library: SessionLibrary, config: SessionConfig, view: PathView): { sources: LoreSource[]; routed: number; shadowed: Shadowed[] } {
  const read = requestLorebooks(library, config, view);
  const sources = loreSources(header.cast, read.lorebooks);
  const keys = new Set(sources.map((s) => s.key));
  let routed = 0;
  library.sources.forEach((s, i) => {
    const r = read.routed[i];
    if (r !== undefined && r !== s && keys.has(s.key)) routed += s.book.entries.length - r.book.entries.length;
  });
  // As loreSources decides it: session books first, then the persona's and the card's own books.
  const books = read.lorebooks.filter((s) => s.key !== NOTES_BOOK_KEY);
  const session = shadowedSessionBooks(books);
  const own = shadowedCastBooks(header.cast, books.filter((s) => !session.has(s.key)));
  const shadowed: Shadowed[] = [
    ...(header.cast.persona?.book && own.persona !== undefined ? [{ key: PERSONA_BOOK_KEY, by: own.persona }] : []),
    ...(header.cast.character.book && own.card !== undefined ? [{ key: CARD_BOOK_KEY, by: own.card }] : []),
    ...[...session].map(([key, by]) => ({ key, by })),
  ];
  return { sources, routed, shadowed };
}

/**
 * accounting.book_shadowed: a bound book with no decisions on the turn, because a book of the same
 * name was read in its place. Complete accounting covers the books read; this says which binding
 * the user gave is not among them, and why (feedback: the spec has no place for it).
 */
function shadowDiagnostics(shadowed: readonly Shadowed[]): TraceDiagnostic[] {
  return shadowed.map(({ key, by }) => ({
    code: 'accounting.book_shadowed',
    severity: 'info',
    message: `Book ${key} was not read: ${by} has the same name and is read in its place (a world is read once by name, as in SillyTavern), so ${key}'s entries have no decision here.`,
  }));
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
  books: { sources: LoreSource[]; routed: number; shadowed: readonly Shadowed[] },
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
    ...(books.routed > 0 ? { routed: books.routed } : {}),
    ...(books.shadowed.length > 0 ? { diagnostics: shadowDiagnostics(books.shadowed) } : {}),
    withText,
  };
}

/** What one explained turn adds to run.settings: its token correction, lore budget and the books it read. */
interface TurnSettings {
  index: number;
  factor: number;
  budget: number;
  sources: readonly LoreSource[];
}

/**
 * A setting as resolved over the run (D-252): the value when every item agrees, else a map under
 * `<key>_by_<what>` (the scalar left out, since no one value is true). No items: the default.
 */
function resolved<T>(key: string, by: string, items: readonly (readonly [string, T])[], fallback: T): Record<string, unknown> {
  const first = items[0];
  if (first === undefined) return { [key]: fallback };
  if (items.every(([, v]) => v === first[1])) return { [key]: first[1] };
  return { [`${key}_by_${by}`]: Object.fromEntries(items) };
}

/** run.settings (D-251, D-252): the effective settings as the turns resolved them. */
function settingsOf(window: number, reserve: number, turns: readonly TurnSettings[]): Record<string, unknown> {
  const last = turns.at(-1)?.factor ?? 1;
  const differ = turns.some((s) => s.factor !== last);
  // Scan depth and recursion are per book (an entry may still override its depth): each binding once,
  // at its first reading, as the engine resolves them (book value, else the default).
  const books = new Map<string, LoreSource['book']>();
  for (const t of turns) for (const s of t.sources) if (!books.has(s.key)) books.set(s.key, s.book);
  const bookList = [...books];
  // A budget is JSON only when finite (turn.budget.limit says null for none).
  const budgets = turns.map((t) => [String(t.index), Number.isFinite(t.budget) && t.budget >= 0 ? t.budget : null] as const);
  const lastBudget = budgets.at(-1)?.[1];
  return {
    window,
    reserve,
    // The token correction the budget units carry (D-50); per turn when the turns differ (feedback).
    token_scale: last,
    ...(differ ? { token_scale_by_turn: Object.fromEntries(turns.map((s) => [String(s.index), s.factor])) } : {}),
    // The lore budget the turns had (the newest turn's; per turn when they differ, as token_scale).
    budget: lastBudget === undefined ? loreBudget(window, reserve) : lastBudget,
    ...(budgets.some(([, b]) => b !== lastBudget) ? { budget_by_turn: Object.fromEntries(budgets) } : {}),
    budget_share: LORE_SHARE,
    ...resolved('scan_depth', 'book', bookList.map(([k, b]) => [k, b.scanDepth ?? DEFAULT_SCAN_DEPTH] as const), DEFAULT_SCAN_DEPTH),
    include_names: true,
    ...resolved('recursion', 'book', bookList.map(([k, b]) => [k, b.recursive ?? true] as const), true),
    max_recursion: MAX_RECURSION,
  };
}

/** The answers a choice picks among the explainable ones (by path index), or why none. */
function pick<T>(
  answers: readonly { index: number; id: string }[],
  choice: TurnChoice<T>,
  match: (a: { index: number; id: string }, turn: T) => boolean,
  what: (turn: T) => string,
): { ok: true; picked: { index: number; id: string }[] } | { ok: false; code: 'not_found'; message: string } {
  if (choice.all) return { ok: true, picked: [...answers] };
  if (choice.turn !== undefined) {
    const turn = choice.turn;
    const a = answers.find((x) => match(x, turn));
    return a ? { ok: true, picked: [a] } : { ok: false, code: 'not_found', message: `${what(turn)} is not a model answer on the active path` };
  }
  const last = answers.at(-1);
  return last ? { ok: true, picked: [last] } : { ok: false, code: 'not_found', message: 'there is no model answer on the active path yet' };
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
  };
}

/**
 * Explain past answers of a session (run.mode "recorded"). `turn` is a full message id (the CLI
 * resolves a prefix first). An answer without a stored trace (imported) or extended with Continue
 * cannot be rebuilt: refused by `turn`, skipped by `all`. A request that cannot be built today (the window shrank) is the same.
 */
export function explainRecorded(ctx: ExplainCtx, s: RecordedSession, choice: TurnChoice<string> = {}): ExplainOutcome {
  const withText = choice.withText === true;
  const path = s.view.path;
  // Every model answer on the path, traced or not: a traceless one is named when it is refused or skipped.
  const answers: { index: number; id: string }[] = [];
  path.forEach((m, index) => {
    if (m.role === 'assistant' && m.parent !== null && m.gen?.kind === 'model') answers.push({ index, id: m.id });
  });
  const chosen = pick(answers, choice, (a, id) => a.id === id, (id) => `message ${id}`);
  if (!chosen.ok) return chosen;
  const skipped: ExplainSkip[] = [];
  const turns: TraceTurn[] = [];
  const books: TraceBook[][] = [];
  const scales: TurnSettings[] = [];
  let window: { window: number; reserve: number } | undefined;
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
  for (const a of chosen.picked) {
    const stored = s.tree.msgs.get(a.id)?.trace;
    // A continued answer keeps its reply's trace, but its text also carries what the continue's own
    // lore scan sent, and that scan cannot be rebuilt (D-250): explaining the reply alone would
    // pass for the whole answer's lore.
    const continued = (s.tree.edits.get(a.id) ?? []).some((e) => e.reason === 'continue');
    if (!stored || continued) {
      const reason = !stored
        ? 'it has no stored trace (imported, not generated by rp-core), so its request cannot be rebuilt'
        : "it was extended with Continue, and the continue's own lore scan cannot be rebuilt";
      if (!choice.all) return { ok: false, code: 'not_found', message: `message ${a.id}: ${reason}` };
      skipped.push({ index: a.index, messageId: a.id, reason });
      continue;
    }
    let core: ReturnType<typeof previewRequest>;
    try {
      core = previewRequest(source, { turn: a.id, explain: true });
    } catch (e) {
      // Admission refused today's inputs (no narrator connection, a missing preset): no turn can be rebuilt.
      if (e instanceof Refusal) return { ok: false, code: e.code, message: e.message };
      throw e;
    }
    if (!core.ok) {
      if (!choice.all) return core;
      skipped.push({ index: a.index, messageId: a.id, reason: `its request cannot be built today (${core.code}: ${core.message})` });
      continue;
    }
    const read = booksRead(s.header, s.library, s.config, core.built.view);
    const cause = core.notices.find((n) => n.code === 'preview_inputs_changed')?.message;
    const input = turnInput(
      { built: core.built, sent: core.sent, upTo: core.plan.upTo },
      {
        index: a.index,
        messageId: a.id,
        generation: core.plan.kind === 'swipe' ? 'swipe' : 'normal',
        ...(gIndex !== undefined ? { greetingIndex: gIndex } : {}),
        seed: stored.seed,
      },
      read,
      s.config,
      ctx.counter,
      withText,
    );
    turns.push(
      buildTraceTurn({
        ...input,
        recomputed: true,
        stored: { fired: stored.lore.fired, ...(stored.lore.unsent ? { unsent: stored.lore.unsent } : {}), ...(cause ? { cause } : {}) },
      }),
    );
    books.push(traceBooks(read.sources, core.built.asm.trace.loreHashes));
    scales.push({ index: a.index, factor: core.built.asm.loreUse?.factor ?? core.built.tokenFactor, budget: core.sent.lore.budget, sources: read.sources });
    window ??= { window: core.built.window, reserve: core.built.reserve };
  }
  const trace = buildTrace(
    traceProducer(),
    {
      mode: 'recorded',
      // A recorded run has no run seed; each turn carries its stored seed (feedback).
      seed: '0',
      books: mergeBooks(books),
      cost: costOf(ctx.counter),
      ...(window ? { settings: settingsOf(window.window, window.reserve, scales) } : {}),
      includes_text: withText,
    },
    turns,
  );
  return { ok: true, trace, skipped, notices: [...s.notices] };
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
  /** The SillyTavern chat export (.jsonl). */
  chat: string;
  /** For `~/` in refs. */
  env?: Record<string, string | undefined>;
}

/** What a file-mode run reads, all in memory. */
export interface ReplayInputs {
  character: Character;
  persona: Persona;
  /** The lorebooks with their binding keys (a library id, or canonicalId of a file book's name). */
  books: LoreSource[];
  preset: Preset;
  chat: StChat;
  /** Import warnings worth a stderr line. */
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
const looksLikePath = (ref: string): boolean => /[/\\]/.test(ref) || /\.(json|png|jsonl)$/i.test(ref);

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
 * for a file the library name the import would give it (canonicalId of its name).
 */
function readRef<T>(
  home: string,
  ref: string,
  kind: ImportedKind,
  dir: LibraryKind,
  validate: (v: unknown) => Validation<T>,
  env: Record<string, string | undefined>,
  notices: string[],
): { key: string; value: T; file: boolean } {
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
    for (const w of r.warnings) notices.push(`${typed}: ${w.message}`);
    return { key: canonicalId(r.name), value: v.value, file: true };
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
  return { key: typed, value: v.value, file: false };
}

/**
 * Read a file-mode run's inputs, writing nothing (D-251). A missing file or library id is
 * Refusal not_found, anything unreadable or invalid Refusal invalid_params.
 */
export function readReplayInputs(refs: ReplayRefs): ReplayInputs {
  const env = refs.env ?? {};
  const notices: string[] = [];
  const character = readRef(refs.home, refs.card, 'character', 'characters', validateCharacter, env, notices).value;

  // Binding keys: a library id as is; a file book under the id an import would give it, with the
  // import's numeric suffix when an earlier book of this run took that id (D-249).
  const books: LoreSource[] = [];
  const taken = new Set<string>();
  for (const ref of refs.lore ?? []) {
    const r = readRef<LoreBook>(refs.home, ref, 'lorebook', 'lorebooks', validateLoreBook, env, notices);
    let key = r.key;
    if (r.file) for (let n = 2; taken.has(key); n++) key = `${r.key}-${n}`;
    else if (taken.has(key)) continue; // the same library book twice is read once, as loadLorebooks does
    taken.add(key);
    books.push({ key, book: r.value });
  }

  const preset =
    refs.preset === undefined || refs.preset.trim() === 'builtin'
      ? BUILTIN_PRESET
      : readRef(refs.home, refs.preset, 'preset', 'presets', validatePreset, env, notices).value;

  const chat = readChat(expandHome(refs.chat.trim(), env));
  notices.push(...chat.warnings.map((w) => `chat: ${w}`));

  let persona: Persona = { name: chat.userName ?? 'User', description: '' };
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
  }
  if (chat.characterName !== undefined && chat.characterName !== character.name) {
    notices.push(`the chat was played with "${chat.characterName}", the card is "${character.name}": the scan names each answer by the card's name`);
  }
  return { character, persona, books, preset, chat, notices };
}

function readChat(file: string): StChat {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(file);
  } catch (e) {
    throw new Refusal('not_found', `cannot read the chat ${file}: ${errText(e)}`);
  }
  try {
    return parseStChat(bytes);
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
 * Replay a SillyTavern chat turn by turn and explain its answers (run.mode "replayed"). `turn` is
 * the path index of an assistant answer; a greeting or a user message is refused (not_found). Every
 * answer up to the last one asked for is rebuilt, since each one's fires feed the next one's timers.
 */
export function explainReplayed(inputs: ReplayInputs, opts: ReplayOptions = {}): ExplainOutcome {
  const withText = opts.withText === true;
  const counter = opts.counter ?? defaultCounter();
  const runSeed = opts.seed ?? 0n;
  if (runSeed < 0n || runSeed > 0xffffffffffffffffn) return { ok: false, code: 'invalid_params', message: 'the seed must be an unsigned 64-bit integer' };
  if (opts.window !== undefined && !(Number.isSafeInteger(opts.window) && opts.window > 0)) {
    return { ok: false, code: 'invalid_params', message: 'the window must be a positive integer' };
  }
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
  const path = foldView(header, entries, tree, { library: EMPTY_SEED }).path;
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

  const gIndex = greetingIndex(path);
  const sim: PathView['fires'] = [];
  const turns: TraceTurn[] = [];
  const books: TraceBook[][] = [];
  const scales: TurnSettings[] = [];
  const skipped: ExplainSkip[] = [];
  let window: { window: number; reserve: number } | undefined;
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
        if (!opts.all) return { ok: false, code: built.code === 'shape_failed' ? 'assemble_failed' : built.code, message: built.message };
        skipped.push({ index: a.index, messageId: a.id, reason: `its request cannot be built (${built.code}: ${built.message})` });
      }
      continue;
    }
    const sent = traceForSent(built.asm.trace, built.shaped.messages, built.shaped.prefill);
    // What a live turn commits: the accepted entries, unsent ones included (they fired), cut ones not.
    if (sent.lore.fired.length > 0) sim.push({ msgId: m.id, fired: sent.lore.fired, ...(sent.loreNames ? { names: sent.loreNames } : {}) });
    if (!wanted.has(a.index)) continue;
    const read = booksRead(header, library, config, built.view);
    const diagnostics: TraceDiagnostic[] =
      turns.length === 0
        ? [
            {
              code: 'replay.simulated_seed',
              severity: 'info',
              message: `The chat has no seeds: each answer's seed is derived from the run seed ${runSeed} and its path index.`,
            },
          ]
        : [];
    const input = turnInput(
      { built, sent, upTo },
      { index: a.index, messageId: a.id, generation: 'normal', ...(gIndex !== undefined ? { greetingIndex: gIndex } : {}), seed },
      read,
      config,
      counter,
      withText,
    );
    turns.push(buildTraceTurn({ ...input, diagnostics: [...diagnostics, ...(input.diagnostics ?? [])] }));
    books.push(traceBooks(read.sources, built.asm.trace.loreHashes));
    scales.push({ index: a.index, factor: built.asm.loreUse?.factor ?? built.tokenFactor, budget: sent.lore.budget, sources: read.sources });
    window ??= { window: built.window, reserve: built.reserve };
  }
  const trace = buildTrace(
    traceProducer(),
    {
      mode: 'replayed',
      seed: runSeed.toString(),
      books: mergeBooks(books),
      cost: costOf(counter),
      ...(window ? { settings: settingsOf(window.window, window.reserve, scales) } : {}),
      includes_text: withText,
    },
    turns,
  );
  return { ok: true, trace, skipped, notices: [...inputs.notices] };
}
