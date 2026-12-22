// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// D-262: a RoleCall story export read as one chat to replay (readStoryChat), and the archive check
// that moved from cli/ to formats/ (storyArchive). A small made-up story built here; every name,
// id and line is invented.

import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readStoryChat, storyArchive } from '../../src/formats/rolecall-archive.ts';
import { StoryImportError } from '../../src/formats/rolecall-import.ts';
import { writeZip, type ZipInput } from '../rcimport/kit.ts';

type Rec = Record<string, unknown>;

const MAIN = '11111111-aaaa-4aaa-8aaa-000000000001';
const DIR = 'chats/main-11111111';
const T0 = Date.parse('2026-04-01T18:00:00.000Z');
const at = (min: number): number => T0 + min * 60_000;
const iso = (min: number): string => new Date(at(min)).toISOString();

const line = (index: number, role: 'user' | 'assistant', content: string, swipes: string[] = [content], extra: Rec = {}): Rec => ({
  index,
  message_id: `m${index}`,
  role,
  is_user: role === 'user',
  content,
  timestamp: at(index),
  swipes: swipes.map((s, j) => ({ content: s, timestamp: at(index) + j * 1000 })),
  ...extra,
});

const LINES: Rec[] = [
  line(0, 'assistant', 'Evening, {{user}}. The lamps are out.'),
  line(1, 'user', 'Light the pier lamp, {{char}}.'),
  // The active version is the first of two: the newest entry is not the head, so a head entry follows.
  line(2, 'assistant', 'Wren strikes a match.', ['Wren strikes a match.', 'Wren hesitates.']),
];

const CARD = {
  spec: 'chara_card_v3',
  spec_version: '3.0',
  data: { name: 'Wren', description: 'A lamplighter.', first_mes: 'Evening.', extensions: {} },
};

const manifest = (extra: Rec = {}): Rec => ({
  format: 'rolecall-story-zip',
  version: 1,
  exported_at: '2026-04-02T09:00:00.000Z',
  root_chat_id: MAIN,
  main_chat_id: MAIN,
  app_version: '0.0.0-test',
  character_id: 'char-1',
  persona_id: 'persona-1',
  lorebook_ids: [],
  chat_ids: [MAIN],
  failed_chunks: [],
  ...extra,
});

interface StoryOptions {
  manifest?: Rec;
  lines?: Rec[];
  more?: ZipInput[];
  persona?: boolean;
}

function story(o: StoryOptions = {}): Uint8Array {
  const members: ZipInput[] = [
    { name: 'manifest.json', data: JSON.stringify(o.manifest ?? manifest()) },
    { name: 'characters/Wren.json', data: JSON.stringify(CARD) },
    ...(o.persona === false ? [] : [{ name: 'personas/Ash.json', data: JSON.stringify({ id: 'persona-1', name: 'Ash', description: 'A visitor.' }) }]),
    {
      name: `${DIR}/chat.json`,
      data: JSON.stringify({ id: MAIN, parent_chat_id: null, is_main_timeline: true, active_lorebooks: [], config: {}, created_at: '2026-04-01T17:59:00.000Z' }),
    },
    { name: `${DIR}/messages.jsonl`, data: `${(o.lines ?? LINES).map((l) => JSON.stringify(l)).join('\n')}\n` },
    ...(o.more ?? []),
  ];
  return writeZip(members);
}

const refusal = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(StoryImportError);
    return (e as Error).message;
  }
  throw new Error('expected a refusal');
};

