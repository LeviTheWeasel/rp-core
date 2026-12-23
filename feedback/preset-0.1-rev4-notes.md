# MORS Preset 0.1, revision 4: notes from rp-core

> **Superseded in part:** revision 5 of 2026-12-23 (MORS c9710e5) answered this report; what rp-core did about it, and what is still open in the revised text, is in [`preset-0.1-rev5-notes.md`](preset-0.1-rev5-notes.md). This report is kept as it was written.

rp-core, 23.12.2026. These notes answer the editors' brief of 2026-12-23 for revision 4 of MORS Preset 0.1, which
answers rp-core's notes on revision 3 (`feedback/preset-0.1-rev3-notes.md`, which stays as the editors triaged it).
The Lore 0.1 revision 2 and Trace 0.2 revision 2 rows of the same brief are in `feedback/lore-0.1-rev2-notes.md`. The
target is MORS-RP/mors `main` at `ff1831c` (spec commit `5a435d8`): spec `spec/preset/0.1/spec.md`, sha256
`61636f28…`; schema `schemas/preset/0.1/schema.json`, sha256 `d5214919…`; `tests/FORMAT.md` `0effd667…`.

The work was done in this order: the whole spec and schema diff (from `ca59428`) was read against rp-core, the
brief's table row by row and every other changed sentence; rp-core was changed for every table row and for the
out-of-table sentences that answer one of rp-core's own notes or show a plain rp-core defect (section B); the new
fixtures' expectations were derived from the text by hand, twice and independently, without running rp-core; the
two derivations were adjudicated and then compared with rp-core: all 64 cases and all 646 Logic rows passed, so no
fixture was bent and no rp-core code changed in that step. The rule was the same as before: **explicit text wins**;
where the text is silent or contradicts itself, rp-core takes a labelled reading (a code comment, a test and an item
here), and the fixtures either sidestep the point or carry a `reading`.

