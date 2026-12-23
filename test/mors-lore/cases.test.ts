// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 conformance cases (`mors.lore.case`) through rp-core's SillyTavern-mode lore engine
// (src/mors/lore/case.ts, test tooling; lead's ruling "Portable mode", option D). The cases are read from the
// vendored test/fixtures/mors/tests/lore when it exists, else from $MORS_LORE_DIR (a MORS checkout's tests/lore);
// without either, only the inline tests below run.
//
// - native:sillytavern cases are snapshots of the engine rp-core follows: they must pass, except the pointers in
//   KNOWN (rp-core's named deviations from that engine, test/golden/st/README.md).
// - portable cases: rp-core has no portable evaluator, so each one either runs (and, once it has expectations,
//   matches them apart from KNOWN pointers) or is unsupported, and then it is listed in UNSUPPORTED with the feature
//   the engine lacks. As with KNOWN_STALE elsewhere, every KNOWN pointer must still differ and every UNSUPPORTED case
//   must still be unsupported, so drift is noticed.

import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { compareLoreCase, runLoreCase, runLoreCaseFile, type LoreActual, type LoreCaseDocument } from '../../src/mors/lore/case.ts';

const VENDORED = join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'lore');
const DIR = existsSync(VENDORED) ? VENDORED : process.env.MORS_LORE_DIR;
const walk = (p: string): string[] =>
  statSync(p).isDirectory() ? readdirSync(p).sort().flatMap((n) => walk(join(p, n))) : p.endsWith('.case.json') ? [p] : [];
const FILES = DIR && existsSync(DIR) ? walk(DIR) : [];

type Known = { id: string; pointer: string; why: string };

/** Case pointers rp-core knowingly does not meet. */
const KNOWN: Known[] = [
  ...['/expect/by_slot/before_character', '/expect/texts/before_character', '/expect/decisions/4'].map((pointer) => ({
    id: 'st-wi-keys-01',
    pointer,
    why: 'G-4 (D-46): the captured engine fires `мир` inside `мирный` (ASCII word boundary, Annex A); rp-core treats Cyrillic letters as word characters, so world/5 stops at match',
  })),
];

/** Portable cases rp-core's engine cannot represent, with the feature it lacks (the adapter's reasons say which entries). */
const UNSUPPORTED: Record<string, string> = {
  'lore-boundary-cyrillic-01': 'prefix keys (§6.1)',
  'lore-budget-book-01': 'per-book budgets (§6 step 8)',
  'lore-budget-exempt-01': 'priority, max_entries',
  'lore-budget-exempt-02': 'priority',
  'lore-budget-merged-01': 'per-book budgets, priority, max_entries',
  'lore-filter-order-01': 'greetings, window.max_messages',
  'lore-greetings-01': 'greetings',
  'lore-group-multi-01': 'group select order',
  'lore-group-order-01': 'group select order',
  'lore-group-score-01': 'group select score',
  'lore-namespace-01': 'tag triggers, emits',
  'lore-prefix-01': 'prefix keys (§6.1)',
  'lore-recursion-0-tags-01': 'tag triggers, emits',
  'lore-recursion-2-01': 'max_recursion 2 (the engine has 0 or 3 loops)',
  'lore-retrieval-01': 'retrieval evidence (§6.3)',
  'lore-scan-01': 'extra scan sources, include_names per entry',
  'lore-static-duplicate-01': 'duplicate ids (one key per entry in the engine)',
  'lore-static-window-01': 'window.max_messages',
  'lore-tags-01': 'tag triggers, emits, max_recursion 2',
  'lore-unsupported-01': 'tag triggers, emits',
  'lore-window-01': 'window.max_messages',
};

const covers = (k: Known, path: string): boolean => path === k.pointer || path.startsWith(`${k.pointer}/`);

