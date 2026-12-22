// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Acceptance through the real process, both modes (D-245, D-252), the points cli.test.ts does not
// already pin down in full:
// 1  every --json document of the flag matrix (default, --turn, --all, --last, --entry, --with-text,
//    --no-titles and their combinations) validates against the vendored schema and is in canonical
//    form (the 0.2 special cases and --report are in acceptance-v02.test.ts);
// 5  recorded drift on one answer: --turn <id> --json carries trace.inputs_changed after a book edit,
//    and not before it;
// 7  determinism: the same inputs (and seed) twice give the same bytes, recorded and replayed, JSON
//    and human views;
// 8  file mode writes nothing: a populated home (its library ids used as inputs) is the same file for
//    file, byte for byte, afterwards, and a read-only home gives the same output;
// 9  privacy: without --with-text no run prints a "text" key or any piece of any entry's text, on
//    stdout or stderr, in either view, --entry on the unsent outlet included; with it, only the texts
//    of delivered entries;
// 10 the contract next to preview's: the same exit codes and refusal lines for the same mistakes,
//    product on stdout and nothing on stderr on success; `help explain` documents the verb.
// Every entry text carries a marker word (zq…) found nowhere else, so a cut or reflowed leak is caught too.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { chmodSync, cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalTrace } from '../../src/explain/canonical.ts';
import type { TraceDocument } from '../../src/explain/types.ts';
import { run, type RunResult } from '../cli/kit.ts';
import { validateTrace } from './schema-helper.ts';

const T = 120_000;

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

/** Entry texts, each with its own marker; a delivered one, an unsent outlet, a disabled one, a chance 0 one, a no-match one, a group. */
const ENTRIES = [
  { uid: 0, key: ['beacon'], comment: 'Beacon', content: 'Beacon zqa burns bright.', position: 1, sticky: 2 },
  { uid: 1, key: ['mill'], comment: 'Mill', content: 'Mill zqb turns slowly.', position: 0 },
  { uid: 2, key: ['beacon'], comment: 'Hidden', content: 'Hidden zqc door code.', position: 7, outlet_name: 'hidden' },
  { uid: 3, key: ['beacon'], comment: 'Off', content: 'Off zqd text.', position: 1, disable: true },
  { uid: 4, key: [], comment: 'Never', content: 'Never zqe drawn.', position: 1, constant: true, useProbability: true, probability: 0 },
  { uid: 5, key: ['fog'], comment: 'Fog', content: 'Fog zqf rolls in.', position: 1 },
  { uid: 6, key: [], comment: 'Router', content: '', position: 1, constant: true },
  { uid: 7, key: [], comment: 'Rain', content: 'Rain zqg falls.', position: 1, constant: true, group: 'weather' },
  { uid: 8, key: [], comment: 'Storm', content: 'Storm zqh howls.', position: 1, constant: true, group: 'weather' },
];
const WORLD = {
  name: 'Harbor',
  entries: Object.fromEntries(ENTRIES.map((e) => [String(e.uid), { keysecondary: [], order: 100, ...e }])),
};
const MARKERS = ['zqa', 'zqb', 'zqc', 'zqd', 'zqe', 'zqf', 'zqg', 'zqh'];
/** Markers of entries that are never delivered on any turn here: never printed, --with-text or not. */
const NEVER_SENT = ['zqc', 'zqd', 'zqe', 'zqf'];

const SAYS = ['I see the beacon.', 'And the mill?', 'Quiet night.'];
const CHAT_ROWS = [
  { user_name: 'Levi', character_name: 'Mira', create_date: '2026-11-01T10:00:00.000Z', chat_metadata: {} },
  { name: 'Mira', is_user: false, mes: 'Hello.' },
  { name: 'Levi', is_user: true, mes: SAYS[0], send_date: '2026-11-01T10:01:00.000Z' },
  { name: 'Mira', is_user: false, mes: 'It burns.' },
  { name: 'Levi', is_user: true, mes: SAYS[1] },
  { name: 'Mira', is_user: false, mes: 'It turns.' },
  { name: 'Levi', is_user: true, mes: SAYS[2] },
  { name: 'Mira', is_user: false, mes: 'Yes.' },
];

