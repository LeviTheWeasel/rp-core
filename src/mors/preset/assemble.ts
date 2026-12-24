// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Assembly of one generation from a loaded MORS preset (MORS Preset 0.1 §5, §6, §8, as revised in MORS 7d8c3aa, §6.3
// as revised in MORS 01fa16b; lead's note .notes/preset-v0-decisions.md D-273, D-278; rev2 items AS1, AS2, AS5,
// N-5.3-1, N-6.1-1, N-7.8-5, N-8.3-2, N-15-2; Lore 0.1 follow-up items P63-1 – P63-13). The steps of §8.1, in order:
//
// 1. Options (§4): stored selection → effective default → validation → `when` (options.ts, MORS Logic).
// 2. State snapshot: the chat state for the assembly's history, given by the caller (`snapshot`: the replayed
//    state, or the baseline of the message being replaced for regenerate / swipe / continue); declared defaults
//    under it. Turn variables start at their declared default or null.
// 3. Lore: pre-decided by the caller (anchor entries, append slots, named outlets, at-depth entries). Ordinary anchors
//    the preset does not place fall back to after_character, then before_character, then are dropped
//    (`lore.unbound_anchor` each). A named outlet the preset does not place is dropped, never moved
//    (`lore.unbound_anchor` with `fallback: null`). `personality_append` / `scenario_append` text is appended to the
//    card field (after its name substitution, "\n\n" between when the field is not empty after trimming; P63-7,
//    P63-8, P63-10) before the `card.*` sources and roots read it. The Author's Note slots never fall back and are
//    never reported (P63-1, P63-3): an explicit `lore` block naming one takes its entries (P63-4; §6.3 rev 4 says so),
//    otherwise they ride the `author_note` source (top, note, bottom joined by "\n", empty parts left out; P63-2);
//    either way they are dropped, without a diagnostic, when the host leaves the note out (`author_note` null or
//    absent; P63-5, P63-6). Which entries are dropped is decided before the prompt transforms run, and dropped
//    entries are not transformed (§6.3 rev 4, P63-12). An entry whose text is "" after name substitution and the
//    transforms is left out: it is not joined, and an `at_depth` entry gives no message (§6.3 rev 5, P4-15; the
//    rev 4 reading R4-3 is now the text). Whitespace is text.
// 4. Run decisions (§5.1), before anything is evaluated: `on` (`generation_type`), the block toggle (`toggle_off`),
//    `when` (`when_false`), read against the snapshot only. Invalid blocks (§7.8) never run (`invalid`).
// 5. Evaluation in three passes (early, normal, late), document order inside a pass, one draw stream. Sources are
//    resolved and wrappers evaluated in the same order. Any block with a source (plain, wrapper, examples, lore,
//    channel) whose source text is empty after ECMAScript trim is `source_empty` and its content is not evaluated
//    (§6.1; AS1, AS2); with `keep_empty` it gives one empty message instead, still without evaluating content
//    (N-6.1-1). The source text of `examples` is the example messages' contents joined by "\n", separators and
//    `names` prefixes included (§6.1 rev3). The history block is exempt (N-6.1-3, §6.1 rev3). Otherwise
//    the output is trimmed; empty output gives no message (`empty`, unless `keep_empty`). Overrides (§5.3) apply to
//    every block that ran and completed, also with empty output or `source_empty`: the card field, when non-empty,
//    gets name substitution, then every exact `{{original}}` is replaced by the block's trimmed output, then it is
//    trimmed and checked as in §5.2. With overrides turned off by the host the block keeps its own output and the
//    reason is `override_blocked` (N-5.3-1). One reason per block (§5.2 rev3): `limit` and
//    `trimmed`, then a reason that says why no message was laid out (`source_empty`, `empty`), then
//    `override_applied` / `override_blocked`; the side field `override` always says applied or blocked.
// 6. Layout in document order: sequence blocks where they stand, history at the history block, depth insertions per
//    §5.4 (ordered by slot, then declared depth deeper first for insertions clamped to the top, then `order`, then
//    preset blocks before the card's depth prompt before lore entries, then document / lore order), sequence blocks
//    after the history block after every depth-0 insertion. Without a history block (an invalid one counts as
//    absent, N-5.4-1, §5.4 rev3) the insertions go after the last sequence message that is not a trailing
//    assistant message, so a prefill stays last (AS5), with `block.depth_without_history` (§5.4 rev 5, P4-5: only
//    without a valid history block, and only when a depth insertion is placed); a valid history block that does not
//    run takes them where it stands, without a diagnostic. A placement switch takes the case of its option's value,
//    else its default, else `sequence`; a switch whose `by` is not a single choice, or that the loader listed in
//    `loaded.invalid.switches`, uses its default, else `sequence` (§7.8; N-7.8-5).
// 7. Budget (§8.3, budget.ts), when the caller gives a limit. A block that lost all its messages is `trimmed`, the
//    history block included when the budget removed every history message it had (N-8.3-2).
// For `continue`, the partial text of the message being extended is appended after layout and budget as a trailing
// assistant message, rendered as the history would render it (prompt transforms at distance 0, then the `names`
// prefix) and counted at that cost (§8.2 rev 8, P6-20; readings R7-6, R7-7 at step 7). A trailing assistant message is
// a prefill; the list is never changed for models without prefill (the adapter's `assembly.prefill_unsupported`,
// reported by the case runner).
//
// Name substitution (§6.4) is applied exactly to card fields, the persona description, examples, lore entry text and
// card override fields: `{{char}}` / `{{user}}` (no inner whitespace, ASCII case-insensitive) and `<BOT>`, `<CHAR>`,
// `<USER>` (case-sensitive). Never to the author's note, memory, channel text, option text, separators or history.
// Prompt transforms (§10.1) run through a hook (`applyPromptTransforms`, transforms.ts unless the caller passes one) on
// history messages, a continue's partial text and lore entry text before they are laid out; the history `names` prefix
// comes after them (on the partial too). The rp-core extension declares `transforms.prompt` for their per-transform
// records (§15, N-15-2); the case runner fills it, the assembler never does.
//
// The result is the canonical message list plus everything the run decided, under `extensions["rp-core"]`
// (D-278): effective options, seed, clock, blocks in document order, reads, writes, draws, picks, removals.
// Nothing here evaluates anything but MORS Logic; data is never parsed.

import { budgetPolicy, trimToBudget, type TokenCounter, type TrimRemoval, type TrimState } from './budget.ts';
import { isPortableMatchPattern } from './check.ts';
import { Diagnostics, type MorsDiagnostic, type MorsPos } from './diagnostics.ts';
import type { LaidDetail, PresetObserver } from './observe.ts';
import type { LoadedPreset } from './load.ts';
import {
  compileExpr,
  compileTemplate,
  createRun,
  evalExpr,
  evalTemplate,
  fromJson,
  MemoryStore,
  parseSeed,
  truthy,
  type CompiledExpr,
  type CompiledTemplate,
  type LogicEnv,
  type LogicRun,
  type RootName,
  type Store,
  type Value,
  type VarType,
} from './logic/index.ts';
import { compareCodePoints } from './logic/values.ts';
import { choiceBounds, choiceInfo, resolvePresetOptions } from './options.ts';
import { applyPromptTransforms, type TransformRecord } from './transforms.ts';
import { AUTHOR_NOTE_SLOTS, LORE_APPEND_SLOTS, LORE_SLOT_ORDER, PLACEMENT_ORDER_DEFAULT, loreFallbackSlot } from './types.ts';
import type {
  AuthorNoteSlot,
  Block,
  EvaluatePhase,
  GenerationType,
  JsonValue,
  LoreAnchor,
  LoreAppendSlot,
  Names,
  OptionValue,
  OptionValues,
  Placement,
  PlacementSwitch,
  Role,
  Selections,
  StateLevel,
  TransformInput,
} from './types.ts';

// ---------------------------------------------------------------------------------------------------- inputs

export type CanonicalMessage = { role: Role; content: string };

/** One example dialogue: messages with roles (a speaker's name prefix, if any, is part of the content). */
export type ExampleDialogue = CanonicalMessage[];

export type AssemblyCard = {
  name: string;
  description?: string;
  personality?: string;
  scenario?: string;
  tags?: string[];
  /** Character Card V2/V3 `system_prompt` (§5.3). */
  system_prompt?: string;
  /** Character Card V2/V3 `post_history_instructions` (§5.3). */
  post_history_instructions?: string;
  /** V2 extension `depth_prompt` (§6.2): inserted into history by the engine. `order` default 100, `role` system. */
  depth_prompt?: { depth: number; prompt: string; role?: Role; order?: number };
  /** Pre-split dialogues, or one example string split by splitExamples. */
  examples?: ExampleDialogue[] | string;
};