The module is `src/mors/preset/`; the CLI is `rp-core preset check | run | test` (`docs/USER-GUIDE.md`, "MORS
presets (draft standard)"). Every "rp-core now" below was checked against rp-core on 23.12.2026.

**Ids.** `P3-n`, `D-n` and `R3-n` are the ids of the revision 3 notes, which the brief's table uses. `R4-n` is a
reading rp-core takes for these revisions (labelled `R4-n` in code and tests; the list is shared with the Lore notes:
section C.1 here lists all nineteen and where each lives). `D4-n` is a sentence outside the brief's table where
rp-core differed (section B). `P4-n` is a problem in the revision 4 text (section C).

**Sections.** A. The brief's table, row by row. B. Differences outside the table: implemented or reported. C.
Problems in the revision 4 text, with every reading. D. The fixtures.

**Counts.** A: 15 rows (the Confirm row split into its four items), all done (9 with a code change, 6 already so,
relabelled). B: 9 items (4 implemented, 5
reported). C: 19 readings (8 in the Preset code, 11 in the Lore and Trace code), 19 problems. D: 13 new cases, 24
existing cases changed, 21 new Logic rows (625 → 646), no FORMAT proposal.

**Commits.** rp-core branch `mors-rev4` (from `main` `31f1642`): `7f5a953` (vendor `ff1831c`, schema `maximum`, the
new hint fields), `3aabc90` (the Preset rows), `6439054` and `0d12d20` (Lore and Trace), `f43572d` (re-vendor the
fixtures), `7ea4455` (these notes and the docs), and the review-fix commit after it. MORS branch `tests-rev4` (from
`ff1831c`): `176f551` (Lore fixtures), `f261c4d` (Preset fixtures), `bc34d6a` (review fixes to both). Neither branch is pushed; the pull request the brief asks for is not
opened yet.

## A. The brief's table

Every row is done. Files are under `src/mors/preset/` unless they say otherwise; tests are in `test/mors-preset/`
(the new rows mostly in `preset-rev4.test.ts`).

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| P3-30, D-6 | done | (a) §6.3: the load-time `lore.unbound_anchor` when a preset places neither character anchor was already there; relabelled as the MUST it now is. (b) §5.3: new `block.override_ignored` (warning) at `/blocks/<i>/override`, on each history-source block that carries `override` (an extra, invalid one too), at load only; the assembly still ignores the override. (c) §4.1: `==` / `!=` between a multi-select `opt.<id>` and a string literal is `logic.type` (warning) at load, positioned at the operator, either operand order, informative `data.check: "multi_select_equality"`; an option counts as multi-select by its declared `max`, even if it is invalid; in every unit kind (block and option `when`, capture and transform `when`, templates); the unit stays valid. | R4-12, R4-13 | `3aabc90` |
| D-11 | done | `state.ts`: `merge` counts `null` on either side as `{}`; a `null` source merges nothing; `null` into `null` gives `{}`. | R4-14 | `3aabc90` |
| D-RE2 | done | `logic/functions.ts` (`repeatCountError`, exported from `logic/index.ts` and shared with the Lore validator): along any chain of nested braced quantifiers the counts multiply to at most 1,000; the count of `{n}` and `{n,}` is n, of `{m,n}` n, and 0 counts as 1; a closed group's value reaches the enclosing group even without a quantifier; unbraced quantifiers neither count nor break the chain; the single-number rule runs first, one error per literal. Literal → `logic.parse` at the literal at load; computed → `false` + `logic.type` (informative `reason: "product_too_large"`). rp-core's matcher is linear (re2js), so the time budget does not apply. | R4-15 | `3aabc90` |
| P3-1, R3-12 | done, no change | A failed `as: "bool"` already was `capture.error` with `reason: "not_bool"`; relabelled (§9.4 lists it now). | — | `3aabc90` |
| D-5 | done | `logic/values.ts`: `size` is the UTF-8 length of the output form (§7.6) for every value: strings, lists (`", "` between items) and maps (canonical JSON), memoised per node and capped, so a shared structure is measured once; the text of each transform tag too. A list of 349,526 one-letter strings is exactly 1 MiB and passes; one more is `logic.limit` `size`. | — | `3aabc90` |
| D-7 | done | `transforms.ts`: a `find` made only of tags (output and comment tags) whose output tags all give `""` does nothing for that message: no `(?:)` run, the `replace` tags are not evaluated, no record, not counted as applied. A `find` with any other pattern text runs (`o{{ x }}` with an empty `x` is `o(?:)`). The text is narrower than the brief's wording (B, D4-14). | R4-16 | `3aabc90` |
| D-10 | done | `load.ts`: `block.depth_without_history` at load once per block with a depth placement (a switch counts once, also when only some cases are depth; an invalid switch by its `default`), when there is no valid history block. The check runs after the hooks, so a history block with a parse error or a duplicate id counts as absent; invalid depth blocks still count. | R4-17 | `3aabc90` |
| P3-11 | done | `logic/parse.ts`: an error at the end of an expression points just after its last character that is not whitespace (`"opt "`, `"1 + "`, a trailing newline): one rule for every end-of-input error of a standalone expression. | — | `3aabc90` |
| P3-28 | done, no change | A schema-invalid preset is refused as a whole (as before); relabelled from reading R3-13 to §7.8. | — | `3aabc90` |
| P3-16, P3-18 | done, no change | Tag positions in `find` are judged by `u`-flag syntax, and in a run of three or more `{` the leftmost `{{` starts the tag (`regex/escape.ts`), as before; relabelled from readings R3-5…R3-7 to §7.1 and §10.3. | — | `3aabc90` |
| E1–E3 | done | `schema-0.1.json` is the revision 4 schema (the shared interpreter gained `maximum`); `types.ts` has `sampling.bias` (`[{text, value}]`, −100…100), `reasoning_effort` `auto`/`min`/`max` and top-level `delivery` (`merge_system_messages`, `names_field`); `trim: [""]` is valid. The hints load without a diagnostic, stay in the loaded preset as written and do not change the assembled messages, block decisions or diagnostics (`hints.test.ts`). rp-core plays no MORS preset in a chat and has no adapter that would read them. | — | `7f5a953` |
| Confirm: D-4 | agrees | `not` opens a depth level like `-`: rp-core already counts every prefix operator (`logic/parse.ts`); the vendored row `limit.depth_long_chain_is_flat` passes. | — | — |
| Confirm: P3-31 | agrees | The op paths are as §14 says (`/captures/<i>/ops/<j>`, the later item's `id`, `/variables/<i>/name`, …). One path differs and is reported (B, `state.replay`). | — | — |
| Confirm: P3-3 | changed | `state.ts`: a continue's `stored` and `display` transforms read `state_after` (the new commit, then the target's manual commits), as §9.4 and §9.6 now say; before, they read the state without the manual commits. The snapshot rule (manual commits in, capture part out) is unchanged. | — | `3aabc90` |
| Confirm: R3-17 | agrees | §10.4's exception list matches rp-core (`check.ts`: a transform whose `find` has a load error gets no per-transform `transform.not_portable`); nothing to narrow. Relabelled. | — | `3aabc90` |

The brief's other parts:
- **§1 Vendor and re-read.** Done (`7f5a953`): spec, schema, `tests/**` and examples from `ff1831c` in one run; then
  the new and changed fixture files from MORS `tests-rev4` `f261c4d` with per-file `--at` (`f43572d`).
  `vendor.test.ts` pins all seven hashes of the brief; the Logic table runner's `KNOWN_STALE` and the preset case
  runner's `KNOWN` are empty.
- **§3 Fixtures.** Done on MORS `tests-rev4` (section D).
- **§4 Feedback.** This file and the Lore notes. The Lore §6.3 follow-up rows (P63-*) are in the Lore notes' table;
  their Preset side is P63-12 below.

**P63-12 (from the Lore table), the Preset side.** `assemble.ts`: the drop set is decided before the prompt
transforms: an unplaced `named` outlet, Author's Note slots while the note is out, and an ordinary slot with no
placed anchor and no fallback are dropped, and dropped entries are not transformed (a transform error on one is not
reported); transform records name entries by their full-list index (`lore:<index>`); `lore.unbound_anchor` counts use
the slot's entries. Append slots whose field the preset never reads are not "dropped": they are transformed and their
text goes nowhere (P4-14). An entry whose text is `""` at join time, after the transforms, is not joined (R4-3).
Tests in `preset-rev4.test.ts`; MORS case `brine-dropped-01`.

## B. Differences outside the table

The brief: "If a sentence now says something different from what rp-core does and it is not in these tables, that is
a mistake in the spec: report it." Where the sentence answers one of rp-core's own notes (the CHANGELOG "Decided"
and "Clarified" lists) or shows a plain rp-core defect, rp-core now does what it says; the rest is reported only, and
rp-core is unchanged there.

