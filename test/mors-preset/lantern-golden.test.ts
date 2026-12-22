// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The Lantern example (CC0) run by rp-core from its conformance case (test/fixtures/mors-preset/cases/lantern.case.json,
// default hooks: state.ts replay and commit stage, transforms.ts for every effect) and compared field by field with
// the vendored golden (test/fixtures/standards/preset-lantern.golden.json), which the non-normative sketch produced
// (MORS Preset v0 spec §5, §6, §7.7, §9.4–§9.6, §10; lead's note D-273, D-274, D-277, D-278; acceptance 5).
//
// rp-core's result is projected into the golden's vocabulary (block `result`, `effects` as [kind, …] tuples, capture
// `{capture, matches}`) and diffed generically. Every remaining difference must be one of the named, expected
// differences below, each also a feedback item with the spec verdict; a new difference, or a named one that
// disappears, fails the test. Message `from` labels are not compared (the golden's provenance vocabulary is the
// sketch's own).

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCaseFile } from '../../src/mors/preset/case.ts';

const ROOT = join(import.meta.dir, '..', '..');
const CASE = join(ROOT, 'test', 'fixtures', 'mors-preset', 'cases', 'lantern.case.json');
const STANDARDS = join(ROOT, 'test', 'fixtures', 'standards');

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type GoldenBlock = { id: string; ran: boolean; reason?: string; result?: string };
type Golden = {
  messages: Array<{ role: string; content: string; from: string }>;
  trace: { blocks: GoldenBlock[]; effects: Record<string, Json[][]>; overrides: string[] };
  staged: Record<string, Json>;
  staged_picks: Record<string, Json>;
  draws: number;
  diagnostics: Json[];
  commit: { captures: Array<{ capture: string; matches: string[] }>; state_after: Record<string, Json>; stored: string; display: string; diagnostics: Json[] };
};

const GOLDEN = JSON.parse(readFileSync(join(STANDARDS, 'preset-lantern.golden.json'), 'utf8')) as Golden;
const PRESET = JSON.parse(readFileSync(join(STANDARDS, 'preset-lantern.json'), 'utf8')) as { blocks: Array<{ id: string; source?: { from: string } }> };

/** One difference between the golden and rp-core's projected result. */
type Difference = { path: string; golden: unknown; rpcore: unknown };

/**
 * The expected differences, by name. Each one is a feedback item (section A of the feedback file) with the side the
 * spec text supports.
 */
const EXPECTED: Record<string, Difference> = {
  // D1 / AS1. §6.1 defines `source_empty` for a wrapper ("a block with both source and content"); `lore_after` is a
  // plain source block (no content) whose text is empty, so §5.2 makes it `empty`. Spec text supports rp-core.
  'D1 lore_after is empty (§5.2), not source_empty (§6.1 is for wrappers)': { path: '/trace/blocks/lore_after/result', golden: 'source_empty', rpcore: 'empty' },
  // D-278 lists blocks in document order; the golden lists the blocks that did not run first, then those that ran
  // (each group in document order). §15 says only that the trace records "every block's decision". Spec silent:
  // a trace-shape difference, not a behaviour difference.
  'trace block order: document order (D-278), golden lists skipped blocks first': {
    path: '/trace/order',
    golden: GOLDEN.trace.blocks.map((b) => b.id),
    rpcore: PRESET.blocks.map((b) => b.id),
  },
  // D-274: state includes the reserved pick map (§7.7 "stages its choice", §9.5 "the commit ... picks"), so the state
  // after the commit is {chat, picks}; the golden's state_after is the chat variables only. Same chat values (checked
  // separately below). Spec silent on the shape of "state"; the pick is part of it by §7.7/§9.3.
  'state_after carries picks next to chat variables (D-274)': {
    path: '/commit/state_after',
    golden: GOLDEN.commit.state_after,
    rpcore: { chat: GOLDEN.commit.state_after, picks: GOLDEN.staged_picks },
  },
};

/** Golden-vocabulary `result` for a block that ran (the sketch's words: empty, source_empty, depth N, history, examples, sequence). */
function resultOf(b: { id: string; reason?: string; placement?: { position: string; depth?: number } }): string {
  if (b.reason === 'empty' || b.reason === 'source_empty') return b.reason;
  if (b.placement?.position === 'depth') return `depth ${b.placement.depth}`;
  const from = PRESET.blocks.find((p) => p.id === b.id)?.source?.from;
  if (from === 'history' || from === 'examples') return from;
  return 'sequence';
}

/** Runs the case once and projects rp-core's result into the golden's shape. */
async function projected(): Promise<{ view: Record<string, unknown>; raw: Awaited<ReturnType<typeof runCaseFile>> }> {
  const r = await runCaseFile(CASE);
  const a = r.run!.assembly!;
  const ext = a.extensions['rp-core'];
  const blocks: Record<string, GoldenBlock> = {};
  for (const b of ext.blocks) blocks[b.id] = b.ran ? { id: b.id, ran: true, result: resultOf(b) } : { id: b.id, ran: false, reason: b.reason! };
  // effects: per block, [set, target, value], [draw, index, fn], [pick, key, value] in evaluation order (a pick
  // follows the draw that made it).
  const ev: Array<{ block: string; at: number; k: number; t: Json[] }> = [];
  for (const w of ext.writes) ev.push({ block: w.block, at: w.pos.offset, k: 0, t: ['set', w.target, w.value as Json] });
  for (const d of ext.draws) ev.push({ block: d.block, at: d.pos.offset, k: 1, t: ['draw', d.index, d.fn] });
  for (const p of ext.picks) ev.push({ block: p.block, at: p.pos.offset, k: 2, t: ['pick', p.key, p.value as Json] });
  const effects: Record<string, Json[][]> = {};
  for (const e of ev.sort((x, y) => (x.block === y.block ? x.at - y.at || x.k - y.k : 0))) (effects[e.block] ??= []).push(e.t);
  const c = r.run!.commit!;
  const view = {
    messages: a.messages.map((m) => ({ role: m.role, content: m.content })),
    trace: {
      blocks,
      order: ext.blocks.map((b) => b.id),
      effects,
      overrides: ext.blocks.filter((b) => b.override === 'applied').map((b) => b.id),
    },
    staged: ext.staged.chat,
    staged_picks: ext.staged.picks,
    draws: ext.draws.length,
    diagnostics: a.diagnostics,
    commit: {
      captures: (c.captures as Array<{ id: string; matches: string[] }>).map((x) => ({ capture: x.id, matches: x.matches })),
      state_after: c.state_after,
      stored: c.stored,
      display: c.display,
      diagnostics: c.diagnostics,
    },
  };
  return { view, raw: r };
}

