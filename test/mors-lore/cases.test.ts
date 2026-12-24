// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// MORS Lore 0.1 conformance cases (`mors.lore.case`) through rp-core's SillyTavern-mode lore engine
// (src/mors/lore/case.ts, test tooling; lead's ruling "Portable mode", option D). The cases are read from the
// vendored test/fixtures/mors/tests/lore (MORS main c7b9747 with the Lore revision 5/6 fixtures of MORS tests-rev7
// 5fad9b8 and the review fixes c96a626, see test/fixtures/mors/VENDOR.md; the specs are Lore 0.1 revision 6 and
// Trace 0.2 revision 5; the Lore revision 4 fixtures of MORS tests-rev6 are on main since 1beadf3).
//
// - native:sillybunny@3021edcae cases (tests/lore/native/sillybunny/) are snapshots of the engine rp-core follows:
//   they must pass, except the pointers in KNOWN (rp-core's named deviations from that engine,
//   test/golden/st/README.md). Any other native policy (also `native:sillytavern@…`) is skipped.
// - portable cases: rp-core has no portable evaluator, so each one either runs and matches its expectations apart
//   from KNOWN pointers, or is unsupported, and then it is listed in UNSUPPORTED with the feature the engine lacks.
//   The portable KNOWN entries are the rp-core differences the two adjudications of the cases recorded (report only:
//   the ST-mode engine is not changed, and no expectation was bent to fit it). Each says why: an ST-mode difference
//   (with its Annex A row as Lore 0.1 words it, unchanged since revision 2, or that there is none), or a portable
//   feature rp-core does not implement.
//   Portable cases run the Lore static checks first (src/mors/lore/check.ts; Lore 0.1 revision 6), so the static
//   cases run, the parent cases (broken parents as lore.lint, LS-46) included; Keyword cases get Lore §4.2
//   suppression and slot fallback (C3-1), and unplaced slots fall back (L2-40).
//   As with KNOWN_STALE elsewhere, every KNOWN pointer must still differ and every UNSUPPORTED case must still be
//   unsupported, so drift is noticed.

import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ELIGIBILITY_PRECEDENCE,
  NATIVE_POLICY,
  PORTABLE_CAPABILITIES,
  PORTABLE_REQUIRED,
  compareLoreCase,
  findLoreCaseFiles,
  readLoreCase,
  runLoreCase,
  runLoreCaseFile,
  type LoreActual,
  type LoreCaseDocument,
  type LoreCaseRun,
  hasAnchor,
} from '../../src/mors/lore/case.ts';

const DIR = join(import.meta.dir, '..', 'fixtures', 'mors', 'tests', 'lore');
const FILES = findLoreCaseFiles(DIR);

type Known = { id: string; pointer: string; why: string };

const known = (id: string, pointers: string[], why: string): Known[] => pointers.map((pointer) => ({ id, pointer, why }));

/** Case pointers rp-core knowingly does not meet. */
const KNOWN: Known[] = [
  // native:sillybunny@3021edcae snapshots
  ...known('sillybunny-wi-keys-01', ['/expect/by_slot/before_character', '/expect/texts/before_character', '/expect/decisions/4'],
    'G-4 (D-46): the captured engine fires `мир` inside `мирный` (ASCII word boundary, Annex A); rp-core treats Cyrillic letters as word characters, so world/5 stops at match'),
  // portable cases
  ...known('lore-bindings-01', ['/expect/texts/after_character'], 'ST-mode difference: every slot is joined with "\\n" and the book `joiner` is ignored (Lore §5: the joiner of the later entry\'s book; §7 mapping row `joiner`; no Annex A row)'),
  ...known('lore-boundary-cjk-01', ['/expect/by_slot/after_character', '/expect/texts/after_character', '/expect/decisions/4/result', '/expect/decisions/4/via', '/expect/decisions/4/matched_keys'], 'rp-core gap (neither portable nor ST): its no-space scripts are Han, Hiragana, Katakana and Thai, not Lao, Khmer or Myanmar (§6.1), so the Lao letter blocks the ferry key'),
  ...known('lore-boundary-latin-01', ['/expect/decisions/2/result', '/expect/decisions/2/stage', '/expect/decisions/2/reason'], 'ST-mode difference: the word boundary is ASCII-like, so U+FF3F (Pc) does not block the sluice key (Annex A "Word boundaries")'),
  ...known('lore-boundary-latin-01', ['/expect/decisions/6/result', '/expect/decisions/6/stage', '/expect/decisions/6/reason'], 'ST-mode difference: a key containing a space matches as a substring even with whole words on (Annex A "Word boundaries": a key containing whitespace matches anywhere)'),
  ...known('lore-boundary-latin-01', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'follows from decisions 2 and 6 (sluice, salt-store)'),
  ...known('lore-group-select-04', ['/expect/rolls/0'], 'not implemented: the group choice uses rp-core\'s `lore.group` stream with the engine\'s rule, not the §6.7 addressed roll, so no roll is reported at `lgroup/ferry/crossings/0`; the winner happens to be the same'),
  ...known('lore-group-weight-02', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'ST-mode difference: equal-order entries come out in reverse activation order (Annex A "Ties in insertion"; portable §5: order, rank, id), so walk comes before ash. The zero-total winner ash matches (§6.7; the engine\'s gather order and (binding rank, id) agree here, U4)'),
  ...known('lore-group-weight-01', ['/expect/by_slot/after_character', '/expect/texts/after_character', '/expect/decisions/0/group', '/expect/decisions/1/result', '/expect/decisions/2/result', '/expect/decisions/2/stage', '/expect/decisions/2/reason', '/expect/decisions/2/group', '/expect/rolls/0'], 'not implemented: the group choice uses rp-core\'s `lore.group` stream with the engine\'s rule, not the §6.7 addressed roll (no group roll reported); equal-order ties are placed in the engine\'s order, not by rank (§5)'),
  // Lore revision 5/6 cases (MORS tests-rev7 5fad9b8): the winners, the NFC group address and name, the effective
  // `select` in code-point order and every decision match; only the group rolls and equal-order ties differ.
  ...known('lore-group-weight-03', ['/expect/rolls/0'], 'not implemented: the group choice uses rp-core\'s `lore.group` stream with the engine\'s rule, not the §6.7 addressed roll, so no roll is reported at the NFC address `lgroup/terrace/café/0` (the NFD spelling\'s `u: null` compares clean); bench wins whatever is drawn (awning weighs 0), as the case says, and `group.name` is the NFC name (L4-11)'),
  ...known('lore-group-weight-04', ['/expect/rolls/1'], 'not implemented: no §6.7 addressed roll is reported for `wicks` (`lgroup/lamps/wicks/0`); tallow wins whatever is drawn (rush-light weighs 0). The sole survivor of `beacons` draws nothing, so its `u: null` compares clean'),
  ...known('lore-group-weight-04', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'ST-mode difference: equal-order entries come out in reverse activation order, so tallow comes before cresset (Annex A "Ties in insertion"; portable §5: order, rank, id)'),
  ...known('lore-group-select-06', ['/expect/rolls/0'], 'not implemented: no §6.7 addressed roll is reported at `lgroup/signal/flags/0`; the group\'s select is its first member\'s in code-point id order (`｡`, `weight`, so the case runs and the group_select lint lands on `😀`), and `｡` wins whatever is drawn (`😀` weighs 0)'),
  ...known('lore-slot-order-01', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'ST-mode difference: equal-order entries come out in reverse activation order (the book lists `｡`, blue, `😀`, so `😀`, blue, `｡`), not by id in code points (Annex A "Ties in insertion"; portable §5: order, rank, id). The three delivered decisions match the case'),
  ...known('lore-probability-01', ['/expect/by_slot/after_character', '/expect/texts/after_character', '/expect/decisions/0/result', '/expect/decisions/0/stage', '/expect/decisions/0/reason', '/expect/decisions/0/roll', '/expect/decisions/1/result', '/expect/decisions/2/result', '/expect/decisions/2/roll', '/expect/rolls/0/u', '/expect/rolls/1/u'], 'not implemented: the probability roll is the next value of rp-core\'s `lore.prob` stream, not the §6.7 addressed roll, so the rolls and everything decided by them differ'),
  ...known('lore-recursion-unlimited-01', ['/expect/by_slot/after_character', '/expect/texts/after_character', '/expect/decisions/5/result', '/expect/decisions/5/via', '/expect/decisions/5/woken_by', '/expect/decisions/6/result', '/expect/decisions/6/via', '/expect/decisions/6/pass', '/expect/decisions/6/woken_by', '/expect/passes'], 'rp-core difference: the engine stops after 3 recursion loops (deviation G-5, rp-core\'s own: Annex A "Recursion limit" maps "unlimited" to SillyTavern\'s 0 = no limit), so wreck stops at recursion_limit and salvage never wakes; equal-order ties are placed in reverse activation order (Annex A "Ties in insertion"), not by id'),
  // R6-12 (adapter limit, not a reading of the text): the engine joins the scan buffer newest first (Lore §6 step 1 and
  // §6.2: oldest first), so a regex spanning the join between two chat messages matches in the reversed buffer. An
  // anchored pattern makes a case unsupported; an unanchored one cannot be told apart statically, so it is a KNOWN difference.
  ...known('lore-scan-03', ['/expect/by_slot/after_character', '/expect/texts/after_character', '/expect/decisions/0', '/expect/decisions/1'], 'R6-12 (adapter limit): the engine joins the chat newest first, so `ebb\\.\\nMaren: ` (m3 then m2) matches and `rope\\. {2}\\nTobin: ` (m2 then m3) does not; §6 step 1 and §6.2 join oldest first'),
  ...known('lore-secondary-01', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'ST-mode difference: equal-order entries come out in reverse activation order, which for one book in one pass is reverse book order (Annex A "Ties in insertion"; portable §5: order, rank, id)'),
  ...known('lore-static-reserved-01', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'ST-mode difference: equal-order entries come out in reverse activation order, so lookout-post comes before cove (Annex A "Ties in insertion"; portable §5: order, rank, id). Which entries run and every lint match the case (Lore §3.2)'),
  ...known('lore-static-zero-weights-02', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'ST-mode difference: equal-order entries come out in reverse activation order, so fen comes before ada (Annex A "Ties in insertion"; portable §5: order, rank, id). The zero_weights findings and which entries run match the case (Lore §3.1)'),
  ...known('lore-static-parent-cycle-01', ['/expect/by_slot/after_character', '/expect/texts/after_character'], 'ST-mode difference: equal-order entries come out in reverse activation order, so south-pier comes before north-pier (Annex A "Ties in insertion"; portable §5: order, rank, id). The parent_cycle lints and both delivered piers match the case (Lore 0.1 §3.1)'),
  ...known('lore-timers-swipe-01', ['/expect/by_slot/after_character', '/expect/texts/after_character', '/expect/decisions/1/result', '/expect/decisions/1/via', '/expect/decisions/2/stage', '/expect/decisions/2/reason', '/expect/decisions/2/roll', '/expect/rolls/1/u'], 'ST-mode difference: timers count chat messages, not generations (§6.4; Annex A "Timers"; Trace §1), so bell is no longer sticky and ferry is out of cooldown; ferry then rolls with the engine\'s own RNG, not the §6.7 addressed roll'),
  // passes 1 (MORS tests-rev5 d46ba50, §6 step 7 revision 3): rp-core reports 2, because under its message-unit timers
  // a different set of entries becomes a candidate in pass 0 (lead's ruling on L2-18: stays a KNOWN difference).
  ...known('lore-timers-swipe-01', ['/expect/passes'], 'follows from the message-unit timers above: a different pass-0 candidate set, so rp-core counts 2 passes, not the case\'s 1 (Lore §6 step 7)'),
  ...known('lore-timers-swipe-02', ['/expect/by_slot/after_character', '/expect/texts/after_character', '/expect/decisions/2/result', '/expect/decisions/2/roll', '/expect/rolls/0/u'], 'not implemented: §6.7 addressed rolls; the engine\'s own RNG gives ferry u 0.5009681005, which drops it'),
];

