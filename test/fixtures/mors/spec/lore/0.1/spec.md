# MORS Lore 0.1 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **draft for discussion**. First draft 2026-12-22; revised 2026-12-23 with the agreed findings of two
independent reviews, an engine comparison, and the decisions recorded in the changelog.
Machine-readable schema: [`schemas/lore/0.1/schema.json`](../../../schemas/lore/0.1/schema.json).
Companion documents: [MORS Preset 0.1](../../preset/0.1/spec.md) (places the slots, defines name substitution),
[MORS Trace 0.2](../../trace/0.2/spec.md) (records every decision this algorithm makes).

Key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

---

## 1. Goals and non-goals

Goals:

1. **One file that every engine can read**, from keyword engines (SillyTavern, Risu, Chub, Wyvern, Agnai, Marinara
   Engine, Lumiverse) to scripted ones (JanitorAI) and retrieval-only ones (Saucepan). Each reads as much as it
   supports.
2. **Defined behaviour, not just defined fields.** V2/V3 standardised the field names and left matching and
   insertion "up to the application". Lore 0.1 specifies the activation algorithm, so two conforming engines given the
   same chat, books and seed activate the same entries in the same order.
3. **Losses are explicit.** A consumer declares what it implements; anything beyond that is preserved but not
   executed, and the consumer says so. An entry is never activated by ignoring a condition the consumer can't
   evaluate (4.2).
4. **Superset of Character Card V2/V3 lorebooks.** Every V2/V3 `character_book` converts to Lore without loss of
   behaviour that V2/V3 actually define.
5. **Conformance tests are part of the standard** (section 8).

Non-goals for 0.1:

- Story state (variables, rules, scripts). Reserved for a state module (section 9). Timed effects are derived from
  the chat's activation history (6.4), not stored.
- Prompt assembly. Where a slot sits in the final prompt is decided by the preset ([MORS Preset](../../preset/0.1/spec.md));
  Lore only names the slots (section 5).
- Executable code inside a lorebook ([decision 0002](../../../decisions/0002-no-executable-code.md)).

## 2. Design decisions (and why)

| # | Decision | Reason |
|---|---|---|
| D1 | **Two layers: Lore and Activation.** An entry is lore (content and metadata); how it gets selected lives in a separate `activation` object. | Saucepan separates lore from rules, JanitorAI mixes them into code, and ST/V2 mix them into fields. Splitting the two lets a retrieval-only engine take the Lore layer and honestly ignore the rest. |
| D2 | **No control syntax inside `content`.** V3 `@@decorators` convert to structured fields on import. Lore text is data: the only processing is name substitution (Preset §6.4). | If an engine doesn't know a decorator, `@@depth 4` ends up in the prompt verbatim. ST supports 2 of ~20 V3 decorators. |
| D3 | **`order` and `priority` are separate and have fixed directions.** `order`: lower is placed earlier. `priority`: higher survives budget cuts. | V2 already separates them, but with the opposite word sense ("lower priority value = discarded first"), and V3 lets budget fall back to `insertion_order` when `priority` is absent. ST has no priority and cuts by order. JanitorAI's own docs give opposite directions for "priority" in two articles. |
| D4 | **Probability is a number in [0, 1].** | ST uses 0–100, JAI Advanced uses 0–1 or "40%", and a real exporter passes 0.4 into ST's 0–100 field. |
| D5 | **Every entry has a stable string `id`; identity across books is (binding, id).** | ST keys entries by uid in an object, V2 uses an array with an optional numeric id, and Risu ids are optional strings. Two books can both contain an entry `mill`. |
| D6 | **Explicit chaining (`emits` tags) alongside text recursion.** | JAI Advanced's tag triggers are deterministic and debuggable; ST-style recursion ("a key appears in another entry's text") is kept for compatibility. |
| D7 | **Matching is Unicode-aware and specified.** | JAI Advanced normalises text to `[a-z0-9 ]`, which silently drops Cyrillic and CJK. Whole-word matching is undefined for languages without spaces. |
| D8 | **Unknown data survives.** Vendor data goes to namespaced `extensions` (`"x-st"`, `"x-risu"`, …) and MUST be round-tripped. | Same rule as V2 `extensions`, which the ecosystem already follows. |
| D9 | **Profiles describe what an engine implements;** an engine never activates an entry by skipping a condition it doesn't implement. | No engine implements everything (ST: 2 of ~20 V3 decorators; JAI: no depth/roles; Saucepan: no keys). A Keyword engine that ignored `probability: 0` would turn "never" into "always". |
| D10 | **`portable` rules are normative; engine behaviour is annexed** ([decision 0001](../../../decisions/0001-portable-and-native.md)). | Engines disagree on details (budget overflow, probability vs groups, word boundaries). The portable rules are tested; `native:<engine>@<version>` annexes describe an engine for comparison and migration. |
| D11 | **Retrieval is evidence, not a trigger.** | Similarity search is non-deterministic and engine-specific. Lore lets an entry accept retrieval evidence; conformance cases supply the evidence as input; live retrievers are evaluated in the benchmark. |
| D12 | **Randomness is addressed, not sequenced.** Each roll is a function of (seed, purpose, binding, entry, pass). | Results then don't depend on the order in which books or candidates are visited. |

