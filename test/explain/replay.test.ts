// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Replayed mode (D-251): a SillyTavern chat and the card, book, persona and preset it was played
// with, read from files (or read-only library ids) and replayed answer by answer with simulated
// fires. The test oracle is the same chat played live in rp-core: with the live seeds (the seedOf
// hook) the replay's timer decisions equal the recorded ones turn for turn. Nothing is created under
// the home; two runs with the same seed give the same canonical bytes. Every document validates.
import { afterEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Refusal } from '../../src/engine/api.ts';
import { canonicalTrace } from '../../src/explain/canonical.ts';
import { explainRecorded, explainReplayed, readRecordedSession, readReplayInputs, replaySeed, type ExplainOutcome, type ReplayInputs } from '../../src/explain/replay.ts';
import type { TraceDecision, TraceDocument } from '../../src/explain/types.ts';
import { readImportFile } from '../../src/formats/import.ts';
import { saveToLibrary } from '../../src/formats/library.ts';
import type { Character, LoreBook } from '../../src/formats/native.ts';
import { defaultCounter } from '../../src/prompt/tokens.ts';
import { splitmix32 } from '../../src/prompt/rng.ts';
import { calls, LEVI, rig, turnOf } from '../engine-m5a/kit.ts';
import type { Rig } from '../engine/kit.ts';
import { validateTrace } from './schema-helper.ts';