/** Portable cases rp-core's engine cannot represent: the features it lacks, each a part of the adapter's reasons. */
const UNSUPPORTED: Record<string, string[]> = {
  'lore-boundary-cyrillic-01': ['prefix keys (Lore §6.1)'],
  'lore-budget-book-01': ['per-book budget (Lore §6 step 8)'],
  'lore-budget-exempt-01': ['priority with a budget', 'budget.max_entries'],
  'lore-budget-exempt-02': ['priority with a budget'],
  'lore-budget-fraction-01': ['per-book budget (Lore §6 step 8)'],
  'lore-budget-merged-01': ['per-book budget (Lore §6 step 8)', 'priority with a budget', 'budget.max_entries'],
  'lore-filter-order-01': ['greetings', 'window.max_messages'],
  // L3-7 (U2): the engine judges `window` before matching, so a window stop is reported where portable reports the key or
  // secondary stop; the adapter refuses window.max_messages, so the case is unsupported rather than a KNOWN difference.
  'lore-filter-order-02': ['window.max_messages'],
  // The greeting half of a design split in two (MORS tests-rev7); the cooldown half, lore-filter-order-03, runs and passes.
  'lore-filter-order-04': ['greetings'],
  'lore-greetings-01': ['greetings'],
  'lore-group-multi-01': ['group select "order"'],
  'lore-group-order-01': ['group select "order"'],
  'lore-group-score-01': ['group select "score"'],
  // The effective select of `watch` is its first member's, `order` (§6 step 6; was reading R4-8), which the engine lacks;
  // the group_select lint itself is checked in check.test.ts against the case's book.
  'lore-group-select-01': ['group select "order"'],
  // `a-sign` declares `select: order` for `café`; no grouped entry is a candidate, but the adapter refuses the select
  // statically. The group_select lints are checked in check.test.ts against the case's book.
  'lore-group-select-05': ['group select "order"'],
  'lore-namespace-01': ['tag triggers', 'emits (tag chaining)'],
  // Was a KNOWN difference: the engine stops at the first entry that does not fit (rope admitted, ferry cut, debt never
  // tried), where portable skips it and continues (Trace §1), so the outcome itself differs.
  'lore-names-01': ['the engine stops the budget walk after the first overflow'],
  'lore-prefix-01': ['prefix keys (Lore §6.1)'],
  'lore-recursion-0-tags-01': ['tag triggers', 'emits (tag chaining)'],
  'lore-recursion-2-01': ['max_recursion other than 0, 3 or "unlimited"'],
  'lore-retrieval-01': ['retrieval evidence (Lore §6.3)'],
  // R6-12 (adapter limit): anchored regex triggers over a two-message buffer; the engine joins the chat newest first.
  'lore-scan-02': ['a regex trigger with `^` or `$` over more than one chat message'],
  'lore-scan-01': ['scan sources other than chat and lore', 'include_names differs between entries'],
  'lore-tags-01': ['tag triggers', 'emits (tag chaining)', 'max_recursion other than 0, 3 or "unlimited"'],
  'lore-window-01': ['window.max_messages'],
};

const covers = (k: Known, path: string): boolean => path === k.pointer || path.startsWith(`${k.pointer}/`);

