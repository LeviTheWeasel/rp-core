# MORS Trace 0.3 (draft): notes from rp-core

rp-core, 24.12.2026. These notes answer the brief "review the MORS Trace 0.3 draft — can your engine produce it?"
(draft of 2026-12-24). The target is the draft pull request MORS-RP/mors#10, branch `trace-0.3`, commit `f9995f5`
(MORS `main` is `273e78b`). The four draft files, sha256 of their bytes at `f9995f5`: spec `spec/trace/0.3/spec.md`
`8d1d78de3606fc2f202344aaaddc3cc67f4b7a58861cee15094767dba40c98b2`; schema `schemas/trace/0.3/schema.json`
`d6d3ba6bbf64ae690482564e25f8e7646545abe25e1f34b5e27bc28f4ace9bc9`; `examples/trace/lantern-turn.json`
`733b988db92c8367561eb4096840f529016547c2aacf738bd5de63128e4fce4f`; `examples/trace/lantern-turn.redacted.json`
`d2eec8dfa99f653c652ce0682607ad392739040395273e70d36d959715595dd8`. Lore 0.1, Preset 0.1 and FORMAT are read as PR #10
amends them; their base blobs are the ones rp-core vendors from MORS `08fc454`.

The work was done in this order. Seven readers went through the draft (the core rules, the assembly, the commit stage
and events, the examples, privacy, size, and PR #10's changes outside Trace) and a critic checked every reading
against the text and the code; its corrections won. Then four experiments: the Lantern case run through rp-core's
Preset case runner and mapped to a Trace 0.3 turn (brief §1), with opt-in observers at the five places where the
engine computed a datum and dropped it; every vendored Preset case (89) through the same mapper, with the draft's
schema, its §7 checks and the Annex A round trip; a size measurement on a synthetic long chat (brief §3); a redaction
experiment under the published test key (brief §4). As the brief asks, rp-core does **not** produce Trace 0.3: the
engine gained only the observers, which change nothing when absent; its Trace 0.2 output, CLI and conformance results
are unchanged; the draft schema is not vendored. The mapper, checker, comparator, suite runner and size tools are in
`tools/trace03/` (an experiment against this draft; it will change or go when the text settles).

Every quote below is from the draft at `f9995f5` with its section; every "rp-core now" was checked against rp-core on
24.12.2026 (branch `trace-0.3-review`; file:line under `src/` unless it says otherwise). rp-core is cited as evidence
of what one implementation meets, never as the source of a rule.

**Ids.** `T3-n` is an item of these notes. Bracketed ids are the working ids of the reader maps and the critic:
[core A1…A6, core 2.3a …] (core rules), [A-n] (assembly), [W-n], [C-n], [S-n], [E-n] (commit and events), [ex n]
(examples), [P-n] (privacy reading), [PV-n] (privacy experiment), [size Sn] (size), [other (x)] (PR #10 outside
Trace), [N-n] (critic). `LS-1`…`LS-4` are the four differences of the strict Lantern run (section B). T3-71 and T3-72
were added at review; they sit where they rank (in A.1 after T3-6, in A.4 after T3-27), so the numbers are not in
order there.

**Sections.** A. Problems, ranked: A.1 checks that fail correct traces; A.2 the four classes of §6; A.3 the
strict-extension claim; A.4 the rest. B. Brief §1: the Lantern turn. C. Brief §2: record kinds. D. Brief §3: size.
E. Brief §4: privacy. F. Brief §5: the open points. G. Corrections of the record.

**Counts.** A: 72 problems (A.1 9, A.2 10, A.3 6, A.4 47): 7 wrong, 24 contradictions, 37 silences, 4 editorial (an
item counts under its main kind). B: the aligned run equals the example on every member that is not informative; the
strict run differs in 4 inputs (2 example and spec faults, 2 spec faults) and in no decision; the redacted run equals
the redacted example (68 redaction objects, same digests). C: 35 rows. D: turns 10, 100 and 500 in three forms, two
windows, two state rates. E: 68/68 digests recomputed; 9 kinds of leak the rules miss. F: the 7 open points of the PR
body (which cover 8 of the 10 items of P6-38), the other 2 items, and 5 new points. G: 2 corrections.

**Commits.** rp-core branch `trace-0.3-review` (from `main` `4548bcc`): `ce9a936` (the observers, the Lantern mapper,
checker and comparator), `de98858` (the suite runner and the size tools), `7ae6175` (these notes), `7b8050d` (the
fixes after three reviews: D-334) and the commit that names them. Nothing is pushed. Nothing was sent to MORS or
written there.

## A. Problems

### A.1 Checks that fail correct traces

Each of these makes a validator report `trace.invalid` on a trace that follows the rest of the text. The suite
evidence is from the 81 vendored Preset cases that run (8 have a refused preset).

**T3-1. `ref_unresolved` fails the reference example and every case with lore.** *Contradiction.* [core 2.9a, ex 4.1,
suite]
- *What.* §2.9: "a runner that traces a case whose entry has none writes the binding `"input"`" (PR #10's FORMAT: "a
  runner uses `"input"` when it is absent"). §7 `ref_unresolved`: "A ref names a binding that is not in
  `run.books`". A Preset case has no books, so `run.books` is `[]`, and every ref to a case entry fails. §3.1 adds
  that `books: []` means "recorded, and none happened", while entries reached the prompt.
- *Evidence.* Both examples fail at `/turns/0/assembly/messages/3/origin/lore/0` and `/messages/13/origin/lore`. In
  the suite: 12 cases, 35 refs (`brine-dropped-01`, `hawser-budget-relayout-01`, `hawser-depth-empty-01`,
  `hawser-schema-01`, `hawser-unbound-empty-01`, `lantern-normal-01`, `lighthouse-layout-01`,
  `pilings-empty-depth-01`, `pilings-quiet-find-01`, `toll-no-history-01`, `wharf-lore-slots-01`,
  `wharf-note-off-01`), the same in the redacted form. No vendored case gives `binding`.
- *Proposed.* Scope the check, not the name: "A ref names a binding that is not in `run.books`, on a trace that claims
  `lore`." Exempting `"input"` alone is too narrow: PR #10's FORMAT also lets a case lore entry carry its own binding
  ("An entry MAY carry `binding`, the id of the book it came from"), which gives a ref such as `{binding: "harbor",
  …}` with `run.books` still `[]`. `"input"` stays the default name of a case's own lore input. The alternative (a
  runner lists a book `{binding: "input", …}`) needs a scope and pulls in lore accounting. Also: a real book bound as
  `"input"` collides with the default name, and FORMAT's rule that binding ids contain no `/` is not repeated in §2.9.
- *rp-core now.* The mapper writes `"input"` as §2.9 says; the finding comes from the checker, not the engine.

**T3-2. `commit_mismatch` on a continue whose target has a template part.** *Wrong.* [W-1, core 7a, suite]
- *What.* §7: "`commit.template` is not the staged `chat` writes as `set` operations in evaluation order;
  `commit.picks` is not `staged.picks` (for a continue: the target's picks joined by the new ones)". Preset §9.4
  Continue: "Its own staged writes are appended to the template part", and §2.6 makes `commit` "for a continue, the
  commit the target holds afterwards". Only picks are excused.
- *Evidence.* 5 of the 6 vendored continue cases (`ledger-continue-01`, `ledger-continue-manual-01`, `-02`, `-04`,
  `-05`), at `/turns/0/commit/commit/template`. The trigger is the target's template part (`[set chat.visits 1]`), not
  staged writes: none of the six stages a write. `ledger-continue-manual-03`, whose target has no commit, passes.
- *Proposed.* "… (for a continue: the target's template part followed by them; the target's picks joined by the new
  ones)".
- *rp-core now.* The continue commit is the target's template part, then this assembly's writes (`mors/preset/state.ts:1196`).

**T3-3. `capture_mismatch` "a range lies outside `R`" on a continue.** *Contradiction.* [W-2, core 7b, ex 4.7, suite]
- *What.* §2.6: ranges are "in UTF-16 code units of `R` (for a continue, of the target's raw reply followed by the raw
  continuation, Preset §9.4)", and `R` is "the text the model returned, without the prefill". §7: "a range lies
  outside `R`". The target's raw reply is not in the turn, so the check cannot be done on a continue. A `reprocess`
  event has no `R` at all: its captures run "over the message's current stored text" (§2.7).
