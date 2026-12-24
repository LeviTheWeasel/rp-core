// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The state and transform stages wired together through the conformance case runner (MORS Preset 0.1 spec §9.4, §9.6,
// §10.1–§10.3; tests/FORMAT.md; lead's note D-274, D-276, D-277, D-279; rev2 items IN1, ST12): the prompt effect inside
// the assembly reads, per history message, the state for the history that ends at it (S2, replayed from the case's
// `state` or the defaults) or the snapshot (S1); the case's transform budget reaches the prompt effect; the stored
// effect runs after the captures' strip and the display effect reads the state after the reply's commit; a stopped
// reply is kept (stored, no commit); `expect.captures` is compared item by item; the `preset run` text view shows the
// state after the reply; and `rp-core preset test <case.json|dir>...` prints pass / fail per case with the first
// difference and its exit codes. Presets and cases are Lantern (CC0) and small ones written for this test.

import { describe, expect, test } from 'bun:test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Io } from '../../src/cli/io.ts';
import { cmdPresetRun, cmdPresetTest } from '../../src/cli/preset.ts';
import { compareCase, defaultCaseHooks, runCase, type CaseDocument } from '../../src/mors/preset/case.ts';
import { tmpHome } from '../helpers.ts';
import { ROOT, run } from '../cli/kit.ts';

const LANTERN_CASE = join(ROOT, 'test', 'fixtures', 'mors', 'tests', 'preset', 'cases', 'lantern.case.json');
const T = 20_000;