## 3. File shape

```ts
type MorsLore = {
  format: "mors.lore";             // MUST
  version: "0.1";                  // MUST
  book: BookMeta;
  scan?: ScanSettings;             // book-level defaults (Keyword profile and up)
  joiner?: string;                 // text between two entries of this book in one slot; default "\n"
  entries: Entry[];                // MUST; may be empty; order of the array has no meaning
  extensions?: Record<string, unknown>;
};

type BookMeta = {
  id?: string;                     // stable id, e.g. a URI or UUID
  name: string;
  description?: string;            // never sent to the model
  language?: string;               // BCP 47, default language of entries
  authors?: string[];
  license?: string;                // SPDX id or URL
  source?: string[];               // provenance chain, append-only (as in CCv3)
  revision?: string;               // opaque; changes whenever content changes (supports "live" books)
  namespace?: string;              // books with the same namespace share tags and groups (6.6); default: none
  tags?: string[];
  state?: unknown;                 // reserved for the state module; preserve, never interpret
};

type Entry = {
  // ---- Lore layer (Core) ----
  id: string;                      // MUST, unique within the book
  title?: string;                  // human label; MAY be used by retrieval engines; never inserted by itself
  content: string;                 // MUST; the only text inserted into the prompt
  parent?: string;                 // id of another entry => chapters/subchapters (organisation only)
  enabled?: boolean;               // default true; false => never activated, in any profile
  comment?: string;                // author notes, never sent to the model
  language?: string;               // overrides book.language; one language per entry
  tags?: string[];                 // organisation/search; NOT activation tags (see `emits`)

  // ---- Activation layer (Keyword / Extended) ----
  activation?: Activation;         // absent => selection is engine-defined (Core) or the entry is never a candidate
  placement?: Placement;           // absent => slot "after_character"
  order?: number;                  // default 100; lower is placed earlier within a slot
  priority?: number;               // default 0; higher survives budget cuts first

  extensions?: Record<string, unknown>;
};

type Activation = {
  mode: "always" | "triggered" | "manual";   // manual = only via an explicit user/agent action
  triggers?: Trigger[];            // OR: any matching trigger makes the entry a candidate
  secondary?: {                    // filter applied to keyword/regex candidates
    logic: "and_any" | "and_all" | "not_any" | "not_all";
    keys: KeyPattern[];
  };
  window?: { min_messages?: number; max_messages?: number };  // chat length gates (min_messages is ST "delay")
  greetings?: number[];            // only when the chat's selected greeting is one of these (0-based)
  retrieval?: boolean;             // the entry accepts retrieval evidence (6.3); default false
  probability?: number;            // [0,1], default 1  (Extended)
  group?: {                        // inclusion group: at most one winner per group name  (Extended)
    names: string[];
    weight?: number;               // default 100
    select?: "weight" | "order" | "score";   // default "weight"
  };
  emits?: string[];                // activation tags this entry fires when activated  (Extended)
  recursion?: {                    // text-based recursion  (Extended)
    triggerable_by_lore?: boolean; // default true
    can_trigger?: boolean;         // default true
  };
  timing?: { sticky?: number; cooldown?: number };   // in generations (6.4)  (Extended)
  scan?: Partial<ScanSettings>;    // per-entry override (not `budget`)
  budget_exempt?: boolean;         // default false
  when?: unknown;                  // reserved for the state module (section 9); preserve, never interpret
};

type Trigger =
  | { type: "keyword"; keys: KeyPattern[] }
  | { type: "regex"; pattern: string; flags?: string }    // 6.2; flags subset "imsu"; `u` always applies
  | { type: "tag"; tag: string };                        // fires when another activated entry emits it

type KeyPattern = string | {
  text: string;
  case_sensitive?: boolean;        // default false
  whole_words?: boolean;           // default: scan.whole_words
  prefix?: boolean;                // default false: the key also matches as the start of a longer word ("stem*")
};

type ScanSettings = {
  depth: number | "all";           // last N chat messages scanned; default 2
  include_names: boolean;          // prefix each message with "Name: "; default true
  sources: Array<"chat" | "character" | "persona" | "scenario" | "lore">;  // default ["chat"]
  whole_words: boolean;            // default true
  max_recursion: number | "unlimited";   // recursion passes after the first; default 3; 0 = off
  budget?: {
    tokens?: number;               // at most one of tokens / context_fraction
    context_fraction?: number;     // (0, 1]
    max_entries?: number;          // cap on activated entries
  };
};

type Placement =
  | { slot: "before_character" | "after_character" | "before_examples" | "after_examples"
            | "before_scenario" | "after_scenario" | "author_note_top" | "author_note_bottom"
            | "prompt_top" | "prompt_bottom" | "before_chat" | "personality_append" | "scenario_append" }
  | { slot: "at_depth"; depth: number; role?: "system" | "user" | "assistant" }
  | { slot: "named"; name: string };   // a named outlet the preset places
```

