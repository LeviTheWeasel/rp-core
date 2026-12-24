# MORS Preset 0.1, revision 5: notes from rp-core

> **Superseded in part:** revision 6 of 2026-12-24 (MORS 08fc454) answered this report; what rp-core did about it, and what is still open in the revised text, is in [`preset-0.1-rev6-notes.md`](preset-0.1-rev6-notes.md). Two lines here were wrong when written: P5-12 gave rp-core's budget records as `{kind: "history", index}` and `{kind: "examples", unit}` (the internal steps; the emitted records were `{kind: "history", index, message}` and `{kind: "examples", block, dialogue}`), and P5-8's "rp-core now: as proposed" over-claimed (the runner compared only the options a case listed); the corrections are I.1 and I.2 there. This report is kept as it was written.

rp-core, 23.12.2026. These notes answer the editors' second brief of 2026-12-23 for revision 5 of MORS Preset 0.1,
which answers rp-core's notes on revision 4 (`feedback/preset-0.1-rev4-notes.md`, which stays as the editors triaged
it, apart from a pointer line to these notes). The Lore 0.1 revision 3 and Trace 0.2 revision 3 rows of the same
brief are in `feedback/lore-0.1-rev3-notes.md`. The target is MORS-RP/mors `main` at `c9710e5` (spec commit
`d883254`): spec `spec/preset/0.1/spec.md`, sha256 `bdb63f64…`; schema `schemas/preset/0.1/schema.json`, sha256
`d5214919…` (unchanged); `tests/FORMAT.md` `f9bc52da…`.

The work was done in this order: the whole spec diff (from `ff1831c`) and the FORMAT diff (from `67f6e5d`) were read
against rp-core, the brief's table row by row and every other changed sentence, and a critic checked those readings
against the code; rp-core was changed for every table row and for the out-of-table sentences that answer one of
rp-core's own notes or show a plain rp-core defect (section B); the new fixtures' expectations were derived from the
text by hand, twice and independently, without running rp-core; the two derivations were adjudicated and then
compared with rp-core: all 68 cases and all 646 Logic rows passed, so no fixture was bent and no rp-core code changed
in that step. The rule was the same as before: **explicit text wins**; where the text is silent or contradicts
itself, rp-core takes a labelled reading (a code comment, a test and an item here), and the fixtures either sidestep
the point or carry a `reading`.

