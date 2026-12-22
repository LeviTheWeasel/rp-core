// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// D-259: LoreVerdict.wokenBy, the entries whose fed text woke a recursion activation. It is
// reporting only and exists only under explain, so every run here is checked three ways:
// - without explain: the same fired, cut, used, regexErrors, expand() calls and rng draws;
// - with explain but the attribution matcher muted (it then finds nothing): the same verdicts minus
//   wokenBy, passes, count() / rawCount() / expand() calls, rng draws, and the same calls on the
//   run's own KeyMatcher;
// - and no count(), rawCount(), expand() or run-matcher call comes from inside the attribution
//   (engine.ts's `wokenBy` closure, found by its stack frame).
// (The count() sequence itself differs with and without explain, as it did before D-259: explain
// counts every verdict's tokens. The muted run is the baseline for it.)
// Then the attribution itself on made-up books, and invariants over a few hundred random runs.
import { describe, expect, spyOn, test } from 'bun:test';
import type { LoreEntry } from '../../src/formats/native.ts';
import { runLore, type LoreRunInput, type LoreRunResult, type LoreSource, type LoreVerdict } from '../../src/lore/engine.ts';
import { KeyMatcher, type KeyMatch, type KeyOptions } from '../../src/lore/keys.ts';
import type { PastFire } from '../../src/lore/timers.ts';
import * as rng from '../../src/prompt/rng.ts';
import { chars, entry, ids, source, verdict } from '../lore/fixtures.ts';

type Base = Omit<LoreRunInput, 'count' | 'rawCount' | 'expand' | 'explain'>;

interface Observed {
  res: LoreRunResult;
  counts: string[];
  rawCounts: string[];
  expands: string[];
  draws: string[];
  /** Calls on the run's own KeyMatcher (the first instance that matches anything). */
  matcherCalls: string[];
  matchers: number;
  /** Callback and run-matcher calls made from inside the attribution: must stay empty. */
  fromAttribution: string[];
  /** Calls on the attribution's own matcher, and how many of them came through its frame. */
  attributionCalls: number;
  attributionFramed: number;
}

