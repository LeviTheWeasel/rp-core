// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// D-246: the engine's reporting-only fields for `rp-core explain` — LoreVerdict.via, the group-lost
// detail.group {name, winner}, LoreRunResult.passes — and the overflowed cut's `left` after an
// ignoreBudget acceptance; rev4 (D-290 exception): LoreVerdict.room, the unclamped limit − used that
// Trace 0.2 rev 2 `cost.left` reports, and `used` without a budget; rev5 (second D-290 exception): LoreVerdict.candidate. These fields describe decisions; none may change one, so every scenario
// here is also run without explain and must give the same fired, cut and used.
import { describe, expect, test } from 'bun:test';
import type { LoreEntry } from '../../src/formats/native.ts';
import { MAX_RECURSION, type LoreRunInput, type LoreRunResult } from '../../src/lore/engine.ts';
import type { PastFire } from '../../src/lore/timers.ts';
import { entry, ids, run, runBook, source, verdict } from '../lore/fixtures.ts';

/** A constant entry with the given content. */
const c = (id: string, content: string, patch: Partial<LoreEntry> = {}): LoreEntry => entry(id, { constant: true, content, ...patch });
/** A fresh fire of entry `id` of book 'b' at chat length 0: a sticky window is open at chat length 1. */
const fresh = (...idList: string[]): PastFire[] => idList.map((id) => ({ book: 'b', id, why: 'key', at: 0 }));

/** runBook, checked against the same run without explain: the reporting fields change no decision. */
function explained(entries: LoreEntry[], scan: string[] = [], patch: Partial<LoreRunInput> = {}, bookPatch: { recursive?: boolean } = {}): LoreRunResult {
  const res = runBook(entries, scan, patch, bookPatch);
  const plain = runBook(entries, scan, { ...patch, explain: false }, bookPatch);
  expect(plain.verdicts).toBeUndefined();
  expect(plain.passes).toBeUndefined();
  const strip = (r: LoreRunResult) => ({ fired: r.fired, cut: r.cut, used: r.used, regexErrors: r.regexErrors });
  expect(strip(res)).toEqual(strip(plain));
  return res;
}

/** why/via/loop of one verdict. */
const wv = (res: LoreRunResult, id: string) => {
  const v = verdict(res, id);
  return { why: v.why, via: v.via, loop: v.loop };
};

describe('via on fired verdicts equals why', () => {
  test('constant, key, secondary, sticky, recursion', () => {
    const res = explained(
      [
        c('con', 'con text', { order: 500 }),
        entry('key', { keys: ['dragon'], order: 400 }),
        entry('sec', { keys: ['dragon'], secondary: ['cave'], order: 300 }),
        entry('sti', { keys: ['nowhere'], sticky: 3, order: 200 }),
        entry('gate', { keys: ['map'], content: 'a lamp', order: 150 }),
        entry('rec', { keys: ['lamp'], order: 100 }),
      ],
      ['Levi: a dragon in the cave with a map'],
      { fires: fresh('sti') },
    );
    const want: Record<string, string> = { con: 'constant', key: 'key', sec: 'secondary', sti: 'sticky', gate: 'key', rec: 'recursion' };
    for (const [id, why] of Object.entries(want)) expect(verdict(res, id)).toMatchObject({ fired: true, why, via: why });
    for (const v of res.verdicts ?? []) if (v.fired) expect(v.via).toBe(v.why as typeof v.via);
  });
});

