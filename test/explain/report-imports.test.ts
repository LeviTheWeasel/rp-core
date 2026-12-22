// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The human views render a trace document alone (D-265): src/explain/report/* and
// src/explain/words.ts import nothing but each other and the trace types, never an engine module,
// so `explain --report trace.json` cannot say more than the document and works for any producer.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = join(import.meta.dir, '..', '..');
const EXPLAIN = join(ROOT, 'src', 'explain');
const REPORT = join(EXPLAIN, 'report');

/** What the views may import: themselves, the words, and the trace types (with the anchor they re-export). */
const ALLOWED = new Set(
  [
    ...readdirSync(REPORT)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => join(REPORT, f)),
    join(EXPLAIN, 'words.ts'),
    join(EXPLAIN, 'types.ts'),
    join(EXPLAIN, 'anchor.ts'),
  ].map((p) => relative(ROOT, p)),
);

function importsOf(file: string): string[] {
  const src = readFileSync(join(ROOT, file), 'utf8');
  const specs = [...src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+['"]([^'"]+)['"]/g), ...src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g), ...src.matchAll(/(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g)];
  return specs.map((m) => m[1]!);
}

test('the report and the words import no engine module', () => {
  const seen = new Set<string>();
  const queue = [...ALLOWED].filter((f) => f.includes('report/') || f.endsWith('words.ts'));
  expect(queue.length).toBeGreaterThan(5);
  while (queue.length > 0) {
    const file = queue.shift()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of importsOf(file)) {
      expect(spec.startsWith('.'), `${file} imports the package ${spec}`).toBe(true);
      const target = relative(ROOT, resolve(dirname(join(ROOT, file)), spec));
      expect(ALLOWED.has(target), `${file} imports ${target}`).toBe(true);
      queue.push(target);
    }
  }
  // types.ts and anchor.ts were walked too, and stay inside the allowed set.
  expect(seen.has(relative(ROOT, join(EXPLAIN, 'types.ts')))).toBe(true);
});
