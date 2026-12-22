Renamed to MORS Trace on 2026-12-22; content below unchanged.

# Open Lorebook trace v0: feedback from rp-core

rp-core, 22.12.2026. rp-core is the reference implementation of the trace v0 draft (`trace-v0-spec.md`,
`trace-v0.schema.json`; the schema is vendored at `test/fixtures/standards/trace-v0.schema.json`).
`rp-core explain` (decisions D-245…D-256 in `docs/ARCHITECTURE.md`) writes traces without bending them;
where rp-core could not express something, or the draft looks wrong, the item is here instead. Each item
says what happened, where in the draft, the proposed change and why. "§" points to the spec, "schema"
to the JSON Schema. What rp-core does today is in the "Now" line where it matters.

## A. Decisions (spec §1, §2 Decision, §7)

**A1. `via` on entries that stopped after match.**
- *What.* The schema requires `via` once an entry passed match, also when it then stopped at selection,
  admission or placement. rp-core's verdicts kept the fire reason only for fired entries; for a stopped
  one it could only be guessed (no matched keys = constant or sticky, loop > 0 = recursion except a
  group loser seen again, …). rp-core added a reporting-only `via` to its verdicts (D-246).
- *Where.* §2 Decision `via`; §7 mapping table.
- *Proposed.* Keep the rule. In §7 add the row "`LoreVerdict.via` on `chance`, `group-lost`,
  `budget-cut` → `via`". In §2 say that `via` is absent on eligibility and match stops.
- *Why.* An implementer reading §7 alone will not record it, and a guessed `via` is wrong in exactly
  the cases conformance (§6) compares.

**A2. A `chance` stop with no roll.**
- *What.* Probability 0 fails without a draw, so there is no value; schema `roll` requires `value`.
  rp-core omits `roll` there. (Probability 100 never rolls either.)
- *Where.* §2 Decision `roll`; schema `roll.required`.
- *Proposed.* Say that `roll` is present only when a value was drawn, and that a `chance` stop MAY
  have no `roll` (probability 0).
- *Why.* Otherwise a producer must invent a value.

**A3. Rounding `roll.value` can flip the visible outcome.**
- *What.* §4 rounds `roll.value` to 10 decimals. A value just below `needed` (passed) can round up to
  `needed` and then reads as failed; a finer draw near 1 can round to 1, which `exclusiveMaximum: 1`
  rejects.
- *Where.* §4; schema `roll.value`.
- *Proposed.* Truncate toward zero to 10 decimals, and say the pass rule is decided on the unrounded
  value.
- *Why.* A canonical form must not change what the document says.

**A4. `group.winner` when no single member won.**
- *What.* A group with several sticky members keeps all of them without a draw; a draw winner can
  then lose another group of its own, or fail its roll or the budget. rp-core names the first sticky
  member (its gather order) and the drawn winner even when it was not delivered.
- *Where.* §2 Decision `group`.
- *Proposed.* "`winner` is the member that won the resolution that removed this entry; with several
  (sticky members kept together), the first in the policy's order; it need not have been delivered."
- *Why.* Two producers otherwise disagree on a field a creator reads.

