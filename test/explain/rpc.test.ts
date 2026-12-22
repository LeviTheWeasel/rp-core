// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The --stdio method lore/explain (D-256): on a session open in the connection, the trace v0 document
// of `rp-core explain <session> --json` as an object (equal to explainRecorded's, schema-valid), with
// --entry's narrowing, the host's redaction on every string, and refusals as JSON-RPC errors.
import { afterEach, expect, test } from 'bun:test';
import { explainRecorded, readRecordedSession, type ExplainCtx } from '../../src/explain/replay.ts';
import type { TraceDocument } from '../../src/explain/types.ts';
import type { LoreBook } from '../../src/formats/native.ts';
import { defaultCounter } from '../../src/prompt/tokens.ts';
import { runRpc } from '../../src/protocol/rpc.ts';
import { calls, LEVI, MIRA, putBook, rig, turnOf } from '../engine-m5a/kit.ts';
import type { Rig } from '../engine/kit.ts';
import { validateTrace } from './schema-helper.ts';

const BOOK: LoreBook = {
  name: 'Harbor',
  entries: [
    { id: 'b', title: 'Beacon', keys: ['beacon'], content: 'The beacon burns.', position: 'after' },
    { id: 'o', title: 'Hidden', keys: ['beacon'], content: 'A hidden door.', position: { outlet: 'hidden' } },
  ],
};

const rigs: Rig[] = [];
afterEach(async () => {
  for (const r of rigs.splice(0)) await r.engine.close();
});

function byteInput() {
  const chunks: Uint8Array[] = [];
  let ended = false;
  let wake: (() => void) | null = null;
  return {
    input: {
      async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
        while (!ended || chunks.length) {
          if (chunks.length) {
            yield chunks.shift()!;
            continue;
          }
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
        }
      },
    },
    push(value: unknown): void {
      chunks.push(new TextEncoder().encode(`${JSON.stringify(value)}\n`));
      wake?.();
      wake = null;
    },
    end(): void {
      ended = true;
      wake?.();
      wake = null;
    },
  };
}

async function waitFor(frames: Record<string, any>[], check: (frame: Record<string, any>) => boolean): Promise<Record<string, any>> {
  for (let i = 0; i < 500; i++) {
    const found = frames.find(check);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`frame not received: ${JSON.stringify(frames.slice(-5))}`);
}

/** Two answers played on the engine, the session closed again (the RPC connection opens it). */
async function played() {
  const r = await rig(calls([{ text: 'Answer one.' }], [{ text: 'Answer two.' }]));
  rigs.push(r);
  const book = putBook(r.home, BOOK);
  const s = r.engine.createSession({ character: MIRA, persona: LEVI, config: { lorebooks: [book], compendium: { enabled: false } } });
  for (const text of ['I see the beacon.', 'Quiet.']) {
    s.send({ text, expectedVersion: s.version() });
    const t = await turnOf(s);
    if (t.out.type !== 'done') throw new Error(JSON.stringify(t.out));
  }
  const id = s.id;
  await s.close();
  const ctx: ExplainCtx = { home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() };
  return { r, id, book, ctx };
}

