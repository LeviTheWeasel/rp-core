# MORS Trace 0.2: feedback from rp-core

rp-core, 22.12.2026. rp-core writes MORS Trace 0.2 (`trace-v0-spec.md` and `trace-v0.schema.json`, version
0.2; the schema is vendored at `test/fixtures/standards/trace-v0.schema.json`). `rp-core explain` (decisions
D-257…D-268 in `docs/ARCHITECTURE.md`) writes 0.2 traces without bending them, and its human views (the book
report, the turn view, the entry view, the timeline) are rendered from the trace document alone, the way any
other consumer would read it. Where rp-core could not express something, or a consumer had to guess, the item
is here. The 0.1 feedback (`.notes/trace-v0-feedback.md`, items A1–D5) stays as history; almost all of it is in
0.2.

Each item says what happened, where in the draft, the proposed change and why. "§" points to the spec,
"schema" to the JSON Schema. What rp-core does today is in the "Now" line where it matters. Nothing here comes
from a private chat or book: where the first real run is mentioned, only its size is.

## A. Decisions (spec §1, §2 Decision)

**A1. `woken_by` on recursion stops.**
- *What.* `woken_by` is allowed only with `via: "recursion"`. An entry stopped at `exclude_recursion` or
  `recursion_limit` was also reached by another entry's text, and "which entry mentions it" is exactly
  what a card's author asks about those two stops, the most confusing ones in the report.
- *Where.* §2 Decision `woken_by`; schema `if via = recursion then woken_by`.
- *Proposed.* Allow `woken_by` on `stopped_at: "match"` with `reason` `exclude_recursion` or
  `recursion_limit`.
- *Why.* The producer knows the waker; the format throws it away where it helps most.
- *Now.* Emitted only with `via: "recursion"`.

**A2. `woken_by` on stops after match.**
- *What.* The schema allows `woken_by` on an entry that matched by recursion and then stopped at
  selection, admission or placement (`via` is set there). The field rule reads as if `woken_by` belonged
  to fired entries only.
- *Where.* §2 Decision `woken_by`.
- *Proposed.* Say "on every decision with `via: "recursion"`, fired or stopped after match".
- *Why.* Two producers otherwise differ on stopped entries.
- *Now.* rp-core emits it on every recursion decision, stopped or not.

**A3. `woken_by` names entries, not keys.**
- *What.* A reader who wants "woken by «cove» in The mill" must pair `woken_by` with `matched_keys` by
  hand, and with several wakers and several keys it cannot tell which waker holds which key.
- *Where.* §2 Decision `woken_by`.
- *Proposed.* An optional `keys` on each `woken_by` item: the matched keys that text holds.
- *Why.* The pairing is what the human view prints.

**A4. `woken_by` when no single text holds the match.**
- *What.* A match that exists only across the join of two buffer texts (a regex spanning the newline
  between them, or between the chat and the buffer) names no single waker. `woken_by` has `minItems: 1`,
  so the producer must leave it out, and a reader cannot tell that from "this producer does not track
  wakers".
- *Where.* §2 Decision `woken_by`; schema `minItems`.
- *Proposed.* Say that `woken_by` MAY be absent on a recursion decision when no single text holds the
  match, and that `capabilities` (or a new value such as `woken_by`) says whether a producer tracks it.
- *Why.* Absence is ambiguous today.

**A5. How attribution treats chat-held keys and anchored patterns.**
- *What.* rp-core leaves out of attribution the keys the chat alone already holds (the chat would have
  woken the entry anyway), and attributes each fed text alone, so a `^`/`$` regex without the `m` flag
  anchors to one text there but to the whole buffer in the real scan (it can over-include).
- *Where.* §2 Decision `woken_by`.
- *Proposed.* State whether texts that hold only chat-held keys are listed, and that attribution is per
  text.
- *Why.* Two producers otherwise attribute the same scan differently.

**A6. `via: "regex"` for mixed and secondary matches.**
- *What.* The spec says a regex match SHOULD be `via: "regex"`. It does not say what a match by a
  `/re/` key and a literal key together is, nor a secondary-key activation whose keys are regexes.
- *Where.* §1 policy-optional values; §2 Decision `via`.
- *Proposed.* "`regex` when every key that matched is a compiled regex and the activation is a plain key
  match; otherwise `key` or `secondary`."
- *Why.* Comparison (§6) reads `via`.
- *Now.* As proposed.

**A7. A routed entry that is also switched off.**
- *What.* Which reason wins: `disabled` or `routed`?
- *Where.* §1 `routed`.
- *Proposed.* `disabled`: eligibility is checked first, and the entry would not be read either way.
- *Why.* Comparison.
- *Now.* `disabled`.

