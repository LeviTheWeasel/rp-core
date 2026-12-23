// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The creator's words for a MORS Trace 0.2 document (D-265 item 6, spec §5). This is the only
// place the human views keep their words, so they can be translated later: every via, reason,
// result, placement status and anchor has a short phrase (tables, legends, the ENTRIES column)
// and a full sentence (the turn view, CHANGES, entry runs), and every fixed phrase of the report
// lives in `say`. test/explain/words.test.ts reads the vendored schema's enums and fails when a
// value has no words here.
//
// Pure: it imports trace types only. «…» quote book data (keys, group and outlet names); the
// `hideKeys` flag of the context (--no-titles) replaces that data with neutral words, because
// keys and names are as spoilery as titles.

import type {
  TraceAnchor,
  TraceAnchorName,
  TraceDecision,
  TraceGeneration,
  TracePlacementStatus,
  TraceReason,
  TraceRef,
  TraceResult,
  TraceTurn,
  TraceVia,
} from './types.ts';

// ---- numbers --------------------------------------------------------------------------------------

/** A whole number with its thousands grouped by a plain space: 12 345. Fractions are rounded. */
export function count(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  const whole = Math.round(n);
  const digits = String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return whole < 0 ? `-${digits}` : digits;
}

/** A share as a whole percentage: "98 %"; "< 1 %" for a small non-zero share; 100 % only when it is full. */
export function percent(share: number): string {
  if (!Number.isFinite(share) || share <= 0) return '0 %';
  if (share < 0.005) return '< 1 %';
  const p = Math.round(share * 100);
  return `${share < 1 && p >= 100 ? 99 : p} %`;
}

/** A window size: "64k" when it is a whole number of k (1 024), else grouped. */
export function windowSize(n: number): string {
  return n >= 1024 && n % 1024 === 0 ? `${n / 1024}k` : count(n);
}

/**
 * A roll and the chance it needed, as percentages: "72 %" and "30 %"; with as many decimals as it
 * takes to tell them apart ("30.2 %" against "30 %" would read as equal, so "30.2 %" and "30.0 %").
 */
export function rollPercents(value: number, needed: number): [string, string] {
  const p = (x: number, d: number): string => `${(x * 100).toFixed(d)} %`;
  let d = 0;
  while (d < 6 && p(value, d) === p(needed, d)) d++;
  return [p(value, d), p(needed, d)];
}

export const plural = (n: number, one: string, many: string): string => `${count(n)} ${n === 1 ? one : many}`;

/**
 * Text from a book or a file made safe for one terminal line: no control or bidi characters (so no
 * escape sequence reaches the terminal), no line breaks.
 */
