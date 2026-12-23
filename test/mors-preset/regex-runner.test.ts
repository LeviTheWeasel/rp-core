// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The regex runner (spec §9.4 captures, §10.2–10.4 transforms and the time budget; lead's note D-275, D-276).
// Replacement semantics against the native String.prototype.replace over a grid of patterns, flags, texts and
// templates (where MORS and ECMAScript agree), then the MORS-specific tokens ($0, trim, literal parts, $` and $'),
// capture templates, matches with indices and groups (named, lookbehind, zero-length with and without `u`), and the
// child process: the same results through IPC, timeouts and recovery, a step that is only late, concurrent jobs, a
// child that dies, and a parent process that exits without closing the runner. Step statuses are split (TR6, §10.3,
// §10.4, §14): for a transform, `timed_out` and `too_large` (the output cap) are skipped with `transform.timeout`;
// `error` carries a `failure` (compile, exception, exited, unavailable) and is skipped with `transform.error`. For a
// capture (§9.4 rev3, W2-18) a `timed_out` or `error` step is `capture.error` only (reason `timeout` /
// `regex_error`), never `transform.timeout`.
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_STEP_BUDGET_MS,
  executeStep,
  expandTemplate,
  MAX_STEP_OUTPUT,
  OutputTooLarge,
  RegexRunner,
  regexRunner,
  runJobSafely,
  type RegexJob,
  type RegexStep,
  type ReplacePart,
} from '../../src/mors/preset/regex/runner.ts';

const RUNNER_TS = join(import.meta.dir, '..', '..', 'src', 'mors', 'preset', 'regex', 'runner.ts');

const runners: RegexRunner[] = [];
afterAll(() => {
  for (const r of runners) r.close();
});
function newRunner(stepBudgetMs?: number): RegexRunner {
  const r = new RegexRunner(stepBudgetMs === undefined ? {} : { stepBudgetMs });
  runners.push(r);
  return r;
}

const tpl = (s: string): ReplacePart[] => [{ t: 'tpl', s }];
const rep = (pattern: string, flags: string, parts: ReplacePart[], extra: Partial<RegexStep> = {}): RegexStep => ({ kind: 'replace', pattern, flags, parts, ...extra }) as RegexStep;

// ---------------------------------------------------------------------------------------------------------------
// The grid

const PATTERNS = [
  'a',
  'o',
  '(o)',
  '(?<v>[aeiou])',
  '(\\w)(\\w)?',
  'x*',
  '',
  '(?<=a)n',
  '(?<!a)n',
  '(?=n)',
  '\\b',
  '^',
  '$',
  '(a)|(b)',
  '(\\d+)-(\\d+)',
  '(.)(.)(.)(.)(.)(.)(.)(.)(.)(.)(.)',
  '(.)(.)(.)',
  '(?<first>\\w)(?<rest>\\w*)',
  '.',
  '^\\w+$',
  '(?<y>\\d{4})-(?<m>\\d\\d)',
];
const FLAGS = ['g', '', 'gi', 'gu', 'gm', 'gs', 'u', 'gim'];
const TEXTS = ['', 'abc', 'banana', 'a😀b', 'line1\nline2', '2024-12-22 and 1-2', 'Hello World', 'abcdefghijklmnop', 'n'];
const TEMPLATES = ['', 'X', '$&', '$1', '$2', '$3', '$10', '$11', '$12', '$99', '$$', '$', '$<v>', '$<nope>', '$<v', '[$1|$2]', '$$1', '$1$1', '$3x', '$ ', 'a$', '$<first>.$<rest>', '$<y>/$<m>', '$<', '$$$'];

