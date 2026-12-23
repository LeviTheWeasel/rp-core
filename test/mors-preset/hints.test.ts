// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Preset 0.1 revision 4, rows E1–E3 (spec §12): `sampling.bias`, the `reasoning_effort` levels `auto`, `min` and
// `max`, and top-level `delivery` are hints. rp-core accepts them (schema, no diagnostic), keeps them as written (the
// loaded preset is the document itself; rp-core never re-serialises a preset with members dropped), and the assembled
// messages, block decisions and diagnostics are the same with or without them ("It does not change the canonical
// message list", §12).

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkPreset, loadPreset } from '../../src/mors/preset/index.ts';
import { readCaseFile, runCase, type CaseDocument } from '../../src/mors/preset/case.ts';

const MORS = join(import.meta.dir, '..', 'fixtures', 'mors');
const CASE = join(MORS, 'tests', 'preset', 'cases', 'lantern.case.json');
const LANTERN = join(MORS, 'examples', 'preset', 'lantern.json');

const lantern = (): Record<string, any> => JSON.parse(readFileSync(LANTERN, 'utf8')) as Record<string, any>;

const HINTS = {
  bias: [
    { text: ' tavern', value: -100 },
    { text: 'ale', value: 37.5 },
  ],
  delivery: { merge_system_messages: true, names_field: true },
};

const hinted = (effort: string): Record<string, any> => {
  const d = lantern();
  d.sampling = { ...d.sampling, reasoning_effort: effort, bias: HINTS.bias };
  d.delivery = HINTS.delivery;
  return d;
};

describe('revision 4 hints (E1–E3)', () => {
  test('load without a diagnostic and stay in the loaded preset as written', () => {
    const plain = checkPreset(lantern()).diagnostics;
    for (const effort of ['auto', 'min', 'max']) {
      const doc = hinted(effort);
      const before = JSON.stringify(doc);
      const load = loadPreset(doc);
      expect(load.status).toBe('loaded');
      if (load.status !== 'loaded') return;
      expect(load.diagnostics).toEqual(plain);
      expect(load.loaded.preset.sampling?.reasoning_effort).toBe(effort as never);
      expect(load.loaded.preset.sampling?.bias).toEqual(HINTS.bias);
      expect(load.loaded.preset.delivery).toEqual(HINTS.delivery);
      // Nothing in loading rewrote the document.
      expect(JSON.stringify(doc)).toBe(before);
    }
  });

  test('do not change the assembled messages, block decisions or diagnostics', async () => {
    const { doc, errors } = readCaseFile(CASE);
    expect(errors).toEqual([]);
    const run = (preset: unknown) => runCase({ ...(doc as CaseDocument), preset: { inline: preset } }, { baseDir: join(CASE, '..') });
    const base = await run(lantern());
    const withHints = await run(hinted('max'));
    expect(base.errors).toEqual([]);
    expect(withHints.errors).toEqual([]);
    expect(base.assembly?.messages.length).toBeGreaterThan(0);
    expect(withHints.assembly?.messages).toEqual(base.assembly?.messages);
    expect(withHints.assembly?.extensions['rp-core'].blocks).toEqual(base.assembly?.extensions['rp-core'].blocks);
    expect(withHints.diagnostics).toEqual(base.diagnostics);
  });
});
