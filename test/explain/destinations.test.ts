// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// D-247: the lore destination log. placeLoreRefs follows placeLore entry for entry; under explain,
// assemble names every place a lore bucket's joined text lands in the request that is sent (and no
// place it does not), and the request itself is the same byte for byte with explain or without.
import { describe, expect, test } from 'bun:test';
import { anchorOfPosition } from '../../src/explain/map.ts';
import type { LoreEntry } from '../../src/formats/native.ts';
import type { LoreHit } from '../../src/lore/engine.ts';
import { placeLore, placeLoreRefs } from '../../src/lore/place.ts';
import { assemble, type AssembleInput, type AssembleResult, type LoreDestination } from '../../src/prompt/assemble.ts';
import type { PromptMsg } from '../../src/providers/types.ts';
import { runCase } from '../golden/run.ts';
import { book as libBook, entry as libEntry, rig, session, writeLibrary } from '../engine-m2/kit.ts';
import { always, HISTORY_BLOCK, input, longView, MIRA, ok, preset, source, textOf } from '../prompt-m2/fixtures.ts';

type Ok = Extract<AssembleResult, { ok: true }>;

/** assemble twice, with explain and without: the request must not move (the test of every case here). */
function both(over: Partial<AssembleInput>): { r: Ok; plain: Ok } {
  const base = input({ view: longView(), ...over });
  const r = ok(assemble({ ...base, explain: true }));
  const plain = ok(assemble({ ...base, explain: false }));
  expect(JSON.stringify(r.messages)).toBe(JSON.stringify(plain.messages));
  const { verdicts: _v, loreUse: _u, loreDestinations: _d, loreFired: _f, lorePasses: _p, ...rest } = r;
  expect(rest).toEqual(plain);
  expect(plain.loreDestinations).toBeUndefined();
  return { r, plain };
}

const withBook = (entries: LoreEntry[], over: Partial<AssembleInput> = {}): Ok => both({ lorebooks: [source('lib', entries)], ...over }).r;

const ids = (d: LoreDestination): string[] => d.refs.map((x) => x.id);
const compact = (ds: readonly LoreDestination[]) => ds.map((d) => ({ src: d.src, at: d.at, ids: ids(d) }));

/** Every destination's message (by src, split on '+') holds each of its entries' texts. */
function landsWhereItSays(ds: readonly LoreDestination[], messages: readonly PromptMsg[], textOfRef: (id: string) => string): void {
  for (const d of ds) {
    const holders = messages.filter((m) => m.src.split('+').includes(d.src));
    expect(holders.length).toBeGreaterThan(0);
    for (const r of d.refs) expect(holders.some((m) => textOf(m).includes(textOfRef(r.id)))).toBe(true);
  }
}

describe('placeLoreRefs', () => {
  test('the refs of placeLore, bucket for bucket, in its join order', () => {
    const hit = (id: string, position: LoreEntry['position'], order?: number, text = `${id} text`): LoreHit => ({
      book: id.startsWith('n') ? '@notes' : 'lib',
      id,
      entry: { id, content: text, keys: [], position, ...(order !== undefined ? { order } : {}) },
      text,
      tokens: 1,
      why: 'constant',
      matched: [],
      loop: 0,
    });
    const fired: LoreHit[] = [
      hit('b1', 'before', 10),
      hit('b2', 'before', 10),
      hit('b3', 'before', 5),
      hit('empty', 'before', 1, ''),
      hit('a', 'after'),
      hit('eb1', 'examples_before', 1),
      hit('eb2', 'examples_before', 2),
      hit('ea', 'examples_after'),
      hit('nt', 'note_before'),
      hit('nb', 'note_after'),
      hit('t', 'top'),
      hit('bo', 'bottom'),
      hit('rc', 'recap'),
      hit('d1', { depth: 2 }),
      hit('d2', { depth: 0, role: 'user' }, 3),
      hit('n1', { depth: 1 }),
      hit('o1', { outlet: ' x ' }, 2),
      hit('o2', { outlet: 'x' }, 1),
      hit('blank', { outlet: '  ' }),
      hit('proto', { outlet: '__proto__' }),
    ];
    const place = placeLore(fired);
    const refs = placeLoreRefs(fired);
    const textsOf = (rs: readonly { id: string }[]): string[] => rs.map((r) => fired.find((h) => h.id === r.id)!.text);
    for (const k of ['before', 'after', 'examples_before', 'examples_after'] as const) expect(textsOf(refs.slots[k])).toEqual(place.slots[k]);
    for (const k of ['noteBefore', 'noteAfter', 'top', 'bottom', 'recap'] as const) expect(textsOf(refs[k])).toEqual(place[k]);
    expect(Object.keys(refs.outlets)).toEqual(Object.keys(place.outlets));
    for (const name of Object.keys(place.outlets)) expect(textsOf(refs.outlets[name]!)).toEqual(place.outlets[name]!);
    expect(textsOf(refs.depth)).toEqual(place.depth.map((d) => d.text));
    expect(refs.depth.map((d) => [d.book, d.depth, d.role])).toEqual([
      ['lib', 0, 'user'],
      // Equal order: the later accepted first.
      ['@notes', 1, 'system'],
      ['lib', 2, 'system'],
    ]);
    // Ties in reverse acceptance order, the empty text skipped, a blank outlet dropped: as placeLore.
    expect(refs.slots.before.map((r) => r.id)).toEqual(['b3', 'b2', 'b1']);
    expect(refs.outlets['x']!.map((r) => r.id)).toEqual(['o2', 'o1']);
  });
});