describe.skipIf(FILES.length === 0)('MORS lore cases', () => {
  const ids = new Set<string>();
  for (const f of FILES) {
    const r = runLoreCaseFile(f);
    const id = r.doc?.id ?? f;
    ids.add(id);
    test(`${id}`, () => {
      expect(r.errors).toEqual([]);
      const native = (r.doc!.policy ?? 'portable').startsWith('native:sillytavern@');
      if (r.run!.status === 'unsupported') {
        expect(native ? 'native case unsupported' : UNSUPPORTED[id] ? 'listed' : `unlisted: ${r.run!.reasons.join('; ')}`).toBe('listed');
        expect(r.run!.reasons.length).toBeGreaterThan(0);
        return;
      }
      expect(r.run!.status).toBe('ran');
      expect(UNSUPPORTED[id] ? `${id} now runs` : 'ok').toBe('ok');
      if (native) expect(r.differences).toBeDefined();
      const paths = (r.differences ?? []).map((d) => d.path);
      expect(paths.filter((p) => !KNOWN.some((k) => k.id === id && covers(k, p)))).toEqual([]);
      expect(KNOWN.filter((k) => k.id === id && !paths.some((p) => covers(k, p))).map((k) => k.pointer)).toEqual([]);
    });
  }
  test('every KNOWN and UNSUPPORTED entry names a case that exists', () => {
    expect([...KNOWN.map((k) => k.id), ...Object.keys(UNSUPPORTED)].filter((id) => !ids.has(id))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------- inline

const entry = (id: string, keys: string[], extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  content: `${id.toUpperCase()} text.`,
  activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys }] },
  ...extra,
});
const caseOf = (entries: Record<string, unknown>[], more: Partial<LoreCaseDocument> = {}): LoreCaseDocument => ({
  format: 'mors.lore.case',
  version: '0.1',
  id: 'inline-01',
  profile: 'extended',
  books: [{ binding: 'town', kind: 'character', rank: 2, book: { inline: { format: 'mors.lore', version: '0.1', book: { name: 'Town' }, entries } } }],
  chat: [
    { id: 'm0', name: 'Mara', role: 'assistant', text: 'The quay is wet.' },
    { id: 'm1', name: 'Pell', role: 'user', text: 'I walk to the mill and the bell tower.' },
  ],
  ...more,
});
const ran = (doc: LoreCaseDocument): LoreActual => {
  const r = runLoreCase(doc, import.meta.dir);
  if (r.status !== 'ran') throw new Error(JSON.stringify(r));
  return r.actual;
};

describe('lore case adapter', () => {
  test('maps slots, depth and outlets; an unplaced outlet stops at placement; refs are binding/entry', () => {
    const a = ran(
      caseOf(
        [
          entry('mill', ['mill']),
          entry('bell', ['bell'], { placement: { slot: 'at_depth', depth: 1, role: 'user' } }),
          entry('cellar', ['quay'], { placement: { slot: 'named', name: 'cellar' } }),
          entry('far', ['nowhere']),
        ],
        { placed: { outlets: [] } },
      ),
    );
    expect(a.by_slot).toEqual({ after_character: ['town/mill'], 'at_depth:1:user': ['town/bell'] });
    expect(a.texts['after_character']).toBe('MILL text.');
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x]));
    expect(d['town/cellar']).toMatchObject({ result: 'stopped', stage: 'placement', reason: 'unbound_outlet' });
    expect(d['town/far']).toMatchObject({ result: 'stopped', stage: 'match', reason: 'no_key_match' });
    expect(d['town/mill']).toMatchObject({ result: 'delivered', via: 'key', cost: { units: 3 } });
  });

  test('fixed costs are charged per entry, joiners free, under the engine\'s strict budget check', () => {
    const doc = caseOf([entry('mill', ['mill'], { order: 300 }), entry('bell', ['bell'], { order: 200 }), entry('quay', ['quay'], { order: 100 })], {
      cost: { kind: 'fixed', costs: { 'town/mill': 100, 'town/bell': 100, 'town/quay': 100 } },
      budget: { tokens: 250 },
    });
    const a = ran(doc);
    expect(a.budget_used).toBe(200);
    expect(a.decisions.find((x) => x.entry === 'town/quay')).toMatchObject({ stage: 'admission', reason: 'budget_cut' });
  });

  test('features the engine lacks make the case unsupported, with the entries named', () => {
    const r = runLoreCase(caseOf([entry('mill', [{ text: 'mil', prefix: true } as unknown as string])]), import.meta.dir);
    expect(r).toEqual({ status: 'unsupported', reasons: ['prefix keys (Lore §6.1): town/mill'] });
    expect(runLoreCase(caseOf([], { policy: 'native:other@1' }), import.meta.dir).status).toBe('skipped');
  });

  test('comparison: listed members only, decisions by entry, reading never compared, null = must not be produced', () => {
    const a = ran(caseOf([entry('mill', ['mill']), entry('bell', ['bell'])]));
    const ok = compareLoreCase(
      {
        by_slot: { after_character: a.by_slot['after_character']!, before_character: [] },
        texts: { prompt_top: '' },
        decisions: [
          { entry: 'town/bell', result: 'delivered', reading: 'anything' },
          { entry: 'town/mill', result: 'delivered', group: null },
        ],
        rolls: [{ address: ['prob', 'town', 'mill', '0'], u: null }],
        passes: a.passes,
        diagnostics: [],
      },
      a,
    );
    expect(ok).toEqual([]);
    const bad = compareLoreCase({ decisions: [{ entry: 'town/mill', result: 'stopped' }, { entry: 'town/none' }], by_slot: { 'named:x': ['town/mill'] } }, a);
    expect(bad.map((d) => d.path)).toEqual(['/expect/by_slot/named:x', '/expect/decisions/0/result', '/expect/decisions/1']);
  });
});
