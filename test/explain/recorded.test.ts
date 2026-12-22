// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Recorded mode (D-250): a session's past answers explained from its journal, read without opening
// the session. Its verdicts equal session.preview({turn, explain: true}) turn by turn (both call
// previewRequest); it works while another handle holds the session, and it writes nothing: every
// file of the home is byte for byte the same afterwards. A book edited since an answer gives
// trace.inputs_changed; an answer without a trace is refused by --turn and skipped by --all.
import { afterEach, describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { mapVerdict } from '../../src/explain/map.ts';
import { Refusal } from '../../src/engine/api.ts';
import { explainRecorded, readRecordedSession, type ExplainCtx, type ExplainOutcome } from '../../src/explain/replay.ts';
import type { TraceDocument } from '../../src/explain/types.ts';
import type { LoreBook, LoreEntry } from '../../src/formats/native.ts';
import { entryLabel } from '../../src/lore/engine.ts';
import { defaultCounter } from '../../src/prompt/tokens.ts';
import type { EntryInput } from '../../src/session/entries.ts';
import { packageVersion } from '../../src/version.ts';
import { calls, fullCaps, LEVI, MIRA, ok, putBook, rewriteBook, rig, turnOf, writeRaw } from '../engine-m5a/kit.ts';
import type { Rig } from '../engine/kit.ts';
import { validateTrace } from './schema-helper.ts';

const BOOK: LoreBook = {
  name: 'Harbor',
  entries: [
    { id: 's', title: 'Beacon', keys: ['beacon'], content: 'The beacon burns.', position: 'after', sticky: 3, cooldown: 2 },
    { id: 'd', title: 'Late', keys: [], constant: true, content: 'Late fact.', position: 'before', delay: 3 },
    { id: 'o', title: 'Hidden', keys: ['beacon'], content: 'A hidden door.', position: { outlet: 'hidden' } },
    { id: 'x', title: 'Off', keys: ['beacon'], content: 'x', position: 'after', enabled: false },
    { id: 'r', title: 'Rain', keys: ['rain'], content: 'Rain falls.', position: { depth: 1, role: 'system' }, probability: 50 },
  ],
};

const SAYS = ['I see the beacon.', 'Rain on the harbor.', 'Ok.', 'The beacon again, and rain.', 'And?', 'Rain.'];

const rigs: Rig[] = [];
afterEach(async () => {
  for (const r of rigs.splice(0)) await r.engine.close();
});

/** Six live turns and a swipe of the last answer, the session left open. */
async function played() {
  const r = await rig(calls(...Array.from({ length: SAYS.length + 1 }, (_, i) => [{ text: `Answer ${i}.` }])));
  rigs.push(r);
  const book = putBook(r.home, BOOK);
  const s = r.engine.createSession({ character: MIRA, persona: LEVI, config: { lorebooks: [book], compendium: { enabled: false } } });
  for (const text of SAYS) {
    s.send({ text, expectedVersion: s.version() });
    const t = await turnOf(s);
    if (t.out.type !== 'done') throw new Error(JSON.stringify(t.out));
  }
  const sw = await turnOf(s, 'swipe');
  if (sw.out.type !== 'done') throw new Error(JSON.stringify(sw.out));
  const ctx: ExplainCtx = { home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() };
  return { r, s, book, ctx };
}

const okTrace = (o: ExplainOutcome): TraceDocument => {
  if (!o.ok) throw new Error(`explain refused: ${o.code} ${o.message}`);
  expect(validateTrace(o.trace)).toEqual([]);
  return o.trace;
};

/** Every file under `dir` with its bytes. */
function snapshot(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string): void => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out.set(p, readFileSync(p).toString('base64'));
    }
  };
  walk(dir);
  return out;
}

