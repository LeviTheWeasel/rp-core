// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// A made-up MORS Trace 0.2 document for the report tests (D-265; acceptance B3, B4): N answers
// over a made-up harbour book of M entries, generated deterministically from a seed. It holds every
// shape the report reads: always-on entries (one of them large, two in a group, one an empty
// router, one whose chance is 0), keyed entries (a pair with the same keywords, one large entry
// with a common key that also ignores recursion, one whose outlet the preset never places, one
// with a random roll), entries pulled in by recursion with `woken_by`, budget cuts and overflows,
// a switched-off entry, a routed entry, a shadowed book, load notes and an unavailable turn.
// Every document it makes validates against the vendored 0.2 schema (report-views.test.ts).

import type { TraceAnchor, TraceDecision, TraceDelivery, TraceDocument, TraceRef, TraceTurn } from '../../src/explain/types.ts';

export interface GenOptions {
  /** Answers (turns), default 250. */
  answers?: number;
  /** Entries in the book, default 25 (at least 20). */
  entries?: number;
  seed?: number;
  /** false: run.includes_titles false and no titles. */
  titles?: boolean;
  /** Entry text on sent and fired-empty decisions (run.includes_text). */
  withText?: boolean;
  /** Answer positions (0-based) that come out unavailable; default [40] when there are more than 40 answers. */
  unavailable?: number[];
  /** The lore budget, default 10 000. */
  budget?: number;
}

export const BOOK = 'harbor';

/** Made-up names; entries past the list are "Place N". */
const NAMES = [
  'Harbor Town',
  'Night Market Rules',
  'Tide Tables',
  'Customs House',
  'Rain',
  'Storm',
  'Signal Router',
  'Hidden Door',
  'Off-season Fair',
  'Never-drawn Omen',
  'Memory Ledger',
  'Ferry',
  'Ferry Timetable',
  'Lighthouse Keeper',
  'Old Mill',
  'Fish Market',
  'Net Menders',
  'Salt Works',
  'Rope Walk',
  'Dry Dock',
  'Sea Wall',
  'Gull Rock',
  'Old Chapel',
  'Smugglers Cove',
  'Bell Tower',
];

/** The entry ids, so tests can name them. */
export const ID = {
  town: 'town',
  market: 'market',
  tides: 'tides',
  customs: 'customs',
  rain: 'rain',
  storm: 'storm',
  router: 'router',
  door: 'door',
  fair: 'fair',
  omen: 'omen',
  ledger: 'ledger',
  ferry: 'ferry',
  timetable: 'timetable',
  keeper: 'keeper',
  mill: 'mill',
} as const;

const IDS = [
  ID.town,
  ID.market,
  ID.tides,
  ID.customs,
  ID.rain,
  ID.storm,
  ID.router,
  ID.door,
  ID.fair,
  ID.omen,
  ID.ledger,
  ID.ferry,
  ID.timetable,
  ID.keeper,
  ID.mill,
  'fish',
  'nets',
  'salt',
  'rope',
  'dock',
  'wall',
  'gull',
  'chapel',
  'cove',
  'bell',
];