export type AssemblyPersona = {
  name: string;
  description?: string;
  pronouns?: { subject: string; object: string; possessive: string } | null;
};

/**
 * A lore entry the lore engine assigned to an anchor or outlet (pre-decided by the caller). `binding` is the id of the
 * book it came from (FORMAT at MORS c7b9747: traces name an entry by `{binding, entry}`, and a runner uses "input"
 * when it is absent); the assembly carries it with the entry and decides nothing by it.
 */
export type LoreEntry = { id?: string; binding?: string; content: string; order?: number };
/** A lore entry with at-depth placement; `order` default 100, `role` system. */
export type LoreDepthEntry = LoreEntry & { depth: number; role?: Role };

export type AnchorName = Exclude<LoreAnchor, 'named'>;

export type AssemblyLore = {
  /** Entries per anchor, and per append slot (`personality_append`, `scenario_append`; §6.3). */
  anchors?: Partial<Record<AnchorName | LoreAppendSlot, LoreEntry[]>>;
  named?: Record<string, LoreEntry[]>;
  at_depth?: LoreDepthEntry[];
  /** Joins the entries of one anchor; default "\n". */
  joiner?: string;
};

/** A message of the visible branch. `name` is the speaker shown by `names` prefixes (default: persona / card). */
export type HistoryMessage = { id?: string; role: Role; content: string; name?: string; kind?: string };

export type ModelInfo = { id?: string; context?: number; prefill?: boolean; system_role?: boolean; reasoning?: boolean };

/** `target`: the id of the message replaced (regenerate, swipe) or extended (continue); default the last message when it is an assistant message. */
export type GenInfo = { type: GenerationType; group?: boolean; speaker?: string; target?: string | null };

/** An instant (ISO 8601 with offset or Z) and an IANA zone; the engine derives `time.*` from them. */
export type Clock = { instant: string; zone: string };

/** Chat state for a history: variables and the reserved pick entries (§7.7, §9.6). */
export type Snapshot = { chat: Record<string, JsonValue>; picks: Record<string, JsonValue> };

// ---------------------------------------------------------------------------------------------------- hooks

/**
 * One text a prompt transform may change: a history message (by distance from the end), a lore entry, or the partial
 * text of a continue's target (§8.2 rev 8: "For prompt transforms the partial text has distance 0").
 */
export type PromptTransformTarget = {
  kind: 'history' | 'lore' | 'continue';
  /** The transform input it matches (§10.1); null for system / narrator history messages (rp-core reading). */
  input: TransformInput | null;
  text: string;
  /** History: 0 = the latest message of this assembly's history. Continue: 0. Lore: null. */
  distance: number | null;
  /**
   * Index into `ctx.history` (history), into the lore entry list in anchor order (lore), or, for the continue target,
   * `ctx.history.length` (its place in the branch: the history ends just before it, §8.2).
   */
  index: number;
  id?: string;
  /** Lore: the entry's `binding` when it has one (FORMAT: one id may stand in two bindings). */
  binding?: string;
};

export type PromptTransformContext = {
  loaded: LoadedPreset;
  options: OptionValues;
  char: string;
  user: string;
  global: Record<string, JsonValue>;
  /** This assembly's history (the target of regenerate / swipe / continue excluded). */
  history: readonly HistoryMessage[];
  snapshot: Snapshot;
  diagnostics: Diagnostics;
};

/** The prompt effect of §10 on history and lore text; returns one text per target, in order. */
export type ApplyPromptTransforms = (targets: readonly PromptTransformTarget[], ctx: PromptTransformContext) => readonly string[] | Promise<readonly string[]>;

/** Every text unchanged (for callers that want assembly without the prompt effect). */
export const identityPromptTransforms: ApplyPromptTransforms = (targets) => targets.map((t) => t.text);

export type AssemblyHooks = {
  applyPromptTransforms?: ApplyPromptTransforms;
  /** Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent (observe.ts). */
  observe?: PresetObserver;
};

export type AssemblyInput = {
  loaded: LoadedPreset;
  /** Stored option selections by id (block toggles included). */
  selections?: Selections;
  /** Chat state for this assembly's history (the baseline for regenerate / swipe / continue). Absent: declared defaults. */
  snapshot?: Snapshot;
  global?: Record<string, JsonValue>;
  card: AssemblyCard;
  persona: AssemblyPersona;
  group?: { members: string[]; active: string[] } | null;
  lore?: AssemblyLore;
  channels?: Record<string, string>;
  /**
   * The Author's Note text when the host puts the note in the prompt (`""` included); null or absent when the host
   * leaves it out, which also drops the Author's Note slot entries (§6.3; P63-5, documented by FORMAT `author_note` since ff1831c).
   */
  author_note?: string | null;
  memory?: string;
  /** The visible branch, oldest first, including the message a regenerate / swipe / continue targets. */
  history: HistoryMessage[];
  model: ModelInfo;
  gen: GenInfo;
  /** 64-bit seed: a bigint, a safe integer, or a decimal / `0x` string. */
  seed: bigint | number | string;
  clock?: Clock;
  engine?: { state_level?: StateLevel; allow_overrides?: boolean };
  /** The host's limit for the list; without `limit_tokens` nothing is trimmed. */
  budget?: { limit_tokens?: number | null; count?: TokenCounter };
  hooks?: AssemblyHooks;
};

/** Thrown for an input the assembler can't use (bad seed or clock, unknown target). */
export class AssemblyInputError extends Error {}

// ---------------------------------------------------------------------------------------------------- result

export type BlockReason =
  | 'generation_type'
  | 'toggle_off'
  | 'when_false'
  | 'invalid'
  | 'source_empty'
  | 'empty'
  | 'override_applied'
  | 'override_blocked'
  | 'limit'
  | 'trimmed';

export type BlockRecord = {
  id: string;
  ran: boolean;
  /** Why the block did not run, or what came of it when it gave no plain message. */
  reason?: BlockReason;
  phase: EvaluatePhase;
  placement?: Placement;
  /** Indices into `messages`. */
  messages: number[];
  /** Whether a non-empty card field replaced the block (§5.3); kept beside `reason`, which can say something else. */
  override?: 'applied' | 'blocked';
};

export type AssemblyRead = { block: string; unit: 'when' | 'content'; pos: MorsPos; path: string; value: JsonValue };
export type AssemblyWrite = { block: string; pos: MorsPos; target: string; value: JsonValue; staged: boolean };
export type AssemblyDraw = { index: number; fn: string; block: string; pos: MorsPos; u: number; result: JsonValue };
export type AssemblyPick = { block: string; pos: MorsPos; key: string; value: JsonValue; drawn: true };

/** Where a message of the list came from. */
export type MessageOrigin =
  | { from: 'block'; block: string }
  | { from: 'history'; block?: string; index: number; message?: string }
  | { from: 'card.depth_prompt' }
  | { from: 'lore'; index: number; entry?: string }
  | { from: 'continue'; message?: string };

/**
 * One budget removal (§8.3), in removal order. The shape is FORMAT's `removed` item (MORS c7b9747; Preset 0.1 rev 8
 * §8.3 "the removed history messages, always the oldest, as one range, and each removed example dialogue"):
 * - the history messages removed, as one item `{kind: "history", from, to, count}` at the place of the first history
 *   removal: `from` and `to` are the ids of the first and last removed message in chat order, `count` how many were
 *   removed. The ids are absent when the host's message has none (case history ids are required). `count` counts the
 *   messages the history laid out: a message the host hides is not in the history the assembler gets (§6.2 "A
 *   message the host excludes from the prompt (hidden) is not laid out"), so with a hidden message between `from`
 *   and `to` in the host's chat, `count` is less than the id span (reading R7-11);
 * - an example dialogue by its 0-based `index` in `card.examples` (P6-13: "a budget examples unit is a dialogue of
 *   the one examples block", so no block is named).
 */
export type AssemblyRemoval = { kind: 'history'; from?: string; to?: string; count: number } | { kind: 'examples'; index: number };

export type RpCoreAssembly = {
  options: Record<string, OptionValue>;
  seed: string;
  clock?: Clock & { date: string; time: string; weekday: string };
  blocks: BlockRecord[];
  reads: AssemblyRead[];
  writes: AssemblyWrite[];
  draws: AssemblyDraw[];
  picks: AssemblyPick[];
  /** The budget removals (§8.3), in removal order; `[]` when nothing was removed or there is no limit (FORMAT). */
  removed: AssemblyRemoval[];
  /** One per message. */
  origins: MessageOrigin[];
  /** The message regenerate / swipe / continue replaces or extends, left out of the history. */
  target?: { id?: string; index: number };
  /** The state the assembly started from. */
  snapshot: Snapshot;
  /** Values of the chat variables and pick keys written during this assembly (to be committed with the reply). */
  staged: Snapshot;
  /** Tokens of the final list, when a budget was applied. */
  tokens?: number;
  /**
   * What the preset's prompt-effect transforms did (MORS Preset 0.1 §15, N-15-2). The assembler leaves it out; the
   * case runner fills it from the default prompt hook when any transform applied.
   */
  transforms?: { prompt: TransformRecord[] };
};