describe('replace: native agreement over a grid', () => {
  test('executeStep equals String.prototype.replace where the tokens agree', () => {
    let compared = 0;
    for (const p of PATTERNS) {
      for (const f of FLAGS) {
        let re: RegExp;
        try {
          re = new RegExp(p, f);
        } catch {
          continue;
        }
        for (const text of TEXTS) {
          for (const t of TEMPLATES) {
            const native = text.replace(re, t);
            const ours = executeStep(rep(p, f, tpl(t)), text).text;
            if (ours !== native) throw new Error(`/${p}/${f} on ${JSON.stringify(text)} with ${JSON.stringify(t)}: ${JSON.stringify(ours)} vs ${JSON.stringify(native)}`);
            compared++;
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(30_000);
  });

  test('replaced counts equal the native callback count', () => {
    for (const [p, f, text] of [
      ['', 'g', 'a😀b'],
      ['', 'gu', 'a😀b'],
      ['x*', 'g', 'axxb'],
      ['a', '', 'aaa'],
      ['(?=n)', 'g', 'banana'],
    ] as const) {
      let n = 0;
      text.replace(new RegExp(p, f), () => String(n++));
      expect(executeStep(rep(p, f, tpl('')), text).replaced).toBe(n);
    }
  });
});

describe('replace: MORS tokens (§10.3)', () => {
  const cases: Array<[string, string, string, ReplacePart[] | string, string, string[]?]> = [
    // pattern, flags, text, template, expected, trim
    ['(\\w+)', 'g', 'ab cd', '<$0>', '<ab> <cd>'],
    ['(\\w+)', 'g', 'ab cd', '<$00>', '<ab> <cd>'],
    ['(.)(.)(.)', '', 'abc', '$05', 'abc5'],
    ['(.)', '', 'abc', '$01', 'abc'],
    ['(.)', '', 'abc', '$10', 'a0bc'],
    ['b', '', 'abc', '[$`]', 'a[$`]c'],
    ['b', '', 'abc', "[$']", "a[$']c"],
    ['b', '', 'abc', '$0$&', 'abbc'],
    ['(?<n>b)', '', 'abc', '$<n>$<m>', 'abc'],
    ['b', '', 'abc', '$<n>', 'a$<n>c'],
    // Literal parts are never interpreted.
    ['b', '', 'abc', [{ t: 'lit', s: '$1$&$$' }], 'a$1$&$$c'],
    ['(b)', '', 'abc', [{ t: 'tpl', s: '$' }, { t: 'lit', s: '1' }], 'a$1c'],
    ['(b)', '', 'abc', [{ t: 'tpl', s: '[' }, { t: 'match' }, { t: 'tpl', s: '|$1]' }], 'a[b|b]c'],
    // trim applies to the whole-match tokens, not to groups.
    ['<(\\w+)>', 'g', 'x<em>y', [{ t: 'tpl', s: '$0|$&|$1|' }, { t: 'match' }], 'xem|em|em|emy', ['<', '>']],
    ['"[^"]*"', 'g', 'say "hi" ok', '«$&»', 'say «hi» ok', ['"']],
    ['abab', '', 'xababx', '$0', 'xbbx', ['a']],
    ['abc', '', 'abc', '$0', 'abc', ['']],
  ];
  for (const [p, f, text, t, want, trim] of cases) {
    test(`/${p}/${f} ${JSON.stringify(t)} → ${JSON.stringify(want)}`, () => {
      const parts = typeof t === 'string' ? tpl(t) : t;
      const step = rep(p, f, parts, trim ? { trim } : {});
      expect(executeStep(step, text).text).toBe(want);
    });
  }
});

describe('capture templates (§9.4)', () => {
  const view = { match: 'm', captures: ['a', undefined, 'c'], groups: { k: 'K', u: undefined } };
  const table: Array<[string, string]> = [
    ['$0', 'm'],
    ['$1$2$3', 'ac'],
    ['$4', '$4'],
    ['$10', 'a0'],
    ['$&', '$&'],
    ['$$', '$'],
    ['$<k>', 'K'],
    ['$<u>', ''],
    ['$<zz>', ''],
    ['$<k', '$<k'],
    ['{{match}}', '{{match}}'],
    ['$`', '$`'],
    ['plain', 'plain'],
  ];
  for (const [t, want] of table) {
    test(`${t} → ${want}`, () => expect(expandTemplate(t, view, 'capture')).toBe(want));
  }
  test('$<name> with no named groups is "" for captures, literal for transforms', () => {
    const v = { match: 'm', captures: [], groups: undefined };
    expect(expandTemplate('$<x>', v, 'capture')).toBe('');
    expect(expandTemplate('$<x>', v, 'transform')).toBe('$<x>');
  });
});

describe('match steps', () => {
  test('indices, groups, named groups, unmatched groups', () => {
    const r = executeStep({ kind: 'match', pattern: '\\[(?<key>\\w+)(?:=(\\d+))?\\]', flags: '' }, 'x [hp=3] y [mood] z');
    expect(r.matches).toEqual([
      { index: 2, end: 8, match: '[hp=3]', captures: ['hp', '3'], groups: { key: 'hp' } },
      { index: 11, end: 17, match: '[mood]', captures: ['mood', null], groups: { key: 'mood' } },
    ]);
  });

  test('matching is always global; no named groups → groups null', () => {
    const r = executeStep({ kind: 'match', pattern: 'a(b)?', flags: 'i' }, 'A ab a');
    expect(r.matches?.map((m) => [m.index, m.match, m.captures, m.groups])).toEqual([
      [0, 'A', [null], null],
      [2, 'ab', ['b'], null],
      [5, 'a', [null], null],
    ]);
  });

  test('lookbehind of variable length', () => {
    const r = executeStep({ kind: 'match', pattern: '(?<=\\$\\d*)\\d', flags: '' }, '$123 456');
    expect(r.matches?.map((m) => m.index)).toEqual([1, 2, 3]);
  });

  test('zero-length matches advance by code unit without u, by code point with u', () => {
    const plain = executeStep({ kind: 'match', pattern: '', flags: '' }, 'a😀b');
    const uni = executeStep({ kind: 'match', pattern: '', flags: 'u' }, 'a😀b');
    expect(plain.matches?.map((m) => m.index)).toEqual([0, 1, 2, 3, 4]);
    expect(uni.matches?.map((m) => m.index)).toEqual([0, 1, 3, 4]);
    expect(executeStep(rep('', 'g', tpl('|')), 'a😀b').text).toBe('|a|\uD83D|\uDE00|b|');
    expect(executeStep(rep('', 'gu', tpl('|')), 'a😀b').text).toBe('|a|😀|b|');
    expect(executeStep({ kind: 'match', pattern: 'x*', flags: '' }, 'axxb').matches?.map((m) => [m.index, m.match])).toEqual([
      [0, ''],
      [1, 'xx'],
      [3, ''],
      [4, ''],
    ]);
  });

  test('flags outside the step set are errors', () => {
    expect(() => executeStep({ kind: 'match', pattern: 'a', flags: 'y' }, 'a')).toThrow();
    expect(() => executeStep(rep('a', 'gd', tpl('')), 'a')).toThrow();
    expect(() => executeStep(rep('a', 'v', tpl('')), 'a')).toThrow();
    expect(executeStep({ kind: 'match', pattern: 'a', flags: 'g' }, 'aa').matches).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Through the child process

describe('child process', () => {
  test('a job gives the same results as in-process execution, timings logged', async () => {
    const r = newRunner();
    const cold0 = performance.now();
    const first = await r.run({ text: 'hello', steps: [rep('l', 'g', tpl('L'))] });
    const cold = performance.now() - cold0;
    expect(first.text).toBe('heLLo');
    const warm: number[] = [];
    for (let k = 0; k < 100; k++) {
      const t0 = performance.now();
      await r.run({ text: 'hello', steps: [rep('l', 'g', tpl('L'))] });
      warm.push(performance.now() - t0);
    }
    warm.sort((a, b) => a - b);
    console.log(`regex child: cold start + first job ${cold.toFixed(2)} ms, warm round trip median ${warm[50]!.toFixed(3)} ms, p90 ${warm[90]!.toFixed(3)} ms`);
    expect(warm[50]!).toBeLessThan(20);

    // A pipeline: each replace step reads the previous output; match steps read the current text.
    const steps: RegexStep[] = [rep('(\\w+)', 'g', tpl('<$1>')), { kind: 'match', pattern: '<(?<w>\\w+)>', flags: '' }, rep('<', 'g', tpl('[')), rep('nope(', 'g', tpl('')), rep('>', '', tpl(']'))];
    const res = await r.run({ text: 'ab cd', steps });
    let text = 'ab cd';
    const expected = steps.map((s) => {
      try {
        const o = executeStep(s, text);
        if (o.text !== undefined) text = o.text;
        return { status: 'ok' as const, ...o };
      } catch (e) {
        return { status: 'error' as const, error: (e as Error).message, failure: 'compile' as const };
      }
    });
    expect(res.text).toBe(text);
    expect(res.text).toBe('[ab] [cd>');
    expect(res.steps.map((s) => ({ status: s.status, text: s.text, replaced: s.replaced, matches: s.matches, error: s.error, failure: s.failure }))).toEqual(
      expected.map((e) => ({ status: e.status, text: 'text' in e ? e.text : undefined, replaced: 'replaced' in e ? e.replaced : undefined, matches: 'matches' in e ? e.matches : undefined, error: 'error' in e ? e.error : undefined, failure: 'failure' in e ? e.failure : undefined })),
    );
    expect(res.steps[3]).toMatchObject({ status: 'error', index: 3, failure: 'compile' });
    expect(res.timedOut).toBe(false);
  });

  test('ids, indices, default budget, empty job', async () => {
    const r = newRunner();
    expect(r.stepBudgetMs).toBe(DEFAULT_STEP_BUDGET_MS);
    expect(DEFAULT_STEP_BUDGET_MS).toBe(100);
    const res = await r.run({ text: 'x', steps: [rep('x', 'g', tpl('y'), { id: 'one' }), { kind: 'match', id: 'two', pattern: 'y', flags: '' }] });
    expect(res.steps.map((s) => [s.index, s.id, s.kind])).toEqual([
      [0, 'one', 'replace'],
      [1, 'two', 'match'],
    ]);
    expect(await r.run({ text: 'same', steps: [] })).toMatchObject({ text: 'same', steps: [], timedOut: false });
  });

  test('(a+)+$ on 30 characters under a 50 ms budget is timed_out within ~70 ms, then the runner recovers', async () => {
    const r = newRunner(50);
    await r.run({ text: 'warm', steps: [rep('w', 'g', tpl('W'))] });
    const t0 = performance.now();
    const res = await r.run({ text: 'a'.repeat(30) + 'b', steps: [{ kind: 'match', pattern: '(a+)+$', flags: '' }] });
    const took = performance.now() - t0;
    expect(res.steps).toEqual([expect.objectContaining({ index: 0, status: 'timed_out' })]);
    expect(res.steps[0]!.matches).toBeUndefined();
    expect(res.timedOut).toBe(true);
    expect(res.kills).toBe(1);
    const k0 = performance.now();
    const after = await r.run({ text: 'abc', steps: [rep('b', 'g', tpl('B'))] });
    const respawn = performance.now() - k0;
    console.log(`regex child: catastrophic job returned in ${took.toFixed(2)} ms (budget 50), respawn + next job ${respawn.toFixed(2)} ms`);
    expect(took).toBeLessThan(150); // ~51–55 ms when the machine is idle; generous for loaded CI
    expect(after.text).toBe('aBc');
    expect(r.stats().spawns).toBe(2);
  });

  test('the step that hangs is skipped, the steps around it run', async () => {
    const r = newRunner(40);
    const res = await r.run({
      text: 'a'.repeat(30) + 'b',
      steps: [rep('b', 'g', tpl('B'), { id: 'one' }), rep('(a+)+$', 'g', tpl('X'), { id: 'bad' }), rep('B', 'g', tpl('!'), { id: 'three' }), rep('(a+)+c', 'g', tpl('Y'), { id: 'bad2' }), rep('^a', '', tpl('A'), { id: 'five' })],
    });
    expect(res.steps.map((s) => [s.id, s.status])).toEqual([
      ['one', 'ok'],
      ['bad', 'timed_out'],
      ['three', 'ok'],
      ['bad2', 'timed_out'],
      ['five', 'ok'],
    ]);
    expect(res.text).toBe('A' + 'a'.repeat(29) + '!');
    expect(res.steps.find((s) => s.id === 'three')?.rerun).toBe(true);
    for (const s of res.steps) if (s.status === 'ok') expect(s.ms).toBeLessThanOrEqual(40);
  });

  test('a step that finishes but over its budget is timed_out and its output discarded', async () => {
    // Calibrate: find an input where (a+)+$ takes 20–80 ms in this process.
    let n = 16;
    let took = 0;
    const re = /(a+)+$/;
    while (n < 28) {
      const t0 = performance.now();
      re.test('a'.repeat(n) + 'b');
      took = performance.now() - t0;
      if (took >= 20) break;
      n++;
    }
    const budget = Math.max(2, Math.floor(took / 3));
    const r = newRunner(budget);
    // Six steps: the job deadline (6 × budget ≈ 2 × took) leaves room for the slow step to finish in the child.
    const steps: RegexStep[] = [rep('(a+)+$', 'g', tpl('X'), { id: 'slow' }), ...Array.from({ length: 5 }, (_, i) => rep('b', 'g', tpl('b'), { id: `q${i}` }))];
    const res = await r.run({ text: 'a'.repeat(n) + 'b', steps });
    expect(res.steps[0]).toMatchObject({ id: 'slow', status: 'timed_out' });
    expect(res.steps[0]!.text).toBeUndefined();
    expect(res.text).toBe('a'.repeat(n) + 'b');
    expect(res.steps.slice(1).every((s) => s.status === 'ok')).toBe(true);
  });

  test('concurrent jobs run in call order with correct results, a timeout among them included', async () => {
    const r = newRunner(30);
    const jobs: RegexJob[] = [];
    for (let k = 0; k < 60; k++) {
      if (k === 20) jobs.push({ text: 'a'.repeat(30) + 'b', steps: [rep('(a+)+$', 'g', tpl('X'))] });
      else jobs.push({ text: `n${k} ${'x'.repeat(k)}`, steps: [rep('(\\d+)', 'g', tpl('<$1>')), rep('x+', 'g', [{ t: 'match' }, { t: 'lit', s: '$1' }])] });
    }
    const results = await Promise.all(jobs.map((j) => r.run(j)));
    results.forEach((res, k) => {
      if (k === 20) expect(res.steps[0]!.status).toBe('timed_out');
      else expect(res.text).toBe(`n<${k}> ${'x'.repeat(k)}${k > 0 ? '$1' : ''}`);
    });
  });

  test('grid sample through IPC equals in-process', async () => {
    const r = newRunner();
    const pending: Array<Promise<void>> = [];
    for (const p of PATTERNS) {
      for (const f of ['g', 'gu', '']) {
        for (const text of TEXTS.slice(0, 6)) {
          const steps: RegexStep[] = [rep(p, f, tpl('[$&|$1|$<v>]')), { kind: 'match', pattern: p, flags: f.replace('g', '') }];
          pending.push(
            r.run({ text, steps }).then((res) => {
              let ok = true;
              try {
                const a = executeStep(steps[0]!, text);
                const b = executeStep(steps[1]!, a.text!);
                ok = res.text === a.text && JSON.stringify(res.steps[1]!.matches) === JSON.stringify(b.matches);
              } catch {
                ok = res.steps.every((s) => s.status === 'error');
              }
              expect(ok).toBe(true);
            }),
          );
        }
      }
    }
    await Promise.all(pending);
    expect(pending.length).toBeGreaterThan(300);
  });

  test('a child that dies mid-job: the step is re-run and the job completes', async () => {
    const r = newRunner(5000);
    await r.run({ text: 'warm', steps: [rep('w', '', tpl('W'))] });
    const pid = r.pid!;
    expect(pid).toBeGreaterThan(0);
    // ~200–600 ms of backtracking, finite: kill the child while it runs.
    const job = r.run({ text: 'a'.repeat(25) + 'b', steps: [rep('b', 'g', tpl('B')), rep('(a+)+$', 'g', tpl('X'), { id: 'slow' }), rep('B', 'g', tpl('!'))] });
    await Bun.sleep(30);
    process.kill(pid, 'SIGKILL');
    const res = await job;
    expect(res.kills).toBe(1);
    expect(res.steps.map((s) => s.status)).toEqual(['ok', 'ok', 'ok']);
    expect(res.steps[1]!.rerun).toBe(true);
    expect(res.text).toBe('a'.repeat(25) + '!');
    expect(r.pid).not.toBe(pid);
  });

  test('a child killed while idle is replaced on the next job', async () => {
    const r = newRunner();
    await r.run({ text: 'a', steps: [rep('a', '', tpl('b'))] });
    const pid = r.pid!;
    process.kill(pid, 'SIGKILL');
    await Bun.sleep(30);
    const res = await r.run({ text: 'a', steps: [rep('a', '', tpl('c'))] });
    expect(res.text).toBe('c');
    expect(r.stats().spawns).toBe(2);
  });

  test('close refuses later jobs; regexRunner() is one shared instance', async () => {
    const r = newRunner();
    await r.run({ text: 'a', steps: [] });
    r.close();
    expect(r.pid).toBeUndefined();
    await expect(r.run({ text: 'a', steps: [] })).rejects.toThrow('closed');
    expect(regexRunner()).toBe(regexRunner());
  });
});

describe('step statuses (TR6)', () => {
  test('the output cap is its own status, too_large, not error', async () => {
    const r = newRunner();
    const grow = rep('(?:)', 'g', [{ t: 'lit', s: 'abcdefghij' }], { id: 'grow' });
    expect(() => executeStep(grow, 'x'.repeat(200_000))).toThrow(OutputTooLarge);
    const res = await r.run({ text: 'x'.repeat(200_000), steps: [grow, rep('x', '', tpl('y'), { id: 'next' })] });
    expect(res.steps.map((s) => [s.id, s.status])).toEqual([
      ['grow', 'too_large'],
      ['next', 'ok'],
    ]);
    expect(res.steps[0]!.failure).toBeUndefined();
    expect(res.text.length).toBe(200_000);
    expect(res.timedOut).toBe(false);
    expect(MAX_STEP_OUTPUT).toBe(1 << 20);
  });

  test('a pattern that does not compile in the child is error with failure compile', async () => {
    const r = newRunner();
    const res = await r.run({ text: 'ab', steps: [rep('a(', 'g', tpl('')), rep('a', 'y', tpl('')), rep('b', 'g', tpl('B'))] });
    expect(res.steps.map((s) => [s.status, s.failure ?? null])).toEqual([
      ['error', 'compile'],
      ['error', 'compile'],
      ['ok', null],
    ]);
    expect(res.text).toBe('aB');
  });

  test('a runner that cannot run gives error with failure unavailable for every step', async () => {
    const job: RegexJob = { text: 't', steps: [rep('t', 'g', tpl('T'), { id: 'a' }), { kind: 'match', id: 'b', pattern: 't', flags: '' }] };
    const res = await runJobSafely(() => Promise.reject(new Error('no child')), job);
    expect(res.steps.map((s) => [s.id, s.status, s.failure, s.error])).toEqual([
      ['a', 'error', 'unavailable', 'no child'],
      ['b', 'error', 'unavailable', 'no child'],
    ]);
    expect(res.text).toBe('t');
  });
});

describe('process lifetime', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mors-regex-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  test('a process that used the runner exits on its own, and its child goes with it', async () => {
    const script = join(dir, 'uses-runner.ts');
    writeFileSync(script, `import { regexRunner } from ${JSON.stringify(RUNNER_TS)};\nconst r = regexRunner();\nconst res = await r.run({ text: 'abc', steps: [{ kind: 'replace', pattern: 'b', flags: 'g', parts: [{ t: 'lit', s: 'B' }] }] });\nconsole.log(JSON.stringify({ text: res.text, pid: r.pid }));\n`);
    const t0 = performance.now();
    const p = Bun.spawn([process.execPath, script], { stdout: 'pipe', stderr: 'pipe' });
    const code = await p.exited;
    const took = performance.now() - t0;
    const out = JSON.parse(await new Response(p.stdout).text()) as { text: string; pid: number };
    expect(code).toBe(0);
    expect(out.text).toBe('aBc');
    expect(took).toBeLessThan(5000);
    await Bun.sleep(100);
    expect(alive(out.pid)).toBe(false);
  });

  test('process.exit() while a job runs kills the busy child at once', async () => {
    const script = join(dir, 'exits-mid-job.ts');
    writeFileSync(script, `import { RegexRunner } from ${JSON.stringify(RUNNER_TS)};\nconst r = new RegexRunner({ stepBudgetMs: 60000 });\nawait r.run({ text: 'x', steps: [{ kind: 'match', pattern: 'x', flags: '' }] });\nconsole.log(r.pid);\nsetTimeout(() => process.exit(0), 50);\nawait r.run({ text: '<'.repeat(8000), steps: [{ kind: 'match', pattern: '[^>]*[^>]*!', flags: '' }] });\n`);
    const p = Bun.spawn([process.execPath, script], { stdout: 'pipe', stderr: 'pipe' });
    const code = await p.exited;
    const childPid = Number((await new Response(p.stdout).text()).trim());
    expect(code).toBe(0);
    expect(childPid).toBeGreaterThan(0);
    let gone = false;
    for (let k = 0; k < 20 && !gone; k++) {
      await Bun.sleep(25);
      gone = !alive(childPid);
    }
    if (!gone) process.kill(childPid, 'SIGKILL');
    expect(gone).toBe(true);
  });

  test('a parent killed while its child hangs in a regex takes the child down too', async () => {
    const script = join(dir, 'killed-parent.ts');
    writeFileSync(script, `import { RegexRunner } from ${JSON.stringify(RUNNER_TS)};\nconst r = new RegexRunner({ stepBudgetMs: 60000 });\nawait r.run({ text: 'x', steps: [{ kind: 'match', pattern: 'x', flags: '' }] });\nconsole.log(r.pid);\nawait r.run({ text: 'a'.repeat(40) + 'b', steps: [{ kind: 'match', pattern: '(a|a)*$', flags: '' }] });\n`);
    const p = Bun.spawn([process.execPath, script], { stdout: 'pipe', stderr: 'pipe' });
    const reader = p.stdout.getReader();
    const { value } = await reader.read();
    const childPid = Number(new TextDecoder().decode(value).trim());
    expect(childPid).toBeGreaterThan(0);
    await Bun.sleep(50);
    expect(alive(childPid)).toBe(true);
    const k0 = performance.now();
    p.kill(9);
    await p.exited;
    // The child is busy in the regex; it notices the closed channel when it returns to its event loop (the
    // runaway regex ends at the engine's own backtracking limit). Wait up to 4 s.
    let gone = false;
    for (let k = 0; k < 80 && !gone; k++) {
      await Bun.sleep(50);
      gone = !alive(childPid);
    }
    if (!gone) process.kill(childPid, 'SIGKILL');
    console.log(`regex child after its parent was killed mid-regex: ${gone ? `exited after ≈${(performance.now() - k0).toFixed(0)} ms` : 'still running after 4 s'}`);
    expect(gone).toBe(true);
  });
});