**A8. Truncating a roll: the binary value or its shortest decimal.**
- *What.* `roll.value` is "truncated toward zero to 10 decimals". A draw of 0.73 is the double
  0.72999999999999998…; truncating its exact value gives 0.7299999999, truncating its shortest decimal
  form ("0.73") gives 0.73, and `Math.trunc(v * 1e10) / 1e10` rounds in the product and gives 0.73 too.
  Two producers then write different bytes for the same draw.
- *Where.* §2 Decision `roll`; §4.
- *Proposed.* Name one: either the exact binary value (always ≤ the draw, so a draw below 1 stays below
  1) or the shortest round-trip decimal.
- *Why.* Determinism across producers.
- *Now.* The exact binary value, cut after the tenth place.

## B. Placement (spec §2 Delivery, Anchor)

**B1. `placement.deliveries` with one delivery.**
- *What.* The spec says `deliveries` "lists all" for an entry placed more than once; it does not say
  whether a single delivery may or should be listed too.
- *Where.* §2 Placement.
- *Proposed.* "Present only when there are two or more" (or "always", but one rule).
- *Why.* Byte comparison of two producers.
- *Now.* Only with two or more.

**B2. `Anchor.label` values are producer-specific.**
- *What.* §6 compares `label`, but its values are each producer's own (rp-core: `recap`). A viewer needs
  a words table per producer to print it.
- *Where.* §2 Anchor; §6.
- *Proposed.* A small registry of labels (`recap`, …), or "compare `label` only within one policy".
- *Why.* Comparison and display.

## C. The run and the turn (spec §2 Run and Turn, §3)

**C1. Standard keys for the settings a reader needs.**
- *What.* `run.settings` and `run.books[].settings` are free objects. A renderer that wants "budget 512
  tokens (13 % of a 4k window)" or "not mentioned in the last 2 messages" must know each producer's keys.
- *Where.* §2 Run `settings`, Book `settings`; §3 Replays.
- *Proposed.* Standard optional keys: `window` and `budget` in `run.settings` (units of `run.cost`),
  `scan_depth` and `recursion` in `books[].settings`. Producers may add others.
- *Why.* §3 already says a replay MUST hold the window and the budget; without names a reader cannot
  find them.
- *Now.* rp-core uses exactly those names, plus `reserve`, `budget_share`, `include_names`,
  `max_recursion`, `time_zone`, `speaker_names`, `chat_author_note`, `chat_books`.

**C2. Settings when every turn is unavailable.**
- *What.* §3 says a replay MUST hold the window and the budget. A run where every wanted turn is
  unavailable has no built request to read them from.
- *Where.* §3 Replays.
- *Proposed.* Say that a producer computes them from its inputs when it can, and may leave
  `settings` out (or the budget null) when it cannot; and that `books` still lists the books the run
  would read.
- *Why.* Otherwise a producer must either invent values or leave the reader with no books at all.
- *Now.* File mode computes the window, reserve and budget from the inputs as a request would, and
  lists the books; recorded mode lists the books and leaves `settings` out (the window needs the
  narrator's route, which only a built request has).

**C3. `run.cost.scale` default.**
- *What.* The default of an absent `cost.scale` is not stated.
- *Where.* §2 Run `cost`.
- *Proposed.* "Absent means 1."
- *Why.* Readers multiply by it.
- *Now.* Always emitted (1 in replays).

**C4. A narrowed turn range has no field.**
- *What.* `run.filter` narrows entries only. `--last N` and `--turn` keep some turns on purpose, so the
  rule "a wanted turn is never silently missing" cannot be checked, and a viewer cannot tell "the
  previous answer is not in this document" from "there was no previous answer" (the turn view says
  "no earlier reply in this trace").
- *Where.* §2 Run `filter`; §3.
- *Proposed.* `run.filter.turns: {from, to}` (turn indices), set whenever turns were left out.
- *Why.* Completeness and honest views.

