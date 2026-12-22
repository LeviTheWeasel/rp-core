// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core explain` as a process (D-245, D-252): both modes, the canonical --json document that
// validates against the vendored schema, the human views (per turn, --all timeline, --entry history),
// the output contract of preview (stdout product, stderr notices, refusal line + exit 5, --json
// refusal on stdout, usage mistakes exit 64), privacy (no entry text without --with-text, never the
// unsent outlet's text), nothing written (the session's journal, a file-mode home), and --help.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalTrace } from '../../src/explain/canonical.ts';
import type { TraceDocument } from '../../src/explain/types.ts';
import { run, type RunResult } from '../cli/kit.ts';
import { validateTrace } from './schema-helper.ts';

const T = 60_000;

/** A V2 card of the Harbor Town example. */
const CARD = {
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

/** A world info file: a sticky key entry, a plain one, an outlet the builtin preset does not take, a disabled one. */
const WORLD = {
  name: 'Harbor',
  entries: {
    '0': { uid: 0, key: ['beacon'], keysecondary: [], comment: 'Beacon', content: 'The beacon burns.', position: 1, order: 100, sticky: 2 },
    '1': { uid: 1, key: ['mill'], keysecondary: [], comment: 'Mill', content: 'The old mill turns.', position: 0, order: 100 },
    '2': { uid: 2, key: ['beacon'], keysecondary: [], comment: 'Hidden', content: 'A hidden door.', position: 7, outlet_name: 'hidden', order: 100 },
    '3': { uid: 3, key: ['beacon'], keysecondary: [], comment: 'Off', content: 'Off text.', position: 1, order: 100, disable: true },
  },
};
/** Every entry text: none of them may reach stdout or stderr without --with-text. */
const TEXTS = ['The beacon burns.', 'The old mill turns.', 'A hidden door.', 'Off text.'];

const SAYS = ['I see the beacon.', 'And the mill?', 'Quiet night.'];

const CHAT_ROWS = [
  { user_name: 'Levi', character_name: 'Mira', create_date: '2026-11-01T10:00:00.000Z', chat_metadata: {} },
  { name: 'Mira', is_user: false, mes: 'Hello.' },
  { name: 'Levi', is_user: true, mes: 'I see the beacon.', send_date: '2026-11-01T10:01:00.000Z' },
  { name: 'Mira', is_user: false, mes: 'It burns.' },
  { name: 'Levi', is_user: true, mes: 'And the mill?' },
  { name: 'Mira', is_user: false, mes: 'It turns.' },
];

let dir = '';
let home = '';
let sessionId = '';
let card = '';
let world = '';
let chat = '';
let provider = '';
/** Every run's arguments and output, for the privacy check at the end. */
const seen: { args: string[]; r: RunResult }[] = [];

async function cli(args: string[]): Promise<RunResult> {
  const r = await run(args);
  seen.push({ args, r });
  return r;
}

const session = (...args: string[]): Promise<RunResult> => cli(['explain', sessionId, '--home', home, '--provider', provider, ...args]);
const files = (...args: string[]): Promise<RunResult> => cli(['explain', '--card', card, '--lore', world, '--chat', chat, '--home', join(dir, 'no-home'), ...args]);

function docOf(r: RunResult): TraceDocument {
  expect(r.code).toBe(0);
  expect(r.stdout.endsWith('\n')).toBe(true);
  expect(r.stdout.slice(0, -1)).not.toContain('\n');
  const doc = JSON.parse(r.stdout) as TraceDocument;
  expect(validateTrace(doc)).toEqual([]);
  // The bytes are the canonical form (spec §4).
  expect(r.stdout).toBe(`${canonicalTrace(doc)}\n`);
  return doc;
}

/** A refusal as preview reports one: exit 5, the refusal line last on stderr. */
function refused(r: RunResult, code: string): { code: string; message: string } {
  expect(r.code).toBe(5);
  const last = r.stderr.trimEnd().split('\n').at(-1)!;
  const line = JSON.parse(last) as { type: string; code: string; message: string };
  expect(line).toMatchObject({ type: 'refusal', code });
  return line;
}

const journalBytes = (): string => readFileSync(join(home, 'sessions', `${sessionId}.jsonl`), 'utf8');

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'rp-core-explain-cli-'));
  home = join(dir, 'home');
  card = join(dir, 'mira.json');
  world = join(dir, 'harbor.json');
  chat = join(dir, 'chat.jsonl');
  writeFileSync(card, JSON.stringify(CARD));
  writeFileSync(world, JSON.stringify(WORLD));
  writeFileSync(chat, CHAT_ROWS.map((r) => JSON.stringify(r)).join('\n'));
  const script = join(dir, 'script.jsonl');
  writeFileSync(script, SAYS.map((_, i) => JSON.stringify([{ text: `Answer ${i}.` }])).join('\n'));
  provider = `script:${script}`;
  const made = await run(['new', '--card', card, '--lore', world, '--home', home, '--no-chat']);
  if (made.code !== 0) throw new Error(`new failed: ${made.stderr}`);
  sessionId = made.stdout.trim();
  for (const text of SAYS) {
    const sent = await run(['send', sessionId, text, '--home', home, '--provider', provider]);
    if (sent.code !== 0) throw new Error(`send failed: ${sent.stderr}`);
  }
}, T);

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('rp-core explain, session mode (recorded)', () => {
  test(
    '--json: one canonical trace of the latest answer, valid; --all: every answer; the journal is unchanged',
    async () => {
      const before = journalBytes();
      const latest = docOf(await session('--json'));
      expect(latest.run).toMatchObject({ mode: 'recorded', seed: '0', includes_text: false, cost: { method: 'tokenizer', tokenizer: 'o200k' } });
      expect(latest.producer).toMatchObject({ name: 'rp-core', policy: 'native:sillytavern@sillybunny-3021edcae' });
      expect(latest.turns).toHaveLength(1);
      expect(latest.turns[0]).toMatchObject({ recomputed: true, generation: 'normal' });

      const all = docOf(await session('--all', '--json'));
      expect(all.turns.map((t) => t.index)).toEqual([2, 4, 6]);
      expect(all.turns.at(-1)).toEqual(latest.turns[0]!);
      // Complete accounting: every entry of every book read, books in run.books order.
      for (const t of all.turns) {
        expect(t.entries.map((d) => `${d.ref.binding}:${d.ref.entry}`)).toEqual(['harbor:0', 'harbor:1', 'harbor:2', 'harbor:3']);
      }
      const first = all.turns[0]!;
      expect(first.entries.find((d) => d.ref.entry === '0')).toMatchObject({ result: 'delivered', via: 'key', matched_keys: ['beacon'] });
      expect(first.entries.find((d) => d.ref.entry === '2')).toMatchObject({ result: 'stopped', stopped_at: 'placement', reason: 'unbound_outlet' });
      expect(first.entries.find((d) => d.ref.entry === '3')).toMatchObject({ result: 'stopped', stopped_at: 'eligibility', reason: 'disabled' });

      // --turn takes a prefix of the answer's id, as preview --turn does.
      const one = docOf(await session('--turn', first.message_id!.slice(0, 8), '--json'));
      expect(one.turns).toEqual([first]);
      expect(journalBytes()).toBe(before);
    },
    T,
  );

  test(
    'human view: a line per decision, the totals; --all ends with the timeline and its legend',
    async () => {
      const r = await session('--all');
      expect(r.code).toBe(0);
      expect(r.stderr).toBe('');
      expect(r.stdout).toContain('explain · recorded session');
      expect(r.stdout).toContain('turn t2 · message ');
      expect(r.stdout).toMatch(/✅ harbor:0 "Beacon" +key «beacon» → after character in #\d+ · \d+/);
      expect(r.stdout).toMatch(/⚠️ harbor:2 "Hidden" +fired, but outlet «hidden» is not in the preset → not sent/);
      expect(r.stdout).toMatch(/❌ harbor:3 "Off" +disabled/);
      expect(r.stdout).toContain('1 of 4 entries delivered · 1 fired but not sent');
      const timeline = r.stdout.slice(r.stdout.indexOf('\nentry '));
      expect(timeline).toMatch(/\nentry +t2 t4 t6\n/);
      expect(timeline).toMatch(/harbor:0 "Beacon" +✓/);
      expect(timeline).toMatch(/harbor:2 "Hidden" +✗u/);
      expect(timeline).toMatch(/harbor:3 "Off" +✗x ✗x ✗x/);
      expect(timeline).toContain('· no key matched · ✓ delivered');
      expect(timeline).toContain('✗u outlet not in the preset');

      // One turn: no timeline.
      const latest = await session();
      expect(latest.stdout).toContain('turn t6');
      expect(latest.stdout).not.toContain('\nentry ');
    },
    T,
  );

  test(
    '--entry: the entry history in words; --json keeps that one decision per turn and says so',
    async () => {
      const h = await session('--all', '--entry', 'harbor:1');
      expect(h.code).toBe(0);
      expect(h.stdout).toContain('harbor:1 "Mill"\n');
      expect(h.stdout).toContain('on t2 no key matched; delivered on t4; on t6 no key matched');
      expect(h.stdout).toMatch(/t4 +✅ key «mill» → before character/);
      expect(h.stdout).not.toContain('harbor:0');

      const doc = docOf(await session('--all', '--entry', 'harbor:2', '--json'));
      expect(doc.turns.map((t) => t.entries.map((d) => d.ref))).toEqual(doc.turns.map(() => [{ binding: 'harbor', entry: '2' }]));
      expect(doc.extensions).toEqual({ 'rp-core': { entry: { binding: 'harbor', entry: '2' } } });
    },
    T,
  );

  test(
    '--with-text: delivered text in both views, never the unsent outlet',
    async () => {
      const text = await session('--all', '--with-text');
      expect(text.stdout).toContain('│ The beacon burns.');
      expect(text.stdout).toContain('│ The old mill turns.');
      const doc = docOf(await session('--all', '--with-text', '--json'));
      expect(doc.run.includes_text).toBe(true);
      expect(doc.turns[0]!.entries.find((d) => d.ref.entry === '0')!.text).toBe('The beacon burns.');
      for (const r of [text, { stdout: JSON.stringify(doc), stderr: '' }]) {
        expect(r.stdout + r.stderr).not.toContain('A hidden door.');
        expect(r.stdout + r.stderr).not.toContain('Off text.');
      }
    },
    T,
  );

  test(
    'a book edited after the answers: trace.inputs_changed, the recomputed decisions still printed',
    async () => {
      const copy = join(dir, 'edited');
      cpSync(home, copy, { recursive: true });
      const lib = join(copy, 'library', 'lorebooks');
      const file = join(lib, readdirSync(lib).find((n) => n.endsWith('.json'))!);
      const book = JSON.parse(readFileSync(file, 'utf8')) as { entries: { id: string; constant?: boolean; keys: string[] }[] };
      book.entries.find((e) => e.id === '1')!.constant = true;
      writeFileSync(file, JSON.stringify(book));
      const edited = (...args: string[]): Promise<RunResult> => cli(['explain', sessionId, '--home', copy, '--provider', provider, ...args]);
      const all = docOf(await edited('--all', '--json'));
      const first = all.turns[0]!;
      expect(first.diagnostics?.find((d) => d.code === 'trace.inputs_changed')).toMatchObject({ severity: 'warning' });
      expect(first.diagnostics!.find((d) => d.code === 'trace.inputs_changed')!.message).toContain('delivered now but not then: harbor:1');
      expect(first.entries.find((d) => d.ref.entry === '1')).toMatchObject({ result: 'delivered', via: 'constant' });
      const human = await edited('--turn', first.message_id!);
      expect(human.stdout).toContain('warning: The recomputed lore differs');
      expect(human.stdout).toContain('(trace.inputs_changed)');
    },
    T,
  );
});

describe('rp-core explain, file mode (replayed)', () => {
  test(
    '--json: a valid replayed trace, byte-identical twice, seeds from --seed; nothing created under the home',
    async () => {
      const a = await files('--all', '--json', '--seed', '7');
      const doc = docOf(a);
      expect(doc.run).toMatchObject({ mode: 'replayed', seed: '7' });
      expect(doc.run.books).toEqual([expect.objectContaining({ binding: 'harbor', name: 'Harbor', scope: 'session', entries: 4 })]);
      expect(doc.turns.map((t) => t.index)).toEqual([2, 4]);
      expect(doc.turns[0]!.diagnostics?.map((d) => d.code)).toContain('replay.simulated_seed');
      const b = await files('--all', '--json', '--seed', '7');
      expect(b.stdout).toBe(a.stdout);
      expect((await files('--all', '--json')).stdout).not.toBe(a.stdout);
      expect(existsSync(join(dir, 'no-home'))).toBe(false);

      const one = docOf(await files('--turn', '2', '--json', '--seed', '7'));
      expect(one.turns.map((t) => t.index)).toEqual([2]);
      expect(one.turns[0]!.entries).toEqual(doc.turns[0]!.entries);
    },
    T,
  );

  test(
    'human view and --entry in file mode',
    async () => {
      const r = await files('--all');
      expect(r.code).toBe(0);
      expect(r.stdout).toContain('explain · replayed from files');
      expect(r.stdout).toMatch(/✅ harbor:0 "Beacon" +key «beacon»/);
      expect(r.stdout).toContain('info: The chat has no seeds');
      expect(r.stdout).toMatch(/\nentry +t2 t4\n/);
      const h = await files('--all', '--entry', 'harbor:0');
      expect(h.stdout).toContain('harbor:0 "Beacon"\n  delivered on t2; on t4 ');
      expect(existsSync(join(dir, 'no-home'))).toBe(false);
    },
    T,
  );
});

describe('rp-core explain, the contract', () => {
  test(
    'refusals: exit 5 with the refusal line; --json also prints {"ok":false} on stdout',
    async () => {
      const neither = await cli(['explain', '--home', home]);
      refused(neither, 'invalid_params');
      expect(neither.stdout).toBe('');
      expect(neither.stderr).toContain('rp-core: which chat?');

      const both = await cli(['explain', sessionId, '--card', card, '--chat', chat, '--home', home, '--json']);
      const line = refused(both, 'invalid_params');
      expect(JSON.parse(both.stdout)).toEqual({ ok: false, code: 'invalid_params', message: line.message });

      refused(await cli(['explain', '--card', card, '--home', home]), 'invalid_params');
      refused(await cli(['explain', '--card', card, '--chat', chat, '--home', home, '--provider', provider]), 'invalid_params');
      // record: would only create its file (no call is made): refused before anything is opened.
      const rec = join(dir, 'rec.jsonl');
      const record = await cli(['explain', sessionId, '--home', home, '--provider', `record:${rec}`]);
      expect(refused(record, 'invalid_params').message).toContain('record:');
      expect(existsSync(rec)).toBe(false);
      refused(await session('--seed', '3'), 'invalid_params');
      refused(await session('--turn', 'zz'), 'invalid_params');
      refused(await files('--turn', 'abc'), 'invalid_params');
      refused(await cli(['explain', 's_nope', '--home', home]), 'session_not_found');
      refused(await session('--turn', 'ffffffffff'), 'not_found');
      refused(await files('--turn', '1'), 'not_found');
      const entry = await session('--entry', 'harbor:9', '--json');
      refused(entry, 'not_found');
      expect(JSON.parse(entry.stdout)).toMatchObject({ ok: false, code: 'not_found' });
      refused(await cli(['explain', '--card', join(dir, 'missing.json'), '--chat', chat, '--home', home]), 'not_found');
    },
    T,
  );

  test(
    'usage mistakes exit 64 with the usage',
    async () => {
      for (const args of [
        ['--turn', '1', '--all'],
        ['--entry', 'harbor'],
        ['--seed', '-1'],
        ['--seed', '18446744073709551616'],
        ['--window', '0'],
      ]) {
        const r = await session(...args);
        expect(r.code).toBe(64);
        expect(r.stderr).toContain('usage: rp-core explain <session>');
      }
    },
    T,
  );

  test(
    '--help documents the verb: both synopses, every flag, the two modes, privacy',
    async () => {
      const general = await cli(['help']);
      expect(general.stdout).toMatch(/\n {2}explain +show why each lore entry/);
      const help = await cli(['explain', '--help']);
      expect(help.code).toBe(0);
      expect(help.stdout).toContain('Usage: rp-core explain <session> [--turn id | --all]');
      expect(help.stdout).toContain('rp-core explain --card <file|id>');
      for (const flag of ['--turn <id>', '--turn <N>', '--all', '--entry <book:id>', '--json', '--with-text', '--card', '--lore', '--persona', '--preset', '--chat', '--seed', '--window', '--provider']) {
        expect(help.stdout).toContain(flag);
      }
      expect(help.stdout).toContain('(recorded)');
      expect(help.stdout).toContain('(replayed)');
      expect(help.stdout).toContain('without it no entry text is printed');
    },
    T,
  );

  test('privacy: no entry text on stdout or stderr of any run without --with-text', () => {
    const plain = seen.filter((s) => !s.args.includes('--with-text')).map((s) => s.r);
    expect(plain.length).toBeGreaterThan(20);
    for (const r of plain) {
      for (const t of TEXTS) {
        expect(r.stdout).not.toContain(t);
        expect(r.stderr).not.toContain(t);
      }
      expect(r.stdout).not.toContain('"text":');
    }
  });
});
