// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The MORS Lore 0.1 (revision 6) static validator, src/mors/lore/check.ts: schema, §3.1 static checks, §3.2 reserved
// names, §6.8 lints (on invalid entries too, §6.2 `empty_match` included), entries without a usable id (§3.1), and
// the readings R4-5 (lead's rulings for Lore 0.1 revision 2), R7-1 and R7-2 (revision 5/6). R4-4, R4-6, R4-8, R4-9,
// R4-10 and R4-11 are text since revision 3, R5-1, R5-6 and R5-7 since revision 4, R6-11 and R6-13 since revision 5
// (L4-9, L4-8); R4-7 and R4-19 are superseded by revision 3, R5-2 by revision 4 (L3-11: zero_weights over every
// member, valid or not).

import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkLoreBook, checkLoreBooks, groupKey, loreRegexProblem, type LoreCheckResult } from '../../src/mors/lore/check.ts';

const FIX = join(import.meta.dir, '..', 'fixtures', 'mors');
const BOOKS = join(FIX, 'tests', 'lore', 'books');

type Obj = Record<string, unknown>;
const book = (entries: unknown[], more: Obj = {}): Obj => ({ format: 'mors.lore', version: '0.1', book: { name: 'Town' }, entries, ...more });
const kw = (id: string, extra: Obj = {}): Obj => ({ id, content: `${id} text.`, activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: [id] }] }, ...extra });
const rx = (id: string, pattern: string, flags?: string, extra: Obj = {}): Obj => ({
  id,
  content: `${id} text.`,
  activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern, ...(flags !== undefined ? { flags } : {}) }] },
  ...extra,
});
const grouped = (id: string, group: Obj): Obj => ({ id, content: `${id} text.`, activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: [id] }], group } });
/** Diagnostics as `code level check ref` lines. */
const diags = (r: LoreCheckResult): string[] => r.diagnostics.map((d) => `${d.code} ${d.level} ${d.check} ${d.ref}${d.index !== undefined ? ` #${d.index}` : ''}`);
const invalidChecks = (r: LoreCheckResult, b = 0): Record<string, string[]> =>
  Object.fromEntries([...r.books[b]!.invalid].map(([i, f]) => [r.books[b]!.refs[i] ?? `#${i}`, f.checks]));

describe('Lore schema copy', () => {
  test('src/mors/lore/schema-0.1.json is a byte copy of the vendored schema', () => {
    const src = readFileSync(join(import.meta.dir, '..', '..', 'src', 'mors', 'lore', 'schema-0.1.json'));
    const vendored = readFileSync(join(FIX, 'schemas', 'lore', '0.1', 'schema.json'));
    expect(src.equals(vendored)).toBe(true);
  });
});

describe('vendored books', () => {
  // Every vendored book is schema-valid; only the static-* books, the three revision 2 books and group-select-invalid
  // (revision 3 fixtures, MORS tests-rev5 d46ba50) carry findings, and exactly the ones they are for. watch-house gives
  // one group_select per member whose select differs from the effective one, with that member's ref (§6 step 6, Lore
  // 0.1 revision 3; L2-3); group-select-invalid gives it on an invalid member too (§6.8: lints on invalid entries,
  // L2-39); static-lint-invalid gives a lint on an invalid entry; static-empty-match gives empty_match (§6.2, L2-13)
  // but not on a pattern that fails regex_pattern (§6.2).
  const expected: Record<string, string[]> = {
    'bell-tower.json': ['lore.invalid error regex_pattern b/bell-over', 'lore.invalid error regex_pattern b/bell-wrap', 'lore.invalid error regex_pattern b/bell-hush'],
    'tide-board.json': ['lore.invalid error regex_pattern b/high-board', 'lore.invalid error regex_pattern b/spring-board'],
    'watch-house.json': ['lore.lint warning group_select b/bell-watch'],
    'static-duplicate.json': ['lore.invalid error duplicate_id b/lamp-post', 'lore.invalid error duplicate_id b/lamp-post'],
    'static-parent-cycle.json': ['lore.lint warning parent_cycle b/north-pier', 'lore.lint warning parent_cycle b/south-pier'],
    'static-regex.json': ['lore.invalid error regex_pattern b/old-mill', 'lore.invalid error regex_pattern b/broken-lamp', 'lore.invalid error regex_pattern b/gull-echo'],
    'static-unknown-parent.json': ['lore.lint warning unknown_parent b/salt-cellar'],
    'static-window.json': ['lore.invalid error window_range b/night-market'],
    'static-zero-weights.json': ['lore.invalid error zero_weights b/bosun', 'lore.invalid error zero_weights b/deckhand'],
    'group-select-invalid.json': ['lore.invalid error window_range b/a-bosun', 'lore.lint warning group_select b/a-bosun'],
    'static-disabled-invalid.json': ['lore.invalid error window_range b/lantern-stall'],
    'static-empty-match.json': ['lore.lint warning empty_match b/foghorn', 'lore.invalid error regex_pattern b/echo-bell'],
    'static-lint-invalid.json': ['lore.invalid error window_range b/gangway', 'lore.lint warning unknown_parent b/gangway'],
    // Revision 4 books (MORS tests-rev6): the findings each case lists (group-select-inn's case is unsupported, so they
    // are checked only here). L3-10/L3-12: group-select-ferry's a-pilot is invalid only through zero_weights of
    // `moorings` and still sets the select of `crossings`, so b-ferryman's `order` is the group_select; L3-11: static-zero-weights-loft's menders (bram has a weight) give none;
    // L3-15: gauge fails regex_pattern on one trigger and lints empty_match on another.
    'group-select-ferry.json': ['lore.invalid error zero_weights b/a-pilot', 'lore.lint warning group_select b/b-ferryman'],
    'group-select-inn.json': ['lore.lint warning group_select b/b-sign', 'lore.invalid error window_range b/c-lookout', 'lore.lint warning group_select b/c-lookout', 'lore.lint warning group_select b/e-guard'],
    'group-select-lamps.json': ['lore.invalid error window_range b/a-flare', 'lore.invalid error regex_pattern b/b-signal', 'lore.lint warning group_select b/wick'],
    'group-weight-ropewalk.json': ['lore.invalid error window_range b/cedar'],
    'static-empty-match-gauge.json': ['lore.invalid error regex_pattern b/gauge', 'lore.lint warning empty_match b/gauge'],
    'static-zero-weights-loft.json': ['lore.invalid error window_range b/bram', 'lore.invalid error zero_weights b/cato', 'lore.invalid error window_range b/dora', 'lore.invalid error zero_weights b/dora', 'lore.invalid error window_range b/eli'],
    'unsupported-precedence.json': ['lore.invalid error window_range b/ghost-ship'],
    'unsupported-regex-buoys.json': ['lore.lint warning empty_match b/bell-buoy'],
    // Revision 5/6 books (MORS tests-rev7 5fad9b8): group-select-signal's effective select is its first member's in
    // code-point id order (`｡`, U+FF61, `weight`; in UTF-16 `😀` would come first), so the lint lands on `😀` (§6).
    'group-select-signal.json': ['lore.lint warning group_select b/😀'],
  };
  for (const f of readdirSync(BOOKS).filter((n) => n.endsWith('.json'))) {
    test(f, () => {
      const r = checkLoreBook(JSON.parse(readFileSync(join(BOOKS, f), 'utf8')), 'b');
      expect(r.books[0]!.bound).toBe(true);
      expect(diags(r)).toEqual(expected[f] ?? []);
    });
  }
  test('the regex book lists the failing patterns as written', () => {
    const r = checkLoreBook(JSON.parse(readFileSync(join(BOOKS, 'static-regex.json'), 'utf8')), 'town');
    expect([...r.books[0]!.invalid.values()].map((f) => f.regexErrors)).toEqual([['(?<=old )mill'], ['lamp('], ['(gull)\\s\\1']]);
  });
});

describe('schema (§3.1)', () => {
  test('a book that fails the schema outside entries is not bound; one finding with the binding as ref (§3.1)', () => {
    const r = checkLoreBook(book([kw('mill'), { id: 7 }], { joiner: 3 }), 'town');
    expect(r.books[0]!.bound).toBe(false);
    expect(r.books[0]!.invalid.size).toBe(0); // its entries are not checked
    expect(diags(r)).toEqual(['lore.invalid error schema town']);
    expect(r.diagnostics[0]!.path).toBe('/joiner');
  });
  test('LS-89: a book budget with tokens and context_fraction is a schema failure (not bound)', () => {
    const r = checkLoreBook(book([kw('mill')], { scan: { budget: { tokens: 10, context_fraction: 0.5 } } }), 'town');
    expect(r.books[0]!.bound).toBe(false);
    expect(diags(r)).toEqual(['lore.invalid error schema town']);
    expect(checkLoreBook(book([kw('mill')], { scan: { budget: { context_fraction: 0.5 } } }), 'town').diagnostics).toEqual([]);
  });
  test('an entry that fails the schema is invalid; a budget in activation.scan is one of them', () => {
    const scan = { ...kw('bell'), activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['bell'] }], scan: { budget: { tokens: 5 } } } };
    const r = checkLoreBook(book([kw('mill'), scan, { id: 'quay' }]), 'town');
    expect(r.books[0]!.bound).toBe(true);
    expect(invalidChecks(r)).toEqual({ 'town/bell': ['schema'], 'town/quay': ['schema'] });
    expect(diags(r)).toEqual(['lore.invalid error schema town/bell', 'lore.invalid error schema town/quay']);
  });
  test('L2-8: an entry without a usable id has no ref; its findings carry the binding and `index` (§3.1)', () => {
    const r = checkLoreBook(book([kw('mill'), { content: 'x' }, { id: '', content: 'y' }, { id: 3, content: 'z' }]), 'town');
    expect(r.books[0]!.refs).toEqual(['town/mill', undefined, undefined, undefined]);
    expect(diags(r)).toEqual(['lore.invalid error schema town #1', 'lore.invalid error schema town #2', 'lore.invalid error schema town #3']);
    expect(r.diagnostics.map((d) => [d.ref, d.index])).toEqual([['town', 1], ['town', 2], ['town', 3]]);
  });
  test('L3-13 (§3.1, §6.8; was R5-6): lints on an id-less entry take the same shape (binding + index); an id-less group member sorts last', () => {
    const r = checkLoreBook(
      book([
        { content: 'x', parent: 'pantry' },
        { content: 'y', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'q*' }], group: { names: ['crew'], select: 'order' } } },
        grouped('a', { names: ['crew'] }),
      ]),
      'town',
    );
    expect(diags(r)).toEqual([
      'lore.invalid error schema town #0',
      'lore.lint warning unknown_parent town #0',
      'lore.invalid error schema town #1',
      'lore.lint warning group_select town #1',
      'lore.lint warning empty_match town #1',
    ]);
    expect(r.groups.get(groupKey(undefined, 'town', 'crew'))).toEqual({ select: 'weight', members: ['town/a'] });
  });
  test('L2-10: a disabled entry that is invalid is invalid (§6 step 3, §6.9)', () => {
    const r = checkLoreBook(book([kw('mill', { enabled: false, activation: { mode: 'triggered', window: { min_messages: 3, max_messages: 1 } } })]), 'town');
    expect(invalidChecks(r)).toEqual({ 'town/mill': ['window_range'] });
  });
});

