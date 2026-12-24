// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core preset run <case.json> [--json]` (lead's note D-277, D-279; MORS Preset 0.1 spec §8, §11.4, §14;
// tests/FORMAT.md; rev2 items IN1, ST10, ST12, N-5.3-1): the conformance case reader and comparer (case.ts; history
// commits replay also under a case `state`, malformed ones are case errors), the CLI as a process (text view, JSON,
// exit codes 0 / 1 / 5 / 64; a kept stopped reply shows its stored text), and the §11.4 display floor (sanitize.ts) the
// text view passes display text through. Presets and cases are Lantern (CC0) and small ones written for this test.

import { describe, expect, test } from 'bun:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Io } from '../../src/cli/io.ts';
import { cmdPresetRun } from '../../src/cli/preset.ts';
import { compareCase, runCase, validateCase, type CaseDocument, type CaseRun } from '../../src/mors/preset/case.ts';
import { sanitizeDisplay } from '../../src/mors/preset/sanitize.ts';
import { tmpHome } from '../helpers.ts';
import { ROOT, run } from '../cli/kit.ts';

const LANTERN_CASE = join(ROOT, 'test', 'fixtures', 'mors', 'tests', 'preset', 'cases', 'lantern.case.json');
const T = 20_000;

function file(name: string, content: string): string {
  const path = join(tmpHome('rp-core-preset-run-'), name);
  writeFileSync(path, content);
  return path;
}

/** A preset with the given blocks and an after_character lore block (so the load has no lint). */
const preset = (blocks: unknown[], extra: Record<string, unknown> = {}) => ({
  format: 'mors.preset',
  version: '0.1',
  id: 'test.run',
  name: 'Run',
  blocks: [{ id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } }, ...blocks],
  ...extra,
});

const caseDoc = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  format: 'mors.preset.case',
  version: '0.1',
  id: 'small',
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

// ---------------------------------------------------------------------------------------------------- case.ts