The module is `src/mors/preset/`; the CLI is `rp-core preset check | run | test` (`docs/USER-GUIDE.md`, "MORS
presets (draft standard)"). Every "rp-core now" below was checked against rp-core on 23.12.2026.

**Ids.** `P4-n` are the ids of the revision 4 notes, which the brief's table uses. `P5-n` is an item of these notes:
an out-of-table sentence rp-core built (section B) or a problem in the revision 5 text or in FORMAT (section D).
`R5-n` is a reading rp-core takes for these revisions (labelled `R5-n` in code and tests; the list is shared with the
Lore notes, section C here lists all thirteen and where each lives). Bracketed ids (`D5-n`, `F5-n`, `O-n`) are the
working ids of the reader maps and adjudications.

**Sections.** A. The brief's table, row by row. B. Out-of-table sentences: built. C. The readings, and what became of
the revision 4 readings. D. Problems in the revision 5 text and in FORMAT. E. The fixtures.

**Counts.** A: 5 rows, all done (3 with a code change, 2 confirmed with tests); the brief's "confirm" for P4-15 held
only for joined slots. B: 3 items, all built. C: 13 readings (R5-8 and R5-11 in the Preset code), and all eight
revision 4 readings of the Preset code are text now. D: 10 problems. E: 4 new cases, 16 cases and two Logic rows
edited, no outcome changed, no FORMAT proposal; after review, three cases' and one Logic row's annotations
reworded (`c027827`).

**Commits.** rp-core branch `mors-rev5` (from `main` `5f9e1a5`): `8eb1aae` (vendor `c9710e5`; FORMAT `pos`,
`no_match` and roll checks), `21256c5` (the Preset rows), `f77e457` (the shared fallback step, with the Lore rows),
`b4e9904` (re-vendor the fixtures) and the commit that adds these notes and the docs. MORS branch `tests-rev5` (from
`c9710e5`): `d46ba50` (Lore fixtures), `004a020` (Preset fixtures). Neither branch is pushed; the pull request the
brief asks for is not opened yet.

## A. The brief's table

Every row is done. Files are under `src/mors/preset/` unless they say otherwise; tests are in `test/mors-preset/`
(the new ones in `preset-rev5.test.ts`, one describe per row).

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| P4-5 | done | `assemble.ts`: the run form of `block.depth_without_history` only when there is no valid history block **and** a depth insertion is placed (a depth block with text or units, the card's depth prompt, a lore `at_depth` entry that is not `""`); once per assembly, no id, no path, `data.check: "no_history_block"`. A valid history block that does not run takes the insertions where it stands and gives no diagnostic: the old `history_not_run` form is gone. An invalid history block counts as absent. The load form is unchanged (R4-17, now text). `assemble.test.ts` expects no diagnostic for a history block that does not run; fixture `pilings-history-off-01`. | R5-11 | `21256c5` |
| P4-11 | done, confirmed | `transforms.ts`: a `find` made only of tags whose output tags all give `""` does nothing for that message; its `replace` tags are not evaluated, on input `lore` too (R4-16, now text). Confirmed with tests in `preset-rev5.test.ts` (a prompt transform on a lore entry whose `replace` tag would report: nothing; the `find` tags still report their own problems); fixture `pilings-quiet-find-01`. | — | `21256c5` |
| P4-2 | done | `assemble.ts`: the run form of `lore.unbound_anchor` carries `data.slot` (the anchor, or `named:<outlet>`) and `data.fallback` (the slot used, or `null` when dropped), the names MORS Lore §6.8 gives; `entries` stays as an informative member; no id, no path. `diagnostics.ts`: `NORMATIVE_DATA` lists `lore.unbound_anchor: ['slot', 'fallback']`, so a case that lists them compares them. The load form is at `/blocks` with no data members of its own, as before. The fallback itself (`loreFallbackSlot` in `types.ts`, shared with the Lore case adapter, appended in `LORE_SLOT_ORDER`) is the step of the Lore row L2-40. `rp-core preset run --json` prints `data` as it is, so the rename shows there. Tests moved with it: `assemble.test.ts`, `preset-rev4.test.ts` (an outlet is now `named:<outlet>`), `review-fixes.test.ts`. Fixtures `jetty-anchor-02`, `brine-dropped-01`, `wharf-*`, `lighthouse-layout`. | R5-8 | `21256c5`, `f77e457` |
| P4-12 | done, confirmed | `check.ts`: the info-level `transform.not_portable` for a passing pattern declared `native` is at `/transforms/<i>/profile`, without `pos`; a failing pattern's warning stays at `find`. Relabelled from "rp-core's choice" to §14 revision 5; one test in `preset-rev5.test.ts`. | — | `21256c5` |
| P4-15 | done | **Not "already so" for `at_depth`.** The brief said "confirm": that held for joined slots (an emptied anchor entry adds no joiner, R4-3), but an empty `at_depth` entry still gave an empty message. Now an `at_depth` entry whose text is `""` after name substitution and the prompt transforms gives no message (`assemble.ts`, render); whitespace is text; the other entries keep their own index in `origin`. Fixture `pilings-empty-depth-01` (one entry empty as given, one emptied by a transform). | — | `21256c5` |

The brief's other parts:
- **§1 Vendor and re-read.** Done (`8eb1aae`): the spec, the (unchanged) schema and `tests/**` from `c9710e5` in one run
  of `tools/vendor-mors.ts`; the seven pins in `vendor.test.ts`; then the new and changed fixture files from MORS
  `tests-rev5` with per-file `--at` (21 Preset files and `tests/README.md` from `004a020`; `b4e9904`).
- **§3 Fixtures.** Done on MORS `tests-rev5` (section E).
- **§4 Feedback.** This file and the Lore notes.

The comments and test titles that called revision 4 readings "rp-core's choice" or "reading R4-n" now cite revision 5
(R4-1, R4-3, R4-12 … R4-17; section C.2).

## B. Out-of-table sentences: built

The brief: "If a sentence now says something different from what rp-core does and it is not in this table, that is a
mistake in the spec: report it." The three such sentences found in FORMAT are not mistakes: they describe the case
runner, and rp-core's runner lagged them. rp-core built them. The other changed sentences of the spec diff already
matched rp-core (the §4.1 lint positions, §5.3, §6.3 "if it is placed", §7.5 `matches()`, the §7.8 parse-error
definition, §9.4, §9.6 replay paths, §10.2 per lore entry, the §14 table and load list); real text problems are in
section D.

**P5-1. FORMAT `pos`: each member compares when listed, `offset` included.** *Built (rp-core runner gap).*
- *What.* FORMAT: "`pos`: `{line, col, offset}` as Preset §14 defines them. Each member compares when listed." The
  case runner compared line and column only and dropped `offset`; the Logic-row runner did the same.
- *Where.* FORMAT, `mors.preset.case` expected items; the Logic table.
- *Why it matters.* A case that lists `offset` would pass whatever the offset.
- *Proposed.* No text change; the wording point is P5-11.
- *rp-core now.* `posDiffers` in `case.ts` compares each listed member (a `pos` listed as `null` means absent), and
  `test/mors-preset/logic.test.ts` the same. This reverses rp-core's earlier decision ("`offset` is rp-core's own
  member; FORMAT does not know it"). The fixtures keep listing `{line, col}` only, as the existing cases do.

**P5-2. FORMAT `no_match` on a capture that did not run.** *Built (rp-core runner gap).*
- *What.* FORMAT: "A capture that did not run (its `when` false, or skipped as invalid) has `ran: false`; one with no
  match, whether it ran or not, has `no_match: true`." rp-core set `no_match` only when the capture ran. The sentence
  is older than revision 5; the re-read found the gap.
- *Where.* FORMAT, `captures`.
- *Why it matters.* A case that lists `no_match: true` on a capture that did not run.
- *Proposed.* No text change.
- *rp-core now.* `state.ts` marks a capture that did not run `no_match: true`. Test in `state.test.ts`.

**P5-3. FORMAT expected item shapes, schema items and the `state.replay` example.** *Built (no change needed).* The
new "Expected items" paragraph, "`preset.invalid` schema items without `path` or `pos`" and the example path
`/history/2/manual/0/ops/0` describe what rp-core's runner and engine already did (P4-16, P4-17, P4-10). The
pointers in comments now cite FORMAT at `c9710e5`; `conformance-cases.test.ts` was re-pointed.

## C. The readings

### C.1 The readings rp-core takes (R5-n)

Each reading is labelled `R5-n` in the code and its tests; no new or changed fixture rests on one (both Preset
readings are sidestepped by the inputs). The Lore and Trace readings are explained in the Lore notes (C.1, and the
items named there); they are listed here so the whole set is in one place.

| Reading | What rp-core does | Code | Tests | Fixtures | Item |
|---|---|---|---|---|---|
| R5-1 | Lore group members: every entry whose group names list the group, valid or not; the effective `select` is the first valid member's; no valid member, no `group_select`. | `src/mors/lore/check.ts` | `test/mors-lore/check.test.ts` | coincides with the text in `lore-group-select-02` | Lore L3-10 |
| R5-2 | Lore `zero_weights`: the zero total over members valid apart from this check. | `check.ts` | `check.test.ts` | sidestepped | Lore L3-11 |
| R5-3 | Portable `passes` capped at the engine's count after a budget overflow. | `src/mors/lore/case.ts` | `test/mors-lore/cases.test.ts` | sidestepped | rp-core only |
| R5-4 | "Has not been a candidate": a `delay`/`cooldown` stop counts as a candidate only when its route matched. | `case.ts`, `src/lore/engine.ts` (`candidate`) | `test/explain/engine-fields.test.ts` | sidestepped | rp-core only |
| R5-5 | Eligibility precedence invalid > disabled > unsupported_condition > manual_not_requested, in one table. | `case.ts` | `cases.test.ts` | `lore-static-disabled-invalid-01` (text) | Lore L3-19 |
| R5-6 | Lints on an id-less entry carry `ref` = the binding and `index`. | `check.ts` | `check.test.ts` | sidestepped | Lore L3-13 |
| R5-7 | `empty_match` only for patterns that pass `regex_pattern`; flags plus `u`; once per entry; profile-agnostic. | `check.ts` | `check.test.ts` | `lore-static-empty-match-01` (text) | Lore L3-15, L3-16 |
| R5-8 | "Has entries" (§6.3, §14; Lore §5.1, §6.8) counts the input entries, `""` ones and ones a transform empties included; an empty list counts as none. | `assemble.ts`, `src/mors/lore/case.ts` | `preset-rev5.test.ts`, `cases.test.ts` | sidestepped (every case's unplaced slots have non-empty entries) | P5-5 (Lore L3-21) |
| R5-9 | Keyword: `lore.unsupported` only for entries whose decision is `unsupported_condition`. | `case.ts` | `cases.test.ts` | sidestepped | Lore L3-19 |
| R5-10 | Keyword with `author_note: false`: Lore §4.2 wins (fallback, `lore.unbound_anchor`). | `case.ts` | `cases.test.ts` | sidestepped | Lore L3-18 |
| R5-11 | §5.4: an `at_depth` entry left out as `""` is not a placed depth insertion; "placed" is decided at layout, before the §8.3 budget (a depth block the budget then empties still counts); a whitespace-only entry or card depth prompt counts. | `assemble.ts` | `preset-rev5.test.ts` | sidestepped (`pilings-empty-depth-01` has a running history block) | P5-4 |
| R5-12 | A native `/re/flags` key in Trace `regex_errors`: the text between the delimiters as written, without flags, deduplicated. | `src/explain/map.ts` | `test/explain/map.test.ts` | — | Lore L3-30 |
| R5-13 | Lore `recursion_limit` under the `max_recursion: 0` mapping: the pass that would have run, even when the step 7 rule runs no such pass. | `case.ts` | `cases.test.ts` | sidestepped | Lore L3-34 |

### C.2 What became of the revision 4 readings (R4-n) in the Preset code

All eight are text now; the comments and tests say "rev 5 states the old reading R4-n" or "was R4-n".

| Reading | Where revision 5 says it |
|---|---|
| R4-1 (§13 "does not parse" is a syntax error from the parser) | §7.8 (parse errors are what the grammar or the tag syntax rejects), §13 |
| R4-3 (an entry `""` at join time is not joined; whitespace is text) | §6.3, extended to `at_depth` (P4-15) |
| R4-12 (`block.override_ignored` at load, on each history-source block with `override`) | §5.3, §14 load list |
| R4-13 (the §4.1 lint at the operator, either side; multi-select by declared `max`) | §4.1 |
| R4-14 (`merge` `null` into `null` gives `{}`) | §9.4 |
| R4-15 (plain groups and unbraced quantifiers in a product chain; one error per literal) | §7.5 |
| R4-16 (a do-nothing `find` evaluates no `replace` tag) | §10.2, §10.3 (P4-11) |
| R4-17 (the load form counts invalid depth blocks and an invalid switch by its `default`) | §5.4, §14 |

The Lore and Trace revision 2 readings (R4-2, R4-4 … R4-11, R4-18, R4-19) are in the Lore notes, C.2.

## D. Problems in the revision 5 text and in FORMAT

Each problem names its kind: a **contradiction**, a **silence** or **editorial**. Duplicates across the reader maps,
the two fixture adjudications and the reconcile were merged; the bracketed ids say where each came from.

**P5-4. §5.4 "places at least one depth insertion".** *Silence.* [D5-9, O-7, u-preset 1, adjudication 6, R5-11]
- *What.* §5.4: "Without a valid history block, the engine reports `block.depth_without_history` once per assembly
  that places at least one depth insertion (a block, the card's depth prompt or a lore `at_depth` entry)." §6.3: "An
  entry whose text is `""` after name substitution and the prompt transforms is left out … and an `at_depth` entry
  gives no message." Unsaid: whether an assembly whose only depth insertion is such an entry (or a depth block whose
  text is empty, §5.2) places one; and whether "places" is decided at layout or after the §8.3 budget removes
  messages.
- *Where.* §5.4, §6.3, §8.3, §14.
- *Why it matters.* Whether the run form is reported.
- *Proposed.* "… that places at least one depth insertion that gives a message (a block, the card's depth prompt or
  a lore `at_depth` entry that is not left out, 6.3), counted before the budget (8.3)."
- *rp-core now.* As proposed (R5-11).

**P5-5. §6.3 and §14 "has entries".** *Silence.* [R5-8, u-preset 2, adjudication 7]
- *What.* §6.3: "The engine reports `lore.unbound_anchor` once per assembly for each unplaced ordinary anchor or outlet
  that has entries." Entries that are `""` in the input, or that a prompt transform empties, are left out of the text;
  whether they still count is not said, nor whether "has entries" is judged before or after the empty-entry rule.
  Lore §5.1 and §6.8 have the same words (Lore notes, L3-21).
- *Where.* §6.3, §14; Lore §5.1, §6.8.
- *Why it matters.* Whether a slot holding only empty entries is reported.
- *Proposed.* "… that has entries (empty ones included)", or "… that has entries that give text".
- *rp-core now.* The input entries count, empty ones included (R5-8).

**P5-6. §14: the `path` of `placement_switch`.** *Silence.* [adjudication 1]
- *What.* §14: "a `path` to the member that holds the mistake", followed by a list (duplicates, groups,
  `override_ignored`, `depth_without_history`, the `unbound_anchor` load form …) with no entry for `preset.invalid`
  `placement_switch` (`/blocks/<i>/placement` or `/blocks/<i>/placement/by`).
- *Where.* §14.
- *Why it matters.* `pilings-switch-default-01` leaves `path` out and carries a reading that says why.
- *Proposed.* Add "`/blocks/<i>/placement/by` for `placement_switch`" to the list.
- *rp-core now.* `/blocks/<i>/placement/by` for a `by` that is not a single choice, `/blocks/<i>/placement/cases/<value>`
  for a case that is not a value of the option.

**P5-7. §10.2 "does nothing" reads like "finds nothing".** *Editorial.* [adjudication 2]
- *What.* §10.2: "one whose `find` does nothing for that message (10.3) does not evaluate its `replace` tags". The term
  is §10.3's ("A `find` made only of tags … whose output tags all give `""` does nothing"), but can be read as a `find`
  with no match, which still evaluates its `replace` tags (`brine-dropped-01`, and the control transform of
  `pilings-quiet-find-01`).
- *Where.* §10.2, §10.3.
- *Why it matters.* An engine that skips `replace` tags whenever `find` misses reports fewer diagnostics.
- *Proposed.* "one whose `find` is made only of tags that all give `""` (10.3) does not evaluate its `replace` tags;
  any other `find` has them evaluated whether or not it matches."
- *rp-core now.* As the proposal reads.

**P5-8. FORMAT `expect.options` is not described.** *Silence.* [adjudication 3]
- *What.* FORMAT shows `options` in the expected shape but never says what it holds, whether a block toggle's
  implicit option (§4.4) is included, or how it compares (it falls to "Other fields compare by JSON equality").
- *Where.* FORMAT, `mors.preset.case`.
- *Why it matters.* `pilings-history-off-01` lists `options: {history: false}`, a block toggle.
- *Proposed.* "`options`: the effective value of every option (Preset §4.1, §4.3), block toggles (§4.4) included,
  compared by JSON equality."
- *rp-core now.* As proposed.

**P5-9. §14: the `path` of a run-time problem in a tag or template.** *Silence.* [adjudication 4]
- *What.* §7.8 gives the position ("A run-time diagnostic raised by a function call points at the start of the
  call"), but no sentence names which string `path` points to for a run-time `logic.type` in a `replace`, `find` or
  `when`, or in a block template; only the general "the member that holds the mistake" implies it.
- *Where.* §7.8, §14.
- *Why it matters.* `pilings-quiet-find-01` lists `path: /transforms/2/replace` on that inference.
- *Proposed.* "for a run-time problem, the string that holds the expression (`/blocks/<i>/content`,
  `/transforms/<i>/replace`, …)".
- *rp-core now.* The string that holds the expression.

**P5-10. §3 and §4.4: the implicit toggle id and `duplicate_id`.** *Editorial.* [adjudication 5]
- *What.* §3: "Ids of options, blocks, captures and transforms share one namespace and MUST be unique across all
  four." §4.4: a toggle "declares an implicit toggle option whose id is the block's id". The text does not say that the
  implicit option is exempt; the intent is clear.
- *Where.* §3, §4.4.
- *Why it matters.* A literal validator would report every toggled block.
- *Proposed.* "The implicit option shares the block's id; it is not a duplicate (3)."
- *rp-core now.* Not a duplicate.

**P5-11. FORMAT `pos`: "Each member compares when listed" against "Positions are 1-based line and column".**
*Contradiction (wording).* [O-8, u-preset 3, adjudication 8]
- *What.* The `mors.preset.case` paragraph: "`pos`: `{line, col, offset}` as Preset §14 defines them. Each member
  compares when listed." The Logic table section: "Positions are 1-based line and column in UTF-16 code units." Every
  existing item lists line and column only. It is also unclear whether "Each member compares when listed" covers
  `pos` only or every expected item shape (`snapshot`, `staged`, `state_after`, which rp-core compares whole).
- *Where.* FORMAT, `mors.preset.case` and the Logic table.
- *Why it matters.* Which members a runner must compare.
- *Proposed.* "`pos`: `{line, col, offset}` as Preset §14 defines them; each of its members compares when listed" in
  the case paragraph, and in the Logic section "Positions are `{line, col, offset}` as in cases; rows list line and
  column."
- *rp-core now.* Both runners compare each listed `pos` member (P5-1); the other shapes compare whole.

**P5-12. FORMAT `removed`: the shape is left to the first case.** *Editorial.* [u-preset 4]
- *What.* FORMAT: "`removed`: one item per budget removal (Preset §8.3); its members are fixed with the first case that
  lists one." No case lists one yet, so the shape is undefined.
- *Where.* FORMAT, expected items.
- *Why it matters.* Two runners can only agree once a case exists.
- *Proposed.* Name the members now (rp-core's records are `{kind: "history", index}` and `{kind: "examples", unit}`),
  or keep the sentence.
- *rp-core now.* Not compared until a case lists one.

**P5-13. The Trace result of an entry a prompt transform empties.** *Silence.* [D5-11] §6.3 leaves such an entry out
"as MORS Lore §5 leaves out an entry with empty content", but Lore gives `fired_empty` only for empty content and
Trace's `dropped` is "placed, but its text did not survive request assembly". The full item is in the Lore notes
(L3-28); nothing in Preset 0.1 depends on it yet.

## E. The fixtures

On MORS branch `tests-rev5` (from `c9710e5`), not pushed. `004a020`: `tests/preset/**` (4 new cases, 16 edited cases,
`logic-cases.json`) and the rest of `tests/README.md`. No FORMAT proposal: no case needed one.

**How.** The inputs were written first; two derivations from the revision 5 text were made by hand and independently,
without running rp-core. They agreed on every outcome value of the four new cases and on every edit of the existing
ones; they differed only in what is listed: a reading explaining why `path` is left out of the `placement_switch`
item (kept, P5-6), the `snapshot` of `pilings-quiet-find-01` (listed: it shows the state the `blank` find reads), and
whether the `logic.type` item lists its id, path and position (listed, without `offset`). Optional additions both
endorsed were applied: `"path": null` on run-form `lore.unbound_anchor` items (§14 "the run form has no path") and the
normative `data` on the run items of `wharf-lore-slots`, `wharf-note-off` and `lighthouse-layout`. Then rp-core ran
them: all 68 cases and all 646 Logic rows passed, with `KNOWN` and `KNOWN_STALE` empty. `python3 -I tools/validate.py`
and the editors' checker test pass on the branch; the checker agrees with every load-form item (`placement_switch`,
no `depth_without_history` in either new history/switch case, the `unbound_anchor` load form, `override_ignored`,
the three `multi_select_equals`).

**Cases added (4; 64 → 68).**
- `pilings-history-off-01` (P4-5): a valid history block toggled off plus a depth block: the insertion goes where the
  history block stands, no run-form warning.
- `pilings-switch-default-01` (P4-5, load form): an invalid placement switch (its `by` is not a single choice) with
  depth cases and a `sequence` default: one `preset.invalid` `placement_switch`, no load warning.
- `pilings-quiet-find-01` (P4-11): finds made only of tags that give `""` (their `replace` tags would warn) do
  nothing; a control transform's `replace` tag reports one `logic.type` at `/transforms/2/replace`, line 1 col 8.
- `pilings-empty-depth-01` (P4-15): an `at_depth` entry empty as given and one emptied by a transform give no message.

**Cases changed (16; no outcome change).** `tally-multi-01`: `pos` {1, 11}, {1, 11}, {1, 8} at the operator, reading
dropped; `crane-override-01`: reading dropped; `jetty-anchor-01`/`-02`: `path: "/blocks"` on the load item, and in
`-02` `data: {slot: "after_character", fallback: null}` on the run item; `brine-dropped-01`: `data: {slot:
"named:cellar", fallback: null}`; `wharf-lore-slots`, `wharf-note-off`, `lighthouse-layout`: normative `data` and
`path: null` on the run items; `ledger-continue-manual-04`/`-05`: `path: "/history/2/manual/0/ops/0"`, reading
dropped; readings dropped on `ledger-continue`, `ledger-continue-manual-01` … `-03`, `lock-stopped` and
`tide-profiles-09`. Logic rows `parse.matches_literal_nested_product_through_optional` and
`parse.matches_literal_count_and_product_one_error` dropped their readings (646 rows as before).

**`tests/README.md`.** Sixty-eight cases; the status re-pinned to revision 5 with all seven hashes (re-checked with
`sha256sum`); the readings revision 5 settles; `slot` and `fallback` of `lore.unbound_anchor` at run among the
normative data members (it lacked them, against §14). The Lore paragraph (54 cases, no readings left) came with the
Lore commit.

**In rp-core (`b4e9904`).** Re-vendored with per-file `--at <path>@004a020`; `conformance-cases.test.ts` runs 68
cases and `logic.test.ts` 646 rows, both with empty known lists.

**After review (`c027827`).** The fixture review found the `description` of the inline presets of `tide-profiles-04`,
`-05` and `-08` still calling points "(a reading)" that §13 now settles ("`[]` leaves out Core"; "one whose only load
errors are of the other kinds … counts like any other"; "Validators warn once"), and the note of
`parse.matches_literal_nested_product_through_optional` still hedging ("if it keeps the chain") where §7.5 says the
unbraced quantifiers "neither count nor break" the chain. Each annotation now cites its sentence; nothing compared
changed. Re-vendored into rp-core with per-file `--at <path>@c027827`.

**Not covered by a fixture.** R5-8 and R5-11 (sidestepped by design; rp-core unit tests in `preset-rev5.test.ts`),
`pos.offset` (house style lists line and column only), `no_match` on a capture that did not run, `removed` (P5-12).
