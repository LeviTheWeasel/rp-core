# MORS Lore 0.1 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **draft for discussion**, revision 6 of 2026-12-24. First draft 2026-12-22; revision 1 (2026-12-23) folded
in two independent reviews, an engine comparison and the decisions recorded in the changelog; revision 2 answers the
notes of the first independent implementation; revision 3 (2026-12-23) answers the implementation's notes on
revision 2; revision 4 (2026-12-24) answers its notes on revision 3; revision 5 (2026-12-24) answers its notes on
revision 4; revision 6 of 2026-12-24 adds the sentences that MORS Trace 0.3 needs (see the changelog).
Machine-readable schema: [`schemas/lore/0.1/schema.json`](../../../schemas/lore/0.1/schema.json).
Companion documents: [MORS Preset 0.1](../../preset/0.1/spec.md) (places the slots, defines name substitution),
[MORS Trace 0.2](../../trace/0.2/spec.md) (records every decision this algorithm makes), and the
[MORS Trace 0.3](../../trace/0.3/spec.md) draft (6.9).

Key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

---

## 1. Goals and non-goals

Goals:

1. **One file that every engine can read**, from keyword engines (SillyTavern, Risu, Chub, Wyvern, Agnai, Marinara
   Engine, Lumiverse) to scripted ones (JanitorAI) and retrieval-only ones (Saucepan). Each reads as much as it
   supports.
2. **Defined behaviour, not just defined fields.** V2/V3 standardised the field names and left matching and
   insertion "up to the application". Lore 0.1 specifies the activation algorithm, so two conforming engines given the
   same inputs (section 6) activate the same entries in the same order.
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
| D8 | **Vendor data survives.** Vendor data goes to namespaced `extensions` (`"x-st"`, `"x-risu"`, …) and MUST be round-tripped; members this spec doesn't define are not allowed (3). | Same rule as V2 `extensions`, which the ecosystem already follows. |
| D9 | **Profiles describe what an engine implements;** an engine never activates an entry by skipping a condition it doesn't implement. | No engine implements everything (ST: 2 of ~20 V3 decorators; JAI: no depth/roles; Saucepan: no keys). A Keyword engine that ignored `probability: 0` would turn "never" into "always". |
| D10 | **`portable` rules are normative; engine behaviour is annexed** ([decision 0001](../../../decisions/0001-portable-and-native.md)). | Engines disagree on details (budget overflow, probability vs groups, word boundaries). The portable rules are tested; `native:<engine>@<version>` annexes describe an engine for comparison and migration. |
| D11 | **Retrieval is evidence, not a trigger.** | Similarity search is non-deterministic and engine-specific. Lore lets an entry accept retrieval evidence; conformance cases supply the evidence as input; live retrievers are evaluated in the benchmark. |
| D12 | **Randomness is addressed, not sequenced.** Each roll is a function of the seed and the roll's address (6.7). | Results then don't depend on the order in which books or candidates are visited. |

## 3. File shape

```ts
type MorsLore = {
  $schema?: string;                // the URL of this schema, for editors; engines ignore it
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
                                   //   (reported at match, `no_key_match`)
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
  | { type: "regex"; pattern: string; flags?: string }    // 6.2; flags subset "imsu", each at most once; `u` always applies
  | { type: "tag"; tag: string };                        // fires when another activated entry emits it

type KeyPattern = string | {
  text: string;
  case_sensitive?: boolean;        // default false
  whole_words?: boolean;           // default: scan.whole_words
  prefix?: boolean;                // default false: the key also matches as the start of a longer word ("stem*")
};

type ScanSettings = {              // every member optional; absent members take their defaults
  depth?: number | "all";          // last N chat messages scanned; default 2
  include_names?: boolean;         // prefix each user and assistant message with "Name: "; default true
  sources?: Array<"chat" | "character" | "persona" | "scenario" | "lore">;  // default ["chat"]; "lore": no effect in 0.1
  whole_words?: boolean;           // default true
  max_recursion?: number | "unlimited";   // recursion passes after the first; default 3; 0 = off
  budget?: {
    tokens?: number;               // at most one of tokens / context_fraction
    context_fraction?: number;     // (0, 1], of the host's context size
    max_entries?: number;          // cap on admitted entries; budget_exempt ones don't count
  };
};

type Placement =
  | { slot: "before_character" | "after_character" | "before_examples" | "after_examples"
            | "before_scenario" | "after_scenario" | "author_note_top" | "author_note_bottom"
            | "prompt_top" | "prompt_bottom" | "before_chat" | "personality_append" | "scenario_append" }
  | { slot: "at_depth"; depth: number; role?: "system" | "user" | "assistant" }
  | { slot: "named"; name: string };   // a named outlet the preset places
```

Members not defined here are not allowed; vendor data goes in `extensions`. Absent members of `ScanSettings` take
their defaults; an entry's `activation.scan` overrides the book's member by member (never `budget`).

### 3.1 Static checks

Rules the schema can't express are static checks. A violation makes entries invalid and is reported as `lore.invalid`
with the check named:

- `duplicate_id`: two or more entries share an id; every entry that shares it is invalid.
- `regex_pattern`: a regex trigger's pattern doesn't compile or isn't allowed, or its flags repeat a letter (6.2);
  the entry is invalid. Flags that are not a string, or hold a letter outside `imsu`, fail the schema only.
- `zero_weights`: in a book without a namespace, a group whose `select` is `weight` (step 6) and whose members,
  valid or not, all have weight 0, a group of one member included: all its members are invalid. A member whose
  `weight` is not a number counts as the default 100. A group with no `select` (step 6: none of its members is valid
  apart from this check) is not checked. Groups of a namespace can span books, so a zero total there is left to the
  run-time rule of 6.7.
