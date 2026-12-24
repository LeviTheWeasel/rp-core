# MORS Lore 0.1 rev 5/6, Preset 0.1 rev 7/8, Trace 0.2 rev 5 in rp-core: the lead's decisions (D-351…D-356)

Status: lead's rulings for branch `mors-rev7` (rp-core, from `main` `84092f7`) and branch `tests-rev7` (MORS, from
`c7b9747`), 2026-12-24, short form. Target MORS `main` `c7b9747` (merge of the Trace 0.3 review, PR #10), not the
brief's `d2088bd`: Lore spec sha256 `2a2dcbae…` (revision 6), Preset spec `41defc00…` (revision 8), Trace 0.2 spec
`4c20f81f…` (revision 5, with a "superseded by Trace 0.3" header), FORMAT `ec28e3d3…`; the three schemas unchanged
(Lore `e269468a…`, Preset `9ea1709c…`, Trace `f81debe6…`). In ARCHITECTURE: revision 31, §10.7, §10.8, §14, §16,
§19.10, D-351…D-356, question 40. The feedback is `feedback/lore-0.1-rev5-notes.md` (Lore and Trace, items `L5-n`)
and `feedback/preset-0.1-rev7-notes.md` (Preset and FORMAT, items `P7-n`); readings are labelled `R7-n` in code and
tests. The previous round is `.notes/mors-rev6-decisions.md` (D-315…D-322, readings `R6-n`).

**Rulings note.** The rulings were written before building, from seven reader maps (Lore, Preset, the §8.3 budget,
Trace and FORMAT, the editors' fixture edits with a probe run, the editors' checker, the Lore fixture designs) and a
critic's pass over them, whose corrections won where they disagreed (the target is `main` `c7b9747`; the L4-11 fix
sites; the toggle on a duplicate-source block is asked, not pinned; `not_preset` stays schema-only; no reader had
designed the brief's "other" Preset cases, so the critic did; two stale USER-GUIDE counts). Inputs kept outside the
repository; this file is their short form.

## The rulings

- **Target.** MORS `main` `c7b9747`. The brief's seven hashes are `d2088bd`'s (checked equal there); the brief asks for
  `main`, and `main`'s `tests/README.md` already pins the four new hashes. The notes say so and give the four new
  hashes in full. New case descriptions cite "Preset 0.1 revision 8" / "Lore 0.1 revision 6". Trace 0.3 is not
  vendored; the vendored Lore and Preset specs' link to it (`../../trace/0.3/spec.md`) and the vendored Trace 0.2
  spec's (`../0.3/spec.md`) dangle, and `VENDOR.md` says so.
- **Repos and identities (unchanged).** rp-core commits as in earlier rounds (`-s`, the Co-Authored-By line); MORS
  commits with its own contributor identity and never name an engine or present one as the source of a rule.
  Explicit-path staging, no pushes, one full suite at a time with `TMPDIR` under the home cache; the disk is nearly
  full (no installs, no big files; temporary worktrees only under the home cache, removed by whoever makes them).
  Original material only in fixtures; neutral wording about MORS; no executable code in presets; no personal names,
  e-mails or absolute local paths in tracked files. The MORS checker runs with node_modules borrowed by a temporary
  symlink, removed afterwards; `python3 -I tools/validate.py` must pass.
- **Scope (unchanged).** Explicit text wins; where it is silent or contradictory, rp-core takes a labelled reading
  (code comment + test + feedback item, `R7-n`), and fixtures sidestep the point or name it in the description. Every
  brief §2 row is built or confirmed with a test. Out-of-table sentences that differ from rp-core: built when they
  are a FORMAT runner rule or a plain rp-core defect, otherwise reported. "Spec mistake" only for real text problems
  (none found; the items are contradictions and silences).
- **Removed range.** One `{kind: "history", from, to, count}` at the first history removal's position; examples items
  `{kind: "examples", index}` without `block`; R6-7's cross-block numbering removed; `removed: []` when nothing is
  removed. R7-11: with a hidden message between `from` and `to`, `count` is less than the id span (comment, unit test).
  The CLI prints the range; `tools/trace03` no longer folds the engine's list.
- **FORMAT runner rules at `c7b9747`.** `expect.turn` → the case is skipped (reason `turn`), never counted as passed;
  a member flat and under `turn` → case error; `engine.state_level` required; `card.examples` as one string → case
  error (R7-10; the library API unchanged); lore entries: `id` required, unique per `binding` (among all when none
  carries one), `binding` carried (default `"input"`); blocks sharing an id pair in document order; `null` compares by
  JSON equality where the spec defines it as a value (`data.fallback`, an op's `value`, a block's `reason`), elsewhere
  it means absent.
- **Preset rows.** P6-13: one pass over all blocks in document order keyed by source (`from`, plus `anchor` and
  `outlet` for `lore`, plus `name` for `channel`, compared by code points as written; `separator`/`names` don't
  count); a later block with the same key is `preset.invalid` at `/blocks/<i>/source` (`history_blocks` for history,
  `duplicate_source` otherwise), id = the block's, skipped with reason `invalid`. R7-3: an earlier block invalid for
  another reason still owns its source (literal text, and the editors' checker) — ask. R7-4: the skipped block's
  toggle stays an option (literal §3) — ask; fixtures avoid it. P6-25: a refused file also runs the reserved-name walk
  and nothing else. R7-5: a document without `format: "mors.preset"` stays schema-only — ask. P6-36: confirmed (the
  first declaration's default; the later `duplicate_variable` at `/variables/<i>/name`, no `logic.type`). P6-20: the
  partial is prompt transforms for its role at distance 0, then the history `names` prefix, and costs that. R7-6
  (which `names`): left to the step to read §8.2/§6.1 and pick the reading the text supports best; it picked the valid
  history block's `names` whether or not it runs, else the default `"group"`. R7-7: the partial's transforms read the
  state a history message's read. R6-9 superseded. P6-9: confirmed. A1: R7-8, overflow when no unit rp-core may
  remove is left — ask for the one-word fix. R6-1…R6-10 relabelled by the new text (R6-7 moot, R6-9 superseded,
  the rest text), with no behaviour change.
- **Lore rows.** L4-11: the case adapter NFC-normalises namespaces and group names before the engine, deduped per
  entry; the reported `group.name` comes out NFC. R7-9 (adapter limit): a group name with trailing whitespace makes
  the case unsupported (the engine trims). The rulings said leading or trailing; the step kept only trailing, since
  the engine trims a key that starts with its scope (`ns:` or `b:`), so a leading space survives and cannot merge two
  groups. The native producer stays raw, documented (report Trace §2's NFC `name`
  under a native policy). L4-16, L4-8, L4-9 confirmed with tests; R6-11, R6-13 and R5-13 → text. L4-10: the comparison
  matches; the engine's zero-total pick follows its gather order (U4, KNOWN-class); confirmed with a test. `iiv`: keep
  rp-core (R7-1: a repeated letter fails `regex_pattern` with `regex_errors`, a letter outside `imsu` the schema;
  `iiv` both); R7-2: a disallowed pattern whose flags fail the schema still fails `regex_pattern`; report both.
- **Fixtures.** Three domains, each: design inputs only (expectations stripped) → two blind derivations from the text
  (no rp-core, no reader maps, no other derivation) → adjudication by the text, then a third check against the reader's
  and the critic's derivations → write into MORS `tests-rev7`. Budget: the 11 designs (order-02 = `["history"]`,
  order-03 = `[]`, continue-01 with `names: "always"`), the new removal shape, R7-8 named in the descriptions of
  order-02, order-03, override-01. Preset: the critic's five designs (gate-source-01, gate-source-02, hawser-source-01,
  gate-schema-09, hawser-variable-dup-01). Lore: the 10 designs with filter-order-03 split into a cooldown and a
  greeting case; no `iiv` case. Every case carries `engine.state_level`; history ids unique; lore entries carry ids.
- **Feedback and docs.** Two notes files in the rev4/rev6 item format with: the target paragraph; every brief §2 row
  done or why, with its commit; the `iiv` answer with both sentences quoted; every `R7-n`; the critic's list of text
  problems with quoted and proposed sentences; the problems from the adjudications and the reconcile; the editors'
  checker; the fixtures with measured counts; one neutral line on "six cases list more members" (four, or five with
  `lantern`'s input, by our count). Pointer lines on the rev4/rev6 notes and here in rev6's decisions. ARCHITECTURE
  revision 31 with question 40; USER-GUIDE per the critic, the two stale counts included.

## Decisions

- **D-351. Target, rule and scope.** As the rulings: `main` `c7b9747`, not the brief's `d2088bd`; no Trace 0.3
  vendoring; explicit text wins, readings `R7-n`, nothing under `src/lore/**` changed. What `d2088bd` → `c7b9747` adds
  (Preset rev 8 §5.1, §7.7, §7.8, §8.2 distance 0, §9.4; Lore rev 6 `regex_timeout` `data.trigger`, `fired_empty` after
  transforms; the Trace 0.2 header) needed no engine change beyond the brief's table and the removed range.
- **D-352. Vendoring, the removed range and the FORMAT runner rules.** `tools/vendor-mors.ts --commit c7b9747` in one
  run; four new pins, schema hashes re-checked (unchanged), the byte copy of the Lore schema (its description
  changed); `VENDOR.md` notes the dangling Trace 0.3 link. Removal items in FORMAT's range shape, R6-7's numbering
  gone, `removed: []` without a limit (FORMAT); R7-11 for `count` over a hidden message; the CLI and `tools/trace03`
  follow. The FORMAT runner rules as the rulings (R7-10). No vendored case changed status. Commit `6ccf245`.
- **D-353. Preset rows.** `duplicate_source` (R7-3, R7-4; channel names by code points); reserved names on a refused
  file (R7-5); the continue partial rendered and costed (R7-6, R7-7; R6-9 superseded); P6-36 and P6-9 confirmed; R7-8;
  R6 labels. New `preset-rev7.test.ts` (27 tests), `format-rev7.test.ts` (16). Commit `6914eed`.
- **D-354. Lore rows.** L4-11 in the case adapter (R7-9); native producer documented; confirmation tests for L4-16,
  L4-8, L4-9, L4-10, R7-1, R7-2; labels (R6-11, R6-13, R5-13 text; revision 6 headers). Commit `07d66cf`.
- **D-355. Fixtures and the reconcile.** MORS `tests-rev7` (rebased before the pull request on `main` `82c9169`,
  which changes no `spec/`, `schemas/` or `tests/` file since `c7b9747`; same files, same identity; pull request #11;
  the checker at `82c9169`, 92 tests, gives the same findings on the new files; the hashes here are the rebased ones): `5fad9b8` (Lore: 11 cases, 8 books,
  `tests/lore/README.md`, the Lore part of `tests/README.md`; 70 → 81 cases), `61d770d` (Preset: 16 cases, the 11
  `hawser-budget-*` and 12 with a `budget`, `hawser-source-01` included, the Preset part of `tests/README.md`; 89 →
  105 cases); in every domain the two blind derivations agreed on every value; no merged case edited; no FORMAT
  proposal; `tools/validate.py` and the checker test (81) pass; the checker agrees with every new load-time finding.
  Re-vendored with per-file `--at` (pins stay `c7b9747`'s). Reconcile: every Preset case passes (105; `KNOWN` and
  `KNOWN_STALE` empty; 646 Logic rows). Lore: six new cases pass whole; `lore-filter-order-04` UNSUPPORTED
  (greetings); KNOWN `lore-group-weight-03`, `-04`, `lore-group-select-06` (no addressed group roll; `-04` also the
  tie order) and `lore-slot-order-01` (tie order). Lore totals: 81 portable cases, 37 whole, 19 with KNOWN (80
  pointers in 23 groups), 25 unsupported; 5 native snapshots, 4 whole, 1 with G-4. No rp-core bug found, no fixture
  changed. Commit `ce543f4`.
- **D-356. Feedback and docs.** `feedback/preset-0.1-rev7-notes.md` (A table rows and the fate of the P6-n items; B
  out-of-table built: the removed range, the FORMAT runner rules, the other revision 7/8 sentences; C readings `R7-n`
  and the fate of `R6-n`; D 24 problems `P7-n`; E the checker; F fixtures; G notes on the brief) and
  `feedback/lore-0.1-rev5-notes.md` (A table rows, the `iiv` answer, the fate of the L4-n items; B out-of-table; C
  readings; D 15 problems `L5-n` and the editors' tools; E fixtures). Pointer lines on the rev4/rev6 notes.
  ARCHITECTURE revision 31 (§10.7, §10.8, §14, §16, question 40, §19.10, the decisions, the revision notes);
  USER-GUIDE: one block per source, reserved names on refused files, the case fields (`state_level` required,
  `examples` as dialogues, lore ids and `binding`, `reply.id`, `expect.turn`), the feedback links, the case count
  (105), the suite example and the Lore counts (both stale since earlier revisions). Pointer lines in
  `.notes/mors-rev6-decisions.md`. Commit "mors rev7: feedback notes and docs".
- **D-357. Review fixes.** Four reviews (code, fixtures, notes, rulings): no high-severity defect. rp-core:
  `runCaseFile` reports a run error before the `turn` skip; R7-12 (a continue with a target and another `reply.id` is a
  case error); a listed `writes[].value` compares by JSON equality (FORMAT "an operation's value"); prompt-transform
  records name a lore entry of a binding other than `"input"` as `lore:<binding>:<id>`; `tools/trace03`: the
  prompt-target order is antisymmetric (`promptKindOrder`), the suite checks flat-and-`turn` collisions with case.ts
  `turnCollisions` and reports them as not run with a case error; stale comments, the CLI help, the trace03 README
  and one test title fixed. MORS `c96a626`: `reading` on the `budget.overflow` item of order-02, order-03 and
  override-01; README fixes (stale example, revision 5/6 note, rewrap; the Lore `budget_used` rule);
  `lore-static-regex-03` description. Re-vendored (`VENDOR.md` names `c96a626`; the dangling-link note covers Trace
  0.2). Notes: the counts (12 with a `budget`, three "other" bullets, nine Lore bullets, three Lore table rows), the
  L5-18 proposed sentence, R7-4's code location, "Open questions, Q11", two trimmed quotes; ARCHITECTURE pointers
  under D-336 and D-342. Not acted on: a stray scratch folder another agent left in the home cache (left to its owner) and the
  push and post-merge re-vendoring notes (no push by agents).