describe('reserved names (§3.2, LS-91)', () => {
  test('inside an entry: that entry is invalid; elsewhere: the book is not bound', () => {
    const inEntry = checkLoreBook(book([kw('mill', { extensions: { 'x-app': { endpoint: 'e' } } }), kw('bell')]), 'town');
    expect(inEntry.books[0]!.bound).toBe(true);
    expect(diags(inEntry)).toEqual(['lore.invalid error reserved_name town/mill']);
    expect(inEntry.diagnostics[0]!.path).toBe('/entries/0/extensions/x-app/endpoint');
    const atRoot = checkLoreBook(book([kw('mill')], { extensions: { 'x-app': { api_key: 'k' } } }), 'town');
    expect(atRoot.books[0]!.bound).toBe(false);
    expect(diags(atRoot)).toEqual(['lore.invalid error reserved_name town']);
  });
  test('book.state and activation.when are not walked', () => {
    const r = checkLoreBook(
      book([{ ...kw('mill'), activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['mill'] }], when: { password: 'p' } } }], {
        book: { name: 'Town', state: { proxy: 'p' } },
      }),
      'town',
    );
    expect(r.diagnostics).toEqual([]);
  });
  test('§3.2 (was R4-6): a reserved name that is also a schema failure gives both; two reserved names in one entry give one', () => {
    const r = checkLoreBook(book([kw('mill', { password: 'p', extensions: { x: { base_url: 'u' } } })]), 'town');
    expect(diags(r)).toEqual(['lore.invalid error schema town/mill', 'lore.invalid error reserved_name town/mill']);
  });
});

