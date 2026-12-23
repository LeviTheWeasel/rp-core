// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Types of a MORS Preset 0.1 file (spec §3–§13, vendored at test/fixtures/mors/spec/preset/0.1/spec.md) and the
// run-time types the loader and the option resolver hand to the rest of the module (lead's note D-269, D-271, D-273).
// Revision 7d8c3aa: choice `max` defaults to `max(1, min)` (§4; N-4-1); invalid-selection reasons use the §4.2
// names (N-4-2); `PROFILES` orders the §13 profiles the loader derives (W7).
// The JSON Schema (`schema-0.1.json`, checked by `schema.ts`) is normative for shape; these types follow it,
// so a document that passed the schema can be read through them. Optional members keep the spec's defaults in
// comments; nothing here applies a default.

// ---------------------------------------------------------------------------------------------------- JSON

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

// ---------------------------------------------------------------------------------------------------- §3

/** `^[a-z][a-z0-9_]{0,63}$`. */
export type Id = string;
/** A MORS Logic expression (§7). */
export type Expr = string;
/** A MORS Logic template (§7). */
export type Template = string;
export type Role = 'system' | 'user' | 'assistant';
export type GenerationType = 'normal' | 'continue' | 'regenerate' | 'swipe' | 'impersonate' | 'quiet';

export const ROLES: readonly Role[] = ['system', 'user', 'assistant'];
export const GENERATION_TYPES: readonly GenerationType[] = ['normal', 'continue', 'regenerate', 'swipe', 'impersonate', 'quiet'];

export type Preset = {
  format: 'mors.preset';
  version: '0.1';
  id: string;
  name: string;
  description?: string;
  authors?: string[];
  license?: string;
  homepage?: string;
  preset_version?: string;
  requires?: Requirements;
  groups?: Group[];
  options?: Option[];
  variables?: Variable[];
  blocks: Block[];
  captures?: Capture[];
  transforms?: Transform[];
  sampling?: Sampling;
  /** Hints for the adapter that sends the message list to a model API (§12, revision 4); never read by assembly. */
  delivery?: Delivery;
  budget?: Budget;
  /** `"<engine>@<version>"` → round-trip data; informative (§12). */
  native?: { [engine: string]: unknown };
  /** `"<vendor>.<name>"` → anything; preserved on re-export (§12). */
  extensions?: { [key: string]: unknown };
  /** Unknown top-level members are allowed by the schema, preserved on re-export and otherwise ignored (§3). */
  [unknown: string]: unknown;
};

export type Profile = 'core' | 'logic' | 'state' | 'transforms';
export type StateLevel = 'S0' | 'S1' | 'S2';

export type Requirements = {
  profiles?: Profile[];
  state?: StateLevel;
  transforms?: 'portable' | 'native';
};

export type Group = { id: Id; label: string; description?: string; parent?: Id; collapsed?: boolean };

// ---------------------------------------------------------------------------------------------------- §4

export type OptionBase = {
  id: Id;
  label: string;
  description?: string;
  question?: string;
  group?: Id;
  /** Reads `opt.*` only; while false the option is inactive (§4.3). */
  when?: Expr;
};

export type Choice = {
  value: Id;
  label: string;
  description?: string;
  /** Data text for `choice_text()` (§7.5). */
  text?: string;
};

export type ChoiceDisplay = 'auto' | 'radio' | 'dropdown' | 'checkboxes' | 'buttons' | 'list';

export type ChoiceOption = OptionBase & {
  type: 'choice';
  choices: Choice[];
  /** Fewest selections, default 1. */
  min?: number;
  /** Most selections, default `max(1, min)` (§4; N-4-1). */
  max?: number;
  /** Must satisfy min/max; absent → the first `min` choices. */
  default?: Id | Id[];
  /** Joins `choice_text()` of several selections, default "\n\n". */
  separator?: string;
  display?: ChoiceDisplay;
};

/** Default `false`. */
export type ToggleOption = OptionBase & { type: 'toggle'; default?: boolean };

export type TextOption = OptionBase & {
  type: 'text';
  default?: string;
  multiline?: boolean;
  /** In code points (§4). */
  max_length?: number;
  placeholder?: string;
};

export type NumberOption = OptionBase & {
  type: 'number';
  default?: number;
  minimum?: number;
  maximum?: number;
  step?: number;
  integer?: boolean;
};

export type Option = ChoiceOption | ToggleOption | TextOption | NumberOption;
export type OptionType = Option['type'];

/** Spec defaults of a choice option's cardinality (§4): `min` 1; `max` defaults to `max(1, min)` (options.ts choiceBounds). */
export const CHOICE_MIN_DEFAULT = 1;
export const CHOICE_SEPARATOR_DEFAULT = '\n\n';

// ---------------------------------------------------------------------------------------------------- §5

