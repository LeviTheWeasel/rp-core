# MORS Trace 0.3 (revised draft): re-check notes from rp-core

rp-core, 24.12.2026. These notes answer the brief "re-check the revised MORS Trace 0.3 draft" (2026-12-24). The target
is the draft pull request MORS-RP/mors#10, branch `trace-0.3`, commit `aba2f60` (MORS `main` `d2088bd` merged in). The
seven files the brief names, sha256 of their bytes at `aba2f60` (recomputed here, all equal to the brief's):

```
4e84950a0f0236dfe3de280c258119902f4c1ff2d9c9182e624f0ca46691bd97  spec/trace/0.3/spec.md
d4c635d99440afbb66a19efeb5a1782fa80a031f4635e5583268ce1db32c4275  schemas/trace/0.3/schema.json
39a84d98a180f84762f437285a045cdc13ea244b8ada53aa2e92f78a83dd4dc2  examples/trace/lantern-turn.json
64c468d88d90b911512d706ea69217fd86b18325708d165c24b90b3db5f2acb3  examples/trace/lantern-turn.redacted.json
698269306d42732022aad61c92e97bd9655d3ce1535f6454f2c1e3b38e3fa9f8  spec/preset/0.1/spec.md   (revision 8)
cdb1d09f0c8e42917143ac39c19fe35d9928948d871236c5cebb6b7e0414935a  spec/lore/0.1/spec.md     (revision 6)
ee87fb0d925be18b5c72a84c27da3329d5c70709f4c207f302b7dc3541cc704b  tests/FORMAT.md
```

Thank you for taking every finding of our first notes (`feedback/trace-0.3-draft-notes.md`) through triage. Most of
them are now text, and the text is better for it.

The work was done in this order. Ten readers went through the revision: the core rules against our tools, the schema
and the examples, the Preset cases, four readers over the appendix (one per block of ids), and three skeptical readers
of the spec text, of the other artifacts and of the editor's decisions. A verifier re-checked seven of them, and a
critic merged everything into one verdict table and one ranked problem list; a verifier's overturn won unless it was
shown wrong (none was). Then the experiment tools in `tools/trace03/` were re-aimed at `aba2f60` and the brief's four
runs were made: Lantern strict, aligned and redacted, with an independent recomputation; the 89 Preset cases of the
draft with the new schema, the §7 checks and the Annex A round trip; size, with two new runs (no limit, a template
accumulator) and the shareable lore part re-measured; privacy, the nine kinds of our section E and the new channels.
Where a run settled a point the readers had estimated, the run wins, and the item says so. As the brief asks, rp-core
does **not** implement Trace 0.3: nothing under `src/` changed in this round, the engine stays at the Preset and Lore
revisions rp-core vendors from MORS `08fc454` (Preset revision 6), and the fixtures are not re-vendored. The tools read
the draft's files from an extract of `aba2f60`, by path.

Every quote below is from `aba2f60` (the spec unless another file is named), checked against the files. Numbers are
from the runs, re-run where there was doubt. rp-core is cited as evidence of what one implementation meets, never as
the source of a rule.

**Ids.** `R3-n` is a problem of this re-check. Its bracketed working id `[N-n]` is the critic's, with the same number:
R3-35 is folded into R3-22, and R3-53 and R3-54 came from the runs and have no working id. Items sit where they rank, so
the numbers are not in order in places: R3-53 and R3-54 in A.5, and, after three reviews of these notes, R3-41 in A.4
and R3-4 and R3-17 in A.6. The italic label after an item's title names its kind; the section gives its rank, so a
contradiction can rank under A.1 or A.2. `T3-n`, `LS-n`, `B-0`, `D-1`, `E-n`, `F-n`, `G-n` and the C rows are the ids of
our first notes and of the brief's appendix. `R-n` in section C names a suite finding.

**Sections.** A. Problems, ranked: A.1 checks or rules that reject correct traces; A.2 the comparison reports the wrong
class; A.3 wrong; A.4 contradictions; A.5 silences and check gaps; A.6 editorial. B. Where we disagree with the editor's
decisions, and where we agree. C. Brief §1: the experiments. D. Brief §2: the mapping, all 106 ids. E. Corrections of
the record. F. Offers and questions.

**Counts.** A: 53 problems (A.1 4, A.2 10, A.3 1, A.4 14, A.5 18, A.6 6); one is pre-existing (R3-1, in FORMAT since
`08fc454`) and one partly (R3-2's `delivery_mismatch` half, from Trace 0.2 §3); a run or a probe gave evidence for 19 of
them (R3-1, 3, 4, 5, 7, 16, 18, 19, 31, 32, 37, 39, 40, 41, 43, 46, 50, 53, 54). B: three decisions contested (R3-16,
R3-18, R3-6), one question (R3-20), one note on a reason (R3-52), seven agreements. C: Lantern differs from the example
in no value (4 informative members only), LS-1 … LS-4 are gone, 67 of 67 redaction objects recomputed; the 89 cases give
0 §7 findings in the full and the redacted form and 89/89 on the Annex A round trip; size is bounded by the window under
three conditions, measured; of the nine privacy kinds 3 are closed, 3 disclosed, 2 partly closed and partly disclosed,
and 1 closed for the members we raised, with a new channel open (R3-41). D: of the 72 T3 items, 60 resolved, 7 resolved
differently (fine), 5 not resolved, 0 wrong; of the 34 other ids, 19 resolved, 1 resolved differently (fine), 14 not
applied with a reason we accept. E: 4 corrections. F: one offer, one request, seven readings put as questions.

**Commits.** rp-core branch `trace-0.3-recheck` (from `main` `38e8b3c`): `b2c9e16` (the mapper re-aimed at `aba2f60`),
`71f4025` (checks and comparison after the revised §6 and §7; the Lantern runs), `ebe36e8` (the suite, size and privacy
runs; the re-check scripts kept as tools), `3cac6ac` (these notes), `78cbb05` (the fixes after three reviews of the
branch: D-349, D-350) and the commit that names them. Nothing is pushed. Nothing was sent to MORS or written there.

## A. Problems

### A.1 Checks or rules that reject correct traces

None of the §7 checks rejected a correct trace on our runs (section C): 0 findings on Lantern and on the 89 cases, in
both forms. These four reject one in situations the cases do not reach, or in the case format's own rule.

**R3-1. The case null rule fails correct traces where `null` is a recorded value.** *Contradiction; pre-existing
(FORMAT has the sentence since `08fc454`; our first notes missed it).* [N-1]
- *Sentence.* §6.5: "a `null` inside an expected item means the member must be absent, except a block's `reason`".
  FORMAT: "A field given as `null` inside an expected item means the engine must not produce it". Preset §14 makes
  `lore.unbound_anchor`'s `fallback` "the anchor the entries went to, or `null` when they were dropped", and an op's
  `value` may be `null`.
- *Problem.* Read literally, a case that expects `data.fallback: null` or an op value `null` can only pass on an engine
  that leaves the member out, which is wrong. Under `expect.turn` the same rule makes `target: null`,
  `assembly.budget.limit: null` and `commit.reasoning: null` unpassable, although §3.1 says "`null`, where a member
  allows it, is a recorded value". `commit` itself is saved by FORMAT's "`commit` compares by JSON equality".
- *Evidence.* Under the literal rule, the Annex A round trip fails rp-core's correct trace in 7 of the 89 cases:
  `brine-dropped-01`, `hawser-unbound-empty-01`, `jetty-anchor-02`, `jetty-anchor-03`, `wharf-lore-slots-01`,
  `wharf-note-off-01` (`data.fallback: null`) and `skiff-merge-null-01` (`captures[0].ops[0].value: null`). They pass
  under our reading (JSON equality where the member's type allows `null`), which the tools take and record.
- *Proposed.* "A `null` means absent only for a member that a trace never writes as `null`. A member whose type allows
  `null` compares by JSON equality, and cannot be asserted absent: a trace always writes it (§3.1)." The same in
  FORMAT. (Leaving a field out cannot say "absent": FORMAT's runner "compares **only the listed fields**".)

**R3-2. `delivery_mismatch` and `lore_origin` fail filtered traces.** *Contradiction; partly pre-existing (the
`delivery_mismatch` half is Trace 0.2 §3's "each delivery's refs point back to it", which our T3-19 missed; its first
option, our wording, covered `ref_unresolved` only).* [N-2; continues T3-19]
- *Sentence.* §3.5: "with `run.filter`, accounting covers only the listed refs; `run.books` and `deliveries` stay
  whole". Only `ref_unresolved` gained "unless `run.filter` leaves it out (§3.5)". `delivery_mismatch`: "a delivery
  lists an entry whose decision does not point back to it"; `lore_origin`: "an origin names an entry whose decision on
  that turn is not `delivered`".
- *Problem.* Every filtered lore trace keeps whole deliveries that list entries with no decision, so
  `delivery_mismatch` fails it, a plain 0.2 lore trace read as 0.3 included (0.2 had the same rule beside the same
  `run.filter` sentence). A filtered trace that also records an assembly or a prompt has origins that name entries with
  no decision, and `lore_origin` is undecided there.
- *Evidence.* Text only: no case trace claims lore, so the tools skip both checks on all 89.
- *Proposed.* One sentence in the §7 intro: "Refs that `run.filter` leaves out have no decision; `ref_unresolved`,
  `lore_origin` and `delivery_mismatch` do not test them."

**R3-3. A case trace of a `quiet` or `impersonate` case breaks §3.2 by construction.** *Contradiction, latent.* [N-3]
- *Sentence.* Annex A: "A case runner writes `run.mode: "replayed"`", and it maps `reply.status` "except on an
  `impersonate` or `quiet` turn, which is `discarded` with that reason". §3.2: "A replay holds no `impersonate` or
  `quiet` turns".
- *Problem.* No §7 check names the rule (Annex B lists it as unchecked), so a validator or reader that enforces §3.2
  refuses the trace Annex A tells a runner to write.
- *Evidence.* None of the 89 cases is quiet or impersonate (83 `normal`, 6 `continue`). rp-core's probe `probe-quiet`
  (reply `null`, `discarded`/`quiet`, `run.mode: "replayed"`) is schema-valid with 0 findings only because no check
  enforces §3.2. The tools write `replayed` anyway and flag the turn (a reading; question in F).
- *Proposed.* §3.2: "A replay MAY end with one `impersonate`, `quiet` or preview turn: the generation asked for after
  the path." Or exempt case traces in Annex A.

**R3-5. Checks whose scope over `prompt.messages` is unsaid, and a SHOULD that would be an error.** *Silence.* [N-5]
- *Sentence.* `continue_mismatch`: "the message list does not end with the `{continue}` origin, apart from a prefill
  before it"; `message_index`: "The `index` of each message is not its position in `messages`." §7: "Every finding is
  an error, except `state_drift` below S2 (§3.6), which is `info`." §3.7: "a validator SHOULD warn when `key_id` is
  `1a7d6d4517c9b9fa`".
- *Problem.* A native continue that appends a host nudge after the target (`{native}` last) fails `continue_mismatch`
  if the check applies to `prompt`. A validator that reports the test-key warning as a finding makes it an error.
- *Evidence.* Had our checker reported the test-key warning as a finding, both redacted Lantern documents (rp-core's
  and the published one) would fail. The tools keep it in a separate `warnings` list (R3-46) and do not apply
  `continue_mismatch` to `prompt` (readings).
- *Proposed.* `continue_mismatch`: "On a turn that records an assembly …" (or name the allowed `{native}` tail);
  `message_index`: "in `assembly.messages` or `prompt.messages`"; the warning shape of R3-46.

### A.2 The comparison reports the wrong class

**R3-6. Inputs that follow from the `target` decision.** *Contradiction.* [N-6; continues T3-16]
- *Sentence.* §2.3: `index` is "the target's position when there is a target"; `chat_length` counts "the history the
  generation reads", which excludes the target (Preset §8.2); "For a continue with a target whose commit stage is not
  `discarded`, `message_id` is the target". §6.1 keeps "`index`, `chat_length`, `generation`, `greeting_index`,
  `message_id`, `seed`, `requested_target`, `reply`" as turn Inputs and moves "Turn: `target`, `status`,
  `diagnostics`" to Decisions.
- *Problem.* T3-16 moved `target` to Decisions so that a wrong resolution shows as a disagreement. Three Inputs are
  computed from it, so the same mistake still stops at "inputs differ" (§6.2 step 3) and the decision is never
  reported. Nothing checks `target` against a non-null `requested_target`.
- *Evidence.* Text; the suite's continues all resolve the requested target, so no run separates the readings.
- *Proposed.* In §6.1, `index`, `chat_length` and `reply.message_id` are Decisions on `regenerate`, `swipe` and
  `continue` turns; when `requested_target` is absent from either trace, `target` compares as an input; `turn_inputs`
  adds "`requested_target` is not `null` and `target` differs from it" (care with per-swipe ids, §2.9). See also B.

**R3-7. A timeout on a message the budget then removes is an input the trace drops.** *Contradiction.* [N-7]
- *Sentence.* §2.5: "a chat message that the budget removed (Preset §8.3 runs after the prompt transforms) gives no
  record, no read and no `when_false` target." §1.1: "A replaying engine applies the recorded timeouts". §6.1 Inputs:
  "Recorded timeouts: each transform record with `reason: "timeout"` (by transform, effect and target)".
- *Problem.* The budget measures transformed texts, so a timeout on an old message changes its cost and so what is
  removed. The rule drops the only record of that input; the surviving `transform.timeout` diagnostic has no target.
  Two engines with different timeouts are then reported as disagreeing on `removed` and `messages`.
- *Evidence.* The premise is confirmed: transform records on removed messages are 0 B in all 768 measured documents
  (size run). The consequence is not measured: no case and no size run has a timeout. The critic's estimate stands as
  an estimate.
- *Proposed.* "A `timeout` skip is recorded on every target, including a chat message that the budget then removes;
  `removal_mismatch` exempts it." Or a `timeouts` list on the history removal item, an input.

**R3-8. §6.1 and §6.4 list `run.books` differently.** *Classification (consistency).* [N-8]
- *Sentence.* §3.7: "With `run.includes_keys: false`, … book names (`Book.name`) are redaction objects". §6.1 Inputs:
  "`run`: `preset`, `books`, `inputs`". §6.4: "`run.books` (by binding, digest and `settings`)".
- *Problem.* §6.1 makes the whole `books` member an input, `name` and `revision` included; §6.4 names the members it
  compares. Under §6.1 alone, a redacted `Book.name` with `method: "length"` is a run input that is not comparable, and
  by §6.2 step 3 ("not comparable … treated as under a differing input", our T3-14(c) wording) every turn follows. That
  changes nothing in practice: under `length`, two shareable assembly traces never compare their turns anyway, by
  design (`gen.speaker` and `R` are texts and turn inputs, C.1). The point is that the two lists should agree.
- *Evidence.* Text: case traces have no books.
- *Proposed.* §6.1: "`books` (by `binding`, `scope`, `digest`, `settings`, `entries` and `shadowed_by`; `name` and
  `revision` are informative)", and the same list in §6.4.

**R3-9. `Book.settings` has no names; producer-native codes are now compared.** *Classification.* [N-9; the part of
T3-23 not resolved]
- *Sentence.* §6.4: "`run.books` (by binding, digest and `settings`)"; Annex B: "diagnostics of MORS Lore and MORS
  Preset codes and turn `status` are compared too".
- *Problem.* Two lore producers with their own per-book setting names are "inputs differ" on every turn, which was
  T3-23's original failure. §6.1 compares every diagnostic except this spec's codes, so a producer's own codes (the
  Harbor Town example writes `placement.unbound_outlet` and `budget.overflowed`) are Decisions too, not only Lore's
  and Preset's as Annex B says.
- *Proposed.* Name the per-book settings §6.4 compares (Lore §3's), or compare only those; say that codes no MORS
  module defines are informative.

**R3-10. `inputs.chat` digests the host's storage form.** *Classification.* [N-10; the `chat` half of T3-29]
- *Sentence.* §2.2: "two hosts that keep one chat differently give different `chat` digests".
- *Problem.* As a run Input, it makes every turn "inputs differ" across hosts, so two engines on two hosts are never
  compared.
- *Proposed.* `inputs.chat` informative, or a digest over a defined form (the messages' ids, roles, stored texts and
  commits).

**R3-11. `run.settings`: unnamed SHOULD members, no `budget` shape, no per-turn change.** *Classification.* [N-11]
- *Sentence.* §3.4: "SHOULD hold the time zone used for date macros, how speakers are named in the scan buffer, and
  whether the chat's author's note and chat-bound books were read." §6.1: "the `run.settings` members that §3.4
  names". §2.5: `assembly.budget.limit` "equals `run.settings.context_limit`".
- *Problem.* The SHOULD members have no names, so they are Inputs or informative by reader; `budget` has no shape (a
  token count, a fraction and an entry count are all "the lore budget"); a session that changes a setting between turns
  cannot be written. The lore MUST (`window`, `budget`) has no §7 `records` clause, unlike the assembly's three.
- *Proposed.* Names (`time_zone`, `speaker_names`, `chat_author_note`, `chat_books`); `budget` in Lore §3's shape
  `{tokens, context_fraction, max_entries}`; an optional `turn.settings` over `run.settings`; a `records` clause for
  the lore pair.

**R3-12. A differing event input does not spread.** *Classification.* [N-12; the sub-point of T3-14 not resolved]
- *Sentence.* §6.2 step 3: "If a run input differs, every turn is reported so." §6.1 makes "the `ops` of a manual
  commit" and "the `before` and `edited` texts of an edit" Inputs.
- *Problem.* A different manual commit changes every later snapshot, and those turns are reported as disagreeing.
- *Proposed.* "If an event's input differs, every later turn and event of the same path is reported so."

**R3-13. Hiding is an input, but `hide` is optional.** *Classification.* [N-13]
- *Sentence.* §1.1 lists "the user's actions (stop, swipe choice, hiding, reprocess, manual commits, edits)"; §2.7:
  "Like `select_swipe`, a session recording SHOULD record it."
- *Problem.* A path trace cannot say why m5 left the history; compared with an engine that did not see the hide, the
  result is a disagreement in `blocks` and `messages`, not "inputs differ".
- *Proposed.* "A trace that claims `events` MUST record every `hide` that changes the history of a later turn it
  records"; or a per-turn `hidden` list of path ids (an input).

**R3-14. Machine- or engine-dependent skips in the wrong class.** *Classification.* [N-14]
- *Sentence.* Lore §6.2: a regex trigger over its time budget "doesn't match and is reported with
  `lore.regex_timeout` (warning)", a code with no `data` (Lore §6.8). Preset §10.4: "An engine MAY also skip a
  transform whose output exceeds a size limit, with `transform.timeout`."
- *Problem.* A lore regex timeout is a compared Decision, though §1.1 makes timeouts inputs, and the trace cannot say
  which trigger timed out. The output-size skip reports `transform.timeout`, so it may be recorded as an input
  `timeout` and hide an engine's own deterministic choice; `limit` is defined only for tag limits.
- *Proposed.* `lore.regex_timeout` carries `ref` and `data.trigger`, an input; a size skip is `reason: "limit"`.

**R3-15. Loose ends of the class table.** *Classification.* [N-15]
- *Sentence.* §6.1 Measured: "`units` (on messages, blocks, removals and deliveries)"; Informative: "the delivery
  records"; §6.4: delivery records "are not compared". §6.1 Decisions: "Turn: `target`, `status`, `diagnostics`", while
  §6.2 step 3 says "A turn that is `unavailable` in one trace and not in the other is reported as coverage, not as a
  disagreement." §6.1: "Every member of a trace is in one of four classes"; `format` and `version` are in none. §2.3:
  `swipe` is "the 0-based index of the swipe, for a message with swipes".
- *Problem.* `Delivery.units` is in two classes; turn `status` is a Decision that can never be reported as one;
  `format`/`version` are unclassed. A host that keeps a swipes array on every message writes `swipe: 0` on a `normal`
  reply, another writes none: "inputs differ" on every turn (the same for `{history, swipe?}`).
- *Proposed.* "the delivery records apart from `units`"; turn `status` and `format`/`version` as steering members; "On
  a host that keeps swipe indexes, `swipe` is written on every assistant message, `0` for the first".

### A.3 Wrong

**R3-16. The bound "by the window" is too broad.** *Wrong.* [N-16; also B]
- *Sentence.* §8: "The rules of §2.5 (one history removal item, transform records only on the messages that stay)
  bound a turn's size by the window, and summarising (§3.6) bounds accumulating state in shareable traces." CHANGELOG:
  "A turn's size is then bounded by the window." §3.6: "`chat` writes and the operations of commits, captures and
  manual commits are kept whole: they are what a state replay needs."
- *Problem.* Mainly the accumulator: §3.6 keeps `chat` writes and operations whole, so a growing value written by a
  template grows inside a window too, and "summarising (§3.6) bounds accumulating state in shareable traces" is false
  there. Then the size it means: §3.4 says "Four numbers name a size and are not interchangeable", and the bound comes
  from `run.settings.context_limit` (Preset §8.3), not from the context window in `run.settings`, which the assembly
  does not cut by. With no limit, the prompt is the whole chat, and a trace of that prompt grows with it; the sentence
  should say so rather than imply a bound. It holds only with a context limit smaller than the chat, growing state kept
  in variables, and `summarise_above` set.
- *Evidence (measured, C.3).* With a template accumulator (a `chat` list rewritten by a `set` every turn), each line
  is a ~116 B redaction object twice per turn (`assembly.writes`, `commit.commit.template`): +231 B per turn of chat at
  any window, 47.5 / 53.2 MB for 500 turns instead of 17.8 / 23.5 MB. With no limit (`context_limit: null`, as the
  Lantern example writes), the shareable turn grows by 416 B per turn of chat (hmac+s256; 240 B with `length`, 6.5 KB
  full), mostly the two redaction objects of each `{history}` message: 223 KB at t = 500 and 67.6 MB for 500 turns.
  Without `summarise_above` (a MAY, R3-18), state grows again: +92 B (one rumour per 5 replies) to +463 B (per reply).
  The readers' estimates, which the critic took, are close at t = 500 (no limit: 228 against 223.4 KB, ~68 against
  67.6 MB; accumulator: ~29 MB more per 500 turns, measured 29.7 MB) and high at t = 100 (66 against 57.1 KB); the
  other two terms (pick maps with computed keys, `state.replay` skips repeated after a preset change) are still
  estimates, not measured.
- *Proposed.* §8 and the CHANGELOG: "With a context limit, the rules of §2.5 (one history removal item, transform
  records only on the messages that stay) bound a turn's size by the window, and `summarise_above` (§3.6) bounds state
  kept in variables. A turn still grows with the chat when there is no limit or the window is never reached, and when a
  growing value is written by a `chat` write or an operation, which §3.6 keeps whole." (The bound is the context
  limit, `run.settings.context_limit`; see §3.4's four sizes.)

### A.4 Contradictions

**R3-18. Summarising: a MAY, two forms for one string, unsettled scope and units.** *Contradiction.* [N-18; also B]
- *Sentence.* §3.6: "A trace MAY summarise a value whose RFC 8785 form is longer than `run.summarise_above` UTF-8
  bytes (Preset §15). A summarised value is one redaction object (§3.7) over its RFC 8785 form, whatever its type";
  "Summarising applies to the values of reads, to `turn` writes and to the variable values of states"; "reports it as
  skipped (§6.3, §7)". §3.7: "`length` is the text's length in UTF-16 code units". The PR body: "Redaction rules are
  now exact enough that two engines give the same shareable trace."
- *Problem.* (a) With the same threshold, one producer summarises a value and another keeps it, so two shareable
  traces differ. (b) A summarised string (its RFC 8785 form, quotes included) and the same string redacted as a text
  have different `length` and digest, and §6.3's "They differ when their lengths differ" then reports two traces of one
value as different when one summarised it and the other did not; §6.3 does not say how a summarised object compares
with a per-string one. (c) Pick values, `Commit.picks`, a `manual` event's `before`/`after` and
  `staged` are not settled. (d) The threshold is in UTF-8 bytes, `length` in UTF-16 units, and the text does not say
  whether it is measured before or after redaction. (e) §6.3 has "not comparable", not "skipped". (f) A full trace that
  summarises without `run.redaction` gets length-only objects that never compare equal.
- *Evidence.* (b) is confirmed by a probe: a 1 190-unit `chat` write is a text object of length 1 190 in `writes` and a
  summary of length 1 192 in `staged` and `state_after`, two digests for one text. Our checker, applying §6.3's "They
  differ when their lengths differ", rejected this correct trace with `staged_mismatch`; a checker cannot tell the
  summary from a redacted text, so §3.6's "reports it as skipped" cannot be followed from the objects alone. Since the
  review our tools skip such a pair (and the comparator reports it not comparable) when the lengths differ by two or
  more under `summarise_above`: a heuristic of ours, not the text's. In the 89 cases only `tinker-logic-01` summarises
  (2 read values of 295 B): 81/81 valid, 0 findings. On (d), the size tool's mapper check shows that summarising from
  the full value and then redacting, and redacting and then summarising by the full value's length, give the same bytes,
  so the order does not matter once the threshold is measured on the full value; the unit question stands. The size runs
  show the MAY carries the window bound (R3-16).
- *Proposed.* "When `summarise_above` is present, a producer summarises every value of the listed kinds whose RFC 8785
  form is longer than it, measured on the full value, and no other value." Define the string form (a string is
  summarised as its RFC 8785 form, or never: either, but one). List the kinds: "read values, `turn` write values, and
  the values in a state's `chat`; pick values, `Commit.picks` and `manual` values are not summarised" (or include
  them). In §3.6, "reports it as not comparable (§6.3) or skipped (§7)". Summarised values compare only by digest.

