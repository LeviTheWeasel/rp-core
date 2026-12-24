# Conformance fixture formats (draft)

Four formats, all drafts. The first independent implementation built them while it read the Preset 0.1 and Lore 0.1
drafts. MORS adopted the two Preset formats on 2026-12-23 ([decision 0007](../decisions/0007-conformance-formats.md))
and the two Lore formats with Lore 0.1 revision 2 the same day. Changes go through this repository like any spec
change.

## `mors.preset.case` 0.1 — one generation

One JSON file holds every input of one generation and, optionally, what the run must produce.

```jsonc
{
  "format": "mors.preset.case", "version": "0.1",
  "id": "lantern-normal-01",
  "description": "…",
  "preset": { "path": "../../../examples/preset/lantern.json" },   // relative to the case file, or { "inline": {…} }
  "engine": { "state_level": "S2", "allow_overrides": true, "transform_timeout_ms": 100 },
  "options": { "muses": ["cartographer", "cook"] },   // stored selections, raw: invalid ones are allowed on purpose
  "global": {},
  "state": { "chat": { "visits": 2 }, "picks": {} },  // optional: the state before the first history message
  "card": {
    "name": "Mara", "description": "…", "personality": "…", "scenario": "…", "tags": [],
    "system_prompt": "", "post_history_instructions": "{{original}} …",
    "depth_prompt": { "depth": 4, "prompt": "…", "role": "system", "order": 100 },
    "examples": [[{ "role": "user", "content": "{{user}}: …" }, { "role": "assistant", "content": "{{char}}: …" }]]
  },
  "persona": { "name": "Ilya", "description": "…", "pronouns": null },
  "group": null,
  "lore": {
    "anchors": { "before_character": [{ "id": "sallow", "content": "…", "order": 100 }] },
    "named": {},
    "at_depth": [{ "id": "fog", "depth": 2, "order": 100, "role": "system", "content": "…" }],
    "joiner": "\n"
  },
  "channels": { "summary": "" }, "author_note": "", "memory": "",   // author_note: text, or null when left out
  "history": [
    { "id": "m0", "role": "assistant", "kind": "greeting", "content": "…" },
    { "id": "m1", "role": "user", "content": "…" },
    { "id": "m2", "role": "assistant", "content": "…", "raw": "… [TAG] …",
      "commit": { "template": [{ "op": "set", "var": "chat.visits", "value": 1 }], "picks": { "clerk": "Sef" },
                  "captures": [{ "op": "add", "var": "chat.coins", "value": -2 }] },
      "manual": [{ "ops": [{ "op": "set", "var": "chat.bag", "value": "empty" }] }] },
    { "id": "m3", "role": "assistant", "swipes": [{ "content": "…", "commit": {} }, { "content": "…" }], "active": 1 }
  ],
  "model": { "id": "example-model", "context": 32000, "prefill": true, "system_role": true, "reasoning": false },
  "gen": { "type": "normal", "group": false, "speaker": "Mara", "target": null },   // target: a message id
  "seed": "42",                                                // decimal or "0x…" string
  "clock": { "instant": "2026-12-22T19:30:00Z", "zone": "Asia/Nicosia" },
  "budget": { "limit_tokens": 2000, "tokenizer": "codepoints/4" },
  "reply": { "text": "…", "includes_prefill": false, "status": "completed", "reasoning": null },
  "expect": { "messages": [], "blocks": [], "draws": [], "writes": [], "picks": [], "removed": [],
              "options": {}, "snapshot": {}, "staged": {}, "diagnostics": [],
              "commit": {}, "state_after": {}, "stored": "…", "display": "…", "captures": [] },
  "readings": { "/expect/blocks/1": "why this expectation rests on a reading" }
}
```

### Inputs

- **History** carries per-message commits (resolved ops), swipes with the active one, manual commits, and the raw
  reply text where a message can still be continued or reprocessed. The snapshot (§9.6) and the baseline of
  `regenerate` / `swipe` / `continue` (§8.2) are derived from it, never given.