**C5. Narrowing a document: what stays run-level.**
- *What.* A consumer that narrows turns (rp-core's `--report --last N`) meets three producer-specific
  facts: a run note that must sit on a turn (rp-core's `replay.simulated_seed` sits on the first built
  turn, so narrowing must move it), `run.settings` values computed over the whole run (`budget` is the
  newest ok turn's), and `run.books` merged over all turns.
- *Where.* §2 Run, Turn `diagnostics`; §3.
- *Proposed.* Notes about the whole run go into `run.diagnostics` (where they already fit), and a rule:
  "a consumer narrowing turns keeps run-level facts as they are; it does not recompute them".
- *Why.* Narrowing is otherwise producer-specific.
- *Now.* `--report` moves the note to the first kept ok turn and keeps the rest.

**C6. Unavailable turns: codes, required fields, the reason.**
- *What.* The spec gives example codes only. An unavailable turn still requires `chat_length` and
  `generation`, which a producer that cannot rebuild the turn may not know exactly. A turn may carry
  several diagnostics, and the spec does not say which one is the reason.
- *Where.* §3; schema Turn.
- *Proposed.* Standard codes: `turn.not_recorded` (no stored record), `replay.continue_skipped`,
  `turn.context_exceeded`, `turn.unbuildable` (with `data.code` the producer's own); say that
  `chat_length` and `generation` are best effort there; and "the first diagnostic is the reason".
- *Why.* Viewers print "could not be rebuilt: <reason>".
- *Now.* As proposed; rp-core knows `chat_length` and `generation` exactly.

**C7. A diagnostic about a whole book has no place for the book.**
- *What.* `Diagnostic.ref` is entry-level. Book settings the policy ignores, a shadowed book and a
  missing book are about a whole book.
- *Where.* §2 Diagnostic.
- *Proposed.* An optional `Diagnostic.binding`, or a standard `data.binding`; and a standard `data`
  shape for `import.book_setting_ignored`: `{field, value, used}` (`used`: the value applied instead).
- *Why.* Two producers otherwise report an ignored book setting differently.
- *Now.* `data: {field, value, binding}`; `accounting.book_shadowed` has `data.binding`.

**C8. Shadowed books: position and content.**
- *What.* Where a shadowed book goes in `run.books`, and whether it carries `settings` and `entries`, is
  not said.
- *Where.* §3 Books.
- *Proposed.* "Where it would have been read; with `entries` (its size), without `settings`."
- *Why.* Comparison of `run.books`.
- *Now.* As proposed.

**C9. `run.source`: how the engine was decided, and imported histories.**
- *What.* `source.engine: "sillytavern"` may come from the file's own signs (a heuristic: another tool
  writing the same fields passes as SillyTavern), from the user (`--source-engine`) or from the producer
  itself; a reader cannot weigh them. And `source` has one engine: a session whose early history was
  imported from another app cannot say both.
- *Where.* §3 `run.source`.
- *Proposed.* An optional `source.detected_by: "signs" | "user" | "producer"` (or a `signs` list), and an
  optional `source.imported_from`.
- *Why.* The policy-differs warning rests on this.
- *Now.* No `detected_by`; an imported session is `{engine: "rp-core"}` plus an info diagnostic
  `source.imported` with `data.from`.

**C10. `source.version` when the export's app version is blank.**
- *What.* RoleCall story exports carry an `app_version` key that is often empty.
- *Where.* §3 `run.source`.
- *Proposed.* Say whether `version` is then omitted or carries the export format's own version.
- *Why.* Comparison.
- *Now.* Omitted.

**C11. No place for the card or character name.**
- *What.* The trace names books, not the character, so a report header can only name books ("Mira +
  Harbor").
- *Where.* §2 Run.
- *Proposed.* An optional `run.character` (name only), covered by `includes_titles`.
- *Why.* The first thing a card's author looks for.

## D. Reading entries (spec §2 Decision, Book)

**D1. A per-book entry catalogue.**
- *What.* A trace has decisions, not entries: an entry's keys are known only from the keys that matched,
  and its size only when it reached admission. The report's same-keyword pairs and "large entry woken by
  everyday words" must guess from `matched_keys`, and an entry that never reached admission has no size.
  With `run.filter`, the entries named in `woken_by` and `group.winner` have no decision in the document,
  so a viewer cannot even name them (rp-core's entry view prints «book» #id).
- *Where.* §2 Book.
- *Proposed.* An optional `books[].catalogue`: per entry `{entry, title?, keys?, units?}`, title and keys
  under `includes_titles`.
- *Why.* The creator-facing suggestions §5 describes need it.

**D2. `matched_keys` does not say where a key matched.**
- *What.* "The chat mentioned «k»" and "another entry mentions «k»" rest on `via` alone; for an entry
  that matched both ways, `matched_keys` mixes them.
- *Where.* §2 Decision `matched_keys`.
- *Proposed.* Optional `matched_in: ["chat" | "recursion"]` per key, or split lists.
- *Why.* The report's sentences.

## E. Privacy (spec §3)

**E1. `includes_titles: false` hides titles only.**
- *What.* Matched keys, group names, outlet names, `regex_errors` and free-text diagnostic messages give
  away as much as titles. A viewer that honours `includes_titles: false` must hide them itself, and the
  document still carries them.
- *Where.* §3 Privacy; §2 Run `includes_titles`.
- *Proposed.* Name them in the rule: with `includes_titles: false` a producer omits `title`, `matched_keys`
  values, `group.name`, outlet names and `regex_errors`, and keeps diagnostic messages free of them (or a
  separate `includes_keys`).
- *Why.* The flag exists to make a trace safe to share.
- *Now.* rp-core drops `title` only; its views also hide keys, group names, outlet names and messages.

**E2. `run.settings.time_zone` reveals where a trace was made.**
- *What.* A recorded trace states the machine's own time zone.
- *Where.* §3 Privacy, Replays.
- *Proposed.* A privacy note: a producer may write `UTC` or leave the zone out when the trace is meant to
  be shared.
- *Why.* A shared trace should not locate its author.