describe('duplicate_id', () => {
  test('LS-44: every entry sharing the id is invalid, one finding each with the same ref', () => {
    const r = checkLoreBook(book([kw('lamp'), kw('lamp'), kw('quay'), kw('lamp')]), 'town');
    expect(diags(r)).toEqual(['lore.invalid error duplicate_id town/lamp', 'lore.invalid error duplicate_id town/lamp', 'lore.invalid error duplicate_id town/lamp']);
    expect([...r.books[0]!.invalid.keys()]).toEqual([0, 1, 3]);
  });
  test('an entry failing the schema still shares its id', () => {
    const r = checkLoreBook(book([kw('lamp'), { id: 'lamp' }]), 'town');
    expect(invalidChecks(r)).toEqual({ 'town/lamp': ['schema', 'duplicate_id'] });
    expect(diags(r)).toEqual(['lore.invalid error duplicate_id town/lamp', 'lore.invalid error schema town/lamp', 'lore.invalid error duplicate_id town/lamp']);
  });
});

describe('regex_pattern (§6.2, E-2 / D-RE2)', () => {
  test('allowed patterns', () => {
    for (const p of ['ferr(y|ies)', '(?:a{10}){100}', '(?:a{10}b{100}){10}', 'a{1000}', '\\bmill\\b', '(?<name>x)y']) expect([p, loreRegexProblem(p, 'i')]).toEqual([p, undefined]);
  });
  test('refused patterns, each with its reason', () => {
    const cases: [string, RegExp][] = [
      ['(?<=old )mill', /lookaround/],
      ['(gull)\\s\\1', /backreference/],
      ['lamp(', /does not compile/],
      ['a{1001}', /at most 1,000/],
      ['(?:a{100}){11}', /product/],
      ['(?:(?:a{100})){11}', /product/],
      ['(?:x(?:a{100})y){11}', /product/],
      ['(?:(?:a{1000}){0}){2}', /product/], // 0 counts as 1; re2js would accept it
      ['(?:(?:a{100})*){11}', /product/], // an unbraced quantifier is transparent (Preset §7.5 rev 5; was R4-15)
      ['(a+)+', /not portable/],
    ];
    for (const [p, why] of cases) expect([p, loreRegexProblem(p)]).toEqual([p, expect.stringMatching(why)]);
  });
  test('LS-90 / §6.2 (was R4-11): a repeated flag fails regex_pattern and the pattern is listed; a flag outside imsu is the schema', () => {
    expect(loreRegexProblem('mill', 'ii')).toMatch(/repeated/);
    const r = checkLoreBook(book([rx('mill', 'mill', 'ii'), rx('bell', 'bell', 'ig')]), 'town');
    expect(invalidChecks(r)).toEqual({ 'town/mill': ['regex_pattern'], 'town/bell': ['schema'] });
    expect(r.books[0]!.invalid.get(0)!.regexErrors).toEqual(['mill']);
    expect(r.books[0]!.invalid.get(1)!.regexErrors).toEqual([]);
    // A letter outside imsu that is also repeated fails both checks (one finding per check, §3.2).
    const gg = checkLoreBook(book([rx('gull', 'gull', 'gg')]), 'town');
    expect(invalidChecks(gg)).toEqual({ 'town/gull': ['schema', 'regex_pattern'] });
    expect(gg.books[0]!.invalid.get(0)!.regexErrors).toEqual(['gull']);
  });
  test('L4-8 (§3.1, §6.2 since revision 5): a letter outside imsu is the schema only: no regex_pattern, no empty_match, no regex_errors', () => {
    // The brief's two triggers: `a*` with `g` (would match "" were the flags allowed) and `a` with `v`.
    const r = checkLoreBook(book([rx('star', 'a*', 'g'), rx('vee', 'a', 'v')]), 'town');
    expect(diags(r)).toEqual(['lore.invalid error schema town/star', 'lore.invalid error schema town/vee']);
    expect([...r.books[0]!.invalid.values()].map((f) => f.regexErrors)).toEqual([[], []]);
  });
  test('R7-1 (reading; §3.1 contradicts itself): `iiv` repeats a letter and holds one outside imsu, so it fails both checks', () => {
    // §3.1 / §6.2 / §6.9 and the schema description: a repeated flag is `regex_pattern`; §3.1's next sentence and the
    // editors' checker: a letter outside imsu is schema only. rp-core keeps both findings and lists the pattern.
    const r = checkLoreBook(book([rx('ivy', 'a', 'iiv'), rx('star', 'a*', 'iig')]), 'town');
    expect(invalidChecks(r)).toEqual({ 'town/ivy': ['schema', 'regex_pattern'], 'town/star': ['schema', 'regex_pattern'] });
    expect([...r.books[0]!.invalid.values()].map((f) => f.regexErrors)).toEqual([['a'], ['a*']]);
    // No empty_match for `a*`: its flags fail the schema (§6.2), and its pattern failed regex_pattern anyway.
    expect(diags(r).some((d) => d.includes('empty_match'))).toBe(false);
  });
  test('R7-2 (reading): a disallowed pattern whose flags fail the schema still fails regex_pattern (the flags sentence is about flags)', () => {
    const num = { id: 'num', content: 'x', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: '(', flags: 5 }] } };
    const r = checkLoreBook(book([rx('gee', '(', 'g'), num]), 'town');
    expect(invalidChecks(r)).toEqual({ 'town/gee': ['schema', 'regex_pattern'], 'town/num': ['schema', 'regex_pattern'] });
    expect([...r.books[0]!.invalid.values()].map((f) => f.regexErrors)).toEqual([['('], ['(']]);
  });
  test('LS-44: one finding per entry however many triggers fail; regex_errors in trigger order, once each', () => {
    const e = { id: 'mill', content: 'm', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'b(' }, { type: 'regex', pattern: 'ok' }, { type: 'regex', pattern: 'a(' }, { type: 'regex', pattern: 'b(' }] } };
    const r = checkLoreBook(book([e]), 'town');
    expect(diags(r)).toEqual(['lore.invalid error regex_pattern town/mill']);
    expect(r.books[0]!.invalid.get(0)!.regexErrors).toEqual(['b(', 'a(']);
  });
});