test('lore/explain: the trace document of the open session, --entry narrowing, redaction, refusals', async () => {
  const { r, id, book, ctx } = await played();
  const source = byteInput();
  const frames: Record<string, any>[] = [];
  const redact = (text: string): string => text.split('Beacon').join('[redacted]');
  const running = runRpc(source.input, (line) => frames.push(JSON.parse(line)), r.engine, r.home, undefined, undefined, { explain: ctx, redact });
  const call = async (rid: string, method: string, params: Record<string, unknown>): Promise<Record<string, any>> => {
    source.push({ jsonrpc: '2.0', id: rid, method, params });
    return waitFor(frames, (f) => f.id === rid);
  };
  await call('init', 'initialize', { protocol: 1, client: { name: 'test-ui', version: '1' } });

  // Not open in this connection yet.
  expect((await call('closed', 'lore/explain', { sessionId: id })).error.data.code).toBe('session_not_found');
  await call('open', 'session/open', { sessionId: id });

  const all = (await call('all', 'lore/explain', { sessionId: id, all: true })).result as TraceDocument;
  expect(validateTrace(all)).toEqual([]);
  expect(all.run.mode).toBe('recorded');
  expect(all.turns.map((t) => t.index)).toEqual([2, 4]);
  // The CLI's document, with the host's redaction on every string (the title here).
  const direct = explainRecorded(ctx, readRecordedSession(r.home, id), { all: true });
  if (!direct.ok) throw new Error(direct.message);
  expect(JSON.stringify(all)).toBe(JSON.stringify(direct.trace).split('Beacon').join('[redacted]'));
  const beacon = all.turns[0]!.entries.find((d) => d.ref.entry === 'b')!;
  expect(beacon).toMatchObject({ title: '[redacted]', result: 'delivered' });
  expect(JSON.stringify(all)).not.toContain('The beacon burns.');

  const latest = (await call('latest', 'lore/explain', { sessionId: id })).result as TraceDocument;
  expect(latest.turns).toEqual([all.turns[1]!]);
  const first = (await call('first', 'lore/explain', { sessionId: id, turnId: all.turns[0]!.message_id, withText: true, entry: `${book}:b` })).result as TraceDocument;
  expect(validateTrace(first)).toEqual([]);
  expect(first.turns[0]!.entries).toEqual([{ ...beacon, text: 'The beacon burns.' }]);
  // The narrowing is run.filter (D-258); run.books stays whole and there are no extensions.
  expect(first.run.filter).toEqual({ refs: [{ binding: book, entry: 'b' }] });
  expect(first.extensions).toBeUndefined();
  expect(first.run.books).toEqual(all.run.books);
  expect(JSON.stringify(first)).not.toContain('A hidden door.');

  // titles:false: includes_titles false and no decision carries a title (D-266).
  const untitled = (await call('untitled', 'lore/explain', { sessionId: id, all: true, titles: false })).result as TraceDocument;
  expect(validateTrace(untitled)).toEqual([]);
  expect(untitled.run.includes_titles).toBe(false);
  expect(untitled.turns.flatMap((t) => t.entries.filter((d) => d.title !== undefined))).toEqual([]);
  expect(all.run.includes_titles).toBe(true);
  // last: the newest answers.
  const newest = (await call('last', 'lore/explain', { sessionId: id, last: 1 })).result as TraceDocument;
  expect(newest.turns).toEqual([all.turns[1]!]);
  for (const bad of [0, -1, 1.5, '1']) expect((await call(`bad-last-${String(bad)}`, 'lore/explain', { sessionId: id, last: bad })).error.code).toBe(-32602);
  expect((await call('turn-last', 'lore/explain', { sessionId: id, turnId: all.turns[0]!.message_id, last: 1 })).error.code).toBe(-32602);
  expect((await call('bad-titles', 'lore/explain', { sessionId: id, titles: 'no' })).error.code).toBe(-32602);

  expect((await call('both', 'lore/explain', { sessionId: id, turnId: 'x', all: true })).error.code).toBe(-32602);
  expect((await call('bad-entry', 'lore/explain', { sessionId: id, entry: 'nocolon' })).error.code).toBe(-32602);
  expect((await call('no-entry', 'lore/explain', { sessionId: id, entry: `${book}:zz` })).error).toMatchObject({ code: -32000, data: { code: 'not_found' } });
  expect((await call('no-turn', 'lore/explain', { sessionId: id, turnId: 'ffff' })).error).toMatchObject({ code: -32000, data: { code: 'not_found' } });

  source.push({ jsonrpc: '2.0', id: 'bye', method: 'shutdown', params: {} });
  source.end();
  await running;
});