export type Placement = {
  position: 'sequence' | 'depth';
  /** Required for "depth": history messages that follow the insertion, 0 = after the last. */
  depth?: number;
  /** Tie-break among insertions at the same depth, ascending, default 100. */
  order?: number;
  /** Overrides the block role. */
  role?: Role;
};

export type PlacementSwitch = {
  /** A choice option with `max == 1`. */
  by: Id;
  cases: { [value: Id]: Placement };
  /** Used when the value has no case or the option is null. */
  default?: Placement;
};

export const PLACEMENT_ORDER_DEFAULT = 100;

export type BlockToggle = { default: boolean; label?: string };
export type EvaluatePhase = 'early' | 'normal' | 'late';
export type OverrideTarget = 'card.system_prompt' | 'card.post_history';

export type Block = {
  id: Id;
  title?: string;
  description?: string;
  group?: Id;
  /** Default "system"; ignored for history sources. */
  role?: Role;
  content?: Template;
  source?: Source;
  /** Default `{ position: "sequence" }`. */
  placement?: Placement | PlacementSwitch;
  when?: Expr;
  /** Default: every type. */
  on?: GenerationType[];
  toggle?: BlockToggle;
  /** Default "normal" (§8.1). */
  evaluate?: EvaluatePhase;
  override?: OverrideTarget;
  /** Default false (§5.2). */
  keep_empty?: boolean;
};

// ---------------------------------------------------------------------------------------------------- §6

export type Names = 'none' | 'group' | 'always';
export type LoreAnchor =
  | 'before_character'
  | 'after_character'
  | 'before_examples'
  | 'after_examples'
  | 'before_scenario'
  | 'after_scenario'
  | 'author_note_top'
  | 'author_note_bottom'
  | 'prompt_top'
  | 'prompt_bottom'
  | 'before_chat'
  | 'named';

export const LORE_ANCHORS: readonly LoreAnchor[] = [
  'before_character',
  'after_character',
  'before_examples',
  'after_examples',
  'before_scenario',
  'after_scenario',
  'author_note_top',
  'author_note_bottom',
  'prompt_top',
  'prompt_bottom',
  'before_chat',
  'named',
];

/**
 * Lore slots that no block places: their text is appended to the card's personality or scenario field before the
 * `card.*` sources and roots read it (§6.3, MORS 01fa16b). They are MORS Lore / Trace slots, not `LoreAnchor`s.
 */
export type LoreAppendSlot = 'personality_append' | 'scenario_append';
export const LORE_APPEND_SLOTS: readonly LoreAppendSlot[] = ['personality_append', 'scenario_append'];

/** The Author's Note slots: delivered with the `author_note` source, dropped when the host leaves the note out (§6.3). */
export const AUTHOR_NOTE_SLOTS = ['author_note_top', 'author_note_bottom'] as const;
export type AuthorNoteSlot = (typeof AUTHOR_NOTE_SLOTS)[number];

/**
 * The order of the slots in a host's `anchors` map, for the prompt-transform batch and for fallbacks: the `LoreAnchor`
 * list without `named`, then the append slots. Named outlets follow by code point, then at-depth entries.
 */
export const LORE_SLOT_ORDER: readonly (Exclude<LoreAnchor, 'named'> | LoreAppendSlot)[] = [
  ...LORE_ANCHORS.filter((a): a is Exclude<LoreAnchor, 'named'> => a !== 'named'),
  ...LORE_APPEND_SLOTS,
];

/**
 * Where an unplaced ordinary slot falls back (MORS Lore §5.1, §4.2; §6.3): `after_character` if it is placed, else
 * `before_character` if it is placed, else nowhere (`null`: the entries are dropped). Shared by the preset assembly
 * and the Lore case adapter, so the two cannot drift.
 */
export const loreFallbackSlot = (placed: (slot: 'after_character' | 'before_character') => boolean): 'after_character' | 'before_character' | null =>
  placed('after_character') ? 'after_character' : placed('before_character') ? 'before_character' : null;

export type PlainSourceName = 'card.description' | 'card.personality' | 'card.scenario' | 'persona.description' | 'author_note' | 'memory';

export type PlainSource = { from: PlainSourceName };
export type ExamplesSource = { from: 'examples'; separator?: string; names?: Names };
export type HistorySource = { from: 'history'; names?: Names };
/** `outlet` is required for anchor "named" and forbidden otherwise (schema). */
export type LoreSource = { from: 'lore'; anchor: LoreAnchor; outlet?: string };
export type ChannelSource = { from: 'channel'; name: string };
export type Source = PlainSource | ExamplesSource | HistorySource | LoreSource | ChannelSource;
export type SourceFrom = Source['from'];

// ---------------------------------------------------------------------------------------------------- §9

export type VariableScope = 'turn' | 'chat' | 'global';
export type VariableType = 'text' | 'number' | 'bool' | 'list' | 'map' | 'any';

