# MORS Preset — v0 draft

`format: "mors.preset"`, `version: "0.1"`. Status: working draft, not for implementation commitments yet.
Companion documents: MORS Lore v0 (`lorebook-v0-spec.md`), MORS Trace 0.2 (`trace-v0-spec.md`).
Schema: `preset-v0.schema.json`. Example: `examples/preset-lantern.json`.

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119. "Engine" means any program that assembles
prompts from a MORS preset (a frontend, an agent harness, a test runner).

## 1. Goals and non-goals

Goals:

1. **One file, every engine.** A preset written once runs in any conforming engine, with the same prompt as the
   result. Today the same popular preset is maintained as several hand-made ports.
2. **Choices are declared, not implied.** What the user can pick, how many, and what each pick switches on, is data
   in the file, not text in a block title.
3. **Defined evaluation.** Order, branches, truthiness, randomness and errors have one meaning, with tests.
4. **State that survives swipes and branches.** Chat state written by the preset or captured from replies is
   correct for whatever history the user is looking at.
5. **Regex transforms as the community uses them today**, with a portable safety profile.
6. **Measurable.** Every decision the engine makes is recordable in MORS Trace.

Non-goals for v0:

- Text-completion / instruct templates (separate module, planned).
- Connection settings: endpoints, keys, proxies. Forbidden (section 12).
- The display rendering contract (sanitiser, style isolation) and interactive output (buttons, forks): later
  modules; v0 only fixes the security floor (section 11).
- Group chat beyond the basic variables in 7.4.
- Executable code of any kind. Not later, never (section 11, decision D-JS).

## 2. The model in one paragraph

A preset is an **ordered program of blocks** plus **declared options**, **declared state**, **capture rules** and
**transforms**. For one generation, the engine takes the inputs (card, persona, lore decisions, chat history, the
user's option selections, the state snapshot for the current history, model capabilities, the generation type, a
seed and a clock) and **assembles one canonical message list**: an array of `{role, content}`. Provider adapters
shape that list for a specific API (merging system messages, Anthropic `system`, Gemini `systemInstruction`); that
shaping is outside this spec. After the model replies and the reply is accepted, capture rules read the raw reply,
and together with the writes staged during assembly they form **one state commit** attached to that reply.

```
options + state(history) + card + persona + lore + history + model + gen + seed + clock
        │
        ▼  blocks, in evaluation order (§8)
canonical messages ──► adapter ──► model ──► reply
                                               │
                         captures + staged writes ──► commit(reply)   (§9)
                         transforms: stored / prompt / display        (§10)
```

## 3. File shape

Types are written in TypeScript notation; the JSON Schema is normative for shape, this text for meaning.

```ts
type Id = string;            // ^[a-z][a-z0-9_]{0,63}$  (usable as a path segment in expressions)
type Expr = string;          // MORS Logic expression (§7)
type Template = string;      // MORS Logic template (§7)
type Role = "system" | "user" | "assistant";
type GenerationType = "normal" | "continue" | "regenerate" | "swipe" | "impersonate" | "quiet";

type Preset = {
  format: "mors.preset";
  version: "0.1";
  id: string;                    // stable identifier chosen by the author (URL or reverse-DNS recommended)
  name: string;
  description?: string;          // Markdown, for people
  authors?: string[];
  license?: string;              // SPDX identifier or URL
  homepage?: string;
  preset_version?: string;       // the author's own version string
  requires?: Requirements;
  groups?: Group[];              // UI and editor tree; no semantics
  options?: Option[];            // what the user can choose (§4)
  variables?: Variable[];        // declared state (§9)
  blocks: Block[];               // the program (§5)
  captures?: Capture[];          // state rules over the completed reply (§9.4)
  transforms?: Transform[];      // regex transforms (§10)
  sampling?: Sampling;           // hints (§12)
  budget?: Budget;               // trimming policy (§8.3)
  native?: { [engine: string]: unknown };   // "<engine>@<version>": round-trip data, informative (§12)
  extensions?: { [key: string]: unknown };  // "<vendor>.<name>": anything else; MUST be preserved on re-export
};

type Requirements = {
  profiles?: Array<"core" | "logic" | "state" | "transforms">;   // §13; validators can also derive this
  state?: "S0" | "S1" | "S2";          // lowest state level the author supports (§9.6)
  transforms?: "portable" | "native";  // "native" if any transform is outside the portable profile (§10.4)
};

type Group = { id: Id; label: string; description?: string; parent?: Id; collapsed?: boolean };
```

Ids of options, blocks, captures and transforms share one namespace and MUST be unique across all four. Variable
names are unique per scope. Unknown top-level members MUST be preserved on re-export and otherwise ignored.

## 4. Options

Options are the user-facing choices of a preset. Engines render them as a form; the selections are host state
(per chat, per profile, or "save as default"; where they live is up to the host). The trace records the effective
values of every run.

```ts
type Option = ChoiceOption | ToggleOption | TextOption | NumberOption;

type OptionBase = {
  id: Id;
  label: string;
  description?: string;          // help text
  question?: string;             // a question shown above the control
  group?: Id;
  when?: Expr;                   // reads opt.* only; while false the option is inactive (4.3)
};

type ChoiceOption = OptionBase & {
  type: "choice";
  choices: Array<{
    value: Id;                   // what expressions compare against
    label: string;
    description?: string;
    text?: string;               // optional data text for the choice, see choice_text() in 7.5
  }>;
  min?: number;                  // fewest selections, default 1
  max?: number;                  // most selections, default 1; 0 ≤ min ≤ max ≤ choices.length
  default?: Id | Id[];           // MUST satisfy min/max; if absent: the first min choices
  separator?: string;            // joins choice_text() of several selections, default "\n\n"
  display?: "auto" | "radio" | "dropdown" | "checkboxes" | "buttons" | "list";
};

type ToggleOption = OptionBase & { type: "toggle"; default?: boolean };           // default false

type TextOption = OptionBase & {
  type: "text"; default?: string; multiline?: boolean; max_length?: number; placeholder?: string;
};

type NumberOption = OptionBase & {
  type: "number"; default?: number; minimum?: number; maximum?: number; step?: number; integer?: boolean;
};
```