/** A small deterministic PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kind =
  | { k: 'constant'; cost: number }
  | { k: 'group'; cost: number }
  | { k: 'router' }
  | { k: 'outlet'; keys: string[]; p: number; cost: number }
  | { k: 'disabled' }
  | { k: 'never' }
  | { k: 'routed' }
  | { k: 'key'; keys: string[]; p: number; cost: number; roll?: number }
  | { k: 'paired'; keys: string[]; cost: number }
  | { k: 'keeper'; keys: string[]; cost: number }
  | { k: 'recursion'; keys: string[]; p: number; cost: number; by: number };

function kindOf(i: number): Kind {
  switch (i) {
    case 0:
      return { k: 'constant', cost: 900 };
    case 1:
      return { k: 'constant', cost: 1950 };
    case 2:
      return { k: 'constant', cost: 600 };
    case 3:
      return { k: 'constant', cost: 450 };
    case 4:
      return { k: 'group', cost: 300 };
    case 5:
      return { k: 'group', cost: 320 };
    case 6:
      return { k: 'router' };
    case 7:
      return { k: 'outlet', keys: ['hidden', 'door'], p: 0.03, cost: 200 };
    case 8:
      return { k: 'disabled' };
    case 9:
      return { k: 'never' };
    case 10:
      return { k: 'routed' };
    case 11:
      return { k: 'key', keys: ['ferry', 'boat'], p: 0.5, cost: 700 };
    case 12:
      return { k: 'paired', keys: ['ferry', 'boat'], cost: 680 };
    case 13:
      return { k: 'keeper', keys: ['light', 'keeper', 'lamp'], cost: 1100 };
    case 14:
      return { k: 'key', keys: ['mill', 'grain'], p: 0.6, cost: 1100 };
    case 15:
    case 16:
    case 17:
    case 18:
    case 19:
      return { k: 'recursion', keys: [`r${i}`], p: 0.7, cost: 850, by: i % 2 };
    case 24:
      return { k: 'key', keys: ['bell'], p: 0.3, cost: 400, roll: 0.5 };
    default:
      return { k: 'key', keys: [`k${i}`, `x${i}`], p: 0.15, cost: 400 };
  }
}

export function genTrace(o: GenOptions = {}): TraceDocument {
  const answers = o.answers ?? 250;
  const n = Math.max(20, o.entries ?? 25);
  const rand = rng(o.seed ?? 1);
  const titles = o.titles !== false;
  const limit = o.budget ?? 10_000;
  const unavailable = new Set(o.unavailable ?? (answers > 40 ? [40] : []));
  const ids = Array.from({ length: n }, (_, i) => IDS[i] ?? `place${i}`);
  const ref = (i: number): TraceRef => ({ binding: BOOK, entry: ids[i]! });
  const title = (i: number): { title?: string } => (titles ? { title: NAMES[i] ?? `Place ${i}` } : {});
  const text = (i: number, empty = false): { text?: string } =>
    o.withText ? { text: empty ? '' : `Made-up text of ${NAMES[i] ?? `Place ${i}`}.` } : {};
  const MAIN: TraceAnchor = { anchor: 'after_character' };
  const DEEP: TraceAnchor = { anchor: 'at_depth', depth: 4, role: 'system' };

  const turns: TraceTurn[] = [];
  for (let a = 0; a < answers; a++) {
    const index = 2 + 2 * a;
    if (unavailable.has(a)) {
      turns.push({
        index,
        chat_length: index,
        generation: 'continue',
        status: 'unavailable',
        entries: [],
        deliveries: [],
        diagnostics: [{ code: 'replay.continue_skipped', severity: 'warning', message: 'This answer was extended with Continue.' }],
      });
      continue;
    }
    const decisions: (TraceDecision | undefined)[] = new Array(n).fill(undefined);
    const fired: { i: number; d: TraceDecision; anchor: TraceAnchor }[] = [];
    let used = 0;
    let overflowed = false;
    const admit = (i: number, d: TraceDecision, cost: number, anchor: TraceAnchor): void => {
      if (overflowed) {
        decisions[i] = { ...d, result: 'stopped', stopped_at: 'admission', reason: 'budget_overflowed', cost: { units: cost } };
        return;
      }
      if (used + cost > limit) {
        decisions[i] = { ...d, result: 'stopped', stopped_at: 'admission', reason: 'budget_cut', cost: { units: cost, left: limit - used } };
        overflowed = true;
        return;
      }
      used += cost;
      const full: TraceDecision = { ...d, result: 'delivered', cost: { units: cost }, ...text(i) };
      decisions[i] = full;
      fired.push({ i, d: full, anchor });
    };
    const base = (i: number): TraceDecision => ({ ref: ref(i), ...title(i), result: 'stopped' });
    // Trace 0.2 rev 2 §2: "On `no_key_match`, `pass` is 0", also for an entry looked at again in a later pass.
    const noMatch = (i: number): void => {
      decisions[i] = { ...base(i), stopped_at: 'match', reason: 'no_key_match', pass: 0 };
    };
    const pick = (keys: string[]): string[] => (rand() < 0.3 && keys.length > 1 ? keys.slice(0, 2) : [keys[Math.floor(rand() * keys.length)]!]);
    const rainWins = rand() < 0.7;
    const ferryNow = rand() < 0.5;

    // Pass 0: always-on entries, then keyed ones.
    for (let i = 0; i < n; i++) {
      const kind = kindOf(i);
      switch (kind.k) {
        case 'constant':
          admit(i, { ...base(i), via: 'constant', pass: 0 }, kind.cost + Math.floor(rand() * 3), MAIN);
          break;
        case 'group': {
          const wins = (i === 4) === rainWins;
          if (wins) admit(i, { ...base(i), via: 'constant', pass: 0, group: { name: 'weather' } }, kind.cost, MAIN);
          else
            decisions[i] = {
              ...base(i),
              stopped_at: 'selection',
              reason: 'group_lost',
              via: 'constant',
              pass: 0,
              group: { name: 'weather', winner: ref(i === 4 ? 5 : 4) },
            };
          break;
        }
        case 'router':
          decisions[i] = {
            ref: ref(i),
            ...title(i),
            result: 'fired_empty',
            via: 'constant',
            pass: 0,
            placement: { requested: MAIN, status: 'empty' },
            ...text(i, true),
          };
          break;
        case 'outlet':
          if (rand() < kind.p)
            decisions[i] = {
              ...base(i),
              stopped_at: 'placement',
              reason: 'unbound_outlet',
              via: 'key',
              matched_keys: pick(kind.keys),
              pass: 0,
              cost: { units: kind.cost },
              placement: { requested: { anchor: 'named', outlet: 'hidden' }, status: 'unbound' },
            };
          else noMatch(i);
          break;
        case 'disabled':
          decisions[i] = { ...base(i), stopped_at: 'eligibility', reason: 'disabled' };
          break;
        case 'routed':
          decisions[i] = { ...base(i), stopped_at: 'eligibility', reason: 'routed' };
          break;
        case 'never':
          decisions[i] = { ...base(i), stopped_at: 'selection', reason: 'chance', via: 'constant', pass: 0 };
          break;
        case 'key': {
          const hit = i === 11 ? ferryNow : rand() < kind.p;
          if (!hit) {
            noMatch(i);
            break;
          }
          if (kind.roll !== undefined) {
            const value = Math.trunc(rand() * 1e10) / 1e10;
            if (value >= kind.roll) {
              decisions[i] = {
                ...base(i),
                stopped_at: 'selection',
                reason: 'chance',
                via: 'key',
                matched_keys: pick(kind.keys),
                pass: 0,
                roll: { value, needed: kind.roll },
              };
              break;
            }
          }
          admit(i, { ...base(i), via: 'key', matched_keys: pick(kind.keys), pass: 0 }, kind.cost, MAIN);
          break;
        }
        case 'paired':
          if (ferryNow && rand() < 0.95) admit(i, { ...base(i), via: 'key', matched_keys: pick(kind.keys), pass: 0 }, kind.cost, MAIN);
          else noMatch(i);
          break;
        case 'keeper':
          if (rand() < 0.65) admit(i, { ...base(i), via: 'key', matched_keys: ['light', ...(rand() < 0.3 ? ['lamp'] : [])], pass: 0 }, kind.cost, MAIN);
          break;
        case 'recursion':
          break;
        default: {
          const unknown: never = kind;
          throw new Error(String(unknown));
        }
      }
    }

    // Pass 1: recursion, woken by the always-on entries that were sent.
    for (let i = 0; i < n; i++) {
      if (decisions[i] !== undefined) continue;
      const kind = kindOf(i);
      if (kind.k === 'keeper') {
        if (rand() < 0.6) decisions[i] = { ...base(i), stopped_at: 'match', reason: 'exclude_recursion', matched_keys: ['light'], pass: 1 };
        else noMatch(i);
        continue;
      }
      if (kind.k !== 'recursion') continue;
      const waker = decisions[kind.by];
      if (waker?.result !== 'delivered' || rand() >= kind.p) {
        noMatch(i);
        continue;
      }
      admit(i, { ...base(i), via: 'recursion', matched_keys: kind.keys, pass: 1, woken_by: [ref(kind.by)] }, kind.cost + Math.floor(rand() * 200), DEEP);
    }

    // Deliveries: the main place first, then the depth one.
    const deliveries: TraceDelivery[] = [];
    for (const anchor of [MAIN, DEEP]) {
      const here = fired.filter((f) => f.anchor === anchor);
      if (here.length === 0) continue;
      const di = deliveries.length;
      deliveries.push({
        index: di,
        at: anchor,
        message: anchor === MAIN ? 0 : Math.max(1, index - 3),
        entries: here.map((f) => f.d.ref),
        units: here.reduce((s, f) => s + (f.d.cost?.units ?? 0), 0),
      });
      for (const f of here) f.d.placement = { requested: anchor, status: 'bound', delivery: di };
    }
    turns.push({
      index,
      chat_length: index,
      generation: 'normal',
      seed: String(1000 + a),
      passes: 2,
      budget: { limit, used, overflowed },
      message_count: index + 2,
      entries: decisions.map((d, i) => d ?? { ...base(i), stopped_at: 'match', reason: 'no_key_match', pass: 0 }),
      deliveries,
    });
  }

  return {
    format: 'mors.trace',
    version: '0.2',
    producer: { name: 'rp-core', version: '0.0.0', policy: 'native:sillytavern', capabilities: ['reason.delay', 'reason.routed', 'reason.regex_error', 'reason.budget_overflowed', 'via.regex'] },
    run: {
      mode: 'replayed',
      seed: '7',
      books: [
        { binding: BOOK, name: 'Harbor Town', scope: 'card', entries: n, settings: { scan_depth: 2, recursion: true } },
        { binding: 'pier', name: 'Pier Notes', scope: 'persona', entries: 3, shadowed_by: BOOK },
      ],
      cost: { method: 'tokenizer', tokenizer: 'o200k', scale: 1 },
      settings: { window: 40_960, budget: limit, include_names: true, max_recursion: 3 },
      includes_text: o.withText === true,
      includes_titles: titles,
      diagnostics: [
        { code: 'import.book_setting_ignored', severity: 'warning', data: { field: 'scan_depth', value: 50, used: 2, binding: BOOK } },
        { code: 'import.book_setting_ignored', severity: 'warning', data: { field: 'recursive_scanning', value: false, used: true, binding: BOOK } },
        { code: 'import.unknown_macro', severity: 'warning', data: { macro: 'weather' } },
        { code: 'import.unknown_macro', severity: 'warning', data: { macro: 'tide' } },
        { code: 'import.field_kept', severity: 'info', data: { field: 'colour' } },
        { code: 'accounting.book_shadowed', severity: 'info', data: { binding: 'pier', shadowed_by: BOOK } },
      ],
    },
    turns,
  };
}

// ---- small hand-made traces ---------------------------------------------------------------------------

/** A decision for `handTrace`: sent (via, keys, size) or stopped (reason with its fields). */
export const sent = (entry: string, via: TraceDecision['via'] = 'key', keys: string[] = [entry], units = 100, extra: Partial<TraceDecision> = {}): TraceDecision => ({
  ref: { binding: BOOK, entry },
  title: entry.charAt(0).toUpperCase() + entry.slice(1),
  result: 'delivered',
  via,
  ...(via === 'constant' ? {} : { matched_keys: keys }),
  pass: via === 'recursion' ? 1 : 0,
  cost: { units },
  ...extra,
});