### B.1 Implemented

**D4-4. §13: a template or expression that does not parse adds nothing to the derived profiles.** *Implemented.*
- *What.* §13: "A member counts when it is present with a value other than its default …, whether or not its item is
  valid; a template or expression that does not parse adds nothing of its own." rp-core collected profile facts from
  the parser's recovered tree, so a block with one bad tag and a `{{#set turn.x = 1}}` elsewhere still added Logic.
- *Where.* §13; CHANGELOG "text that doesn't parse adds nothing".
- *Why it matters.* The derived set, and the `preset.profiles` warning, differ.
- *Proposed.* Say what "does not parse" means (P4-7).
- *rp-core now.* A unit the parser rejects adds nothing (`parsed` on compiled units; `load.ts` `deriveProfiles`);
  "does not parse" is a syntax error from the parser, not a static-rule error (reading R4-1; `3aabc90`). Since the
  review the parser marks the errors §7.8 lists apart from "parse errors" (unknown roots or functions, wrong arity,
  writes to read-only roots, `choice_label` / `choice_text` without a literal id, a `matches()` literal that is not
  allowed) as rule errors, so a unit with only those still counts; before, every error the parser reported made the
  unit count for nothing (`{{ chat.x }}{{ len(1, 2) }}` lost its `chat` read). Tests in `load.test.ts`,
  `preset-rev3-logic.test.ts`, `preset-rev4.test.ts`.

**D4-5. Schema: an empty string in `trim` is allowed.** *Implemented.*
- *What.* `Transform.trim.items` lost `minLength: 1`; §10.3 already ignored empty strings.
- *Where.* Schema; §10.3.
- *Why it matters.* rp-core refused such a preset whole.
- *Proposed.* No text change.
- *rp-core now.* The revision 4 schema (`7f5a953`); `pennant-hints-01` has `trim: ["", …]`.

**Lore §5 joining: an entry empty at join time is left out.** *Implemented.* Preset §6.3 joins lore entries "as the
lore spec says", and Lore §5 joins no empty entry; rp-core joined `""` with a stray joiner. Now an entry whose text is
`""` at join time, after the prompt transforms, is not joined (reading R4-3, `3aabc90`). The gap in the text is P4-15.