export type AssemblyResult = {
  messages: CanonicalMessage[];
  /** Diagnostics of this run (load diagnostics are the loader's). */
  diagnostics: MorsDiagnostic[];
  extensions: { 'rp-core': RpCoreAssembly };
};

// ---------------------------------------------------------------------------------------------------- names

const NAME_TOKEN = /\{\{([cC][hH][aA][rR]|[uU][sS][eE][rR])\}\}|<(BOT|CHAR|USER)>/g;

/** Name substitution in data (§6.4): `{{char}}`, `{{user}}` (ASCII case-insensitive, no inner whitespace), `<BOT>`, `<CHAR>`, `<USER>`. */
export function substituteNames(text: string, char: string, user: string): string {
  return text.replace(NAME_TOKEN, (_m, brace: string | undefined, legacy: string | undefined) => {
    const which = brace !== undefined ? brace.toLowerCase() : legacy === 'USER' ? 'user' : 'char';
    return which === 'user' ? user : char;
  });
}

// ---------------------------------------------------------------------------------------------------- examples

const START_LINE = /^[ \t]*<start>[ \t]*$/i;

/**
 * Splits a card's example string into dialogues (rp-core reading of §6.2): a line holding only `<START>`
 * (ASCII case-insensitive) separates dialogues; a line starting with `{{user}}:` / `<USER>:` / `<user name>:`
 * starts a user message, `{{char}}:` / `<BOT>:` / `<CHAR>:` / `<char name>:` an assistant message; other lines
 * continue the current message (lines before the first speaker form a system message). Messages keep their line
 * text (the speaker prefix included) and are trimmed; empty messages and dialogues are dropped. Line breaks are
 * read as LF, CRLF or CR and written as LF. Name substitution is applied later, like any example text.
 */
export function splitExamples(text: string, char: string, user: string): ExampleDialogue[] {
  const lines = text.split(/\r\n|\n|\r/);
  const starts = (line: string, prefixes: string[]): boolean => {
    const l = line.trimStart().toLowerCase();
    return prefixes.some((p) => p !== ':' && l.startsWith(p.toLowerCase()));
  };
  const userPrefixes = ['{{user}}:', '<USER>:', `${user}:`];
  const charPrefixes = ['{{char}}:', '<BOT>:', '<CHAR>:', `${char}:`];
  const dialogues: ExampleDialogue[] = [];
  let current: ExampleDialogue = [];
  let msg: { role: Role; lines: string[] } | undefined;
  const flushMsg = (): void => {
    if (msg) {
      const content = msg.lines.join('\n').trim();
      if (content !== '') current.push({ role: msg.role, content });
    }
    msg = undefined;
  };
  const flushDialogue = (): void => {
    flushMsg();
    if (current.length > 0) dialogues.push(current);
    current = [];
  };
  for (const line of lines) {
    if (START_LINE.test(line)) {
      flushDialogue();
      continue;
    }
    const role: Role | undefined = starts(line, userPrefixes) ? 'user' : starts(line, charPrefixes) ? 'assistant' : undefined;
    if (role !== undefined) {
      flushMsg();
      msg = { role, lines: [line] };
    } else if (msg) msg.lines.push(line);
    else msg = { role: 'system', lines: [line] };
  }
  flushDialogue();
  return dialogues;
}

// ---------------------------------------------------------------------------------------------------- helpers

/**
 * The trace's removal items for the budget's removals (§8.3, FORMAT `removed`): the history removals become one
 * `{kind: "history", from, to, count}` at the place of the first one (they are always the oldest messages, removed one
 * by one from the start of `history`, the generation history without the target), and each example unit its
 * `{kind: "examples", index}`. `trim_order` lists each kind at most once (schema `uniqueItems`), so the history
 * removals are consecutive and one range holds them all.
 */
export function removalItems(trim: readonly TrimRemoval[], history: readonly HistoryMessage[]): AssemblyRemoval[] {
  const out: Array<AssemblyRemoval | 'history'> = [];
  const gone: number[] = [];
  for (const r of trim) {
    if (r.kind === 'examples') out.push({ kind: 'examples', index: r.unit });
    else {
      if (gone.length === 0) out.push('history');
      gone.push(r.index);
    }
  }
  return out.map((x): AssemblyRemoval => {
    if (x !== 'history') return x;
    const from = history[gone[0]!]?.id;
    const to = history[gone[gone.length - 1]!]?.id;
    return { kind: 'history', ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}), count: gone.length };
  });
}

/** The history this generation sees and the message it replaces or extends (§8.2). */
export function generationHistory(history: readonly HistoryMessage[], gen: GenInfo): { history: HistoryMessage[]; target?: { index: number; message: HistoryMessage } } {
  if (gen.type !== 'regenerate' && gen.type !== 'swipe' && gen.type !== 'continue') return { history: [...history] };
  let index: number;
  if (gen.target !== undefined && gen.target !== null) {
    index = history.findIndex((m) => m.id === gen.target);
    if (index < 0) throw new AssemblyInputError(`gen.target "${gen.target}" is not a message of the history.`);
  } else {
    index = history.length - 1;
    if (index < 0 || history[index]!.role !== 'assistant') return { history: [...history] };
  }
  return { history: history.slice(0, index), target: { index, message: history[index]! } };
}

/**
 * An ISO 8601 date-time with an explicit offset. Without one, the instant would be read in the host machine's zone,
 * and the same case would give different `time.*` on different machines.
 */
