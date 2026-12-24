# MORS Preset 0.1 — draft

`format: "mors.preset"`, `version: "0.1"`. Status: working draft, not for implementation commitments yet. Revision 8,
2026-12-24: the sentences that MORS Trace 0.3 needs (see the changelog).
Companion documents: [MORS Lore 0.1](../../lore/0.1/spec.md), [MORS Trace 0.2](../../trace/0.2/spec.md), and the
[MORS Trace 0.3](../../trace/0.3/spec.md) draft (§15).
Schema: [`schemas/preset/0.1/schema.json`](../../../schemas/preset/0.1/schema.json).
Example: [`examples/preset/lantern.json`](../../../examples/preset/lantern.json).
Decision records: [`decisions/`](../../../decisions/).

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

Non-goals for 0.1:

- Text-completion / instruct templates (separate module, planned).
- Connection settings: endpoints, keys, proxies. Forbidden (section 12).
- The display rendering contract (sanitiser, style isolation) and interactive output (buttons, forks): later
  modules; 0.1 only fixes the security floor (section 11).
- Group chat beyond the basic `group` root in 7.3.
- Executable code of any kind. Not later, never (section 11, decision D-JS).

## 2. The model in one paragraph

A preset is an **ordered program of blocks** plus **declared options**, **declared state**, **capture rules** and
**transforms**. For one generation, the engine takes the inputs (card, persona, lore decisions, chat history, the
user's option selections, the state snapshot for the current history, model capabilities, the generation type, a
seed and a clock) and **assembles one canonical message list**: an array of `{role, content}`. Provider adapters
shape that list for a specific API (merging system messages, Anthropic `system`, Gemini `systemInstruction`); that
shaping is outside this spec, apart from the hints a preset may give in `delivery` (§12). After the model replies and
the reply is accepted, capture rules read the raw reply, and together with the writes staged during assembly they
form **one state commit** attached to that reply.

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
  $schema?: string;              // the URL of this schema, for editors; engines ignore it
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
  delivery?: Delivery;           // hints for the adapter that sends the message list (§12)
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

Ids of options, blocks, captures and transforms share one namespace and MUST be unique across all four. Of two items
that share an id, the later is the one that comes later in the order options, blocks, captures, transforms (each
array in its own order); a block skipped as the later of two sharing an id declares no toggle option (4.4). Variable
names are unique per scope. Choice `value`s are unique within an option. Group ids are unique among groups (a
namespace of their own); every `group` and `parent` names a declared group, and parents form a tree. The schema
allows no members it does not define, at the top level as everywhere else: an app's own data goes in `native` or
`extensions` (§12), so a misspelt member is a schema violation instead of being ignored.

**Static checks.** Rules of §3–§10 that the schema can't express (the namespaces above, choice ranges and defaults,
placement switches, one block per source, declared capture variables, option cycles, pattern validity) are static
checks. A violation is `preset.invalid` (§14) naming the check; 7.8 says what an engine that still runs the preset
skips.

Tools that detect file kinds by shape SHOULD check `format` first: a MORS preset carries `name` and `description`
and can look like a minimal character card.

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
  max?: number;                  // most selections, default max(1, min); 0 ≤ min ≤ max ≤ choices.length, max ≥ 1
  default?: Id | Id[];           // a value or a list of values; MUST satisfy min/max; if absent: the first min choices
  separator?: string;            // joins choice_text() of several selections, default "\n\n"
  display?: "auto" | "radio" | "dropdown" | "checkboxes" | "buttons" | "list";
};

type ToggleOption = OptionBase & { type: "toggle"; default?: boolean };           // default false

type TextOption = OptionBase & {
  type: "text"; default?: string; multiline?: boolean; max_length?: number; placeholder?: string;   // max_length in code points
};

type NumberOption = OptionBase & {
  type: "number"; default?: number; minimum?: number; maximum?: number; step?: number; integer?: boolean;
};
```

**Implicit defaults.** Toggle `false`; text `""`; number `minimum` if declared, else `0`; choice the first `min`
choices. An option whose implicit default would violate its own declaration (a range, `integer`) MUST declare
`default` (a missing one is `preset.invalid`, check `option_default`); an engine that runs such a preset anyway uses
the implicit default as it is. A declared range with no allowed value (`minimum > maximum`, or `integer` with no
integer in range) is invalid (`number_range`); its default is then not checked against it. `step` is a hint for the
user interface and does not constrain values.

### 4.1 Values

| Option | Value in expressions |
|---|---|
| choice with `max == 1` | the selected `value` (string), or `null` when nothing is selected (`min == 0`) |
| choice with `max > 1` | list of selected values, **in declaration order** (not click order) |
| toggle | `true` / `false` |
| text | string (may be empty) |
| number | number |

Because the shape of a choice value is known from `max`, validators warn (`logic.type`, at the operator) on `==` or
`!=` between a multi-select `opt.<id>` and a string literal, on either side, and suggest `'x' in opt.<id>`:
`opt.cast == 'x'` is never true when `cast` allows several selections. A choice option is multi-select when its `max`
(declared, or the default `max(1, min)`) is above 1, whether or not the option is valid.

### 4.2 Invalid selections

If a stored selection violates the declaration, the engine MUST fall back to the option's default for that option
and report `option.invalid_selection` with the reason: too many or too few (`count`), a duplicate (`duplicate`), an
unknown value (`unknown`), out of range, not an integer where `integer` is set, or longer than `max_length`
(`range`), or the wrong shape (`type`: a stored
selection has the value's shape of 4.1, one value or `null` when `max` is 1, a list otherwise). Engines MUST NOT
repair an invalid selection, for example by truncating it. The value of a valid multi-select is always in
declaration order (4.1), without a diagnostic.

An inactive option's stored selection is not validated. Selections for undeclared ids are ignored.

### 4.3 Inactive options

An option whose `when` is false is inactive: the UI SHOULD show it disabled, and its value is `false` (toggle) or
`null` (other types) regardless of the stored selection.

Options are resolved in dependency order. An option `when` reads other options only as `opt.<id>`; any other use
of `opt` (a computed member `opt[x]`, or `opt` alone, as in `len(opt)`) is a load error, because the order must be
known before anything runs. It points at the token after `opt` (just after `opt` when `opt` ends the expression);
each such use is one error. Parentheses around `opt` do not change what it is: `(opt).a` reads `opt.a`, and `(opt)`
alone is a bare use. An option `when` sees the effective values of the options it reads, inactive ones included. The
graph of these reads MUST be acyclic: a cycle is `preset.invalid`, and every option on it is inactive. Run-time
problems in an option `when` are reported as in 7.8, with the option id.

### 4.4 Block toggles

A block may carry `toggle: { default, label? }`. This declares an implicit toggle option whose id is the block's id,
placed in the block's group; the block and its toggle option count as one item for the id rules of §3, so the shared
id is not a duplicate (an option declared with the same id still is, `duplicate_id`). The block runs only when that
option is on. It exists so that "one switch per block" presets convert without inventing a separate option for each
block.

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
  depth?: number;                // required for, and only allowed with, "depth": messages after it, 0 = after the last
  order?: number;                // tie-break among insertions at the same depth, ascending, default 100
  role?: Role;                   // overrides the block role
};

type PlacementSwitch = {
  by: Id;                        // a choice option with max == 1
  cases: { [value: Id]: Placement };
  default?: Placement;           // used when the value has no case or the option is null; absent: sequence
};
```

A block MUST have `content`, `source`, or both (a source with a wrapper, §6.1). A block with
`source: { from: "history" }` MUST NOT have `content`.

**Each source is placed by at most one block.** A block's source is its `source.from`, together with `anchor` and
`outlet` for `lore` and `name` for `channel` (`separator` and `names` don't count). A preset has at most one block per
source, so at most one history block and at most one examples block. A block whose source is the same as an earlier
block's is invalid and skipped (7.8), whether or not either of them runs: `preset.invalid` with the check
`history_blocks` for an extra history block, and `duplicate_source` for any other source.

### 5.1 Running a block

A block **runs** in a generation when all hold: its generation type is listed in `on` (or `on` is absent); its
toggle (if any) is on; its `when` (if any) is truthy. A block that does not run is not evaluated at all: its
`#set` statements have no effect and its random draws are not consumed. The trace records why a block did not run
(`generation_type`, `toggle_off`, `when_false`, or `invalid` for a block skipped as invalid, 7.8: a load error, a
repeated id or a repeated source). When several apply, it records the first of `invalid`, `generation_type`,
`toggle_off`, `when_false`, and the conditions after the first that applies are not decided: an invalid block never
runs, whatever its conditions say, and a block that its generation type or its toggle stops does not evaluate its
`when`, so it reads nothing and reports nothing.

### 5.2 Empty blocks

After evaluation the block's output is trimmed of leading and trailing whitespace (whitespace is what ECMAScript
`String.prototype.trim` removes, here and everywhere in this spec). If it is empty, the block contributes no message
(trace: `empty`), unless `keep_empty` is true. Blocks that only set variables are therefore free: they cost no message
and no tokens.

A block has one trace reason. When several apply, it records the first of: `limit`, `trimmed`, `source_empty`,
`empty`, `override_applied` / `override_blocked`.

### 5.3 Card overrides

A card may carry its own system prompt and post-history instructions (Character Card V2/V3 `system_prompt`,
`post_history_instructions`). A block with `override: "card.system_prompt"` (or `card.post_history`) is replaced by
the card's field when that field is a non-empty string:

- An override applies only to a block that runs. After the block's output is computed and trimmed (even when it is
  empty, including `source_empty`), the message text is the card field after name substitution (6.4), with every
  exact, case-sensitive `{{original}}` replaced by that output. Other spellings (`{{ original }}`) stay literal like
  any other `{{…}}` in data. The result is trimmed and subject to 5.2.
