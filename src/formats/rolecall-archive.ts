// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// RoleCall's `.rolecall` story export as an archive, and its chat as a chat to replay. Pure: the
// caller reads the file; nothing here writes or reads a clock.
// - storyArchive: a ZIP with a manifest.json at its top is a story export (D-185); storyMembers its
//   members for parseStory (story.jsonl, a copy of the rest, is never inflated); chatFaults the chat
//   folders parseStory could not read, for a refusal's reasons.
// - readStoryChat: one chat of the story (the main one by default) for `explain --chat
//   <story>.rolecall` (D-262): its messages as `rp-core import` would write them (every version, the
//   head), the active path with speakers, times and texts, the app version that exported it. A group
//   story is refused, as a group SillyTavern chat is.

import { createHash } from 'node:crypto';
import type { EntryInput } from '../session/entries.ts';
import type { ImportWarning } from './native.ts';
import { chooseChats, rcIsoTime, StoryImportError } from './rolecall-import.ts';
import { chatMessages, parseStory, personaFromRow, type StoryBundle, type StoryChat, type StoryMember } from './rolecall-story.ts';
import { isRecord, nonBlank } from './wire.ts';
import { isZip, openZip, ZipError, type ZipArchive } from './zip.ts';

const errMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/**
 * A ZIP that holds a manifest.json: the story importer takes it (D-185), whatever the manifest says
 * (parseStory names a manifest of another format). null: not a ZIP. `error`: a ZIP that cannot be
 * read, or one without a manifest at its top (said in plain words: no other archive is imported).
 */
export function storyArchive(bytes: Uint8Array): { zip: ZipArchive } | { error: string } | null {
  if (!isZip(bytes)) return null;
  let zip: ZipArchive;
  try {
    zip = openZip(bytes);
  } catch (e) {
    return { error: `not a readable ZIP archive (${errMessage(e)})` };
  }
  if (zip.has('manifest.json')) return { zip };
  const nested = zip.entries.find((e) => !e.dir && e.name.endsWith('/manifest.json'));
  const inside = nested ? ` (one is inside ${nested.name.slice(0, -'manifest.json'.length)}: the archive was repacked)` : '';
  return {
    error: `a ZIP archive with no manifest.json at its top${inside}; the only archive rp-core imports is a RoleCall story export, which has one: import the .rolecall file as RoleCall exported it`,
  };
}

/** The archive's members on demand, for parseStory: story.jsonl (the same data again) is never inflated. */
export function* storyMembers(zip: ZipArchive): Generator<StoryMember> {
  for (const e of zip.entries) if (!e.dir && e.name !== 'story.jsonl') yield { name: e.name, data: zip.read(e.name) };
}

/**
 * Why no chat folder of the zip could be read, when the parser found none (robust#6): the three
 * faults its chat reading refuses — no chat.json, not a JSON object (or not JSON), no id.
 */
export function chatFaults(zip: ZipArchive): string[] {
  const dirs = new Set<string>();
  for (const e of zip.entries) {
    const parts = e.name.split('/');
    if (!e.dir && parts.length === 3 && parts[0] === 'chats') dirs.add(`chats/${parts[1]}`);
  }
  const out: string[] = [];
  for (const dir of [...dirs].sort()) {
    const at = `${dir}/chat.json`;
    if (!zip.has(at)) {
      out.push(`${dir}: no chat.json`);
      continue;
    }
    try {
      const v = JSON.parse(zip.text(at)) as unknown;
      if (!isRecord(v)) out.push(`${at}: not a JSON object`);
      else if (!((typeof v.id === 'string' && v.id.trim() !== '') || (typeof v.id === 'number' && Number.isFinite(v.id)))) out.push(`${at}: the chat has no id`);
    } catch (e) {
      out.push(`${at}: ${e instanceof SyntaxError ? `not valid JSON (${e.message})` : errMessage(e)}`);
    }
  }
  return out;
}

// ---- readStoryChat ---------------------------------------------------------------------------------