const dirs: string[] = [];
const rigs: Rig[] = [];
afterEach(async () => {
  for (const r of rigs.splice(0)) await r.engine.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function tmp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

/** The Harbor Town card, as a V2 JSON card file. */
const CARD_FILE = {
  spec: 'chara_card_v2',
  spec_version: '2.0',
  data: {
    name: 'Mira',
    description: 'A harbor pilot.',
    personality: 'Dry.',
    scenario: 'Harbor Town at night.',
    first_mes: 'Hello.',
    mes_example: '',
    creator_notes: '',
    system_prompt: '',
    post_history_instructions: '',
    alternate_greetings: [],
    tags: [],
    creator: '',
    character_version: '',
    extensions: {},
  },
};

/** A world info file: the brief's timers (sticky 2, cooldown 2, delay 3), a sticky 3, an outlet, a disabled entry. */
const WORLD = {
  entries: {
    '0': { uid: 0, key: ['beacon'], keysecondary: [], comment: 'Beacon', content: 'The beacon burns.', position: 1, order: 100, sticky: 2, cooldown: 2 },
    '1': { uid: 1, key: ['mill'], keysecondary: [], comment: 'Mill', content: 'The old mill turns.', position: 1, order: 100, sticky: 3 },
    '2': { uid: 2, key: [], keysecondary: [], comment: 'Late', content: 'Late fact.', position: 0, order: 100, constant: true, delay: 3 },
    '3': { uid: 3, key: ['beacon'], keysecondary: [], comment: 'Hidden', content: 'A hidden door.', position: 7, outlet_name: 'hidden', order: 100 },
    '4': { uid: 4, key: ['beacon'], keysecondary: [], comment: 'Off', content: 'Off text.', position: 1, order: 100, disable: true },
  },
};

const SAYS = ['I see the beacon and the mill.', 'Rain.', 'Ok.', 'The beacon again.', 'And the mill?', 'Fine.', 'The beacon.'];

interface Files {
  dir: string;
  card: string;
  world: string;
  persona: string;
  chat: string;
}

function writeInputs(rows: object[]): Files {
  const dir = tmp('rp-core-explain-files-');
  const f: Files = { dir, card: join(dir, 'mira.json'), world: join(dir, 'harbor.json'), persona: join(dir, 'levi.json'), chat: join(dir, 'chat.jsonl') };
  writeFileSync(f.card, JSON.stringify(CARD_FILE));
  writeFileSync(f.world, JSON.stringify(WORLD));
  writeFileSync(f.persona, JSON.stringify(LEVI));
  writeFileSync(f.chat, rows.map((r) => JSON.stringify(r)).join('\n'));
  return f;
}

const HEADER = { user_name: 'Levi', character_name: 'Mira', create_date: '2026-11-01T10:00:00.000Z', chat_metadata: {} };

/** Every file and directory under `dir`, sorted, with its bytes. */
function listing(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, n.name);
      out.push(n.isDirectory() ? `${p}/` : `${p} ${readFileSync(p).toString('base64')}`);
      if (n.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return out.sort();
}

const okTrace = (o: ExplainOutcome): TraceDocument => {
  if (!o.ok) throw new Error(`explain refused: ${o.code} ${o.message}`);
  expect(validateTrace(o.trace)).toEqual([]);
  return o.trace;
};

const timerView = (d: TraceDecision) => ({ ref: d.ref, result: d.result, stopped_at: d.stopped_at, reason: d.reason, via: d.via, timers: d.timers });

/** The chat played live: six replies and a swipe of the last answer, the seeds of each answer by path index. */
async function playedLive(character: Character, book: LoreBook) {
  const r = await rig(calls(...Array.from({ length: SAYS.length + 1 }, (_, i) => [{ text: `Answer ${i}.` }])));
  rigs.push(r);
  const id = saveToLibrary(r.home, 'lorebooks', book.name, book).id;
  const s = r.engine.createSession({ character, persona: LEVI, config: { lorebooks: [id], compendium: { enabled: false } } });
  for (const text of SAYS) {
    s.send({ text, expectedVersion: s.version() });
    const t = await turnOf(s);
    if (t.out.type !== 'done') throw new Error(JSON.stringify(t.out));
  }
  const sw = await turnOf(s, 'swipe');
  if (sw.out.type !== 'done') throw new Error(JSON.stringify(sw.out));
  const rec = readRecordedSession(r.home, s.id);
  const seeds = new Map<number, number>();
  rec.view.path.forEach((m, i) => {
    const trace = rec.tree.msgs.get(m.id)?.trace;
    if (trace) seeds.set(i, trace.seed);
  });
  const recorded = okTrace(explainRecorded({ home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() }, rec, { all: true }));
  // The same chat as a SillyTavern export: the active path's texts, the swiped answer with both versions.
  const path = rec.view.path;
  const text = (i: number): string => path[i]!.blocks.map((b) => (b.k === 'text' ? b.text : '')).join('');
  const rows: object[] = [HEADER];
  path.forEach((m, i) => {
    if (i === path.length - 1) rows.push({ name: 'Mira', is_user: false, mes: text(i), swipes: ['Answer 6.', text(i)], swipe_id: 1 });
    else rows.push({ name: m.role === 'user' ? 'Levi' : 'Mira', is_user: m.role === 'user', mes: text(i) });
  });
  return { recorded, seeds, rows, window: recorded.run.settings!['window'] as number };
}

/** The card and the book exactly as file mode reads them (so the live session runs the same ones). */
function converted(): { character: Character; book: LoreBook; files: Files } {
  const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }]);
  const card = readImportFile(files.card, { expect: 'character' });
  const book = readImportFile(files.world, { expect: 'lorebook' });
  if (card.kind !== 'character' || book.kind !== 'lorebook') throw new Error('fixture kinds');
  return { character: card.value, book: book.value, files };
}

