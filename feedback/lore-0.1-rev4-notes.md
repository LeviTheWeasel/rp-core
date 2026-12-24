# MORS Lore 0.1, revision 4, and Trace 0.2, revision 4: notes from rp-core

> **Superseded in part:** Lore 0.1 revisions 5 and 6 and Trace 0.2 revision 5 of 2026-12-24 (MORS c7b9747) answered this report; what rp-core did about it, and what is still open in the revised texts, is in [`lore-0.1-rev5-notes.md`](lore-0.1-rev5-notes.md). Since then the Lore case adapter passes portable group names to the engine after NFC (L4-11), and R6-11 and R6-13 are text now; L4-14 is still open. This report is kept as it was written.

rp-core, 24.12.2026. These notes answer the editors' third brief of 2026-12-24 for MORS Lore 0.1 revision 4 and
Trace 0.2 revision 4, which answer rp-core's notes on revision 3 (`feedback/lore-0.1-rev3-notes.md`, which stays as
the editors triaged it, apart from a pointer line to these notes). The Preset 0.1 revision 6 rows of the same brief
are in `feedback/preset-0.1-rev6-notes.md`. The target is MORS-RP/mors `main` at `08fc454` (spec commit `5f52aa6`):
`spec/lore/0.1/spec.md` sha256 `f18ba7c1…`, `schemas/lore/0.1/schema.json` `827927fe…`, `spec/trace/0.2/spec.md`
`8e217229…`, `schemas/trace/0.2/schema.json` `f81debe6…`, `tests/FORMAT.md` `92ff6553…` (all seven hashes of the
brief are pinned in full in `test/mors-preset/vendor.test.ts`).

The work was done in the same order as the last two rounds. The whole diff of the three specs, the schemas, FORMAT,
the CHANGELOG, the editors' checker and the editors' edits to the previous fixtures (from the texts rp-core last
vendored, `c9710e5`) was read against rp-core: the brief's table row by row and every other changed sentence; a
critic checked those readings against the code, and its corrections won where they disagreed. rp-core was changed
for every table row and for the out-of-table sentences that answer one of rp-core's own notes or show a plain rp-core
defect (section B.1). The new fixtures' expectations were derived from the text by hand, twice and independently,
without running rp-core; the two derivations were adjudicated, and only then compared with rp-core (section E). No
fixture was changed at that comparison. The rule did not change: **explicit text wins**; where the text is silent or
contradicts itself, rp-core takes a labelled reading (a code comment, a test and an item here), and the fixtures
sidestep the point or say in the case description which sentences decide it (portable Lore cases carry no
`reading`).

What rp-core is, for these specs, did not change. rp-core's lore engine (`src/lore/**`) follows the native rules of
`native:sillybunny@3021edcae` and is not a portable Lore engine; nothing under `src/lore/**` changed in this round.
`src/mors/lore/check.ts` is a standalone Lore validator (the schema, §3.1, §3.2 and the §6.8 lints);
`src/mors/lore/case.ts` is the test adapter that runs `portable` cases through the validator and then the native
engine wherever that engine can represent the case, and reports the rest as unsupported. rp-core's trace producer
(`rp-core explain`) is native and writes no portable traces. Every "rp-core now" below was checked against rp-core on
24.12.2026.

**Ids.** `L3-n` and `R5-n` are the ids of the revision 3 notes, which the brief's table uses. `L4-n` is an item of
these notes: an out-of-table sentence that rp-core built or reported (section B), a problem in the revision 4 texts
(section D), or a point about the editors' tools (section D.4). `R6-n` is a reading rp-core takes for these
revisions (labelled `R6-n` in code and tests; the list is shared with the Preset notes, and all thirteen are in
section C here). `U-n`, `SP-n`, `C-n` and `B-n` are the working ids of the reader maps, the critic and the
adjudications; they appear only in brackets, to tie an item to its source.

**Sections.** A. The brief's table (the Lore and Trace rows), and the rows the brief listed as "what you already do".
B. Out-of-table sentences: built or reported. C. The readings, and what became of the revision 3 readings. D.
Problems in the texts, and the editors' tools. E. The fixtures. F. Corrections of the record.

**Counts.** A: 8 table rows, all done (2 with a code change, 5 confirmed with tests, 1 dropped and replaced with an
unsupported rule); of the 7 "already do" rows, 6 held and 1 held only in part (L3-26: true of the portable adapter,
not of the native producer; built). B: 6 items (4 built, 2 reported). C: 13 readings `R6-n` (2 in the Lore validator,
1 adapter limit, 10 in the Preset code), and of the 13 revision 3 readings, 8 are text now, 1 is half text, 2 are
superseded, 1 is dropped and 1 is kept. D: 14 problems in the texts (2 contradictions, 10 silences, 2 editorial), 1
pointer to a Preset item, and 1 item on the editors' tools (ten disagreements). E: 16 new Lore cases and 14 new
books, no existing case edited, no FORMAT proposal. F: 3 corrections.

**Commits.** rp-core branch `mors-rev6` (from `main` `e1fa9e5`): `1ca321a` (vendor `08fc454`; strict Preset root and
`$schema`; the native producer's `requested` and empty-unsent fixes), `ee2b263` (the Preset rows), `1c5ab26` (the
Lore rows), `5dd02e6` (re-vendor the new fixtures; the capture `no_match` fix found there), `d19e946` (these notes and the
docs), `10a0ddf` (review fixes: native empty unplaced entries, the anchored-lore-buffer and budget-walk unsupported
rules; re-vendor `08b60d2`) and `2e02695` (notes and docs for the review fixes). MORS branch `tests-rev6` (from
`08fc454`): `51dc54e` (Lore fixtures), `8755bc3` (Preset fixtures), `08b60d2` (review fixes). `tests-rev6` is pushed
as MORS-RP/mors#9; rp-core `mors-rev6` is not merged or pushed yet.

## A. The brief's table (Lore and Trace rows)