test('lore/explain without an explain context in the host: no_connection', async () => {
  const { r, id } = await played();
  const source = byteInput();
  const frames: Record<string, any>[] = [];
  const running = runRpc(source.input, (line) => frames.push(JSON.parse(line)), r.engine, r.home);
  source.push({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocol: 1, client: { name: 'test-ui', version: '1' } } });
  source.push({ jsonrpc: '2.0', id: 2, method: 'session/open', params: { sessionId: id } });
  await waitFor(frames, (f) => f.id === 2);
  source.push({ jsonrpc: '2.0', id: 3, method: 'lore/explain', params: { sessionId: id } });
  expect((await waitFor(frames, (f) => f.id === 3)).error).toMatchObject({ code: -32000, data: { code: 'no_connection' } });
  source.push({ jsonrpc: '2.0', id: 4, method: 'shutdown', params: {} });
  source.end();
  await running;
});

test('lore/explain with all: an answer it cannot rebuild is an unavailable turn (D-263), never extensions', async () => {
  const r = await rig(calls([{ text: 'Answer one.' }], [{ text: 'Answer two.' }], [{ text: ' More.' }]));
  rigs.push(r);
  const book = putBook(r.home, BOOK);
  const s = r.engine.createSession({ character: MIRA, persona: LEVI, config: { lorebooks: [book], compendium: { enabled: false } } });
  for (const text of ['I see the beacon.', 'Quiet.']) {
    s.send({ text, expectedVersion: s.version() });
    if ((await turnOf(s)).out.type !== 'done') throw new Error('turn failed');
  }
  if ((await turnOf(s, 'continue')).out.type !== 'done') throw new Error('continue failed');
  const id = s.id;
  const continued = s.view().path.at(-1)!.id;
  await s.close();
  const ctx: ExplainCtx = { home: r.home, connections: { script: r.conn }, timeZone: 'UTC', counter: defaultCounter() };
  const source = byteInput();
  const frames: Record<string, any>[] = [];
  const running = runRpc(source.input, (line) => frames.push(JSON.parse(line)), r.engine, r.home, undefined, undefined, { explain: ctx });
  const call = async (rid: string, method: string, params: Record<string, unknown>): Promise<Record<string, any>> => {
    source.push({ jsonrpc: '2.0', id: rid, method, params });
    return waitFor(frames, (f) => f.id === rid);
  };
  await call('init', 'initialize', { protocol: 1, client: { name: 'test-ui', version: '1' } });
  await call('open', 'session/open', { sessionId: id });
  const all = (await call('all', 'lore/explain', { sessionId: id, all: true })).result as TraceDocument;
  expect(validateTrace(all)).toEqual([]);
  expect(all.turns.map((t) => [t.index, t.status ?? 'ok'])).toEqual([
    [2, 'ok'],
    [4, 'unavailable'],
  ]);
  expect(all.turns[1]).toMatchObject({ message_id: continued, entries: [], deliveries: [], diagnostics: [{ code: 'replay.continue_skipped', severity: 'warning' }] });
  expect(all.extensions).toBeUndefined();
  // With entry the unavailable turn stays (it names no entry) and the narrowing is run.filter.
  const one = (await call('one', 'lore/explain', { sessionId: id, all: true, entry: `${book}:b` })).result as TraceDocument;
  expect(validateTrace(one)).toEqual([]);
  expect(one.turns.map((t) => [t.index, t.entries.length])).toEqual([
    [2, 1],
    [4, 0],
  ]);
  expect(one.run.filter).toEqual({ refs: [{ binding: book, entry: 'b' }] });
  expect(one.extensions).toBeUndefined();
  // The continued answer itself is refused, as by the CLI's --turn.
  expect((await call('turn', 'lore/explain', { sessionId: id, turnId: continued })).error).toMatchObject({ code: -32000, data: { code: 'not_found' } });
  source.push({ jsonrpc: '2.0', id: 'bye', method: 'shutdown', params: {} });
  source.end();
  await running;
});