- `window_range`: `window.min_messages > max_messages`; the entry is invalid.
- `reserved_name`: a reserved member name (3.2).

`parent` is organisation only and never changes what activates, so a broken parent invalidates nothing: a `parent`
that names no entry (`unknown_parent`, reported for the entry that names it) or forms a cycle (`parent_cycle`,
reported for every entry on the cycle) is a `lore.lint` warning with the check named, and the engine ignores that
entry's `parent`.

A book that fails the schema outside `entries`, or holds a reserved name outside its entries (3.2), is invalid as a
whole (`lore.invalid`, check `schema` or `reserved_name`, or both) and is not bound: its entries are not checked and
take no part in the run, and a trace lists neither the book nor decisions for its entries. An entry that fails the
schema or a check of this section is invalid: the engine skips it, reports it, and uses the rest of the book. An
entry without a usable id (missing, not a string or empty) has no ref: each finding about it (`lore.invalid` or
`lore.lint`) carries the binding and `data.index`, the entry's position in `entries` counted from 0, and a trace
has no decision for it. An invalid entry is never activated. A validator reports one `lore.invalid` per invalid
entry and check, with the entry's ref (for an entry without a usable id, the binding and `data.index`).

### 3.2 Connection data

Connection data is forbidden in a lorebook as in MORS Preset §12: producers MUST NOT write it, and importers drop it
(`import.connection_dropped`). Validators check the reserved member names of Preset §12 at any depth except inside
`book.state` and `activation.when`; a reserved name is `lore.invalid` (check `reserved_name`). Inside an entry it
makes that entry invalid; anywhere else it makes the whole book invalid (3.1). It is reported as 3.1 says, once for
the entry or the book however many reserved names it holds; a reserved name that the schema also rejects fails both
checks.

## 4. Profiles and claims

### 4.1 Profiles

A consumer MUST state its profile. A producer SHOULD write data in the lowest profile that expresses the intent.

| Profile | Must implement | Typical engine |
|---|---|---|
| **Core** | Read `entries[].{id,title,content,parent,enabled}`; preserve everything else on re-export. Selection is engine-defined (retrieval, "all", or manual); `retrieval` evidence (6.3) if it retrieves. | Saucepan-style retrieval |
| **Keyword** | Core + `mode` always/triggered/manual, `keyword` triggers (with `prefix`), `secondary`, `window`, `greetings`, `scan` (depth, names, sources, whole_words), per-key `case_sensitive`, `order`, `priority`, `budget` (tokens or fraction, `max_entries`, per book and merged), slots `before_character` / `after_character`, and the algorithm in section 6 without the Extended steps. | V2 readers, Agnai |
| **Extended** | Keyword + `regex` and `tag` triggers, `emits`, recursion, `probability`, `group`, `timing`, all slots including `at_depth` with roles and `named`. | SillyTavern, Risu, Marinara Engine, Lumiverse, Chub |

A Core engine's own selection replaces `mode` and all triggers. 4.2 still applies to the other conditions: a Core
engine never selects an entry that uses a condition it doesn't evaluate, nor a `manual` entry without a request.

The first stable target is **Keyword** together with the diagnostic tooling (Trace); Extended stays experimental
until two independent implementations agree on its conformance cases.

### 4.2 Unsupported conditions

An engine that doesn't implement a condition an entry uses (`secondary`, `window`, `greetings`, `probability`,
`group`, `timing`, a regex or tag trigger, a slot) MUST NOT activate the entry as if the condition weren't there. It
suppresses the entry and reports `lore.unsupported` with the entry and the feature. An entry uses a condition when
the member is present with a value that can change the outcome: `secondary`; `window` with `min_messages` above 0 or
any `max_messages`; a non-empty `greetings`; `probability` below 1; `group`; `timing` with `sticky` or `cooldown`
above 0; a `regex` or `tag` trigger; a slot the engine doesn't support. An empty `greetings` list is the same as
none. `activation.when` is not a condition in this version (section 9): an engine preserves it and evaluates the
entry as if it were absent.

Two exceptions keep books usable. First, an engine that doesn't support a slot other than `at_depth` and `named`
treats it as an unplaced ordinary slot (5.1): its entries go to `after_character` if it is placed, else to
`before_character` if it is placed, else are dropped, with `lore.unbound_anchor` and without `lore.unsupported` (the
entry is not suppressed); this covers the append and Author's Note slots too. While the host leaves its Author's
Note out, the Author's Note slots' entries are dropped as section 5 says, in every profile, with no fallback and no
diagnostic. Second, `emits` that an engine can't chain are not followed. An unsupported `at_depth` or `named`
placement suppresses the entry (`lore.unsupported`, feature `slot`). A `manual` entry needs no support: an engine
that accepts no requests never activates it (6, step 3).

### 4.3 Claims

Conformance is claimed separately for three things:

- **Interchange**: import, edit and export a book without losing data (every member, `extensions` included).
- **Evaluation**: given the same inputs, the same activation decisions (section 6, checked with section 8).
- **Delivery**: the admitted entries reach the slots, roles and depths the book asks for (with a preset, checked
  with Trace).

A claim names the profile and the policy, for example "MORS Lore 0.1 Evaluation: Keyword, portable".

## 5. Placement slots