- An override on an `examples` block replaces its whole list with one message; `{{original}}` is the contents of
  the messages the examples block would emit (separators and name prefixes included), joined by `"\n"`. The history
  block can't be overridden: `override` on it is ignored, and validators warn (`block.override_ignored`), once for
  each block with a `history` source that carries `override`, an extra history block included.
- Without `override`, the block can't be replaced. Hosts MAY let the user turn overrides off. The trace records
  `override_applied` or `override_blocked` as the block's reason.

### 5.4 Placement

- `sequence`: the block's message appears at its position in `blocks` (document order).
- `depth`: the message is inserted into chat history so that `depth` history messages follow it (0 = after the
  last message).
- **Order at one depth**: by `order` ascending (lore entries and the card's depth prompt use their own `order`,
  default 100); ties: preset blocks, then the card's depth prompt, then lore entries; then document order (lore: the
  lore engine's order). Each insertion is its own message; merging adjacent messages of the same role is the
  adapter's business, not the canonical list's.
- **At the top of the history**: insertions whose depth exceeds the number of history messages go to the top of the
  history, where those whose depth equals it stand too; all of them are placed deepest first (by their own depth),
  then by the order above.
- **No running history block**: depth insertions are placed as one run, deepest first and then in the order above,
  where the history block stands (a valid history block that does not run), or, without a valid history block,
  after the last sequence message that is not a trailing assistant message (so a prefill stays last). An invalid
  history block counts as absent. Without a valid history block, the engine reports `block.depth_without_history`
  once per assembly whose layout (8.1 step 6) places at least one depth insertion: a message from a block with a
  depth placement, from the card's depth prompt or from a lore `at_depth` entry. A block that contributes no message
  (5.2, 6.1), and a depth prompt or entry that gives none (6.2, 6.3), places nothing; what the budget then removes
  (8.3) does not change the report.