describe('explain, recorded', () => {
  test('every answer: the verdicts of session.preview({turn, explain}), nothing written, the session held open', async () => {
    const { r, s, ctx } = await played();
    const before = snapshot(r.home);
    const doc = okTrace(explainRecorded(ctx, readRecordedSession(r.home, s.id), { all: true }));
    expect(snapshot(r.home)).toEqual(before);

    const answers = s
      .view()
      .path.map((m, index) => ({ m, index }))
      .filter(({ m }) => m.role === 'assistant' && m.gen?.kind === 'model');
    expect(doc.run).toMatchObject({ mode: 'recorded', cost: { method: 'tokenizer', tokenizer: 'o200k', scale: expect.any(Number) }, includes_text: false });
    // A recorded run has no run seed (D-258); each turn has its stored one.
    expect(doc.run.seed).toBeUndefined();
    expect(doc.run.source).toEqual({ engine: 'rp-core', version: packageVersion(), format: 'rp-core-journal' });
    expect(doc.run.diagnostics).toBeUndefined();
    expect(doc.run.settings).toMatchObject({ time_zone: 'UTC', speaker_names: 'cast', chat_author_note: true, chat_books: true, max_recursion: 3 });
    expect(doc.run.books).toEqual([expect.objectContaining({ binding: expect.any(String), name: 'Harbor', scope: 'session', entries: BOOK.entries.length, settings: { scan_depth: 2, recursion: true } })]);
    expect(doc.turns.map((t) => t.index)).toEqual(answers.map((a) => a.index));
    expect(doc.turns.map((t): string => t.generation)).toEqual([...answers.slice(0, -1).map(() => 'normal'), 'swipe']);

    const reasons = new Set<string>();
    for (const t of doc.turns) {
      const p = ok(s.preview({ turn: t.message_id!, explain: true }));
      const stored = readRecordedSession(r.home, s.id).tree.msgs.get(t.message_id!)!.trace!;
      expect(t.seed).toBe(String(stored.seed));
      expect(t.recomputed).toBe(true);
      expect(t.diagnostics ?? []).toEqual([]);
      const verdicts = p.verdicts!;
      expect(t.entries).toHaveLength(verdicts.length);
      verdicts.forEach((v, k) => {
        const d = t.entries[k]!;
        const want = mapVerdict(v);
        expect(d.ref).toEqual({ binding: v.book, entry: v.id });
        if (v.fired) expect(d.via).toBe(v.why as never);
        else expect([d.stopped_at, d.reason, d.via, d.pass]).toEqual([want.stopped_at, want.reason, want.via, want.pass]);
        reasons.add(d.reason ?? d.result);
      });
      // The delivered set is the preview's fired minus its unsent.
      const unsent = p.trace.lore.unsent ?? {};
      const delivered = p.trace.lore.fired.map((f) => entryLabel(f.book, f.id)).filter((l) => !Object.hasOwn(unsent, l));
      expect(t.entries.filter((d) => d.result !== 'stopped').map((d) => `${d.ref.binding}:${d.ref.entry}`).sort()).toEqual(delivered.sort());
      expect(t.budget).toMatchObject({ limit: p.trace.lore.budget, used: p.loreUse!.used });
      // Each delivery's message is the preview's message that carries its src.
      for (const dl of t.deliveries) expect(p.messages[dl.message!]).toBeDefined();
    }
    // The fixture reaches the timers and the placement stage.
    for (const want of ['delivered', 'disabled', 'delay', 'cooldown', 'no_key_match', 'unbound_outlet']) expect(reasons).toContain(want);
    expect(doc.turns.some((t) => t.entries.some((d) => d.via === 'sticky'))).toBe(true);
  });

  test('--turn: the default is the latest answer; an unknown id or a greeting is not_found', async () => {
    const { r, s, ctx } = await played();
    const rec = readRecordedSession(r.home, s.id);
    const path = s.view().path;
    const last = path.at(-1)!;
    expect(okTrace(explainRecorded(ctx, rec)).turns.map((t) => t.message_id)).toEqual([last.id]);
    const second = path.filter((m) => m.role === 'assistant' && m.gen?.kind === 'model')[1]!;
    expect(okTrace(explainRecorded(ctx, rec, { turn: second.id })).turns.map((t) => t.message_id)).toEqual([second.id]);
    expect(explainRecorded(ctx, rec, { turn: 'deadbeef' })).toMatchObject({ ok: false, code: 'not_found' });
    expect(explainRecorded(ctx, rec, { turn: path[0]!.id })).toMatchObject({ ok: false, code: 'not_found' });
    expect(explainRecorded(ctx, rec, { turn: path[1]!.id })).toMatchObject({ ok: false, code: 'not_found' });
    // Admission's refusals come back as the outcome (no narrator connection today).
    expect(explainRecorded({ ...ctx, connections: {} }, rec)).toMatchObject({ ok: false, code: 'no_connection' });
  });

  test('a book edited after a turn: trace.inputs_changed, the recomputed decisions still printed', async () => {
    const { r, s, ctx, book } = await played();
    const first = s.view().path.find((m) => m.role === 'assistant' && m.gen?.kind === 'model')!;
    rewriteBook(r.home, book, { ...BOOK, entries: BOOK.entries.map((e) => (e.id === 's' ? { ...e, keys: ['nothing'] } : e)) });
    const doc = okTrace(explainRecorded(ctx, readRecordedSession(r.home, s.id), { turn: first.id }));
    const t = doc.turns[0]!;
    const drift = (t.diagnostics ?? []).filter((d) => d.code === 'trace.inputs_changed');
    expect(drift).toHaveLength(1);
    expect(drift[0]!.severity).toBe('warning');
    expect(drift[0]!.message).toContain(`delivered then but not now: ${book}:s`);
    expect(drift[0]!.message).toContain(`lorebook ${book}`);
    expect(drift[0]!.data).toEqual({ cause: [`book:${book}`] });
    expect(t.entries.find((d) => d.ref.entry === 's')).toMatchObject({ result: 'stopped', reason: 'no_key_match' });
  });

  test('--with-text: delivered texts only; the unsent outlet text never', async () => {
    const { r, s, ctx } = await played();
    const rec = readRecordedSession(r.home, s.id);
    const plain = JSON.stringify(okTrace(explainRecorded(ctx, rec, { all: true })));
    for (const text of ['The beacon burns.', 'A hidden door.', 'Late fact.']) expect(plain).not.toContain(text);
    const doc = okTrace(explainRecorded(ctx, rec, { all: true, withText: true }));
    expect(doc.run.includes_text).toBe(true);
    const full = JSON.stringify(doc);
    expect(full).toContain('The beacon burns.');
    expect(full).not.toContain('A hidden door.');
  });

  test('an answer without a trace: refused by --turn, an unavailable turn under --all (turn.not_recorded)', async () => {
    const { r, s, ctx } = await played();
    const head = s.view().path.at(-1)!.id;
    await r.engine.close();
    rigs.splice(0);
    const ts = '2026-10-01T10:00:00.000Z';
    writeRaw(r.home, s.id, (log) => {
      for (const e of [
        { t: 'msg', ts, id: 'a1b2c3d4', parent: head, role: 'user', blocks: [{ k: 'text', text: 'I knock twice.' }] },
        { t: 'msg', ts, id: 'e5f6a7b8', parent: 'a1b2c3d4', role: 'assistant', blocks: [{ k: 'text', text: 'Rain.' }], gen: { kind: 'model', model: 'm' } },
      ] as EntryInput[])
        log.append(e);
    });
    const rec = readRecordedSession(r.home, s.id);
    expect(explainRecorded(ctx, rec, { turn: 'e5f6a7b8' })).toMatchObject({ ok: false, code: 'not_found' });
    expect(explainRecorded(ctx, rec)).toMatchObject({ ok: false, code: 'not_found' });
    const all = explainRecorded(ctx, rec, { all: true });
    const doc = okTrace(all);
    expect(all.ok && all.skipped.map((x) => x.messageId)).toEqual(['e5f6a7b8']);
    expect(doc.turns).toHaveLength(SAYS.length + 1);
    const last = doc.turns.at(-1)!;
    expect(last).toEqual({
      index: last.index,
      message_id: 'e5f6a7b8',
      chat_length: last.index,
      generation: 'normal',
      greeting_index: 0,
      status: 'unavailable',
      entries: [],
      deliveries: [],
      diagnostics: [{ code: 'turn.not_recorded', severity: 'warning', message: expect.stringContaining('no stored trace') }],
    });
    // --last 1 is that answer alone; with no turn built, run.books still lists the books the session reads.
    const alone = okTrace(explainRecorded(ctx, rec, { last: 1 }));
    expect(alone.turns).toEqual([last]);
    expect(alone.run.books).toEqual(doc.run.books);
    expect(alone.run.books.length).toBeGreaterThan(0);
  });

  test('an answer extended with Continue: refused by --turn, an unavailable turn under --all (replay.continue_skipped)', async () => {
    const r = await rig(calls([{ text: 'It burns.' }], [{ text: 'And the mill.' }], [{ text: ' Then it flares.' }]));
    rigs.push(r);
    const book = putBook(r.home, BOOK);
    const s = r.engine.createSession({ character: MIRA, persona: LEVI, config: { lorebooks: [book], compendium: { enabled: false } } });
    for (const text of ['I see the beacon.', 'Rain.']) {
      s.send({ text, expectedVersion: s.version() });
      if ((await turnOf(s)).out.type !== 'done') throw new Error('turn failed');
    }
    const c = await turnOf(s, 'continue');
    if (c.out.type !== 'done') throw new Error(JSON.stringify(c.out));
    const ctx: ExplainCtx = { home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() };
    const rec = readRecordedSession(r.home, s.id);
    const answers = s.view().path.filter((m) => m.role === 'assistant' && m.gen?.kind === 'model');
    expect(answers).toHaveLength(2);
    const [first, continued] = [answers[0]!.id, answers[1]!.id];
    expect((rec.tree.edits.get(continued) ?? []).some((e) => e.reason === 'continue')).toBe(true);
    const refused = explainRecorded(ctx, rec, { turn: continued });
    expect(refused).toMatchObject({ ok: false, code: 'not_found' });
    expect(!refused.ok && refused.message).toContain('Continue');
    // The default is the latest answer: the continued one, refused the same way.
    expect(explainRecorded(ctx, rec)).toMatchObject({ ok: false, code: 'not_found' });
    const all = explainRecorded(ctx, rec, { all: true });
    expect(all.ok && all.skipped.map((x) => x.messageId)).toEqual([continued]);
    const turns = okTrace(all).turns;
    expect(turns.map((t) => [t.message_id, t.status ?? 'ok'])).toEqual([
      [first, 'ok'],
      [continued, 'unavailable'],
    ]);
    // The stored seed is known, so it is said.
    expect(turns[1]).toMatchObject({ seed: String(rec.tree.msgs.get(continued)!.trace!.seed), diagnostics: [{ code: 'replay.continue_skipped', severity: 'warning' }] });
    // --turn with previous: the continued answer is still refused; the first one has no previous answer.
    expect(explainRecorded(ctx, rec, { turn: continued, previous: true })).toMatchObject({ ok: false, code: 'not_found' });
  });

  test('--last N and previous: the newest answers; --turn with the previous answer before it', async () => {
    const { r, s, ctx } = await played();
    const rec = readRecordedSession(r.home, s.id);
    const all = okTrace(explainRecorded(ctx, rec, { all: true }));
    expect(okTrace(explainRecorded(ctx, rec, { last: 2 })).turns).toEqual(all.turns.slice(-2));
    expect(explainRecorded(ctx, rec, { last: 0 })).toMatchObject({ ok: false, code: 'invalid_params' });
    expect(explainRecorded(ctx, rec, { last: 1, turn: all.turns[0]!.message_id! })).toMatchObject({ ok: false, code: 'invalid_params' });
    const third = all.turns[2]!;
    const one = explainRecorded(ctx, rec, { turn: third.message_id!, previous: true });
    expect(okTrace(one).turns).toEqual([third]);
    if (!one.ok || !one.withPrevious) throw new Error('no previous');
    expect(validateTrace(one.withPrevious)).toEqual([]);
    expect(one.withPrevious.turns).toEqual([all.turns[1]!, third]);
    const first = explainRecorded(ctx, rec, { turn: all.turns[0]!.message_id!, previous: true });
    expect(first.ok && first.withPrevious).toBeUndefined();
  });

  test('load findings: a session book that is gone (accounting.book_missing, on stderr too), scan settings in extras, an imported session', async () => {
    const { r, s, ctx, book } = await played();
    // The book keeps an ST world's scan settings in extras, and a second bound book is not in the library.
    rewriteBook(r.home, book, { ...BOOK, extras: { scan_depth: 5, recursive_scanning: false } });
    s.configure({ lorebooks: [book, 'gone-book'] });
    const rec = readRecordedSession(r.home, s.id);
    const out = explainRecorded(ctx, rec, { all: true });
    const doc = okTrace(out);
    if (!out.ok) throw new Error('refused');
    expect(out.findings.map((f) => [f.text !== undefined, f.diagnostic.code, f.diagnostic.data])).toEqual([
      [true, 'accounting.book_missing', { name: 'gone-book' }],
      [false, 'import.book_setting_ignored', { field: 'scan_depth', value: 5, binding: book }],
      [false, 'import.book_setting_ignored', { field: 'recursive_scanning', value: false, binding: book }],
    ]);
    expect(out.notices).toEqual(["The lorebook 'gone-book' is skipped: it is not in the library."]);
    expect(doc.run.diagnostics).toEqual(out.findings.map((f) => f.diagnostic));
    expect(doc.run.diagnostics![0]!.severity).toBe('warning');
    // An imported session says where it came from (never the file).
    const imported = okTrace(explainRecorded(ctx, { ...rec, header: { ...rec.header, imported: { from: 'sillytavern', hash: 'ab', file: '/x/chat.jsonl' } } }));
    expect(imported.run.source).toEqual({ engine: 'rp-core', version: packageVersion(), format: 'rp-core-journal' });
    expect(imported.run.diagnostics!.filter((d) => d.code === 'source.imported')).toEqual([{ code: 'source.imported', severity: 'info', message: expect.any(String), data: { from: 'sillytavern' } }]);
    expect(JSON.stringify(imported.run.diagnostics)).not.toContain('/x/chat.jsonl');
    expect(imported.run.diagnostics!.some((d) => d.code === 'replay.policy_differs_from_source')).toBe(false);
  });

  test('D-258: entries the Compendium routed out of a book are decided routed (a switched-off one disabled), in book order', async () => {
    const r = await rig(calls([{ text: 'The pilot nods.' }]), { caps: fullCaps() });
    rigs.push(r);
    const typed = (id: string, name: string, patch: Partial<LoreEntry> = {}): LoreEntry => ({
      id,
      title: name,
      keys: [name.toLowerCase()],
      content: `${name} is here.`,
      position: 'after',
      meta: { type: 'character', data: { name, description: `${name}, a harbor regular.`, role: 'ally' } },
      ...patch,
    });
    const routedBook: LoreBook = {
      name: 'Pier',
      entries: [
        { id: 'p1', title: 'Pier', keys: ['pier'], content: 'The pier creaks.', position: 'before' },
        typed('p2', 'Odile'),
        { id: 'p3', title: 'Fog', keys: ['fog'], content: 'Fog rolls in.', position: 'after' },
        typed('p4', 'Bram', { enabled: false }),
        { id: 'p5', title: 'Arc', keys: [], content: 'The pier was rebuilt after the storm.', position: 'after', meta: { arc: 'Storm' } },
      ],
    };
    const book = putBook(r.home, routedBook);
    const s = r.engine.createSession({ character: MIRA, persona: LEVI, config: { lorebooks: [book] } });
    s.send({ text: 'Odile walks down the pier in the fog.', expectedVersion: s.version() });
    const t = await turnOf(s);
    if (t.out.type !== 'done') throw new Error(JSON.stringify(t.out));
    const ctx: ExplainCtx = { home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() };
    const doc = okTrace(explainRecorded(ctx, readRecordedSession(r.home, s.id)));
    expect(doc.run.books).toEqual([expect.objectContaining({ binding: book, entries: 5 })]);
    expect(doc.turns[0]!.entries.map((d) => [d.ref.entry, d.result, d.stopped_at, d.reason])).toEqual([
      ['p1', 'delivered', undefined, undefined],
      ['p2', 'stopped', 'eligibility', 'routed'],
      ['p3', 'delivered', undefined, undefined],
      ['p4', 'stopped', 'eligibility', 'disabled'],
      ['p5', 'stopped', 'eligibility', 'routed'],
    ]);
    expect(doc.producer.capabilities).toContain('reason.routed');
    // No delivery names a routed entry.
    expect(doc.turns[0]!.deliveries.flatMap((d) => d.entries.map((e) => e.entry))).not.toContain('p2');
  });

  test('no such session: session_not_found', async () => {
    const { r } = await played();
    let code: string | undefined;
    try {
      readRecordedSession(r.home, 's_00000000');
    } catch (e) {
      code = e instanceof Refusal ? e.code : String(e);
    }
    expect(code).toBe('session_not_found');
  });
});