export function flat(s: string): string {
  return s
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** Book data (a key, a group or outlet name) quoted, flattened to one safe line. */
export const quote = (s: string): string => `«${flat(s)}»`;

/** "A", "A and B", "A, B and C". */
export function andList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)!}`;
}

/** Keys as data: «a», «b», «c» (+2 more). */
export function keyList(keys: readonly string[], max = 3): string {
  const shown = keys.slice(0, max).map(quote).join(', ');
  return keys.length > max ? `${shown} (+${keys.length - max} more)` : shown;
}

/** A turn label: t42. */
export const turnLabel = (index: number): string => `t${index}`;

/** A run of turns: "t2", "t2–t330". */
export const turnRange = (first: number, last: number): string =>
  first === last ? turnLabel(first) : `${turnLabel(first)}–${turnLabel(last)}`;

// ---- the context a sentence is said in --------------------------------------------------------------

export interface WordsContext {
  /** An entry's name as the view prints it (title, else «book» #id). */
  name(ref: TraceRef): string;
  /** --no-titles: say no keys, group names or outlet names. */
  hideKeys: boolean;
  /** The decision's turn: chat length for delays, generation, deliveries. */
  turn?: TraceTurn;
  /** The scan depth of a book, when the trace says it (books[].settings). */
  scanDepth?(binding: string): number | undefined;
  /** The size unit's word: "tokens". */
  unit?: string;
}

export interface Words<T> {
  /** A few words: tables, legends, the ENTRIES column. */
  short: string;
  /** One plain sentence, with the decision's numbers and data. */
  sentence(x: T, ctx: WordsContext): string;
}

const keysOf = (d: TraceDecision): string[] => d.matched_keys ?? [];
const messagesLeft = (n: number): string => plural(n, 'more message', 'more messages');

// ---- vias -------------------------------------------------------------------------------------------

function wokenNames(d: TraceDecision, ctx: WordsContext): string | undefined {
  const by = d.woken_by ?? [];
  if (by.length === 0) return undefined;
  const names = by.slice(0, 2).map((r) => ctx.name(r));
  return by.length > 2 ? `${names.join(', ')} (+${by.length - 2} more)` : andList(names);
}

export const VIA_WORDS: Record<TraceVia, Words<TraceDecision>> = {
  constant: { short: 'always on', sentence: () => 'always on' },
  key: {
    short: 'mentioned',
    sentence: (d, ctx) =>
      ctx.hideKeys || keysOf(d).length === 0 ? 'the chat mentioned one of its keys' : `the chat mentioned ${keyList(keysOf(d))}`,
  },
  secondary: {
    short: 'mentioned, with its extra condition',
    sentence: (d, ctx) =>
      ctx.hideKeys || keysOf(d).length === 0
        ? 'the chat mentioned it, and its extra condition held'
        : `the chat mentioned ${keyList(keysOf(d))}, and its extra condition held`,
  },
  regex: {
    short: 'pattern matched',
    sentence: (d, ctx) =>
      ctx.hideKeys || keysOf(d).length === 0
        ? 'the chat matched one of its patterns'
        : `the chat matched the pattern ${keyList(keysOf(d))}`,
  },
  tag: {
    short: 'pulled in',
    sentence: (d, ctx) => {
      const by = wokenNames(d, ctx);
      return by ? `pulled in by ${by}` : 'pulled in by another entry';
    },
  },
  recursion: {
    short: 'pulled in',
    sentence: (d, ctx) => {
      const by = wokenNames(d, ctx);
      const keys = ctx.hideKeys ? [] : keysOf(d);
      const who = (d.woken_by ?? []).length > 1 ? 'other entries' : 'another entry';
      if (by) return keys.length > 0 ? `pulled in by ${who}: ${keyList(keys)} in ${by}` : `pulled in by ${by}`;
      return keys.length > 0 ? `pulled in by other entries that mention ${keyList(keys)}` : 'pulled in by other entries';
    },
  },
  sticky: {
    short: 'still active',
    sentence: (d) => {
      const left = d.timers?.sticky_left;
      return left !== undefined ? `still active from an earlier reply (${messagesLeft(left)})` : 'still active from an earlier reply';
    },
  },
  semantic: { short: 'found similar', sentence: () => 'found similar to the chat' },
  manual: { short: 'asked for', sentence: () => 'you asked for it' },
};

// ---- stop reasons -----------------------------------------------------------------------------------

export interface ReasonWords extends Words<TraceDecision> {
  /** The timeline glyph (one column wide; text presentation, never emoji). */
  glyph: string;
}

const GENERATION_WORDS: Record<TraceGeneration, string> = {
  normal: 'a normal reply',
  continue: 'a Continue',
  swipe: 'a swipe',
  regenerate: 'a regeneration',
  impersonate: 'an impersonation',
  quiet: 'a quiet request',
  preview: 'a preview',
};

/** "a swipe", "a Continue": what kind of reply a turn generated. */
export const generationWords = (g: TraceGeneration): string => GENERATION_WORDS[g] ?? g;

export const REASON_WORDS: Record<TraceReason, ReasonWords> = {
  disabled: { short: 'switched off', glyph: 'o', sentence: () => 'switched off' },
  // Trace 0.2 revision 2 (T1), wording of Trace §5. A decision names no check, so only a failed regex_pattern check
  // (its `regex_errors`) can say what the mistake is.
  invalid: {
    short: 'has a mistake',
    glyph: 'x',
    sentence: (d, ctx) =>
      ctx.hideKeys || (d.regex_errors ?? []).length === 0
        ? 'has a mistake, so it never runs'
        : `has a mistake, so it never runs: a broken pattern ${keyList(d.regex_errors ?? [])}`,
  },
  delay: {
    short: 'waiting',
    glyph: 'd',
    sentence: (d, ctx) => {
      const left = d.timers?.delay_left;
      if (left === undefined) return 'waits for the chat to grow';
      return ctx.turn ? `waits until message ${count(ctx.turn.chat_length + left)}` : `waits for ${messagesLeft(left)}`;
    },
  },
  cooldown: {
    short: 'resting',
    glyph: 'c',
    sentence: (d) => {
      const left = d.timers?.cooldown_left;
      return left !== undefined ? `resting for ${messagesLeft(left)}` : 'resting after it was used';
    },
  },
  window: { short: 'outside its range', glyph: 'w', sentence: () => 'outside its message range' },
  generation_type: {
    short: 'not for this kind of reply',
    glyph: 't',
    sentence: (_d, ctx) => (ctx.turn ? `not used on ${generationWords(ctx.turn.generation)}` : 'not used on this kind of reply'),
  },
  character_filter: { short: 'not for this character', glyph: 'f', sentence: () => 'not for this character' },
  greeting: { short: 'not on the greeting', glyph: 'h', sentence: () => 'not used on the greeting' },
  manual_not_requested: {
    short: 'only on request',
    glyph: 'm',
    sentence: () => 'only when asked for, and not asked this time',
  },
  unsupported_condition: {
    short: 'condition not checked',
    glyph: 'u',
    sentence: () => 'has a condition these rules cannot check',
  },
  routed: { short: 'sent another way', glyph: 'a', sentence: () => 'sent another way (memory)' },
  no_key_match: {
    short: 'not mentioned',
    glyph: '·',
    sentence: (d, ctx) => {
      const depth = ctx.scanDepth?.(d.ref.binding);
      if (depth === undefined) return 'not mentioned recently';
      if (depth === 0) return 'not mentioned (it reads no messages)';
      return depth === 1 ? 'not mentioned in the last message' : `not mentioned in the last ${count(depth)} messages`;
    },
  },
  secondary_logic: {
    short: 'extra condition failed',
    glyph: 's',
    sentence: (d, ctx) =>
      ctx.hideKeys || keysOf(d).length === 0
        ? 'mentioned, but its extra condition failed'
        : `mentioned (${keyList(keysOf(d))}), but its extra condition failed`,
  },
  regex_error: {
    short: 'broken pattern',
    glyph: '!',
    sentence: (d, ctx) =>
      ctx.hideKeys || (d.regex_errors ?? []).length === 0
        ? 'a pattern key is broken'
        : `a pattern key is broken: ${keyList(d.regex_errors ?? [])}`,
  },
  exclude_recursion: {
    short: 'only other entries mention it',
    glyph: 'e',
    sentence: () => 'only other entries mention it, and it ignores them',
  },
  recursion_limit: {
    short: 'chain too long',
    glyph: 'l',
    sentence: () => 'the chain of entries pulling each other in was too long',
  },
  chance: {
    short: 'random roll',
    glyph: 'r',
    sentence: (d) => {
      if (d.roll === undefined) return 'no roll: its chance is 0';
      const [rolled, needed] = rollPercents(d.roll.value, d.roll.needed);
      return `random roll said no this time (rolled ${rolled}, needed under ${needed})`;
    },
  },
  group_lost: {
    short: 'lost its group',
    glyph: 'g',
    sentence: (d, ctx) => {
      const g = d.group;
      const which = g && !ctx.hideKeys ? `its group ${quote(g.name)}` : 'its group';
      return g?.winner ? `${which} picked ${ctx.name(g.winner)} instead` : `${which} picked another entry`;
    },
  },
  budget_cut: {
    short: "didn't fit",
    glyph: 'b',
    sentence: (d) => {
      const c = d.cost;
      if (c === undefined) return "didn't fit the lore budget";
      if (c.left === undefined) return `didn't fit: needs ${count(c.units)}`;
      // Trace 0.2 rev 2 §2: `left` can be negative (budget-exempt text is charged without a check).
      if (c.left < 0) return `didn't fit: needs ${count(c.units)}, the budget was already ${count(-c.left)} over`;
      // `left` is limit − used (Trace 0.2 §2; was R4-18), while the engine admits an entry only when the total stays below the limit,
      // so an entry that needs exactly what is left is cut: say why, or "needs 14, 14 left" reads as a contradiction.
      if (c.units <= c.left) return `didn't fit: needs ${count(c.units)}, ${count(c.left)} left, and the lore budget must stay below its limit`;
      return `didn't fit: needs ${count(c.units)}, ${count(c.left)} left`;
    },
  },
  budget_overflowed: {
    short: 'budget already full',
    glyph: 'b',
    sentence: () => 'not tried: the lore budget was already full',
  },
  unbound_outlet: {
    short: 'no place in the preset',
    glyph: 'p',
    sentence: (d, ctx) => {
      const outlet = d.placement?.requested.outlet;
      if (outlet === undefined) return 'fired, but its outlet has no name';
      return ctx.hideKeys ? 'fired, but your preset never places its outlet' : `fired, but your preset never places ${quote(outlet)}`;
    },
  },
  unbound_slot: {
    short: 'no place in the preset',
    glyph: 'p',
    sentence: (d, ctx) => {
      const at = d.placement?.requested;
      return at ? `fired, but your preset has no place for it (${anchorShort(at, ctx)})` : 'fired, but your preset has no place for it';
    },
  },
  disallowed_role: {
    short: 'role not allowed',
    glyph: 'p',
    sentence: (d) => {
      const role = d.placement?.requested.role;
      return role ? `fired, but that place does not take its role (${role})` : 'fired, but that place does not take its role';
    },
  },
  dropped: {
    short: 'lost while building',
    glyph: 'p',
    sentence: () => 'fired, but its text was lost while the request was built',
  },
};