let dir = '';
let home = '';
let sessionId = '';
let card = '';
let world = '';
let chat = '';
let provider = '';
const seen: { args: string[]; r: RunResult }[] = [];

async function cli(args: string[]): Promise<RunResult> {
  const r = await run(args);
  seen.push({ args, r });
  return r;
}

const session = (...args: string[]): Promise<RunResult> => cli(['explain', sessionId, '--home', home, '--provider', provider, ...args]);
const files = (...args: string[]): Promise<RunResult> => cli(['explain', '--card', card, '--lore', world, '--chat', chat, '--home', join(dir, 'no-home'), ...args]);

/** A --json run: exit 0, one canonical line, schema-valid. */
function docOf(r: RunResult): TraceDocument {
  expect(r.code).toBe(0);
  expect(r.stdout.endsWith('\n')).toBe(true);
  expect(r.stdout.slice(0, -1)).not.toContain('\n');
  const doc = JSON.parse(r.stdout) as TraceDocument;
  expect(validateTrace(doc)).toEqual([]);
  expect(r.stdout).toBe(`${canonicalTrace(doc)}\n`);
  return doc;
}

/** Every key anywhere in a JSON value. */
function keysOf(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) for (const x of v) keysOf(x, out);
  else if (v !== null && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      keysOf(x, out);
    }
  }
  return out;
}

/** Every file and directory under `root` with its bytes, size, mode and mtime: any write shows. */
function listing(root: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, n.name);
      const st = statSync(p);
      out.push(`${p.slice(root.length)} ${st.mode.toString(8)} ${st.mtimeMs} ${n.isDirectory() ? '/' : readFileSync(p).toString('base64')}`);
      if (n.isDirectory()) walk(p);
    }
  };
  walk(root);
  return out.sort();
}

function chmodTree(root: string, file: number, folder: number): void {
  const walk = (d: string): void => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, n.name);
      if (n.isDirectory()) {
        walk(p);
        chmodSync(p, folder);
      } else chmodSync(p, file);
    }
  };
  walk(root);
  chmodSync(root, folder);
}

let answers: string[] = [];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'rp-core-explain-acc-'));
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
  const all = JSON.parse((await run(['explain', sessionId, '--all', '--json', '--home', home, '--provider', provider])).stdout) as TraceDocument;
  answers = all.turns.map((t) => t.message_id!);
}, T);