/** The golden in the same shape (blocks keyed by id, their order separate, message `from` dropped). */
function goldenView(): Record<string, unknown> {
  return {
    messages: GOLDEN.messages.map((m) => ({ role: m.role, content: m.content })),
    trace: {
      blocks: Object.fromEntries(GOLDEN.trace.blocks.map((b) => [b.id, b])),
      order: GOLDEN.trace.blocks.map((b) => b.id),
      effects: GOLDEN.trace.effects,
      overrides: GOLDEN.trace.overrides,
    },
    staged: GOLDEN.staged,
    staged_picks: GOLDEN.staged_picks,
    draws: GOLDEN.draws,
    diagnostics: GOLDEN.diagnostics,
    commit: GOLDEN.commit,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Leaf-level differences; an object/array whose shapes differ (keys or length) is reported whole. */
function diff(g: unknown, r: unknown, path: string, out: Difference[]): void {
  if (isObj(g) && isObj(r)) {
    const gk = Object.keys(g).sort();
    const rk = Object.keys(r).filter((k) => r[k] !== undefined).sort();
    if (JSON.stringify(gk) !== JSON.stringify(rk)) return void out.push({ path, golden: g, rpcore: r });
    for (const k of gk) diff(g[k], r[k], `${path}/${k}`, out);
    return;
  }
  if (Array.isArray(g) && Array.isArray(r)) {
    if (g.length !== r.length || path.endsWith('/order')) {
      if (JSON.stringify(g) !== JSON.stringify(r)) out.push({ path, golden: g, rpcore: r });
      return;
    }
    g.forEach((x, i) => diff(x, r[i], `${path}/${i}`, out));
    return;
  }
  if (JSON.stringify(g) !== JSON.stringify(r)) out.push({ path, golden: g, rpcore: r });
}

describe('Lantern: rp-core against the golden, field by field', () => {
  test('every difference is a named, expected difference, and every named difference still occurs', async () => {
    const { view, raw } = await projected();
    expect(raw.errors).toEqual([]);
    const out: Difference[] = [];
    diff(goldenView(), view, '', out);
    const byPath = (x: Difference, y: Difference): number => (x.path < y.path ? -1 : x.path > y.path ? 1 : 0);
    expect([...out].sort(byPath)).toEqual(Object.values(EXPECTED).sort(byPath));
  });

  test('messages: the 22 role/content pairs equal the golden (from not compared)', async () => {
    const { view } = await projected();
    expect(view.messages).toEqual(GOLDEN.messages.map((m) => ({ role: m.role, content: m.content })));
    expect((view.messages as unknown[]).length).toBe(22);
  });

  test('block decisions: skipped reasons, results and the override equal the golden except D1', async () => {
    const { view } = await projected();
    const blocks = (view.trace as { blocks: Record<string, GoldenBlock> }).blocks;
    for (const g of GOLDEN.trace.blocks) {
      if (g.id === 'lore_after') continue;
      expect(blocks[g.id]).toEqual(g);
    }
    expect(blocks.lore_after).toEqual({ id: 'lore_after', ran: true, result: 'empty' });
    expect((view.trace as { overrides: string[] }).overrides).toEqual(['style_end']);
  });

  test('staged write visits 3, staged pick barkeep_name_for_user friend, 2 draws, the same effects', async () => {
    const { view } = await projected();
    expect(view.staged).toEqual({ visits: 3 });
    expect(view.staged_picks).toEqual({ barkeep_name_for_user: 'friend' });
    expect(view.draws).toBe(2);
    expect((view.trace as { effects: unknown }).effects).toEqual(GOLDEN.trace.effects);
  });

  test('no diagnostics at assembly or commit (no state.level: the case runs at S2, the preset requires S2)', async () => {
    const { view, raw } = await projected();
    expect(view.diagnostics).toEqual([]);
    expect((view.commit as { diagnostics: unknown[] }).diagnostics).toEqual([]);
    expect(raw.run!.diagnostics).toEqual([]);
  });

  test('commit stage: stored and display text and the captured matches equal the golden; state_after differs only by the picks', async () => {
    const { view } = await projected();
    const c = view.commit as Golden['commit'] & { state_after: { chat: unknown; picks: unknown } };
    expect(c.stored).toBe(GOLDEN.commit.stored);
    expect(c.display).toBe(GOLDEN.commit.display);
    expect(c.captures).toEqual(GOLDEN.commit.captures);
    expect(c.state_after.chat).toEqual(GOLDEN.commit.state_after);
    expect(c.state_after.picks).toEqual(GOLDEN.staged_picks);
  });
});