Slots name positions in the prompt; the preset decides where they sit and places them (Preset §6.3). Within one
slot, entries are sorted by `order` ascending, then binding rank (6.5), then `id` (code point order), and joined:
between two entries the joiner of the later entry's book is used (default `"\n"`). `at_depth` entries are not
joined: each is its own message, placed as Preset §5.4 says. An entry whose content is empty goes through every step
like any other (it costs what the cost function gives for empty text and counts toward `max_entries`); it is not
joined into its slot's text, and an `at_depth` entry with empty content gives no message. If it is placed, its result
is `fired_empty`; if its slot or outlet is dropped (5.1), or the Author's Note is left out, it stops at placement
like any other entry.

`at_depth` with depth `d` inserts the content as a message `d` messages above the end of chat history
(0 = after the last message), with the given role (default `system`). `personality_append` and `scenario_append`
append the slot's text to the card's personality or scenario field (Preset §6.3 gives the separator). Author's Note
slots are delivered with the host's Author's Note, only while it is in the prompt (Preset §6.3); while it is left
out, their entries are dropped with no diagnostic, and their decisions are `placement` stops, reason `unbound_slot`.
They still count as admitted for the activation history (6.4).

### 5.1 Unplaced slots

An ordinary slot (any slot except `at_depth`, `named`, the append slots and the Author's Note slots) that the preset
doesn't place falls back to `after_character` if it is placed, else to `before_character` if it is placed, else its
entries are dropped (Preset §6.3). Entries that fall back keep their own order and are appended after the entries of
the slot they fall into; when several slots fall back, they are appended in the order of the Preset `LoreAnchor`
list, then `personality_append`, then `scenario_append` (the order in which section 3 lists the slots).

**A `named` outlet the preset doesn't place is never moved**: its entries are dropped, because an author who keeps
text behind an outlet means it to appear only where the outlet is placed.

Each unplaced slot or outlet that has admitted entries (an entry with empty content counts, 5) is reported once with
`lore.unbound_anchor` (`fallback`: the slot used, or `null`). A trace reports dropped entries at placement with
`unbound_outlet` (outlets) or `unbound_slot` (slots).

The append slots and the Author's Note slots never fall back and are never reported unbound: they are delivered with
the card field or with the Author's Note (5, Preset §6.3). The append slots are never unplaced: their text becomes
part of the card field, wherever the preset uses it. `at_depth` entries are never unplaced either: depth insertions
go wherever the host keeps them (Preset §5.4). A consumer that doesn't support a slot at all is a different case
(4.2).

## 6. Activation algorithm (portable policy; normative for Keyword and Extended)

**Input:**

- the bound books (6.5);
- the chat: the messages of the current path that the prompt's history would carry (Preset §6.2, §8.2), before any
  trimming (lore runs before the budget of Preset §8.3), with author names and roles. Hidden messages are left out
  and the greeting is included; for regenerate, swipe and continue, the target and everything after it are left
  out. The **message count** is the number of these messages;
- the texts of any extra scan sources (step 1), the selected greeting, and requests for `manual` entries, if any;
- the activation history of the path (6.4), and retrieval evidence if any (6.3);
- the seed (6.7), the cost function, the run's merged budget and the host's context size (step 8);
- the slots and outlets the host's prompt places (Preset §6.3; all of them when there is no preset), and whether the
  host's Author's Note is in the prompt (5).

**Output:** for every entry a decision (MORS Trace 0.2 records it, 6.9), the admitted entries grouped by slot, and
the generation's activation history (6.4).

**Terms.** Passes are numbered from 0: the direct scan is pass 0 (step 7). An entry is **activated** when it passes
steps 3–6 in some pass; the activated entries of a run are its **selected set**. An activated entry that passes the
budget (step 8) is **admitted**. Wherever this section orders by `id`, binding id or name, it compares code points,
as section 5 does.

1. **Scan buffer.** Each entry uses its effective scan settings (3). If `sources` lists `chat`, take the last
   `depth` chat messages (`"all"`: the whole chat; 0: none), oldest first, each text as stored (not trimmed). If
   `include_names`, each user and assistant message is `"{name}: {text}"`, with the name as in Preset §6.2; system
   messages get no prefix. Then come the other listed sources, one part each, in this order: `character`,
   `persona`, `scenario`. The buffer is these parts (each chat message is one part) joined with `"\n"`; with no
   parts it is empty. `character` is the card description, then the personality, joined with `"\n"`; `scenario` is
   the card scenario; `persona` is the persona description; each after name substitution (Preset §6.4) and before
   any append-slot entries of this run. `lore` in `sources` is accepted and has no effect in 0.1: text recursion
   reads the lore buffer whatever `sources` says (step 7).
2. **Matching** (6.1, 6.2): keyword keys and regex triggers against the buffer.
3. **Candidates.** An entry is a candidate when it is valid (3.1), enabled, not suppressed (4.2), and: `mode` is
   `always`; or `mode` is `triggered` and a `keyword` or `regex` trigger matches; or it has `retrieval: true` and the
   evidence lists it (6.3). A `manual` entry becomes a candidate only by explicit request, never through triggers or
   evidence; a requested entry skips steps 4–6. A valid, enabled, unsuppressed entry that is **sticky** (6.4) is a
   candidate whether or not it matched, and skips steps 4–6.
4. **Filters,** in this order; failing one removes the candidate:
   - `secondary`: `and_any`: at least one secondary key matches; `and_all`: every secondary key matches; `not_any`:
     no secondary key matches; `not_all`: at least one secondary key does not match. Secondary keys are matched like
     keyword keys (6.1) against the same buffer. `secondary` removes a candidate only when every route that made it
     a candidate in this pass was a keyword or regex match; `always`, tag, evidence, sticky and requested candidates
     skip it.
   - `window`: the message count is within `[min_messages, max_messages]`.
   - `greetings`: the chat's selected greeting is listed. Greeting 0 is the card's first message; 1 and up are its
     alternate greetings in order. If the chat has no selected greeting, an entry with `greetings` fails the filter.
     An empty list is the same as none.
   - cooldown (6.4).
5. **Probability** (Extended): keep the candidate if `roll("prob") < probability` (6.7). No roll is made when
   `probability` is 0 (the candidate stops with `chance`) or 1 (it is kept). This happens **before** group
   selection, so a failed roll can't win a group.
6. **Groups** (Extended): for every group (6.6), keep at most one member (sticky members aside, below). A group's
   members are the entries of its scope (6.6) whose `activation.group.names` lists its name, valid or not; they are
   considered in (binding rank, id) order. All members of a group SHOULD have the same `select`; if they don't, the
   group uses the `select` of its first member in (binding rank, id) order that is valid apart from the check
   `zero_weights` (3.1), whether or not that member is a candidate. A group with no such member has no `select`:
   none of its members can run, and it gives no `group_select`. Validators, and engines when they load the books
   (6.8), warn (`lore.lint`, check `group_select`) for each member they can see whose `select` differs from that of
   a group it belongs to, with that member's ref, once per entry however many of its groups it differs from (6.8).
   - `weight`: a weighted choice among the surviving members (6.7).
   - `order`: the member with the highest `order` wins (unlike placement, where lower comes first); a tie goes to the
     first in (binding rank, id) order.
   - `score`: an entry's score is the number of distinct primary keys that matched, plus one per matched regex
     trigger and one per fired tag trigger, in the pass where it became a candidate. Secondary keys don't count, and
     entries that became candidates by another route score 0. Among the members with the highest score, a weighted
     choice decides (6.7), drawn only when more than one is tied.

   Groups are resolved in name order (code points) within each scope, a namespace or a book without one; groups of
   different scopes share no members. An entry that loses a group stops (`group_lost`) and is taken out of every
   group not yet resolved; an entry that wins a group is taken out of the groups not yet resolved too, so it never
   loses another. Sticky entries (6.4) are not subject to group selection: a group with sticky members keeps all of
   them, and its other candidates stop with `group_lost`; Trace `group.winner` is the first sticky member in
   (binding rank, id) order. Apart from sticky members, a group has at most one activated member per run: in a later
   pass, a group that already has one takes no new member, its new candidates stop with `group_lost`, and the
   earlier member is the winner.
7. **Chaining and recursion** (Extended). In a pass p ≥ 1, two routes make new candidates of entries that have not
   been candidates yet:
   - **tags**: an entry with a `tag` trigger that matches an `emits` of an activated entry becomes a candidate in
     the pass after the one in which that entry was activated;
   - **text recursion**: an entry whose `recursion.triggerable_by_lore` is true also matches its keys and regex
     triggers against the *lore buffer*, appended to its buffer as one more part (step 1), whatever its
     `scan.sources` say. A key or pattern matches **in the lore buffer** when it matches the entry's buffer with the
     lore buffer appended but not without it; a match across the `"\n"` that joins them counts. The lore buffer of
     pass p is the content, after name substitution, of the entries activated in passes before p whose
     `recursion.can_trigger` is true, in (pass, binding rank, id) order, joined with `"\n"`.

   `recursion.triggerable_by_lore` and `recursion.can_trigger` govern only text matching against the lore buffer;
   tag triggers and `emits` are not affected. Each pass repeats steps 3–6 for the new candidates. Each entry goes
   through steps 4–6 at most once per run, in the first pass in which it becomes a candidate; an entry removed at
   steps 4–6 is not reconsidered. An entry that has not been a candidate may become one in a later pass, and no
   entry activates twice.

   An entry may become a candidate in pass p ≥ 1 only if p is at most its effective `max_recursion` (the entry's,
   else the book's, else 3; `"unlimited"` has no bound); otherwise it stops at match with `recursion_limit`, `pass`
   p, whether or not pass p runs. Tag chaining and text recursion share these passes: with `max_recursion: 0`,
   neither tags nor lore text wake further entries. After a pass that activated at least one entry, another pass
   runs if some entry could be woken in it, whether or not the lore buffer changed: a `triggered` entry that has not
   been a candidate, is enabled, valid and not suppressed, has a `tag` trigger, or a keyword or regex trigger while
   its `recursion.triggerable_by_lore` is true, and whose effective `max_recursion` allows the pass. That pass
   counts even when it activates nothing. A Keyword engine runs only pass 0.
8. **Budget.** Sort the selected set: `budget_exempt` first, then `mode == "always"`, then `priority` descending,
   then `order` ascending, then binding rank, then `id`. First walk each book's entries, in this order, against that
   book's own `budget` (tokens or fraction, and `max_entries`); then walk the entries that passed their book's
   budget, in the same order, against the merged budget of the run. An entry is cut at most once.
   - An entry's cost is the cost of its content after name substitution, without joiners, under the run's cost
     function (section 8). A `context_fraction` budget is that fraction of the host's context size, in the cost
     function's units: the product computed as an IEEE-754 double, rounded down (so 0.29 of 100 is 28).
   - An entry fits when its cost is at most what is left and admitting it keeps the count of admitted non-exempt
     entries at most `max_entries`; otherwise it is **skipped** (`budget_cut`) and the walk continues. Trace
     `cost.left` is what is left of the budget that cut it (its limit minus the cost already charged), absent when
     that budget has no limit in cost units.
   - `budget_exempt` entries are admitted without a check; their cost is subtracted from what is left (which may
     become negative), and they don't count toward `max_entries`.
   - `tokens: 0` and `max_entries: 0` admit no entry except `budget_exempt` ones. To set no limit, leave the member
     out.

   Entries woken in step 7 stay activated even when the entry that woke them is cut here.
9. **Placement.** Group the admitted entries by slot and sort as in section 5; apply 5.1 for unplaced slots.

A trace records, for each entry, the step at which it stopped and why (6.9).

### 6.1 Normalisation and keys

Apply Unicode NFC to the buffer and the keys. Case-insensitive keys compare under Unicode default case folding (the
full mappings, CaseFolding.txt statuses C and F, without the Turkic T mappings), followed by NFC, applied to both the
buffer and the key. Keys and regex patterns get no name substitution (Preset §6.4): `{{char}}` in a key is matched
as written.

A match is a **whole word** when neither neighbour of the match is a word character: Unicode categories L, N, M or
Pc (so `_` joins words). For a case-insensitive key, the boundary rule reads neighbours in the folded text. A
neighbour from a script written without spaces never blocks a match, so `whole_words: true` still works in mixed
text; a neighbour belongs to such a script when its Script_Extensions contains Han, Hiragana, Katakana, Thai, Lao,
Khmer or Myanmar. The whole-word rule applies to every key, including keys that contain spaces or letters of scripts
written without spaces. A key with `prefix: true` needs a word boundary only at its start. A key matches when any of
its occurrences satisfies the boundary rule.

Character properties are those of the Unicode version the engine implements, 15.1 or later; conformance cases use
only characters whose properties are the same in all those versions.

### 6.2 Regex triggers

Regex triggers use the rules of Preset `matches()`, by reference (Preset §7.5, §10.4): ECMAScript syntax evaluated
with flag `u`, a portable pattern, no lookaround, no backreferences, no number above 1,000 in a braced quantifier,
and no chain of nested braced quantifiers whose counts multiply to more than 1,000 (Preset §7.5). Flags are a subset
of `imsu`, each at most once; `u` always applies. A pattern outside these rules, or a repeated flag, fails the static
check `regex_pattern` (3.1): its entry is invalid and never activated, and the trigger is kept on re-export.

Regex triggers run on the NFC buffer, with the pattern as written; `i` uses ECMAScript's case-insensitive matching
under `u`, which can differ from the folding of keys (6.1). A regex trigger matches when the pattern finds a match
in the buffer, as `matches()` does; an empty match counts. A regex trigger whose pattern and flags follow these rules
(flags that fail the schema don't) and whose pattern finds a match in the empty string (run on `""` with its flags;
`u` always applies) is a `lore.lint` warning, check `empty_match`; the entry stays valid. Only `""` is tried. The
check reads only `pattern` and `flags`, so it applies whether or not the trigger, another trigger or the entry fails
the schema or another check, and an entry gets one `empty_match` however many of its triggers match `""` (6.8).

Allowed patterns can be matched in linear time by an automaton-based matcher. An engine that uses a backtracking
matcher MUST run each regex trigger under a time budget (as Preset §10.4); a trigger that runs over it doesn't
match and is reported with `lore.regex_timeout` (warning) on the entry, naming the trigger. Conformance cases never
rely on a timeout.

### 6.3 Retrieval evidence

Retrieval (embeddings, rerankers) is not a trigger. A run MAY supply **evidence**: a list of `(binding, entry,
score?)` that the engine's retriever proposed for this generation. Entries with `retrieval: true` that appear in
the evidence become candidates (step 3) and go through steps 4–9 like any other candidate. Conformance cases supply
evidence as input; how good a retriever is belongs to the benchmark, not to conformance. Evidence that names no
bound entry, an entry without `retrieval: true`, or a `manual` entry is ignored. `score` is informative. Evidence
applies to pass 0.

### 6.4 Timed effects

`timing` is derived from the **activation history of the current path**. The activation history of a generation is
the set of entries admitted at step 8, including those later dropped at placement (5.1) or with the Author's Note
(5). A generation counts when its reply is accepted and becomes an assistant message on the path; its history is
recorded with that message. An accepted `continue` replaces the history of the message it extends. Greetings,
messages people typed, impersonations, `quiet` and failed generations, and stopped replies, kept or not, record no
history and don't count; a kept stopped `continue` leaves the target's history as it was (Preset §9.3). Hidden
messages keep their history.

An entry admitted by a generation stays **sticky** for the next `sticky` generations; after that it is in
**cooldown** for `cooldown` generations, during which step 4 removes it. Precisely: number the generations of the
path 0, 1, …. A generation **fires** an entry when the entry is in its history and was not sticky at that
generation. For the current generation g and the entry's latest fire a, the entry is sticky when
1 ≤ g − a ≤ `sticky`, and in cooldown when `sticky` < g − a ≤ `sticky` + `cooldown`. The entry's current `timing`
values apply. Because the history is read from the path, swipes, regenerations, deletions and forks give the right
timers by construction, and nothing is stored outside the chat.

### 6.5 Bindings and merging

A run binds one or more books, each with a **binding id**, a **kind** and a **rank**. A binding's kind is `chat`,
`persona`, `character` or `global` (Trace scope `card` is `character`). Ranks are integers; a lower rank comes first.
Without explicit ranks, books are ranked by kind in that order (the usual insertion order), then in the order bound.
Binding ids are unique within a run; books of equal rank are ordered by binding id (code point order). All bound
books form one candidate pool. Entry identity is `(binding id, entry id)`: two books may both contain `mill`. Ties
in budget and placement are broken by rank (sections 5 and 6).

### 6.6 Tags and groups across books

`emits`, `tag` triggers and group names are local to their book, unless books declare the same `book.namespace`, in
which case they share one space. Two books both called "Town" therefore never chain or compete by accident. Tag
names, group names and namespaces compare by code points after NFC; they are case-sensitive.

### 6.7 Randomness

Every random decision has an **address** (`␀` is U+0000, the whole string UTF-8):

- a probability roll: `"prob" ␀ binding ␀ entry ␀ pass`;
- a weighted choice in a group of a namespace: `"group" ␀ namespace ␀ name ␀ pass`;
- a weighted choice in a group of a book without a namespace: `"lgroup" ␀ binding ␀ name ␀ pass`.

`pass` is the pass number (step 7), written in decimal ASCII digits without sign or leading zeros; Trace `pass` uses
the same numbering. A group's name and namespace are written after NFC (6.6). The seed is the generation's 64-bit
seed (Preset §7.7). In JSON it is a decimal string up to 2^64−1, or `0x` with up to 16 hex digits.

Let `h` be the 64-bit FNV-1a hash of the address: start from the offset basis `0xcbf29ce484222325` and, for each
byte, set `h = (h ⊕ byte) × 0x100000001b3`. The roll is `u = (x >> 11) / 2^53` with
`x = mix64((seed ⊕ h) + 0x9E3779B97F4A7C15)`, where `mix64` is the SplitMix64 mixing function (Preset §7.7):
`z = (z ⊕ (z >> 30)) × 0xBF58476D1CE4E5B9`, then `z = (z ⊕ (z >> 27)) × 0x94D049BB133111EB`, then
`z ⊕ (z >> 31)`. All arithmetic wraps at 64 bits.
[`tests/lore/roll-vectors.json`](../../../tests/lore/roll-vectors.json) gives worked values.

A weighted choice is drawn only among two or more members; a sole survivor wins without a draw. Weights are summed
as IEEE-754 doubles in member order, (binding rank, id), and the first member whose running sum is greater than
`u × total` wins. If the survivors' total weight is 0, no value is drawn, and the first survivor in (binding rank,
id) order wins. Rolls don't depend on the order in which candidates are visited, and a roll for one entry never
shifts another's.

### 6.8 Diagnostics

| Code | Level | When | `data` |
|---|---|---|---|
| `lore.invalid` | error | a schema violation or a static check (3.1, 3.2) | `check`: `schema`, `duplicate_id`, `regex_pattern`, `zero_weights`, `window_range`, `reserved_name`; `index` for an entry without a usable id (3.1) |
| `lore.lint` | warning | a finding that leaves the entry valid (3.1, 6.2, step 6) | `check`: `unknown_parent`, `parent_cycle`, `group_select`, `empty_match`; `index` for an entry without a usable id (3.1) |
| `lore.unsupported` | warning | 4.2 | `feature`: `secondary`, `window`, `greetings`, `probability`, `group`, `timing`, `regex`, `tag`, `slot` |
| `lore.unbound_anchor` | warning | 5.1; also an unsupported slot (4.2) | `slot` (a slot name, or `named:<outlet>`), `fallback` (the slot used, or `null` when dropped) |
| `lore.regex_timeout` | warning | 6.2 | `trigger` (the 0-based index of the trigger in the entry), with the entry's `ref` |
| `import.connection_dropped` | info | 3.2 | — |

`lore.invalid` is reported once per invalid entry and check, with the entry's ref; a finding about the whole book
carries the binding and is reported once per book and check. `lore.lint` is reported the same way, by validators and
by an engine when it loads the books. A lint is reported whether or not the entry is invalid for another reason.
Static checks and lints don't depend on the profile: a Keyword engine reports `regex_pattern` and `empty_match` for
regex triggers it never matches (4.2). `lore.unsupported` is reported once per run for each suppressed entry
(decision `unsupported_condition`, 6.9) and each feature it uses that the engine doesn't implement; an invalid or
disabled entry is not suppressed. `lore.unbound_anchor` is reported once per run for each unplaced slot or outlet
that has admitted entries (an entry with empty content counts; 5.1, Preset §6.3). Conformance compares the members
listed here and no others. Entries of the Author's Note slots that are dropped because the note is left out are not
reported (5), and the append slots and the Author's Note slots are never reported unbound because of the preset
(5.1); an engine that doesn't support them at all handles them as 4.2 says.

### 6.9 Decisions in a trace

A trace (MORS Trace 0.2) records every entry's decision. Under the portable policy, the steps map onto Trace stages
and reasons as follows:

| Step | Stops when | Stage, reason |
|---|---|---|
| 3 | invalid (3.1) | eligibility, `invalid` |
| 3 | disabled | eligibility, `disabled` |
| 3 | suppressed (4.2) | eligibility, `unsupported_condition` |
| 3 | `manual`, not requested | eligibility, `manual_not_requested` |
| 3 | no route matched (an entry without `activation` included) | match, `no_key_match` |
| 4 | `secondary` | match, `secondary_logic` |
| 4 | `window` | eligibility, `window` |
| 4 | `greetings` | eligibility, `greeting` |
| 4 | cooldown | eligibility, `cooldown` |
| 5 | roll | selection, `chance` |
| 6 | group | selection, `group_lost` |
| 7 | woken beyond `max_recursion` | match, `recursion_limit` |
| 7 | key only in the lore buffer, `triggerable_by_lore` false | match, `exclude_recursion` |
| 8 | budget | admission, `budget_cut` |
| 9 | unplaced (5.1), or the Author's Note left out (5) | placement, `unbound_outlet` (outlets) / `unbound_slot` (slots) |

When several step 3 rows apply, the first in the table wins: an invalid entry is reported `invalid` whether or not
it is enabled, a disabled entry `disabled` whether or not the engine would suppress it, and a suppressed `manual`
entry `unsupported_condition`. An entry is reported at the step that removed it, in the pass where it became a
candidate; an eligible entry that never became one is reported at match. For an entry that fails `regex_pattern`,
`regex_errors` lists the pattern of each failing trigger as written (without its flags), in trigger order, each
pattern once; a trigger fails when its pattern breaks the rules of 6.2 or its flags repeat a letter. The portable
policy reports both bounds of `window` with `window`; `delay` is for native policies. An admitted entry with empty
content has the result `fired_empty` when it is placed, and so has a placed entry whose text is `""` after the
preset's name substitution and prompt transforms (Preset §6.3, MORS Trace 0.3 §2.4; no conformance format observes
this yet); an entry whose slot or outlet is dropped stops at placement, whatever its content (5, 5.1).