- *Evidence.* All 6 continue cases, 12 ranges (for example `[61,71)` and `[68,82)` with `R` 41 and raw 41;
  `[328,340)` with `R` 299 and raw 41). The check is also blind there: a wrong range shorter than `R`, such as
  `[0,10)` in the target's raw text, passes. The draft itself already says otherwise in §2.9: "Ranges are `[start,
  end)` in UTF-16 code units of the text the captures ran over (Preset §9.4)", which is not "outside `R`".
- *Proposed.* Record the length of the text the captures ran over (for example `matched_length` on the commit stage
  and on `reprocess`) and check ranges against it; or limit the range rule to non-continue commit stages.
- *rp-core now.* Captures run over the target's raw text followed by the continuation (`mors/preset/state.ts:1198`).

**T3-4. `state_drift` on a continue, and where a checker takes the commits.** *Contradiction.* [core 3.6a, W-3,
core 3.2c, C-3, suite]
- *What.* §3.6: "every turn's `snapshot` MUST equal the state that Preset §9.6 defines for its history". For a
  continue, §2.5 makes the snapshot "the target's baseline as Preset §8.2 defines it", which includes the target's
  template part, picks and manual commits, and Preset §9.4 says "The snapshot (8.2) leaves out the target's capture
  part on purpose". That is the §9.6 state of no history. Three more gaps in the same paragraph: the checker takes
  "each earlier reply's commit stage and the `manual` events", which misses a later continue's commit and every
  `reprocess` (W-3); "when a turn follows the reply of an earlier turn" should name the last turn that produced or
  extended that message (core 3.2c); and `run.start_state` ("then the chat's start-state manual commits") plus a
  `manual` event with `message_id: null` (§2.7) applies a recorded start-state commit twice (C-3).
- *Evidence.* With the case history as the chat, 5 of 6 continue cases drift under the reading "the path through the
  target" (`coins` 14 against 12 in `ledger-continue-manual-01`: the target's capture `add coins -2` is left out;
  `quest.stage` 1 against 3 in `-04`), and 6 of 6 under "the path before the target". None of the 75 normal turns
  drifts, but by construction: the check replays the case history with the same function that built the snapshot, so
  only the continue readings test the rule.
- *Proposed.* "For a continue, the snapshot is the state Preset §8.2 defines (the target's baseline, its template
  part and picks, then its manual commits), and `state_drift` compares with that." "A checker uses each message's
  commit as last recorded (its reply's commit stage, then a later continue of it or a `reprocess`, in `seq` order),
  then its `manual` events." "`run.start_state` is the state when the recording begins; later start-state manual
  commits are events only."
- *rp-core now.* The continue snapshot is built as Preset §8.2 says (`mors/preset/case.ts:466-481`).

**T3-5. `staged_mismatch`: a fold over what?** *Silence.* [A-13, core 3.6d, suite probe]
- *What.* §7: "`staged.chat` is not the fold of the staged writes in order (§2.5)". "Fold" names no base; folding
  from nothing is one reading, not what the text says. §2.5 `staged`: "for a write into a key path, the variable's
  whole value". A key-path write into an existing map stages the map with its other members, which a fold from
  nothing cannot give.
- *Evidence.* No vendored case stages a key-path write into an existing map. A probe (snapshot `{m: {j: 1}}`, write
  `chat.m.k = "v"`, staged `{m: {j: 1, k: "v"}}`, the MORS Logic row `set.nested_key_keeps_siblings` semantics) fails
  the literal reading and passes a fold over `snapshot.chat`.
- *Proposed.* "… the fold of the staged writes in order over `snapshot.chat`, restricted to the variables written
  (§2.5) …" (`staged.chat` holds only "each `chat` variable the assembly wrote", so the fold over the whole snapshot
  would give the whole chat map).

**T3-6. `continue_mismatch` on a continue without a target; the trailing message.** *Wrong.* [core 2.3a, core 7c,
A-21, suite probe]
- *What.* §2.3: `target` is "`null` when it replaces or extends none (`normal`, `impersonate`, `quiet`, and a
  regenerate with no assistant message to replace)". Preset §8.2 gives `swipe` and `continue` the same case
  ("otherwise nothing is excluded and the generation assembles like `normal`"). §7 `continue_mismatch` then fails such
  a continue on both rules ("`reply.message_id` is not `target`", "the message list does not end with the
  `{continue}` origin"), and §2.6's Continue paragraph assumes a target. Also §2.5: "A trailing assistant message is
  the prefill (Preset §8.1)" holds on a continue too (Preset §8.1: "A trailing `assistant` message is a
  **prefill**"; a continue prefills the partial text, and `R` is the continuation, Preset §9.4). But with a prefill
  block that also runs on continue, Preset §8.2 puts the `{continue}` text after the prefill message, so the list
  ends with two assistant messages, and "the prefill" (singular) is ambiguous for `R` and `includes_prefill`.
- *Evidence.* A probe whose history ends with a user message gives two `continue_mismatch` findings.
- *Proposed.* Add `swipe` and `continue` to the `null` list; "On a continue turn with a target: …"; say that a
  target-less continue's `reply.message_id` is the new message; "On a continue, say which trailing assistant messages
  are the prefill (the prefill block's message, the `{continue}` text, or both)".
- *rp-core now.* A target-less continue assembles like `normal` and commits like a normal reply
  (`mors/preset/case.ts:470`). The case adapter treats any trailing assistant message as a prefill
  (`assembly.prefill_unsupported` for a model without prefill support, `mors/preset/case.ts:562-568`).

**T3-71. `continue_mismatch` and `commit_status` on a discarded continue.** *Contradiction.* [review]
- *What.* §7 `commit_status`: "on a turn with a commit stage, `reply` is `null` while the stage is not `discarded`,
  or not `null` while it is" (§2.3 says the same). §7 `continue_mismatch`: "On a continue turn: `reply.message_id` is
  not `target`", and §2.6 Continue: "`target` and `reply.message_id` name the extended message". A correct trace of a
  failed continue, or of a stopped continue that the host does not keep, has `reply: null` and fails
  `continue_mismatch`; with `reply.message_id` it fails `commit_status`.
- *Evidence.* rp-core's checker follows both sentences and fires on such a trace (`tools/trace03/checks.ts`,
  `continue_mismatch`). No vendored case reaches it: FORMAT has no `failed`, and `stopped` means kept; no reader map
  listed it.
- *Proposed.* "On a continue turn whose commit stage is not `discarded`: `reply.message_id` is not `target` …", and
  in §2.6: "for a continue that produced a message, `target` and `reply.message_id` name the extended message".
- *rp-core now.* A discarded continue commits nothing and the target keeps its commit
  (`mors/preset/state.ts:1178-1182`).

**T3-7. `redaction` against `replayable`.** *Contradiction.* [P11]
- *What.* §3.7: "`run.replayable: true` promises that every model output (`R`, …) is present in full, whatever
  `includes_text` and `narrator` say." §7 `redaction`: "With `includes_text: false`, a text is plain", and `R` is a
  text. A replayable trace with `includes_text: false` fails one of the two checks.
- *Proposed.* "The `redaction` check exempts model outputs when `replayable` is true."
- *rp-core now.* The mapper's shareable form writes `replayable: false`; no case exercises the pair.

**T3-8. `lore_origin` needs a link the text makes informative.** *Contradiction.* [core 2.4a, core 2.4b, A-8]
- *What.* §2.4: "`Delivery.message` … is informative and never compared; the comparable link between lore and the
  prompt is the message origin". §7 `lore_origin` ("an entry delivered into a message is not named by the origin of
  that message") can find "that message" only through `Delivery.message`, which "indexes the producer's own message
  list before provider adaptation", not necessarily `assembly.messages`. And §2.5: "Entries that a template reaches
  through the `card` root are not listed", so an append-slot entry delivered into a block whose template reads
  `card.personality` fails the check by its wording.
- *Evidence.* Reading only: no case trace has a lore part.
- *Proposed.* "When a turn records an assembly, `Delivery.message` indexes `assembly.messages`"; exempt entries reached
  through the `card` root; and settle the boundaries of T3-41.
- *rp-core now.* Its Trace 0.2 `Delivery.message` indexes the shaped list, whose merged messages join their sources
  with `+` (`explain/build.ts:99`, `:287-292`).

### A.2 The four classes of §6

Each of these turns a comparison into "inputs differ" (§6.2 step 3) where the engines agree, or the reverse.

**T3-9. `message_count`: an Input that no section defines.** *Wrong.* [N1, N4, LS-3]
- *What.* §6.1 lists turn `message_count` among the Inputs ("must be equal; otherwise the comparison reports inputs
  differ"). Neither 0.2 nor 0.3 defines it (§2 gives only `message_count?: number`; the schema has no description).
  For a turn with an assembly the natural value is the length of the canonical list, which is a decision, so as an
  Input it hides exactly the disagreement it measures. §3.1 says "An absent member means 'not recorded'", but §6
  never says how an absent member compares with a present one.
- *Evidence.* LS-3: rp-core writes 22, the example omits it; the strict comparison stops at "inputs differ".
- *Proposed.* Define it, and class it as a Decision (or leave it out of turns with an assembly). In §6.2: "a member
  that one trace records and the other does not is not compared, and the report says so".
- *rp-core now.* The Trace 0.2 producer writes the length of its own message list; the mapper copies that convention.

**T3-10. `run.settings`: a free-form object compared as an Input, and short of §3.4.** *Contradiction.* [core A5,
core 3.4a, ex 4.2, LS-1, LS-2]
- *What.* §3.4: "`run.settings` MUST hold the context window and the lore budget", and "A trace with an assembly also
  holds there the engine settings the assembly used: `state_level`, `allow_overrides`, `transform_timeout_ms` and
  `context_limit`". The schema makes `settings` an `object` with free members, and §6.1 compares it whole as an
  Input. The example holds only `state_level` and `allow_overrides`: no window, no lore budget, no timeout, no
  `context_limit`. "Holds" has no RFC 2119 word, and whether "no limit" is `null` or absent is not said.
- *Evidence.* LS-1 (`transform_timeout_ms` 100) and LS-2 (`context_limit: null`) are the first divergence of the
  strict run. The 100 is rp-core's own default: MORS defines none (Preset §10.4 says only "Engines SHOULD allow at
  least 50 ms", and FORMAT shows 100 only in its sample), so for a case without `engine.transform_timeout_ms` two
  runners write different Inputs by construction.
- *Proposed.* Name the members, class each (Input or informative), and scope the MUST to the kinds that use it:
  "With `lore`: `window` and `lore_budget`. With `assembly`: `state_level`, `allow_overrides`,
  `transform_timeout_ms` and `context_limit` (`null` for no limit), defaults written where MORS defines one. Other
  members are informative." And FORMAT defines the default of `engine.transform_timeout_ms` (or the member is absent
  from the trace when the case gives none).
- *rp-core now.* Its Trace 0.2 producer writes `window`, `reserve`, `budget`, `time_zone`, `speaker_names`,
  `chat_author_note`, `chat_books` (`explain/replay.ts:695`); two 0.2 producers compared under §6.1 would differ on
  every turn.

**T3-11. `reply.message_id` and other ids that a case does not give.** *Silence.* [S-9, core 2.3c, ex §2, LS-4]
- *What.* §6.1 makes turn `reply` an Input; §2.3 defines it as "the message this generation produced: its
  `message_id`". FORMAT has no id for the reply being generated and Annex A maps none; the example invents `"m4"`.
  The same holds for chats without ids (an imported chat gets producer-made ids), so `target`, `reply`, `{history}`
  origins and `removed` ids are Inputs that two engines invent differently.
- *Evidence.* LS-4: rp-core's placeholder `"new-reply"` against `"m4"`.
- *Proposed.* An optional `reply.id` in FORMAT, or a fixed rule: "a runner writes `"reply"`", or the example's own
  rule ("m4 is the next free id", in its `extensions` placeholders); and for id-less chats,
  either a normative id derivation or a comparison by path position when ids were invented (say which members then
  compare by position).
- *rp-core now.* Native sessions have random ids (`session/ids.ts:9`); an imported SillyTavern chat gets
  `sha256(source, line, swipe)[0:8]` (`formats/st-chat.ts:167`).

**T3-12. `run.mode`, `run.seed` and `run.cost` for a case; "the counter".** *Silence and contradiction.* [ex 4.3,
ex 4.4, A-16, A-17, A-19]
- *What.* §3.3 has no mode for "one generation from given inputs" (`recorded` means it really happened, `replayed`
  derives seeds from `run.seed`, `preview` has no commit stage); `run.seed` is an Input with no case source; Annex A
  maps `budget → run.cost`, which leaves `run.cost` (schema-required) without a source for a case without `budget`.
  §6.1's table lists `run.cost` as an Input unconditionally, while "The counter" makes it one only "on a turn where
  either trace removed messages …, has a `trimmed` block, or has a lore `budget_cut` …". That list misses a list that
  overflows with nothing trimmed (`trim_order: []`, or `keep_min_messages` stops it): `budget.overflow`, compared as a
  decision, depends on the counter there. Also `assembly.budget.overflowed` is Measured while the same fact as a
  diagnostic is a Decision, and `assembly.budget.limit` (Measured) repeats `run.settings.context_limit` (Input).
- *Evidence.* In both Lantern runs `mode`, `seed` and `cost` agree only because both sides chose the same
  placeholders (`replayed`, `"42"`, `codepoints/4`).
- *Proposed.* "A case runner writes `run.mode: "replayed"`, `run.seed` equal to the case seed, and `run.cost`
  `{"method": "tokenizer", "tokenizer": "codepoints/4"}` (§3.8) when the case has no budget"; drop `run.cost` from the
  table's unconditional list; add "or reports `budget.overflow`" to the counter list; make `assembly.budget.limit`
  informative or drop it.

**T3-13. Timeouts: inputs in §1.1, decisions in §6.1.** *Contradiction.* [core 1.1a, C-1]
- *What.* §1.1: "Inputs include … recorded timeouts and transport failures", and "a replaying engine takes it from
  the trace". §6.1 lists as Inputs only "Agents' recorded answers and timeouts"; a transform `skipped` with `reason:
  "timeout"` and a capture `capture_error.reason: "timeout"` are inside Decisions, with everything that follows
  (`captures: null`, `stripped: []`, `state_after`, `stored`). No member marks a timeout as an input, and no rule tells
  a replaying engine to apply one. Preset §10.4 itself says "A timeout makes output machine-dependent"; the optional
  output-size skip and a runner failure (`transform.error`) are engine-specific in the same way.
- *Proposed.* Either list them as inputs ("recorded `timeout` skips and capture timeouts are inputs; a replaying
  engine applies them"), or report a difference that follows from them as "machine-dependent", not as a disagreement.
  And §1.1's "two conforming engines MUST produce the same decisions (§6)" needs "under the same policy and claims".
- *rp-core now.* Distinguishes a runner failure (`data.check: "runner"`) from a pattern error in `transform.error`.

**T3-14. Gaps in the §6.2 procedure.** *Contradiction and silence.* [N2, N3, N6, P16]
- *What.* (a) Step 1 compares "only the record kinds that both producers claim"; step 2 says "Traces with different
  numbers of turns or events differ in their inputs", so a trace that does not claim `events` makes every comparison
  "inputs differ". (b) Step 3 speaks of "an input of an aligned turn"; a difference in `run.preset`, `run.settings`,
  `run.cost`, `run.start_state`, `run.books` or an event input has no stated outcome. (c) An Input that is "not
  comparable" (§6.3: two redaction objects under different keys, or a redaction object and a text) has no outcome.
  (d) Turn `status` is a Decision, so when one engine rebuilds a continue and another lists it `unavailable` (which
  §3.2 allows), the report says "the engines disagree".
- *Evidence.* (c): comparing rp-core's full-text Lantern with the redacted example without the key leaves three turn
  Inputs not comparable (`/turns/0/gen/speaker`, `/turns/0/selections/language`, `/turns/0/commit/R`), and the two
  redaction objects in `run.start_state`, a run Input, which also illustrates (b).
- *Proposed.* (a) "events are counted only when both claim `events`"; (b) "a run input that differs marks every turn";
  (c) "an input that is not comparable counts as differing, and the report says why"; (d) "an `unavailable` turn on one
  side is reported as coverage".

**T3-15. Members in no class, lore members in two, and control members.** *Contradiction.* [N5, review]
- *What.* §6.1: "Every member of a trace is in one of four classes". Truly in none: `turn.passes` (which Annex A maps
  from Lore cases), `turn.cost_scale` and `run.agents`. The lore part is classed: the Decisions row includes "The lore
  part, by §6.4", and §2.3 says "`budget`, `entries` and `deliveries` are the lore part". But that makes `deliveries`
  and every `Decision` member (`woken_by`, `matched_keys`, `roll`, `group`, `timers`, `placement`, `regex_errors`)
  Decisions with "Compared: yes", while §6.4 compares only `result`, `stopped_at`, `reason`, `via`, `pass` and the
  delivered refs, and says "Delivery records … are not compared". `producer` is Informative, yet `producer.records`
  drives step 1 and `producer.policy` decides whether §6.4 compares lore at all.
- *Proposed.* Class `passes`, `cost_scale` and `run.agents`; in the Decisions row, "the lore part: the members §6.4
  compares; its other members are informative"; and say that `producer.records`, `policy` and `implements` are
  control members: not compared, but they decide what is.

**T3-16. `target` is an Input that can be a decision.** *Contradiction.* [A-26]
- *What.* §6.1 classes turn `target` as an Input. When the host names none, Preset §8.2 makes the engine pick "the
  last message if it is an assistant message", so Annex A's `gen.target → turn.target` is not a copy, and an engine
  that resolves it wrongly is reported as "inputs differ".
- *Proposed.* Record the host's request as the Input (`requested_target`, or the case's value) and the resolved
  `target` as a decision; or require hosts to name it.

**T3-17. Assembly inputs that nothing fingerprints.** *Silence.* [A-25]
- *What.* Annex A maps "`card`, `persona`, `lore`, `history` and `global` → the digests in `run.inputs`" (§2.2 calls
  the chat input `chat`, not `history`). FORMAT's `author_note`, `memory`, `channels` and `group` change decisions
  (`source_empty`, messages, `group.*` reads), and nothing holds or fingerprints them; `engine.transform_timeout_ms`
  is mapped only if §3.4's list is followed (T3-10). Two traces that differ only in the author's note are reported as
  a disagreement.
- *Proposed.* Add them to `run.inputs` (or to the turn), and say `chat` in Annex A.

**T3-18. List rules of §6.3.** *Silence.* [A-14, N7, N8, N9]
- *What.* (a) "`blocks`: by `id`", while §2.5 lists "every block of the preset once, … invalid ones … included" and
  the later of two blocks sharing an id is invalid (Preset §7.8), so two items can share an id. (b) `options`,
  `snapshot`, `staged`, `state_after` and `commit` compare "as wholes": one redacted or summarised leaf that is not
  comparable makes the whole not comparable under a literal reading. (c) "A redaction object and a text are not
  comparable, unless the comparator holds the key": when the text's UTF-16 length differs from `length`, they
  certainly differ. (d) §5: "A diff view finds the first divergence of two traces in canonical order"; §6.2 step 4:
  "the first divergence in document order". RFC 8785 order is not document order.
- *Proposed.* (a) "by position (`block_order` already fixes it)"; (b) "leaf by leaf, reporting the leaves that are not
  comparable"; (c) "they differ when the lengths differ"; (d) one of the two orders in both places.
- *rp-core now.* The comparator in `tools/trace03/checks.ts` compares wholes leaf by leaf and reports
  `not_comparable` per leaf, which is how the 68 redacted members were told apart (section E).

### A.3 The strict-extension claim

The front matter says "0.3 is a strict extension of 0.2. Every 0.2 member keeps its place and meaning". At the schema
level that holds: the `$defs` only gain members, `Turn.required` loses `entries` and `deliveries` to the `lore` kind,
and `harbor-town.json` validates as 0.3 (so does every 0.2 document whose only change is `version`). It does not hold
for the rules, the checks and the comparison.

**T3-19. `ref_unresolved` against `run.filter`.** *Contradiction.* [core A1]
- *What.* §3.5 keeps 0.2's "with `run.filter`, accounting covers only the listed refs; `run.books` and `deliveries`
  stay whole". §7 `ref_unresolved` now fails "on a turn that records lore, an entry with no decision on that turn (in
  `deliveries`, …)". A filtered document's deliveries name filtered-out entries, so every filtered 0.2 document is
  `trace.invalid` as 0.3. Trace 0.2 §3 already had "**Semantic validation** … every `ref` resolves"; 0.3 makes an
  ambiguous 0.2 rule explicit rather than adding a new one, but the filtered documents it now fails were valid under
  the reading 0.2 producers took.
- *Proposed.* "… refs that `run.filter` leaves out are exempt", or "a filter also narrows `deliveries`".
- *rp-core now.* `explain --entry` keeps deliveries whole and writes `run.filter` (`explain/output.ts:36-50`).

**T3-20. Continue as its own turn.** *Contradiction.* [core A2]
- *What.* 0.2 left the continue open; §3.2 now says "Continue is its own turn", and "Leaving a turn out silently is not
  allowed". A valid 0.2 document that folds a continued answer into one turn lacks the continue's turn as 0.3.
- *Proposed.* Annex B: "a 0.2 document that folds a continue into its reply's turn is valid 0.3 only with
  `run.mode: "replayed"` and that turn `unavailable`", or accept the fold for documents converted from 0.2.
- *rp-core now.* Its 0.2 producer lists a continued answer as one `unavailable` turn with `replay.continue_skipped`
  (`explain/replay.ts:608-612`).

**T3-21. `fired_empty` changes meaning.** *Contradiction.* [core A3, other (a)1]
- *What.* §1.2 and §2.4 widen `fired_empty` to an entry "a prompt transform of the preset emptied"; Annex B lists it.
  But 0.2's `dropped` ("placed, but its text did not survive request assembly") already fits that case, and §6.4
  says "The lore part keeps the 0.2 rule, because 0.3 does not change its meaning" (the CHANGELOG: "The lore part keeps
  its meaning and its comparison").
- *Proposed.* Front matter: "Every 0.2 member keeps its place; Annex B lists the meanings that widen (`fired_empty`,
  `includes_text`)"; §6.4: "… except §2.4's `fired_empty`".

**T3-22. New constraints on 0.2 members.** *Contradiction.* [core A4]
- *What.* §2.8: `message` "never quotes text when `run.includes_text` is false" binds 0.2 documents retroactively, and
  so does §3.2 "A replay … holds only the generations on the replayed path". Annex B lists neither, and §7 checks
  neither. (§2.3 "When the 0.2 `message_id` is present too, it equals `reply.message_id`" is vacuous for 0.2, which
  has no `reply`; the rule on `generation: "preview"` is a SHOULD.)
- *Proposed.* List the two in Annex B (unchecked), or apply them only to documents with `version: "0.3"` written by
  0.3 producers.
- *rp-core now.* Its 0.2 messages quote text: `replay.character_name_differs` names the chat's character and the
  card's (`explain/replay.ts:915-916`), and an import finding quotes a book setting's value.

**T3-23. "The lore comparison is unchanged" fails in effect.** *Contradiction.* [core A5]
- *What.* 0.2 compared lore decisions and deliveries. 0.3 §6.1 makes `run.settings`, `run.books` (with producer
  specific `revision` and `settings`), `message_count`, `chat_length` and `index` Inputs, and step 3 stops comparing
  decisions when an Input differs; `turn.diagnostics` and `run.diagnostics` become compared decisions. Two 0.2
  producers compared under 0.3 report "inputs differ" on every turn and never reach §6.4.
- *Proposed.* Under §6.4, compare the lore part of two traces that claim only `lore` with the 0.2 inputs only (books
  by binding and digest, the chat), and settle T3-9 and T3-10.

**T3-24. Annex B is incomplete.** *Editorial.* [core A6, other (g)]
- *What.* Annex B misses `run.info`, the constraints of T3-22, that diagnostics and turn `status` are now compared,
  and `ref_unresolved`'s wider scope. The CHANGELOG's "`tools/validate.py` checks the 0.2 examples that way" is one
  document (`harbor-town.json`), which writes `run.source.engine` `"sillytavern"` under a `native:sillybunny@…` policy
  without `replay.policy_differs_from_source` (inherited from 0.2).
- *Proposed.* Add them. A wider check would feed more 0.2 producers' output through the 0.3 schema.

### A.4 The rest

Ordered by section. The weightiest here: T3-35 (*Wrong*: whitespace "delivered"), T3-43 (*Wrong*: schema-valid
removals that cannot be told apart), T3-50 and T3-51 (the growth terms behind section D), T3-72 (a model output with no
member), and T3-57/T3-58 (two producers' redactions agree only by shared choices).

#### §1 to §2.3, §3.2 to §3.4

**T3-25. Two owners of the not-run reason order.** *Contradiction (editorial).* [A-27, other (b)]
- *What.* §1.3: "The order of the first row is a reporting rule of this spec". PR #10's Preset §5.1 now states the same
  order normatively ("When several apply, it records the first of `invalid`, `generation_type`, `toggle_off`,
  `when_false` … and its `when` is not decided"). Only Trace §2.5 says, for reads, that a block stopped by its
  generation type or toggle has no `when` read; nothing says its `when`'s run-time diagnostics are not raised.
- *Proposed.* Keep the order in Preset §5.1 and let Trace cite it; in §5.1: "the conditions after the first that
  applies are not decided (no reads, no diagnostics)".
- *rp-core now.* Already that order; later conditions are not evaluated (`mors/preset/assemble.ts:862-886`).

**T3-26. Commit statuses.** *Contradiction and silence.* [core 1.4a, C-4, core 1.4b, core 1.4c, E-1, E-5, S-10]
- *What.* (a) §2.6 `commit`: "for a continue, the commit the target holds afterwards; `null` when nothing is
  committed", while the schema forces `commit: null` on `kept_stopped` and `discarded`, where the target still holds
  its old commit. (b) A failed generation with partial text: is `R` the partial text or `null` ("`null` when nothing
  came back")? (c) No precedence among discard reasons in §1.4; only §7 `commit_status` implies `quiet`/`impersonate`
  win. (d) `display` of a kept stopped continue is not said (§2.6 gives `stored`). (e) Annex A's "`reply.status` →
  `turn.commit.status`" is not a mapping: FORMAT's `completed`/`stopped` (kept) give `committed`/`kept_stopped`, the
  status also depends on `gen.type`, and no case input gives `discarded` `stopped` or `failed` with `R: null`.
- *Proposed.* (a) "for a committed continue"; (b) "`R` is the text received, `null` when none"; (c) "`quiet` and
  `impersonate` come before `failed` and `stopped`"; (d) "the continuation's display text"; (e) state the mapping and
  add the missing inputs, or say cases cover kept stops only.
- *rp-core now.* (c) the same precedence (`mors/preset/state.ts:1178`); its runner also accepts `reply.status:
  "failed"`, an extension not used in anything compared with MORS fixtures (`mors/preset/case.ts:107`, `:362`).

**T3-27. Actions and events.** *Silence.* [core 1.1b, core 1.5, core 2.7a–d, S-8, S-12, S-13]
- *What.* §1.1's user actions ("stop, swipe choice, reprocess, manual commits, edits") and §2.7's events leave out
  hide and unhide (Preset §6.2 does not lay out hidden messages), rewinds, a user message's `stored` transforms "when
  sent" (Preset §10.1; neither a turn nor an event), and an edit that re-runs no transform (an `edit` is "an edit that
  re-runs `stored` transforms with `on_edit`", §1.5). `reprocess.before`/`after` are non-null `Commit`s in the schema,
  but a message can have no commit (a kept stopped reply, an imported message, S0). For `manual`: "for each variable
  the operations write" does not say the key form (`mood` or `chat.mood`, whole variable or key path), an absent
  variable, or whether a refused manual commit is an event. A `reprocess` without an earlier `edit` carries no text.
  `edit.before` is classed as a decision (§6.1, events' results), though it comes from an input (the stored text).
- *Proposed.* Add `hide`; record every edit; allow `null` in `reprocess.before`/`after`; fix the `manual` key form
  (the variable name, whole value, absent as absent) and record a refused manual commit with `before` equal to `after`
  and its diagnostic; an optional redactable `text` on `reprocess`.
- *rp-core now.* The library has `reprocess` and `manualCommit` (`mors/preset/state.ts:1266`, `:1288`) with no
  caller; the case format has no event inputs.

**T3-72. The reasoning part of the reply has no member.** *Silence.* [S-8, review]
- *What.* FORMAT has `reply.reasoning`. Preset §10.1: `inputs: ["reasoning"]` "applies to the reasoning part of an
  assistant message", and the reply being committed has distance 0, so a `stored` or `display` transform can run on
  it; `TransformRecord` has `input: "reasoning"` with `on: {reply: true}`. But no commit-stage member holds the
  reasoning text (a model output, so an input) or its stored and display results. §3.7's `replayable` promises
  "every model output … in full", with no member to hold this one; Annex A maps only `reply.text → R`; §3.7's list of
  texts omits it.
- *Proposed.* Optional `R_reasoning`, `stored_reasoning` and `display_reasoning` (or a `reasoning` object) in the
  commit stage; `reply.reasoning → R_reasoning` in Annex A; the three in §3.7's list of texts.
- *rp-core now.* The case runner accepts `reply.reasoning` (`mors/preset/case.ts:107`) and does not use it; no
  vendored case has a reasoning text.

**T3-28. Claims (§2.1).** *Silence and editorial.* [core 2.1a–d, core 2c]
- *What.* `producer.policy` is required and described as "the lore part", so a trace with no lore names one (the
  example writes `"portable"`). `implements` cites "the MORS Lore profile (Lore §4.3)": the citation is defensible
  (§4.3: "A claim names the profile and the policy"), but the schema's enum has no `core` (Lore §4.1 defines Core,
  Keyword and Extended), and §4.3's claims are made per Interchange, Evaluation and Delivery, which
  `implements.lore.profile` does not say. The `commit` row says
  "not on `preview` turns", but no check enforces it. "All six of its inputs" is the six the `assembly` row names (§6.1
  has more turn Inputs). The TS `` `agents${string}` `` admits `agentsx`; the schema pattern does not.
- *Proposed.* `policy` optional without `lore`; the profile enum with `core`, and which of Lore §4.3's claims
  `implements.lore` makes; a `records` rule
  for a commit stage on a preview turn; "the six inputs the `assembly` row names".

**T3-29. Run inputs (§2.2).** *Silence.* [core 2.2a, core 2.2b]
- *What.* `inputs` are digests "over the input's RFC 8785 form", but a card is often a PNG and a chat is JSON Lines or
  a journal; `chat` is "the chat path with its commits, as the host keeps it", which is host-specific by definition,
  and one document-level digest cannot describe the prefix each turn sees. `run.preset` is singular, while a recorded
  session can change presets mid-chat (books already are per turn, §3.5).
- *Proposed.* Say how a non-JSON input is digested (its bytes), make `inputs.chat` informative or define a canonical
  chat form; allow `turn.preset`.

**T3-30. Turn identity (§2.3).** *Silence.* [core 2.3b, core 2.3d–g, ex 4.5]
- *What.* `target`, `reply.swipe` and `{history, swipe?}` assume one id per message with swipe indexes; a host that
  gives every swipe its own id is not told whether it writes `swipe`, or which id `target` is for a swipe. `reply.number`
  is "the reply number that MORS Agents counts", an unpublished definition compared as an Input. `index` ("the
  position … of the message being generated") is undefined for `impersonate` and `quiet`. "`gen.type` is
  `generation`" reads a value that is not a Preset generation type when `generation` is `preview`. `chat_length` is
  defined nowhere (inherited from 0.2) and is now an Input.
- *Proposed.* One sentence per point; for per-swipe ids: "a host whose swipes are messages writes no `swipe`;
  `target` is the replaced message".
- *rp-core now.* Every swipe is its own message; a turn row names the replaced answer as `target`
  (`session/entries.ts:388-404`).

**T3-31. Seeds (§3.3).** *Wrong (spelling) and silence.* [core 3.3a–c]
- *What.* "`turn.seed` is the generation's 64-bit seed"; the schema pattern `^[0-9]+$` allows leading zeros and no
  bound, while Lore §6.7 and Preset §7.7 allow `0x` strings and Annex A maps the case `seed` verbatim, so `"042"` and
  `"42"` are different Inputs. "MORS Lore's rolls … and the preset's draws … both use it" binds only the portable policy
  and MORS presets. Recorded mode with an assembly does not say whether the snapshot comes from the recorded commits
  or from today's captures, or whose `selections` apply; `data.cause` lacks `selections`, `state` and `clock`.
- *Proposed.* "decimal, no leading zeros, at most 2^64 − 1 (a `0x` case seed is converted)"; the scope of the seed rule;
  the recorded-mode sentences.
- *rp-core now.* The native engine's seed is a u32 (`explain/build.ts:200`); the mapper converts a `0x` case seed.

**T3-32. Two state levels and the `state_drift` severity.** *Contradiction.* [core 3.4b, core 7d, core 3.4c]
- *What.* `run.settings.state_level` is what the run used; `producer.implements.preset.state` is what the engine
  implements. §3.6 keys "History-correct state" off the claim, so a case run at S1 on an S2 engine is checked as S2.
  §7: "Every finding is an error, except `state_drift` under a claim below S2, which is `info`", but the check is
  defined only "Under an S2 claim". Four places name a limit (`run.settings.context_limit`, "the context window",
  `model.context`, `assembly.budget.limit`) with two meanings.
- *Proposed.* Key the check and its severity off `run.settings.state_level`; one sentence naming the four limits.

**T3-33. A refused preset has no trace shape.** *Silence.* [suite]
- *What.* §2.1 requires `run.preset` and an `assembly` once `assembly` is claimed; §3.2's `unavailable` needs "a
  diagnostic saying why", and Preset's `preset.invalid` would be that diagnostic. What is missing is the trace shape:
  which kinds such a run claims and whether its turn is `unavailable`. And `run.preset.digest` is "over the file's
  RFC 8785 form", which a file that is not JSON lacks.
- *Evidence.* The 8 `gate-schema-*` cases round-trip on their diagnostics in two readings, both schema-valid: no kind
  claimed with the load diagnostics in `run.diagnostics`, or `assembly` claimed with an `unavailable` turn.
- *Proposed.* "A run whose preset is refused claims no `assembly`; its load diagnostics are `run.diagnostics`."

**T3-34. Order of turns (§3.2).** *Silence (minor).* [core 3.2a, core 3.2b]
- *What.* "A replay … holds only the generations on the replayed path" against §3.3 "A replayed document MAY end with
  a preview turn"; for a recording with discarded swipes the order of `turns` is not stated, and alignment (§6.2) is by
  position.
- *Proposed.* "… apart from a final preview turn"; "turns are in `seq` order".

#### §2.4 Lore part

**T3-35. "Whitespace is text: an entry left with only whitespace is delivered."** *Wrong.* [other (a)2, N15]
- *What.* Three Preset sentences give such an entry no message: a block whose source is empty after trimming is
  `source_empty` (Preset §6.1); for append slots "a slot whose text is empty after trimming changes nothing", and the
  Author's Note leaves out "parts that are empty after trimming" (§6.3). Such an entry has no delivery, so by §1.2 it is
  `dropped`, and `delivery_mismatch` would fail a `delivered` decision without a delivery. Only `at_depth` entries
  ("whitespace is text", Preset §6.2) are always delivered.
- *Proposed.* "An entry left with only whitespace is not `fired_empty`; it is delivered if its text reaches a message,
  else `dropped`."
- *rp-core now.* A lore entry `" "` gives its block `source_empty` and no message (test `assemble.test.ts:243`).

**T3-36. `Delivery.units` and transforms; at-depth buckets.** *Silence.* [N14, core 2.4c]
- *What.* §2.4 keeps the lore run's `cost` ("stay those of the lore run"), and `Delivery.units` is "the cost of the
  bucket's joined text", while Preset §6.3 transforms lore text before it is joined: before or after the transforms?
  They differ when a transform changes lore text, and §6.1 compares them as Measured. An `at_depth` entry is its own
  message, but a delivery bucket at one depth and role can list several entries and has one `message`.
- *Proposed.* "after the prompt transforms"; "an `at_depth` bucket holds one entry".

#### §2.5 Assembly

**T3-37. "This spec adds members only where Preset §15 asks for more".** *Editorial.* [A-1]
- *What.* §2.5 names `pos`, `phase`, `placement`, block message indexes and `origin`; it also adds whole members no
  case has: `reads` (with the pick variant, `count` and `visibility`), `transforms`, `unmatched`, `when_false`,
  `budget` and `units`.
- *Proposed.* List them.

**T3-38. The `limit.rollback` citation.** *Wrong.* [A-3]
- *What.* §2.5: a limit block's "reads and draws stay listed, as the MORS Logic table's `limit.rollback` row shows".
  The row has `draws: 1`, `writes: []`, `picks: []` and no `reads`.
- *Proposed.* Cite it for draws only, or add `reads` to the row.

**T3-39. Merging reads with `count`.** *Silence.* [A-4, A-7, A-28, N12, ex §4]
- *What.* "Identical reads (same item, unit, target, path, value and `pos`) are listed once … A loop that reads one
  position many times gives one record" holds only when the value does not change (`chat.n` after `#set chat.n =
  chat.n + 1` gives one record per value). The text never says to leave `count` out when it is 1 (the schema has
  `minimum: 2`); "target" is undefined for block and capture reads; the identity omits `effect` (a transform with both
  `stored` and `display` would merge across effects); it compares "value" while values may be summarised (two
  different long strings of equal length would merge); a held-pick read has no root for "the first character of the
  root name" and no `path` for the identity.
- *Proposed.* "same item, unit, effect, `on`, path or pick key, value before summarising, and `pos`; `count` is absent
  for 1"; "a held-pick read's `pos` is the start of the call".
- *rp-core now.* The mapper merges reads equal in every member (`effect` and `on` included, the value as recorded);
  a held pick's `pos` is the start of `pick(` (`mors/preset/logic/eval.ts:354-357`).

**T3-40. Read order inside one chain, and how a computed key is written.** *Silence.* [A-5, A-6]
- *What.* The order "does not claim when the engine evaluated each read, except within one unit", so the order inside a
  unit is normative, but for `opt.muses[opt.i]` the inner read is evaluated first while the outer root is further
  left. "computed members in brackets with their evaluated key" does not say how a string key is written (`["k"]`,
  `['k']`, `[k]`), or an integer-like string used on a list.
- *Proposed.* "in order of completion (an inner read first)"; "a string key as its JSON string, a number as Preset
  §7.6 writes it".
- *rp-core now.* Inner read first; string keys as `JSON.stringify` (`mors/preset/logic/eval.ts:623`). No MORS Logic
  row has a computed index read.

**T3-41. `{block, lore}` boundaries and lore entry ids.** *Silence.* [A-8, A-9, other (f)]
- *What.* `lore` "lists the entries whose text it carries": are entries whose text is `""` after substitution and
  transforms listed; a wrapper whose `content` never outputs `source`; an override without `{{original}}`; entries
  that fell back from an unplaced anchor? FORMAT does not require `id` on a Preset-case lore entry, while `Ref.entry` is
  a required non-empty string, and with `binding` absent every entry shares `"input"`, so ids in two slots collide.
- *Proposed.* "the entries whose non-empty text reaches the message, in text order"; FORMAT requires a unique `id` on
  Preset-case lore entries (or a fallback `slot:index`).
- *rp-core now.* Through the observer: the entries whose text is not empty, in text order; none under an override
  without `{{original}}`, none when the block's `content` never reads `source`, and none when the message is `""` (a
  `keep_empty` block over a source of whitespace, which listed its entry before review). Left as a documented limit:
  a `content` that reads `source` without outputting it still lists them (`mors/preset/assemble.ts:1228-1275`). It
  accepts id-less entries.

**T3-42. Example indexes.** *Silence.* [A-10]
- *What.* "the dialogue's 0-based index in the card's examples" is unclear for a card that keeps examples as one text
  (split by Preset Annex B) and for dialogues or messages the split drops as empty.
- *Proposed.* "after the split, counting dropped dialogues" (or not counting: one of the two).

**T3-43. Two examples blocks give identical removals.** *Wrong.* [A-11, P6-38 item 1, suite probe]
- *What.* Origins name the examples block (`{examples, dialogue, message}`); `removed` has only `{"kind": "examples",
  "index"}`, and Preset §8.3 trims example dialogues over every examples block.
- *Evidence.* A probe with two examples blocks gives six removals, three identical pairs (`index` 2, 1, 0 twice); the
  trace is schema-valid, and `removal_mismatch` and §6.3's item rule cannot tell the pairs apart.
- *Proposed.* `{"kind": "examples", "examples": <block id>, "index"}`, mirroring the origin (and in FORMAT).
- *rp-core now.* Carries the block on each examples removal (`mors/preset/assemble.ts:1196`).

**T3-44. History ids: no fallback.** *Silence.* [A-18, P6-38 item 2]
- *What.* `Removal.id`, the `history` origin and `Target.message` all require a non-empty id; a host without ids has no
  form. The PR body lists this for `removed` only.
- *Proposed.* Require ids (and the rule of T3-11 for chats without them), or a fallback `{position}` in all three.
- *rp-core now.* A history message without an id gives `{kind: "history"}` (`mors/preset/assemble.ts:1193`), which the
  schema refuses; no vendored case has one.

**T3-45. S0: capture ops, the commit, the pick's draw.** *Silence.* [A-12, S-1, S-2]
- *What.* The writes are settled: §2.5 lists "every `#set` that took effect", and Preset §9.6 says that at S0
  "writes, picks and captures are ignored", so no S0 `chat` write is listed, and §2.5 says an S0 engine's "`picks` is
  `[]`"; Preset §9.7 adds "At S0 the capture part is empty". Open: whether an S0 capture with matches lists its `ops`
  (§2.6), whether an S0 reply has a commit, and whether `draws` keep a pick's draw. `pick_mismatch` is guarded "At
  S1 or S2"; `commit_mismatch` and `staged_mismatch` are not.
- *Proposed.* "At S0, a capture's `ops` is `[]` and the commit is empty", and the same guard on the two checks.
- *rp-core now.* Lists S0 chat writes with `staged: false` and S0 picks (`mors/preset/logic/eval.ts:349-351`), gives
  `ops: []`; Preset 0.1 at `08fc454` does not decide the lists, so the engine is unchanged and the mapper writes `[]`.

**T3-46. Block `units`.** *Editorial.* [A-15]
- *What.* Only the schema says a block's `units` is "the total of its messages' units".
- *Proposed.* Say it in §2.5, and that a block that ran without messages has `units: 0`.

**T3-47. `unmatched`.** *Silence.* [W-4, A-23, N13, S-14]
- *What.* `unmatched` lists "every transform that passed the filters for at least one target"; the filters are "(input,
  effect, depth, `enabled`, `on_edit`)", without validity. Preset §7.8 says the engine "MUST skip every invalid …
  transform", so an invalid one plausibly never reaches the filters; saying so is a clarification. A transform whose
  `when` was false on one target and that matched nowhere else has a `when_false` item, so its never-matching pattern
  ("the authors' analogue of a capture's `no_match`") is invisible. `unmatched` is per stage while `when_false` is per
  effect: in the commit stage a transform that matched in `stored` and did nothing in `display` appears in neither list
  for `display`. And it lumps "never matched" with a `find` made only of empty tags (Preset §10.3).