describe('via on chance skips', () => {
  test('constant, key, secondary, recursion: how the entry that failed its roll triggered', () => {
    const res = explained(
      [
        c('con', 'con text', { probability: 0, order: 500 }),
        entry('key', { keys: ['dragon'], probability: 0, order: 400 }),
        entry('sec', { keys: ['dragon'], secondary: ['cave'], probability: 0, order: 300 }),
        c('gate', 'a lamp', { order: 200 }),
        entry('rec', { keys: ['lamp'], probability: 0, order: 100 }),
      ],
      ['Levi: a dragon in the cave'],
    );
    expect(wv(res, 'con')).toEqual({ why: 'chance', via: 'constant', loop: 0 });
    expect(wv(res, 'key')).toEqual({ why: 'chance', via: 'key', loop: 0 });
    expect(wv(res, 'sec')).toEqual({ why: 'chance', via: 'secondary', loop: 0 });
    expect(wv(res, 'rec')).toEqual({ why: 'chance', via: 'recursion', loop: 1 });
    expect(verdict(res, 'rec').detail).toEqual({ needed: 0 });
  });

  test('a rolled chance keeps its roll beside via', () => {
    // Probability 50 over seeds until one fails: the failed one reports the roll and how it triggered.
    for (let seed = 0; seed < 40; seed++) {
      const res = explained([entry('k', { keys: ['dragon'], probability: 50 })], ['Levi: a dragon'], { seed });
      const v = verdict(res, 'k');
      if (v.fired) continue;
      expect(v).toMatchObject({ why: 'chance', via: 'key', detail: { needed: 0.5 } });
      expect(v.detail?.rolled).toBeGreaterThanOrEqual(0.5);
      return;
    }
    throw new Error('no seed failed a 50 % roll');
  });

  test('a group loser seen again in a recursion loop rolls as a key fire there', () => {
    // Both members fail every roll: the draw winner at loop 0, the loser at loop 1 (the group was
    // never accepted, so the loser is drawn alone and rolls). The chat matched it, so via is 'key'.
    const res = explained([c('feed', 'feed text', { order: 500 }), entry('a', { keys: ['x'], groups: ['g'], probability: 0 }), entry('b', { keys: ['x'], groups: ['g'], probability: 0 })], ['Levi: x']);
    const loops = ['a', 'b'].map((id) => wv(res, id));
    expect(loops.map((v) => [v.why, v.via])).toEqual([
      ['chance', 'key'],
      ['chance', 'key'],
    ]);
    expect(loops.map((v) => v.loop).sort()).toEqual([0, 1]);
  });

  test('sticky never fails its roll, so no chance verdict says via sticky', () => {
    const res = explained([entry('s', { keys: ['nowhere'], sticky: 3, probability: 0 })], [], { fires: fresh('s') });
    expect(verdict(res, 's')).toMatchObject({ fired: true, why: 'sticky', via: 'sticky' });
  });
});