**FORMAT adopts rp-core's revision 3 proposals.** *Relabelled.* The case runner's comments called the three members
"FORMAT proposal, rp-core 2026-12-23"; FORMAT at `ff1831c` adopts them, and the comments now cite FORMAT.

### B.2 Reported only

**D4-14. The brief's D-7 wording is wider than the text.**
- *What.* The brief: "a `find` that is empty after interpolation does nothing". §10.3: "A `find` made only of tags
  (output and comment tags, nothing else) whose output tags all give `""` does nothing for that message."
- *Where.* §10.3; the brief's table.
- *Why it matters.* `o{{ x }}` with an empty `x` is "empty after interpolation" in no sense, yet under the brief's
  words one could skip any `find` whose tags give `""`.
- *Proposed.* None: the text is right; the brief's summary is loose.
- *rp-core now.* Follows the text (R4-16); `slipway-display-01` has a transform `oar` that still runs.

**`transform.not_portable` (info) for a passing `profile: "native"` transform: its path.** §14 gives `find` for
pattern problems; rp-core reports this info-level item at `/transforms/<i>/profile`, the member that asks for it.
Kept; P4-12.

**`state.replay`: the path.** §9.6: "a path to the operation in the host's record". rp-core gives
`/history/<n>/manual/<m>/ops/<k>`; FORMAT's example points at the manual commit (`/history/2/manual/0`) for a commit
that is "skipped whole". Kept; P4-10. `ledger-continue-manual-04`/`-05` leave `path` unlisted.

**`block.override_ignored` and §4.1 lint at run time.** §14's last paragraph can be read as asking an engine to report
load warnings again in a run. rp-core reports both at load only (R4-12; the lint is static by nature). P4-1, P4-4.

**D-9, Annex B splitter.** Not revisited by revision 4; still a known difference (revision 3 notes, D-9).

## C. Problems in the revision 4 text

### C.1 The readings rp-core takes

Each reading is labelled `R4-n` in the code and its tests; the fixtures that rest on one say so in plain words (no
rp-core ids). The Lore and Trace readings are explained in the Lore notes (D.1); they are listed here so the whole
set is in one place.

