// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Every conformance case in test/fixtures/mors-preset/cases (format `mors.preset.case` 0.1, lead's note D-277, D-280)
// runs with rp-core's default hooks and matches its `expect`. The cases other than Lantern were derived by hand from
// the MORS Preset v0 spec text by authors who did not run rp-core; every difference found on the first comparison was
// adjudicated by the spec (§4–§10, §14) and the note (D-272…D-276), and recorded with the case. The comparison rules
// these cases rely on are pinned here too: `reading` annotations on expected items and the top-level `readings` map
// are never compared, and an expected `commit.capture_error` is compared on the fields it lists (§9.4 step 3, D-274).

import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareCase, readCaseFile, runCase, runCaseFile, validateCase, type CaseDocument } from '../../src/mors/preset/case.ts';

const CASES = join(import.meta.dir, '..', 'fixtures', 'mors-preset', 'cases');
const FILES = readdirSync(CASES)
  .filter((f) => f.endsWith('.case.json'))
  .sort();

describe('conformance cases', () => {
  test('the directory holds Lantern and the hand-derived cases', () => {
    expect(FILES).toContain('lantern.case.json');
    expect(FILES.length).toBeGreaterThanOrEqual(7);
  });

  for (const f of FILES) {
    test(`${f} passes`, async () => {
      const r = await runCaseFile(join(CASES, f));
      expect(r.errors).toEqual([]);
      expect(r.doc!.expect).toBeDefined();
      expect(r.differences).toEqual([]);
      expect(r.run!.notRun).toEqual([]);
    });

    test(`${f} discriminates: a changed expected message is a difference`, async () => {
      const { doc } = readCaseFile(join(CASES, f));
      const exp = structuredClone(doc!.expect!);
      if (!exp.messages || exp.messages.length === 0) return;
      exp.messages[0] = { ...exp.messages[0]!, content: `${exp.messages[0]!.content}#` };
      const run = await runCase(doc!, { baseDir: CASES });
      expect(compareCase(exp, run).map((d) => d.path)).toEqual(['/messages/0']);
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
    expect(compareCase(exp, run)).toEqual([]);
    // Any other unknown field is still compared.
    exp.draws = exp.draws.map((d) => ({ ...d, note: 'x' }));
    expect(compareCase(exp, run).map((d) => d.path)).toEqual(['/draws/0/note', '/draws/1/note']);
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
    expect(compareCase(exp, run)).toEqual([]);
    // A wrong listed field is reported at its own path.
    commit.capture_error = { capture: 'coins', reason: 'not_a_list' };
    expect(compareCase(exp, run).map((d) => d.path)).toEqual(['/commit/capture_error/capture']);
    // Left out, the run's capture_error makes the commit differ (JSON equality).
    delete commit.capture_error;
    expect(compareCase(exp, run).map((d) => d.path)).toEqual(['/commit']);
  });
});
