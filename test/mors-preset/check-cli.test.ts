// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core preset check <file> [--json]` as a process (lead's note D-279; MORS Preset 0.1 spec §13, §14): the text
// lines, the stderr summary with the derived §13 profiles (W7), the JSON array (unchanged shape), exit codes
// 0 / 1 / 5 / 64, terminal-safe output; and `rp-core import` refusing a MORS preset
// instead of reading it as a V1 card (D-269). Presets here are Lantern (CC0) and small ones written for this test.

import { describe, expect, test } from 'bun:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { detect, ImportError, importFile } from '../../src/formats/import.ts';
import { tmpHome } from '../helpers.ts';
import { ROOT, run } from '../cli/kit.ts';

const LANTERN = join(ROOT, 'test', 'fixtures', 'mors', 'examples', 'preset', 'lantern.json');
const T = 20_000;

/** Writes `content` to a new file in a fresh temporary directory and returns its path. */
function file(name: string, content: string | Uint8Array): string {
  const path = join(tmpHome('rp-core-preset-'), name);
  writeFileSync(path, content);
  return path;
}

const preset = (extra: Record<string, unknown> = {}, blocks: unknown[] = [{ id: 'main', content: 'Hello.' }]) =>
  JSON.stringify({
    format: 'mors.preset',
    version: '0.1',
    id: 'test.cli',
    name: 'CLI',
    blocks: [...blocks, { id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } }, { id: 'history', source: { from: 'history' } }],
    ...extra,
  });

