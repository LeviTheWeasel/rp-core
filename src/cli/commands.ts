// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The non-turn subcommands: `init` (M1b), `new`, `import`, `sessions`, `show` (ARCHITECTURE.md §12.3,
// §13, §15 M1a/M1b/M2, D-72). M2: `import` takes presets and world info too, `new` takes --preset and
// --lore. `import` of a RoleCall story export (.rolecall zip) goes to import-story.ts (D-185). `sessions` and `show` never take the session lock: they read the journal
// with readSessionFile/listSessions and fold it themselves, so they work while another process runs a
// turn. The price is that they never recover anything (recovery only runs on a locked open), so
// `show` says so when the journal has turns without a closing line.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { basename } from 'node:path';
import { Engine } from '../engine/engine.ts';
import type { EngineHandle, EngineOptions, SessionHandle } from '../engine/api.ts';
import { CONFIG_TEMPLATE, configPath } from '../config/config.ts';
import { openTurns } from '../engine/recover.ts';
import { loadLibrary } from '../engine/request.ts';
import { parseModelRef } from '../engine/route.ts';
import { systemClock } from '../engine/system.ts';
import { importCard, importFile, ImportError } from '../formats/import.ts';
import { storyArchive } from '../formats/rolecall-archive.ts';
import { StoryImportError } from '../formats/rolecall-import.ts';
import { loadFromLibrary } from '../formats/library.ts';
import { validateCharacter, validatePersona, type Character, type ImportWarning, type Persona } from '../formats/native.ts';
import type { DeepPartial, Entry, SessionConfig } from '../session/entries.ts';
import { currentConfig, foldView, mergePatch } from '../session/fold.ts';
import { DEFAULT_LOCK_TTL_MS, isLockStale, listSessions, readLock, readSessionFile, SessionNotFoundError } from '../session/log.ts';
import { UsageError } from './args.ts';
import { cmdImportStory } from './import-story.ts';
import { cmdImportStChat } from './import-st-chat.ts';
import { parseStChat, StChatError } from '../formats/st-chat.ts';
import type { Io } from './io.ts';
import { EXIT } from './oneshot.ts';
import { addLoreId, RefError, resolveLoreRef, resolvePresetRef, type Resolved } from './refs.ts';
import { messageText, renderPath, renderSessions } from './render.ts';
import { connectionProblem, engineOptions, type Runtime } from './runtime.ts';

/** A failure the user can fix (bad input file, missing session): one stderr line, exit 1. */
export class CliError extends Error {
  readonly exitCode: number;
  constructor(message: string, exitCode: number = EXIT.error) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
  }
}

const errMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function warn(io: Io, warnings: readonly ImportWarning[]): void {
  for (const w of warnings) io.err.write(`rp-core: warning: ${w.message}${w.path ? ` (${w.path})` : ''}\n`);
}

function readJsonFile(file: string, what: string): unknown {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    throw new CliError(`cannot read ${what} ${file}: ${errMessage(e)}`);
  }
  try {
    return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown;
  } catch (e) {
    throw new CliError(`${what} ${file} is not valid JSON: ${errMessage(e)}`);
  }
}

// ---- init ----------------------------------------------------------------------------------------

/**
 * `rp-core init`: write the starter config.toml (CONFIG_TEMPLATE) into the home unless one is there.
 * Never overwrites: the file is created exclusively, so even a race with an editor cannot clobber it.
 */
export function cmdInit(a: { home: string; json: boolean; io: Io }): number {
  const path = configPath(a.home);
  let created = false;
  try {
    mkdirSync(a.home, { recursive: true });
    writeFileSync(path, CONFIG_TEMPLATE, { flag: 'wx' });
    created = true;
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== 'EEXIST') throw new CliError(`cannot write ${path}: ${errMessage(e)}`);
  }
  if (a.json) {
    a.io.out.write(`${JSON.stringify({ path, created })}\n`);
    return EXIT.done;
  }
  a.io.out.write(`${path}\n`);
  if (created) {
    a.io.err.write(
      `rp-core: wrote a starter config to ${path}\n` +
        'rp-core: next: edit [connections] and [roles] narrator, check the server with `rp-core probe <connection>`,\n' +
        'rp-core: then `rp-core new --card <file> --model <connection>:<model>`\n',
    );
  } else {
    a.io.err.write(`rp-core: ${path} already exists; left as it is (init never overwrites)\n`);
  }
  return EXIT.done;
}