export type Variable = {
  name: Id;
  scope: VariableScope;
  /** Default "any". */
  type?: VariableType;
  /** JSON value; default null. */
  default?: JsonValue;
  description?: string;
};

export type CaptureConversion = 'text' | 'number' | 'bool' | 'json';

/** §9.4: `as` is allowed on `set`, `push` and `remove` only; `append` takes text and `add` a number (N-9.4-4). */
export type CaptureOp =
  | { op: 'set' | 'push' | 'remove'; var: string; value: string; as?: CaptureConversion }
  | { op: 'append' | 'add'; var: string; value: string }
  | { op: 'unset' | 'pop' | 'shift'; var: string }
  | { op: 'merge'; var: string; value: string; key?: string }
  | { op: 'patch'; var: string; value: string };

export type CaptureOpName = CaptureOp['op'];

export type Capture = {
  id: Id;
  /** ECMAScript regex source, portable profile (§10.4). */
  pattern: string;
  /** Subset of "imsu"; matching is always global. */
  flags?: string;
  when?: Expr;
  ops: CaptureOp[];
  /** Default true. */
  strip?: boolean;
};

// ---------------------------------------------------------------------------------------------------- §10

export type TransformInput = 'assistant' | 'user' | 'reasoning' | 'lore';
export type TransformEffect = 'display' | 'prompt' | 'stored';

export type Transform = {
  id: Id;
  name?: string;
  description?: string;
  group?: Id;
  find: string;
  /** Subset of "gimsu", default "g". */
  flags?: string;
  /** Default "". */
  replace?: string;
  trim?: string[];
  inputs: TransformInput[];
  effects: TransformEffect[];
  depth?: { min?: number; max?: number };
  /** Default true. */
  on_edit?: boolean;
  /** Default true. */
  enabled?: boolean;
  when?: Expr;
  profile?: 'portable' | 'native';
};

// ---------------------------------------------------------------------------------------------------- §8.3, §12

export type Budget = {
  reply_tokens?: number;
  context_tokens?: number;
  /** `keep_min_messages` default 2. */
  history?: { keep_min_messages?: number };
  /** Default ["history", "examples"]. */
  trim_order?: Array<'history' | 'examples'>;
};

export type Sampling = {
  temperature?: number;
  top_p?: number;
  top_k?: number;
  top_a?: number;
  min_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  repetition_penalty?: number;
  /** Revision 4 adds `auto`, `min` and `max` (§12). A hint; assembly never reads it. */
  reasoning_effort?: 'auto' | 'min' | 'low' | 'medium' | 'high' | 'max';
  /** Logit bias as text, never token ids; `value` from −100 to 100 (§12, revision 4). A hint; assembly never reads it. */
  bias?: Array<{ text: string; value: number }>;
  stop?: string[];
};

/**
 * Delivery hints (§12, revision 4): how an adapter may send the assembled list to a model API. They never change the
 * canonical message list, so rp-core accepts and keeps them (the loaded preset is the document as written) and the
 * assembly ignores them. Both default to false.
 */
export type Delivery = {
  merge_system_messages?: boolean;
  names_field?: boolean;
};

// ---------------------------------------------------------------------------------------------------- run time

/**
 * An option declaration as the resolver sees it: the explicit options in declaration order, then one implicit
 * toggle per block that has `toggle` (§4.4), in block order. A block toggle's option is synthesised
 * (`type: "toggle"`, the block's id, group and toggle default) and carries `blockToggle: true`.
 */
export type OptionDecl = {
  id: Id;
  option: Option;
  /** JSON pointer of the declaration: `/options/3` or `/blocks/7` (the block that carries the toggle). */
  path: string;
  blockToggle: boolean;
};

/**
 * The value of an option in expressions (§4.1): a choice with `max == 1` → its value or null; a choice with
 * `max > 1` → the selected values in declaration order; toggle → boolean; text → string; number → number.
 * Inactive options read `false` (toggle) or `null` (§4.3).
 */
export type OptionValue = null | boolean | number | string | readonly string[];

/** Effective option values by id, options first then block toggles. */
export type OptionValues = Readonly<Record<string, OptionValue>>;

/** Stored selections as the host keeps them, by option id. A missing id means "nothing stored". */
export type Selections = Readonly<Record<string, unknown>>;

/** Why a stored selection was refused: the reason names of §4.2 (N-4-2). */
export type InvalidSelectionReason =
  | 'type' // the wrong shape (a list for a single choice, a string for a multi choice, a string for a toggle, …)
  | 'unknown' // a choice value the option doesn't declare
  | 'duplicate' // the same value twice in a multi choice
  | 'count' // fewer than min or more than max selections
  | 'range'; // a number outside minimum/maximum, a non-integer for an integer option (rp-core reading), text over max_length

/** The §13 profiles in their canonical order (Core, Logic, State, Transforms). */
export const PROFILES: readonly Profile[] = ['core', 'logic', 'state', 'transforms'];