### 3.1 Static checks

Rules the schema can't express are static checks; a violation is `lore.invalid` with the check named:
duplicate entry ids (`duplicate_id`), a `parent` that names no entry (`unknown_parent`) or forms a cycle
(`parent_cycle`), a regex trigger that doesn't compile or isn't allowed (6.2, `regex_pattern`), a group whose
members all have weight 0 (`zero_weights`), `window.min_messages > max_messages` (`window_range`), and a budget
with both `tokens` and `context_fraction` (`budget_units`). An engine that still loads the book skips the invalid
entries and reports them; it never activates them.

## 4. Profiles and claims

### 4.1 Profiles

A consumer MUST state its profile. A producer SHOULD write data in the lowest profile that expresses the intent.

| Profile | Must implement | Typical engine |
|---|---|---|
| **Core** | Read `entries[].{id,title,content,parent,enabled}`; preserve everything else on re-export. Selection is engine-defined (retrieval, "all", or manual); `retrieval` evidence (6.3) if it retrieves. | Saucepan-style retrieval |
| **Keyword** | Core + `mode` always/triggered, `keyword` triggers (with `prefix`), `secondary`, `window`, `greetings`, `scan` (depth, names, whole_words, case), `order`, `priority`, `budget` (tokens or fraction, `max_entries`, per book and merged), slots `before_character` / `after_character`, and the algorithm in section 6 without the Extended steps. | V2 readers, Agnai |
| **Extended** | Keyword + `regex` and `tag` triggers, `emits`, recursion, `probability`, `group`, `timing`, all slots including `at_depth` with roles and `named`. | SillyTavern, Risu, Marinara Engine, Lumiverse, Chub |

The first stable target is **Keyword** together with the diagnostic tooling (Trace); Extended stays experimental
until two independent implementations agree on its conformance cases.

### 4.2 Unsupported conditions

An engine that doesn't implement a condition an entry uses (`secondary`, `window`, `greetings`, `probability`,
`group`, `timing`, a regex or tag trigger, a slot) MUST NOT activate the entry as if the condition weren't there. It
suppresses the entry and reports `lore.unsupported` with the entry and the feature. Two exceptions keep books
usable: an unsupported ordinary slot falls back to `after_character` (5.1), and `emits` that an engine can't chain
are simply not followed.

### 4.3 Claims

Conformance is claimed separately for three things:

- **Interchange**: import, edit and export a book without losing data (unknown members and `extensions` included).
- **Evaluation**: given the same inputs, the same activation decisions (section 6, checked with section 8).
- **Delivery**: the activated entries reach the slots, roles and depths the book asks for (with a preset, checked
  with Trace).

## 5. Placement slots

Slots name positions in the prompt; the preset decides where they sit and places them (Preset §6.3). Within one
slot, entries are sorted by `order` ascending, then binding rank (6.5), then `id` (code point order), and joined:
between two entries the joiner of the later entry's book is used (default `"\n"`).

`at_depth` with depth `d` inserts the content as a message `d` messages above the end of chat history
(0 = after the last message), with the given role (default `system`). `personality_append` and `scenario_append`
append the slot's text to the card's personality or scenario field, separated by a blank line when the field is not
empty (JanitorAI-style books). Author's Note slots are delivered only when the host's Author's Note is in the prompt.

### 5.1 Unplaced slots

A slot the preset doesn't place falls back to `after_character` (then `before_character`; Preset §6.3), with
`lore.unbound_anchor`. **A `named` outlet the preset doesn't place is never moved**: its entries are dropped and
reported, because an author who keeps text behind an outlet means it to appear only where the outlet is placed.

## 6. Activation algorithm (portable policy; normative for Keyword and Extended)

**Input:** the bound books (6.5), the chat on the current path (messages with author names and roles), the texts of
any extra scan sources, the message count, the selected greeting, the activation history of the path (6.4),
retrieval evidence if any (6.3), the seed, and the cost function and budget. **Output:** for every entry a decision
(MORS Trace 0.2 records it), and the activated entries grouped by slot.

1. **Scan buffer.** For each entry (its own `scan` overrides the book's), take the last `depth` chat messages
   (`"all"`: the whole chat; 0: none). If `include_names`, each is `"{name}: {text}"`. Join them with `"\n"`. Append
   the text of every other listed source, each on its own line (`lore` is the lore buffer of step 7).
2. **Matching** (6.1, 6.2): keyword keys and regex triggers against the buffer.
3. **Candidates.** An entry is a candidate when it is enabled, valid (3.1), not suppressed (4.2), and: `mode` is
   `always`; or `mode` is `triggered` and a `keyword` or `regex` trigger matches; or it has `retrieval: true` and the
   evidence lists it (6.3). `manual` entries become candidates only by explicit request. An entry that is
   **sticky** (6.4) is a candidate regardless of this step and skips steps 4–5.
4. **Filters,** in this order; failing one removes the candidate: `secondary` (keyword and regex candidates only)
   → `window` (message count within `[min_messages, max_messages]`) → `greetings` (the chat's selected greeting is
   listed) → cooldown (6.4).
5. **Probability** (Extended): keep the candidate if `roll("prob") < probability` (6.7). This happens **before**
   group selection, so a failed roll can't win a group.
6. **Groups** (Extended): for every group (6.6), keep exactly one surviving member. `score`: the members with the
   most matched keys and triggers, then `weight` among them; `order`: the highest `order`; `weight`: a weighted
   choice (6.7). Members are considered in (binding rank, id) order. An entry in several groups that wins one is
   removed from the others; groups are resolved in (namespace, name) code-point order.
7. **Chaining and recursion** (Extended): entries with a `tag` trigger matching an `emits` of the activated set
   become candidates. The content of activated entries whose `recursion.can_trigger` is true forms the *lore buffer*;
   entries with `triggerable_by_lore` may match keywords there. Repeat steps 3–7 for new candidates only, at most
   `max_recursion` passes (`"unlimited"`: until a pass adds nothing; this always ends because no entry activates
   twice). `0` turns recursion off.
8. **Budget.** Sort the activated set: `budget_exempt` first, then `mode == "always"`, then `priority` descending,
   then `order` ascending, then binding rank, then `id`. First apply each book's own `budget` (tokens or fraction,
   and `max_entries`) to that book's entries in this order, then the merged budget of the run to all of them.
   Walk the sequence and admit an entry if its cost fits what is left; an entry that doesn't fit is **skipped**
   (`budget_cut`) and the walk continues. `budget_exempt` entries always fit and don't count toward `max_entries`.
   Costs come from the run's cost function (section 8).