- *Proposed.* Add "valid" to the filters (a clarification); "has no `matched` record in the stage and effect"; items
  `{transform, effect}` in the commit stage.
- *rp-core now.* Excludes invalid transforms from the candidates; the mapper follows the text otherwise.

**T3-48. Transform target order and identity.** *Silence.* [A-24, A-22, S-5, N11]
- *What.* "lore entries come first, in the order of their slots (the `LoreAnchor` list, then the append slots, then
  `at_depth`) and within a slot as MORS Lore §5 sorts them": the `LoreAnchor` list ends with `named`, several outlets
  have no order, a case gives entries already activated with no binding rank, and fallen-back entries could sort under
  either slot. Whether the continue's partial text is a target (Preset §8.2: "as the history would render it") is not
  said. Two records on one target can differ only in `input` (a reply with a reasoning part), an unordered tie. And
  `transform_mismatch` checks this order "with the preset", while it depends on the lore input and the chat.
- *Proposed.* "within a slot in input order; outlets by code point after the append slots"; "the partial text is not a
  target"; "`assistant` before `reasoning`"; the order check also needs the inputs.
- *rp-core now.* Outlets after the append slots, by code point; the partial text is not transformed (rp-core's
  reading R6-9). The engine processes history targets before lore (`mors/preset/assemble.ts:664-682`) and the mapper
  reorders them lore first (`tools/trace03/map.ts:366-378`), which is harmless since §2.5 calls the order a recording
  order.

