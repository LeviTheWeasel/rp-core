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
import { TRACE_POLICY } from '../../src/explain/producer.ts';
import { parseStChat } from '../../src/formats/st-chat.ts';
import * as LOAD from '../formats/load-fixtures.ts';
import { writeZip } from '../rcimport/kit.ts';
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

    expect(doc.run).toMatchObject({ mode: 'replayed', seed: '0', cost: { method: 'tokenizer', tokenizer: 'o200k', scale: 1 } });
    expect(doc.run.settings).toEqual({
      window: live.window,
      budget: doc.turns.at(-1)!.budget!.limit,
      reserve: expect.any(Number),
      budget_share: expect.any(Number),
      include_names: true,
      max_recursion: 3,
      time_zone: 'UTC',
      speaker_names: 'cast',
      chat_author_note: false,
      chat_books: false,
    });
    expect(doc.run.books).toEqual([{ binding: 'harbor', name: expect.any(String), scope: 'session', revision: expect.any(String), entries: 5, settings: { scan_depth: 2, recursion: true } }]);
    expect(doc.turns.every((t) => t.cost_scale === undefined && t.message_count! > 0)).toBe(true);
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

  test('a request that cannot be built: --all lists it as an unavailable turn (and the skip notice), --turn refuses it', () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'x'.repeat(4000) }, { name: 'Mira', is_user: false, mes: 'Ok.' }]);
    const inputs = readReplayInputs({ home: files.dir, card: files.card, chat: files.chat });
    const all = explainReplayed(inputs, { all: true, window: 300 });
    expect(all.ok && all.skipped.map((s) => s.index)).toEqual([2]);
    const doc = okTrace(all);
    expect(doc.turns).toEqual([
      {
        index: 2,
        message_id: expect.any(String),
        chat_length: 2,
        generation: 'normal',
        greeting_index: 0,
        seed: String(replaySeed(0n, 2)),
        status: 'unavailable',
        entries: [],
        deliveries: [],
        diagnostics: [{ code: 'turn.context_exceeded', severity: 'warning', message: expect.stringContaining('cannot be built'), data: { code: 'context_length_exceeded' } }],
      },
    ]);
    // No turn was built: the run still states the room it would have had and the books it reads.
    expect(doc.run.settings).toMatchObject({ window: 300, reserve: 150, budget: 38 });
    expect(doc.run.books).toEqual([]);
    expect(okTrace(explainReplayed(inputs, { last: 1, window: 300 })).turns.map((t) => t.status)).toEqual(['unavailable']);
    expect(explainReplayed(inputs, { turn: 2, window: 300 })).toMatchObject({ ok: false, code: 'context_length_exceeded' });
  });

  test("the window: --window, else the preset's max context (larger than the default too), else the default", () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'The beacon.' }, { name: 'Mira', is_user: false, mes: 'Yes.' }]);
    const inputs = readReplayInputs({ home: files.dir, card: files.card, lore: [files.world], chat: files.chat });
    const withMax = (maxContext: number): ReplayInputs => ({ ...inputs, preset: { ...inputs.preset, context: { ...inputs.preset.context, maxContext } } });
    const settings = (i: ReplayInputs, window?: number) => okTrace(explainReplayed(i, window !== undefined ? { window } : {})).run.settings!;
    const big = settings(withMax(100000));
    expect(big['window']).toBe(100000);
    expect(okTrace(explainReplayed(withMax(100000))).turns[0]!.budget!.limit).toBe(big['budget'] as number);
    expect(settings(withMax(12000))['window']).toBe(12000);
    expect(settings(inputs)['window']).toBe(32768);
    expect(settings(withMax(100000), 5000)['window']).toBe(5000);
    expect(settings(withMax(4000), 50000)['window']).toBe(50000);
    expect((big['budget'] as number) > (settings(inputs)['budget'] as number)).toBe(true);
  });

  test('no turn built: run.books and run.settings are what a built turn of the same inputs states', () => {
    const answered = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'The beacon.' }, { name: 'Mira', is_user: false, mes: 'Yes.' }]);
    const greetingOnly = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }]);
    for (const window of [undefined, 3000]) {
      const opts = { all: true, ...(window !== undefined ? { window } : {}) };
      const built = okTrace(explainReplayed(readReplayInputs({ home: answered.dir, card: answered.card, lore: [answered.world], chat: answered.chat }), opts));
      const idle = okTrace(explainReplayed(readReplayInputs({ home: greetingOnly.dir, card: greetingOnly.card, lore: [greetingOnly.world], chat: greetingOnly.chat }), opts));
      expect(built.turns.length).toBe(1);
      expect(idle.turns).toEqual([]);
      expect(idle.run.settings).toEqual(built.run.settings!);
      expect(idle.run.books).toEqual(built.run.books);
      expect(idle.run.books[0]!.entries).toBe(Object.keys(WORLD.entries).length);
    }
  });

  test('books[].settings: each book its own scan depth and recursion; run.settings has none of them', () => {
    const files = writeInputs([HEADER, { name: 'Mira', is_user: false, mes: 'Hello.' }, { name: 'Levi', is_user: true, mes: 'The beacon.' }, { name: 'Mira', is_user: false, mes: 'Yes.' }]);
    // A native library book may set its own scan depth and recursion (an imported ST world never does).
    const home = tmp('rp-core-explain-lib-');
    const book: LoreBook = { name: 'Deep', scanDepth: 6, recursive: false, entries: [{ id: 'd1', keys: ['beacon'], content: 'Deep fact.', position: 'after' }] };
    const deep = saveToLibrary(home, 'lorebooks', book.name, book).id;
    const both = okTrace(explainReplayed(readReplayInputs({ home, card: files.card, lore: [files.world, deep], chat: files.chat }))).run;
    expect(both.books.map((b) => [b.binding, b.settings])).toEqual([
      ['harbor', { scan_depth: 2, recursion: true }],
      [deep, { scan_depth: 6, recursion: false }],
    ]);
    for (const key of ['scan_depth', 'recursion', 'scan_depth_by_book', 'recursion_by_book', 'token_scale', 'token_scale_by_turn', 'budget_by_turn']) {
      expect(both.settings![key]).toBeUndefined();
    }
    // The budget is the newest turn's.
    const doc = okTrace(explainReplayed(readReplayInputs({ home: files.dir, card: files.card, lore: [files.world], chat: files.chat }), { all: true }));
    expect(doc.run.settings!['budget']).toBe(doc.turns.at(-1)!.budget!.limit);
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
    // The second Harbor is read once by name (it shadows the first), as a session would: the first is
    // listed with shadowed_by and its entry count, before the book read in its place, and has no decisions.
    const doc = okTrace(explainReplayed(inputs));
    expect(doc.run.books.map((b) => [b.binding, b.shadowed_by])).toEqual([
      [libId, undefined],
      ['harbor', 'harbor-2'],
      ['harbor-2', undefined],
    ]);
    expect(doc.run.books[1]).toEqual({ binding: 'harbor', name: expect.any(String), scope: 'session', entries: 5, shadowed_by: 'harbor-2' });
    expect(doc.turns[0]!.entries.some((d) => d.ref.binding === 'harbor')).toBe(false);
    // The run says so once, not on every turn.
    const shadow = (doc.run.diagnostics ?? []).filter((d) => d.code === 'accounting.book_shadowed');
    expect(shadow).toEqual([{ code: 'accounting.book_shadowed', severity: 'info', message: expect.stringContaining('Book harbor was not read: harbor-2 has the same name'), data: { binding: 'harbor', shadowed_by: 'harbor-2' } }]);
    expect(doc.turns.flatMap((t) => t.diagnostics ?? []).filter((d) => d.code === 'accounting.book_shadowed')).toEqual([]);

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

describe('explain, replayed: 0.2 run facts', () => {
  /** A chat of `n` answers after the greeting, each to a user line from SAYS. */
  const answers = (n: number): object[] => [
    HEADER,
    { name: 'Mira', is_user: false, mes: 'Hello.' },
    ...SAYS.slice(0, n).flatMap((t, i) => [
      { name: 'Levi', is_user: true, mes: t },
      { name: 'Mira', is_user: false, mes: `Answer ${i}.` },
    ]),
  ];

  test('--last N: every answer is replayed for its timers, the newest N are kept', () => {
    const files = writeInputs(answers(SAYS.length));
    const inputs = readReplayInputs({ home: files.dir, card: files.card, lore: [files.world], chat: files.chat });
    const all = okTrace(explainReplayed(inputs, { all: true }));
    const last = okTrace(explainReplayed(inputs, { last: 3 }));
    expect(last.turns).toEqual(all.turns.slice(-3).map((t, i) => (i === 0 ? { ...t, diagnostics: [all.turns[0]!.diagnostics![0]!, ...(t.diagnostics ?? [])] } : t)));
    expect(last.turns[0]!.diagnostics!.map((d) => d.code)).toEqual(['replay.simulated_seed']);
    // More than there are: all of them.
    expect(okTrace(explainReplayed(inputs, { last: 99 })).turns).toEqual(all.turns);
    for (const bad of [0, -1, 1.5]) expect(explainReplayed(inputs, { last: bad })).toMatchObject({ ok: false, code: 'invalid_params' });
    expect(explainReplayed(inputs, { last: 1, turn: 2 })).toMatchObject({ ok: false, code: 'invalid_params' });
  });

  test('previous: --turn also gives the run with the previous answer that could be built', () => {
    const files = writeInputs([
      HEADER,
      { name: 'Mira', is_user: false, mes: 'Hello.' },
      { name: 'Levi', is_user: true, mes: 'The beacon.' },
      { name: 'Mira', is_user: false, mes: 'Yes.' },
      // Too long for the window below: an answer that cannot be built is passed over.
      { name: 'Levi', is_user: true, mes: 'x'.repeat(4000) },
      { name: 'Mira', is_user: false, mes: 'Ok.' },
      { name: 'Levi', is_user: true, mes: 'The mill.' },
      { name: 'Mira', is_user: false, mes: 'Turning.' },
    ]);
    const inputs = readReplayInputs({ home: files.dir, card: files.card, lore: [files.world], chat: files.chat });
    const r = explainReplayed(inputs, { turn: 6, previous: true, window: 1000 });
    const doc = okTrace(r);
    expect(doc.turns.map((t) => t.index)).toEqual([6]);
    if (!r.ok || !r.withPrevious) throw new Error('no previous');
    expect(validateTrace(r.withPrevious)).toEqual([]);
    expect(r.withPrevious.turns.map((t) => t.index)).toEqual([2, 6]);
    expect(r.withPrevious.turns[1]!.entries).toEqual(doc.turns[0]!.entries);
    const all = okTrace(explainReplayed(inputs, { all: true, window: 1000 }));
    expect(all.turns.map((t) => [t.index, t.status ?? 'ok'])).toEqual([
      [2, 'ok'],
      [4, 'unavailable'],
      [6, 'ok'],
    ]);
    expect(r.withPrevious.turns[0]!.entries).toEqual(all.turns[0]!.entries);
    // The first answer has none; without the option there is none either.
    const first = explainReplayed(inputs, { turn: 2, previous: true, window: 1000 });
    expect(first.ok && first.withPrevious).toBeUndefined();
    const plain = explainReplayed(inputs, { turn: 6, window: 1000 });
    expect(plain.ok && plain.withPrevious).toBeUndefined();
  });

  test("run.source: SillyTavern's own signs, a file without them, --source-engine", () => {
    const run = (rows: object[], sourceEngine?: string) => {
      const files = writeInputs(rows);
      return okTrace(explainReplayed(readReplayInputs({ home: files.dir, card: files.card, chat: files.chat }), sourceEngine !== undefined ? { sourceEngine } : {})).run;
    };
    const differs = (r: TraceDocument['run']) => (r.diagnostics ?? []).filter((d) => d.code === 'replay.policy_differs_from_source');
    const chat = answers(1).slice(1);
    // The header ST writes today: both names "unused".
    const st = run([{ ...HEADER, user_name: 'unused', character_name: 'unused' }, ...chat]);
    expect(st.source).toEqual({ engine: 'sillytavern', format: 'st-chat-jsonl' });
    expect(differs(st)).toEqual([]);
    const unknown = run([HEADER, ...chat]);
    expect(unknown.source).toEqual({ engine: 'unknown', format: 'st-chat-jsonl' });
    expect(differs(unknown)).toEqual([
      {
        code: 'replay.policy_differs_from_source',
        severity: 'warning',
        message: expect.stringContaining('not what the source engine sent'),
        data: { source: 'unknown', policy: TRACE_POLICY },
      },
    ]);
    const named = run([HEADER, ...chat], 'rolecall');
    expect(named.source).toEqual({ engine: 'rolecall', format: 'st-chat-jsonl' });
    expect(differs(named)[0]!.data).toEqual({ source: 'rolecall', policy: TRACE_POLICY });
    const sayST = run([HEADER, ...chat], 'sillytavern');
    expect(sayST.source).toEqual({ engine: 'sillytavern', format: 'st-chat-jsonl' });
    expect(differs(sayST)).toEqual([]);
    const files = writeInputs([HEADER, ...chat]);
    expect(explainReplayed(readReplayInputs({ home: files.dir, card: files.card, chat: files.chat }), { sourceEngine: ' ' })).toMatchObject({ ok: false, code: 'invalid_params' });
  });

  test('acceptance 8: load findings keep their stderr lines byte for byte and are in run.diagnostics with their codes', () => {
    const dir = tmp('rp-core-explain-load-');
    const f = { card: join(dir, 'wren.json'), world: join(dir, 'cove.json'), fog: join(dir, 'fog.json'), preset: join(dir, 'preset.json'), signs: join(dir, 'signs.json'), chat: join(dir, 'chat.jsonl') };
    writeFileSync(f.card, JSON.stringify(LOAD.CARD));
    writeFileSync(f.world, JSON.stringify(LOAD.WORLD));
    writeFileSync(f.fog, JSON.stringify(LOAD.WORLD_DEPTH_ONLY));
    writeFileSync(f.preset, JSON.stringify(LOAD.PRESET));
    writeFileSync(f.signs, JSON.stringify(LOAD.PRESET_RC_SIGNS));
    writeFileSync(f.chat, LOAD.jsonl(LOAD.CHAT_LINES));
    const inputs = readReplayInputs({ home: join(dir, 'home'), card: f.card, lore: [f.world, f.fog], preset: f.preset, chat: f.chat });
    // The lines as explain printed them before 0.2: `<ref>: <message>` per import warning, `chat: <message>`.
    const was = (file: string) => readImportFile(file).warnings.map((w) => `${file}: ${w.message}`);
    const chatLines = parseStChat(LOAD.jsonl(LOAD.CHAT_LINES)).warnings.map((w) => `chat: ${w.message}`);
    expect(inputs.notices).toEqual([...was(f.card), ...was(f.world), ...was(f.fog), ...was(f.preset), ...chatLines]);
    expect(inputs.findings.flatMap((x) => (x.text !== undefined ? [x.text] : []))).toEqual(inputs.notices);

    const r = explainReplayed(inputs);
    const doc = okTrace(r);
    expect(r.ok && r.notices).toEqual(inputs.notices);
    expect(r.ok && r.findings.slice(0, inputs.findings.length)).toEqual(inputs.findings);
    const diags = doc.run.diagnostics!;
    expect(diags.slice(0, inputs.findings.length)).toEqual(inputs.findings.map((x) => x.diagnostic));
    const codes = (code: string) => diags.filter((d) => d.code === code);
    // One per ignored field, each naming its book; the two-field line is printed once.
    expect(codes('import.book_setting_ignored').map((d) => d.data)).toEqual([
      { field: 'scan_depth', value: 4, binding: 'lantern-cove' },
      { field: 'recursive_scanning', value: false, binding: 'lantern-cove' },
      { field: 'scan_depth', value: 6, binding: 'fog-shelf' },
    ]);
    expect(codes('import.book_setting_ignored').every((d) => d.severity === 'warning')).toBe(true);
    const twoFields = inputs.findings.filter((x) => x.diagnostic.code === 'import.book_setting_ignored' && x.diagnostic.data!['binding'] === 'lantern-cove');
    expect(twoFields.map((x) => x.text !== undefined)).toEqual([true, false]);
    expect(codes('import.field_kept').map((d) => d.data!['field'])).toEqual(expect.arrayContaining(['sparkle', 'mood', 'flavour']));
    expect(codes('import.unknown_macro').map((d) => d.data)).toEqual(expect.arrayContaining([{ macro: 'weather' }, { macro: 'tide' }]));
    expect(codes('import.chat_hidden').map((d) => d.data)).toEqual([{ count: 1 }]);
    expect(codes('import.chat_row_skipped')).toHaveLength(1);
    expect(diags.every((d) => /^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(d.code))).toBe(true);
    // data never holds a file path.
    expect(JSON.stringify(diags.map((d) => d.data ?? {}))).not.toContain(dir);
    // Trace 0.2 revision 3 §3: a finding about a book carries data.binding; the card's own fields name no book.
    const keptFrom = (field: string) => codes('import.field_kept').find((d) => d.data!['field'] === field)!.data!['binding'];
    expect(keptFrom('sparkle')).toBeUndefined();
    expect(codes('import.field_kept').filter((d) => d.data!['binding'] !== undefined).every((d) => ['lantern-cove', 'fog-shelf'].includes(d.data!['binding'] as string))).toBe(true);

    // A RoleCall preset read with RoleCall's rules.
    const rc = readReplayInputs({ home: join(dir, 'home'), card: f.card, preset: f.signs, chat: f.chat });
    expect(rc.findings.filter((x) => x.diagnostic.code === 'import.preset_rules').map((x) => x.diagnostic.data)).toEqual([expect.objectContaining({ rules: 'rolecall' })]);
  });

  test('load findings about a book carry data.binding, the stderr lines unchanged (Trace §3, revision 3)', () => {
    const dir = tmp('rp-core-explain-binding-');
    const card = structuredClone(LOAD.CARD) as unknown as { data: Record<string, unknown> };
    card.data['character_book'] = { scan_depth: 5, oddity: 1, entries: [{ id: 0, keys: ['lamp'], content: 'A lamp.', weird: 2 }] };
    const world = { ...structuredClone(LOAD.WORLD), shelf_colour: 'grey' };
    const f = { card: join(dir, 'wren.json'), world: join(dir, 'cove.json'), chat: join(dir, 'chat.jsonl') };
    writeFileSync(f.card, JSON.stringify(card));
    writeFileSync(f.world, JSON.stringify(world));
    writeFileSync(f.chat, LOAD.jsonl(LOAD.CHAT_LINES));
    const inputs = readReplayInputs({ home: join(dir, 'home'), card: f.card, lore: [f.world], chat: f.chat });
    const was = (file: string) => readImportFile(file).warnings.map((w) => `${file}: ${w.message}`);
    expect(inputs.notices.slice(0, was(f.card).length + was(f.world).length)).toEqual([...was(f.card), ...was(f.world)]);
    const kept = (field: string) => inputs.findings.find((x) => x.diagnostic.code === 'import.field_kept' && x.diagnostic.data!['field'] === field)!.diagnostic.data;
    // The embedded book's whole-book field and entry field name the card's book; the card's own field names none.
    expect(kept('oddity')).toEqual({ field: 'oddity', binding: '@card' });
    expect(kept('weird')).toEqual({ field: 'weird', binding: '@card' });
    expect(kept('sparkle')).toEqual({ field: 'sparkle' });
    expect(inputs.findings.filter((x) => x.diagnostic.code === 'import.book_setting_ignored').map((x) => x.diagnostic.data)).toEqual(
      expect.arrayContaining([{ field: 'scan_depth', value: 5, binding: '@card' }]),
    );
    // A file book's unknown book field (a finding about the whole book) names its binding.
    expect(kept('shelf_colour')).toEqual({ field: 'shelf_colour', binding: 'lantern-cove' });
  });

  test('a library book keeps its ignored scan settings in extras: diagnostics, no stderr line (as before)', () => {
    const files = writeInputs(answers(1));
    const home = tmp('rp-core-explain-lib-');
    const imported = readImportFile(writeWorld(files.dir, LOAD.WORLD_DEPTH_ONLY), { expect: 'lorebook' });
    const id = saveToLibrary(home, 'lorebooks', 'Fog Shelf', imported.value).id;
    const inputs = readReplayInputs({ home, card: files.card, lore: [id], chat: files.chat });
    expect(inputs.notices).toEqual([]);
    expect(inputs.findings.map((x) => [x.text, x.diagnostic.code, x.diagnostic.data])).toEqual([[undefined, 'import.book_setting_ignored', { field: 'scan_depth', value: 6, binding: id }]]);
  });

  test('--chat <story>.rolecall: the active path replayed, run.source rolecall; a group story is refused', () => {
    const dir = tmp('rp-core-explain-story-');
    const { files } = converted();
    const story = join(dir, 'harbor.rolecall');
    writeFileSync(story, storyZip());
    const inputs = readReplayInputs({ home: join(dir, 'home'), card: files.card, lore: [files.world], chat: story });
    expect(inputs.chat.source).toEqual({ engine: 'rolecall', version: '0.0.0-test', format: 'rolecall-story' });
    expect(inputs.persona.name).toBe('Levi');
    const doc = okTrace(explainReplayed(inputs, { all: true }));
    expect(doc.run.source).toEqual({ engine: 'rolecall', version: '0.0.0-test', format: 'rolecall-story' });
    expect(doc.run.diagnostics!.filter((d) => d.code === 'replay.policy_differs_from_source').map((d) => d.data)).toEqual([{ source: 'rolecall', policy: TRACE_POLICY }]);
    // The active version of the last answer (the first of its two swipes) is the one replayed.
    expect(doc.turns.map((t) => t.index)).toEqual([2, 4]);
    expect(doc.turns[0]!.entries.find((d) => d.ref.entry === '0')).toMatchObject({ result: 'delivered', via: 'key' });

    const group = join(dir, 'group.rolecall');
    writeFileSync(group, storyZip(true));
    let refused: unknown;
    try {
      readReplayInputs({ home: join(dir, 'home'), card: files.card, chat: group });
    } catch (e) {
      refused = e;
    }
    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).code).toBe('invalid_params');
    expect((refused as Refusal).message).toContain('group stories are not supported');
  });
});