describe('via and detail.group on group-lost skips', () => {
  const loser = (res: LoreRunResult, a: string, b: string): string => (verdict(res, a).fired ? b : a);
  const winner = (res: LoreRunResult, a: string, b: string): string => (verdict(res, a).fired ? a : b);

  test('constant: the loser names the group and the drawn winner', () => {
    const res = explained([c('rain', 'rain', { groups: ['weather'] }), c('storm', 'storm', { groups: ['weather'] })], [], {}, { recursive: false });
    const l = loser(res, 'rain', 'storm');
    expect(wv(res, l)).toEqual({ why: 'group-lost', via: 'constant', loop: 0 });
    expect(verdict(res, l).detail).toEqual({ group: { name: 'weather', winner: { book: 'b', id: winner(res, 'rain', 'storm') } } });
  });

  test('key and secondary losers say how they triggered', () => {
    const keyRes = explained([entry('a', { keys: ['x'], groups: ['g'] }), entry('b', { keys: ['x'], groups: ['g'] })], ['Levi: x'], {}, { recursive: false });
    expect(wv(keyRes, loser(keyRes, 'a', 'b'))).toEqual({ why: 'group-lost', via: 'key', loop: 0 });
    const secRes = explained([entry('a', { keys: ['x'], secondary: ['y'], groups: ['g'] }), entry('b', { keys: ['x'], secondary: ['y'], groups: ['g'] })], ['Levi: x y'], {}, { recursive: false });
    const l = loser(secRes, 'a', 'b');
    expect(wv(secRes, l)).toEqual({ why: 'group-lost', via: 'secondary', loop: 0 });
    expect(verdict(secRes, l).matched).toEqual(['x', 'y']);
  });

  test('recursion: woken members draw at loop 1; the loser loses again at loop 2 to the accepted winner', () => {
    const res = explained([c('gate', 'a lamp', { order: 500 }), entry('r1', { keys: ['lamp'], groups: ['g'] }), entry('r2', { keys: ['lamp'], groups: ['g'] })]);
    const w = winner(res, 'r1', 'r2');
    const l = loser(res, 'r1', 'r2');
    expect(verdict(res, w)).toMatchObject({ fired: true, why: 'recursion', via: 'recursion', loop: 1 });
    // Seen again at loop 2, the chat alone does not match it: it is still a recursion activation.
    expect(wv(res, l)).toEqual({ why: 'group-lost', via: 'recursion', loop: 2 });
    expect(verdict(res, l).detail).toEqual({ group: { name: 'g', winner: { book: 'b', id: w } } });
  });

  test('a loser seen again at loop 1 matched by the chat says key, and names the member accepted at loop 0', () => {
    const res = explained([entry('a', { keys: ['x'], groups: ['g'] }), entry('b', { keys: ['x'], groups: ['g'] })], ['Levi: x']);
    const w = winner(res, 'a', 'b');
    const l = loser(res, 'a', 'b');
    expect(wv(res, l)).toEqual({ why: 'group-lost', via: 'key', loop: 1 });
    expect(verdict(res, l).detail?.group).toEqual({ name: 'g', winner: { book: 'b', id: w } });
  });

  test('a sticky member wins without a draw and is named; sticky entries never lose a group', () => {
    const res = explained([entry('s', { keys: ['nowhere'], sticky: 3, groups: ['g'] }), c('n', 'n text', { groups: ['g'] })], [], { fires: fresh('s') }, { recursive: false });
    expect(verdict(res, 's')).toMatchObject({ fired: true, why: 'sticky', via: 'sticky' });
    expect(wv(res, 'n')).toEqual({ why: 'group-lost', via: 'constant', loop: 0 });
    expect(verdict(res, 'n').detail).toEqual({ group: { name: 'g', winner: { book: 'b', id: 's' } } });
  });

  test('with several sticky members the first in gather order is named', () => {
    const res = explained(
      [entry('s1', { keys: ['nowhere'], sticky: 3, groups: ['g'], order: 100 }), entry('s2', { keys: ['nowhere'], sticky: 3, groups: ['g'], order: 200 }), c('n', 'n text', { groups: ['g'], order: 300 })],
      [],
      { fires: fresh('s1', 's2') },
      { recursive: false },
    );
    expect(ids(res.fired)).toEqual(['s2', 's1']);
    expect(verdict(res, 'n').detail?.group).toEqual({ name: 'g', winner: { book: 'b', id: 's2' } });
  });

  test('an entry in two groups reports the group whose draw removed it', () => {
    // 'a' (weight 0) meets 'b' in g1 and 'c' in g2; it always loses the first draw it is in, and the
    // groups are met in the order of a's own list (a comes first in gather order).
    for (let seed = 0; seed < 30; seed++) {
      const first = explained(
        [c('a', 'a', { groups: ['g1', 'g2'], groupWeight: 0, order: 300 }), c('b', 'b', { groups: ['g1'], order: 200 }), c('c', 'c', { groups: ['g2'], order: 100 })],
        [],
        { seed },
        { recursive: false },
      );
      expect(ids(first.fired)).toEqual(['b', 'c']);
      expect(verdict(first, 'a').detail).toEqual({ group: { name: 'g1', winner: { book: 'b', id: 'b' } } });
      const swapped = explained(
        [c('a', 'a', { groups: ['g2', 'g1'], groupWeight: 0, order: 300 }), c('b', 'b', { groups: ['g1'], order: 200 }), c('c', 'c', { groups: ['g2'], order: 100 })],
        [],
        { seed },
        { recursive: false },
      );
      expect(verdict(swapped, 'a').detail).toEqual({ group: { name: 'g2', winner: { book: 'b', id: 'c' } } });
    }
  });

  test('an entry in two groups that loses to a sticky member reports that group, not its first one', () => {
    // Groups with a sticky member are settled before any draw, so g2 (sticky 's') decides even
    // though g1 comes first in a's list; 'b' is then alone in g1 and fires.
    const res = explained(
      [c('a', 'a', { groups: ['g1', 'g2'], order: 300 }), c('b', 'b', { groups: ['g1'], order: 200 }), entry('s', { keys: ['nowhere'], sticky: 3, groups: ['g2'], order: 100 })],
      [],
      { fires: fresh('s') },
      { recursive: false },
    );
    expect(ids(res.fired).sort()).toEqual(['b', 's']);
    expect(wv(res, 'a')).toEqual({ why: 'group-lost', via: 'constant', loop: 0 });
    expect(verdict(res, 'a').detail).toEqual({ group: { name: 'g2', winner: { book: 'b', id: 's' } } });
  });

  test("a group's winner is the member that won that group, even when it then loses another group", () => {
    // g1 = {a (weight 0), b}: b wins and a names it. g2 = {b (weight 1), c (weight 1000)}: c wins
    // (almost always), so b is group-lost too and nothing of g1 fires. a's verdict still names b:
    // the draw of g1 is what removed a.
    let seen = 0;
    for (let seed = 0; seed < 30; seed++) {
      const res = explained(
        [c('a', 'a', { groups: ['g1'], groupWeight: 0, order: 300 }), c('b', 'b', { groups: ['g1', 'g2'], groupWeight: 1, order: 200 }), c('c', 'c', { groups: ['g2'], groupWeight: 1000, order: 100 })],
        [],
        { seed },
        { recursive: false },
      );
      if (ids(res.fired)[0] !== 'c') continue;
      seen++;
      expect(verdict(res, 'a').detail?.group).toEqual({ name: 'g1', winner: { book: 'b', id: 'b' } });
      expect(verdict(res, 'b').detail?.group).toEqual({ name: 'g2', winner: { book: 'b', id: 'c' } });
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe('via on budget cuts', () => {
  test('tried and cut: constant, key, secondary, sticky, recursion', () => {
    const big = 'x'.repeat(20);
    const k = (id: string, patch: Partial<LoreEntry>, budget: number, scan: string[] = [], fires: PastFire[] = []) => explained([entry(id, { content: big, ...patch })], scan, { budget, fires });
    expect(wv(k('con', { constant: true }, 5), 'con')).toEqual({ why: 'budget-cut', via: 'constant', loop: 0 });
    expect(wv(k('key', { keys: ['dragon'] }, 5, ['Levi: a dragon']), 'key')).toEqual({ why: 'budget-cut', via: 'key', loop: 0 });
    expect(wv(k('sec', { keys: ['dragon'], secondary: ['cave'] }, 5, ['Levi: a dragon cave']), 'sec')).toEqual({ why: 'budget-cut', via: 'secondary', loop: 0 });
    expect(wv(k('sti', { keys: ['nowhere'], sticky: 3 }, 5, [], fresh('sti')), 'sti')).toEqual({ why: 'budget-cut', via: 'sticky', loop: 0 });
    // 'a lamp\n' = 7 < 10 fits; the woken entry would add 21.
    const rec = explained([c('gate', 'a lamp', { order: 500 }), entry('rec', { keys: ['lamp'], content: big })], [], { budget: 10 });
    expect(verdict(rec, 'gate').fired).toBe(true);
    expect(wv(rec, 'rec')).toEqual({ why: 'budget-cut', via: 'recursion', loop: 1 });
    expect(verdict(rec, 'rec').detail).toEqual({ cost: 21, left: 2 });
    // Trace cost.left (rev4 room; Trace 0.2 rev 3 §2, was R4-18): limit − used = 10 − 7, unclamped.
    expect(verdict(rec, 'rec').room).toBe(3);
  });

  test('cut after the overflow (never tried): constant, key, secondary', () => {
    const res = explained(
      [
        c('big', 'x'.repeat(20), { order: 500 }),
        c('con', 'c', { order: 400 }),
        entry('key', { keys: ['dragon'], content: 'k', order: 300 }),
        entry('sec', { keys: ['dragon'], secondary: ['cave'], content: 's', order: 200 }),
      ],
      ['Levi: a dragon cave'],
      { budget: 5 },
    );
    expect(wv(res, 'big')).toEqual({ why: 'budget-cut', via: 'constant', loop: 0 });
    expect(verdict(res, 'big').detail?.overflowed).toBeUndefined();
    for (const [id, via] of [
      ['con', 'constant'],
      ['key', 'key'],
      ['sec', 'secondary'],
    ] as const) {
      expect(wv(res, id)).toEqual({ why: 'budget-cut', via, loop: 0 });
      expect(verdict(res, id).detail).toMatchObject({ overflowed: true });
    }
  });

  test('cut after the overflow: sticky (sticky entries go first, so a bigger sticky one overflows)', () => {
    const res = explained([entry('s1', { keys: ['nowhere'], sticky: 3, content: 'x'.repeat(20), order: 500 }), entry('s2', { keys: ['nowhere'], sticky: 3, content: 'y', order: 100 }), c('con', 'c', { order: 900 })], [], {
      budget: 5,
      fires: fresh('s1', 's2'),
    });
    expect(wv(res, 's1')).toEqual({ why: 'budget-cut', via: 'sticky', loop: 0 });
    expect(wv(res, 's2')).toEqual({ why: 'budget-cut', via: 'sticky', loop: 0 });
    expect(verdict(res, 's2').detail).toMatchObject({ overflowed: true });
    // The constant entry comes after both stickies in this loop and is cut too.
    expect(wv(res, 'con')).toEqual({ why: 'budget-cut', via: 'constant', loop: 0 });
  });

  test('cut after the overflow: recursion (the overflow happens inside the recursion loop)', () => {
    const res = explained(
      [c('gate', 'a lamp', { order: 500 }), entry('r1', { keys: ['lamp'], content: 'x'.repeat(20), order: 400 }), entry('r2', { keys: ['lamp'], content: 'y', order: 300 })],
      [],
      { budget: 10 },
    );
    expect(wv(res, 'r1')).toEqual({ why: 'budget-cut', via: 'recursion', loop: 1 });
    expect(wv(res, 'r2')).toEqual({ why: 'budget-cut', via: 'recursion', loop: 1 });
    expect(verdict(res, 'r2').detail).toMatchObject({ overflowed: true });
  });

  test("an overflowed cut after an ignoreBudget acceptance reports the room left after that entry's text", () => {
    // budget 20: 'aaaa\n' = 5 fits; 20 x's overflow (left 20-5-1 = 14); the ignoreBudget 'zz\n'
    // is accepted after the overflow, so 8 is used and 'tiny' sees 20-8-1 = 11, not the stale 14.
    const res = explained(
      [c('a', 'aaaa', { order: 400 }), c('b', 'x'.repeat(20), { order: 300 }), c('free', 'zz', { order: 200, ignoreBudget: true }), c('tiny', 't', { order: 100 })],
      [],
      { budget: 20 },
    );
    expect(ids(res.fired)).toEqual(['a', 'free']);
    expect(verdict(res, 'b').detail).toEqual({ cost: 21, left: 14 });
    expect(verdict(res, 'tiny').detail).toEqual({ cost: 1, left: 11, overflowed: true });
    expect(res.used).toBe(8);
    // The room (Trace cost.left, rev4): 20 − 5 and 20 − 8, without detail.left's − 1.
    expect(verdict(res, 'b').room).toBe(15);
    expect(verdict(res, 'tiny').room).toBe(12);
  });
});

describe('Trace 0.2 rev 2 room and used (explain-only detail, D-290 exception, rev4)', () => {
  test('the room is not clamped: budget-exempt text past the limit makes it negative', () => {
    // budget 20: the ignoreBudget entry's 30 x's + '\n' = 31 are charged without a check; 'aaa' is then
    // tried against a budget already 11 over. detail.left stays clamped at 0.
    const res = explained([c('free', 'x'.repeat(30), { order: 500, ignoreBudget: true }), c('a', 'aaa', { order: 100 })], [], { budget: 20 });
    expect(ids(res.fired)).toEqual(['free']);
    expect(verdict(res, 'a')).toMatchObject({ why: 'budget-cut', detail: { left: 0 }, room: -11 });
    expect(res.used).toBe(31);
  });

  test('room only on budget-cut verdicts', () => {
    const res = explained([c('a', 'aaaa', { order: 400 }), c('b', 'x'.repeat(20), { order: 300 })], [], { budget: 10 });
    expect(verdict(res, 'a').room).toBeUndefined();
    expect(verdict(res, 'b').room).toBe(5);
  });

  test('without a budget, used is the cost of every admitted entry, budget-exempt ones included', () => {
    const res = explained([c('a', 'aaaa', { order: 400 }), c('free', 'zz', { order: 300, ignoreBudget: true })]);
    expect(ids(res.fired)).toEqual(['a', 'free']);
    expect(res.used).toBe('aaaa\nzz\n'.length);
    expect(res.verdicts?.some((v) => v.room !== undefined)).toBe(false);
  });
});

describe('no via before activation', () => {
  test('disabled, delay, cooldown, no-key-match, secondary-logic, regex-error, exclude-recursion, recursion limit', () => {
    const res = explained(
      [
        c('gate', 'beta k1', { order: 900 }),
        c('dis', 'd', { enabled: false }),
        c('del', 'd', { delay: 5 }),
        entry('cool', { keys: ['dragon'], cooldown: 5 }),
        entry('none', { keys: ['nowhere'] }),
        entry('seclogic', { keys: ['dragon'], secondary: ['gold'] }),
        entry('re', { keys: ['/(?<=a)b/'] }),
        entry('excl', { keys: ['beta'], excludeRecursion: true }),
        entry('l1', { keys: ['k1'], content: 'k2' }),
        entry('l2', { keys: ['k2'], content: 'k3' }),
        entry('l3', { keys: ['k3'], content: 'k4' }),
        entry('l4', { keys: ['k4'] }),
      ],
      ['Levi: a dragon'],
      { chatLength: 2, fires: [{ book: 'b', id: 'cool', why: 'key', at: 0 }] },
    );
    const want: Record<string, string> = {
      dis: 'disabled',
      del: 'delay',
      cool: 'cooldown',
      none: 'no-key-match',
      seclogic: 'secondary-logic',
      re: 'regex-error',
      excl: 'exclude-recursion',
      l4: 'no-key-match',
    };
    for (const [id, why] of Object.entries(want)) {
      const v = verdict(res, id);
      expect([id, v.fired, v.why]).toEqual([id, false, why]);
      expect([id, v.via]).toEqual([id, undefined]);
      expect('via' in v).toBe(false);
    }
    expect(verdict(res, 'l4').detail).toEqual({ recursionLimit: MAX_RECURSION });
  });
});

describe('passes', () => {
  test('1: a non-recursive book, or a direct scan that feeds nothing', () => {
    expect(explained([c('a', 'a text')], [], {}, { recursive: false }).passes).toBe(1);
    expect(explained([entry('k', { keys: ['nowhere'] })]).passes).toBe(1);
    expect(explained([]).passes).toBe(1);
    expect(explained([c('p', '', { preventRecursion: true }), c('e', '')]).passes).toBe(1);
  });

  test('a recursion loop that ran counts even when it woke nothing', () => {
    const res = explained([c('a', 'a text'), entry('k', { keys: ['nowhere'] })]);
    expect(res.passes).toBe(2);
    // The entry was judged again in that loop: the engine's loop is the last one, below `passes`. The
    // trace says `pass: 0` for no_key_match (Trace 0.2 rev 2 §2; explain/map.ts), not this loop.
    expect(verdict(res, 'k').loop).toBe(1);
  });

  test('a recursion chain runs every allowed loop; the recursion-limit verdict names the loop that never ran', () => {
    const res = explained(
      [entry('start', { keys: ['map'], content: 'see k1' }), entry('l1', { keys: ['k1'], content: 'see k2' }), entry('l2', { keys: ['k2'], content: 'see k3' }), entry('l3', { keys: ['k3'], content: 'see k4' }), entry('l4', { keys: ['k4'] })],
      ['Levi: the map'],
    );
    expect(res.passes).toBe(MAX_RECURSION + 1);
    expect(verdict(res, 'l3').loop).toBe(MAX_RECURSION);
    expect(verdict(res, 'l4')).toMatchObject({ loop: MAX_RECURSION + 1, detail: { recursionLimit: MAX_RECURSION } });
  });

  test('an overflow ends the scan: no recursion loop runs after it', () => {
    const res = explained([c('a', 'a lamp', { order: 500 }), c('big', 'x'.repeat(20)), entry('w', { keys: ['lamp'] })], [], { budget: 10 });
    expect(res.passes).toBe(1);
  });

  test("every verdict's loop is below passes, except a recursion-limit one", () => {
    const scenarios: LoreRunResult[] = [
      explained([c('gate', 'a lamp'), entry('r1', { keys: ['lamp'], groups: ['g'] }), entry('r2', { keys: ['lamp'], groups: ['g'] }), entry('x', { keys: ['lamp'], excludeRecursion: true })]),
      explained([entry('a', { keys: ['x'], groups: ['g'] }), entry('b', { keys: ['x'], groups: ['g'] }), entry('far', { keys: ['nowhere'] })], ['Levi: x']),
      run([source('one', [c('a', 'k1')]), source('two', [entry('w', { keys: ['k1'], content: 'k2' }), entry('w2', { keys: ['k2'] })], { recursive: false })]),
    ];
    for (const res of scenarios) {
      expect(res.passes).toBeGreaterThanOrEqual(1);
      for (const v of res.verdicts ?? []) if (v.detail?.recursionLimit === undefined) expect(v.loop).toBeLessThan(res.passes as number);
    }
  });
});

describe('candidate (explain-only detail, D-290 exception, rev5)', () => {
  // The entry's first candidacy: loop, why and matched keys (MORS Lore 0.1 rev 3 §6 step 7, Trace 0.2 rev 3 §2
  // portable `pass` and `matched_keys`). `explained` runs every scenario without explain too: the field and its probe
  // decide nothing.
  const cl = (res: LoreRunResult, id: string): number | undefined => verdict(res, id).candidate?.loop;

  test('fired and stopped-after-match verdicts carry their loop; entries that never matched carry none', () => {
    const res = explained(
      [
        c('con', 'a lamp', { order: 900 }),
        entry('key', { keys: ['dragon'], order: 800 }),
        entry('rec', { keys: ['lamp'], order: 700 }),
        entry('roll', { keys: ['dragon'], probability: 0, order: 600 }),
        entry('sec', { keys: ['dragon'], secondary: ['gold'], order: 500 }),
        entry('none', { keys: ['nowhere'] }),
        c('dis', 'd', { enabled: false }),
      ],
      ['Levi: a dragon'],
    );
    expect([cl(res, 'con'), cl(res, 'key'), cl(res, 'rec'), cl(res, 'roll'), cl(res, 'sec')]).toEqual([0, 0, 1, 0, 0]);
    expect([cl(res, 'none'), cl(res, 'dis')]).toEqual([undefined, undefined]);
  });

  test('a group loser and a secondary failure judged again in later loops keep their first loop', () => {
    const res = explained(
      [c('gate', 'a lamp with gold'), entry('w1', { keys: ['dragon'], groups: ['g'], groupWeight: 100 }), entry('w2', { keys: ['dragon'], groups: ['g'], groupWeight: 100 }), entry('sec', { keys: ['dragon'], secondary: ['silver'] })],
      ['Levi: a dragon'],
      { seed: 3 },
    );
    const loser = [verdict(res, 'w1'), verdict(res, 'w2')].find((v) => v.why === 'group-lost')!;
    expect(loser.loop).toBeGreaterThan(0); // the engine re-judged it
    expect(loser.candidate).toEqual({ loop: 0, why: 'group-lost', matched: ['dragon'] });
    expect(verdict(res, 'sec')).toMatchObject({ why: 'secondary-logic', candidate: { loop: 0, why: 'secondary-logic', matched: ['dragon'] } });
    expect(verdict(res, 'sec').loop).toBeGreaterThan(0);
  });

  test('a secondary failure the engine relabels exclude-recursion keeps its first loop', () => {
    const res = explained([c('gate', 'silver'), entry('sec', { keys: ['dragon'], secondary: ['silver'], logic: 'and_any', excludeRecursion: true })], ['Levi: a dragon']);
    expect(verdict(res, 'sec')).toMatchObject({ why: 'exclude-recursion', loop: 1, candidate: { loop: 0, why: 'secondary-logic', matched: ['dragon'] } });
    // Never a candidate: an exclude-recursion stop from a key only in the recursion text has none.
    const plain = explained([c('gate', 'dragon'), entry('ex', { keys: ['dragon'], excludeRecursion: true })]);
    expect(verdict(plain, 'ex')).toMatchObject({ why: 'exclude-recursion', loop: 1 });
    expect(cl(plain, 'ex')).toBeUndefined();
  });

  test('delay and cooldown (R5-4): a candidate only when its route matched (probe), the probe reports no regex error', () => {
    const res = explained(
      [
        entry('dm', { keys: ['dragon'], delay: 5 }),
        entry('dn', { keys: ['nowhere'], delay: 5 }),
        c('dc', 'd', { delay: 5 }),
        entry('cm', { keys: ['dragon'], cooldown: 5 }),
        entry('cn', { keys: ['nowhere'], cooldown: 5 }),
        entry('bad', { keys: ['/(?<=a)b/'], delay: 5 }),
      ],
      ['Levi: a dragon'],
      { chatLength: 2, fires: [{ book: 'b', id: 'cm', why: 'key', at: 0 }, { book: 'b', id: 'cn', why: 'key', at: 0 }] },
    );
    expect([cl(res, 'dm'), cl(res, 'dn'), cl(res, 'dc'), cl(res, 'cm'), cl(res, 'cn'), cl(res, 'bad')]).toEqual([0, undefined, 0, 0, undefined, undefined]);
    expect(res.regexErrors).toEqual([]);
    // The probe's keys are kept with the loop (a constant entry matched none).
    expect([verdict(res, 'dm').candidate, verdict(res, 'dc').candidate]).toEqual([{ loop: 0, why: 'delay', matched: ['dragon'] }, { loop: 0, why: 'delay', matched: [] }]);
  });

  test('the first look keeps the keys it matched; a later look that saw the lore buffer does not replace them', () => {
    // `sec` fails its secondary key in loop 0 on "dragon"; the gate's text adds "lamp" (another primary key) to the
    // recursion text, so the engine's loop-1 look matches both, still without "silver".
    const res = explained([c('gate', 'a lamp'), entry('sec', { keys: ['dragon', 'lamp'], secondary: ['silver'] })], ['Levi: a dragon']);
    expect(verdict(res, 'sec')).toMatchObject({ why: 'secondary-logic', matched: ['dragon', 'lamp'], candidate: { loop: 0, why: 'secondary-logic', matched: ['dragon'] } });
  });
});
