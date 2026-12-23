// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Chat state of MORS Preset 0.1 (spec §8.2, §9.2–§9.7, §7.7 `pick`, §14 `state.replay`; tests/FORMAT.md `state`;
// lead's note D-274, D-275; rev2 items ST4b, ST5, ST8, ST10, ST12, IN1, N-9.4-1, N-9.4-2, N-9.4-5; rev3 W2-17,
// W2-18, W2-20 a, N-9.4-2, R3-16 (settled by §9.6 rev 4); rev 4 P3-1, P3-3, D-11): replay of commits over a history (swipes, continue, manual commits)
// and `state.replay` for ops that no longer apply, every capture op and its failure rules and §9.4 reasons (null as
// 0, {}, [] and ""), conversions (`bool` from a fixed list), nested `var` paths, RFC 6902
// patches, capture templates, the commit stage (atomic captures that strip nothing on failure, the strip union,
// tidy, zero-length matches, discarded generations, a kept stopped reply, S0), `continue` keeping the target's
// template part and picks, reprocess and manual commits, and the case integration (the snapshot replayed from the
// case's `state` or the defaults, replay diagnostics, a continue's snapshot, the prefill removed from R). Every
// preset here is written for this test, except Lantern (CC0).

import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { assemble, type AssemblyResult, type HistoryMessage, type Snapshot } from '../../src/mors/preset/assemble.ts';
import { runCase, runCaseFile, type CaseDocument } from '../../src/mors/preset/case.ts';
import { loadPreset, type LoadedPreset } from '../../src/mors/preset/index.ts';
import { fromJson, type ValueMap } from '../../src/mors/preset/logic/values.ts';
import { executeStep, type JobResult, type RegexJob } from '../../src/mors/preset/regex/runner.ts';
import {
  applyCommitOp,
  commitReply,
  deepMerge,
  identityTextTransforms,
  initialSnapshot,
  jsonPatch,
  manualCommit,
  replaySnapshot,
  replayStates,
  reprocess,
  resolveCaptureOp,
  stripAndTidy,
  continueSnapshot,
  StateInputError,
  type Commit,
  type CommitOp,
  type CommitReplyArgs,
  type RegexMatcher,
  type StateHooks,
} from '../../src/mors/preset/state.ts';
import { ROOT } from '../cli/kit.ts';

type Doc = Record<string, unknown>;

const VARS = [
  { name: 'mood', scope: 'chat', type: 'text', default: 'calm' },
  { name: 'items', scope: 'chat', type: 'list', default: [] },
  { name: 'hp', scope: 'chat', type: 'number', default: 10 },
  { name: 'notes', scope: 'chat', type: 'text' },
  { name: 'world', scope: 'chat', type: 'map', default: {} },
  { name: 'flag', scope: 'chat', type: 'bool', default: false },
  { name: 'blob', scope: 'chat' },
  { name: 'visits', scope: 'chat', type: 'number', default: 0 },
];

function load(extra: Doc = {}, blocks: unknown[] = [{ id: 'history', source: { from: 'history' } }]): LoadedPreset {
  const r = loadPreset({ format: 'mors.preset', version: '0.1', id: 'test.state', name: 'State', variables: VARS, blocks, ...extra });
  if (r.status !== 'loaded') throw new Error(`${r.status}: ${JSON.stringify(r.diagnostics)}`);
  const errors = r.loaded.diagnostics.filter((d) => d.level === 'error');
  if (errors.length > 0) throw new Error(JSON.stringify(errors));
  return r.loaded;
}

/** Runs regex jobs in this process (no budget): for tests that do not need the child. */
const inProcess: RegexMatcher = async (job: RegexJob): Promise<JobResult> => ({
  text: job.text,
  steps: job.steps.map((s, index) => ({ index, kind: s.kind, status: 'ok' as const, ms: 0, ...executeStep(s, job.text) })),
  ms: 0,
  timedOut: false,
  kills: 0,
});

const NO_TEXT_HOOKS: StateHooks = { applyStored: identityTextTransforms, applyDisplay: identityTextTransforms, match: inProcess };

async function assembleFor(loaded: LoadedPreset, opts: { snapshot?: Snapshot; history?: HistoryMessage[]; gen?: CommitReplyArgs['gen'] & { target?: string }; level?: 'S0' | 'S1' | 'S2' } = {}): Promise<AssemblyResult> {
  return assemble({
    loaded,
    card: { name: 'Mara' },
    persona: { name: 'Ilya' },
    history: opts.history ?? [{ id: 'u1', role: 'user', content: 'hi' }],
    model: { prefill: true },
    gen: opts.gen ?? { type: 'normal' },
    seed: '42',
    ...(opts.snapshot ? { snapshot: opts.snapshot } : {}),
    engine: { state_level: opts.level ?? 'S2' },
  });
}

async function commitText(loaded: LoadedPreset, text: string, opts: Partial<CommitReplyArgs> & { snapshot?: Snapshot; level?: 'S0' | 'S1' | 'S2' } = {}) {
  const assembly = opts.assembly ?? (await assembleFor(loaded, { ...(opts.snapshot ? { snapshot: opts.snapshot } : {}), ...(opts.level ? { level: opts.level } : {}) }));
  return commitReply({
    loaded,
    assembly,
    gen: opts.gen ?? { type: 'normal' },
    reply: opts.reply ?? { text, status: 'completed' },
    char: 'Mara',
    user: 'Ilya',
    hooks: opts.hooks ?? NO_TEXT_HOOKS,
    ...(opts.level ? { level: opts.level } : {}),
    ...(opts.original !== undefined ? { original: opts.original } : {}),
  });
}

const chat = (v: Record<string, unknown>): ValueMap => fromJson(v) as ValueMap;

function apply(start: Record<string, unknown>, op: CommitOp) {
  const types = Object.fromEntries(VARS.map((v) => [v.name, (v.type ?? 'any') as 'any']));
  return applyCommitOp(chat(start), op, types);
}

function ok(start: Record<string, unknown>, op: CommitOp): unknown {
  const r = apply(start, op);
  if (!r.ok) throw new Error(r.message);
  return r.chat;
}

function failReason(start: Record<string, unknown>, op: CommitOp): string {
  const r = apply(start, op);
  if (r.ok) throw new Error(`expected a failure, got ${JSON.stringify(r.chat)}`);
  return r.reason;
}

const match = (m: string, captures: Array<string | null> = [], groups: Record<string, string | null> | null = null) => ({ index: 0, end: m.length, match: m, captures, groups });

// ---------------------------------------------------------------------------------------------------- §9.6 replay