describe('window_range', () => {
  test('min_messages above max_messages', () => {
    const w = (min: number, max: number): Obj => ({ id: `w${min}${max}`, content: 'x', activation: { mode: 'always', window: { min_messages: min, max_messages: max } } });
    expect(diags(checkLoreBook(book([w(5, 2), w(2, 2), w(0, 9)]), 'town'))).toEqual(['lore.invalid error window_range town/w52']);
  });
});

describe('groups (LS-45, LS-8; §3.1, §6 step 6; L3-10, L3-11, L3-12; L4-9, was R6-11)', () => {
  test('zero_weights: a weighted group of a book without a namespace, every weight 0; all its members', () => {
    const r = checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0 }), grouped('b', { names: ['crew'], weight: 0 }), kw('cook')]), 'town');
    expect(diags(r)).toEqual(['lore.invalid error zero_weights town/a', 'lore.invalid error zero_weights town/b']);
  });
  test('no zero_weights in a namespace, under select order, or when one weight is above 0', () => {
    const zero = [grouped('a', { names: ['crew'], weight: 0 }), grouped('b', { names: ['crew'], weight: 0 })];
    expect(checkLoreBook(book(zero, { book: { name: 'T', namespace: 'harbor' } }), 'town').diagnostics).toEqual([]);
    expect(checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0, select: 'order' }), grouped('b', { names: ['crew'], weight: 0, select: 'order' })]), 'town').diagnostics).toEqual([]);
    expect(checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0 }), grouped('b', { names: ['crew'], weight: 1 })]), 'town').diagnostics).toEqual([]);
  });
  test('a one-member group with weight 0 is invalid by the letter of §3.1', () => {
    expect(diags(checkLoreBook(book([grouped('a', { names: ['solo'], weight: 0 })]), 'town'))).toEqual(['lore.invalid error zero_weights town/a']);
  });
  test('the effective select is the first valid member\'s, in (rank, binding, id) order; an invalid one is skipped', () => {
    // `a` would come first but is invalid (window_range), so `b` (order) decides; `c` (weight) gets the lint, and so
    // does the invalid member `a` (weight), a member all the same (§6 step 6; §6.8: lints on invalid entries too).
    const a = { ...grouped('a', { names: ['crew'] }), activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['a'] }], group: { names: ['crew'] }, window: { min_messages: 3, max_messages: 1 } } };
    const r = checkLoreBook(book([grouped('c', { names: ['crew'] }), a, grouped('b', { names: ['crew'], select: 'order' })]), 'town');
    expect(r.groups.get(groupKey(undefined, 'town', 'crew'))).toEqual({ select: 'order', members: ['town/b', 'town/c'] });
    expect(diags(r)).toEqual(['lore.lint warning group_select town/c', 'lore.invalid error window_range town/a', 'lore.lint warning group_select town/a']);
  });
  test('zero_weights members still count for the effective select (§3.1: valid apart from zero_weights; was R4-8)', () => {
    const r = checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0 }), grouped('b', { names: ['crew'], weight: 0, select: 'score' })]), 'town');
    expect(r.groups.get(groupKey(undefined, 'town', 'crew'))!.select).toBe('weight');
    // `b` is invalid (zero_weights) and its select differs: it gets the group_select lint too (§6.8, L2-39).
    expect(diags(r)).toEqual(['lore.invalid error zero_weights town/a', 'lore.invalid error zero_weights town/b', 'lore.lint warning group_select town/b']);
  });
  test('§6 step 6 (L3-10; was R5-1): a group with no valid member has no select and gives no group_select', () => {
    const bad = (id: string, select: string): Obj => ({ ...grouped(id, { names: ['crew'], select }), password: 'p' });
    const r = checkLoreBook(book([bad('a', 'order'), bad('b', 'weight'), bad('c', 'score')]), 'town');
    expect(r.groups.has(groupKey(undefined, 'town', 'crew'))).toBe(false);
    expect(diags(r).filter((d) => d.startsWith('lore.lint'))).toEqual([]);
  });
  test('L3-11 (§3.1; R5-2 superseded): zero_weights looks at every member, valid or not', () => {
    // `b` (weight 5) is invalid for another reason; it still has a weight, so the group is not a zero group and `a`
    // gets nothing.
    const b = { ...grouped('b', { names: ['crew'], weight: 5 }), password: 'p' };
    expect(diags(checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0 }), b]), 'town'))).toEqual(['lore.invalid error schema town/b', 'lore.invalid error reserved_name town/b']);
    // With `b` at weight 0 too, every member weighs 0: both get zero_weights, the invalid `b` as a second finding.
    const b0 = { ...grouped('b', { names: ['crew'], weight: 0 }), password: 'p' };
    expect(diags(checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0 }), b0]), 'town'))).toEqual([
      'lore.invalid error zero_weights town/a',
      'lore.invalid error schema town/b',
      'lore.invalid error reserved_name town/b',
      'lore.invalid error zero_weights town/b',
    ]);
    // "Every weight is 0", never a sum: a schema-invalid negative weight does not make a zero group.
    const neg = grouped('n', { names: ['crew'], weight: -5 });
    expect(diags(checkLoreBook(book([grouped('a', { names: ['crew'], weight: 5 }), neg]), 'town'))).toEqual(['lore.invalid error schema town/n']);
    // An entry in two zero groups gets one zero_weights.
    const twice = grouped('t', { names: ['crew', 'watch'], weight: 0 });
    expect(diags(checkLoreBook(book([twice, grouped('w', { names: ['watch'], weight: 0 })]), 'town'))).toEqual(['lore.invalid error zero_weights town/t', 'lore.invalid error zero_weights town/w']);
  });
  test('L4-9 (§3.1 since revision 5; was R6-11): a weight that is not a number counts as the default 100', () => {
    const odd = grouped('b', { names: ['crew'], weight: '0' });
    expect(diags(checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0 }), odd]), 'town'))).toEqual(['lore.invalid error schema town/b']);
    // The brief's group {a: weight 0, b: weight null}: `schema` on b only; a stays valid, no zero_weights.
    const r = checkLoreBook(book([grouped('a', { names: ['crew'], weight: 0 }), grouped('b', { names: ['crew'], weight: null })]), 'town');
    expect(diags(r)).toEqual(['lore.invalid error schema town/b']);
    expect(invalidChecks(r)).toEqual({ 'town/b': ['schema'] });
    expect(r.groups.get(groupKey(undefined, 'town', 'crew'))).toEqual({ select: 'weight', members: ['town/a'] });
  });
  test('L3-10: a group with no member valid apart from zero_weights gives no group_select and no zero_weights', () => {
    const bad = (id: string, select: string): Obj => ({ ...grouped(id, { names: ['crew'], select, weight: 0 }), password: 'p' });
    const r = checkLoreBook(book([bad('a', 'weight'), bad('b', 'order')]), 'town');
    expect(r.groups.has(groupKey(undefined, 'town', 'crew'))).toBe(false);
    expect(diags(r).filter((d) => d.includes('zero_weights') || d.includes('group_select'))).toEqual([]);
  });
  test('L3-12 corner: an entry invalid only through zero_weights of one group still sets the select of another it leads', () => {
    // `a-x` (select weight, weight 0) is alone in `solo`, so it is invalid (zero_weights); it comes first in `pair`,
    // whose select is still its `weight` (valid apart from zero_weights), so `b-y` (select order) gets group_select.
    // `pair` is not a zero group: `b-y` has the default weight 100.
    const ax = grouped('a-x', { names: ['solo', 'pair'], weight: 0 });
    const by = grouped('b-y', { names: ['pair'], select: 'order' });
    const r = checkLoreBook(book([ax, by]), 'town');
    expect(r.groups.get(groupKey(undefined, 'town', 'pair'))).toEqual({ select: 'weight', members: ['town/a-x', 'town/b-y'] });
    expect(diags(r)).toEqual(['lore.invalid error zero_weights town/a-x', 'lore.lint warning group_select town/b-y']);
  });
  test('a namespace group spans books: rank first, then binding id; one lint per differing member', () => {
    const ns = { book: { name: 'T', namespace: 'harbor' } };
    const r = checkLoreBooks([
      { binding: 'zed', rank: 1, doc: book([grouped('x', { names: ['watch'], select: 'order' })], ns) },
      { binding: 'abe', rank: 2, doc: book([grouped('y', { names: ['watch', 'Watch'] }), grouped('z', { names: ['watch'], select: 'order' })], ns) },
      { binding: 'cat', rank: 1, doc: book([grouped('w', { names: ['watch'] })], ns) },
    ]);
    expect(r.groups.get(groupKey('harbor', 'any', 'watch'))).toEqual({ select: 'weight', members: ['cat/w', 'zed/x', 'abe/y', 'abe/z'] });
    // `y` is also in group "Watch" (case-sensitive, §6.6), where it agrees with itself: still one lint for `y`.
    expect(diags(r).sort()).toEqual(['lore.lint warning group_select abe/z', 'lore.lint warning group_select zed/x']);
  });
  test('group names compare after NFC', () => {
    const r = checkLoreBook(book([grouped('a', { names: ['café'] }), grouped('b', { names: ['café'], select: 'order' })]), 'town');
    expect(diags(r)).toEqual(['lore.lint warning group_select town/b']);
  });
});