**T3-49. rp-core's reading R6-1 becomes observable.** *Silence (carried over).* [S-15, P6-26]
- *What.* With transform reads compared item by item, the two readings of Preset §10.2 "Every other transform evaluates
  its `replace` tags …" for a transform skipped by a find-tag limit or an uncompilable find now give different
  `replace` reads. Until 0.3 this changed only diagnostics.
- *Proposed.* P6-26's sentence.

**T3-50. `removed` grows with the chat on every turn.** *Silence.* [N18, size]
- *What.* §2.5: "every budget removal, in removal order", one item each. Once the history exceeds the window, every
  turn lists every trimmed message: per turn it grows with chat length, over a document quadratically, and redaction
  does not shrink it (ids stay).
- *Evidence.* 62 bytes per turn of chat, about 29 KB per turn at turn 500 (section D).
- *Proposed.* Preset §8.3 trims history oldest first, so the removals are one contiguous run: `{"kind": "history",
  "from": <id>, "to": <id>, "count": n, "units": u}`.

**T3-51. Transform records on messages the budget removes.** *Silence.* [N19, size]
- *What.* Preset §8.1 applies prompt transforms in step 5 and trims in step 7, so every path message is a target.
  §2.5 does not say whether records, reads and `when_false` targets on messages later removed are listed.