describe('golden cases', () => {
  const golden = (name: string): { r: Ok; plain: Ok; text: (id: string) => string } => {
    const g = runCase(name);
    const r = ok(assemble({ ...g.input, explain: true }));
    expect(JSON.stringify(r.messages)).toBe(JSON.stringify(g.result.messages));
    const entries = g.c.world!.entries;
    return { r, plain: g.result, text: (id) => entries.find((e) => e.id === id)!.content };
  };

  test('02: every position, the bound outlet, and no place for the unsent one', () => {
    const { r, text } = golden('02-wi-positions');
    expect(compact(r.loreDestinations!)).toEqual([
      { src: 'worldInfoBefore', at: { anchor: 'before_character' }, ids: ['1', '0'] },
      { src: 'worldInfoAfter', at: { anchor: 'after_character' }, ids: ['2'] },
      { src: 'outletBlock', at: { anchor: 'named', outlet: 'scene' }, ids: ['11'] },
      { src: 'dialogueExamples', at: { anchor: 'before_examples' }, ids: ['9'] },
      { src: 'dialogueExamples', at: { anchor: 'after_examples' }, ids: ['10'] },
      { src: 'lore:world:8', at: { anchor: 'at_depth', depth: 9, role: 'assistant' }, ids: ['8'] },
      { src: 'author_note', at: { anchor: 'author_note_top', depth: 2, role: 'system' }, ids: ['3'] },
      { src: 'author_note', at: { anchor: 'author_note_bottom', depth: 2, role: 'system' }, ids: ['4'] },
      { src: 'lore:world:7', at: { anchor: 'at_depth', depth: 1, role: 'user' }, ids: ['7'] },
      { src: 'lore:world:6', at: { anchor: 'at_depth', depth: 0, role: 'system' }, ids: ['6'] },
      { src: 'lore:world:5', at: { anchor: 'at_depth', depth: 0, role: 'system' }, ids: ['5'] },
    ]);
    landsWhereItSays(r.loreDestinations!, r.messages, text);
    // The outlet nothing names fired and is unsent: it has no destination.
    expect(r.trace.lore.unsent).toEqual({ 'world:12': '{{outlet::nowhere}}' });
    expect(r.loreDestinations!.flatMap(ids)).not.toContain('12');
    // Delivered = fired minus unsent (no entry of this case is empty).
    const delivered = new Set(r.loreDestinations!.flatMap(ids));
    expect([...delivered].sort()).toEqual(r.trace.lore.fired.map((f) => f.id).filter((id) => id !== '12').sort());
    // The joined text is the bucket's entries, '\n'-joined, no wrappers.
    expect(r.loreDestinations![0]!.text).toBe(`${text('1')}\n${text('0')}`);
  });

  test('06: a depth entry is one record of its own, next to the note and the card depth prompt', () => {
    const { r, text } = golden('06-depth-sources');
    expect(r.loreDestinations).toEqual([
      { at: { anchor: 'at_depth', depth: 1, role: 'system' }, src: 'lore:world:0', refs: [{ book: 'world', id: '0' }], text: text('0') },
    ]);
    landsWhereItSays(r.loreDestinations!, r.messages, text);
  });
});