**R3-19. `prompt` origins are enforced nowhere.** *Contradiction.* [N-19]
- *Sentence.* §2.5: "It uses the origins `{history}`, `{lore}`, `{depth_prompt}` and `{continue}` where they apply,
  and `{native, lore?}` for any other source"; `origin_mismatch` applies "In an assembly".
- *Problem.* The schema has one `Origin` for both lists: `{native}` validates in `assembly.messages` (and passes
  `origin_mismatch` if a block lists it), `{block}`, `{examples}` and `{channel}` validate in `prompt.messages`.
- *Evidence.* Schema probes (`tools/trace03/schema-probes.ts`): both accepted.
- *Proposed.* Schema: `Prompt.messages` origins limited to the five kinds, `Assembly.messages` without `native`; or a
  §7 clause. Decide `{channel}` for agent hosts first.

**R3-20. The rule "never claimed together" against a session that switches between a native and a MORS preset.**
*Contradiction.* [N-20; also B]
- *Sentence.* §2.1: "`prompt` and `assembly` are never claimed together." §2.3 `turn.preset`: "when it differs from
  `run.preset` (a recorded session that changed presets)".
- *Problem.* The rule is per document, the schema's per turn. A recorded session that changes from a native preset to
  a MORS one cannot be one document, though `turn.preset` exists for preset changes.