describe('mors.preset.case', () => {
  test('validateCase: a usable case has no errors; each broken field is named by its pointer', () => {
    expect(validateCase(JSON.parse(readFileSync(LANTERN_CASE, 'utf8')))).toEqual([]);
    expect(validateCase(caseDoc())).toEqual([]);
    const bad = validateCase(
      caseDoc({
        format: 'x',
        seed: 42,
        preset: { path: 'a.json', inline: {} },
        engine: { state_level: 'S3' },
        history: [{ id: 'm0', role: 'narrator', content: 'x', swipes: [{ content: 'y' }] }, { id: 'm0', role: 'user', content: 'z' }],
        gen: { type: 'reroll', target: 'nope' },
        lore: { anchors: { bottom: [] }, at_depth: [{ content: 'x' }] },
        budget: { tokenizer: 'gpt' },
        clock: { instant: 'now' },
      }),
    );
    expect(bad.map((e) => e.path)).toEqual([
      '/format',
      '/preset',
      '/engine/state_level',
      '/lore/anchors/bottom',
      '/lore/at_depth/0/id',
      '/lore/at_depth/0/depth',
      '/history/0/role',
      '/history/0',
      '/history/1/id',
      '/gen/type',
      '/gen/target',
      '/seed',
      '/clock',
      '/budget/tokenizer',
    ]);
  });

  test('validateCase: append slots under lore.anchors and author_note null are accepted (§6.3, MORS 01fa16b; P63-5, FORMAT `author_note` since ff1831c)', () => {
    const ok = caseDoc({
      author_note: null,
      lore: { anchors: { personality_append: [{ id: 'p', content: 'P' }], scenario_append: [], author_note_top: [{ id: 't', content: 'T' }] } },
    });
    expect(validateCase(ok)).toEqual([]);
    expect(validateCase(caseDoc({ author_note: 3, memory: null, lore: { anchors: { at_depth: [], named: [] } } })).map((e) => e.path)).toEqual([
      '/author_note',
      '/memory',
      '/lore/anchors/at_depth',
      '/lore/anchors/named',
    ]);
  });

  test('runCase: swipes give the active text; a history with commits needs replay, also under a pinned state (IN1; malformed commits are case errors)', async () => {
    const doc = caseDoc({ history: [{ id: 'm0', role: 'assistant', swipes: [{ content: 'one' }, { content: 'two' }], active: 0 }] }) as unknown as CaseDocument;
    const r = await runCase(doc);
    expect(r.assembly!.messages).toEqual([
      { role: 'system', content: 'Hello Ilya.' },
      { role: 'assistant', content: 'one' },
    ]);
    const withCommit = caseDoc({ history: [{ id: 'm0', role: 'assistant', content: 'x', commit: [] }] }) as unknown as CaseDocument;
    const r2 = await runCase(withCommit, { hooks: {} });
    expect(r2.ran).toBe(false);
    expect(r2.notRun).toEqual(['replay']);
    const r3 = await runCase(withCommit);
    expect([r3.ran, r3.errors.map((e) => e.path)]).toEqual([false, ['/history/0/commit']]);
    // IN1: a pinned state is where replay starts, so the history's commits are still read (and a malformed one is
    // still a case error, ST10).
    const pinned = await runCase({ ...withCommit, state: { chat: {} } });
    expect([pinned.ran, pinned.errors.map((e) => e.path)]).toEqual([false, ['/history/0/commit']]);
    const pinnedNoReplay = await runCase({ ...withCommit, state: { chat: {} } }, { hooks: {} });
    expect([pinnedNoReplay.ran, pinnedNoReplay.notRun]).toEqual([false, ['replay']]);
    const replayed = await runCase(withCommit, { hooks: { replay: () => ({ chat: {}, picks: {} }) } });
    expect(replayed.ran).toBe(true);
  });

  test('runCase: a model without prefill and a trailing assistant message gets assembly.prefill_unsupported', async () => {
    const doc = caseDoc({ preset: { inline: preset([{ id: 'p', role: 'assistant', content: 'So' }]) }, model: { prefill: false } }) as unknown as CaseDocument;
    const r = await runCase(doc);
    expect(r.diagnostics.map((d) => [d.code, d.level])).toEqual([['assembly.prefill_unsupported', 'warning']]);
  });

  test('compareCase: only listed fields; null means absent; diagnostics as a multiset with no extras; commit fields need the commit stage', async () => {
    const doc = caseDoc({
      preset: { inline: preset([{ id: 'a', content: "{{ random('x', 'y') }}" }, { id: 'b', source: { from: 'channel', name: 'nope' }, content: '{{ source }}' }]) },
      reply: { text: 'ok' },
    }) as unknown as CaseDocument;
    const r: CaseRun = await runCase(doc, { hooks: {} });
    expect(r.notRun).toEqual(['commit']);
    expect(
      compareCase(
        {
          messages: [{ role: 'system', content: 'x' }],
          blocks: [{ id: 'a', ran: true, reason: null }, { id: 'b', reason: 'source_empty' }],
          draws: [{ index: 0, block: 'a' }],
          diagnostics: [{ code: 'source.unknown_channel', id: 'b' }],
        },
        r,
      ),
    ).toEqual([]);
    const diffs = compareCase(
      {
        messages: [{ role: 'system', content: 'y' }],
        blocks: [{ id: 'a', reason: 'empty' }, { id: 'zz', ran: true }],
        draws: [],
        diagnostics: [],
        stored: 'ok',
      },
      r,
    );
    expect(diffs.map((d) => d.path)).toEqual(['/messages/0', '/blocks/a/reason', '/blocks/zz', '/draws', '/diagnostics', '/stored']);
    expect(diffs.at(-1)!.message).toContain('not available in this build');
  });

  test('a commit hook result is compared and its diagnostics join the run', async () => {
    const doc = caseDoc({ reply: { text: 'ok' } }) as unknown as CaseDocument;
    const r = await runCase(doc, { hooks: { commit: () => ({ stored: 'ok', display: '<b>ok</b>', diagnostics: [{ code: 'capture.error', level: 'error', message: 'x' }] }) } });
    expect(compareCase({ stored: 'ok', display: '<b>ok</b>', diagnostics: [{ code: 'capture.error' }] }, r)).toEqual([]);
  });

  // §14 rev3 (N-7.8-3 / W2-39): "These members are normative, and conformance compares only them".
  test('compareCase: a listed diagnostic data is compared only on the normative members of its code', async () => {
    const doc = caseDoc({ reply: { text: 'ok' } }) as unknown as CaseDocument;
    const diag = (code: string, data: Record<string, unknown>) => ({ code, level: 'error' as const, message: 'x', data });
    const r = await runCase(doc, {
      hooks: {
        commit: () => ({
          stored: 'ok',
          diagnostics: [
            diag('option.invalid_selection', { reason: 'count', stored: ['a', 'b'], value: 'a' }),
            diag('capture.error', { capture: 'c', match: 0, op: 1, reason: 'not_a_list' }),
            diag('logic.limit', { limit: 'size' }),
            diag('preset.invalid', { check: 'schema', keyword: 'enum' }),
            diag('logic.parse', { check: 'computed_option_member' }),
          ],
        }),
      },
    });
    const all = (over: Record<number, Record<string, unknown>> = {}) =>
      [
        { code: 'option.invalid_selection', data: { reason: 'count', stored: 'listed informative members are ignored' } },
        { code: 'capture.error', data: { capture: 'c', match: 0, op: 1, reason: 'not_a_list' } },
        { code: 'logic.limit', data: { limit: 'size' } },
        { code: 'preset.invalid', data: { check: 'schema', keyword: 'other' } },
        { code: 'logic.parse', data: { check: 'a different, informative name' } },
      ].map((e, i) => ({ ...e, ...(over[i] ?? {}) }));
    expect(compareCase({ diagnostics: all() }, r)).toEqual([]);
    // A listed subset of the normative members is enough; an empty data compares nothing.
    expect(compareCase({ diagnostics: all({ 1: { data: { reason: 'not_a_list' } }, 2: { data: {} } }) }, r)).toEqual([]);
    // A differing normative member fails, and so does a normative member listed as absent (null) that is present.
    const changes: Array<Record<number, Record<string, unknown>>> = [{ 0: { data: { reason: 'unknown' } } }, { 1: { data: { op: 0 } } }, { 2: { data: { limit: 'output' } } }, { 3: { data: { check: 'regex_pattern' } } }, { 1: { data: { match: null } } }];
    for (const over of changes) {
      const diffs = compareCase({ diagnostics: all(over) }, r);
      expect(diffs.map((d) => d.path)).toEqual(['/diagnostics', '/diagnostics']);
    }
  });
});

