// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Acceptance 2 (complete accounting, D-249, spec §3): every turn has exactly one decision per entry of
// every bound book, disabled entries included; books in binding order (persona, card, notes, the
// session's books in config order, never sorted), entries in book order; run.books lists the same
// books in the same order with their entry counts; and the spec's semantic rules hold (every ref
// resolves to a bound book, placement.delivery indexes the turn's deliveries and that delivery names
// the entry). Both modes, every answer (--all).
import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { explainRecorded, explainReplayed, readRecordedSession, readReplayInputs, type ExplainCtx, type ExplainOutcome } from '../../src/explain/replay.ts';
import type { TraceDocument, TraceTurn } from '../../src/explain/types.ts';
import type { Character, LoreBook, LoreEntry, Persona } from '../../src/formats/native.ts';
import { defaultCounter } from '../../src/prompt/tokens.ts';
import { calls, LEVI, MIRA, putBook, rig, turnOf } from '../engine-m5a/kit.ts';
import type { Rig } from '../engine/kit.ts';
import { validateTrace } from './schema-helper.ts';

const rigs: Rig[] = [];
const dirs: string[] = [];
afterEach(async () => {
  for (const r of rigs.splice(0)) await r.engine.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const e = (id: string, keys: string[], patch: Partial<LoreEntry> = {}): LoreEntry => ({ id, title: id, keys, content: `${id} text.`, position: 'before', ...patch });

/** Entry ids deliberately not in sorted order, a disabled one in each book. */
const PERSONA_BOOK: LoreBook = { name: 'Levi notes', entries: [e('p2', ['beacon']), e('p1', [], { enabled: false }), e('p0', ['nothing'])] };
const CARD_BOOK: LoreBook = { name: 'Mira notes', entries: [e('c9', [], { constant: true }), e('c1', ['beacon'], { enabled: false })] };
const ZETA: LoreBook = { name: 'Zeta', entries: [e('z3', ['mill']), e('z1', ['beacon'], { enabled: false }), e('z2', [], { constant: true }), e('z0', ['rain'])] };
const ALPHA: LoreBook = { name: 'Alpha', entries: [e('a1', ['beacon']), e('a0', [], { enabled: false })] };

const SAYS = ['I see the beacon.', 'And the mill?', 'Rain on the harbor.'];

const okTrace = (o: ExplainOutcome): TraceDocument => {
  if (!o.ok) throw new Error(`explain refused: ${o.code} ${o.message}`);
  expect(validateTrace(o.trace)).toEqual([]);
  return o.trace;
};

const label = (binding: string, entry: string): string => `${binding}:${entry}`;

/** Spec §3's accounting and semantic rules for one document whose bound books are `books`, in order. */
function accounted(doc: TraceDocument, books: { binding: string; book: LoreBook; counted: boolean }[]): void {
  expect(doc.run.books.map((b) => b.binding)).toEqual(books.map((b) => b.binding));
  doc.run.books.forEach((b, i) => {
    expect(b.name).toBe(books[i]!.book.name);
    // The notes book changes per turn: no count (D-249).
    if (books[i]!.counted) expect(b.entries).toBe(books[i]!.book.entries.length);
    else expect(b.entries).toBeUndefined();
  });
  const want = books.flatMap((b) => b.book.entries.map((x) => label(b.binding, x.id)));
  expect(doc.turns.length).toBeGreaterThan(0);
  for (const t of doc.turns) {
    expect(t.entries.map((d) => label(d.ref.binding, d.ref.entry))).toEqual(want);
    // Disabled entries are decided, at eligibility.
    for (const b of books) {
      for (const x of b.book.entries.filter((y) => y.enabled === false)) {
        expect(t.entries.find((d) => d.ref.binding === b.binding && d.ref.entry === x.id)).toMatchObject({ result: 'stopped', stopped_at: 'eligibility', reason: 'disabled' });
      }
    }
    semantics(t, new Set(doc.run.books.map((b) => b.binding)));
  }
}

/** §3 semantic validation of a turn: refs resolve, placement.delivery points at a delivery naming the entry. */
function semantics(t: TraceTurn, bound: Set<string>): void {
  const decided = new Set(t.entries.map((d) => label(d.ref.binding, d.ref.entry)));
  expect(decided.size).toBe(t.entries.length);
  for (const d of t.entries) {
    expect(bound.has(d.ref.binding)).toBe(true);
    if (d.result === 'delivered') {
      const at = d.placement!.delivery!;
      expect(t.deliveries[at]!.entries).toContainEqual(d.ref);
    }
  }
  t.deliveries.forEach((dl, i) => {
    expect(dl.index).toBe(i);
    for (const r of dl.entries) {
      expect(decided.has(label(r.binding, r.entry))).toBe(true);
      expect(t.entries.find((d) => d.ref.binding === r.binding && d.ref.entry === r.entry)!.result).toBe('delivered');
    }
  });
}

describe('acceptance 2: complete accounting', () => {
  test('recorded: persona, card, notes, then the session books in config order; every entry, disabled ones too', async () => {
    const r = await rig(calls(...SAYS.map((_, i) => [{ text: `Answer ${i}.` }])));
    rigs.push(r);
    const zeta = putBook(r.home, ZETA);
    const alpha = putBook(r.home, ALPHA);
    const character: Character = { ...MIRA, book: CARD_BOOK };
    const persona: Persona = { ...LEVI, book: PERSONA_BOOK };
    // Zeta before Alpha: the config's order, not the ids' or names' order.
    const s = r.engine.createSession({ character, persona, config: { lorebooks: [zeta, alpha], compendium: { enabled: false } } });
    s.memoryAdd({ title: 'Harbor watch', keys: ['harbor'], content: 'The watch changes at dusk.' });
    for (const text of SAYS) {
      s.send({ text, expectedVersion: s.version() });
      const t = await turnOf(s);
      if (t.out.type !== 'done') throw new Error(JSON.stringify(t.out));
    }
    const ctx: ExplainCtx = { home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() };
    const doc = okTrace(explainRecorded(ctx, readRecordedSession(r.home, s.id), { all: true }));
    expect(doc.turns).toHaveLength(SAYS.length);
    const notes = doc.run.books.find((b) => b.binding === '@notes');
    expect(notes).toMatchObject({ scope: 'other' });
    const notesBook: LoreBook = { name: notes!.name, entries: doc.turns[0]!.entries.filter((d) => d.ref.binding === '@notes').map((d) => e(d.ref.entry, [])) };
    expect(notesBook.entries).toHaveLength(1);
    accounted(doc, [
      { binding: '@persona', book: PERSONA_BOOK, counted: true },
      { binding: '@card', book: CARD_BOOK, counted: true },
      { binding: '@notes', book: notesBook, counted: false },
      { binding: zeta, book: ZETA, counted: true },
      { binding: alpha, book: ALPHA, counted: true },
    ]);
    expect(doc.run.books.map((b) => b.scope)).toEqual(['persona', 'card', 'other', 'session', 'session']);
    // Something was delivered from each kind of book, so the order is not an artifact of empty turns.
    const delivered = new Set(doc.turns.flatMap((t) => t.entries.filter((d) => d.result === 'delivered').map((d) => d.ref.binding)));
    expect([...delivered].sort()).toEqual(['@card', '@notes', '@persona', alpha, zeta].sort());
  });

  test('replayed: the card book, the persona file book, then the --lore files in the order given', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rp-core-explain-acct-'));
    dirs.push(dir);
    const world = (b: LoreBook) => ({
      entries: Object.fromEntries(
        b.entries.map((x, i) => [
          String(i),
          { uid: i, key: x.keys, keysecondary: [], comment: x.id, content: x.content, position: 0, order: 100, constant: x.constant === true, disable: x.enabled === false },
        ]),
      ),
    });
    const card = {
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
        character_book: {
          name: CARD_BOOK.name,
          entries: CARD_BOOK.entries.map((x, i) => ({ id: i, keys: x.keys, content: x.content, constant: x.constant === true, enabled: x.enabled !== false, insertion_order: 100, comment: x.id })),
        },
      },
    };
    const files = { card: join(dir, 'mira.json'), persona: join(dir, 'levi.json'), zeta: join(dir, 'zeta.json'), alpha: join(dir, 'alpha.json'), chat: join(dir, 'chat.jsonl') };
    writeFileSync(files.card, JSON.stringify(card));
    writeFileSync(files.persona, JSON.stringify({ ...LEVI, book: PERSONA_BOOK }));
    writeFileSync(files.zeta, JSON.stringify(world(ZETA)));
    writeFileSync(files.alpha, JSON.stringify(world(ALPHA)));
    const rows: object[] = [{ user_name: 'Levi', character_name: 'Mira', chat_metadata: {} }, { name: 'Mira', is_user: false, mes: 'Hello.' }];
    SAYS.forEach((text, i) => rows.push({ name: 'Levi', is_user: true, mes: text }, { name: 'Mira', is_user: false, mes: `Answer ${i}.` }));
    writeFileSync(files.chat, rows.map((x) => JSON.stringify(x)).join('\n'));

    const inputs = readReplayInputs({ home: join(dir, 'home'), card: files.card, persona: files.persona, lore: [files.zeta, files.alpha], chat: files.chat });
    const doc = okTrace(explainReplayed(inputs, { all: true }));
    expect(doc.turns.map((t) => t.index)).toEqual([2, 4, 6]);
    // A converted book's entry ids are what the importer gives; the order and count are the book's.
    const asRead = (key: string): LoreBook => inputs.books.find((b) => b.key === key)?.book ?? (key === '@card' ? inputs.character.book! : inputs.persona.book!);
    expect(inputs.books.map((b) => b.key)).toEqual(['zeta', 'alpha']);
    expect(asRead('@card').entries).toHaveLength(CARD_BOOK.entries.length);
    expect(asRead('zeta').entries).toHaveLength(ZETA.entries.length);
    accounted(doc, [
      { binding: '@persona', book: asRead('@persona'), counted: true },
      { binding: '@card', book: asRead('@card'), counted: true },
      { binding: 'zeta', book: asRead('zeta'), counted: true },
      { binding: 'alpha', book: asRead('alpha'), counted: true },
    ]);
    expect(doc.run.books.map((b) => b.scope)).toEqual(['persona', 'card', 'session', 'session']);
  });
});
