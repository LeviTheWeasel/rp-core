// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Acceptance 3 (D-255): the SillyTavern golden cases. Each case ends on a pending user message, so the
// turn it captures is the next reply: its request is assembled with explain, shaped as the golden
// harness shapes it, and turned into a trace turn by the builder the CLI uses. Then, against what
// SillyTavern sent (expected.json), after the normalisation st-golden.test.ts applies (G-1 example
// runs as one message, G-3 same-role in-chat inserts merged, G-4's ASCII-boundary hit dropped):
// - every delivery's joined text (its entries' texts, '\n'-joined) occurs in the expected message
//   that delivery names (`message`, rp-core's shaped list, mapped through the G-3 merge);
// - the delivered refs are exactly the entries whose text the expected request carries, apart from
//   G-2 (plain-text example lore, which ST drops and rp-core sends under the marker).
import { describe, expect, test } from 'bun:test';
import { buildTrace, buildTraceTurn, traceBooks } from '../../src/explain/build.ts';
import { traceProducer } from '../../src/explain/producer.ts';
import type { TraceDecision, TraceTurn } from '../../src/explain/types.ts';
import { assemble, budgetUnits } from '../../src/prompt/assemble.ts';
import { DEFAULT_NOTE_DEPTH, DEFAULT_NOTE_ROLE, loreSources } from '../../src/prompt/assemble/lore.ts';
import { O200K_COUNTER } from '../../src/prompt/tokens.ts';
import { CASES, runCase, textOf, type GoldenRun, type Row } from '../golden/run.ts';
import { validateTrace } from './schema-helper.ts';

const EXAMPLE_MARKER = '[Example Chat]';
/** G-4 (case 03): the line ST sends for its ASCII-boundary hit, which rp-core's Unicode boundary does not fire. */
const G4_LINE = 'KEY мир (whole word; text has мирный).';

const dropLine = (text: string, line: string): string =>
  text
    .split('\n')
    .filter((l) => l !== line)
    .join('\n');

/** ST's request as st-golden.test.ts normalises it (G-1, G-4). */
function stRows(run: GoldenRun): Row[] {
  const { character, persona } = run.c;
  const out: Row[] = [];
  let examples: string[] | null = null;
  const flush = (): void => {
    if (examples) out.push({ role: 'system', content: examples.join('\n') });
    examples = null;
  };
  for (const m of run.c.expected.messages) {
    const isMarker = m.role === 'system' && !m.name && m.content === EXAMPLE_MARKER;
    if (isMarker || m.name === 'example_user' || m.name === 'example_assistant') {
      examples ??= [];
      examples.push(isMarker ? EXAMPLE_MARKER : `${m.name === 'example_user' ? persona.name : character.name}: ${m.content}`);
      continue;
    }
    flush();
    out.push({ role: m.role, content: run.c.name === '03-wi-keys' ? dropLine(m.content, G4_LINE) : m.content });
  }
  flush();
  return out;
}

const isExtensionPrompt = (src: string | undefined): boolean => src === 'author_note' || src === 'card_depth' || (src ?? '').startsWith('lore:');

/** The G-2 entries: example-positioned lore without speaker lines (ST drops their text). */
function g2Entries(run: GoldenRun): Set<string> {
  return new Set(
    (run.c.world?.entries ?? [])
      .filter((e) => (e.position === 'examples_before' || e.position === 'examples_after') && !/^[^:\n]+:/m.test(e.content))
      .map((e) => e.id),
  );
}

/**
 * rp-core's request as st-golden.test.ts normalises it (G-2 lines dropped, G-3 merges), and for each
 * shaped message the row it went into: a delivery's `message` indexes the shaped list.
 */
function rpRows(run: GoldenRun): { rows: Row[]; rowOf: number[] } {
  const g2 = g2Entries(run);
  const plainExampleLore = new Set(
    run.result.trace.lore.fired.filter((f) => g2.has(f.id)).map((f) => run.c.world!.entries.find((e) => e.id === f.id)!.content),
  );
  const rows: Row[] = [];
  const rowOf: number[] = [];
  const msgs = run.messages;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]!;
    if (m.placement === 'inline' && isExtensionPrompt(m.src)) {
      const group = [m];
      rowOf[i] = rows.length;
      while (i + 1 < msgs.length && msgs[i + 1]!.placement === 'inline' && isExtensionPrompt(msgs[i + 1]!.src) && msgs[i + 1]!.role === m.role) {
        group.push(msgs[++i]!);
        rowOf[i] = rows.length;
      }
      rows.push({ role: m.role, content: group.map((g) => textOf(g)).join('\n') });
      continue;
    }
    let content = textOf(m);
    if (content.startsWith(EXAMPLE_MARKER)) {
      content = content
        .split('\n')
        .filter((line) => !plainExampleLore.has(line))
        .join('\n');
    }
    rowOf[i] = rows.length;
    rows.push({ role: m.role, content });
  }
  return { rows, rowOf };
}