/** One message of the active path, oldest first. */
export interface StoryPathMessage {
  /** The active version's id: the `msg` entry's id in `entries`. */
  id: string;
  /** RoleCall's message id (`m_<index>` when the line has none). */
  rcId: string;
  role: 'user' | 'assistant';
  /** The speaker as the story names them: the line's own name, else the persona's or the character's. */
  name: string;
  /** ISO time: the version's, else the message's, else the time before it + 1 ms. */
  ts: string;
  /** The visible text (reasoning blocks left out), RoleCall's name macros written out. */
  text: string;
  /** The first message, when it is the character's. */
  greeting: boolean;
}

/** One chat of a RoleCall story, read for a replay. */
export interface StoryChatRead {
  format: 'rolecall-story';
  /** manifest.app_version: the RoleCall build that exported the story. */
  appVersion?: string;
  exportedAt?: string;
  chatId: string;
  /** sha256 of the whole file, hex. */
  hash: string;
  /** The story's character card name (the assistant's speaker). */
  characterName: string;
  /** The persona's name, "User" without one (as RoleCall and `rp-core import` name it). */
  userName: string;
  /** The chat's creation time, else its first message's. */
  created: string;
  /**
   * The entries `rp-core import` writes for the chat, without the Director's records: every version's
   * `msg` (parents first), a `hide` per message RoleCall hid, a `head` when the newest version is not
   * the active one. The active path ends at that head.
   */
  entries: EntryInput[];
  /** The active path, oldest first. */
  path: StoryPathMessage[];
  messages: number;
  versions: number;
  hidden: number;
  /** Notes about this chat and the export as a whole (not about the card, persona, preset or books). */
  warnings: ImportWarning[];
}

export interface ReadStoryChatOptions {
  /** 'main' (default) or one chat id prefix. */
  chat?: string;
}

/** An id-like value: a non-blank string, or a finite number as text (rolecall-story's rule). */
function idOf(v: unknown): string | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return nonBlank(v)?.trim();
}

/** Speaker fields a message line may carry: a value of its own names the speaker. */
const SPEAKER_KEYS = ['name', 'speaker_name', 'character_name', 'speaker_id', 'character_id'] as const;

/**
 * The signs that a story has more than one character speaking: more than one character in
 * `characters/` (a card's `.png`, `.json` and `.raw.json` are one), a manifest `character_ids` list
 * naming more than one, or assistant lines whose speaker fields name more than one speaker.
 */
function groupSigns(zip: ZipArchive, chat: StoryChat): string[] {
  const signs: string[] = [];
  const cards = new Set<string>();
  for (const e of zip.entries) {
    const parts = e.name.split('/');
    if (e.dir || parts.length !== 2 || parts[0] !== 'characters') continue;
    const base = parts[1]!.replace(/\.raw\.json$/i, '').replace(/\.(?:png|json)$/i, '');
    if (base !== parts[1]) cards.add(base);
  }
  if (cards.size > 1) signs.push(`${plural(cards.size, 'character')} in the export`);
  try {
    const mf = JSON.parse(zip.text('manifest.json')) as unknown;
    const ids = isRecord(mf) && Array.isArray(mf.character_ids) ? new Set(mf.character_ids.map(idOf).filter((x) => x !== undefined)) : new Set();
    if (ids.size > 1) signs.push(`the manifest lists ${plural(ids.size, 'character')}`);
  } catch {
    // parseStory read the manifest already; an unreadable one was refused there.
  }
  for (const key of SPEAKER_KEYS) {
    const speakers = new Set(chat.messages.filter((m) => m.role === 'assistant' || m.is_user === false).map((m) => idOf(m[key])).filter((x) => x !== undefined));
    if (speakers.size > 1) {
      signs.push(`${plural(speakers.size, 'speaker')} in the chat's ${key}`);
      break;
    }
  }
  return signs;
}

/** A line's own speaker name, when it has one. */
function lineName(line: Readonly<Record<string, unknown>> | undefined, role: 'user' | 'assistant'): string | undefined {
  if (!line) return undefined;
  const own = role === 'assistant' ? line.character_name : line.persona_name;
  return nonBlank(line.name)?.trim() ?? nonBlank(line.speaker_name)?.trim() ?? nonBlank(own)?.trim();
}

/** The story's notes about the chat `dir` or the export as a whole. */
const aboutChat = (w: ImportWarning, dir: string): boolean => w.path === 'manifest.json' || w.path === 'chats' || w.path === dir || w.path.startsWith(`${dir}/`);

