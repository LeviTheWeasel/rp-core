// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Regression tests for the review of branch mors-preset-v0 (MORS Preset 0.1 spec §6.3, §7.2, §7.5, §7.7–§7.8, §9.4,
// §9.6, §10.3–§10.4, §11.4; lead's note D-272 – D-279): the display floor against markup a browser re-parses (svg/math
// raw text, noembed, animation values) and case-folding offsets; S0 chat writes and picks inside one block; lore
// fallback order independent of the host's key order; clock instants without an offset; `\u{…}` with leading zeros
// (MORS Preset 0.1 §7.2, rev 7d8c3aa, N-7.2-1: at most six hex digits); maps built by `#set` under the size limit; the
// deterministic work limit; bounded trace values; the case runner's prefill default; the regex runner's per-step
// deadline, output cap, watchdog against orphaned children and a checkout path with a space; linear capture tidying and
// tag compilation; CLI text-view escaping.
// Every preset here is written for this test.

import { describe, expect, test } from 'bun:test';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Io } from '../../src/cli/io.ts';
import { cmdPresetRun, terminalSafe } from '../../src/cli/preset.ts';
import { assemble, type AssemblyInput, type AssemblyResult } from '../../src/mors/preset/assemble.ts';
import { runCase, validateCase, type CaseDocument } from '../../src/mors/preset/case.ts';
import { checkPreset, loadPreset, type LoadedPreset } from '../../src/mors/preset/index.ts';
import { compileTemplate, createRun, evalTemplate, MemoryStore } from '../../src/mors/preset/logic/index.ts';
import { executeStep, MAX_STEP_OUTPUT, RegexRunner } from '../../src/mors/preset/regex/runner.ts';
import { sanitizeDisplay } from '../../src/mors/preset/sanitize.ts';
import { stripAndTidy } from '../../src/mors/preset/state.ts';
import { tmpHome } from '../helpers.ts';
import { ROOT } from '../cli/kit.ts';

type Doc = Record<string, unknown>;

function clean(blocks: unknown[], extra: Doc = {}): LoadedPreset {
  const r = loadPreset({ format: 'mors.preset', version: '0.1', id: 'test.review', name: 'Review', blocks, ...extra });
  if (r.status !== 'loaded') throw new Error(`${r.status}: ${JSON.stringify(r.diagnostics)}`);
  if (r.loaded.hasErrors) throw new Error(JSON.stringify(r.loaded.diagnostics.filter((d) => d.level === 'error')));
  return r.loaded;
}

function run(loaded: LoadedPreset, input: Partial<AssemblyInput> = {}): Promise<AssemblyResult> {
  return assemble({ loaded, card: { name: 'Mara' }, persona: { name: 'Ilya' }, history: [], model: { prefill: true }, gen: { type: 'normal' }, seed: '7', ...input });
}

const lines = (r: AssemblyResult): string[] => r.messages.map((m) => `${m.role}:${m.content}`);