Files are under `src/mors/lore/` unless they say otherwise; tests are in `test/mors-lore/`. "Validator" is `check.ts`,
"adapter" is `case.ts`. The validator runs in the adapter for `portable` cases only; native snapshots keep the native
behaviour. The Preset rows (P5-4, P5-9, P5-12) are in the Preset notes.

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| L3-11 | done | Validator: `zero_weights` when a group of a book without a namespace has the effective `select` `weight` and **every** member, valid or not (R5-1's membership, now text), has weight exactly 0 (an absent weight is 100); then every member is invalid, each entry once however many such groups it is in. Tested as `every(weight === 0)`, never as a sum (with invalid members counted, a schema-invalid negative weight could make a sum 0). A group with no member valid apart from `zero_weights` has no `select` and so is never `zero_weights`. R5-2 is superseded. `check.test.ts`: {a 0, b 5 invalid} gives no finding (the old R5-2 test flipped); {a 0, c 0 invalid} gives it to both. Fixture `lore-static-zero-weights-02`. | R6-11 | `1c5ab26` |
| L3-18 | done | Adapter: while `author_note` is false, the Author's Note slots' entries are dropped in every profile, Keyword included: a `placement` stop with `unbound_slot`, placement status `unbound`, `requested` their own slot, no diagnostic, under no `by_slot` key. With `author_note` true they still fall back under Keyword (§4.2's first exception). R5-10 is superseded. `cases.test.ts`: the old R5-10 test flipped, and a new one keeps the fallback with the note in. Fixture `lore-note-off-01`. | — | `1c5ab26` |
| L3-19 | done, confirmed | Already so (R5-9 and R5-5 are now text, labels changed): `lore.unsupported` only for an entry whose decision is `unsupported_condition`; the precedence invalid > disabled > `unsupported_condition` > `manual_not_requested` is one table (`ELIGIBILITY_PRECEDENCE`). New test: under Keyword a disabled entry using `probability` is `disabled`, an invalid one using a tag trigger `invalid`, neither gets `lore.unsupported`. Fixture `lore-unsupported-04`. | — | `1c5ab26` |
| L3-27 | done, confirmed | Already so: `by_slot` is built from the lists the placement step returns, which never hold an entry with empty text, so a `fired_empty` entry is under no slot, and an `at_depth` text skips it with no joiner. New test with L3-24 (an empty entry that fell back). | — | `1c5ab26` |
| L3-10 / L3-12 | done, confirmed | Already so: validity for the group's `select` is computed before `zero_weights` is added, so the effective `select` is the first member valid apart from `zero_weights`, at load (`LoreGroupInfo.select`) and at run (the adapter reads the same info); a group with no such member has no `select` and gives no `group_select`; `group_select` once per entry (`addLint`). The corner holds: an entry invalid only through `zero_weights` of group A that is first in group B sets B's `select`, and B's other member gets `group_select`. New tests in `check.test.ts` (both rows and the corner) and `cases.test.ts` (the corner in a run). Fixtures `lore-group-select-03` (no valid member; an entry in two groups that both differ, one lint) and `lore-group-select-04` (the corner). | — | `1c5ab26` |
| L3-24 | done, confirmed | Already so: an entry with empty content keeps placement status `empty` wherever it was placed, an entry that fell back included (the adapter sets `remapped` only for delivered entries, and an empty entry is never delivered). New test in `cases.test.ts`. An empty entry in a slot or outlet that nothing takes is the placement stop, not `fired_empty` (C-4 of the revision 3 notes; the text contradicts itself here, L4-7). | — | `1c5ab26` |
| L3-25 | done, confirmed | Already so: the engine judges `exclude_recursion` at the first loop whose recursion text wakes the entry, with that loop's keys; the `max_recursion: 0` relabel to `recursion_limit` keeps them. New test in `cases.test.ts`; `lore-recursion-exclude-01` and `lore-recursion-0-01` (with the editors' new `matched_keys`) pass. `lore-recursion-2-01` stays unsupported (`max_recursion` 2), so its new member is not exercised. | — | `1c5ab26` |
| R5-3 | dropped, and replaced | **Not moot after C-1: it hid an outcome difference.** C-1's check saw only entries the engine skipped after an overflow; the overflowing entry itself carries no such flag, and R5-3 then capped the portable `passes` at the engine's count. But the engine ends recursion at its first overflow and feeds only admitted entries to the next loop, while Lore runs the budget once after the last pass and its lore buffer holds every activated entry, admitted or not (§6 step 8; §7 "Recursion and budget"). So R5-3's own unit test (an entry woken in pass 1 by an entry the budget then cuts) was a wrong outcome, not a wrong count. Now a non-Keyword portable run in which the engine cut any entry at the budget (the overflowing one or one skipped after it) while the step 7 rule could still wake an entry in the next pass is **unsupported** (`portableUnsupported`); the cap is deleted. No vendored case changed status (the only portable budget case that runs is under Keyword). The unit test now expects `unsupported`. The C-1 sentence is corrected in F.1. | — | `1c5ab26` |

The rows the brief listed as describing what rp-core already does (L3-13, -15, -16, -20, -21, -26, -30):

| Row | Held? | Evidence | Commit |
|---|---|---|---|
| L3-13 | yes | Every finding about an entry without a usable id, `lore.invalid` or `lore.lint`, carries `ref` = the binding and `index` (R5-6 is now text). Test in `check.test.ts`; fixture `lore-static-no-id-02`. | `1c5ab26` (labels, test) |
| L3-15 | yes | An entry with one trigger that fails `regex_pattern` and another that matches `""` gets both findings. New test in `check.test.ts`; fixture `lore-static-empty-match-02`. One edge needed a reading: R6-13 (L4-8). | `1c5ab26` |
| L3-16 | yes | Static checks and lints do not depend on the profile: a Keyword run that suppresses a regex entry still reports its `empty_match`. Existing test in `cases.test.ts`; fixture `lore-unsupported-03`. | — |
| L3-20 | yes | Fallen-back slots are appended in `LORE_SLOT_ORDER` (the `LoreAnchor` list, then `personality_append`, then `scenario_append`). Fixture `lore-unsupported-05`. | — |
| L3-21 | yes | A slot or outlet whose only admitted entry is empty is reported with `lore.unbound_anchor` (R5-8 is now text), and the entry stops at placement with `unbound_slot`. Fixture `lore-outlet-03`; see L4-7 for the contradiction it sits on. | — |
| L3-26 | **in part** | The portable adapter already wrote `requested` as Trace §2 now says (an Author's Note anchor by name alone). The **native producer did not**: it put the note's depth and role into `requested` as well as into `at`. Built: an Author's Note anchor in `requested` now carries neither, `at` keeps both, and the note-place plumbing that only served `requested` is removed (`src/explain/build.ts`, `replay.ts`; `test/explain/build.test.ts`, `map.test.ts`). | `1ca321a` |
| L3-30 | yes | A native `/pattern/flags` key in `regex_errors` is the text between its delimiters as written (R5-12 is now text; labels changed in `src/explain/map.ts` and its test). | `1ca321a` (labels) |

The rest of the revision 3 items are answered by the revision 4 texts or the CHANGELOG and need nothing from rp-core:
L3-17 (§4.2 fallback to a placed slot only, without `lore.unsupported`), L3-22 (FORMAT under a profile without the
Author's Note slots), L3-23 (another pass runs whether or not the buffer changed), L3-29 (`cost.left` of
`budget_overflowed`: the overflowed budget's room; rp-core has one budget), L3-31 (the worked example claims
`reason.budget_overflowed`), L3-32 (native snapshots list no `requires`), L3-33 (the revision 3 CHANGELOG claims).
L3-14 and L3-28 are still open (L4-14, L4-15); L3-34 is half answered (L4-13); L3-6 and L3-7 are rp-core differences
that the new fixtures now exercise (L4-4, L4-5); L3-8 (`lore-timers-swipe-01` `passes`) stays a KNOWN difference;
L3-9 (the editors' checker) has an `empty_match` lint now, and what is left is L4-22. L3-1 … L3-5 were built in
revision 3 and need nothing.

The brief's other parts:
- **§1 Vendor and re-read.** Done (`1ca321a`): the three specs, the three schemas and `tests/**` from `08fc454` in one
  run of `tools/vendor-mors.ts`; the seven pins, both schema hashes, the byte copies `src/mors/lore/schema-0.1.json`
  and `src/mors/preset/schema-0.1.json`, and the canonical prefix of the worked example (`harbor-town.json` now has
  `producer.capabilities`, which also broke a hard-coded prefix in `test/explain/canonical.test.ts`). Then the new
  fixture files from MORS `tests-rev6` with per-file `--at` (`5dd02e6`).
- **§3 Fixtures.** Done on MORS `tests-rev6` (section E).
- **§4 Feedback.** This file and the Preset notes.
- **§5 Trace 0.3.** The FORMAT members rp-core finds awkward to produce are in the Preset notes, section F (they
  are Preset case members).

## B. Out-of-table sentences

The brief: "If a sentence now says something different from what rp-core does and it is not in this table, that is a
mistake in the spec: report it." Most such sentences found this round are not mistakes: they answer rp-core's own
notes (`$schema` and Trace §2 for L3-26), or they show a plain rp-core defect that a reader or the critic found.
Those rp-core built (B.1). The rest are rp-core differences that the new fixtures make visible (B.2). Real text
problems are in section D.

### B.1 Built

**L4-1. `$schema` in a lorebook and in a trace.** *Built (vendoring and a reader gap).* [u-lore 2, u-traceformat 1.7]
- *What.* Lore §3: "`$schema?: string; // … engines ignore it`"; Trace §2 likewise; both schemas declare it.
- *Where.* Lore §3, Trace §2, both schemas.
- *Why it matters.* Before the re-vendor, rp-core's byte copy of the Lore schema (strict root) refused a book with
  `$schema`, and the trace reader refused a trace with it ("has a field the 0.2 schema does not allow").
- *Proposed.* No text change.
- *rp-core now.* The Lore schema copy is re-vendored (a byte copy, pinned by `check.test.ts`), so a book with
  `$schema` binds; there is no Lore test of its own for that member. `src/explain/read-trace.ts` accepts a top-level
  `$schema` string and `TraceDocument` has it. Tests in `test/explain/schema.test.ts` and `render.test.ts`.

**L4-2. Native producer: an empty entry whose slot or outlet is not sent.** *Built (rp-core defect).* [critic C2]
- *What.* Lore §5.1: "A trace reports dropped entries at placement with `unbound_outlet` (outlets) or
  `unbound_slot` (slots)." The native mapping tested empty text before "unsent", so an empty entry in an unsent
  outlet would have been `fired_empty`, where the portable adapter (since C-4) gives the placement stop.
- *Where.* Lore §5.1; Trace §2.
- *Why it matters.* rp-core's two producers disagreed on one entry.
- *Proposed.* No text change; the contradiction in the Lore text itself is L4-7.
- *rp-core now.* `src/explain/map.ts` checks "unsent" first: such an entry is `stopped` / `placement` /
  `unbound_outlet` (or `unbound_slot`), status `unbound`, in both producers. The reorder alone was not enough, as a
  review found: the native assembly's `trace.lore.unsent` never lists an entry with empty text, so it changed only an
  empty entry whose outlet name is blank. Now the assembly also returns, with explain only, the fired empty entries
  whose slot or outlet nothing took (`loreUnplacedEmpty`, by the same rule as `unsent`; a labelled explain-only
  exception to D-290 like `room`), and the trace builder treats them as unsent. `trace.lore.unsent`, the stored
  record, the drift check and the `lore_unsent` notice are unchanged. Native output changed for two kinds of entry,
  both from `fired_empty` / `empty` to `unbound_outlet` or `unbound_slot`, status `unbound`: an empty entry whose
  outlet name is blank, and an empty entry in a named outlet nothing names or a slot nothing holds. Tests in
  `test/explain/map.test.ts` and `test/explain/build.test.ts` (a real assembly: a named outlet nothing names and an
  unheld `examples_before` slot, each with an empty and a non-empty entry). Commit `10a0ddf`.

**L4-3. A budget cut in a recursive portable run.** *Built (rp-core adapter defect; replaces R5-3).* See row R5-3 in
section A and F.1. [u-lore R5-3, critic U6]

**L4-4. An anchored regex over a multi-message chat (L3-6 fixtures).** *Built as an adapter limit (R6-12).* [critic
U1]
- *What.* Lore §6 step 1 joins the last `depth` chat messages oldest first; §6.2 runs a regex trigger on the whole
  buffer "with the pattern as written". rp-core's engine joins the chat newest first (`src/lore/scan.ts`, stated in
  the adapter's header since revision 3). Before this round the adapter refused only `^`/`$` under `m`.
- *Where.* Lore §6 step 1, §6.2.
- *Why it matters.* Without `m`, `^` and `$` name the start and end of the whole buffer, which the reversed join
  moves; a pattern that crosses the `"\n"` between two messages matches in a different order. The brief asked for
  fixtures on exactly this, and a silent outcome difference must not pass for agreement.
- *Proposed.* No text change; the text is clear.
- *rp-core now.* A portable regex trigger with an unescaped `^` or `$` outside a character class, any flags, makes
  the case unsupported when the entry's scan buffer holds more than one chat message (R6-12; `hasAnchor` in
  `case.ts`, test in `cases.test.ts`): `lore-scan-02` is unsupported. A pattern that crosses a message boundary
  without an anchor (`\n`, `\s`, `[^…]`, …) cannot be told apart statically, so it shows in the comparison:
  `lore-scan-03` is a KNOWN difference (two decisions, `by_slot`, `texts`). After review, two refinements: only an
  enabled `triggered` entry counts (a disabled or `manual` entry never evaluates its trigger), and the lore buffer has
  the same problem. §6 step 7 appends the lore buffer "as one more part", in "(pass, binding rank, id) order"; the
  engine appends its recursion text in acceptance order (`order` descending within a loop). So a non-Keyword case
  with such an entry is also unsupported when two or more activated entries that can trigger feed the buffers the
  entry reads and a pass p ≥ 1 runs (in the engine's count or the step 7 rule's), whatever its scan depth
  (`portableUnsupported`; tests in `cases.test.ts`). No vendored case changed status. Commit `10a0ddf`.

**L4-23. The budget walk in a portable run.** *Built (rp-core adapter defect, found in review).*
- *What.* Lore §6 step 8: "Sort the selected set: `budget_exempt` first, then `mode == "always"`, then `priority`
  descending, then `order` ascending, then binding rank, then `id`", one walk after the last pass, and "An entry fits
  when its cost is at most what is left". The engine walks by `order` descending, sticky first, loop by loop (Annex A
  "Budget order"; §7 "Recursion and budget"), with a strict `total < budget` check. Neither difference was made
  unsupported: the header named neither, and the budget-cut rule of row R5-3 covers only a cut while another pass
  could run.
- *Where.* Lore §6 step 8; Annex A.
- *Why it matters.* With fixed costs in one pass, `bell` (order 10) and `mill` (order 200), budget 6, costs 5 and 5:
  the engine admits `mill` and cuts `bell`, §6 step 8 the reverse. Across loops with nothing left to wake, likewise.
  A silent outcome difference must not pass for agreement.
- *Proposed.* No text change.
- *rp-core now.* The adapter replays §6 step 8 over the engine's activated set (fired or cut at the budget; case
  costs are fixed per entry; `priority` with a budget is already unsupported) and makes the case unsupported when the
  admitted set differs (`budgetWalkDiffers` in `case.ts`). This also covers the overflow stop of C-1 and an exact fit
  the engine's strict check refuses. Three unit tests were rewritten so both walks agree, and a new one covers one
  pass, two loops and an exact fit. No vendored case changed status. Commit `10a0ddf`.