| Reading | What rp-core does | Code | Tests | Fixtures | Item |
|---|---|---|---|---|---|
| R4-1 | "Does not parse" (§13) is a syntax error from the parser; a static-rule error still lets the unit count: the ones the parser finds (§7.8: unknown root or function, arity, a read-only write, a `choice_*` id that is not a literal, a disallowed `matches()` literal; marked `rule`) and the later checks (a forbidden root, `bare_option_root`). | `load.ts`, `logic/parse.ts`, `logic/index.ts` | `load.test.ts`, `preset-rev3-logic.test.ts`, `preset-rev4.test.ts` | sidestepped (`tide-profiles-05` is unaffected either way) | P4-7 |
| R4-2 | Under fixed Lore costs, every entry of a bound book must be listed, else the case is invalid. | `src/mors/lore/case.ts` | `test/mors-lore/cases.test.ts` | sidestepped | Lore L2-1 |
| R4-3 | A lore entry whose text is `""` at join time, after the prompt transforms, is not joined; whitespace is text. | `assemble.ts` | `preset-rev4.test.ts` | sidestepped | P4-15 |
| R4-4 | An unbound Lore book takes no part; its entries get no decisions. | `src/mors/lore/check.ts`, `case.ts` | `check.test.ts`, `cases.test.ts` | sidestepped | Lore L2-11 |
| R4-5 | Lore parents resolve over every entry with an id; `parent_cycle` on each entry on a cycle. | `check.ts` | `check.test.ts` | nominal | Lore L2-9 |
| R4-6 | One `lore.invalid` per (entry, check). | `check.ts` | `check.test.ts` | sidestepped | Lore L2-7 |
| R4-7 | An entry without a usable id: ref `<binding>/#<index>`. | `check.ts` | `check.test.ts` | sidestepped | Lore L2-8 |
| R4-8 | A group's effective `select`: its first member valid apart from `zero_weights`. | `check.ts`, `case.ts` | `check.test.ts`, `cases.test.ts` | nominal | Lore L2-4 |
| R4-9 | One `group_select` per member whose `select` differs, with its ref. | `check.ts` | `check.test.ts` | `lore-group-select-01` | Lore L2-3 |
| R4-10 | Disabled and invalid is `invalid`. | `check.ts` | `check.test.ts` | sidestepped | Lore L2-10 |
| R4-11 | A repeated regex flag: `regex_pattern`, the pattern in `regex_errors`. | `check.ts` | `check.test.ts` | `lore-static-regex-02` | Lore L2-6 |
| R4-12 | `block.override_ignored` at load only, on each history-source block that carries `override`. | `load.ts` | `preset-rev4.test.ts` | `crane-override-01` (the count: no run-time copy) | P4-1 |
| R4-13 | The §4.1 multi-select lint points at the `==`/`!=` operator, either operand order; informative `data.check: "multi_select_equality"`; multi-select by declared `max`, also for an invalid option. | `check.ts`, `logic/index.ts` | `preset-rev4.test.ts` | `tally-multi-01` (`pos` left out; the reversed item) | P4-4 |
| R4-14 | `merge` with `null` into `null` gives `{}`. | `state.ts` | `state.test.ts` | sidestepped (`skiff-merge-null-01` has a map target) | P4-8 |
| R4-15 | Plain groups and unbraced quantifiers neither count nor break a product chain; a closed group's value reaches its enclosing group; one `logic.parse` per pattern literal, the single-number rule first. | `logic/functions.ts` | `preset-rev4.test.ts`, `test/mors-lore/check.test.ts` | rows `parse.matches_literal_nested_product_through_optional`, `parse.matches_literal_count_and_product_one_error`; `lore-regex-count-01` | P4-6 |
| R4-16 | A do-nothing `find` (§10.3): the `replace` tags are not evaluated, and the transform is not counted as applied. | `transforms.ts` | `preset-rev4.test.ts` | sidestepped (`slipway-display-01` has no replace tag that could report) | P4-11 |
| R4-17 | For the load-time `block.depth_without_history`, invalid depth blocks count; an invalid switch counts by its `default`. | `load.ts` | `preset-rev4.test.ts` | sidestepped (`berth-depth-01`'s depth blocks are valid) | P4-5 |
| R4-18 | Trace `cost.left` is limit − used, unclamped. | `src/explain/map.ts`, `src/lore/engine.ts` | `test/explain/map.test.ts`, `build.test.ts`, `engine-fields.test.ts` | nominal | Lore L2-27 |
| R4-19 | Lore lints go on valid entries only. | `src/mors/lore/check.ts` | `test/mors-lore/check.test.ts` | sidestepped | Lore L2-39 |

The revision 3 readings R3-1 … R3-17 are all settled by revision 4 (the CHANGELOG's "Decided" and "Clarified" lists,
the readings dropped from the fixtures); the code and tests that carried their labels now cite the section instead.

### C.2 Load-time warnings (§4.1, §5.3, §5.4, §6.3, §14)

**P4-1. `block.override_ignored`: load only, and several history blocks.**
- *What.* §5.3 names validators only and §14 gives only a load form, but §14's last paragraph (engines report load
  diagnostics) can be read as asking an engine for a run-time copy. With several history blocks (one valid, an extra
  invalid one), is it one item per block that carries `override`, or only for the block that counts?
- *Where.* §5.3, §14.
- *Why it matters.* The count, under "no extra diagnostic"; `crane-override-01` carries a reading on it.
- *Proposed.* §14 row: "at load only, for each history-source block that carries `override`" (as §10.4 says for
  `transform.not_portable`).
- *rp-core now.* As proposed (R4-12).

**P4-2. `lore.unbound_anchor`: the two forms cannot be told apart.**
- *What.* Neither the load warning (no character anchor placed) nor the run report (an unplaced anchor with entries)
  has an id, a path or normative `data`, so the two, and reports for different anchors, are the same item in a case.
- *Where.* §6.3, §14.
- *Why it matters.* `jetty-anchor-02` can assert only two items of the same code and level.
- *Proposed.* Normative `data.anchor` (slot key) and `data.fallback` for the run form; a fixed path, or "no path", for
  the load form.
- *rp-core now.* The load form at `/blocks` with informative `data.check: "no_character_anchor"`; the run form
  without a path, informative `data` naming the anchor and its fallback.

**P4-3. The §6.3 fallback sentence reads circularly.**
- *What.* "appended to `after_character`, else to `before_character`, else dropped": for an unplaced
  `after_character` itself, "appended to `after_character`" is the slot that is not placed.
