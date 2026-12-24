// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The case-format rules of tests/FORMAT.md at MORS c7b9747 (rp-core rev7, rulings "Code step 1"), as the case runner
// (src/mors/preset/case.ts) implements them. Every preset and case here is written for this test.
//
// - `engine.state_level` is REQUIRED: a case without it is a case error (runCase on a document given directly still
//   defaults to S2).
// - `card.examples` is "a list of dialogues …, never one text": a string is a case error (reading R7-10); the
//   assembly API still splits a host's string (assemble.test.ts §6.2).
// - A continue with a target "gives no other `reply.id`": another id is a case error (reading R7-12).
// - Lore entries: every entry has an `id`, unique among the entries of one `binding` (absent: "input"); `binding`, when
//   given, is a non-empty string and stays on the entry.
// - `expect.turn`: the case still runs, `turn` is in `notRun`, runCaseFile reports it skipped and never compares it
//   (a case that could not run reports its errors instead),
//   compareCase gives a `/turn` difference (never counted as passed), the CLI prints SKIP; a member listed both flat
//   and under `turn` (Trace 0.3 Annex A) is a case error.
// - Blocks that share an id (an invalid repeat) match in document order.
// - The null rule: null compares by JSON equality where the spec defines null as a value (a block's `reason`,
//   `lore.unbound_anchor`'s `data.fallback`, an op's `value`), and means "absent" elsewhere.
// - Every vendored Preset case gives `engine.state_level`, and its lore entries carry unique ids.

import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Io } from '../../src/cli/io.ts';
import { cmdPresetTest } from '../../src/cli/preset.ts';
import { assemble } from '../../src/mors/preset/assemble.ts';
import { compareCase, runCase, runCaseFile, turnCollisions, validateCase, type CaseDocument } from '../../src/mors/preset/case.ts';
import { normativeDataDiffs, type MorsDiagnostic } from '../../src/mors/preset/diagnostics.ts';
import { loadPresetValue } from '../../src/mors/preset/load.ts';
import { tmpHome } from '../helpers.ts';

const CASES = join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'preset', 'cases');

type Doc = Record<string, any>;

const preset = (blocks: unknown[]): Doc => ({
  format: 'mors.preset',
  version: '0.1',
  id: 'test.rev7',
  name: 'Rev7',
  blocks: [{ id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } }, ...blocks],
});

const caseDoc = (extra: Doc = {}): Doc => ({
  format: 'mors.preset.case',
  version: '0.1',
  id: 'rev7',
  preset: { inline: preset([{ id: 'main', content: 'Hello {{ user }}.' }, { id: 'history', source: { from: 'history' } }]) },
  engine: { state_level: 'S2' },
  card: { name: 'Mara' },
  persona: { name: 'Ilya' },
  history: [{ id: 'm0', role: 'user', content: 'hi' }],
  model: { prefill: true },
  gen: { type: 'normal' },
  seed: '7',
  ...extra,
});

const paths = (doc: unknown): string[] => validateCase(doc).map((e) => e.path);

function file(name: string, content: string): string {
  const path = join(tmpHome('rp-core-format-rev7-'), name);
  writeFileSync(path, content);
  return path;
}

function memIo(): Io & { stdout(): string; stderr(): string } {
  let out = '';
  let err = '';
  return {
    out: { write: (t: string) => void (out += t), flush: async () => {} },
    err: { write: (t: string) => void (err += t), flush: async () => {} },
    stdout: () => out,
    stderr: () => err,
  };
}

describe('engine.state_level is REQUIRED (FORMAT)', () => {
  test('a case without engine, or without state_level, is a case error', () => {
    expect(paths(caseDoc())).toEqual([]);
    const { engine: _e, ...noEngine } = caseDoc();
    expect(paths(noEngine)).toEqual(['/engine']);
    expect(paths(caseDoc({ engine: { allow_overrides: false } }))).toEqual(['/engine/state_level']);
    expect(paths(caseDoc({ engine: { state_level: 'S3' } }))).toEqual(['/engine/state_level']);
    for (const level of ['S0', 'S1', 'S2']) expect(paths(caseDoc({ engine: { state_level: level } }))).toEqual([]);
  });

  test('runCase on a document given directly still runs at S2 without one (library use)', async () => {
    const { engine: _e, ...noEngine } = caseDoc();
    const r = await runCase(noEngine as unknown as CaseDocument);
    expect(r.errors).toEqual([]);
    expect(r.ran).toBe(true);
  });
});