### B.2 Reported only

**L4-5. The `window` stop under `portable` (L3-7) now has a fixture.** *Reported (rp-core difference).* [critic U2]
`lore-filter-order-02` asks for `no_key_match` on an entry whose keys do not match and whose window fails, and for
`secondary_logic` on one that fails `secondary` and `window`. rp-core's engine judges `window` (`delay`) before
matching, the known difference of L3-7; the adapter refuses `window.max_messages`, which this case uses, so the case
is unsupported rather than a KNOWN difference. Nothing changes until rp-core has per-entry match knowledge.

**L4-6. A weighted group whose survivors all weigh 0.** *Reported (rp-core difference; no change).* [critic U4]
After L3-11 a group whose valid members all weigh 0 can run (an invalid member has a weight, or the group is in a
namespace, or the weighted members did not match). §6.7: "If the survivors' total weight is 0, the first survivor in
(binding rank, id) order wins." The engine takes the first survivor in its own gather order (kind, `order`
descending, source, position; sticky first). The outcome differs only when the two orders differ; rp-core does not
make such a case unsupported (the difference shows like any other group draw), and a unit test in `cases.test.ts`
pins the engine's behaviour. In `lore-group-weight-02` the two orders agree and the winner matches; the case is a
KNOWN difference only for the tie order of two delivered entries (below).