- *Evidence.* With Lantern's one prompt transform, 35 bytes per turn of chat; with one clean-up transform with a `when`
  on every message, +263 KB per turn at turn 500 (section D).
- *Proposed.* "Only targets that are in `messages` are recorded" (bounded by the window), or say that all are.
- *rp-core now.* Every history message is a target before the budget (`mors/preset/assemble.ts:664-682`).

#### §2.6 to §2.11

**T3-52. Capture records.** *Silence.* [S-3, S-4, S-6]
- *What.* "A capture whose matching failed lists no matches": the other captures, whose matching succeeded, are not
  mentioned (list their matches with `ops: []`, or nothing?). A capture record has `ran: false` but no reason
  (invalid, or `when` false), which the "why didn't the mood update?" use needs. "merged and ascending: the union"
  does not say whether touching ranges join and empty ranges are dropped.
- *Proposed.* "The other captures list their matches, with `ops: []`"; an optional `reason` on `CaptureRecord` (or
  `info`, T3-55); "touching ranges join; empty ranges are dropped".
- *rp-core now.* After a matching failure no capture gets matches (`mors/preset/state.ts:983-993`); it keeps
  `reason` (`invalid`, `when_false`); it joins touching ranges and drops empty ones.

**T3-53. `state_after` of a discarded swipe.** *Silence.* [S-7]
- *What.* "When nothing is committed, it is the state the path holds without this generation." For a failed swipe the
  old swipe stays active, so the path holds the baseline plus the old target's commit; for a failed regenerate it
  depends on the host.
- *Proposed.* Say which.
- *rp-core now.* The target's baseline (`mors/preset/state.ts:1181`).

**T3-54. Where a diagnostic lives.** *Silence.* [core 2.8a, A-20, S-11, core 2.8b]
- *What.* "A finding is listed once, in the stage that raised it", and §6.3 compares diagnostics "per place". Not
  placed: `replay.simulated_seed` and `replay.policy_differs_from_source` (about the run, not input reading); the
  adapter finding `assembly.prefill_unsupported`; `state.replay` from deriving the snapshot (assembly, or run?), and
  from a continue's `state_after` (commit), which can show the same skipped manual commit twice; `lore.unbound_anchor`,
  raised by Lore once per run and by Preset §6.3 once per assembly, so a full turn lists it twice and Annex A's union
  counts it twice. And `data` is "the members that the module defining the code makes normative (Preset §14, MORS
  Lore §6.8, this spec)", but this spec names no normative `data` for its own codes.
- *Proposed.* One placement per code; the normative `data` of `trace.inputs_changed` and `import.*`.
- *rp-core now.* The case runner lists `state.replay` between the load's and the assembly's findings and
  `assembly.prefill_unsupported` after the assembly's (`mors/preset/case.ts:474-481`, `:562-568`); the mapper writes
  both in `assembly.diagnostics`.

**T3-55. `info` is missing where the text puts it.** *Contradiction.* [core 2.10a, core 2.11a, ex §6]
- *What.* §2.10: "`info` on a record holds values that describe the run"; §6.1: "Every new informative value goes
  under `info`". The schema has no `info` on `ReadRecord`, `WriteRecord`, `DrawRecord`, `PickRecord`, `Removal`,
  `CaptureRecord`, `Commit`, `Decision`, `Delivery`, `Op`, or the `select_swipe`, `delete` and `fork` events, all
  closed (`additionalProperties: false`). §2.11's "The schema accepts any value there" is objects, a list and a
  string, not any value.
- *Proposed.* `info` on every record (F.5).

#### §3.6 to §3.8, §4

**T3-56. Summarising state.** *Contradiction.* [core 3.6b, P12, size S4, size S5, core 3.6c]
- *What.* §3.6: "Summarising applies to the values of reads, to `turn` writes and to the variable values of states."
  But `snapshot`, `staged` and `state_after` compare "as wholes" (§6.3), `state_drift` and `staged_mismatch` need the
  values, and Preset §15 allows summarising only "read or written values". With `method: "length"` or without the key,
  a summarised state makes the drift check undecidable. Whether a summarised list becomes one object or keeps the
  places of its items, and what text a summarised list's digest covers, are not said. And `run.start_state` is both a
  derivation (§3.6) and Annex A's copy of the case `state`, optional in the schema, so an S2 trace without it cannot
  be checked.
- *Proposed.* Drop "the variable values of states" (or exempt states under an S2 claim); "a summarised value is one
  redaction object over its RFC 8785 form"; `start_state` required under an S2 claim.

**T3-57. The redaction construction.** *Silence.* [P1–P5, P13–P15, P19]
- *What.* §3.7 leaves open what two producers need to give the same objects: the key's bytes ("under a key that the
  user keeps"; the example's notes say ASCII); the digest string (the `hmac-sha256:` prefix appears only in the sample
  and the schema description, whose pattern `^[a-z0-9-]+:[0-9a-f]+$` takes any prefix and length); the length unit
  for non-ASCII text (the example is all ASCII); lone surrogates (RFC 8785 refuses them; "UTF-8 bytes" of one is
  undefined); normalisation; which maps are structure (`chat`, `picks`, `options`, `selections`, `Commit.picks`,
  `manual.before`/`after`) and which are values "redacted whole"; a value map whose only key is `$redacted`; the
  method when `run.redaction` is absent.
- *Evidence.* For `"Zoë 🐚"`: UTF-16 6, code points 5, UTF-8 9. For `"a\uD800b"` under the test key: replaced by U+FFFD
  first `a13fcbd0…`, WTF-8 `95a0542b…`, strict UTF-8 refuses. `"Zoë"` NFC `92d0d020…`, NFD `503a1485…`.
- *Proposed.* "The key is a byte string; the published test key is the ASCII bytes of
  `mors-trace-0.3-test-key-not-secret`." "`digest` is `hmac-sha256:` and 64 lower-case hex digits" (pattern
  `^hmac-sha256:[0-9a-f]{64}$`). "`length` counts UTF-16 code units after a lone surrogate is replaced by U+FFFD; the
  text is taken as written, not normalised." The structure-map list. A second redacted example with a book, a
  `capture.error`, a map variable and non-ASCII text (the present one has none of them).
- *rp-core now.* Lone surrogates become U+FFFD in every trace string (`explain/build.ts:446`); the mapper does the same
  before length and digest.

**T3-58. One value, plain in one member and digested in another.** *Contradiction.* [P6, PV-1, P8, P9]
- *What.* §3.7 redacts "read values of every root" but keeps the input members (`turn.generation`, `turn.model.id`,
  `turn.clock`) and enum members (`blocks[].phase`). The redacted example keeps `generation: "normal"` and 17 `phase`
  values `"normal"` while redacting the read of `gen.type`, so it publishes the digest of `"normal"` under the
  user's key: a known plaintext for every later report with the same `key_id`. "Ids stay: … the values of choice
  options" reads as provenance, which no producer can track once a choice value flows into a variable; and the
  `redaction` check needs the preset to know which option values are choices, but is not marked "with the preset".
- *Proposed.* "A read of `gen` (other than `gen.speaker`), `model` or `time` follows the rule of the input member it
  repeats." Member-based ids: "kept: choice values in `options`, in `selections` when the stored value is one of the
  option's values, and in reads whose path is `opt.<choice option>…`; a stored selection that is not a declared value
  is a text." Mark that part of `redaction` "with the preset".

**T3-59. Computed keys in read paths.** *Silence.* [PV-2, P-list §2]
- *What.* §2.5: "computed members in brackets with their evaluated key". A key computed from a map value or from chat
  text is written in clear inside `path`, while §3.7 redacts the map whole. "What still leaks" concedes pick keys, not
  paths.
- *Evidence.* In `tinker-logic`, `chat.inventory["Apple"]`, `["lamp"]` and `["rope"]` stay plain in the redacted
  form, while `chat.inventory` is redacted whole in `snapshot`, `state_after` and its own read.
- *Proposed.* With `includes_text: false`, a string key is written `[$]` and the read carries `keys: [Text, …]`; or
  list it under "What still leaks".
- *rp-core now.* Writes the key with `JSON.stringify` (`mors/preset/logic/eval.ts:623`).