export const notMentioned = (entry: string): TraceDecision => ({
  ref: { binding: BOOK, entry },
  title: entry.charAt(0).toUpperCase() + entry.slice(1),
  result: 'stopped',
  stopped_at: 'match',
  reason: 'no_key_match',
  pass: 0,
});

export const stopped = (entry: string, fields: Partial<TraceDecision> & Pick<TraceDecision, 'stopped_at' | 'reason'>): TraceDecision => ({
  ref: { binding: BOOK, entry },
  title: entry.charAt(0).toUpperCase() + entry.slice(1),
  result: 'stopped',
  ...(fields.stopped_at === 'eligibility' ? {} : { pass: 0 }),
  ...(fields.stopped_at === 'eligibility' || fields.stopped_at === 'match' ? {} : { via: 'key' as const }),
  ...fields,
});

/**
 * A trace over one book from decisions per turn (turn i has index 2 + 2i): each delivered decision
 * gets a placement after the character and one shared delivery; the budget is `limit` with `used`
 * the sizes sent (or `fill × limit` when given), overflowed when anything stopped at admission.
 */
export function handTrace(turns: TraceDecision[][], o: { limit?: number | null; fill?: number[]; entries?: number } = {}): TraceDocument {
  const limit = o.limit === undefined ? 10_000 : o.limit;
  const AT: TraceAnchor = { anchor: 'after_character' };
  return {
    format: 'mors.trace',
    version: '0.2',
    producer: { name: 'rp-core', policy: 'native:sillytavern' },
    run: {
      mode: 'replayed',
      seed: '0',
      books: [{ binding: BOOK, name: 'Harbor Town', scope: 'card', ...(o.entries !== undefined ? { entries: o.entries } : {}), settings: { scan_depth: 2, recursion: true } }],
      cost: { method: 'tokenizer', tokenizer: 'o200k', scale: 1 },
      settings: { window: 40_960, budget: limit },
    },
    turns: turns.map((ds, i) => {
      const entries = ds.map((d) => (d.result === 'delivered' ? { ...d, placement: { requested: AT, status: 'bound' as const, delivery: 0 } } : d));
      const out = entries.filter((d) => d.result === 'delivered');
      const used = out.reduce((s, d) => s + (d.cost?.units ?? 0), 0);
      const fill = o.fill?.[i];
      return {
        index: 2 + 2 * i,
        chat_length: 2 + 2 * i,
        generation: 'normal' as const,
        seed: String(i),
        budget: {
          limit,
          used: fill !== undefined && typeof limit === 'number' ? Math.round(fill * limit) : used,
          overflowed: entries.some((d) => d.stopped_at === 'admission'),
        },
        entries,
        deliveries: out.length > 0 ? [{ index: 0, at: AT, message: 0, entries: out.map((d) => d.ref), units: used }] : [],
      };
    }),
  };
}
