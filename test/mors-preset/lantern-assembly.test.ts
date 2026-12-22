// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The Lantern example (CC0) assembled from its conformance case (test/fixtures/mors-preset/cases/lantern.case.json,
// converted by hand from the sketch's harness input) and compared with the sketch's golden (MORS Preset v0 spec §5,
// §6, §7.7, §8; lead's note D-273, D-277, D-278; acceptance 5). The 22 messages, the block decisions, the staged write
// `visits: 3`, the staged pick `barkeep_name_for_user: friend` and the two draws equal the golden's. One recorded
// difference (D1): `lore_after` (a source block without content whose text is empty) is `empty` by §5.2; the golden
// says `source_empty`, which §6.1 defines for wrappers only.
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

const ROOT = join(import.meta.dir, '..', '..');
const CASE = join(ROOT, 'test', 'fixtures', 'mors-preset', 'cases', 'lantern.case.json');
const GOLDEN = JSON.parse(readFileSync(join(ROOT, 'test', 'fixtures', 'standards', 'preset-lantern.golden.json'), 'utf8')) as {
  messages: Array<{ role: string; content: string; from: string }>;
  trace: { blocks: Array<{ id: string; ran: boolean; reason?: string; result?: string }>; effects: Record<string, unknown[][]>; overrides: string[] };
  staged: Record<string, unknown>;
  staged_picks: Record<string, unknown>;
  draws: number;
  diagnostics: unknown[];
};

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

describe('Lantern assembly against the golden', () => {
  test('the case passes: messages, block decisions, options, writes, picks, draws, staged state, commit stage, no diagnostics', async () => {
    const r = await runLantern(standInPrompt);
    expect(r.errors).toEqual([]);
    expect(r.differences).toEqual([]);
    expect(r.run!.notRun).toEqual([]);
  });

  test('the 22 messages equal the golden (role and content)', async () => {
    const r = await runLantern(standInPrompt);
    expect(r.run!.assembly!.messages).toEqual(GOLDEN.messages.map((m) => ({ role: m.role as 'system', content: m.content })));
  });

  test('with the identity prompt hook only the greeting keeps its sign (prompt transforms land with transforms.ts)', async () => {
    const r = await runLantern(identityPromptTransforms);
    expect(r.differences!.map((d) => d.path)).toEqual(['/messages/11']);
    expect(r.run!.assembly!.messages[11]!.content).toBe('The door of the Lantern bangs open. Mara looks up from the bar.\n<sign>Stew: 2 coins</sign>');
  });

  test('block decisions equal the golden, except D1 (lore_after: empty, golden source_empty)', async () => {
    const r = await runLantern(standInPrompt);
    const blocks = r.run!.assembly!.extensions['rp-core'].blocks;
    expect(blocks.map((b) => b.id)).toEqual((JSON.parse(readFileSync(join(ROOT, 'test', 'fixtures', 'standards', 'preset-lantern.json'), 'utf8')) as { blocks: Array<{ id: string }> }).blocks.map((b) => b.id));
    for (const g of GOLDEN.trace.blocks) {
      const b = blocks.find((x) => x.id === g.id)!;
      expect(b.ran).toBe(g.ran);
      if (!g.ran) expect(b.reason).toBe(g.reason as 'when_false');
      else if (g.id === 'lore_after') {
        expect(g.result).toBe('source_empty');
        expect(b.reason).toBe('empty');
      } else if (g.result === 'empty' || g.result === 'source_empty') expect(b.reason).toBe(g.result);
      else if (GOLDEN.trace.overrides.includes(g.id)) {
        expect(b.reason).toBe('override_applied');
        expect(b.override).toBe('applied');
      } else expect(b.reason).toBeUndefined();
    }
    const placement = Object.fromEntries(blocks.map((b) => [b.id, b.placement]));
    expect(placement.planning).toEqual({ position: 'depth', depth: 0, order: 90, role: 'user' });
    expect(placement.mood_state).toEqual({ position: 'depth', depth: 0, order: 10 });
    expect(placement.main).toEqual({ position: 'sequence' });
    expect(placement.lore_after).toBeUndefined();
  });

  test('staged write visits 3, staged pick friend, two draws: prefill first (normal), then pick (late)', async () => {
    const r = await runLantern(standInPrompt);
    const ext = r.run!.assembly!.extensions['rp-core'];
    expect(ext.staged).toEqual({ chat: GOLDEN.staged as Record<string, number>, picks: GOLDEN.staged_picks as Record<string, string> });
    expect(ext.draws.length).toBe(GOLDEN.draws);
    expect(ext.draws.map((d) => [d.index, d.fn, d.block, d.result])).toEqual([
      [0, 'random', 'prefill', 'Somewhere near the hearth,'],
      [1, 'pick', 'greeting_rule', 'friend'],
    ]);
    // The golden's effects, as [kind, target, value].
    expect(ext.writes.map((w): unknown[] => ['set', w.target, w.value])).toEqual(GOLDEN.trace.effects.setup!);
    expect(ext.picks.map((p): unknown[] => ['pick', p.key, p.value])).toEqual([GOLDEN.trace.effects.greeting_rule![1]!]);
    expect(r.run!.diagnostics).toEqual(GOLDEN.diagnostics as never[]);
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
    const preset = JSON.parse(readFileSync(join(ROOT, 'test', 'fixtures', 'standards', 'preset-lantern.json'), 'utf8'));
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