// ---- import --------------------------------------------------------------------------------------

export interface ImportArgs {
  home: string;
  file: string;
  as?: string;
  json: boolean;
  io: Io;
  /** RoleCall story exports only (D-185): --chat, --model, --compendium, --dry-run, --new, --keep-raw. */
  story?: { chat?: string; model?: string; compendium?: string; dryRun?: boolean; fresh?: boolean; keepRaw?: boolean };
  /** SillyTavern .jsonl: the already imported card, and an optional persona file. */
  st?: { card?: string; persona?: string };
  /** config.toml, loaded when a story is imported (its session defaults, the --model check). */
  rt?: () => Runtime;
}

/** The story-only flags given, as the user typed them. */
function storyFlags(story: ImportArgs['story']): string[] {
  if (!story) return [];
  return [
    ...(story.chat !== undefined ? ['--chat'] : []),
    ...(story.model !== undefined ? ['--model'] : []),
    ...(story.compendium !== undefined ? ['--compendium'] : []),
    ...(story.dryRun ? ['--dry-run'] : []),
    ...(story.fresh ? ['--new'] : []),
    ...(story.keepRaw ? ['--keep-raw'] : []),
  ];
}

/**
 * `rp-core import <file> [--as name]`: detect, convert, save to the library [D-72]. A RoleCall story
 * export (a .rolecall zip) is routed to the story importer first: library items and sessions (D-185).
 */
export async function cmdImport(a: ImportArgs): Promise<number> {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(a.file);
  } catch (e) {
    // Before the story flags are looked at: a path that cannot be read is the problem, not the flags.
    throw new CliError(`import failed: cannot read ${a.file}: ${errMessage(e)}`);
  }
  const story = storyArchive(bytes);
  if (story && 'error' in story) throw new CliError(`import failed: ${basename(a.file)}: ${story.error}`);
  if (story) {
    if (a.st?.card !== undefined || a.st?.persona !== undefined) throw new UsageError('--card and --persona are only for a SillyTavern chat export (.jsonl)', 'import');
    try {
      return await cmdImportStory({
        home: a.home,
        file: a.file,
        zip: story.zip,
        ...(a.story?.chat !== undefined ? { chat: a.story.chat } : {}),
        ...(a.story?.model !== undefined ? { model: a.story.model } : {}),
        ...(a.story?.compendium !== undefined ? { compendium: a.story.compendium } : {}),
        dryRun: a.story?.dryRun === true,
        fresh: a.story?.fresh === true,
        keepRaw: a.story?.keepRaw === true,
        ...(a.as !== undefined ? { as: a.as } : {}),
        json: a.json,
        io: a.io,
        ...(a.rt ? { rt: a.rt() } : {}),
      });
    } catch (e) {
      if (e instanceof StoryImportError) throw new CliError(`import failed: ${e.message}`);
      throw e;
    }
  }
  if (a.file.toLowerCase().endsWith('.jsonl')) {
    if (a.story?.chat !== undefined || a.story?.compendium !== undefined || a.story?.keepRaw) {
      throw new UsageError('--chat, --compendium and --keep-raw are only for a RoleCall story export (.rolecall zip)', 'import');
    }
    try {
      const chat = parseStChat(bytes);
      if (!a.st?.card) throw new UsageError('--card <library id> is required for a SillyTavern chat export', 'import');
      return cmdImportStChat({ home: a.home, file: a.file, chat, card: a.st.card, ...(a.st.persona ? { persona: a.st.persona } : {}), ...(a.story?.model ? { model: a.story.model } : {}), ...(a.as ? { as: a.as } : {}), dryRun: a.story?.dryRun === true, fresh: a.story?.fresh === true, json: a.json, io: a.io, ...(a.rt ? { rt: a.rt() } : {}) });
    } catch (e) {
      if (e instanceof StChatError) throw new CliError(`import failed: ${e.message}`);
      throw e;
    }
  }
  if (a.st?.card !== undefined || a.st?.persona !== undefined) throw new UsageError('--card and --persona are only for a SillyTavern chat export (.jsonl)', 'import');
  const only = storyFlags(a.story);
  if (only.length > 0) throw new UsageError(`${only.join(', ')}: only for a RoleCall story export (a .rolecall zip)`, 'import');
  let r: ReturnType<typeof importFile>;
  try {
    r = importFile(a.home, a.file, a.as !== undefined ? { as: a.as } : undefined);
  } catch (e) {
    if (e instanceof ImportError) throw new CliError(`import failed: ${e.message}`);
    throw e;
  }
  if (a.json) {
    a.io.out.write(`${JSON.stringify({ kind: r.kind, id: r.id, path: r.path, name: r.value.name, warnings: r.warnings })}\n`);
  } else {
    warn(a.io, r.warnings);
    a.io.out.write(`${r.id}\n`);
    a.io.err.write(`rp-core: imported ${r.kind} "${r.value.name}" as ${r.path}\n`);
    const use = USE_HINT[r.kind];
    if (use) a.io.err.write(`rp-core: hint: ${use(r.id)}\n`);
  }
  return EXIT.done;
}