// ---------------------------------------------------------------------------------------------------- CLI

describe('rp-core preset run', () => {
  test(
    'Lantern: the messages with their origins, the block decisions, exit 0',
    async () => {
      const r = await run(['preset', 'run', LANTERN_CASE]);
      expect(r.code).toBe(0);
      expect(r.stdout).toStartWith('case lantern-normal-01: 22 messages\n#1 system [main]\n    You narrate a story set in the Lantern');
      expect(r.stdout).toContain('#14 system [lore:fog]\n    This week the ships are late because of fog.\n');
      expect(r.stdout).toContain('#22 assistant [prefill]\n    Somewhere near the hearth,\n');
      expect(r.stdout).toMatch(/\n {2}setup +ran early empty\n/);
      expect(r.stdout).toMatch(/\n {2}history +ran -> #12,13,15,16\n/);
      expect(r.stdout).toMatch(/\n {2}greeting_rule +ran late -> #20\n/);
      expect(r.stdout).toMatch(/\n {2}style_end +ran override applied -> #21\n/);
      expect(r.stdout).toMatch(/\n {2}raw_example +skipped toggle_off\n/);
      expect(r.stdout).toContain('stored:\n    Mara leans closer. "They say the harbourmaster sold the lighthouse oil."\n');
      expect(r.stderr).not.toContain('not available in this build');
      expect(r.stderr).toContain('lantern.case.json: 0 errors, 0 warnings, 0 info');
    },
    T,
  );

  test(
    '--json prints one object: messages, diagnostics, extensions',
    async () => {
      const r = await run(['preset', 'run', LANTERN_CASE, '--json']);
      expect(r.code).toBe(0);
      const j = JSON.parse(r.stdout);
      expect(j.case).toBe('lantern-normal-01');
      expect(j.messages.length).toBe(22);
      expect(j.extensions['rp-core'].draws.map((d: { result: string }) => d.result)).toEqual(['Somewhere near the hearth,', 'friend']);
      expect(j.not_run).toEqual([]);
      expect(j.commit.state_after.chat.visits).toBe(3);
    },
    T,
  );

  test(
    'exit 1 with an error diagnostic; exit 5 for an unreadable, invalid or unrunnable case; 64 for usage',
    async () => {
      const withError = file('err.case.json', JSON.stringify(caseDoc({ preset: { inline: preset([{ id: 'bad', content: '{{ nope.x }}' }, { id: 'ok', content: 'fine' }]) } })));
      const r1 = await run(['preset', 'run', withError]);
      expect(r1.code).toBe(1);
      expect(r1.stdout).toContain('error logic.parse bad /blocks/1/content');
      expect(r1.stdout).toMatch(/\n {2}bad +skipped invalid\n/);

      const invalid = file('bad.case.json', JSON.stringify(caseDoc({ seed: 3 })));
      const r2 = await run(['preset', 'run', invalid]);
      expect(r2.code).toBe(5);
      expect(r2.stderr).toContain('/seed: seed must be a string');

      const r3 = await run(['preset', 'run', join(ROOT, 'no-such.case.json')]);
      expect(r3.code).toBe(5);
      expect(r3.stderr).toContain('cannot read the case');

      const missingPreset = file('mp.case.json', JSON.stringify(caseDoc({ preset: { path: 'nowhere.json' } })));
      const r4 = await run(['preset', 'run', missingPreset, '--json']);
      expect(r4.code).toBe(5);
      expect(JSON.parse(r4.stdout).errors[0].path).toBe('/preset/path');

      for (const args of [['preset', 'run'], ['preset', 'run', LANTERN_CASE, 'extra'], ['preset', 'walk', LANTERN_CASE]]) {
        const r = await run(args);
        expect(r.code).toBe(64);
        expect(r.stderr).toContain('rp-core preset run <case.json> [--json]');
      }
    },
    T,
  );

  test('display text in the text view goes through the §11.4 floor; --json keeps it raw and labelled untrusted', async () => {
    const path = file('d.case.json', JSON.stringify(caseDoc({ reply: { text: 'x' } })));
    const hooks = { commit: () => ({ stored: 'x', display: '<div onclick="steal()">hi<script>alert(1)</script></div>', diagnostics: [] }) };
    const io = memIo();
    expect(await cmdPresetRun({ io, file: path, json: false, hooks })).toBe(0);
    expect(io.stdout()).toContain('display (sanitised):\n    <div>hi</div>\n');
    expect(io.stdout()).not.toContain('script');
    const io2 = memIo();
    await cmdPresetRun({ io: io2, file: path, json: true, hooks });
    const j = JSON.parse(io2.stdout());
    expect(j.commit.display).toContain('<script>');
    expect(j.untrusted).toEqual(['commit.display']);
  });

  test('N-5.3-1: a blocked override is named once in the block line (override blocked)', async () => {
    const doc = caseDoc({
      preset: { inline: preset([{ id: 'main', override: 'card.system_prompt', content: 'Hello.' }, { id: 'history', source: { from: 'history' } }]) },
      card: { name: 'Mara', system_prompt: 'Keep watch.' },
      engine: { state_level: 'S2', allow_overrides: false },
    });
    const io = memIo();
    expect(await cmdPresetRun({ io, file: file('o.case.json', JSON.stringify(doc)), json: false })).toBe(0);
    expect(io.stdout()).toMatch(/\n {2}main +ran override blocked -> #1\n/);
    expect(io.stdout()).not.toContain('override_blocked');
  });
});

// ---------------------------------------------------------------------------------------------------- sanitize

describe('§11.4 display floor', () => {
  test.each([
    ['<p>ok <b>bold</b></p>', '<p>ok <b>bold</b></p>'],
    ['a<script>alert(1)</script>b', 'ab'],
    ['a<SCRIPT src="x"></SCRIPT>b', 'ab'],
    ['<img src="x.png" onerror="alert(1)" alt=\'a\'>', '<img src="x.png" alt="a">'],
    ['<a href="javascript:alert(1)">x</a>', '<a>x</a>'],
    ['<a href=" java&#x09;script&colon;alert(1)">x</a>', '<a>x</a>'],
    ['<a href="https://example.org/">x</a>', '<a href="https://example.org/">x</a>'],
    ['<iframe src="x"></iframe>after', 'after'],
    ['<form action="/x"><input name="a" value="b"><button>Go</button></form>', 'Go'],
    ['<textarea><b>raw</b></textarea>', '&lt;b>raw&lt;/b>'],
    ['<div style="color: red">c</div><style>.a { color: blue }</style>', '<div style="color: red">c</div><style>.a { color: blue }</style>'],
    ['x <!-- <script>alert(1)</script> --> y', 'x  y'],
    ['1 < 2 and <3', '1 &lt; 2 and &lt;3'],
    ['<div title="a>b" onmouseover=go()>t</div>', '<div title="a>b">t</div>'],
    ['<svg><circle onload="x()"/></svg>', '<svg><circle /></svg>'],
    ['unterminated <div onclick="x"', 'unterminated '],
    ['<object data="x"></object><embed src="y">z', 'z'],
  ])('%p', (input, expected) => {
    expect(sanitizeDisplay(input)).toBe(expected);
  });
});