- `pass`: on `recursion_limit`, the pass in which a route would make it a candidate (step 7), whether or not that
  pass runs; on `exclude_recursion`, the first pass that ran whose lore buffer held the key; on `no_key_match`, 0.
- `via`: `constant` (an `always` entry), `sticky`, `manual` (a request), `semantic` (evidence), `tag`, or
  `recursion` (a key or pattern matched in the lore buffer). A keyword or regex match in the scan buffer is
  `secondary` when the entry has a `secondary` filter and passed it, else `key` or `regex`.
- `matched_keys` lists the `text` of each matched primary key as written, in book order (trigger, then key), each
  once; keys count in the pass that `pass` names (Trace §2); a matched regex trigger adds its pattern. Tag,
  `always`, sticky, evidence and requested candidates list none.
- `group.name` is the group's name after NFC (6.6); its scope follows from the entry's binding (local group) or its
  book's namespace (shared group).
- `budget.used` is the total cost of the entries admitted at step 8, exempt ones included, whether or not a merged
  budget is set (`budget.limit` is the merged budget's limit in cost units, a `context_fraction` budget as
  computed in step 8, and `null` when there is no merged budget or it has no limit in cost units).

`recursion_limit` is for an entry that a route would make a candidate in a pass beyond its `max_recursion`. An entry
whose `recursion.triggerable_by_lore` is false is never woken through the lore buffer: when a key of it matches only
there, in a pass that ran, and no tag wakes it, it stops with `exclude_recursion` whatever its `max_recursion`; when
that happens only in a pass that did not run, it stays at `no_key_match`.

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
| `case_sensitive` (on each key) | `case_sensitive` | `caseSensitive` | | | | | |
| `recursion.can_trigger: false` | — | `preventRecursion` | | | | | |
| `recursion.triggerable_by_lore: false` | — | `excludeRecursion` | | | | | |
| `budget_exempt` | — | `ignoreBudget` | | | | | |
| `scan.sources` | — | `matchCharacterDescription`, `matchCharacterPersonality`, `matchPersonaDescription`, `matchScenario` | | | | | |