export const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** `time.*` (§7.3) from a declared clock: date `YYYY-MM-DD`, time `HH:MM` (24 h), weekday in English, zone. */
export function clockFields(clock: Clock): { date: string; time: string; weekday: string; zone: string } {
  if (!INSTANT.test(clock.instant)) {
    throw new AssemblyInputError(`clock.instant "${clock.instant}" is not an ISO 8601 instant with an offset (Z or ±HH:MM).`);
  }
  const at = new Date(clock.instant);
  if (Number.isNaN(at.getTime())) throw new AssemblyInputError(`clock.instant "${clock.instant}" is not an ISO 8601 instant.`);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: clock.zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'long',
    }).formatToParts(at);
  } catch {
    throw new AssemblyInputError(`clock.zone "${clock.zone}" is not a time zone.`);
  }
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}`, weekday: get('weekday'), zone: clock.zone };
}

function toJson(v: Value | undefined): JsonValue {
  return v === undefined ? null : (v as JsonValue);
}

/** A map value with own properties (keys like `__proto__` stay plain keys). */
function map(entries: Record<string, Value>): Value {
  return fromJson(entries);
}

const LEVELS: Record<StateLevel, number> = { S0: 0, S1: 1, S2: 2 };

/** A store whose writes are ignored (state level S0): reads give what it started with. */
class ReadOnlyStore implements Store {
  wrote = false;
  constructor(private readonly base: Store) {}
  get(name: string): Value | undefined {
    return this.base.get(name);
  }
  set(): void {
    this.wrote = true;
  }
  names(): string[] {
    return this.base.names();
  }
}

/**
 * Resolves a block's placement (§5.4): a switch takes its option's case, else its default, else sequence. A switch
 * whose `by` is not a single choice (`max` 1) never reads its cases: it uses its default, else sequence (§7.8;
 * N-7.8-5). The loader reports such a switch as `preset.invalid` (`placement_switch`) and lists it in
 * `loaded.invalid.switches`; a switch listed there (by the loader or a hook) is treated the same way.
 */
function resolvePlacement(p: Placement | PlacementSwitch | undefined, options: OptionValues, singleChoice: (id: string) => boolean, invalidSwitch: boolean): Placement {
  if (p === undefined) return { position: 'sequence' };
  if ('by' in p) {
    const v = options[p.by];
    if (!invalidSwitch && singleChoice(p.by) && typeof v === 'string' && Object.hasOwn(p.cases, v)) return p.cases[v]!;
    return p.default ?? { position: 'sequence' };
  }
  return p;
}

// ---------------------------------------------------------------------------------------------------- internal

type Laid = CanonicalMessage & { origin: MessageOrigin };

/** A block's outcome after evaluation. */
type BlockOut = {
  index: number;
  block: Block;
  record: BlockRecord;
  placement: Placement;
  role: Role;
  /** Text blocks: the message text (undefined: no message). */
  text?: string;
  /** Examples blocks (not wrappers): dialogues, each with its separator message. */
  units?: CanonicalMessage[][];
  isHistory: boolean;
};

type Insertion = {
  depth: number;
  order: number;
  rank: number;
  seq: number;
  messages: Laid[];
  /** Index into `outs` for a block insertion. */
  out?: number;
};

const PHASES: EvaluatePhase[] = ['early', 'normal', 'late'];

function namePrefix(names: Names | undefined, group: boolean): boolean {
  const n = names ?? 'group';
  return n === 'always' || (n === 'group' && group);
}

// ---------------------------------------------------------------------------------------------------- assemble

/** Assembles one generation (§8.1). */
export async function assemble(input: AssemblyInput): Promise<AssemblyResult> {
  const { loaded } = input;
  const { preset } = loaded;
  const diags = new Diagnostics();
  const seed = parseSeed(input.seed);
  if (seed === undefined) throw new AssemblyInputError(`seed ${JSON.stringify(String(input.seed))} is not a 64-bit unsigned integer.`);
  const clock = input.clock ? { ...input.clock, ...clockFields(input.clock) } : undefined;
  const charName = input.card.name;
  const userName = input.persona.name;
  const names = (s: string): string => substituteNames(s, charName, userName);
  const groupChat = input.gen.group === true;
  const level: StateLevel = input.engine?.state_level ?? 'S2';
  const allowOverrides = input.engine?.allow_overrides !== false;

  if (preset.requires?.state !== undefined && LEVELS[level] < LEVELS[preset.requires.state]) {
    diags.add({
      code: 'state.level',
      message: `The preset asks for state level ${preset.requires.state}; this engine runs it at ${level}.`,
      data: { required: preset.requires.state, engine: level },
    });
  }

  // 1. Options.
  const resolution = resolvePresetOptions(loaded, input.selections ?? {}, diags);
  const options = resolution.values;

  // 2. Snapshot and turn variables.
  const { history, target } = generationHistory(input.history, input.gen);
  const chatTypes: Record<string, VarType> = {};
  const turnTypes: Record<string, VarType> = {};
  const defaults: Record<string, JsonValue> = {};
  for (const [name, v] of loaded.variables.chat) {
    chatTypes[name] = v.type ?? 'any';
    defaults[name] = v.default ?? null;
  }
  for (const [name, v] of loaded.variables.turn) turnTypes[name] = v.type ?? 'any';
  const snapIn = input.snapshot ?? { chat: {}, picks: {} };
  const snapshot: Snapshot = {
    chat: level === 'S0' ? { ...defaults } : { ...defaults, ...snapIn.chat },
    picks: level === 'S0' ? {} : { ...snapIn.picks },
  };
  const chatBase = new MemoryStore(Object.entries(snapshot.chat).map(([k, v]) => [k, fromJson(v)] as [string, Value]));
  const pickBase = new MemoryStore(Object.entries(snapshot.picks).map(([k, v]) => [k, fromJson(v)] as [string, Value]));
  const chatStore: Store = level === 'S0' ? new ReadOnlyStore(chatBase) : chatBase;
  const pickStore: Store = level === 'S0' ? new ReadOnlyStore(pickBase) : pickBase;
  const turnStore = new MemoryStore();
  for (const [name, v] of loaded.variables.turn) turnStore.set(name, fromJson(v.default ?? null));

  // Read-only roots (§7.3).
  const card = input.card;
  const persona = input.persona;
  const cardRoot = (personality: string, scenario: string): Value =>
    map({ name: charName, description: names(card.description ?? ''), personality, scenario, tags: fromJson(card.tags ?? []) });
  const roots: Partial<Record<RootName, Value>> = {
    opt: fromJson(options),
    global: fromJson(input.global ?? {}),
    char: charName,
    user: userName,
    card: cardRoot(names(card.personality ?? ''), names(card.scenario ?? '')),
    persona: map({ name: userName, description: names(persona.description ?? ''), pronouns: fromJson(persona.pronouns ?? null) }),
    gen: map({ type: input.gen.type, group: groupChat, speaker: input.gen.speaker ?? charName }),
    model: map({
      id: input.model.id ?? null,
      context: input.model.context ?? null,
      prefill: input.model.prefill === true,
      system_role: input.model.system_role !== false,
      reasoning: input.model.reasoning === true,
    }),
    history: map({
      count: history.length,
      user_count: history.filter((m) => m.role === 'user').length,
      assistant_count: history.filter((m) => m.role === 'assistant').length,
      last_user: [...history].reverse().find((m) => m.role === 'user')?.content ?? null,
      last_assistant: [...history].reverse().find((m) => m.role === 'assistant')?.content ?? null,
    }),
    time: map(clock ? { date: clock.date, time: clock.time, weekday: clock.weekday, zone: clock.zone } : { date: null, time: null, weekday: null, zone: null }),
    group: map({ members: fromJson(input.group?.members ?? []), active: fromJson(input.group?.active ?? []) }),
  };
  const choices = choiceInfo(loaded.options);
  const singleChoice = (id: string): boolean => {
    const d = loaded.options.find((o) => o.id === id);
    return d !== undefined && d.option.type === 'choice' && choiceBounds(d.option).max === 1;
  };

  // 3. Lore: anchors, append slots, Author's Note slots, fallbacks, prompt transforms.
  const lore = input.lore ?? {};
  const joiner = lore.joiner ?? '\n';
  // The host's Author's Note is in the prompt when it gives a text ("" included); null / absent = left out (P63-5).
  const noteText = input.author_note ?? null;
  const validBlocks = preset.blocks.map((_, i) => !loaded.invalid.blocks.has(i));
  const placedAnchors = new Set<string>();
  const placedOutlets = new Set<string>();
  preset.blocks.forEach((b, i) => {
    if (!validBlocks[i] || b.source?.from !== 'lore') return;
    if (b.source.anchor === 'named') {
      if (b.source.outlet !== undefined) placedOutlets.add(b.source.outlet);
    } else placedAnchors.add(b.source.anchor);
  });
  type SlotName = AnchorName | LoreAppendSlot;
  type LoreSlot = { anchor: SlotName | 'named'; outlet?: string; entries: LoreEntry[] };
  const slots: LoreSlot[] = [];
  // Slots in a fixed order (anchors as §6.3 lists them, then the append slots, then named outlets by code point),
  // never the order of the host's map keys, so equal lore decisions give equal prompts.
  const anchorRank = (a: string): number => {
    const r = LORE_SLOT_ORDER.indexOf(a as SlotName);
    return r < 0 ? LORE_SLOT_ORDER.length : r;
  };
  const anchorNames = (Object.keys(lore.anchors ?? {}) as SlotName[]).sort((x, y) => anchorRank(x) - anchorRank(y) || compareCodePoints(x, y));
  for (const a of anchorNames) slots.push({ anchor: a, entries: lore.anchors![a] ?? [] });
  for (const o of Object.keys(lore.named ?? {}).sort(compareCodePoints)) slots.push({ anchor: 'named', outlet: o, entries: lore.named![o] ?? [] });
  const isAppendSlot = (a: string): a is LoreAppendSlot => (LORE_APPEND_SLOTS as readonly string[]).includes(a);
  const isNoteSlot = (a: string): a is AuthorNoteSlot => (AUTHOR_NOTE_SLOTS as readonly string[]).includes(a);
  const isPlaced = (s: LoreSlot): boolean => (s.anchor === 'named' ? placedOutlets.has(s.outlet!) : placedAnchors.has(s.anchor));
  const characterAnchor = placedAnchors.has('after_character') || placedAnchors.has('before_character');
  // §6.3 (rev 4, P63-12): "Entries that are dropped are not transformed", so the drop set is decided before the
  // prompt transforms run: a named outlet that is not placed; an Author's Note slot while the note is left out
  // (placed by a block or not); an ordinary anchor that is not placed when neither character anchor is placed (no
  // fallback). An ordinary anchor that falls back is not dropped. The append slots are never dropped (§6.3 "never
  // unplaced"), nor Author's Note slots riding a note that is in, even when no valid block reads the field or the
  // source: they are transformed and their text goes nowhere (a reading; feedback). At-depth entries are never dropped.
  const dropped = (s: LoreSlot): boolean =>
    s.anchor === 'named' ? !isPlaced(s) : isNoteSlot(s.anchor) ? noteText === null : !isAppendSlot(s.anchor) && !isPlaced(s) && !characterAnchor;
  // Every entry text that is delivered (anchors, outlets, at depth) gets name substitution, then the prompt
  // transforms. `index` is the entry's place in the full list (slots in order, then at depth), dropped entries
  // included, so `lore:<index>` refs do not shift when entries are dropped.
  const loreTexts: Array<{ entry: LoreEntry; text: string; index: number }> = [];
  // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: the slot of each lore target.
  const obs = input.hooks?.observe;
  const loreSlots: string[] | undefined = obs?.loreTargets ? [] : undefined;
  let entryIndex = 0;
  for (const s of slots) {
    const drop = dropped(s);
    for (const e of s.entries) {
      if (!drop) {
        loreTexts.push({ entry: e, text: names(e.content), index: entryIndex });
        loreSlots?.push(s.anchor === 'named' ? `named:${s.outlet}` : s.anchor);
      }
      entryIndex++;
    }
  }
  for (const e of lore.at_depth ?? []) {
    loreTexts.push({ entry: e, text: names(e.content), index: entryIndex++ });
    loreSlots?.push('at_depth');
  }
  if (loreSlots) obs!.loreTargets!(loreTexts.map((l, k) => ({ index: l.index, entry: l.entry, slot: loreSlots[k]! })));

  // Prompt transforms on history, a continue's partial text and lore (one batch).
  // Default: transforms.ts with the assembly's snapshot for every message (createPromptTransforms takes per-message states).
  // §8.2 (Preset rev 7/8, P6-20; R6-9 superseded): a continue's partial text is "its stored text, as the history would
  // render it", and "For prompt transforms the partial text has distance 0 (10.1); the history messages keep the
  // distances they have in the history" (so the newest history message is at 0 too: the history excludes the target).
  // Its input is by its role, as a history message's. Reading R7-7: its transforms read the state a history message's
  // read (§10.3: "the state for the history that ends at the message", its own commit and then its manual commits, at
  // S2; a caller's `stateFor` gives it, as for the history), not the continue snapshot of §8.2, which leaves out the
  // capture part; with the default hook, the assembly's snapshot, as every history message.
  const transform = input.hooks?.applyPromptTransforms ?? applyPromptTransforms;
  const targets: PromptTransformTarget[] = [];
  history.forEach((m, i) => {
    const t: PromptTransformTarget = {
      kind: 'history',
      input: m.role === 'user' ? 'user' : m.role === 'assistant' ? 'assistant' : null,
      text: m.content,
      distance: history.length - 1 - i,
      index: i,
    };
    if (m.id !== undefined) t.id = m.id;
    targets.push(t);
  });
  const continuing = input.gen.type === 'continue' && target !== undefined ? target.message : undefined;
  if (continuing) {
    const r = continuing.role;
    const t: PromptTransformTarget = { kind: 'continue', input: r === 'user' ? 'user' : r === 'assistant' ? 'assistant' : null, text: continuing.content, distance: 0, index: history.length };
    if (continuing.id !== undefined) t.id = continuing.id;
    targets.push(t);
  }
  loreTexts.forEach((l) => {
    const t: PromptTransformTarget = { kind: 'lore', input: 'lore', text: l.text, distance: null, index: l.index };
    if (l.entry.id !== undefined) t.id = l.entry.id;
    if (l.entry.binding !== undefined) t.binding = l.entry.binding;
    targets.push(t);
  });
  const transformed = await transform(targets, {
    loaded,
    options,
    char: charName,
    user: userName,
    global: input.global ?? {},
    history,
    snapshot,
    diagnostics: diags,
  });
  if (transformed.length !== targets.length) throw new AssemblyInputError('applyPromptTransforms returned a different number of texts.');
  const historyTexts = transformed.slice(0, history.length);
  const partialText = continuing ? transformed[history.length]! : undefined;
  const loreOut = transformed.slice(history.length + (continuing ? 1 : 0));
  let li = 0;
  const slotText = new Map<string, string[]>();
  const slotKey = (anchor: string, outlet?: string): string => (anchor === 'named' ? `named:${outlet}` : anchor);
  // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: the lore entries behind each
  // slot text, kept beside the texts through the fallbacks below, so a block message can name the entries its source
  // carries (Trace 0.3 §2.5 origin `{block, lore}`).
  const ent = obs?.layout
    ? {
        slot: new Map<string, LoreEntry[]>(),
        anchor: new Map<string, LoreEntry[]>(),
        append: { personality_append: [], scenario_append: [] } as Record<LoreAppendSlot, LoreEntry[]>,
        note: { author_note_top: [], author_note_bottom: [] } as Record<AuthorNoteSlot, LoreEntry[]>,
      }
    : undefined;
  for (const s of slots) {
    // A dropped slot has no texts (its entries were not transformed); the report below counts its entries.
    const texts = dropped(s) ? [] : s.entries.map(() => loreOut[li++]!);
    slotText.set(slotKey(s.anchor, s.outlet), texts);
    ent?.slot.set(slotKey(s.anchor, s.outlet), dropped(s) ? [] : s.entries);
  }
  const depthLoreTexts = (lore.at_depth ?? []).map(() => loreOut[li++]!);
  // §6.3 (MORS 01fa16b, rewritten in rev 4). Ordinary anchors that are not placed fall back to after_character, then before_character,
  // then are dropped (D-273); own entries come first, fallen-back entries are appended after them, in slot order. A
  // named outlet that is not placed is dropped, never moved. Append slots go into the card fields below. Author's
  // Note slots never fall back and are never reported (P63-1, P63-3): an explicit lore block naming one takes them
  // (P63-4; §6.3 rev 4 says so), otherwise they ride the author_note source; with the note left out they are dropped, without
  // a diagnostic (P63-6).
  const anchorTexts = new Map<string, string[]>();
  const appendTexts: Record<LoreAppendSlot, string[]> = { personality_append: [], scenario_append: [] };
  const noteSlotTexts: Record<AuthorNoteSlot, string[]> = { author_note_top: [], author_note_bottom: [] };
  for (const s of slots) {
    const key = slotKey(s.anchor, s.outlet);
    const texts = slotText.get(key)!;
    if (isAppendSlot(s.anchor)) {
      appendTexts[s.anchor].push(...texts);
      ent?.append[s.anchor].push(...ent.slot.get(key)!);
      continue;
    }
    if (isNoteSlot(s.anchor)) {
      if (noteText === null) continue;
      if (!isPlaced(s)) {
        noteSlotTexts[s.anchor].push(...texts);
        ent?.note[s.anchor].push(...ent.slot.get(key)!);
        continue;
      }
    }
    if (!isPlaced(s)) continue;
    anchorTexts.set(key, [...(anchorTexts.get(key) ?? []), ...texts]);
    if (ent) ent.anchor.set(key, [...(ent.anchor.get(key) ?? []), ...ent.slot.get(key)!]);
  }
  for (const s of slots) {
    if (isPlaced(s) || isAppendSlot(s.anchor) || isNoteSlot(s.anchor)) continue;
    const key = slotKey(s.anchor, s.outlet);
    const texts = slotText.get(key)!;
    // Counted on the slot's entries: a dropped slot has no transformed texts (P63-12). §6.3 since rev 6 (was reading
    // R5-8): each unplaced ordinary anchor or outlet "that has admitted entries (an entry with empty content counts
    // ...; so does one the prompt transforms empty)"; the case's lore input is the admitted entries.
    const n = s.entries.length;
    if (n === 0) continue;
    const count = `${n} ${n === 1 ? 'entry is' : 'entries are'}`;
    if (s.anchor === 'named') {
      diags.add({
        code: 'lore.unbound_anchor',
        message: `The preset places no outlet "${s.outlet}"; its ${count} dropped (named outlets are never moved).`,
        // §14 rev 5 (P4-2): the normative members are `slot` ("named:<outlet>" for an outlet) and `fallback`, as
        // MORS Lore §6.8 gives them; `entries` is informative.
        data: { slot: key, fallback: null, entries: n },
      });
      continue;
    }
    const to = loreFallbackSlot((a) => placedAnchors.has(a));
    diags.add({
      code: 'lore.unbound_anchor',
      message:
        to === null
          ? `The preset places no lore at ${key} and no character anchor; its ${count} dropped.`
          : `The preset places no lore at ${key}; its ${n === 1 ? 'entry goes' : 'entries go'} to ${to}.`,
      data: { slot: key, fallback: to, entries: n },
    });
    if (to !== null) anchorTexts.set(to, [...(anchorTexts.get(to) ?? []), ...texts]);
    if (to !== null && ent) ent.anchor.set(to, [...(ent.anchor.get(to) ?? []), ...ent.slot.get(key)!]);
  }
  // §6.3 rev 5 (P4-15; the rev 4 reading R4-3 is now the text): "An entry whose text is `""` after name
  // substitution and the prompt transforms is left out, as MORS Lore §5 leaves out an entry with empty content: it is
  // not joined, and an `at_depth` entry gives no message. Whitespace is text." So no stray joiner here; the at-depth
  // half is in render below.
  const joinEntries = (texts: readonly string[]): string => texts.filter((t) => t !== '').join(joiner);
  // Card fields with the append slots (§6.3): the field after its name substitution, then "\n\n" and the slot's text
  // (its entries already substituted and transformed, joined by the joiner) when the field is not empty after trimming
  // (P63-7, P63-8); otherwise the slot's text alone. A slot text that is empty after trimming appends nothing, as
  // empty Author's Note parts are left out (P63-2). Nothing is substituted twice (P63-10). The `card` root is
  // rebuilt here, before any `when` or content reads it (steps 4 and 5).
  const withAppend = (field: string, texts: string[]): string => {
    const text = joinEntries(texts);
    return text.trim() === '' ? field : field.trim() === '' ? text : `${field}\n\n${text}`;
  };
  const personalityText = withAppend(names(card.personality ?? ''), appendTexts.personality_append);
  const scenarioText = withAppend(names(card.scenario ?? ''), appendTexts.scenario_append);
  roots.card = cardRoot(personalityText, scenarioText);
  // The author_note source: the top slot's text, the note, the bottom slot's text, joined by "\n", leaving out parts
  // that are empty after trimming (P63-2). The note gets no name substitution (§6.4); the entries had theirs.
  const authorNoteText =
    noteText === null
      ? ''
      : [joinEntries(noteSlotTexts.author_note_top), noteText, joinEntries(noteSlotTexts.author_note_bottom)].filter((t) => t.trim() !== '').join('\n');

  // History messages (after prompt transforms).
  const historyBlock = loaded.historyBlock !== undefined && validBlocks[loaded.historyBlock] ? loaded.historyBlock : undefined;
  const historyNames = historyBlock !== undefined ? (preset.blocks[historyBlock]!.source as { names?: Names }).names : undefined;
  /** §6.2: the `names` prefix, "added after prompt transforms", on user and assistant messages only. */
  const withPrefix = (m: HistoryMessage, text: string): string => {
    if (m.role === 'system' || !namePrefix(historyNames, groupChat)) return text;
    const who = m.name ?? (m.role === 'user' ? userName : charName);
    return `${who}: ${text}`;
  };
  const historyMsgs: Laid[] = history.map((m, i) => {
    const content = withPrefix(m, historyTexts[i]!);
    const origin: MessageOrigin = { from: 'history', index: i };
    if (historyBlock !== undefined) origin.block = preset.blocks[historyBlock]!.id;
    if (m.id !== undefined) origin.message = m.id;
    return { role: m.role, content, origin };
  });

  // Example dialogues.
  const dialogues: ExampleDialogue[] =
    card.examples === undefined ? [] : typeof card.examples === 'string' ? splitExamples(card.examples, charName, userName) : card.examples;

  // 4. Run decisions.
  const run: LogicRun = createRun(seed);
  const reads: AssemblyRead[] = [];
  const writes: AssemblyWrite[] = [];
  const draws: AssemblyDraw[] = [];
  const picks: AssemblyPick[] = [];
  const compiledBlocks = loaded.compiled?.blocks ?? [];
  const baseEnv = (id: string, path: string): LogicEnv => ({
    run,
    roots,
    turn: turnStore,
    chat: chatStore,
    picks: pickStore,
    chatReadOnly: level === 'S0',
    choices,
    chatTypes,
    turnTypes,
    isPortable: isPortableMatchPattern,
    id,
    path,
  });
  const whenUnit = (i: number, b: Block): CompiledExpr | undefined => {
    const c = compiledBlocks[i]?.when;
    if (c && c.src === b.when) return c;
    return b.when === undefined ? undefined : compileExpr(b.when, { id: b.id, path: `/blocks/${i}/when` }).expr;
  };
  const contentUnit = (i: number, b: Block): CompiledTemplate | undefined => {
    const c = compiledBlocks[i]?.content;
    if (c && c.src === b.content) return c;
    return b.content === undefined ? undefined : compileTemplate(b.content, { id: b.id, path: `/blocks/${i}/content` }).template;
  };
  const logReads = (block: string, unit: 'when' | 'content', list: ReadonlyArray<{ pos: MorsPos; path: string; value: Value }>): void => {
    for (const r of list) reads.push({ block, unit, pos: r.pos, path: r.path, value: toJson(r.value) });
  };

  const records: BlockRecord[] = preset.blocks.map((b) => ({ id: b.id, ran: false, phase: b.evaluate ?? 'normal', messages: [] }));
  const runs: boolean[] = preset.blocks.map((b, i) => {
    const rec = records[i]!;
    if (!validBlocks[i]) {
      rec.reason = 'invalid';
      return false;
    }
    if (b.on !== undefined && !b.on.includes(input.gen.type)) {
      rec.reason = 'generation_type';
      return false;
    }
    if (b.toggle !== undefined && options[b.id] !== true) {
      rec.reason = 'toggle_off';
      return false;
    }
    if (b.when !== undefined) {
      const unit = whenUnit(i, b)!;
      const path = `/blocks/${i}/when`;
      // Conditions are decided before evaluation (§8.1 step 4): a separate draw stream, never `turn` or `source`.
      const r = evalExpr(unit, { ...baseEnv(b.id, path), run: createRun(seed), roots: { ...roots } });
      for (const d of r.diagnostics) diags.add(d);
      logReads(b.id, 'when', r.reads);
      if (!truthy(r.value)) {
        rec.reason = 'when_false';
        return false;
      }
    }
    rec.ran = true;
    return true;
  });

  // 5. Evaluation.
  const outs: Array<BlockOut | undefined> = [];
  const sourceString = (b: Block, i: number): string => {
    const s = b.source!;
    switch (s.from) {
      case 'card.description':
        return names(card.description ?? '');
      case 'card.personality':
        return personalityText;
      case 'card.scenario':
        return scenarioText;
      case 'persona.description':
        return names(persona.description ?? '');
      case 'author_note':
        return authorNoteText;
      case 'memory':
        return input.memory ?? '';
      case 'lore':
        return joinEntries(anchorTexts.get(slotKey(s.anchor, s.outlet)) ?? []);
      case 'channel': {
        const ch = input.channels;
        if (ch && Object.hasOwn(ch, s.name) && typeof ch[s.name] === 'string') return ch[s.name]!;
        diags.add({
          code: 'source.unknown_channel',
          message: `The host provides no channel "${s.name}"; the source is empty.`,
          id: b.id,
          path: `/blocks/${i}/source/name`,
          data: { channel: s.name },
        });
        return '';
      }
      case 'examples':
        return joinUnits(exampleUnits(s.separator, s.names));
      case 'history':
        return historyMsgs.map((m) => m.content).join('\n');
    }
  };
  const exampleUnits = (separator: string | undefined, nm: Names | undefined): CanonicalMessage[][] =>
    dialogues.map((d) => {
      const unit: CanonicalMessage[] = [];
      if (separator !== undefined && separator !== '') unit.push({ role: 'system', content: separator });
      for (const m of d) {
        let content = names(m.content);
        if (m.role !== 'system' && namePrefix(nm, groupChat)) content = `${m.role === 'user' ? userName : charName}: ${content}`;
        unit.push({ role: m.role, content });
      }
      return unit;
    });

  const joinUnits = (units: CanonicalMessage[][]): string => units.map((u) => u.map((m) => m.content).join('\n')).join('\n');

  const evaluate = (i: number): void => {
    const b = preset.blocks[i]!;
    const rec = records[i]!;
    const placement = resolvePlacement(b.placement, options, singleChoice, loaded.invalid.switches.has(i));
    const role: Role = placement.role ?? b.role ?? 'system';
    const out: BlockOut = { index: i, block: b, record: rec, placement, role, isHistory: i === historyBlock };
    outs[i] = out;
    if (out.isHistory) return;
    evaluateBlock(i, b, out);
    // N-5.3-1: override_blocked is the reason of a blocked block that still laid out its own message.
    if (rec.override === 'blocked' && rec.reason === undefined && (out.text !== undefined || out.units !== undefined)) rec.reason = 'override_blocked';
  };

  const evaluateBlock = (i: number, b: Block, out: BlockOut): void => {
    const rec = out.record;
    const keepEmpty = b.keep_empty === true;
    // §6.1 (AS1, AS2, N-6.1-1): the source text comes first. Empty after trimming whitespace: the block is
    // source_empty and `content` is not evaluated; with keep_empty it gives one empty message instead. The override
    // (§5.3) still applies, with an empty `{{original}}`.
    let units: CanonicalMessage[][] | undefined;
    let src: string | undefined;
    if (b.source !== undefined) {
      if (b.source.from === 'examples') {
        units = exampleUnits(b.source.separator, b.source.names);
        src = joinUnits(units);
      } else src = sourceString(b, i);
      if (src.trim() === '') {
        if (!keepEmpty) rec.reason = 'source_empty';
        if (applyOverride(b, out, '', keepEmpty)) return;
        if (keepEmpty) out.text = '';
        return;
      }
    }
    // Examples without content: a list of dialogues.
    if (units !== undefined && b.content === undefined) {
      out.units = units;
      applyOverride(b, out, src!, keepEmpty);
      return;
    }
    let output: string;
    if (b.content !== undefined) {
      const path = `/blocks/${i}/content`;
      const env = baseEnv(b.id, path);
      if (src !== undefined) env.roots = { ...roots, source: src };
      // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: held picks, placed among the
      // block reads (this block's reads are logged after the template, so they start at the current count).
      if (obs?.heldPick) {
        const at = reads.length;
        const watch = obs.heldPick;
        env.onHeldPick = (h) => watch({ block: b.id, key: h.key, value: toJson(h.value), pos: h.pos, readIndex: at + h.after });
      }
      const r = evalTemplate(contentUnit(i, b)!, env);
      for (const d of r.diagnostics) diags.add(d);
      logReads(b.id, 'content', r.reads);
      for (const w of r.writes) writes.push({ block: b.id, pos: w.pos, target: w.target, value: toJson(w.value), staged: w.staged });
      for (const d of r.draws) draws.push({ index: d.index, fn: d.fn, block: b.id, pos: d.pos, u: d.u, result: toJson(d.result) });
      for (const p of r.picks) picks.push({ block: b.id, pos: p.pos, key: p.key, value: toJson(p.value), drawn: true });
      if ((r.writes.some((w) => w.scope === 'chat') || r.picks.length > 0) && level === 'S0') {
        diags.add({
          code: 'state.unsupported',
          message: 'This engine runs without chat state (S0): the block\'s chat writes and picks are ignored.',
          id: b.id,
          path,
        });
      }
      if (r.limitHit) {
        rec.reason = 'limit';
        return;
      }
      output = r.output;
    } else output = src!;
    const trimmed = output.trim();
    if (applyOverride(b, out, trimmed, keepEmpty)) return;
    if (trimmed === '' && !keepEmpty) {
      rec.reason ??= 'empty';
      return;
    }
    out.text = trimmed;
  };

  /**
   * §5.3. Returns true when the card field replaced the block's output. A blocked override (the host turned
   * overrides off) leaves the block alone and is marked on the record (`override: 'blocked'`).
   */
  const applyOverride = (b: Block, out: BlockOut, original: string, keepEmpty: boolean): boolean => {
    if (b.override === undefined) return false;
    const field = b.override === 'card.system_prompt' ? card.system_prompt : card.post_history_instructions;
    if (field === undefined || field.length === 0) return false;
    if (!allowOverrides) {
      out.record.override = 'blocked';
      return false;
    }
    out.record.override = 'applied';
    const text = names(field).split('{{original}}').join(original).trim();
    out.units = undefined;
    if (text === '' && !keepEmpty) {
      out.record.reason = 'empty';
      return true;
    }
    out.record.reason = 'override_applied';
    out.text = text;
    return true;
  };

  for (const phase of PHASES) {
    preset.blocks.forEach((b, i) => {
      if (runs[i] && (b.evaluate ?? 'normal') === phase) evaluate(i);
    });
  }

  // 6. Layout.
  const depthPrompt = card.depth_prompt;
  // §6.2 rev 6 (P5-4): "A depth prompt whose text is `""` after name substitution gives no message, as an `at_depth`
  // entry does (6.3); whitespace is text." The test is on the substituted text, for the layout and for the run form
  // of `block.depth_without_history` below alike (`{{char}}` with an empty card name places nothing).
  const depthPromptText = depthPrompt !== undefined ? names(depthPrompt.prompt) : '';
  const hasDepthPrompt = depthPrompt !== undefined && depthPromptText !== '';
  // §8.3 (Preset rev 7/8, P6-13): "A unit is one dialogue of the examples block (a preset has at most one, 5) with
  // its separator, wherever the block is placed." Unit k is dialogue k of `card.examples`, so a removal names it by
  // its index alone. A later examples block is `duplicate_source` and does not run (§5); were two examples blocks
  // with units to run anyway, a removed dialogue would leave both. (R6-7's numbering over several blocks is moot.)
  // A wrapper, an applied override and a `keep_empty` "" message have no units and are never trimmed.
  const exampleUnitCount = outs.find((o) => o?.units !== undefined)?.units?.length ?? 0;
  const historyRuns = historyBlock !== undefined && runs[historyBlock] === true;

  // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: the dialogue and message of each
  // laid example message (a unit's first message is the separator when the block has a non-empty one).
  const exampleDetail = obs?.layout ? new WeakMap<Laid, LaidDetail>() : undefined;
  const render = (trim: TrimState): Laid[] => {
    const blockMessages = (o: BlockOut): Laid[] => {
      const origin: MessageOrigin = { from: 'block', block: o.block.id };
      if (o.units) {
        const msgs: Laid[] = [];
        const src = o.block.source;
        const sep = src?.from === 'examples' && src.separator !== undefined && src.separator !== '';
        o.units.forEach((u, d) => {
          if (trim.examplesDropped.has(d)) return;
          let j = 0;
          for (const m of u) {
            const laidMsg: Laid = { ...m, origin };
            msgs.push(laidMsg);
            if (exampleDetail) {
              exampleDetail.set(laidMsg, sep && j === 0 ? { examples: o.block.id, dialogue: d, separator: true } : { examples: o.block.id, dialogue: d, message: sep ? j - 1 : j });
            }
            j++;
          }
        });
        return msgs;
      }
      return o.text === undefined ? [] : [{ role: o.role, content: o.text, origin }];
    };
    const inserts: Insertion[] = [];
    const before: Laid[] = [];
    const after: Laid[] = [];
    let seenHistory = false;
    preset.blocks.forEach((_, i) => {
      if (i === loaded.historyBlock && validBlocks[i]) {
        seenHistory = true;
        return;
      }
      const o = outs[i];
      if (!o) return;
      const msgs = blockMessages(o);
      if (msgs.length === 0) return;
      if (o.placement.position === 'depth') {
        inserts.push({ depth: o.placement.depth ?? 0, order: o.placement.order ?? PLACEMENT_ORDER_DEFAULT, rank: 0, seq: i, messages: msgs, out: i });
        return;
      }
      (seenHistory ? after : before).push(...msgs);
    });
    if (hasDepthPrompt) {
      inserts.push({
        depth: depthPrompt.depth,
        order: depthPrompt.order ?? PLACEMENT_ORDER_DEFAULT,
        rank: 1,
        seq: 0,
        messages: [{ role: depthPrompt.role ?? 'system', content: depthPromptText, origin: { from: 'card.depth_prompt' } }],
      });
    }
    (lore.at_depth ?? []).forEach((e, k) => {
      // §6.3 rev 5 (P4-15): an at_depth entry whose text is "" after name substitution and the prompt transforms
      // gives no message; whitespace is text. The others keep their own index k in `origin` and `seq`.
      if (depthLoreTexts[k] === '') return;
      const origin: MessageOrigin = { from: 'lore', index: k };
      if (e.id !== undefined) origin.entry = e.id;
      inserts.push({ depth: e.depth, order: e.order ?? PLACEMENT_ORDER_DEFAULT, rank: 2, seq: k, messages: [{ role: e.role ?? 'system', content: depthLoreTexts[k]!, origin }] });
    });
    const hist = historyRuns ? historyMsgs.slice(trim.historyDropped) : [];
    const n = hist.length;
    const slot = (x: Insertion): number => Math.max(0, n - x.depth);
    // §5.4 rev 7 ("all of them are placed deepest first (by their own depth), then by the order above"; was reading
    // R6-8), also for a history the budget shortened: insertions that meet at the top sort by slot, then depth (deepest
    // first), `order`, kind (block, card depth prompt, lore), document order.
    inserts.sort((a, b) => slot(a) - slot(b) || b.depth - a.depth || a.order - b.order || a.rank - b.rank || a.seq - b.seq);
    const region: Laid[] = [];
    let k = 0;
    for (let s = 0; s <= n; s++) {
      while (k < inserts.length && slot(inserts[k]!) === s) region.push(...inserts[k++]!.messages);
      if (s < n) region.push(hist[s]!);
    }
    if (loaded.historyBlock !== undefined && validBlocks[loaded.historyBlock]) return [...before, ...region, ...after];
    // AS5: without a (valid) history block the insertions go after the last sequence message that is not a trailing
    // assistant message, so a prefill stays last.
    const seq = [...before, ...after];
    let cut = seq.length;
    while (cut > 0 && seq[cut - 1]!.role === 'assistant') cut--;
    return [...seq.slice(0, cut), ...region, ...seq.slice(cut)];
  };

  // Depth insertions without a valid history block. §5.4 rev 6: "Without a valid history block, the engine reports
  // `block.depth_without_history` once per assembly whose layout (8.1 step 6) places at least one depth insertion: a
  // message from a block with a depth placement, from the card's depth prompt or from a lore `at_depth` entry. A block
  // that contributes no message (5.2, 6.1), and a depth prompt or entry that gives none (6.2, 6.3), places nothing;
  // what the budget then removes (8.3) does not change the report." A valid history block that does not run takes the
  // insertions where it stands and gives no diagnostic. The run form has no id and no path (§14). The former reading
  // R5-11 is now this text: an at_depth entry or depth prompt that is "" after substitution (§6.2, §6.3) places
  // nothing, whitespace is text, and the report is decided on the layout before the §8.3 budget.
  const anyDepth =
    outs.some((o) => o !== undefined && o.placement.position === 'depth' && !o.isHistory && (o.text !== undefined || (o.units?.length ?? 0) > 0)) ||
    hasDepthPrompt ||
    depthLoreTexts.some((t) => t !== '');
  if (anyDepth && historyBlock === undefined) {
    diags.add({
      code: 'block.depth_without_history',
      message: 'Depth placement needs a history block; the insertions go after the last sequence message before any trailing assistant messages (a prefill stays last).',
      data: { check: 'no_history_block' },
    });
  }

  // 7. Budget (§8.3, budget.ts; R6-2..R6-6, R6-8 and R6-10 are text since Preset rev 7). The limit is the host's
  // `limit_tokens` alone; without one nothing is removed (P6-9). Only the chat messages the history block lays out (the
  // target already left out, §8.2) count toward `keep_min_messages`.
  // §8.2 (Preset rev 7/8, P6-20; R6-9 superseded): the canonical list ends with the target's partial text "(its stored
  // text, as the history would render it; that text is also what it costs) as an assistant message, after layout and
  // budget"; it is counted and never removed. Rendered as a history message: the prompt transforms above (distance 0),
  // then the `names` prefix of 6.2 by the message's own speaker, else the character (persona for a user message).
  // Reading R7-6, which `names`: the valid history block's, whether or not that block runs for this generation, else
  // the default `"group"`. §8.2 says "would render": the target is never in the history, so the sentence is a
  // counterfactual and does not depend on the block running now; and §6 gives `names` its default "group" wherever no
  // value is written, with §6.2's speaker rule needing no block. Nothing says that a missing or idle history block means
  // `"none"`. (`historyNames` is undefined without a valid history block, which namePrefix reads as "group"; outside a
  // group chat that gives no prefix either way.) An invalid history block lays out nothing and places nothing, so its
  // `names` does not count. An emptied partial is still emitted ("", or "<name>: " under a prefix). Asked in the notes.
  let laid: Laid[];
  let removed: AssemblyRemoval[] = [];
  let tokens: number | undefined;
  const limit = input.budget?.limit_tokens;
  const partial: Laid | undefined = continuing
    ? { role: 'assistant', content: withPrefix(continuing, partialText!), origin: continuing.id !== undefined ? { from: 'continue', message: continuing.id } : { from: 'continue' } }
    : undefined;
  if (limit !== undefined && limit !== null) {
    const policy = budgetPolicy(preset.budget, limit, input.budget?.count);
    const res = trimToBudget({
      policy,
      historyCount: historyRuns ? historyMsgs.length : 0,
      exampleUnits: exampleUnitCount,
      render: (s) => [...render(s), ...(partial ? [partial] : [])],
    });
    laid = res.messages;
    tokens = res.tokens;
    removed = removalItems(res.removed, history);
    // §8.3/§14 rev 7 (was R6-10): a warning with no id and no path; the list emitted is the trimmed one; `data {tokens,
    // limit}` is informative. Reading R7-8: `overflow` once no unit of a kind in `trim_order` is left (budget.ts).
    if (res.overflow) {
      diags.add({
        code: 'budget.overflow',
        message: `The prompt is ${res.tokens} tokens after trimming, over the limit of ${limit}.`,
        data: { tokens: res.tokens, limit },
      });
    }
  } else {
    laid = [...render({ historyDropped: 0, examplesDropped: new Set() }), ...(partial ? [partial] : [])];
  }

  // Block records: placement, message indices, trimmed.
  laid.forEach((m, idx) => {
    const o = m.origin;
    const id = o.from === 'block' ? o.block : o.from === 'history' ? o.block : undefined;
    if (id === undefined) return;
    const i = preset.blocks.findIndex((b, j) => b.id === id && outs[j] !== undefined);
    if (i >= 0) records[i]!.messages.push(idx);
  });
  outs.forEach((o) => {
    if (!o) return;
    if (o.isHistory || o.text !== undefined || o.units !== undefined) o.record.placement = o.isHistory ? { position: 'sequence' } : o.placement;
    if (o.record.messages.length > 0) return;
    // §8.3: a block that lost all its messages is trimmed; the history block too, when it had history messages and
    // the budget removed every one of them (N-8.3-2).
    const had = o.isHistory ? historyRuns && historyMsgs.length > 0 : (o.units?.length ?? 0) > 0 || o.text !== undefined;
    if (had) o.record.reason = 'trimmed';
  });

  // Observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent: per laid message, the example
  // identity, the lore entries a block's source text carries (in text order; none when an applied override drops the
  // source, i.e. its card field has no `{{original}}`; none when the message's content is "", e.g. `keep_empty` over a
  // source of whitespace; none when the block has a `content` template that never reads `source`), or the `at_depth`
  // entry a lore message is. Known limit: a `content` that reads `source` without outputting it still lists them.
  if (obs?.layout && ent) {
    const carried = (texts: readonly string[] | undefined, entries: readonly LoreEntry[] | undefined): LoreEntry[] =>
      (entries ?? []).filter((_, k) => texts?.[k] !== undefined && texts[k] !== '');
    const readsSource = (block: string): boolean =>
      reads.some((r) => r.block === block && r.unit === 'content' && /^source(?![A-Za-z0-9_])/.test(r.path));
    const sourceLore = (i: number, content: string): LoreEntry[] => {
      if (content === '') return [];
      const b = preset.blocks[i]!;
      const rec = records[i]!;
      if (b.content !== undefined && !readsSource(b.id)) return [];
      if (rec.override === 'applied') {
        const field = b.override === 'card.system_prompt' ? card.system_prompt : card.post_history_instructions;
        if (!(field ?? '').includes('{{original}}')) return [];
      }
      const s = b.source;
      if (s === undefined) return [];
      if (s.from === 'lore') {
        const key = slotKey(s.anchor, s.outlet);
        return carried(anchorTexts.get(key), ent.anchor.get(key));
      }
      if (s.from === 'card.personality' || s.from === 'card.scenario') {
        const slot: LoreAppendSlot = s.from === 'card.personality' ? 'personality_append' : 'scenario_append';
        return joinEntries(appendTexts[slot]).trim() === '' ? [] : carried(appendTexts[slot], ent.append[slot]);
      }
      if (s.from === 'author_note' && noteText !== null) {
        const part = (slot: AuthorNoteSlot): LoreEntry[] => (joinEntries(noteSlotTexts[slot]).trim() === '' ? [] : carried(noteSlotTexts[slot], ent.note[slot]));
        return [...part('author_note_top'), ...part('author_note_bottom')];
      }
      return [];
    };
    obs.layout(
      laid.map((m): LaidDetail | undefined => {
        const o = m.origin;
        if (o.from === 'lore') return { lore: [lore.at_depth![o.index]!] };
        if (o.from !== 'block') return undefined;
        const d = exampleDetail?.get(m);
        if (d) return d;
        const i = preset.blocks.findIndex((b, j) => b.id === o.block && outs[j] !== undefined);
        const carriedLore = i >= 0 ? sourceLore(i, m.content) : [];
        return carriedLore.length > 0 ? { lore: carriedLore } : undefined;
      }),
    );
  }

  // Staged values.
  const staged: Snapshot = { chat: {}, picks: {} };
  if (level !== 'S0') {
    for (const w of writes) if (w.staged) staged.chat[w.target.split('.')[1]!] = toJson(chatBase.get(w.target.split('.')[1]!));
    for (const p of picks) staged.picks[p.key] = toJson(pickBase.get(p.key));
  }

  const ext: RpCoreAssembly = {
    options: { ...options },
    seed: seed.toString(),
    blocks: records,
    reads,
    writes,
    draws,
    picks,
    removed,
    origins: laid.map((m) => m.origin),
    snapshot,
    staged,
  };
  if (clock) ext.clock = { instant: clock.instant, zone: clock.zone, date: clock.date, time: clock.time, weekday: clock.weekday };
  if (target) ext.target = target.message.id !== undefined ? { id: target.message.id, index: target.index } : { index: target.index };
  if (tokens !== undefined) ext.tokens = tokens;
  return {
    messages: laid.map((m) => ({ role: m.role, content: m.content })),
    diagnostics: diags.list,
    extensions: { 'rp-core': ext },
  };
}