- **`state`** is the state before the first history message; the runner replays the history's commits on top of it.
  It exists for cases whose start state can't be derived from their history. A partial `state.chat` is completed
  from the preset's declared defaults.
- **History commits**: a commit that no longer applies (§9.6) is replayed with `state.replay`, as an engine would; a
  malformed commit (not the shape of §9.5) makes the case invalid. In a case the host's record is the case file: the
  `path` of `state.replay` is a JSON pointer into it (`/history/3/commit/captures/1`, `/history/2/manual/0/ops/0`).
- **History ids** are required. `gen.target` names the message being replaced or extended; without it, the last
  message if it is an assistant message.
- **Seed**: a decimal string up to 2^64−1, or `0x` with up to 16 hex digits (JSON numbers lose precision above
  2^53).
- **Clock**: `instant` is an RFC 3339 date-time **with an offset**; `zone` an IANA zone. The engine derives `time.*`
  (`date` `YYYY-MM-DD`, `time` `HH:MM` 24 h, `weekday` an English day name, `zone`). A case whose instant has no
  offset is invalid.
- **Lore** comes as entry lists per slot, already activated (activation is MORS Lore's job), joined by `joiner`:
  `anchors` is keyed by Lore slot name (any slot except `at_depth` and `named`, so including `personality_append`,
  `scenario_append`, `author_note_top` and `author_note_bottom`), `named` by outlet, and `at_depth` lists depth
  entries. The engine applies Preset §6.3 to them. An entry MAY carry `binding`, the id of the book it came from;
  traces name an entry by `{binding, entry}` (MORS Trace 0.3 §2.9), and a runner uses `"input"` when it is absent.
  Each entry has an `id`, unique among the case's entries of one binding (among all of them, when no entry carries
  `binding`).
- **`author_note`**: the note's text, or `null` when the host leaves it out. Absent: `null`. A note in the prompt
  with empty text (`""`) still carries its slot entries (Preset §6.3). (Unlike `mors.lore.case`, where `author_note`
  is a boolean and absent means in the prompt. Each format follows its own convention for an absent member: here an
  absent text means no note.)
- **Budget**: `limit_tokens`, the host's limit for the whole list (Preset §8.3), and `tokenizer`, a fixed counter, so
  results don't depend on a provider's tokenizer. Cases use `codepoints/4`, which is also the counter when `tokenizer`
  is absent: a message costs ⌈n ÷ 4⌉, where n is the number of Unicode code points of its content as written (not
  normalised), and the list costs the sum of its messages. The preset's `reply_tokens` and `context_tokens`, and the
  case's `model.context`, are not applied. Without `budget`, or with `limit_tokens: null`, there is no limit: nothing
  is removed, and `removed` is `[]`.
- **`card.examples`** is a list of dialogues, each a list of `{role, content}` messages (Preset §6.2), never one text;
  `removed` and trace origins index it.
- **Card override fields** use their usual card names (`system_prompt`, `post_history_instructions`).
- **`engine`**: `state_level` (REQUIRED: the level to run at) and `allow_overrides` (default `true`), which a trace
  writes in `run.settings`; `transform_timeout_ms`, the time budget of Preset §10.4, which no case relies on (a trace
  writes it as informative, if at all).
- **Reply**: `status` is `completed` (the default) or `stopped` (§9.3: a stopped reply the host keeps).
  `includes_prefill: true` means the reply text starts with the assembled prefill, which the runner removes before
  captures (§9.4 `R`). `id`, optional, names the message the generation produces; a runner that traces the case
  writes it as `reply.message_id`, or `"reply"` when it is absent (for a continue with a target, the target's id,
  MORS Trace 0.3 §2.3; such a case gives no other `reply.id`).

### What "passes" means