V3 decorators with no Lore field (`@@is_user_icon`, `@@disable_ui_prompt`, `@@instruct_depth`
and Risu-only ones) are preserved in `extensions["x-ccv3"].decorators` as strings. In the last five rows, empty cells
are not yet checked. Engine-specific value codes (positions, secondary logic, roles) are listed in Annex A.

A converter that can't express an entry's condition in the target format MUST NOT write the entry so that it
activates more often: it writes the entry disabled, or leaves it out, and reports the entry and the condition. A lost
feature that can only make the entry activate less often (an extra trigger, `emits`) is reported.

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

- `policy` (portable unless stated); `books`: bindings `{binding, rank, kind, book}` (the book inline or by path);
- `chat` (the path before the generation, with the activation history, 6.4), `greeting`, `message_count`, and
  `sources` (character, persona and scenario text, given as scanned);
- `evidence`: retrieval evidence (6.3), if any;
- `seed` (as in Preset §7.7), `cost`, `budget` (the run's merged budget) and `context` (the host's context size);
- what the host prompt places (`placed`, `author_note`) and the names for substitution (`names`);
- `expect`: the entries per slot in order, the slot texts, the decision of any listed entry in MORS Trace 0.2
  vocabulary, the addressed rolls, the pass count, the budget used (Trace `budget.used`), and diagnostics.