**T3-60. The clock and the time zone.** *Silence.* [P7, PV-3]
- *What.* `turn.clock` (`instant`, `zone`) and the `run.settings` time zone (§3.4 SHOULD) say when and where the user
  played. They are not texts, not ids, and not in "What still leaks".
- *Proposed.* List them, or make `clock.zone` a text at the producer's choice.
- *rp-core now.* Its 0.2 producer writes the session's zone in `run.settings.time_zone` (`explain/replay.ts:695`).

**T3-61. Book strings.** *Silence.* [u-privacy §2 item 1, core 3.7a]
- *What.* `matched_keys` (book text, and proof that the chat contained it), `regex_errors` (patterns), `group.name`,
  `Anchor.outlet` and `label` (also in `data.slot` `named:<outlet>`), `Book.name`, and bindings a producer derives
  from book names stay plain under `includes_text: false` and `includes_titles: false`.
- *Proposed.* "`includes_titles: false` also drops `matched_keys`, `regex_errors`, `group.name` and `Book.name`", or a
  setting of their own; list outlet names under "What still leaks".
- *rp-core now.* With `--no-titles` (the `hideKeys` flag) its views hide keys, group and outlet names "because keys and
  names are as spoilery as titles" (`explain/words.ts:11-13`), and its JSON keeps them (`explain/output.ts:54-56`); a
  file book's binding is its canonicalised name.

**T3-62. Diagnostics under `includes_text: false`.** *Silence.* [PV-6, core 2.8c]
- *What.* §2.8: `message` "never quotes text when `run.includes_text` is false": not checkable, and §3.7 does not
  cover the non-normative `data` members, which can hold a raw selection, a macro text or a book name.
- *Proposed.* "With `includes_text: false`, a producer writes no `message`, or one generated from the code, the ids
  and the normative `data` only; non-normative `data` strings follow §3.7."
- *rp-core now.* Several messages quote text: `capture.error` embeds the failing op's message
  (`mors/preset/state.ts:1031`), which quotes the captured text (`:555`); `state.replay` embeds op values (`:744`);
  run-time `logic.type` quotes a choice value or dice text (`mors/preset/logic/functions.ts:273`, `:330`). Under
  `--redact` the mapper drops every message.

**T3-63. Input digests, `key_id` and the test key.** *Silence.* [N17, P18, PV-4]
- *What.* `run.preset.digest`, `run.inputs.*` and `Book.digest` are plain sha256, which §3.7 itself calls guessable
  for short values; "What still leaks" says only that they "identify the files". `key_id` is HMAC of a constant, so it
  is a stable pseudonym and an offline test for a guessed key; equal texts give equal digests across reports; and
  nothing tells a producer not to use the published test key on a real chat.
- *Evidence.* `inputs.global` is `sha256:44136fa3…`, the digest of `{}`, in all 89 cases; a persona that is a name and
  an empty description is a digest of the name alone.
- *Proposed.* List the guessability and the linkability; "a key is at least 32 random bytes; a fresh key per report
  unless digests must compare"; "a validator SHOULD warn on `key_id` `1a7d6d4517c9b9fa`"; optionally keyed input
  digests.

**T3-64. Narrator content.** *Silence and contradiction.* [N16, PV-8, P17, core 3.7d]
- *What.* "a message whose text is narrator content, reads and writes of narrator fields" carry `visibility`, but the
  same values are copied where no `visibility` fits: `snapshot`, `staged`, `state_after`, `run.start_state`, commit
  ops, capture matches, `manual` values; under `"omitted"` the spoiler stays plain there. "Narrator field" is defined
  neither here nor in Preset 0.1, and Preset §6.2's "narrator messages" are ordinary visible history. `Decision.text`
  is "never redacted" while narrator content is redacted "whatever `includes_text` says".
- *Proposed.* Define narrator content (marked by MORS Agents, not Preset §6.2's narrator messages); under `"omitted"`
  every value derived from it is redacted wherever it appears; a producer that marks nothing writes no `narrator`
  member; a narrator entry's `Decision.text` is absent.

**T3-65. §7 over redacted values; other checks.** *Silence.* [N10, core 7f, core 7g]
- *What.* `staged_mismatch`, `commit_mismatch`, `state_drift` and `stripped_mismatch` work on values. With HMAC,
  `set`/`push`/`remove` of redacted strings can be checked by digest; `append`, a key-path write into a map redacted
  whole, and `merge`/`patch` cannot without the key; with `method: "length"` almost nothing can. Not checked at all:
  `target` null by generation, `message_id` = `reply.message_id`, the seed range, a commit stage on a preview turn,
  `{examples}` origins of a removed dialogue. `pick_mismatch` asks for the "same block, `pos` and value", but a draw has
  `result`.
- *Proposed.* "A check that meets a value it cannot compute is reported as skipped, not passed and not failed"; the
  missing checks; "value and `result`".

#### §8, the annexes, the schema

**T3-66. §8's trigger for the text pool.** *Silence.* [size S1, size S8]
- *What.* "Deferred to 0.4, unless the first independent implementation finds full traces of long chats too large to
  compare." "Too large" is not defined: in memory a comparator handles them; as files they cannot be stored, attached
  or line-diffed (section D). A 0.3 document is one RFC 8785 object, so a producer holds or stream-canonicalises it
  whole.
- *Proposed.* Name the criterion; with D's numbers the trigger is met on the storage reading. A per-turn JSON Lines
  transport would also make turns line-diffable.

**T3-67. What Annex A leaves untested.** *Silence.* [A §3, suite]
- *What.* Annex A maps no case member to `assembly.reads` (Preset cases have none), so reads, a compared decision,
  have no fixture; nor have `when_false`, `units` or `count`. "(`messages` compares `role` and `content`)" describes
  the case, not the trace (§6.3 compares `origin` too).
- *Evidence.* In the 81 vendored cases: `when_false` never occurs (assembly or commit), `unmatched` in 2 assembly and
  3 commit cases, a merged read in 1.
- *Proposed.* A `reads` member in FORMAT (with `pos`), and cases for `when_false`, `count`, a held pick and a computed
  key; the parenthesis as "(a case lists `role` and `content`)".

**T3-68. The schema.** *Editorial.* [ex §1, suite]
- *What.* ajv 2020 with `strict: true` does not compile it: "required property "seed" is not defined at
  "…#/allOf/0/then" (strictRequired)"; next, `strictTypes` (`maxItems` without `type: "array"` in a `then` of `Turn`).
  Neither changes a verdict. `Turn.message_id` has no `minLength`, while `reply.message_id` has `minLength: 1`. Other
  schema points are under T3-26 (`kept_stopped`), T3-27 (`reprocess`), T3-31 (seed), T3-55 (`info`) and T3-57
  (digest pattern).
- *Proposed.* Declare the members in the `then` branches and add the types; `minLength: 1` on `Turn.message_id`.

#### PR #10 outside Trace

**T3-69. Preset §15 and Preset §7.7, §7.8, §9.7 as amended.** *Contradiction and editorial.* [A-2, C-5, other (c),
other (d), other (e)]
- *What.* §15's first paragraph still records "every variable read (with the unit, `when` or `content`, and
  position)", and the new paragraph "the variable reads of capture `when` expressions and of transform `when`
  expressions and tags", while Trace §2.5 records reads of every root (`char`, `card`, `history` are not variables)
  with the units `when`, `content`, `find`, `replace`; its origin list is still "(block, history message, lore entry)".
  §7.7 (a held value "is returned without a draw; such a call stages nothing") does not say whether a pick staged
  earlier in the same assembly counts, which Trace §2.5's "A pick that the pick map answers" then decides by reading.
  §7.8 says the draws are kept; that reads are kept too is only in Trace §2.5. "the `stored` transforms that its
  `on_edit` re-ran": `on_edit` belongs to each transform. §9.7 still ends with reprocess and manual commits only.
- *Proposed.* §15: "every read (of any root, with its unit and position, MORS Trace 0.3 §2.5)" and the full origin
  list; §7.7: "(the pick map, or a pick staged earlier in the assembly)"; §7.8: "keeps the reads and the draws"; "the
  `stored` transforms with `on_edit` that it re-ran"; cite §10.1 in §9.7.
- *rp-core now.* A pick staged earlier in the assembly answers a second `pick` of the key without a draw, and gives the
  held-pick read through the observer.

**T3-70. Lore §6.9, FORMAT and the CHANGELOG.** *Contradiction and editorial.* [other (a)3, (a)5, (a)7, (a)8, (h)]
- *What.* Lore §6.9 now gives `fired_empty` to an entry "whose text a preset's prompt transforms make empty"; Preset §6.3
  leaves out an entry whose text is `""` "after name substitution and the prompt transforms", so one emptied by name
  substitution (`{{user}}` with an empty name) is in neither of Lore's two `fired_empty` sentences (§5 empty content,
  §6.9 transforms), though Preset §6.3 and Trace §2.4's general rule cover it. No conformance format can observe the sentence
  (a Lore case has no transforms, a Preset case no lore decisions). A normative Lore 0.1 sentence and FORMAT's list
  rules cite a draft for discussion. The CHANGELOG puts the Lore and Preset changes inside the Trace 0.3 entry, with no
  "Lore 0.1 revision 5" or "Preset 0.1 revision 7" entry, and omits the read half of §7.7, the "its `when` is not
  decided" half of §5.1, "and picks" and the kept draws of §7.8, and §15's "staged picks" and "a lore entry by its ref"
  (the last changes what an implementation of the old sentence emits).
- *Proposed.* Lore §6.9: "… whose text is `""` after the preset's name substitution and prompt transforms (Preset
  §6.3)"; say it is untestable for now; revision entries for Lore and Preset, with the omitted sentences.
- *rp-core now.* Names lore transform targets `lore:<id>` as the old §15 said (`mors/preset/transforms.ts:191`).

## B. Brief §1: the Lantern turn

rp-core's vendored `tests/preset/cases/lantern.case.json` and `examples/preset/lantern.json` are byte-identical to
PR #10's. The case runs clean in rp-core (`compareCase`: no difference). The mapper (`tools/trace03/map.ts`) runs it
with the observers and writes a Trace 0.3 document; `tools/trace03/compare.ts` follows §6.2 literally (coverage,
alignment, inputs first, decisions by §6.3, measured values) and runs the cheap §7 checks on both documents, with the
preset for the "with the preset" checks.

**Strict run** (only what the case and §3.4 give; placeholders for what nothing gives, listed in the document's
`extensions`). Coverage: both claim `assembly`, `assembly.reads`, `assembly.transforms`, `commit`, `commit.reads`,
`commit.transforms`. Alignment: one turn, no events. Measured: neither claims `assembly.units`.