function evalT(src: string, chat: Record<string, unknown> = {}) {
  const c = compileTemplate(src);
  expect(c.diagnostics.filter((d) => d.level === 'error')).toEqual([]);
  return evalTemplate(c.template, { run: createRun(1n), roots: {}, turn: new MemoryStore(), chat: new MemoryStore(chat as never), picks: new MemoryStore() });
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

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------------------------------------------- §11.4

describe('§11.4 display floor: markup a browser re-parses', () => {
  test.each([
    // Raw text inside svg/math is parsed as markup by a browser: no `<` survives in it.
    ['<svg><style><img src=x onerror=alert(1)></style></svg>', '<svg><style>\\3c img src=x onerror=alert(1)></style></svg>'],
    ['<math><style><img src=x onerror=alert(1)></style></math>', '<math><style>\\3c img src=x onerror=alert(1)></style></math>'],
    ['<svg><title><img src=x onerror=alert(1)></title></svg>', '<svg><title>&lt;img src=x onerror=alert(1)></title></svg>'],
    ['<math><xmp><img src=x onerror=alert(1)></xmp></math>', '<math>&lt;img src=x onerror=alert(1)></math>'],
    // The content up to the first `</noembed` is dropped (as a browser reads it); what follows is tags again.
    ['<noembed><img title="</noembed><img src=x onerror=alert(1)>"></noembed>ok', '<img src="x">">ok'],
    ['<noframes><img title="</noframes><img src=x onerror=alert(1)>"></noframes>ok', '<img src="x">">ok'],
    ['<noembed><p>hidden</p></noembed>shown', 'shown'],
    ['a<plaintext><img src=x onerror=alert(1)>', 'a'],
    ['<svg><a href="#"><animate attributeName="href" values="0;javascript:alert(1)"/>x</a></svg>', '<svg><a href="#">x</a></svg>'],
    ['<svg><set attributeName="href" to="javascript:alert(1)"/></svg>', '<svg></svg>'],
    ['<a title="ok; javascript:alert(1)">x</a>', '<a>x</a>'],
    ['<style>.a::before { content: "<b>" }</style>', '<style>.a::before { content: "\\3c b>" }</style>'],
    // Case folding that changes the length (İ lowercases to two units) no longer shifts the offsets.
    ['<style>İİİİİİİİİİİİ</style><b>bold</b> tail', '<style>İİİİİİİİİİİİ</style><b>bold</b> tail'],
    ['<script>İİİİİİİİİİ</script><b>kept</b> tail', '<b>kept</b> tail'],
  ])('%p', (input, expected) => {
    expect(sanitizeDisplay(input)).toBe(expected);
  });
});

// ---------------------------------------------------------------------------------------------------- §9.6 S0

describe('§9.6 S0: chat writes and picks are ignored inside the block too', () => {
  test('a later read in the same block sees the default, and every pick draws', async () => {
    const l = clean(
      [
        { id: 'a', content: "{{#set chat.x = 5}}A={{ chat.x }} P={{ pick(['s', 't', 'u'], 'k') }} {{ pick(['s', 't', 'u'], 'k') }} {{ pick(['s', 't', 'u'], 'k') }}" },
        { id: 'b', content: 'B={{ chat.x }}' },
      ],
      { variables: [{ name: 'x', scope: 'chat', type: 'number', default: 1 }] },
    );
    const r = await run(l, { engine: { state_level: 'S0' } });
    expect(lines(r)[1]).toBe('system:B=1');
    expect(lines(r)[0]!.startsWith('system:A=1 P=')).toBe(true);
    const ext = r.extensions['rp-core'];
    expect(ext.draws.length).toBe(3);
    expect(ext.writes.map((w) => [w.target, w.staged])).toEqual([['chat.x', false]]);
    expect(ext.staged).toEqual({ chat: {}, picks: {} });
    // At S2 the same block sees its own write and draws once.
    const r2 = await run(l);
    expect(lines(r2)).toEqual([expect.stringMatching(/^system:A=5 P=(\w) \1 \1$/), 'system:B=5']);
    expect(r2.extensions['rp-core'].draws.length).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------------- §6.3

describe('§6.3 lore fallback order does not depend on the host map key order', () => {
  test('own entries first, then fallbacks in anchor order, whatever order the keys come in', async () => {
    const l = clean([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }]);
    const a = await run(l, { lore: { anchors: { prompt_top: [{ content: 'TOP' }], before_scenario: [{ content: 'SCEN' }], after_character: [{ content: 'OWN' }] } } });
    const b = await run(l, { lore: { anchors: { after_character: [{ content: 'OWN' }], before_scenario: [{ content: 'SCEN' }], prompt_top: [{ content: 'TOP' }] } } });
    expect(lines(a)).toEqual(['system:OWN\nSCEN\nTOP']);
    expect(lines(b)).toEqual(lines(a));
    expect(a.diagnostics.map((d) => (d.data as { slot: string }).slot)).toEqual(['before_scenario', 'prompt_top']);
    // Unplaced named outlets are dropped (§6.3, MORS 01fa16b); they are still reported in code-point order.
    const n1 = await run(l, { lore: { named: { zeta: [{ content: 'Z' }], alpha: [{ content: 'A' }] } } });
    const n2 = await run(l, { lore: { named: { alpha: [{ content: 'A' }], zeta: [{ content: 'Z' }] } } });
    expect(lines(n1)).toEqual([]);
    expect(lines(n2)).toEqual([]);
    for (const r of [n1, n2]) expect(r.diagnostics.map((d) => (d.data as { slot: string }).slot)).toEqual(['named:alpha', 'named:zeta']);
    // Append slots keep a fixed place in the order too, whatever order the keys come in.
    const p = clean([{ id: 'after', source: { from: 'lore', anchor: 'after_character' } }, { id: 'p', content: '{{ card.personality }}' }]);
    const p1 = await run(p, { lore: { anchors: { personality_append: [{ content: 'P' }], prompt_top: [{ content: 'TOP' }], after_character: [{ content: 'OWN' }] } } });
    const p2 = await run(p, { lore: { anchors: { after_character: [{ content: 'OWN' }], prompt_top: [{ content: 'TOP' }], personality_append: [{ content: 'P' }] } } });
    expect(lines(p1)).toEqual(['system:OWN\nTOP', 'system:P']);
    expect(lines(p2)).toEqual(lines(p1));
  });
});

// ---------------------------------------------------------------------------------------------------- §7.3 clock

describe('§7.3 time: an instant needs an explicit offset', () => {
  const l = clean([{ id: 't', content: '{{ time.date }} {{ time.time }} {{ time.weekday }}' }]);

  test('an instant without Z or ±HH:MM is an input error (it would be read in the host zone)', async () => {
    await expect(run(l, { clock: { instant: '2026-12-22T23:30:00', zone: 'UTC' } })).rejects.toThrow('offset');
    const r = await run(l, { clock: { instant: '2026-12-22T23:30:00+00:00', zone: 'UTC' } });
    expect(lines(r)).toEqual(['system:2026-12-22 23:30 Tuesday']);
    const z = await run(l, { clock: { instant: '2026-12-23T08:30:00.000Z', zone: 'Asia/Tokyo' } });
    expect(lines(z)).toEqual(['system:2026-12-23 17:30 Wednesday']);
  });

  test('the case format refuses it too', () => {
    const errs = validateCase({
      format: 'mors.preset.case',
      version: '0.1',
      id: 'c',
      preset: { inline: {} },
      engine: { state_level: 'S2' },
      card: { name: 'M' },
      persona: { name: 'I' },
      seed: '1',
      clock: { instant: '2026-12-22T23:30:00', zone: 'UTC' },
    });
    expect(errs.map((e) => e.path)).toEqual(['/clock/instant']);
  });
});

// ---------------------------------------------------------------------------------------------------- Logic

describe('MORS Logic: escapes, sizes, work, trace', () => {
  // MORS Preset 0.1 §7.2 (rev 7d8c3aa, N-7.2-1): `\u{…}` takes 1–6 hex digits; leading zeros count as digits.
  test('\\u{…} takes up to six hex digits, leading zeros included', () => {
    expect(evalT('{{ "\\u{000041}" }}').output).toBe('A');
    for (const src of ['{{ "\\u{000000041}" }}', '{{ "\\u{0000041}" }}', '{{ "\\u{110000}" }}']) {
      expect(compileTemplate(src).diagnostics.map((d) => d.code)).toEqual(['logic.parse']);
    }
  });

  test('a message that starts with a function name keeps it lower-case', () => {
    const c = compileTemplate('{{ lower(1, 2) }}');
    expect(c.diagnostics[0]!.message).toBe('lower() takes 1 argument, not 2.');
  });

  test('a map built by #set from shared parts hits the size limit instead of growing exponentially', () => {
    const forty = JSON.stringify(Array.from({ length: 40 }, (_, i) => i));
    const src =
      `{{#set turn.a = "x"}}{{#each i in ${forty}}}` +
      '{{#set turn.n = null}}{{#set turn.n.l = turn.a}}{{#set turn.n.r = turn.a}}' +
      '{{#set turn.a = turn.n}}{{/each}}{{#set turn.b = turn.a}}{{ turn.a == turn.b }}';
    const t0 = performance.now();
    const r = evalT(src);
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(r.limitHit).toBe(true);
    expect(r.limit).toBe('size');
    expect(r.output).toBe('');
  });

  test('function calls that read more than 64 Mi units in one assembly hit the work limit (rp-core reading)', () => {
    const n = (k: number): string => JSON.stringify(Array.from({ length: k }, (_, i) => i));
    const src = `{{#set turn.s = "x"}}{{#each i in ${n(20)}}}{{#set turn.s = turn.s ~ turn.s}}{{/each}}{{#each i in ${n(100)}}}{{#set turn.n = len(turn.s)}}{{/each}}done`;
    const r = evalT(src);
    expect(r.limitHit).toBe(true);
    expect(r.limit).toBe('work');
    expect(r.diagnostics.map((d) => [d.code, (d.data as { limit: string }).limit])).toEqual([['logic.limit', 'work']]);
    // Far below the limit nothing changes.
    expect(evalT('{{#set turn.s = "abc"}}{{ len(turn.s) }}').output).toBe('3');
  });

  test('the trace keeps long read and turn-write values as summaries, chat writes whole', () => {
    const long = 'y'.repeat(5000);
    const r = evalT('{{#set turn.t = chat.s ~ "!"}}{{#set chat.c = chat.s}}{{ len(chat.s) }}', { s: long });
    expect(r.output).toBe('5000');
    expect(r.reads[0]!.value).toEqual({ truncated: true, type: 'string', length: 5000, preview: 'y'.repeat(256) });
    expect(r.writes[0]!.value).toMatchObject({ truncated: true, type: 'string', length: 5001 });
    expect(r.writes[1]!.value).toBe(long);
    expect(evalT('{{ chat.s }}', { s: 'short' }).reads[0]!.value).toBe('short');
  });
});

// ---------------------------------------------------------------------------------------------------- case runner

describe('case runner', () => {
  const base = (extra: Doc = {}): CaseDocument =>
    ({
      format: 'mors.preset.case',
      version: '0.1',
      id: 'prefill',
      engine: { state_level: 'S2' },
      preset: {
        inline: {
          format: 'mors.preset',
          version: '0.1',
          id: 'test.prefill',
          name: 'Prefill',
          blocks: [
            { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
            { id: 'history', source: { from: 'history' } },
            { id: 'pre', role: 'assistant', content: 'Well,' },
          ],
        },
      },
      card: { name: 'Mara' },
      persona: { name: 'Ilya' },
      history: [{ id: 'm0', role: 'user', content: 'hi' }],
      gen: { type: 'normal' },
      seed: '7',
      ...extra,
    }) as CaseDocument;

  test('a model without prefill: also when `prefill` is absent (it defaults to false, like the model.prefill root)', async () => {
    const codes = async (doc: CaseDocument) => (await runCase(doc)).diagnostics.map((d) => d.code);
    expect(await codes(base({ model: {} }))).toEqual(['assembly.prefill_unsupported']);
    expect(await codes(base())).toEqual(['assembly.prefill_unsupported']);
    expect(await codes(base({ model: { prefill: true } }))).toEqual([]);
  });

  test('transform_timeout_ms is at most one minute (a larger timer would fire at once)', () => {
    const errs = validateCase({ ...base(), engine: { state_level: 'S2', transform_timeout_ms: 1e9 } });
    expect(errs.map((e) => e.path)).toEqual(['/engine/transform_timeout_ms']);
    expect(validateCase({ ...base(), engine: { state_level: 'S2', transform_timeout_ms: 60_000 } })).toEqual([]);
  });

  test('a missing card or persona is named as missing; pointers escape ~ and /', () => {
    const errs = validateCase({ ...base(), card: undefined, persona: undefined, channels: { 'a/b~c': 1 } });
    expect(errs).toEqual([
      { path: '/channels/a~1b~0c', message: 'a channel text must be a string.' },
      { path: '/card', message: 'card is missing.' },
      { path: '/persona', message: 'persona is missing.' },
    ]);
  });

  test('a case file with a byte order mark reads', async () => {
    const dir = tmpHome('rp-core-review-bom-');
    const path = join(dir, 'bom.case.json');
    writeFileSync(path, `﻿${JSON.stringify(base({ model: { prefill: true } }))}`);
    const io = memIo();
    expect(await cmdPresetRun({ io, file: path, json: true })).toBe(0);
    expect(JSON.parse(io.stdout()).case).toBe('prefill');
  });
});

// ---------------------------------------------------------------------------------------------------- regex runner

describe('regex runner', () => {
  test('a replace step may not grow its text past the output cap', () => {
    const step = { kind: 'replace' as const, pattern: '(?:)', flags: 'g', parts: [{ t: 'lit' as const, s: 'abcdefghij' }] };
    expect(() => executeStep(step, 'x'.repeat(200_000))).toThrow('longer than');
    expect(executeStep(step, 'xy').text).toBe('abcdefghijxabcdefghijyabcdefghij');
    // A long text that does not grow is fine.
    const same = { kind: 'replace' as const, pattern: 'x', flags: 'g', parts: [{ t: 'lit' as const, s: 'z' }] };
    expect(executeStep(same, 'x'.repeat(MAX_STEP_OUTPUT + 5)).text!.length).toBe(MAX_STEP_OUTPUT + 5);
  });

  test(
    'the deadline is per step: a slow first step of fifty is stopped near its own budget',
    async () => {
      const runner = new RegexRunner({ stepBudgetMs: 100 });
      try {
        const steps = [
          { kind: 'replace' as const, id: 'slow', pattern: '.*?X', flags: 'g', parts: [{ t: 'lit' as const, s: '' }] },
          ...Array.from({ length: 49 }, (_, i) => ({ kind: 'replace' as const, id: `s${i}`, pattern: 'q', flags: 'g', parts: [{ t: 'lit' as const, s: 'Q' }] })),
        ];
        const job = await runner.run({ text: 'a'.repeat(200_000), steps });
        expect(job.steps[0]).toMatchObject({ id: 'slow', status: 'timed_out' });
        expect(job.steps[0]!.ms).toBeLessThan(2500);
        expect(job.steps.slice(1).every((s) => s.status === 'ok')).toBe(true);
      } finally {
        runner.close();
      }
    },
    30_000,
  );

  test(
    'a child whose parent dies by a signal kills itself, even inside a long regex (watchdog)',
    async () => {
      const dir = tmpHome('rp-core-review-orphan-');
      const script = join(dir, 'parent.ts');
      const runnerPath = join(ROOT, 'src', 'mors', 'preset', 'regex', 'runner.ts');
      writeFileSync(
        script,
        `import { RegexRunner } from ${JSON.stringify(runnerPath)};
const r = new RegexRunner({ stepBudgetMs: 60000 });
void r.run({ text: 'a'.repeat(400000), steps: [{ kind: 'replace', pattern: '.*?X', flags: 'g', parts: [] }] });
const wait = setInterval(() => { if (r.pid !== undefined) { clearInterval(wait); setTimeout(() => console.log(r.pid), 300); } }, 10);
setInterval(() => {}, 1000);
`,
      );
      const parent = Bun.spawn([process.execPath, script], { stdout: 'pipe', stderr: 'inherit' });
      const reader = parent.stdout.getReader();
      let text = '';
      while (!/\n/.test(text)) {
        const { value, done } = await reader.read();
        if (done) break;
        text += new TextDecoder().decode(value);
      }
      const child = Number(text.trim());
      expect(child).toBeGreaterThan(0);
      expect(alive(child)).toBe(true);
      parent.kill('SIGKILL');
      await parent.exited;
      const t0 = performance.now();
      while (alive(child) && performance.now() - t0 < 5000) await Bun.sleep(25);
      const gone = !alive(child);
      if (!gone) process.kill(child, 'SIGKILL');
      expect(gone).toBe(true);
    },
    30_000,
  );

  test(
    'the child starts from a checkout path with a space and non-ASCII letters',
    async () => {
      const dir = join(tmpHome('rp-core-review-path-'), 'sp ace Новый');
      mkdirSync(join(dir, 'regex'), { recursive: true });
      cpSync(join(ROOT, 'src', 'mors', 'preset', 'regex'), join(dir, 'regex'), { recursive: true });
      const script = join(dir, 'go.ts');
      writeFileSync(
        script,
        `import { RegexRunner } from './regex/runner.ts';
const r = new RegexRunner();
const job = await r.run({ text: 'abc', steps: [{ kind: 'replace', pattern: 'b', flags: 'g', parts: [{ t: 'lit', s: 'B' }] }] });
r.close();
console.log(job.text);
`,
      );
      const p = Bun.spawn([process.execPath, script], { stdout: 'pipe', stderr: 'pipe' });
      const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
      expect([code, out.trim(), err]).toEqual([0, 'aBc', '']);
    },
    30_000,
  );
});

// ---------------------------------------------------------------------------------------------------- linear time

describe('linear time on long input', () => {
  test('capture tidying trims trailing spaces without a backtracking regex', () => {
    const text = `Hello [SKY: red]${' '.repeat(200_000)}x`;
    const t0 = performance.now();
    const r = stripAndTidy(text, [[6, 16]]);
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(r.text.startsWith('Hello ')).toBe(true);
    expect(r.text.endsWith('x')).toBe(true);
    expect(stripAndTidy('a [X]   \nb', [[2, 5]]).text).toBe('a\nb');
  });

  test('many tags in one replace string compile in linear time, positions still in the replace text', () => {
    const replace = '{{ 1 }}'.repeat(8000);
    const tr = (rep: string) => ({ id: 't', find: 'a', replace: rep, inputs: ['assistant'], effects: ['display'] });
    const preset = { format: 'mors.preset', version: '0.1', id: 'test.tags', name: 'Tags', blocks: [{ id: 'm', content: 'M' }], transforms: [tr(replace)] };
    const t0 = performance.now();
    const r = checkPreset(JSON.stringify(preset));
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(r.counts.error).toBe(0);
    const bad = checkPreset(JSON.stringify({ ...preset, transforms: [tr('x\nyy{{ 1 + }}')] }));
    expect(bad.diagnostics.find((d) => d.code === 'logic.parse')!.pos).toEqual({ line: 2, col: 9, offset: 10 });
  });
});

// ---------------------------------------------------------------------------------------------------- CLI

describe('preset run text view', () => {
  test('terminalSafe escapes line and paragraph separators; the source holds no raw bidi characters', () => {
    expect(terminalSafe('a b c‮d\u001b')).toBe('a\\u2028b\\u2029c\\u202ed\\u001b');
    const src = readFileSync(join(ROOT, 'src', 'cli', 'preset.ts'), 'utf8');
    expect(/[‎‏‪-‮⁦-⁩﻿]/.test(src)).toBe(false);
  });

  test('ids from the case are escaped in the block and removed-history lines', async () => {
    const dir = tmpHome('rp-core-review-esc-');
    const path = join(dir, 'esc.case.json');
    const evil = 'm0\u001b]0;TITLE\u0007\u001b[31mRED';
    writeFileSync(
      path,
      JSON.stringify({
        format: 'mors.preset.case',
        version: '0.1',
        id: 'esc',
        engine: { state_level: 'S2' },
        preset: {
          inline: {
            format: 'mors.preset',
            version: '0.1',
            id: 'test.esc',
            name: 'Esc',
            blocks: [
              { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } },
              { id: 'history', source: { from: 'history' } },
            ],
            budget: { history: { keep_min_messages: 1 } },
          },
        },
        card: { name: 'Mara' },
        persona: { name: 'Ilya' },
        history: [
          { id: evil, role: 'user', content: 'a long first message to drop' },
          { id: 'm1', role: 'assistant', content: 'ok' },
        ],
        model: { prefill: true },
        gen: { type: 'normal' },
        seed: '1',
        budget: { limit_tokens: 2, tokenizer: 'codepoints/4' },
      }),
    );
    const io = memIo();
    expect(await cmdPresetRun({ io, file: path, json: false })).toBe(0);
    const out = io.stdout();
    // The history removals print as one range (FORMAT at MORS c7b9747): one message here, so from alone.
    expect(out).toContain('history message m0\\u001b]0;TITLE\\u0007\\u001b[31mRED (1)');
    expect(out.includes('\u001b')).toBe(false);
  });
});