describe('parents (LS-46; R4-5)', () => {
  test('unknown_parent: a lint for the entry that names it; the entry stays valid', () => {
    const r = checkLoreBook(book([kw('kitchen'), kw('salt', { parent: 'pantry' }), kw('spice', { parent: 'kitchen' })]), 'town');
    expect(r.books[0]!.invalid.size).toBe(0);
    expect(diags(r)).toEqual(['lore.lint warning unknown_parent town/salt']);
  });
  test('parent_cycle: each entry on the cycle, a self-parent included; a chain into a cycle gets none', () => {
    const r = checkLoreBook(book([kw('n', { parent: 's' }), kw('s', { parent: 'n' }), kw('e', { parent: 'n' }), kw('me', { parent: 'me' })]), 'town');
    expect(r.books[0]!.invalid.size).toBe(0);
    expect(diags(r)).toEqual(['lore.lint warning parent_cycle town/n', 'lore.lint warning parent_cycle town/s', 'lore.lint warning parent_cycle town/me']);
  });
  test('parents resolve over every entry with an id, invalid or disabled: a duplicated id is not unknown', () => {
    const r = checkLoreBook(book([kw('lamp'), kw('lamp'), kw('post', { parent: 'lamp' }), kw('pier', { parent: 'old', enabled: false }), kw('old', { enabled: false, password: 'x' })]), 'town');
    expect(diags(r).filter((d) => d.startsWith('lore.lint'))).toEqual([]);
  });
});