### 4.1 Values

| Option | Value in expressions |
|---|---|
| choice with `max == 1` | the selected `value` (string), or `null` when nothing is selected (`min == 0`) |
| choice with `max > 1` | list of selected values, **in declaration order** (not click order) |
| toggle | `true` / `false` |
| text | string (may be empty) |
| number | number |

Because the shape of a choice value is known from `max`, validators can reject `opt.cast == 'x'` on a multi-select
choice and suggest `'x' in opt.cast`.

### 4.2 Invalid selections

If stored selections violate the declaration (too many, unknown value, out of range, wrong type), the engine MUST
fall back to the option's default for that option and report `option.invalid_selection`. Engines MUST NOT
silently truncate or reorder a selection.

### 4.3 Inactive options

An option whose `when` is false is inactive: the UI SHOULD show it disabled, and its value is `false` (toggle) or
`null` (other types) regardless of the stored selection. `when` may read other options only; cycles are invalid.

### 4.4 Block toggles

A block may carry `toggle: { default, label? }`. This declares an implicit toggle option whose id is the block's id,
placed in the block's group. The block runs only when that option is on. It exists so that "one switch per block"
presets convert without inventing a separate option for each block.

## 5. Blocks

```ts
type Block = {
  id: Id;
  title?: string;
  description?: string;          // documentation for editors; never sent to the model
  group?: Id;
  role?: Role;                   // default "system"; ignored for history sources
  content?: Template;            // text of the block (§7)
  source?: Source;               // content drawn from the card, persona, lore, history... (§6)
  placement?: Placement | PlacementSwitch;   // default { position: "sequence" }
  when?: Expr;                   // the block runs only while truthy
  on?: GenerationType[];         // default: every type
  toggle?: { default: boolean; label?: string };   // §4.4
  evaluate?: "early" | "normal" | "late";   // evaluation phase, default "normal" (§8.1)
  override?: "card.system_prompt" | "card.post_history";   // §5.3
  keep_empty?: boolean;          // default false (§5.2)
};

type Placement = {
  position: "sequence" | "depth";
  depth?: number;                // required for "depth": messages above the end of history, 0 = after the last
  order?: number;                // tie-break among insertions at the same depth, ascending, default 100
  role?: Role;                   // overrides the block role
};

type PlacementSwitch = {
  by: Id;                        // a choice option with max == 1
  cases: { [value: Id]: Placement };
  default?: Placement;           // used when the value has no case or the option is null
};
```

A block MUST have `content`, `source`, or both (a source with a wrapper, §6.1). A block with
`source: { from: "history" }` MUST NOT have `content`, and a preset has at most one history block.

### 5.1 Running a block

A block **runs** in a generation when all hold: its generation type is listed in `on` (or `on` is absent); its
toggle (if any) is on; its `when` (if any) is truthy. A block that does not run is not evaluated at all: its
`#set` statements have no effect and its random draws are not consumed. The trace records why a block did not run
(`generation_type`, `toggle_off`, `when_false`).

### 5.2 Empty blocks

After evaluation the block's output is trimmed of leading and trailing whitespace. If it is empty, the block
contributes no message (trace: `empty`), unless `keep_empty` is true. Blocks that only set variables are therefore
free: they cost no message and no tokens.

### 5.3 Card overrides

A card may carry its own system prompt and post-history instructions (Character Card V2/V3 `system_prompt`,
`post_history_instructions`). A block with `override: "card.system_prompt"` is replaced by the card's field when that
field is non-empty; same for `card.post_history`. Inside the card's text, `{{original}}` stands for the block's own
evaluated output. Without `override`, the block can't be replaced. Hosts MAY let the user turn overrides off; the
trace records `override_applied` or `override_blocked`.

### 5.4 Placement

- `sequence`: the block's message appears at its position in `blocks` (document order).
- `depth`: the message is inserted into chat history so that `depth` history messages follow it (0 = after the
  last message). A depth larger than the history puts the message at the top of the history. Depth placement requires a history block; without one the engine reports
  `block.depth_without_history` and places the message where history would be (end of the sequence).