/** How to use what was imported. */
const USE_HINT: Partial<Record<string, (id: string) => string>> = {
  preset: (id) => `/preset ${id} in the chat, or rp-core new --preset ${id}`,
  lorebook: (id) => `/lore add ${id} in the chat, or rp-core new --lore ${id}`,
};

// ---- new -----------------------------------------------------------------------------------------

export interface NewArgs {
  home: string;
  card: string;
  persona?: string;
  model?: string;
  /** The narrator binding's maxTokens (the reply limit; else the preset's, else the §11 reserve). */
  maxTokens?: number;
  /** M2: the session's preset: 'builtin', a library id or an ST preset file (imported first). */
  preset?: string;
  /** M2: the session's lorebooks: library ids or world info / character_book files (imported first). */
  lore?: string[];
  title?: string;
  json: boolean;
  io: Io;
  /**
   * config.toml and its connections (M1b): new sessions start from config.sessionDefaults, and a
   * --model connection must exist there unless --provider overrides every role. Absent: no config.
   */
  rt?: Runtime;
  /** Open the REPL on the new session instead of printing its id (a terminal, no --json/--no-chat). */
  chat?: (engine: EngineHandle, session: SessionHandle) => Promise<number>;
  /** The command the "reopens it" hint names when `chat` runs (default 'chat'; `new --tui` says 'tui'). */
  reopen?: 'chat' | 'tui';
  engine?: Partial<EngineOptions>;
}

/** --card is a file (imported into the library) or, when no such file exists, a library id. */
function resolveCard(a: NewArgs): { character: Character; warnings: ImportWarning[]; libraryId: string; imported: boolean } {
  if (existsSync(a.card)) {
    try {
      const r = importCard(a.home, a.card);
      return { character: r.value, warnings: r.warnings, libraryId: r.id, imported: true };
    } catch (e) {
      if (e instanceof ImportError) throw new CliError(`cannot use the card: ${e.message}`);
      throw e;
    }
  }
  let raw: unknown = null;
  try {
    raw = loadFromLibrary(a.home, 'characters', a.card);
  } catch (e) {
    // An id that could never name a library file is just "not found" here.
    if (!(e instanceof Error) || !e.message.startsWith('invalid library id')) throw new CliError(errMessage(e));
  }
  if (raw === null) throw new CliError(`no card file and no library character named ${JSON.stringify(a.card)}`);
  const v = validateCharacter(raw);
  if (!v.ok) {
    const first = v.errors[0];
    throw new CliError(`library character ${a.card} is invalid (${first?.path || '(root)'}: ${first?.message})`);
  }
  return { character: v.value, warnings: [], libraryId: a.card, imported: false };
}

function resolvePersona(home: string, file: string): Persona {
  const raw = existsSync(file) ? readJsonFile(file, 'persona') : loadFromLibraryForPersona(home, file);
  const v = validatePersona(raw);
  if (!v.ok) {
    const why = v.errors.map((e) => `${e.path || '(root)'}: ${e.message}`).join('; ');
    throw new CliError(`persona ${file} is invalid: ${why}`);
  }
  return v.value;
}

function loadFromLibraryForPersona(home: string, id: string): unknown {
  try {
    const value = loadFromLibrary(home, 'personas', id);
    if (value === null) throw new CliError(`no persona file and no library persona named ${JSON.stringify(id)}`);
    return value;
  } catch (e) {
    if (e instanceof CliError) throw e;
    throw new CliError(errMessage(e));
  }
}