**A5. An entry in several groups.**
- *What.* ST and rp-core allow several inclusion groups per entry (comma-separated, D-70); `group`
  holds one name. rp-core reports the group whose resolution removed the entry (groups with a sticky
  member are settled before any draw, so that group can decide even when it is not the entry's first).
- *Where.* §2 Decision `group`.
- *Proposed.* Say that `group` is the group that removed the entry.
- *Why.* The name is otherwise ambiguous.

**A6. `pass` and `matched_keys` on eligibility stops.**
- *What.* §6 compares `pass`, but the draft does not say whether an entry that never reached matching
  (disabled, delay, cooldown) has one. rp-core omits both there, as the worked example does.
- *Where.* §2 Decision; §6.
- *Proposed.* "`pass` and `matched_keys` are present if and only if the entry reached match." Also say
  whether `matched_keys` on a match-stage stop (secondary logic, exclude recursion, recursion limit)
  means "the keys that did match" (rp-core: yes).
- *Why.* A field compared for conformance needs a presence rule.

**A7. `pass` of a `recursion_limit` decision, and what `passes` counts.**
- *What.* `turn.passes` has no definition. rp-core counts every scan pass that ran, a recursion loop
  that woke nothing included, and not the loop the limit stopped; a `recursion_limit` decision's
  `pass` is that loop that never ran (= `passes`).
- *Where.* §2 Turn `passes`, Decision `pass`.
- *Proposed.* "`passes`: scan passes that ran, 1 = the direct scan only; every `pass` is below
  `passes`, except on `recursion_limit`, whose `pass` is the pass that would have run."
- *Why.* Without it, producers disagree by one on a compared field.

**A8. `cost` on entries that passed admission.**
- *What.* §2 says `cost` is required at admission; the worked example also puts it on delivered and
  unbound entries. rp-core puts `cost.units` on every fired decision, without `left`.
- *Where.* §2 Decision `cost`.
- *Proposed.* `cost` SHOULD be present on every decision that reached admission; `left` only on
  admission stops.
- *Why.* The example and the text disagree.

**A9. `left` on `budget_overflowed`.**
- *What.* `left` is "room when it was tried", but an overflowed entry was never tried. rp-core gives
  the room at that point, which includes ignore-budget text accepted after the overflow.
- *Where.* §2 Decision `cost.left`.
- *Proposed.* Define `left` for overflowed entries as the room left when the entry's turn came (and
  say that ignore-budget text accepted after the overflow counts), or forbid `left` there.
- *Why.* The current wording has no meaning for this reason.