describe('card.examples is never one text (FORMAT; reading R7-10)', () => {
  test('a string is a case error; a list of dialogues is fine', () => {
    expect(paths(caseDoc({ card: { name: 'Mara', examples: '<START>\n{{user}}: Hi\n{{char}}: Ho' } }))).toEqual(['/card/examples']);
    expect(validateCase(caseDoc({ card: { name: 'Mara', examples: 'x' } }))[0]!.message).toContain('never one text');
    expect(paths(caseDoc({ card: { name: 'Mara', examples: [[{ role: 'user', content: 'Hi' }]] } }))).toEqual([]);
    expect(paths(caseDoc({ card: { name: 'Mara', examples: 3 } }))).toEqual(['/card/examples']);
  });

  test('the assembly API still takes a host example string', async () => {
    const l = loadPresetValue(preset([{ id: 'ex', source: { from: 'examples' } }]));
    if (l.status !== 'loaded') throw new Error(l.status);
    const r = await assemble({ loaded: l.loaded, card: { name: 'Mara', examples: '<START>\n{{user}}: Hi\n{{char}}: Ho' }, persona: { name: 'Ilya' }, history: [], model: { prefill: true }, gen: { type: 'normal' }, seed: '1' });
    expect(r.messages.map((m) => `${m.role}:${m.content}`)).toEqual(['user:Ilya: Hi', 'assistant:Mara: Ho']);
  });
});

describe('reply.id for a continue with a target (FORMAT; reading R7-12)', () => {
  const history = [{ id: 'm0', role: 'user', content: 'hi' }, { id: 'm1', role: 'assistant', content: 'Ho' }];
  const cont = (reply: Doc, target: unknown = 'm1'): Doc => caseDoc({ history, gen: { type: 'continue', target }, reply: { text: ' and on.', ...reply } });

  test('another id than the target\'s is a case error; the target\'s own id, or none, is fine', () => {
    expect(paths(cont({ id: 'm2' }))).toEqual(['/reply/id']);
    expect(paths(cont({ id: 'm1' }))).toEqual([]);
    expect(paths(cont({}))).toEqual([]);
    // No target, or not a continue: any id.
    expect(paths(cont({ id: 'm2' }, null))).toEqual([]);
    expect(paths(caseDoc({ reply: { text: 'Ho', id: 'm9' } }))).toEqual([]);
  });
});