describe('explain, replayed', () => {
  test('acceptance 6: the replay with the live seeds gives the live timer decisions, turn for turn; nothing written', async () => {
    const { character, book } = converted();
    const live = await playedLive(character, book);
    const files = writeInputs(live.rows);
    const home = join(tmp('rp-core-explain-home-'), 'home');
    const before = listing(files.dir);
    const inputs = readReplayInputs({ home, card: files.card, lore: [files.world], persona: files.persona, chat: files.chat });
    const doc = okTrace(explainReplayed(inputs, { all: true, window: live.window, seedOf: (i) => live.seeds.get(i)! }));
    expect(existsSync(home)).toBe(false);
    expect(listing(files.dir)).toEqual(before);

    expect(doc.run).toMatchObject({ mode: 'replayed', seed: '0', cost: { method: 'tokenizer', tokenizer: 'o200k' } });
    expect(doc.run.settings).toMatchObject({ window: live.window, token_scale: 1 });
    expect(doc.run.books).toEqual([expect.objectContaining({ binding: 'harbor', scope: 'session', entries: 5 })]);
    expect(doc.turns.length).toBeGreaterThanOrEqual(6);
    expect(doc.turns.map((t) => t.index)).toEqual(live.recorded.turns.map((t) => t.index));
    expect(doc.turns.every((t) => t.generation === 'normal')).toBe(true);
    doc.turns.forEach((t, k) => {
      const want = live.recorded.turns[k]!;
      expect(t.seed).toBe(want.seed);
      expect(t.chat_length).toBe(want.chat_length);
      expect(t.entries.map(timerView)).toEqual(want.entries.map(timerView));
    });
    // The simulated fires matter: the timers stop or keep entries the scan alone would not.
    const reasons: (string | undefined)[] = doc.turns.flatMap((t) => t.entries.map((d) => d.reason ?? d.via));
    for (const r of ['sticky', 'cooldown', 'delay', 'unbound_outlet', 'disabled']) expect(reasons).toContain(r);
    // replay.simulated_seed once, on the first turn.
    expect(doc.turns.flatMap((t, i) => (t.diagnostics ?? []).filter((d) => d.code === 'replay.simulated_seed').map(() => i))).toEqual([0]);
  });

  test('determinism: the same inputs and seed give the same bytes; the seed is derived per answer', () => {
    const files = writeInputs([
      HEADER,
      { name: 'Mira', is_user: false, mes: 'Hello.' },
      ...SAYS.flatMap((t, i) => [
        { name: 'Levi', is_user: true, mes: t, send_date: '2026-11-01T10:0' + i + ':00.000Z' },
        { name: 'Mira', is_user: false, mes: `Answer ${i}.` },
      ]),
    ]);
    const home = join(files.dir, 'no-home');
    const run = (seed?: bigint) => canonicalTrace(okTrace(explainReplayed(readReplayInputs({ home, card: files.card, lore: [files.world], chat: files.chat }), { all: true, ...(seed !== undefined ? { seed } : {}) })));
    expect(run(7n)).toBe(run(7n));
    const doc = JSON.parse(run(7n)) as TraceDocument;
    expect(doc.run.seed).toBe('7');
    expect(doc.turns.map((t) => t.seed)).toEqual(doc.turns.map((t) => String(replaySeed(7n, t.index))));
    expect(run()).not.toBe(run(7n));
    const fold = (lo: number, hi: number): number => splitmix32((splitmix32(lo) ^ hi) >>> 0);
    expect(replaySeed(0n, 2)).toBe(splitmix32((fold(0, 0) + 2) >>> 0));
    expect(replaySeed(0xffffffff00000001n, 3)).toBe(splitmix32((fold(1, 0xffffffff) + 3) >>> 0));
    // Seeds with equal 32-bit halves do not fold onto seed 0's sequence.
    for (const s of [0xffffffffffffffffn, 0x100000001n]) expect(replaySeed(s, 10)).not.toBe(replaySeed(0n, 10));
    expect(existsSync(home)).toBe(false);
  });

  test('--turn N is a path index of an answer; a greeting or a user message is not_found; the default is the last answer', () => {
    const files = writeInputs([
      HEADER,
      { name: 'Mira', is_user: false, mes: 'Hello.' },
      { name: 'Levi', is_user: true, mes: 'The beacon.' },
      { name: 'Mira', is_user: false, mes: 'Yes.' },
      // Two answers in a row, and an answer after a hidden user message: both are rebuilt.
      { name: 'Mira', is_user: false, mes: 'And the mill.' },
      { name: 'Levi', is_user: true, mes: 'hidden beacon', is_system: true },
      { name: 'Mira', is_user: false, mes: 'Hm.' },
    ]);
    const inputs = readReplayInputs({ home: join(files.dir, 'home'), card: files.card, lore: [files.world], chat: files.chat });
    expect(okTrace(explainReplayed(inputs)).turns.map((t) => t.index)).toEqual([5]);
    expect(okTrace(explainReplayed(inputs, { turn: 3 })).turns.map((t) => t.index)).toEqual([3]);
    expect(okTrace(explainReplayed(inputs, { all: true })).turns.map((t) => [t.index, t.chat_length])).toEqual([
      [2, 2],
      [3, 3],
      [5, 4],
    ]);
    for (const n of [0, 1, 4, 99]) expect(explainReplayed(inputs, { turn: n })).toMatchObject({ ok: false, code: 'not_found' });
    const greetingOnly = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }]);
    expect(explainReplayed(readReplayInputs({ home: files.dir, card: greetingOnly.card, chat: greetingOnly.chat }))).toMatchObject({ ok: false, code: 'not_found' });
  });

  test('a request that cannot be built: --all skips it, --turn refuses it', () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'x'.repeat(4000) }, { name: 'Mira', is_user: false, mes: 'Ok.' }]);
    const inputs = readReplayInputs({ home: files.dir, card: files.card, chat: files.chat });
    const all = explainReplayed(inputs, { all: true, window: 300 });
    expect(all.ok && all.skipped.map((s) => s.index)).toEqual([2]);
    expect(okTrace(all).turns).toEqual([]);
    expect(explainReplayed(inputs, { turn: 2, window: 300 })).toMatchObject({ ok: false, code: 'context_length_exceeded' });
  });

  test("the window: --window, else the preset's max context (larger than the default too), else the default", () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'The beacon.' }, { name: 'Mira', is_user: false, mes: 'Yes.' }]);
    const inputs = readReplayInputs({ home: files.dir, card: files.card, lore: [files.world], chat: files.chat });
    const withMax = (maxContext: number): ReplayInputs => ({ ...inputs, preset: { ...inputs.preset, context: { ...inputs.preset.context, maxContext } } });
    const settings = (i: ReplayInputs, window?: number) => okTrace(explainReplayed(i, window !== undefined ? { window } : {})).run.settings!;
    const big = settings(withMax(100000));
    expect(big['window']).toBe(100000);
    expect(okTrace(explainReplayed(withMax(100000))).turns[0]!.budget.limit).toBe(big['budget'] as number);
    expect(settings(withMax(12000))['window']).toBe(12000);
    expect(settings(inputs)['window']).toBe(32768);
    expect(settings(withMax(100000), 5000)['window']).toBe(5000);
    expect(settings(withMax(4000), 50000)['window']).toBe(50000);
    expect((big['budget'] as number) > (settings(inputs)['budget'] as number)).toBe(true);
  });

  test('run.settings as resolved: one value when the books agree, a map by book when they differ', () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'The beacon.' }, { name: 'Mira', is_user: false, mes: 'Yes.' }]);
    // A native library book may set its own scan depth and recursion (an imported ST world never does).
    const home = tmp('rp-core-explain-lib-');
    const book: LoreBook = { name: 'Deep', scanDepth: 6, recursive: false, entries: [{ id: 'd1', keys: ['beacon'], content: 'Deep fact.', position: 'after' }] };
    const deep = saveToLibrary(home, 'lorebooks', book.name, book).id;
    const only = okTrace(explainReplayed(readReplayInputs({ home, card: files.card, lore: [deep], chat: files.chat }))).run.settings!;
    expect(only).toMatchObject({ scan_depth: 6, recursion: false });
    const both = okTrace(explainReplayed(readReplayInputs({ home, card: files.card, lore: [files.world, deep], chat: files.chat }))).run.settings!;
    expect(both['scan_depth']).toBeUndefined();
    expect(both['recursion']).toBeUndefined();
    expect(both['scan_depth_by_book']).toEqual({ harbor: 2, [deep]: 6 });
    expect(both['recursion_by_book']).toEqual({ harbor: true, [deep]: false });
    // The budget is the one the turns had.
    const doc = okTrace(explainReplayed(readReplayInputs({ home: files.dir, card: files.card, lore: [files.world], chat: files.chat }), { all: true }));
    expect(doc.run.settings).toMatchObject({ scan_depth: 2, recursion: true, budget: doc.turns.at(-1)!.budget.limit });
    expect(doc.run.settings!['budget_by_turn']).toBeUndefined();
  });

  test('--with-text: delivered texts only, never the unsent outlet', () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'The beacon.' }, { name: 'Mira', is_user: false, mes: 'Yes.' }]);
    const inputs = readReplayInputs({ home: files.dir, card: files.card, lore: [files.world], chat: files.chat });
    const plain = JSON.stringify(okTrace(explainReplayed(inputs)));
    expect(plain).not.toContain('The beacon burns.');
    expect(plain).not.toContain('A hidden door.');
    const doc = okTrace(explainReplayed(inputs, { withText: true }));
    expect(doc.run.includes_text).toBe(true);
    expect(doc.turns[0]!.entries.find((d) => d.ref.entry === '0')!.text).toBe('The beacon burns.');
    expect(JSON.stringify(doc)).not.toContain('A hidden door.');
  });

  test('inputs: library ids read only, file books keyed like an import, refusals by kind', () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'The beacon.' }, { name: 'Mira', is_user: false, mes: 'Yes.' }]);
    const home = tmp('rp-core-explain-lib-');
    const lib: LoreBook = { name: 'Town', entries: [{ id: 't1', keys: [], constant: true, content: 'Town fact.', position: 'before' }] };
    const libId = saveToLibrary(home, 'lorebooks', lib.name, lib).id;
    const cardId = saveToLibrary(home, 'characters', 'Mira', readImportFile(files.card).value).id;
    mkdirSync(join(files.dir, 'again'));
    const again = join(files.dir, 'again', 'harbor.json');
    writeFileSync(again, JSON.stringify(WORLD));
    const before = listing(home);
    const inputs: ReplayInputs = readReplayInputs({ home, card: cardId, lore: [files.world, libId, again, libId], chat: files.chat, preset: 'builtin' });
    expect(listing(home)).toEqual(before);
    expect(inputs.books.map((b) => b.key)).toEqual(['harbor', libId, 'harbor-2']);
    expect(inputs.persona).toEqual({ name: 'Levi', description: '' });
    // The second Harbor is read once by name (it shadows the first), as a session would.
    const doc = okTrace(explainReplayed(inputs));
    expect(doc.run.books.map((b) => b.binding)).toEqual([libId, 'harbor-2']);
    // The shadowed binding is named on the turn, not silently missing from the accounting.
    const shadow = (doc.turns[0]!.diagnostics ?? []).filter((d) => d.code === 'accounting.book_shadowed');
    expect(shadow).toHaveLength(1);
    expect(shadow[0]!).toMatchObject({ severity: 'info' });
    expect(shadow[0]!.message).toContain('Book harbor was not read: harbor-2 has the same name');

    const code = (f: () => unknown): string => {
      try {
        f();
      } catch (e) {
        return e instanceof Refusal ? e.code : String(e);
      }
      return 'none';
    };
    expect(code(() => readReplayInputs({ home, card: join(files.dir, 'missing.json'), chat: files.chat }))).toBe('not_found');
    expect(code(() => readReplayInputs({ home, card: 'no-such-card', chat: files.chat }))).toBe('not_found');
    expect(code(() => readReplayInputs({ home, card: files.world, chat: files.chat }))).toBe('invalid_params');
    expect(code(() => readReplayInputs({ home, card: files.card, lore: [files.chat], chat: files.chat }))).toBe('invalid_params');
    expect(code(() => readReplayInputs({ home, card: files.card, chat: files.card }))).toBe('invalid_params');
    expect(code(() => readReplayInputs({ home, card: files.card, chat: files.chat, persona: join(files.dir, 'nope.json') }))).toBe('not_found');
    expect(code(() => readReplayInputs({ home, card: files.card, chat: files.chat, persona: files.world }))).toBe('invalid_params');
    expect(code(() => readReplayInputs({ home, card: files.card, chat: join(files.dir, 'nope.jsonl') }))).toBe('not_found');
    expect(listing(home)).toEqual(before);
  });
});