// ---- results and placement --------------------------------------------------------------------------

export const RESULT_WORDS: Record<TraceResult, Words<TraceDecision>> = {
  delivered: { short: 'sent', sentence: () => 'sent to the model' },
  fired_empty: { short: 'fired, empty', sentence: () => 'fired, but it is empty (it only pulls other entries in)' },
  stopped: { short: 'not sent', sentence: () => 'not sent' },
};

export const PLACEMENT_STATUS_WORDS: Record<TracePlacementStatus, Words<TraceDecision>> = {
  bound: { short: 'placed', sentence: () => 'placed where it asked' },
  unbound: { short: 'no place', sentence: () => 'its place is not in the preset' },
  remapped: { short: 'moved', sentence: () => 'placed, but not quite where it asked' },
  disallowed: { short: 'role not allowed', sentence: () => 'its place does not take its role' },
  dropped: { short: 'lost', sentence: () => 'its text was lost while the request was built' },
  empty: { short: 'empty', sentence: () => 'nothing to place: its text is empty' },
};

// ---- anchors ----------------------------------------------------------------------------------------

/** Producer labels of `other` places that have words (rp-core: the recap slot). */
const LABEL_WORDS: Record<string, string> = { recap: 'the recap' };

const depthWords = (depth: number | undefined): string =>
  depth === undefined || depth === 0 ? 'at the end of the chat' : `inside the chat, ${plural(depth, 'message', 'messages')} from the end`;