- *Proposed.* Either both kinds with one per turn (coverage handles it in §6.2), or say such a session is two
  documents.

**R3-21. An unavailable turn may carry `prompt`.** *Contradiction.* [N-21]
- *Sentence.* §3.2: an unavailable turn has "no `assembly` or `commit`".
- *Problem.* The schema's branch forbids those two only; a `prompt` on an unavailable turn validates.
- *Proposed.* "no `assembly`, `prompt` or `commit`", in the text and the schema. Do not add `minItems: 1` to the
  diagnostics there (it would narrow 0.2); a §7 clause can ask for the diagnostic.

**R3-22. The strict-extension wording.** *Contradiction.* [N-22, with N-35 folded in]
- *Sentence.* Annex B: "A 0.2 document becomes a schema-valid 0.3 document by changing it." The front matter adds
  "(unless it writes a zero-padded seed or an empty `message_id`, which 0.3 rejects)". CHANGELOG: "The lore part keeps
  its comparison", and "`tools/validate.py` checks the 0.2 examples that way".
- *Problem.* (a) Annex B's first bullet does not point to its seeds bullet below, which carries the qualification. (b)
  The typed `run.settings` members are a third narrowing: `"context_limit": "8k"` is valid 0.2 and invalid 0.3. (c) A
  21-digit seed (weak: 0.2 says u64). (d) 0.3 rules that a §7 check does find in 0.2 documents are not listed: strings
  in informative `data` under `includes_text: false`, `policy_notes.detail`, diagnostic placement, the normative
  `binding` of `import.*`. (e) The T3-21 residue: §6.4 says `fired_empty` covers a transform-emptied entry "which 0.2
  could not record", but 0.2 could record it as `dropped`, so the meaning narrows. (f) The CHANGELOG's "The lore part
  keeps its comparison" understates §6.4 and the diagnostics now compared, and it lacks the typed settings of (b); Annex
  B understates which diagnostics are compared (R3-9).
- *Proposed.* Annex B bullet 1: "… by changing it, apart from the schema rules below (seeds, `message_id`)"; add the
  typed settings to both places; a list "Rules new in 0.3 that a check finds in a 0.2 document".

**R3-23. Harbor Town as a 0.3 example.** *Contradiction.* [N-23]
- *Sentence.* Front matter: "the 0.2 lore example, unchanged except for `version`". CHANGELOG, under Trace 0.3:
  "Trace 0.2 example: `run.settings` gains `window` (8192)". §2.8: "`run.diagnostics`: `replay.simulated_seed`".
- *Problem.* The file still says `"version": "0.2"`, and it did change (`window`), logged under Trace 0.3 rather than
  Trace 0.2. As a 0.3 example it puts `replay.simulated_seed` on the turn, lacks the normative `binding` of
  `import.book_setting_ignored`, and its `message` quotes a setting value under `includes_text: false`.
- *Proposed.* "the 0.2 example, which validates as 0.3 once `version` changes; it predates the 0.3 placement and
  message rules", or a corrected 0.3 copy; log the `window` change under Trace 0.2.

**R3-24. `reasoning`: the replayable list, continues, two encodings of "none".** *Contradiction.* [N-24]
- *Sentence.* §3.7: "`run.replayable: true` promises that every model output (`R`, agents' requests and answers,
  recorded timeouts and failures) is present in full". §2.6: `reasoning` is "the reasoning part of the reply (Preset
  §10.1), or `null` when the model returned none". Annex A: "`reply.reasoning` → `turn.commit.reasoning.R`".