- Several insertions at the same depth are ordered by `order` ascending, then preset blocks before lore entries,
  then document order (lore entries: the lore spec's order). Each insertion is its own message. Merging adjacent
  messages of the same role is the adapter's business, not the canonical list's.
- Messages in `sequence` after the history block come after all depth-0 insertions.
- A `PlacementSwitch` picks the placement from a single choice option (e.g. "put the planning note in the system
  prompt / before the reply").

## 6. Sources

```ts
type Source =
  | { from: "card.description" | "card.personality" | "card.scenario" | "persona.description"
          | "author_note" | "memory" }
  | { from: "examples"; separator?: string; names?: Names }   // separator precedes each example dialogue
  | { from: "history"; names?: Names }
  | { from: "lore"; anchor: LoreAnchor; outlet?: string }    // outlet required for anchor "named"
  | { from: "channel"; name: string };                       // a host-provided named channel (6.3)

type Names = "none" | "group" | "always";    // prefix "Name: " to message text; default "group" (only in groups)
type LoreAnchor = "before_character" | "after_character" | "before_examples" | "after_examples"
                | "before_scenario" | "after_scenario" | "author_note_top" | "author_note_bottom"
                | "prompt_top" | "prompt_bottom" | "before_chat" | "named";
```

### 6.1 Wrappers

A block with both `source` and `content` is a wrapper: `content` is evaluated with the variable `source` bound to the
source text (a string), e.g. `"<scenario>\n{{ source }}\n</scenario>"`. If the source text is empty, the block is
skipped without evaluating `content` (trace: `source_empty`), unless `keep_empty` is true. This replaces the common
`{{#if scenario}}…{{/if}}` idiom.

### 6.2 History and examples

`history` produces one message per chat message, with roles `user` and `assistant` (narrator or system messages
keep `system`). Prompt transforms (§10) apply here. `examples` produces the card's example dialogues as messages;
each dialogue is preceded by `separator` (if set) as a system message.

The card's depth prompt (V2 extension `depth_prompt`) and lore entries with `at_depth` placement are inserted into
history by the engine at their own depth (§5.4); the preset does not place them.

### 6.3 Lore anchors and channels

A `lore` source emits the entries the lore engine assigned to that anchor (MORS Lore §5), joined as the lore spec
says. Anchors are the ones MORS Trace uses. A lore anchor that the preset doesn't place falls back to
`after_character` (MORS Lore §4), reported as `lore.unbound_anchor`. Validators SHOULD warn when a preset places no
`before_character` / `after_character` at all.

`channel` sources are named host features that produce text for the prompt: summaries, long-term memory recalls,
tracker panels, world events. Names are free-form in v0 (`"summary"`, `"world_events"`); a registry may follow. An
unknown channel produces empty text and `source.unknown_channel` (info).

### 6.4 Name substitution in data

Text from the card, the persona, examples and lore entries is **data** (§11). The only processing applied to it is
**name substitution**: `{{char}}`, `{{user}}` (ASCII case-insensitive) and the legacy `<BOT>`, `<CHAR>`, `<USER>` are
replaced by the character and persona names; in card override fields `{{original}}` is replaced as in 5.3. Any other
`{{…}}` in data stays literal. Chat history gets no substitution at all; a greeting gets name substitution once,
when it becomes a chat message.

## 7. MORS Logic

MORS Logic is the only logic allowed in a MORS document. It is small on purpose: it always terminates, it is
deterministic given its inputs (including the seed), it has no I/O, and every read and write can be found
statically. It uses the familiar `{{ … }}` tags.

### 7.1 Tags

| Tag | Meaning |
|---|---|
| `{{ expr }}` | output the value of `expr` (7.3) |
| `{{#if expr}}` … `{{#elif expr}}` … `{{#else}}` … `{{/if}}` | conditional; only the taken branch is evaluated |
| `{{#each name in expr}}` … `{{/each}}` | loop over a list (or a map's values); `name` and `loop` are bound inside |
| `{{#set target = expr}}` | assignment |
| `{{#set target}}` … `{{/set}}` | assignment of the evaluated body, trimmed, as a string |
| `{{// comment }}` | ignored; ends at the first `}}` |
| `{{#raw}}` … `{{/raw}}` | literal text, tags inside are not interpreted |

`target` is `turn.<name>` or `chat.<name>`, optionally followed by `.<key>` segments into a declared map. Inside
`#each`, `loop.index` (0-based), `loop.first`, `loop.last` and `loop.length` are available. A literal `{{` outside
`#raw` is written `{{ '{{' }}`. A tag ends at the first `}}` that is not inside a string literal; a comment ends at
the first `}}`; `{{#raw}}` ends at the first `{{/raw}}`.

**Whitespace.** A `~` touching the braces trims whitespace on that side up to the next non-whitespace character:
`{{~ x }}`, `{{ x ~}}`, `{{~#if c~}}`. A line that contains only whitespace and tags that produce no output (`#if`,
`#elif`, `#else`, `/if`, `#each`, `/each`, inline `#set`, comments) is removed entirely, including its line break
(the "standalone line" rule). The standalone rule is applied first, then `~` trimming. Together with 5.2 this
makes `{{trim}}`-style macros unnecessary.

### 7.2 Expression grammar

```
expr     = ternary ;
ternary  = or [ "?" expr ":" expr ] ;                       (* lazy: only the chosen side is evaluated *)
or       = and { "or" and } ;                               (* short-circuit *)
and      = not { "and" not } ;                              (* short-circuit *)
not      = "not" not | cmp ;
cmp      = concat [ ( "==" | "!=" | "<" | "<=" | ">" | ">=" | "in" | "not" "in" ) concat ] ;
concat   = sum { "~" sum } ;                                (* string concatenation *)
sum      = product { ( "+" | "-" ) product } ;
product  = unary { ( "*" | "/" | "%" ) unary } ;
unary    = "-" unary | postfix ;
postfix  = primary { "." name | "[" expr "]" } ;
primary  = literal | name | call | list | "(" expr ")" ;
call     = name "(" [ expr { "," expr } ] ")" ;
list     = "[" [ expr { "," expr } ] "]" ;
literal  = string | number | "true" | "false" | "null" ;
string   = "'" { char | escape } "'" | '"' { char | escape } '"' ;
escape   = "\\" ( "\\" | "'" | '"' | "n" | "t" | "u{" hex { hex } "}" ) ;
number   = digit { digit } [ "." digit { digit } ] ;
name     = letter { letter | digit | "_" } ;               (* ASCII; case-sensitive *)
```

Comparison operators do not chain (`a < b < c` is a parse error). `and`, `or`, `not`, `in`, `true`, `false`, `null`
are reserved words.

### 7.3 Roots

Every name in an expression starts at one of these roots. An unknown root is a load-time error.

| Root | Contents | Writable |
|---|---|---|
| `opt` | option values (§4.1) | no |
| `turn` | turn variables: start at their declared default (or `null`) in every assembly, never persisted | yes |
| `chat` | chat state for the current history (§9) | yes, staged (§9.3) |
| `global` | the host's cross-chat store | no (v0) |
| `char`, `user` | character and persona names | no |
| `card` | `name`, `description`, `personality`, `scenario`, `tags` (list) | no |
| `persona` | `name`, `description`, `pronouns` (map: `subject`, `object`, `possessive`; `null` if unset) | no |
| `gen` | `type` (GenerationType), `group` (bool), `speaker` (name of the character replying) | no |
| `model` | `id`, `context` (tokens), `prefill`, `system_role`, `reasoning` (capability booleans) | no |
| `history` | `count`, `user_count`, `assistant_count`, `last_user`, `last_assistant` (text) | no |
| `time` | `date` (`YYYY-MM-DD`), `time` (`HH:MM`), `weekday`, `zone`: from the run's declared clock | no |
| `group` | `members`, `active` (lists of names) | no |
| `source` | only in wrapper blocks (6.1) | no |

A missing member of an existing root reads as `null`. Text coming from `history`, `card`, `persona` and option text
is a value like any other: it is output as is and never parsed (§11).

### 7.4 Values, truthiness and comparison

Values: `null`, booleans, numbers (IEEE-754 doubles), strings (Unicode), lists, maps (string keys).

**Falsy:** `null`, `false`, `0`, `""`, `"0"`, `"false"` (ASCII case-insensitive), empty list, empty map.
Everything else is truthy. The two strings are falsy because chat state captured from text holds strings.

**Equality** (`==`, `!=`): if both sides are numbers or *numeric strings* (`-?digits[.digits]`), they compare as
numbers; otherwise they compare by type and value, strings exactly (case-sensitive). `null == null`; `null` equals
nothing else. Lists and maps compare element by element.

**Ordering** (`<`, `<=`, `>`, `>=`): both sides must be numbers or numeric strings; otherwise the result is `false`
and `logic.type` is reported. **Membership** (`in`): `x in list` is element equality; `x in map` tests a key;
`x in string` tests a substring. **Arithmetic** works on numbers and numeric strings; anything else yields `null`
with `logic.type`. Division by zero yields `null`. `~` converts both sides to output text (7.6) and concatenates.

### 7.5 Functions

All functions are pure, except the random ones, which consume draws (7.7).

| Function | Result |
|---|---|
| `len(x)` | length of a string (code points), list or map; `0` for `null` |
| `has(x)` | `x` is truthy (alias for readability) |
| `default(x, d)` | `x` if `x` is not `null` and not `""`, else `d` (lazy) |
| `lower(s)`, `upper(s)`, `trim(s)` | string case and whitespace |
| `contains(s, t)`, `starts_with(s, t)`, `ends_with(s, t)` | string tests |
| `replace(s, a, b)` | replace every literal occurrence of `a` |
| `matches(s, pattern)` | ECMAScript regex test; `pattern` must satisfy the portable profile (§10.4) |
| `split(s, sep)`, `join(list, sep)` | |
| `number(x)` | number from a number or numeric string, else `null` |
| `text(x)` | output text of `x` (7.6) |
| `round(n, digits = 0)`, `min(…)`, `max(…)`, `abs(n)` | |
| `push(list, x)`, `remove(list, x)`, `slice(list, start, end?)`, `keys(map)`, `get(map, key, d?)` | new values; nothing is mutated; negative `slice` indices count from the end; `keys` is sorted by code point |
| `choice_label(option_id, value)` | label of a choice; `option_id` is a string literal naming a choice option |
| `choice_text(option_id)` | the `text` of the selected choices, joined by the option's `separator` |
| `random(a, b, …)` or `random(list)` | one element, uniform |
| `weighted(list, weights)` | one element, weights are non-negative numbers |
| `randint(lo, hi)` | integer in `[lo, hi]` |
| `roll(dice)` | total of dice notation `NdS`, `NdS+M`, `NdS-M` (`N ≤ 100`, `S ≤ 1000`) |
| `pick(list, key)` | an element stable for the whole chat under `key` (7.7); State profile only |

Unknown functions are load-time errors. Engines MUST NOT add unprefixed functions; experimental ones are named
`x_<vendor>_<name>` and make the preset non-portable.

### 7.6 Output

`{{ expr }}` outputs: strings as they are; numbers in shortest round-trip form without exponent for integers below
2^53 (`3`, `0.5`); `true` / `false`; `null` as nothing; lists as their items' output joined by `", "`; maps as JSON in
RFC 8785 canonical form. **Output is never parsed again**: a value that contains `{{ … }}` is output literally.

### 7.7 Randomness

Each generation has a 64-bit **seed** supplied by the engine and recorded in the trace. Random functions consume
**draws** numbered 0, 1, 2… in evaluation order; branches and blocks that are not evaluated consume nothing.

Draw `k` is `u = (x_k >> 11) / 2^53`, a number in `[0, 1)`, where `x_k` is the k-th output (0-based) of SplitMix64
(Steele, Lea, Flood 2014) seeded with `seed`: state `seed + (k + 1) * 0x9E3779B97F4A7C15` (wrapping, 64-bit) passed
through the SplitMix64 mixing function. `random` picks index `floor(u * n)`; `randint(lo, hi)` returns
`lo + floor(u * (hi - lo + 1))`; `weighted` returns the first element whose cumulative weight exceeds `u * total`;
`roll` consumes one draw per die.

`pick(list, key)` reads the reserved chat entry for `key`. If it holds a value that is still an element of `list`,
that value is returned without a draw. Otherwise one draw chooses an element, which is staged as a chat write
(§9.3) and therefore committed with the reply: the choice is stable for the rest of the chat, and a regeneration of
the reply that first made it may choose again. Keys are strings; the reserved entries are not visible as `chat.*`.

### 7.8 Errors and limits

**Load-time errors** (parse errors, unknown roots or functions, writes to read-only roots, writes to undeclared
`chat` variables, wrong `choice_label` option ids) make the block invalid. So do, in every `when` (of blocks,
options, captures and transforms) and in transform `find` / `replace` tags: calls to `random`, `weighted`,
`randint`, `roll` or `pick`, and reads of `turn`. These conditions are decided before evaluation (8.1 step 4) and
must not depend on evaluation order or consume draws. Validators MUST reject such a preset.
An engine that still runs it MUST skip every invalid block and report `logic.parse`; it MUST NOT send the raw text
of an invalid block to the model.

**Runtime problems** (type mismatches, division by zero) produce `null` or `false` as defined above and a
`logic.type` warning with the block id and source position. They never abort assembly.

**Limits** per assembly: 10,000 loop iterations in total, 10,000 random draws, nesting depth 64, 1 MiB of output per
block. Exceeding a limit is a runtime error for that block: it contributes no message, and `logic.limit` is reported.

## 8. Assembly (normative)

### 8.1 Steps

For one generation of type `T`:

1. **Options.** Resolve every option: stored selection, else default; validate (4.2); apply `when` (4.3).
2. **State snapshot.** Load chat state as of the current history (§9.6) and the read-only global store. Initialise
   every turn variable to its default or `null`.
3. **Lore.** Run lore activation (MORS Lore §6). Lore conditions may read `opt`, `chat`, `global`; never `turn`.
4. **Decide which blocks run** (5.1). This uses only options and the snapshot, so it does not depend on order.
5. **Evaluate** the running blocks in three passes: blocks with `evaluate: "early"`, then `"normal"`, then `"late"`;
   inside a pass, in document order. Each template is evaluated left to right. A `#set` is visible to everything
   evaluated after it. Sources are resolved and wrappers evaluated in the same order. Overrides (5.3) are applied
   to each block's output.
6. **Lay out** the canonical message list: sequence blocks in **document order** (not evaluation order), history at
   the history block, depth insertions per 5.4, empty blocks dropped (5.2). Placement switches are resolved from
   options. Evaluation order and layout order are independent: a block can be evaluated late (to read what other
   blocks set) and still be placed at the top.
7. **Budget** (8.3).
8. **Emit** the list and, if tracing, the trace.

A trailing `assistant` message is a **prefill**. Presets SHOULD guard prefill blocks with `when: "model.prefill"`;
an adapter that receives a trailing assistant message for a model without prefill support reports
`assembly.prefill_unsupported` and decides (drop it, or convert it); the canonical list itself is not changed.

### 8.2 Generation types

`continue` extends the last assistant message; `regenerate` and `swipe` replace or add an alternative to it;
`impersonate` asks the model to write the user's next message; `quiet` is a background generation (summaries,
agents) whose output does not become a chat message. Blocks select types with `on`; templates can read `gen.type`.
For `regenerate`, `swipe` and `continue`, the history excludes the message being replaced or extended, and the state
snapshot is the one **before** that message (its baseline, §9.6).

### 8.3 Budget

```ts
type Budget = {
  reply_tokens?: number;                         // hint for max reply length
  context_tokens?: number;                       // hint; the host's real limit wins
  history?: { keep_min_messages?: number };      // never trim below this many history messages, default 2
  trim_order?: Array<"history" | "examples">;    // default ["history", "examples"]
};
```

Token counts are the host's (tokenizer-specific). If the assembled list exceeds the host's limit, the engine removes,
in `trim_order`: the **oldest** history messages one by one (never below `keep_min_messages`), then example
dialogues whole, last first. Depth insertions keep their depth counted from the end. Lore budgets are the lore
engine's (MORS Lore). If the list is still too long, the engine reports `budget.overflow` and the host decides; the
trace lists everything removed.

## 9. State

### 9.1 Scopes

| Scope | Lifetime | Written by |
|---|---|---|
| `turn` | one assembly | templates |
| `chat` | the chat, **per history** (9.6) | templates (staged) and captures |
| `global` | the host's cross-chat store | nobody, in v0 (read-only) |

### 9.2 Declarations

```ts
type Variable = {
  name: Id;
  scope: "turn" | "chat" | "global";
  type?: "text" | "number" | "bool" | "list" | "map" | "any";   // default "any"
  default?: unknown;          // JSON value; default null
  description?: string;
};
```

`chat` variables MUST be declared; writes to undeclared ones are load-time errors. `turn` variables MAY be declared
(for defaults and lint); undeclared turn variables start as `null`. `global` declarations document dependencies on
the host store. A write whose value doesn't match the declared `type` is stored anyway and reported as `logic.type`.

### 9.3 Writes during assembly

`#set chat.x = …` is **staged**: later reads in the same assembly see the staged value, but nothing is committed
until the reply is accepted (9.5). If the generation fails, is stopped, or is `quiet` or `impersonate`, staged chat
writes are discarded. `pick` (7.7) stages its choice the same way.

### 9.4 Captures

Captures turn structured text that the model wrote into chat state.

```ts
type Capture = {
  id: Id;
  pattern: string;               // ECMAScript regex source, portable profile (§10.4)
  flags?: string;                // subset of "imsu"; matching is always global
  when?: Expr;                   // reads opt, chat (the baseline plus staged writes)
  ops: CaptureOp[];
  strip?: boolean;               // remove the matched text from the stored reply, default true
};

type CaptureOp =
  | { op: "set" | "push" | "remove" | "append"; var: string; value: string; as?: "text" | "number" | "bool" | "json" }
  | { op: "add"; var: string; value: string }                 // numeric addition
  | { op: "unset" | "pop" | "shift"; var: string }
  | { op: "merge"; var: string; value: string; key?: string } // JSON deep merge; lists of objects merged by `key`
  | { op: "patch"; var: string; value: string };              // JSON Patch, RFC 6902
```

`var` is `chat.<name>` (declared), optionally with `.<key>` segments. `value` is a **capture template**: `$0` (whole
match), `$1`…`$99`, `$<name>`, and `$$` for a literal dollar sign; nothing else is interpreted. Captured text is
data: it is never parsed as MORS Logic, now or when read later. `as` converts the text (`json` must parse; `number`
must be numeric; failures are errors). `remove` deletes every element equal to the value; `append` concatenates
text.

**Algorithm**, for each accepted assistant reply with raw completed text `R`:

1. For every capture whose `when` is truthy, in document order, find all non-overlapping matches in `R`. All
   captures read the same `R`: one rule's `strip` can never hide text from another rule.
2. Apply the operations: captures in document order, their matches in text order, each match's `ops` in listed
   order, on a working copy of chat state (baseline plus staged writes).
3. If any operation fails (type mismatch such as `push` onto a non-list or `add` to non-numeric text, invalid JSON,
   failed `patch` test), **no capture operation of this reply is applied**; staged template writes still commit.
   The engine reports `capture.error` on that reply.
4. Remove the matched text of every capture with `strip: true` (the union of the match ranges) from `R`. Then tidy:
   trailing spaces removed on affected lines, runs of three or more line breaks reduced to two, leading and trailing
   whitespace trimmed.
5. Run `stored` transforms (§10) on the result. That is the stored message.

Captures run only on completed assistant replies, never on user messages, stopped or failed generations, history
rendering, or display. A `continue` re-runs captures over the whole combined message from that message's baseline,
so nothing is applied twice. A capture whose pattern never matches in a run is recorded in the trace as
`no_match`, which is how authors find a rule the model stopped feeding.

### 9.5 Commit

When a reply is accepted, its **commit** is: the staged template writes of the assembly that produced it, followed by
the capture operations (if step 3 succeeded). The commit is attached to that reply (to that swipe, for swipes).

### 9.6 State levels

The state for a history `H = m1 … mn` is defined as: the declared defaults, then the commits of `m1 … mn` applied in
order. Manual changes a user makes to state are commits too (9.7).

- **S0, no state.** `chat` reads return declared defaults; writes and captures are ignored with
  `state.unsupported` (captured tags are still stripped).
- **S1, chat state.** State persists across turns, but the engine does not guarantee the definition above after
  swipes, regenerations, deletions or forks: writes from discarded replies may remain. Engines at S1 MUST say so.
- **S2, history-correct state.** For every history the user can reach (choosing a swipe, regenerating, deleting
  messages, forking, continuing), the snapshot used for the next generation equals the definition above. How is
  up to the engine: checkpoints per reply, or replaying commits, or recomputing.

A preset declares in `requires.state` the lowest level it supports. An engine below that level runs the preset and
reports `state.level` once per chat.

### 9.7 Edits and reprocessing

Editing a message's text **does not change its commit**. Most edits fix typos or style, and the tags that captures
read were usually stripped from the stored text, so recomputing on every edit would silently roll state back.

An S2 engine MUST offer an explicit **reprocess** action on an assistant message: it runs the captures (9.4 steps
1–3) over the message's current stored text, as edited, against that message's baseline plus the message's own
staged template writes, and **replaces the capture part** of the message's commit with the result. The template part
is kept. No text is stripped by reprocessing; the message text is not changed. If a capture fails, the old commit
stays and `capture.error` is reported. A user who wants an edit to change state writes the tag into the text (for
example `[MOOD: cheerful]`) and reprocesses. Because state is defined by replaying commits (9.6), every later
message sees the new value on the next generation.

Hosts MAY let users change chat variables directly. Such a change is recorded as a **manual commit** attached to
the message that was last when it was made, and replays like any other commit. Both actions are recorded in the
trace (`reprocess`, `manual`) with before and after values. S1 engines MAY offer either action without the replay
guarantee.

## 10. Transforms

Transforms are find-and-replace rules over message text, compatible in spirit and in most fields with the regex
scripts every major frontend ships today.

```ts
type Transform = {
  id: Id;
  name?: string;
  description?: string;
  group?: Id;
  find: string;                  // ECMAScript 2018 pattern source, no slashes; may contain {{ expr }} (10.3)
  flags?: string;                // subset of "gimsu", default "g"
  replace?: string;              // replacement template (10.3), default ""
  trim?: string[];               // literal strings removed from the matched text before substitution
  inputs: Array<"assistant" | "user" | "reasoning" | "lore">;
  effects: Array<"display" | "prompt" | "stored">;
  depth?: { min?: number; max?: number };   // message distance from the end of history, 0 = latest
  on_edit?: boolean;             // "stored": re-run when the user edits the message, default true
  enabled?: boolean;             // default true
  when?: Expr;                   // reads opt and chat; e.g. a display module bound to an option
  profile?: "portable" | "native";   // what the author claims; validators check (10.4)
};
```

### 10.1 Effects

| Effect | Runs on | Changes |
|---|---|---|
| `stored` | a message when it is created (assistant: after captures, §9.4 step 5; user: when sent), and on edit if `on_edit` | the saved message |
| `prompt` | a copy of the message's text while it is laid out as history (and lore content for input `lore`) | only what the model sees |
| `display` | a copy of the message's text when it is shown | only what the user sees |

One transform may list several effects. `depth` limits `prompt` and `display` to messages whose distance from the
end lies in `[min, max]`; a stored transform ignores `depth`. `inputs: ["reasoning"]` applies to the reasoning part
of an assistant message where the engine keeps one.

### 10.2 Order

Within one effect, transforms run in document order, each on the output of the previous one. Each transform replaces
all matches if `g` is set, else the first. Effects are independent pipelines that all start from the stored text.

### 10.3 Replacement and inputs

`replace` may contain `$0`/`$&` and `{{match}}` (whole match), `$1`…`$99`, `$<name>`, `$$`, the name tokens of 6.4,
and `{{ expr }}` output tags reading `opt`, `chat`, `global`, `char`, `user` (no control tags, no writes). Output
tags are evaluated once per message and pass, against the state for the history that ends at that message (S2) or
the current state (S1). Captured text and interpolated values are inserted literally.

`find` may contain `{{ expr }}` output tags with the same roots. Their values are inserted **as literal text**: the
engine escapes every regex metacharacter, so a value can never change the pattern's structure.

`trim` strings are removed from the matched text before it is substituted for `$0`/`{{match}}`; text outside the
match is untouched.

### 10.4 Dialect and the portable profile

Patterns use ECMAScript 2018 syntax (including named groups and lookbehind of variable length). Flags `y`, `d` and
`v` are not allowed. A pattern is **portable** when, after removing `{{ … }}` tags:

1. it is at most 1,000 UTF-16 code units long;
2. no group that contains an unbounded quantifier (`*`, `+`, `{n,}`) is itself repeated by `*`, `+` or `{m,n}`
   (no nested repetition);
3. it has at most two **broad wildcards**, and no two of them are adjacent. A broad wildcard is an unbounded
   quantifier on an atom that matches almost anything: `.`, `\s`, `\S`, `\w`, `\W`, `\d`, `\D`, `[\s\S]` and
   equivalent two-class sets, `[^]`. Narrow classes such as `[^<>]*` or `[ \t]*` don't count;
4. every bounded quantifier `{m,n}` has `n ≤ 1000000`.

Engines MUST run every transform and capture under a time budget per message; when a transform exceeds it, that
transform is skipped for that message with `transform.timeout`. A transform declared `native` (or failing the
portable checks) MAY be refused by an engine, with `transform.not_portable`. Captures MUST be portable.

Calibration (December 2026): a 685-pattern pack that passes the strictest validator a major engine ships also
passes these four rules, so packs written for that engine are portable. Rules 2–3 and the bound were adjusted to
that corpus; an earlier draft that counted every unbounded quantifier rejected a quarter of it (open question Q5).

## 11. Data is inert (security)

1. **No executable code** (decision D-JS). MORS Logic is the only logic in a MORS document. EJS, JavaScript,
   STscript and any other embedded language are not part of MORS. A conforming engine MUST NOT evaluate any
   template language other than MORS Logic in MORS content: `<% … %>` in a MORS file is literal text, even in an
   engine that evaluates EJS elsewhere. Validators report it as `foreign_template` (warning).
2. **Data is never parsed.** Card and persona text, examples, lore content, chat messages, option text values,
   chat and global state, captured text, channel text and regex captures are data: they get name substitution
   (6.4) where stated and nothing else. Template output is never parsed again (7.6).
3. **State changes only through declared channels**: `#set` in preset templates and captures. Text in a chat
   message, a card or a lore entry can't change state.
4. **Display output is untrusted HTML.** Engines MUST sanitise transform output before display: no `<script>`, no
   event-handler attributes, no `javascript:` URLs, no frames, no forms. CSS is allowed. The full rendering contract
   is a later module.
5. **Connection data is forbidden** (§12).

Why: presets, lorebooks and cards travel through hubs and chat servers and are opened casually, like documents.
They must not be programs. Code would also remove what makes the format measurable: termination, determinism,
static analysis, replay, and proofs that a conversion is equivalent.

## 12. Sampling, forbidden fields, native data, extensions

```ts
type Sampling = {
  temperature?: number; top_p?: number; top_k?: number; top_a?: number; min_p?: number;
  frequency_penalty?: number; presence_penalty?: number; repetition_penalty?: number;
  reasoning_effort?: "low" | "medium" | "high";
  stop?: string[];
};
```

Sampling values are **hints**: engines MAY ignore them, and users' own settings win. Other sampler names go to
`extensions`.

**Forbidden**: endpoints, API keys, passwords, proxy settings, account or provider identifiers. Producers MUST NOT
write them anywhere in the file (including `native` and `extensions`); importers converting from other formats MUST
drop them and report `import.connection_dropped`.

**`native`** holds data for round-tripping a specific engine, keyed `"<engine>@<version>"` (e.g.
`"sillytavern@1.13"`). It is informative: no conformance behaviour depends on it.

**`extensions`** holds anything else, keyed `"<vendor>.<name>"`. Engines MUST preserve unknown extensions on
re-export.

## 13. Conformance profiles

| Profile | An engine must implement |
|---|---|
| **Core** | options (all types, cardinality, `when`, block toggles); blocks with `sequence` and `depth` placement and placement switches; all sources; `when`, `on`, overrides, `keep_empty`; templates with output tags, `#if`, comments, `#raw`, whitespace rules; all non-random functions; budget; name substitution; §11 |
| **Logic** | Core + `#set` on `turn`, `#each`, evaluation phases, `random`, `weighted`, `randint`, `roll` with the specified draws |
| **State** | Logic + `chat` variables, staged writes, captures, `pick`, and a declared level S1 or S2 |
| **Transforms** | the transform module with portable patterns; `native` patterns optional |

An engine states what it implements, e.g. "MORS Preset 0.1: Core, Logic, State (S2), Transforms (portable)". A
preset's `requires.profiles` lists what it uses; validators derive it if absent.

## 14. Diagnostics

| Code | Level | When |
|---|---|---|
| `preset.invalid` | error | schema violation |
| `logic.parse` | error | load-time template or expression error (7.8); the block is skipped |
| `logic.type` | warning | runtime type problem (7.4, 9.2) |
| `logic.limit` | error | a limit in 7.8 exceeded; the block contributes nothing |
| `option.invalid_selection` | warning | 4.2 |
| `block.depth_without_history` | warning | 5.4 |
| `lore.unbound_anchor` | warning | 6.3 |
| `source.unknown_channel` | info | 6.3 |
| `assembly.prefill_unsupported` | warning | 8.1 |
| `budget.overflow` | warning | 8.3 |
| `state.unsupported`, `state.level` | warning | 9.6 |
| `capture.error` | error | 9.4 step 3 |
| `transform.timeout` | warning | 10.4 |
| `transform.not_portable` | warning | 10.4 |
| `foreign_template` | warning | 11 |
| `import.connection_dropped` | info | 12 |

Diagnostics carry the block, option, capture or transform id and, for templates, a source position.

## 15. Trace (reserved for MORS Trace 0.3)

The assembly stage of a trace records, per run: the effective option values; the seed and clock; for each block,
whether it ran and if not why (`generation_type`, `toggle_off`, `when_false`, `source_empty`, `empty`,
`override_applied`, `trimmed`), the message index it produced and its tokens; every variable read and write with
values; every random draw (index, function, result). The commit stage records, per reply: captures with their
matches and operations, `no_match` rules, the commit, and the transforms applied per effect. The shapes will be
added to the trace schema in 0.3.

## 16. Converting existing presets (informative)

Patterns seen across popular presets and how they map. A converter SHOULD prove **assembly equivalence**: for the
defaults and a sample of option combinations, the source engine's prompt and the MORS prompt are the same message
list. It MUST report every construct it inferred or could not convert.

| Source pattern | MORS |
|---|---|
| mutually exclusive toggle blocks under a "pick one" header | one `choice` option + `when: opt.x == '…'` on each block; headers become `groups` |
| "pick up to N" headers | `choice` with `min`/`max` |
| a block that flags a module with a variable, plus a block that clears all flags every turn | `#set turn.flag = true`; the clearing block is deleted (turn variables reset by definition) |
| declared preset variables (select, switch, text, multi-select joined by a separator) | `choice`, `toggle`, `text`; inserted option text via `choice_text()` |
| `{{#if}}`, `{{if::…}}`, comparison macros | `#if` with expressions |
| stable random per chat (per-call-site pick, guard variables, per-option keys) | `pick(list, key)` |
| a variable holding a whole paragraph built by a block-level setvar | `{{#set turn.x}}…{{/set}}` |
| state the model re-writes in every reply, with older copies stripped from the prompt | keep as is: `prompt` transforms with `depth.min`; or move to captures |
| tags in replies that drive state (`[TAG: value]`, hooks, events) | `captures` |
| a choice that moves a block (role / position) | `PlacementSwitch` |
| a literal `{{name}}` the source engine left alone | `{{#raw}}` |
| comments and readmes inside prompts | `description` fields |
| EJS / JavaScript | translate the expressible subset (variables, conditions, comparisons, loops over lists); refuse the rest |
| regex scripts | `transforms`, mapped by Annex A |

## Annex A. Transform stages in existing engines (informative)

Compiled from each engine's documentation and exported files, December 2026. Corrections welcome from maintainers.

| MORS | SillyTavern | Lumiverse | Marinara Engine | Tavo |
|---|---|---|---|---|
| input `assistant` | placement AI output | `ai_output` | AI Output | Character Messages |
| input `user` | placement user input | `user_input` | User Input | User Messages |
| input `reasoning` | placement reasoning | reasoning | — | Chain of Thought |
| input `lore` | placement world info | world info | — | Lorebook |
| effect `display` | "markdown only" | target `display` | apply mode Only Display | On Display |
| effect `prompt` | "prompt only" | target `prompt` | apply mode Only Prompt | On Send |
| effects `display` + `prompt` | — | targets `display`, `prompt` | apply mode Both | On Send and Display |
| effect `stored` | neither flag set | target `response` | — | On Receive / Receive and Rewrite (unclear which) |
| `depth` | min/max depth | `min_depth`/`max_depth` | Depth Range | — |
| `{{ }}` in `find` (escaped) | "substitute regex: escaped" | bounded inputs | macros in pattern | replace parameter "escape" (unclear) |

Lumiverse's `memory` input (text written to long-term memory) has no MORS equivalent yet.

## Open questions

- ~~**Q1. Syntax.**~~ **Decided (2026-12-22): `{{ … }}`** with the formal grammar of §7, because preset authors
  already write it in every engine. A Jinja subset is not pursued.
- ~~**Q2. Truthiness of `"0"` and `"false"`.**~~ **Decided (2026-12-22): falsy**, as in 7.4. Captured state is text,
  and `"0"` / `"false"` must test false. Engines that treat every non-empty string as true need a conformance fix.
- ~~**Q3. Global writes.**~~ **Decided (2026-12-22): read-only in v0.** Global state can't follow a chat's history
  (a swipe in one chat can't roll back another chat), so presets don't write it. Revisit only with a concrete need.
- ~~**Q4. Message edits.**~~ **Decided (2026-12-22): edits keep the commit; S2 engines offer an explicit reprocess
  action and manual commits** (9.7).
- **Q5. Portable regex limits.** Calibrated on one 685-pattern pack (10.4). Needs the engine's own validator
  source and more packs; and a decision on the 20% of patterns in typical unported packs that fail, mostly nested
  repetition (keep them as `native`, or relax).
- **Q6. Block toggles share the option namespace** (4.4). Simple; a separate `blocks.*` root is the alternative.
- **Q7. Interactive output and display contract.** Buttons, drafts, forks and the sanitiser profile: next modules.
- **Q8. Instruct / text completion module.** Planned (decided 22.12: chat messages only in v0).