/** Greeting roots as stored (macros expanded), in file order. */
function greetingsOf(entries: readonly Entry[]): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  for (const e of entries) {
    if (e.t === 'msg' && e.parent === null && e.gen?.kind === 'greeting') out.push({ id: e.id, text: messageText({ blocks: e.blocks ?? [] }) });
  }
  return out;
}

/**
 * The new session's config: config.toml's defaults, then --model / --max-tokens on the narrator.
 * A --model connection is checked against config.toml unless --provider overrides every role.
 */
function newSessionConfig(a: NewArgs): DeepPartial<SessionConfig> | undefined {
  let config: DeepPartial<SessionConfig> | undefined = a.rt && Object.keys(a.rt.config.sessionDefaults).length > 0 ? a.rt.config.sessionDefaults : undefined;
  const narrator: { conn?: string; model?: string; maxTokens?: number } = {};
  if (a.model !== undefined) {
    const ref = parseModelRef(a.model);
    if (!ref) throw new UsageError(`--model must be conn:model, got ${JSON.stringify(a.model)}`, 'new');
    if (a.rt && !a.rt.provider) {
      const problem = connectionProblem(a.rt, ref.conn);
      if (problem) throw new UsageError(`--model ${a.model}: ${problem}`, 'new');
    }
    narrator.conn = ref.conn;
    narrator.model = ref.model;
  }
  if (a.maxTokens !== undefined) narrator.maxTokens = a.maxTokens;
  if (Object.keys(narrator).length > 0) config = mergePatch<DeepPartial<SessionConfig>>(config ?? {}, { roles: { narrator } });
  return config;
}

/** A --preset / --lore ref resolved (a file imported, its warnings and the import said on stderr). */
function useRef<T>(a: NewArgs, flag: string, resolve: () => Resolved<T>): Resolved<T> {
  let r: Resolved<T>;
  try {
    r = resolve();
  } catch (e) {
    if (e instanceof RefError) throw new CliError(`${flag}: ${e.message}`);
    throw e;
  }
  if (r.imported) {
    warn(a.io, r.imported.warnings);
    a.io.err.write(`rp-core: imported ${r.imported.file} as ${r.imported.path}\n`);
  }
  return r;
}

/** --preset and --lore on top of the config (books deduplicated, in the order given). */
function withPresetAndLore(a: NewArgs, config: DeepPartial<SessionConfig> | undefined): DeepPartial<SessionConfig> | undefined {
  const patch: DeepPartial<SessionConfig> = {};
  if (a.preset !== undefined) patch.preset = useRef(a, '--preset', () => resolvePresetRef(a.home, a.preset!)).id;
  if (a.lore && a.lore.length > 0) {
    let ids: string[] = [];
    for (const ref of a.lore) {
      const r = useRef(a, '--lore', () => resolveLoreRef(a.home, ref));
      // A world is read once by name: a later book with the same name takes the earlier one's place.
      const next = addLoreId(a.home, ids, r.id, r.value.name);
      if (next.replaced !== undefined) a.io.err.write(`rp-core: --lore ${r.id} "${r.value.name.trim()}" replaces ${next.replaced} (same name; a world is read once by name)\n`);
      ids = next.ids;
    }
    patch.lorebooks = ids;
  }
  return Object.keys(patch).length > 0 ? mergePatch<DeepPartial<SessionConfig>>(config ?? {}, patch) : config;
}