Comparison rules are in `tests/FORMAT.md`. Cost functions: `{"kind": "codepoints/4"}` costs ⌈n ÷ 4⌉, where n is the
number of code points of the entry's content after name substitution, as written (not normalised); `fixed` costs
are listed for every entry (`tests/FORMAT.md`).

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
language per entry; Q10 timers derived from history. Revision 2 decided: local groups roll under their own address
(6.7); text recursion doesn't depend on `scan.sources` (step 7); `zero_weights` applies only to groups of a book
without a namespace (3.1); a broken `parent` is a lint (3.1); invalid entries stop at eligibility with `invalid`
(6.9); members outside the schema are not allowed (3); the activation history records the admitted set (6.4).
Revision 3 decided: `group_select` is reported once for each member that differs (step 6); an invalid entry is
reported `invalid` even when it is disabled (6.9); another pass runs only while an entry that has not been a
candidate can still be woken (step 7); lints are reported on invalid entries too (6.8); a `context_fraction` budget
is the IEEE-754 double product, rounded down (step 8). Revision 4 decided: `zero_weights` counts every member of the
group, valid or not (3.1); while the host leaves its Author's Note out, the Author's Note slots' entries are dropped
in every profile, with no fallback (4.2); `lore.unsupported` is reported only for an entry the engine suppresses,
not for an invalid or disabled one (6.8); a conformance case's `by_slot` lists only delivered entries, so a
`fired_empty` entry is listed under no slot (`tests/FORMAT.md`). Revision 5 decided: a group's name is written after
NFC, in a roll address (with its namespace) and in Trace `group.name` (6.7, 6.9); an eligibility stop carries no
`pass` or `matched_keys`, even one decided after matching (step 4; MORS Trace 0.2 §2); flags that hold a letter
outside `imsu` fail the schema only, with no `regex_pattern` and no `empty_match` (3.1, 6.2); no value is drawn when
the survivors' total weight is 0 (6.7); a `weight` that is not a number counts as the default 100 for `zero_weights`
(3.1); an admitted entry with empty content whose slot or outlet is dropped stops at placement (5, 6.9). Revision 6
decided: a placed entry whose text is `""` after a preset's name substitution and prompt transforms is `fired_empty`
(6.9; MORS Trace 0.3 §2.4); `lore.regex_timeout` names the timed-out trigger in `data.trigger`, with the entry's `ref`
(6.2, 6.8), so that a trace can record it as an input (MORS Trace 0.3 §6.1).

