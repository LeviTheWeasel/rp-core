// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Every conformance case of the vendored MORS tests (test/fixtures/mors/tests/preset/cases, format
// `mors.preset.case` 0.1 per tests/FORMAT.md; MORS main c7b9747 with the Preset revision 7/8 cases of MORS tests-rev7
// 61d770d and its review fixes c96a626, see test/fixtures/mors/VENDOR.md; lead's note D-277,
// D-280) runs
// with rp-core's default hooks and matches its `expect`. The comparison rules these cases rely on are pinned here too: `reading` annotations on
// expected items and the top-level `readings` map are never compared, an expected `commit.capture_error` is compared
// on the fields it lists (§9.4 step 3, D-274), a diagnostic's `pos` on each member it lists, and a preset refused at load is
// a result whose load diagnostics are compared (further `schema` diagnostics not extra: tests/FORMAT.md).
//
// KNOWN lists the case pointers whose vendored expectation rp-core knowingly does not meet. A difference is
// "covered" by an entry when its path equals the entry's pointer or lies under it; any uncovered difference fails,
// and every entry must still differ (the test asserts it), so one that starts passing is noticed. Each entry names
// the decision and why the expectation is stale. The list is empty: no vendored case contradicts Preset 0.1
// revision 8 (105 cases: MORS main c7b9747's 89, the eight budget cases of §8.3 included, seven of them with the
// history removed as one range, and the 16 of tests-rev7: eleven budget cases, three duplicate-source cases, a refused
// file and a duplicate variable), and every case passes.

import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareCase, readCaseFile, runCase, runCaseFile, validateCase, type CaseDocument } from '../../src/mors/preset/case.ts';

const CASES = join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'preset', 'cases');
const FILES = readdirSync(CASES)
  .filter((f) => f.endsWith('.case.json'))
  .sort();

type Known = { file: string; pointer: string; decision: string; why: string };

/** Case pointers known to differ from the vendored expectation (see the header). */
const KNOWN: Known[] = [];

const covers = (k: Known, path: string): boolean => path === k.pointer || path.startsWith(`${k.pointer}/`);

/** The difference paths no KNOWN entry of this file covers. */
const uncovered = (file: string, paths: string[]): string[] => paths.filter((p) => !KNOWN.some((k) => k.file === file && covers(k, p)));

describe('conformance cases', () => {
  test('the directory holds Lantern and the other cases', () => {
    expect(FILES).toContain('lantern.case.json');
    expect(FILES).toContain('wharf-lore-slots.case.json');
    expect(FILES).toContain('wharf-note-off.case.json');
    expect(FILES.length).toBeGreaterThanOrEqual(105);
  });

  test('every KNOWN entry names a vendored case', () => {
    expect(KNOWN.filter((k) => !FILES.includes(k.file))).toEqual([]);
  });

  for (const f of FILES) {
    test(`${f} passes (apart from KNOWN pointers)`, async () => {
      const r = await runCaseFile(join(CASES, f));
      expect(r.errors).toEqual([]);
      expect(r.doc!.expect).toBeDefined();
      const paths = (r.differences ?? []).map((d) => d.path);
      expect(uncovered(f, paths)).toEqual([]);
      expect(r.run!.notRun).toEqual([]);
      // Every entry must still differ: one that starts passing is noticed.
      const passing = KNOWN.filter((k) => k.file === f && !paths.some((p) => covers(k, p)));
      expect(passing.map((k) => `${k.pointer} (${k.decision})`)).toEqual([]);
    });

    test(`${f} discriminates: a changed expected message is a difference`, async () => {
      const { doc } = readCaseFile(join(CASES, f));
      const exp = structuredClone(doc!.expect!);
      if (!exp.messages || exp.messages.length === 0) return;
      exp.messages[0] = { ...exp.messages[0]!, content: `${exp.messages[0]!.content}#` };
      const run = await runCase(doc!, { baseDir: CASES });
      const paths = compareCase(exp, run).map((d) => d.path);
      expect(paths).toContain('/messages/0');
      expect(uncovered(f, paths.filter((p) => p !== '/messages/0'))).toEqual([]);
    });
  }
});