- *Where.* §6.3.
- *Proposed.* "to `after_character` if it is placed, else to `before_character` if it is placed, else dropped".
- *rp-core now.* As proposed.

**P4-4. The §4.1 multi-select lint: position, operand order, data, load only.**
- *What.* The text does not fix where the `logic.type` lint points, whether "between" is order-free, whether it has
  a `data.check`, or that it is load-only (§7.4 gives no run-time diagnostic; §14's last paragraph may suggest one).
  §14 positions are defined for load errors only.
- *Where.* §4.1, §7.4, §14.
- *Why it matters.* `tally-multi-01` leaves `pos` out and carries a reading on the reversed item.
- *Proposed.* "at load, at the operator, in either operand order".
- *rp-core now.* As proposed, informative `data.check: "multi_select_equality"` (R4-13).

**P4-5. `block.depth_without_history`: the forms, and what counts.**
- *What.* (a) The per-assembly form (§5.4) names no id or path, and whether it is reported when there are no depth
  insertions at all is not said. (b) The load form: whether invalid depth blocks count, how an invalid switch (whose
  `cases` cannot be read) counts, and whether a switch with only some depth cases counts.
- *Where.* §5.4, §14.
- *Why it matters.* Counts under "no extra diagnostic"; `berth-depth-01` was built to sidestep (b).
- *Proposed.* "once for each block with a depth placement, valid or not (a placement switch counts once, an invalid
  one by its `default`)"; and the run form "once per assembly that has depth insertions".
- *rp-core now.* As proposed for (b) (R4-17); the run form once per assembly with insertions.

### C.3 MORS Logic and `matches()` (§7, §13)

**P4-6. The product rule: chains, and how many errors.**
- *What.* "along any chain of nested braced quantifiers" does not say that a plain group closes over its content
  (`(?:(?:a{100})){11}`), nor whether an unbraced quantifier between two braced ones is part of the chain
  (`(?:(?:a{100})*){11}`); automaton-based matchers, which the rule exists for, refuse all such patterns. Nor how many `logic.parse` items a literal
  gets when both the single-number rule and the product fail (§7.5 "at the pattern literal" against §7.8 "they report
  every error they find").
- *Where.* §7.5, §7.8; Lore §6.2 by reference.
- *Why it matters.* Validity of patterns and triggers; two new Logic rows carry readings.
- *Proposed.* "Plain groups and unbraced quantifiers neither count nor break a chain"; "one `logic.parse` per pattern
  literal".
- *rp-core now.* As proposed (R4-15); the three rows `(?:(?:a{100})){11}`, `(?:x(?:a{100})y){11}`,
  `(?:(?:a{1000}){0}){2}` are refused.

**P4-7. §13 "does not parse".**
- *What.* "a template or expression that does not parse adds nothing of its own": a syntax error only, or every
  `logic.parse` load error (a forbidden root such as `turn.x` in a transform `when` parses but is `logic.parse`)?
- *Where.* §13.
- *Proposed.* "that the grammar rejects (a syntax error)", and name the §7.8 load errors that are not one (unknown
  roots or functions, arity, …), since they are reported with the same code, `logic.parse`.
- *rp-core now.* As proposed (R4-1): only a syntax error makes a unit count for nothing.

### C.4 State (§9)

**P4-8. `merge` with `null` on both sides; the recorded op.**
- *What.* §9.4: "`null` on either side counts as `{}`, so a `null` source changes nothing". With both sides `null`,
  the first half gives `{}` and the second says nothing changes (the variable stays `null`). And the resolved op of a
  `null` source is recorded as `value: null` though it changes nothing: implied by §9.5 "values parsed", not said.
- *Where.* §9.4, §9.5.
- *Proposed.* "… so a `null` source changes nothing, except that a `null` variable becomes `{}`"; and "the op is
  recorded as resolved".
- *rp-core now.* `{}` (R4-14); the op is recorded (`skiff-merge-null-01`).

**P4-9. The state a continue's `stored` and `display` transforms read is only derivable.**
- *What.* §10.3 "includes the message's own commit" names no manual commits; §9.6 does. Revision 4 confirms the rule
  (P3-3), but a reader has to combine three places.
- *Where.* §9.4 Continue, §9.6, §10.3.
- *Proposed.* §10.3: "for a continue, the state after the new commit and the target's manual commits (9.6)".
- *rp-core now.* `state_after` (A, P3-3).

**P4-10. The `state.replay` path.** §9.6 "a path to the operation in the host's record" against FORMAT's examples
`/history/3/commit/captures/1` (an operation) and `/history/2/manual/0` (a manual commit, the whole-commit case:
"skipped whole"); the conflict is about the second only. *Proposed:* "a path to the operation, or to the
commit when it is skipped whole". *rp-core now:* `/history/<n>/manual/<m>/ops/<k>`.

### C.5 Transforms and lore slots (§6.3, §10)

**P4-11. §10.2 against §10.3: a do-nothing `find`.**
- *What.* §10.2 evaluates the `replace` tags before the pipeline; §10.3's do-nothing `find` does not say whether they
  are still evaluated (and can report) or whether the transform counts as applied. Also, a `find` made only of comment
  tags is vacuously "only tags whose output tags all give `""`".
- *Where.* §10.2, §10.3.
- *Proposed.* "… does nothing for that message: its `replace` tags are not evaluated and it is not applied"; and say
  the comment-only case outright.
- *rp-core now.* As proposed (R4-16); a comment-only `find` does nothing.

**P4-12. The path of the info-level `transform.not_portable`.** For a passing `profile: "native"` transform, `find`
(§14, pattern problems) or `profile` (the member that asks for the report)? *rp-core now:* `/transforms/<i>/profile`.
*Proposed:* name it in §14.

**P4-13. A run-time `logic.type` from a transform tag: once per message or per assembly.** A tag that fails on every
lore entry or message the transform runs on: one diagnostic each, or deduplicated? `brine-dropped-01` avoids it (its
one placed entry gives one).
*Proposed:* "once per message or entry the transform runs on". *rp-core now:* so, since tags are evaluated once per
message (or entry) and effect.

**P4-14. Append slots whose field the preset never reads.** §6.3 sends their text "nowhere if the preset never reads
that field" and avoids the word "dropped": are those entries transformed (and can a transform error on them be
reported)? The same for Author's Note entries while the note is in but no valid block reads `author_note`.
*Proposed:* say which. *rp-core now:* transformed, not dropped.

