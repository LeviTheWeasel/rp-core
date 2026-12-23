// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Every conformance case of the vendored MORS tests (test/fixtures/mors/tests/preset/cases, format
// `mors.preset.case` 0.1 per tests/FORMAT.md, MORS 7d8c3aa; see test/fixtures/mors/VENDOR.md; lead's note D-277,
// D-280) runs with rp-core's default hooks and matches its `expect`. The comparison rules these cases rely on are
// pinned here too: `reading` annotations on expected items and the top-level `readings` map are never compared, and
// an expected `commit.capture_error` is compared on the fields it lists (§9.4 step 3, D-274).
//
// KNOWN lists case pointers whose result is known to differ from the vendored expectation after the 2026-12-23
// revision. A difference is "covered" by an entry when its path equals the entry's pointer or lies under it; any
// uncovered difference fails. Each entry names the decision and a state:
// - 'stale': the vendored expectation is stale (MORS tests/README.md "Status: expectations partly stale", plus the
//   pointers the rev2 findings add); the case must differ under the pointer (the test asserts it), so one that starts
//   passing is noticed;
// - 'pending-behaviour': stale too, but rp-core's behaviour change for that decision has not landed yet, so the old
//   expectation may still pass; either result is accepted until the entry is re-checked and set to 'stale';
// - 'rp-core-behind': the vendored expectation is current (MORS already updated it) and rp-core has not caught up
//   yet; either result is accepted, and the entry is deleted once the case passes there.
// The list is emptied when the regenerated tests are re-vendored from MORS (branch tests-rev2).

import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareCase, readCaseFile, runCase, runCaseFile, validateCase, type CaseDocument } from '../../src/mors/preset/case.ts';

const CASES = join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'preset', 'cases');
const FILES = readdirSync(CASES)
  .filter((f) => f.endsWith('.case.json'))
  .sort();

type Known = { file: string; pointer: string; decision: string; state: 'stale' | 'pending-behaviour' | 'rp-core-behind' };

/** Case pointers known to differ from the vendored expectation (see the header). */
const KNOWN: Known[] = [
  // AS1: a source block with empty text is `source_empty`; MORS updated these, rp-core still says `empty`.
  { file: 'ferry-options.case.json', pointer: '/blocks/lore_before/reason', decision: 'AS1', state: 'rp-core-behind' },
  { file: 'ferry-options.case.json', pointer: '/blocks/lore_after/reason', decision: 'AS1', state: 'rp-core-behind' },
  { file: 'lantern.case.json', pointer: '/blocks/lore_after/reason', decision: 'AS1', state: 'rp-core-behind' },
  { file: 'ledger-continue.case.json', pointer: '/blocks/lore_after/reason', decision: 'AS1', state: 'rp-core-behind' },
  { file: 'ledger-state.case.json', pointer: '/blocks/lore_after/reason', decision: 'AS1', state: 'rp-core-behind' },
  { file: 'signpost-transforms.case.json', pointer: '/blocks/lore_after/reason', decision: 'AS1', state: 'rp-core-behind' },
  { file: 'tinker-logic.case.json', pointer: '/blocks/lore_before/reason', decision: 'AS1', state: 'rp-core-behind' },
  { file: 'tinker-logic.case.json', pointer: '/blocks/lore_after/reason', decision: 'AS1', state: 'rp-core-behind' },
  // Stale expectations.
  { file: 'tinker-logic.case.json', pointer: '/messages/1', decision: 'G1', state: 'pending-behaviour' },
  { file: 'lighthouse-layout.case.json', pointer: '/messages', decision: 'AS2', state: 'pending-behaviour' },
  { file: 'lighthouse-layout.case.json', pointer: '/blocks/memory_wrap', decision: 'AS2', state: 'pending-behaviour' },
  { file: 'ledger-state.case.json', pointer: '/stored', decision: 'ST4b', state: 'pending-behaviour' },
  { file: 'ledger-continue.case.json', pointer: '/snapshot', decision: 'ST8', state: 'pending-behaviour' },
  { file: 'ledger-continue.case.json', pointer: '/messages/0', decision: 'ST8', state: 'pending-behaviour' },
  { file: 'ledger-continue.case.json', pointer: '/draws', decision: 'ST8', state: 'pending-behaviour' },
  { file: 'ledger-continue.case.json', pointer: '/staged', decision: 'ST8', state: 'pending-behaviour' },
  { file: 'ledger-continue.case.json', pointer: '/commit', decision: 'ST8', state: 'pending-behaviour' },
  { file: 'ledger-continue.case.json', pointer: '/state_after', decision: 'ST8', state: 'pending-behaviour' },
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
      // A 'stale' entry must still differ: one that starts passing is noticed.
      const passing = KNOWN.filter((k) => k.file === f && k.state === 'stale' && !paths.some((p) => covers(k, p)));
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