describe('§9.6 replay', () => {
  const loaded = load();
  const c = (template: CommitOp[], captures: CommitOp[] | null = [], picks: Record<string, unknown> = {}): Commit => ({ template, picks: picks as Commit['picks'], captures });

  test('an empty history gives the declared defaults (null when none) and no picks', () => {
    expect(replaySnapshot(loaded, []).snapshot).toEqual({ chat: { mood: 'calm', items: [], hp: 10, notes: null, world: {}, flag: false, blob: null, visits: 0 }, picks: {} });
    expect(initialSnapshot(loaded).chat.notes).toBeNull();
  });

  test('commits apply in path order: template ops, picks, then capture ops', () => {
    const r = replaySnapshot(loaded, [
      { id: 'a', commit: c([{ op: 'set', var: 'chat.visits', value: 1 }], [{ op: 'push', var: 'chat.items', value: 'key' }], { name: 'friend' }) },
      { id: 'b' },
      { id: 'c', commit: c([{ op: 'set', var: 'chat.visits', value: 2 }], [{ op: 'remove', var: 'chat.items', value: 'key' }, { op: 'set', var: 'chat.mood', value: 'tense' }]) },
    ]);
    expect(r.errors).toEqual([]);
    expect(r.snapshot.chat).toMatchObject({ visits: 2, items: [], mood: 'tense' });
    expect(r.snapshot.picks).toEqual({ name: 'friend' });
  });

  test('swipes: only the active swipe\'s commit counts (default the last swipe)', () => {
    const msg = (active?: number) => ({
      id: 'a',
      swipes: [
        { content: 'one', commit: c([], [{ op: 'set', var: 'chat.mood', value: 'one' }]) },
        { content: 'two', commit: c([], [{ op: 'set', var: 'chat.mood', value: 'two' }]) },
        { content: 'three' },
      ],
      ...(active !== undefined ? { active } : {}),
    });
    expect(replaySnapshot(loaded, [msg(0)]).snapshot.chat.mood).toBe('one');
    expect(replaySnapshot(loaded, [msg(1)]).snapshot.chat.mood).toBe('two');
    expect(replaySnapshot(loaded, [msg()]).snapshot.chat.mood).toBe('calm');
  });

  test('a message with swipes must not carry a commit or manual commits itself', () => {
    const r = replaySnapshot(loaded, [{ id: 'a', commit: c([]), manual: { ops: [] }, swipes: [{ content: 'x' }] }]);
    expect(r.errors.map((e) => e.path)).toEqual(['/history/0/commit', '/history/0/manual']);
  });

  test('manual commits apply after the message\'s own commit, in order, and replay like any other commit', () => {
    const r = replaySnapshot(loaded, [
      {
        id: 'a',
        commit: c([{ op: 'set', var: 'chat.hp', value: 5 }]),
        manual: [{ ops: [{ op: 'set', var: 'chat.hp', value: 7 }] }, { ops: [{ op: 'add', var: 'chat.hp', value: 1 }] }],
      },
      { id: 'b', commit: c([], [{ op: 'add', var: 'chat.hp', value: -2 }]) },
    ]);
    expect(r.snapshot.chat.hp).toBe(6);
    // On a swipe the manual commit follows that swipe.
    const s = replaySnapshot(loaded, [{ id: 'a', active: 0, swipes: [{ content: 'x', manual: { ops: [{ op: 'set', var: 'chat.mood', value: 'set by hand' }] } }, { content: 'y' }] }]);
    expect(s.snapshot.chat.mood).toBe('set by hand');
  });

  test('a continued message carries one commit (the replacing one): nothing is applied twice', () => {
    // After a continue, the history holds the new commit only (§9.4 "nothing is applied twice").
    const r = replaySnapshot(loaded, [{ id: 'a', commit: c([], [{ op: 'push', var: 'chat.items', value: 'coin' }, { op: 'push', var: 'chat.items', value: 'map' }]) }]);
    expect(r.snapshot.chat.items).toEqual(['coin', 'map']);
  });

  test('a failed capture part (captures: null) applies only template ops and picks', () => {
    const r = replaySnapshot(loaded, [{ id: 'a', commit: c([{ op: 'set', var: 'chat.visits', value: 1 }], null, { k: 'v' }) }]);
    expect(r.snapshot.chat.visits).toBe(1);
    expect(r.snapshot.picks).toEqual({ k: 'v' });
  });

  test('malformed commits are errors with JSON pointers; ops that do not apply are problems (capture part all or nothing)', () => {
    const bad = replaySnapshot(loaded, [{ id: 'a', commit: { template: [{ op: 'jump', var: 'chat.mood' }], extra: 1 } }, { id: 'b', commit: [] }, { id: 'c', commit: { captures: [{ op: 'set', var: 'chat.Bad-name', value: 1 }] } }]);
    expect(bad.errors.map((e) => e.path)).toEqual(['/history/0/commit/template/0/op', '/history/0/commit/extra', '/history/1/commit', '/history/2/commit/captures/0/var']);
    const prob = replaySnapshot(loaded, [{ id: 'a', commit: c([], [{ op: 'set', var: 'chat.mood', value: 'x' }, { op: 'push', var: 'chat.mood', value: 'y' }]) }]);
    expect(prob.errors).toEqual([]);
    expect(prob.problems).toHaveLength(1);
    expect(prob.snapshot.chat.mood).toBe('calm');
  });

  test('ST10: a commit op that no longer applies is skipped and reported as state.replay (capture part and manual commit whole)', () => {
    // §9.6 "A commit operation that can no longer be applied on replay (the preset changed, or the history was
    // edited by hand) is skipped and reported as `state.replay`; a capture part or manual commit that doesn't apply
    // is skipped whole." An op on a variable the preset no longer declares is such an op, not a malformed commit.
    const r = replaySnapshot(loaded, [
      {
        id: 'a',
        commit: c(
          [
            { op: 'set', var: 'chat.visits', value: 1 },
            { op: 'set', var: 'chat.gone', value: 1 },
            { op: 'set', var: 'chat.hp', value: 4 },
          ],
          [
            { op: 'set', var: 'chat.mood', value: 'x' },
            { op: 'push', var: 'chat.mood', value: 'y' },
          ],
          { who: 'friend' },
        ),
      },
      { id: 'b', manual: [{ ops: [{ op: 'set', var: 'chat.notes', value: 'kept' }] }, { ops: [{ op: 'set', var: 'chat.hp', value: 9 }, { op: 'add', var: 'chat.removed', value: 1 }] }] },
    ]);
    expect(r.errors).toEqual([]);
    // Template ops one by one; the capture part and the second manual commit as a whole.
    expect(r.snapshot.chat).toMatchObject({ visits: 1, hp: 4, mood: 'calm', notes: 'kept' });
    expect(r.snapshot.chat).not.toHaveProperty('gone');
    expect(r.snapshot.picks).toEqual({ who: 'friend' });
    expect(r.diagnostics.map((d) => [d.code, d.level, d.id, d.path, d.data])).toEqual([
      ['state.replay', 'warning', 'a', '/history/0/commit/template/1', { part: 'template', op: 1, reason: 'undeclared' }],
      ['state.replay', 'warning', 'a', '/history/0/commit/captures/1', { part: 'captures', op: 1, reason: 'not_a_list' }],
      ['state.replay', 'warning', 'b', '/history/1/manual/1/ops/1', { part: 'manual', op: 1, reason: 'undeclared' }],
    ]);
    expect(r.problems).toHaveLength(3);
    // On a swipe the path names the swipe.
    const sw = replaySnapshot(loaded, [{ id: 's', active: 0, swipes: [{ content: 'x', commit: c([{ op: 'push', var: 'chat.hp', value: 1 }]) }] }]);
    expect(sw.diagnostics.map((d) => d.path)).toEqual(['/history/0/swipes/0/commit/template/0']);
    // replayStates reports them once, at the message's own index.
    const states = replayStates(loaded, [{ id: 'a' }, { id: 'b', commit: c([{ op: 'set', var: 'chat.gone', value: 1 }]) }]);
    expect(states.diagnostics.map((d) => d.path)).toEqual(['/history/1/commit/template/0']);
  });

  test('replayStates gives the state after each message', () => {
    const r = replayStates(loaded, [{ id: 'a', commit: c([{ op: 'set', var: 'chat.hp', value: 3 }]) }, { id: 'b' }, { id: 'c', commit: c([{ op: 'add', var: 'chat.hp', value: 1 }]) }]);
    expect(r.states.map((s) => s.chat.hp)).toEqual([3, 3, 4]);
  });
});

// ---------------------------------------------------------------------------------------------------- ops

