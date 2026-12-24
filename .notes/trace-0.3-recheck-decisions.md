# MORS Trace 0.3 re-check in rp-core: the lead's decisions (D-335…D-350)

Status: lead's rulings for branch `trace-0.3-recheck` (rp-core, from `main` `38e8b3c`), 2026-12-24, short form. Target:
the revised draft of MORS-RP/mors#10, branch `trace-0.3`, commit `aba2f60` (MORS `main` `d2088bd` merged in); spec
sha256 `4e84950a…bd97`, schema `d4c635d9…4275`, `lantern-turn.json` `39a84d98…4dc2`, `lantern-turn.redacted.json`
`64c468d8…acb3`, Preset revision 8 `69826930…a9f8`, Lore revision 6 `cdb1d09f…935a`, FORMAT `ee87fb0d…704b` (full hashes
in the feedback header; recomputed, equal to the brief's). The brief: "re-check the revised MORS Trace 0.3 draft"
(2026-12-24). In ARCHITECTURE: revision 30, §10.7, §14, §16, §19.10, question 39. The feedback is
`feedback/trace-0.3-draft-recheck.md` (items `R3-n`). The previous round is `.notes/trace-0.3-review-decisions.md`
(D-323…D-334).

**Rulings note.** The rulings were written from ten reader maps (core rules against the tools, schema and examples,
the Preset cases, four readers over the brief's appendix, three skeptical readers of the text, the artifacts and the
decisions), seven verifier passes and a critic over all of them; the critic's verdict table, ranked problem list and
work list were the plan, and a verifier's overturn won unless shown wrong (none was). Inputs kept outside the
repository; this file is their short form. `Q-n` names a point of the lead's rulings and "work list item n" an item of
the critic's work list, both among those outside inputs. Each decision gives the ruling, then *Why*, *Recommendation*
and *Alternatives*, as the ARCHITECTURE §19.10 entries do. D-349 and D-350 record the fixes after three reviews of the
branch (text, code, policy).

## Decisions

- **D-335. Scope: tools only, no engine change.** Nothing under `src/` changes in this round. The brief: "Do not
  implement Trace 0.3 in the engine yet. Your experiment tools under `tools/trace03/` may be updated." The engine stays
  at the Preset and Lore revisions vendored from MORS `08fc454` (Preset revision 6); Preset revisions 7/8 and Lore
  revisions 5/6 are a separate later round; `test/fixtures/mors/` is not re-vendored. The tools read the draft from an
  extract of `aba2f60` by path; the MORS clone is read only.
  *Why:* the brief's words; a re-vendor would mix an engine round into a spec review. *Recommendation:* accept.
  *Alternatives:* re-vendor `main` `d2088bd` and run the cases on a revision 7 engine: rejected, it touches `src/` and
  "Revision 7" names two different texts (R3-50).
- **D-336. The 89 cases of the draft, with the history removal folded in the tools (Q-1).** The tools run the cases of
  the `aba2f60` extract through `--cases <dir>` (suite.ts, preset-case-trace.ts), pinned by commit in every report.
  Consecutive `{kind: "history", id}` removals become one `{kind: "history", from, to, count}`: in `map.ts` for the
  trace, in `suite.ts` in memory (`foldedRun`) for the `compareCase` verdict, which is also reported unfolded. rp-core's
  extra `block` on an examples removal goes to `info.block` (kept, not dropped). A case still written per message (the
  vendored tree) is compared unfolded, so the default run keeps working. A case with `expect.turn` is reported as not
  run, never as passed; a member listed flat and under `turn` is a case error.
  *Why:* no case needs revision 7/8 behaviour; the fold gives 89/89 (82/89 without). *Recommendation:* accept.
  *Alternatives:* a test-side adapter in `src/mors/preset/case.ts`: rejected (touches `src/`).
- **D-337. Readings the tools take where the text does not decide (Q-3).** (1) An absent case member is digested in
  `run.inputs` as JSON `null` (FORMAT "Absent: `null`" for `author_note`, extended). (2) A quiet or impersonate case is
  still written `run.mode: "replayed"` (Annex A), flagged against §3.2. (3) A `null` in an expected item compares by
  JSON equality where the member's type allows `null`. (4) Summarising: a value is summarised when its RFC 8785 UTF-8
  length exceeds the threshold, measured on the full value before per-string redaction, strings in RFC 8785 form; pick
  values stay. (5) Bare `model` and `time` reads stay plain; a bare `gen` read is a value, redacted whole (revised in
  the privacy step: the first reading kept bare `gen` plain and leaked `gen.speaker`). (6) Under redaction only the
  normative `data` members stay plain. (7) The test-`key_id` warning goes to a separate `warnings` list, never to the §7
  findings. (1), (2), (4), (5) and (6) are recorded in the document's `extensions["rp-core.trace03"].readings` where
  they apply; (3) lives only in `suite.ts`'s comparison and (7) only in the `warnings` list, because neither is a
  property of the document (a deviation from the rulings' "each recorded in the document's extensions", kept on
  purpose). Each is asked as a question in feedback section F. *Why:* a tool must pick one; recording it keeps the pick
  visible and reversible. *Recommendation:* accept. *Alternatives:* skip the affected members or cases: rejected, the
  runs would lose the evidence (7 cases under (3)).
- **D-338. Size: measured, with two new runs (Q-4).** `size.ts` re-run with the range, records only on kept messages and
  the shareable forms first (hmac+s256, length+s256, full, then the others); a no-limit run (`--windows 0`) and a
  template-accumulator preset (`--accumulator`, `synth-chat.ts` `withLedger`, original material); the shareable lore
  part re-measured with `includes_keys: false` by `lore-size.ts` on a private chat (not in the repository; aggregate
  numbers only; HMAC under a random key that is never printed). Nothing written to disk but small number files. Answer
  in the feedback: bounded by the window under three conditions (a limit below the chat, growing state in variables,
  `summarise_above` set); not bounded with no limit (+416 B per turn of chat), with an accumulator (+231 B), or without
  `summarise_above` (+92 to +463 B). *Why:* the critic's growth terms were estimates; the brief asks for numbers.
  *Recommendation:* accept. *Alternatives:* send the estimates: rejected, two of them were confirmed and one (the lore
  part's `includes_keys` cost, ~1 KB) was refuted (6.4 KB).
- **D-339. Privacy re-check and the bare-`gen` fix.** The nine kinds of the first notes' section E and the new channels
  re-run against §3.7 with the shareable form over the 81 runnable cases and one original probe; only the published test
  key used. The probe found a mapper bug (a bare `gen` read left plain, printing the speaker's name beside its own
  redaction object); fixed in `map.ts` and `checks.ts` (`PLAIN_READ`), with a test assertion. Tally: closed 1, 5, 8;
  disclosed 3, 6, 7; partly 4, 9; 2 closed for the members we raised, with a new channel open (ids in informative
  `data`, copied choice values: R3-41). New problem: a pick key built from chat text undoes the
  read-key and message redaction (R3-54).
  *Why:* the brief, §1.4. *Recommendation:* accept. *Alternatives:* none considered.
- **D-340. Tool behaviour the steps settled.** `--align` copies nothing (every input of the example is mapped from the
  case); `alignmentReport` lists §6.1 inputs that differ and finds none. Id fallbacks (`#index`, `""`) throw. A refused
  preset is written only as §3.2 says (`records: []`, no `run.preset`, `run.inputs.preset` the digest); the former
  second reading is dropped. `state_drift` uses §3.6's one continue rule, fed from the case history (`caseInputs` in
  `map.ts`, for every tool since D-349; `suite.ts` keeps the replay's error for its report). After a failed capture step
  3 the mapper writes `ops: []` as §2.6 says (the engine keeps more). `continue_mismatch` is not applied to `prompt`; a
  target on a preview turn is skipped; `reasoning.R` is exempt under `replayable` like `R`; a redaction object inside a
  recorded value of a full-text trace is skipped, not failed. *Why:* each follows the revised text or is the reading
  that keeps a correct trace passing; the feedback names the text points. *Recommendation:* accept. *Alternatives:* keep
  `--align` copying placeholders: nothing is left to copy.
- **D-341. Known tool gaps left documented, not fixed.** A checker false positive on the privacy probe (`state_drift`
  on a recorded `$redacted` map), the `commit_mismatch` gap on a continue target's template part (R3-53), and §3.2's
  quiet-replay rule not enforced (R3-3). All in the tools README's known limits. (Revised by D-349: the
  `staged_mismatch` false positive under `summarise_above` is now skipped, and `foldedRun` notes non-consecutive
  history removals as the mapper does.)
  *Why:* each waits for the text (R3-39, R3-53, R3-3). *Recommendation:* accept; revisit when the text settles.
  *Alternatives:* a length heuristic that would count such pairs equal: rejected as a guess (D-349 only declines to
  decide).
- **D-342. Engine remainders recorded, not done.** Revision 6 against revisions 7/8: no prompt transforms on a
  continue's partial text (R6-9; 6 cases), capture ops kept after a failed step 3 (6 cases), no `duplicate_source`, S0
  picks, the `state_after` of a discarded swipe, `Delivery.message` indexing the shaped list. In the feedback: the
  first three in C.2, S0 picks in D (C row 16); the last two are to be checked in the engine round and are recorded
  here only.
  *Why:* D-335. *Recommendation:* accept. *Alternatives:* none in scope.
- **D-343. The feedback file.** `feedback/trace-0.3-draft-recheck.md`, in the style of the first notes: header with the
  target and the seven recomputed hashes; problems first (A.1 checks or rules that reject correct traces, A.2
  classification, A.3 wrong, A.4 contradictions, A.5 silences, A.6 editorial; 53 problems, after review A.1 4, A.2 10,
  A.3 1, A.4 14, A.5 18, A.6 6: D-350); then disagreements (B), the experiments (C), the 106-id mapping with deciding
  sentences (D), corrections (E), offers and questions (F). Ids `R3-n` equal the critic's `N-n`; R3-35 is folded into
  R3-22; R3-53 (the `commit_mismatch` gap, from the suite) and R3-54 (pick keys, from the privacy run) sit where they
  rank. Verdict labels (Q-10): one of our proposed options taken (also the second option) is resolved; another route is
  resolved differently (fine). Every quote checked against `aba2f60` by a script; every number from the run reports.
  *Why:* the rulings' "Feedback file" section. *Recommendation:* accept. *Alternatives:* new numbering from 1: rejected,
  it would break the cross-reference to the critic's list.
- **D-344. What we contest (Q-5).** Contest plainly: "bounded by the window" (R3-16, with the no-limit and accumulator
  runs), summarising as a MAY (R3-18), members that follow from `target` as Inputs (R3-6). Ask on "never claimed
  together" (R3-20). Note only the snapshot-by-reference reason (R3-52; the deferral itself is agreed). Agree plainly
  with the range item, records on kept messages, `includes_keys`, the `prompt` kind, the redaction construction, the
  deferrals and the other declines.
  *Why:* the brief: "If you disagree with a decision above, say so plainly and say why". *Recommendation:* accept.
  *Alternatives:* contest every editorial decline: rejected, the reasons hold.
- **D-345. Corrections of the record (Q-6).** T3-8 is not wrong (a working reading withdrawn: resolved differently);
  our F-9 was mistaken (FORMAT at `08fc454` already said `placement` compares `requested` and `status` only); two
  working points withdrawn without their internal ids (a replay's own timeout; a T3-64 sub-point); "bounded by the
  window" was first our phrase.
  *Why:* the record should not keep claims the re-check refuted. *Recommendation:* accept. *Alternatives:* none.
- **D-346. Fixtures and the prefill question (Q-7, Q-8).** List the fixtures that are missing (`includes_keys` with a
  lore part, `summarise_above`, `keys`/`[?]`, events, `prompt`, non-null `reasoning`/`requested_target`, `turn.preset`,
  a history range in a trace, a second redacted example, `expect.turn`) and offer rp-core-made original fixtures in a
  later round; make none now. Ask that the prefill half of T3-6 become a Preset open question. *Why:* fixtures need
  upstream review and a settled text; the prefill question would otherwise be lost. *Recommendation:* accept.
  *Alternatives:* make the fixtures now on a MORS branch: rejected, outside this round.
- **D-347. Re-check scripts kept as tools (critic work list item 26).** `tools/trace03/recompute.ts` (independent
  digests and redaction, own RFC 8785 writer), `schema-probes.ts` (mutations, `$defs` probes, case shapes, the Lantern
  expectation), `privacy-scan.ts` (leaks, known-plaintext pairs, trivial input digests) and `lore-size.ts` (the
  shareable lore part, aggregate output only). Not kept: a second-language recomputation and two mutation scripts
  (`recompute.ts` and the test file cover them). The checker's injected-fault scripts stay outside the repository too;
  their counts are in the feedback (C.1, C.2).
  *Why:* the scratch space is wiped on reboot; the scripts proved useful. *Recommendation:* accept.
  *Alternatives:* keep them as `.mjs` with headers: rejected where a TS port was cheap.
- **D-348. Commits and checks.** rp-core `trace-0.3-recheck`: `b2c9e16` (mapper), `71f4025` (checks and comparison,
  Lantern runs), `ebe36e8` (suite, size, privacy, scripts kept as tools), `3cac6ac` (the feedback, this file,
  ARCHITECTURE revision 30), then the review fixes (D-349, D-350) and a last commit that names the commits.
  `bunx tsc --noEmit -p .` clean; the tools typecheck clean; `test/mors-preset/trace03-observers.test.ts` 33 pass before
  the review, 41 after; the full test suite once, after the review fixes: 8704 pass, 4 skip, 1 fail (the known
  `test/transport/http-long-pause` on Bun 1.5), 8709 tests in 417 files (ARCHITECTURE §14). Nothing pushed; nothing
  written to MORS.
  *Why:* standing rules. *Recommendation:* accept. *Alternatives:* none.
- **D-349. Tool fixes after review.** (1) `compare()`: a member that one trace records and the other does not is
  coverage only for members of the run, a turn, a stage or an event; inside a value (a whole, a list item) a key on one
  side only is a difference (§6.3 "differs when a leaf differs"); before, a dropped snapshot variable, option, read
  `count` or `state_after` variable vanished into coverage. (2) Two redaction objects whose lengths differ by two or
  more, in traces whose `summarise_above` differ, are not comparable (one may be a string per string, the other its
  summarised RFC 8785 form), and a plain value that itself holds redaction objects against a redaction object is not
  comparable; `staged_mismatch` and the other §7 comparisons skip the same pairs in a document with `summarise_above`.
  (3) The commit and event record order check follows §2.5 (effect, then input `assistant` before `reasoning`, then
  document order), as the mapper writes it. (4) `reasoning.stored`/`display` are `null` on a discarded turn (§2.6). (5)
  Summarising measures and digests the value as recorded, before the `$redacted` escape, and a map redacted whole
  digests its recorded text (reading N-39 says so). (6) `caseInputs` gives the state of a continue with a target too
  (moved from `suite.ts`), so `preset-case-trace.ts` and `compare.ts --case` run `state_drift` there. (7) A document
  that fails the schema gets a `schema` finding (§7), not an empty list. (8) Different turn or event counts are listed
  in `run_inputs_differ` (§6.2 step 2). (9) With `narrator: "omitted"`, plain narrator text on a record with
  `visibility: "narrator"` is a `redaction` finding; members without `visibility` are a skip. (10) `size.ts` counts
  `when_false` targets (a list) in the removed- and history-message figures. (11) `--key-file` and `--key-env` keep a
  key off the command line; a key under 32 bytes gets a warning (the test key excepted). (12) Smaller: `suite.ts --only`
  filters before running the engine, `refusedDoc` throws on a seed that does not parse (as the mapper), `foldedRun`
  notes non-consecutive removals, `producer.implements.preset.state` follows the case's `engine.state_level`,
  `lore-size.ts` scrubs lone surrogates. Eight tests added (41 in the file); each fails on the code before the fix.
  Re-run after the fixes, every reported number is unchanged (Lantern comparisons and checks, the 89-case suite in both
  forms, the injected faults, the privacy scan, the recomputation, a size spot check). *Why:* the code review's
  findings, each verified against the files and by a probe. *Recommendation:* accept. *Alternatives:* keep (2) as a
  documented false positive (D-341 before): rejected, a skip claims nothing, while "differs" claims a disagreement the
  objects cannot show.
- **D-350. The feedback after review.** R3-1's proposal no longer says a case asserts "absent" by leaving a field out
  (FORMAT compares only listed fields). R3-2 is marked partly pre-existing (Trace 0.2 §3) and its scope split. R3-4
  (to A.6, a clarity note) and R3-17 (to A.6, editorial) are ranked lower; R3-41 becomes a contradiction in A.4 (§3.7
  makes every string of informative `data` a text, against "Ids stay"); R3-54 is a silence in A.5. R3-8 is a
  consistency point (under `length` shareable assembly traces never compare turns anyway). R3-16 and B lead with the
  accumulator and cite §3.4's four sizes; "bounded under two conditions" becomes three (`summarise_above` set). T3-16
  is resolved (our first option taken; R3-6 is new): T3 items 60 / 7 / 5 / 0. Privacy kind 2: closed for the members we
  raised, a new channel open. Items that criticise our own first-round wording say so. Smaller corrections: R3-18's
  evidence names our checker, R3-22 (a)/(f), R3-34, R3-38, R3-50, R3-53's id, the 19 evidenced problems listed, the
  readers' estimates "close at t = 500, high at t = 100".
  *Why:* the text review's findings, each verified against `aba2f60`. *Recommendation:* accept. *Alternatives:* keep the
  first ranking: rejected where the text already answers the item (R3-4) or the item is wording (R3-17).

## Open items (for the lead)

- The `state_drift` false positive on a recorded `$redacted` map and R3-53 wait for the text (D-341).
- Confirming D-335…D-350 as a batch: ARCHITECTURE question 39. D-337 (5) departs from the rulings' N-40 wording (bare
  `gen` is redacted, not plain), and D-337's (3) and (7) are not recorded in the document's extensions.