**A10. `regex_errors` content.**
- *What.* rp-core lists the keys that did not compile (the verdict's list); its compiler messages
  stay out, as they may quote the book.
- *Where.* §2 Decision `regex_errors`.
- *Proposed.* Say it holds the failing keys as written, not compiler messages.
- *Why.* Messages differ between regex engines and are not comparable.

**A11. Reasons and vias rp-core never produces.**
- *What.* rp-core has no `window`, `generation_type`, `character_filter`, `greeting`,
  `manual_not_requested`, `unsupported_condition` or `disallowed_role` stop, and no `regex`, `tag`,
  `semantic` or `manual` via. A `/re/` key match is reported `via: key`: rp-core does not tell them
  apart. rp-core never drops lore by role: a system message a model cannot take is re-roled, which
  is `placement.status: "remapped"`, not a stop.
- *Where.* §1 table; §2 `via`, `placement.status`.
- *Proposed.* Mark in §1 which reasons are policy-optional, and say that remapping is not a stop.
  Say whether a `/re/` match MUST be `via: regex` (rp-core would need one more engine field).
- *Why.* A conformance suite must know which reasons a policy may lack.

**A12. Entries the producer takes out before evaluation (Compendium routing).**
- *What.* With the Compendium on, rp-core takes typed entries of library books out of the lore run
  (they reach the prompt through another block). They get no verdict, so "one decision per entry"
  cannot hold. rp-core leaves them out and adds a warning `accounting.compendium_routed` with the
  count. Replayed mode runs with the Compendium off, so there every entry is lore.
- *Where.* §1 stage model; §3 complete accounting.
- *Proposed.* An eligibility reason `routed` ("delivered by another channel of the producer"), or a
  sentence that such entries are not part of the bound book.
- *Why.* Complete accounting is the trace's first promise.

## B. Placement and deliveries (spec §2 Delivery and Anchor, §3, §6)

**B1. One entry, several deliveries.**
- *What.* `placement.delivery` is one integer and §3 checks "every delivered entry appears in exactly
  one delivery". ST and rp-core put one bucket in several places: an outlet named in two blocks (or as
  a slot and as a macro in the author's note, a card field or the prefill), `{{lore::before}}` in two
  blocks. rp-core writes a delivery per place and points `placement.delivery` at the first.
- *Where.* §2 Decision `placement.delivery`; §3 semantic validation.
- *Proposed.* "At least one delivery"; `delivery` is the first in delivery order, or add
  `deliveries: number[]`.
- *Why.* Valid presets produce it today.

**B2. Depth entries are not merged (rp-core) or are (ST), and §6 compares deliveries.**
- *What.* ST merges at-depth world info of one depth and role into one message (with the author's
  note and the card's depth prompt); rp-core keeps one message per entry (deviation
  `placement.depth_unmerged`), so one delivery per entry. §6 compares "the same deliveries in the
  same order with equal `at`", so the two never agree there by construction.
- *Where.* §6; §2 Delivery.
- *Proposed.* Compare delivered refs per anchor (`at`) in order, not per delivery record; or define
  a delivery as one anchor's bucket whatever the message split.
- *Why.* Message grouping is the policy's layout, not the lore's decision.

**B3. Places with no anchor: prompt top, prompt bottom, before the chat.**
- *What.* rp-core's RoleCall/Compendium positions `top`, `bottom` and `recap` have no v0 anchor; Anchor
  has `additionalProperties: false`, so all three read `other` and cannot be told apart.
- *Where.* §2 Anchor; schema `Anchor`.
- *Proposed.* Add `prompt_top`, `prompt_bottom`, `before_chat`, or allow a `label` string on `other`.
- *Why.* §6 compares `at`, and three places in one value compare as equal.

**B4. A blank outlet name.**
- *What.* ST data allows an outlet entry without a name (position 7, no `outletName`); ST and rp-core
  drop its text. Anchor `named` needs `outlet` with `minLength: 1`, so rp-core asks for `other`. Now
  rp-core reports it stopped at `placement` with `unbound_outlet` and `placement {requested: {anchor:
  "other"}, status: "unbound"}`, the closest the draft allows: no name means no `{{outlet::}}` can
  take it.
- *Where.* §2 Anchor `outlet`; §1 placement reasons.
- *Proposed.* Allow `named` with an empty `outlet`, or say that a blank outlet name is
  `placement` + `unbound_outlet` with `requested` `other`.
- *Why.* It is a real way an entry fires and never reaches the model.

**B5. A delivered entry with no delivery.**
- *What.* An entry can fire, have its slot taken, and still land in no message (an outlet macro whose
  output a `{{setvar}}` swallowed, a block dropped after layout). rp-core
  reports it `delivered` without `placement.delivery` and adds `delivery.missing`.
- *Where.* §1 results; §2 `placement.status`.
- *Proposed.* A placement status `dropped` (a stop at placement), or a sentence that `delivered`
  requires a delivery record.
- *Why.* "Delivered" should mean the model saw it.

**B6. Which message list `Delivery.message` indexes.**
- *What.* rp-core indexes its own shaped message list, before a provider adapter lifts leading system
  messages into a `system` field. Producers also cut the same prompt differently (examples one message
  in rp-core, one per line in ST; B2). The golden check had to map rp-core's indexes through ST's merge
  before comparing.
- *Where.* §2 Delivery `message`; §6.
- *Proposed.* Say that `message` indexes the producer's own list before provider adaptation, that it
  is informative and not compared, and optionally carry the list's length per turn.
- *Why.* Two conforming traces can disagree on it.

**B7. A delivery into the prefill, and deliveries that share a message.**
- *What.* An `{{outlet::x}}` in the assistant prefill lands in no message: rp-core omits `message` and
  adds `delivery.message_unknown` (info). The examples message holds both `before_examples` and
  `after_examples`; the author's note message holds `author_note_top`, the note's own outlet macros
  and `author_note_bottom`. rp-core orders deliveries by `message`, then template order.
- *Where.* §2 Delivery.
- *Proposed.* An optional `in: "message" | "prefill"`; and "ordered by `message`, then by where their
  text sits in it".
- *Why.* A missing `message` is ambiguous, and order inside a message is unspecified.

**B8. Author's note anchors carry depth and role.**
- *What.* rp-core sets `depth` and `role` on `author_note_top` / `author_note_bottom` (the note's
  in-chat place). The schema allows it; the spec does not say it.
- *Where.* §2 Anchor.
- *Proposed.* Say so, so that §6 treats them as part of `at`.
- *Why.* Otherwise a comparison may call them noise or a difference.

**B9. What `Delivery.units` covers.**
- *What.* ST counts the budget over the whole joined accepted text, not per destination; `wi_format`
  wrappers, example `<START>` headers and the author's note text are not lore. rp-core's `units` is the
  bucket's own `'\n'`-joined entry texts, wrappers excluded. The worked example's 42 = 24 + 18 suggests
  a sum of entry costs without separators.
- *Where.* §2 Delivery `units`; §3 Units.
- *Proposed.* Define it as the count of the bucket's joined text, separators included, wrappers
  excluded.
- *Why.* Different readings give different numbers under the same tokenizer.

**B10. An entry stopped at placement still starts its timers.**
- *What.* An `unbound_outlet` entry fired: in ST and rp-core it starts sticky and cooldown like any
  fire. `result: "stopped"` suggests it had no effect.
- *Where.* §1; §8 "Commit stage".
- *Proposed.* Say that a placement stop is still a fire for timers.
- *Why.* Otherwise a reader cannot explain the cooldown on the next turn.

## C. The run and the turn (spec §2 Run and Turn, §3 Modes)

**C1. `run.seed` in recorded mode.**
- *What.* `run.seed` is required, but a recorded run has no run seed: each turn was played with its own
  stored seed (`turn.seed`). rp-core writes `"0"`.
- *Where.* §2 Run `seed`; schema `run.required`.
- *Proposed.* Optional when `mode` is `recorded`, or define `"0"` as "no run seed, see `turn.seed`".
- *Why.* A required field with no honest value invites made-up values.

**C2. Seeds are u32 in rp-core.**
- *What.* rp-core's seeds are unsigned 32-bit; `run.seed` is u64. In replayed mode `--seed` takes a u64
  and each turn's u32 seed is derived from it (splitmix32 of the seed and the turn index).
- *Where.* §2 Run `seed`, Turn `seed`.
- *Proposed.* None needed; say that a turn seed's range is the policy's.
- *Why.* For the record.

**C3. Units scaled by a token correction factor.**
- *What.* rp-core's budget units are o200k tokens times a correction factor learned from the model's
  own counts (D-50). It can differ per turn in a recorded run (×1.15 with no samples yet); replayed mode
  uses 1. `run.cost` can only say `tokenizer: "o200k"`. rp-core writes `run.settings.token_scale` (the
  newest turn's) and `token_scale_by_turn` when turns differ.
- *Where.* §2 Run `cost`; §3 Units.
- *Proposed.* `run.cost.scale` for a run-wide factor and an optional `turn.cost_scale`.
- *Why.* Without it, `units`, `cost` and `budget` cannot be compared across producers that share a
  tokenizer.

**C4. The budget depends on the window.**
- *What.* The lore budget is a share of the prompt part of the context window (model, preset and config
  together). A replay from files has no model, so rp-core takes `--window`, else the preset's max context,
  else its default, and writes `window`, `reserve`, `budget` and `budget_share` into `run.settings`.
- *Where.* §2 Run `settings`; §3 Modes.
- *Proposed.* Name the settings a replay must state (window and budget at least).
- *Why.* Two replays of the same files can differ only by the window.
- *Also.* Some settings are per book, not per run: a book may set its own scan depth and recursion
  (rp-core's notes book scans 4 messages without recursion). `run.settings` has no per-book place, so
  rp-core writes `scan_depth` / `recursion` when every book read agrees, and `scan_depth_by_book` /
  `recursion_by_book` (binding → value) instead when they differ; `budget` is the turns' own limit,
  with `budget_by_turn` when the turns differ. Proposed: an optional `settings` object on
  `run.books[]`, and say that `run.settings` holds run-wide values only.
- *Also.* `turn.budget.used` counts the accepted lore as one joined text, while each delivery's
  `units` counts its own bucket; with a token correction (C3) or separators the deliveries can sum
  to more than `used` (seen: 7 vs 6). Proposed (§3 Units): state that no sum rule holds between them,
  so a validator does not check one.

**C5. `digest` (sha256) vs rp-core's book hashes.**
- *What.* rp-core keeps a 16-hex hash of each book's canonical JSON; the schema wants `digest` as
  `sha256:<64 hex>`. rp-core writes its hash as `revision` and no `digest`.
- *Where.* §2 Run `books[].digest`, `revision`.
- *Proposed.* Say what `digest` hashes (which bytes, which form), or allow a named algorithm.
- *Why.* A digest is only comparable over the same bytes.

**C6. Shadowed books.**
- *What.* rp-core (as ST) reads a world once by name: a session book named like the card's embedded
  book, or like another session book, shadows it. The shadowed book is not read, so rp-core lists only
  read books in `run.books`.
- *Where.* §2 Run `books`; §3 complete accounting.
- *Now.* Each turn on which a bound book is shadowed carries an info diagnostic
  `accounting.book_shadowed` naming the binding left out and the one read in its place.
- *Proposed.* Say that `run.books` lists the books read; optionally list a shadowed book with
  `shadowed_by` and no decisions, or name a standard diagnostic code (e.g. `accounting.book_shadowed`).
- *Why.* A creator looking for "their" book needs to know why it is absent.

**C7. A book bound on some turns only (the notes book).**
- *What.* rp-core's notes book (`@notes`, scope `other`) exists only once notes do, and its entries
  change from turn to turn. rp-core lists it once in `run.books` without `entries` or `revision`; turns
  before it existed have no decisions for it.
- *Where.* §3 "decisions of a turn equal the books' entry counts".
- *Proposed.* A book without `entries` is accounted per turn; or a per-turn list of bindings.
- *Why.* The rule cannot hold for such a book.

**C8. Continue turns.**
- *What.* rp-core runs a separate lore scan for a continue (its fires count for timers), but
  `explain` can rebuild only an answer's own request, so it never writes `generation: "continue"`.
  An answer extended with Continue is refused by `--turn` and skipped by `--all` (stderr notice;
  `lore/explain` names it in `extensions["rp-core"].skipped`): its text also carries what the
  continue's scan sent, so the reply's scan alone would misstate its lore.
- *Where.* §2 Turn `generation`.
- *Proposed.* None for the draft; say whether a continue is its own turn or part of the answer's.
- *Why.* Two producers could count turns differently.

**C9. Mixed recorded and replayed turns.**
- *What.* A session imported from SillyTavern and then played on has traceless answers (only
  replayable) followed by recorded ones. `run.mode` is per document; rp-core's recorded mode skips
  traceless answers with a notice.
- *Where.* §2 Run `mode`, Turn.
- *Proposed.* An optional `turn.mode` overriding `run.mode`.
- *Why.* So one document can explain the whole chat.

**C10. A turn that cannot be built.**
- *What.* A request that no longer fits the window (`context_length_exceeded`) or does not assemble has
  no honest decisions. The schema has no turn-level failure, so rp-core leaves the turn out and says so
  on stderr; `lore/explain`, which has no stderr, lists such turns in `extensions["rp-core"].skipped`
  (`{index, message_id, reason}`).
- *Where.* §2 Turn; §3 complete accounting.
- *Proposed.* `status: "unavailable"` with a diagnostic and empty `entries`, exempt from accounting.
- *Why.* Leaving a turn out silently looks like a gap.

**C11. What `recorded` + `recomputed` promises.**
- *What.* rp-core recomputes a recorded turn with its stored seed and time, the fires stored on the
  path, and today's preset, books, window and caps. `trace.inputs_changed` fires when the delivered
  set differs; the cause (which input changed) goes into `message` only.
- *Where.* §3 Modes, `recorded`.
- *Proposed.* State that recomputed decisions use today's inputs and the recorded timer history; give
  the diagnostic an optional machine-readable cause (`preset`, `book:<binding>`, `window`, `history`,
  `model`).
- *Why.* A reader needs to know what "recorded" guarantees.

**C12. The golden cases are a pending turn.**
- *What.* rp-core's SillyTavern golden cases end on a user message; the turn they capture is the next
  reply, which no assistant message stands for. Neither `recorded` nor `replayed` fits, and file mode's
  `--turn` names assistant messages. The golden test drives the explain core on the pending turn,
  as `preview` would.
- *Where.* §3 Modes, `preview` vs `replayed`.
- *Proposed.* Say that `preview` covers "the next turn of an existing chat", and allow a replayed
  document to end with a `preview` turn.
- *Why.* The golden cases are the natural conformance fixtures.

**C13. Replayed swipes, time and speaker names.**
- *What.* An ST chat does not say how a swipe was generated; rp-core replays every answer as
  `generation: "normal"`. An ST chat's `send_date` feeds date macros (rp-core uses it, in UTC, else a
  fixed epoch), and ST scanned each row under its own `name`, while rp-core scans under the card's and
  the persona's names. The chat's author's note and chat-bound world in `chat_metadata` are not read.
- *Where.* §3 Modes, `replayed`.
- *Proposed.* Say that `generation` in a replay names the request rebuilt; list the time zone, speaker
  names and author's note among the inputs a replay states.
- *Why.* They change decisions without showing in the document.

## D. Format and documents (spec §2, §3, §4, §5)

**D1. The worked example claims deviations rp-core has fixed.**
- *What.* The example's `producer.deviations` lists `placement.tie_order`,
  `budget.ignore_budget_text` and `timers.cooldown_start`, under `native:sillytavern@sillybunny-3021edcae`.
  All three are fixed in rp-core and retired (`docs/LORE-DEVIATIONS.md`).
- *Where.* The worked example (`examples/trace-harbor-town.json`).
- *Proposed.* Use rp-core's current ids, or mark the list as illustrative.
- *Why.* The example reads as a statement about the reference implementation.

**D2. A trace narrowed to one entry.**
- *What.* `rp-core explain --entry book:id --json` prints that entry's decision per turn only, which
  breaks complete accounting by design. rp-core keeps `run.books` and every turn's `deliveries` whole and
  marks the document with `extensions: {"rp-core": {"entry": {binding, entry}}}`.
- *Where.* §2 Run; §3.
- *Proposed.* An optional `run.filter: { refs: Ref[] }`; accounting then applies to those refs only.
- *Why.* A validator of §3 would call a filtered document broken.

**D3. Canonical form vs RFC 8785 (JCS).**
- *What.* §4 sorts keys by code point; JCS sorts by UTF-16 code units, which differ for astral
  characters, so off-the-shelf JCS libraries do not conform. §4 also does not spell numbers (exponent
  form) or string escapes.
- *Where.* §4.
- *Proposed.* Adopt JCS outright, or keep code point order and reference JCS for numbers and escapes,
  stating the key-order difference.
- *Why.* Byte-identical output needs every rule spelled out.

**D4. Timer units.**
- *What.* Sticky, cooldown and delay count chat messages, as ST counts them, not turns. A sticky 2 entry
  expires before the next answer when every answer follows a user message.
- *Where.* §2 Decision `timers`.
- *Proposed.* State the unit: messages of chat length.
- *Why.* `*_left` reads as "turns left" to a creator.

**D5. The human rendering.**
- *What.* "(msg 3)" in the §5 per-turn line can be the message that matched or the message the text
  landed in. rp-core has no match evidence and prints the delivery's message, 1-based as its `preview`
  numbers messages (`Delivery.message` is 0-based). The timeline has no mark for `fired_empty` and only
  letters b and c; rp-core uses `○` and one letter per reason with a legend.
- *Where.* §5.
- *Proposed.* Say which message the sample means and that views may number from 1; list one suggested
  letter per reason.
- *Why.* So tools agree on what a creator sees.