describe('§9.4 ops: semantics and failure rules', () => {
  test('set and unset (unset sets null); nested paths create maps and refuse a non-map on the way', () => {
    expect(ok({ mood: 'a' }, { op: 'set', var: 'chat.mood', value: 'b' })).toEqual({ mood: 'b' });
    expect(ok({ mood: 'a' }, { op: 'unset', var: 'chat.mood' })).toEqual({ mood: null });
    expect(ok({ world: null }, { op: 'set', var: 'chat.world.town.name', value: 'Port' })).toEqual({ world: { town: { name: 'Port' } } });
    expect(ok({ world: { town: { pop: 3 } } }, { op: 'unset', var: 'chat.world.town.pop' })).toEqual({ world: { town: { pop: null } } });
    // §9.4 step 3 (W2-17): a non-map in the way of a key path is `path`.
    expect(failReason({ world: { town: 'Port' } }, { op: 'set', var: 'chat.world.town.name', value: 'x' })).toBe('path');
    expect(failReason({ world: 5 }, { op: 'push', var: 'chat.world.list', value: 'x' })).toBe('path');
    expect(ok({ world: {} }, { op: 'push', var: 'chat.world.list', value: 'x' })).toEqual({ world: { list: ['x'] } });
  });

  test('a key named __proto__ is plain data', () => {
    const r = ok({ world: {} }, { op: 'set', var: 'chat.world.__proto__', value: 'x' }) as ValueMap;
    expect(Object.hasOwn(r.world as object, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(r.world)).toBe(Object.prototype);
  });

  test('push / remove / pop / shift: null is an empty list (N-9.4-1: the result is a list); a non-list fails; empty lists do nothing', () => {
    expect(ok({ items: null }, { op: 'push', var: 'chat.items', value: 'a' })).toEqual({ items: ['a'] });
    expect(failReason({ items: 'a' }, { op: 'push', var: 'chat.items', value: 'b' })).toBe('not_a_list');
    expect(ok({ items: ['a', 'b', 'a', 2, '2'] }, { op: 'remove', var: 'chat.items', value: 'a' })).toEqual({ items: ['b', 2, '2'] });
    // §7.4 equality: a numeric string equals the number.
    expect(ok({ items: [2, '2', '02', 'x'] }, { op: 'remove', var: 'chat.items', value: '2' })).toEqual({ items: ['x'] });
    // N-9.4-1 (§9.4 "null counts as … [] for list operations"): the op runs on [], so null becomes [].
    expect(ok({ items: null }, { op: 'remove', var: 'chat.items', value: 'a' })).toEqual({ items: [] });
    expect(failReason({ items: {} }, { op: 'remove', var: 'chat.items', value: 'a' })).toBe('not_a_list');
    expect(ok({ items: [1, 2, 3] }, { op: 'pop', var: 'chat.items' })).toEqual({ items: [1, 2] });
    expect(ok({ items: [1, 2, 3] }, { op: 'shift', var: 'chat.items' })).toEqual({ items: [2, 3] });
    expect(ok({ items: [] }, { op: 'pop', var: 'chat.items' })).toEqual({ items: [] });
    expect(ok({ items: null }, { op: 'shift', var: 'chat.items' })).toEqual({ items: [] });
    expect(ok({ items: null }, { op: 'pop', var: 'chat.items' })).toEqual({ items: [] });
    expect(ok({ world: {} }, { op: 'pop', var: 'chat.world.missing' })).toEqual({ world: { missing: [] } });
    expect(failReason({ items: 'abc' }, { op: 'pop', var: 'chat.items' })).toBe('not_a_list');
    expect(failReason({ items: 3 }, { op: 'shift', var: 'chat.items' })).toBe('not_a_list');
  });

  test('append concatenates text; null is ""; a non-string target or value fails', () => {
    expect(ok({ notes: null }, { op: 'append', var: 'chat.notes', value: 'a' })).toEqual({ notes: 'a' });
    expect(ok({ notes: 'a' }, { op: 'append', var: 'chat.notes', value: 'b' })).toEqual({ notes: 'ab' });
    expect(failReason({ notes: 5 }, { op: 'append', var: 'chat.notes', value: 'b' })).toBe('not_text');
    expect(failReason({ notes: 'a' }, { op: 'append', var: 'chat.notes', value: 5 as unknown as string })).toBe('not_text');
  });

  test('add: numbers and numeric strings; null counts as 0 (ST5); non-numeric text fails', () => {
    expect(ok({ hp: 10 }, { op: 'add', var: 'chat.hp', value: -3 })).toEqual({ hp: 7 });
    expect(ok({ hp: '10' }, { op: 'add', var: 'chat.hp', value: 0.5 })).toEqual({ hp: 10.5 });
    // ST5 (§9.4 "null counts as 0 for add"): a variable without a default can be counted.
    expect(ok({ hp: null }, { op: 'add', var: 'chat.hp', value: 1 })).toEqual({ hp: 1 });
    expect(ok({ world: {} }, { op: 'add', var: 'chat.world.count', value: -2 })).toEqual({ world: { count: -2 } });
    expect(failReason({ hp: 'ten' }, { op: 'add', var: 'chat.hp', value: 1 })).toBe('not_numeric');
    expect(failReason({ hp: 1 }, { op: 'add', var: 'chat.hp', value: 'x' as unknown as number })).toBe('not_numeric');
  });

  test('merge: deep for maps, lists of maps by key, other lists replaced; null counts as {} (ST5); non-objects fail', () => {
    const start = { world: { a: { b: 1, c: [1, 2] }, npcs: [{ id: 'x', hp: 1, tags: ['a'] }, { id: 'y', hp: 2 }], keep: 'k' } };
    const r = ok(start, { op: 'merge', var: 'chat.world', value: { a: { c: [3], d: true }, npcs: [{ id: 'y', hp: 5 }, { id: 'z' }, { hp: 0 }] }, key: 'id' });
    expect(r).toEqual({ world: { a: { b: 1, c: [3], d: true }, npcs: [{ id: 'x', hp: 1, tags: ['a'] }, { id: 'y', hp: 5 }, { id: 'z' }, { hp: 0 }], keep: 'k' } });
    // Without key, lists are replaced.
    expect(ok(start, { op: 'merge', var: 'chat.world', value: { npcs: [] } })).toMatchObject({ world: { npcs: [] } });
    // ST5 (§9.4 "null counts as … {} for merge").
    expect(ok({ world: null }, { op: 'merge', var: 'chat.world', value: { a: { b: 1 } } })).toEqual({ world: { a: { b: 1 } } });
    expect(ok({ world: {} }, { op: 'merge', var: 'chat.world.town', value: { pop: 3 } })).toEqual({ world: { town: { pop: 3 } } });
    // §9.4 step 3 (W2-17): `merge` with a non-map on either side is `not_a_map`.
    expect(failReason({ world: [] }, { op: 'merge', var: 'chat.world', value: { a: 1 } })).toBe('not_a_map');
    expect(failReason({ world: {} }, { op: 'merge', var: 'chat.world', value: [1] })).toBe('not_a_map');
    expect(deepMerge({ a: 1 } as ValueMap, { a: null } as ValueMap)).toEqual({ a: null });
  });

  test('merge: a null source counts as {} and changes nothing; null into null gives {} (§9.4 rev 4, D-11; §9.4 rev 5 states the old reading R4-14)', () => {
    const nul = null as unknown as Record<string, never>;
    expect(ok({ world: { a: 1 } }, { op: 'merge', var: 'chat.world', value: nul })).toEqual({ world: { a: 1 } });
    expect(ok({ world: {} }, { op: 'merge', var: 'chat.world', value: nul })).toEqual({ world: {} });
    expect(ok({ world: null }, { op: 'merge', var: 'chat.world', value: nul })).toEqual({ world: {} });
    expect(ok({ world: { town: { pop: 3 } } }, { op: 'merge', var: 'chat.world.town', value: nul })).toEqual({ world: { town: { pop: 3 } } });
    // Anything else that is not a map still fails, on either side.
    expect(failReason({ world: { a: 1 } }, { op: 'merge', var: 'chat.world', value: 'x' as unknown as Record<string, never> })).toBe('not_a_map');
    expect(failReason({ world: 3 }, { op: 'merge', var: 'chat.world', value: nul })).toBe('not_a_map');
  });

  test('merge: a captured "null" (merge parses its value as JSON) commits and changes nothing (§9.4 rev 4, D-11)', async () => {
    const loaded = load({ captures: [{ id: 'w', pattern: '\\[W: ?([^\\]]{1,200})\\]', ops: [{ op: 'merge', var: 'chat.world', value: '$1' }] }] });
    const r = await commitText(loaded, 'Night falls. [W: null]', { snapshot: { chat: { world: { gate: 'shut' } }, picks: {} } });
    expect(r.status).toBe('committed');
    expect(r.commit!.captures).toEqual([{ op: 'merge', var: 'chat.world', value: null }]);
    expect(r.commit!.capture_error).toBeUndefined();
    expect(r.state_after.chat.world).toEqual({ gate: 'shut' });
    expect(r.stored).toBe('Night falls.');
  });

  test('a declared-type mismatch is stored and warned about, not a failure', () => {
    const r = apply({ hp: 10 }, { op: 'set', var: 'chat.hp', value: 'lots' });
    expect(r.ok && r.chat.hp).toBe('lots');
    expect(r.ok && r.warning).toContain('declared number');
  });
});

describe('RFC 6902 patch', () => {
  const doc = fromJson({ a: { b: [1, 2, 3] }, 'x/y': 1, 't~': 2 });
  const p = (ops: unknown[]) => jsonPatch(doc, fromJson(ops));

  test('add, remove, replace, move, copy, test', () => {
    expect(p([{ op: 'add', path: '/a/b/1', value: 9 }])).toEqual({ ok: true, value: { a: { b: [1, 9, 2, 3] }, 'x/y': 1, 't~': 2 } });
    expect(p([{ op: 'add', path: '/a/b/-', value: 4 }, { op: 'add', path: '/a/c', value: {} }])).toEqual({ ok: true, value: { a: { b: [1, 2, 3, 4], c: {} }, 'x/y': 1, 't~': 2 } });
    expect(p([{ op: 'remove', path: '/a/b/0' }, { op: 'remove', path: '/x~1y' }, { op: 'remove', path: '/t~0' }])).toEqual({ ok: true, value: { a: { b: [2, 3] } } });
    expect(p([{ op: 'replace', path: '/a/b', value: 'gone' }])).toEqual({ ok: true, value: { a: { b: 'gone' }, 'x/y': 1, 't~': 2 } });
    expect(p([{ op: 'move', from: '/a/b', path: '/list' }])).toEqual({ ok: true, value: { a: {}, 'x/y': 1, 't~': 2, list: [1, 2, 3] } });
    expect(p([{ op: 'copy', from: '/a/b/2', path: '/a/b/0' }])).toEqual({ ok: true, value: { a: { b: [3, 1, 2, 3] }, 'x/y': 1, 't~': 2 } });
    expect(p([{ op: 'test', path: '/a/b', value: [1, 2, 3] }, { op: 'replace', path: '', value: 'whole' }])).toEqual({ ok: true, value: 'whole' });
    expect(jsonPatch(null, fromJson([{ op: 'add', path: '', value: { fresh: true } }]))).toEqual({ ok: true, value: { fresh: true } });
  });

  test('failures: test mismatch (strict JSON types), missing members, bad indices, pointers, moves into a child, root removal', () => {
    const bad = (ops: unknown, d = doc) => jsonPatch(d, fromJson(ops)).ok;
    expect(bad([{ op: 'test', path: '/a/b/0', value: '1' }])).toBe(false);
    expect(bad([{ op: 'remove', path: '/nope' }])).toBe(false);
    expect(bad([{ op: 'replace', path: '/a/zz', value: 1 }])).toBe(false);
    expect(bad([{ op: 'add', path: '/a/b/9', value: 1 }])).toBe(false);
    expect(bad([{ op: 'add', path: '/a/b/01', value: 1 }])).toBe(false);
    expect(bad([{ op: 'add', path: 'a', value: 1 }])).toBe(false);
    expect(bad([{ op: 'add', path: '/a~2', value: 1 }])).toBe(false);
    expect(bad([{ op: 'add', path: '/a' }])).toBe(false);
    expect(bad([{ op: 'move', from: '/a', path: '/a/b/x' }])).toBe(false);
    expect(bad([{ op: 'remove', path: '' }])).toBe(false);
    expect(bad([{ op: 'frobnicate', path: '/a' }])).toBe(false);
    expect(bad({ op: 'add' })).toBe(false);
    // All or nothing: a later failing op leaves nothing applied.
    const r = apply({ world: { a: 1 } }, { op: 'patch', var: 'chat.world', value: [{ op: 'add', path: '/b', value: 2 }, { op: 'test', path: '/a', value: 2 }] });
    expect(r.ok).toBe(false);
  });
});

describe('§9.4 capture templates and conversions', () => {
  const op = (o: Partial<CommitOp> & Record<string, unknown>) => ({ op: 'set', var: 'chat.blob', ...o }) as never;

  test('$0, $1…$99 (two digits above the group count read as one digit plus a digit), $<name>, $$; nothing else', () => {
    const m = match('[HP:5]', ['5'], { n: '5' });
    const v = (tpl: string) => {
      const r = resolveCaptureOp(op({ value: tpl }), m);
      return r.ok ? (r.op as { value: unknown }).value : r.reason;
    };
    expect(v('$0|$1|$10|$<n>|$<none>|$$|$&|$2|{{ chat.mood }}')).toBe('[HP:5]|5|50|5||$|$&|$2|{{ chat.mood }}');
    const noGroups = resolveCaptureOp(op({ value: '$<n>!' }), match('x'));
    expect(noGroups.ok && (noGroups.op as { value: unknown }).value).toBe('!');
  });

  test('as: number (numeric strings only), bool (a fixed list, N-9.4-2 rev3), json (must parse), text', () => {
    const conv = (as: string, text: string) => {
      const r = resolveCaptureOp(op({ value: '$1', as }), match(text, [text]));
      return r.ok ? (r.op as { value: unknown }).value : `fail:${r.reason}`;
    };
    expect(conv('number', '-12.5')).toBe(-12.5);
    // §9.4 step 3 (W2-17): a failed `as: number` is `not_numeric`, a failed `as: json` is `json`.
    expect(conv('number', ' 12')).toBe('fail:not_numeric');
    expect(conv('number', '1e3')).toBe('fail:not_numeric');
    // N-9.4-2 (§9.4 rev3): one of true/false/yes/no/on/off/1/0, ASCII case-insensitive after trimming
    // (String.prototype.trim, §5.2); the first of each pair is true. Anything else fails with `not_bool`, which §9.4
    // lists since rev 4 (P3-1).
    for (const t of ['TRUE', 'true', 'yes', 'Yes', 'on', 'ON', '1', ' 1 ', '\tyes\n', '\u00a0on\u3000']) expect(conv('bool', t)).toBe(true);
    for (const t of ['false', 'FaLsE', 'no', 'NO', 'off', 'OFF', '0', ' 0 ']) expect(conv('bool', t)).toBe(false);
    for (const t of ['', ' ', 'maybe', '00', '01', '+1', '1.0', 'y', 't', 'n', 'nope', 'truE!', 'on off', 'Ｏｎ']) expect(conv('bool', t)).toBe('fail:not_bool');
    expect(conv('json', '{"a":[1,null]}')).toEqual({ a: [1, null] });
    expect(conv('json', '{a:1}')).toBe('fail:json');
    expect(conv('text', '42')).toBe('42');
    // add needs a numeric value; merge / patch need JSON.
    expect(resolveCaptureOp({ op: 'add', var: 'chat.hp', value: '$1' }, match('x', ['x'])).ok).toBe(false);
    expect(resolveCaptureOp({ op: 'merge', var: 'chat.world', value: '$1' }, match('x', ['{'])).ok).toBe(false);
    const add = resolveCaptureOp({ op: 'add', var: 'chat.hp', value: '-$1' }, match('x', ['3']));
    expect(add.ok && add.op).toEqual({ op: 'add', var: 'chat.hp', value: -3 });
    // append takes the expanded text as it is (no conversion, N-9.4-4).
    const app = resolveCaptureOp({ op: 'append', var: 'chat.notes', value: '[$1]' }, match('x', ['3']));
    expect(app.ok && app.op).toEqual({ op: 'append', var: 'chat.notes', value: '[3]' });
  });

  test('`as` on append is refused by the schema: the whole file fails (N-9.4-4; §7.8)', () => {
    const r = loadPreset({
      format: 'mors.preset',
      version: '0.1',
      id: 'test.state',
      name: 'State',
      variables: VARS,
      blocks: [{ id: 'history', source: { from: 'history' } }],
      captures: [{ id: 'note', pattern: 'note: (\\w+)', ops: [{ op: 'append', var: 'chat.notes', value: '$1', as: 'text' }] }],
    });
    expect(r.status).toBe('invalid_shape');
    expect(r.diagnostics.some((d) => d.code === 'preset.invalid' && d.path === '/captures/0/ops/0')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------- strip and tidy

describe('§9.4 step 4: strip and tidy', () => {
  test('the union of overlapping ranges is removed once', () => {
    expect(stripAndTidy('abcdefgh', [[1, 4], [2, 6], [6, 7]]).text).toBe('ah');
    expect(stripAndTidy('abcdefgh', [[5, 7], [1, 3], [2, 4]]).text).toBe('aeh');
  });

  test('nothing removed: no tidy at all (trailing spaces, blank runs and outer whitespace stay)', () => {
    const t = '  line one  \n\n\n\nline two  ';
    expect(stripAndTidy(t, [])).toEqual({ text: t, removed: false });
    expect(stripAndTidy(t, [[3, 3]])).toEqual({ text: t, removed: false });
  });

  test('trailing spaces and tabs only on lines that held a removed range; three or more breaks to two; trim', () => {
    const t = 'keep hard break  \nsaid it. [TAG] \t\nmore  \n\n\n\n[END]\n';
    const tagAt = t.indexOf('[TAG]');
    const endAt = t.indexOf('[END]');
    const r = stripAndTidy(t, [[tagAt, tagAt + 5], [endAt, endAt + 5]]);
    expect(r.text).toBe('keep hard break  \nsaid it.\nmore');
  });

  test('a removal that joins two lines makes one affected line; CRLF breaks are kept as they are', () => {
    const t = 'a  [X\nY]  b  \r\n\r\n\r\n\r\nc';
    const r = stripAndTidy(t, [[3, 8]]);
    expect(r.text).toBe('a    b\r\n\r\nc');
  });
});

// ---------------------------------------------------------------------------------------------------- commit stage

const CAPTURES = [
  { id: 'mood', pattern: '\\[MOOD:([a-z]{1,20})\\]', ops: [{ op: 'set', var: 'chat.mood', value: '$1' }] },
  { id: 'item', pattern: '\\[ITEM:(?<name>[a-z]{1,20})\\]', ops: [{ op: 'push', var: 'chat.items', value: '$<name>' }] },
  { id: 'hp', pattern: '\\[HP:(-?[0-9]{1,4})\\]', ops: [{ op: 'add', var: 'chat.hp', value: '$1' }], strip: false },
];

const COUNTER = [{ id: 'count', on: ['normal', 'regenerate', 'swipe'], content: '{{#set chat.visits = chat.visits + 1}}{{ pick(["friend", "stranger"], "who") }}' }, { id: 'history', source: { from: 'history' } }];

describe('commit stage (§9.3–§9.5)', () => {
  test('captures in document order, matches in text order; template writes and picks first; state_after holds picks', async () => {
    const loaded = load({ captures: CAPTURES }, COUNTER);
    const r = await commitText(loaded, 'A [ITEM:rope] then [MOOD:wary] and [ITEM:lamp]. [HP:-3]');
    expect(r.status).toBe('committed');
    expect(r.commit).toEqual({
      template: [{ op: 'set', var: 'chat.visits', value: 1 }],
      picks: { who: r.commit!.picks.who! },
      captures: [
        { op: 'set', var: 'chat.mood', value: 'wary' },
        { op: 'push', var: 'chat.items', value: 'rope' },
        { op: 'push', var: 'chat.items', value: 'lamp' },
        { op: 'add', var: 'chat.hp', value: -3 },
      ],
    });
    expect(r.state_after.chat).toMatchObject({ visits: 1, mood: 'wary', items: ['rope', 'lamp'], hp: 7 });
    expect(Object.keys(r.state_after.picks)).toEqual(['who']);
    // hp has strip: false. Spaces inside a line are not trailing, so tidy leaves them.
    expect(r.stored).toBe('A  then  and . [HP:-3]');
    expect(r.captures.map((c) => [c.id, c.matches])).toEqual([
      ['mood', ['[MOOD:wary]']],
      ['item', ['[ITEM:rope]', '[ITEM:lamp]']],
      ['hp', ['[HP:-3]']],
    ]);
    expect(r.diagnostics).toEqual([]);
  });

  test('atomic: one failing op cancels every capture op; template writes and picks still commit; nothing is stripped (ST4b)', async () => {
    const loaded = load({ captures: [...CAPTURES, { id: 'bad', pattern: '\\[NOTE:([a-z]{1,9})\\]', ops: [{ op: 'push', var: 'chat.mood', value: '$1' }] }] }, COUNTER);
    const r = await commitText(loaded, '[MOOD:glad] [ITEM:rope] [NOTE:oops] [HP:2]');
    expect(r.commit!.captures).toBeNull();
    expect(r.commit!.template).toEqual([{ op: 'set', var: 'chat.visits', value: 1 }]);
    expect(r.commit!.capture_error).toEqual({ capture: 'bad', match: 0, op: 0, reason: 'not_a_list', message: expect.any(String) });
    expect(r.state_after.chat).toMatchObject({ visits: 1, mood: 'calm', items: [], hp: 10 });
    expect(Object.keys(r.state_after.picks)).toEqual(['who']);
    expect(r.diagnostics.map((d) => [d.code, d.level, d.id, d.path])).toEqual([['capture.error', 'error', 'bad', '/captures/3/ops/0']]);
    // ST4b (§9.4 step 3 "no capture operation of this reply is applied and no text is stripped"): the tags stay
    // visible, and with nothing removed there is no tidy either.
    expect(r.stored).toBe('[MOOD:glad] [ITEM:rope] [NOTE:oops] [HP:2]');
    expect(r.stripped).toEqual([]);
  });

  test('every capture reads the same R; strip of one never hides text from another; overlapping strips remove the union', async () => {
    const loaded = load({
      captures: [
        { id: 'outer', pattern: '<<([a-z ]{1,40})>>', ops: [{ op: 'set', var: 'chat.notes', value: '$1' }] },
        { id: 'inner', pattern: 'b c>> d', ops: [{ op: 'set', var: 'chat.mood', value: '$0' }] },
      ],
    });
    const r = await commitText(loaded, 'x <<a b c>> d y');
    expect(r.state_after.chat).toMatchObject({ notes: 'a b c', mood: 'b c>> d' });
    expect(r.stored).toBe('x  y');
    expect(r.stripped).toEqual([[2, 13]]);
  });

  test('when (reading opt and the baseline plus staged writes): false skips the capture, and its matches are not stripped', async () => {
    const loaded = load(
      {
        options: [{ id: 'track', type: 'toggle', label: 'Track', default: false }],
        captures: [
          { id: 'mood', pattern: '\\[MOOD:([a-z]{1,20})\\]', when: 'opt.track', ops: [{ op: 'set', var: 'chat.mood', value: '$1' }] },
          { id: 'item', pattern: '\\[ITEM:([a-z]{1,20})\\]', when: 'chat.visits == 1', ops: [{ op: 'push', var: 'chat.items', value: '$1' }] },
        ],
      },
      COUNTER,
    );
    const r = await commitText(loaded, '[MOOD:glad] [ITEM:rope]');
    // FORMAT: a capture that did not run has `ran: false` and, having no match, `no_match: true`.
    expect(r.captures.map((c) => [c.id, c.ran, c.reason ?? null, c.no_match ?? null])).toEqual([
      ['mood', false, 'when_false', true],
      ['item', true, null, null],
    ]);
    expect(r.state_after.chat).toMatchObject({ mood: 'calm', items: ['rope'] });
    expect(r.stored).toBe('[MOOD:glad]');
  });

  test('no_match is recorded; a declared-type mismatch warns (logic.type) and is stored', async () => {
    const loaded = load({ captures: [CAPTURES[0], { id: 'num', pattern: '\\[N:([0-9]{1,3})\\]', ops: [{ op: 'set', var: 'chat.mood', value: '$1', as: 'number' }] }] });
    const r = await commitText(loaded, 'plain [N:7]');
    expect(r.captures[0]!.no_match).toBe(true);
    expect(r.captures[1]!.no_match).toBeUndefined();
    expect(r.state_after.chat.mood).toBe(7);
    expect(r.diagnostics.map((d) => [d.code, d.id])).toEqual([['logic.type', 'num']]);
  });

  test('a capture skipped as invalid has ran false and no_match true (FORMAT)', async () => {
    const lr = loadPreset({ format: 'mors.preset', version: '0.1', id: 'test.state', name: 'State', variables: VARS, blocks: [{ id: 'history', source: { from: 'history' } }], captures: [{ id: 'bad', pattern: '(a', ops: [{ op: 'set', var: 'chat.mood', value: '$0' }] }, CAPTURES[0]] });
    if (lr.status !== 'loaded') throw new Error(lr.status);
    const loaded = lr.loaded;
    expect(loaded.invalid.captures.has(0)).toBe(true);
    const r = await commitText(loaded, 'plain');
    expect(r.captures.map((c) => [c.id, c.ran, c.reason ?? null, c.no_match ?? null])).toEqual([
      ['bad', false, 'invalid', true],
      [CAPTURES[0]!.id, true, null, true],
    ]);
  });

  test('zero-length matches advance one code point with u, one code unit without; they remove nothing (no tidy)', async () => {
    const mk = (flags: string) => load({ captures: [{ id: 'z', pattern: 'x{0,1}', flags, ops: [{ op: 'push', var: 'chat.items', value: '$0' }] }] });
    const text = ' a\u{1F600} ';
    const u = await commitText(mk('u'), text);
    const plain = await commitText(mk(''), text);
    expect(u.captures[0]!.ranges.map(([s]) => s)).toEqual([0, 1, 2, 4, 5]);
    expect(plain.captures[0]!.ranges.map(([s]) => s)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(u.state_after.chat.items).toEqual(['', '', '', '', '']);
    expect(u.stored).toBe(text);
    expect(u.stripped).toEqual([]);
  });

  test('quiet, impersonate, stopped and failed replies commit nothing (staged writes and picks are discarded)', async () => {
    const loaded = load({ captures: CAPTURES }, COUNTER);
    for (const [gen, status, why] of [
      ['quiet', 'completed', 'quiet'],
      ['impersonate', 'completed', 'impersonate'],
      ['normal', 'stopped', 'stopped'],
      ['normal', 'failed', 'failed'],
    ] as const) {
      const r = await commitText(loaded, '[MOOD:glad]', { gen: { type: gen }, reply: { text: '[MOOD:glad]', status } });
      expect([r.status, r.discarded, r.commit]).toEqual(['discarded', why, null]);
      expect(r.state_after).toEqual(r.state_before);
      expect(r.state_after.chat.visits).toBe(0);
      expect(r.captures).toEqual([]);
      // ST12: only a stopped reply is kept (stored); the others have no stored text.
      if (why !== 'stopped') expect(r.stored).toBeUndefined();
    }
  });

  test('ST12: a stopped reply the host keeps is stored after `stored` transforms, with no captures and no commit', async () => {
    // §9.3 "a stopped reply that the host keeps is stored after `stored` transforms, with no captures and no commit".
    const loaded = load(
      {
        captures: CAPTURES,
        transforms: [{ id: 'show_mood', find: 'mood=calm', replace: 'mood={{ chat.mood }}!', inputs: ['assistant'], effects: ['stored'], profile: 'portable' }],
      },
      COUNTER,
    );
    const seen: unknown[] = [];
    const hooks: StateHooks = { ...NO_TEXT_HOOKS, applyStored: (t, ctx) => (seen.push(ctx.state.chat), `${t}|stored`), applyDisplay: (t) => `<${t}>` };
    const r = await commitText(loaded, '', { reply: { text: 'Cut off [MOOD:glad] mid', status: 'stopped' }, hooks });
    expect([r.status, r.discarded, r.commit]).toEqual(['discarded', 'stopped', null]);
    // No capture ran: the tag is neither applied nor stripped, and the trace has no capture.
    expect(r.captures).toEqual([]);
    expect(r.stripped).toEqual([]);
    expect(r.raw).toBe('Cut off [MOOD:glad] mid');
    expect(r.stored).toBe('Cut off [MOOD:glad] mid|stored');
    // rp-core reading: the kept message is shown like any other, so it gets display text too.
    expect(r.display).toBe('<Cut off [MOOD:glad] mid|stored>');
    // The transforms read the baseline: no staged write (visits) and no capture (mood) reached it.
    expect(seen).toEqual([expect.objectContaining({ visits: 0, mood: 'calm' })]);
    expect(r.state_after).toEqual(r.state_before);
    // With the preset's own transforms (default hooks): the `stored` transform runs on the text.
    const real = await commitText(loaded, '', { reply: { text: 'x mood=calm [MOOD:glad]', status: 'stopped' }, hooks: { match: inProcess } });
    expect(real.stored).toBe('x mood=calm! [MOOD:glad]');
  });

  test('S0: no template writes, no capture ops, no picks; tags are still stripped; state.unsupported', async () => {
    const loaded = load({ captures: CAPTURES }, COUNTER);
    const r = await commitText(loaded, 'Hi [MOOD:glad]', { level: 'S0' });
    expect(r.commit).toEqual({ template: [], picks: {}, captures: [] });
    expect(r.state_after).toEqual(r.state_before);
    expect(r.stored).toBe('Hi');
    expect(r.diagnostics.map((d) => [d.code, d.id])).toEqual([['state.unsupported', 'mood']]);
  });

  test('a regex step that times out fails the whole capture set: nothing applied, nothing stripped', async () => {
    const loaded = load({ captures: CAPTURES });
    const timeout: RegexMatcher = async (job) => {
      const r = await inProcess(job);
      r.steps[1] = { index: 1, kind: 'match', status: 'timed_out', ms: 100 };
      return { ...r, timedOut: true };
    };
    const r = await commitText(loaded, '[MOOD:glad] [ITEM:rope]', { hooks: { ...NO_TEXT_HOOKS, match: timeout } });
    expect(r.commit!.captures).toBeNull();
    expect(r.commit!.capture_error).toMatchObject({ capture: 'item', reason: 'timeout' });
    expect(r.stored).toBe('[MOOD:glad] [ITEM:rope]');
    // W2-18 (§9.4 step 3): `capture.error` only, never `transform.timeout`; data {capture, reason}, no match / op.
    expect(r.diagnostics.map((d) => [d.code, d.id, d.path, d.data])).toEqual([['capture.error', 'item', '/captures/1/pattern', { capture: 'item', reason: 'timeout' }]]);
  });

  test('a regex step that cannot run is capture.error with reason regex_error (W2-18)', async () => {
    const loaded = load({ captures: CAPTURES });
    const broken: RegexMatcher = async (job) => {
      const r = await inProcess(job);
      r.steps[0] = { index: 0, kind: 'match', status: 'error', ms: 0, error: 'the child exited', failure: 'exited' };
      return r;
    };
    const r = await commitText(loaded, '[MOOD:glad] [ITEM:rope]', { hooks: { ...NO_TEXT_HOOKS, match: broken } });
    expect(r.commit!.captures).toBeNull();
    expect(r.commit!.capture_error).toMatchObject({ capture: 'mood', reason: 'regex_error' });
    expect(r.commit!.capture_error!.match).toBeUndefined();
    expect(r.stored).toBe('[MOOD:glad] [ITEM:rope]');
    expect(r.diagnostics.map((d) => [d.code, d.data])).toEqual([['capture.error', { capture: 'mood', reason: 'regex_error' }]]);
  });

  test('every capture\'s matching has its own budget (W2-18): one match step per capture, each with the whole budget', async () => {
    const loaded = load({ captures: CAPTURES });
    const jobs: RegexJob[] = [];
    const spy: RegexMatcher = async (job) => (jobs.push(job), inProcess(job));
    await commitText(loaded, '[MOOD:glad] [ITEM:rope] [HP:2]', { hooks: { ...NO_TEXT_HOOKS, match: spy } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.steps.map((st) => st.kind)).toEqual(['match', 'match', 'match']);
    expect(jobs[0]!.stepBudgetMs).toBe(100);
  });

  test('an op failure names the capture, match and op, with a §9.4 reason (W2-17)', async () => {
    const loaded = load({ captures: [{ id: 'note', pattern: 'N:([a-z]{1,9})', ops: [{ op: 'set', var: 'chat.world.town', value: '$1' }, { op: 'push', var: 'chat.mood', value: '$1' }] }] });
    const r = await commitText(loaded, 'N:a N:b');
    expect(r.commit!.captures).toBeNull();
    expect(r.commit!.capture_error).toMatchObject({ capture: 'note', match: 0, op: 1, reason: 'not_a_list' });
    expect(r.diagnostics.map((d) => [d.code, d.path, d.data])).toEqual([['capture.error', '/captures/0/ops/1', { capture: 'note', match: 0, op: 1, reason: 'not_a_list' }]]);
  });

  // N-9.4-2 (§9.4 rev3): `as: "bool"` on set, push and remove; a value outside the list fails the whole capture set.
  test('as: "bool" on set, push and remove: the listed words convert; anything else fails the capture set (not_bool, §9.4 rev 4)', async () => {
    const caps = [
      { id: 'flag', pattern: '\\[FLAG: ?([^\\]]{0,20})\\]', ops: [{ op: 'set', var: 'chat.flag', value: '$1', as: 'bool' }] },
      { id: 'seen', pattern: '\\[SEEN:([^\\]]{0,20})\\]', ops: [{ op: 'push', var: 'chat.items', value: '$1', as: 'bool' }] },
      { id: 'unseen', pattern: '\\[UNSEEN:([^\\]]{0,20})\\]', ops: [{ op: 'remove', var: 'chat.items', value: '$1', as: 'bool' }] },
    ];
    const loaded = load({ captures: caps });
    const good = await commitText(loaded, 'A [FLAG: yes] B [SEEN:OFF] [SEEN: 1 ] [SEEN:no] [UNSEEN:false]');
    expect(good.commit!.captures).toEqual([
      { op: 'set', var: 'chat.flag', value: true },
      { op: 'push', var: 'chat.items', value: false },
      { op: 'push', var: 'chat.items', value: true },
      { op: 'push', var: 'chat.items', value: false },
      { op: 'remove', var: 'chat.items', value: false },
    ]);
    expect(good.state_after.chat).toMatchObject({ flag: true, items: [true] });
    expect(good.stored).toBe('A  B');
    const bad = await commitText(loaded, 'A [FLAG: maybe] [SEEN:on]');
    expect(bad.commit!.captures).toBeNull();
    expect(bad.commit!.capture_error).toMatchObject({ capture: 'flag', match: 0, op: 0, reason: 'not_bool' });
    expect(bad.stored).toBe('A [FLAG: maybe] [SEEN:on]');
    expect(bad.state_after.chat).toMatchObject({ flag: false, items: [] });
    expect(bad.diagnostics.map((d) => [d.code, d.path, d.data])).toEqual([['capture.error', '/captures/0/ops/0', { capture: 'flag', match: 0, op: 0, reason: 'not_bool' }]]);
  });

  test('the default matcher is the regex child process; stored and display hooks see the state after the commit', async () => {
    const loaded = load({ captures: [CAPTURES[0]] });
    const seen: unknown[] = [];
    const r = await commitReply({
      loaded,
      assembly: await assembleFor(loaded),
      gen: { type: 'normal' },
      reply: { text: 'x [MOOD:glad]' },
      char: 'Mara',
      user: 'Ilya',
      hooks: {
        applyStored: (t, ctx) => (seen.push([ctx.effect, ctx.state.chat.mood]), `${t}!`),
        applyDisplay: (t, ctx) => (seen.push([ctx.effect, ctx.state.chat.mood]), { text: `<b>${t}</b>`, diagnostics: [{ code: 'logic.type', level: 'warning', message: 'from display' }] }),
      },
    });
    expect([r.stored, r.display]).toEqual(['x!', '<b>x!</b>']);
    expect(seen).toEqual([
      ['stored', 'glad'],
      ['display', 'glad'],
    ]);
    expect(r.diagnostics.map((d) => d.message)).toEqual(['from display']);
  });
});

// ---------------------------------------------------------------------------------------------------- continue

describe('continue (§8.2, §9.4, §9.5; ST8)', () => {
  // ST8: "A `continue` keeps the target's template part and picks (8.2). Its own staged writes are appended to the
  // template part; captures re-run over the target's raw reply followed by the raw continuation, from the target's
  // baseline plus that template part, and their result replaces the target's capture part."
  const CONT_BLOCKS = [
    ...COUNTER,
    { id: 'cont', on: ['continue'], content: '{{#set chat.mood = "cont"}}{{ pick(["friend", "stranger"], "who") }} {{ pick(["p", "q"], "extra") }}' },
  ];
  const CONT_CAPTURES = [...CAPTURES, { id: 'v', pattern: '\\[V\\]', ops: [{ op: 'add', var: 'chat.visits', value: '10' }] }];

  test('continueSnapshot: the baseline plus the target\'s template part and picks, without its capture part', () => {
    const loaded = load({ captures: CONT_CAPTURES }, CONT_BLOCKS);
    const baseline = initialSnapshot(loaded);
    const target = { id: 'a1', commit: { template: [{ op: 'set', var: 'chat.visits', value: 1 }], picks: { who: 'friend' }, captures: [{ op: 'push', var: 'chat.items', value: 'rope' }] } as Commit };
    const r = continueSnapshot(loaded, baseline, target, '/history/1');
    expect(r.snapshot.chat).toMatchObject({ visits: 1, items: [] });
    expect(r.snapshot.picks).toEqual({ who: 'friend' });
    expect(r.commit).toEqual(target.commit);
    expect(r.diagnostics).toEqual([]);
    // A target without a commit adds nothing; a template op that no longer applies is a state.replay warning.
    expect(continueSnapshot(loaded, baseline, { id: 'a1' }, '/history/1')).toEqual({ snapshot: baseline, commit: null, manual: [], manualAt: [], diagnostics: [] });
    const gone = continueSnapshot(loaded, baseline, { id: 'a1', commit: { template: [{ op: 'set', var: 'chat.gone', value: 1 }] } }, '/history/1');
    expect(gone.diagnostics.map((d) => [d.code, d.path])).toEqual([['state.replay', '/history/1/commit/template/0']]);
    // A malformed commit is an input error; on swipes the active swipe's commit counts.
    expect(() => continueSnapshot(loaded, baseline, { id: 'a1', commit: { template: 'x' } }, '/history/1')).toThrow(StateInputError);
    const sw = continueSnapshot(loaded, baseline, { id: 'a1', active: 0, swipes: [{ content: 'a', commit: { picks: { who: 'stranger' } } }, { content: 'b' }] }, '/history/1');
    expect(sw.snapshot.picks).toEqual({ who: 'stranger' });
  });

  test('the target\'s template part and picks are kept, its own writes appended; captures re-run from the baseline plus that template part', async () => {
    const loaded = load({ captures: CONT_CAPTURES }, CONT_BLOCKS);
    // The original reply: a normal generation from the defaults (count: visits 1, pick who; [V] adds 10).
    const raw = 'Start [ITEM:rope] [V] and';
    const first = await commitText(loaded, raw);
    expect(first.state_after.chat).toMatchObject({ visits: 11, items: ['rope'] });
    const who = first.commit!.picks.who!;
    const history: HistoryMessage[] = [
      { id: 'u1', role: 'user', content: 'hi' },
      { id: 'a1', role: 'assistant', content: first.stored! },
    ];
    const baseline = initialSnapshot(loaded);
    const cs = continueSnapshot(loaded, baseline, { id: 'a1', commit: first.commit }, '/history/1');
    // §8.2: the continue assembly's snapshot includes the target's template part and picks.
    const asm = await assembleFor(loaded, { snapshot: cs.snapshot, history, gen: { type: 'continue', target: 'a1' } });
    const ext = asm.extensions['rp-core'];
    expect(ext.snapshot.chat.visits).toBe(1);
    // `who` is kept (no draw); `extra` is new to this assembly and is staged.
    expect(ext.draws.map((d) => d.fn)).toEqual(['pick']);
    expect(Object.keys(ext.staged.picks)).toEqual(['extra']);
    const r = await commitReply({
      loaded,
      assembly: asm,
      gen: { type: 'continue' },
      reply: { text: ' more [ITEM:lamp]' },
      original: raw,
      continued: { baseline, commit: first.commit },
      char: 'Mara',
      user: 'Ilya',
      hooks: NO_TEXT_HOOKS,
    });
    expect(r.raw).toBe('Start [ITEM:rope] [V] and more [ITEM:lamp]');
    expect(r.replaces).toBe('a1');
    expect(r.commit).toEqual({
      template: [
        { op: 'set', var: 'chat.visits', value: 1 },
        { op: 'set', var: 'chat.mood', value: 'cont' },
      ],
      // rp-core reading (the text is silent on picks the continue assembly stages itself): they join the kept picks.
      picks: { who, extra: ext.staged.picks.extra! },
      captures: [
        { op: 'push', var: 'chat.items', value: 'rope' },
        { op: 'push', var: 'chat.items', value: 'lamp' },
        { op: 'add', var: 'chat.visits', value: 10 },
      ],
    });
    // Nothing applied twice: the template write once, [V] once, rope once.
    expect(r.state_before).toEqual(baseline);
    expect(r.state_after.chat).toMatchObject({ visits: 11, items: ['rope', 'lamp'], mood: 'cont' });
    expect(r.state_after.picks).toEqual({ who, extra: ext.staged.picks.extra! });
    expect(r.stored).toBe('Start   and more');
  });

  test('without `continued`, the assembly snapshot is taken as the baseline and the target as having an empty commit', async () => {
    const loaded = load({ captures: CAPTURES }, COUNTER);
    const history: HistoryMessage[] = [
      { id: 'u1', role: 'user', content: 'hi' },
      { id: 'a1', role: 'assistant', content: 'Start and' },
    ];
    const asm = await assembleFor(loaded, { snapshot: initialSnapshot(loaded), history, gen: { type: 'continue', target: 'a1' } });
    const r = await commitReply({ loaded, assembly: asm, gen: { type: 'continue' }, reply: { text: ' more [ITEM:lamp]' }, original: 'Start [ITEM:rope] and', char: 'Mara', user: 'Ilya', hooks: NO_TEXT_HOOKS });
    expect(r.commit).toEqual({ template: [], picks: {}, captures: [{ op: 'push', var: 'chat.items', value: 'rope' }, { op: 'push', var: 'chat.items', value: 'lamp' }] });
  });

  test('a discarded continue leaves the target as it was: the state is the baseline plus the target\'s commit', async () => {
    const loaded = load({ captures: CONT_CAPTURES }, CONT_BLOCKS);
    const commit: Commit = { template: [{ op: 'set', var: 'chat.visits', value: 1 }], picks: { who: 'friend' }, captures: [{ op: 'push', var: 'chat.items', value: 'rope' }] };
    const baseline = initialSnapshot(loaded);
    const history: HistoryMessage[] = [{ id: 'a1', role: 'assistant', content: 'Start and' }];
    const asm = await assembleFor(loaded, { snapshot: continueSnapshot(loaded, baseline, { id: 'a1', commit }, '/history/0').snapshot, history, gen: { type: 'continue', target: 'a1' } });
    const r = await commitReply({ loaded, assembly: asm, gen: { type: 'continue' }, reply: { text: ' cut [ITEM:x]', status: 'stopped' }, original: 'Start [ITEM:rope] and', continued: { baseline, commit }, char: 'Mara', user: 'Ilya', hooks: NO_TEXT_HOOKS });
    expect([r.status, r.discarded, r.commit, r.replaces]).toEqual(['discarded', 'stopped', null, undefined]);
    expect(r.state_after.chat).toMatchObject({ visits: 1, items: ['rope'] });
    expect(r.state_after).toEqual(r.state_before);
    // ST12 for a stopped continue (rp-core reading): the continuation alone is stored; the target keeps its text.
    expect(r.stored).toBe(' cut [ITEM:x]');
  });

  // Review fix (§9.6 with ST8/ST10): the commit stage applies commits as a replay would, so an op on a chat variable
  // the preset no longer declares is skipped in `state_after` too, completed or discarded.
  test('a template op on an undeclared variable in the target is skipped in state_after, as in the snapshot', async () => {
    const loaded = load({ captures: CONT_CAPTURES }, CONT_BLOCKS);
    const commit: Commit = { template: [{ op: 'set', var: 'chat.visits', value: 1 }, { op: 'set', var: 'chat.gone', value: 5 }], picks: { who: 'friend' }, captures: [] };
    const baseline = initialSnapshot(loaded);
    const cs = continueSnapshot(loaded, baseline, { id: 'a1', commit }, '/history/0');
    expect('gone' in cs.snapshot.chat).toBe(false);
    expect(cs.diagnostics.map((d) => d.path)).toEqual(['/history/0/commit/template/1']);
    const history: HistoryMessage[] = [{ id: 'a1', role: 'assistant', content: 'Start and' }];
    const asm = await assembleFor(loaded, { snapshot: cs.snapshot, history, gen: { type: 'continue', target: 'a1' } });
    for (const status of ['completed', 'stopped'] as const) {
      const r = await commitReply({ loaded, assembly: asm, gen: { type: 'continue' }, reply: { text: ' more', status }, original: 'Start and', continued: { baseline, commit }, char: 'Mara', user: 'Ilya', hooks: NO_TEXT_HOOKS });
      expect('gone' in r.state_after.chat).toBe(false);
      expect(r.state_after.chat.visits).toBe(1);
    }
  });

  // Review fix (§9.6 "its commit (… a continue … replaces it), then its manual commits"; §9.7): state_after is the
  // state for the history ending at the continued message, so the target's manual commits replay after the new commit.
  test('state_after replays the target\'s manual commits after the new commit; one that no longer applies is state.replay', async () => {
    const loaded = load({ captures: CONT_CAPTURES }, CONT_BLOCKS);
    const commit: Commit = { template: [{ op: 'set', var: 'chat.visits', value: 1 }], picks: { who: 'friend' }, captures: [] };
    const baseline = initialSnapshot(loaded);
    const target = { id: 'a1', commit, manual: [{ ops: [{ op: 'set', var: 'chat.mood', value: 'sleepy' }] }, { ops: [{ op: 'add', var: 'chat.mood', value: 1 }] }] };
    const cs = continueSnapshot(loaded, baseline, target, '/history/0');
    // §8.2 rev3 (W2-20 a): the snapshot includes the manual commits after the template part and picks; the second
    // (add 1 to the text "sleepy") does not apply and is skipped whole with state.replay.
    expect(cs.snapshot.chat).toMatchObject({ visits: 1, mood: 'sleepy' });
    expect(cs.diagnostics.map((d) => [d.code, d.path, d.id])).toEqual([['state.replay', '/history/0/manual/1/ops/0', 'a1']]);
    expect(cs.manual).toHaveLength(2);
    expect(cs.manualAt).toEqual(['/history/0/manual/0', '/history/0/manual/1']);
    expect(continueSnapshot(loaded, baseline, { id: 'a1', manual: { ops: [] } }, '/history/0').manualAt).toEqual(['/history/0/manual']);
    const history: HistoryMessage[] = [{ id: 'a1', role: 'assistant', content: 'Start and' }];
    const asm = await assembleFor(loaded, { snapshot: cs.snapshot, history, gen: { type: 'continue', target: 'a1' } });
    const continued = { baseline, commit, manual: cs.manual, manualAt: cs.manualAt, id: 'a1' };
    const r = await commitReply({ loaded, assembly: asm, gen: { type: 'continue' }, reply: { text: ' more' }, original: 'Start and', continued, char: 'Mara', user: 'Ilya', hooks: NO_TEXT_HOOKS });
    // The continue's own template write sets mood "cont"; the manual commit replays after it.
    expect(r.state_after.chat.mood).toBe('sleepy');
    // §9.6 (rev 4; was reading R3-16): the manual commit that does not apply is reported by each stage that replays it (here the commit stage).
    expect(r.diagnostics.filter((d) => d.code === 'state.replay').map((d) => [d.path, d.id])).toEqual([['/history/0/manual/1/ops/0', 'a1']]);
    // The same as a §9.6 replay of the history with the new commit in place.
    expect(replaySnapshot(loaded, [{ ...target, commit: r.commit }]).snapshot).toEqual(r.state_after);
    // Discarded: the kept commit, then the manual commits.
    const d = await commitReply({ loaded, assembly: asm, gen: { type: 'continue' }, reply: { text: ' cut', status: 'stopped' }, original: 'Start and', continued, char: 'Mara', user: 'Ilya', hooks: NO_TEXT_HOOKS });
    expect(d.state_after).toEqual(replaySnapshot(loaded, [target]).snapshot);
  });

  // W2-20 a (§8.2 rev3): baseline + template part + picks + manual commits, in order, also without a commit; the
  // captures of the continue still run from baseline + template part, without the manual commits (§9.4 Continue).
  test('continueSnapshot applies the manual commits in order, also when the target has no commit', async () => {
    const loaded = load({ captures: CONT_CAPTURES }, CONT_BLOCKS);
    const baseline = initialSnapshot(loaded);
    const noCommit = continueSnapshot(loaded, baseline, { id: 'a1', manual: [{ ops: [{ op: 'set', var: 'chat.hp', value: 3 }] }, { ops: [{ op: 'add', var: 'chat.hp', value: 4 }] }] }, '/history/2');
    expect(noCommit.commit).toBeNull();
    expect(noCommit.snapshot.chat).toMatchObject({ hp: 7, visits: 0 });
    expect(noCommit.diagnostics).toEqual([]);
    const one = continueSnapshot(loaded, baseline, { id: 'a1', manual: { ops: [{ op: 'push', var: 'chat.items', value: 'map' }] } }, '/history/2');
    expect(one.snapshot.chat.items).toEqual(['map']);
    // On swipes the active swipe's manual commits count, after its commit.
    const sw = continueSnapshot(loaded, baseline, { id: 'a1', active: 1, swipes: [{ content: 'a', manual: { ops: [{ op: 'set', var: 'chat.hp', value: 1 }] } }, { content: 'b', commit: { template: [{ op: 'set', var: 'chat.hp', value: 2 }] }, manual: { ops: [{ op: 'add', var: 'chat.hp', value: 5 }] } }] }, '/history/2');
    expect(sw.snapshot.chat.hp).toBe(7);
    // A manual commit that fails is skipped whole (its first op does not stay applied).
    const whole = continueSnapshot(loaded, baseline, { id: 'a1', manual: { ops: [{ op: 'set', var: 'chat.hp', value: 1 }, { op: 'push', var: 'chat.hp', value: 2 }] } }, '/history/2');
    expect(whole.snapshot.chat.hp).toBe(10);
    expect(whole.diagnostics.map((d) => [d.code, d.path, (d.data as { reason: string }).reason])).toEqual([['state.replay', '/history/2/manual/ops/1', 'not_a_list']]);

    // The captures of the continue read baseline + template part (no manual commits): an `add` capture counts from
    // the template part's visits (1), not from the manual commit's (50); state_after then replays the manual commit.
    const commit: Commit = { template: [{ op: 'set', var: 'chat.visits', value: 1 }], picks: {}, captures: [] };
    const target = { id: 'a1', commit, manual: { ops: [{ op: 'set', var: 'chat.visits', value: 50 }] } };
    const cs = continueSnapshot(loaded, baseline, target, '/history/0');
    expect(cs.snapshot.chat.visits).toBe(50);
    const history: HistoryMessage[] = [{ id: 'a1', role: 'assistant', content: 'Start and' }];
    const asm = await assembleFor(loaded, { snapshot: cs.snapshot, history, gen: { type: 'continue', target: 'a1' } });
    const continued = { baseline, commit, manual: cs.manual, manualAt: cs.manualAt, id: 'a1' };
    const seen: unknown[] = [];
    const hooks: StateHooks = { ...NO_TEXT_HOOKS, applyStored: (t, ctx) => (seen.push(ctx.state.chat.visits), t) };
    const r = await commitReply({ loaded, assembly: asm, gen: { type: 'continue' }, reply: { text: ' more [V]' }, original: 'Start and', continued, char: 'Mara', user: 'Ilya', hooks });
    expect(r.commit!.captures).toEqual([{ op: 'add', var: 'chat.visits', value: 10 }]);
    // state_after replays the manual commit (50), and the stored transforms read that state (§10.3 + §9.6, rev 4
    // P3-3: the state for the history that ends at the message includes its manual commits).
    expect(seen).toEqual([50]);
    expect(r.state_after.chat.visits).toBe(50);
  });
});

// ---------------------------------------------------------------------------------------------------- §9.7

describe('§9.7 reprocess and manual commits', () => {
  const loaded = load({ captures: CAPTURES });
  const baseline = initialSnapshot(loaded);
  const old: Commit = { template: [{ op: 'set', var: 'chat.visits', value: 4 }], picks: { who: 'friend' }, captures: [{ op: 'set', var: 'chat.mood', value: 'glad' }] };

  test('reprocess replaces the capture part from the edited text; the template part and picks are kept; nothing is stripped', async () => {
    const r = await reprocess({ loaded, baseline, commit: old, text: 'edited [MOOD:cross] [ITEM:key]', options: {}, match: inProcess });
    expect(r.status).toBe('replaced');
    expect(r.commit).toEqual({
      template: old.template,
      picks: old.picks,
      captures: [
        { op: 'set', var: 'chat.mood', value: 'cross' },
        { op: 'push', var: 'chat.items', value: 'key' },
      ],
    });
    expect(r.before.chat).toMatchObject({ visits: 4, mood: 'glad', items: [] });
    expect(r.after.chat).toMatchObject({ visits: 4, mood: 'cross', items: ['key'] });
    expect(r.after.picks).toEqual({ who: 'friend' });
  });

  test('reprocess sees the baseline plus the message\'s own template writes', async () => {
    const l = load({ captures: [{ id: 'v', pattern: '\\[V\\]', ops: [{ op: 'add', var: 'chat.visits', value: '10' }] }] });
    const r = await reprocess({ loaded: l, baseline: initialSnapshot(l), commit: old, text: '[V]', options: {}, match: inProcess });
    expect(r.after.chat.visits).toBe(14);
  });

  test('a failing capture keeps the old commit and reports capture.error', async () => {
    const l = load({ captures: [{ id: 'bad', pattern: '\\[B:([a-z]{1,9})\\]', ops: [{ op: 'add', var: 'chat.hp', value: '$1' }] }] });
    const r = await reprocess({ loaded: l, baseline: initialSnapshot(l), commit: old, text: '[B:x]', options: {}, match: inProcess });
    expect(r.status).toBe('kept');
    expect(r.commit).toBe(old);
    expect(r.after).toEqual(r.before);
    expect(r.diagnostics.map((d) => [d.code, d.data])).toEqual([['capture.error', { capture: 'bad', match: 0, op: 0, reason: 'not_numeric' }]]);
  });

  // Critic M-6: reprocess runs the same capture runner, so W2-18, W2-17 and N-9.4-2 hold there too (§9.7 "If a
  // capture fails or times out, the old commit stays and `capture.error` is reported").
  test('reprocess: a timeout is capture.error only (no transform.timeout) and keeps the old commit', async () => {
    const timeout: RegexMatcher = async (job) => {
      const r = await inProcess(job);
      r.steps[0] = { index: 0, kind: 'match', status: 'timed_out', ms: 100 };
      return { ...r, timedOut: true };
    };
    const r = await reprocess({ loaded, baseline, commit: old, text: '[MOOD:cross]', options: {}, match: timeout });
    expect(r.status).toBe('kept');
    expect(r.commit).toBe(old);
    expect(r.diagnostics.map((d) => [d.code, d.path, d.data])).toEqual([['capture.error', '/captures/0/pattern', { capture: 'mood', reason: 'timeout' }]]);
  });

  test('reprocess: as "bool" converts the listed words and fails on anything else (not_bool)', async () => {
    const l = load({ captures: [{ id: 'flag', pattern: '\\[FLAG:([^\\]]{0,20})\\]', ops: [{ op: 'set', var: 'chat.flag', value: '$1', as: 'bool' }] }] });
    const yes = await reprocess({ loaded: l, baseline: initialSnapshot(l), commit: old, text: '[FLAG:On]', options: {}, match: inProcess });
    expect(yes.status).toBe('replaced');
    expect(yes.after.chat.flag).toBe(true);
    const maybe = await reprocess({ loaded: l, baseline: initialSnapshot(l), commit: old, text: '[FLAG:maybe]', options: {}, match: inProcess });
    expect(maybe.status).toBe('kept');
    expect(maybe.diagnostics.map((d) => [d.code, d.data])).toEqual([['capture.error', { capture: 'flag', match: 0, op: 0, reason: 'not_bool' }]]);
  });

  test('manual commits: all or nothing, declared variables only, before and after recorded, type mismatches warned', () => {
    const state = replaySnapshot(loaded, [{ id: 'a', commit: old }]).snapshot;
    const r = manualCommit(loaded, state, [
      { op: 'set', var: 'chat.mood', value: 'sleepy' },
      { op: 'set', var: 'chat.hp', value: 'many' },
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.before.chat.mood).toBe('glad');
    expect(r.after.chat).toMatchObject({ mood: 'sleepy', hp: 'many' });
    expect(r.diagnostics.map((d) => d.code)).toEqual(['logic.type']);
    // The commit replays.
    expect(replaySnapshot(loaded, [{ id: 'a', commit: old, manual: r.commit }]).snapshot).toEqual(r.after);
    const undeclared = manualCommit(loaded, state, [{ op: 'set', var: 'chat.nope', value: 1 }]);
    expect(undeclared.ok).toBe(false);
    const failing = manualCommit(loaded, state, [{ op: 'set', var: 'chat.hp', value: 1 }, { op: 'push', var: 'chat.hp', value: 2 }]);
    expect(failing.ok === false && failing.errors[0]!.path).toBe('/ops/1');
  });
});

// ---------------------------------------------------------------------------------------------------- cases

describe('case integration', () => {
  const presetDoc = {
    format: 'mors.preset',
    version: '0.1',
    id: 'test.state.case',
    name: 'State case',
    variables: VARS,
    captures: CAPTURES,
    blocks: [{ id: 'lore_after', source: { from: 'lore', anchor: 'after_character' } }, { id: 'state', content: 'mood={{ chat.mood }} items={{ join(chat.items, ",") }} who={{ pick(["a", "b", "c"], "who") }}' }, ...COUNTER],
  };
  const caseDoc = (extra: Record<string, unknown>): CaseDocument =>
    ({
      format: 'mors.preset.case',
      version: '0.1',
      id: 'state-case',
      preset: { inline: presetDoc },
      card: { name: 'Mara' },
      persona: { name: 'Ilya' },
      model: { prefill: true },
      gen: { type: 'normal' },
      seed: '7',
      ...extra,
    }) as unknown as CaseDocument;
  const commitOf = (mood: string, extra: Partial<Commit> = {}): Commit => ({ template: [], picks: {}, captures: [{ op: 'set', var: 'chat.mood', value: mood }], ...extra });

  test('without `state`, the snapshot is replayed from the history\'s commits (active swipes, manual commits)', async () => {
    const r = await runCase(
      caseDoc({
        history: [
          { id: 'm0', role: 'assistant', content: 'a', commit: commitOf('one', { picks: { who: 'c' } }) },
          { id: 'm1', role: 'user', content: 'b' },
          { id: 'm2', role: 'assistant', active: 0, swipes: [{ content: 'c', commit: commitOf('two', { captures: [{ op: 'set', var: 'chat.mood', value: 'two' }, { op: 'push', var: 'chat.items', value: 'x' }] }) }, { content: 'd', commit: commitOf('other') }], manual: undefined },
          { id: 'm3', role: 'user', content: 'e', manual: { ops: [{ op: 'push', var: 'chat.items', value: 'y' }] } },
        ],
      }),
    );
    expect(r.errors).toEqual([]);
    expect(r.assembly!.extensions['rp-core'].snapshot.chat).toMatchObject({ mood: 'two', items: ['x', 'y'] });
    expect(r.assembly!.messages[0]!.content).toBe('mood=two items=x,y who=c');
  });

  test('IN1: a case `state` is the state before the first history message; the history\'s commits replay on top of it', async () => {
    // tests/FORMAT.md: "`state` is the state before the first history message; the runner replays the history's
    // commits on top of it." A partial `state.chat` is completed from the declared defaults (rp-core reading).
    const r = await runCase(
      caseDoc({
        state: { chat: { mood: 'pinned', items: ['p'], visits: 5 }, picks: { who: 'b' } },
        history: [
          { id: 'm0', role: 'assistant', content: 'a', commit: { template: [], picks: {}, captures: [{ op: 'push', var: 'chat.items', value: 'x' }] } },
          { id: 'm1', role: 'user', content: 'b' },
        ],
      }),
    );
    expect(r.errors).toEqual([]);
    expect(r.assembly!.extensions['rp-core'].snapshot).toEqual({ chat: { mood: 'pinned', items: ['p', 'x'], hp: 10, notes: null, world: {}, flag: false, blob: null, visits: 5 }, picks: { who: 'b' } });
    expect(r.assembly!.messages[0]!.content).toBe('mood=pinned items=p,x who=b');
  });

  test('ST10: in a case, a commit op that no longer applies is a state.replay warning, not a case error; malformed commits still are', async () => {
    const r = await runCase(
      caseDoc({
        history: [
          { id: 'm0', role: 'assistant', content: 'a', commit: { template: [{ op: 'set', var: 'chat.retired', value: 1 }], picks: {}, captures: [{ op: 'set', var: 'chat.mood', value: 'one' }] } },
          { id: 'm1', role: 'user', content: 'b', manual: { ops: [{ op: 'push', var: 'chat.mood', value: 'x' }] } },
        ],
      }),
    );
    expect(r.errors).toEqual([]);
    expect(r.ran).toBe(true);
    expect(r.assembly!.extensions['rp-core'].snapshot.chat.mood).toBe('one');
    // The replay's diagnostics come after the load's and before the assembly's.
    expect(r.diagnostics.filter((d) => d.code === 'state.replay').map((d) => [d.id, d.path, (d.data as { part: string }).part])).toEqual([
      ['m0', '/history/0/commit/template/0', 'template'],
      ['m1', '/history/1/manual/ops/0', 'manual'],
    ]);
    // Per-message states for the prompt effect replay prefixes of the same history: no duplicate reports.
    expect(r.diagnostics.filter((d) => d.code === 'state.replay')).toHaveLength(2);
  });

  test('regenerate: the snapshot is the baseline before the replaced message; a malformed commit is a case error', async () => {
    const history = [
      { id: 'm0', role: 'assistant', content: 'a', commit: commitOf('one') },
      { id: 'm1', role: 'user', content: 'b' },
      { id: 'm2', role: 'assistant', content: 'c', commit: commitOf('two') },
    ];
    const r = await runCase(caseDoc({ history, gen: { type: 'regenerate' } }));
    expect(r.assembly!.extensions['rp-core'].snapshot.chat.mood).toBe('one');
    const bad = await runCase(caseDoc({ history: [{ id: 'm0', role: 'assistant', content: 'a', commit: { template: 'no' } }] }));
    expect(bad.ran).toBe(false);
    expect(bad.errors).toEqual([{ path: '/history/0/commit/template', message: expect.stringContaining('list of ops') }]);
  });

  test('continue in a case (ST8): the target\'s template part and picks are kept; captures re-run over `raw` plus the continuation', async () => {
    const r = await runCase(
      caseDoc({
        history: [
          { id: 'm0', role: 'user', content: 'hi' },
          { id: 'm1', role: 'assistant', content: 'Go and', raw: 'Go [ITEM:rope] and', commit: { template: [{ op: 'set', var: 'chat.visits', value: 1 }], picks: { who: 'a' }, captures: [{ op: 'push', var: 'chat.items', value: 'rope' }] } },
        ],
        gen: { type: 'continue', target: 'm1' },
        reply: { text: ' on [ITEM:lamp]', status: 'completed' },
      }),
    );
    expect(r.errors).toEqual([]);
    // The snapshot holds the target's template write and pick (not its capture part), so `state` reads who=a.
    const ext = r.assembly!.extensions['rp-core'];
    expect(ext.snapshot).toMatchObject({ chat: { visits: 1, items: [] }, picks: { who: 'a' } });
    expect(ext.draws).toEqual([]);
    expect(r.assembly!.messages[0]!.content).toBe('mood=calm items= who=a');
    const c = r.commit!;
    expect(c.replaces).toBe('m1');
    expect(c.commit).toEqual({ template: [{ op: 'set', var: 'chat.visits', value: 1 }], picks: { who: 'a' }, captures: [{ op: 'push', var: 'chat.items', value: 'rope' }, { op: 'push', var: 'chat.items', value: 'lamp' }] });
    expect(c.state_after).toEqual(expect.objectContaining({ chat: expect.objectContaining({ visits: 1, items: ['rope', 'lamp'] }), picks: { who: 'a' } }));
    expect(c.stored).toBe('Go  and on');
    // A malformed target commit is a case error.
    const bad = await runCase(caseDoc({ history: [{ id: 'm1', role: 'assistant', content: 'Go', commit: { template: 'x' } }], gen: { type: 'continue', target: 'm1' } }));
    expect([bad.ran, bad.errors.map((e) => e.path)]).toEqual([false, ['/history/0/commit/template']]);
  });

  test('N-9.4-5: with reply.includes_prefill, the assembled prefill is removed from the reply before captures (R is without it)', async () => {
    // §9.4 "`R` is the text the model returned, without the prefill".
    const withPrefill = { ...presetDoc, blocks: [...presetDoc.blocks, { id: 'prefill', role: 'assistant', content: 'Mara:' }] };
    const doc = (reply: Record<string, unknown>) => caseDoc({ preset: { inline: withPrefill }, history: [{ id: 'm0', role: 'user', content: 'hi' }], reply });
    const r = await runCase(doc({ text: 'Mara: [MOOD:glad] hello', includes_prefill: true }));
    expect(r.errors).toEqual([]);
    expect(r.assembly!.messages.at(-1)).toEqual({ role: 'assistant', content: 'Mara:' });
    expect(r.commit!.raw).toBe(' [MOOD:glad] hello');
    // Ranges are counted in R, not in the text with the prefill.
    expect((r.commit!.captures as Array<{ id: string; ranges: unknown }>).find((c) => c.id === 'mood')!.ranges).toEqual([[1, 12]]);
    // rp-core reading: the stored message is made from R, so it does not carry the prefill either.
    expect(r.commit!.stored).toBe('hello');
    // Without includes_prefill the text is R as given.
    const plain = await runCase(doc({ text: 'Mara: [MOOD:glad] hello', includes_prefill: false }));
    expect(plain.commit!.raw).toBe('Mara: [MOOD:glad] hello');
    // A reply that claims to include the prefill but does not start with it is a case error.
    const bad = await runCase(doc({ text: 'Someone: hello', includes_prefill: true }));
    expect([bad.ran, bad.errors.map((e) => e.path)]).toEqual([false, ['/reply/text']]);
  });

  test('Lantern with the default hooks: messages, commit, state after, stored and display equal the expectations', async () => {
    const r = await runCaseFile(join(ROOT, 'test', 'fixtures', 'mors', 'tests', 'preset', 'cases', 'lantern.case.json'));
    expect(r.errors).toEqual([]);
    expect(r.differences ?? []).toEqual([]);
    expect(r.run!.notRun).toEqual([]);
  });
});