| # | Member (class) | rp-core | Example | Fault | Sentence |
|---|---|---|---|---|---|
| LS-1 | `run.settings.transform_timeout_ms` (Input) | `100` (rp-core's own default, MORS defines none; the case leaves it out) | absent | spec and FORMAT (no default, no modal verb, free-form Input), and example (omits it) | §3.4 "A trace with an assembly also holds there … `transform_timeout_ms` and `context_limit`" (T3-10) |
| LS-2 | `run.settings.context_limit` (Input) | `null` (no budget) | absent | example, and spec (`null` or absent for no limit is unsaid) | §3.4 as LS-1; Annex A "`budget` → `run.cost` and `run.settings.context_limit`" gives nothing without a budget (T3-10) |
| LS-3 | `turn.message_count` (Input) | `22` | absent | spec | §6.1 lists it as an Input; no section defines it; absent against present is unsaid (T3-9) |
| LS-4 | `turn.reply.message_id` (Input) | `"new-reply"` (placeholder) | `"m4"` (invented) | spec and FORMAT | §6.1 Inputs: `reply`; Annex A and FORMAT give it no source (T3-11) |

Decisions: **no difference** (options, snapshot, 24 blocks, 22 messages with origins, 29 reads, 2 writes, 2 draws, 1
pick, staged, removed, 1 prompt transform record, `unmatched`, `when_false`, diagnostics; captures, stripped, commit,
state after, stored, display, 2 commit reads, 2 commit transform records; turn status; run diagnostics). Step 3 marks
the turn "inputs differ" because of LS-1 to LS-4, so these decisions are formally "following from different inputs".
`run.mode`, `run.seed` and `run.cost` agree only because both sides chose the same placeholders (T3-12).

**Inputs-aligned run** (`--align`: copies from the example exactly the inputs a case lacks: `run.mode`, `run.seed`,
`run.cost`, the `run.settings` members the case does not give (`transform_timeout_ms`, `context_limit`; absent there,
so left out), `turn.message_count` (absent there, so left out), `turn.reply.message_id`): no input
difference, no decision difference, nothing not comparable. A structural diff of the two files leaves only
informative members: `producer.name`, `producer.version`, `producer.implements.preset.library_only` (rp-core only),
`turns[0].id` and each producer's `extensions`. **No value differs anywhere, so there is no engine-or-example verdict
to give on a decision.** The watch list (the read order of nested computed keys, rp-core's read summaries, named
outlets) did not apply: Lantern has none of them.

**Schema** (ajv 8.18, 2020 dialect, `strict: false`): valid for rp-core's strict, aligned and redacted documents and
for both examples. With `strict: true` the schema does not compile (T3-68).

**§7 on both documents** (`records`, `seq`, `ref_unresolved`, `message_index`, `origin_mismatch`, `block_order`,
`read_root`, `draw_index`, `pick_mismatch`, `staged_mismatch` in both readings, `commit_mismatch`,
`capture_mismatch`, `stripped_mismatch`, `commit_status`, `transform_mismatch`, `removal_mismatch`,
`continue_mismatch`, `redaction`, `replayable`): every document, rp-core's and the example's, full and redacted, gets
the same two findings, `ref_unresolved` at `/turns/0/assembly/messages/3/origin/lore/0` and
`/turns/0/assembly/messages/13/origin/lore` (T3-1). Everything else passes. Not run: `state_drift` (one turn; the
suite runs it from the case history), `accounting`, `delivery_mismatch`, `lore_origin` (no lore part). An injection
check showed the checker fires (a plain text, a wrong `no_match`, a wrong draw index).

**Where each member came from.** The engine's case run: options, snapshot, blocks (id, ran, reason, phase, the
placement of blocks with messages, message indexes), messages with their origin kinds, block reads, writes, draws,
picks, staged, removed, diagnostics, and the commit stage. Through the observers (what the engine computed and used
to drop): the `{block, lore}` origin of message 3 and the `{examples, dialogue, message}` / `separator` origins of
messages 8–10; prompt and commit transform records, their reads, `when_false` and `unmatched`; capture `when` reads
and held-pick reads (none in Lantern). Mapped from the case under Annex A: the turn inputs, `run.preset` and
`run.inputs` (all six digests reproduce the example's: RFC 8785 and sha256 over the preset file and the case's `card`,
`persona`, `history`, `lore`, `global`), `run.start_state`, `R`, the `count` merge and the binding `"input"`.
Tool-derived: only the resolved `placement` of the three blocks that ran and laid out no message (`setup`,
`lore_after`, `summary`); the engine resolves it and keeps it only for blocks with messages (`mors/preset/assemble.ts:1220`).

## C. Brief §2: record kinds

Two columns, because rp-core has two producers. **Case runner / library**: the MORS Preset engine (`src/mors/preset`),
which runs `mors.preset.case` files and is reached only from `rp-core preset` and the case runner. **Live chats**: the
chat engine, which assembles with rp-core's native preset model (`engine/request.ts:88` imports
`../prompt/assemble.ts`) and **does not run MORS presets at all**; `rp-core explain` writes Trace 0.2 lore for it.
Classes are for rp-core `main` `4548bcc`, before the observers: *produced* (the value exists, perhaps under another
name), *cheap* (plumbing; for the case runner, the observers of `ce9a936` are the proof: each is a guarded callback of
a few lines), *invasive* (a structural change).