/** The engine's attribution closure (src/lore/engine.ts, runLore's `wokenBy`), as a stack frame. */
const ATTRIBUTION_FRAME = /\bat wokenBy \(/;
const inAttribution = (): boolean => ATTRIBUTION_FRAME.test(new Error().stack ?? '');

const originalMatch = KeyMatcher.prototype.match;
const originalSubRng = rng.subRng;

/**
 * One run with every callback, rng draw and KeyMatcher call recorded. `mute`: any KeyMatcher but
 * the run's own finds nothing, so the attribution names no one. The run's matcher is the first
 * instance to match: the attribution only looks once a recursion loop activated an entry, which
 * the run's matcher did first.
 */
function observe(base: Base, explain: boolean, mute = false): Observed {
  const o: Observed = { res: undefined as unknown as LoreRunResult, counts: [], rawCounts: [], expands: [], draws: [], matcherCalls: [], matchers: 0, fromAttribution: [], attributionCalls: 0, attributionFramed: 0 };
  const seen: KeyMatcher[] = [];
  const note = (what: string): void => {
    if (inAttribution()) o.fromAttribution.push(what);
  };
  const match = spyOn(KeyMatcher.prototype, 'match').mockImplementation(function (this: KeyMatcher, keys: readonly string[], text: string, opts: KeyOptions): KeyMatch {
    if (!seen.includes(this)) seen.push(this);
    if (this === seen[0]) {
      o.matcherCalls.push(JSON.stringify([keys, text, opts]));
      note(`match ${text}`);
    } else {
      o.attributionCalls++;
      if (inAttribution()) o.attributionFramed++;
      if (mute) return { matched: [], regexErrors: [] };
    }
    return originalMatch.call(this, keys, text, opts);
  });
  const sub = spyOn(rng, 'subRng').mockImplementation((seed: number, label: string) => {
    const g = originalSubRng(seed, label);
    return () => {
      const v = g();
      o.draws.push(`${label}:${v}`);
      return v;
    };
  });
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 64;
  try {
    o.res = runLore({
      ...base,
      explain,
      count: (t) => (o.counts.push(t), note(`count ${t}`), chars(t)),
      ...(explain ? { rawCount: (t: string) => (o.rawCounts.push(t), note(`rawCount ${t}`), 2 * t.length) } : {}),
      expand: (key, content) => (o.expands.push(`${key}|${content}`), note(`expand ${content}`), content),
    });
  } finally {
    Error.stackTraceLimit = limit;
    match.mockRestore();
    sub.mockRestore();
  }
  o.matchers = seen.length;
  return o;
}

const withoutWokenBy = (vs: readonly LoreVerdict[] | undefined): LoreVerdict[] | undefined =>
  vs?.map((v) => {
    const { wokenBy: _, ...rest } = v;
    return rest;
  });

const decisions = (r: LoreRunResult) => ({ fired: r.fired, cut: r.cut, used: r.used, regexErrors: r.regexErrors });

/** Runs `base` three ways and checks the parity of D-259; returns the explained run. */
function checked(base: Base): LoreRunResult {
  const on = observe(base, true);
  const off = observe(base, false);
  const muted = observe(base, true, true);
  expect(on.matchers).toBeLessThanOrEqual(2);
  expect(off.matchers).toBeLessThanOrEqual(1);
  // Explain changes no decision, expands nothing more and draws nothing more.
  expect(decisions(off.res)).toEqual(decisions(on.res));
  expect(off.expands).toEqual(on.expands);
  expect(off.draws).toEqual(on.draws);
  // The attribution changes nothing else explain reports, and calls nothing the run sees.
  for (const v of muted.res.verdicts ?? []) expect('wokenBy' in v).toBe(false);
  expect(decisions(muted.res)).toEqual(decisions(on.res));
  expect(withoutWokenBy(muted.res.verdicts)).toEqual(withoutWokenBy(on.res.verdicts));
  expect(muted.res.passes).toBe(on.res.passes as number);
  expect(muted.counts).toEqual(on.counts);
  expect(muted.rawCounts).toEqual(on.rawCounts);
  expect(muted.expands).toEqual(on.expands);
  expect(muted.draws).toEqual(on.draws);
  expect(muted.matcherCalls).toEqual(on.matcherCalls);
  // The attribution itself calls nothing the run sees. Its own matcher is reached only through
  // its frame (so ATTRIBUTION_FRAME still names it), and only when a recursion loop woke something.
  expect(on.fromAttribution).toEqual([]);
  expect(muted.fromAttribution).toEqual([]);
  expect(on.attributionFramed).toBe(on.attributionCalls);
  if ((on.res.verdicts ?? []).some((v) => v.via === 'recursion')) expect(on.attributionCalls).toBeGreaterThan(0);
  expect(off.attributionCalls).toBe(0);
  return on.res;
}

const base = (sources: LoreSource[], scan: string[] = [], patch: Partial<Base> = {}): Base => ({ sources, scan, chatLength: 1, fires: [], seed: 1, budget: Infinity, ...patch });
/** One book 'b'. */
const one = (entries: LoreEntry[], scan: string[] = [], patch: Partial<Base> = {}): LoreRunResult => checked(base([source('b', entries)], scan, patch));
/** A constant entry with the given content. */
const c = (id: string, content: string, patch: Partial<LoreEntry> = {}): LoreEntry => entry(id, { constant: true, content, ...patch });
const refs = (...idList: string[]) => idList.map((id) => ({ book: 'b', id }));

describe('who woke an entry', () => {
  test('the fed entry whose text holds the key', () => {
    const res = one([c('gate', 'a lamp', { order: 500 }), c('other', 'a chair', { order: 400 }), entry('rec', { keys: ['lamp'] })]);
    expect(verdict(res, 'rec')).toMatchObject({ fired: true, why: 'recursion', via: 'recursion', loop: 1, wokenBy: refs('gate') });
  });

  test('every fed text that holds a key, in acceptance order (sticky first, then gather order)', () => {
    const fires: PastFire[] = [{ book: 'b', id: 'sti', why: 'key', at: 0 }];
    const res = one([c('lo', 'amber', { order: 100 }), c('hi', 'the amber', { order: 300 }), entry('sti', { keys: ['nowhere'], sticky: 3, content: 'amber too', order: 50 }), entry('w', { keys: ['amber'], order: 10 })], [], { fires });
    expect(ids(res.fired).slice(0, 3)).toEqual(['sti', 'hi', 'lo']);
    expect(verdict(res, 'w').wokenBy).toEqual(refs('sti', 'hi', 'lo'));
  });

  test('cross-pass: a loop-2 activation names the loop-1 text, and the loop-0 text when it holds a key too', () => {
    const res = one([
      c('a', 'amber', { order: 500 }),
      entry('b1', { keys: ['amber'], content: 'birch', order: 400 }),
      entry('w', { keys: ['amber'], secondary: ['birch'], order: 300 }),
      entry('only', { keys: ['birch'], order: 200 }),
    ]);
    expect(verdict(res, 'b1')).toMatchObject({ why: 'recursion', loop: 1, wokenBy: refs('a') });
    expect(verdict(res, 'w')).toMatchObject({ why: 'recursion', loop: 2, matched: ['amber', 'birch'], wokenBy: refs('a', 'b1') });
    expect(verdict(res, 'only')).toMatchObject({ why: 'recursion', loop: 2, wokenBy: refs('b1') });
  });

  test('woken across books: the ref names the feeding book', () => {
    const res = checked(base([source('one', [c('f', 'amber')]), source('two', [entry('w', { keys: ['amber'] })])]));
    expect(verdict(res, 'w', 'two').wokenBy).toEqual([{ book: 'one', id: 'f' }]);
  });
});

describe('keys the chat already holds are not what woke it', () => {
  test('secondary-only: the primary key is in the chat, so only the text with the secondary key is named', () => {
    const res = one([c('f1', 'amber again', { order: 500 }), c('f2', 'birch', { order: 400 }), entry('w', { keys: ['amber'], secondary: ['birch'] })], ['Ada: the amber hall']);
    expect(verdict(res, 'w')).toMatchObject({ why: 'recursion', loop: 1, matched: ['amber', 'birch'], wokenBy: refs('f2') });
  });

  test('and_all: secondary keys the chat holds are left out too', () => {
    const res = one([c('f1', 'birch', { order: 500 }), c('f2', 'cedar', { order: 400 }), entry('w', { keys: ['amber'], secondary: ['birch', 'cedar'], logic: 'and_all' })], ['Ada: amber and birch']);
    expect(verdict(res, 'w')).toMatchObject({ why: 'recursion', matched: ['amber', 'birch', 'cedar'], wokenBy: refs('f2') });
  });
});

describe('not_any / not_all secondary keys never wake', () => {
  test('not_all: a text holding only a matched not_all key is not named', () => {
    const res = one([c('g', 'birch', { order: 500 }), c('f', 'amber', { order: 400 }), entry('w', { keys: ['amber'], secondary: ['birch', 'cedar'], logic: 'not_all' })]);
    expect(verdict(res, 'w')).toMatchObject({ fired: true, why: 'recursion', matched: ['amber', 'birch'], wokenBy: refs('f') });
  });

  test('not_any: the matched primary keys are what is looked for', () => {
    const res = one([c('g', 'cedar dusk', { order: 500 }), c('f', 'amber', { order: 400 }), entry('w', { keys: ['amber', 'dusk'], secondary: ['birch'], logic: 'not_any' })]);
    expect(verdict(res, 'w')).toMatchObject({ fired: true, why: 'recursion', matched: ['amber', 'dusk'], wokenBy: refs('g', 'f') });
  });
});

describe('who never wakes', () => {
  test('an entry with preventRecursion, even when its text holds the key', () => {
    const res = one([c('p', 'amber', { order: 500, preventRecursion: true }), c('f', 'amber', { order: 400 }), entry('w', { keys: ['amber'] })]);
    expect(verdict(res, 'w').wokenBy).toEqual(refs('f'));
    const alone = one([c('p', 'amber', { preventRecursion: true }), entry('w', { keys: ['amber'] })]);
    expect(verdict(alone, 'w')).toMatchObject({ fired: false, why: 'no-key-match' });
    expect('wokenBy' in verdict(alone, 'w')).toBe(false);
  });

  test('an entry of a non-recursive book (it feeds nothing)', () => {
    const res = checked(base([source('quiet', [c('q', 'amber')], { recursive: false }), source('loud', [c('f', 'amber'), entry('w', { keys: ['amber'] })])]));
    expect(verdict(res, 'w', 'loud').wokenBy).toEqual([{ book: 'loud', id: 'f' }]);
  });

  test('an entry whose expanded text is empty', () => {
    const b = base([source('b', [c('e', 'amber', { order: 500 }), c('f', 'amber', { order: 400 }), entry('w', { keys: ['amber'] })])]);
    const res = runLore({ ...b, explain: true, count: chars, expand: (key, content) => (key.endsWith('\u0000e') ? '' : content) });
    expect(ids(res.fired)).toEqual(['e', 'f', 'w']);
    expect(verdict(res, 'w').wokenBy).toEqual(refs('f'));
  });
});

describe('a match across the join of two texts names no one', () => {
  test('between the chat and the buffer', () => {
    const res = one([c('f', 'birch'), entry('w', { keys: ['/amber\\s+birch/'] })], ['Ada: the amber']);
    const v = verdict(res, 'w');
    expect(v).toMatchObject({ fired: true, why: 'recursion', via: 'recursion', loop: 1 });
    expect('wokenBy' in v).toBe(false);
  });

  test('between two fed texts', () => {
    const res = one([c('f1', 'amber', { order: 500 }), c('f2', 'birch', { order: 400 }), entry('w', { keys: ['/amber\\s+birch/'] })]);
    const v = verdict(res, 'w');
    expect(v).toMatchObject({ fired: true, why: 'recursion', loop: 1 });
    expect('wokenBy' in v).toBe(false);
  });

  test('a key matched across a join is dropped while another key still names its text', () => {
    const res = one([c('f1', 'amber', { order: 500 }), c('f2', 'birch', { order: 400 }), entry('w', { keys: ['/amber\\s+birch/', 'birch'] })]);
    expect(verdict(res, 'w').wokenBy).toEqual(refs('f2'));
  });
});

describe('stops after a recursion activation carry it; other verdicts never do', () => {
  test('chance', () => {
    const res = one([c('gate', 'a lamp', { order: 500 }), entry('rec', { keys: ['lamp'], probability: 0 })]);
    expect(verdict(res, 'rec')).toMatchObject({ why: 'chance', via: 'recursion', wokenBy: refs('gate') });
  });

  test('budget-cut, tried and after the overflow', () => {
    const res = one([c('gate', 'a lamp', { order: 500 }), entry('r1', { keys: ['lamp'], content: 'x'.repeat(20), order: 400 }), entry('r2', { keys: ['lamp'], content: 'y', order: 300 })], [], { budget: 10 });
    expect(verdict(res, 'r1')).toMatchObject({ why: 'budget-cut', via: 'recursion', wokenBy: refs('gate') });
    expect(verdict(res, 'r2')).toMatchObject({ why: 'budget-cut', via: 'recursion', detail: { overflowed: true }, wokenBy: refs('gate') });
  });

  test('group-lost at loop 2 names what was fed by then', () => {
    const res = one([c('gate', 'a lamp', { order: 500 }), entry('r1', { keys: ['lamp'], groups: ['g'], content: 'lamp lit' }), entry('r2', { keys: ['lamp'], groups: ['g'], content: 'lamp lit' })]);
    const w = verdict(res, 'r1').fired ? 'r1' : 'r2';
    const l = w === 'r1' ? 'r2' : 'r1';
    expect(verdict(res, w)).toMatchObject({ why: 'recursion', loop: 1, wokenBy: refs('gate') });
    expect(verdict(res, l)).toMatchObject({ why: 'group-lost', via: 'recursion', loop: 2, wokenBy: refs('gate', w) });
  });

  test('key, constant, a group loser matched by the chat again, exclude-recursion and the recursion limit', () => {
    const res = one(
      [
        c('gate', 'beta k1 x', { order: 900 }),
        entry('key', { keys: ['dragon'] }),
        entry('a', { keys: ['x'], groups: ['g'] }),
        entry('b', { keys: ['x'], groups: ['g'] }),
        entry('excl', { keys: ['beta'], excludeRecursion: true }),
        entry('l1', { keys: ['k1'], content: 'k2' }),
        entry('l2', { keys: ['k2'], content: 'k3' }),
        entry('l3', { keys: ['k3'], content: 'k4' }),
        entry('l4', { keys: ['k4'] }),
      ],
      ['Ada: a dragon x'],
    );
    for (const id of ['gate', 'key', 'a', 'b', 'excl', 'l4']) expect([id, 'wokenBy' in verdict(res, id)]).toEqual([id, false]);
    expect(verdict(res, 'excl').why).toBe('exclude-recursion');
    expect(verdict(res, 'l4').detail?.recursionLimit).toBeDefined();
    expect(verdict(res, 'l3').wokenBy).toEqual(refs('l2'));
  });

  test('without explain there are no verdicts to carry it', () => {
    const res = runLore({ ...base([source('b', [c('gate', 'a lamp'), entry('rec', { keys: ['lamp'] })])]), count: chars, expand: (_k, t) => t });
    expect(res.verdicts).toBeUndefined();
    expect(ids(res.fired)).toEqual(['gate', 'rec']);
  });
});

// ---- random runs ---------------------------------------------------------------------------------

const WORDS = ['amber', 'birch', 'cedar', 'dusk', 'ember', 'fjord', 'grove', 'haven', 'iris', 'juniper'];
const REGEX_KEYS = ['/amber\\s+birch/', '/ced(ar)?/i', '/^dusk/', '/(?<=a)b/', '/grove$/m'];
const LOGIC = ['and_any', 'and_all', 'not_any', 'not_all'] as const;
const KEYS = ['@card', 'b1', 'b2', '@persona'];

/** A random run over made-up books: every engine option, regex keys (one invalid), timers, budgets. */
function randomRun(n: number): Base {
  const r = rng.mulberry32(0x5eed + n * 7919);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
  const chance = (p: number): boolean => r() < p;
  const words = (max: number): string[] => Array.from({ length: Math.floor(r() * (max + 1)) }, () => pick(WORDS));
  const key = (): string => (chance(0.12) ? pick(REGEX_KEYS) : chance(0.04) ? ' ' : pick(WORDS));
  const sources: LoreSource[] = [];
  const fires: PastFire[] = [];
  const chatLength = 1 + Math.floor(r() * 6);
  const nSources = 1 + Math.floor(r() * 3);
  for (let s = 0; s < nSources; s++) {
    const entries: LoreEntry[] = [];
    const nEntries = 2 + Math.floor(r() * 10);
    for (let i = 0; i < nEntries; i++) {
      const e: LoreEntry = { id: `e${i}`, content: chance(0.08) ? '' : words(4).join(chance(0.2) ? '\n' : ' '), keys: Array.from({ length: Math.floor(r() * 3) }, key), position: 'before' };
      if (chance(0.15)) e.constant = true;
      if (chance(0.3)) {
        e.secondary = Array.from({ length: 1 + Math.floor(r() * 2) }, key);
        if (chance(0.7)) e.logic = pick(LOGIC);
      }
      if (chance(0.15)) e.groups = [pick(['g1', 'g2', 'g1 '])];
      if (chance(0.1)) e.groupWeight = pick([0, 1, 50, 300]);
      if (chance(0.3)) e.probability = pick([0, 30, 50, 90, 100]);
      if (chance(0.15)) e.preventRecursion = true;
      if (chance(0.1)) e.excludeRecursion = true;
      if (chance(0.1)) e.ignoreBudget = true;
      if (chance(0.05)) e.enabled = false;
      if (chance(0.08)) e.sticky = 1 + Math.floor(r() * 3);
      if (chance(0.08)) e.cooldown = 1 + Math.floor(r() * 3);
      if (chance(0.06)) e.delay = 1 + Math.floor(r() * 5);
      if (chance(0.5)) e.order = pick([50, 100, 200]);
      if (chance(0.1)) e.scanDepth = pick([0, 1, 3]);
      if (chance(0.1)) e.caseSensitive = true;
      if (chance(0.1)) e.wholeWords = false;
      if (chance(0.1)) e.title = `T${i}`;
      entries.push(e);
      if (chance(0.1)) fires.push({ book: KEYS[s] as string, id: e.id, why: 'key', at: Math.floor(r() * chatLength) });
    }
    const patch = { ...(chance(0.2) ? { recursive: false } : {}), ...(chance(0.1) ? { match: 'stem' as const } : {}), ...(chance(0.2) ? { scanDepth: pick([1, 2, 4]) } : {}) };
    sources.push(source(KEYS[s] as string, entries, patch));
  }
  const scan = Array.from({ length: Math.floor(r() * 4) }, () => `${pick(['Ada', 'Bo'])}: ${words(5).join(' ')}`);
  return base(sources, scan, { chatLength, fires, seed: Math.floor(r() * 1e6), budget: chance(0.4) ? Infinity : 8 + Math.floor(r() * 70) });
}

describe('random runs', () => {
  test('parity with and without explain and the attribution; wokenBy only names fed entries, in acceptance order', () => {
    let recursionVia = 0;
    let named = 0;
    for (let n = 0; n < 300; n++) {
      const b = randomRun(n);
      const res = checked(b);
      const firedAt = new Map(res.fired.map((h, i) => [`${h.book}:${h.id}`, { hit: h, i }]));
      for (const v of res.verdicts ?? []) {
        if (v.via === 'recursion') recursionVia++;
        if (v.wokenBy === undefined) continue;
        named++;
        expect(v.via).toBe('recursion');
        expect(v.wokenBy.length).toBeGreaterThan(0);
        let last = -1;
        for (const w of v.wokenBy) {
          expect(w.book === v.book && w.id === v.id).toBe(false);
          const f = firedAt.get(`${w.book}:${w.id}`);
          expect(f).toBeDefined();
          if (!f) continue;
          expect(f.i).toBeGreaterThan(last);
          last = f.i;
          expect(f.hit.loop).toBeLessThan(v.loop);
          expect(f.hit.text).not.toBe('');
          expect(f.hit.entry.preventRecursion).not.toBe(true);
          expect(b.sources.find((s) => s.key === w.book)?.book.recursive).not.toBe(false);
        }
      }
    }
    // The generator does reach recursion, and the attribution names someone most of the time.
    expect(recursionVia).toBeGreaterThan(150);
    expect(named).toBeGreaterThan(recursionVia / 2);
  });
});
