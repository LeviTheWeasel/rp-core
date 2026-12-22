// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// D-261: the importers' warnings carry `data` (the facts their messages state in prose) for explain's
// run.diagnostics, and every message stays exactly as printed before (stderr is unchanged byte for
// byte). Made-up inputs (load-fixtures.ts); the expected messages are the texts rp-core printed
// before `data` existed.

import { describe, expect, test } from 'bun:test';
import { parseCardObject } from '../../src/formats/card.ts';
import { parseStChat } from '../../src/formats/st-chat.ts';
import { stPresetToPreset } from '../../src/formats/st-preset.ts';
import { characterBookToLoreBook, worldInfoToLoreBook } from '../../src/formats/st-worldinfo.ts';
import { CARD, CHAT_LINES, jsonl, PRESET, PRESET_RC_EXPORT, PRESET_RC_SIGNS, WORLD, WORLD_DEPTH_ONLY } from './load-fixtures.ts';

describe('book scan settings (not_honoured): one warning, one data item per field', () => {
  test('both fields: the text names both, data.fields holds each with the value applied instead', () => {
    expect(worldInfoToLoreBook(WORLD, 'x').warnings).toEqual([
      { code: 'unknown_field', path: 'mood', message: 'unknown book field "mood" kept in extras', data: { field: 'mood' } },
      {
        code: 'not_honoured',
        path: 'scan_depth',
        message:
          "the book's scan_depth 4 and recursive_scanning false are ignored by SillyTavern, which scans every world at its global depth 2 with recursion on; rp-core does the same (kept in extras)",
        data: {
          fields: [
            { field: 'scan_depth', value: 4, used: 2 },
            { field: 'recursive_scanning', value: false, used: true },
          ],
        },
      },
      { code: 'unknown_field', path: 'entries.*.glow', message: 'unknown field "glow" kept in extras (2 entries)', data: { field: 'glow' } },
    ]);
  });

  test('one field: the singular text, one data item', () => {
    expect(worldInfoToLoreBook(WORLD_DEPTH_ONLY, 'x').warnings).toEqual([
      {
        code: 'not_honoured',
        path: 'scan_depth',
        message:
          "the book's scan_depth 6 is ignored by SillyTavern, which scans every world at its global depth 2 with recursion on; rp-core does the same (kept in extras)",
        data: { fields: [{ field: 'scan_depth', value: 6, used: 2 }] },
      },
    ]);
  });

  test("a card's embedded book: the same warning under its prefix; settings SillyTavern would apply say nothing", () => {
    const book = { name: 'Embedded', scan_depth: 3, entries: [{ keys: ['a'], content: 'a' }] };
    const w = characterBookToLoreBook(book, 'x').warnings.find((x) => x.code === 'not_honoured');
    expect(w?.data).toEqual({ fields: [{ field: 'scan_depth', value: 3, used: 2 }] });
    const quiet = characterBookToLoreBook({ ...book, scan_depth: 2, recursive_scanning: true }, 'x').warnings;
    expect(quiet.some((x) => x.code === 'not_honoured')).toBe(false);
  });
});

describe('unknown_field: data.field names the key kept in extras', () => {
  test('a card: data, extension and envelope keys', () => {
    expect(parseCardObject(CARD).warnings).toEqual([
      { code: 'unknown_field', path: 'data.sparkle', message: 'unknown card field "sparkle" kept in extras', data: { field: 'sparkle' } },
      { code: 'unknown_field', path: 'data.extensions.my_tool', message: 'unknown extension "my_tool" kept in extras', data: { field: 'my_tool' } },
      { code: 'unknown_field', path: 'exporter', message: 'unknown envelope field "exporter" kept in extras.envelope', data: { field: 'exporter' } },
    ]);
  });
});

describe('a preset: unknown macros, unknown fields, RoleCall rules', () => {
  test('one unknown_macro per name and place (folded blocks keep one data), unknown fields named', () => {
    expect(stPresetToPreset(PRESET, 'x').warnings).toEqual([
      { code: 'unknown_macro', path: 'assistant_prefill', message: '{{weather}} is not an rp-core macro; it is sent as literal text', data: { macro: 'weather' } },
      { code: 'unknown_field', path: 'flavour', message: 'unknown preset field "flavour" kept in extras', data: { field: 'flavour' } },
      { code: 'unknown_field', path: 'prompts[0].shade', message: 'unknown prompt field "shade" kept in extras', data: { field: 'shade' } },
      { code: 'unknown_macro', path: 'prompts[*].content', message: '{{weather}} is not an rp-core macro; it is sent as literal text (2 blocks)', data: { macro: 'weather' } },
      { code: 'unknown_macro', path: 'prompts[1].content', message: '{{tide}} is not an rp-core macro; it is sent as literal text', data: { macro: 'tide' } },
    ]);
  });

  test('rc_export: rules rolecall, with the shifted depths and the pins', () => {
    const w = stPresetToPreset(PRESET_RC_EXPORT, 'x').warnings.find((x) => x.code === 'rc_export');
    expect(w).toEqual({
      code: 'rc_export',
      path: 'extensions.rolecall',
      message:
        "RoleCall export: read with RoleCall's rules (in-chat depths +1 on 1 block(s), 0 top/bottom pin(s) in injection_order, lore and persona always on, numeric {{random}} rewritten)",
      data: { rules: 'rolecall', depth_shifted: 1, pins: 0 },
    });
  });

  test('rc_signs: rules rolecall, partial, with the prompts kept', () => {
    expect(stPresetToPreset(PRESET_RC_SIGNS, 'x').warnings).toEqual([
      {
        code: 'rc_signs',
        path: 'prompts',
        message:
          'the file carries RoleCall signs (prompt_post_processing, {{message_history}}): its custom prompts are sent as RoleCall sends them; SillyTavern would not send 1 of them (system_prompt not false)',
        data: { rules: 'rolecall', partial: true, kept: 1 },
      },
    ]);
  });

  test('warnings with nothing to add carry no data', () => {
    for (const w of stPresetToPreset(PRESET_RC_EXPORT, 'x').warnings) if (w.code !== 'rc_export') expect(w.data).toBeUndefined();
  });
});

describe("the SillyTavern chat's warnings: codes, data, today's text", () => {
  test('each with its code; the messages are the strings printed before', () => {
    expect(parseStChat(jsonl(CHAT_LINES)).warnings).toEqual([
      { code: 'chat_version_added', path: 'line 3', message: 'line 3: mes was not among swipes; kept it as another version', data: { line: 3 } },
      { code: 'chat_row_skipped', path: 'line 4', message: 'line 4: empty message skipped', data: { line: 4 } },
      { code: 'chat_hidden', path: '$', message: '1 hidden version(s) excluded from the model context, as in SillyTavern', data: { count: 1 } },
      { code: 'chat_media_dropped', path: '$', message: 'media and file attachments are not carried; message text is kept' },
    ]);
  });

  test('a clean chat has none', () => {
    expect(parseStChat(jsonl(CHAT_LINES.slice(0, 3).map((l, i) => (i === 2 ? { ...l, swipes: undefined, swipe_id: undefined } : l)))).warnings).toEqual([]);
  });
});
