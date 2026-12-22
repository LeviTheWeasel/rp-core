// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Acceptance 6 (D-251): replayed timers against the live truth. A world book with the brief's
// sticky 2 / cooldown 2 entry, a sticky 3 one, a delay 3 one, and two seed-dependent ones (a 50% roll,
// a contested group) is played live in rp-core for seven answers on the scripted provider. The same
// chat, written by the test as a SillyTavern JSONL file, is replayed in file mode with the live seeds
// (the seedOf hook). Per answer, the replay must give
// - the entries the live turn actually fired (its stored trace.lore.fired, the ground truth, not a
//   recomputation), and
// - the same decisions as the recorded explain of the live session (result, stage, reason, via and
//   the timers' remaining turns).
// Timers count messages, as in ST, and each answer here follows a user message, so the chat grows by
// two per answer: a sticky 2 window closes before the next answer and shows only through the
// cooldown 2 that starts at its end; the sticky 3 entry shows a sticky carry. replay.test.ts has the
// same oracle without randomness; here the seeds decide the roll and the group, so a replay that
// ignored them, or the simulated fires, would fail.
import { afterEach, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { explainRecorded, explainReplayed, readRecordedSession, readReplayInputs, type ExplainOutcome } from '../../src/explain/replay.ts';
import type { TraceDecision, TraceDocument } from '../../src/explain/types.ts';
import { readImportFile } from '../../src/formats/import.ts';
import { saveToLibrary } from '../../src/formats/library.ts';
import { entryLabel } from '../../src/lore/engine.ts';
import { defaultCounter } from '../../src/prompt/tokens.ts';
import { calls, LEVI, rig, turnOf } from '../engine-m5a/kit.ts';
import type { Rig } from '../engine/kit.ts';
import { validateTrace } from './schema-helper.ts';

const rigs: Rig[] = [];
const dirs: string[] = [];
afterEach(async () => {
  for (const r of rigs.splice(0)) await r.engine.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const CARD = {
  spec: 'chara_card_v2',
  spec_version: '2.0',
  data: {
    name: 'Mira',
    description: 'A harbor pilot.',
    personality: '',
    scenario: '',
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

const WORLD = {
  entries: {
    '0': { uid: 0, key: ['beacon'], keysecondary: [], comment: 'Sticky 2, cooldown 2', content: 'The beacon burns.', position: 1, order: 100, sticky: 2, cooldown: 2 },
    '1': { uid: 1, key: ['mill'], keysecondary: [], comment: 'Sticky 3', content: 'The mill turns.', position: 1, order: 100, sticky: 3 },
    '2': { uid: 2, key: [], keysecondary: [], comment: 'Delay', content: 'Late fact.', position: 0, order: 100, constant: true, delay: 3 },
    '3': { uid: 3, key: [], keysecondary: [], comment: 'Coin', content: 'Maybe.', position: 0, order: 100, constant: true, useProbability: true, probability: 50 },
    '4': { uid: 4, key: [], keysecondary: [], comment: 'Rain', content: 'Rain.', position: 0, order: 100, constant: true, group: 'weather' },
    '5': { uid: 5, key: [], keysecondary: [], comment: 'Storm', content: 'Storm.', position: 0, order: 100, constant: true, group: 'weather' },
  },
};

/** Seven answers: the beacon and the mill come and go so each timer opens, runs and closes. */
const SAYS = ['The beacon and the mill.', 'Quiet.', 'The mill again.', 'Nothing.', 'The mill, the beacon.', 'The mill.', 'Still.'];

const okTrace = (o: ExplainOutcome): TraceDocument => {
  if (!o.ok) throw new Error(`explain refused: ${o.code} ${o.message}`);
  expect(validateTrace(o.trace)).toEqual([]);
  return o.trace;
};

const view = (d: TraceDecision) => ({ ref: d.ref, result: d.result, stopped_at: d.stopped_at, reason: d.reason, via: d.via, timers: d.timers });
/** What a turn fired (and so commits for the timers): delivered, fired empty, or stopped only at placement. */
const firedOf = (entries: readonly TraceDecision[]): string[] =>
  entries.filter((d) => d.result !== 'stopped' || d.stopped_at === 'placement').map((d) => entryLabel(d.ref.binding, d.ref.entry));

test('acceptance 6: sticky 2, cooldown 2 and delay 3 replayed from an ST chat equal the live turns, seed for seed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rp-core-explain-timers-'));
  dirs.push(dir);
  const cardFile = join(dir, 'mira.json');
  const worldFile = join(dir, 'harbor.json');
  writeFileSync(cardFile, JSON.stringify(CARD));
  writeFileSync(worldFile, JSON.stringify(WORLD));
  // The live session runs the card and the book exactly as file mode reads them.
  const character = readImportFile(cardFile, { expect: 'character' });
  const book = readImportFile(worldFile, { expect: 'lorebook' });
  if (character.kind !== 'character' || book.kind !== 'lorebook') throw new Error('fixture kinds');

  const r = await rig(calls(...SAYS.map((_, i) => [{ text: `Answer ${i}.` }])));
  rigs.push(r);
  const bookId = saveToLibrary(r.home, 'lorebooks', book.value.name, book.value).id;
  const s = r.engine.createSession({ character: character.value, persona: LEVI, config: { lorebooks: [bookId], compendium: { enabled: false } } });
  for (const text of SAYS) {
    s.send({ text, expectedVersion: s.version() });
    const t = await turnOf(s);
    if (t.out.type !== 'done') throw new Error(JSON.stringify(t.out));
  }

  const rec = readRecordedSession(r.home, s.id);
  const path = rec.view.path;
  const seeds = new Map<number, number>();
  const liveFired = new Map<number, string[]>();
  path.forEach((m, i) => {
    const trace = rec.tree.msgs.get(m.id)?.trace;
    if (!trace) return;
    seeds.set(i, trace.seed);
    // The book's binding differs between the modes (library id live, the file's name replayed).
    liveFired.set(i, trace.lore.fired.map((f) => entryLabel(f.book === bookId ? 'harbor' : f.book, f.id)).sort());
  });
  expect(liveFired.size).toBe(SAYS.length);
  const recorded = okTrace(explainRecorded({ home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() }, rec, { all: true }));

  // The chat as a SillyTavern export, written by the test.
  const chat = join(dir, 'chat.jsonl');
  const text = (i: number): string => path[i]!.blocks.map((b) => (b.k === 'text' ? b.text : '')).join('');
  const rows: object[] = [{ user_name: 'Levi', character_name: 'Mira', chat_metadata: {} }];
  path.forEach((m, i) => rows.push({ name: m.role === 'user' ? 'Levi' : 'Mira', is_user: m.role === 'user', mes: text(i) }));
  writeFileSync(chat, rows.map((x) => JSON.stringify(x)).join('\n'));

  const inputs = readReplayInputs({ home: join(dir, 'no-home'), card: cardFile, lore: [worldFile], chat });
  const window = recorded.run.settings!['window'] as number;
  const replayed = okTrace(explainReplayed(inputs, { all: true, window, seedOf: (i) => seeds.get(i)! }));

  expect(replayed.turns.map((t) => t.index)).toEqual(recorded.turns.map((t) => t.index));
  expect(replayed.turns).toHaveLength(SAYS.length);
  replayed.turns.forEach((t, k) => {
    const live = recorded.turns[k]!;
    expect(t.seed).toBe(live.seed);
    // The ground truth: what the live turn fired.
    expect({ index: t.index, fired: firedOf(t.entries).sort() }).toEqual({ index: t.index, fired: liveFired.get(t.index)! });
    // And decision for decision, the recorded explain (bindings aside).
    expect(t.entries.map(view).map((d) => ({ ...d, ref: { ...d.ref, binding: 'b' } }))).toEqual(live.entries.map(view).map((d) => ({ ...d, ref: { ...d.ref, binding: 'b' } })));
  });

  // The fixture reaches every timer, open and running, and the seeds decide something.
  const all = replayed.turns.flatMap((t) => t.entries);
  const by = (id: string) => all.filter((d) => d.ref.entry === id);
  expect(by('0').some((d) => d.reason === 'cooldown' && d.timers?.cooldown_left !== undefined)).toBe(true);
  expect(by('1').some((d) => d.via === 'sticky' && d.timers?.sticky_left !== undefined)).toBe(true);
  expect(by('2').some((d) => d.reason === 'delay' && d.timers?.delay_left !== undefined)).toBe(true);
  expect(by('2').some((d) => d.result === 'delivered')).toBe(true);
  const coin = by('3').map((d) => d.result);
  expect(coin).toContain('delivered');
  expect(coin).toContain('stopped');

  // Other seeds give other rolls: the per-answer seeds are what made the replay match.
  const reseeded = okTrace(explainReplayed(inputs, { all: true, window, seed: 1n }));
  const rolls = (d: TraceDocument): string => JSON.stringify(d.turns.map((t) => t.entries.filter((x) => ['3', '4', '5'].includes(x.ref.entry)).map(view)));
  expect(rolls(reseeded)).not.toBe(rolls(replayed));
});