describe('readStoryChat', () => {
  test('the main chat: the active path with roles, names, times and texts; the app version', () => {
    const bytes = story();
    const r = readStoryChat(bytes);
    expect(r.format).toBe('rolecall-story');
    expect(r.appVersion).toBe('0.0.0-test');
    expect(r.exportedAt).toBe('2026-04-02T09:00:00.000Z');
    expect(r.chatId).toBe(MAIN);
    expect(r.hash).toBe(createHash('sha256').update(bytes).digest('hex'));
    expect(r.characterName).toBe('Wren');
    expect(r.userName).toBe('Ash');
    expect(r.created).toBe('2026-04-01T17:59:00.000Z');
    expect(r.path.map(({ role, name, ts, text, greeting }) => ({ role, name, ts, text, greeting }))).toEqual([
      { role: 'assistant', name: 'Wren', ts: iso(0), text: 'Evening, Ash. The lamps are out.', greeting: true },
      { role: 'user', name: 'Ash', ts: iso(1), text: 'Light the pier lamp, Wren.', greeting: false },
      { role: 'assistant', name: 'Wren', ts: iso(2), text: 'Wren strikes a match.', greeting: false },
    ]);
    expect(r.path.map((m) => m.rcId)).toEqual(['m0', 'm1', 'm2']);
    expect({ messages: r.messages, versions: r.versions, hidden: r.hidden }).toEqual({ messages: 3, versions: 4, hidden: 0 });
  });

  test("the entries are the import's: every version, parents first, and a head on the active path", () => {
    const r = readStoryChat(story());
    const msgs = r.entries.filter((e) => e.t === 'msg');
    expect(msgs).toHaveLength(4);
    const head = r.entries.at(-1)!;
    expect(head).toMatchObject({ t: 'head', leaf: r.path.at(-1)!.id });
    // The path is the chain of parents from the head.
    const byId = new Map(msgs.map((e) => [e.id, e]));
    const chain: string[] = [];
    for (let id: string | null = r.path.at(-1)!.id; id !== null; id = byId.get(id)!.parent) chain.unshift(id);
    expect(chain).toEqual(r.path.map((m) => m.id));
  });

  test('no persona: the user is "User"; no app version: none given', () => {
    const { app_version: _drop, ...noVersion } = manifest();
    const r = readStoryChat(story({ persona: false, manifest: noVersion }));
    expect(r.userName).toBe('User');
    expect(r.path[1]!.name).toBe('User');
    expect(r.path[0]!.text).toBe('Evening, User. The lamps are out.');
    expect('appVersion' in r).toBe(false);
  });

  test("a line's own speaker name names it", () => {
    const lines = [LINES[0]!, { ...LINES[1]!, name: 'Ash the Visitor' }, LINES[2]!];
    expect(readStoryChat(story({ lines })).path.map((m) => m.name)).toEqual(['Wren', 'Ash the Visitor', 'Wren']);
  });

  test("warnings: the chat's and the export's, not other members'", () => {
    const r = readStoryChat(story({ more: [{ name: 'notes.txt', data: 'x' }] }));
    const codes = r.warnings.map((w) => w.code);
    expect(codes).toContain('rc_hidden_unavailable');
    expect(codes).not.toContain('rc_unknown_member');
  });

  test('a group story is refused, as a group SillyTavern chat is', () => {
    const twoCards = story({ more: [{ name: 'characters/Moss.json', data: JSON.stringify({ ...CARD, data: { ...CARD.data, name: 'Moss' } }) }] });
    expect(refusal(() => readStoryChat(twoCards))).toBe('group stories are not supported (2 characters in the export)');
    expect(refusal(() => readStoryChat(story({ manifest: manifest({ character_ids: ['char-1', 'char-2'] }) })))).toBe(
      'group stories are not supported (the manifest lists 2 characters)',
    );
    const speakers = [LINES[0]!, LINES[1]!, { ...LINES[2]!, character_id: 'char-2' }, line(3, 'assistant', 'More.', ['More.'], { character_id: 'char-1' })];
    expect(refusal(() => readStoryChat(story({ lines: speakers })))).toBe("group stories are not supported (2 speakers in the chat's character_id)");
  });

  test("a card's PNG, JSON and raw row are one character", () => {
    const r = readStoryChat(story({ more: [{ name: 'characters/Wren.raw.json', data: JSON.stringify({ id: 'char-1', name: 'Wren' }) }] }));
    expect(r.characterName).toBe('Wren');
  });

  test('refusals: not a ZIP, no manifest, no card, no message, more than one chat', () => {
    expect(refusal(() => readStoryChat(new TextEncoder().encode('{"user_name":"Ash"}\n')))).toBe('not a RoleCall story export (not a ZIP archive)');
    expect(refusal(() => readStoryChat(writeZip([{ name: 'readme.txt', data: 'x' }])))).toStartWith('a ZIP archive with no manifest.json at its top');
    const noCard = writeZip([
      { name: 'manifest.json', data: JSON.stringify(manifest()) },
      { name: `${DIR}/chat.json`, data: JSON.stringify({ id: MAIN, is_main_timeline: true, config: {} }) },
      { name: `${DIR}/messages.jsonl`, data: `${JSON.stringify(LINES[0])}\n` },
    ]);
    expect(refusal(() => readStoryChat(noCard))).toBe('the export holds no character card');
    expect(refusal(() => readStoryChat(story({ lines: [] })))).toBe('chat 11111111 has no message');
    expect(refusal(() => readStoryChat(story(), { chat: 'all' }))).toBe('a replay reads one chat: main or one chat id prefix');
    expect(refusal(() => readStoryChat(story(), { chat: 'ffff' }))).toStartWith('--chat ffff: no chat of the export');
  });
});

describe('storyArchive (moved from cli/)', () => {
  test('not a ZIP: null; a ZIP with a manifest: the archive; a repacked one: said', () => {
    expect(storyArchive(new TextEncoder().encode('plain'))).toBeNull();
    const ok = storyArchive(story());
    expect(ok !== null && 'zip' in ok).toBe(true);
    const nested = storyArchive(writeZip([{ name: 'inner/manifest.json', data: '{}' }]));
    expect(nested).toEqual({
      error:
        'a ZIP archive with no manifest.json at its top (one is inside inner/: the archive was repacked); the only archive rp-core imports is a RoleCall story export, which has one: import the .rolecall file as RoleCall exported it',
    });
  });
});