The new fixtures also show the engine's tie order three more times (`lore-group-weight-02`,
`lore-static-reserved-01`, `lore-static-zero-weights-02`: equal-order entries in reverse activation order, Annex A
"Ties in insertion"), and `lore-group-select-04` lists the addressed group roll, which rp-core's engine does not
report (the winner matches). All four are KNOWN pointers, each with its reason.

## C. The readings

### C.1 The readings rp-core takes (R6-n)

Each reading is labelled `R6-n` in the code and its tests; no new fixture rests on one (each is sidestepped by the
inputs, or the case is unsupported or KNOWN in rp-core). The Preset readings R6-1 … R6-10 are explained in the Preset
notes (C.1 and section D); they are listed here so the whole set is in one place.

| Reading | What rp-core does | Code | Tests | Fixtures | Item |
|---|---|---|---|---|---|
| R6-1 | A transform skipped by a find-tag limit, or by a find that does not compile after interpolation, evaluates no `replace` tag (§7.8 "skipped for that message" over §10.2 "every other transform"). | `src/mors/preset/transforms.ts` | `test/mors-preset/preset-rev6.test.ts` | sidestepped | Preset P6-26 |
| R6-2 … R6-10 | §8.3 budget: the counter, the limit, the stop, `trim_order`, `keep_min_messages`, example units, laying out again, the continue partial, `budget.overflow`. | `src/mors/preset/budget.ts`, `assemble.ts` | `preset-rev6.test.ts` | sidestepped by design | Preset section D |
| R6-11 | A group member whose `weight` is present but not a number (a schema failure) does not "have weight 0": it counts as the default 100, so its group is not a `zero_weights` group. | `check.ts` | `check.test.ts` | sidestepped | L4-9 |
| R6-12 | Adapter limit, not a reading of the text: an anchored portable regex trigger (an unescaped `^` or `$` outside a character class, any flags) on an enabled `triggered` entry makes the case unsupported over a scan buffer of more than one chat message (the engine joins newest first), and in a non-Keyword run when two or more activated entries feed the lore buffers it reads and a later pass runs (the engine joins the lore buffer in acceptance order). | `case.ts` | `cases.test.ts` | `lore-scan-02` unsupported, `lore-scan-03` KNOWN | L4-4 |
| R6-13 | `empty_match` reads "a regex trigger whose pattern and flags follow these rules" as one whose `pattern` is a string that passes `regex_pattern` and whose `flags` are absent or a string of allowed letters (`imsu`) with none repeated; non-string flags, or flags such as `g`, give no lint (they already fail the schema). | `check.ts` | `check.test.ts` | sidestepped | L4-8 |

