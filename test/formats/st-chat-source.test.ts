// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// D-262: who wrote an ST-format chat. SillyTavern's own signs make it 'sillytavern'; a file another
// tool wrote in the same format has none and is 'unknown'. Made-up chats only.

import { describe, expect, test } from 'bun:test';
import { parseStChat, stChatSigns, stChatSource } from '../../src/formats/st-chat.ts';
import { jsonl } from './load-fixtures.ts';

type Rec = Record<string, unknown>;

/** Another tool's export: real names in the header, an ISO create_date, empty extras, no ST bookkeeping. */
const OTHER_HEADER: Rec = { user_name: 'Ash', character_name: 'Wren', create_date: '2026-02-03T04:05:06.789Z', chat_metadata: {} };
const OTHER_ROWS: Rec[] = [
  { name: 'Wren', is_user: false, is_system: false, mes: 'Evening.', send_date: '2026-02-03T04:05:07.000Z', extra: {} },
  { name: 'Ash', is_user: true, is_system: false, mes: 'Hello.', send_date: '2026-02-03T04:05:08.000Z', extra: {} },
  { name: 'Wren', is_user: false, is_system: false, mes: 'Hi.', send_date: '2026-02-03T04:05:09.000Z', extra: {}, swipes: ['Hi.', 'Hey.'], swipe_id: 0 },
];

/** SillyTavern's own file: "unused" names, integrity, and an answer with its generation bookkeeping. */
const ST_HEADER: Rec = { chat_metadata: { integrity: 'd3b0c9a4-1111-4222-8333-944455556666', chat_id_hash: 123456789 }, user_name: 'unused', character_name: 'unused' };
const ST_ROWS: Rec[] = [
  { name: 'Wren', is_user: false, mes: 'Evening.', send_date: '2026-02-03T04:05:07.000Z', extra: {} },
  { name: 'Ash', is_user: true, mes: 'Hello.', send_date: '2026-02-03T04:05:08.000Z', extra: {} },
  {
    name: 'Wren',
    is_user: false,
    mes: 'Hi.',
    send_date: '2026-02-03T04:05:09.000Z',
    gen_started: '2026-02-03T04:05:08.500Z',
    gen_finished: '2026-02-03T04:05:09.000Z',
    extra: { api: 'openai', model: 'some-model' },
    swipes: ['Hi.'],
    swipe_id: 0,
    swipe_info: [{ send_date: '2026-02-03T04:05:09.000Z', extra: {} }],
  },
];

describe('stChatSource', () => {
  test("another tool's ST-format file is unknown: no sign (an ISO send_date is no sign)", () => {
    expect(stChatSigns(OTHER_HEADER, OTHER_ROWS)).toEqual([]);
    expect(stChatSource({ header: OTHER_HEADER, rows: OTHER_ROWS })).toBe('unknown');
    expect(stChatSource(jsonl([OTHER_HEADER, ...OTHER_ROWS]))).toBe('unknown');
  });

  test("SillyTavern's file: every sign found, in a fixed order", () => {
    expect(stChatSigns(ST_HEADER, ST_ROWS)).toEqual(['chat_metadata.integrity', 'chat_metadata.chat_id_hash', 'unused names', 'extra.api', 'extra.model', 'gen_started', 'swipe_info']);
    expect(stChatSource({ header: ST_HEADER, rows: ST_ROWS })).toBe('sillytavern');
  });

  test('any one sign is enough', () => {
    const one: [string, Rec, Rec[]][] = [
      ['chat_metadata.integrity', { ...OTHER_HEADER, chat_metadata: { integrity: 'abc' } }, OTHER_ROWS],
      ['chat_metadata.chat_id_hash', { ...OTHER_HEADER, chat_metadata: { chat_id_hash: 42 } }, OTHER_ROWS],
      ['unused names', { ...OTHER_HEADER, user_name: 'unused', character_name: 'unused' }, OTHER_ROWS],
      ['create_date', { ...OTHER_HEADER, create_date: '2024-5-12@18h03m22s' }, OTHER_ROWS],
      ['extra.api', OTHER_HEADER, [...OTHER_ROWS, { name: 'Wren', is_user: false, mes: 'x', extra: { api: 'claude' } }]],
      ['extra.model', OTHER_HEADER, [...OTHER_ROWS, { name: 'Wren', is_user: false, mes: 'x', extra: { model: 'm' } }]],
      ['gen_started', OTHER_HEADER, [...OTHER_ROWS, { name: 'Wren', is_user: false, mes: 'x', gen_started: '2026-02-03T04:05:08.000Z' }]],
      ['swipe_info', OTHER_HEADER, [...OTHER_ROWS, { name: 'Wren', is_user: false, mes: 'x', swipe_info: [] }]],
    ];
    for (const [sign, header, rows] of one) {
      expect(stChatSigns(header, rows)).toEqual([sign]);
      expect(stChatSource({ header, rows })).toBe('sillytavern');
    }
  });

  test("only one name 'unused', or the user's own row with ST bookkeeping, is no sign", () => {
    expect(stChatSource({ header: { ...OTHER_HEADER, user_name: 'unused' }, rows: OTHER_ROWS })).toBe('unknown');
    expect(stChatSource({ header: OTHER_HEADER, rows: [...OTHER_ROWS, { name: 'Ash', is_user: true, mes: 'x', extra: { api: 'openai' } }] })).toBe('unknown');
  });

  test('raw bytes: lines that are not JSON objects are passed over', () => {
    const text = `${JSON.stringify(ST_HEADER)}\nnot json\n[1,2]\n${JSON.stringify(OTHER_ROWS[0])}\n`;
    expect(stChatSource(text)).toBe('sillytavern');
    expect(stChatSource('')).toBe('unknown');
  });

  test('parseStChat carries the verdict and its signs', () => {
    const st = parseStChat(jsonl([ST_HEADER, ...ST_ROWS]));
    expect(st.source).toBe('sillytavern');
    expect(st.signs).toContain('chat_metadata.integrity');
    const other = parseStChat(jsonl([OTHER_HEADER, ...OTHER_ROWS]));
    expect(other.source).toBe('unknown');
    expect(other.signs).toEqual([]);
  });
});