describe('comparison rules the cases rely on', () => {
  const lantern = (): CaseDocument => readCaseFile(join(CASES, 'lantern.case.json')).doc!;

  test('a `reading` on an expected item is an annotation, never compared', async () => {
    const doc = lantern();
    const run = await runCase(doc, { baseDir: CASES });
    const exp = structuredClone(doc.expect!);
    exp.blocks = exp.blocks!.map((b) => ({ ...b, reading: 'why' }));
    exp.draws = exp.draws!.map((d) => ({ ...d, reading: 'why' }));
    exp.diagnostics = [];
    expect(uncovered('lantern.case.json', compareCase(exp, run).map((d) => d.path))).toEqual([]);
    // Any other unknown field is still compared.
    exp.draws = exp.draws.map((d) => ({ ...d, note: 'x' }));
    expect(uncovered('lantern.case.json', compareCase(exp, run).map((d) => d.path))).toEqual(['/draws/0/note', '/draws/1/note']);
  });

  test('a top-level `readings` map must be an object of strings', () => {
    const doc = lantern() as unknown as Record<string, unknown>;
    expect(validateCase({ ...doc, readings: { '/expect/stored': 'D-274' } })).toEqual([]);
    expect(validateCase({ ...doc, readings: { '/expect/stored': 3 } }).map((e) => e.path)).toEqual(['/readings']);
    expect(validateCase({ ...doc, readings: ['x'] }).map((e) => e.path)).toEqual(['/readings']);
  });

  test('an expected commit.capture_error is compared on its listed fields; without it, the commit must carry none', async () => {
    const doc = JSON.parse(readFileSync(join(CASES, 'ledger-state.case.json'), 'utf8')) as CaseDocument;
    const run = await runCase(doc, { baseDir: CASES });
    const exp = structuredClone(doc.expect!);
    const commit = exp.commit as Record<string, unknown>;
    const paths = (): string[] => uncovered('ledger-state.case.json', compareCase(exp, run).map((d) => d.path));
    expect(paths()).toEqual([]);
    // A wrong listed field is reported at its own path.
    commit.capture_error = { capture: 'coins', reason: 'not_a_list' };
    expect(paths()).toEqual(['/commit/capture_error/capture']);
    // Left out, the run's capture_error makes the commit differ (JSON equality).
    delete commit.capture_error;
    expect(paths()).toEqual(['/commit']);
  });

  test('a diagnostic `pos` listed as {line, col} is compared on line and col only', async () => {
    const doc = JSON.parse(readFileSync(join(CASES, 'buoy-requires-01.case.json'), 'utf8')) as CaseDocument;
    const run = await runCase(doc, { baseDir: CASES });
    const exp = structuredClone(doc.expect!);
    const paths = (): string[] => uncovered('buoy-requires-01.case.json', compareCase(exp, run).map((d) => d.path));
    expect(paths()).toEqual([]);
    expect(run.diagnostics.find((d) => d.id === 'tag_bad')?.pos).toEqual({ line: 1, col: 6, offset: 5 });
    // A wrong column is a difference (the item no longer matches, and the run's diagnostic is then extra).
    const tag = exp.diagnostics!.find((d) => d.id === 'tag_bad') as Record<string, unknown>;
    tag.pos = { line: 1, col: 7 };
    expect(paths()).toEqual(['/diagnostics', '/diagnostics']);
  });

  test('a listed pos compares on each member it lists, offset included (FORMAT c9710e5)', async () => {
    // FORMAT: `pos` is `{line, col, offset}` as Preset §14 defines them; each member compares when listed. This
    // reverses rp-core's earlier comparison of line and col only (the ARCHITECTURE note on `offset`).
    const doc = JSON.parse(readFileSync(join(CASES, 'tally-multi-01.case.json'), 'utf8')) as CaseDocument;
    const r = await runCaseFile(join(CASES, 'tally-multi-01.case.json'));
    expect(r.differences).toEqual([]);
    const run = r.run!;
    const withPos = (pos: Array<Record<string, number>>): CaseDocument['expect'] => {
      const exp = structuredClone(doc.expect!);
      (exp.diagnostics as Array<Record<string, unknown>>).forEach((d, i) => (d.pos = pos[i]));
      return exp;
    };
    // `eq` and `ne` point at the operator at column 11 (offset 10), `rev` at column 8 (offset 7).
    expect(compareCase(withPos([{ line: 1, col: 11 }, { line: 1, col: 11 }, { line: 1, col: 8 }])!, run)).toEqual([]);
    expect(compareCase(withPos([{ line: 1, col: 11, offset: 10 }, { line: 1, col: 11, offset: 10 }, { line: 1, col: 8, offset: 7 }])!, run)).toEqual([]);
    expect(compareCase(withPos([{ offset: 10 }, { col: 11 }, { line: 1 }])!, run)).toEqual([]);
    // A wrong offset alone is a difference (the item is unmatched, and the run's diagnostic is then extra).
    expect(compareCase(withPos([{ line: 1, col: 11, offset: 9 }, { line: 1, col: 11 }, { line: 1, col: 8 }])!, run).map((d) => d.path)).toEqual(['/diagnostics', '/diagnostics']);
  });

  test('a preset refused at load is a result: its load diagnostics are compared', async () => {
    const doc = JSON.parse(readFileSync(join(CASES, 'gate-schema-01.case.json'), 'utf8')) as CaseDocument;
    const r = await runCaseFile(join(CASES, 'gate-schema-01.case.json'));
    expect(r.errors).toEqual([]);
    expect(r.run!.refused).toBe(true);
    expect(r.run!.assembly).toBeUndefined();
    expect(r.differences).toEqual([]);
    // rp-core reports this one violation as a `oneOf` summary plus the closest shape's detail: two `schema` items,
    // one listed; the other is not extra (FORMAT, adopted at MORS ff1831c from rp-core's 2026-12-23 proposal).
    expect(r.run!.diagnostics.map((d) => [d.code, d.data?.check])).toEqual([
      ['preset.invalid', 'schema'],
      ['preset.invalid', 'schema'],
    ]);
    const run = r.run!;
    const exp = structuredClone(doc.expect!);
    // Another listed expectation is a difference: nothing was assembled.
    exp.messages = [];
    expect(compareCase(exp, run).map((d) => d.path)).toEqual(['/messages']);
    delete exp.messages;
    // A wrong check, or no `schema` item listed, fails: the run's diagnostics are then unmatched and extra.
    exp.diagnostics = [{ code: 'preset.invalid', data: { check: 'number_range' } }];
    expect(compareCase(exp, run).map((d) => d.path)).toEqual(['/diagnostics', '/diagnostics', '/diagnostics']);
    exp.diagnostics = [];
    expect(compareCase(exp, run).map((d) => d.path)).toEqual(['/diagnostics', '/diagnostics']);
  });
});
