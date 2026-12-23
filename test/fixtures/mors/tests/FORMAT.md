# Conformance fixture formats (draft)

Two formats, both drafts. They were first built by the rp-core implementation while it read the Preset 0.1 draft,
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
  It exists for cases whose start state can't be derived from their history.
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

### What "passes" means

- `expect` lists what a conforming engine must produce; a runner compares **only the listed fields**. A case
  without `expect` is not a test (a runner reports it as skipped and must not count it as passed).
- `messages` compares the whole list (role and content).
- Lists of records (`draws`, `writes`, `picks`, `removed`, `captures`) compare item by item, on the fields each
  expected item lists, and must have the same length. `blocks` compares the listed blocks by id.
- `diagnostics` compares as a multiset of the listed fields; no extra diagnostic is allowed. Load errors compare
  their code and first position only.
- A field given as `null` inside an expected item means the engine must not produce it.
- Prose fields (`message`) are compared only when listed.
- `reading` on any expected item and the top-level `readings` map are annotations and are never compared.
- Other fields compare by JSON equality.

Open: whether extra `info` diagnostics should be allowed.

## `mors.preset.logic-cases` 0.1 — MORS Logic table

`tests/preset/logic-cases.json`: `{format, version, description, defaults, rows}`. `defaults` gives the seed and
roots every row starts from. Each row has an `id`, then either a `template` or a `kind` (`expr`: a condition;
`rng`: a raw SplitMix64 draw with `seed` and `k`), optional `inputs` (roots) and `seed`, and an `expect` with any
of: `output`, `value`, `diagnostics`, `draws`, `writes`, `reads`, `turn_after`, `chat_after`, `picks`, `picks_after`,
`limit`, `run_draws`, `output_length`, `x`, `u`. Positions are 1-based line and column in UTF-16 code units.