afterAll(() => {
  if (dir) {
    // A failed read-only test must not leave a tree rm cannot clear.
    try {
      chmodTree(dir, 0o644, 0o755);
    } catch {
      // nothing to restore
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('acceptance 1: every --json document of the flag matrix validates', () => {
  const MATRIX: string[][] = [
    [],
    ['--all'],
    ['--entry', 'harbor:0'],
    ['--all', '--entry', 'harbor:2'],
    ['--with-text'],
    ['--all', '--with-text'],
    ['--all', '--entry', 'harbor:0', '--with-text'],
    ['--last', '2'],
    ['--last', '1', '--entry', 'harbor:1'],
    ['--all', '--no-titles'],
  ];
  test(
    'session mode (recorded)',
    async () => {
      const docs: TraceDocument[] = [];
      for (const flags of [...MATRIX, ['--turn', 'TURN'], ['--turn', 'TURN', '--entry', 'harbor:1', '--with-text']]) {
        const args = flags.map((f) => (f === 'TURN' ? answers[0]!.slice(0, 6) : f));
        const doc = docOf(await session(...args, '--json'));
        expect(doc.run.mode).toBe('recorded');
        expect(doc.run.includes_text).toBe(args.includes('--with-text'));
        docs.push(doc);
      }
      expect(docs[1]!.turns).toHaveLength(SAYS.length);
      // --entry implies --all (D-265): that entry's decision on every answer.
      expect(docs[2]!.turns.flatMap((t) => t.entries.map((d) => d.ref.entry))).toEqual(['0', '0', '0']);
      expect(docs[7]!.turns).toHaveLength(2);
      expect(docs[9]!.run.includes_titles).toBe(false);
    },
    T,
  );

  test(
    'file mode (replayed)',
    async () => {
      for (const flags of [...MATRIX, ['--turn', '4'], ['--turn', '2', '--entry', 'harbor:1', '--with-text'], ['--all', '--seed', '9', '--window', '20000']]) {
        const doc = docOf(await files(...flags, '--json'));
        expect(doc.run.mode).toBe('replayed');
        expect(doc.run.includes_text).toBe(flags.includes('--with-text'));
        expect(doc.turns.length).toBeGreaterThan(0);
      }
    },
    T,
  );
});

describe('acceptance 5: recorded drift on one answer', () => {
  test(
    '--turn <id> --json: trace.inputs_changed after the book was edited, none before',
    async () => {
      const first = answers[0]!;
      const before = docOf(await session('--turn', first, '--json'));
      expect((before.turns[0]!.diagnostics ?? []).map((d) => d.code)).not.toContain('trace.inputs_changed');

      const copy = join(dir, 'edited');
      cpSync(home, copy, { recursive: true });
      const lib = join(copy, 'library', 'lorebooks');
      const file = join(lib, readdirSync(lib).find((n) => n.endsWith('.json'))!);
      const book = JSON.parse(readFileSync(file, 'utf8')) as { entries: { id: string; keys: string[] }[] };
      book.entries.find((e) => e.id === '0')!.keys = ['nothing-matches-this'];
      writeFileSync(file, JSON.stringify(book));
      const after = docOf(await cli(['explain', sessionId, '--turn', first, '--json', '--home', copy, '--provider', provider]));
      const drift = (after.turns[0]!.diagnostics ?? []).filter((d) => d.code === 'trace.inputs_changed');
      expect(drift).toHaveLength(1);
      expect(drift[0]!.severity).toBe('warning');
      expect(drift[0]!.message).toContain('harbor:0');
      expect(after.turns[0]!.recomputed).toBe(true);
      expect(after.turns[0]!.entries.find((d) => d.ref.entry === '0')).toMatchObject({ result: 'stopped', reason: 'no_key_match' });
    },
    T,
  );
});

describe('acceptance 7: determinism through the CLI', () => {
  test(
    'recorded and replayed, JSON and human: the same bytes twice; another seed, other bytes',
    async () => {
      const twice = async (f: () => Promise<RunResult>): Promise<string> => {
        const a = await f();
        const b = await f();
        expect(a.code).toBe(0);
        expect(b.stdout).toBe(a.stdout);
        expect(b.stderr).toBe(a.stderr);
        return a.stdout;
      };
      await twice(() => session('--all', '--json'));
      await twice(() => session('--all', '--json', '--with-text'));
      await twice(() => session('--all'));
      const seeded = await twice(() => files('--all', '--json', '--seed', '12345678901234567890', '--with-text'));
      await twice(() => files('--all', '--entry', 'harbor:7', '--seed', '3'));
      const other = (await files('--all', '--json', '--seed', '12345678901234567891', '--with-text')).stdout;
      expect(other).not.toBe(seeded);
      expect((JSON.parse(seeded) as TraceDocument).run.seed).toBe('12345678901234567890');
    },
    T,
  );
});

describe('acceptance 8: file mode writes nothing', () => {
  test(
    'a populated home, read through its library ids, is unchanged; read-only, it gives the same output',
    async () => {
      const lib = join(dir, 'lib-home');
      cpSync(home, lib, { recursive: true });
      const bookId = readdirSync(join(lib, 'library', 'lorebooks'))[0]!.replace(/\.json$/, '');
      const cardId = readdirSync(join(lib, 'library', 'characters'))[0]!.replace(/\.json$/, '');
      const args = ['explain', '--card', cardId, '--lore', bookId, '--chat', chat, '--home', lib, '--all', '--json'];
      const before = listing(lib);
      const writable = await cli(args);
      const doc = docOf(writable);
      // The library book, by its id, read from this home.
      expect(doc.run.books.map((b) => b.binding)).toEqual([bookId]);
      expect(doc.turns[0]!.entries).toHaveLength(ENTRIES.length);
      expect(listing(lib)).toEqual(before);
      const human = await cli(args.filter((a) => a !== '--json'));
      expect(human.code).toBe(0);
      expect(listing(lib)).toEqual(before);

      chmodTree(lib, 0o444, 0o555);
      try {
        const ro = await cli(args);
        expect(ro.code).toBe(0);
        expect(ro.stdout).toBe(writable.stdout);
        expect(ro.stderr).toBe(writable.stderr);
        // A missing home under a read-only parent is not created either.
        const absent = await cli(['explain', '--card', card, '--lore', world, '--chat', chat, '--home', join(lib, 'nope'), '--json']);
        expect(absent.code).toBe(0);
      } finally {
        chmodTree(lib, 0o644, 0o755);
      }
      expect(listing(lib).map((l) => l.replace(/ [0-7]+ /, ' '))).toEqual(before.map((l) => l.replace(/ [0-7]+ /, ' ')));
    },
    T,
  );

  test(
    'session mode too (D-250): a read-only copy of the home explains the same',
    async () => {
      const ro = join(dir, 'ro-home');
      cpSync(home, ro, { recursive: true });
      const args = ['explain', sessionId, '--all', '--json', '--provider', provider];
      const before = listing(ro);
      const writable = await cli([...args, '--home', ro]);
      docOf(writable);
      expect(listing(ro)).toEqual(before);
      chmodTree(ro, 0o444, 0o555);
      try {
        const r = await cli([...args, '--home', ro]);
        expect(r.code).toBe(0);
        expect(r.stdout).toBe(writable.stdout);
      } finally {
        chmodTree(ro, 0o644, 0o755);
      }
      expect(listing(ro).map((l) => l.replace(/ [0-7]+ /, ' '))).toEqual(before.map((l) => l.replace(/ [0-7]+ /, ' ')));
    },
    T,
  );
});

describe('acceptance 9: privacy', () => {
  test(
    'every view of every mode, --entry on each kind of entry: no text without --with-text; with it, delivered texts only',
    async () => {
      const views = [[], ['--json']];
      const narrow = [[], ['--all'], ['--all', '--entry', 'harbor:2'], ['--all', '--entry', 'harbor:4'], ['--all', '--entry', 'harbor:0']];
      // The runs are independent processes: a few at a time.
      const jobs = [session, files].flatMap((mode) => views.flatMap((v) => narrow.map((n) => async () => [await mode(...n, ...v), await mode(...n, ...v, '--with-text')] as const)));
      const results: (readonly [RunResult, RunResult])[] = [];
      for (let i = 0; i < jobs.length; i += 4) results.push(...(await Promise.all(jobs.slice(i, i + 4).map((j) => j()))));
      for (const [plain, lit] of results) {
        expect(plain.code).toBe(0);
        expect(lit.code).toBe(0);
        for (const m of NEVER_SENT) expect(lit.stdout + lit.stderr).not.toContain(m);
        if (lit.stdout.startsWith('{')) {
          const doc = JSON.parse(lit.stdout) as TraceDocument;
          for (const t of doc.turns) {
            for (const d of t.entries) if (d.text !== undefined) expect(['delivered', 'fired_empty']).toContain(d.result);
          }
        }
      }
      // The hidden outlet's human line names it and says it was not sent, without its text.
      const hidden = await session('--all', '--entry', 'harbor:2');
      expect(hidden.stdout).toContain('your preset never places «hidden»');
      // --with-text does show the delivered texts (so the checks above are not vacuous): in the turn
      // view and the entry view; the book report never shows text.
      expect((await session('--turn', answers[0]!, '--with-text')).stdout).toContain('Beacon zqa burns bright.');
      expect((await session('--entry', 'harbor:1', '--with-text')).stdout).toContain('Mill zqb turns slowly.');
      expect((await session('--all', '--with-text')).stdout).not.toMatch(/zq[a-h]/);
    },
    T,
  );

  test('no run without --with-text printed a text key or a marker, on stdout or stderr', () => {
    const plain = seen.filter((s) => s.args[0] === 'explain' && !s.args.includes('--with-text'));
    expect(plain.length).toBeGreaterThan(30);
    for (const { r } of plain) {
      for (const m of MARKERS) {
        expect(r.stdout).not.toContain(m);
        expect(r.stderr).not.toContain(m);
      }
      if (r.code === 0 && r.stdout.startsWith('{')) expect(keysOf(JSON.parse(r.stdout)).has('text')).toBe(false);
    }
  });
});

describe('acceptance 10: the contract, next to preview', () => {
  const lastLine = (r: RunResult): string => r.stderr.trimEnd().split('\n').at(-1)!;

  test(
    'the same refusals and usage mistakes give the same exit codes and refusal lines',
    async () => {
      const both = async (...args: string[]): Promise<[RunResult, RunResult]> => [
        await cli(['preview', ...args, '--home', home, '--provider', provider]),
        await cli(['explain', ...args, '--home', home, '--provider', provider]),
      ];
      for (const args of [['s_nope'], ['s_nope', '--json'], [sessionId, '--turn', 'ffffffff'], [sessionId, '--turn', 'ffffffff', '--json']]) {
        const [p, x] = await both(...args);
        expect([args, x.code]).toEqual([args, 5]);
        expect(x.code).toBe(p.code);
        expect(lastLine(x)).toBe(lastLine(p));
        expect(JSON.parse(lastLine(x))).toMatchObject({ type: 'refusal' });
        if (args.includes('--json')) expect(JSON.parse(x.stdout)).toMatchObject({ ok: false, code: JSON.parse(lastLine(x)).code });
        else expect(x.stdout).toBe('');
      }
      // preview prints {"ok":false} for a refused --turn; explain prints it for every refusal.
      const [p, x] = await both(sessionId, '--turn', 'ffffffff', '--json');
      expect(x.stdout).toBe(p.stdout);

      for (const args of [[sessionId, '--turn'], [sessionId, '--bogus'], [sessionId, 'extra-positional']]) {
        const [pu, xu] = await both(...args);
        expect([args, pu.code, xu.code]).toEqual([args, 64, 64]);
        expect(xu.stdout).toBe('');
        expect(xu.stderr.split('\n')[0]).toBe(pu.stderr.split('\n')[0]);
        expect(xu.stderr).toContain('usage: rp-core explain <session>');
      }
    },
    T,
  );

  test(
    'success: the product on stdout, nothing on stderr, exit 0, as preview',
    async () => {
      for (const json of [[], ['--json']]) {
        const p = await cli(['preview', sessionId, '--home', home, '--provider', provider, ...json]);
        const x = await session(...json);
        expect([p.code, x.code]).toEqual([0, 0]);
        expect([p.stderr, x.stderr]).toEqual(['', '']);
        expect(x.stdout.length).toBeGreaterThan(0);
        if (json.length > 0) expect(() => JSON.parse(x.stdout)).not.toThrow();
      }
    },
    T,
  );

  test(
    '`help explain` is `explain --help`',
    async () => {
      const a = await cli(['help', 'explain']);
      const b = await cli(['explain', '--help']);
      expect(a.code).toBe(0);
      expect(a.stdout).toBe(b.stdout);
      expect(a.stdout).toContain('Usage: rp-core explain');
    },
    T,
  );
});
