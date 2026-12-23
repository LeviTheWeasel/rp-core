// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Every conformance case of the vendored MORS tests (test/fixtures/mors/tests/preset/cases, format
// `mors.preset.case` 0.1 per tests/FORMAT.md, MORS 7d8c3aa; see test/fixtures/mors/VENDOR.md; lead's note D-277,
// D-280) runs with rp-core's default hooks and matches its `expect`. The comparison rules these cases rely on are
// pinned here too: `reading` annotations on expected items and the top-level `readings` map are never compared, and
// an expected `commit.capture_error` is compared on the fields it lists (§9.4 step 3, D-274).
//
// KNOWN lists the case pointers whose vendored expectation the 2026-12-23 revision (MORS 7d8c3aa) decided
// differently: the cases MORS tests/README.md lists as stale ("Status: expectations partly stale"), at the pointers
// rp-core now differs. A difference is "covered" by an entry when its path equals the entry's pointer or lies under
// it; any uncovered difference fails, and every entry must still differ (the test asserts it), so one that starts
// passing is noticed. Each entry names the decision and why the expectation is stale. The list is emptied when the
// regenerated tests are re-vendored from MORS (branch tests-rev2).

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
const KNOWN: Known[] = [
  { file: 'tinker-logic.case.json', pointer: '/messages/1', decision: 'G1', why: '§7.1: the block {{/set}} line is standalone, so the blank line after "- 2" goes' },
  { file: 'lighthouse-layout.case.json', pointer: '/messages', decision: 'AS2', why: '§6.1: the whitespace-only memory source is empty, so message 4 "Memory: [   ]" goes (20 → 19)' },
  { file: 'lighthouse-layout.case.json', pointer: '/blocks/memory_wrap', decision: 'AS2', why: '§6.1: memory_wrap is `source_empty`, not a laid-out block' },
  { file: 'ledger-state.case.json', pointer: '/stored', decision: 'ST4b', why: '§9.4: a failed capture set strips nothing; stored is the stored transforms over raw R' },
  { file: 'ledger-continue.case.json', pointer: '/snapshot', decision: 'ST8', why: '§9.4: the continue snapshot is baseline + the target\'s template part and picks' },
  { file: 'ledger-continue.case.json', pointer: '/messages/0', decision: 'ST8', why: '§9.4: the kept picks (Sef, fog) and visit 1 show in the main block' },
  { file: 'ledger-continue.case.json', pointer: '/draws', decision: 'ST8', why: '§9.4: the target\'s picks are kept, so pick() draws nothing' },
  { file: 'ledger-continue.case.json', pointer: '/staged', decision: 'ST8', why: '§9.4: nothing new is staged when the picks are kept' },
  { file: 'ledger-continue.case.json', pointer: '/commit', decision: 'ST8', why: '§9.4: the commit keeps the target\'s template part and picks; captures re-run' },
  { file: 'ledger-continue.case.json', pointer: '/state_after', decision: 'ST8', why: '§9.4: state after follows the kept template part and picks' },
];

const covers = (k: Known, path: string): boolean => path === k.pointer || path.startsWith(`${k.pointer}/`);

/** The difference paths no KNOWN entry of this file covers. */
const uncovered = (file: string, paths: string[]): string[] => paths.filter((p) => !KNOWN.some((k) => k.file === file && covers(k, p)));

describe('conformance cases', () => {
  test('the directory holds Lantern and the other cases', () => {
    expect(FILES).toContain('lantern.case.json');
    expect(FILES.length).toBeGreaterThanOrEqual(7);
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
});