| Kind or member | Case runner / library | Live chats | Reason, file:line |
|---|---|---|---|
| `lore` (entries, deliveries, budget) | n/a: a case's lore arrives activated | produced | `explain/build.ts:118-215` |
| `assembly` as a kind | produced (another shape) | invasive | live: no `run.preset`, no MORS block ids, options or chat state; the MORS engine would have to run in the request path |
| origin `{block}` | produced | invasive | `mors/preset/assemble.ts:1070` |
| origin `{block, lore}` | cheap (dropped: slot texts kept as strings) | invasive | `mors/preset/assemble.ts:700-785`; observer at `:647` |
| origin `{examples, dialogue, message}`, `separator` | cheap (every example message got `{block}`) | invasive | observer in `mors/preset/assemble.ts` (drop site 5) |
| origin `{history, swipe?}` | produced without `swipe` | invasive | `mors/preset/case.ts:417-422` keeps no swipe index |
| origins `{depth_prompt}`, `{lore}`, `{continue}` | produced (`{lore}` without binding) | invasive | `mors/preset/assemble.ts:1116` |
| block `phase` | produced (on every block; a trace drops it on blocks that did not run) | invasive | `mors/preset/assemble.ts:859` |
| block resolved `placement` | cheap (kept only for blocks with messages; tool-derived in the experiment) | invasive | `mors/preset/assemble.ts:1220` |
| block message indexes | produced | invasive | `mors/preset/assemble.ts:1216` |
| reads of block `when` and `content`, every root, positions | produced (29/29 on Lantern) | invasive | `mors/preset/assemble.ts:855-857`; `mors/preset/logic/eval.ts` |
| reads merged by `count` | cheap (a post-pass) | invasive | mapper |
| held-pick reads | cheap (returned silently) | invasive | `mors/preset/logic/functions.ts:348-352`; observer `logic/eval.ts:354-357` |
| prompt-transform reads (`when`, `find`, `replace` tags) | cheap (evaluated, then dropped) | invasive | observer `mors/preset/transforms.ts:265-291` |
| positions on draws and writes | produced | invasive | `mors/preset/logic/eval.ts` |
| picks | produced, with an extra `drawn` and listed at S0 | invasive | `mors/preset/logic/eval.ts:349-351` |
| `removed` in removal order | produced (history by id, examples by index with an extra `block`; absent without a budget) | invasive | `mors/preset/assemble.ts:1193-1196` |
| `units` on messages, blocks, removals; `assembly.budget` | cheap (the budget counts per unit; only the total is kept, only with a limit) | invasive | `mors/preset/budget.ts:81`, `:123`, `:136` |
| transform records per target, `matched` | cheap (aggregated per transform) | invasive | `mors/preset/transforms.ts:100-112` |
| `skipped` `timeout`, `error` per target | cheap | invasive | the same record's `timed_out`, `failed` |
| `skipped` `limit` | cheap (not recorded: the transform just continues) | invasive | observer outcome `limit` |
| grouped `when_false` | cheap (a false `when` just continues) | invasive | observer `mors/preset/transforms.ts:265-291` |
| `unmatched` | cheap (candidates minus records minus `when_false`) | invasive | mapper |
| commit status and discard reason | produced (`committed`/`discarded` and `discarded`) | invasive | `mors/preset/state.ts:1178-1183` |
| `R` | produced as `raw` (for a continue, the target's raw text plus `R`) | invasive | `mors/preset/state.ts:1198` |
| captures | produced; `no_match` only when true; ops kept after a failed op | invasive | `mors/preset/state.ts:961`, `:970`, `:999`; `:1023` against `:1049` |
| merged `stripped` | produced (left out when empty) | invasive | `mors/preset/state.ts:1463` |
| capture `when` reads (`commit.reads`) | cheap | invasive | observer `mors/preset/state.ts:967` |
| turn `id`, `seq` | cheap (invent) | cheap | live: the journal's turn row has `turn` and `seq` (`session/entries.ts:388-404`) |
| turn `target`, `reply` | `target` produced; `reply` has no source (T3-11) | cheap | `session/entries.ts:396-399`: `target` and `msgId` |
| `selections`, `gen`, `clock`, `model` | produced (case inputs) | `selections` n/a (native presets have no options); `clock` loses the recorded zone | `mors/preset/case.ts:533` |
| events: `reprocess`, `manual` | library cheap (no caller); no case input | never: native chats change variables only by commits | `mors/preset/state.ts:1266`, `:1288` |
| events: `edit`, `select_swipe`, `delete`, `fork` | n/a | `edit` and `select_swipe` cheap from the journal; no `delete` (hide only); `fork` lives in the new session's header | `session/entries.ts` |
| impersonate and quiet turns | produced (`gen.type`) | invasive (`Session.draft` writes no turn row) | `engine/session.ts:1231` |
| continue as its own turn | produced | invasive (a past continue cannot be rebuilt; listed `unavailable`) | `explain/replay.ts:608-612` |

**Invasive, with reasons.** (1) Every `assembly` and `commit` member on a live chat: rp-core's chat engine does not
run MORS presets, so it has no MORS blocks, options, chat state, captures or commits to record. Replacing its
assembler for MORS presets is a change of the product, not of `src/mors/preset`. Until then rp-core's honest claim is
`implements.preset.library_only: true`, and on real chats `records: ["lore"]`. (2) A continue's own turn on a live
chat: rebuilding a past continue needs the target's text as it was, which the journal compacts away. (3) Impersonate
and quiet turns: not journaled. Inside the case runner nothing is invasive; the one datum beyond the five observer
sites is the resolved placement of a block that ran without messages (cheap: the engine resolves it and drops it).

**§8, native producers' assembly: yes, 0.3 needs a kind for it.** On real chats rp-core can claim only `lore`, so the
third purpose of the draft ("Deliveries and message origins say which facts reached which place in the request")
fails for every engine that does not run MORS presets. A kind with messages (role, content, origin) and native origins
(a block's own label, a history id, a lore ref, a depth prompt), without `blocks`, `options` or state, would cover it.
rp-core's native assembly already keeps a source for every message it sends (`explain/build.ts:99`), so such a kind
would be cheap for it.

## D. Brief §3: size

**Method.** A seeded synthetic chat (`tools/trace03/synth-chat.ts`, original filler text from a neutral word list),
whose lengths target the means of a private 277-answer chat that is not in the repository (~5 700 characters per
assistant reply with a long tail, ~260 per user message; the generated chat has 5 926 and 301); a generated 25-entry
book (84 934 characters), ~6 entries delivered per turn; every reply carries the commit the Lantern preset would make
(`visits`, the barkeep pick, `mood`, and a `rumour` pushed to a list on every 5th reply, or on every reply for the
worst case). Rumour text has its own random stream except at every 5th reply, so the two rates share the chat's text
and differ only in the state and the rumour lines. Turn t is one `mors.preset.case`
with a history of 2t messages, so state comes from the §9.6 replay. Budget `limit_tokens` W = 16 384 and 64 512,
`codepoints/4`. Each case runs through the case runner with the observers and the mapper (`tools/trace03/size.ts`)
and is measured in memory as canonical UTF-8 bytes of the turn object, in three forms (full; HMAC under the test key;
`method: "length"`), each with and without `summarise_above: 256`. No document was written to disk. All six forms are
schema-valid at t = 1, 10, 200 and 500. Every number below comes from `size.ts --totals` (and `--tidy --totals`),
whose default turns are t = 10, 50, 100, 200, 277, 300, 400 and 500. The lore part is not produced by a Preset case; it
is added from Trace 0.2 measured on the private chat (78.5 KB per turn with text and titles, 8.9 KB without either).
Calibration: at W = 64 512 the synthetic prompt has ~256 KB of content from t = 100 on, against ~250 KB measured on the
private chat.

**Turns 10, 100 and 500** (W = 64 512, one rumour per 5 replies; KB = 1 000 bytes; the preset part, then with the lore
part):

| t | full | full + lore | structure-only (HMAC) | HMAC + lore | structure-only (length) | length + lore |
|---|---|---|---|---|---|---|
| 10 | 83.1 | 161.5 | 21.1 | 30.0 | 13.9 | 22.8 |
| 100 | 307.9 | 386.3 | 46.1 | 55.0 | 27.5 | 36.4 |
| 500 | 352.9 | 431.4 | 121.6 | 130.6 | 75.2 | 84.2 |

At W = 16 384 the full turn is 83.1 / 111.2 / 142.2 KB and the HMAC turn 21.1 / 36.6 / 112.8 KB. With one rumour per
reply at W = 16 384, the structure-only turn at t = 500 (298 KB) is larger than the full one (229 KB): each ~60-byte
rumour becomes a ~115-byte redaction object, and the list is held four times per turn (snapshot, state after, two
reads). Where the full bytes are (t = 500, W = 64 512): 240 KB of 353 KB is `{history}` message content, the chat's own
text repeated every turn; lore entry text appears twice (in the prompt and as `Decision.text`); the reply three times
(`R`, `stored`, `display`).

**Fit and totals.** Per turn, least squares over t = 100, 200, 277, 300, 400 and 500: full 285 207 + 132.7·t bytes,
HMAC 27 289 + 189.1·t, length 15 670 + 119.5·t (W = 64 512, 1/5). Documents, with the lore part (`total` in
`size.ts`: the run part once, the per-turn sizes interpolated between the sampled turns and the fit after the last,
and 78 463 B of lore per turn for the full form, 8 947 B for the shareable forms):

| W, rumours | full, 277 / 500 turns | HMAC, 277 / 500 | HMAC + `summarise_above` 256, 277 / 500 | length, 277 / 500 |
|---|---|---|---|---|
| 64 512, 1/5 | 100.2 / 192.9 MB | 17.0 / 41.5 MB | 13.7 / 30.3 MB | 11.3 / 27.2 MB |
| 16 384, 1/5 | 51.7 / 99.4 MB | 14.7 / 37.2 MB | 11.4 / 25.9 MB | 10.3 / 25.2 MB |
| 64 512, 1/1 | 106.9 / 214.7 MB | 31.4 / 88.1 MB | 13.7 / 30.3 MB | 14.8 / 38.4 MB |

For comparison, Trace 0.2 on the private chat is 2.7 MB without text and 21.7 MB with text for 277 turns.

**The growth terms** (bytes added per turn for each turn of chat, t = 100…500; deterministic, unlike the whole-turn
slopes, which reply length makes noisy):
- `removed`: **62 B** (one `{"id":…,"kind":"history"}` of ~31 B per trimmed message, two messages per turn; 29 KB
  per turn at t = 500) (T3-50);
- prompt-transform records on messages the budget then removes: **35 B** (Lantern's `sign_prompt_trim` matches one
  assistant message in four; ~113 B per record; 15–16 KB per turn at t = 500) (T3-51);
- accumulating state (`rumours`): **92 B** in the HMAC form (44 B full) at one rumour per 5 replies, **464 B**
  (217 B) at one per reply: snapshot, state after and two whole-list reads;
- prompt content and message records: flat (window-bound).
With one more clean-up transform with a `when` on every message (the shape of an imported regex script), the
structure-only turn at t = 500 grows by **263 KB** (1 133 records and 1 000 `when` reads, never merged because `on`
differs; 1 049–1 114 targets are on removed messages), and the HMAC document reaches 103–107 MB at 500 turns: about as
large as a full trace without the transform at a 16 384-token window (99 MB).

**Answer: full traces of long chats are too large to diff, yes, but a text pool alone does not fix the size.** A full
document of 277–500 turns is about 50–215 MB (100–215 MB at a 64 512-token window); it cannot be stored as a golden or
attached to a report, and even pretty-printed it is millions of lines to diff, though a structural comparator still
handles it in memory (each turn at t = 500 builds in ~1.7 s). §8's trigger is met on that reading (T3-66). A
per-message and per-entry pool would cut the full 500-turn document from ~193 MB to about 40 MB (an estimate from the
member sizes), but the structure-only trace, which a pool does not touch, grows quadratically: 57–84% of the HMAC
totals at 500 turns come from the growth terms. Cheap rules bound the per-turn size by the window: (a) a run form for
`removed` (T3-50); (b) transform records, reads and `when_false` targets only on messages that stay (T3-51); (c)
state as a difference: `snapshot` may be left out when it equals what §3.6 derives from the previous turn, and a read
of a whole collection may omit `value` when it equals the snapshot's (or is summarised by default); (d) the
summarising points of T3-56; (e) content by origin [size S2]: a `{history}` message that no prompt-transform record
touches may omit `content` (it is the chat message's stored text, which `run.inputs.chat` fingerprints), and so may a
lore block message whose text is the join of its `origin.lore` entries' `Decision.text`, under one stated comparison
rule (a comparator rebuilds the text from the chat or the decisions before comparing). With (a)–(c) the HMAC form
would stay near its t = 100 size (estimate: 20–45 KB per turn, 15–27 MB for 500 turns with the lore part); (e) would
remove most of the 240 KB of `{history}` content from the full turn without a separate pool, so the full form needs
(e) or a pool, not necessarily both.

## E. Brief §4: privacy

**What rp-core would redact.** rp-core has no §3.7 redaction today: what it calls redaction is scrubbing known secrets
from a finished document. A 0.3 producer would redact, from the case runner's records: message contents; read,
write, draw and pick values (choice-option reads kept, which needs the preset's option types); option values and
selections (choice values kept); snapshot, staged, state after and start state values; commit op values and picks;
capture matches; `capture_error.message`; `R`, `stored`, `display`; `gen.speaker`. From the 0.2 producer, only
`Decision.text` and titles are covered by the rules. Three of rp-core's own shapes would have to change first: its read
summary `{truncated, type, length, preview}` keeps a 256-unit plain `preview` and takes the wrong `length` under
redaction (317 for a 2 080-unit string, the length of the summary's own JSON; `mors/preset/logic/eval.ts:157`, `:167`);
diagnostic messages quote text (T3-62); and computed keys sit in read paths (T3-59).

**The experiment.** An independent recomputation (written fresh, not reusing the readers' scripts) of every redaction
object of `lantern-turn.redacted.json` from the plain text of `lantern-turn.json`: **68 of 68 match** in `length` and
`digest` (start state 2, `gen` 1, selections 1, assembly 47, commit 17; all strings, all ASCII, no map), and
`run.redaction.key_id` is `1a7d6d4517c9b9fa` as recomputed. A wrong key gives another `key_id` and 68 mismatches. The
mapper's `--redact` output (HMAC-SHA256 over the UTF-8 bytes, `length` in UTF-16 code units after U+FFFD for lone
surrogates, ids kept, choice values kept by the member rule of T3-58, a map inside a value redacted whole) **equals the
redacted example**: the same 68 paths with identical objects, the same `key_id`; the strict redacted run differs only
by LS-1 to LS-4. Comparing rp-core's full-text aligned trace with the redacted example: with the key, the comparator
recomputed all 68 digests (66 in the turn, 2 in `run.start_state`) and found no difference; without the key, or with
a wrong one, all 68 are "not comparable" and none is counted equal (§6.3). Over the suite, the redacted pass gives the
same §7 findings as the full one in all 81 cases. The two producers agree only because both made the same choice
where the text is silent (T3-57, T3-58): the key's bytes, the digest string, the member reading of "choice values",
the plain input members, and `narrator: "omitted"` written over nothing marked.

**Leaks the rules miss** (each with suite or rp-core evidence; the items in A carry the proposed sentences):
1. computed keys in read paths, which reveal the members of a map redacted whole (T3-59);
2. a value plain in one member and digested in another, which publishes its digest under the user's key (T3-58);
3. the clock and the time zone (T3-60);
4. book strings: matched keys (which also show what the chat said), regex patterns, group names, outlet names,
   book names, bindings derived from book names (T3-61);
5. diagnostic messages and non-normative `data` (T3-62);
6. plain input digests: `inputs.global` is the digest of `{}` in all 89 cases (T3-63);
7. `key_id` as a pseudonym and an offline test for a guessed key; equal digests link reports; the test key used on a
   real chat (T3-63);
8. narrator values copied into state, ops, matches and events, and the word "narrator" colliding with Preset §6.2
   (T3-64);
9. smaller ones: `Op.key` (an author field name, not in the id list); `ranges` beside `length` show where tags sit in
   `R` (the list says "lengths"); `info`, `extensions` and `policy_notes.detail` are free; a host whose history ids are
   timestamps or file names.

Also on the rules: `replayable` against `redaction` (T3-7) and summarised state (T3-56).

**What the mapper does where the text is silent** (a tool reading, not a proposal): under `--redact` it drops every
diagnostic `message` and redacts non-normative `data` strings, which over-redacts ids in `data` in 9 cases and creates
plain-and-digested pairs for choice values in `option.invalid_selection` `data`; whether to tune it waits for T3-62.

## F. Brief §5: the open points

The PR body lists seven points that rp-core's notes on Preset revision 6 raised (P6-38 items 1–6, 8 and 9; its point 3
joins items 3 and 4); items 7 and 10 follow them.

1. **`removed` example items carry no block id.** Confirmed by a probe (T3-43): six removals, three identical pairs,
   schema-valid. Proposed: an `examples` member with the block id, mirroring the origin.
2. **A live host may have no history ids.** It applies to `{history}` origins and transform targets too (T3-44).
   Proposed: require ids, with a normative rule for chats that have none (T3-11), or a positional fallback in all three.
   rp-core's native sessions always have ids; its imports invent them.
3. **Whole state every turn.** Measured (D): nothing for a preset without variables; linear per turn for an
   accumulating list (92 B per turn of chat in the HMAC form at one item per 5 replies, 464 B at one per reply), and
   the next turn's `snapshot` repeats this turn's `state_after`. Proposed: rule (c) of D, and T3-56. `options` is
   177 bytes per turn (289 with HMAC) in Lantern: harmless.
4. **`level` against `severity`, flattened `data` in Lore case items.** Settled by Annex A's documented aliases;
   rp-core maps both. One residue: Annex A compares the union of the diagnostics while §6.3 compares them per place, so
   a finding listed in two places (T3-54) breaks one or the other.
5. **Whether a producer may add members (D8).** Proposed: `info` on every record (T3-55), so the strict schema stays
   strict. rp-core's extras would go there: capture `reason` and `regex`, removal `block` (until T3-43), pick `drawn`,
   block `override`, the clock's derived `date`, `time`, `weekday`.
6. **`no_match`: always listed or only when true (D7).** The draft decides "always" (§2.6, the schema's `required`,
   §7's "`no_match` is not "`matches` is empty""). As defined it is redundant and joins four cases: an invalid capture,
   a `when` that was false, a matching failure, and the case Preset §9.4 means ("A capture whose pattern never matches
   in a run is recorded in the trace as `no_match`, which is how authors find a rule the model stopped feeding"), the
   one §3.7's "the mood didn't update" report needs. Proposed: keep it required and make it the author's signal:
   "`no_match`: true when the capture ran, its matching succeeded, and it found nothing"; `ran: false` and
   `commit.capture_error` already say the other cases, and `capture_mismatch` becomes "`no_match` is true while
   `matches` is not empty or `ran` is false". The alternative: keep the derived definition and change Preset §9.4's
   sentence to it. P6-38 item 8's other half, the `ops` of a capture that did not run, is now implied (`[]`: "the
   resolved operations of its matches"); only S0 is open (T3-45). rp-core's own record sets `no_match` on invalid and
   `when`-false captures and on a capture that ran and found nothing, but not after a matching failure
   (`mors/preset/state.ts:961`, `:970`, `:999`, `:983-993`); since review its case adapter writes `no_match: true`
   there, as the vendored FORMAT says ("one with no match, whether it ran or not, has `no_match: true`").
7. **`budget.overflow` has no normative `data`.** Proposed: `{used, limit}` normative (they are in `assembly.budget`
   only under `assembly.units`), and the counter rule of T3-12 so that a comparison with different counters does not
   call it a disagreement. rp-core gives informative `{tokens, limit}`.
8. **(P6-38 item 7) `messages` compare role and content only.** Answered by `origin`; the experiment shows the
   origins are cheap in a Preset engine (C). Correction G.2 applies.
9. **(P6-38 item 10) the Lore case shape.** Half settled by the aliases (`stage` is `stopped_at`). The other half is
   not: the Lore case's `placement` has no `delivery`, which Trace requires on `delivered`.

New points, beyond the PR body: the size growth terms (T3-50, T3-51, D (c)); native producers' assembly (C: yes);
message identity for per-swipe ids and id-less chats (T3-11, T3-30); timeouts as inputs (T3-13); the reasoning part
of the reply (T3-72).

## G. Corrections of the record

**G.1. Our Preset v0 note AS20 proposed a summary with a plain preview.** It proposed recording a long read value as
`{truncated: true, type, length, preview?}`, "a string keeps its first 256 UTF-16 units" (`feedback/preset-v0-notes.md`,
AS20), and "Proposed for Trace 0.3: "a trace MAY summarise values above a size it states"". The draft took the second
half (`run.summarise_above`, §3.6) with a redaction object instead of the preview. The preview leaks text under
`includes_text: false`, its `length` counts items for lists, and it cannot be told from a map value; §3.6's form is the
better one, and we withdraw the preview. rp-core's evaluator still records the old summary (`mors/preset/logic/eval.ts:157-187`),
which no vendored case reaches; Preset 0.1 at `08fc454` does not decide the shape, so it stays until the text settles.

**G.2. Our revision 6 note P6-38 item 7 over-claimed what rp-core knew of origins.** It said "an engine knows each
message's origin (block id, history id, lore entry, depth insertion)". rp-core knew the block of a lore-carrying
message but not the entries in it (slot texts were kept as strings: `mors/preset/assemble.ts:700-785`), and gave every
example message the examples block's id without its dialogue and message indexes. Both were cheap to add (drop site 5
of the observers), but neither was known before this review.