describe('lore entries: ids required and unique per binding (FORMAT)', () => {
  const lore = (anchors: Doc, at_depth?: unknown[]): Doc => ({ lore: { anchors, ...(at_depth ? { at_depth } : {}) } });

  test('an entry without an id is a case error', () => {
    expect(paths(caseDoc(lore({ after_character: [{ content: 'A' }] })))).toEqual(['/lore/anchors/after_character/0/id']);
    expect(paths(caseDoc(lore({}, [{ content: 'D', depth: 1 }])))).toEqual(['/lore/at_depth/0/id']);
    expect(paths(caseDoc(lore({ after_character: [{ id: '', content: 'A' }] })))).toEqual(['/lore/anchors/after_character/0/id']);
  });

  test('without binding, ids are unique among all entries (anchors, named outlets and at_depth together)', () => {
    expect(paths(caseDoc({ lore: { anchors: { after_character: [{ id: 'a', content: 'A' }] }, named: { quay: [{ id: 'b', content: 'B' }] }, at_depth: [{ id: 'c', content: 'C', depth: 0 }] } }))).toEqual([]);
    expect(paths(caseDoc({ lore: { anchors: { after_character: [{ id: 'a', content: 'A' }] }, named: { quay: [{ id: 'a', content: 'B' }] } } }))).toEqual(['/lore/named/quay/0/id']);
    expect(paths(caseDoc({ lore: { anchors: { after_character: [{ id: 'a', content: 'A' }] }, at_depth: [{ id: 'a', content: 'C', depth: 0 }] } }))).toEqual(['/lore/at_depth/0/id']);
  });

  test('with binding, the same id may stand in two books; an entry without binding is in "input"', () => {
    const two = lore({ after_character: [{ id: 'a', binding: 'harbour', content: 'A' }, { id: 'a', binding: 'quay', content: 'B' }] });
    expect(paths(caseDoc(two))).toEqual([]);
    const same = lore({ after_character: [{ id: 'a', binding: 'harbour', content: 'A' }, { id: 'a', binding: 'harbour', content: 'B' }] });
    expect(paths(caseDoc(same))).toEqual(['/lore/anchors/after_character/1/id']);
    const input = lore({ after_character: [{ id: 'a', content: 'A' }, { id: 'a', binding: 'input', content: 'B' }] });
    expect(paths(caseDoc(input))).toEqual(['/lore/anchors/after_character/1/id']);
    expect(paths(caseDoc(lore({ after_character: [{ id: 'a', binding: 3, content: 'A' }] })))).toEqual(['/lore/anchors/after_character/0/binding']);
  });

  test('binding stays on the entry the assembly gets; it changes nothing in the list', async () => {
    const withBinding = caseDoc(lore({ after_character: [{ id: 'a', binding: 'harbour', content: 'Harbour lore.' }] }));
    const without = caseDoc(lore({ after_character: [{ id: 'a', content: 'Harbour lore.' }] }));
    const r1 = await runCase(withBinding as unknown as CaseDocument);
    const r2 = await runCase(without as unknown as CaseDocument);
    expect(r1.errors).toEqual([]);
    expect(r1.assembly!.messages).toEqual(r2.assembly!.messages);
    expect((withBinding.lore.anchors.after_character[0] as Doc).binding).toBe('harbour');
  });
});

describe('expect.turn: skipped, never counted as passed (FORMAT)', () => {
  const withTurn = (expect: Doc): Doc => caseDoc({ expect });

  test('runCase runs and records turn as not run; runCaseFile skips without comparing; compareCase never passes', async () => {
    const doc = withTurn({ messages: [{ role: 'system', content: 'Hello Ilya.' }, { role: 'user', content: 'hi' }], turn: { assembly: { reads: [] } } });
    const r = await runCase(doc as unknown as CaseDocument);
    expect(r.ran).toBe(true);
    expect(r.notRun).toEqual(['turn']);
    expect(compareCase(doc.expect, r).map((d) => d.path)).toEqual(['/turn']);
    const f = await runCaseFile(file('t.case.json', JSON.stringify(doc)));
    expect(f.errors).toEqual([]);
    expect(f.skipped).toBe('turn');
    expect(f.differences).toBeUndefined();
  });

  test('a turn case that could not run reports its error, not a skip', async () => {
    const plain = await runCaseFile(file('p.case.json', JSON.stringify(caseDoc({ preset: { path: 'missing.json' }, expect: { messages: [] } }))));
    const turn = await runCaseFile(file('t.case.json', JSON.stringify(caseDoc({ preset: { path: 'missing.json' }, expect: { turn: { assembly: { reads: [] } } } }))));
    expect(plain.errors.length).toBeGreaterThan(0);
    expect(turn.errors.map((e) => e.path)).toEqual(plain.errors.map((e) => e.path));
    expect(turn.errors[0]!.message).toContain('cannot read the preset');
    expect(turn.skipped).toBeUndefined();
  });

  test('a member listed both flat and under turn is a case error (Trace 0.3 Annex A)', () => {
    expect(paths(withTurn({ messages: [], turn: { assembly: { messages: [] } } }))).toEqual(['/expect/messages']);
    expect(paths(withTurn({ stored: 'x', turn: { commit: { stored: 'x' } } }))).toEqual(['/expect/stored']);
    expect(paths(withTurn({ diagnostics: [], turn: { diagnostics: [] } }))).toEqual(['/expect/diagnostics']);
    expect(paths(withTurn({ diagnostics: [], turn: { commit: { diagnostics: [] } } }))).toEqual(['/expect/diagnostics']);
    // Different members, or a member under the other stage, are no collision.
    expect(paths(withTurn({ messages: [], turn: { assembly: { reads: [] }, commit: { messages: [] } } }))).toEqual([]);
    expect(paths(withTurn({ turn: [] }))).toEqual(['/expect/turn']);
    expect(turnCollisions({ removed: [], captures: [], turn: { assembly: { removed: [] }, commit: { captures: [] } } })).toEqual(['removed', 'captures']);
  });

  test('the CLI prints SKIP for it, and a run of only such cases compares nothing (exit 5)', async () => {
    const path = file('t.case.json', JSON.stringify(withTurn({ turn: { assembly: { reads: [] } } })));
    const io = memIo();
    expect(await cmdPresetTest({ io, paths: [path], json: false })).toBe(5);
    expect(io.stdout()).toContain('SKIP');
    expect(io.stdout()).toContain('expect lists turn');
    expect(io.stderr()).toContain('0 passed, 0 failed, 1 skipped');
    const json = memIo();
    await cmdPresetTest({ io: json, paths: [path], json: true });
    expect(JSON.parse(json.stdout())).toEqual([{ file: path, case: 'rev7', status: 'skip', reason: 'turn' }]);
  });
});