describe('lints on invalid entries (§6.8, Lore 0.1 revision 3; L2-39, R4-19 superseded)', () => {
  test('an invalid entry gets its lints; it still counts as a parent target and as a cycle member', () => {
    // `salt` is invalid (duplicate id) and names an unknown parent; `n` and `s` form a cycle, `s` invalid (a bad regex).
    const r = checkLoreBook(
      book([kw('salt', { parent: 'pantry' }), kw('salt'), kw('n', { parent: 's' }), rx('s', 'lamp(', undefined, { parent: 'n' }), kw('post', { parent: 'salt' })]),
      'town',
    );
    expect(diags(r)).toEqual([
      'lore.invalid error duplicate_id town/salt',
      'lore.lint warning unknown_parent town/salt',
      'lore.invalid error duplicate_id town/salt',
      'lore.lint warning parent_cycle town/n',
      'lore.invalid error regex_pattern town/s',
      'lore.lint warning parent_cycle town/s',
    ]);
  });
});

describe('empty_match (§6.2; L3-15; L4-8, was R6-13)', () => {
  test('an allowed regex trigger that finds a match in "" (its flags plus u) warns; the entry stays valid', () => {
    const warn = ['q*', '^', '\\B', '(?:)', 'x{0}', 'a|', '[^]*', '\\s*'];
    const quiet = ['\\b', '.+', 'mill?', 'q+'];
    const r = checkLoreBook(book([...warn.map((p, i) => rx(`w${i}`, p)), ...quiet.map((p, i) => rx(`q${i}`, p)), rx('ci', '(?:mill)?', 'i'), rx('ml', '$', 'm')]), 'town');
    expect(r.books[0]!.invalid.size).toBe(0);
    expect(diags(r)).toEqual([...warn.map((_, i) => `lore.lint warning empty_match town/w${i}`), 'lore.lint warning empty_match town/ci', 'lore.lint warning empty_match town/ml']);
    expect(r.diagnostics[0]!.path).toBe('/entries/0/activation/triggers/0');
  });
  test('one lint per entry; a trigger that fails regex_pattern (or a flag outside imsu) gets none; invalid entries too', () => {
    const two = { id: 'two', content: 't', activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['two'] }, { type: 'regex', pattern: 'a*' }, { type: 'regex', pattern: '^' }] } };
    const r = checkLoreBook(book([two, rx('loop', '(a*)*'), rx('rep', 'a*', 'ii'), rx('dup', 'a*'), rx('dup', 'b')]), 'town');
    expect(diags(r)).toEqual([
      'lore.lint warning empty_match town/two',
      'lore.invalid error regex_pattern town/loop',
      'lore.invalid error regex_pattern town/rep',
      'lore.invalid error duplicate_id town/dup',
      'lore.lint warning empty_match town/dup',
      'lore.invalid error duplicate_id town/dup',
    ]);
    expect(r.diagnostics[0]!.path).toBe('/entries/0/activation/triggers/1');
    // `x` is outside imsu: a schema failure, and no lint (§6.2 "flags that fail the schema don't"; was R6-13).
    expect(diags(checkLoreBook(book([rx('ex', 'a*', 'x')]), 'town'))).toEqual(['lore.invalid error schema town/ex']);
    // An empty pattern fails the schema but not regex_pattern: the entry is invalid and gets the lint as well (§6.2).
    expect(diags(checkLoreBook(book([rx('blank', '')]), 'town'))).toEqual(['lore.invalid error schema town/blank', 'lore.lint warning empty_match town/blank']);
  });
  test('§6.2 since revision 5 (was R6-13): flags that are not a string, or letters outside imsu (`g`), give no lint; absent flags do', () => {
    const odd = (id: string, flags: unknown): Obj => ({ id, content: 'x', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'b*', flags }] } });
    expect(diags(checkLoreBook(book([odd('num', 5), odd('gee', 'g')]), 'town'))).toEqual(['lore.invalid error schema town/num', 'lore.invalid error schema town/gee']);
    expect(diags(checkLoreBook(book([rx('none', 'b*')]), 'town'))).toEqual(['lore.lint warning empty_match town/none']);
  });
  test('L3-15: one trigger fails regex_pattern and another matches "": both findings on the entry', () => {
    const both = { id: 'both', content: 'x', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: '(?=a)' }, { type: 'regex', pattern: 'b*' }] } };
    expect(diags(checkLoreBook(book([both]), 'town'))).toEqual(['lore.invalid error regex_pattern town/both', 'lore.lint warning empty_match town/both']);
  });
});