9. **Placement.** Group the admitted entries by slot and sort as in section 5; apply 5.1 for unplaced slots.

A trace records, for each entry, the step at which it stopped and why (MORS Trace 0.2 stage model: eligibility,
match, selection, admission, placement).

### 6.1 Normalisation and keys

Apply Unicode NFC to the buffer and the keys. Case-insensitive keys compare with Unicode default case folding.
A match is a **whole word** when neither neighbour of the match is a word character: Unicode categories L, N, M or
Pc (so `_` joins words). A neighbour from a script written without spaces (Han, Hiragana, Katakana, Thai, Lao,
Khmer, Myanmar) never blocks a match, so `whole_words: true` still works in mixed text. A key with `prefix: true`
needs a word boundary only at its start.

### 6.2 Regex triggers

Regex triggers use the rules of Preset `matches()` (Preset §7.5, §10.4): ECMAScript syntax evaluated with flag `u`,
a portable pattern, no lookaround and no backreferences, so every allowed pattern runs in linear time. Flags are
a subset of `imsu`; `u` always applies. A pattern outside these rules is a static error (3.1): the trigger is kept on re-export and never
evaluated.

### 6.3 Retrieval evidence

Retrieval (embeddings, rerankers) is not a trigger. A run MAY supply **evidence**: a list of `(binding, entry,
score?)` that the engine's retriever proposed for this generation. Entries with `retrieval: true` that appear in
the evidence become candidates (step 3) and go through steps 4–9 like any other candidate. Conformance cases supply
evidence as input; how good a retriever is belongs to the benchmark, not to conformance.

### 6.4 Timed effects

`timing` is derived from the **activation history of the current path**: the set of entries each earlier
generation activated, as recorded with its accepted reply. An entry activated by a generation stays **sticky** for
the next `sticky` generations; after that (or after the activating generation, without `sticky`) it is in
**cooldown** for `cooldown` generations, during which step 4 removes it. Because the history is read from the path,
swipes, regenerations, deletions and forks give the right timers by construction, and nothing is stored outside the
chat. Generations that are discarded (failed, stopped, `quiet`) leave no history.

### 6.5 Bindings and merging

A run binds one or more books, each with a **binding id** and a **rank**. Default ranks follow the usual insertion
order: chat books, then persona books, then character books, then global books; within one kind, in the order
bound. All bound books form one candidate pool. Entry identity is `(binding id, entry id)`: two books may both
contain `mill`. Ties in budget and placement are broken by rank (sections 5 and 6).

### 6.6 Tags and groups across books

`emits`, `tag` triggers and group names are local to their book, unless books declare the same `book.namespace`, in
which case they share one space. Two books both called "Town" therefore never chain or compete by accident.

### 6.7 Randomness

Every random decision has an **address**. For a probability roll it is `"prob" ␀ binding ␀ entry ␀ pass`; for a
weighted group choice `"group" ␀ namespace ␀ name ␀ pass` (`␀` is U+0000, the whole string UTF-8). Let `h` be the
64-bit FNV-1a hash of the address. The roll is `u = (x >> 11) / 2^53` with `x = mix64((seed ⊕ h) + 0x9E3779B97F4A7C15)`
(wrapping 64-bit arithmetic), where `mix64` is the SplitMix64 mixing function (Preset §7.7). A weighted choice
returns the first member, in (binding rank, id) order, whose cumulative weight exceeds `u × total`. Rolls don't
depend on the order in which candidates are visited, and a roll for one entry never shifts another's.

## 7. Mapping from existing formats