- `expect` lists what a conforming engine must produce; a runner compares **only the listed fields**. A case
  without `expect` is not a test (a runner reports it as skipped and must not count it as passed).
- `messages` compares the whole list (role and content).
- Lists of records (`draws`, `writes`, `picks`, `removed`, `captures`) compare item by item, on the fields each expected
  item lists, and must have the same length. `blocks` compares the listed blocks by id; blocks that share an id (an
  invalid repeat) match in document order. These are the list rules of MORS Trace 0.3 §6.3, where each member is the
  same-named member of a trace turn's `assembly` or `commit` (Trace 0.3 Annex A). Members an expected item does not list
  are not compared, so an engine's extra members never fail a case.
- `turn` (optional): a part of a MORS Trace 0.3 turn, for the members that the flat `expect` has no name for
  (`assembly.reads`, the transform lists of either stage, `origin` on messages, `units`). It compares by Trace 0.3 §6.5,
  on the members and fields it lists. A member listed both flat and under `turn` is a case error. A runner that cannot
  compare `turn` reports a case that lists it as skipped, and must not count it as passed.
- **Expected items.** `blocks`: `{id, ran, reason}`, where `reason` is the block's trace reason (Preset §5.1, §5.2,
  §8.3) or `null`. `captures`: `{id, ran, no_match, matches, ranges, ops}`: the matched texts, their `[start, end)`
  ranges in UTF-16 code units of `R`, and the resolved operations (Preset §9.5). `draws`: `{index, fn, block, u,
  result}`. `writes`: `{block, target, value, staged}` (`staged` is true for a `chat` write, Preset §9.3). `picks`:
  `{block, key, value}`. `removed`: the budget removals (Preset §8.3), in removal order: one item
  `{kind: "history", from, to, count}` for the history messages removed, which are always the oldest (their first and
  last `id` in the case, and how many), and one item `{kind: "examples", index}` per example dialogue (its 0-based
  index in `card.examples`). `snapshot`, `staged` and `state_after`: `{chat, picks}`, the chat variables and the pick map.
  `snapshot` is the snapshot the assembly starts from. `staged` holds, for each `chat` variable the assembly wrote, its
  value after its last write (the whole variable, for a write into a key path), and every pick it staged, not the rest
  of the working state (also when Preset §9.3 discards them). `state_after` is the state after the commit. For a
  continue, `commit` is the commit the target holds afterwards (Preset §9.4 Continue).
  `options`: the effective value of every option (Preset §4.1, §4.3), block toggles (Preset §4.4) included, compared by
  JSON equality. `pos`: `{line, col, offset}` as Preset §14 defines them; each of its three members compares only when
  the expected item lists it (the fixtures list `line` and `col`). `snapshot`, `staged` and `state_after` compare as
  wholes, by JSON equality.
- `captures` has one record per capture of the preset, in document order, invalid ones included. A capture that did
  not run (its `when` false, or skipped as invalid) has `ran: false` and empty `matches`, `ranges` and `ops`.
  `no_match` is `true` exactly when the capture has no match, whether it ran or not, and `false` otherwise.
- `commit` compares by JSON equality, except `capture_error`, which compares on the members the expected item lists.
- `diagnostics` compares as a multiset of the listed fields; no extra diagnostic is allowed. Each item compares
  `code`, `level`, `id`, `path`, `pos` and the normative `data` members of Preset §14, each only when the expected
  item lists it. A listed informative `data` member is an annotation and is not compared.
- A load error compares its `code`, its position (`path` and `pos`) and the normative `data` members of Preset §14,
  as the expected item lists them; `level` and `id` compare when listed, as for any diagnostic.
- Warnings that the spec requires validators to give are diagnostics like any other: a case that does not list one
  asserts that it is absent.
- A case lists one `preset.invalid` item with `data.check` `schema` per schema violation, without `path` or `pos`;
  further `schema` diagnostics of a refused preset are not extra (how many diagnostics one violation gives is up to
  the validator, Preset §14).
