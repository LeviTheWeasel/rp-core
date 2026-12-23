// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The Lantern example (CC0) assembled from its vendored conformance case
// (test/fixtures/mors/tests/preset/cases/lantern.case.json, MORS 7d8c3aa; spec §5, §6, §7.7, §8; lead's note D-273,
// D-277, D-278; item N-vendor-golden). The values asserted here are literal copies of the case's `expect`: the 22
// messages, the block decisions, the staged write `visits: 3`, the staged pick `barkeep_name_for_user: friend` and the
// two draws. `lore_after` (a source block with an empty source) is `source_empty` by §6.1 (AS1); until rp-core's AS1
// change lands, `empty` is accepted as well (LORE_AFTER below).
//
// The prompt effect of transforms (§10) is a hook of assemble.ts (transforms.ts by default).
// The Lantern history needs it once (`sign_prompt_trim`, depth.min 2, takes the sign off the greeting), so these
// tests pass a small stand-in hook that runs the preset's prompt transforms with plain ECMAScript regexes; with the
// identity hook exactly that message differs.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { identityPromptTransforms, type ApplyPromptTransforms } from '../../src/mors/preset/assemble.ts';
import { compareCase, defaultCaseHooks, runCaseFile } from '../../src/mors/preset/case.ts';

const MORS = join(import.meta.dir, '..', 'fixtures', 'mors');
const CASE = join(MORS, 'tests', 'preset', 'cases', 'lantern.case.json');
const LANTERN = join(MORS, 'examples', 'preset', 'lantern.json');

/** AS1-PENDING: `source_empty` (the case's expectation); `empty` is accepted until rp-core's AS1 change lands. */
const LORE_AFTER: (string | undefined)[] = ['source_empty', 'empty'];

/** The case's expected block decisions: [id, ran, reason]. */
const BLOCKS: [string, boolean, string | null][] = [
  ['setup', true, 'empty'],
  ['main', true, null],
  ['pov_second', false, 'when_false'],
  ['pov_third', true, null],
  ['muse_notes', true, null],
  ['lore_before', true, null],
  ['char_description', true, null],
  ['char_personality', true, null],
  ['lore_after', true, 'source_empty'],
  ['persona', true, null],
  ['scenario', true, null],
  ['examples', true, null],
  ['summary', true, 'source_empty'],
  ['chat_start', false, 'when_false'],
  ['history', true, null],
  ['mood_state', true, null],
  ['signboard_rule', true, null],
  ['planning', true, null],
  ['greeting_rule', true, null],
  ['style_end', true, 'override_applied'],
  ['continue_nudge', false, 'generation_type'],
  ['impersonate', false, 'generation_type'],
  ['prefill', true, null],
  ['raw_example', false, 'toggle_off'],
];

/** Stand-in for transforms.ts: the preset's enabled prompt transforms without tags or `when`, as plain regexes. */
const standInPrompt: ApplyPromptTransforms = (targets, ctx) =>
  targets.map((t) => {
    let text = t.text;
    for (const tr of ctx.loaded.preset.transforms ?? []) {
      if (!tr.effects.includes('prompt') || tr.enabled === false || t.input === null || !tr.inputs.includes(t.input)) continue;
      const d = t.distance;
      if (tr.depth && d !== null && ((tr.depth.min !== undefined && d < tr.depth.min) || (tr.depth.max !== undefined && d > tr.depth.max))) continue;
      text = text.replace(new RegExp(tr.find, tr.flags ?? 'g'), tr.replace ?? '');
    }
    return text;
  });

/** Runs the case with the default hooks (state.ts replay and commit stage), the prompt hook replaced when given. */
const runLantern = (prompt?: ApplyPromptTransforms) => runCaseFile(CASE, prompt ? { ...defaultCaseHooks(), applyPromptTransforms: prompt } : undefined);

/** AS1-PENDING: difference paths, leaving out lore_after's reason while AS1 is pending (see LORE_AFTER). */
const paths = (ds: Array<{ path: string }> | undefined): string[] => (ds ?? []).map((d) => d.path).filter((p) => p !== '/blocks/lore_after/reason');