| Lore 0.1 | V2/V3 | SillyTavern (native) | Risu | Agnai | JanitorAI | Wyvern | Saucepan |
|---|---|---|---|---|---|---|---|
| `id` | `id` (opt.) | `uid` | `id` (opt.) | — (index) | — | `entry_id` | chapter `id` |
| `title` | `name` | `comment` | `comment` | `name` | `name` | `comment` | chapter `title` |
| `content` | `content` (strip `@@`) | `content` | `content` | `entry` | `content` / `personality`+`scenario` | `content` | chapter `text` |
| `parent` | — | — | `folder` | — | — | — | subchapter |
| `enabled` | `enabled` | `!disable` | — | `enabled` | `enabled` | `enabled` | — |
| `mode` | `constant`→always | `constant` | `alwaysActive` | — | no keys→always | `constant` | (Core only) |
| keyword keys | `keys` | `key` | `key` (comma string) | `keywords` | `keys` / `keywords` | `keys` | — |
| regex (portable subset, 6.2) | `use_regex` | `/…/` keys | `useRegex` | — | — | — | — |
| `secondary` | `selective`+`secondary_keys` (and_any) | `keysecondary`+`selectiveLogic` | `secondkey` | — | `requireAny/All/None`, `notAll` | `secondary_keys`+`key_logic` | — |
| `order` | `insertion_order` | `order` | `insertorder` | `weight` | list order | `insertion_order` | — |
| `priority` | `priority` | — | `@@priority` | `priority` | `priority` 1..5 (Advanced) | — | — |
| `probability` | — | `probability`/100 | `activationPercent`/100 | — | `probability` (0–1 or "N%") | — | — |
| `group` | — | `group`, `groupWeight`, `groupOverride`, `useGroupScoring` | — | — | Inclusion group, Group Weight | — | — |
| `emits` / `tag` | — | — | — | — | `triggers` / `tag` (Advanced) | — | — |
| `window` | `@@activate_only_after` | `delay` → `min_messages` | — | — | `minMessages` / `maxMessages` | `delay` → `min_messages` | — |
| `greetings` | `@@is_greeting` | — | — | — | — | — | — |
| `prefix` keys | — | — | — | `*` / `?` wildcards (→ `prefix`, or a regex trigger) | `stem*` | — | — |
| `retrieval` | — | vector matching | — | — | — | — | chapters (embeddings only) |
| `timing` | `@@keep_/dont_activate_after_match` (partial) | `sticky`, `cooldown` | — | — | — | `sticky`, `cooldown` | — |
| `placement` | `position` / `@@depth`, `@@role`, `@@position` | `position` 0–7 (incl. Author's Note top/bottom), `depth`, `role`, `outletName` | `@@` decorators | — | `personality_append` / `scenario_append` | `position` | engine-decided |
| `joiner` | — | `"\n"` | — | — | `"\n\n"` | — | — |
| `scan.depth` | `scan_depth` / `@@scan_depth` | `scanDepth` | book `scanDepth` | — | `WINDOW_DEPTH` | — | — |
| `whole_words` | — | `matchWholeWords` | `fullWordMatching` | — | always (ASCII only) | `whole_words_only` | — |

V3 decorators with no Lore field (`@@is_user_icon`, `@@disable_ui_prompt`, `@@instruct_depth`
and Risu-only ones) are preserved in `extensions["x-ccv3"].decorators` as strings.

### 7.1 Marinara Engine and Lumiverse

Both engines are SillyTavern-like keyword engines. The fields below are taken from their user guides (UI labels,
not JSON field names) and should be checked against their import/export code before writing converters.
Sources: Marinara [overview](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/overview.md),
[entries](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/entries.md),
[token budgets](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/token-budgets.md) and
[semantic search](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/semantic-search.md);
Lumiverse [Keywords & Activation](https://lumiverse.chat/guides/world-books/keywords-and-activation/),
[Positions & Depth](https://lumiverse.chat/guides/world-books/positions-and-depth/),
[Advanced Features](https://lumiverse.chat/guides/world-books/advanced-features/) and
[Creating Entries](https://lumiverse.chat/guides/world-books/creating-entries/).

| Lore 0.1 | Marinara Engine | Lumiverse | Difference from Lore 0.1 |
|---|---|---|---|
| `title` | entry Name | entry name | — |
| `content` | Content (prompt macros allowed) | content | Marinara expands macros beyond `{{char}}`/`{{user}}` (Q5) |
| `comment` | — (Description is read only by the Knowledge Router agent, never by the main model) | Comment | Marinara Description is an agent hint, not an author note; preserve it in `extensions` |
| `parent` | entry folders (nestable, each with an enable switch) | — | a disabled folder stops its entries; Lore `parent` is organisation only, so converters must set `enabled: false` on the children |
| `enabled` | Enabled; plus per-chat entry switches | enabled | per-chat overrides have no Lore field |
| `mode` | entry type Normal / Constant / Selective | constant | Selective = `triggered` + `secondary`; Constant still obeys timing and probability, as Lore `always` does |
| keyword keys | Primary Keys (chips) | primary keywords (comma list) | — |
| `whole_words` | Whole Words, default **off** | Match Whole Words, default **off**; global force switch | Lore default is `true` |
| `case_sensitive` | Case Sensitive, default off | Case Sensitive, default off; global force switch | — |
| regex | Regex toggle | Use Regex | — |
| `secondary` | Selective + AND Any / AND All / NOT Any / NOT All | AND / **OR** / NOT / NOT All | Lumiverse OR (primary or secondary) converts to a second keyword trigger; Lumiverse has no AND All |
| `order` | Order, default 100, lower earlier; also decides budget trimming | Order value, lower first within a position and depth | — |
| `priority` | — | Priority; Min Priority cut-off (constants exempt) | Marinara keeps Constant entries first, then entries matching the latest messages, then the rest by Order, skipping any that do not fit; Min Priority has no Lore field |
| `probability` | Probability %, default 100 | Probability % behind a Use Probability toggle | ×1/100; Lumiverse rolls before delay/cooldown checks (Lore checks them first) |
| `group` | Group: one entry per reply | Group, Group Weight, Group Override (applied after probability) | Marinara guide documents no weights or selection mode |
| `timing` | Sticky, Cooldown, Delay, **Ephemeral** (counts activations) | Sticky, Cooldown, Delay | Ephemeral counts activations: state, waits for section 9. SillyTavern-style delay is `window.min_messages`; Lumiverse Delay (the keyword present for N consecutive turns) has no Lore field |
| `placement` | Before character definitions (default) / After character definitions / @ Depth (default 4, role default System) / Outlet | Before / After Main Prompt, Before / After Author's Note, At Depth (with role), Before / After Example Messages | Marinara maps 1:1 to Lore `before_character` / `after_character` / `at_depth` / `named`. Lumiverse's Author's Note positions map to `author_note_top` / `author_note_bottom`; it lists no named outlet; its position codes 0–6 match SillyTavern's `position` 0–6, so a converter can reuse that mapping |
| `scan.depth` | book Scan Depth, default **2**, 0 = whole chat | Global Scan Depth, default **unlimited**; per-entry override | Lore default 2; per-entry depth does not limit Lumiverse vector retrieval |
| `scan.max_recursion` | Recursive (default **off**), Max Depth 1–10, default 3 | Max Recursion Passes, default 3 | Marinara recursion is opt-in per book |
| `scan.budget` | Token Budget per book (default 2048) and per chat (default 8192); 0 = none | Max Token Budget, default unlimited; constants never dropped | Lore has per-book and merged budgets (6, step 8); `always` entries can be dropped unless `budget_exempt`, which converters set for engines that never drop constants |
| `budget.max_entries` | Entry Limit per book (1–1000, default 100) | Max Activated Entries (constants count but are never evicted) | per book and merged; `budget_exempt` entries don't count |
| `retrieval` | Vectors (per book), Vector Limit (default 10), No Vector per entry | vectorized entries | retrieval is evidence (6.3), supplied as input in conformance cases |
| — | Decision activation: a Decision model judges a yes/no statement; **Require** filters an entry that already qualifies, **Trigger** is an extra activation route | — | no Lore equivalent; a judged condition, reserved for the state module (section 9) |
| — | — | `wi-exclude` regions skipped by scanning | no Lore equivalent |
| book scope | Global / Linked (character, persona) / per chat; lorebook sets | world books | Marinara: a book cannot be both global and linked |

## 8. Conformance tests

Conformance cases use the `mors.lore.case` format, described with the other fixture formats in
[`tests/FORMAT.md`](../../../tests/FORMAT.md). A case holds every input of one generation and the expected
decisions:

- `books`: bindings `{binding, rank, kind, book}` (the book inline or by path);
- `chat`: messages on the path with `name`, `role`, `text`, and for earlier generations the entries they activated
  (the activation history, 6.4); `greeting`: the selected greeting; `sources`: character, persona and scenario text;
- `evidence`: retrieval evidence (6.3), if any;
- `seed` as a decimal string; `cost`: the cost function (`{"kind": "codepoints/4"}`, or fixed costs per entry);
  `budget`: the run's merged budget;
- `expect`: the activated entries per slot in order, the slot texts, and the decision of any listed entry in MORS
  Trace 0.2 vocabulary (stage, result, reason), plus diagnostics. Comparison rules are those of `mors.preset.case`.

Cases never depend on a model's tokenizer or on a live retriever. This format is also the first deterministic
component of the agentic RP benchmark: it checks that the harness gives the model the right lore, separately from
what the model does with it.

## 9. Reserved: state module

Saucepan Playbooks (variables, rules before/after a reply, LLM-judged conditions, Lua), JanitorAI scripts and
Marinara's Decision activation show real demand for story state and judged conditions. Lore reserves `book.state`
and `activation.when` (a condition over state, as in MORS Preset) and defines nothing in them. Character, persona
and tag filters (SillyTavern), JanitorAI tag gates and `nameBlock`, and activation counters (Marinara "Ephemeral")
wait for it; until then converters keep them in `extensions`.

## 10. Example

```json
{
  "format": "mors.lore",
  "version": "0.1",
  "book": { "name": "Harbor Town", "language": "en", "license": "CC-BY-4.0" },
  "scan": { "depth": 4, "include_names": true, "sources": ["chat"], "whole_words": true, "max_recursion": 2 },
  "entries": [
    { "id": "places", "title": "Places", "content": "" },
    {
      "id": "mill", "parent": "places", "title": "The Old Mill",
      "content": "The old mill burned down ten winters ago; locals say the miller's ghost still grinds at night.",
      "activation": {
        "mode": "triggered",
        "triggers": [ { "type": "keyword", "keys": ["mill", "miller"] } ],
        "secondary": { "logic": "not_any", "keys": ["windmill"] },
        "emits": ["ghost-lore"]
      },
      "order": 100, "priority": 5
    },
    {
      "id": "ghosts", "title": "Ghosts",
      "content": "Ghosts in Harbor Town can't cross running water.",
      "activation": { "mode": "triggered", "triggers": [ { "type": "tag", "tag": "ghost-lore" } ], "probability": 0.5 },
      "placement": { "slot": "at_depth", "depth": 2, "role": "system" }
    }
  ]
}
```

With the chat "Tell me about the old mill near the windmill.", `mill` is a candidate (key `mill`) and is removed by
its secondary filter (`windmill` present), so nothing activates.

## 11. Open questions

Decided on 2026-12-23 (see the changelog): Q1 probability before groups (portable); Q2 boundaries next to scripts
without spaces; Q3 retrieval as evidence; Q4 slots aligned with MORS Preset; Q5 name substitution only; Q6 tokens,
with the cost function fixed by conformance cases; Q7 `book.revision`; Q8 one pool with binding ranks; Q9 one
language per entry; Q10 timers derived from history.

- **Q11** Should `max_entries` count `budget_exempt` entries? (0.1: no.)
- **Q12** Native annexes for engines other than SillyTavern: who writes and maintains them?

## Annex A. `native:sillytavern` notes (informative)

Known differences between SillyTavern's World Info and the portable rules, to be pinned by golden snapshots of a
specific version:

| Topic | Portable (Lore 0.1) | SillyTavern |
|---|---|---|
| Probability vs groups | roll before groups | roll applies to any activation; grouped entries are commonly set to 100% |
| Budget overflow | skip and continue | stop at the first entry that doesn't fit |
| Budget order | `budget_exempt`, `always`, `priority`, `order` ascending | constant entries first, then by order (no priority field) |
| Word boundaries | Unicode L/N/M/Pc, no-space scripts never block | ASCII `\W` |
| `max_recursion: 0` | off | unlimited (bounded by the budget); converters map it to `"unlimited"` |
| `delay` | `window.min_messages` | delay in chat messages |
| Name prefix in the scan buffer | `"Name: "` | a `\x01` marker before each name |
| Min Activations | — | scans back past the depth until enough entries activate |
| Ties in insertion | `order`, rank, `id` | book order |
| Author's Note slots | delivered only when the Author's Note is in the prompt | dropped when the Author's Note is disabled |