/** The pending turn of a golden case, explained (with text, to join the deliveries). */
function explained(run: GoldenRun): TraceTurn {
  const asm = assemble({ ...run.input, explain: true });
  if (!asm.ok) throw new Error(`${run.c.name}: ${asm.message}`);
  // Explain changes nothing that is sent: the golden harness shaped these same messages.
  expect(JSON.stringify(asm.messages)).toBe(JSON.stringify(run.result.messages));
  const sources = loreSources(run.input.cast, run.input.lorebooks);
  const factor = asm.loreUse?.factor ?? 1;
  const turn = buildTraceTurn({
    index: run.c.chat.messages.length,
    chatLength: run.c.chat.messages.length,
    generation: 'preview',
    seed: run.input.seed,
    sources,
    verdicts: asm.verdicts ?? [],
    ...(asm.lorePasses !== undefined ? { passes: asm.lorePasses } : {}),
    fired: asm.loreFired ?? [],
    ...(asm.trace.lore.unsent ? { unsent: asm.trace.lore.unsent } : {}),
    destinations: asm.loreDestinations ?? [],
    srcs: run.messages.map((m) => m.src),
    note: { depth: run.input.authorNote?.depth ?? DEFAULT_NOTE_DEPTH, role: run.input.authorNote?.role ?? DEFAULT_NOTE_ROLE },
    budget: { limit: asm.trace.lore.budget, used: asm.loreUse?.used ?? 0 },
    units: (text) => budgetUnits(text, O200K_COUNTER, factor),
    withText: true,
  });
  const doc = buildTrace(
    traceProducer(),
    { mode: 'preview', seed: String(run.input.seed), books: traceBooks(sources, asm.trace.loreHashes), cost: { method: 'tokenizer', tokenizer: 'o200k' }, includes_text: true },
    [turn],
  );
  expect(validateTrace(doc)).toEqual([]);
  return turn;
}

const LORE_CASES = CASES.filter((name) => runCase(name).c.world !== undefined);

describe('acceptance 3: the golden cases, explained', () => {
  test('the cases with lore are the ones expected', () => {
    expect(LORE_CASES).toEqual(['02-wi-positions', '03-wi-keys', '04-wi-budget', '05-wi-recursion', '06-depth-sources']);
  });

  for (const name of LORE_CASES) {
    test(`${name}: each delivery's text is in the expected message it names; delivered = what ST carries`, () => {
      const run = runCase(name);
      const turn = explained(run);
      const st = stRows(run);
      const rp = rpRows(run);
      // The mapping below is only meaningful while the golden comparison itself holds.
      expect(rp.rows).toEqual(st);

      const byRef = new Map<string, TraceDecision>(turn.entries.map((d) => [`${d.ref.binding}:${d.ref.entry}`, d]));
      const g2 = g2Entries(run);
      expect(turn.deliveries.length).toBeGreaterThan(0);
      for (const dl of turn.deliveries) {
        expect(dl.message).toBeDefined();
        const joined = dl.entries.map((r) => byRef.get(`${r.binding}:${r.entry}`)!.text!).join('\n');
        const row = st[rp.rowOf[dl.message!]!]!;
        if (dl.entries.every((r) => g2.has(r.entry))) {
          // G-2: ST keeps the marker and drops the text; rp-core's shaped message has it.
          expect(row.content).not.toContain(joined);
          expect(textOf(run.messages[dl.message!]!)).toContain(joined);
          continue;
        }
        expect({ delivery: dl.index, row: row.content }).toEqual({ delivery: dl.index, row: expect.stringContaining(joined) });
      }

      const delivered = turn.entries.filter((d) => d.result === 'delivered').map((d) => d.ref.entry);
      const carried = run.c.world!.entries.filter((e) => e.content !== '' && st.some((r) => r.content.includes(e.content))).map((e) => e.id);
      expect(delivered.filter((id) => !g2.has(id)).sort()).toEqual([...carried].sort());
      // Every G-2 entry that fired was delivered by rp-core (and only those differ).
      expect(delivered.filter((id) => g2.has(id)).every((id) => !carried.includes(id))).toBe(true);
    });
  }

  test('the check has teeth: a delivery pointed at another message fails it', () => {
    const run = runCase('02-wi-positions');
    const turn = explained(run);
    const st = stRows(run);
    const { rowOf } = rpRows(run);
    const before = turn.deliveries.find((d) => d.at.anchor === 'before_character')!;
    const after = turn.deliveries.find((d) => d.at.anchor === 'at_depth' && d.at.depth === 1)!;
    const text = (dl: typeof before): string => dl.entries.map((r) => turn.entries.find((d) => d.ref.entry === r.entry)!.text!).join('\n');
    expect(st[rowOf[before.message!]!]!.content).toContain(text(before));
    expect(st[rowOf[after.message!]!]!.content).not.toContain(text(before));
    // Case 02 does reach the G-2 branch (both example slots) and the G-3 merge (several depth inserts in one row).
    const g2 = g2Entries(run);
    expect(turn.deliveries.filter((d) => d.entries.every((r) => g2.has(r.entry))).map((d) => d.at.anchor)).toEqual(['before_examples', 'after_examples']);
    const merged = turn.deliveries.filter((d) => d.at.anchor === 'at_depth' && d.at.depth === 0).map((d) => rowOf[d.message!]);
    expect(merged).toHaveLength(2);
    expect(new Set(merged).size).toBe(1);
  });
});