/** A preset with a counter `n`, a history block and the given transforms and captures. */
const preset = (extra: Record<string, unknown> = {}) => ({
  format: 'mors.preset',
  version: '0.1',
  id: 'test.integration',
  name: 'Integration',
  variables: [
    { name: 'n', scope: 'chat', type: 'number', default: 0 },
    { name: 'tag', scope: 'chat', type: 'text', default: 'none' },
  ],
  blocks: [
    { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
    { id: 'main', content: 'Narrate.' },
    { id: 'history', source: { from: 'history' } },
  ],
  ...extra,
});

/** Marks every assistant message in the prompt with the `n` its own state holds. */
const STAMP = { id: 'stamp', find: '^', replace: '[n={{ chat.n }}] ', inputs: ['assistant'], effects: ['prompt'], profile: 'portable' };

const commitN = (n: number) => ({ template: [{ op: 'set', var: 'chat.n', value: n }], picks: {}, captures: [] });

const caseDoc = (extra: Record<string, unknown> = {}): CaseDocument =>
  ({
    format: 'mors.preset.case',
    version: '0.1',
    id: 'integration',
    preset: { inline: preset({ transforms: [STAMP] }) },
    engine: { state_level: 'S2' },
    card: { name: 'Mara' },
    persona: { name: 'Ilya' },
    history: [
      { id: 'a0', role: 'assistant', content: 'one', commit: commitN(1) },
      { id: 'u1', role: 'user', content: 'go on' },
      { id: 'a2', role: 'assistant', content: 'two', commit: commitN(2) },
      { id: 'u3', role: 'user', content: 'and?' },
      { id: 'a4', role: 'assistant', content: 'three', commit: commitN(3) },
      { id: 'u5', role: 'user', content: 'more' },
    ],
    model: { prefill: true },
    gen: { type: 'normal' },
    seed: '7',
    ...extra,
  }) as unknown as CaseDocument;

const contents = (r: Awaited<ReturnType<typeof runCase>>): string[] => r.assembly!.messages.map((m) => m.content);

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

// ---------------------------------------------------------------------------------------------------- prompt effect

describe('the prompt effect in a case', () => {
  test('S2 with a replayed state: each history message reads the state that ends at it (§10.3)', async () => {
    const r = await runCase(caseDoc());
    expect(r.errors).toEqual([]);
    expect(contents(r)).toEqual(['Narrate.', '[n=1] one', 'go on', '[n=2] two', 'and?', '[n=3] three', 'more']);
  });

  test('regenerate: the target leaves the history, and the others keep their own states', async () => {
    const doc = caseDoc({ gen: { type: 'regenerate', target: 'a4' } });
    const r = await runCase(doc);
    expect(r.errors).toEqual([]);
    expect(contents(r)).toEqual(['Narrate.', '[n=1] one', 'go on', '[n=2] two', 'and?']);
  });

  test('a pinned state is the start the commits replay on (IN1); S1 reads the snapshot for every message; S0 reads the declared default', async () => {
    // IN1 (tests/FORMAT.md): `state` is the state before the first history message, so the commits still replay on
    // top of it and each message reads its own state.
    const pinned = await runCase(caseDoc({ state: { chat: { n: 9, tag: 'none' }, picks: {} } }));
    expect(contents(pinned)).toEqual(['Narrate.', '[n=1] one', 'go on', '[n=2] two', 'and?', '[n=3] three', 'more']);
    const start = await runCase(
      caseDoc({
        state: { chat: { n: 9, tag: 'none' }, picks: {} },
        history: [
          { id: 'a0', role: 'assistant', content: 'one' },
          { id: 'u1', role: 'user', content: 'go on' },
          { id: 'a2', role: 'assistant', content: 'two', commit: { template: [], picks: {}, captures: [{ op: 'add', var: 'chat.n', value: 1 }] } },
        ],
      }),
    );
    expect(contents(start)).toEqual(['Narrate.', '[n=9] one', 'go on', '[n=10] two']);
    expect(start.assembly!.extensions['rp-core'].snapshot.chat.n).toBe(10);
    const s1 = await runCase(caseDoc({ engine: { state_level: 'S1' } }));
    expect(contents(s1)).toEqual(['Narrate.', '[n=3] one', 'go on', '[n=3] two', 'and?', '[n=3] three', 'more']);
    const s0 = await runCase(caseDoc({ engine: { state_level: 'S0' } }));
    expect(contents(s0)).toEqual(['Narrate.', '[n=0] one', 'go on', '[n=0] two', 'and?', '[n=0] three', 'more']);
  });

  test('a caller-supplied prompt hook replaces the case wiring', async () => {
    const r = await runCase(caseDoc(), { hooks: { ...defaultCaseHooks(), applyPromptTransforms: (ts) => ts.map((t) => t.text.toUpperCase()) } });
    expect(contents(r)).toEqual(['Narrate.', 'ONE', 'GO ON', 'TWO', 'AND?', 'THREE', 'MORE']);
    // Its records are its own business: the case result carries none.
    expect(r.assembly!.extensions['rp-core']).not.toHaveProperty('transforms');
  });

  test('N-15-2: the prompt-effect transform records go into the result under extensions["rp-core"].transforms.prompt', async () => {
    // §15: the assembly stage records "the prompt-effect transform records (history ids, `lore:<id>` for lore entries)".
    const r = await runCase(caseDoc());
    expect((r.assembly!.extensions['rp-core'] as { transforms?: unknown }).transforms).toEqual({ prompt: [{ id: 'stamp', messages: ['a0', 'a2', 'a4'], replaced: 3 }] });
    // Without prompt transforms there are no records and no field.
    const none = await runCase(caseDoc({ preset: { inline: preset() } }));
    expect(none.assembly!.extensions['rp-core']).not.toHaveProperty('transforms');
  });

  test(
    "the case's transform_timeout_ms is the prompt effect's budget per step",
    async () => {
      const slow = { id: 'slow', find: '(a+)+$', replace: 'x', inputs: ['user'], effects: ['prompt'], profile: 'native' };
      const doc = caseDoc({
        preset: { inline: preset({ transforms: [slow] }) },
        engine: { transform_timeout_ms: 40 },
        history: [{ id: 'u0', role: 'user', content: `${'a'.repeat(40)}!` }],
      });
      const r = await runCase(doc);
      expect(r.errors).toEqual([]);
      const t = r.diagnostics.find((d) => d.code === 'transform.timeout');
      expect(t?.data).toMatchObject({ effect: 'prompt', budget_ms: 40 });
      expect(contents(r)[1]).toBe(`${'a'.repeat(40)}!`);
    },
    T,
  );
});

// ---------------------------------------------------------------------------------------------------- commit stage

describe('the commit stage in a case', () => {
  const CAPTURE = { id: 'num', pattern: '\\[N:([0-9]{1,3})\\]', ops: [{ op: 'set', var: 'chat.n', value: '$1', as: 'number' }], strip: true };
  // Would remove the capture tag if it still saw it; the strip runs first (§9.4 step 4, then step 5).
  const STORED = { id: 'no_tags', find: '\\[N:', replace: '(tag seen) ', inputs: ['assistant'], effects: ['stored'], profile: 'portable' };
  const DISPLAY = { id: 'show_n', find: '$', replace: ' <i>n={{ chat.n }}</i>', inputs: ['assistant'], effects: ['display'], profile: 'portable' };
  const doc = (expect: Record<string, unknown> = {}) =>
    caseDoc({
      preset: { inline: preset({ captures: [CAPTURE], transforms: [STORED, DISPLAY] }) },
      reply: { text: 'Four. [N:4]  \nDone.', status: 'completed' },
      expect,
    });

  test('stored runs on the stripped, tidied reply; display reads the state after the commit', async () => {
    const r = await runCase(doc());
    expect(r.errors).toEqual([]);
    expect(r.commit?.stored).toBe('Four.\nDone.');
    expect(r.commit?.display).toBe('Four.\nDone. <i>n=4</i>');
    expect(r.commit?.state_after).toEqual({ chat: { n: 4, tag: 'none' }, picks: {} });
    expect(r.commit?.transforms).toEqual({ stored: [{ id: 'no_tags', messages: ['#0'], replaced: 0 }], display: [{ id: 'show_n', messages: ['#0'], replaced: 1 }] });
  });

  test('expect.captures compares the listed fields of each capture, in order and count', async () => {
    const good = doc({ captures: [{ id: 'num', ran: true, matches: ['[N:4]'], ops: [{ op: 'set', var: 'chat.n', value: 4 }], no_match: false }] });
    const r = await runCase(good);
    expect(compareCase(good.expect!, r)).toEqual([]);
    // FORMAT: the record is `{id, ran, no_match, ...}`, so a capture that matched has `no_match: false` (the trace keeps
    // the member only when it is true); `true` or "absent" (null) on it is a difference (MORS hawser-capture-idle-01).
    for (const no_match of [true, null]) {
      const wrong = doc({ captures: [{ id: 'num', no_match }] });
      expect(compareCase(wrong.expect!, await runCase(wrong)).map((d) => d.path)).toEqual(['/captures/0/no_match']);
    }
    // FORMAT (MORS 08fc454): "A capture that did not run (its `when` false, or skipped as invalid) has `ran: false`;
    // one with no match, whether it ran or not, has `no_match: true`." After a matching failure the capture ran and
    // has no match, so its record has `no_match: true`.
    const failing = doc({ captures: [{ id: 'num', ran: true, matches: [], no_match: true }] });
    const failed = await runCase(failing, {
      hooks: { ...defaultCaseHooks(), match: async (job) => ({ text: job.text, steps: job.steps.map((s, index) => ({ index, kind: s.kind, status: 'error' as const, ms: 0, error: 'test failure' })), ms: 0, timedOut: false, kills: 0 }) },
    });
    expect(failed.commit?.commit).toMatchObject({ capture_error: { capture: 'num', reason: 'regex_error' } });
    expect(compareCase(failing.expect!, failed)).toEqual([]);
    const bad = doc({ captures: [{ id: 'num', matches: ['[N:5]'] }, { id: 'other' }] });
    const diffs = compareCase(bad.expect!, await runCase(bad));
    expect(diffs.map((d) => d.path)).toEqual(['/captures', '/captures/0/matches', '/captures/1/id']);
  });

  test('the run text view shows the state after the reply, or why the commit was discarded', async () => {
    const io = memIo();
    expect(await cmdPresetRun({ io, file: LANTERN_CASE, json: false })).toBe(0);
    expect(io.stdout()).toContain('state after:\n    {"chat":{"mood":"uneasy","rumours":["the harbourmaster owes money","the harbourmaster sold the lighthouse oil"],"visits":3},"picks":{"barkeep_name_for_user":"friend"}}\nstored:\n');
    const quiet = join(tmpHome('rp-core-preset-int-'), 'q.case.json');
    writeFileSync(quiet, JSON.stringify({ ...doc(), gen: { type: 'quiet' } }));
    const io2 = memIo();
    expect(await cmdPresetRun({ io: io2, file: quiet, json: false })).toBe(0);
    expect(io2.stdout()).toContain('commit: discarded (quiet)\n');
    expect(io2.stdout()).not.toContain('state after:');
    // ST12: a stopped reply is kept; the view says the commit was discarded and still shows its stored text.
    const stopped = join(tmpHome('rp-core-preset-int-'), 's.case.json');
    writeFileSync(stopped, JSON.stringify({ ...doc(), reply: { text: 'Cut [N:4]', status: 'stopped' } }));
    const io3 = memIo();
    expect(await cmdPresetRun({ io: io3, file: stopped, json: false })).toBe(0);
    expect(io3.stdout()).toContain('commit: discarded (stopped)\nstored:\n    Cut (tag seen) 4]\n');
  });

  test('ST12: a stopped reply is stored after the stored transforms, with no captures and no commit; display reads the unchanged state', async () => {
    const r = await runCase(caseDoc({ ...doc(), reply: { text: 'Four. [N:4]  \nDone.', status: 'stopped' } }));
    expect(r.errors).toEqual([]);
    expect(r.commit?.commit).toBeNull();
    expect(r.commit?.discarded).toBe('stopped');
    // No capture ran: the tag is neither applied nor stripped, so the stored transform sees it.
    expect(r.commit?.captures).toEqual([]);
    expect(r.commit?.stored).toBe('Four. (tag seen) 4]  \nDone.');
    expect(r.commit?.display).toBe('Four. (tag seen) 4]  \nDone. <i>n=3</i>');
    expect(r.commit?.state_after).toEqual({ chat: { n: 3, tag: 'none' }, picks: {} });
  });

  test('without a reply, a commit-stage expectation is a difference', async () => {
    const d = caseDoc({ expect: { captures: [] } });
    expect(compareCase(d.expect!, await runCase(d))).toEqual([{ path: '/captures', message: 'captures: the commit stage did not run.', expected: [] }]);
  });
});

// ---------------------------------------------------------------------------------------------------- preset test

describe('rp-core preset test', () => {
  const dir = (): string => tmpHome('rp-core-preset-test-');
  const write = (at: string, name: string, doc: unknown): string => {
    const p = join(at, name);
    writeFileSync(p, JSON.stringify(doc));
    return p;
  };
  const lantern = (): Record<string, unknown> => {
    const d = JSON.parse(readFileSync(LANTERN_CASE, 'utf8')) as Record<string, unknown>;
    d.preset = { path: join(ROOT, 'test', 'fixtures', 'mors', 'examples', 'preset', 'lantern.json') };
    return d;
  };

  test(
    'Lantern passes; a directory is searched recursively in path order; exit 0',
    async () => {
      const lanternCase = LANTERN_CASE;
      const r = await run(['preset', 'test', lanternCase]);
      expect(r.code).toBe(0);
      expect(r.stdout).toBe(`PASS ${lanternCase} lantern-normal-01\n`);
      expect(r.stderr).toBe('1 passed, 0 failed, 0 skipped\n');

      const d = dir();
      mkdirSync(join(d, 'b'));
      mkdirSync(join(d, '.hidden'));
      write(d, 'z.case.json', lantern());
      write(join(d, 'b'), 'a.case.json', lantern());
      write(join(d, '.hidden'), 'x.case.json', { broken: true });
      write(d, 'notes.json', { broken: true });
      const io = memIo();
      expect(await cmdPresetTest({ io, paths: [d], json: false })).toBe(0);
      expect(io.stdout()).toBe(`PASS ${join(d, 'b', 'a.case.json')} lantern-normal-01\nPASS ${join(d, 'z.case.json')} lantern-normal-01\n`);
    },
    T,
  );

  test(
    'a failing case prints its first difference and exit 1; skip, error and --json',
    async () => {
      const d = dir();
      const l = lantern();
      const exp = l.expect as Record<string, unknown>;
      exp.stored = 'something else';
      exp.display = 'also wrong';
      const failing = write(d, 'fail.case.json', l);
      const noExpect = lantern();
      delete noExpect.expect;
      noExpect.id = 'no-expect';
      const skipped = write(d, 'skip.case.json', noExpect);
      const invalid = write(d, 'invalid.case.json', { ...lantern(), seed: 3 });

      const lanternCase = LANTERN_CASE;
      const r = await run(['preset', 'test', failing, skipped, invalid, lanternCase]);
      expect(r.code).toBe(1);
      const lines = r.stdout.split('\n');
      expect(lines[0]).toBe(`FAIL ${failing} lantern-normal-01: /stored: stored differs.`);
      expect(lines[1]).toBe('    expected "something else"');
      expect(lines[2]).toStartWith('    actual   "Mara leans closer. \\"They say');
      expect(lines[3]).toBe('    (1 more difference)');
      expect(lines[4]).toBe(`SKIP ${skipped} no-expect: no expect`);
      expect(lines[5]).toBe(`FAIL ${invalid} lantern-normal-01: /seed: seed must be a string: a decimal or 0x hex 64-bit unsigned integer.`);
      expect(lines[6]).toBe(`PASS ${lanternCase} lantern-normal-01`);
      expect(r.stderr).toBe('1 passed, 2 failed, 1 skipped\n');

      const j = await run(['preset', 'test', failing, skipped, '--json']);
      expect(j.code).toBe(1);
      const arr = JSON.parse(j.stdout) as Array<Record<string, unknown>>;
      expect(arr.map((x) => [x.case, x.status])).toEqual([
        ['lantern-normal-01', 'fail'],
        ['no-expect', 'skip'],
      ]);
      expect((arr[0]!.differences as Array<{ path: string }>).map((x) => x.path)).toEqual(['/stored', '/display']);
    },
    T,
  );

  test(
    'exit 5 for a missing path, an empty directory or nothing to compare; 64 for usage',
    async () => {
      const r1 = await run(['preset', 'test', join(ROOT, 'no-such.case.json')]);
      expect(r1.code).toBe(5);
      expect(r1.stderr).toContain('cannot read');
      const empty = dir();
      const r2 = await run(['preset', 'test', empty]);
      expect(r2.code).toBe(5);
      expect(r2.stderr).toContain('holds no .case.json file');
      const d = dir();
      const noExpect = lantern();
      delete noExpect.expect;
      const r3 = await run(['preset', 'test', write(d, 'n.case.json', noExpect)]);
      expect(r3.code).toBe(5);
      expect(r3.stdout).toContain('SKIP ');
      expect(r3.stderr).toContain('no case has expect');
      const r4 = await run(['preset', 'test']);
      expect(r4.code).toBe(64);
      expect(r4.stderr).toContain('rp-core preset test <case.json|dir>... [--json]');
    },
    T,
  );
});