/** A world file written next to the others. */
function writeWorld(dir: string, world: object): string {
  const file = join(dir, `world-${Object.keys(world).length}.json`);
  writeFileSync(file, JSON.stringify(world));
  return file;
}

/** A made-up RoleCall story export: Mira and Levi at the harbor, the last answer with two swipes; `group` adds a second card. */
function storyZip(group = false): Uint8Array {
  const id = '22222222-bbbb-4bbb-8bbb-000000000002';
  const at = (i: number): number => Date.parse('2026-05-01T20:00:00.000Z') + i * 60_000;
  const line = (index: number, role: 'user' | 'assistant', content: string, swipes: string[] = [content]) => ({
    index,
    message_id: `h${index}`,
    role,
    is_user: role === 'user',
    content,
    timestamp: at(index),
    swipes: swipes.map((s, j) => ({ content: s, timestamp: at(index) + j * 1000 })),
  });
  const lines = [
    line(0, 'assistant', 'Hello.'),
    line(1, 'user', 'I see the beacon.'),
    line(2, 'assistant', 'It burns.'),
    line(3, 'user', 'And the mill?'),
    line(4, 'assistant', 'It turns.', ['It turns.', 'It stops.']),
  ];
  const card = { spec: 'chara_card_v3', spec_version: '3.0', data: { name: 'Mira', description: 'A harbor pilot.', first_mes: 'Hello.', extensions: {} } };
  return writeZip([
    {
      name: 'manifest.json',
      data: JSON.stringify({
        format: 'rolecall-story-zip',
        version: 1,
        exported_at: '2026-05-02T09:00:00.000Z',
        root_chat_id: id,
        main_chat_id: id,
        app_version: '0.0.0-test',
        character_id: 'char-1',
        persona_id: 'persona-1',
        lorebook_ids: [],
        chat_ids: [id],
        failed_chunks: [],
      }),
    },
    { name: 'characters/Mira.json', data: JSON.stringify(card) },
    ...(group ? [{ name: 'characters/Tess.json', data: JSON.stringify({ ...card, data: { ...card.data, name: 'Tess' } }) }] : []),
    { name: 'personas/Levi.json', data: JSON.stringify({ id: 'persona-1', name: 'Levi', description: 'A visitor.' }) },
    {
      name: 'chats/main-22222222/chat.json',
      data: JSON.stringify({ id, parent_chat_id: null, is_main_timeline: true, active_lorebooks: [], config: {}, created_at: '2026-05-01T19:59:00.000Z' }),
    },
    { name: 'chats/main-22222222/messages.jsonl', data: `${lines.map((l) => JSON.stringify(l)).join('\n')}\n` },
  ]);
}