- *Problem.* (a) `reasoning.R` is not named in the list (editorial for most readers). (b) On a continue with a
  target, is `reasoning.R` this generation's and `stored` the whole? (c) `reasoning: null` and `{R: null, stored:
  null, display: null}` both validate; a `discarded` stage does not force reasoning's `stored`/`display` to `null`;
  Annex A maps a `null` reasoning to `reasoning.R` while the example writes `reasoning: null`.
- *Evidence.* The tools write `null` when the reply has none, `{R, stored, display}` otherwise, and exempt
  `reasoning.R` from redaction under `replayable` like `R` (a reading).
- *Proposed.* "(`R`, `reasoning.R`, agents' requests and answers, …)"; "for a continue with a target, `reasoning.R` is
  this generation's, `stored` and `display` the target's whole reasoning after it"; inside the object `R` is not
  `null`; Annex A "`null` → `reasoning: null`".

**R3-25. `unmatched` wording.** *Contradiction.* [N-25; continues T3-47, T3-51]
- *Sentence.* §2.5: `unmatched` lists transforms "whose `when` was truthy (or absent) for at least one target (in the
  assembly, a target that is in `messages`) and which has no record for that effect in the stage: the rule ran and
  never matched." A record needs a transform that "is valid and passed the filters of Preset §10.2".
- *Problem.* (a) The revision dropped the condition that the transform is valid and passed the filters: a disabled
  transform without `when` is listed literally. (b) "never matched" is false for a rule that matched only removed
  messages. (c) "(in the assembly, a target that is in `messages`)" leaves out lore entries, and a `fired_empty` entry
  is in no message.
- *Proposed.* "for every transform and effect of the stage that is valid, passed the filters, and whose `when` was
  truthy (or absent) for at least one recorded target, and which has no record …: the rule ran and matched no recorded
  target"; and "the lore entries the lore engine placed, and the chat messages that are in `messages`".

**R3-26. `reply.id` on a continue; `engine` → `producer.implements`.** *Contradiction.* [N-26]
- *Sentence.* §2.9: "A case runner names the generated message by the case's `reply.id`, else `"reply"`
  (`tests/FORMAT.md`)." Annex A: "`reply.id` → `turn.reply.message_id` (`"reply"` when absent)". FORMAT adds "(for a
  continue with a target, the target's id, MORS Trace 0.3 §2.3)". Annex A: "`engine` → `run.settings` and
  `producer.implements`".
- *Problem.* A runner that reads only Annex A writes `"reply"` on the six `ledger-continue*` cases and fails
  `continue_mismatch`. FORMAT does not say what a continue case that gives another `reply.id` means. A case's
  `engine.state_level` is the level the case runs at, not the engine's claim.
- *Evidence.* rp-core's mapper follows §2.3 (the target on a continue with a target and a stage that is not
  discarded) and passes all six.
- *Proposed.* Annex A and both CHANGELOG lines: "… else `"reply"`; on a continue with a target, the target's id
  (§2.3)"; Annex A: "`engine` → `run.settings`", without `producer.implements`.

**R3-27. FORMAT against §6.3 and Annex A.** *Contradiction.* [N-27]
- *Sentence.* FORMAT: "A member listed both flat and under `turn` is a case error." Annex A: "(a case lists `role`
  and `content`; `origin` under `expect.turn`)". FORMAT: "`blocks` compares the listed blocks by id."; §6.3: "two
  blocks that share an id are told apart by their place".
- *Problem.* To expect an origin, a case lists `turn.assembly.messages`, the same member as the flat `messages`: FORMAT
  forbids the split Annex A describes. A case cannot select one of two blocks with one id.
- *Evidence.* Latent: `gate-invalid-01` has two blocks `main` but lists no blocks; 0 of 89 cases use `expect.turn`.
- *Proposed.* "a field listed both flat and under `turn`", items aligned by index; FORMAT blocks "by id, and blocks
  that share an id in document order".

**R3-28. §3.3's "`data.cause` names `state`" has no home.** *Contradiction.* [N-28]
- *Sentence.* §3.3: "A recorded commit that no longer applies is skipped (`state.replay`), and `data.cause` names
  `state`. If the recomputed delivered set differs from the stored one, emit `trace.inputs_changed` with `data.cause`
  (`preset`, `book:<binding>`, `window`, `history`, `model`)."
- *Problem.* `state.replay` has no `cause` (Preset §14), and `state` is not in `trace.inputs_changed`'s list; the
  trigger is lore-only, so a recomputed assembly whose messages change emits nothing. Also: the normative `data` of
  this spec's codes is never compared (say what it is for); `state.level` and `replay.agent_unavailable` have no
  place in §2.8; the `0x` seed conversion is missing from Annex A's `seed` row.
- *Proposed.* "… is skipped (`state.replay`), and the turn's `trace.inputs_changed` names `state` among its causes. If
  the recomputed delivered set, the message list or the commit differs …, emit `trace.inputs_changed` with one or more
  of `preset`, `book:<binding>`, `window`, `history`, `model`, `state`."

**R3-29. `prompt.messages` before or after provider adaptation.** *Contradiction (small).* [N-29]
- *Sentence.* §2.4: `Delivery.message` "indexes the producer's own message list before provider adaptation".
- *Problem.* Nothing ties `prompt.messages` to that list, so a native producer may index one list and record another.
- *Proposed.* "`prompt.messages` is the list before provider adaptation, the one `Delivery.message` indexes."

**R3-30. Preview by `generation`.** *Contradiction.* [N-30]
- *Sentence.* §2.1 row `commit`: "not on `preview` turns"; §7 `records`: "a turn whose mode is `preview` has a
  `commit` stage"; §2.3: "on a turn whose `generation` is `preview`, it is the type the preview simulates".
- *Problem.* A `generation: "preview"` turn with a commit passes; `turn.gen` has no `type`, so the simulated type is
  recorded nowhere; `turn_inputs` does not place `preview` among the generations without a target.
- *Evidence.* The tools skip the target check on a preview turn rather than judge it (a reading).
- *Proposed.* "or whose `generation` is `preview`" in `records`; an optional `gen.type` written only then; `preview`
  named in `turn_inputs`.

**R3-41. Ids in informative `data`, and known-plaintext digests.** *Contradiction (moved here from A.5 after
review; a new channel beside our kind 2).* [N-41]
- *Sentence.* §3.7's list of texts names "the strings of non-normative diagnostic `data`", every string, so ids too;
  the same section says "Ids stay: preset ids, variable names, pick keys, option ids …". §3.7: "a stored selection that
  is not a declared value is a text, and so is a choice value elsewhere (copied into a variable)"; §2.8: "Informative
  `data` members follow §3.7: one that holds a text is a redaction object or is left out."
- *Problem.* Is an id in informative `data` a text? The letter of the first sentence says yes, against "Ids stay", and
  a redacted id or value equal to one that stays plain elsewhere publishes its digest under the user's key; "What still
  leaks" does not list it. Our T3-62 proposed "non-normative `data` strings follow §3.7", which would have kept ids
  plain; the draft went further. The copied-choice-value pair follows from our own T3-58 member rule.
- *Evidence.* Shareable form of the 81 runnable cases: 19 known-plaintext pairs in 5 cases, all from informative
  diagnostic `data` (option values and ids, a transform id, `"patch"`), each a string the first sentence makes a text
  and "Ids stay" would keep. Probe: a copied choice value is digested 6 times next to its plain form in `options`. (The
  wider scan's 55 plain strings equal to a redacted text are in C.4.)
- *Proposed.* "the strings of non-normative diagnostic `data`, apart from ids"; and a "What still leaks" bullet: "a text
  equal to a value that stays plain elsewhere (a choice value copied into a variable) has a digest anyone can match to
  that value", with "a producer SHOULD leave such an informative `data` member out".

### A.5 Silences and check gaps

**R3-31. Absent case members in `run.inputs`.** *Silence.* [N-31]
- *Sentence.* §2.2: "(a value passed as `null` is digested as `null`)"; FORMAT for `author_note`: "Absent: `null`."
- *Problem.* For a case that leaves out `memory`, `channels`, `group`, `lore` or `global`, a runner writes the digest
  of `null` or no entry; two runners then differ in a run Input.
- *Evidence.* All 89 cases give all of them (`group` as `null` in all 89), so the tools' reading (an absent member is
  digested as `null`, extending FORMAT's rule) never fires on them. It adds one guessable digest per absent member
  (R3-41 and C.4: 400 of 729 digests are of `{}`, `null` or `""`).
- *Proposed.* Annex A: "a case member that is absent is digested as `null`" (or "is not written").

**R3-32. `expect.turn` and a runner that cannot compare it.** *Silence.* [N-32]
- *Sentence.* FORMAT: "`turn` (optional): a part of a MORS Trace 0.3 turn"; compare "A case without `expect` is not a
  test (a runner reports it as skipped and must not count it as passed)."
- *Problem.* Nothing says that a runner that cannot compare `turn` reports the case as not run; a runner that ignores
  unknown members passes it.
- *Evidence.* rp-core's `compareCase` alone returns no failure for a synthetic case with only `expect.turn` (the
  silent pass); the suite now lists such cases as not run. 0 of 89 cases use it, so origins, reads, transform lists
  and `units` have no fixture.
- *Proposed.* "A runner that cannot compare `turn` reports the case as not run and must not count it as passed."

**R3-33. The `prompt` kind's companions.** *Silence.* [N-33]
- *Sentence.* §2.5 Native prompts (whole paragraph); §2.1: "A kind with a dot needs the kind before the dot".
- *Problem.* Unsaid: the message shape for tool roles, reasoning blocks and several requests per generation; whether
  `target` is required; `units`, `removed` and named inputs for native prompt settings; whether a `prompt` trace (or
  one without `assembly`) may claim `commit`, whose checks presuppose a preset; that `prompt` and `assembly` are never
  compared; the stage model (§1.1) and §2.8 do not name `prompt`.
- *Proposed.* "`commit` and its kinds need `assembly`" (or the native commit's shape and the checks that do not
  apply); "A `prompt` and an `assembly` are not compared"; name `prompt` in §1.1 and §2.8.

**R3-34. `turn.preset`: a part or a turn input?** *Silence.* [N-34]
- *Sentence.* §3.1: "MUST NOT write a part of a kind it does not claim (turn inputs aside, §2.1)"; §2.1 lists "`seed`,
  `target`, `reply`, `gen`, `clock`, `model` and `selections`".
- *Proposed.* Add `preset` to §2.1's list of turn members (§2.1 already says "`requested_target` is optional (§2.3)";
  it could be named among the members allowed without a kind too).

**R3-35.** Folded into R3-22 (e).

**R3-36. `info` coverage and §2.11.** *Silence.* [N-36; the part of T3-55 not resolved]
- *Sentence.* §2.10: "`info` on a record (every type of §2 that a trace lists, apart from values: `Op`, `Pos`, `Range`,
  `Ref`, `Target`, `Anchor`, `State`, `Text`)"; §2.11: "The schema checks only their JSON type". CHANGELOG: "`info` on
  decisions, deliveries, commits and every event"; Annex B: "`Decision` and `Delivery` gain `info` (§2.10)".
- *Problem.* `Unmatched` (new in this revision), `Book`, `Diagnostic`, `Producer`, `Origin` and the `agent_run` event
  have no `info` and are not excepted; the CHANGELOG and Annex B lines are stale. `reply.number` is `integer ≥ 1` in
  the schema, `{channel}` and `Diagnostic.agent` have `minLength: 1`: more than "only their JSON type".
- *Proposed.* `info` on `Unmatched` and `agent_run`; `Book`, `Producer`, `Diagnostic`, `Origin` added to the exception
  list (or given `info`); §2.11 "checks their JSON type and, for `reply.number`, a minimum of 1".

**R3-37. Check gaps the schema or §7 could close.** *Silence.* [N-37]
- *Problem.* Each passes the schema and §7 today (schema probes): a transform record whose stage, effect, target and
  input do not fit (a `display` record in the assembly); capture invariants (`ran: false` with matches, `ops` with
  `no_match`, an inverted range: the brief's "`s <= e`" is only in the draft's validator, which is not in the
  repository); `keys` count against `[?]`; a redaction object without a digest under `hmac-sha256`, and `key_id`
  optional there; `capture_error` `match`/`op` presence; the lore part's iff rules (`pass`/`matched_keys`, `group` only
  on `group_lost`; as §7, to keep 0.2 valid); `events: []`; `Turn.target` and `manual.message_id` without
  `minLength: 1`. With ajv `strict: true` the schema still does not compile; the first error is `strict mode: missing
  type "array" for keyword "contains" at
  "https://mors-rp.org/schemas/trace/0.3/schema.json#/allOf/0/if/properties/records/not" (strictTypes)`. Under
  `strict: "log"` ajv logs 83 warnings (72 strictRequired, 11 strictTypes; 72 distinct messages); the 11 strictTypes
  can be fixed inside the schema.
- *Proposed.* Per-stage transform record definitions; the capture clauses; "a read's `keys` does not have one item per
  `[?]`"; "a redaction object has no digest while the method is `hmac-sha256`"; `type: "array"` beside each
  `contains`.

**R3-53. `commit_mismatch` cannot see a continue target's template part.** *Check gap (new, from the suite run).*
- *Sentence.* §7 `commit_mismatch`: "(for a continue with a target: the target's template part followed by them, so
  the list ends with them, Preset §9.4)".
- *Problem.* The check tests only the suffix; the target's own part is in no member of the turn.
- *Evidence.* In the 5 continue cases whose commit has a template (none stages new writes), dropping one op of the
  target's template part gives no finding; the same fault on the 8 other committed cases with a template is caught.
- *Proposed.* "with the input files: for a continue with a target, the part before the new writes is the target's
  template part".

**R3-54. A pick key built from chat text undoes the read-key and message redaction.** *Silence (new, from the
privacy run).*
- *Sentence.* §3.7 What still leaks: "a pick key that a template built from chat text stays, because keys are ids".
  §2.5: "a computed member whose key is a string is written `[?]` in `path`, and the read carries `keys`".
- *Problem.* The leak is disclosed, but its reach is not: the key is equal to texts that other rules redact in the
  same document, and so it publishes them next to their digests.
- *Evidence.* An original probe with `pick([...], history.last_user)`: the user's message stays plain in the pick
  key in `picks`, `staged.picks`, `commit.picks`, `state_after.picks` and the held-pick read, while the same text is a
  redaction object in the message's `content`, in two `history.last_user` reads and in a `[?]` key: three
  known-plaintext pairs in one document.
- *Proposed.* Add to the bullet "and with it every text in the trace that equals the key", or redact pick keys that
  are not literals in the preset.

**R3-38. Commit-stage record order.** *Silence.* [N-38]
- *Sentence.* §2.5: "Records are ordered by target, then by transform in document order. … In the commit stage and in
  events, the `stored` effect comes before `display`, and on one target input `assistant` comes before `reasoning`."
  "`unmatched` lists, in document order, `{transform, effect}`".
- *Problem.* For commit-stage records, the three keys (document order, effect, input) are not ranked; the example
  implies effect beats document order. A transform listed in `unmatched` for both effects is not ordered. (`when_false`
  is settled: "Items are in document order of their transforms; in the commit stage, the `stored` items come before
  the `display` items".)
- *Evidence.* The tools take effect, then input, then document order, and `stored` before `display` in `unmatched`
  (readings; 3 case traces carry the `unmatched` reading).
- *Proposed.* "In the commit stage: by effect, then input, then transform in document order"; for `unmatched`, a
  transform listed for both effects gives `stored` first, as `when_false` does.

**R3-39. The `$redacted` escape in full traces.** *Silence.* [N-39]
- *Sentence.* §3.7: "A recorded value that is a map with the single member `$redacted` is always written as a
  redaction object of its RFC 8785 form"; "Without `run.redaction`, the method is `length`."
- *Problem.* In a full trace without a key the value is lost (length only), also as an operation value that a replay
  needs.
- *Evidence.* An original probe with such a recorded value: the full form keeps only `{length: 26}`, and a state
  check fed from the case files sees a redaction-shaped value of length 3 where the trace holds the escape: a false
  `state_drift` in our tool (documented, not fixed).
- *Proposed.* "A replayable trace MUST NOT escape a value; a full trace escapes with a digest when it has a key", or
  an escape that keeps the value (`{"$value": …}`).

**R3-40. Bare `gen`, `model` and `time` reads.** *Silence.* [N-40]
- *Sentence.* §3.7: "A read of `gen.type`, `gen.group`, `model.*` or `time.*` repeats a turn input that stays plain
  (`generation`, `gen.group`, `model`, `clock`) and stays plain too"; "A read of `gen.speaker` is a text"; §2.5: "A
  bare root is its name (`char`)."
- *Problem.* A bare `gen` read holds `speaker`. Our mapper first kept bare roots plain, and the shareable trace
  printed the speaker's name next to the redaction object of `turn.gen.speaker`; the check missed it for the same
  reason. Fixed in the tools (`ebe36e8`).
- *Proposed.* "A bare `model` or `time` read stays plain; a bare `gen` read holds `speaker` and is a value (a map,
  redacted whole)."

**R3-42. Multi-choice values.** *Silence.* [N-42; residue of T3-58]
- *Sentence.* §3.7: "in `options` and `selections` when the value is one of the option's declared values, and in a
  read whose path starts at `opt.<a choice option>`".
- *Problem.* A multi-choice value is a list of declared values: plain whole, or per item? The example keeps `muses`
  plain.
- *Proposed.* "A list of declared values stays plain, item by item."

**R3-43. `includes_keys` edges and further disclosures.** *Silence.* [N-43]
- *Sentence.* §3.7: "Outlet names and labels are the author's ids and stay"; §2.5: "`native` is the producer's own
  label for that source"; §3.7: "MUST NOT write texts or values in `info`, `extensions` or `policy_notes.detail`";
  §2.10: `info` holds "timings, provider token counts, the model that answered".
- *Problem.* With `includes_text: true` and `includes_keys: false`, `message`, `policy_notes.detail` and `info` may
  still quote keys and book names; `Anchor.label` is undefined; with the book in hand, `via: "key"` and the length of
  `matched_keys` reveal the key; `origin.native` is neither a text nor an id; a duration is a "value" under the MUST
  NOT; `model.id` is plain and unlisted (a private fine-tune's name).
- *Evidence.* `model.id` plain in 81/81 shareable case traces; the mapper writes no values in `info` or
  `extensions`.
- *Proposed.* "With `includes_keys: false`, `message`, `policy_notes.detail` and `info` quote no book string";
  "`origin.native` is an id when the label is fixed by the producer, else a text"; "texts or recorded values";
  `model.id` in the clock bullet.

**R3-44. §7 `records` "another of its inputs" is stale.** *Silence (editorial).* [N-44]
- *Sentence.* §7 `records`: "a turn that records an `assembly` lacks `selections` or another of its inputs (§2.1,
  §2.3)".
- *Problem.* Since `target` is a Decision, "its inputs" would require `requested_target` (optional) and not `target`.
- *Proposed.* "lacks one of `seed`, `target`, `gen`, `clock`, `model` and `selections` (§2.1)".

**R3-45. The redacted example against §3.7.** *Silence.* [N-45]
- *Sentence.* §3.7: "The key never appears in a trace."; "What a bug report can carry": "and `summarise_above` (256 is
  enough for the common reports)".
- *Problem.* The redacted example's `extensions` spells the test key out (narrow, literal); it writes no
  `summarise_above`, which changes no value there.
- *Proposed.* Move the note out of the document, or let the sentence except the published test key; add
  `"summarise_above": 256`.

**R3-46. The test-key warning has no reporting shape.** *Silence.* [N-46]
- *Sentence.* §3.7: "a validator SHOULD warn when `key_id` is `1a7d6d4517c9b9fa`"; §7: "Every finding is an error,
  except `state_drift` below S2".
- *Problem.* No code, check name or severity; reported as a finding, it fails the published example (R3-5).
- *Evidence.* The tools print it in a separate `warnings` list on all 81 redacted case traces and both Lantern
  redacted documents (a reading).
- *Proposed.* "`trace.invalid` with check `test_key` and severity `warning`", named as the second exception in §7.

**R3-47. The rule "the last one recorded for it" ignores `select_swipe`.** *Silence.* [N-47]
- *Sentence.* §3.6: "From the trace, a message's commit is the last one recorded for it before the turn, in `seq`
  order".
- *Problem.* On a host without per-swipe ids, the active swipe decides which commit holds. The sentence is close to our
  own T3-4 wording ("A checker uses each message's commit as last recorded").
- *Proposed.* "… the last one recorded for its active swipe".

**R3-48. The prefill half of T3-6 left without an open question.** *Silence.* [N-48] See F.

### A.6 Editorial

**R3-4. Annex A's diagnostics row and this spec's codes.** *Clarity (moved here from A.1 after review).* [N-4]
§6.5 has a runner compare "by the rules of this section", and §6.1 makes "diagnostics of the codes this spec defines"
informative, so §6.2 step 4 drops a `replay.simulated_seed` and a case is not failed by it; Annex A, which maps the case
`seed` to `turn.seed` (a stored seed, so the code does not arise), and FORMAT's "no extra diagnostic is allowed" read
alone suggest otherwise. rp-core's runner writes none, as the Lantern example does (`run.diagnostics: []`). Proposed:
Annex A's diagnostics row "the union …, leaving out this spec's codes (§6.1)"; optional wording: "a case's seed is a
stored seed".

**R3-17. A recomputed turn "keeps the recorded … target".** *Editorial (moved here from A.3 after review).* [N-17]
§3.3: "With an assembly, a recomputed turn also keeps the recorded clock, selections and target." `target` is now a
Decision (§6.1) and `requested_target` the input. Recomputed decisions use "**today's** book, preset, window and
model caps", none of which target resolution (Preset §8.2: the host's request and the chat) depends on, so keeping the
recorded target and resolving it again give the same result for a correct engine. Proposed: "… keeps the recorded clock,
selections and `requested_target` (and so resolves the same `target`)."

**R3-49. Small wording.** [N-49] "dropped" in two senses (Preset §6.3 against §1.2 "`dropped`: the entry was placed,
but its text did not survive request assembly"); §2.6 `ranges` "for a continue" not scoped "with a target";
`continue_mismatch`'s "apart from a prefill before it" adds nothing once the list must end with the origin; §6.3
`commit` lacks "leaf by leaf"; the schema's `Target.message` description "A history message id." (a reply target too);
§2.5 "(a preset has one examples block, Preset §5)" against Preset §5 "at most one history block and at most one
examples block".

**R3-50. Versioning and citations.** [N-50] Two different Preset texts are both "Revision 7" (`eb362de`, `d2088bd`);
the §8.3 range sentence ("removed history messages, always the oldest, as one range") has no Preset revision entry;
`tests/README.md` names `main`'s hashes; "Revision 7 changes no expectation" holds for outcomes (the README says the
seven budget cases now list one `removed` range), but the shape change fails a revision 6 runner in those 7 cases (our
engine gives 82/89 unfolded); normative Lore §6.9 and FORMAT cite the Trace 0.3
draft; the Preset and Lore headers name only Trace 0.2 as companion.

**R3-51. The §5 row "capture `no_match` with `ran: true`".** [N-51] Its wording ("the model didn't write «[MOOD: …]»
this time") also fires on a matching failure (§2.6: a capture whose matching failed "lists no matches"). Proposed: add
"(not after a matching failure: see `capture_error`)".

**R3-52. Small remainders.** [N-52] §2.5's intro list ("This spec adds only what Preset §15 asks for beyond the case
shapes") misses `index`, `visibility` and `info`; §3.6 "else the engine's claim" is reachable only on commit-only
traces; FORMAT has no `state_level` default; `records: []` for a refused preset is unsaid (our tools write it); Preset
Annex B is silent on an examples dialogue left empty; the lore part grows with the book, not the window (measured flat
in t: C.3). The snapshot-by-reference reason is in B.

## B. Where we disagree with the editor's decisions, and where we agree

The brief asks us to say so plainly. These are drafts, and so are our objections.

**We disagree: "bounded by the window" (R3-16).** The three size rules do what they were meant to do, and we measured
it: with a context limit below the chat, the shareable turn is flat from the moment the window fills (C.3). But §8
and the CHANGELOG state the bound without its conditions. Where it is wrong is a preset that keeps a growing list in a
`chat` variable written by a template: §3.6 keeps `chat` writes and operations whole, so the value grows inside any
window (+231 B per turn of chat, 47.5–53.2 MB for 500 turns), and "summarising (§3.6) bounds accumulating state" does
not hold there. The no-limit case (a host with no limit, or a long-context model whose window the chat never fills:
+416 B per turn of chat, 67.6 MB) is what the Lantern example itself writes (`context_limit: null`); there the prompt
is the whole chat and the trace grows with it, so the sentence must say which size bounds it (§3.4's four sizes: the
context limit). We ask for the conditions in the sentence (R3-16's proposal), not for a new rule; a later version may
summarise `chat` write values in traces that are not replayable.

**We disagree: summarising as a MAY (R3-18).** `summarise_above` is what bounds accumulating state in the shareable form
(without it: +92 to +463 B per turn of chat), the brief records the decision "Shareable traces summarise large values
(`summarise_above`)", and the PR body promises that two engines give the same shareable trace. A MAY per value breaks
that promise as soon as one value is above the threshold, and the string form is undefined (a probe shows two digests
for one text, and a checker that follows §6.3's length rule rejects the correct trace). With `summarise_above` present,
summarising should be a MUST for the listed kinds, measured on the full value, with one form for strings.

**We disagree: members that follow from `target` stay Inputs (R3-6).** Moving `target` to Decisions was right; but
`index`, `chat_length` and a continue's `reply.message_id` are computed from it, so a wrong resolution still stops at
"inputs differ" and the decision T3-16 wanted to show is never reported. They should follow `target` on the
generations that have one.

**We ask: "never claimed together" (R3-20).** Is a recorded session that switches between a native preset and a MORS
preset meant to be two documents? If yes, please say so; if no, `prompt` and `assembly` could be claimed together
with one per turn, as `turn.preset` already allows a preset change.

**A note on a reason (R3-52).** We agree with deferring a `snapshot` by reference to 0.4. The brief's reason
("snapshot by reference would hide the S1 drift that D7 chose to show") holds against an unconditional reference;
our rule (c) was conditional (a snapshot left out only when it equals the derived state, so a turn that drifts is
written whole and `state_drift` still fires on it). "D7" is defined nowhere in the Trace files. The numbers alone
justify the deferral: after `summarise_above` the shareable snapshot and `state_after` are about 0.8 KB of a 20–32 KB
turn (C.3).

**We agree:**
- the history a budget removes as one range item, in the trace and in FORMAT (measured: one 54–56 B item instead of
  28.6 KB at t = 500);
- transform records, reads and `when_false` targets only on kept messages (measured: 0 B on removed messages in all
  768 documents; the tidy transform now adds a flat 4.5–20 KB per turn instead of growing);
- `includes_keys`, default `true` so 0.2 documents are unaffected, and our own second option for T3-61; its cost is
  real (the shareable lore part grows from 8.9 to 15.4 KB per turn on a private chat, C.3) and worth it;
- the `prompt` kind for engines that do not run MORS presets, which our first notes asked for (section C there); the
  gaps are R3-19 and R3-33;
- the redaction construction as text (T3-57): three independent recomputations agree with the example;
- deferring the text pool, `{history}` content by reference and a JSON Lines transport to 0.4;
- the editor's other declines and deferrals in the appendix, each accepted in D.

## C. Brief §1: the experiments

All runs use rp-core's case runner (engine unchanged) through the mapper, checker and comparator of `tools/trace03/` at
`ebe36e8` (re-run after the review fixes, with the same results: C.1's comparisons and checks, the suite, the injected
faults, the privacy scan and a size spot check), with the schema of `aba2f60` read by path (ajv 8.18.0, `ajv/dist/2020`,
`strict: false`). The shareable form is §3.7's bug-report form: `includes_text`, `includes_titles` and `includes_keys`
false, `narrator: "omitted"`, `replayable: false`, HMAC-SHA256 under the published test key, `summarise_above: 256`
where said.

### C.1 Lantern

**Strict run against `lantern-turn.json`.** Strict means only what the case gives under Annex A; one placeholder
remains (`turn.id`). Coverage: both claim `assembly`, `assembly.reads`, `assembly.transforms`, `commit`,
`commit.reads` and `commit.transforms`; `coverage.not_compared` is empty. The comparison finds 0 input differences, 0
decision differences and 0 not comparable; the wholes `options`, `snapshot`, `staged`, `commit` and `state_after` are
equal; there is no first divergence. A structural diff of every member, informative ones included (`extensions` left
out), leaves 4 differences, none a fault:

| Member | rp-core | Example | Why it is not a fault |
|---|---|---|---|
| `producer.name` | `rp-core` | `example-runner` | §6.1 Informative: "`$schema`, `producer`, `extensions`" |
| `producer.version` | `0.1.0` | `illustrative` | the same |
| `producer.implements.preset.library_only` | `true` | absent | rp-core's own claim; §6.1 "Steering members" are not compared |
| `turns[0].id` | `lantern-normal-01` | `g1` | §2.3: "a label for the turn, unique in the document, chosen by the producer. It is not compared (§6.1)." |

**LS-1 … LS-4 are gone**, in the text, in the example and in our run:

| Id | First draft | `aba2f60` | Deciding sentence |
|---|---|---|---|
| LS-1 | `transform_timeout_ms` 100 against absent | both absent | §3.4 "It MAY hold `transform_timeout_ms`."; §6.1 Informative "`transform_timeout_ms` among them" |
| LS-2 | `context_limit: null` against absent | both `null` | §3.4 "`null` when there is none, Preset §8.3"; Annex A "(without `budget`: `codepoints/4` and `null`, `tests/FORMAT.md`)" |
| LS-3 | `message_count` 22 against absent | both absent | §2.3 "`message_count` is a 0.2 member that neither version defines"; "It is informative (§6.1)" |
| LS-4 | `reply.message_id` placeholder against `"m4"` | both `"m4"` | the case gained `reply.id: "m4"`; Annex A "`reply.id` → `turn.reply.message_id`" |

The other placeholders of round one are now mapped: `run.mode` ("A case runner writes `run.mode: "replayed"`"),
`run.seed` ("`seed` → `turn.seed` and `run.seed`") and `run.cost` ("`budget` → `run.cost`").

**Aligned run.** `--align` now copies nothing: every input the example holds is mapped from the case, so the aligned
run is the strict run (a test checks the two documents are byte-equal outside `extensions`); the alignment report
lists no input that differs from either example.

**Redacted run against `lantern-turn.redacted.json`.** `key_id` `1a7d6d4517c9b9fa` on both; 67 redaction objects on
both, at the same places, with equal lengths and digests; the `gen.type` read is plain on both (§3.7, T3-58). The
structural diff leaves the same 4 informative members. The §6.2 comparison of the two redacted documents: 0
differences, 0 not comparable.

**The comparator with the key.** rp-core's full-text strict run against the redacted example, the comparator given
the test key: 0 differences, 0 not comparable; it recomputed all 67 digests from rp-core's texts (2 run inputs, 3 turn
inputs: `gen.speaker`, `selections.language`, `commit.R`; 62 decisions) and every one matched. Without the key, or with
a wrong one (its `key_id` differs): 67 not comparable, never counted equal, and the turn is treated as under a
differing input (§6.2 step 3).

**Independent recomputation.** `tools/trace03/recompute.ts` (its own RFC 8785 writer and its own §3.7 redaction, no
code shared with the mapper) on both examples: 20 digests (`run.preset` and the 9 `run.inputs` per example), 0
differ; `key_id` recomputed equal; 67 of 67 redaction objects generated, 0 differences from the published file. Two
further recomputations, one a scratch script of the readers and one in another language sharing no code with either,
agree (67 ok, 0 mismatch). §3.7 now decides every choice our first recomputation had to make (key bytes, digest
string, length unit, lone surrogates, normalisation).

**Schema.** All four documents (rp-core strict, rp-core redacted, both examples) are valid. With `strict: true` the
schema still does not compile (R3-37).

**§7.** 0 findings on all four documents, with the preset, and with `state_drift` fed from the case history. On the
full example `state_drift` really ran (its snapshot equals rp-core's replay of the case history); on both redacted
documents it is skipped for the snapshot (redacted, no key), as §7 says. The test `key_id` goes to `warnings`, not to
the findings (R3-46). Gone since round one: `ref_unresolved` ×2 on binding `"input"` (§7 "On a trace that claims
`lore`"), the `staged_mismatch` "from nothing" reading (§7 "over `snapshot.chat`"). The checker does fire: one injected
fault per check on the examples gives exactly the expected finding (`state_drift`, `turn_inputs` ×3,
`removal_mismatch` ×3, `transform_mismatch`, `staged_mismatch`, `records` ×2, `redaction` ×3, `capture_mismatch`,
`draw_index`), and a record of the same transform with the other effect gives none, as intended.

### C.2 The 89 Preset cases

The cases of `aba2f60` (`tests/preset/cases`), run by the case runner and mapped, with the history removals folded into
the range shape in the tools only (the engine, at Preset revision 6, lists one item per message; rp-core's extra
`block` on an examples removal goes to `info.block`).

| Item | Result |
|---|---|
| Cases | 89: 81 mapped, 8 refused presets (`gate-schema-01` … `08`), 0 not run, 0 errors; 83 `normal`, 6 `continue` (all with a target), no quiet or impersonate |
| `compareCase` | 89/89 with the fold; 82/89 without (the 7 budget cases that remove history) |
| Schema | 81/81 mapped and 8/8 refused traces valid, full and shareable |
| §7 findings, full form | **0** on the 81 mapped and the 8 refused traces |
| `state_drift` | computed on 81/81, equal on 81/81, the 6 continues included (§3.6's one rule) |
| Annex A round trip | 89/89 on the trace side, the same verdict and the same paths as `compareCase` on 89/89; every member a case lists changes the result when altered |
| Shareable form (`summarise_above: 256`) | 81/81 valid, **0** findings, no difference from the full form; 2 values summarised (`tinker-logic-01`); the test-key warning on all 81 |
| Skipped | lore checks and `ref_unresolved` on all (no lore claimed); the wrapper half of `read_root` and the lore-slot record order on all; in the shareable form also `state_drift` in 27 cases (redacted snapshot, no key) and `redaction` on undecidable `message`/`info` texts |

The checks do fire on case traces: one injected fault per kind, in every case it applies to, was caught each time
(snapshot 81/81, seed 81/81, staged 81/81, message index 81/81, block order 81/81, start state 81/81, a committed quiet
stage 67/67, draw index 5/5, history range 6/6), except `commit_mismatch` on continues (R3-53).

**Every reject, classified.** No §7 check rejected a correct trace, and the checks found no mapper fault. What remains:
- *R-1, spec (pre-existing):* the literal null rule fails rp-core's correct trace in 7 cases (R3-1). The tools pass
  them under the JSON-equality reading.
- *R-2, spec (latent):* `probe-quiet` passes only because §3.2's quiet rule has no check (R3-3).
- *R-3, decided:* a refused preset is now §3.2's shape (`records: []`, no `run.preset`, `run.inputs.preset` the
  preset's digest): 8/8 valid, 0 findings, the diagnostics round-trip. Our former second reading (an assembly claimed
  with an unavailable turn) is no longer a correct trace, and the tools dropped it.
- *R-4, decided:* `state_drift` on continues drifted in 5 or 6 of 6 under our two old readings; under §3.6's rule all 6
  are equal.
- *R-5, engine revision 6 against the range shape:* the 7 budget cases need the tools-only fold. Not a spec problem.
- *R-6, check gap:* R3-53.

**Probes** (original, in memory): `probe-continue-no-target` now passes (`target: null`, `reply.message_id: "reply"`,
no `{continue}` origin): the T3-6 and T3-71 false positives are gone. `probe-keypath-write` passes (the whole value
folded over `snapshot.chat`). `probe-quiet`: R-2. `probe-two-examples` is now a `duplicate_source` probe: rp-core
(revision 6) runs both examples blocks and emits no `duplicate_source`; under Preset revision 7 §5 the second block is
invalid. An engine gap; no §7 check reaches it.

**Engine remainders** (revision 6 against revisions 7 and 8; recorded, not done, since the brief asks for no engine
work): a continue's partial text gets no prompt transforms (6 cases; Preset revision 8 §8.2 gives it distance 0);
after a failed capture step 3 the engine keeps the ops resolved so far, where §2.6 says `[]` (6 cases; the mapper
writes `[]`); `duplicate_source` is not implemented.

### C.3 Size

Method as in our first notes: the same seeded synthetic chat (assistant replies 5 926 characters on average, user
messages 301; a 25-entry book, 6 entries delivered per turn; a mood tag on every reply, a rumour on every 5th or every
reply), turn t is one case with a history of 2t messages, state from Preset §9.6's replay; `codepoints/4`; bytes are
the RFC 8785 UTF-8 length of the turn object, measured in memory (no document written to disk); KB = 1 000 B, MB =
10^6 B. Totals = the run part once + the interpolated per-turn sizes + the lore part per turn. "hmac+s256" is the
shareable form; "length+s256" the same with `method: "length"`.

**Turns 10, 100 and 500** (W = 64 512, one rumour per 5 replies; KB, preset part, then with the lore part):

| t | hmac+s256 | + lore | length+s256 | + lore | full | + lore | hmac, no s256 |
|---|---|---|---|---|---|---|---|
| 10 | 21.0 | 36.4 | 13.9 | 23.9 | 83.1 | 161.6 | 21.0 |
| 100 | 32.6 | 48.0 | 20.6 | 30.5 | 303.0 | 381.5 | 41.1 |
| 500 | 32.1 | 47.4 | 20.4 | 30.3 | 309.0 | 387.5 | 77.6 |

Round one, same chat: shareable 21.1 / 37.6 / 76.0 KB, full 83.1 / 307.9 / 352.9 KB. At W = 16 384 the shareable
turn is 21.0 / 20.5 / 20.4 KB; with one rumour per reply it is the same to 0.1 KB at both windows. Where round one's
growth went (t = 500): `removed` 28 628 B → 56 B; transform records and reads on removed messages 15 364 B → 0 B;
state (snapshot, `state_after`, two whole-list reads) 51 850 B in HMAC without summarising → 6 262 B with it.

**Growth per turn of chat and totals** (B added to every later turn, least squares over t = 100 … 500; totals with the
lore part):

| Run | hmac+s256 | length+s256 | full | hmac, no s256 | hmac+s256, 277 / 500 turns | full, 500 turns |
|---|---|---|---|---|---|---|
| W 16 384, 1/5 | −0.8 | −0.6 | −1.2 | 91.9 | 9.9 / 17.8 MB | 88.1 MB |
| W 64 512, 1/5 | −1.1 | −0.3 | 35.3 | 91.7 | 12.8 / 23.5 MB | 183.0 MB |
| W 16 384, 1/1 | −1.0 | −0.6 | 172.1 | 463.0 | 9.9 / 17.8 MB | 109.9 MB |
| W 64 512, 1/1 | −1.2 | −0.4 | 208.7 | 462.8 | 12.9 / 23.5 MB | 204.8 MB |
| No limit, 1/5 | **416.0** | 239.9 | 6 541.7 | 508.7 | 24.6 / **67.6** MB | 867.2 MB |
| No limit, 1/1 | 415.8 | 239.8 | 6 715.0 | 879.8 | 24.6 / 67.6 MB | 889.0 MB |
| Accumulator, W 16 384, 1/5 | **231.2** | 55.5 | 212.0 | — | 19.2 / **47.5** MB | 114.9 MB |
| Accumulator, W 64 512, 1/5 | 230.9 | 55.7 | 248.6 | — | 22.1 / 53.2 MB | 209.8 MB |
| Accumulator, no limit, 1/5 | 648.0 | 295.9 | 6 754.9 | — | 33.9 / 97.3 MB | 894.0 MB |

`length+s256` at 500 turns: 11.8 MB (W 16 384) and 15.0 MB (W 64 512). Every windowed shareable slope is between −1.2
and −0.3 B. The full form is noisy (replies vary 8–49 KB); it is window-bound only with `summarise_above` (`full+s256`:
flat, but ~290 KB per turn at W 64 512, 178 MB for 500 turns).

**New run (a): no limit** (`context_limit: null`; a window larger than the chat gives the same turns within 3 B). The
shareable turn grows by +416 B per turn of chat: `{history}` content 233 B (two ~116 B redaction objects), message
records 139 B, `sign_prompt_trim` records on the now-kept messages 36 B, the history block's record 8 B. At t = 100 it
is 57.1 KB, at t = 500 223.4 KB (full: 3.3 MB); 77% of the 500-turn shareable total and 94% of the full one come from
the growth term. The readers' estimate, which the critic took (66 KB at t = 100, 228 KB at t = 500, ~68 MB for 500
turns, full ~3.2 MB and ~850 MB), is close at t = 500 and for the totals and high at t = 100 (measured 57.1 KB); its
`length` total (~46 MB) was high too (measured 40.2 MB).

**New run (b): a template accumulator** (original: the Lantern preset plus a `chat` list `ledger` and an early block
`{{#set chat.ledger = push(chat.ledger, 'Evening ' ~ text(chat.visits) ~ ': the room was ' ~ chat.mood ~ '.')}}`, one
~32-character line per turn; each history commit carries the matching template `set`). §3.6 summarises the ledger in
`snapshot`, `staged`, `state_after` and the read (8 values summarised per case), but keeps it whole in
`assembly.writes` and `commit.commit.template`, where each line is one ~116 B HMAC object whatever its length: +231 B
per turn of chat (116 + 116), more than the full form's +71 B for the same two places (35.5 + 35.5, the text itself).
Bytes per turn, any window (hmac+s256 / full): `writes` 1 588 / 673 at t = 10 and 58 429 / 18 006 at t = 500;
`commit.template` 1 248 / 417 and 58 089 / 17 750; `staged` stays 159–162 B in the shareable form. The readers'
estimate, which the critic took (~115 KB per turn at t = 500, ~29 MB more per 500-turn document), is confirmed: 29.7 MB
more at both windows.

**The tidy transform** (one prompt transform with a `when` on every message): now flat, +4.5 KB per turn at W 16 384
and ~20 KB at W 64 512 (0 B on removed messages); 20.1 / 32.9 MB for 500 shareable turns. Round one: +263 KB per turn
at t = 500 and 103–107 MB.

**The shareable lore part, re-measured with `includes_keys: false`** (`tools/trace03/lore-size.ts` on a private
277-turn chat, not in the repository: rp-core's Trace 0.2 explain replay in memory, each turn's lore part rewritten in
the 0.3 shareable form, HMAC under a random key never printed; aggregate numbers only). The 0.2 form without text and
titles reproduces round one's constant exactly (8 947 B per turn). The 0.3 shareable form: **15 358 B per turn with
HMAC** (entries 13 729, deliveries 1 401), **9 968 B with `length`**. The difference is 61.2 matched-key strings per
turn becoming ~113 B objects: +6.4 KB per turn (+72%) with HMAC, +1.0 KB with `length`. The lore part is flat in t:
7.7 MB over 500 turns, a third to a half of the shareable document. The full form is unchanged (78 463 B per turn).
The reader's estimate of +~1 KB for `includes_keys` (about 9 matched keys per turn) is refuted: there are 61.

**Answer: is a shareable trace of a long chat now bounded by the window? Yes, under three conditions:** a context
limit smaller than the chat, growing state kept in variables (not in `chat` writes or operations), and
`summarise_above` set, as §3.7's bug-report form recommends. Then the shareable
turn is flat once the window fills (20.4 KB at W 16 384, 32.1 KB at W 64 512, plus a flat 15.4 KB lore part), and
500-turn documents are 17.8 and 23.5 MB; all three of round one's growth terms are gone. **It is not bounded** (1) with
no limit, or a window the chat never reaches: +416 B per turn of chat, 67.6 MB for 500 turns; (2) with a growing value
in a `chat` write or an operation (a template accumulator; equally a capture or a manual commit that sets a whole
list): +231 B, 47.5 / 53.2 MB; (3) without `summarise_above`, which is only a MAY: +92 to +463 B, 34.7 / 81.2 MB (HMAC,
W 64 512). Not measured: pick maps whose keys grow, events and manual commits, continue and swipe turns, `units` on
`removed`.

### C.4 Privacy

Our nine kinds (section E of the first notes) against `aba2f60` §3.7, with the mapper's shareable form over the 81
runnable cases and one original probe (a copied choice value, computed and pick keys from the user's message, bare
root reads, a 1 190-unit value, a recorded `$redacted` map, an undeclared selection, a lone surrogate in `R`, an NFD
persona name, reasoning, a capture). Suite totals: 1 288 redaction objects, 0 diagnostic messages left, 3 `[?]` read
paths, 0 read paths with a plain string key, no story text plain anywhere, `extensions` included. Only the published
test key was used.

| # | Kind | Verdict | Deciding sentence | Evidence |
|---|---|---|---|---|
| 1 | Computed keys in read paths | closed for reads (but see R3-54) | §2.5 "a computed member whose key is a string is written `[?]` in `path`, and the read carries `keys`" | 3 `chat.inventory[?]` reads in `tinker-logic-01`; 0 plain string keys |
| 2 | One value plain in one member, digested in another | closed for the members we raised (input-root reads, choice values in `options` and `selections`); **a new channel open**: ids in informative `data` and copied choice values (R3-41) | §3.7 "and so is a choice value elsewhere (copied into a variable)"; §2.8 "a redaction object or is left out" | 19 known-plaintext pairs in 5 cases, all informative diagnostic `data`; the `gen.type` pair is closed |
| 3 | Clock and time zone | disclosed | "`turn.clock` and the time zone in `run.settings` say when, and in which zone, the chat was played" | clock plain 81/81 |
| 4 | Book strings | closed for matched keys, patterns, group and book names; disclosed for outlet names, labels, bindings | "With `run.includes_keys: false`, matched keys …"; "outlet names and labels, and bindings that a producer derives from book names" | `includes_keys: false` written; outlet names stay in normative `data.slot` |
| 5 | Diagnostic messages, non-normative `data` | closed (one ambiguity, R3-41) | §2.8 "it never quotes a text, a value or a book string" | 0 messages left; only normative `data` plain |
| 6 | Plain input digests | disclosed | "the digest of a short or common input … can be guessed by trying values" | 400 of 729 `run.inputs` digests are of `{}`, `null` or `""` (`global` 81, `group` 81, `channels` 80, `memory` 79, `author_note` 79) |
| 7 | `key_id` as a pseudonym; the test key on a real chat | disclosed, with rules | "A producer SHOULD use a fresh key for each report"; "MUST NOT use it on a real chat" | the warning has no shape (R3-46) |
| 8 | Narrator values copied elsewhere; the word "narrator" | closed | "wherever the value appears, including the members that carry no `visibility`"; "Preset's narrator messages (Preset §6.2) are ordinary chat messages" | not testable: no case has narrator content |
| 9 | `Op.key`, ranges, `info`/`extensions`/`detail`, history ids | `Op.key` and `info`/`extensions` closed; ranges and history ids disclosed | "operation keys (`Op.key`)"; "capture ranges show where tags sat in `R`"; "history ids that a host derives from timestamps or file names" | 0 case texts in `extensions` |

Tally: closed 1, 5, 8; disclosed 3, 6, 7; partly closed and partly disclosed 4, 9; closed for what we raised, with a
new channel open, 2.

**New channels.**

| Channel | Verdict | Note |
|---|---|---|
| `prompt` messages | closed ("message contents") | not produced by a case runner |
| `{native}` origins | still open (R3-43) | `origin.native` is neither a text nor an id |
| `commit.reasoning` | closed ("the texts of `reasoning`") | probe: 3 objects, verified; `replayable` list (R3-24) |
| `requested_target` | disclosed (history ids) | `m2` plain in 6 cases |
| `reply.id` → `reply.message_id` | disclosed (history ids) | a host with timestamp ids shows when the reply was made |
| `send` / `hide` | closed ("the texts of events"; `hidden` is a boolean) | not produced by a case runner |
| pick keys | disclosed, but undoes kind 1 and message redaction | R3-54 |
| bare `gen` read | silent in the text; a mapper bug, fixed | R3-40 |
| summarised values | closed for privacy (no plain preview); two forms for one string | R3-18 |
| informative diagnostic `data` | ambiguous | R3-41 |
| `info` / `extensions` | closed for texts; "values" open | R3-43 |
| `model.id` | not disclosed | R3-43 |

The probe also confirms two rules §3.7 now decides: a lone surrogate in `R` gives length 54 and the digest of the text
with U+FFFD; an NFD persona name is digested as written, not normalised. Two checker false positives the probe found
are ours, not spec problems in themselves: `staged_mismatch` under `summarise_above` (evidence for R3-18; since the
review the check skips such a pair, a heuristic of ours) and `state_drift` on a recorded `$redacted` map (evidence for
R3-39; documented, not fixed).

## D. Brief §2: the mapping

One verdict per appendix id, 106 in all (106 rows; the 31 other C rows count as one id). The rule for the labels: when
the text takes one of the options we proposed, the item is **resolved** (also when it is our second option); when it
removes the problem by another route, it is
**resolved differently (fine)**. **Not resolved** names the part left; **accepted** means the appendix applied
nothing ("—" or ✘) and we accept its reason. No item is wrong. Quotes are from the spec unless a file is named; "R3-n"
points at the problem the item leaves.

### Sections A.1 and A.2 of our notes

| Id | Verdict | Deciding sentence | Note |
|---|---|---|---|
| T3-1 | resolved | §2.9 "A case's lore input is not a book: it is not listed in `run.books`, and the refs that name it are not resolved"; §7 `ref_unresolved` "On a trace that claims `lore`" | Lantern and the 12 cases with lore no longer fail; that a case trace claims no lore is inferred, not stated |
| T3-2 | resolved | §7 `commit_mismatch` "(for a continue with a target: the target's template part followed by them, so the list ends with them, Preset §9.4)" | 0 findings on the 5 continues with a template; the gap left is R3-53 |
| T3-3 | resolved (our second option) | §7 `capture_mismatch` "on a turn that is not a continue with a target, a range lies outside `R`" | wrong ranges on continues are now unchecked, as we accepted; `s <= e` is not in the text (R3-37) |
| T3-4 | resolved | §3.6 "For a continue with a target, it is the state Preset §8.2 defines" | measured: 6/6 continues equal; swipes R3-47 |
| T3-5 | resolved | §7 `staged_mismatch` "`staged.chat` is not the fold of the staged writes, in order, over `snapshot.chat`, restricted to the variables written" | the key-path probe passes |
| T3-6 | resolved (the target half) | §2.3 `target`: "a `regenerate`, `swipe` or `continue` with no assistant message to replace or extend"; §7 "On a continue turn with a target:" | the probe passes; the prefill half is a Preset question, accepted, but we ask for an open question (F) |
| T3-71 | resolved | §7 `continue_mismatch` "or the commit stage is not `discarded` and `reply.message_id` is not `target`" | |
| T3-7 | resolved | §7 `redaction` "other than a model output of a trace with `replayable: true`" | extended to narrator text; `reasoning.R` R3-24 |
| T3-8 | resolved differently (fine) | §7 `lore_origin` "On a turn that records lore and an assembly or a prompt: an origin names an entry whose decision on that turn is not `delivered`"; §1.2 "`delivered`: its text reached the request" | the check compares sets and no longer needs `Delivery.message`; an entry whose text reaches no message is `dropped` (E.1); wording R3-49 |
| T3-9 | resolved | §2.3 "`message_count` is a 0.2 member that neither version defines"; "It is informative (§6.1)" | LS-3 |
| T3-10 | resolved | §3.4 "With `assembly`, a trace MUST hold the engine settings the assembly used"; §7 `records` "`assembly` is claimed and `run.settings` lacks `state_level`, `allow_overrides` or `context_limit`" | the lore settings R3-11 |
| T3-11 | resolved | FORMAT "`id`, optional, names the message the generation produces"; §2.9 "A case runner names the generated message by the case's `reply.id`" | the continue exception R3-26 |
| T3-12 | resolved | §6.1 "`run.cost` is an input wherever it changed a decision"; Annex A "`seed` → `turn.seed` and `run.seed`" | quiet and impersonate cases R3-3 |
| T3-13 | resolved | §1.1 "A replaying engine applies the recorded timeouts"; §6.1 "Recorded timeouts: each transform record with `reason: "timeout"`" | removed messages R3-7; other skips R3-14 |
| T3-14 | not resolved (one sub-point) | §6.2 step 3 "If a run input differs, every turn is reported so." | the other sub-points are resolved; event inputs do not spread (R3-12) |
| T3-15 | resolved | §6.1 "Every member of a trace is in one of four classes; a few also steer the comparison (below)." | `format`, `version` R3-15 |
| T3-16 | resolved | §2.3 "`target` is the engine's resolution of it (Preset §8.2)"; §6.1 Decisions "Turn: `target`, `status`, `diagnostics`" | our first option, taken; the goal is not reached yet, because `index`, `chat_length` and `reply.message_id` follow `target` and stay Inputs (R3-6, new; B) |
| T3-17 | resolved | §2.2 "when the host passes them to the assembly, `author_note`, `memory`, `channels` and `group`" | the four new digests recomputed equal; absent members R3-31 |
| T3-18 | resolved | §6.3 "is otherwise not comparable, with the leaves that are not comparable named"; §6.2 step 4 "taking the run first, then turns and events in `seq` order" | `commit` "leaf by leaf" R3-49 |

### Section A.3

| Id | Verdict | Deciding sentence | Note |
|---|---|---|---|
| T3-19 | resolved | §7 `ref_unresolved` "unless `run.filter` leaves it out (§3.5)" | the two other checks R3-2 |
| T3-20 | resolved | Annex B "a continue is its own turn (§3.2)" | |
| T3-21 | resolved (one inaccurate clause) | front matter "Two meanings widen to cover what 0.2 could not record"; §6.4 "which 0.2 could not record" | 0.2 could record it as `dropped` (R3-22 e) |
| T3-22 | resolved | Annex B "Rules new in 0.3 that a 0.2 document may not follow; no check finds them (§7)" | rules a check does find are not listed (R3-22 d) |
| T3-23 | not resolved (in part) | §6.4 "`run.books` (by binding, digest and `settings`)" | `settings` has no names (R3-9) |
| T3-24 | resolved | Annex B "diagnostics of MORS Lore and MORS Preset codes and turn `status` are compared too, and `ref_unresolved` also checks refs in origins and transform targets" | the Harbor Town policy/source point left to the 0.2 editor: accepted |

### Sections B and D

| Id | Verdict | Deciding sentence | Note |
|---|---|---|---|
| B-0 | accepted | — | a confirmation |
| LS-1 | resolved | §3.4 "It MAY hold `transform_timeout_ms`." | gone in our run (C.1) |
| LS-2 | resolved | §3.4 "`null` when there is none, Preset §8.3" | gone |
| LS-3 | resolved | §2.3 "It is informative (§6.1)" | gone |
| LS-4 | resolved | FORMAT "`id`, optional, names the message the generation produces"; the case gives `reply.id: "m4"` | gone; Annex A's continue exception R3-26 |
| D-1 | resolved differently (fine) | §2.5 "so they are one item, `{"kind": "history", "from", "to", "count"}`"; "a chat message that the budget removed (Preset §8.3 runs after the prompt transforms) gives no record, no read and no `when_false` target"; §8 "Deferred to 0.4" | (a), (b), (d) applied, (c) and (e) deferred: accepted; measured in C.3; timeouts R3-7 |

### Section E

| Id | Verdict | Deciding sentence | Note |
|---|---|---|---|
| E-0 | accepted | — | a confirmation |
| E-1 | resolved | §2.5 "a computed member whose key is a string is written `[?]` in `path`, and the read carries `keys`" | pick keys R3-54 |
| E-2 | resolved (a residue) | §3.7 "A read of `gen.type`, `gen.group`, `model.*` or `time.*` repeats a turn input that stays plain" | copied choice values R3-41; bare roots R3-40 |
| E-3 | resolved (disclosed) | §3.7 "`turn.clock` and the time zone in `run.settings` say when, and in which zone, the chat was played" | |
| E-4 | resolved (through T3-61, our second option) | §3.7 "With `run.includes_keys: false`, matched keys (`matched_keys`), failing patterns (`regex_errors`), group names (`group.name`) and book names (`Book.name`) are redaction objects" | the appendix's ✘ "superseded" is right in substance: the route taken is our option |
| E-5 | resolved (one ambiguity) | §2.8 "it never quotes a text, a value or a book string" | ids in informative `data` R3-41 |
| E-6 | resolved | §3.7 "A report tool MAY leave out the `run.inputs` members of inputs the user does not share." | |
| E-7 | resolved | §3.7 "A key is at least 32 random bytes."; "a validator SHOULD warn when `key_id` is `1a7d6d4517c9b9fa`" | the warning's shape R3-46 |
| E-8 | resolved | §3.7 "wherever the value appears, including the members that carry no `visibility`" | |
| E-9 | resolved | §3.7 "history ids that a host derives from timestamps or file names"; "With `includes_text: false`, a producer MUST NOT write texts or values in `info`, `extensions` or `policy_notes.detail`." | "values" R3-43 |

### Sections F and G

| Id | Verdict | Deciding sentence | Note |
|---|---|---|---|
| F-1 | accepted (already fixed) | Preset §5 "at most one history block and at most one examples block" | rp-core's engine does not implement it yet (C.2) |
| F-2 | accepted (already fixed) | §2.9 "Every chat message a trace names has an id." | |
| F-3 | accepted | §3.6 "A trace MAY summarise a value whose RFC 8785 form is longer than `run.summarise_above` UTF-8 bytes"; §8 "Deferred to 0.4" | the full form still grows with state unless summarised (C.3) |
| F-4 | accepted | Annex A "Cases keep their names; traces use one name"; §2.8 "A finding is listed once, in the stage that raised it." | |
| F-5 | accepted (already fixed) | `info` on the six records | §2.10 claims more (R3-36) |
| F-6 | resolved (our alternative) | Preset §9.4 "A capture that ran and matched nothing is recorded in the trace with `ran: true` and `no_match: true`" and "(a capture that did not run has `no_match: true` too, MORS Trace 0.3 §2.6)" | our notes offered keeping the derived definition and changing Preset §9.4; the §5 row R3-51 |
| F-7 | accepted (deferred to Preset §14) | §6.1 the counter: a turn that "reports `budget.overflow`" | the appendix's ✘ DEFER: agreed |
| F-8 | accepted | §6.3 "`messages`: the whole list, item by item: `role`, `content`, `origin`, `visibility`." | |
| F-9 | accepted; our F-9 was mistaken | FORMAT at `08fc454`: "`placement`, which compares `requested` and `status` only: a lore case has no delivery records" | E.2 |
| F-10 | accepted | — | pointers |
| G-1 | accepted | — | a record |
| G-2 | accepted | — | a record |

### Sections A.4 and C

| Id | Verdict | Deciding sentence | Note |
|---|---|---|---|
| T3-25 | resolved | §1.3 "A block has one reason. When several apply, it records the first in the order of its row"; Preset §5.1 "so it reads nothing and reports nothing" | |
| T3-26 | resolved ((d) differently, fine) | §1.4 "When several reasons apply, `reason` is `quiet` or `impersonate` (the generation's type) rather than `failed` or `stopped`."; §2.6 `R` "for a failed or stopped generation, the text received before it ended" | |
| T3-72 | resolved | §2.6 "the reasoning part of the reply (Preset §10.1), or `null` when the model returned none" | R3-24 |
| T3-45 | resolved | §2.6 "At S0 (Preset §9.6) captures still match and strip" | |
| T3-52 | resolved differently (fine) | §2.6 "A capture whose matching failed (over its time budget, or it could not run; Preset §9.4 step 3) lists no matches."; `stripped` "empty ranges are left out" | |
| T3-53 | resolved | §2.6 "If the target stays on the path (a discarded swipe or continue, or a regenerate whose host keeps the old message), that is the state through the target" | |
| T3-27 | resolved | §2.7 `send` and `hide`; §1.1 "the user's actions (stop, swipe choice, hiding, reprocess, manual commits, edits)" | `hide` optional R3-13 |
| T3-28 | resolved | §2.1 "`policy` is REQUIRED when the trace claims `lore` (also when `records` is absent) and MAY be absent otherwise." | `records` wording R3-44 |
| T3-29 | not resolved (the `chat` half) | §2.2 "two hosts that keep one chat differently give different `chat` digests" | R3-10 |
| T3-33 | resolved | §3.2 "When the preset is refused (not JSON, or it fails the schema; Preset §7.8), nothing runs." | 8/8 refused traces valid; `records: []` unsaid (R3-52) |
| T3-30 | resolved | §2.9 "A host that gives every swipe its own id names a swipe by that id and writes no `swipe`" | §2.11 and `reply.number` R3-36 |
| T3-35 | resolved | §2.4 "Whitespace is text: an entry left with only whitespace is not `fired_empty`." | |
| T3-36 | resolved | §2.4 `Delivery.units` "is the cost of the bucket's joined text as the request carries it" | its class R3-15 |
| T3-37 | resolved | §2.5 "This spec adds only what Preset §15 asks for beyond the case shapes" | the list R3-52 |
| T3-38 | resolved | §2.5 "the MORS Logic table's `limit.rollback` row shows the kept draw" | |
| T3-39 | resolved | §2.5 "Identical reads are listed once, at the first, with `count`"; §2.9 "a draw, a pick and a held-pick read at the start of the call" | |
| T3-40 | resolved | §2.5 "a string as its JSON string (`chat.inventory["lamp"]`)"; "except within one unit, where reads are listed in the order they complete" | |
| T3-41 | resolved | §2.5 "`lore` lists the entries joined into the block's source text, in text order"; FORMAT entry `id`s | |
| T3-42 | resolved | §2.5 "the dialogue's 0-based index in the card's examples as the examples source receives them" | Preset Annex B, an empty dialogue R3-52 |
| T3-43 | resolved differently (fine) | Preset §5 "at most one history block and at most one examples block" | our proposal (a block id on the removal) was not taken; the rule removes the problem |
| T3-44 | resolved (already fixed) | §2.9 "A producer whose host keeps none gives each message one" | the "—" is right |
| T3-49 | resolved (already fixed) | Preset §10.2 "unless its `find` has already skipped it for that message (its tags exceeded a limit, 7.8, or the pattern does not compile after interpolation, 10.3)" | the "—" is right |
| T3-46 | resolved | §2.5 block `units`: "the total of the units of the messages it contributed to the final list" | |
| T3-47 | resolved, with a wording regression | §2.5 "`unmatched` lists, in document order, `{transform, effect}`" | R3-25 |
| T3-48 | resolved differently (fine) | §2.5 "and last, on a continue, the target's partial text"; Preset §8.2 "For prompt transforms the partial text has distance 0" | rp-core's revision 6 reading is retired by revision 8 (an engine remainder, C.2) |
| T3-34 | resolved | §3.2 "its turns are listed in `seq` order"; §7 `seq` "`turns` or `events` is not in `seq` order" | |
| T3-31 | resolved | §3.3 "written in decimal without leading zeros (at most `18446744073709551615`)" | the `state` cause R3-28 |
| T3-32 | resolved | §3.6 "an error at S2, and `info` below it" | |
| T3-50 | resolved | §2.5 "so they are one item"; Preset §8.3 "removed history messages, always the oldest, as one range" | measured (C.3) |
| T3-51 | resolved | §2.5 "gives no record, no read and no `when_false` target" | measured 0 B; R3-7, R3-25 |
| T3-66 | resolved differently (fine) | §8 "Deferred to 0.4, together with a JSON Lines transport." | the bound sentence R3-16 |
| T3-54 | resolved | §2.8 "A finding is listed once, in the stage that raised it." | R3-28 |
| T3-55 | not resolved (narrow) | §2.10 "`info` on a record (every type of §2 that a trace lists, apart from values" | R3-36 |
| T3-56 | resolved differently (fine) | §3.6 "A summarised value is one redaction object (§3.7) over its RFC 8785 form, whatever its type"; `run.start_state` "is REQUIRED when `assembly` is claimed" | R3-18 |
| T3-57 | resolved | §3.7 "The key is a byte string"; "`digest` is `hmac-sha256:` followed by the 64 lower-case hex digits of the HMAC" | three recomputations agree; a second redacted fixture (F) |
| T3-58 | resolved | §3.7 "digesting it would publish the digest of a known value" | multi-choice values R3-42 |
| T3-59 | resolved | §2.5 "Numeric keys stay." | |
| T3-60 | resolved | §3.7 "`time.*` reads repeat them" | |
| T3-61 | resolved (our second option) | §3.7 "A report meant for others SHOULD set it: a matched key shows what the chat said." | |
| T3-62 | resolved | §2.8 "With `includes_text: false` it is absent, or built only from the code, ids, positions, numbers and normative `data`" | 0 messages left in 81 shareable traces |
| T3-63 | resolved | §3.7 "A producer SHOULD use a fresh key for each report" | the redundant bullet dropped, as allowed |
| T3-64 | resolved (one sub-point declined, accepted) | §3.7 "Preset's narrator messages (Preset §6.2) are ordinary chat messages, not narrator content" | |
| T3-65 | resolved | §7 "a skipped check neither passes nor fails"; new `turn_inputs` | preview by `generation` R3-30 |
| T3-67 | resolved differently (fine) | FORMAT "`turn` (optional): a part of a MORS Trace 0.3 turn" | no case uses it (R3-32, F) |
| T3-68 | not resolved (the strict half) | schema `Turn.message_id` `minLength: 1` | the README sentence is outside the write scope: accepted; the schema itself still does not compile under `strict: true`, and its 11 strictTypes warnings can be fixed inside it (R3-37) |
| T3-69 | resolved | Preset §15 "A trace MAY summarise read, written or state values above a size it states (chat writes are kept whole: they are the commit's template operations)." | |
| T3-70 | resolved | Lore §6.9 "and so has a placed entry whose text is `""` after the preset's name substitution and prompt transforms"; the revision headers | citations of a draft R3-50 |
| C row 16 | resolved (through T3-45) | §2.6 "A `pick` at S0 draws on every call: its draw is in `draws`, and `picks` is `[]` (§2.5)." | rp-core's engine still lists picks at S0; no case reaches it |
| C row 17 | resolved (through T3-43, T3-50) | §2.5 `removed` | rp-core's extra `block` goes to `info.block` in the mapper |
| C row 33 | resolved (through T3-27) | §2.7 "the user hid a message from the prompt, or showed it again (`hidden`)" | |
| C row 34 | resolved | §3.2 "A replay holds no `impersonate` or `quiet` turns" | but R3-3 |
| Decision 2 | resolved | §2.5 "An engine that does not run a MORS preset records the list it built in `turn.prompt.messages`." | gaps R3-19, R3-20, R3-21, R3-29, R3-33 |
| C, the other 31 rows | accepted | — | evidence, not proposals |

Totals: T3 items (72): resolved 60, resolved differently 7 (T3-8, T3-43, T3-48, T3-52, T3-56, T3-66, T3-67), not
resolved 5 (T3-14, T3-23, T3-29, T3-55, T3-68, each in part), wrong 0. Other ids (34): resolved 19 (LS-1 …
LS-4, E-1 … E-9, F-6, C rows 16, 17, 33, 34, Decision 2), resolved differently 1 (D-1), accepted 14 (B-0, E-0, F-1 …
F-5, F-7 … F-10, G-1, G-2, the other 31 C rows). The appendix claims about the draft's validator ("2036 checks") could
not be checked: the validator is not in the repository at `aba2f60`, and no verdict above rests on it.

## E. Corrections of the record

**E.1. T3-8 is not wrong.** A working reading of ours called the T3-8 resolution wrong. It is not: §1.2 makes an entry
whose text reaches no message `dropped`, so `lore_origin`'s second clause never meets it, and the check now compares
sets without `Delivery.message`. The verdict is resolved differently (fine). The two senses of "dropped" stay an
editorial point (R3-49).

**E.2. Our F-9 was mistaken.** We wrote that the Lore case's `placement` has no `delivery`, which Trace requires on
`delivered`. FORMAT at `08fc454` already said a lore case's `placement` "compares `requested` and `status` only: a lore
case has no delivery records, so `delivery` and `deliveries` are never listed". The appendix's "—" is right.

**E.3. Two working points withdrawn.** Two points of our readers did not survive verification and are not raised: that a
replaying engine on a slower machine contradicts the replay rule when its own timeout fires (§6.1 makes every timeout
record an input, whichever trace has it, so the comparison says "inputs differ", and §1.1's MUST binds only "Given the
same files, the same inputs and the same recorded replies"), and that a sub-point of T3-64 was dropped silently (§3.1
makes `narrator` a setting, and the bug-report list recommends `"omitted"`).

**E.4. The phrase "bounded by the window" was first ours.** Our first notes proposed "Only targets that are in
`messages` are recorded" with the gloss "(bounded by the window)", and section D said "Cheap rules bound the per-turn
size by the window". The draft took the rules and the phrase. R3-16 is a correction of our own wording as much as of §8:
the bound needs a limit below the chat, state in variables and `summarise_above`. Four more problems criticise
sentences close to wording we proposed in round one, and say so where they stand: R3-2 (T3-19's first option), R3-8
(T3-14 (c)), R3-41 (T3-58 and T3-62) and R3-47 (T3-4).

## F. Offers and questions

**Fixtures (an offer, not made now).** Nothing at `aba2f60` exercises: `includes_keys: false` with a lore part;
`summarise_above`; read `keys` and `[?]`; events; the `prompt` kind; a non-null `reasoning` or `requested_target`;
`turn.preset`; a history range inside a trace document; a second redacted example (the follow-up of T3-57); and 0 of
the 89 cases use `expect.turn`, so origins, reads, transform lists, `unmatched`, `when_false` and `units` have no case.
rp-core can make original fixtures for these (synthetic text, neutral), checked by its tools, in a later round if the
editor wants them.

**A request: the prefill half of T3-6 as a Preset open question (R3-48).** On a continue with a prefill block that
also runs on continue, Preset §8.2 puts the `{continue}` text after the prefill message ("after a prefill, if a
prefill block also runs on `continue`"), so the list ends with two assistant messages. Which of them is "the prefill"
for `R` and `includes_prefill`? The appendix says this is a Preset question; we agree, and ask that Preset list it as
an open question so it is not lost.

**Readings the tools took, as questions.** Readings 1, 2, 4, 5 and 6 are recorded in the trace documents'
`extensions["rp-core.trace03"]` where they apply; 3 lives in the suite's comparison and 7 in the checker's `warnings`
list, since neither is a property of the document. Please confirm or correct:

1. An absent case member is digested in `run.inputs` as the JSON value `null`, extending FORMAT's "Absent: `null`" for
   `author_note` to the others (R3-31).
2. A quiet or impersonate case is still written `run.mode: "replayed"`, as Annex A says, against §3.2 (R3-3).
3. A `null` in an expected item compares by JSON equality where the member's type allows `null` (R3-1).
4. Summarising: a value is summarised when its RFC 8785 UTF-8 length, measured on the full value before per-string
   redaction, exceeds the threshold; strings included, in their RFC 8785 form; pick values stay (R3-18).
5. Bare `model` and `time` reads stay plain; a bare `gen` read is a value, redacted whole (R3-40).
6. Under redaction, only the normative `data` members of a diagnostic stay plain (R3-41).
7. The test-`key_id` warning is printed in a separate `warnings` list, never as a §7 finding (R3-46).