const roleSuffix = (a: TraceAnchor): string => (a.role && a.role !== 'system' ? ` (as ${a.role})` : '');

export const ANCHOR_WORDS: Record<TraceAnchorName, Words<TraceAnchor>> = {
  before_character: { short: 'before the character', sentence: () => 'just before the character description' },
  after_character: { short: 'after the character', sentence: () => 'just after the character description' },
  before_examples: { short: 'before the examples', sentence: () => 'just before the example dialogue' },
  after_examples: { short: 'after the examples', sentence: () => 'just after the example dialogue' },
  before_scenario: { short: 'before the scenario', sentence: () => 'just before the scenario' },
  after_scenario: { short: 'after the scenario', sentence: () => 'just after the scenario' },
  author_note_top: { short: "top of the author's note", sentence: () => "at the top of the author's note" },
  author_note_bottom: { short: "bottom of the author's note", sentence: () => "at the bottom of the author's note" },
  at_depth: {
    short: 'in the chat',
    sentence: (a) => `${depthWords(a.depth)}${roleSuffix(a)}`,
  },
  named: {
    short: 'a named place',
    sentence: (a, ctx) => (a.outlet !== undefined && !ctx.hideKeys ? `in the preset's place ${quote(a.outlet)}` : 'in a named place of the preset'),
  },
  personality_append: { short: 'after the personality', sentence: () => 'added to the personality' },
  scenario_append: { short: 'after the scenario text', sentence: () => 'added to the scenario text' },
  prompt_top: { short: 'top of the prompt', sentence: () => 'at the top of the prompt' },
  prompt_bottom: { short: 'bottom of the prompt', sentence: () => 'at the bottom of the prompt' },
  before_chat: { short: 'just before the chat', sentence: () => 'just before the chat messages' },
  other: {
    short: 'another place',
    sentence: (a) => (a.label !== undefined ? `in ${LABEL_WORDS[a.label] ?? quote(a.label)}` : 'in another place'),
  },
};

/** A place in a few words, with its depth or name: "in the chat, depth 4", "place «scene»", "the recap". */
export function anchorShort(a: TraceAnchor, ctx: WordsContext): string {
  switch (a.anchor) {
    case 'at_depth':
      return `in the chat, depth ${a.depth ?? 0}${roleSuffix(a)}`;
    case 'named':
      return a.outlet !== undefined && !ctx.hideKeys ? `place ${quote(a.outlet)}` : ANCHOR_WORDS.named.short;
    case 'other':
      return a.label !== undefined ? (LABEL_WORDS[a.label] ?? quote(a.label)) : ANCHOR_WORDS.other.short;
    default:
      return ANCHOR_WORDS[a.anchor]?.short ?? a.anchor;
  }
}

// ---- one decision -----------------------------------------------------------------------------------

/** How a sent entry fired, in a sentence; tolerant of values another producer may add. */
export function viaSentence(d: TraceDecision, ctx: WordsContext): string {
  const w = d.via !== undefined ? VIA_WORDS[d.via] : undefined;
  return w ? w.sentence(d, ctx) : d.via !== undefined ? `fired (${d.via})` : 'fired';
}

export function viaShort(d: TraceDecision): string {
  return d.via !== undefined ? (VIA_WORDS[d.via]?.short ?? d.via) : 'fired';
}

/** Why an entry was not sent, in a sentence (fired-empty entries included). */
export function stopSentence(d: TraceDecision, ctx: WordsContext): string {
  if (d.result === 'fired_empty') return RESULT_WORDS.fired_empty.sentence(d, ctx);
  if (d.result === 'delivered') return RESULT_WORDS.delivered.sentence(d, ctx);
  const w = d.reason !== undefined ? REASON_WORDS[d.reason] : undefined;
  if (w) return w.sentence(d, ctx);
  return say.unknownStop(d.stopped_at, d.reason);
}

/** The short phrase of a decision's outcome: "sent", "fired, empty", or its stop reason's short phrase. */
export function outcomeShort(d: TraceDecision): string {
  if (d.result === 'delivered') return RESULT_WORDS.delivered.short;
  if (d.result === 'fired_empty') return RESULT_WORDS.fired_empty.short;
  return d.reason !== undefined ? (REASON_WORDS[d.reason]?.short ?? d.reason) : RESULT_WORDS.stopped.short;
}