### C.2 What became of the revision 3 readings (R5-n)

| Reading | Now | Where it is said, or why it stays |
|---|---|---|
| R5-1 (group membership; effective `select`) | text | Lore §6 step 6 ("valid or not"; "valid apart from the check `zero_weights`") |
| R5-2 (`zero_weights` over valid members only) | **superseded** | Lore §3.1 "whose members, valid or not, all have weight 0" (L3-11) |
| R5-3 (portable `passes` capped at the engine's count after an overflow) | **dropped** | it hid an outcome difference; replaced by the unsupported rule of row R5-3 (A) |
| R5-4 ("has not been a candidate": a `delay`/`cooldown` stop counts only when its route matched) | kept | the text did not address it; it is an rp-core limit of what the engine can see, not a question for the editors |
| R5-5 (eligibility precedence, one table) | text | Lore §6.9 ("When several step 3 rows apply, the first in the table wins") |
| R5-6 (lints on an id-less entry: binding + `index`) | text | Lore §3.1, the §6.8 table; Trace §3; FORMAT |
| R5-7 (`empty_match` rules) | text, except the non-string `flags` edge | Lore §6.2; the edge is R6-13 (L4-8) |
| R5-8 ("has entries" counts admitted entries, empty ones included) | text | Lore §5.1 "that has admitted entries (an entry with empty content counts, 5)"; Preset §6.3; rp-core's wording "input entries" now says "admitted entries" |
| R5-9 (`lore.unsupported` only for `unsupported_condition`) | text | Lore §6.8 |
| R5-10 (Keyword with `author_note: false` falls back) | **superseded** | Lore §4.2 "in every profile, with no fallback and no diagnostic" (L3-18) |
| R5-11 (an empty depth insertion is not placed; decided before the budget) | text | Preset §5.4, §6.2 (revision 6) |
| R5-12 (native `/re/flags` in `regex_errors`) | text | Trace §2 (revision 4) |
| R5-13 (`recursion_limit` at the pass that would have run, even when the step 7 rule runs no such pass) | half text | Trace §2 now says that pass "may not have run"; Lore §6.9 still says only "the pass that would have run" (L4-13) |

The comments and test titles that carried these labels now cite the section ("was R5-n", "R5-n superseded"); the
headers of `check.ts`, `case.ts` and `src/explain/map.ts` name revision 4.

## D. Problems in the texts

Each problem names its kind: a **contradiction** (two sentences disagree), a **silence** (the text does not decide),
or **editorial** (the text decides, but a reader can trip). No spec mistake was found. Duplicates across the reader
maps, the critic, the three fixture adjudications and the reconcile were merged; the bracketed ids say where each
came from.

### D.1 Placement and activation (Lore §5, §5.1, §6, §6.7, §6.9)

**L4-7. An admitted entry with empty content in a slot nothing takes: `fired_empty` or a placement stop.**
*Contradiction.* [u-lore 3(a), critic 2.6 and C2, adjudicate-lore SP-1]
- *What.* Lore §5: an entry whose content is empty "goes through every step like any other … its result is
  `fired_empty`". §6.9: "An admitted entry with empty content has the result `fired_empty` (5)." Against them, §5.1:
  "A trace reports dropped entries at placement with `unbound_outlet` (outlets) or `unbound_slot` (slots)"; §5 for
  the Author's Note left out: "their decisions are `placement` stops, reason `unbound_slot`"; Trace §2 gives `empty`
  "for a `fired_empty` entry, wherever it was placed" and `unbound` on those stops; and FORMAT says "an admitted,
  placed entry with empty content is `fired_empty`".
- *Where.* Lore §5, §5.1, §6.9; Trace §1, §2; FORMAT.
- *Why it matters.* The decision of an empty entry in an unplaced slot or outlet. The brief's own L3-21 fixture
  ("`lore.unbound_anchor`, plus an `unbound_slot` stop") takes the §5.1 side.
- *Proposed.* In §5 and §6.9: "An admitted entry with empty content **that is placed** has the result
  `fired_empty`."
- *rp-core now.* The placement stop (`unbound_slot` / `unbound_outlet`, status `unbound`), in both producers (L4-2).
  `lore-outlet-03` expects the same and says in its description which sentences decide it, reading the two
  `fired_empty` sentences as speaking of placed entries, as FORMAT does.

**L4-8. `empty_match`: "follow these rules" against "whether or not … fails the schema".** *Contradiction (narrow),
with a silence.* [u-lore 2 item 10, critic U8, u-checker 1.4]
- *What.* §6.2: "A regex trigger whose pattern and flags follow these rules and whose pattern finds a match in the
  empty string … is a `lore.lint` warning, check `empty_match` … The check reads only `pattern` and `flags`, so it
  applies whether or not the trigger, another trigger or the entry fails the schema or another check." A trigger whose
  `flags` fail the schema (`"g"`, or a number) both fails the schema and does not have flags that "follow these
  rules". Separately, §3.1 says a trigger fails `regex_pattern` when its pattern "doesn't compile, isn't allowed or
  repeats a flag"; whether a flag letter outside `imsu` (say `v`) is `regex_pattern` as well as `schema` is not said.
- *Where.* Lore §3.1, §6.2.
- *Why it matters.* Whether `{pattern: "a*", flags: "g"}` gets `empty_match`. The editors' checker lints it; rp-core
  does not. For `v`, the checker reports `regex_pattern`; rp-core leaves letters to the schema.
- *Proposed.* "… whose pattern passes the rules of this section and whose flags are allowed letters, none repeated
  (whether or not the trigger or the entry fails another check) …", and in §3.1: "a flag letter outside `imsu` is a
  schema failure only".
- *rp-core now.* No lint for non-string flags or letters outside `imsu` (R6-13); absent flags lint. A letter outside
  `imsu` is `schema` only.

**L4-9. `zero_weights` and a weight that is not a number.** *Silence.* [u-lore 1 L3-11, u-checker 1.3]
- *What.* §3.1: "whose members, valid or not, all have weight 0". A member whose `weight` is present but not a
  number (`"0"`, `null`) fails the schema; whether it "has weight 0" is not said.
- *Where.* Lore §3.1.
- *Why it matters.* Whether the other members of its group are invalid.
- *Proposed.* "(a member whose `weight` is not a number counts as the default 100)", or the reverse.
- *rp-core now.* It counts as 100, so the group is not `zero_weights` (R6-11). The editors' checker reads it the
  same way.

**L4-10. §6.7: a zero total among two or more survivors: is a value drawn?** *Silence.* [adjudicate-lore SP-3]
- *What.* §6.7: "A weighted choice is drawn only among two or more members; a sole survivor wins without a draw. …
  If the survivors' total weight is 0, the first survivor in (binding rank, id) order wins." With two survivors whose
  weights total 0, whether `u` is drawn at the group address is not said; FORMAT `rolls` can observe it.
- *Where.* Lore §6.7; FORMAT `rolls`.
- *Why it matters.* Whether a case may list `u` (or `null`) at that address. `lore-group-weight-02` leaves the
  address out of `rolls` and says why.
- *Proposed.* "If the survivors' total weight is 0, no value is drawn and the first survivor … wins."
- *rp-core now.* The engine rolls with its own stream and reports no group roll (a known difference); its winner
  follows its gather order (L4-6).

**L4-11. Group names after NFC in the roll address and in `group.name`.** *Silence.* [adjudicate-lore SP-4]
- *What.* §6.6: "Tag names, group names and namespaces compare by code points after NFC". §6.7's address part `name`
  and §6.9 "`group.name` is the group's name as written" do not say which spelling is used when members spell one
  group differently (precomposed and decomposed `café`).
- *Where.* Lore §6.6, §6.7, §6.9; Trace §2.
- *Why it matters.* The roll address (so `u`) and the trace's group name.
- *Proposed.* "The address uses the group name after NFC; `group.name` is the name as the group's first member in
  (binding rank, id) order writes it."
- *rp-core now.* The validator makes one group (its group key is the NFC form). **A gap found while writing these
  notes:** the adapter passes each group name to the engine as written, so in a run the engine would see two groups;
  no vendored case reaches it (`lore-group-select-05` is unsupported for its `order` select and lists no roll at that
  address). The adapter should normalise the names it passes, or make such a case unsupported; not changed in this
  round.

**L4-12. Step 6 and §3.1 are joined only by cross-reference.** *Editorial.* [adjudicate-lore SP-5, SP-7; critic 2.7]
- *What.* (a) §3.1 `zero_weights` applies to "a group whose `select` is `weight` (step 6)", and step 6 says "A group
  with no such member has no `select`", so a group with no member valid apart from `zero_weights` is never
  `zero_weights`; a reader finds this only through the cross-reference. (b) Step 6: "an entry that wins a group
  leaves the groups not yet resolved": "leaves" reads as "withdraws from" (meant) or "leaves untouched". (c) Step 6
  and §6.7 order members by "(binding rank, id)" without naming the id comparison; §5 says "`id` (code point order)".
- *Where.* Lore §3.1, §6 step 6, §6.7.
- *Why it matters.* A validator may report `zero_weights` for a group with no `select`; a reader may keep a winner in
  later groups; two tools may sort ids by UTF-16 units (the editors' checker does).
- *Proposed.* (a) "A group with no `select` (step 6) is not checked." (b) "is taken out of the groups not yet
  resolved". (c) "(binding rank, id in code point order)" in step 6 and §6.7.
- *rp-core now.* As proposed in all three.

**L4-13. `recursion_limit` in a pass that does not run (L3-34).** *Silence, half answered.* [critic U7, u-checker 3]
- *What.* Trace §2 now says that on `recursion_limit` the keys are those of "that pass's lore buffer (on
  `recursion_limit` that pass may not have run)", which supports rp-core's reading; Lore §6.9 still says only "on
  `recursion_limit`, the pass that would have run", and step 7 runs a pass only if some entry "could be woken in it".
- *Where.* Lore §6 step 7, §6.9; Trace §2.
- *Why it matters.* Whether such an entry is `recursion_limit` at that pass or `no_key_match` (as an excluded entry is
  "in a pass that did not run").
- *Proposed.* In §6.9: "`recursion_limit` is reported for the pass whose lore buffer would wake the entry, whether or
  not that pass runs."
- *rp-core now.* As proposed (R5-13, half text). `lore-recursion-0-01` lists `matched_keys` on such a stop and passes.

**L4-14. Trace §3: run or turn diagnostics for an id-less finding (L3-14).** *Silence, still open.* Trace §3 now
widens the id-less sentence to lints ("its diagnostics (`lore.invalid`, and any `lore.lint`) name it by
`data.binding` and `data.index`") but still does not say whether they go to `run.diagnostics` or to the turn.
*Proposed.* "… go to `run.diagnostics`". *rp-core now.* No portable traces; the native producer has no such finding.

**L4-15. The Trace result of an entry a prompt transform empties (L3-28, Preset P5-13).** *Silence, still open.*
Preset §6.3 now says such an entry counts for `lore.unbound_anchor` ("so does one the prompt transforms empty"), but
neither Lore §5 (`fired_empty` for empty *content*) nor Trace §1 (`dropped`: "placed, but its text did not survive
request assembly") says which result it gets. It will matter for Trace 0.3's preset turns. *Proposed.* "An entry a
prompt transform empties is `fired_empty` (placement status `empty`)", or `dropped`. *rp-core now.* No Preset
traces; nothing depends on it.

### D.2 Trace fields (Trace §2)

**L4-16. `pass` and `matched_keys` on an eligibility stop decided after matching.** *Silence.* [adjudicate-lore
SP-2, D2]
- *What.* Trace §2: "`pass` and `matched_keys` are present iff the entry reached match", against "For any other
  stop, `pass` is the pass in which the stop was decided: under the `portable` policy the pass in which the entry
  became a candidate", and Lore §6.9 "An entry is reported at the step that removed it, in the pass where it became a
  candidate". A `window` (or `greeting`, `cooldown`) stop of an entry whose key matched is an `eligibility` reason in
  the Trace §1 stage table, decided at Lore step 4, after the entry became a candidate.
- *Where.* Trace §1, §2; Lore §6 step 4, §6.9.
- *Why it matters.* Whether such a decision lists `pass: 0` and its keys. The two blind derivations of
  `lore-filter-order-02` read it in opposite ways; the case leaves both out and says why.
- *Proposed.* Say whether "reached match" means "became a candidate or was reported at match", or list the stops
  that carry them.
- *rp-core now.* The engine reports such stops before matching (L4-5), so rp-core has no match facts to give.

**L4-17. `group` on a winner, and which group for an entry in several; null roll addresses.** *Editorial (minor).*
[adjudicate-lore SP-8]
- *What.* Trace §2: "`group` names the group whose resolution removed the entry"; whether a winner or a sole
  survivor carries `group`, and which group an entry in several names, is not said. FORMAT `rolls`: "`"u": null`
  means no roll was drawn at that address" does not say that an address no evaluation reaches may be listed.
- *Where.* Trace §2; FORMAT `rolls`.
- *Why it matters.* What a case may list; both derivations listed no `group` on winners and listed `null` at
  addresses of groups that draw nothing (as earlier cases do).
- *Proposed.* "A winner carries no `group`"; "an address no evaluation reaches may be listed with `null`".
- *rp-core now.* No `group` on winners; the engine reports no group rolls.

**L4-18. A key that spans the scan buffer and the lore buffer.** *Silence (edge).* [u-lore L3-25, u-traceformat 1.3]
- *What.* Trace §2: on `exclude_recursion` and `recursion_limit` the keys are "the keys found in that pass's lore
  buffer"; Lore step 7 appends the lore buffer to the scan buffer "as one more part". A key that matches only across
  the join is found in neither part alone.
- *Where.* Lore §6 step 7; Trace §2.
- *Why it matters.* `matched_keys` in a rare case; no fixture can hit it with single-word keys.
- *Proposed.* "… the keys found in that pass's lore buffer (a match across the join counts as found there)", or the
  reverse.
- *rp-core now.* The engine matches across the join and counts such a key.

### D.3 Static checks (Lore §3.1, §3.2, `activation.when`)

**L4-19. A book-level reserved name: does it unbind the book like a schema failure?** *Silence.* [u-checker 1.6]
- *What.* §3.2: a reserved name "anywhere else [than inside an entry] makes the whole book invalid (3.1)"; §3.1's
  whole-book rule ("is invalid as a whole … and is not bound: its entries are not checked and take no part in the
  run") is written for a book "that fails the schema outside `entries`".
- *Where.* Lore §3.1, §3.2.
- *Why it matters.* Whether the entries of a book with `extensions: {"x.app": {"api_key": …}}` are checked and run.
  The editors' checker checks them; rp-core does not (the book is unbound).
- *Proposed.* "A book invalid as a whole, by the schema outside `entries` or by a reserved name, is not bound."
- *rp-core now.* Unbound, entries not checked (since revision 3, L2-11).

**L4-20. `activation.when`: "preserve, never interpret".** *Silence.* [adjudicate-lore SP-6]
- *What.* Lore §3: "`when?: unknown; // reserved for the state module (section 9); preserve, never interpret`", and
  §4.2's list of conditions omits it, so an entry that sets it runs as if it were absent; §1 goal 3 ("never activate
  an entry by ignoring a condition") and §9 ("a condition over state") point the other way.
- *Where.* Lore §1, §3, §4.2, §9.
- *Why it matters.* Whether an engine without the state module may run such an entry. `lore-static-reserved-01`
  delivers one and cites the two sentences that decide it.
- *Proposed.* One sentence in §3 or §4.2: "`when` is not a condition in this version: an engine ignores it."
- *rp-core now.* Ignored (the adapter does not map it).

**L4-21. Preset U3 (a top-level reserved name under a strict schema) has a Lore twin.** *Pointer.* Lore §3.2 says "a
reserved name that the schema also rejects fails both checks", and rp-core's Lore validator reports both. Preset §12
has no such sentence, and under the new strict Preset root rp-core's Preset loader stops at the schema. The item is
P6-25 in the Preset notes; the two modules should say the same thing.

### D.4 The editors' tools

**L4-22. The editors' checker and `tools/validate.py` on the new Lore books.** *Reported (tooling, not the spec).*
[u-checker 1.1–1.6, reconcile §4, adjudicate-lore "Change forced by the repository check"]
The checker agrees with every new book's expected diagnostics except `group-select-inn.json`, and with the inline
`lore-static-no-id-02` (its "entry N" is 1-based). The disagreements, each with the side the text takes:
1. **Reserved names in exempt places.** The checker reports `reserved_name` inside `book.state` and
   `activation.when`, which §3.2 exempts ("at any depth except inside `book.state` and `activation.when`").
   `tools/validate.py` walks the same way and refused the fixture book, so `lore-static-reserved-01` carries its book
   inline.
2. **A book-level reserved name.** The checker still checks the book's entries (L4-19).
3. **A reserved name the schema also rejects** (a top-level `api_key` beside `book`): the checker reports only
   `schema`; §3.2 says it "fails both checks".
4. **Entries keyed by title.** `invalidAt`, `differs`, `zeroSeen` and `noId` are keyed by the entry's title when it
   has one, so two entries with the same title share findings: in `lore-group-select-05` the checker gives one
   `group_select` on "Lookout" and names the effective `select` of `watch` as `score`, where §6 step 6 makes
   `d-lookout`'s `weight` the group's `select` and expects `group_select` on `c-lookout` and `e-guard`.
5. **Group names not compared after NFC.** §6.6 makes precomposed and decomposed `café` one group; the checker sees
   two, so it gives no `group_select` on `b-sign` in `lore-group-select-05`.
6. **Id order by UTF-16 units**, not code points (L4-12 c).
7. **Flags outside `imsu`.** The checker lints `a*` with `g` (L4-8) and reports `regex_pattern` for `v`.
8. **`index` on every schema finding under `/entries/N`**, also for entries that have an id; the text gives `index`
   only to an entry without a usable id (harmless for conformance, since cases compare listed members).
9. **Id-less members sort as the string `"undefined"`** (no outcome differs: they are always invalid).
10. **L3-11 is no longer a disagreement**: the checker already counted every member, as the text now says.

## E. The fixtures

On MORS branch `tests-rev6` (from `08fc454`), pull request MORS-RP/mors#9. `51dc54e`: `tests/lore/**` (14 new books, 16 new cases,
`tests/lore/README.md`) and the Lore part of `tests/README.md` (54 → 70 cases, the revision 4 list). No existing case
was edited. No FORMAT proposal: no case needed one.

**How.** The inputs were written first; two derivations from the Lore revision 4 and Trace revision 4 texts were made
by hand and independently, without running rp-core. They agreed on every outcome in all 16 cases (result, stage,
reason, via, pass, keys, groups, rolls including `u` = 0.6334544148… at `lgroup/ferry/crossings/0`, `by_slot`,
`texts`, `passes`, `budget_used`, every diagnostic); they differed only in which optional members are listed, settled
by the text: `matched_keys: []` on `no_key_match` (listed: Trace §2 "present iff the entry reached match" and "on
`no_key_match` there are none"); `pass`/`matched_keys` on a `window` stop of an entry whose key matched (left out,
L4-16); `cost` and `placement` on every decision that reached admission (listed, after recomputing every value);
`"u": null` at addresses of groups that draw nothing (listed); empty `by_slot` keys in `lore-outlet-03` (listed).
`python3 -I tools/validate.py` refused one fixture book for reserved names in the places §3.2 exempts (L4-22), so
that case carries its book inline. Then rp-core ran them; no fixture was changed at that comparison.
`python3 -I tools/validate.py` and the editors' checker test (78 tests) pass on the branch.

**New cases (16) and the brief's rows.**
- L3-7: `lore-filter-order-02` (window and no key match → `no_key_match`; window and `secondary` → `secondary_logic`).
- L3-6: `lore-scan-02` (`^`/`$` without `m` name the whole buffer; trailing spaces kept), `lore-scan-03` (a pattern
  across the join between two messages, oldest first, not trimmed).
- L3-10: `lore-group-select-03` (a group with no member valid apart from `zero_weights`: no `select`, no
  `group_select`; an entry in two groups that both differ from it: one `group_select`).
- L3-11: `lore-static-zero-weights-02` (an invalid member with a weight keeps the others valid; an all-zero group
  flags its invalid member too; a group with no `select` is not checked).
- L3-12: `lore-group-select-04` (an entry invalid only through `zero_weights` of one group, first in another).
- L3-13: `lore-static-no-id-02` (inline book; `unknown_parent` and `empty_match` with `index`).
- L3-15: `lore-static-empty-match-02`. L3-16: `lore-unsupported-03` (Keyword, a regex entry matching `""`:
  suppressed, plus the lint). L3-18: `lore-note-off-01` (Keyword with `author_note: false`). L3-19:
  `lore-unsupported-04`. L3-20: `lore-unsupported-05` (fallen-back slots, append slots included, under Keyword).
  L3-21: `lore-outlet-03` (an unplaced slot and outlet holding only an empty entry).
- From the checker comparison: `lore-group-select-05` (group names equal after NFC; two members with the same
  title), `lore-static-reserved-01` (reserved names inside `book.state` and `activation.when` are exempt; inline
  book), `lore-group-weight-02` (survivors whose weights total 0).

**In rp-core (`5dd02e6`).** Re-vendored with per-file `--at` (the 16 cases and 14 books, and `tests/lore/README.md`,
from `51dc54e`). Of the 16 new cases, 8 pass whole; 5 run with KNOWN pointers (`lore-scan-03`, R6-12;
`lore-group-select-04`, the addressed roll; the engine's tie order in `lore-group-weight-02`,
`lore-static-reserved-01`, `lore-static-zero-weights-02`); 3 are unsupported (`lore-filter-order-02`,
`window.max_messages`; `lore-group-select-05`, a group `select` of `order`, whose four findings (three `group_select` lints and one `window_range` `lore.invalid`) were compared by hand
with the validator and are pinned in `check.test.ts`; `lore-scan-02`, R6-12). Over all 70 portable cases: 31 pass
whole, 15 run with KNOWN pointers (73 pointers in 18 groups), 24 are unsupported. The five native snapshots: four
pass whole, `sillybunny-wi-keys-01` differs only by G-4. `check.test.ts` pins the validator's findings on the eight
new books that have findings.

**After review (MORS `08b60d2`, re-vendored in rp-core `10a0ddf`).** Descriptions only, no expectation changed:
`lore-static-zero-weights-02` now says that `knotters` has no `select` (§6 step 6), so §3.1 `zero_weights` does not
reach `eli`, and that a reading without that cross-reference would add a finding (L4-12 a); `lore-scan-02` lost two
clauses copied from `lore-scan-03`.

**Not covered by a fixture.** R6-11, R6-13, R5-4, R5-13 (rp-core unit tests only); the U4 order difference (L4-6);
a key across the buffer join (L4-18).

## F. Corrections of the record

**F.1. C-1 / D-314 said more than rp-core did.** The revision 3 notes (section F, C-1) said: "a portable case in which
the engine overflows is now unsupported". That was true only when the engine skipped a later entry after the
overflow (the engine flags only those entries); a run whose only cut was the overflowing entry itself passed that
check, and R5-3 then capped `passes`. The corrected statement: a portable case is unsupported when the engine skips
an entry after its first overflow (C-1), and, since `1c5ab26`, also when the engine cuts any entry at the budget, the
overflowing one included, in a non-Keyword run while the step 7 rule could still wake an entry in a later pass.
A cut with nothing left to wake and nothing skipped after it stays supported only when the engine's walk admits the
same entries as §6 step 8 (L4-23, after review).

**F.2. The brief's "already do" list.** One "already do" row held only in part, as said plainly in A: L3-26 described
the portable adapter but not the native producer (built in `1ca321a`). Separately, the table's R5-3 question ("moot
after C-1?") had the answer "no: it hid an outcome difference". The Preset rows P5-7, P5-8 and P5-12 are corrected in the Preset notes.

**F.3. L3-21's fixture and the text.** The brief describes the L3-21 fixture as "`lore.unbound_anchor`, plus an
`unbound_slot` stop", which the text's §5.1 supports and its §5 / §6.9 contradict (L4-7). The fixture follows §5.1
and says so; this is noted so that the editors' fix to §5 and §6.9 does not surprise anyone.