describe('group membership with non-string names (§6 step 6; was R5-1)', () => {
  test('a names array that also holds a non-string item fails schema, and its string items still make a member', () => {
    const r = checkLoreBook(book([grouped('a', { names: ['g'], select: 'weight' }), grouped('b', { names: ['g', 7], select: 'order' })]), 'town');
    expect(diags(r)).toEqual(['lore.invalid error schema town/b', 'lore.lint warning group_select town/b']);
  });
});

describe('unbound books (§3.1, L2-11)', () => {
  test('an unbound book\'s entries are not checked: no entry finding, nothing invalid', () => {
    const entryReserved = kw('mill', { extensions: { x: { endpoint: 'e' } } });
    for (const more of [{ joiner: 3 }, { extensions: { x: { api_key: 'k' } } }]) {
      const r = checkLoreBook(book([entryReserved, kw('lamp'), kw('lamp'), { id: 7 }, rx('q', 'q*', undefined, { parent: 'none' })], more), 'town');
      expect(r.books[0]!.bound).toBe(false);
      expect(r.books[0]!.invalid.size).toBe(0);
      expect(r.diagnostics.map((d) => d.ref)).toEqual(['town']);
    }
  });
});

describe('several books', () => {
  test('an unbound book takes no part in groups; findings are per book, in input order', () => {
    const r = checkLoreBooks([
      { binding: 'sea', rank: 1, doc: book([grouped('a', { names: ['g'], select: 'order' })], { book: { name: 'S', namespace: 'n' }, extensions: { x: { proxy: 'p' } } }) },
      { binding: 'town', rank: 2, doc: book([grouped('b', { names: ['g'] })], { book: { name: 'T', namespace: 'n' } }) },
    ]);
    expect(r.books.map((b) => b.bound)).toEqual([false, true]);
    expect(r.groups.get(groupKey('n', 'x', 'g'))).toEqual({ select: 'weight', members: ['town/b'] });
    expect(diags(r)).toEqual(['lore.invalid error reserved_name sea']);
  });
});