describe('blocks that share an id match in document order (FORMAT)', () => {
  // The second `twin` repeats an id: duplicate_id, invalid, skipped (§5.1).
  const doc = caseDoc({ preset: { inline: preset([{ id: 'twin', content: 'First.' }, { id: 'twin', content: 'Second.' }, { id: 'history', source: { from: 'history' } }]) } });

  test('the k-th expected item with an id is the k-th block with it', async () => {
    const r = await runCase(doc as unknown as CaseDocument);
    expect(r.errors).toEqual([]);
    const ok = [
      { id: 'twin', ran: true, reason: null },
      { id: 'twin', ran: false, reason: 'invalid' },
    ];
    expect(compareCase({ blocks: ok }, r)).toEqual([]);
    expect(compareCase({ blocks: [ok[1]!, ok[0]!] }, r).map((d) => d.path)).toEqual(['/blocks/twin/ran', '/blocks/twin/reason', '/blocks/twin#2/ran', '/blocks/twin#2/reason']);
    expect(compareCase({ blocks: [...ok, { id: 'twin', ran: true }] }, r).map((d) => d.path)).toEqual(['/blocks/twin#3']);
    // One listed item still names the first.
    expect(compareCase({ blocks: [{ id: 'twin', ran: true }] }, r)).toEqual([]);
  });
});