- **Q11** Should `max_entries` count `budget_exempt` entries? (0.1: no.)
- **Q12** Native annexes for engines other than SillyTavern: who writes and maintains them?
- **Q13** A regex form of `KeyPattern`, usable in `secondary` as well as in triggers? (0.1: no; a converter reports
  the loss, section 7.)

## Annex A. `native:sillytavern` notes (informative)

Known differences between SillyTavern's World Info and the portable rules. A row is *pinned* when a native snapshot
shows it. The snapshots so far come from SillyBunny 3021edcae, a SillyTavern fork (`native:sillybunny@3021edcae`,
`tests/lore/native/sillybunny/`). A pin from a fork shows that build's behaviour; a `native:sillytavern@<version>`
snapshot confirms it for SillyTavern itself. Other rows come from reading the engine's source and are still to be
pinned. A row moves to a note of its own only when a fork is shown to differ from SillyTavern itself.

| Topic | Portable (Lore 0.1) | SillyTavern | Pinned by |
|---|---|---|---|
| Probability vs groups | roll before groups | groups are resolved first, then the winner rolls; a winner that fails its roll leaves the group without a member in that pass | — |
| Budget overflow | skip and continue | the walk stops at the first entry that does not fit; entries marked to ignore the budget are still admitted after it | `sillybunny-wi-budget-01` |
| Budget order | `budget_exempt`, `always`, `priority`, `order` ascending | entries are walked by `order` descending (no priority field); sticky entries first; entries marked to ignore the budget keep their place in the walk, and their text counts against the entries after them | direction: `sillybunny-wi-budget-01` |
| Word boundaries | Unicode L/N/M/Pc; no-space scripts never block | only an ASCII word character (`[A-Za-z0-9_]`) next to the match blocks it, so `мир` matches inside `мирный`; a key containing whitespace matches anywhere | `мир`: `sillybunny-wi-keys-01` |
| Case and normalisation | NFC; Unicode default case folding | lower-casing, no normalisation (`straße` ≠ `STRASSE`) | — |
| Regex keys | ECMAScript with `u`, portable rules (Preset §7.5, §10.4); otherwise a static error | JavaScript regular expressions with the key's own flags; no portability check | — |
| Recursion limit | `max_recursion` N = passes after the direct scan; 0 = off | a step limit counting the direct scan (N steps = Lore N − 1); 0 = no limit; recursion off is a separate setting; converters map N → N − 1, 0 → `"unlimited"`, off → 0 | — |
| Recursion and budget | the budget once, after the last pass; the lore buffer holds every activated entry that may trigger, admitted or not | the budget in each pass; only admitted entries feed the next pass; an overflow ends recursion | — |
| Groups across books | local unless books share a namespace | group names are shared by all books | — |
| Entries in several groups | a winner is taken out of the groups not yet resolved, so it never loses another; name order within each scope (step 6) | the order groups are met; a loser of any group leaves all; a group can end empty | — |
| Group losers in later passes | not examined again (step 7) | can become candidates again in a later pass | — |
| Zero total weight in a group | no value is drawn; the first survivor in (binding rank, id) order wins (6.7) | a value is still drawn, and the first member in scan order wins (`order` descending: chat books, then persona books, then the others as the insertion strategy merges them); the entry editor keeps weights at 1 or more, so only imported books reach this | — |
| Timers | `sticky`, `cooldown` in generations, derived from the path (6.4) | `sticky`, `cooldown`, `delay` in chat messages; sticky and cooldown state stored in chat metadata | — |
| Name prefix in the scan buffer | `"Name: "` | a `\x01` marker before each name | — |
| Min Activations | — | scans back past the depth until enough entries activate | — |
| Ties in insertion | `order`, rank, `id` | equal `order`: reverse activation order (later passes first; within a pass, the later entry first) | `sillybunny-wi-keys-01`, `sillybunny-wi-recursion-01` (one book) |

Value codes, for converters: `position` 0–7 is `before_character`, `after_character`, `author_note_top`,
`author_note_bottom`, `at_depth`, `before_examples`, `after_examples`, `named` (with `outletName`); `selectiveLogic`
0–3 is `and_any`, `not_all`, `not_any`, `and_all`; `role` 0–2 is `system`, `user`, `assistant`.
