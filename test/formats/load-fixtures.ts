// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Made-up inputs for the load-warning tests (D-261): a world, a card, three presets and a chat, each
// with something the importers say about. Plain objects, so the same inputs can be read by any build.

/** An ST world whose own scan settings SillyTavern ignores, with unknown book and entry keys. */
export const WORLD = {
  name: 'Lantern Cove',
  scan_depth: 4,
  recursive_scanning: false,
  mood: 'calm',
  entries: {
    '0': { uid: 0, key: ['lamp'], content: 'The lamp burns blue.', comment: 'Lamp', glow: true },
    '1': { uid: 1, key: ['pier'], content: 'The pier creaks.', comment: 'Pier', glow: true },
  },
};

/** One ignored scan setting: the warning's singular form. */
export const WORLD_DEPTH_ONLY = { name: 'Fog Shelf', scan_depth: 6, entries: { '0': { uid: 0, key: ['fog'], content: 'Fog.' } } };

/** A V2 card with an unknown data field, an unknown extension and an unknown envelope field. */
export const CARD = {
  spec: 'chara_card_v2',
  spec_version: '2.0',
  exporter: 'some-tool',
  data: {
    name: 'Wren',
    description: 'A lamplighter.',
    first_mes: 'Evening.',
    sparkle: 3,
    extensions: { my_tool: { on: true } },
  },
};

/** An ST preset with unknown macros (one in two blocks), an unknown field and an unknown prompt field. */
export const PRESET = {
  name: 'Cove preset',
  flavour: 'salt',
  assistant_prefill: 'It is {{weather}} today.',
  prompts: [
    { identifier: 'main', name: 'Main', role: 'system', content: 'Write as {{char}}. Weather: {{weather}}.', shade: 'blue' },
    { identifier: 'jailbreak', name: 'Post', role: 'system', content: 'Tide: {{tide}}. Weather: {{weather}}.' },
    { identifier: 'chatHistory', name: 'Chat History', system_prompt: true, marker: true },
  ],
  prompt_order: [
    {
      character_id: 100001,
      order: [
        { identifier: 'main', enabled: true },
        { identifier: 'chatHistory', enabled: true },
        { identifier: 'jailbreak', enabled: true },
      ],
    },
  ],
};

/** A RoleCall preset export (extensions.rolecall): read with RoleCall's rules. */
export const PRESET_RC_EXPORT = {
  name: 'Cove export',
  extensions: { rolecall: {} },
  prompts: [
    { identifier: 'main', name: 'Main', role: 'system', content: 'Write as {{char}}.' },
    { identifier: 'notes', name: 'Notes', role: 'system', content: 'Keep it short.', injection_position: 1, injection_depth: 2 },
    { identifier: 'chatHistory', name: 'Chat History', system_prompt: true, marker: true },
  ],
  prompt_order: [
    {
      character_id: 100001,
      order: [
        { identifier: 'main', enabled: true },
        { identifier: 'notes', enabled: true },
        { identifier: 'chatHistory', enabled: true },
      ],
    },
  ],
};

/** An ST-shaped preset with RoleCall's signs (prompt_post_processing): its custom prompt kept as RoleCall sends it. */
export const PRESET_RC_SIGNS = {
  name: 'Cove signs',
  prompt_post_processing: 'none',
  prompts: [
    { identifier: 'main', name: 'Main', role: 'system', content: 'Write as {{char}}.' },
    { identifier: 'house-rules', name: 'House rules', role: 'system', content: 'No dice.', system_prompt: true },
    { identifier: 'chatHistory', name: 'Chat History', system_prompt: true, marker: true },
  ],
  prompt_order: [
    {
      character_id: 100001,
      order: [
        { identifier: 'main', enabled: true },
        { identifier: 'house-rules', enabled: true },
        { identifier: 'chatHistory', enabled: true },
      ],
    },
  ],
};

/**
 * An ST-format chat, one JSON object per line: a message whose `mes` is not among its swipes (line 3),
 * an empty row (line 4), a hidden row (line 5) and an attachment (line 6).
 */
export const CHAT_LINES: Record<string, unknown>[] = [
  { user_name: 'Ash', character_name: 'Wren', create_date: '2026-01-02T03:04:05.000Z', chat_metadata: {} },
  { name: 'Wren', is_user: false, mes: 'Evening.', send_date: '2026-01-02T03:04:06.000Z', extra: {} },
  { name: 'Ash', is_user: true, mes: 'Light the lamp.', swipes: ['Light it.'], swipe_id: 0, send_date: '2026-01-02T03:04:07.000Z', extra: {} },
  { name: 'Wren', is_user: false, extra: {} },
  { name: 'Wren', is_user: false, is_system: true, mes: 'An aside.', send_date: '2026-01-02T03:04:08.000Z', extra: {} },
  { name: 'Wren', is_user: false, mes: 'Done.', send_date: '2026-01-02T03:04:09.000Z', extra: { image: 'lamp.png' } },
];

export const jsonl = (lines: readonly unknown[]): Uint8Array => new TextEncoder().encode(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
