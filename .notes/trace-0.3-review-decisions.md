# MORS Trace 0.3 draft review in rp-core: the lead's decisions (D-323…D-334)

Status: lead's rulings for branch `trace-0.3-review` (rp-core, from `main` `4548bcc`), 2026-12-24, short form. Target:
the draft pull request MORS-RP/mors#10, branch `trace-0.3`, commit `f9995f5` (MORS `main` `273e78b`); spec sha256
`8d1d78de…98b2`, schema `d6d3ba6b…c9bc9`, `lantern-turn.json` `733b988d…fce4f`, `lantern-turn.redacted.json`
`d2eec8df…95dd8` (full hashes in the feedback header). The brief: "review the MORS Trace 0.3 draft — can your engine
produce it?" (draft of 2026-12-24). In ARCHITECTURE: revision 29, §10.7, §14, §16, §19.10, question 38. The feedback is
`feedback/trace-0.3-draft-notes.md` (items `T3-n`). The previous round is `.notes/mors-rev6-decisions.md` (D-315…D-322).

**Rulings note.** The rulings were written before building, from seven reader maps (core rules, assembly, commit and
events, examples, privacy, size, PR #10 outside Trace) and a critic's pass over them, whose errata won where they
disagreed (`message_count`'s "definition" was rp-core's own doc comment, not spec text; eight `when` reads in Lantern,
not seven; the "31 reads" is in the PR body; the size model left out two terms that grow with the chat on every turn,
`removed` and transform targets on removed messages; a continue's `continue_mismatch` wording matches Preset §8.2).
Inputs kept outside the repository; this file is their short form.

## The rulings

- **Repos and identities (unchanged).** rp-core commits as in earlier rounds (`-s`, the Co-Authored-By line), explicit
  paths, nothing pushed. The MORS clone is read only (`git show` of `origin/pr-10`); nothing is written there. The disk
  is nearly full: no installs, no big files, `TMPDIR` under the home cache, no multi-turn trace document written to disk.
  Original material only; neutral wording about MORS; no personal names, e-mails or absolute local paths in tracked
  files; a private chat, not in the repository, appears only as aggregate sizes.
- **Scope.** "Do not implement Trace 0.3 beyond the runner experiment in section 1 until the text settles." No Trace
  0.3 producer in `src/`; no change to the Trace 0.2 output, the native producer, the CLI or any conformance result;
  the draft schema is not vendored (tools take its path).
- **Feedback order (D4).** Problems first: (a) checks that fail correct traces; (b) §6 classification; (c) the
  strict-extension claim; (d) the rest, PR #10's Lore/Preset/FORMAT sentences and the CHANGELOG. Then the brief's
  §1–§5 and corrections of the record.

## Decisions

- **D-323. No Trace 0.3 producer; the experiment's place.** rp-core does not produce Trace 0.3 while the draft is a
  draft. The engine gains only opt-in observers (D-324); everything else is a tool in `tools/trace03/` (README: "an
  experiment against the Trace 0.3 draft of 2026-12-24; not a producer; will change or go when the text settles"):
  `map.ts` (a case run to a 0.3 document; `--align`, `--redact`), `checks.ts` (the draft schema through ajv 2020,
  the cheap §7 checks, the §6.2 comparison), `preset-case-trace.ts` and `compare.ts` (command lines), `suite.ts`,
  `synth-chat.ts`, `size.ts`. The draft files are extracted to the home cache when a tool needs them. Commits
  `ce9a936`, `de98858`.
- **D-324. Observers at the five drop sites (D1).** `src/mors/preset/observe.ts` (`PresetObserver`): transform `when`
  reads and the per-target outcome, find/replace tag reads (`transforms.ts`); capture `when` reads (`state.ts`);
  held-pick reads (`logic/functions.ts` via `LogicEnv.onHeldPick` and `FnContext.pickHeld`); the lore entries behind a
  block message and the example dialogue, message and separator indexes (`assemble.ts`). Optional members of
  `AssemblyHooks`, `StateHooks` (so `CaseHooks`), `PromptTransformOptions`, `TransformContext`, `CaptureRunArgs`; every
  call site guarded and labelled "observer for the Trace 0.3 draft experiment (tools/trace03); no effect when absent".
  `test/mors-preset/trace03-observers.test.ts` (12 tests): each site fires with the right data, the same result without
  an observer, a Lantern run with and without. The resolved placement of a block that ran without messages (a sixth
  datum the engine drops) is not an observer: the tool derives it and flags it as tool-derived.
- **D-325. Two Lantern runs (D2).** Strict (only what the case and §3.4 give; placeholders listed in the document's
  `extensions`) and inputs-aligned (`--align` copies `reply.message_id`, `run.mode`, `run.seed`, `run.cost`,
  `run.settings` and `message_count` from the example). Result: strict differs in four inputs (`transform_timeout_ms`,
  `context_limit`, `message_count`, `reply.message_id`: example or spec faults) and no decision; aligned equals the
  example on every member that is not informative; no engine defect. Both documents and both examples get the same two
  `ref_unresolved` findings (a spec contradiction). The redacted run equals the redacted example (68 objects, same
  digests and `key_id`), and an independent recomputation of the 68 digests matches.
- **D-326. The suite-wide run (D3).** All 89 vendored Preset cases (81 run, 8 refused presets): schema 81/81 valid
  (redacted 81/81); §7 findings only `ref_unresolved` (12 cases, 35 refs), `commit_mismatch` (5 continue cases: the
  target's template part) and `capture_mismatch` (6 continue cases, 12 ranges); `state_drift` on 5 of 6 continue cases
  under "through the target", 6 of 6 under "before", none on normal turns; the Annex A round trip reproduces
  `compareCase` on 89/89 with the same paths and no insensitive member. On normal turns `state_drift` holds by
  construction (the check replays the history with the function that built the snapshot); only the continue readings
  test the rule. Probes in memory (not fixtures): a key-path
  write (`staged_mismatch` literal reading), two examples blocks (identical removals, schema-valid), a target-less
  continue (`continue_mismatch` twice), a quiet turn (clean).
- **D-327. Size measurement (D5).** A seeded synthetic chat shaped like a private chat's aggregate figures, as cases at
  t up to 500, W 16 384 and 64 512, three forms with and without `summarise_above: 256`, measured in memory; the lore
  part added from Trace 0.2 numbers. Full turn at t = 500 ~353 KB (W 64 512) plus ~78 KB lore; structure-only HMAC ~122
  KB, growing ~190 B per turn of chat; 500-turn documents ~193 MB full, ~42 MB HMAC (`size.ts --totals`). Answer: too
  large to diff, and a text pool alone does not fix it (`removed`, transforms on removed messages, accumulating state).
- **D-328. The feedback (D4).** `feedback/trace-0.3-draft-notes.md`, 72 items `T3-n` (70, plus T3-71 and T3-72 from
  review) ranked as the rulings say, then the Lantern turn, record kinds (case runner / library and live chats), size,
  privacy, the open points, two corrections of the record (AS20's preview; P6-38 item 7 over-claimed origins).
- **D-329. Native producers' assembly (D6).** The notes argue that §8's question needs a yes: rp-core's live engine
  does not run MORS presets, so on real chats it can claim only `lore`; a kind with messages and native origins, without
  blocks, options or state, would let the trace's third purpose hold for such engines.
- **D-330. `no_match` (D7).** Propose the author's signal ("true when the capture ran, its matching succeeded, and it
  found nothing"); give the alternative (keep the derived definition and change Preset §9.4's sentence).
- **D-331. `info` on every record (D8).** Ask for it; it is where producers' extras go under a strict schema.
- **D-332. rp-core defects named by the maps: no engine change.** Capture `ops` kept after a failed op, `matches: []`
  without `no_match` after a matching failure, picks listed at S0, read summaries always on: Preset 0.1 at `08fc454`
  does not decide the first, third and fourth (only the draft and PR #10 do), so the engine is unchanged and the mapper
  writes the draft's form, noting each occurrence (the first occurs in 6 cases; the others in none). Reported in the
  notes (T3-45, T3-52, F.6, G.1). The second is decided by FORMAT, not Preset: D-334.
- **D-333. Tool readings, kept as they are.** Under `--redact` the mapper drops every diagnostic `message` and redacts
  non-normative `data` strings (`DATA_KEPT`); this over-redacts ids in `data` in 9 cases and is reported as waiting for
  the text (T3-62), not tuned. `message_count` follows rp-core's 0.2 convention in the strict run. Read values above
  rp-core's summary threshold are noted per read (none in the suite); `size.ts` restores the snapshot's value for reads
  of a plain chat variable.

- **D-334. Review fixes (three reviews: notes text, code, rulings).** (1) The case adapter builds a capture record
  with `matches: []` as `no_match: true`: the vendored FORMAT at `08fc454` says a capture "with no match, whether it
  ran or not, has `no_match: true`", and round 6 already let FORMAT decide the case record (5dd02e6); the engine's own
  record is unchanged (D-332 holds), no vendored case reaches it, a test in `test/mors-preset/integration.test.ts`
  quotes the sentence; undone by one line if the lead does not count FORMAT. (2) The layout observer lists no lore
  entry for a message whose content is `""` (`keep_empty` over whitespace) or for a block whose `content` never reads
  `source`; a `content` that reads `source` without outputting it stays a documented limit. (3) The transform
  observer's helpers are hoisted out of the target loop (nothing allocated per target without an observer); the label
  comment also sits on every call site. (4) Tools: `run.cost` is an input only on a turn with a removal, a `trimmed`
  block or a lore budget stop (§6.1 "The counter"); measured `units` are compared; write paths are parsed by segment;
  `--align` copies only what the case lacks; mapper and comparator tests; `size.ts --totals` (fit over t = 100, 200,
  277, 300, 400, 500, totals at 277 and 500); rumour text has its own random stream, so the 1/1 chat has the 1/5 text
  and the 1/1 rows were re-measured. (5) Notes: T3-71, T3-72, the corrected proposals, section D from `--totals`,
  72 items (7 wrong, 24 contradictions, 37 silences, 4 editorial).

## Open items (for the lead or the fixer)

- D-334 (1) was a fixer's call under the round-6 precedent; the lead kept it (adapter only, FORMAT at `08fc454`
  decides the record, no vendored case changes).
- `DATA_KEPT` stays as is until the text decides T3-62 (D-333).
- Coverage the suite lacks: `when_false` (unit tests only), a key-path write over a redacted map, the probes as cases
  (they would need upstream review).
- The full test suite was run once by the fixer at the end (8680 pass, 4 skip, 1 known unrelated failure).