/** `rp-core new --card <file>`: import the card, create the session, print its id (or open the REPL). */
export async function cmdNew(a: NewArgs): Promise<number> {
  const base = newSessionConfig(a);
  const persona = a.persona !== undefined ? resolvePersona(a.home, a.persona) : undefined;
  const config = withPresetAndLore(a, base);
  const card = resolveCard(a);
  warn(a.io, card.warnings);

  // M5b (ruling H): without the chat that follows, `new` is a one-shot: its lane is 'manual'.
  const engine = await Engine.open({ ...a.engine, ...(a.rt ? engineOptions(a.rt) : {}), home: a.home, ...(a.chat ? {} : { lane: 'manual' as const }) });
  let sessionId: string;
  let title: string | undefined;
  /** Set once the REPL owns the engine (runChat closes it when the REPL ends). */
  let handedOver = false;
  try {
    const session = engine.createSession({
      character: card.character,
      ...(persona ? { persona } : {}),
      ...(config ? { config } : {}),
      ...(a.title !== undefined ? { title: a.title } : {}),
    });
    sessionId = session.id;
    title = session.header().title;
    if (a.chat) {
      const how = card.imported ? `card imported as library character ${card.libraryId}` : `library character ${card.libraryId}`;
      a.io.err.write(`rp-core: created session ${sessionId} (${how}); \`rp-core ${a.reopen ?? 'chat'} ${sessionId}\` reopens it\n`);
      handedOver = true;
      return await a.chat(engine, session);
    }
    await session.close();
  } finally {
    if (!handedOver) await engine.close();
  }
  const greetings = greetingsOf(readSessionFile(a.home, sessionId).entries);

  if (a.json) {
    a.io.out.write(`${JSON.stringify({ sessionId, title: title ?? null, greetings })}\n`);
  } else {
    a.io.out.write(`${sessionId}\n`);
    const how = card.imported ? `card imported as library character ${card.libraryId}` : `library character ${card.libraryId}`;
    const n = greetings.length;
    const extra = [
      ...(config?.preset !== undefined ? [`preset ${config.preset}`] : []),
      ...(config?.lorebooks && config.lorebooks.length > 0 ? [`lorebooks ${config.lorebooks.join(', ')}`] : []),
    ];
    a.io.err.write(`rp-core: created session ${sessionId} "${title ?? ''}" with ${n} greeting${n === 1 ? '' : 's'} (${[how, ...extra].join('; ')})\n`);
  }
  return EXIT.done;
}

// ---- sessions / show -----------------------------------------------------------------------------

export function cmdSessions(a: { home: string; json: boolean; io: Io }): number {
  const rows = listSessions(a.home);
  if (a.json) a.io.out.write(`${JSON.stringify(rows)}\n`);
  else if (rows.length === 0) a.io.err.write(`rp-core: no sessions in ${a.home}\n`);
  else a.io.out.write(renderSessions(rows));
  return EXIT.done;
}

/**
 * What to tell the user about turns with no closing line. A live lock means a turn is running in
 * another process right now; otherwise the turns were interrupted and wait for recovery.
 */
export function unclosedTurnsHint(home: string, id: string, entries: readonly Entry[]): string | null {
  const open = openTurns(entries);
  if (open.length === 0) return null;
  const lock = readLock(home, id);
  if (lock && !isLockStale(lock, systemClock(), DEFAULT_LOCK_TTL_MS, hostname())) {
    return `a turn is running in process ${lock.pid} on ${lock.host}; its answer appears when it ends`;
  }
  const held = open.filter((t) => t.held).length;
  const crashed = open.length - held;
  const parts: string[] = [];
  if (crashed > 0) {
    const chars = open.filter((t) => !t.held).reduce((n, t) => n + t.text.length, 0);
    parts.push(
      `${crashed} interrupted turn${crashed === 1 ? '' : 's'} (${chars} chars of partial text) not shown yet: ` +
        'the next `rp-core send` on this session recovers them, keeping partial text marked [interrupted]',
    );
  }
  if (held > 0) parts.push(`${held} answer${held === 1 ? '' : 's'} held by a conflict await a decision`);
  return parts.join('; ');
}

/** `rp-core show <session>`: the active path, without the lock. */
export function cmdShow(a: { home: string; id: string; json: boolean; io: Io }): number {
  let file: ReturnType<typeof readSessionFile>;
  try {
    file = readSessionFile(a.home, a.id);
  } catch (e) {
    if (e instanceof SessionNotFoundError) throw new CliError(`no session ${a.id} in ${a.home}`);
    throw e;
  }
  for (const n of file.notices) a.io.err.write(`rp-core: warning: ${n.message}${n.line ? ` (line ${n.line})` : ''}\n`);
  // Folded as an open session folds it (its library seed included, D-141), so whatever this view
  // numbers carries the handles /memory gives the same entries.
  const seed = loadLibrary(a.home, currentConfig(file.header, file.entries), file.header.cast).seed;
  const view = foldView(file.header, file.entries, undefined, { library: seed });
  if (a.json) a.io.out.write(`${JSON.stringify(view.path)}\n`);
  else a.io.out.write(renderPath(view, file.header));
  const hint = unclosedTurnsHint(a.home, a.id, file.entries);
  if (hint) a.io.err.write(`rp-core: hint: ${hint}\n`);
  return EXIT.done;
}