describe('MORS lore cases', () => {
  const ids = new Set<string>();
  test('the vendored directory holds the portable cases and the native snapshots', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(86);
  });
  for (const f of FILES) {
    const r = runLoreCaseFile(f);
    const id = r.doc?.id ?? f;
    ids.add(id);
    test(`${id}`, () => {
      expect(r.errors).toEqual([]);
      const native = (r.doc!.policy ?? 'portable') === NATIVE_POLICY;
      if (r.run!.status === 'unsupported') {
        expect(native ? 'native case unsupported' : UNSUPPORTED[id] ? 'listed' : `unlisted: ${r.run!.reasons.join('; ')}`).toBe('listed');
        // Each feature the list names must still be among the adapter's reasons, so the stated cause cannot drift.
        const reasons = r.run!.reasons.join('; ');
        expect(UNSUPPORTED[id]!.filter((f) => !reasons.includes(f))).toEqual([]);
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
    // Equal `order`: the engine walks in book order, §6 step 8 by id; both admit bell and mill, then cut quay.
    const doc = caseOf([entry('bell', ['bell']), entry('mill', ['mill']), entry('quay', ['quay'])], {
      cost: { kind: 'fixed', costs: { 'town/mill': 100, 'town/bell': 100, 'town/quay': 100 } },
      budget: { tokens: 250 },
    });
    const a = ran(doc);
    expect(a.budget_used).toBe(200);
    expect(a.decisions.find((x) => x.entry === 'town/quay')).toMatchObject({ stage: 'admission', reason: 'budget_cut' });
  });

  test('§6 step 8 replayed: an engine budget walk that admits another set (order, loops, strict check) is unsupported', () => {
    const walk = "the engine's budget walk (`order` descending, loop by loop, strict `total < budget`) admits another set than Lore §6 step 8 (one walk, `order` ascending, an entry fits at most what is left): ";
    // One pass: the engine walks `order` descending (mill 300, bell 200), §6 step 8 ascending (quay 100, bell 200).
    const one = caseOf([entry('mill', ['mill'], { order: 300 }), entry('bell', ['bell'], { order: 200 }), entry('quay', ['quay'], { order: 100 })], {
      cost: { kind: 'fixed', costs: { 'town/mill': 100, 'town/bell': 100, 'town/quay': 100 } },
      budget: { tokens: 250 },
    });
    expect(runLoreCase(one, import.meta.dir)).toEqual({ status: 'unsupported', reasons: [`${walk}town/mill, town/quay`] });
    // Across loops, with nothing left to wake after the cut (so the recursion rule does not fire): the engine admits
    // mill in loop 0 and cuts far in loop 1; one walk by `order` admits far (10) and cuts mill (200).
    const loops = caseOf([entry('mill', ['mill'], { order: 200, content: 'far' }), entry('far', ['far'], { order: 10 })], {
      cost: { kind: 'fixed', costs: { 'town/mill': 5, 'town/far': 5 } },
      budget: { tokens: 6 },
    });
    expect(runLoreCase(loops, import.meta.dir)).toEqual({ status: 'unsupported', reasons: [`${walk}town/mill, town/far`] });
    // The engine's strict check: a cost equal to what is left fits under §6 step 8, not in the engine.
    const exact = caseOf([entry('mill', ['mill'])], { cost: { kind: 'fixed', costs: { 'town/mill': 5 } }, budget: { tokens: 5 } });
    expect(runLoreCase(exact, import.meta.dir)).toEqual({ status: 'unsupported', reasons: [`${walk}town/mill`] });
    // The same walk in both: the case runs.
    expect(ran({ ...exact, budget: { tokens: 6 } }).budget_used).toBe(5);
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

  test('regex patterns keep their slashes: `://` and a literal backslash before a slash', () => {
    const regex = (id: string, pattern: string): Record<string, unknown> => ({
      id,
      content: `${id} text.`,
      activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern }] },
    });
    const doc = caseOf([regex('link', 'https?://x'), regex('path', 'a\\\\/b')], {
      chat: [
        { id: 'm0', name: 'Mara', role: 'assistant', text: 'See http://x for the tides.' },
        { id: 'm1', name: 'Pell', role: 'user', text: 'The sign says a\\/b.' },
      ],
    });
    const a = ran(doc);
    expect(a.diagnostics).toEqual([]);
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x]));
    expect(d['town/link']).toMatchObject({ result: 'delivered', via: 'regex' });
    expect(d['town/path']).toMatchObject({ result: 'delivered', via: 'regex' });
  });

  test('profile keyword runs no recursion pass, whatever the book says', () => {
    const doc = caseOf([entry('mill', ['mill'], { content: 'The bell rings.' }), entry('tower', ['rings'])], { profile: 'keyword' });
    const a = ran(doc);
    expect(a.passes).toBe(1);
    expect(a.decisions.find((x) => x.entry === 'town/tower')).toMatchObject({ result: 'stopped', stage: 'match', reason: 'no_key_match' });
    expect(ran({ ...doc, profile: 'extended' }).decisions.find((x) => x.entry === 'town/tower')).toMatchObject({ result: 'delivered', via: 'recursion' });
  });

  test('author_note alone decides the Author\'s Note slots; placed.slots names ordinary slots', () => {
    const note = entry('bell', ['bell'], { placement: { slot: 'author_note_top' } });
    const placed = { placed: { slots: ['after_character'] } };
    const on = ran(caseOf([entry('mill', ['mill']), note], placed));
    expect(on.by_slot).toEqual({ after_character: ['town/mill'], author_note_top: ['town/bell'] });
    const off = ran(caseOf([entry('mill', ['mill']), note], { ...placed, author_note: false }));
    expect(off.by_slot).toEqual({ after_character: ['town/mill'] });
    // Lore §5, FORMAT `author_note`: never placed, so unbound_slot (status unbound), with no diagnostic.
    expect(off.decisions.find((x) => x.entry === 'town/bell')).toMatchObject({
      result: 'stopped',
      stage: 'placement',
      reason: 'unbound_slot',
      placement: { requested: { anchor: 'author_note_top' }, status: 'unbound' },
    });
    expect(off.diagnostics).toEqual([]);
  });

  test('probability maps to the engine\'s 0-100 without float noise', () => {
    const a = ran(caseOf([entry('mill', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], probability: 0.29 } })], { seed: '7' }));
    expect((a.decisions[0]!.roll as { needed: number }).needed).toBe(0.29);
  });

  test('two entries with the same text and different fixed costs make the case unsupported', () => {
    const doc = caseOf([entry('mill', ['mill'], { content: 'Same.' }), entry('bell', ['bell'], { content: 'Same.' })], {
      cost: { kind: 'fixed', costs: { 'town/mill': 5, 'town/bell': 9 } },
      budget: { tokens: 100 },
    });
    expect(runLoreCase(doc, import.meta.dir)).toEqual({ status: 'unsupported', reasons: ['two entries with the same text and different costs: town/bell'] });
  });

  test('requires: a decision field gated by an unclaimed capability is not compared; duplicate refs compare every entry', () => {
    const a = ran(caseOf([entry('mill', ['mill'])]));
    const gated = { decisions: [{ entry: 'town/mill', result: 'delivered', via: 'tag', requires: ['via.tag'] }] };
    expect(compareLoreCase(gated, a)).toEqual([]);
    expect(compareLoreCase(gated, a, ['via.tag']).map((d) => d.path)).toEqual(['/expect/decisions/0/via']);
    const twice: LoreActual = { ...a, decisions: [{ entry: 'town/x', result: 'delivered' }, { entry: 'town/x', result: 'stopped' }] };
    expect(compareLoreCase({ decisions: [{ entry: 'town/x', result: 'delivered' }] }, twice).map((d) => d.path)).toEqual(['/expect/decisions/0/result']);
  });

  test('portable: invalid entries leave the engine, stop at eligibility with `invalid`, regex_errors as written; diagnostics with levels', () => {
    const regex = (id: string, pattern: string, flags?: string): Record<string, unknown> => ({
      id,
      content: `${id} text.`,
      activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern, ...(flags ? { flags } : {}) }] },
    });
    // `mill(` would fire by its literal fallback in the engine; `mill` with a repeated flag would run as /mill/i.
    const doc = caseOf([regex('lit', 'mill('), regex('twice', 'mill', 'ii'), entry('mill', ['mill']), entry('lamp', ['quay']), entry('lamp', ['bell'])], {
      chat: [{ id: 'm0', name: 'Pell', role: 'user', text: 'mill( and the quay and the bell.' }],
    });
    const a = ran(doc);
    expect(a.by_slot).toEqual({ after_character: ['town/mill'] });
    const d = (id: string): Record<string, unknown>[] => a.decisions.filter((x) => x.entry === `town/${id}`);
    expect(d('lit')).toEqual([{ entry: 'town/lit', result: 'stopped', stage: 'eligibility', reason: 'invalid', regex_errors: ['mill('] }]);
    expect(d('twice')).toEqual([{ entry: 'town/twice', result: 'stopped', stage: 'eligibility', reason: 'invalid', regex_errors: ['mill'] }]);
    expect(d('lamp')).toEqual([
      { entry: 'town/lamp', result: 'stopped', stage: 'eligibility', reason: 'invalid' },
      { entry: 'town/lamp', result: 'stopped', stage: 'eligibility', reason: 'invalid' },
    ]);
    expect(a.diagnostics.map((x) => `${x.code} ${x.level} ${x.check} ${x.ref}`)).toEqual([
      'lore.invalid error regex_pattern town/lit',
      'lore.invalid error regex_pattern town/twice',
      'lore.invalid error duplicate_id town/lamp',
      'lore.invalid error duplicate_id town/lamp',
    ]);
    // Native snapshots keep the engine's behaviour: no static checks (here: duplicate ids stay unsupported).
    expect(runLoreCase({ ...doc, policy: NATIVE_POLICY }, import.meta.dir)).toMatchObject({ status: 'unsupported', reasons: ['duplicate entry ids (Lore §3.1): town/lamp'] });
    const native = ran({ ...doc, policy: NATIVE_POLICY, books: [{ ...doc.books[0]!, book: { inline: { format: 'mors.lore', version: '0.1', book: { name: 'T' }, entries: [regex('lit', 'mill(')] } } }] });
    expect(native.decisions[0]).toMatchObject({ entry: 'town/lit', result: 'delivered' }); // the engine's literal fallback
    expect(native.diagnostics).toEqual([{ code: 'lore.invalid', level: 'error', check: 'regex_pattern', ref: 'town/lit' }]);
  });

  test('portable: an unbound book leaves the run; its entries are not checked and get no decisions (§3.1), its budget no unsupported', () => {
    const doc = caseOf([entry('mill', ['mill'])]);
    // `bell` holds a reserved name of its own and `lamp` is duplicated: neither is reported, the book is not bound.
    const bell = entry('bell', ['bell'], { extensions: { x: { proxy: 'p' } } });
    const sea = { format: 'mors.lore', version: '0.1', book: { name: 'Sea' }, scan: { budget: { tokens: 3 } }, extensions: { x: { endpoint: 'e' } }, entries: [bell, entry('lamp', ['quay']), entry('lamp', ['mill'])] };
    const a = ran({ ...doc, books: [...doc.books, { binding: 'sea', kind: 'global', rank: 3, book: { inline: sea } }] });
    expect(a.decisions.map((x) => x.entry)).toEqual(['town/mill']);
    expect(a.diagnostics).toEqual([{ code: 'lore.invalid', level: 'error', check: 'reserved_name', ref: 'sea', path: '/extensions/x/endpoint' }]);
  });

  test('portable, L2-8: an entry without a usable id gets no decision; its diagnostics carry the binding and `index`', () => {
    const a = ran(caseOf([entry('mill', ['mill']), { content: 'NO ID text.', parent: 'pantry', activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }] } }]));
    expect(a.decisions.map((x) => x.entry)).toEqual(['town/mill']);
    expect(a.by_slot).toEqual({ after_character: ['town/mill'] });
    expect(a.diagnostics).toEqual([
      { code: 'lore.invalid', level: 'error', check: 'schema', ref: 'town', index: 1, path: '/entries/1' },
      { code: 'lore.lint', level: 'warning', check: 'unknown_parent', ref: 'town', index: 1, path: '/entries/1' },
    ]);
    expect(compareLoreCase({ diagnostics: [{ code: 'lore.invalid', check: 'schema', ref: 'town', index: 1 }, { code: 'lore.lint', check: 'unknown_parent', ref: 'town', index: 1 }] }, a)).toEqual([]);
  });

  test('portable, L2-10: an entry both disabled and invalid is reported `invalid`, never `disabled`', () => {
    const mill = entry('mill', ['mill'], { enabled: false, activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], window: { min_messages: 3, max_messages: 1 } } });
    expect(ran(caseOf([mill])).decisions).toEqual([{ entry: 'town/mill', result: 'stopped', stage: 'eligibility', reason: 'invalid' }]);
  });

  test('portable, L2-39 / L2-13: lints on invalid entries and empty_match reach the case; the empty-matching entry fires by regex', () => {
    const quay = { id: 'quay', content: 'QUAY text.', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'q*' }] } };
    const a = ran(caseOf([quay, entry('salt', ['mill'], { parent: 'pantry' }), entry('salt', ['bell'])]));
    expect(a.decisions.find((x) => x.entry === 'town/quay')).toMatchObject({ result: 'delivered', via: 'regex', matched_keys: ['q*'] });
    expect(a.diagnostics.map((x) => `${x.code} ${x.level} ${x.check} ${x.ref}`)).toEqual([
      'lore.lint warning empty_match town/quay',
      'lore.invalid error duplicate_id town/salt',
      'lore.lint warning unknown_parent town/salt',
      'lore.invalid error duplicate_id town/salt',
    ]);
  });

  test('portable, D5-7: chat texts reach the scan as stored (not trimmed); native snapshots keep the engine\'s trim', () => {
    const regex = { id: 'tail', content: 'TAIL text.', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'wet\\s' }] }, placement: { slot: 'after_character' } };
    const doc = caseOf([regex], { chat: [{ id: 'm0', name: 'Mara', role: 'assistant', text: 'The quay is wet ' }] });
    expect(ran(doc).decisions[0]).toMatchObject({ result: 'delivered', via: 'regex' });
    expect(ran({ ...doc, policy: NATIVE_POLICY }).decisions[0]).toMatchObject({ result: 'stopped', stage: 'match' });
  });

  test('LS-8: a group runs on its effective select (first valid member), with a group_select lint', () => {
    const g = (id: string, keys: string[], group: Record<string, unknown>): Record<string, unknown> => entry(id, keys, { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys }], group } });
    // `aaa` comes first in id order and says weight, so the group is weighted although `mill` says order.
    const mixed = ran(caseOf([entry('bell', ['bell']), g('mill', ['mill'], { names: ['g'], select: 'order' }), g('aaa', ['quay'], { names: ['g'] })]));
    expect(mixed.diagnostics).toEqual([{ code: 'lore.lint', level: 'warning', check: 'group_select', ref: 'town/mill', path: '/entries/1' }]);
    const r = runLoreCase(caseOf([g('aaa', ['quay'], { names: ['g'], select: 'order' }), g('mill', ['mill'], { names: ['g'] })]), import.meta.dir);
    expect(r).toEqual({ status: 'unsupported', reasons: ['group select "order": town/aaa, town/mill'] });
  });

  test('LS-50: an empty greetings list and zero sticky/cooldown are defaults, not unsupported conditions', () => {
    const e = entry('mill', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], greetings: [], timing: { sticky: 0, cooldown: 0 } } });
    expect(runLoreCase(caseOf([e], { message_count: 9 }), import.meta.dir).status).toBe('ran');
    const sticky = entry('mill', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], timing: { sticky: 1 } } });
    expect(runLoreCase(caseOf([sticky], { message_count: 9 }), import.meta.dir)).toMatchObject({ status: 'unsupported' });
  });

  test('LS-64: an entry listed again while it was sticky is a reinjection, so its window does not restart', () => {
    const bell = entry('bell', ['zzz'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['zzz'] }], timing: { sticky: 3 } } });
    const chat = (text: string, i: number, activated?: string[]) => ({ id: `m${i}`, name: i % 2 ? 'Mara' : 'Pell', role: (i % 2 ? 'assistant' : 'user') as 'assistant' | 'user', text, ...(activated ? { activated } : {}) });
    // Fresh at chat length 1, sticky through 3 (window [1, 4)); listed again at 3 while sticky: no new window, so at
    // chat length 5 it is no longer sticky. Were the second listing fresh, the window [3, 6) would still hold it.
    const doc = caseOf([bell], { chat: [chat('a', 0), chat('b', 1, ['town/bell']), chat('c', 2), chat('d', 3, ['town/bell']), chat('e', 4)] });
    expect(ran(doc).decisions[0]).toMatchObject({ result: 'stopped', stage: 'match', reason: 'no_key_match' });
    const fresh = caseOf([bell], { chat: [chat('a', 0), chat('b', 1), chat('c', 2), chat('d', 3, ['town/bell']), chat('e', 4)] });
    expect(ran(fresh).decisions[0]).toMatchObject({ result: 'delivered', via: 'sticky' });
  });

  test('D4-3 / FORMAT `cost` (was R4-2): fixed costs must list every entry of every bound book, else the case is invalid', () => {
    const doc = caseOf([entry('mill', ['mill']), entry('bell', ['bell'])], { cost: { kind: 'fixed', costs: { 'town/mill': 5 } } });
    expect(runLoreCase(doc, import.meta.dir)).toEqual({ status: 'invalid', reasons: ['fixed costs list no cost for town/bell (FORMAT `cost`)'] });
    const dir = mkdtempSync(join(tmpdir(), 'lore-case-'));
    const file = join(dir, 'x.case.json');
    writeFileSync(file, JSON.stringify(doc));
    expect(runLoreCaseFile(file).errors).toEqual(['invalid case: fixed costs list no cost for town/bell (FORMAT `cost`)']);
    rmSync(dir, { recursive: true, force: true });
  });

  test('D4-11: a merged context_fraction budget is the fraction of the context size, rounded down; without it, unsupported', () => {
    // bell first in both walks (book order = id order, equal `order`); mill's 6 does not fit the 5 left of 10.
    const doc = caseOf([entry('bell', ['bell']), entry('mill', ['mill'])], {
      cost: { kind: 'fixed', costs: { 'town/mill': 6, 'town/bell': 5 } },
      budget: { context_fraction: 0.5 },
    });
    const a = ran({ ...doc, context: { tokens: 21 } }); // ⌊10.5⌋ = 10
    expect(a.decisions.filter((x) => x.stage === 'admission').length).toBe(1);
    expect(runLoreCase(doc, import.meta.dir)).toEqual({ status: 'unsupported', reasons: ['a context_fraction budget without the context size (FORMAT `context`): budget'] });
  });

  test('L2-41: the context_fraction product is the IEEE-754 double, rounded down (0.29 × 100 is 28, Lore §6 step 8)', () => {
    // One entry costing 29 against 0.29 of 100: the double product 28.999999999999996 gives a room of 28, so the
    // entry is cut and `cost.left` shows the 28 (a decimal product would give 29).
    const doc = caseOf([entry('mill', ['mill'])], { cost: { kind: 'fixed', costs: { 'town/mill': 29 } }, budget: { context_fraction: 0.29 }, context: { tokens: 100 } });
    const a = ran(doc);
    expect(a.decisions[0]).toMatchObject({ entry: 'town/mill', result: 'stopped', stage: 'admission', reason: 'budget_cut', cost: { units: 29, left: 28 } });
    expect(a.budget_used).toBe(0);
    // Cost 27 fits a room of 28 under the engine's strict check (27 < 28).
    expect(ran({ ...doc, cost: { kind: 'fixed', costs: { 'town/mill': 27 } } }).budget_used).toBe(27);
  });

  test('placement keeps the slot each fired entry asked for, and no delivery index (a lore case has no deliveries)', () => {
    const a = ran(
      caseOf(
        [
          entry('mill', ['mill']),
          entry('bell', ['bell'], { placement: { slot: 'at_depth', depth: 1, role: 'user' } }),
          entry('cellar', ['quay'], { placement: { slot: 'named', name: 'cellar' } }),
          entry('top', ['mill'], { placement: { slot: 'prompt_top' } }),
        ],
        { placed: { outlets: [] } },
      ),
    );
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x.placement]));
    expect(d).toEqual({
      'town/mill': { requested: { anchor: 'after_character' }, status: 'bound' },
      'town/bell': { requested: { anchor: 'at_depth', depth: 1, role: 'user' }, status: 'bound' },
      'town/cellar': { requested: { anchor: 'named', outlet: 'cellar' }, status: 'unbound' },
      'town/top': { requested: { anchor: 'prompt_top' }, status: 'bound' },
    });
  });

  test('portable: window.min_messages stops are reported as `window`, never `delay` (Trace §1, Lore §6.9)', () => {
    const doc = caseOf([entry('mill', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], window: { min_messages: 5 } } })]);
    const d = ran(doc).decisions[0]!;
    expect(d).toMatchObject({ result: 'stopped', stage: 'eligibility', reason: 'window' });
    expect(d.timers).toBeUndefined();
    expect(PORTABLE_CAPABILITIES).toContain('reason.window');
    // A native snapshot keeps the engine's `delay` with its message count.
    expect(ran({ ...doc, policy: NATIVE_POLICY }).decisions[0]).toMatchObject({ reason: 'delay', timers: { delay_left: expect.any(Number) } });
  });

  test('a matched regex trigger is listed by its pattern as written; a valid pattern re2js refuses makes the case unsupported', () => {
    const regex = (id: string, pattern: string): Record<string, unknown> => ({ id, content: `${id}.`, activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern, flags: 'i' }] } });
    const a = ran(caseOf([regex('mill', 'mi(l)l')]));
    expect(a.decisions[0]).toMatchObject({ result: 'delivered', via: 'regex', matched_keys: ['mi(l)l'] });
    expect(runLoreCase(caseOf([regex('any', '\\p{ASCII}')]), import.meta.dir)).toEqual({ status: 'unsupported', reasons: ['regex triggers the engine (re2js) cannot compile: town/any'] });
  });

  test('a portable regex trigger keeps its ECMAScript meaning (Lore §6.2): the engine runs the RE2 translation', () => {
    const one = (pattern: string, flags: string, text: string): LoreCaseRun =>
      runLoreCase(
        caseOf([{ id: 'e', content: 'E.', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern, flags }] } }], {
          chat: [{ id: 'm0', name: 'Mara', role: 'assistant', text }],
        }),
        import.meta.dir,
      );
    const result = (r: LoreCaseRun): unknown => (r.status === 'ran' ? r.actual.decisions[0]!.result : r.status);
    expect(result(one('a\\sb', '', 'a b'))).toBe('delivered'); // \s is the ECMAScript space set
    expect(result(one('a.b', '', 'a\nb'))).toBe('stopped'); // `.` stops at line terminators without `s`
    expect(result(one('a.b', 's', 'a\nb'))).toBe('delivered');
    expect(result(one('a\\u{62}', '', 'ab'))).toBe('delivered'); // \u{…} under `u`
    expect(result(one('a[^]b', '', 'a\nb'))).toBe('delivered'); // [^] is any code point
    // `^` / `$` under `m` end lines at \r, U+2028 and U+2029 too, which RE2 cannot say: an rp-core limit.
    const m = one('^Mara', 'm', 'x');
    expect(m.status).toBe('unsupported');
    expect(m.status === 'unsupported' && m.reasons[0]).toContain('a regex trigger with no exact RE2 form');
  });

  test('L2-18: portable `passes` follows the step 7 rule; native keeps the engine\'s count', () => {
    // Only `always` entries: nothing can be woken after pass 0 (the engine still ran a loop for their text).
    const always = (id: string): Record<string, unknown> => ({ id, content: `${id} text.`, activation: { mode: 'always' } });
    const one = caseOf([always('mill'), always('bell')]);
    expect(ran(one).passes).toBe(1);
    expect(ran({ ...one, policy: NATIVE_POLICY }).passes).toBe(2);
    // The rule is structural: an activation that feeds nothing (`can_trigger: false`) still lets pass 1 run while an
    // entry that has not been a candidate could be woken in it; that pass counts though it wakes nothing.
    const quiet = { id: 'mill', content: 'MILL text.', activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], recursion: { can_trigger: false } } };
    expect(ran(caseOf([quiet, entry('far', ['nowhere'])])).passes).toBe(2);
    expect(ran(caseOf([quiet])).passes).toBe(1);
    // An entry that is not triggerable by lore, or whose max_recursion is 0, cannot be woken.
    const locked = entry('far', ['nowhere'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['nowhere'] }], recursion: { triggerable_by_lore: false } } });
    expect(ran(caseOf([quiet, locked])).passes).toBe(1);
    const capped = entry('far', ['nowhere'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['nowhere'] }], scan: { max_recursion: 0 } } });
    expect(ran(caseOf([quiet, capped])).passes).toBe(1);
  });

  test('L2-18 / T3-7: a group loser the engine judges again is a candidate from its first pass, and reports that pass', () => {
    const g = (id: string, keys: string[]): Record<string, unknown> => entry(id, keys, { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys }], group: { names: ['g'] } } });
    // Both members match the chat in pass 0; the winner's text keeps the engine looping, which re-judges the loser.
    const doc = caseOf([g('mill', ['mill']), g('bell', ['bell'])].map((e) => ({ ...e, content: 'mill and bell again.' })));
    const a = ran(doc);
    const loser = a.decisions.find((x) => x.reason === 'group_lost')!;
    expect(loser.pass).toBe(0);
    expect(a.passes).toBe(1);
    // The native snapshot keeps the engine's view: the loser judged last in a later loop.
    const n = ran({ ...doc, policy: NATIVE_POLICY });
    expect(n.decisions.find((x) => x.reason === 'group_lost')!.pass).toBeGreaterThan(0);
    expect(n.passes).toBeGreaterThan(1);
  });

  test('R5-3 dropped: a budget cut while another pass could run makes a portable case unsupported (the engine stops recursion there)', () => {
    // bell overflows in pass 0 (no entry is skipped after it, so C-1's `overflowed` check alone does not see it). The
    // engine ends recursion there; Lore runs the budget once after the last pass, so `far` would be woken in pass 1
    // by mill's text and admitted (mill + far = 10 of 20).
    const doc = caseOf([entry('mill', ['mill'], { content: 'far far', order: 2 }), entry('bell', ['bell'], { order: 1 }), entry('far', ['far'])], {
      cost: { kind: 'fixed', costs: { 'town/mill': 5, 'town/bell': 50, 'town/far': 5 } },
      budget: { tokens: 20 },
    });
    expect(runLoreCase(doc, import.meta.dir)).toEqual({
      status: 'unsupported',
      reasons: ['the engine stops recursion at the budget (its first overflow) and feeds only admitted entries, portable runs the budget once after the last pass while another pass could run (Lore §6 steps 7–8): town/bell'],
    });
    // Nothing left to wake (far's key is in the chat, so it was a candidate in pass 0): the cut stays a plain budget_cut.
    const settled = ran({ ...doc, chat: [...doc.chat, { id: 'm2', name: 'Mara', role: 'assistant', text: 'far' }] });
    expect(settled.decisions.find((x) => x.entry === 'town/bell')).toMatchObject({ stage: 'admission', reason: 'budget_cut' });
    expect(settled.passes).toBe(1);
    // Profile keyword runs only pass 0, so a cut never hides a pass.
    expect(ran({ ...doc, profile: 'keyword' }).decisions.find((x) => x.entry === 'town/bell')).toMatchObject({ stage: 'admission', reason: 'budget_cut' });
    // A max_recursion 0 book cannot wake anything in pass 1 either.
    const zero = ran({ ...doc, books: [{ ...doc.books[0]!, book: { inline: { ...(doc.books[0]!.book.inline as Record<string, unknown>), scan: { max_recursion: 0 } } } }] });
    expect(zero.decisions.find((x) => x.entry === 'town/bell')).toMatchObject({ stage: 'admission', reason: 'budget_cut' });
  });

  test('L2-33, §6.9 precedence (was R5-5): portable claims the Trace §1 values; a manual entry is `manual_not_requested`, a disabled one stays `disabled`', () => {
    for (const c of ['reason.invalid', 'reason.window', 'reason.greeting', 'reason.manual_not_requested', 'reason.unsupported_condition']) expect(PORTABLE_REQUIRED).toContain(c);
    expect(PORTABLE_CAPABILITIES).toEqual([...PORTABLE_REQUIRED, 'via.regex']);
    // §6.9 (was R5-5): the precedence of eligibility stops, in one place.
    expect(ELIGIBILITY_PRECEDENCE).toEqual(['invalid', 'disabled', 'unsupported_condition', 'manual_not_requested']);
    const manual = (id: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ id, content: `${id}.`, activation: { mode: 'manual', triggers: [{ type: 'keyword', keys: ['mill'] }] }, ...extra });
    const a = ran(caseOf([manual('cook'), manual('off', { enabled: false })]));
    expect(a.decisions).toEqual([
      { entry: 'town/cook', result: 'stopped', stage: 'eligibility', reason: 'manual_not_requested' },
      { entry: 'town/off', result: 'stopped', stage: 'eligibility', reason: 'disabled' },
    ]);
  });

  test('L2-36: under portable every decision that reached admission carries `cost`, and only those; `left` only on budget_cut', () => {
    const doc = caseOf(
      [
        entry('mill', ['mill'], { order: 3 }),
        entry('bell', ['bell'], { order: 2, placement: { slot: 'prompt_bottom' } }),
        entry('quay', ['quay'], { order: 1 }),
        { id: 'empty', content: '', activation: { mode: 'always' } },
        entry('cellar', ['mill'], { placement: { slot: 'named', name: 'cellar' } }),
        entry('roll', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], probability: 0 } }),
        // Not triggerable by lore: nothing can be woken after the cut, so the run stays supported (Lore §6 steps 7–8).
        entry('far', ['nowhere'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['nowhere'] }], recursion: { triggerable_by_lore: false } } }),
      ],
      { cost: { kind: 'fixed', costs: { 'town/mill': 5, 'town/bell': 5, 'town/quay': 50, 'town/empty': 0, 'town/cellar': 5, 'town/roll': 5, 'town/far': 5 } }, budget: { tokens: 40 }, placed: { slots: ['after_character'], outlets: [] } },
    );
    const a = ran(doc);
    const reached = (x: Record<string, unknown>): boolean => x.result === 'delivered' || x.result === 'fired_empty' || x.stage === 'placement' || x.stage === 'admission';
    expect(a.decisions.filter(reached).map((x) => x.entry).sort()).toEqual(['town/bell', 'town/cellar', 'town/empty', 'town/mill', 'town/quay']);
    for (const x of a.decisions) {
      expect([x.entry, reached(x) ? typeof (x.cost as { units?: number } | undefined)?.units : 'none']).toEqual([x.entry, reached(x) ? 'number' : 'none']);
      if (x.cost === undefined) continue;
      expect([x.entry, 'left' in (x.cost as object)]).toEqual([x.entry, x.reason === 'budget_cut']);
    }
  });

  test('L2-19: exclude_recursion only in a pass that ran; else no_key_match at pass 0 with no keys', () => {
    const ferry = entry('ferry', ['ferry'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['ferry'] }], recursion: { triggerable_by_lore: false } } });
    const mill = entry('mill', ['mill'], { content: 'The ferry waits.' });
    const none = ran(caseOf([mill, ferry]));
    expect(none.passes).toBe(1);
    expect(none.decisions.find((x) => x.entry === 'town/ferry')).toEqual({ entry: 'town/ferry', result: 'stopped', stage: 'match', reason: 'no_key_match', pass: 0, matched_keys: [] });
    // A second entry that could still be woken makes pass 1 run: then the excluded key counts, whatever its max_recursion.
    const ran2 = ran(caseOf([mill, ferry, entry('far', ['nowhere'])]));
    expect(ran2.passes).toBe(2);
    expect(ran2.decisions.find((x) => x.entry === 'town/ferry')).toMatchObject({ result: 'stopped', stage: 'match', reason: 'exclude_recursion', pass: 1, matched_keys: ['ferry'] });
    const capped = { ...ferry, activation: { ...(ferry.activation as object), scan: { max_recursion: 0 } } };
    expect(ran(caseOf([mill, capped, entry('far', ['nowhere'])])).decisions.find((x) => x.entry === 'town/ferry')).toMatchObject({ reason: 'exclude_recursion', pass: 1 });
  });

  test('L2-19: a secondary failure stays secondary_logic at its first pass when the lore buffer would supply the key', () => {
    const sec = entry('sec', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], secondary: { logic: 'and_any', keys: ['silver'] }, recursion: { triggerable_by_lore: false } } });
    const a = ran(caseOf([sec, entry('gate', ['bell'], { content: 'silver' }), entry('far', ['nowhere'])]));
    expect(a.decisions.find((x) => x.entry === 'town/sec')).toMatchObject({ result: 'stopped', stage: 'match', reason: 'secondary_logic', pass: 0 });
  });

  test('§6 step 7: a secondary failure keeps its first pass and the keys it matched then, whatever the engine said later', () => {
    const sec = (more: Record<string, unknown> = {}): Record<string, unknown> =>
      entry('sec', ['mill', 'lamp'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill', 'lamp'] }], secondary: { logic: 'and_any', keys: ['silver'] }, ...more } });
    const gate = { id: 'gate', content: 'a lamp', activation: { mode: 'always' } };
    const want = { entry: 'town/sec', result: 'stopped', stage: 'match', reason: 'secondary_logic', pass: 0, matched_keys: ['mill'] };
    // The engine's second look (lore buffer "a lamp") matches "lamp" too; Trace §2 lists the keys that matched in pass 0.
    expect(ran(caseOf([gate, sec()])).decisions.find((x) => x.entry === 'town/sec')).toEqual(want);
    // Same when the engine relabels the second look exclude-recursion (not triggerable by lore).
    expect(ran(caseOf([gate, sec({ recursion: { triggerable_by_lore: false } }), entry('far', ['nowhere'])])).decisions.find((x) => x.entry === 'town/sec')).toEqual(want);
    // The recursion-limit probe after the engine's last loop finds the secondary key in pass 3's text: still pass 0.
    const link = (id: string, key: string, content: string): Record<string, unknown> => entry(id, [key], { content });
    const chain = [{ id: 'gate', content: 'kone', activation: { mode: 'always' } }, link('e1', 'kone', 'ktwo'), link('e2', 'ktwo', 'kthree'), link('e3', 'kthree', 'kfour silver')];
    const late = entry('sec', ['mill', 'kfour'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill', 'kfour'] }], secondary: { logic: 'and_any', keys: ['silver'] } } });
    expect(ran(caseOf([...chain, late])).decisions.find((x) => x.entry === 'town/sec')).toEqual(want);
  });

  test('§6 step 7: an entry the engine re-judges and lets pass later makes the case unsupported', () => {
    // `sec` fails its secondary key in pass 0; the engine fires it in loop 1 when the gate's text supplies "silver".
    const sec = entry('sec', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], secondary: { logic: 'and_any', keys: ['silver'] } } });
    const r = runLoreCase(caseOf([{ id: 'gate', content: 'silver', activation: { mode: 'always' } }, sec]), import.meta.dir);
    expect(r).toEqual({ status: 'unsupported', reasons: ['the engine judges again an entry already removed at steps 4–6, portable does not reconsider it (Lore §6 step 7): town/sec'] });
  });

  test('Trace §1: an engine budget walk that stops at the first overflow makes a portable case unsupported; native reports budget_overflowed', () => {
    const doc = caseOf([entry('mill', ['mill'], { order: 3 }), entry('bell', ['bell'], { order: 2 }), entry('quay', ['quay'], { order: 1 })], {
      cost: { kind: 'fixed', costs: { 'town/mill': 5, 'town/bell': 50, 'town/quay': 5 } },
      budget: { tokens: 20 },
    });
    expect(runLoreCase(doc, import.meta.dir)).toEqual({
      status: 'unsupported',
      reasons: [
        'the engine stops the budget walk after the first overflow, portable skips an entry that does not fit and continues (Trace §1): town/quay',
        // §6 step 8 also walks by `order` ascending: quay and mill fit, bell is cut.
        "the engine's budget walk (`order` descending, loop by loop, strict `total < budget`) admits another set than Lore §6 step 8 (one walk, `order` ascending, an entry fits at most what is left): town/quay",
      ],
    });
    const n = ran({ ...doc, policy: NATIVE_POLICY });
    expect(n.decisions.find((x) => x.entry === 'town/quay')).toMatchObject({ stage: 'admission', reason: 'budget_overflowed' });
  });

  test('Lore §5: an empty entry nothing takes stops at placement under portable; native snapshots keep fired_empty', () => {
    const blank = (id: string, placement: Record<string, unknown>): Record<string, unknown> => ({ id, content: '', activation: { mode: 'always' }, placement });
    const doc = caseOf([blank('dropped', { slot: 'after_character' }), blank('note', { slot: 'author_note_top' }), blank('cellar', { slot: 'named', name: 'cellar' })], {
      placed: { slots: [], outlets: [] },
      author_note: false,
      cost: { kind: 'fixed', costs: { 'town/dropped': 0, 'town/note': 0, 'town/cellar': 0 } },
    });
    const d = Object.fromEntries(ran(doc).decisions.map((x) => [x.entry, x]));
    expect(d['town/dropped']).toEqual({ entry: 'town/dropped', result: 'stopped', stage: 'placement', reason: 'unbound_slot', via: 'constant', pass: 0, matched_keys: [], cost: { units: 0 }, placement: { requested: { anchor: 'after_character' }, status: 'unbound' } });
    expect(d['town/note']).toMatchObject({ stage: 'placement', reason: 'unbound_slot', placement: { requested: { anchor: 'author_note_top' }, status: 'unbound' } });
    expect(d['town/cellar']).toMatchObject({ stage: 'placement', reason: 'unbound_outlet', placement: { requested: { anchor: 'named', outlet: 'cellar' }, status: 'unbound' } });
    const n = ran({ ...doc, policy: NATIVE_POLICY });
    expect(n.decisions.map((x) => x.result)).toEqual(['fired_empty', 'fired_empty', 'fired_empty']);
  });

  test('L2-19 (approved mapping): a max_recursion 0 book still feeds the lore buffer; its entries stop at recursion_limit', () => {
    const zero = { format: 'mors.lore', version: '0.1', book: { name: 'Zero' }, scan: { max_recursion: 0 }, entries: [entry('mill', ['mill'], { content: 'The tar pot.' }), entry('tar', ['tar'], { content: 'The pot.' })] };
    const three = { format: 'mors.lore', version: '0.1', book: { name: 'Three' }, entries: [entry('pot', ['pot'])] };
    const doc = caseOf([], { books: [{ binding: 'zero', kind: 'global', rank: 3, book: { inline: zero } }, { binding: 'three', kind: 'global', rank: 4, book: { inline: three } }] });
    const a = ran(doc);
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x]));
    expect(d['three/pot']).toMatchObject({ result: 'delivered', via: 'recursion', pass: 1 });
    expect(d['zero/tar']).toMatchObject({ result: 'stopped', stage: 'match', reason: 'recursion_limit', pass: 1 });
    expect(a.passes).toBe(2);
    // The native snapshot keeps the engine's reading: a max_recursion 0 book takes no part in recursion.
    const n = Object.fromEntries(ran({ ...doc, policy: NATIVE_POLICY }).decisions.map((x) => [x.entry, x]));
    expect(n['three/pot']).toMatchObject({ result: 'stopped', reason: 'no_key_match' });
    // R5-13: alone, the max_recursion 0 book runs one pass (nothing could be woken), and `tar` still stops at
    // recursion_limit in the pass that would have run (Trace §2), so its pass equals `passes`.
    const alone = ran(caseOf([], { books: [{ binding: 'zero', kind: 'global', rank: 3, book: { inline: zero } }] }));
    expect(alone.passes).toBe(1);
    expect(alone.decisions.find((x) => x.entry === 'zero/tar')).toMatchObject({ stage: 'match', reason: 'recursion_limit', pass: 1 });
  });

  test('L2-15: an at_depth entry is placed even when `placed.slots` leaves at_depth out', () => {
    const a = ran(caseOf([entry('bell', ['bell'], { placement: { slot: 'at_depth', depth: 1 } })], { placed: { slots: ['after_character'] } }));
    expect(a.by_slot).toEqual({ 'at_depth:1:system': ['town/bell'] });
    expect(a.decisions[0]).toMatchObject({ result: 'delivered', placement: { requested: { anchor: 'at_depth', depth: 1, role: 'system' }, status: 'bound' } });
    expect(a.diagnostics).toEqual([]);
  });

  test('L2-40: unplaced ordinary slots fall back (remapped, appended in LoreAnchor order); an unplaced outlet is reported', () => {
    const doc = caseOf(
      [
        entry('top', ['mill'], { placement: { slot: 'prompt_top' }, order: 1 }),
        entry('ex', ['mill'], { placement: { slot: 'before_examples' }, order: 9 }),
        entry('mill', ['mill'], { order: 50 }),
        entry('cellar', ['mill'], { placement: { slot: 'named', name: 'cellar' } }),
        { id: 'blank', content: '', activation: { mode: 'always' }, placement: { slot: 'after_examples' } },
      ],
      { placed: { slots: ['after_character'], outlets: [] } },
    );
    const a = ran(doc);
    expect(a.by_slot).toEqual({ after_character: ['town/mill', 'town/ex', 'town/top'] });
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x]));
    expect(d['town/ex']).toMatchObject({ result: 'delivered', placement: { requested: { anchor: 'before_examples' }, status: 'remapped' } });
    expect(d['town/top']).toMatchObject({ result: 'delivered', placement: { requested: { anchor: 'prompt_top' }, status: 'remapped' } });
    expect(d['town/mill']).toMatchObject({ placement: { status: 'bound' } });
    expect(d['town/blank']).toMatchObject({ result: 'fired_empty' });
    // §5.1 (was R5-8): a slot whose only admitted entry is empty still "has entries".
    expect(a.diagnostics).toEqual([
      { code: 'lore.unbound_anchor', level: 'warning', slot: 'before_examples', fallback: 'after_character' },
      { code: 'lore.unbound_anchor', level: 'warning', slot: 'after_examples', fallback: 'after_character' },
      { code: 'lore.unbound_anchor', level: 'warning', slot: 'prompt_top', fallback: 'after_character' },
      { code: 'lore.unbound_anchor', level: 'warning', slot: 'named:cellar', fallback: null },
    ]);
    // Next fallback: before_character; with neither character slot placed, the entries are dropped (unbound_slot).
    const before = ran({ ...doc, placed: { slots: ['before_character'], outlets: [] } });
    // after_character is an unplaced ordinary slot too: it falls back first (LoreAnchor order), then the others.
    expect(before.by_slot).toEqual({ before_character: ['town/mill', 'town/ex', 'town/top'] });
    expect(before.diagnostics.filter((x) => x.slot === 'after_character')).toEqual([{ code: 'lore.unbound_anchor', level: 'warning', slot: 'after_character', fallback: 'before_character' }]);
    const none = ran({ ...doc, placed: { slots: [], outlets: [] } });
    expect(none.by_slot).toEqual({});
    expect(none.decisions.find((x) => x.entry === 'town/ex')).toMatchObject({ stage: 'placement', reason: 'unbound_slot', placement: { requested: { anchor: 'before_examples' }, status: 'unbound' } });
    expect(none.diagnostics.filter((x) => x.slot === 'after_character')).toEqual([{ code: 'lore.unbound_anchor', level: 'warning', slot: 'after_character', fallback: null }]);
    // Native snapshots keep the engine's behaviour: no fallback, no diagnostic.
    const n = ran({ ...doc, policy: NATIVE_POLICY });
    expect([n.by_slot, n.diagnostics]).toEqual([{ after_character: ['town/mill'] }, []]);
  });

  test('C3-1: profile keyword suppresses entries with Extended conditions (lore.unsupported) and falls back other slots', () => {
    const act = (keys: string[], more: Record<string, unknown> = {}): Record<string, unknown> => ({ mode: 'triggered', triggers: [{ type: 'keyword', keys }], ...more });
    const doc = caseOf(
      [
        entry('mill', ['mill'], { order: 1 }),
        entry('luck', ['mill'], { activation: act(['mill'], { probability: 0.5, group: { names: ['g'] } }) }),
        { id: 'quay', content: 'QUAY.', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'q*' }] } },
        entry('deep', ['mill'], { placement: { slot: 'at_depth', depth: 2 } }),
        entry('off', ['mill'], { enabled: false, activation: act(['mill'], { timing: { sticky: 2 } }) }),
        entry('note', ['bell'], { placement: { slot: 'author_note_top' } }),
        entry('pers', ['bell'], { placement: { slot: 'personality_append' } }),
        entry('crier', ['bell'], { activation: act(['bell'], { emits: ['news'] }) }),
      ],
      { profile: 'keyword', author_note: false, placed: { slots: ['after_character'] } },
    );
    const a = ran(doc);
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x]));
    for (const id of ['luck', 'quay', 'deep']) expect(d[`town/${id}`]).toEqual({ entry: `town/${id}`, result: 'stopped', stage: 'eligibility', reason: 'unsupported_condition' });
    expect(d['town/off']).toEqual({ entry: 'town/off', result: 'stopped', stage: 'eligibility', reason: 'disabled' });
    expect(d['town/crier']).toMatchObject({ result: 'delivered', via: 'key' }); // emits are not followed, no diagnostic
    // L3-18 (§4.2; R5-10 superseded): with author_note false the Author's Note slots' entries are dropped in every
    // profile, Keyword included: unbound_slot, status unbound, no diagnostic, under no by_slot key. The append slot
    // still falls back.
    expect(d['town/note']).toMatchObject({ result: 'stopped', stage: 'placement', reason: 'unbound_slot', placement: { requested: { anchor: 'author_note_top' }, status: 'unbound' } });
    expect(d['town/pers']).toMatchObject({ result: 'delivered', placement: { requested: { anchor: 'personality_append' }, status: 'remapped' } });
    expect(a.by_slot).toEqual({ after_character: ['town/mill', 'town/crier', 'town/pers'] });
    // §6.2 / §6.8 (was R5-7 / R5-9): the suppressed regex entry gets the empty_match lint and its lore.unsupported; the
    // disabled one none.
    expect(a.diagnostics).toEqual([
      { code: 'lore.unbound_anchor', level: 'warning', slot: 'personality_append', fallback: 'after_character' },
      { code: 'lore.unsupported', level: 'warning', ref: 'town/luck', feature: 'probability' },
      { code: 'lore.unsupported', level: 'warning', ref: 'town/luck', feature: 'group' },
      { code: 'lore.unsupported', level: 'warning', ref: 'town/quay', feature: 'regex' },
      { code: 'lore.unsupported', level: 'warning', ref: 'town/deep', feature: 'slot' },
      { code: 'lore.lint', level: 'warning', check: 'empty_match', ref: 'town/quay', path: expect.any(String) },
    ]);
    expect(a.passes).toBe(1);
    // Extended keeps every one of them (here: the engine runs the group and the regex; the append slot has no ST position).
    expect(runLoreCase({ ...doc, profile: 'extended' }, import.meta.dir)).toMatchObject({ status: 'unsupported' });
  });

  test('R6-12 (adapter limit): an anchored regex trigger over more than one chat message is unsupported (newest-first join)', () => {
    const rx = (pattern: string, scan?: Record<string, unknown>): Record<string, unknown> => ({
      id: 'e',
      content: 'E.',
      activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern }], ...(scan ? { scan } : {}) },
    });
    // Two chat messages in the default scan depth (2): `^` is the start of the oldest message under Lore §6 step 1, of
    // the newest in the engine's buffer.
    const r = runLoreCase(caseOf([rx('^Mara')]), import.meta.dir);
    expect(r.status).toBe('unsupported');
    expect(r.status === 'unsupported' && r.reasons).toEqual(['a regex trigger with `^` or `$` over more than one chat message (the engine joins the chat newest first): town/e']);
    expect(runLoreCase(caseOf([rx('tower\\.$')]), import.meta.dir).status).toBe('unsupported');
    // One message in the scan buffer (depth 1, or a one-message chat): the join order cannot matter.
    expect(ran(caseOf([rx('^Pell', { depth: 1 })])).decisions[0]).toMatchObject({ result: 'delivered', via: 'regex' });
    expect(ran(caseOf([rx('^Mara')], { chat: [{ id: 'm0', name: 'Mara', role: 'assistant', text: 'x' }] })).decisions[0]).toMatchObject({ result: 'delivered' });
    // No anchor: an escaped `\^`, a `$` or `^` inside a character class, a class negation.
    for (const p of ['a\\^b', '[$]', '[a^]', '[^x]mill', '\\$']) expect(hasAnchor(p)).toBe(false);
    for (const p of ['^a', 'a$', '(?:^|x)', '[]^', '[^]$', '\\\\^']) expect(hasAnchor(p)).toBe(true);
    expect(ran(caseOf([rx('[^x]ill')])).decisions[0]).toMatchObject({ result: 'delivered' });
  });

  test('R6-12: an anchored trigger the lore buffer reaches while two or more activated entries feed it is unsupported; a disabled or manual one is not judged', () => {
    const one = [{ id: 'm1', name: 'Pell', role: 'user' as const, text: 'Nothing here.' }];
    const always = (id: string, order: number, content: string): Record<string, unknown> => ({ id, content, order, activation: { mode: 'always' } });
    const t = (pattern: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
      id: 't',
      content: 'T.',
      activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern }], ...extra },
    });
    // §6 step 7: the lore buffer is "Alpha.\nOmega." ((pass, binding rank, id) order); the engine's is "Omega.\nAlpha."
    // (acceptance order, `order` descending), so `Alpha\.$` matches only there.
    const lore = caseOf([always('a', 100, 'Alpha.'), always('b', 200, 'Omega.'), t('Alpha\\.$')], { chat: one });
    const r = runLoreCase(lore, import.meta.dir);
    expect(r).toEqual({
      status: 'unsupported',
      reasons: ['a regex trigger with `^` or `$` that may match the lore buffer while two or more entries feed it (the engine joins it in acceptance order, Lore §6 step 7 in (pass, binding rank, id) order): town/t'],
    });
    // Scan depth 0: the buffer is the lore buffer alone, `^Alpha` matches only under §6.
    expect(runLoreCase(caseOf([always('a', 100, 'Alpha.'), always('b', 200, 'Omega.'), t('^Alpha', { scan: { depth: 0 } })], { chat: one }), import.meta.dir).status).toBe('unsupported');
    // One feeder: one order only; the case runs.
    expect(ran(caseOf([always('a', 100, 'Alpha.'), t('Alpha\\.$')], { chat: one })).decisions.find((x) => x.entry === 'town/t')).toMatchObject({ result: 'delivered', via: 'recursion', pass: 1 });
    // A feeder with can_trigger false does not join the buffer.
    const quiet = { ...always('b', 200, 'Omega.'), activation: { mode: 'always', recursion: { can_trigger: false } } };
    expect(ran(caseOf([always('a', 100, 'Alpha.'), quiet, t('Alpha\\.$')], { chat: one })).decisions.find((x) => x.entry === 'town/t')).toMatchObject({ result: 'delivered' });
    // Keyword runs only pass 0: no lore buffer.
    expect(runLoreCase({ ...lore, profile: 'keyword' }, import.meta.dir).status).not.toBe('unsupported');
    // A disabled or manual entry never evaluates its trigger: neither the chat nor the lore rule applies to it.
    const off = { ...t('^Mara'), enabled: false };
    expect(runLoreCase(caseOf([off]), import.meta.dir).status).not.toBe('unsupported');
    const manual = { id: 't', content: 'T.', activation: { mode: 'manual', triggers: [{ type: 'regex', pattern: '^Mara' }] } };
    expect(runLoreCase(caseOf([manual]), import.meta.dir).status).not.toBe('unsupported');
    expect(runLoreCase(caseOf([always('a', 100, 'Alpha.'), always('b', 200, 'Omega.'), { ...t('Alpha\\.$'), enabled: false }], { chat: one }), import.meta.dir).status).not.toBe('unsupported');
  });

  test('L3-18 (§4.2): under Keyword with author_note true the Author\'s Note slots still fall back (the first exception)', () => {
    const doc = caseOf([entry('mill', ['mill']), entry('note', ['bell'], { placement: { slot: 'author_note_top' } })], { profile: 'keyword', author_note: true, placed: { slots: ['after_character'] } });
    const a = ran(doc);
    expect(a.by_slot).toEqual({ after_character: ['town/mill', 'town/note'] });
    expect(a.decisions.find((x) => x.entry === 'town/note')).toMatchObject({ result: 'delivered', placement: { requested: { anchor: 'author_note_top' }, status: 'remapped' } });
    expect(a.diagnostics).toEqual([{ code: 'lore.unbound_anchor', level: 'warning', slot: 'author_note_top', fallback: 'after_character' }]);
    // Under Extended with author_note false: dropped as well, no diagnostic (unchanged).
    const off = ran({ ...doc, profile: 'extended', author_note: false });
    expect(off.decisions.find((x) => x.entry === 'town/note')).toMatchObject({ stage: 'placement', reason: 'unbound_slot', placement: { status: 'unbound' } });
    expect(off.diagnostics).toEqual([]);
  });

  test('L3-24 / L3-27: a fired_empty entry keeps status empty where it fell back, and is listed under no slot', () => {
    const blank = { id: 'blank', content: '', activation: { mode: 'always' }, placement: { slot: 'before_examples' } };
    const a = ran(caseOf([entry('mill', ['mill']), blank], { placed: { slots: ['after_character'] }, cost: { kind: 'fixed', costs: { 'town/mill': 3, 'town/blank': 0 } } }));
    expect(a.decisions.find((x) => x.entry === 'town/blank')).toMatchObject({ result: 'fired_empty', placement: { requested: { anchor: 'before_examples' }, status: 'empty' } });
    expect(a.by_slot).toEqual({ after_character: ['town/mill'] });
    expect(a.diagnostics).toEqual([{ code: 'lore.unbound_anchor', level: 'warning', slot: 'before_examples', fallback: 'after_character' }]);
  });

  test('L3-19 (§6.8, §6.9): under Keyword a disabled entry using probability is `disabled`, an invalid one using a tag trigger `invalid`; neither gets lore.unsupported', () => {
    const off = entry('off', ['mill'], { enabled: false, activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], probability: 0.5 } });
    const bad = { id: 'bad', content: 'B.', activation: { mode: 'triggered', triggers: [{ type: 'tag', tag: 'news' }], window: { min_messages: 3, max_messages: 1 } } };
    const a = ran(caseOf([entry('mill', ['mill']), off, bad], { profile: 'keyword' }));
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x]));
    expect(d['town/off']).toEqual({ entry: 'town/off', result: 'stopped', stage: 'eligibility', reason: 'disabled' });
    expect(d['town/bad']).toEqual({ entry: 'town/bad', result: 'stopped', stage: 'eligibility', reason: 'invalid' });
    expect(a.diagnostics.map((x) => `${x.code} ${x.check ?? x.feature ?? ''} ${x.ref}`)).toEqual(['lore.invalid window_range town/bad']);
  });

  test('L3-25: matched_keys on exclude_recursion are the keys found in that pass\'s lore buffer', () => {
    // `gate` is not triggerable by lore; mill's text holds `tar` in pass 1, which runs because `far` could be woken.
    const gate = entry('gate', ['tar', 'quay'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['tar', 'pot'] }], recursion: { triggerable_by_lore: false } } });
    const a = ran(caseOf([entry('mill', ['mill'], { content: 'The tar pot.' }), gate, entry('far', ['nowhere'])]));
    expect(a.passes).toBe(2);
    expect(a.decisions.find((x) => x.entry === 'town/gate')).toMatchObject({ result: 'stopped', stage: 'match', reason: 'exclude_recursion', pass: 1, matched_keys: ['tar', 'pot'] });
  });

  test('L3-12 corner in a run: the entry invalid through one group\'s zero_weights still sets the other group\'s select', () => {
    const g = (id: string, group: Record<string, unknown>): Record<string, unknown> => entry(id, [id], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], group } });
    const a = ran(caseOf([g('a-x', { names: ['solo', 'pair'], weight: 0 }), g('b-y', { names: ['pair'], select: 'order' })]));
    const d = Object.fromEntries(a.decisions.map((x) => [x.entry, x]));
    expect(d['town/a-x']).toEqual({ entry: 'town/a-x', result: 'stopped', stage: 'eligibility', reason: 'invalid' });
    // `pair` selects by weight (a-x's select), which the engine runs: b-y is its only survivor and is delivered.
    expect(d['town/b-y']).toMatchObject({ result: 'delivered', via: 'key' });
    expect(a.diagnostics.map((x) => `${x.code} ${x.check} ${x.ref}`)).toEqual(['lore.invalid zero_weights town/a-x', 'lore.lint group_select town/b-y']);
  });

  test('U4 (§6.7): survivors whose weights total 0 go to the engine\'s first in gather order, §6.7 to the first in (binding rank, id) order', () => {
    // After L3-11 the group is not a zero group (`c` is invalid but has a weight), so `a` and `b` (weight 0) both run.
    const g = (id: string, weight: number, more: Record<string, unknown> = {}): Record<string, unknown> =>
      entry(id, ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], group: { names: ['crew'], weight }, ...more }, ...(more.order !== undefined ? { order: more.order } : {}) });
    const c = g('c', 5, { window: { min_messages: 3, max_messages: 1 } });
    const winner = (doc: LoreCaseDocument): unknown => ran(doc).decisions.find((x) => x.result === 'delivered')?.entry;
    // Same order: the engine's gather order is book position, which here is (binding rank, id) too: `a`, as §6.7 says.
    expect(winner(caseOf([g('a', 0), g('b', 0), c]))).toBe('town/a');
    // `b` with the higher order is gathered first, so the engine gives it the draw where §6.7 gives it to `a`. The
    // case runs (no unsupported); the difference shows in the comparison, as for any group draw (KNOWN at reconcile).
    const docB = caseOf([{ ...g('a', 0), order: 100 }, { ...g('b', 0), order: 200 }, c]);
    expect(winner(docB)).toBe('town/b');
    expect(ran(docB).decisions.find((x) => x.entry === 'town/a')).toMatchObject({ result: 'stopped', stage: 'selection', reason: 'group_lost' });
  });

  test('L4-10 (§6.7 since revision 5): a zero total draws nothing; the case\'s `u: null` at the `lgroup` address compares clean', () => {
    // The engine still draws from its own `lore.group` stream (the Annex A row "Zero total weight in a group"), which is
    // never reported, so an expected `"u": null` holds; the winner is the engine's first in gather order, here also the
    // first in (binding rank, id) order. Where the two orders differ the winner differs (U4 above; KNOWN at reconcile).
    const g = (id: string, weight: number, more: Record<string, unknown> = {}): Record<string, unknown> =>
      entry(id, ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], group: { names: ['crew'], weight }, ...more } });
    const a = ran(caseOf([g('a', 0), g('b', 0), g('c', 5, { window: { min_messages: 3, max_messages: 1 } })]));
    const expectRows = {
      decisions: [
        { entry: 'town/a', result: 'delivered', group: null },
        { entry: 'town/b', result: 'stopped', stage: 'selection', reason: 'group_lost', group: { name: 'crew', winner: 'town/a' } },
      ],
      rolls: [{ address: ['lgroup', 'town', 'crew', '0'], u: null }],
    };
    expect(compareLoreCase(expectRows, a, PORTABLE_CAPABILITIES)).toEqual([]);
    expect(a.rolls).toEqual([]);
  });

  test('a book needs a path or an inline book', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lore-case-'));
    const file = join(dir, 'x.case.json');
    writeFileSync(file, JSON.stringify({ ...caseOf([]), books: [{ binding: 'town', kind: 'global', rank: 3, book: {} }] }));
    expect(readLoreCase(file).errors).toEqual(['/books/0/book needs a "path" (string) or an "inline" book']);
    rmSync(dir, { recursive: true, force: true });
  });
});