describe('Lantern assembly against its case', () => {
  test('the case passes: messages, block decisions, options, writes, picks, draws, staged state, commit stage, no diagnostics', async () => {
    const r = await runLantern(standInPrompt);
    expect(r.errors).toEqual([]);
    expect(paths(r.differences)).toEqual([]);
    expect(r.run!.notRun).toEqual([]);
  });

  test('22 messages, equal to the case (role and content)', async () => {
    const r = await runLantern(standInPrompt);
    const exp = (JSON.parse(readFileSync(CASE, 'utf8')) as { expect: { messages: Array<{ role: string; content: string }> } }).expect.messages;
    expect(exp).toHaveLength(22);
    expect(r.run!.assembly!.messages).toEqual(exp as never[]);
    expect(r.run!.assembly!.messages[0]!.role).toBe('system');
    expect(r.run!.assembly!.messages[21]).toEqual({ role: 'assistant', content: 'Somewhere near the hearth,' });
  });

  test('with the identity prompt hook only the greeting keeps its sign (prompt transforms land with transforms.ts)', async () => {
    const r = await runLantern(identityPromptTransforms);
    expect(paths(r.differences)).toEqual(['/messages/11']);
    expect(r.run!.assembly!.messages[11]!.content).toBe('The door of the Lantern bangs open. Mara looks up from the bar.\n<sign>Stew: 2 coins</sign>');
  });

  test('block decisions in document order, as the case expects them', async () => {
    const r = await runLantern(standInPrompt);
    const blocks = r.run!.assembly!.extensions['rp-core'].blocks;
    expect(blocks.map((b) => b.id)).toEqual((JSON.parse(readFileSync(LANTERN, 'utf8')) as { blocks: Array<{ id: string }> }).blocks.map((b) => b.id));
    expect(blocks.map((b) => b.id)).toEqual(BLOCKS.map(([id]) => id));
    for (const [id, ran, reason] of BLOCKS) {
      const b = blocks.find((x) => x.id === id)!;
      expect({ id, ran: b.ran }).toEqual({ id, ran });
      if (id === 'lore_after') expect(LORE_AFTER).toContain(b.reason);
      else expect({ id, reason: (b.reason ?? null) as string | null }).toEqual({ id, reason });
    }
    expect(blocks.find((x) => x.id === 'style_end')!.override).toBe('applied');
    const placement = Object.fromEntries(blocks.map((b) => [b.id, b.placement]));
    expect(placement.planning).toEqual({ position: 'depth', depth: 0, order: 90, role: 'user' });
    expect(placement.mood_state).toEqual({ position: 'depth', depth: 0, order: 10 });
    expect(placement.main).toEqual({ position: 'sequence' });
    expect(placement.lore_after).toBeUndefined();
  });

  test('staged write visits 3, staged pick friend, two draws: prefill first (normal), then pick (late)', async () => {
    const r = await runLantern(standInPrompt);
    const ext = r.run!.assembly!.extensions['rp-core'];
    expect(ext.staged).toEqual({ chat: { visits: 3 }, picks: { barkeep_name_for_user: 'friend' } });
    expect(ext.draws.map((d) => [d.index, d.fn, d.block, d.u, d.result])).toEqual([
      [0, 'random', 'prefill', 0.7415648787718233, 'Somewhere near the hearth,'],
      [1, 'pick', 'greeting_rule', 0.1599103928769201, 'friend'],
    ]);
    expect(ext.writes.map((w) => [w.block, w.target, w.value, w.staged])).toEqual([
      ['setup', 'turn.muse_line', 'The Cartographer and The Cook', false],
      ['setup', 'chat.visits', 3, true],
    ]);
    expect(ext.picks.map((p) => [p.block, p.key, p.value])).toEqual([['greeting_rule', 'barkeep_name_for_user', 'friend']]);
    expect(r.run!.diagnostics).toEqual([]);
  });

  test('origins: the lore at depth 2 sits between the second and third history messages; depth-0 blocks follow the history', async () => {
    const r = await runLantern(standInPrompt);
    const o = r.run!.assembly!.extensions['rp-core'].origins;
    expect(o.slice(11, 21)).toEqual([
      { from: 'history', block: 'history', index: 0, message: 'm0' },
      { from: 'history', block: 'history', index: 1, message: 'm1' },
      { from: 'lore', index: 0, entry: 'fog' },
      { from: 'history', block: 'history', index: 2, message: 'm2' },
      { from: 'history', block: 'history', index: 3, message: 'm3' },
      { from: 'block', block: 'mood_state' },
      { from: 'block', block: 'signboard_rule' },
      { from: 'block', block: 'planning' },
      { from: 'block', block: 'greeting_rule' },
      { from: 'block', block: 'style_end' },
    ]);
  });

  test('the case reads the clock as the input\'s time values and the effective options', async () => {
    const r = await runLantern(standInPrompt);
    const ext = r.run!.assembly!.extensions['rp-core'];
    expect(ext.clock).toEqual({ instant: '2026-12-22T19:30:00Z', zone: 'Asia/Nicosia', date: '2026-12-22', time: '21:30', weekday: 'Tuesday' });
    expect(ext.seed).toBe('42');
    expect(ext.snapshot).toEqual({ chat: { mood: 'busy', rumours: ['the harbourmaster owes money'], visits: 2 }, picks: {} });
  });

  test('evaluating in document order instead of phases would change both draws (the case discriminates)', async () => {
    const doc = JSON.parse(readFileSync(CASE, 'utf8'));
    const preset = JSON.parse(readFileSync(LANTERN, 'utf8'));
    for (const b of preset.blocks) delete b.evaluate;
    doc.preset = { inline: preset };
    const { runCase } = await import('../../src/mors/preset/case.ts');
    const run = await runCase(doc, { hooks: { applyPromptTransforms: standInPrompt } });
    const draws = run.assembly!.extensions['rp-core'].draws;
    expect(draws.map((d) => [d.block, d.result])).toEqual([
      ['greeting_rule', 'stranger'],
      ['prefill', 'The'],
    ]);
    expect(compareCase(doc.expect, run).length).toBeGreaterThan(0);
  });
});