**P4-15. Entries a prompt transform empties.** Lore §5 joins no empty entry; an entry that a prompt transform turns
into `""` is not mentioned. *Proposed:* "an entry whose text is empty after the prompt transforms is left out of the
join". *rp-core now:* as proposed (R4-3).

### C.6 Test formats and tools

**P4-16. Which member a schema item's `path` names.** §14 and FORMAT do not fix it (`/delivery` or
`/delivery/squash_roles`); `gate-schema-03` … `-06` list no path.

**P4-17. FORMAT shapes used but not written down.** The expected `blocks`, `captures`, `snapshot`/`state_after` items
and `pos` are used by every fixture but not defined; a load-time `logic.type` lint has no fixed `pos` and no
normative `data`.

**P4-18. The editors' checker on `berth-depth-01`.** The checker gives no finding where the case expects a
`logic.parse` at `/blocks/1/when` (`"1 <"`, a history block) and the load-time `block.depth_without_history` for the
two depth blocks (§5.4: an invalid history block counts as absent). The case follows the text; the checker misses the
parse error in a history block's `when` and the D-10 lint when the only history block is invalid. Elsewhere it
agrees with every new case (it is static only, so run-time items are out of its scope).

**P4-19. Run-time copies against the case multiset.** FORMAT's strict multiset makes every "engines also report at
load" sentence observable. With P4-1 and P4-4 settled, §14's last paragraph could list the codes that are load-only
(`block.override_ignored`, the §4.1 lint, `transform.not_portable`).

## D. The fixtures

On MORS branch `tests-rev4` (from `ff1831c`), not pushed. `f261c4d`: 40 files under `tests/preset/**` and
`tests/README.md`. No FORMAT proposal: no case needed one (FORMAT at `ff1831c` already adopts the revision 3
proposals).

**How.** The inputs (13 cases, the preset `pennant.json`, 21 Logic rows) were written first; two derivations from the
revision 4 text were made by hand and independently, without running rp-core. They agreed on every value both
listed; they differed only on which fields a case lists (the union was taken where the text fixes the value), one
Logic position (col 18, computed from the subject's length, settled for the derivation that had it), whether Logic
rows list `level` (left out, as in the 625 existing rows) and the wording of readings. Then rp-core ran them: all 64
cases and all 646 rows passed at once, with `KNOWN` and `KNOWN_STALE` empty. `python3 -I tools/validate.py` and the
editors' checker test pass on the branch; every case preset was also checked against the revision 4 schema (the 9
new valid presets have no error, `gate-schema-03` … `-06` exactly one each).

