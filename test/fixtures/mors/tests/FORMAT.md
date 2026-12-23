# Conformance fixture formats (draft)

Three formats, all drafts. They were first built by the rp-core implementation while it read the Preset 0.1 draft,
and adopted by MORS on 2026-12-23 ([decision 0007](../decisions/0007-conformance-formats.md)). Changes go through
this repository like any spec change.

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
  "channels": { "summary": "" }, "author_note": "", "memory": "",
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
  malformed commit (not the shape of §9.5) makes the case invalid.
- **History ids** are required. `gen.target` names the message being replaced or extended; without it, the last
  message if it is an assistant message.
- **Seed**: a decimal string up to 2^64−1, or `0x` with up to 16 hex digits (JSON numbers lose precision above
  2^53).
- **Clock**: `instant` is an RFC 3339 date-time **with an offset**; `zone` an IANA zone. The engine derives `time.*`
  (`date` `YYYY-MM-DD`, `time` `HH:MM` 24 h, `weekday` an English day name, `zone`). A case whose instant has no
  offset is invalid.
- **Lore** comes as entry lists per anchor, already activated (activation is MORS Lore's job), joined by `joiner`.
- **Budget**: the host's limit and a fixed counter, so results don't depend on a provider's tokenizer.
- **Card override fields** use their usual card names (`system_prompt`, `post_history_instructions`).
- **Reply**: `status` is `completed` (the default) or `stopped` (§9.3: a stopped reply the host keeps).
  `includes_prefill: true` means the reply text starts with the assembled prefill, which the runner removes before
  captures (§9.4 `R`).

### What "passes" means

- `expect` lists what a conforming engine must produce; a runner compares **only the listed fields**. A case
  without `expect` is not a test (a runner reports it as skipped and must not count it as passed).
- `messages` compares the whole list (role and content).
- Lists of records (`draws`, `writes`, `picks`, `removed`, `captures`) compare item by item, on the fields each
  expected item lists, and must have the same length. `blocks` compares the listed blocks by id.
- `diagnostics` compares as a multiset of the listed fields; no extra diagnostic is allowed. Load errors compare
  their code and first position only; proposed (rp-core, 2026-12-23): they also compare the normative `data` members
  of Preset §14 that the expected item lists, so that a case can check `data.check` of `preset.invalid`, which §14
  makes normative for a load error. Also proposed (rp-core, 2026-12-23): the text does not say how many
  diagnostics one schema violation gives, and validators differ (one, a summary and the closest shape's detail, or
  one per alternative of a `oneOf`), so a case lists one `preset.invalid` item with `data.check` `schema` per
  violation, and further `schema` diagnostics of a preset the schema refuses are not extra. Also proposed (rp-core,
  2026-12-23): for a load error, "first position" is its `path` and `pos`; `level` and `id` compare when the
  expected item lists them, as for any diagnostic (below).
- A field given as `null` inside an expected item means the engine must not produce it; `expect.commit: null`
  means no commit (a stopped, failed, `quiet` or `impersonate` generation). For a stopped reply, `stored` and
  `display` are compared, and there are no `captures`.
- Diagnostics compare `code`, `level`, `id`, `path`, `pos` and the normative `data` members of Preset §14, each only
  when the expected item lists it.
- Prose fields (`message`) are compared only when listed.
- `reading` on any expected item and the top-level `readings` map (keys are JSON pointers from the case root,
  such as `/expect/blocks/1`) are annotations and are never compared.
- Other fields compare by JSON equality.

Open: whether extra `info` diagnostics should be allowed.

## `mors.preset.logic-cases` 0.1 — MORS Logic table

`tests/preset/logic-cases.json`: `{format, version, description, defaults, rows}`. `defaults` gives the seed and
roots every row starts from. Each row has an `id`, then either a `template` or a `kind` (`expr`: a condition;
`rng`: a raw SplitMix64 draw with `seed` and `k`), optional `inputs` and `seed`, optional annotations `note` and
`reading` (never compared), and an `expect` with any of: `output`, `value`, `diagnostics`, `draws`, `writes`,
`reads`, `turn_after`, `chat_after`, `picks`, `picks_after`, `limit`, `run_draws`, `output_length`, `x`, `u`.
Positions are 1-based line and column in UTF-16 code units.

- **Inputs**: roots (`opt`, `chat`, `turn`, `global`, …), plus `draws_before` and `loops_before` (draws and loop
  iterations already used in the assembly), `choices` (choice options for `choice_label` / `choice_text`), and
  `chatTypes` / `turnTypes` (declared variable types).
- **Expanders**: anywhere inside `inputs`, `{"$range": n}` stands for the list `[0, 1, …, n−1]` and
  `{"$repeat": [s, n]}` for the string `s` repeated `n` times; runners expand them before the row runs, so that
  rows near the limits stay small on disk.
- **`check`** gives the load-time context a row's text is checked in, as Preset §7.8 distinguishes them: `kind` is
  `template`, `condition` (a block `when`), `option_when`, `capture_when`, `transform_when` or `transform` (tags in
  `find` / `replace`); a template may add `wrapper` (whether `source` may be read), `chatVars` (declared chat
  variables) or `choiceOptions` (choice options for `choice_label` / `choice_text`). Without it a row is a block
  template.
- **Diagnostics** compare as in `mors.preset.case`. The `data.check` names of `logic.parse` in the table are the
  table's own (informative; Preset §14 makes only some `data` members normative).

## `mors.lore.case` 0.1 — one lore activation

Described in [MORS Lore §8](../spec/lore/0.1/spec.md#8-conformance-tests); fixtures in [`lore/`](lore/README.md).
Shape:

```jsonc
{
  "format": "mors.lore.case", "version": "0.1", "id": "…", "description": "…",
  "policy": "portable",                                                        // proposed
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
  "cost": { "kind": "codepoints/4" },            // or { "kind": "fixed", "costs": { "char/mill": 40 } }
  "budget": { "tokens": 1000, "max_entries": 10 },
  "context": { "tokens": 8000 },                                               // proposed
  "profile": "extended",
  "placed": { "slots": ["before_character", "after_character", "at_depth"], "outlets": ["scene"] },   // proposed
  "author_note": true,                                                         // proposed
  "names": { "char": "Mara", "user": "User" },                                 // proposed
  "expect": {
    "by_slot": { "after_character": ["char/harbor"], "at_depth:0:system": [], "named:scene": [] },
    "texts": { "after_character": "…" },
    "decisions": [{ "entry": "char/mill", "stage": "selection", "result": "stopped", "reason": "chance",
                    "roll": { "value": 0.9456320051, "needed": 0.5 } },
                  { "entry": "char/ghosts", "result": "delivered", "via": "tag",
                    "requires": ["via.tag"] }],                                    // requires: proposed
    "rolls": [{ "address": ["prob", "char", "mill", "0"], "u": 0.9456320051 }],      // proposed
    "passes": 1, "budget_used": 12,                                                 // proposed
    "diagnostics": [{ "code": "lore.unbound_anchor", "level": "warning", "slot": "named:cellar", "fallback": null }]
  }
}
```

`activated` on earlier assistant messages is the activation history that timed effects are derived from. Comparison
rules are those of `mors.preset.case`.

Proposed (rp-core, 2026-12-23) — members the first Lore cases need; each can be dropped on its own:

- **`policy`** — proposed (rp-core, 2026-12-23): `"portable"` or `"native:<engine>@<version>"`; a runner that
  doesn't implement the policy reports the case as skipped, never passed (native cases are informative snapshots,
  decision 0001). Absent: `"portable"`.
- **`activated`** — proposed (rp-core, 2026-12-23): present (`[]` allowed) exactly on the assistant messages that
  were generations on the path, listing what each activated; timers count those messages only. Absent: the message
  is not a generation (greeting, imported or discarded reply).
- **`message_count`** — proposed (rp-core, 2026-12-23): the count `window` reads. Absent: the length of `chat`.
- **`placed`** — proposed (rp-core, 2026-12-23): the ordinary slots (`at_depth` stands for every depth) and the
  named outlets the host prompt places, for Lore §5.1 and step 9. Absent, or a member absent: all of that kind placed.
- **`author_note`** — proposed (rp-core, 2026-12-23): whether the host's Author's Note is in the prompt; `false`
  drops `author_note_top` / `author_note_bottom` entries (Lore §5). Absent: `true`.
- **`names`** — proposed (rp-core, 2026-12-23): `{char, user}` for name substitution in entry content (Lore D2),
  which `texts` and `codepoints/4` costs see. Absent: content as written; the case must not depend on substitution.
- **`context`** — proposed (rp-core, 2026-12-23): `{tokens}`, the host's context size in the cost function's units,
  which a `context_fraction` budget (Lore §3, step 8) reads. The text does not yet say what the fraction is of, so a
  case that uses it carries a reading. Absent: the case must not use `context_fraction`.
- **Refs** — proposed (rp-core, 2026-12-23): `"binding/entry"` splits at the first `/`; binding ids contain no `/`.
- **`codepoints/4`** — proposed (rp-core, 2026-12-23): an entry costs ⌈code points of its content after name
  substitution ÷ 4⌉; joiners cost nothing. Absent `cost`: `codepoints/4`.
- **Slot keys** — proposed (rp-core, 2026-12-23): `by_slot` and `texts` keys are slot names, `at_depth:<depth>:<role>`
  (role always written) or `named:<outlet>`, naming where entries end after Lore §5.1; each listed key compares on
  its own (ordered list, joined text), `[]` / `""` means empty. Absent key: not compared.
- **`decisions`** — proposed (rp-core, 2026-12-23): compared by `entry`, not by length; an item may list any Trace
  0.2 Decision field (`stage` is `stopped_at`; `via`, `pass`, `matched_keys`, `woken_by`, `roll`, `group`, `cost`),
  and `delivered` means admitted and placed in a slot. Absent entry: not compared. When a ref names several entries
  (duplicate ids, Lore §3.1), every entry with that ref is compared against the item.
- **`requires`** — proposed (rp-core, 2026-12-23): on an expected decision, the policy-optional Trace 0.2 values its
  `via` or `reason` uses, as capability names (`via.tag`, `reason.window`; Trace §1 "Policy-optional values"). A
  runner whose producer does not claim one of them in `producer.capabilities` leaves that field out of the
  comparison (`via` for `via.*`, `reason` for `reason.*`) and compares the rest of the item. Like `reading`, it is
  an annotation and is never compared itself. Absent: every listed field is compared.
- **`rolls`** — proposed (rp-core, 2026-12-23): the addressed rolls of Lore §6.7, `address` as its parts (pass in
  decimal), `u` truncated to 10 decimals like Trace `roll.value`; compared by address, `"u": null` means never drawn.
  Absent: not compared.
- **`passes`** — proposed (rp-core, 2026-12-23): scan passes that ran, as Trace `passes` (1 = direct scan only).
  Absent: not compared.
- **`budget_used`** — proposed (rp-core, 2026-12-23): the cost charged to the run's merged budget, as Trace
  `budget.used`. Absent: not compared.
- **Diagnostic items** — proposed (rp-core, 2026-12-23): `code`, `level`, `ref` (an entry ref, or a binding id for a
  book-level finding), and per code `check` (`lore.invalid`), `feature` (`lore.unsupported`), `slot` and `fallback`
  (`lore.unbound_anchor`; `slot` in the key syntax, `fallback: null` when dropped). Absent field: not compared.

## `mors.lore.roll-cases` 0.1 — Lore addressed rolls (proposed)

Proposed (rp-core, 2026-12-23). `tests/lore/roll-vectors.json`: `{format, version, description, rows}`, one row per
addressed roll of Lore §6.7. Each row has an `id`, a `kind`, an `address` (the address parts as a list, the pass in
decimal; the runner joins them with U+0000 and encodes UTF-8) and a `seed` (decimal string), optional annotations
`note`, `reading` and `used_by` (never compared), and an `expect`:

- kind `roll`: `h` (64-bit FNV-1a of the address, `0x` + 16 hex digits), `x` (the mixed value, same form) and `u`
  (the roll as a JSON number);
- kind `choice`: also `members` (`{ref, weight}` in (binding rank, id) order) in the row, and `u` and `winner` (the
  first member whose cumulative weight exceeds `u` × total) in `expect`.

A row with a `reading` stands for a roll whose address depends on an open point of the text; the reading names the
interpretation it assumes.