// ------------------------------------------------------------------------------------- Lore 0.1 revision 5/6 rows

describe('Lore 0.1 revision 5/6 rows (rev7 brief §2)', () => {
  const café = 'café'; // NFC
  const cafeNfd = 'café'; // the same name, NFD
  const member = (id: string, names: string[]): Record<string, unknown> =>
    entry(id, ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], group: { names } } });
  const byEntry = (a: LoreActual): Record<string, Record<string, unknown>> => Object.fromEntries(a.decisions.map((x) => [x.entry as string, x]));

  test('L4-11 (§6.6, §6.7, §6.9): two members spelling one group name both ways are one group: one draw, `group.name` after NFC', () => {
    const a = ran(caseOf([member('a', [café]), member('b', [cafeNfd])]));
    const d = byEntry(a);
    const results = [d['town/a']!.result, d['town/b']!.result].sort();
    expect(results).toEqual(['delivered', 'stopped']);
    const loser = a.decisions.find((x) => x.result === 'stopped')!;
    expect(loser).toMatchObject({ stage: 'selection', reason: 'group_lost' });
    expect((loser.group as { name: string }).name).toBe(café);
    expect((loser.group as { name: string }).name).not.toBe(cafeNfd);
    // The roll: one draw at the NFC address (§6.7). rp-core reports no group roll (the engine draws from its own
    // stream; KNOWN for any expected group roll with a value), so only the NFC address differs and the NFD spelling's
    // `u: null` (no draw there) compares clean.
    const diffs = compareLoreCase(
      { rolls: [{ address: ['lgroup', 'town', café, '0'], u: 0.5 }, { address: ['lgroup', 'town', cafeNfd, '0'], u: null }] },
      a,
      PORTABLE_CAPABILITIES,
    );
    expect(diffs.map((x) => x.path)).toEqual(['/expect/rolls/0']);
    // An entry listing both spellings (uniqueItems allows it) is one member of one group, still one draw.
    const both = ran(caseOf([member('a', [café, cafeNfd]), member('b', [café])]));
    expect(both.decisions.map((x) => x.result).sort()).toEqual(['delivered', 'stopped']);
  });

  test('L4-11: namespaces compare after NFC too, so one group spans two books whose namespaces are spelled both ways', () => {
    const port = {
      binding: 'port',
      kind: 'global' as const,
      rank: 3,
      book: { inline: { format: 'mors.lore', version: '0.1', book: { name: 'Port', namespace: 'häfen' }, entries: [member('b', ['crew'])] } },
    };
    const doc = caseOf([member('a', ['crew'])]);
    const town = { ...doc.books[0]!, book: { inline: { format: 'mors.lore', version: '0.1', book: { name: 'Town', namespace: 'häfen' }, entries: [member('a', ['crew'])] } } };
    const a = ran({ ...doc, books: [town, port] });
    expect(a.decisions.map((x) => x.result).sort()).toEqual(['delivered', 'stopped']);
    expect(a.decisions.find((x) => x.result === 'stopped')).toMatchObject({ reason: 'group_lost', group: { name: 'crew' } });
  });

  test('L4-11: native snapshots keep the engine\'s raw names (two spellings are two groups there)', () => {
    const a = ran(caseOf([member('a', [café]), member('b', [cafeNfd])], { policy: NATIVE_POLICY }));
    expect(a.decisions.map((x) => x.result)).toEqual(['delivered', 'delivered']);
  });

  test('R7-9 (adapter limit): a group name ending in whitespace is unsupported (the engine trims it); a leading space is kept', () => {
    expect(runLoreCase(caseOf([member('a', ['watch ']), member('b', ['watch'])]), import.meta.dir)).toEqual({
      status: 'unsupported',
      reasons: ['a group name that ends in whitespace (the engine trims group names): town/a'],
    });
    // The engine's key starts with the group's scope, so a leading space survives the trim: ` watch` and `watch` stay
    // two groups, each with one member, as §6.6 (code points) has it.
    const a = ran(caseOf([member('a', [' watch']), member('b', ['watch'])]));
    expect(a.decisions.map((x) => x.result)).toEqual(['delivered', 'delivered']);
  });

  test('L4-16 (Trace §2): an eligibility stop carries neither `pass` nor `matched_keys`, even after a key matched', () => {
    const chat = [
      { id: 'm0', name: 'Pell', role: 'user' as const, text: 'To the mill.', activated: ['town/cool'] },
      { id: 'm1', name: 'Mara', role: 'assistant' as const, text: 'The quay is wet.' },
      { id: 'm2', name: 'Pell', role: 'user' as const, text: 'I walk to the mill and the bell tower.' },
    ];
    const cool = entry('cool', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], timing: { cooldown: 5 } } });
    const late = entry('late', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], window: { min_messages: 9 } } });
    const a = ran(caseOf([cool, late], { chat }));
    const d = byEntry(a);
    expect(d['town/cool']).toMatchObject({ result: 'stopped', stage: 'eligibility', reason: 'cooldown' });
    expect(d['town/late']).toMatchObject({ result: 'stopped', stage: 'eligibility', reason: 'window' });
    for (const x of [d['town/cool']!, d['town/late']!]) expect(['pass', 'matched_keys', 'via'].filter((f) => f in x)).toEqual([]);
    const listed = (e: string, reason: string) => ({ entry: e, result: 'stopped', stage: 'eligibility', reason, pass: null, matched_keys: null });
    expect(compareLoreCase({ decisions: [listed('town/cool', 'cooldown'), listed('town/late', 'window')] }, a, PORTABLE_CAPABILITIES)).toEqual([]);
    // The `greeting` stop has no run here: non-empty `greetings` make a case unsupported.
    const greet = entry('hello', ['mill'], { activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], greetings: [1] } });
    expect(runLoreCase(caseOf([greet]), import.meta.dir)).toMatchObject({ status: 'unsupported', reasons: ['greetings: town/hello'] });
  });

  test('L4-8 in a run: flags outside imsu make the entry invalid by the schema alone: no regex_errors, no empty_match', () => {
    const rx = (id: string, pattern: string, flags: string): Record<string, unknown> => ({ id, content: `${id} text.`, activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern, flags }] } });
    const a = ran(caseOf([rx('star', 'a*', 'g'), rx('vee', 'a', 'v')]));
    expect(byEntry(a)).toEqual({
      'town/star': { entry: 'town/star', result: 'stopped', stage: 'eligibility', reason: 'invalid' },
      'town/vee': { entry: 'town/vee', result: 'stopped', stage: 'eligibility', reason: 'invalid' },
    });
    expect(a.diagnostics.map((x) => `${x.code} ${x.check} ${x.ref}`)).toEqual(['lore.invalid schema town/star', 'lore.invalid schema town/vee']);
    expect(compareLoreCase({ decisions: [{ entry: 'town/vee', regex_errors: null }] }, a, PORTABLE_CAPABILITIES)).toEqual([]);
  });

  test('R7-1 / R7-2 in a run: `iiv` and a bad pattern under bad flags are invalid with regex_errors as well as schema', () => {
    const rx = (id: string, pattern: string, flags: string): Record<string, unknown> => ({ id, content: `${id} text.`, activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern, flags }] } });
    const a = ran(caseOf([rx('ivy', 'a', 'iiv'), rx('open', '(', 'g')]));
    expect(byEntry(a)).toEqual({
      'town/ivy': { entry: 'town/ivy', result: 'stopped', stage: 'eligibility', reason: 'invalid', regex_errors: ['a'] },
      'town/open': { entry: 'town/open', result: 'stopped', stage: 'eligibility', reason: 'invalid', regex_errors: ['('] },
    });
    expect(a.diagnostics.map((x) => `${x.code} ${x.check} ${x.ref}`)).toEqual([
      'lore.invalid schema town/ivy',
      'lore.invalid regex_pattern town/ivy',
      'lore.invalid schema town/open',
      'lore.invalid regex_pattern town/open',
    ]);
  });
});