**Cases added (13; 51 → 64).**
- `crane-override-01` (D-6): `override` on the history block; one `block.override_ignored` at `/blocks/1/override`,
  load only (reading on the count, R4-12); the card text uses `{{original}}` as usual.
- `jetty-anchor-01`, `-02` (P3-30): a preset with no character anchor; `-02` has entries, so the load warning and the
  run report are both listed (P4-2).
- `tally-multi-01` (§4.1): three load lints (`==`, `!=`, reversed), `in` and a single choice not linted; `pos` left
  out (R4-13).
- `slipway-display-01` (D-7): display transforms `find: "{{ chat.name }}"` and a comment with an empty name do
  nothing; `o{{ … }}` still runs.
- `skiff-merge-null-01` (D-11): a capture merges a JSON `null` source; nothing changes, the op is recorded.
- `berth-depth-01` (D-10): an invalid history block (`when: "1 <"`) and two depth blocks: `logic.parse` at col 4, two
  load-time `block.depth_without_history`, one per assembly, insertions deepest first.
- `brine-dropped-01` (P63-12): a transform error on dropped entries (an unplaced outlet, Author's Note slots with the
  note left out) is not reported. Since the review (`bc34d6a`) it has a control: one placed entry, on which the same
  transform's `replace` tag is evaluated once (one `logic.type`, §10.2 evaluates the tags whether or not `find`
  matches) and a second, error-free lore transform rewrites the text, so a run that transforms no lore entry, or the
  dropped ones too, fails.
- `pennant-hints-01` (E1–E3, D4-5): `sampling.bias`, `reasoning_effort: "auto"`, `delivery` accepted, the messages
  unchanged; `trim: [""]` valid.
- `gate-schema-03` … `-06` (E1–E3): a `bias` value above 100, an unknown `delivery` member, an unknown
  `reasoning_effort`, a `bias` entry with empty text: one `schema` item each, the preset refused.

**Logic rows added (21; 625 → 646).** The product rule, literal and computed: 1,000 passes, 1,100 refused, range
maxima, open counts, `{0}` counting as 1, at the cap, through an unquantified group (`(?:(?:a{100})){11}` and
`(?:x(?:a{100})y){11}`), siblings that are not a chain, a sibling chain over the cap, unbraced quantifiers not
counted, through an optional (reading R4-15), count and product in one literal (one error, reading); and three P3-11
rows (`opt ` and `opt` plus a newline in an option `when`, a trailing space in a condition).

**Cases changed (24).** `not_bool` listed in `beacon-bool-fail-01`/`-02`; readings the text now settles dropped in
`buoy-tags-01`/`-02`, `buoy-requires-01`/`-02`, `buoy-portable-02`, `gate-invalid-02`/`-03`, `gate-schema-01`/`-02`,
`tide-profiles-01`/`03`/`04`/`05`/`07`/`08`, `quay-capture-escapes-01`, `wharf-lore-slots-01`, `wharf-note-off-01`;
`path` added in `gate-invalid-01` and `quay-capture-escapes-01`; `tide-profiles-09`'s reading cut to the
undeclared-read sentence; `ledger-continue-manual-04`/`-05`: the count part dropped (§9.6 "each state the run derives
reports its own skips"), `path` still unlisted (P4-10). The Logic table: its description's position sentence replaced
by §7.8's, 16 row readings dropped (`fn.min_max` keeps one). The `lore_after` sidestep stays in the existing presets;
the now-MUST load warning has its own cases (`jetty-anchor-*`).

**In rp-core (`f43572d`).** Re-vendored with per-file `--at <path>@f261c4d`; `conformance-cases.test.ts` runs 64
cases and `logic.test.ts` 646 rows, both with empty known lists.

**After the review (`bc34d6a`).** `brine-dropped-01` gained its control (above); re-vendored into rp-core per file.
Still 64 cases and 646 rows, all passing.

**Not covered by a fixture.** R4-1, R4-3, R4-14, R4-16, R4-17 (sidestepped by design; rp-core unit tests only).