- Messages in `sequence` after the history block come after all depth-0 insertions.
- A `PlacementSwitch` picks the placement from a single choice option (e.g. "put the planning note in the system
  prompt / before the reply"). Its `by` MUST name a choice option whose `max` is 1, and each key of `cases` MUST be
  one of that option's values; a violation is `preset.invalid` (`placement_switch`), one for the `by` and one for
  each key that is not a value (keys are checked only when `by` is a single choice). A switch whose `by` is not a
  single choice uses its `default` (7.8); a key that is not a value never matches. Without a matching case and
  without `default`, the block is placed in `sequence`.

## 6. Sources

```ts
type Source =
  | { from: "card.description" | "card.personality" | "card.scenario" | "persona.description"
          | "author_note" | "memory" }
  | { from: "examples"; separator?: string; names?: Names }   // separator precedes each example dialogue
  | { from: "history"; names?: Names }
  | { from: "lore"; anchor: LoreAnchor; outlet?: string }    // outlet required for, and only allowed with, "named"
  | { from: "channel"; name: string };                       // a host-provided named channel (6.3)

type Names = "none" | "group" | "always";    // prefix "Name: " to message text; default "group" (only in groups)
type LoreAnchor = "before_character" | "after_character" | "before_examples" | "after_examples"
                | "before_scenario" | "after_scenario" | "author_note_top" | "author_note_bottom"
                | "prompt_top" | "prompt_bottom" | "before_chat" | "named";
```

### 6.1 Wrappers

A block whose source text is **empty after trimming whitespace** is skipped (trace `source_empty`), with or without
`content`, unless `keep_empty` is true; then it emits one empty message, its `content` is still not evaluated (no
draws, writes or picks), and its trace reason is `null`. The history block is exempt: with no messages it simply
lays out nothing (see 8.3 for `trimmed`).

A block with both `source` and `content` is a wrapper: `content` is evaluated with the variable `source` bound to
the source text (a string), e.g. `"<scenario>\n{{ source }}\n</scenario>"`. When the source is empty, `content` is
not evaluated. This replaces the common `{{#if scenario}}…{{/if}}` idiom. A wrapper over `examples` gets the contents of
the messages the examples block would emit (separators and name prefixes included), joined by `"\n"`, as `source`
and produces one message. `source` can be read only in the
`content` of a wrapper.

### 6.2 History and examples

`history` produces one message per chat message on the current path: user and assistant messages keep their roles;
system and narrator messages are `system`. A message the host excludes from the prompt (hidden) is not laid out.
Prompt transforms (§10) apply here. Reasoning is not laid out as history in 0.1.

**Name prefixes** (`names`): the prefix is `<name>: `, on user and assistant messages only; the name is the message's
own speaker, else the persona's (user) or the character's (assistant). It is added after prompt transforms. `group`
adds prefixes only when `gen.group` is true; `always` adds them even to examples whose text already starts with a
speaker prefix (a host that splits examples itself may leave one in place).

**Examples.** The input is a list of example dialogues, each a list of `{role, content}` messages; hosts that keep
examples as one text split it first (Annex B gives the common convention). `examples` produces those messages; each
dialogue is preceded by `separator` (if set and non-empty) as a system message. Example messages get name
substitution (6.4).

The card's depth prompt (V2 extension `depth_prompt`) and lore entries with `at_depth` placement are inserted into
history by the engine at their own depth (5.4); the preset does not place them. A depth prompt whose text is `""`
after name substitution gives no message, as an `at_depth` entry does (6.3); whitespace is text.

### 6.3 Lore anchors and channels

A `lore` source emits the entries the lore engine assigned to that anchor (MORS Lore §5), joined as the lore spec
says. Anchor names are those of MORS Trace's `Anchor`; `LoreAnchor` lists the ones a block can name. `at_depth`
entries are inserted into history (6.2), the append slots go into the card fields, and the Author's Note slots go
with the `author_note` source (below). Lore entry text gets name substitution, then prompt transforms with input
`lore`, then the entries of an anchor are joined. An entry whose text is `""` after name substitution and the prompt
transforms is left out, as MORS Lore §5 leaves out an entry with empty content: it is not joined, and an `at_depth`
entry gives no message. Whitespace is text. Entries that are dropped are not transformed. Entries are dropped only
where this section says so (an ordinary anchor with no placed fallback, an unplaced `named` outlet, the Author's Note
slots while the note is left out); every other entry is transformed, even when its text then reaches no message: an
anchor placed by a block that does not run, an append slot whose field the preset never reads, Author's Note slot
entries while the note is in the prompt but no block delivers it.

An anchor counts as **placed** when a valid block names it, whether or not that block runs. Entries of an
**ordinary** anchor (a `LoreAnchor` other than `named`, `author_note_top` and `author_note_bottom`) that is not
placed are appended to `after_character` if it is placed, else to `before_character` if it is placed, else dropped;
when several anchors fall back, they are appended in the order of the `LoreAnchor` list. Entries of a **`named`
outlet that is not placed are dropped, never moved** (MORS Lore §5.1): an author who keeps text behind an outlet
means it to appear only there. The engine reports `lore.unbound_anchor` once per assembly for each unplaced ordinary
anchor or outlet that has admitted entries (an entry with empty content counts, MORS Lore §5; so does one the prompt
transforms empty). Validators warn (with the same code) when a preset places neither `before_character` nor
`after_character`.

**Append slots.** The text of the `personality_append` or `scenario_append` slot (its entries joined as MORS Lore §5
says) is appended to the card's personality or scenario field after the field's name substitution, before the
`card.*` sources and roots read it: the field, `"\n\n"`, then the slot's text; nothing is trimmed. A field that is
empty after trimming whitespace is replaced by the slot's text; a slot whose text is empty after trimming changes
nothing. The slot's text has had its own substitution and prompt transforms; nothing is substituted twice. The append
slots are never unplaced: their text is part of the card field wherever the preset uses it, and nowhere if the
preset never reads that field.

**Author's Note slots.** The host states whether its Author's Note is in the prompt. While it is, the
`author_note` source text is the `author_note_top` slot's text, the note, and the `author_note_bottom` slot's text,
in that order, joined by `"\n"`, leaving out parts that are empty after trimming; the source is empty (6.1) only
when all three parts are. The note gets no name substitution (6.4); the slot entries get theirs, and prompt
transforms as lore text. A block that names an Author's Note slot as a lore anchor places that slot's entries there
instead; they are then not part of the `author_note` source. Either way they are delivered only while the note is
in the prompt. While it is left out, the `author_note` source is empty and the slot entries are dropped, with no
diagnostic; a note in the prompt with empty text still carries its slot entries. Author's Note slot entries never
fall back and are never reported unbound.

`channel` sources are named host features that produce text for the prompt: summaries, long-term memory recalls,
tracker panels, world events. Names are free-form in 0.1 (`"summary"`, `"world_events"`); a registry may follow. An
unknown channel produces empty text and `source.unknown_channel` (info).

### 6.4 Name substitution in data

Text from the card, the persona, examples and lore entries is **data** (§11). The only processing applied to it is
**name substitution**, in exactly these fields: card description, personality, scenario, example messages, depth
prompt and override fields; persona description; lore entry text. It is not applied to the author's note, memory,
channel text, option text, example separators or chat history. A greeting gets name substitution once, when it
becomes a chat message.

Name tokens: `{{char}}` and `{{user}}` with no inner whitespace, ASCII case-insensitive (`{{Char}}` works,
`{{ char }}` stays literal); `<BOT>`, `<CHAR>`, `<USER>`, case-sensitive. They are replaced by the character's and
the persona's names; in card override fields `{{original}}` is replaced as in 5.3. Any other `{{…}}` in data stays
literal. The `card.*` and `persona.*` roots (7.3) carry the substituted text, so `{{ card.scenario }}` and a
`card.scenario` source give the same text.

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

**Tag syntax.** Every tag, comments included, is `"{{" "~"? ws* head ws* "~"? "}}"`: `{{ #if x }}`, `{{#if(x)}}`
and `{{~// c ~}}` are tags; a `~` must touch the braces (`{{ x ~ }}` is a parse error). `{{#else x}}`, `{{/if x}}`,
`{{#raw x}}` and unknown `{{#name}}` are parse errors. In a run of three or more `{`, the leftmost `{{` starts the
tag. A tag ends at the first `}}` that is not inside a string literal; a comment ends at the first `}}` even inside
quotes (`{{// '}}' }}` leaves `' }}` as text); `{{#raw}}` ends at the first `{{/raw}}`. A literal `{{` outside `#raw`
is written `{{ '{{' }}`.

**Targets.** `target` is `turn.<name>` or `chat.<name>`, optionally followed by `.<key>` segments; a key is
1 to 64 characters of `[A-Za-z0-9_]`, the same grammar as capture `var` keys (a key that is not a name, such as `0`, is read back with
`chat.m['0']`). Key segments are allowed only into variables declared `map` or `any`; validators warn otherwise
(`logic.type`). Missing or `null` intermediate maps are created; a non-map in the way skips the write with
`logic.type`. A whole root, a read-only root, a loop variable or an unknown root as target is a load error.

**Loops.** `#each` over a list iterates its items; over a map, its values in the order of `keys(map)` (7.5); over
anything else, nothing, with `logic.type`. Inside, `loop.index` (0-based), `loop.first`, `loop.last` and
`loop.length` are available. The loop name must not be a root, a reserved word or `loop`; a nested `#each` shadows
`loop`.

**Whitespace.** Line breaks are LF, CRLF and CR. Whitespace means what ECMAScript `String.prototype.trim` removes (U+00A0, U+2028 and U+3000 included). A line that
contains only whitespace and tags that produce no output (`#if`, `#elif`, `#else`, `/if`, `#each`, `/each`, `#set`
in both forms, `/set`, comments) is removed entirely, including its line break (the "standalone line" rule). `#raw`
tags make a line non-standalone. Then a `~` touching the braces trims whitespace, line breaks included, on that side,
up to the next non-whitespace character or the neighbouring tag; raw content is never trimmed. Because the
standalone rule comes first, a `~` on a standalone tag can still take the previous line break:
`A\n{{~#if true}}\nB{{/if}}` gives `AB`, and `A\n{{#if true~}}\n\nB{{/if}}` gives `A\nB`. Together with 5.2 this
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
postfix  = ( name | call | list | "(" expr ")" ) { "." name | "[" expr "]" } | literal ;
call     = name "(" [ expr { "," expr } ] ")" ;
list     = "[" [ expr { "," expr } ] "]" ;
literal  = string | number | "true" | "false" | "null" ;
string   = "'" { char | escape } "'" | '"' { char | escape } '"' ;
escape   = "\\" ( "\\" | "'" | '"' | "n" | "t" | "u{" hex [ hex [ hex [ hex [ hex [ hex ] ] ] ] ] "}" ) ;
number   = digit { digit } [ "." digit { digit } ] ;
name     = letter { letter | digit | "_" } ;               (* ASCII; case-sensitive *)
```

Comparison operators do not chain (`a < b < c` is a parse error). `and`, `or`, `not`, `in`, `true`, `false`, `null`
are reserved words; after `.` a reserved word is a member name (`opt.in`). Postfix applies to names, calls, lists
and parenthesised expressions, not to literals: `1.x`, `'abc'[0]` and `null.x` are parse errors; `[1, 2][0]` and
`('abc')[0]` are not. There is no unary `+`; `-` and `not` are the only prefix operators. Number literals are ASCII
digits; `1.` and `.5` are parse errors; a literal too large for a double is a load error. In strings, `\u{…}` takes
1–6 hex digits naming a code point in 0–10FFFF that is not a surrogate; `\uXXXX` without braces and any other escape
are load errors; raw line breaks inside strings are allowed.

### 7.3 Roots

Every name in an expression starts at one of these roots. An unknown root is a load-time error.

| Root | Contents | Writable |
|---|---|---|
| `opt` | option values (§4.1) | no |
| `turn` | turn variables: start at their declared default (or `null`) in every assembly, never persisted | yes |
| `chat` | chat state for the current history (§9) | yes, staged (§9.3) |
| `global` | the host's cross-chat store | no (0.1) |
| `char`, `user` | character and persona names | no |
| `card` | `name`, `description`, `personality`, `scenario` (name-substituted, 6.4), `tags` (list) | no |
| `persona` | `name`, `description`, `pronouns` (map: `subject`, `object`, `possessive`; `null` if unset) | no |
| `gen` | `type` (GenerationType), `group` (bool, default false), `speaker` (default: the character's name) | no |
| `model` | `id`, `context` (tokens), `prefill` (default false), `system_role` (default true), `reasoning` (default false) | no |
| `history` | `count`, `user_count`, `assistant_count` of the assembly's history (a replaced or extended message excluded); `last_user`, `last_assistant` (raw text, `null` when none) | no |
| `time` | `date` (`YYYY-MM-DD`), `time` (`HH:MM`, 24 h), `weekday` (English day name), `zone` (IANA): from the run's declared clock, all in that zone; without a clock every member is `null` | no |
| `group` | `members`, `active` (lists of names; empty outside a group) | no |
| `source` | only in wrapper blocks (6.1) | no |

A missing member of an existing root reads as `null`. Members are own data only: `global.m['constructor']` is
`null`. `.x` on a string, number, boolean or list gives `null` with `logic.type`; `.x` and `[i]` on `null` give
`null` silently. Indexing: `list[i]` with an integer or integer numeric string (negative counts from the end; out of
range `null`), `map[k]` with a string; anything else `null` with `logic.type`. Text coming from `history`, `card`, `persona` and
option text is a value like any other: it is output as is and never parsed (§11). Which roots each kind of
expression may read is listed in 7.8.

### 7.4 Values, truthiness and comparison

Values: `null`, booleans, numbers (IEEE-754 doubles), strings (Unicode), lists, maps (string keys).

**Falsy:** `null`, `false`, `0`, `""`, `"0"`, `"false"` (ASCII case-insensitive), empty list, empty map.
Everything else is truthy. The two strings are falsy because chat state captured from text holds strings. Other
numeric strings equal to zero (`"00"`, `"0.0"`) are truthy, although `"00" == 0`.

**Numeric strings** match `[+-]?[0-9]+(\.[0-9]+)?` (ASCII digits): `"01"`, `"-2.5"` and `"+5"` are numeric;
`" 1"`, `"1."`, `".5"`, `"1e1"` and non-ASCII digits are not. A string of that form whose value is not a finite
double (about 310 digits or more) is not numeric either.

**Equality** (`==`, `!=`): if both sides are numbers or numeric strings, they compare as numbers (`'01' == 1`,
`'1' == '1.0'`); otherwise they compare by type and value, strings exactly (case-sensitive). `null == null`; `null`
equals nothing else. Lists compare element by element and maps key by key (same key set), both with this equality:
`[1, 2] == ['1', '2.0']` is true; a map `{x: true}` and a map `{x: 1}` are not equal.

**Ordering** (`<`, `<=`, `>`, `>=`): both sides must be numbers or numeric strings; otherwise the result is `false`
and `logic.type` is reported.

**Membership** (`in`, `not in`): `x in list` is element equality; `x in map` tests a key, with a string `x`, or a
number by its output text; `x in string` tests a substring, with a string `x`, or a number by its output text
(`5 in 'a5'`); `null in` a map or string is false. Any other combination is false with `logic.type` (for `not in`
too).

**Logic**: `and` and `or` return `true` or `false` (`0 or 'f'` is `true`); use `default()` for a fallback value.

**Arithmetic** works on numbers and numeric strings; anything else yields `null` with `logic.type`. `%` is the
remainder of truncating division, as in ECMAScript (`-7 % 3` is `-1`). Division or remainder by zero, and any
non-finite result (overflow), yield `null` with `logic.type`. `~` converts both sides to output text (7.6) and
concatenates.

### 7.5 Functions

All functions are pure, except the random ones, which consume draws (7.7).

| Function | Result |
|---|---|
| `len(x)` | length of a string (code points), list or map; `0` for `null`; a number or boolean: `null` + `logic.type` |
| `has(x)` | `x` is truthy (alias for readability) |
| `default(x, d)` | `x` if `x` is not `null` and not `""`, else `d` (lazy) |
| `lower(s)`, `upper(s)`, `trim(s)` | string case and whitespace |
| `contains(s, t)`, `starts_with(s, t)`, `ends_with(s, t)` | string tests |
| `replace(s, a, b)` | replace every literal occurrence of `a` |
| `matches(s, pattern)` | regex test with flag `u`; `pattern` must be portable (§10.4, checked as a pattern whose flags are `u`), use no lookaround and no backreferences, have no number above 1,000 in a braced quantifier, and, along any chain of nested braced quantifiers (one inside the operand of another; groups, concatenation and alternation pass the chain through, and the quantifiers `*`, `+` and `?` between two braced quantifiers neither count nor break it), a product of counts of at most 1,000 (the count of `{n}` and `{n,}` is `n`, of `{m,n}` it is `n`; a count of 0 counts as 1), so an automaton-based matcher runs it in linear time. `(?:a{10}){100}` is allowed; `(?:a{100}){11}` and `(?:(?:a{100})?){11}` are not. A literal pattern is checked at load (invalid or not allowed: one `logic.parse` at the pattern literal, however many rules it breaks); a computed one at run time (invalid or not allowed: `false` + `logic.type`). An engine whose matcher backtracks MUST run each call under a time budget (as 10.4); a call that runs over it gives `false` + `logic.type`, and conformance tests never rely on one |
| `split(s, sep)`, `join(list, sep)` | `split(s, '')` gives code points |
| `number(x)` | number from a number or numeric string, else `null` (no diagnostic: `number` is how a template tests a value) |
| `text(x)` | output text of `x` (7.6) |
| `round(n, digits = 0)`, `min(…)`, `max(…)`, `abs(n)` | `round` rounds half away from zero on the exact binary value (`round(2.5)` = 3, `round(2.675, 2)` = 2.67); negative `digits` allowed; `min(a, b, …)` or `min(list)` (likewise `max`); an empty list gives `null`; `min()` is a load error |
| `push(list, x)`, `remove(list, x)`, `slice(list, start, end?)`, `keys(map)`, `get(map, key, d?)` | new values; nothing is mutated; `slice` adds the length to negative indices, then clamps (`slice([1,2,3], -5, 2)` = `[1, 2]`); `keys` is sorted by UTF-16 code units (as RFC 8785); `get` returns `d` only when the key is absent; a first argument that is not a map (a list included) gives `null` + `logic.type`, and `d` is not used |
| `choice_label(option_id, value)` | label of a choice; `option_id` is a string literal naming a choice option |
| `choice_text(option_id)` | the `text` of the selected choices, joined by the option's `separator`; selected choices without `text` are skipped; `""` when nothing is selected or the option is inactive |
| `random(a, b, …)` or `random(list)` | one element, uniform |
| `weighted(list, weights)` | one element, weights are non-negative numbers |
| `randint(lo, hi)` | integer in `[lo, hi]` |
| `roll(dice)` | total of dice notation `NdS`, `dS`, `NdS+M`, `NdS-M` (7.7) |
| `pick(list, key)` | an element stable for the whole chat under `key` (7.7); State profile only |

Unknown functions and calls with the wrong number of arguments are load-time errors. An argument of the wrong type
gives `null` with `logic.type` (so `trim(null)` warns). `lower` and `upper` are locale-independent;
`replace(s, '', b)` returns `s`. Engines MUST NOT add unprefixed functions; experimental ones are named
`x_<vendor>_<name>` and make the preset non-portable.

### 7.6 Output

`{{ expr }}` outputs: strings as they are; numbers as ECMAScript `Number::toString` (which agrees with RFC 8785:
`3`, `0.5`, `1e+21`, `1e-7`, `-0` as `0`); `true` / `false`; `null` as nothing; lists as their items' output joined by
`", "`; maps as JSON in RFC 8785 canonical form. **Output is never parsed again**: a value that contains `{{ … }}` is
output literally.

### 7.7 Randomness

Each generation has a 64-bit **seed** supplied by the engine and recorded in the trace. Random functions consume
**draws** numbered 0, 1, 2… in evaluation order; branches and blocks that are not evaluated consume nothing.

Draw `k` is `u = (x_k >> 11) / 2^53`, a number in `[0, 1)`, where `x_k` is the k-th output (0-based) of SplitMix64
(Steele, Lea, Flood 2014) seeded with `seed`: state `seed + (k + 1) * 0x9E3779B97F4A7C15` (wrapping, 64-bit) passed
through the SplitMix64 mixing function `mix64`: `z ← (z ⊕ (z >> 30)) × 0xBF58476D1CE4E5B9`;
`z ← (z ⊕ (z >> 27)) × 0x94D049BB133111EB`; the result is `z ⊕ (z >> 31)`, all modulo 2^64 (`>>` is a logical
shift). `random` picks index `floor(u * n)`; `randint(lo, hi)` returns `lo + floor(u * (hi - lo + 1))`; `weighted`
returns the first element whose cumulative weight exceeds `u * total`; `roll` consumes one draw per die, a die being
`1 + floor(u * S)`. Dice notation is `^([0-9]+)?d([0-9]+)([+-][0-9]+)?$` (no spaces, a lowercase `d`) with
`1 ≤ N ≤ 100` (an empty `N` is 1), `1 ≤ S ≤ 1000` and `0 ≤ M ≤ 1000`.

**Degenerate calls** return `null` with `logic.type` and consume no draw: `random()`, `random([])`, `pick([], k)`,
`weighted` with empty or mismatched lists, a negative weight or a zero total, `randint` with non-integers or
`lo > hi`, `roll` with bad notation.

Seeds are carried as decimal strings (up to 2^64−1) or `0x` strings with up to 16 hex digits wherever JSON is used,
because JSON numbers lose precision above 2^53.

`pick(list, key)` reads the reserved chat entry for `key`. If it holds a value that is still an element of `list` (the
pick map with the picks staged earlier in this assembly, 9.3), that value is returned without a draw; such a call stages
nothing, and a trace lists it among its block's reads, not among the picks or the draws (MORS Trace 0.3 §2.5). Otherwise
one draw chooses an element, which is staged as a chat write (§9.3) and therefore committed with the reply: the choice
is stable for the rest of the chat, and a regeneration of the reply that first made it may choose again. Keys are
strings; the reserved entries (the **pick map**) are not visible as `chat.*`. An engine without the State profile, or
running at S0, stages nothing: `pick` draws on every call.

### 7.8 Errors and limits

**Load-time errors** make the item that holds them invalid: parse errors (text that the grammar of 7.2, or the tag
syntax and nesting of 7.1, rejects); unknown roots or functions; wrong arity; writes to read-only roots; writes to
undeclared `chat` variables (in a template; a capture that writes one is `capture_var`, 9.4); `choice_label` /
`choice_text` without a string literal naming a choice option; reads of a root the expression may not use (table
below); calls to `random`, `weighted`, `randint`, `roll` or `pick` in any
`when` or transform tag (conditions are decided before evaluation, 8.1 step 4, and must not depend on evaluation order
or consume draws). Validators MUST reject such a preset; they report every error they find (conformance compares
each error's code, the position it points at, and the normative `data` members of §14). A load error points at the
first character of the token that cannot be accepted; when there is none, the end-of-input rule of §14 applies. Each
tag is checked on its own: a control tag where none is allowed, an empty tag and an unterminated `{{` are one error
each, at the tag's `{{` (an unterminated `{{` is not an end-of-input error).

| Expression | May read |
|---|---|
| block `content` | every root; `source` only in a wrapper |
| block `when` | every root except `turn` and `source` |
| option `when` | `opt`, as `opt.<id>` only (4.3) |
| capture `when`, transform `when` | `opt`, `chat` |
| transform tags in `find` / `replace` | `opt`, `chat`, `global`, `char`, `user` |

An item is **invalid** when an engine that runs the preset skips it (below): a load error in one of its expressions
or templates, a pattern that does not compile, a non-portable capture, a capture writing an undeclared variable, the
later of two items sharing an id, the later of two blocks with the same source (5; an extra history block is one).
Other static checks (an undeclared `group`) leave it valid; `enabled: false` does not make a transform invalid.

**What an engine that still runs an invalid preset skips.** A file that is not JSON or fails the schema is refused
as a whole: nothing in it runs. Otherwise the engine MUST skip every invalid block (trace reason `invalid`), capture
and transform, and MUST NOT send the raw text of an invalid block to the model. An option whose
`when` is invalid, or that has no valid value, is inactive. Of two items sharing an id, the later one is skipped, and
so is the later of two blocks with the same source (5), an extra history block included. A capture writing an
undeclared variable is disabled. A placement switch whose `by` is not a single choice uses its `default`, else
`sequence`. A refused option default gives way to the implicit default. It reports `logic.parse` or `preset.invalid`.

**Runtime problems** (type mismatches, division by zero, degenerate random calls) produce `null` or `false` as
defined above and a `logic.type` warning with the item id and source position. They never abort assembly. A
run-time diagnostic raised by a function call points at the start of the call; one raised by an operator points at
the operator (at its first character: the `not` of `not in`).

**Limits** per assembly, each with the name `logic.limit` reports in `data.limit`: 10,000 loop iterations in total
(`loops`), 10,000 random draws (`draws`), nesting depth 64 (`depth`, below), 1 MiB (1,048,576 UTF-8 bytes) of output
per block (`output`) and for any value a template builds, measured as the UTF-8 length of its output form (7.6)
(`size`), which also bounds the text of each transform tag, and a **work bound** of 64 Mi units (`work`): every
function call counts the size of its evaluated arguments (a string its length in UTF-16 code units, a list or map the
total of its keys and values) and every `~` the length it builds. Results near the work bound may differ between
engines; conformance tests stay far from it.

Nesting depth is counted separately for block tags and for expression nesting. In an expression, each of these is one
level deeper than the expression that holds it: a parenthesised expression, a list, an index `[…]`, the arguments of
a call, a branch of `? :`, and the operand of a prefix `-` or `not`. Binary operators open no level, so
`1 + 1 + … + 1` is flat however long.

A block that exceeds a limit contributes no message (trace reason `limit`); its `turn` and `chat` writes and picks
are undone; the draws and loop iterations it consumed stay consumed. A trace lists none of the undone writes and
picks, and keeps the reads and the draws (MORS Trace 0.3 §2.5). A `when` that exceeds a limit is false. A
transform whose `find` or `replace` tags exceed a limit is skipped for that message. Each reports `logic.limit`.

## 8. Assembly (normative)

### 8.1 Steps

For one generation of type `T`:

1. **Options.** Resolve every option in dependency order: stored selection, else default; validate (4.2); apply
   `when` (4.3). Run-time problems are reported as in 7.8, with the option id.
2. **State snapshot.** Load chat state as of the current history (§9.6) and the read-only global store. Initialise
   every turn variable to its default or `null`.
3. **Lore.** Run lore activation (MORS Lore §6). Lore 0.1 reads no state; when the state module defines
   `activation.when`, it may read `opt`, `chat` and `global`, never `turn`.
4. **Decide which blocks run** (5.1). This uses options, the snapshot and the read-only roots, never `turn` or
   writes staged in this assembly, so it does not depend on order.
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

`continue` extends an assistant message; `regenerate` and `swipe` replace it or add an alternative; `impersonate`
asks the model to write the user's next message; `quiet` is a background generation (summaries, agents) whose output
does not become a chat message. Blocks select types with `on`; templates can read `gen.type`.

The **target** of `regenerate`, `swipe` and `continue` is the message being replaced or extended: the one the host
names, else the last message if it is an assistant message (otherwise nothing is excluded and the generation
assembles like `normal`, while `gen.type` and `on` still see the requested type). The history excludes the target and everything after it, and the state snapshot is the
target's **baseline**: the state before it (9.6). For `continue`, the snapshot also includes the target's own
template part and picks (9.5) and then the target's manual commits (9.7), and the canonical list ends with the
target's partial text (its stored text, as the history would render it; that text is also what it costs) as an
assistant message, after layout and budget (after a prefill, if a prefill block also runs on `continue`); the partial
text is counted toward the budget and never removed (8.3). For prompt transforms the partial text has distance 0
(10.1); the history messages keep the distances they have in the history.

### 8.3 Budget

```ts
type Budget = {
  reply_tokens?: number;                         // hint for max reply length
  context_tokens?: number;                       // hint; the host's real limit wins
  history?: { keep_min_messages?: number };      // never trim below this many history messages, default 2
  trim_order?: Array<"history" | "examples">;    // default ["history", "examples"]
};
```

The limit is the host's; the preset's numbers are hints. The host may use `context_tokens` and `reply_tokens` to
choose its limit (for example, to keep room for the reply); the engine applies only the limit the host gives it, and
without one it removes nothing. Tokens are counted per message content with the host's counter (conformance cases
fix one, so results don't depend on a provider's tokenizer). The list's size is the sum of its messages' counts;
roles and framing count nothing (a host that must allow for them sets a lower limit).

If the assembled list exceeds the limit (a list exactly at the limit fits), the engine removes units one at a time
until it no longer does. It takes the kinds in `trim_order` in turn, each until it has no unit left or the list fits:

- `history`: the **oldest** history message, never below `keep_min_messages` history messages. History messages are
  the chat messages the history block lays out (6.2): a greeting, a system message and a message that a prompt
  transform left empty count and are removed like any other. Depth insertions are not history messages, and the
  target of a regenerate, swipe or continue is not in the history (8.2).
- `examples`: an example dialogue whole, last first. A unit is one dialogue of the examples block (a preset has at
  most one, 5) with its separator, wherever the block is placed. A wrapper over examples, an examples block that an
  override replaces (5.3) and the empty message of a `keep_empty` examples block are one message each and are never
  trimmed.

A kind that `trim_order` does not list is never removed, so `[]` removes nothing. A unit that costs nothing is still
removed and listed. No other message is removed: the messages of other blocks, wrappers, the card's depth prompt,
lore `at_depth` entries and a continue's partial text are counted and stay. After each removal the list is laid out
again from the start (8.1 step 6) with the history that is left, so depth insertions are placed against it; nothing
is evaluated again. Lore budgets are the lore engine's (MORS Lore).

If the list still exceeds the limit when no unit is left to remove, the engine emits the trimmed list and reports
`budget.overflow`; the host decides what to send. A block that lost all its messages gets the trace reason `trimmed`
(5.2 gives the order of reasons): the history block too, when it laid out chat messages and the budget removed all of
them. A history block with no chat messages to lay out has no reason. The trace lists the removals in removal order: the
removed history messages, always the oldest, as one range, and each removed example dialogue.

## 9. State

### 9.1 Scopes

| Scope | Lifetime | Written by |
|---|---|---|
| `turn` | one assembly | templates |
| `chat` | the chat, **per history** (9.6) | templates (staged) and captures |
| `global` | the host's cross-chat store | nobody, in 0.1 (read-only) |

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
the host store. A `default` must match `type` (`null` always does); a mismatch is a `logic.type` warning at load, and
the default is still the variable's starting value. Of two declarations of one name in one scope, the later is
`duplicate_variable` and is skipped: its `default` is not used and it is not checked further. A write whose value
doesn't match the declared `type` is stored anyway and reported as `logic.type`: a declared-type mismatch only warns,
it never makes an operation fail.

### 9.3 Writes during assembly

`#set chat.x = …` is **staged**: later reads in the same assembly see the staged value, but nothing is committed
until the reply is accepted (9.5). `pick` (7.7) stages its choice the same way. If the generation fails, is stopped,
or is `quiet` or `impersonate`, staged writes and picks are discarded and nothing is committed; a stopped reply that
the host keeps is stored after `stored` transforms, with no captures and no commit, and gets display text like any
stored message; its raw text is the text returned. A kept stopped `continue` stores only the continuation, which the
host appends to the target's stored text; the target keeps its commit.

### 9.4 Captures

Captures turn structured text that the model wrote into chat state.

```ts
type Capture = {
  id: Id;
  pattern: string;               // ECMAScript regex source, portable profile (§10.4); no {{ }} tags
  flags?: string;                // subset of "imsu", each at most once; matching is always global
  when?: Expr;                   // reads opt, chat (the baseline plus staged writes)
  ops: CaptureOp[];
  strip?: boolean;               // remove the matched text from the stored reply, default true
};

type CaptureOp =
  | { op: "set" | "push" | "remove"; var: string; value: string; as?: "text" | "number" | "bool" | "json" }
  | { op: "append" | "add"; var: string; value: string }      // text concatenation; numeric addition
  | { op: "unset" | "pop" | "shift"; var: string }
  | { op: "merge"; var: string; value: string; key?: string } // JSON deep merge; lists of objects merged by `key`
  | { op: "patch"; var: string; value: string };              // JSON Patch, RFC 6902
```

`var` is `chat.<name>` (declared), optionally with `.<key>` segments (7.1). `value` is a **capture template**: `$0`
(whole match), `$1`…`$99` (as in ECMAScript GetSubstitution: `$10` with one group is group 1 followed by `0`; a
reference to a missing group stays literal), `$<name>` (an unknown name gives `""`), and `$$` for a literal dollar
sign; nothing else is interpreted (`$&` and `{{match}}` are literal here). Captured text is data: it is never parsed
as MORS Logic, now or when read later.

**Operations.**
- `as` converts the text: `json` must parse; `number` must be a numeric string (7.4); `bool` must be one of `true`,
  `false`, `yes`, `no`, `on`, `off`, `1`, `0` (ASCII case-insensitive, after trimming whitespace), and gives `true`
  for the first of each pair. Anything else fails the operation, so `[FLAG: maybe]` stays visible instead of
  silently becoming `true`. A failed `as` gives the reason `not_numeric` (`number`), `json` (`json`) or `not_bool`
  (`bool`). `as` is allowed on `set`, `push` and `remove` only; `append` takes text.
- `set` overwrites; `unset` sets `null`; `remove` deletes every element equal to the value (7.4 equality);
  `append` concatenates text; `pop` and `shift` on an empty list do nothing. A list operation on `null` stores the
  resulting list (`[]` for `remove`, `pop` and `shift`).
- `add` adds a number (a numeric string, `+5` included).
- `merge` is a JSON deep merge: maps merge recursively; `null` in the source sets `null`; lists of maps are merged
  by `key` when every element on both sides is a map: an element whose key matches an existing one is merged into it
  in place, the others (also those without the key) are appended in order; other lists inside the maps are
  replaced. Both the variable and the source must be maps; `null` on either side counts as `{}`, so a `null` source
  merges nothing, and a `null` variable becomes a map (`{}` when the source is `null` too, as a list operation on
  `null` stores a list). Anything else fails (`not_a_map`).
- `patch` is JSON Patch (RFC 6902) on the variable's value, all or nothing, `null` included (a JSON document like
  any other); `test` uses strict JSON equality.
- **`null`** counts as `0` for `add`, `{}` for `merge`, `[]` for list operations and `""` for `append`, so a
  variable declared without a default can be counted and merged into.
- An operation **fails** only when it is impossible: a list operation on a non-list (`not_a_list`); `add` of
  non-numeric text or to a non-numeric value, or whose sum is not a finite double (`not_numeric`); `append` to a
  value that is not text (`not_text`; `null` counts as `""`); `merge` with a value that is neither a map nor `null`
  on either side (`not_a_map`); an `as` conversion that fails (invalid JSON, text that is not numeric for `number`,
  text outside the list for `bool`); a failed `patch` (`patch`); a non-map in the way of a key path (`path`).

**Algorithm**, for each accepted assistant reply. `R` is the text the model returned, without the prefill (a host
that shows the prefill as part of the message still runs captures on the returned text only). The stored message is
made from `R`; a host that shows the prefill prepends it for display only.

1. For every capture whose `when` is truthy, in document order, find all non-overlapping matches in `R` (ECMAScript
   global matching: after an empty match, advance one code point with `u`, one code unit without). All captures read
   the same `R`: one rule's `strip` can never hide text from another rule. A capture whose `when` is false finds
   nothing and strips nothing.
2. Apply the operations: captures in document order, their matches in text order, each match's `ops` in listed
   order, on a working copy of chat state (baseline plus staged writes).
3. If any operation fails, or a capture's matching exceeds its time budget (each capture's matching has its own,
   10.4) or cannot run, **no capture operation of this reply is applied and no text is stripped**: the tags stay
   visible, so the user sees that something went wrong and can fix the text and reprocess (9.7). Staged template
   writes still commit. The engine reports `capture.error` (never `transform.timeout`) on that reply with `data`:
   `capture` (its id), `match` and `op` (0-based indexes; absent for a matching failure) and `reason`, one of
   `not_a_list`, `not_numeric`, `not_a_map`, `not_text`, `not_bool`, `json`, `patch`, `path` (a non-map in the way of
   a key path), `timeout`, `regex_error`.
4. Otherwise, remove the matched text of every capture with `strip: true` (the union of the match ranges) from `R`.
   If anything was removed, tidy: trailing spaces and tabs removed on the lines that held a removed range (a range
   that spans a line break joins the lines, and the joined line counts), runs of three or more line breaks reduced
   to two, leading and trailing whitespace trimmed.
5. Run `stored` transforms (§10) on the result. That is the stored message.

Positions and ranges are counted in UTF-16 code units of `R`, start inclusive, end exclusive.

Captures run only on completed assistant replies, never on user messages, stopped or failed generations, history
rendering, or display. A capture that ran and matched nothing is recorded in the trace with `ran: true` and
`no_match: true`, which is how authors find a rule the model stopped feeding (a capture that did not run has
`no_match: true` too, MORS Trace 0.3 §2.6).

**Continue.** A `continue` keeps the target's template part and picks (8.2). Its own staged writes are appended to the
template part, and picks it stages itself join the target's picks; captures re-run over the target's **raw** reply
followed by the raw continuation, from the target's baseline plus that template part, and their result replaces the
target's capture part. The target keeps its manual commits; they replay after the new commit (9.6), so a manual change
keeps the last word for that message, also over the continue's own writes. The snapshot (8.2) leaves out the target's
capture part on purpose: the captures re-run over the whole reply and template writes are stored as values (9.5), so a
template that read the captured values would apply them twice. A manual commit that does not apply to the snapshot is
skipped there (`state.replay`) and may still apply after the new commit. The template part is carried as it is: an
operation in it that no longer applies (9.6) is skipped whenever the commit is applied. The stored message is steps
4–5 run over the raw original followed by the raw continuation. Nothing is applied twice, and names or values already
written in the text don't change. Hosts keep the raw text of a reply as long as it can be continued.

### 9.5 Commit

When a reply is accepted, its **commit** is attached to that reply (to that swipe, for swipes):

```ts
type Commit = {
  template: Op[];                 // the staged template writes, one `set` per write, in evaluation order
  picks: { [key: string]: unknown };   // the picks it staged (7.7)
  captures: Op[] | null;          // the capture operations, or null when step 3 failed
  capture_error?: { capture: Id; match?: number; op?: number; reason: string; message: string };
};
```

Operations are stored **resolved**: capture templates expanded, `as` applied, `merge` and `patch` values parsed,
`add` holding a number. A resolved operation has no `as`: its `value` is the converted value. Replaying a commit never
reads text again. `capture_error.reason` is one of the reasons of 9.4 step 3.

### 9.6 State levels

**State** is the chat variables plus the pick map (7.7). The state for a history `H = m1 … mn` is defined as: the
declared defaults and an empty pick map, then the chat's start-state manual commits (9.7), then, for each message in
path order, its commit (the active swipe's, for messages with swipes; a `continue` or reprocess replaces it, 9.4 and
9.7), then its manual commits (9.7). A message that the host excludes from the prompt but keeps on the path keeps its
commit; only messages off the path lose theirs. A commit operation that can no longer be applied on replay (the preset
changed, or the history was edited by hand) is skipped and reported as `state.replay`, which carries the history
message's id and a path to the operation in the host's record (for a capture part or manual commit skipped whole, its
first operation that does not apply); a capture part or manual commit that doesn't apply is skipped whole. Within
one run, each state the run derives reports its own skips: the snapshot for the history it replays, and the state
after the new commit only for what it adds to the baseline (for a continue, also the target's manual commits).

- **S0, no state.** `chat` reads return declared defaults, also inside the assembly (staged writes are not
  visible); writes, picks and captures are ignored with `state.unsupported` (once per block or capture that tried;
  captured tags are still stripped, unless a capture's matching fails or exceeds its budget: then nothing is stripped
  and `capture.error` is reported, 9.4 step 3); `pick` draws on every call.
- **S1, chat state.** State persists across turns, but the engine does not guarantee the definition above after
  swipes, regenerations, deletions or forks: writes from discarded replies may remain. Engines at S1 MUST say so.
- **S2, history-correct state.** For every history the user can reach (choosing a swipe, regenerating, deleting
  messages, forking, continuing), the snapshot used for the next generation equals the definition above. How is
  up to the engine: checkpoints per reply, or replaying commits, or recomputing.

A preset declares in `requires.state` the lowest level it supports. An engine below that level runs the preset and
reports `state.level` (once per chat where the engine keeps chats, else once per assembly).

A level is claimed for an engine's chat model. A library that is history-correct for whatever history it is given,
but is not yet wired into a product's chats, may say so: "State (S2, library only)".

### 9.7 Edits and reprocessing

Editing a message's text **does not change its commit**. Most edits fix typos or style, and the tags that captures
read were usually stripped from the stored text, so recomputing on every edit would silently roll state back.

An S2 engine MUST offer an explicit **reprocess** action on an assistant message: it runs the captures (9.4 steps
1–3) over the message's current stored text, as edited, against that message's baseline plus the message's own
template part (its picks kept), and **replaces the capture part** of the message's commit with the result, clearing a
previous `capture_error`. The template part is kept. No text is stripped by reprocessing; the message text is not
changed. If a capture fails or times out, the old commit stays and `capture.error` is reported. At S0 the capture part
is empty. A user who wants an edit to change state writes the tag into the text (for
example `[MOOD: cheerful]`) and reprocesses. Because state is defined by replaying commits (9.6), every later
message sees the new value on the next generation.

Hosts MAY let users change chat variables directly. Such a change is recorded as a **manual commit** (`{ops: Op[]}`,
resolved, all or nothing, declared chat variables only) attached to the message (the active swipe) that was last when it
was made, whatever its role; with an empty history, to the chat's start state. It replays after that message's own
commit, if it has one, so switching swipes switches the manual changes with it. Both actions, and an edit (10.1), are
recorded in the trace (`reprocess`, `manual`, `edit`) with before and after values. S1 engines MAY offer either action
without the replay guarantee.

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
  flags?: string;                // subset of "gimsu", each at most once; replaces the default "g" entirely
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
end lies in `[min, max]`; a stored transform ignores `depth`, and `depth` never applies to input `lore`. The reply
being committed has distance 0. `inputs: ["reasoning"]` applies to the reasoning part of an assistant message where
the engine keeps one; reasoning takes its message's distance. System and narrator messages match no input.

On edit, `stored` transforms with `on_edit` run again on the edited stored text, which they may already have changed
once; authors should make such rules idempotent.

### 10.2 Order

Within one effect, transforms run in document order, each on the output of the previous one. Each transform replaces
all matches if `g` is set, else the first (so `"flags": "i"` replaces one match; write `gi` for all). Effects are
independent pipelines that all start from the stored text.

For each message (each lore entry, for input `lore`) and effect, the engine first evaluates, for every transform that
applies to that message, its `when`, then the tags in its `find`, then the tags in its `replace`; then it runs the
pipeline. Each of these evaluations reports its own run-time problems (7.8). A transform filtered out by input,
effect, depth, `enabled` or `on_edit` evaluates nothing and reports nothing; one whose `when` is false evaluates
nothing further; one whose `find` does nothing for that message (it is made only of tags whose output tags all give
`""`, 10.3) does not evaluate its `replace` tags. Every other transform evaluates its `replace` tags before the
pipeline runs, whether or not its pattern then matches, unless its `find` has already skipped it for that message (its
tags exceeded a limit, 7.8, or the pattern does not compile after interpolation, 10.3).

### 10.3 Replacement and inputs

**State.** `when` and the tags of a transform read the state for the history that ends at the message (S2), or the
current state (S1); that state includes the message's own commit and then its manual commits (9.6), so a display
transform on a new reply sees what its captures just wrote, and a continue's `stored` and `display` transforms see its
new commit followed by the target's manual commits. Lore entries (input `lore`) read the assembly's snapshot (8.1
step 2).

**`replace`** may contain:
- `$` sequences as in ECMAScript GetSubstitution, except that index 0 (`$0`, `$00`) is the whole match and `` $` ``
  / `$'` are not interpreted: `$&`, `$1`…`$99` (`$10` with one group is group 1 followed by `0`; a reference to a
  missing group stays literal), `$<name>`, `$$`;
- `{{match}}` or `{{ match }}`: the whole match;
- the name tokens of 6.4 (`{{char}}`, `{{user}}` without inner whitespace, `<BOT>`, `<CHAR>`, `<USER>`);
- `{{ expr }}` output tags reading the roots in 7.8; comment tags (they contribute nothing).

Other tags (control tags, empty tags) are load errors (`logic.parse`). `~` is accepted and trims nothing. Captured
text and interpolated values are inserted literally.

**`find`** may contain `{{ expr }}` output tags with the same roots, and comment tags. Each tag's value is inserted
as a non-capturing group `(?:…)` around the value with exactly these characters escaped: `^ $ \ . * + ? ( ) [ ] { }
| /`. A tag of any kind, comments included, may stand only where an atom may. Whether a tag stands where an atom may
is judged by the syntax rules of the `u` flag, whatever the pattern's flags. A tag anywhere else is a load error
(`logic.parse`): inside a character class; inside an escape (after `\c`, `\x`, `\u`, `\p`, `\P` or `\k`, before
`\cX`, `\xHH`, `\uHHHH`, `\u{…}`, `\p{…}`, `\P{…}` or `\k<name>` is complete); inside a group opener or name (from
`(?` to its `:`, `=`, `!` or `>`); or inside braces (after an unescaped `{` that does not start a tag, before the `}`
that closes it). Control tags, empty tags and an unterminated `{{` in `find` or `replace` are load errors too. A value
is therefore always one literal atom: it can't change the pattern's structure, and a quantifier after a tag repeats
the whole value. Write `\{\{` for literal braces. A pattern that doesn't compile after interpolation skips the
transform for that message (`transform.error`), a safeguard: for a valid transform every value is one escaped atom. A
`find` made only of tags (output and comment tags, nothing else; a `find` of comment tags only included) whose output
tags all give `""` does nothing for that message: its `replace` tags are not evaluated (10.2) and nothing is replaced.

**`trim`**: each string, in order, is removed everywhere in the matched text before the text is substituted for
`$0`, `$&` and `{{match}}`; groups and text outside the match are not affected; empty strings are ignored.

### 10.4 Dialect and the portable profile

Patterns use ECMAScript 2018 syntax (including named groups and lookbehind of variable length). Flags `y`, `d` and
`v` are not allowed. After replacing each `{{ … }}` output tag by a single literal character (and each comment tag
by nothing), a pattern is **portable** when it is valid under the syntax rules of the `u` flag (no Annex B forms),
uses no syntax newer than ES2018, uses no escape whose meaning depends on `u` (only `\p`, `\P` and `\u{…}`) unless
its own flags include `u`, and:

1. it is at most 1,000 UTF-16 code units long;
2. no group that contains an unbounded quantifier (`*`, `+`, `{n,}`) is itself repeated by a quantifier whose
   maximum is greater than 1 (`*`, `+`, `{n,}`, and `{n}` or `{m,n}` with `n > 1`): no nested repetition;
3. it has at most two **broad wildcards**, and no two of them are adjacent. A broad wildcard is an unbounded
   quantifier on `.`, `\s`, `\S`, `\w`, `\W`, `\d`, `\D`, `[^]`, or a set made of a class escape and its complement
   (`[\s\S]`, `[\w\W]`, `[\d\D]`, either order, and `[\p{X}\P{X}]` under `u`), or on a group (capturing,
   non-capturing or named) whose only content is one of these with no quantifier of its own, or such a group. Plain
   groups are transparent, so `(.)*`, `(?:[\s\S])+` and `((.))*` are broad wildcards, while a group with quantified
   content, such as `(.{2})*` or `(.?)*`, is not, and neither is an alternation such as `(.|\s)*`. `\s`, `\w` and `\d`
   count on purpose: the strictest validator a major engine ships counts them too. Narrow classes such as `[^<>]*` or
   `[ \t]*` don't count. Two broad wildcards are adjacent when only group delimiters and quantifiers stand between
   them (`(.*)(.*)` fails); `|` and zero-width assertions separate them;
4. every number in a braced quantifier is at most 1,000,000.

The profile is a **lint, not a performance bound**: some portable patterns still backtrack badly. Engines MUST run
every transform and capture under a **time budget**: for each transform per message and effect, and for each
capture's matching (9.4 step 3). A transform that exceeds it is skipped for that message even if it completes late,
with `transform.timeout`. Engines SHOULD allow at least 50 ms. A timeout makes output machine-dependent, so conformance
tests never rely on one. An engine MAY also skip a transform whose output exceeds a size limit, with
`transform.timeout`.

Validators report `transform.not_portable` for every transform that fails the portable checks, valid or not,
whatever its `profile` says, except one whose `find` cannot be checked: a tag where an atom may not stand, a control,
empty or unterminated tag, or a pattern that does not compile (`regex_pattern`). They report it once more, at
`/requires/transforms` with no id (warning), when `requires.transforms` says `portable` while a valid transform
isn't. A capture or transform pattern that does not compile is `regex_pattern` only; it is not also checked for
portability. `profile: "native"` on a passing transform is allowed (info). An engine that runs a non-portable
transform reports a warning; one that refuses it, an error. `transform.not_portable` is a load diagnostic: an engine
reports it once when it loads the preset, not for each message. Captures MUST be portable (a non-portable capture is
`preset.invalid`).

Calibration (December 2026): a 685-pattern pack that passes the strictest validator a major engine ships also
passes these four rules, so packs written for that engine are portable (open question Q5).

## 11. Data is inert (security)

1. **No executable code** (decision D-JS). MORS Logic is the only logic in a MORS document. EJS, JavaScript,
   STscript and any other embedded language are not part of MORS. A conforming engine MUST NOT evaluate any
   template language other than MORS Logic in MORS content: `<% … %>` in a MORS file is literal text, even in an
   engine that evaluates EJS elsewhere. Validators report `foreign_template` (warning) once per string that contains
   a `<%` … `%>` pair, at the first `<%`, in every string of the document except `native` and `extensions` (opaque
   data), `when` (where `<%` is a parse error anyway) and the regex sources `find` and `pattern` (where it is text
   to match).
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

## 12. Sampling, delivery, forbidden fields, native data, extensions

```ts
type Sampling = {
  temperature?: number; top_p?: number; top_k?: number; top_a?: number; min_p?: number;
  frequency_penalty?: number; presence_penalty?: number; repetition_penalty?: number;
  reasoning_effort?: "auto" | "min" | "low" | "medium" | "high" | "max";
  bias?: Array<{ text: string; value: number }>;   // logit bias as text; value from -100 to 100
  stop?: string[];
};
```

Sampling values are **hints**: engines MAY ignore them, and users' own settings win. Other sampler names go to
`extensions`.

`reasoning_effort` asks for a level of reasoning. `low`, `medium` and `high` are levels as the provider defines them;
`min` and `max` are the lowest and the highest level the model offers; `auto` leaves the level to the provider's
default, which is not the same as an absent `reasoning_effort` (that says nothing). Engines map these values to
whatever the provider supports.

`bias` is a logit bias given as text, never as token ids. Each entry's `text` is non-empty and taken literally (a
leading space is part of it); its `value` is a number from −100 to 100: negative discourages the text, positive
encourages it. The engine maps `text` to the target model's tokens and applies `value` to each of them; how text maps
to tokens is the engine's business, because it depends on the model's tokenizer. Like every sampling value, `bias` is
a hint: engines MAY ignore it, and engines or providers without logit bias ignore it. Token-id lists are not portable
(16).

**Delivery hints.**

```ts
type Delivery = {
  merge_system_messages?: boolean;   // default false
  names_field?: boolean;             // default false
};
```

`delivery` holds hints for the adapter that sends the assembled message list to a model API (§2). It does not change
the canonical message list: the list the preset produces, and every trace and test of it, are the same with or
without it. Engines MAY ignore delivery hints.

- `merge_system_messages`: send consecutive `system` messages as one message, their texts joined with `"\n"`.
- `names_field`: send the speaker name of each user and assistant message (the name 6.2 would use for a prefix) in
  the API's `name` field, where the API has one. The message text is not changed: a `names` prefix (6.2) stays in the
  text.

Role post-processing of the kind some apps offer per connection (modes such as "merge", "semi", "strict" or "single")
is connection behaviour, not preset data: it goes in `native`, not in `delivery`. `delivery` counts for no profile
(13): Core is enough to ignore it.

**Forbidden**: endpoints, API keys, passwords, proxy settings, account or provider identifiers. Producers MUST NOT
write them anywhere in the file (including `native` and `extensions`); importers converting from other formats MUST
drop them and report `import.connection_dropped`. Validators check the reserved member names, at any depth:
`api_key`, `apiKey`, `secret_key`, `access_token`, `password`, `proxy`, `proxy_password`, `reverse_proxy`,
`endpoint`, `custom_url`, `api_url`, `base_url` (a validator can't tell an API key from other text, so names are what it
checks). A reserved member name is `preset.invalid` (check `reserved_name`) at the member's path; values are never
checked. A file that fails the schema is still checked for reserved names and for nothing else: a reserved name that
the schema also rejects fails both checks (as in MORS Lore §3.2), and no other static check runs on a refused file.
Two places hold names the creator chooses and are not checked: the keys of a placement switch's `cases`,
valid or not (choice values, 5.4), and anything inside a variable's `default` (9.2). A choice answer called `proxy`
or a story map with a `password` entry is therefore fine; the same names anywhere else, `native` and `extensions`
included, are not.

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

An engine states what it implements, e.g. "MORS Preset 0.1: Core, Logic, State (S2), Transforms (portable)", or
"State (S2, library only)" (9.6). A preset's `requires.profiles` lists what it uses; validators derive it if absent.
A member counts when it is present with a value other than its default (`evaluate: "normal"` and `requires.state:
"S0"` don't count), whether or not its item is valid; a template or expression with a parse error (7.8) adds nothing
of its own, and one whose only load errors are of the other kinds (an unknown root, a wrong arity, a root it may not
read) counts like any other. A derived set includes the profiles a profile builds on (State brings Logic).
Validators warn once (`preset.profiles`, at `/requires/profiles`) when a declared `requires.profiles` leaves out a
profile the preset uses. The declared list is compared as written with the derived set: it must name every profile
the preset uses, Core and the profiles a used profile builds on included, so `["core", "state"]` leaves out Logic
(State brings Logic) and `[]` leaves out Core. An empty `captures` or `transforms` list is not a use.

| A preset uses | Profile |
|---|---|
| options, blocks, sources, output tags, `#if`, comments, `#raw`, non-random functions | Core |
| `#set turn.*`, `#each`, `evaluate`, `random`, `weighted`, `randint`, `roll` | Logic |
| `chat` variables, any read or write of `chat`, `captures`, `pick`, `requires.state` above S0 | State |
| `transforms` | Transforms |

## 14. Diagnostics

| Code | Level | When |
|---|---|---|
| `preset.invalid` | error | schema violation (the file is refused, 7.8), or a static check of §3–§10 (3); capture and transform patterns that don't compile (`regex_pattern`); non-portable captures; a reserved member name (12) |
| `logic.parse` | error | load-time template or expression error (7.8); the item is skipped |
| `logic.type` | warning | runtime type problem (7.4, 9.2); also load-time type lints (4.1, 7.1, 9.2) |
| `logic.limit` | error | a limit in 7.8 exceeded (7.8 says what is skipped) |
| `option.invalid_selection` | warning | 4.2 |
| `block.depth_without_history` | warning | 5.4: once per assembly that places a depth insertion without a valid history block; also at load, once for each block with a depth placement, valid or not, in a preset without a valid history block (a placement switch counts once, when one of its cases or its `default` is a depth placement; one whose `by` is not a single choice counts only by its `default`, 7.8) |
| `block.override_ignored` | warning | 5.3: `override` on a block with a `history` source (one for each such block); the override is ignored |
| `lore.unbound_anchor` | warning | 6.3; also at load, when neither character anchor is placed |
| `source.unknown_channel` | info | 6.3 |
| `assembly.prefill_unsupported` | warning | 8.1 |
| `budget.overflow` | warning | 8.3 |
| `state.unsupported`, `state.level` | warning | 9.6 |
| `state.replay` | warning | 9.6: a commit operation that no longer applies |
| `capture.error` | error | 9.4 step 3 |
| `transform.timeout` | warning | 10.4 |
| `transform.error` | warning | 10.3: a transform could not run on a message and was skipped for it |
| `transform.not_portable` | info, warning or error | 10.4: declared `native` but portable (info); not portable (warning, or error from an engine that refuses it) |
| `preset.profiles` | warning | 13: a declared `requires.profiles` leaves out a profile the preset uses |
| `foreign_template` | warning | 11 |
| `import.connection_dropped` | info | 12 |

Diagnostics carry the id of the block, option, capture or transform (for `state.replay`, the history message's id;
for a problem in a variable declaration, the variable's `name`) and a `path` to the member that holds the mistake: the
`find` or `pattern` string for a pattern problem (`regex_pattern`, `transform.not_portable` at warning or error level,
`capture_not_portable`, and a matching failure of `capture.error`); the `profile` member for the info-level
`transform.not_portable` (a passing transform declared `native`); `/captures/<i>/ops/<j>` for a failed capture
operation; `/captures/<i>/ops/<j>/var` for `capture_var`, one for each operation that writes an undeclared variable,
and for the `logic.type` lint on a key path into a variable that is not declared `map` or `any` (7.1); the `group` or
`parent` member for an undeclared group; the `id` of the later item for a duplicate (`value` for a choice, `name` for
a variable), and the later block's `source` (`/blocks/<i>/source`) for `history_blocks` and `duplicate_source`;
`/requires/profiles` and `/requires/transforms` for the requires-level reports; the string that holds the expression
or template, for a problem found in it at load or at run (`/blocks/<i>/content`, `/blocks/<i>/when`,
`/options/<i>/when`, `/captures/<i>/when`, `/transforms/<i>/when`, `/transforms/<i>/find`, `/transforms/<i>/replace`);
`/variables/<i>/default` for a default that does not match its `type`; `/captures/<i>/ops/<j>` for a capture write
whose value does not match the declared `type`; `/blocks/<i>/override` for `block.override_ignored`;
`/blocks/<i>/placement` for `block.depth_without_history` at load; `/blocks/<i>/placement/by` for `placement_switch`
on the `by`, and `/blocks/<i>/placement/cases/<value>` for each key that is not a value; `/blocks` for the load form
of `lore.unbound_anchor`; `/options/<i>` for `option.invalid_selection` (`/blocks/<i>` for a block toggle's). The run
forms of `block.depth_without_history` and `lore.unbound_anchor`, and `budget.overflow`, have no id and no path. For
strings, `pos` is a position in the string `path` points to: 1-based line and column in UTF-16 code units, and the
0-based UTF-16 offset; lines end at LF, CRLF or CR. An error at the end of an expression points just after its last
character that is not whitespace; any other load error points at the first character of the token that cannot be
accepted.

Diagnostics may carry **`data`**, an object. These members are normative, and conformance compares only them:

- `data.reason` of `option.invalid_selection`: `count`, `duplicate`, `unknown`, `range`, `type` (4.2);
- `data.reason`, `data.capture`, `data.match` and `data.op` of `capture.error` (9.4 step 3);
- `data.limit` of `logic.limit`: `loops`, `draws`, `depth`, `output`, `size`, `work` (7.8);
- `data.slot` and `data.fallback` of `lore.unbound_anchor` at run, as MORS Lore §6.8 gives them (`slot`: the anchor,
  or `named:<outlet>`; `fallback`: the anchor the entries went to, or `null` when they were dropped);
- `data.check` of `preset.invalid`: `schema` (the file is not JSON, is not a MORS preset, or fails the schema),
  `duplicate_id`, `duplicate_group`, `duplicate_variable`, `unknown_group`, `group_cycle`, `duplicate_choice`,
  `choice_range`, `number_range`, `option_default`, `option_cycle`, `placement_switch`, `history_blocks`,
  `duplicate_source`, `capture_var`, `regex_pattern`, `capture_not_portable`, `reserved_name`.

Other members are informative. How many diagnostics one schema violation gives, and which `path` and `pos` each
carries, is up to the validator.

Load diagnostics are reported once, when the preset is loaded and checked, and not again in a run: `preset.invalid`,
`logic.parse`, the load-time lints of `logic.type` (4.1, 7.1, 9.2), `block.override_ignored`,
`transform.not_portable`, `preset.profiles`, `foreign_template`, and the load forms of `block.depth_without_history`
and `lore.unbound_anchor`. The others are reported when their condition occurs. `block.depth_without_history` and
`lore.unbound_anchor` have both a load form and a run form (5.4, 6.3); an engine that checks and runs a preset
reports both.

## 15. Trace (reserved for MORS Trace 0.3)

The assembly stage of a trace records, per run: the effective option values; the seed and clock; the target; the
snapshot it started from; every block **in document order** with whether it ran and why not (`generation_type`,
`toggle_off`, `when_false`, `invalid`), its phase, placement and message indexes, and its result reason (`source_empty`,
`empty`, `override_applied`, `override_blocked`, `limit`, `trimmed`); the origin of every message (a block, with the
lore entries it carries; an example message or separator; a history message; the card's depth prompt; an `at_depth` lore
entry; a continue's partial text; MORS Trace 0.3 §2.5); every read, of any root, with its unit and position, and every
write with values; every random draw (index, function, block, position, `u`, result); staged picks; staged writes;
budget removals; and the prompt-effect transform records (history ids, and a lore entry by its ref, MORS Trace 0.3
§2.9).

The commit stage records, per reply: its status (or the discard reason), `R`, captures in document order with
whether they ran, their matches and ranges in text order, the resolved operations and `no_match`; the merged
stripped ranges; the commit (9.5); the state after; the stored and display text; and the transforms applied per
effect. It also records the reads of capture `when` expressions and of transform `when` expressions and tags, with
their positions, as the assembly stage records those of blocks (the reads of prompt transforms belong to
the assembly stage). Reprocess and manual commits are recorded with before and after values (9.7), an edit with the
stored text before and after and the `stored` transforms with `on_edit` that it re-ran, and a user message as it was
stored with the `stored` transforms that ran on it (10.1).

Per-block token counts are optional and name their counter. A trace MAY summarise read, written or state values above a
size it states (chat writes are kept whole: they are the commit's template operations). The shapes go into the trace
schema in 0.3.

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
| logit bias as token-id lists (`[123, 456]`) | not portable (ids depend on the model's tokenizer): kept in `native`; bias written as text goes to `sampling.bias` |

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

## Annex B. Splitting example dialogues (informative)

Hosts that keep a card's examples as one text commonly split it like this:

- A line holding only `<START>` (ASCII case-insensitive) separates dialogues; text before the first `<START>` is a
  dialogue too, split the same way.
- A line starting with `{{user}}:`, `<USER>:` or the persona's name followed by `:` starts a user message; one
  starting with `{{char}}:`, `<BOT>:`, `<CHAR>:` or the character's name followed by `:` starts an assistant message.
  The `<…>` forms are ASCII case-insensitive; the speaker prefix is removed.
- Other lines continue the current message; a line with no current message starts a system message.
- Messages that are empty after trimming are dropped.

## Open questions

- ~~**Q1. Syntax.**~~ **Decided (2026-12-22): `{{ … }}`** with the formal grammar of §7, because preset authors
  already write it in every engine. A Jinja subset is not pursued.
- ~~**Q2. Truthiness of `"0"` and `"false"`.**~~ **Decided (2026-12-22): falsy**, as in 7.4. Captured state is text,
  and `"0"` / `"false"` must test false. Engines that treat every non-empty string as true need a conformance fix.
- ~~**Q3. Global writes.**~~ **Decided (2026-12-22): read-only in 0.1.** Global state can't follow a chat's history
  (a swipe in one chat can't roll back another chat), so presets don't write it. Revisit only with a concrete need.
- ~~**Q4. Message edits.**~~ **Decided (2026-12-22): edits keep the commit; S2 engines offer an explicit reprocess
  action and manual commits** (9.7).
- **Q5. Portable regex limits.** Calibrated on one 685-pattern pack (10.4). Needs the engine's own validator
  source and more packs, and a decision on the 20% of patterns in typical unported packs that fail, mostly nested
  repetition (keep them as `native`, or relax). The profile is a lint; known slow portable shapes (`(a|aa)*c`,
  `[^<]*[^<]*!`) are left to the time budget.
- **Q6. Block toggles share the option namespace** (4.4). Simple; a separate `blocks.*` root is the alternative.
- **Q7. Interactive output and display contract.** Buttons, drafts, forks and the sanitiser profile: next modules.
- **Q8. Instruct / text completion module.** Planned (decided 22.12: chat messages only in 0.1).
- **Q9. Extra diagnostics in conformance.** Should a runner allow extra `info` diagnostics that a case doesn't list?
- **Q10. Reasoning in history.** 0.1 never lays reasoning out as history (6.2); some models benefit from recent
  reasoning. A later version may add an opt-in.
- **Q11. Prefill on a continue.** When a prefill block also runs on `continue`, the list ends with the prefill and then
  the partial text (8.2): two assistant messages. Which of them is "the prefill" that `R` leaves out (9.4) and that a
  case's `includes_prefill` means?