describe('rp-core preset check', () => {
  test(
    'Lantern: no diagnostics, exit 0; --json prints []',
    async () => {
      const r = await run(['preset', 'check', LANTERN]);
      expect(r.code).toBe(0);
      expect(r.stdout).toBe('');
      // W7: the summary line names the §13 profiles the preset uses, derived at load.
      expect(r.stderr).toBe(`${LANTERN}: 0 errors, 0 warnings, 0 info; profiles Core, Logic, State, Transforms\n`);
      const j = await run(['preset', 'check', LANTERN, '--json']);
      expect(j.code).toBe(0);
      expect(j.stdout).toBe('[]\n');
      expect(j.stderr).toBe('');
    },
    T,
  );

  test(
    'errors and warnings: one line each, exit 1; --json gives the same diagnostics',
    async () => {
      const f = file(
        'broken.json',
        preset({ transforms: [{ id: 'tr', find: 'q(.*)+x', inputs: ['assistant'], effects: ['display'] }] }, [
          { id: 'main', content: 'a\n{{ foo.bar }}' },
          { id: 'cond', when: 'turn.x', content: 'x' },
        ]),
      );
      const r = await run(['preset', 'check', f]);
      expect(r.code).toBe(1);
      expect(r.stdout.split('\n')).toEqual([
        "error logic.parse main /blocks/0/content 2:4 Unknown root 'foo'.",
        'error logic.parse cond /blocks/1/when 1:1 turn is not readable here: conditions and transform tags must not read turn variables.',
        'warning transform.not_portable tr /transforms/0/find 1:2 Transform "tr" is outside the portable profile (rule 2: a group with an unbounded quantifier inside is repeated by +); engines may refuse it.',
        '',
      ]);
      expect(r.stderr).toBe(`${f}: 2 errors, 1 warning, 0 info; profiles Core, Transforms\n`);
      const j = await run(['preset', 'check', f, '--json']);
      expect(j.code).toBe(1);
      const list = JSON.parse(j.stdout) as Array<Record<string, unknown>>;
      expect(list.map((d) => [d.level, d.code, d.id, d.path, d.pos])).toEqual([
        ['error', 'logic.parse', 'main', '/blocks/0/content', { line: 2, col: 4, offset: 5 }],
        ['error', 'logic.parse', 'cond', '/blocks/1/when', { line: 1, col: 1, offset: 0 }],
        ['warning', 'transform.not_portable', 'tr', '/transforms/0/find', { line: 1, col: 2, offset: 1 }],
      ]);
    },
    T,
  );

  test(
    'warnings only: exit 0; a schema violation: exit 1 with a JSON pointer and no position',
    async () => {
      const w = await run(['preset', 'check', file('warn.json', preset({}, [{ id: 'main', content: 'Use <% x %> here.' }]))]);
      expect(w.code).toBe(0);
      expect(w.stdout).toBe('warning foreign_template main /blocks/0/content 1:5 This text contains a "<% … %>" template, which MORS never evaluates; it stays literal text.\n');
      expect(w.stderr).toMatch(/: 0 errors, 1 warning, 0 info; profiles Core\n$/);
      const s = await run(['preset', 'check', file('schema.json', preset({ version: '9' }))]);
      expect(s.code).toBe(1);
      expect(s.stdout).toMatch(/^error preset\.invalid - \/version - /);
      // A schema-invalid file is not loaded, so no profiles are derived.
      expect(s.stderr).toMatch(/: \d+ errors?, 0 warnings, 0 info\n$/);
    },
    T,
  );

  test(
    'not a preset, not JSON, not UTF-8, or unreadable: exit 5',
    async () => {
      const card = await run(['preset', 'check', file('card.json', JSON.stringify({ name: 'Jay', description: 'd' }))]);
      expect(card.code).toBe(5);
      expect(card.stdout).toBe('');
      expect(card.stderr).toContain('not a MORS preset');
      // Reading R3-14: a file that is not a MORS preset (or not JSON) is preset.invalid with check `schema`.
      const cardJson = await run(['preset', 'check', file('card.json', JSON.stringify({ name: 'Jay' })), '--json']);
      expect(cardJson.code).toBe(5);
      expect((JSON.parse(cardJson.stdout) as Array<{ data: unknown }>).map((d) => d.data)).toEqual([{ check: 'schema' }]);
      const notJson = await run(['preset', 'check', file('x.json', '{"format": "mors.preset",')]);
      expect(notJson.code).toBe(5);
      expect(notJson.stderr).toContain('not valid JSON');
      const latin1 = await run(['preset', 'check', file('x.json', new Uint8Array([0x7b, 0xe9, 0x7d]))]);
      expect(latin1.code).toBe(5);
      expect(latin1.stderr).toContain('not UTF-8');
      const missing = await run(['preset', 'check', join(tmpHome('rp-core-preset-'), 'nope.json')]);
      expect(missing.code).toBe(5);
      expect(missing.stderr).toContain('cannot read');
    },
    T,
  );

  test(
    'a byte order mark is accepted',
    async () => {
      const r = await run(['preset', 'check', file('bom.json', `﻿${readFileSync(LANTERN, 'utf8')}`)]);
      expect(r.code).toBe(0);
    },
    T,
  );

  test(
    'control characters from the file are shown escaped',
    async () => {
      const f = file('esc.json', preset({}, [{ id: 'main', content: '{{ x_\u001b[31m(1) }}' }]));
      const r = await run(['preset', 'check', f]);
      expect(r.code).toBe(1);
      expect(r.stdout).not.toContain('\u001b');
      expect(r.stdout).toContain('\\u001b');
    },
    T,
  );

  test(
    'usage mistakes: exit 64',
    async () => {
      for (const args of [['preset'], ['preset', 'lint', LANTERN], ['preset', 'check'], ['preset', 'check', LANTERN, 'extra'], ['preset', 'check', LANTERN, '--yaml']]) {
        const r = await run(args);
        expect(r.code).toBe(64);
        expect(r.stderr).toContain('usage: rp-core preset check <file> [--json]');
      }
    },
    T,
  );

  test(
    'help lists the command and its exit codes',
    async () => {
      const h = await run(['--help']);
      expect(h.stdout).toMatch(/\n {2}preset +validate a MORS preset file/);
      const p = await run(['preset', '--help']);
      expect(p.code).toBe(0);
      expect(p.stdout).toContain('Usage: rp-core preset check <file> [--json]');
      expect(p.stdout).toContain('Exit 0 with no error, 1 with any error, 5 when the file cannot be read or is not a MORS preset');
    },
    T,
  );
});

describe('import refuses a MORS preset', () => {
  test('detection: not a V1 card, with a pointer to preset check', () => {
    const d = detect(readFileSync(LANTERN));
    expect(d.kind).toBe('unknown');
    expect(d.reason).toContain('rp-core preset check <file>');
    // Without "format": "mors.preset" the same object would still read as a V1 card (name + description).
    const doc = JSON.parse(readFileSync(LANTERN, 'utf8')) as Record<string, unknown>;
    delete doc.format;
    expect(detect(new TextEncoder().encode(JSON.stringify(doc))).kind).toBe('json_card');
  });

  test('importFile refuses it and writes nothing', () => {
    const home = tmpHome('rp-core-preset-');
    let err: unknown;
    try {
      importFile(home, LANTERN);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ImportError);
    expect((err as ImportError).code).toBe('unknown_format');
    expect((err as ImportError).message).toContain('a MORS preset');
  });

  test(
    'rp-core import says what to run instead',
    async () => {
      const r = await run(['import', LANTERN, '--home', tmpHome('rp-core-preset-')]);
      expect(r.code).not.toBe(0);
      expect(r.stderr).toContain('rp-core preset check <file>');
    },
    T,
  );
});