/**
 * A RoleCall story export → one chat to replay (D-262). Throws StoryImportError, one line for the
 * user, when the bytes are no story export, the export has no readable card or no such chat, the
 * chat has no message, or the story is a group story.
 */
export function readStoryChat(bytes: Uint8Array, opts: ReadStoryChatOptions = {}): StoryChatRead {
  const archive = storyArchive(bytes);
  if (archive === null) throw new StoryImportError('not a RoleCall story export (not a ZIP archive)');
  if ('error' in archive) throw new StoryImportError(archive.error);
  const zip = archive.zip;
  let parsed: ReturnType<typeof parseStory>;
  try {
    parsed = parseStory(storyMembers(zip));
  } catch (e) {
    if (e instanceof ZipError) throw new StoryImportError(e.message);
    throw e;
  }
  if (!parsed.ok) {
    const faults = chatFaults(zip);
    throw new StoryImportError(`${parsed.why}${faults.length > 0 ? ` (${faults.slice(0, 3).join('; ')}${faults.length > 3 ? `; ${faults.length - 3} more` : ''})` : ''}`);
  }
  const bundle: StoryBundle = parsed.value;
  const choice = opts.chat?.trim() || 'main';
  if (choice === 'all' || choice.includes(',')) throw new StoryImportError('a replay reads one chat: main or one chat id prefix');
  const chat = chooseChats(bundle, choice)[0]!;

  const signs = groupSigns(zip, chat);
  if (signs.length > 0) throw new StoryImportError(`group stories are not supported (${signs.join('; ')})`);

  const characterName = bundle.character?.card?.value.name.trim();
  if (!characterName) {
    throw new StoryImportError(bundle.character ? `the character card ${bundle.character.path} cannot be read` : 'the export holds no character card');
  }
  const userName = bundle.persona ? personaFromRow(bundle.persona).value.name : 'User';

  const plan = chatMessages(chat, { names: { user: userName, char: characterName } });
  if (plan.messages.length === 0 || plan.head === null) throw new StoryImportError(`chat ${chat.id.slice(0, 8)} has no message`);

  const entries: EntryInput[] = [...plan.entries];
  const last = plan.entries[plan.entries.length - 1]?.ts ?? '';
  for (const target of plan.hidden) entries.push({ t: 'hide', ts: last, target, hidden: true });
  if (plan.headMove) entries.push({ t: 'head', ts: last, leaf: plan.head });

  // The active path, with each message's own line for its speaker (the first line of an id wins).
  const lines = new Map<string, Readonly<Record<string, unknown>>>();
  chat.messages.forEach((m, pos) => {
    const rcId = idOf(m.message_id) ?? `m_${idOf(m.index) ?? pos}`;
    if (!lines.has(rcId)) lines.set(rcId, m);
  });
  const byId = new Map(plan.entries.map((e) => [e.id, e]));
  const path: StoryPathMessage[] = plan.messages.map((m) => {
    const e = byId.get(m.active)!;
    return {
      id: m.active,
      rcId: m.rcId,
      role: m.role,
      name: lineName(lines.get(m.rcId), m.role) ?? (m.role === 'user' ? userName : characterName),
      ts: e.ts,
      text: (e.blocks ?? []).filter((b) => b.k === 'text').map((b) => (b as { text: string }).text).join(''),
      greeting: e.gen?.kind === 'greeting',
    };
  });

  return {
    format: 'rolecall-story',
    ...(bundle.manifest.appVersion !== undefined ? { appVersion: bundle.manifest.appVersion } : {}),
    ...(bundle.manifest.exportedAt !== undefined ? { exportedAt: bundle.manifest.exportedAt } : {}),
    chatId: chat.id,
    hash: createHash('sha256').update(bytes).digest('hex'),
    characterName,
    userName,
    created: rcIsoTime(chat.createdAt) ?? plan.entries[0]?.ts ?? new Date(0).toISOString(),
    entries,
    path,
    messages: plan.counts.messages,
    versions: plan.counts.versions,
    hidden: plan.hidden.length,
    warnings: [...bundle.warnings.filter((w) => aboutChat(w, chat.dir)), ...plan.warnings],
  };
}