- A case whose preset is refused (not JSON, or fails the schema; Preset §7.8) lists only `diagnostics`: its `schema`
  items and any `reserved_name` items (Preset §12). Nothing runs, and an engine that produces any other result fails
  the case.
- A field given as `null` inside an expected item means the engine must not produce it, unless the specification defines
  `null` as a value of that field (MORS Trace 0.3 §6.5): then `null` is that value and compares by JSON equality
  (`lore.unbound_anchor`'s `data.fallback`, Preset §14; an operation's `value`; a block's `reason`).
  `expect.commit: null` means no commit (a stopped, failed, `quiet` or `impersonate` generation). For a stopped reply,
  `stored` and `display` are compared, and there are no `captures`.
- Prose fields (`message`) are compared only when listed.
- `reading` on any expected item and the top-level `readings` map (keys are JSON pointers from the case root,
  such as `/expect/blocks/1`) are annotations and are never compared. A `readings` key may also point at a member
  the case leaves out, or at its parent, to say why that member is not listed.
- Other fields compare by JSON equality.

Open: whether extra `info` diagnostics should be allowed.

## `mors.preset.logic-cases` 0.1 — MORS Logic table

`tests/preset/logic-cases.json`: `{format, version, description, defaults, rows}`. `defaults` gives the seed and
roots every row starts from. Each row has an `id`, then either a `template` or a `kind` (`expr`: a condition;
`rng`: a raw SplitMix64 draw with `seed` and `k`), optional `inputs` and `seed`, optional annotations `note` and
`reading` (never compared), and an `expect` with any of: `output`, `value`, `diagnostics`, `draws`, `writes`,
`reads`, `turn_after`, `chat_after`, `picks`, `picks_after`, `limit`, `run_draws`, `output_length`, `x`, `u`.
Positions are `pos` objects as in `mors.preset.case` (1-based `line` and `col`, 0-based `offset`, in UTF-16 code
units); the rows list `line` and `col`.

- **Inputs**: roots (`opt`, `chat`, `turn`, `global`, …), plus `draws_before` and `loops_before` (draws and loop
  iterations already used in the assembly), `choices` (choice options for `choice_label` / `choice_text`), and
  `chatTypes` / `turnTypes` (declared variable types).
- **Expanders**: anywhere inside `inputs`, `{"$range": n}` stands for the list `[0, 1, …, n−1]` and
  `{"$repeat": [s, n]}` for the string `s` repeated `n` times; runners expand them before the row runs, so that
  rows near the limits stay small on disk.
- **`check`** gives the load-time context a row's text is checked in, as Preset §7.8 distinguishes them: `kind` is
  `template`, `condition` (a block `when`), `option_when`, `capture_when`, `transform_when` or `transform` (tags in
  `find` / `replace`); `transform` takes `part`: `find` or `replace` (default `replace`). A template may add
  `wrapper` (whether `source` may be read), `chatVars` (declared chat variables) or `choiceOptions` (choice options
  for `choice_label` / `choice_text`). Without it a row is a block template.
- **Diagnostics** compare as in `mors.preset.case`. The `data.check` names of `logic.parse` in the table are the
  table's own (informative; Preset §14 makes only some `data` members normative).

## `mors.lore.case` 0.1 — one lore activation

Described in [MORS Lore §8](../spec/lore/0.1/spec.md#8-conformance-tests); fixtures in [`lore/`](lore/README.md).
Shape:

```jsonc
{
  "format": "mors.lore.case", "version": "0.1", "id": "…", "description": "…",
  "policy": "portable",
  "books": [{ "binding": "char", "kind": "character", "rank": 2, "book": { "path": "…" } }],  // or "inline"
  "chat": [
    { "id": "m0", "name": "Mara", "role": "assistant", "text": "…" },          // the greeting: not a generation
    { "id": "m1", "name": "User", "role": "user", "text": "…" },
    { "id": "m2", "name": "Mara", "role": "assistant", "text": "…", "activated": ["char/harbor"] },
    { "id": "m3", "name": "User", "role": "user", "text": "Tell me about the old mill." }
  ],
  "greeting": 0, "message_count": 4,
  "sources": { "character": "", "persona": "", "scenario": "" },
  "evidence": [{ "binding": "char", "entry": "ghosts", "score": 0.82 }],
  "seed": "42",
  "cost": { "kind": "codepoints/4" },            // or { "kind": "fixed", "costs": { "char/mill": 40, … } }
  "budget": { "tokens": 1000, "max_entries": 10 },
  "context": { "tokens": 8000 },
  "profile": "extended",
  "placed": { "slots": ["before_character", "after_character", "at_depth"], "outlets": ["scene"] },
  "author_note": true,                           // a boolean here; the note's text in mors.preset.case
  "names": { "char": "Mara", "user": "User" },
  "expect": {
    "by_slot": { "after_character": ["char/harbor"], "at_depth:0:system": [], "named:scene": [] },
    "texts": { "after_character": "…" },
    "decisions": [{ "entry": "char/mill", "stage": "selection", "result": "stopped", "reason": "chance",
                    "roll": { "value": 0.9456320051, "needed": 0.5 } },
                  { "entry": "char/ghosts", "result": "delivered", "via": "tag",
                    "requires": ["via.tag"] }],
    "rolls": [{ "address": ["prob", "char", "mill", "0"], "u": 0.9456320051 }],
    "passes": 1, "budget_used": 12,
    "diagnostics": [{ "code": "lore.unbound_anchor", "level": "warning", "slot": "named:cellar", "fallback": null }]
  }
}
```

`chat` is the current path before the generation: every message before the one being generated, oldest first. The
generation's own reply, or the message it replaces, is not in it. Comparison rules are those of `mors.preset.case`,
except where a member below says otherwise (`decisions` compare by entry, not by length). Not yet in the format:
explicit `manual` requests, the generation type and its target; they come with the first case that needs them.

### Inputs

- **`policy`**: `"portable"` or `"native:<engine>@<version>"`, the policy whose behaviour `expect` describes (the
  strings of MORS Trace `producer.policy`). Absent: `"portable"`. A runner compares a case only under a policy it
  implements, matching the whole string, and reports any other case as skipped, never as passed or failed. Native
  cases are informative snapshots of one engine build (decision 0001) and never count toward a conformance claim. In
  a native case, a member the capture cannot show is left out of `expect`; where the capture merges a slot's text
  with other text, `texts` holds only the entries' part; `readings` say which.
- **`activated`** on a chat message: the message is a generation whose reply was accepted, and the list gives that
  generation's activation history (Lore §6.4) as refs: the entries it admitted, those later dropped at placement
  included; `[]` when it admitted none. (The member keeps its name; in Lore's terms these are the admitted entries.)
  Only assistant messages carry it. Timers count only messages that carry it. Absent: the message is not a
  generation (a greeting, an imported or hand-written message). The list is an input taken as given; a runner does
  not recompute it.
- **`message_count`**: the message count of the Lore §6 input, read by `window`. Absent: the number of messages in
  `chat`.
- **`profile`**: the Lore profile the case is written for (§4.1), `keyword` or `extended`.
- **`placed`**: `{slots, outlets}`, the ordinary slots (Lore §5.1) and the named outlets that the host prompt
  places (Lore §5.1, step 9). Absent, or a member absent: every slot (or outlet) of that kind is placed.
  `author_note_top`, `author_note_bottom`, `personality_append` and `scenario_append` are not listed: the first two
  follow `author_note`, and the append slots always go with their card field (Preset §6.3). `at_depth` is always
  placed; listing it changes nothing. `placed` says what the host places, not what the consumer implements: a slot
  outside the consumer's profile is handled as Lore §4.2 says, whether or not it is listed.
- **`author_note`**: whether the host's Author's Note is in the prompt. Absent: `true`. With `false`, the entries of
  `author_note_top` and `author_note_bottom` are dropped: no fallback, no diagnostic, and their decisions are
  `placement` stops with reason `unbound_slot`. They appear under no `by_slot` key. With `true` they are listed
  under their own slot keys, and `texts` for those keys holds only the entries' part (a lore case has no note text);
  under a profile without those slots they fall back (Lore §4.2) and are listed under the slot they fell into.
  (Unlike `mors.preset.case`, where `author_note` is the note's text and absent means left out. Each format follows
  its own convention for an absent member: here, as for `placed`, absent means in the prompt.)
- **`names`**: `{char, user}`, the character's and the persona's names for name substitution in entry content (Lore
  D2; tokens as in Preset §6.4). `codepoints/4` costs and `texts` see the substituted content. Absent: no
  substitution, and the case must not depend on it. Which other text sees the substitution is Lore's: keys and
  patterns are matched as written (§6.1), and the lore buffer holds substituted content (§6, step 7).
- **`context`**: `{tokens}`, the host's context size in cost units, of which a `context_fraction` budget is a
  fraction (the double product, rounded down, Lore §6 step 8). Absent: the case must not use `context_fraction`.
- **`cost`**: `{"kind": "codepoints/4"}`: an entry costs ⌈n ÷ 4⌉, where n is the number of Unicode code points in its
  content after name substitution, as written (not normalised); joiners cost nothing.
  `{"kind": "fixed", "costs": {"<ref>": n}}`: the cost of each entry; `costs` lists every entry of every bound book,
  and a case that leaves one out is invalid (an entry without a usable id, Lore §3.1, has no ref and is not
  listed). Absent: `codepoints/4`. Budget figures (`budget.tokens`, book budgets, `context.tokens`) are in the same
  units.
- **Refs**: an entry is named by the string `"<binding>/<entry>"`, split at the first `/`. Binding ids MUST NOT
  contain `/`; entry ids may. A ref that names several entries (a duplicated id, Lore §3.1) names all of them: an
  expected decision is compared against each, and in `activated` and `costs` the ref applies to each. `evidence`
  keeps the object form of Lore §6.3.

### Expectations

- **Slot keys**: `by_slot` and `texts` are keyed by slot: a slot name, `at_depth:<depth>:<role>` (depth in decimal,
  role always written) or `named:<outlet>`. They name where entries end after Lore §5.1: `by_slot` lists the entries
  whose result is `delivered`, an entry that fell back under the slot it fell into; a dropped entry and a
  `fired_empty` entry are listed under none. Each listed key compares on its own: `by_slot` as an ordered list of
  refs, `texts` as the slot's joined text (Lore §5). `[]` and `""` mean empty; a key the case leaves out is not
  compared. For an `at_depth` key, `texts` is a comparison string: the contents of the entries that give a message,
  in slot order, joined with the joiners of Lore §5 as if they shared one message, although each is its own message
  there (an entry with empty content gives none and adds no joiner).
- **`decisions`**: compared by `entry` (a ref), not by position or length; entries not listed are not compared. An
  item may list any MORS Trace 0.2 `Decision` field except `ref`; `stage` stands for `stopped_at`. Object-valued
  fields compare by JSON equality, except `roll.value` (see `rolls`) and `placement`, which compares `requested` and
  `status` only: a lore case has no delivery records, so `delivery` and `deliveries` are never listed. In a lore
  case, `delivered` means admitted and placed in a slot; an admitted, placed entry with empty content is
  `fired_empty`. `matched_keys` holds what Trace §2 says (the primary keys as written and, for a regex trigger, its
  pattern; secondary keys are not listed, and a tag, `always`, sticky, evidence or requested route lists none) and
  compares as a set.
- **`requires`** on an expected decision: the policy-optional Trace 0.2 values (Trace §1) that its `via` or `reason`
  uses, as capability names (`via.tag`, `reason.window`). The runner takes the producer's capabilities from its Trace
  `producer.capabilities`. For an engine that writes no trace, they come from the runner's configuration, which the
  runner reports with its results. A capability the producer does not claim takes that field out of the comparison
  (`via` for `via.*`, `reason` for `reason.*`), and the rest of the item is compared. `requires` is an annotation and
  is never compared itself. Absent: every listed field is compared. A producer under the `portable` policy is taken to
  claim the values Trace §1 makes non-optional for it; `requires` naming one of them changes nothing in a portable
  case. Native snapshots list no `requires`: their policy names one engine build, which produces every value the
  snapshot shows.
- **`rolls`**: addressed rolls of Lore §6.7, each `{address, u}`. `address` lists the address parts, the pass in
  decimal. `u` is the roll truncated toward zero to 10 decimals. Compared by address; `"u": null` means no roll was
  drawn at that address, whether or not any evaluation reached it (a group with no `select`, or with no candidates).
  Rolls the run drew at addresses the case does not list are not compared.
- **Truncated values**: `u` in `rolls` and `value` in a decision's `roll` compare after the produced value is
  truncated toward zero to 10 decimals; the two are equal when they differ by less than 5 × 10⁻¹¹.
- **`passes`**: the number of scan passes that ran, as MORS Trace 0.2 `passes`. A case lists it only where the count
  does not rest on an open point of Lore, or with a reading. Absent: not compared.
- **`budget_used`**: Trace `budget.used`: the total cost of the entries admitted at Lore §6 step 8, budget-exempt
  ones included, with or without a merged budget. Absent: not compared.
- **Diagnostic items**: `code`, `level` (Trace's `severity`), `ref` (an entry ref, or a binding id for a book-level
  finding), and per code: `check` for `lore.invalid` and `lore.lint`; `index` for a `lore.invalid` or `lore.lint`
  item about an entry without a usable id (Lore §3.1), whose `ref` is then the binding id (a book-level item has no
  `index`); `feature` for `lore.unsupported`; `slot` and `fallback` for `lore.unbound_anchor` (`slot` in the
  slot-key syntax; `fallback` is the slot key the entries went to, or `null` when they were dropped). These flat
  fields stand for the `data` members of the same names in Lore §6.8, which lists their values: `feature` is the
  activation member (`secondary`, `window`, `greetings`, `probability`, `group`, `timing`), the trigger type
  (`regex`, `tag`), or `slot`. Levels are those of Lore §6.8. A field the item leaves out is not compared. The
  diagnostics rule of `mors.preset.case` applies (a multiset; no extra diagnostic), so how many items one finding
  gives follows Lore, or the case's reading.

## `mors.lore.roll-cases` 0.1 — Lore addressed rolls

`tests/lore/roll-vectors.json`: `{format, version, description, rows}`, one row per addressed roll of Lore §6.7.
Each row has an `id`, a `kind`, an `address` (the address parts as a list, the pass in decimal; the runner joins
them with U+0000 and encodes UTF-8) and a `seed` (decimal string), optional annotations `note`, `reading` and
`used_by` (never compared), and an `expect`:

- kind `roll`: `h` (64-bit FNV-1a of the address), `x` (the mixed value) and `u` (the roll as a JSON number);
- kind `choice`: also `members` (`{ref, weight}` in (binding rank, id) order) in the row; `expect` lists `u` and
  `winner` (the first member whose cumulative weight exceeds `u` × total), and may add `h` and `x`.

`x` is `mix64((seed ⊕ h) + 0x9E3779B97F4A7C15)`, before the shift; `h` and `x` are written as `0x` and 16 lower-case
hex digits and compare as integers; `u` compares by equality.

A row with a `reading` stands for a roll whose address depends on an open point of the text; the reading names the
interpretation it assumes.