describe('places a bucket lands in', () => {
  const O = always('O', { position: { outlet: 'x' } });

  test('an outlet named twice gives two records; an unsent outlet none', () => {
    const p = preset([
      { id: 'o1', role: 'system', enabled: true, content: 'One: {{outlet::x}}', at: 'relative' },
      HISTORY_BLOCK,
      { id: 'o2', role: 'user', enabled: true, content: 'Two: {{outlet::x}}', at: 'relative' },
    ]);
    const r = withBook([O, always('N', { position: { outlet: 'nowhere' } })], { preset: p });
    expect(compact(r.loreDestinations!)).toEqual([
      { src: 'o1', at: { anchor: 'named', outlet: 'x' }, ids: ['O'] },
      { src: 'o2', at: { anchor: 'named', outlet: 'x' }, ids: ['O'] },
    ]);
    expect(r.trace.lore.unsent).toEqual({ 'lib:N': '{{outlet::nowhere}}' });
  });

  test('{{lore::before}} in two blocks, and a slot in an in-chat block (its insert src)', () => {
    const p = preset([
      { id: 'b1', role: 'system', enabled: true, content: 'A: {{lore::before}}', at: 'relative' },
      { id: 'b2', role: 'system', enabled: true, content: 'B: {{lore::before}}', at: 'top' },
      HISTORY_BLOCK,
      { id: 'deep', role: 'user', enabled: true, content: 'After: {{lore::after}}', at: { depth: 2 } },
    ]);
    const r = withBook([always('B'), always('A', { position: 'after' })], { preset: p });
    expect(compact(r.loreDestinations!)).toEqual([
      { src: 'b2', at: { anchor: 'before_character' }, ids: ['B'] },
      { src: 'b1', at: { anchor: 'before_character' }, ids: ['B'] },
      { src: 'preset:deep', at: { anchor: 'after_character' }, ids: ['A'] },
    ]);
  });

  test('the history block with lore on both sides of {{history}}', () => {
    const p = preset([{ id: 'main', role: 'system', enabled: true, content: '{{lore::before}}\n{{history}}\n{{lore::after}}', at: 'relative' }]);
    const r = withBook([always('B'), always('A', { position: 'after' })], { preset: p });
    expect(compact(r.loreDestinations!)).toEqual([
      { src: 'main', at: { anchor: 'before_character' }, ids: ['B'] },
      { src: 'main', at: { anchor: 'after_character' }, ids: ['A'] },
    ]);
    const mains = r.messages.filter((m) => m.src === 'main').map(textOf);
    expect(mains).toEqual(['B text', 'A text']);
  });

  test('outlet macros: a card field, the author note, the card depth prompt, new_chat and the prefill; a swallowed one is no place', () => {
    const p = preset(
      [
        { id: 'desc', role: 'system', enabled: true, content: '{{description}}', at: 'relative' },
        { id: 'swallow', role: 'system', enabled: true, content: '{{setvar::v::{{outlet::x}}}}Kept.', at: 'relative' },
        HISTORY_BLOCK,
      ],
      { prefill: 'Sure. {{outlet::x}}', formats: { newChat: '[New chat {{outlet::x}}]' } },
    );
    const character = { ...MIRA, description: 'Mira. {{outlet::x}}', depthPrompt: { text: 'Deep: {{outlet::x}}', depth: 1, role: 'system' as const } };
    const r = withBook([O], { preset: p, cast: { character, persona: { name: 'Levi', description: '' } }, authorNote: { text: 'Note: {{outlet::x}}', depth: 3, role: 'user' } });
    expect(r.prefill).toBe('Sure. O text');
    expect(r.messages.find((m) => m.src === 'swallow')!.blocks).toEqual([{ k: 'text', text: 'Kept.' }]);
    expect(compact(r.loreDestinations!).map((d) => d.src)).toEqual(['desc', 'new_chat', 'author_note', 'card_depth', 'prefill']);
    for (const d of r.loreDestinations!) expect(d).toMatchObject({ at: { anchor: 'named', outlet: 'x' }, text: 'O text' });
  });

  test('examples_before keeps its re-sort (descending order), examples_after the place order', () => {
    const r = withBook([
      always('EB1', { position: 'examples_before', order: 10 }),
      always('EB2', { position: 'examples_before', order: 20 }),
      always('EA1', { position: 'examples_after', order: 10 }),
      always('EA2', { position: 'examples_after', order: 20 }),
    ]);
    expect(r.loreDestinations!.map((d) => [d.src, d.at.anchor, ids(d), d.text])).toEqual([
      ['examples', 'before_examples', ['EB2', 'EB1'], 'EB2 text\nEB1 text'],
      ['examples', 'after_examples', ['EA1', 'EA2'], 'EA1 text\nEA2 text'],
    ]);
    // The examples message holds them in that order.
    const ex = textOf(r.messages.find((m) => m.src === 'examples')!);
    expect(ex.indexOf('EB2 text')).toBeLessThan(ex.indexOf('EB1 text'));
  });

  test("the author's note top and bottom carry the note's depth and role; without a note, ST's default place", () => {
    const entries = [always('NT', { position: 'note_before' }), always('NB', { position: 'note_after' })];
    const withNote = withBook(entries, { authorNote: { text: 'Keep it short.', depth: 3, role: 'user' } });
    expect(compact(withNote.loreDestinations!)).toEqual([
      { src: 'author_note', at: { anchor: 'author_note_top', depth: 3, role: 'user' }, ids: ['NT'] },
      { src: 'author_note', at: { anchor: 'author_note_bottom', depth: 3, role: 'user' }, ids: ['NB'] },
    ]);
    const noNote = withBook(entries);
    expect(noNote.loreDestinations!.map((d) => d.at)).toEqual([
      { anchor: 'author_note_top', depth: 4, role: 'system' },
      { anchor: 'author_note_bottom', depth: 4, role: 'system' },
    ]);
  });

  test('top and bottom are prompt_top / prompt_bottom, recap is `other` labelled recap; depth entries one record each; blank ones nowhere', () => {
    const r = withBook([
      always('T', { position: 'top' }),
      always('Bo', { position: 'bottom' }),
      always('R', { position: 'recap' }),
      always('D1', { position: { depth: 1 } }),
      always('D2', { position: { depth: 1 } }),
      always('WS', { position: { depth: 1 }, content: '   ' }),
      always('E', { position: 'before', content: '' }),
    ]);
    expect(compact(r.loreDestinations!)).toEqual([
      { src: 'lore:top', at: { anchor: 'prompt_top' }, ids: ['T'] },
      { src: 'lore:recap', at: { anchor: 'other', label: 'recap' }, ids: ['R'] },
      { src: 'lore:lib:D2', at: { anchor: 'at_depth', depth: 1, role: 'system' }, ids: ['D2'] },
      { src: 'lore:lib:D1', at: { anchor: 'at_depth', depth: 1, role: 'system' }, ids: ['D1'] },
      { src: 'lore:bottom', at: { anchor: 'prompt_bottom' }, ids: ['Bo'] },
    ]);
    // A delivery's anchor is the one its entries asked for (the decision's placement.requested).
    for (const d of r.loreDestinations!) {
      const id = d.refs[0]!.id;
      const position = ({ T: 'top', Bo: 'bottom', R: 'recap' } as const)[id as 'T' | 'Bo' | 'R'];
      if (position !== undefined) expect(d.at).toEqual(anchorOfPosition(position));
    }
  });

  test('no lore, no records; explain off, no log', () => {
    expect(both({}).r.loreDestinations).toEqual([]);
  });
});

describe('preview passes the log through', () => {
  test('preview({explain}) carries the destinations of the sent request; without explain none', async () => {
    const r = await rig([]);
    writeLibrary(r.home, 'lorebooks', 'w', libBook('World', [libEntry('sky', 'The sky is green here.', { constant: true })]));
    const { s } = session(r.engine, ['w'], 'Nothing to see.');
    const p = s.preview({ explain: true });
    if (!p.ok) throw new Error(p.message);
    expect(p.loreDestinations?.map((d) => ({ src: d.src, at: d.at, ids: ids(d), text: d.text }))).toEqual([
      { src: 'lore_before', at: { anchor: 'before_character' }, ids: ['sky'], text: 'The sky is green here.' },
    ]);
    const plain = s.preview();
    if (!plain.ok) throw new Error(plain.message);
    expect(plain.loreDestinations).toBeUndefined();
    expect(plain.messages).toEqual(p.messages);
    await r.engine.close();
  });
});
