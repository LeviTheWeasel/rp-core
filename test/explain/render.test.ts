// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The CLI's side of the human views (D-265): which view the flags ask for, the options the views get
// (width from COLUMNS, else the terminal, else 100; colour as main.ts decides; the view flags), and
// the structural check behind --report (read-trace.ts): the vendored 0.2 example passes, a 0.1 trace,
// a file that is not a trace and a document whose fields the views read have the wrong types do
// not. The views themselves are tested in report-*.test.ts.
import { describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderOptionsOf, viewOf } from '../../src/cli/explain.ts';
import { canonicalTrace } from '../../src/explain/canonical.ts';
import { parseTrace, readTraceFile, traceProblem } from '../../src/explain/read-trace.ts';
import { render } from '../../src/explain/report/index.ts';
import type { TraceDocument } from '../../src/explain/types.ts';
import { handTrace, sent } from './gen-trace.ts';

const EXAMPLE = join(import.meta.dir, '..', 'fixtures', 'mors', 'examples', 'trace', 'harbor-town.json');
const example = (): Record<string, unknown> => JSON.parse(readFileSync(EXAMPLE, 'utf8')) as Record<string, unknown>;

const flags = {
  all: false,
  titles: true,
  timeline: false,
  ids: false,
  changesAll: false,
  withText: false,
  color: false,
  env: {},
};

describe('the view the flags ask for', () => {
  test('--all and --last: the report; --turn or nothing: the turn view; --entry: the entry view', () => {
    expect(viewOf({ all: true })).toBe('report');
    expect(viewOf({ all: false, last: 3 })).toBe('report');
    expect(viewOf({ all: false })).toBe('turn');
    expect(viewOf({ all: false, turn: '4' })).toBe('turn');
    expect(viewOf({ all: false, entry: { binding: 'harbor', entry: '1' } })).toBe('entry');
    expect(viewOf({ all: false, turn: '4', entry: { binding: 'harbor', entry: '1' } })).toBe('entry');
    expect(viewOf({ all: true, entry: { binding: 'harbor', entry: '1' } })).toBe('entry');
  });

  test('the options: width from COLUMNS, else the terminal, else 100 (never under 40); the view flags', () => {
    expect(renderOptionsOf(flags, undefined)).toEqual({ view: 'turn', width: 100, color: false, ids: false, titles: true, changes: 'recent', timeline: false, withText: false });
    expect(renderOptionsOf({ ...flags, columns: 132 }, 6).width).toBe(132);
    expect(renderOptionsOf({ ...flags, columns: 132, env: { COLUMNS: '70' } }, 6).width).toBe(70);
    expect(renderOptionsOf({ ...flags, env: { COLUMNS: '12' } }, 6).width).toBe(40);
    expect(renderOptionsOf({ ...flags, env: { COLUMNS: 'wide' } }, 6).width).toBe(100);
    expect(renderOptionsOf(flags, 6).turn).toBe(6);
    const entry = { binding: 'harbor', entry: '1' };
    expect(renderOptionsOf({ ...flags, entry, timeline: true, ids: true, titles: false, changesAll: true, withText: true, color: true }, 6)).toEqual({
      view: 'entry',
      width: 100,
      color: true,
      ids: true,
      titles: false,
      changes: 'all',
      timeline: true,
      withText: true,
      entry,
    });
    expect(renderOptionsOf({ ...flags, all: true }, 6).turn).toBeUndefined();
  });

  test('the options render: the turn view of the turn asked for, the report, the entry', () => {
    const doc = handTrace([[sent('mill')], []]);
    expect(render(doc, renderOptionsOf(flags, 2)).split('\n')[0]).toMatch(/^t2 /);
    expect(render(doc, renderOptionsOf(flags, 4)).split('\n')[0]).toMatch(/^t4 /);
    expect(render(doc, renderOptionsOf({ ...flags, all: true }, undefined))).toContain('ENTRIES');
  });
});