describe('the null rule (FORMAT at MORS c7b9747)', () => {
  test('a block reason: null is "no reason", compared by JSON equality (the record leaves it out)', async () => {
    const r = await runCase(caseDoc() as unknown as CaseDocument);
    expect(r.assembly!.extensions['rp-core'].blocks.find((b) => b.id === 'main')!.reason).toBeUndefined();
    expect(compareCase({ blocks: [{ id: 'main', reason: null }] }, r)).toEqual([]);
    expect(compareCase({ blocks: [{ id: 'main', reason: 'invalid' }] }, r).map((d) => d.path)).toEqual(['/blocks/main/reason']);
  });

  test('lore.unbound_anchor data.fallback: a listed null needs the member; elsewhere a listed null means absent', async () => {
    const r = await runCase(caseDoc() as unknown as CaseDocument);
    const unbound = (data: Doc): MorsDiagnostic => ({ code: 'lore.unbound_anchor', level: 'warning', message: 'x', data });
    const expected = { diagnostics: [{ code: 'lore.unbound_anchor', data: { slot: 'named:quay', fallback: null } }] };
    expect(compareCase(expected, { ...r, diagnostics: [unbound({ slot: 'named:quay', fallback: null, entries: 1 })] })).toEqual([]);
    expect(compareCase(expected, { ...r, diagnostics: [unbound({ slot: 'named:quay', entries: 1 })] }).map((d) => d.path)).toEqual(['/diagnostics', '/diagnostics']);
    const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const strict = (a: unknown, b: unknown): boolean => b !== undefined && JSON.stringify(a) === JSON.stringify(b);
    expect(normativeDataDiffs('lore.unbound_anchor', { fallback: null }, { slot: 'x' }, same, strict)).toEqual(['fallback']);
    expect(normativeDataDiffs('lore.unbound_anchor', { fallback: null }, { slot: 'x' }, same)).toEqual([]);
    // Not a null-as-value member: null still means absent.
    expect(normativeDataDiffs('capture.error', { op: null }, { capture: 'c' }, same, strict)).toEqual([]);
    // A diagnostic's id or path listed as null: the engine must not produce it.
    const noId = { ...r, diagnostics: [unbound({ slot: 'named:quay', fallback: null })] };
    expect(compareCase({ diagnostics: [{ code: 'lore.unbound_anchor', id: null }] }, noId)).toEqual([]);
    expect(compareCase({ diagnostics: [{ code: 'lore.unbound_anchor', id: null }] }, { ...r, diagnostics: [{ ...unbound({}), id: 'x' }] }).map((d) => d.path)).toEqual(['/diagnostics', '/diagnostics']);
  });
});

describe('the null rule for a write\'s value (FORMAT: "an operation\'s value")', () => {
  test('a listed value: null needs a write whose value is null; another listed null still means absent', async () => {
    const r = await runCase(caseDoc() as unknown as CaseDocument);
    const withWrites = (writes: Doc[]) => ({ ...r, assembly: { ...r.assembly!, extensions: { ...r.assembly!.extensions, 'rp-core': { ...r.assembly!.extensions['rp-core'], writes } } } }) as typeof r;
    const expected = { writes: [{ target: 'chat.mood', value: null }] };
    expect(compareCase(expected, withWrites([{ block: 'b', target: 'chat.mood', value: null, staged: true }]))).toEqual([]);
    expect(compareCase(expected, withWrites([{ block: 'b', target: 'chat.mood', staged: true }])).map((d) => d.path)).toEqual(['/writes/0/value']);
    expect(compareCase(expected, withWrites([{ block: 'b', target: 'chat.mood', value: 'calm', staged: true }])).map((d) => d.path)).toEqual(['/writes/0/value']);
    // `pos` is no null-as-value member: a listed null means the engine gives none.
    expect(compareCase({ writes: [{ target: 'chat.mood', pos: null }] }, withWrites([{ block: 'b', target: 'chat.mood', value: 1, staged: true }]))).toEqual([]);
  });
});

describe('the vendored cases follow the FORMAT rules', () => {
  const files = readdirSync(CASES).filter((f) => f.endsWith('.case.json'));

  test('every case gives engine.state_level and validates (lore ids unique per binding, examples as dialogues)', () => {
    expect(files.length).toBeGreaterThanOrEqual(89);
    const bad = files.filter((f) => {
      const doc = JSON.parse(readFileSync(join(CASES, f), 'utf8')) as Doc;
      return typeof doc.engine?.state_level !== 'string' || validateCase(doc).length > 0;
    });
    expect(bad).toEqual([]);
  });

  test('no vendored case lists expect.turn or two expected blocks with one id', () => {
    const turn: string[] = [];
    const twins: string[] = [];
    for (const f of files) {
      const doc = JSON.parse(readFileSync(join(CASES, f), 'utf8')) as Doc;
      if (doc.expect?.turn !== undefined) turn.push(f);
      const ids = ((doc.expect?.blocks ?? []) as Array<{ id: string }>).map((b) => b.id);
      if (new Set(ids).size !== ids.length) twins.push(f);
    }
    expect({ turn, twins }).toEqual({ turn: [], twins: [] });
  });
});