// ---- timeline glyphs --------------------------------------------------------------------------------

export const GLYPH_SENT = '✓';
export const GLYPH_EMPTY = '○';
export const GLYPH_UNAVAILABLE = '-';
export const GLYPH_ABSENT = ' ';
export const GLYPH_OTHER = '?';
/** Bucket shares, most to none, and the budget mark that overrides them. */
export const SHARE_GLYPHS = ['█', '▆', '▃', '▁', '·'] as const;
export const GLYPH_BUDGET = 'b';

/** One reply's glyph for a decision. */
export function outcomeGlyph(d: TraceDecision | undefined): string {
  if (d === undefined) return GLYPH_ABSENT;
  if (d.result === 'delivered') return GLYPH_SENT;
  if (d.result === 'fired_empty') return GLYPH_EMPTY;
  return d.reason !== undefined ? (REASON_WORDS[d.reason]?.glyph ?? GLYPH_OTHER) : GLYPH_OTHER;
}

/** What each glyph means in the legend (several reasons may share one glyph). */
export const GLYPH_LEGEND: Record<string, string> = {
  [GLYPH_SENT]: 'sent',
  [GLYPH_EMPTY]: 'fired, empty',
  [GLYPH_UNAVAILABLE]: 'could not be rebuilt',
  [GLYPH_OTHER]: 'other',
  '·': 'not mentioned',
  o: 'switched off',
  x: 'has a mistake',
  d: 'waiting',
  c: 'resting',
  w: 'outside its range',
  t: 'not for this kind of reply',
  f: 'not for this character',
  h: 'not on the greeting',
  m: 'only on request',
  u: 'condition not checked',
  a: 'sent another way',
  s: 'extra condition failed',
  '!': 'broken pattern',
  e: 'only other entries mention it',
  l: 'chain too long',
  r: 'random roll',
  g: 'lost its group',
  b: "didn't fit (budget)",
  p: 'fired, but not placed',
};

/** The bucket legend: share glyphs. */
export const SHARE_LEGEND: Record<string, string> = {
  '█': 'sent on every reply',
  '▆': 'on most',
  '▃': 'on some',
  '▁': 'on a few',
  '·': 'on none',
  [GLYPH_BUDGET]: 'something did not fit (budget)',
  [GLYPH_UNAVAILABLE]: 'could not be rebuilt',
  [GLYPH_ABSENT]: 'not in the books read',
};

// ---- run facts --------------------------------------------------------------------------------------

const ENGINE_NAMES: Record<string, string> = {
  sillytavern: 'SillyTavern',
  rolecall: 'RoleCall',
  'rp-core': 'rp-core',
  unknown: 'an unknown app',
};

/** An engine's display name. */
export const engineName = (engine: string): string => ENGINE_NAMES[engine] ?? engine;

/**
 * Engines whose rules the report names after the engine they follow. SillyBunny is the SillyTavern fork whose world
 * info rp-core follows; rp-core's own policy is `native:sillybunny@3021edcae` (the MORS editors' name for that build,
 * MORS ca59428), and the report keeps calling those rules SillyTavern's, as it did before the rename.
 */
const RULES_OF: Record<string, string> = { sillybunny: 'sillytavern' };

/** The engine a native policy names (`native:<engine>@…`), as the report names its rules. */
function rulesEngine(policy: string): string | undefined {
  const m = /^native:([^@]+)/.exec(policy);
  return m ? (RULES_OF[m[1]!] ?? m[1]!) : undefined;
}

/** Whose rules a policy follows: "SillyTavern's rules", "the portable MORS rules". */
export function rulesOwner(policy: string): string {
  if (policy === 'portable') return 'the portable MORS rules';
  const e = rulesEngine(policy);
  return e !== undefined ? `${engineName(e)}'s rules` : policy;
}

/** The rules line's subject from producer.policy: "like SillyTavern", "the portable MORS rules". */
export function rulesWords(policy: string): string {
  if (policy === 'portable') return 'the portable MORS rules';
  const e = rulesEngine(policy);
  return e !== undefined ? `like ${engineName(e)}` : policy;
}

const UNIT_WORDS: Record<string, string> = { tokenizer: 'tokens', chars: 'characters', fixed: 'units' };
export const unitWord = (method: string): string => UNIT_WORDS[method] ?? 'units';

/** A book setting the rules ignored, with its value: scan depth (100), "no recursion". */
export function settingWords(field: string, value: unknown): string {
  switch (field) {
    case 'scan_depth':
      return typeof value === 'number' ? `scan depth (${count(value)})` : 'scan depth';
    case 'recursive_scanning':
      return value === false ? '"no recursion"' : 'recursion setting';
    case 'token_budget':
      return typeof value === 'number' ? `token budget (${count(value)})` : 'token budget';
    default:
      return value === undefined || typeof value === 'object' ? field.replace(/_/g, ' ') : `${field.replace(/_/g, ' ')} (${String(value)})`;
  }
}