describe('--report: the structural check', () => {
  test('the vendored 0.2 example passes and renders', () => {
    expect(traceProblem(example())).toBeNull();
    const r = parseTrace(readFileSync(EXAMPLE, 'utf8'), 'example.json');
    expect(r.ok).toBe(true);
    const doc = (r as { doc: TraceDocument }).doc;
    expect(render(doc, { view: 'report', width: 80 }).length).toBeGreaterThan(0);
    // A byte order mark is skipped.
    expect(parseTrace(`﻿${readFileSync(EXAMPLE, 'utf8')}`, 'example.json').ok).toBe(true);
  });

  test('not a trace, another version, a field the views read with the wrong type', () => {
    expect(traceProblem([])).toContain('not a MORS trace');
    expect(traceProblem({ format: 'other' })).toContain('format is "other"');
    expect(traceProblem({ ...example(), version: '0.1' })).toBe('a MORS trace of version "0.1": only 0.2 is read');
    expect(traceProblem({ ...example(), producer: { name: 'x' } })).toContain('producer');
    const broken = (patch: (d: { run: Record<string, unknown>; turns: Record<string, unknown>[] }) => void): string | null => {
      const d = example() as { run: Record<string, unknown>; turns: Record<string, unknown>[] };
      patch(d);
      return traceProblem(d);
    };
    expect(broken((d) => void (d.run['books'] = 'none'))).toBe('run.books is not an array');
    expect(broken((d) => void (d.turns[0]!['index'] = -1))).toBe('turns[0].index is not a whole number');
    expect(broken((d) => void ((d.turns[0]!['entries'] as unknown[])[0] = { result: 'delivered' }))).toBe('turns[0].entries[0].ref is not an object');
    expect(broken((d) => void ((d.turns[0]!['entries'] as Record<string, unknown>[])[0]!['matched_keys'] = [1]))).toBe('turns[0].entries[0].matched_keys is not a list of strings');
    expect(broken((d) => void ((d.turns[0]!['deliveries'] as Record<string, unknown>[]).push({ index: 9, at: 'top', entries: [] })))).toContain('needs an index, an anchor');
    expect(broken((d) => void (d.turns[0]!['diagnostics'] = [{ code: 'x' }]))).toBe('turns[0].diagnostics[0] needs a code and a severity (strings)');
    // Fields the schema does not allow, an entry decided twice, a delivered entry with no delivery.
    expect(traceProblem({ ...example(), bogus: 1 })).toBe('the trace has a field the 0.2 schema does not allow: "bogus"');
    // `$schema` is a member Trace 0.2 revision 4 defines (a string); the views read past it.
    expect(traceProblem({ $schema: 'https://example.org/trace.json', ...example() })).toBeNull();
    expect(traceProblem({ ...example(), $schema: 1 })).toBe('$schema is not a string');
    expect(parseTrace(JSON.stringify({ $schema: 'https://example.org/trace.json', ...example() }), 'x.json')).toMatchObject({ ok: true });
    expect(broken((d) => void (d.run['extra'] = 1))).toBe('run has a field the 0.2 schema does not allow: "extra"');
    expect(broken((d) => void (d.turns[0]!['mood'] = 1))).toBe('turns[0] has a field the 0.2 schema does not allow: "mood"');
    expect(broken((d) => void ((d.turns[0]!['entries'] as Record<string, unknown>[])[0]!['note'] = 'x'))).toBe('turns[0].entries[0] has a field the 0.2 schema does not allow: "note"');
    expect(broken((d) => void ((d.run['books'] as Record<string, unknown>[])[0]!['x'] = 1))).toBe('run.books[0] has a field the 0.2 schema does not allow: "x"');
    expect(broken((d) => void (d.turns[0]!['entries'] as unknown[]).push((d.turns[0]!['entries'] as unknown[])[0]))).toContain('a second time in the turn');
    expect(
      broken((d) => {
        const sent = (d.turns[0]!['entries'] as Record<string, unknown>[]).find((x) => x['result'] === 'delivered')!;
        delete (sent['placement'] as Record<string, unknown>)['delivery'];
      }),
    ).toContain('was delivered but names no delivery');
    expect(parseTrace('{', 'x.json')).toMatchObject({ ok: false, code: 'invalid_params', message: expect.stringContaining('x.json is not JSON') });
    expect(parseTrace(JSON.stringify({ ...example(), version: '0.1' }), 'x.json')).toMatchObject({ ok: false, code: 'invalid_params', message: 'x.json: a MORS trace of version "0.1": only 0.2 is read' });
  });

  test('a lone surrogate escaped in the JSON becomes U+FFFD, so --json can re-emit the document canonically', () => {
    const text = readFileSync(EXAMPLE, 'utf8').replace('"Harbor Town"', '"Harbor \\ud800Town"');
    expect(text).toContain('\\ud800');
    const r = parseTrace(text, 'x.json');
    expect(r.ok).toBe(true);
    const doc = (r as { doc: TraceDocument }).doc;
    expect(JSON.stringify(doc)).toContain('Harbor \ufffdTown');
    expect(() => canonicalTrace(doc)).not.toThrow();
  });

  test('a missing file is not_found, a directory invalid_params', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rp-core-read-trace-'));
    try {
      expect(readTraceFile(join(dir, 'nope.json'))).toMatchObject({ ok: false, code: 'not_found' });
      expect(readTraceFile(dir)).toMatchObject({ ok: false, code: 'invalid_params' });
      const file = join(dir, 't.json');
      writeFileSync(file, readFileSync(EXAMPLE));
      expect(readTraceFile(file).ok).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