/** Why a turn could not be rebuilt, by diagnostic code. */
const UNAVAILABLE_WORDS: Record<string, string> = {
  'replay.continue_skipped': 'extended with Continue, which a replay cannot rebuild',
  'turn.not_recorded': 'imported without a stored record',
  'turn.context_exceeded': 'the request did not fit the context window',
  'turn.unbuildable': 'the request could not be built',
};

/** Kinds of load notes, for the header's count line. */
const NOTE_KINDS: Record<string, string> = {
  'import.unknown_macro': 'unknown macros',
  'import.field_kept': 'kept fields',
  'import.preset_rules': 'preset rules',
  'import.book_setting_ignored': 'ignored book settings',
  'accounting.book_missing': 'missing books',
  'accounting.book_shadowed': 'books read in place of others',
  'source.imported': 'an imported chat',
  'trace.inputs_changed': 'changed inputs',
};

export const noteKind = (code: string): string => NOTE_KINDS[code] ?? (code.startsWith('import.') ? 'other file notes' : 'other notes');

// ---- the report's fixed phrases ---------------------------------------------------------------------

const modeWords: Record<string, string> = {
  replayed: 'replayed',
  recorded: 'rebuilt from the session',
  preview: 'previewed',
};

export const say = {
  // names
  unnamed: (book: string, id: string): string => `«${book}» #${id}`,
  /** An untitled entry when only one book is read. */
  bareId: (id: string): string => `#${id}`,
  twin: (name: string, id: string): string => `${name} #${id}`,
  /** What --ids appends to a name. */
  idTag: (id: string): string => ` (${id})`,

  // header
  entriesCount: (n: number): string => plural(n, 'entry', 'entries'),
  repliesHead: (n: number, mode: string, range: string): string =>
    `${plural(n, 'reply', 'replies')} ${modeWords[mode] ?? mode}${range ? ` (${range})` : ''}`,
  unavailableHead: (n: number, turns: string): string => `${count(n)} could not be rebuilt (${turns})`,
  filtered: (n: number): string => `this trace covers ${plural(n, 'entry', 'entries')} only`,
  noBooks: 'no books',
  rules: (rules: string, unit: string, tokenizer: string | undefined, scale: number | undefined, example: number | undefined): string =>
    `Rules: ${rules}. Sizes in ${unit}${tokenizer ? ` (${tokenizer})` : ''}${scale !== undefined && scale !== 1 ? ` × ${scale.toFixed(2)}` : ''}.` +
    (example !== undefined ? ` ${turnLabel(example)} = the reply at message ${count(example)}.` : ''),
  ignoredSettings: (owner: string | undefined, settings: readonly string[], used: string | undefined): string =>
    `${owner === undefined ? "Your book's" : `${owner}'s`} ${andList(settings)} ${settings.length === 1 ? 'is' : 'are'} ignored${used ? `: these rules use ${used}` : ' under these rules'}.`,
  /** What the rules use instead of a book's own scan settings: "depth 2, recursion on". */
  usedSettings: (depth: number | undefined, recursion: boolean | undefined): string | undefined => {
    const parts = [
      ...(depth !== undefined ? [`depth ${count(depth)}`] : []),
      ...(recursion !== undefined ? [`recursion ${recursion ? 'on' : 'off'}`] : []),
    ];
    return parts.length > 0 ? parts.join(', ') : undefined;
  },
  sourceDiffers: (engine: string, rules: string): string =>
    `Your chat comes from ${engine}; this shows what ${rules} would send.`,
  sourceUnknown: (rules: string): string => `App unknown (--source-engine sets it): this shows what ${rules} would send.`,
  otherNotes: (n: number, kinds: readonly string[]): string =>
    `Also ${plural(n, 'note', 'notes')} about the files read, listed by --json: ${kinds.join(', ')}.`,

  nothingToSuggest: 'Nothing stands out.',

  // sections
  room: 'ROOM',
  suggestions: 'SUGGESTIONS',
  suggestionsNote: '(heuristics, not decisions)',
  entries: 'ENTRIES',
  sentColumn: 'sent',
  reasonColumn: 'most common reason when not',
  /** The reason column's label where the long one does not fit. */
  reasonColumnShort: 'why not',
  changes: 'CHANGES',
  changesNote: '(replies where something changed; unchanged replies are not listed)',
  timeline: 'TIMELINE',

  // ROOM
  noBudget: 'No lore budget: everything that fires is sent.',
  budget: (limit: string, unit: string, ofWindow: string | undefined, fill: string | undefined): string =>
    `Lore budget ${limit} ${unit}${ofWindow ? ` (${ofWindow})` : ''}${fill ? `, usually ${fill} full` : ''}.`,
  ofWindow: (share: string, window: string): string => `${share} of a ${window} window`,
  ofWindowAfter: (share: string, window: string, reserve: string): string =>
    `${share} of ${window} minus ${reserve} for the reply`,
  fullAndCutting: (k: number, n: number, last: readonly string[]): string =>
    `Full and cutting on ${count(k)} of ${plural(n, 'reply', 'replies')} (last: ${last.join(', ')}).`,
  neverFull: 'Never full: nothing was cut for room.',
  alwaysOn: (n: number, units: string, unit: string, share: string | undefined, every: boolean): string =>
    `Always on: ${plural(n, 'entry', 'entries')}, ${units} ${unit}${share ? ` (${share} of the budget)` : ''}${every ? ' on every reply' : ''}`,
  alwaysOnMissed: (k: number, replies: number): string =>
    `; ${count(k)} of them ${k === 1 ? 'was' : 'were'} not sent on ${plural(replies, 'reply', 'replies')}`,
  alwaysOnGrouped: (k: number): string => `; ${count(k)} of them take turns in a group`,
  noAlwaysOn: 'No entry is always on.',

  // SUGGESTIONS
  placementOne: (name: string, replies: number, turns: string, why: string): string =>
    `${name} fired on ${plural(replies, 'reply', 'replies')} (${turns}), ${why.replace(/^fired, /, '')}.`,
  placementMany: (n: number): string => `${plural(n, 'entry', 'entries')} fired but never reached the model:`,
  placementRow: (name: string, replies: number, why: string): string =>
    `${name} (${plural(replies, 'reply', 'replies')}): ${why.replace(/^fired, but /, '')}`,
  pairsHead: (n: number, saves: string, unit: string): string =>
    n === 1
      ? `Two entries usually arrive together with the same keywords (one of them off saves ~${saves} ${unit}):`
      : `${count(n)} pairs usually arrive together with the same keywords (one of each off saves ~${saves} ${unit}):`,
  pairRow: (left: string, right: string, keys: string | undefined): string => `${left}  ⇄  ${right}${keys ? `  ${keys}` : ''}`,
  morePairs: (n: number): string => `(+${count(n)} more)`,
  budgetFull: (k: number, n: number, fill: string | undefined): string =>
    `The lore budget is ${fill ? `nearly full (${fill})` : 'full'} on most replies; something was cut on ${count(k)} of ${count(n)}.`,
  budgetSome: (k: number, n: number): string => `The lore budget ran out on ${count(k)} of ${plural(n, 'reply', 'replies')}.`,
  cutMost: (items: readonly string[]): string => `Cut most often: ${items.join(', ')}.`,
  cutItem: (name: string, size: string, times: number): string => `${name} ${size} (${times === 1 ? 'cut once' : `cut ${count(times)} ×`})`,
  recursionShare: (k: number, n: number, units: string, unit: string, turn: string): string =>
    `On the last reply (${turn}), ${count(k)} of ${count(n)} sent entries (${units} ${unit}) were pulled in by other entries.`,
  wakers: (names: readonly string[]): string =>
    `Mostly by ${andList(names)}. If those mentions are incidental, set them to prevent further recursion.`,
  costlyOne: (name: string, size: string, share: string | undefined): string =>
    `${name} (${size}${share ? `, ${share} of the budget` : ''}) is always on; if needed only sometimes, give it keywords.`,
  costlyMany: (items: readonly string[]): string =>
    `Always on and large: ${items.join(', ')}. If needed only sometimes, give them keywords.`,
  sizedItem: (name: string, size: string): string => `${name} ${size}`,
  commonExcluding: (name: string, keys: string | undefined): string =>
    keys
      ? `${name} ignores mentions in other entries, but its own keys are everyday words (${keys}):`
      : `${name} ignores mentions in other entries, but the chat has its keys on most replies:`,
  commonPlain: (name: string, size: string, keys: string | undefined, matched: string): string =>
    keys
      ? `${name} (${size}) wakes on common words (${keys}): the chat has them on ${matched} of replies.`
      : `${name} (${size}) wakes on keys the chat has on ${matched} of replies.`,
  reachedOn: (n: number, last: readonly string[]): string =>
    `it reached the model on ${plural(n, 'reply', 'replies')} (last: ${last.join(', ')}).`,
  neverSent: (n: number): string => `${plural(n, 'entry', 'entries')} never reached the model:`,
  neverSentRow: (name: string, why: string): string => `${name} (${why})`,
  switchedOffToo: (n: number): string => `${count(n)} more ${n === 1 ? 'is' : 'are'} switched off.`,
  sizeUnknown: 'size unknown',

  // ENTRIES
  sentOf: (k: number, n: number): string => `${count(k)} / ${count(n)}`,
  dash: '—',
  alongside: (n: number, short: string): string => `(${count(n)} × ${short})`,
  sentEveryFold: (n: number, names: readonly string[]): string =>
    `Sent on every reply (${count(n)}): ${names.join(', ')}`,
  neverMentionedFold: (n: number, names: readonly string[]): string =>
    `Never mentioned (${count(n)}): ${names.join(', ')}`,
  moreEntries: (n: number): string => `${plural(n, 'more entry', 'more entries')} not shown: --entry book:id shows one.`,
  noEntries: 'No entries in the books read.',
  noDecisions: 'No reply could be rebuilt, so no entry was decided.',

  // CHANGES
  comeAndGo: (names: readonly string[], n: number): string =>
    `Come and go on many replies, not listed below (${count(n)}): ${names.join(', ')}`,
  earlier: (n: number): string => `(${plural(n, 'earlier reply', 'earlier replies')} with changes: --changes all)`,
  startsWith: (k: number, n: number): string => `starts with ${count(k)} of ${count(n)} sent`,
  backToUsual: 'back to the usual set',
  backToUsualWith: (changes: readonly string[]): string => `back to the usual set (${changes.join(', ')})`,
  addedShort: (name: string): string => `✓ ${name}`,
  removedShort: (name: string): string => `✗ ${name}`,
  unavailable: (why: string): string => `could not be rebuilt: ${why}`,
  added: (name: string, sentence: string): string => `✓ ${name}: ${sentence}`,
  removed: (name: string, sentence: string): string => `✗ ${name}: ${sentence}`,
  noChanges: 'No reply changed what was sent.',
  onlyComeAndGo: 'Only the entries that come and go changed.',
  noReplies: 'No reply could be explained.',

  // turn view
  turnHead: (turn: string, sent: number, notSent: number, extra: readonly string[]): string =>
    [`${turn} · ${count(sent)} sent, ${count(notSent)} not`, ...extra].join(' · '),
  changedSince: (prev: string): string => `Changed since the previous reply (${prev})`,
  noPrevious: 'No earlier reply in this trace to compare with.',
  nothingChanged: 'Nothing changed since the previous reply.',
  sent: (n: number): string => `Sent (${count(n)})`,
  notSent: (n: number): string => `Not sent (${count(n)})`,
  inPrefill: 'in the prefill',
  inMessage: (n: number): string => `message #${count(n)}`,
  morePlaces: (n: number): string => `(+${plural(n, 'more place', 'more places')})`,
  folded: (n: number, sentence: string, names: readonly string[]): string =>
    `${plural(n, 'entry', 'entries')} ${sentence}: ${names.join(', ')}`,
  budgetLine: (used: string, limit: string, unit: string, overflowed: boolean): string =>
    `Budget: ${used} of ${limit} ${unit}${overflowed ? ', full: some entries did not fit' : ''}.`,
  noBudgetLine: (used: string, unit: string): string => `No lore budget; ${used} ${unit} of lore sent.`,
  turnUnavailable: (turn: string, why: string): string => `${turn} · could not be rebuilt: ${why}`,
  turnMissing: (turn: string): string => `${turn} is not in this trace.`,
  emptyText: '(empty)',
  note: (text: string): string => `Note: ${text}`,
  noTextInTrace: 'This trace holds no entry text (it was made without --with-text).',

  // entry view
  entryHead: (name: string, book: string, k: number, n: number): string =>
    `${name} · ${book} · sent on ${count(k)} of ${plural(n, 'reply', 'replies')}`,
  sentEvery: (sentence: string): string => `sent every reply (${sentence})`,
  sentOnce: (sentence: string): string => `sent (${sentence})`,
  sentRun: (short: string): string => `sent every reply (${short})`,
  /** A run of sent replies that fired in several ways: "mentioned 126 ×, pulled in 138 ×". */
  sentWays: (ways: readonly [string, number][], by: string | undefined): string =>
    `sent every reply (${ways.map(([w, n]) => `${w} ${count(n)} ×`).join(', ')})${by ? `; pulled in by ${by}` : ''}`,
  byWakers: (names: readonly string[], more: number): string => (more > 0 ? `${names.join(', ')} (+${count(more)} more)` : andList(names)),
  stopRun: (short: string, n: number): string => `${short} (${plural(n, 'reply', 'replies')})`,
  budgetRun: (needs: string, left: string): string => `didn't fit (needs ${needs}; ${left} left)`,
  notInBooks: 'not in the books read',
  entryMissing: (name: string): string => `${name} is not in this trace.`,

  // timeline
  timelineHead: (range: string, perColumn: number): string =>
    perColumn === 1 ? `${range}, one column per reply` : `${range}, each column = ${plural(perColumn, 'reply', 'replies')}`,
  timelineEmpty: 'Nothing to show on a timeline.',
  legendItem: (glyph: string, words: string): string => (glyph === ' ' ? `blank ${words}` : `${glyph} ${words}`),

  // unknown values from other producers
  unknownStop: (stage: string | undefined, reason: string | undefined): string =>
    `stopped${stage ? ` at ${stage}` : ''}${reason ? ` (${reason})` : ''}`,
  unavailableWhy: (code: string | undefined, message: string | undefined): string =>
    (code !== undefined ? UNAVAILABLE_WORDS[code] : undefined) ?? message ?? code ?? 'no reason given',
} as const;
