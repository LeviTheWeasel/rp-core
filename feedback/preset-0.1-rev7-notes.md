# MORS Preset 0.1, revisions 7 and 8: notes from rp-core

rp-core, 24.12.2026. These notes answer the editors' fourth brief of 2026-12-24 for revision 7 of MORS Preset 0.1,
which answers rp-core's notes on revision 6 (`feedback/preset-0.1-rev6-notes.md`, which stays as the editors triaged
it, apart from a pointer line to these notes). The Lore 0.1 and Trace 0.2 rows of the same brief are in
`feedback/lore-0.1-rev5-notes.md`.

**The target: `main` at `c7b9747`, not the brief's `d2088bd`.** The brief's hash table is that of MORS-RP/mors
`d2088bd` (spec commit `eb362de`); all seven hashes were checked and are equal there. The brief also says "Re-vendor
the three specs, the schemas and `tests/` from MORS `main`" and asks for fixtures "based on current `main`". `main`
has since moved to `c7b9747`, the merge of the Trace 0.3 review (PR #10), which brings Preset 0.1 revision 8, Lore 0.1
revision 6, a Trace 0.2 header line and FORMAT changes (null as a value, entry `binding`, `engine.state_level`
required, `reply.id`, `expect.turn`, blocks sharing an id in document order). rp-core vendored and pins `c7b9747`,
and its `tests/README.md` already pins the new hashes, so a pull request that pinned the brief's table would regress
it. The three schemas are byte-identical at both commits; four files differ (sha256, recomputed from the MORS clone):

```
d2088bd (the brief's table)                                          c7b9747 (vendored and pinned)
spec/lore/0.1/spec.md    3c23bfec915017773b03965e553e8d9a3ee1b4430f384508da133178f499c64e
                         2a2dcbaef8dddec2c2565f048015bac7756cc72d11c8f3823dc5e25b460fb392
spec/preset/0.1/spec.md  46bc5ce40818817469ed04c8620dca780c50ebada9a38335e6943d883f95635e
                         41defc00f6b693c6d4e9561ff0fe42ae0734206e60a12302a5e3b261750c9229
spec/trace/0.2/spec.md   47ca46d557317c7231177e663317923cdf050ddfc0024f74058ea5098e9f37aa
                         4c20f81fe5b6b5560ce5492e3eac37c8b6aec4bb9df8160b3aef28f2f0ab7c94
tests/FORMAT.md          afaebe78e2c74ac3cdae0f8d372a71851cab47891042533e696e5aaf3eefe7b8
                         ec28e3d376fd0711ca2fab907811bd4b2e5634aea952bfe5ed6d885c03a3cf1d
unchanged: schemas/lore/0.1/schema.json e269468a…, schemas/preset/0.1/schema.json 9ea1709c…,
           schemas/trace/0.2/schema.json f81debe6…
```

New case descriptions cite "Preset 0.1 revision 8" and "Lore 0.1 revision 6" where they cite a revision. Trace 0.3 is
not vendored (it is not on the brief's list, and rp-core does not produce it); the vendored Lore and Preset specs
link to `../../trace/0.3/spec.md` and the vendored Trace 0.2 spec to `../0.3/spec.md`; both dangle under
`test/fixtures/mors/` (`VENDOR.md` says so). What `d2088bd` →
`c7b9747` adds cost no engine change beyond the brief's table and the removed range (B).

The work was done in the same order as the last rounds. The whole diff of the specs, schemas, FORMAT, the CHANGELOG,
the editors' checker and the editors' edits to the merged fixtures (from `08fc454`, with `d2088bd` → `c7b9747` read
apart) was read against rp-core by seven readers (Lore, Preset, the §8.3 budget, Trace with FORMAT, the merged
fixtures with a probe run, the editors' checker, the Lore fixture designs), and a critic checked their claims against the code; its corrections
won where they disagreed. rp-core was changed for every table row, for the removed range the brief announces, and for
the FORMAT runner rules at `c7b9747`. The new fixtures were derived from the text in three domains (budget, other
Preset cases, Lore): design inputs with every expectation stripped, two blind derivations by hand, an adjudication by
the text, then a comparison with the earlier reader and critic derivations as a third check, and only then a run of
rp-core (section F). The rule did not change: **explicit text wins**; where the text is silent or contradicts
itself, rp-core takes a labelled reading (a code comment, a test and an item here), and the fixtures sidestep the
point or name it in the description. No sentence was found that differs from rp-core outside the brief's table, the
removed range and the FORMAT runner rules, so no spec mistake in the brief's sense is reported; the items in D are
contradictions and silences.

The module is `src/mors/preset/`; the CLI is `rp-core preset check | run | test` (`docs/USER-GUIDE.md`, "MORS
presets (draft standard)"). Every "rp-core now" below was checked against rp-core on 24.12.2026.

**Ids.** `P6-n` and `R6-n` are the ids of the revision 6 notes, which the brief's table uses. `P7-n` is an item of
these notes: an out-of-table sentence rp-core built (B), a problem in the revision 7/8 text or in FORMAT (D), the
editors' checker (E) or a note on the brief (G). `R7-n` is a reading rp-core takes for these revisions, labelled in
code and tests; the list is shared with the Lore notes (C lists all twelve; R7-1, R7-2 and R7-9 are explained in the
Lore notes; R7-12 came with the review fixes, H). `A1`…`A5` are the working ids of the §8.3 reader, kept in brackets.

**Sections.** A. The brief's table, row by row, and what became of the revision 6 items. B. Out-of-table sentences.
C. The readings. D. Problems in the revision 7/8 text and in FORMAT. E. The editors' checker. F. The fixtures.
G. Notes on the brief. H. Review fixes.

**Counts.** A: 5 table rows, all done (3 with a code change, 2 confirmed with tests). B: 3 items (2 built, 1 matched with its labels refreshed). C: 12
readings `R7-n` (9 in the Preset code and the Preset case runner, 2 in the Lore validator, 1 Lore adapter limit); of
the 10 revision 6 readings in the Preset code, 8 are text now, 1 is moot (R6-7) and 1 superseded (R6-9). D: 24
problems (1 contradiction, 15 silences, 8 editorial; one of them about two merged fixture descriptions). E: 1 item (no
disagreement with any new case). F: 16 new cases (the 11 `hawser-budget-*` cases; 12 with a `budget`, `hawser-source-01` included), no merged case
edited, no FORMAT proposal. G: 1
item.

**Commits.** rp-core branch `mors-rev7` (from `main` `84092f7`): `6ccf245` (vendor `c7b9747`; the removed range; the
FORMAT runner rules), `6914eed` (the Preset rows), `07d66cf` (the Lore rows), `ce543f4` (vendor the new fixtures from
MORS `tests-rev7`), and the commit that adds these notes and the docs. MORS branch `tests-rev7` (rebased on `main` `82c9169`, which changes no spec, schema, FORMAT or test file since `c7b9747`; pull request #11):
`5fad9b8` (Lore fixtures), `61d770d` (Preset fixtures), `c96a626` (review fixes, H). The rp-core branch is not
merged yet.

## A. The brief's table

Files are under `src/mors/preset/` unless they say otherwise; the new tests are in `test/mors-preset/preset-rev7.test.ts`
(one describe per row) and `test/mors-preset/format-rev7.test.ts` (the FORMAT runner rules).

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| P6-13 → new rule | done | **Before:** only `history_blocks` existed; two blocks with one card field, one lore anchor or one outlet both ran, and a source's text could stand twice. **Now** (`load.ts`): one pass over every block in document order, keyed by its source (`source.from`, plus `anchor` and `outlet` for `lore`, plus `name` for `channel`; `separator` and `names` do not count, `sourceKey`). A later block with a key already seen is `preset.invalid` (error) at `/blocks/<i>/source` with the block's id: `history_blocks` for history, `duplicate_source` (with informative `data.first`) for every other source; it joins `invalid.blocks`, so it never runs and its trace reason is `invalid` "whether or not either of them runs". R6-7's numbering of example units over several examples blocks is gone (`assemble.ts`, `budget.ts`): a unit is dialogue k of the one examples block, and `removed` examples items are `{kind: "examples", index}` with no `block` (B, P7-1). Tests: the same card field, lore anchor and named outlet (a different outlet is a different source), channel names, examples with a different `separator`/`names` under a budget, history keeping its own check, a later duplicate that would otherwise run. Fixtures `gate-source-01`, `gate-source-02`, `hawser-source-01`. | R7-3, R7-4 | `6914eed` (the check), `6ccf245` (the removal shape) |
| P6-25 | done | **Before:** a refused file got only its `schema` items. **Now** (`load.ts`): a file the schema refuses also runs the reserved-name walk, and no other static check: the `schema` items first, then `reserved_name` at each member's path, in document order; the two exempt places (`cases` keys, anything inside a variable's `default`) are matched by pointer as on a valid file. A reserved name inside an item carries the item's id. The CLI hint says "schema errors are listed first, then reserved names" (`src/cli/preset.ts`, `src/cli/main.ts` help). A document that is not a `mors.preset` at all stays schema-only. Fixture `gate-schema-09`. | R7-5 | `6914eed` |
| P6-36 | done, confirmed | **What rp-core does:** the first declaration's default is the one the snapshot uses (`load.ts`: the variable map is filled only by the first declaration, and every reader reads that map); the later is `duplicate_variable` at `/variables/<i>/name` with the variable's `name` as id, and is skipped before the type lint, so no `logic.type` on its default. This answers the brief's "say which default your snapshot uses today": the first, before and after this round. Test; fixture `hawser-variable-dup-01`. | — | `6914eed` (test) |
| P6-20 | done | **Before (R6-9, not adopted):** the partial was appended as stored, with no prompt transform and no name prefix, and cost that. **Now** (`assemble.ts`, `transforms.ts`): the partial is rendered as the history would render it: the prompt transforms with input by the target's role at distance 0 (Preset rev 8; the history keeps its own distances, so its newest message is at 0 too), then the `names` prefix of §6.2 with the message's own speaker, else the character (persona for a user message); it is counted at that cost, never removed, and appended after layout and budget. The transform hook got a target kind for the partial (`stateFor` is asked for it as for a history message). Tests: transforms then prefix, distance 0, input by role, speaker, cost. Fixture `hawser-budget-continue-01` (`names: "always"`: 8 tokens, not 6, so one more history message goes). | R7-6, R7-7 | `6914eed` |
| P6-9 | done, confirmed | Already so: the limit is the host's `limit_tokens` alone; the preset's `reply_tokens`/`context_tokens` and a case's `model.context` change nothing; without a limit (no case `budget`, or `limit_tokens: null`) nothing is removed. One change: without a limit rp-core used to leave `removed` out of its result; it is now `[]`, as FORMAT says. Test. | — | `6914eed` (test), `6ccf245` (`[]`) |

The brief's other parts:
- **§1 Vendor and re-read.** Done (`6ccf245`): spec, schemas and `tests/**` from `c7b9747` in one run of
  `tools/vendor-mors.ts`; the pins in `vendor.test.ts` (the four new hashes above), the schema hashes in
  `test/explain/schema.test.ts` (unchanged values, re-checked), the byte copy `src/mors/lore/schema-0.1.json` (its
  description changed; the Preset copy did not change). §8.3 was read whole by its own reader, sentence by sentence
  (C.2, D.4). Then the new fixtures from MORS `tests-rev7` with per-file `--at` (`ce543f4`).
- **§3 Fixtures.** Done on MORS `tests-rev7` (F): all eight budget bullets (11 cases) and all three bullets of "other
  cases" (5 cases).
- **§4 Feedback.** This file and the Lore notes.

What became of the revision 6 items (the CHANGELOG of revisions 7 and 8 and FORMAT at `c7b9747`, read against each):
answered in the text: P6-4, P6-5, P6-7, P6-8, P6-10, P6-11, P6-12, P6-15, P6-16, P6-17, P6-18, P6-19, P6-21, P6-22,
P6-23 (the rewritten §8.3), P6-13 (a new rule in place of the proposal), P6-20 (not as rp-core did, built), P6-24
(the range), P6-25, P6-26 (§10.2), P6-27, P6-28, P6-29, P6-37 (§14 paths and ids), P6-31 and P6-36 (§9.2), P6-32
(§7.8), P6-33 (§3 "later" across the arrays, and no toggle for a block skipped as a repeated id); in FORMAT: P6-6,
P6-9, P6-14 (`card.examples` never one text, R7-10), P6-30, P6-34, P6-35. P6-38 (Trace 0.3) was answered in the
Trace 0.3 review and its revision. P6-39 (the editors' checker): every point fixed (E). P6-1 … P6-3 asked nothing. No
revision 6 item is left open; the new questions are in D.

## B. Out-of-table sentences

**P7-1. The removed range (FORMAT `removed`, Preset §8.3).** *Built (announced in the brief's preamble, not in its
table).*
- *What.* FORMAT: "`removed`: the budget removals (Preset §8.3), in removal order: one item `{kind: "history", from,
  to, count}` for the history messages removed, which are always the oldest (their first and last `id` in the case,
  and how many), and one item `{kind: "examples", index}` per example dialogue". §8.3: "The trace lists the removals
  in removal order: the removed history messages, always the oldest, as one range, and each removed example
  dialogue."
- *rp-core now.* `assemble.ts` (`AssemblyRemoval`, `removalItems`): one `{kind: "history", from, to, count}` at the
  place of the first history removal (`from`/`to` the ids of the first and last removed message in chat order,
  absent for a host message without an id; `count` how many were removed), and `{kind: "examples", index}` without
  `block`; `removed: []` when nothing is removed or there is no limit. A hidden message between `from` and `to` makes
  `count` less than the id span (R7-11, unit test; D, P7-22). The CLI prints the range (`src/cli/preset.ts`); the
  experiment tools in `tools/trace03/` no longer fold the engine's list into a range themselves. The seven converted
  merged budget cases pass, with the same messages removed. Commit `6ccf245`.

**P7-2. The FORMAT runner rules at `c7b9747`.** *Built (FORMAT runner rules; the brief does not list them, they came
with `main`).*
- *What and rp-core now* (`case.ts` `validateCase`, `runCaseFile`, `compareCase`; tests in `format-rev7.test.ts`):
  1. "`state_level` (REQUIRED: the level to run at)": a case without `engine` or without `state_level` is a case error
     (every vendored case gives one; `runCase` on a document passed directly still defaults to S2).
  2. "A runner that cannot compare `turn` reports a case that lists it as skipped, and must not count it as passed":
     such a case is skipped (reason `turn`), `compareCase` returns a `/turn` difference so it can never pass, the CLI
     prints `SKIP … expect lists turn, which this runner does not compare`; "A member listed both flat and under
     `turn` is a case error" is built with Trace 0.3 Annex A's mapping (D, P7-25).
  3. Lore entries: every entry has an `id`, unique among the case's entries of one `binding` (among all, when none
     carries `binding`); `binding`, when given, is a non-empty string carried to the assembly (`"input"` when absent).
  4. Blocks sharing an id: the k-th expected item with an id is compared with the k-th block record with that id.
  5. The null rule: `null` compares by JSON equality where the spec defines it as a value (a block's `reason`,
     `lore.unbound_anchor`'s `data.fallback`, an operation's `value`, which was already strict inside `captures`);
     elsewhere a listed `null` means "absent". The comments that said "null always means absent" are fixed.
  6. `reply.id`, when given, is a string; nothing compares it.
  7. "`card.examples` is a list of dialogues …, never one text": a string is a case error (R7-10); the assembly API
     still accepts and splits a host's example string.
- No vendored case changed status; `lantern`'s new `reply.id` reached the `tools/trace03` observer tests. Commit
  `6ccf245`.

**P7-3. The other sentences of revisions 7 and 8.** *Matched, labels refreshed.* Checked one by one against the
code: §3 "later" in the order options, blocks, captures, transforms, and no toggle option for a block skipped as the
later of two sharing an id; §5.1 the reason order (`invalid`, `generation_type`, `toggle_off`, `when_false`) with the
later conditions not decided; §5.4 insertions at the top of the history (depth equal to the count included) deepest
first, then by order; §7.7 a held pick stages nothing; §7.8 undone writes and picks not listed, reads and draws kept;
§7.8 "writes to undeclared `chat` variables (in a template; a capture that writes one is `capture_var`, 9.4)"; §9.2 a
wrong-typed default is still the starting value; §9.4 a capture that did not run has `no_match: true`; §10.2 a
transform its `find` already skipped evaluates no `replace` tag (R6-1, now text); §14 the new ids and paths. §9.7 and
§15 (trace contents) are Trace 0.3 shapes, which rp-core does not produce. The comment and test labels name
revision 7 or 8 (`load.ts`, `budget.ts`, `assemble.ts`, `transforms.ts`, `case.ts`, `diagnostics.ts`). Commits
`6ccf245`, `6914eed`.

## C. The readings

### C.1 The readings rp-core takes (R7-n)

Each reading is labelled `R7-n` in the code and its tests. No new fixture rests on one except R7-8, which three budget
cases need: they explain it in their descriptions and, since `c96a626`, mark it with a `reading` on their
`budget.overflow` item (without the label); the rest are sidestepped by the inputs.

| Reading | What rp-core does | Code | Tests | Item |
|---|---|---|---|---|
| R7-1 | Lore: flags that repeat a letter and hold one outside `imsu` (`iiv`, also `gg`) fail both `schema` and `regex_pattern`, with the pattern in `regex_errors`. | `src/mors/lore/check.ts` | `test/mors-lore/check.test.ts`, `cases.test.ts` | Lore L5-3 |
| R7-2 | Lore: a disallowed pattern whose flags fail the schema still fails `regex_pattern` (`(` with flags `g`: `schema` and `regex_pattern`, `regex_errors ["("]`). | `src/mors/lore/check.ts` | same | Lore L5-4 |
| R7-3 | The earliest block with a source owns it even when that block is invalid for another reason (a repeated id, a template error); the later block is `duplicate_source` and no block places the source. | `load.ts` | `preset-rev7.test.ts` | P7-4 |
| R7-4 | A block skipped for a repeated source keeps its toggle option (§3 drops only the toggle of a block skipped as a repeated id). | `load.ts` (the comment points at `options.ts` `optionDecls`, unchanged: it drops only a repeated id's toggle) | same | P7-5 |
| R7-5 | A JSON document that is not a `mors.preset` (no object, or no `"format": "mors.preset"`) stays schema-only: no reserved names. | `load.ts` | same | P7-9 |
| R7-6 | The continue partial takes the valid history block's `names`, whether or not that block runs for this generation; with no valid history block, the default `"group"`. | `assemble.ts` | same | P7-12 |
| R7-7 | The partial's prompt transforms read the state a history message at its place reads: the state through the target, its whole commit (template and capture parts) and its manual commits included. | `assemble.ts`, `transforms.ts`, `case.ts` | same | P7-13 |
| R7-8 | `budget.overflow` when the list still exceeds the limit and no unit of a kind in `trim_order` is left; units of unlisted kinds and history messages `keep_min_messages` protects do not keep it away. | `budget.ts`, `assemble.ts` | `preset-rev7.test.ts`, `preset-rev6.test.ts` | P7-18 |
| R7-9 | Lore adapter limit: a portable group name ending in whitespace makes the case unsupported (the engine trims group names). | `src/mors/lore/case.ts` | `test/mors-lore/cases.test.ts` | Lore L5-2 |
| R7-10 | A case whose `card.examples` is one string is a case error. | `case.ts` | `format-rev7.test.ts` | P7-23 |
| R7-11 | `count` of the removed range counts the messages the history laid out, so with a hidden message between `from` and `to` it is less than the id span. | `assemble.ts` | `preset-rev6.test.ts` | P7-22 |
| R7-12 | A case whose continue has a target and whose `reply.id` is another id than the target's is a case error (the target's own id, or none, is fine). | `case.ts` | `format-rev7.test.ts` | P7-26 |

R7-6 differs from the default the lead first proposed (no prefix without a running history block): the step reading
§8.2 and §6 found that "would render" is a counterfactual (the target is never in the history), that `names` defaults
to `"group"` wherever no value is written, and that §6.2's speaker rule needs no block; nothing says that a missing or
idle history block means `"none"`. Outside a group chat both readings give no prefix.

### C.2 What became of the revision 6 readings in the Preset code

| Reading | Now | Where it is said |
|---|---|---|
| R6-1 (a transform its `find` skipped evaluates no `replace` tag) | text | §10.2 rev 7: "unless its `find` has already skipped it for that message" |
| R6-2 (counter) | text | §8.3 "Tokens are counted per message content … The list's size is the sum of its messages' counts; roles and framing count nothing"; FORMAT ⌈n ÷ 4⌉ |
| R6-3 (the limit) | text | §8.3 "the engine applies only the limit the host gives it, and without one it removes nothing" |
| R6-4 (stop as soon as it fits; "exceeds") | text | §8.3 "(a list exactly at the limit fits)", "removes units one at a time until it no longer does" |
| R6-5 (`trim_order` kind by kind) | text, but see R7-8 | §8.3 "A kind that `trim_order` does not list is never removed, so `[]` removes nothing" |
| R6-6 (`keep_min_messages`) | text | §8.3 "History messages are the chat messages the history block lays out (6.2) …" |
| R6-7 (units over several examples blocks) | **moot** | §5 one block per source; §8.3 "A unit is one dialogue of the examples block (a preset has at most one, 5)" |
| R6-8 (laid out again; ties at the top) | text | §8.3 "laid out again from the start (8.1 step 6) … nothing is evaluated again"; §5.4 "At the top of the history" |
| R6-9 (the partial as stored) | **superseded** | §8.2 "as the history would render it; that text is also what it costs" (P6-20) |
| R6-10 (`budget.overflow`) | text | §8.3 "emits the trimmed list and reports `budget.overflow`"; §14 no id and no path |

The comments and test titles say "R6-n, now text" (or "moot", "superseded"); the describes in `preset-rev6.test.ts`
stay as regression tests under the new labels. R6-11 … R6-13 are in the Lore notes.

## D. Problems in the revision 7/8 text and in FORMAT

Each problem names its kind: a **contradiction**, a **silence** or **editorial** (the text decides, but a reader can
trip). Each gives the sentence, the question, a proposed sentence and what rp-core does. They come from the readers,
the critic's list, the three fixture adjudications and the reconcile, merged; the bracketed ids say where.

### D.1 One block per source (§5)

**P7-4. An earlier block that is itself invalid still owns its source.** *Silence.* [critic §4.1, R7-3]
- *Sentence.* §5: "A block whose source is the same as an earlier block's is invalid and skipped (7.8), whether or not
  either of them runs". §6.3: "An anchor counts as **placed** when a valid block names it, whether or not that block
  runs."
- *Question.* Read literally (and as the editors' checker does), "an earlier block's" names no validity: when the
  earlier block is invalid for another reason (a repeated id, a template error), the later, valid block is still
  `duplicate_source`, and then no block places the source. For `lore` that changes placement: the anchor is not
  "placed" (§6.3), so ordinary-anchor entries fall back and a `named` outlet's entries are dropped with
  `lore.unbound_anchor`. Is that meant?
- *Proposed.* Either "… the same as an earlier block's, valid or not (so a source whose first block is invalid is not
  placed)", or "… the same as an earlier valid block's".
- *rp-core now.* The literal reading, as the checker (R7-3): tests for a card field and for a lore anchor (the load
  lint fires and the entries fall back). No fixture rests on it.

**P7-5. The toggle of a block skipped for a repeated source.** *Silence.* [u-checker 1.1, critic §2.1, R7-4]
- *Sentence.* §3: "a block skipped as the later of two sharing an id declares no toggle option (4.4)".
- *Question.* Does a block skipped as the later of two sharing a source (or an extra history block) still declare its
  §4.4 toggle option? The text drops the toggle only for a repeated id.
- *Proposed.* "A block skipped as the later of two sharing an id or a source declares no toggle option (4.4)", or say
  that it keeps it.
- *rp-core now.* Keeps it (R7-4), as the checker; the toggle shows in `options`. `gate-source-02` has no toggle, so
  the fixtures do not pin either way.

**P7-6. How channel names compare.** *Silence (minor).* [critic §4.3]
- *Sentence.* §5: "A block's source is its `source.from`, together with … `name` for `channel`".
- *Question.* Two channel blocks whose names are the same text in NFC and NFD: one source or two? Lore §6.6 compares
  group names after NFC; §5 says nothing.
- *Proposed.* "(names compare by code points as written)", or "after NFC".
- *rp-core now.* Code points as written: NFC and NFD are two sources (test).

**P7-7. "At most one examples block" reads as a fact about the file.** *Editorial.* [adjudicate-preset 4.3]
- *Sentence.* §5: "A preset has at most one block per source, so at most one history block and at most one examples
  block." §8.3: "A unit is one dialogue of the examples block (a preset has at most one, 5)".
- *Question.* A file can hold a second examples block (it is invalid). The intent is clear; the wording invites the
  question "which one" in §8.3.
- *Proposed.* §8.3: "A unit is one dialogue of the one valid examples block (5) …".
- *rp-core now.* The units are those of the first examples block; the second is invalid and lays out nothing
  (`hawser-source-01`).

**P7-8. "Skipped" means two outcomes.** *Editorial.* [adjudicate-preset 4.2]
- *Sentence.* §6.1: a block whose source is empty "is skipped (trace `source_empty`)"; §5 and §7.8: "invalid and
  skipped".
- *Question.* The first block ran (its reason is `source_empty`, `ran: true` in every merged case); the second did
  not. A deriver hesitated.
- *Proposed.* §6.1: "… contributes no message (trace `source_empty`; the block still runs, 5.1)".
- *rp-core now.* As the merged cases read it: `ran: true`, reason `source_empty`.

### D.2 Refused files and ids (§12, §14)

**P7-9. A JSON object that is not a `mors.preset`.** *Silence.* [u-checker 1.2, critic §2.4, R7-5]
- *Sentence.* §12: "A file that fails the schema is still checked for reserved names and for nothing else"; §14
  counts a file that "is not a MORS preset" under `schema`.
- *Question.* A JSON object without `"format": "mors.preset"` fails the schema. Is it checked for reserved names? A
  SillyTavern chat preset given to a validator carries `reverse_proxy` and `proxy_password`, which would then show as
  MORS findings on a file that is not a MORS preset at all.
- *Proposed.* "A document that is not a MORS preset (not JSON, or no `"format": "mors.preset"`) gets only that
  `schema` finding."
- *rp-core now.* Schema-only (R7-5); the editors' checker does not class such a file as a preset either.

**P7-10. The id of a finding outside any item.** *Silence (minor).* [adjudicate-preset 4.1]
- *Sentence.* §14: "Diagnostics carry the id of the block, option, capture or transform …".
- *Question.* A reserved name at the top level (`/api_key`) or under `extensions` belongs to no item. No id, or the
  preset's?
- *Proposed.* "A finding outside any item (a top-level member, `native`, `extensions`) carries no id."
- *rp-core now.* No id. `gate-schema-09` does not list `id` on those items.

**P7-11. A skipped duplicate variable and the reserved-name walk.** *Silence (moot today).* [adjudicate-preset 4.4]
- *Sentence.* §9.2: the later declaration "is skipped: its `default` is not used and it is not checked further".
- *Question.* Does "not checked further" also exempt it from §12's walk? Moot for `default` (exempt anyway), but not
  for other members a later version may add.
- *Proposed.* "… not checked further (reserved names excepted, 12)".
- *rp-core now.* The walk covers the whole file, the skipped declaration included.

### D.3 The continue partial (§8.2)

**P7-12. Which `names` when no valid history block runs.** *Silence.* [u-preset 4(b), u-budget A2, critic, R7-6]
- *Sentence.* §8.2: "the canonical list ends with the target's partial text (its stored text, as the history would
  render it; that text is also what it costs)".
- *Question.* "As the history would render it" has no referent when the history block is invalid, absent, or does not
  run on `continue` (`on`, toggle, `when`): the `names` of a block that exists but does not run, the default, or no
  prefix?
- *Proposed.* "… as the history would render it (with the valid history block's `names`, run or not, else the
  default)", or "with no prefix when no valid history block runs".
- *rp-core now.* The valid history block's `names` whether or not it runs, else `"group"` (R7-6).
  `hawser-budget-continue-01` sidesteps it (the history block is valid and runs).

**P7-13. Which state the partial's prompt transforms read.** *Silence.* [u-preset 4(c), R7-7]
- *Sentence.* §10.3: tags read "the state for the history that ends at the message …; that state includes the
  message's own commit and then its manual commits (9.6)"; §8.2: the continue's snapshot is the baseline, "the
  target's own template part and picks (9.5) and then the target's manual commits".
- *Question.* For the partial, the §10.3 state (its whole commit, the capture part included) or the assembly's
  snapshot (no capture part)?
- *Proposed.* "The partial's prompt transforms read the state a history message at its place would read (10.3)", or
  "the assembly's snapshot".
- *rp-core now.* The §10.3 state through the target (R7-7); a case at S2 shows the capture part read. No fixture.

**P7-14. Two messages at distance 0.** *Silence.* [u-preset 4(a)]
- *Sentence.* §8.2: "For prompt transforms the partial text has distance 0 (10.1); the history messages keep the
  distances they have in the history."
- *Question.* The history excludes the target, so its newest message also has distance 0, and a `depth: {max: 0}`
  transform hits both. Meant, or is the history shifted by one?
- *Proposed.* "… keep the distances they have in the history (its newest message has distance 0 too)".
- *rp-core now.* Both at 0 (test).

**P7-15. A partial that a transform empties.** *Silence (minor).* [u-preset 4(d)]
- *Sentence.* §8.2, and §8.3 for history ("a message that a prompt transform left empty count[s]").
- *Question.* Is an emptied partial still emitted, as `""` or as `"<name>: "` under a prefix?
- *Proposed.* "An emptied partial text is still emitted (with its prefix, if any)."
- *rp-core now.* Emitted: `""`, or `"<name>: "` under a prefix.

**P7-16. Q11 and `includes_prefill` on a continue.** *Silence (Q11 is open).* [u-preset 4(e)]
- *Sentence.* Open questions, Q11: "Which of them is 'the prefill' that `R` leaves out (9.4) and that a case's `includes_prefill`
  means?"
- *Question.* P6-20 makes it sharper: the list's trailing assistant message on a continue is now the rendered partial
  (prefix and transforms applied), which is not text a model would echo.
- *Proposed.* Answer Q11 with the rendered partial in mind; for example "on a continue the prefill `R` leaves out is
  the prefill block's text, never the partial".
- *rp-core now.* `includes_prefill` strips the list's trailing assistant message (the rendered partial on a
  continue). No fixture combines them.

**P7-17. §8.1 does not mention the partial.** *Editorial.* [adjudicate-budget 5.3, 5.6]
- *Sentence.* §8.1 step 7 "Budget (8.3)"; §8.1 "A trailing `assistant` message is a prefill".
- *Question.* (a) Step 7 says nothing of the partial, which §8.2 counts. (b) The partial is a trailing assistant
  message, so an adapter for a model without prefill support would report `assembly.prefill_unsupported` on every
  continue.
- *Proposed.* (a) "Budget (8.3), counting a continue's partial text (8.2)"; (b) "… is a prefill (a continue's partial
  text is not)", or say that it is.
- *rp-core now.* (a) Counted. (b) The case runner reports `assembly.prefill_unsupported` for a trailing assistant
  message when the case's model has no prefill, the partial included. Not exercised (every continue case allows
  prefill).

### D.4 The budget (§8.3)

**P7-18. "When no unit is left to remove".** *Contradiction (wording).* [u-budget A1, critic §3.1, adjudicate-budget
5.1, R7-8]
- *Sentence.* §8.3: "If the list still exceeds the limit when no unit is left to remove, the engine emits the trimmed
  list and reports `budget.overflow`".
- *Question.* Read literally, with `trim_order: ["history"]` the example dialogues are still left, with `[]`
  everything is, and with the history at `keep_min_messages` the protected messages are, so the condition never holds.
  The sentences before it settle the intent ("each until it has no unit left or the list fits", "A kind that
  `trim_order` does not list is never removed").
- *Proposed.* "… when no unit it may remove is left".
- *rp-core now.* As proposed (R7-8). `hawser-budget-order-02`, `-order-03` and `-override-01` rest on it and say so in
  their descriptions and in a `reading` on their `budget.overflow` item (`c96a626`). For `-override-01` the text comes
  close to deciding it ("each until it has no unit left" with "never below `keep_min_messages`"); it keeps the reading
  so that the three cases say the same.

**P7-19. An emptied history message under a name prefix.** *Editorial (determinate).* [u-budget A4]
- *Sentence.* §8.3 "a message that a prompt transform left empty count[s] and [is] removed like any other"; §6.2 the
  prefix "is added after prompt transforms".
- *Question.* Under `names` `group` or `always` such a message is `"<name>: "` and costs ⌈(len(name) + 2) ÷ 4⌉. Fine as
  text; meant?
- *Proposed.* One clause: "(under a name prefix, the prefix alone)".
- *rp-core now.* `"<name>: "`, at that cost. `hawser-budget-emptied-01` uses `names: "none"`.

**P7-20. An emptied history message stays in the list.** *Editorial.* [adjudicate-budget 5.2]
- *Sentence.* §8.3 as above; §8.1 step 6 "empty blocks dropped (5.2)" speaks of blocks.
- *Question.* That the emptied message is laid out as an empty message (and counts toward `keep_min_messages`) is
  implied, not stated.
- *Proposed.* "A history message that a prompt transform empties stays in the list with empty content."
- *rp-core now.* It stays (`hawser-budget-emptied-01`: `{user, ""}` kept, counts toward the minimum).

**P7-21. A greeting given substituted or raw.** *Silence (FORMAT).* [u-budget A3]
- *Sentence.* §6.4: a greeting "gets name substitution once, when it becomes a chat message"; FORMAT gives history
  messages as stored.
- *Question.* Is a case history message with `kind: "greeting"` given as stored (already substituted) or raw?
- *Proposed.* FORMAT: "History messages are given as stored, a greeting already substituted."
- *rp-core now.* Never substitutes history text. `hawser-budget-greeting-01`'s greeting has no name token.

**P7-22. The removed range over a hidden message.** *Editorial (determinate).* [critic §4.2, R7-11]
- *Sentence.* FORMAT: "one item `{kind: "history", from, to, count}` … (their first and last `id` in the case, and how
  many)"; §6.2 "A message the host excludes from the prompt (hidden) is not laid out".
- *Question.* With a hidden message between the first and last removed ones, `count` is less than the id span. Worth
  one sentence, since a reader may compute `count` from the ids.
- *Proposed.* "… (`count` counts the messages removed, not the ids between `from` and `to`)".
- *rp-core now.* As proposed (R7-11, unit test).

### D.5 FORMAT

**P7-23. `card.examples` given as one text.** *Silence (FORMAT).* [critic §4.4, R7-10]
- *Sentence.* FORMAT: "**`card.examples`** is a list of dialogues, each a list of `{role, content}` messages (Preset
  §6.2), never one text".
- *Question.* Is a case that gives one text a case error, or a text the runner splits (as P6-14 asked)?
- *Proposed.* "… never one text (a case that gives one is a case error)".
- *rp-core now.* A case error (R7-10), consistent with the required `state_level`; the library API keeps accepting a
  host's string.

**P7-24. The scope of "null as a value".** *Editorial.* [u-traceformat §1, §11]
- *Sentence.* FORMAT: "unless the specification defines `null` as a value of that field (MORS Trace 0.3 §6.5): then
  `null` is that value and compares by JSON equality (`lore.unbound_anchor`'s `data.fallback`, Preset §14; an
  operation's `value`; a block's `reason`)".
- *Question.* The parenthesis reads as the full list; Trace 0.3 §6.5 widens it to any member whose type allows null.
  No flat case member is affected today (other nullable members sit inside wholes compared by JSON equality).
- *Proposed.* "(for example …)", or say that the list is complete for `mors.preset.case`.
- *rp-core now.* The three members of the list compare by JSON equality (an operation's `value` both inside a
  capture's `ops` and as a listed `writes[].value`, since the review fixes); elsewhere a listed `null` means absent.

**P7-25. A member listed both flat and under `turn`.** *Silence (FORMAT).* [u-traceformat §11]
- *Sentence.* FORMAT: "A member listed both flat and under `turn` is a case error."
- *Question.* Deciding it needs Trace 0.3 Annex A's mapping (flat `messages` against `turn.assembly.messages`);
  FORMAT does not spell it.
- *Proposed.* "(a flat member and the member Trace 0.3 Annex A maps it to)".
- *rp-core now.* Built with Annex A's mapping (`turn.assembly.<m>`, `turn.commit.<m>`, `diagnostics` at any level).

**P7-26. `reply.id` on a continue with a target.** *Silence (minor).* [u-traceformat §11]
- *Sentence.* FORMAT: on a continue with a target, the reply is that message, and "such a case gives no other
  `reply.id`".
- *Question.* May such a case list the target's own id as `reply.id`, or must it leave the member out?
- *Proposed.* "… gives no `reply.id`".
- *rp-core now.* Since the review fixes, another id than the target's is a case error (R7-12); the target's own id,
  or none, is accepted, and nothing compares it. `hawser-budget-continue-01` lists none.

**P7-27. Two merged fixture texts behind §14 revision 7.** *Editorial (fixtures, not the spec).* [adjudicate-preset
4.5, reconcile §6]
- *What.* `hawser-default-type-01`'s description says no `id` is listed because a variable is not among the items
  whose id §14 names; §14 now gives "for a problem in a variable declaration, the variable's `name`".
  `gate-invalid-01` lists `duplicate_variable` without `id`. Neither is wrong as compared (an unlisted member is not
  compared); the first text is out of date.
- *Proposed.* Reword the description; optionally list `id`.
- *rp-core now.* Gives the variable's name as `id`; both cases pass. Not touched (no merged case was edited).

Read as clear and not listed: the position of the history range in `removed` (`trim_order` lists each kind once, and
each kind runs until it is exhausted, so history removals are contiguous) [u-budget A5]; a wrapper's or override's
one message has the block's role, default `system` [adjudicate-budget 5.7].

## E. The editors' checker

**P7-28. The editors' checker on the new presets.** *Reported (tooling, not the spec).* [reconcile §2, u-checker 1]
`node src/cli.js --json` over the 16 inline presets agrees with every case's load-time findings: `gate-schema-09`
(`schema` with path `""`, `reserved_name` at `/api_key` and `/extensions/example.host/endpoint`, nothing for the
`default` key or the repeated id), `gate-source-01` (`duplicate_source` at `/blocks/1/source`, `/blocks/3/source`,
`/blocks/6/source`), `gate-source-02` (`/blocks/1/source`), `hawser-source-01` (`/blocks/5/source`),
`hawser-variable-dup-01` (`duplicate_variable` at `/variables/1/name`, no type finding), and the 11 budget presets
with no finding. Its test suite passes (81 tests) before and after the MORS commits. **No disagreement was found at
reconcile.** By reading its code, it agrees with rp-core on every open point of D.1/D.2: an invalid earlier block
owns its source (R7-3), a duplicate-source block keeps its toggle (R7-4), a document without
`"format": "mors.preset"` is not treated as a preset (R7-5). The four points of P6-39 are fixed. Run-time
diagnostics are outside it.

## F. The fixtures

On MORS branch `tests-rev7` (rebased on `main` `82c9169`), commit `61d770d`: 16 new cases under `tests/preset/cases/`, all with
inline presets and `engine.state_level`, and the Preset part of `tests/README.md` (89 → 105 cases, a list "added for
the spec revision 7 and 8 text", the status sentence). No merged case and no Logic row was edited (646 rows); the
hashes in `tests/README.md` are unchanged (`c7b9747`'s). No FORMAT proposal. Pull request #11.
Commit `c96a626` (review fixes, H) adds a `reading` to the `budget.overflow` item of `hawser-budget-order-02`,
`-order-03` and `-override-01` and corrects the README; no expectation changed.

**How.** Budget: the eleven designs of the §8.3 reader, stripped of their expectations; two blind derivations from the
revision 8 text gave identical `expect` members in all eleven files (they differed only in annotations); the reader's
earlier derivation and the critic's independent §8.3 model agree on every message list, removal and overflow, so four
derivations agree. Other cases: the critic's five designs (no reader had designed the brief's "other cases"); the two
blind derivations agreed on every member of all five, and with the critic's design. Then rp-core ran the 16 cases in
place: all pass, no case error, nothing skipped; no fixture changed. `python3 -I tools/validate.py` passes; every inline
preset was also run through the editors' checker (E).

**The budget cases (11).** The hawser preset of the merged budget cases (`yard`, `lore_after` with no entries,
`samples` over three dialogues, `history`, `ask`), seven to nine chat messages; each case varies one thing.

| Case | `keep_min_messages`, `trim_order`, limit | `removed` | What it pins |
|---|---|---|---|
| `hawser-budget-exact-01` | 2, history then examples, 131 | `[]` | a list exactly at the limit fits |
| `hawser-budget-order-02` | 2, `["history"]`, 90 | history m1 … m5 (5) | dialogues are never removed; `budget.overflow` (R7-8, named in the description) |
| `hawser-budget-order-03` | 2, `[]`, 130 | `[]` | nothing is removed; `budget.overflow` (R7-8) |
| `hawser-budget-greeting-01` | 2, history then examples, 120 | history m0 … m2 (3) | the greeting is the oldest history message and goes first |
| `hawser-budget-depth-min-01` | 2, history then examples, 85 | history m1 … m5, examples 2 | an insertion standing in the history does not count toward the minimum |
| `hawser-budget-depth-top-01` | 2, history then examples, 120 | history m1 … m4 (4) | an insertion whose depth equals the count stands at the top, deepest first |
| `hawser-budget-wrapper-01` | 2, examples then history, 110 | history m1 … m4 (4) | a wrapper over examples is never trimmed |
| `hawser-budget-override-01` | 2, history then examples, 90 | history m1 … m5 (5) | an overridden examples block is never trimmed (`override_applied`); `budget.overflow` (R7-8) |
| `hawser-budget-emptied-01` | 3, history then examples, 80 | history m1 … m5, examples 2 | a transform-emptied message stays, counts, and is removed at cost 0 |
| `hawser-budget-rounding-01` | 2, history then examples, 111 | history m1 … m4 (4) | per-message ⌈n ÷ 4⌉ summed (113 summed against 110 as one total) |
| `hawser-budget-continue-01` | 2, history then examples, 123 | history m1 … m4 (4) | the partial rendered with `names: "always"` costs 8, not 6 |

**The other new cases (5).** P6-13: `gate-source-01` (the same card field through a wrapper, the same lore anchor, the
same named outlet, and a different outlet as a control: three `duplicate_source`, each source's text once),
`gate-source-02` (a later duplicate that would otherwise run: the first stops with `generation_type`, the second is
`invalid`; no toggles), `hawser-source-01` (two examples blocks whose `separator` and `names` differ, under a budget:
the second is invalid, and the budget removes dialogue 2 of the first: `{kind: "examples", index: 2}`). P6-25:
`gate-schema-09` (a top-level `api_key` and a reserved name under `extensions`: one `schema` and two `reserved_name`;
an exempt key in a variable's `default` and a repeated block id give nothing). P6-36: `hawser-variable-dup-01` (a
later declaration whose default has the wrong type: `duplicate_variable`, no `logic.type`, the first default in the
snapshot).

**In rp-core (`ce543f4`).** Re-vendored with per-file `--at` (the 16 cases and `tests/README.md` from `61d770d`;
the pins stay `c7b9747`'s). `conformance-cases.test.ts` runs all 105 cases (218 tests), `logic.test.ts` the 646 rows;
`KNOWN` and `KNOWN_STALE` stay empty. `rp-core preset test test/fixtures/mors/tests/preset/cases`: 105 passed, 0
failed, 0 skipped.

**Not covered by a fixture.** R7-3 … R7-7, R7-10, R7-11 (rp-core unit tests in `preset-rev7.test.ts`,
`preset-rev6.test.ts`, `format-rev7.test.ts`); A3, A4 and Q11 (P7-16, P7-19, P7-21).

## G. Notes on the brief

**P7-29. Two editorial points.** (1) The hash table is `d2088bd`'s while the brief asks for `main`; see the target
paragraph at the top. (2) "Six cases list more members": by our count of the editors' edits (`08b60d2` → `c7b9747`),
four cases list new expected members (`lore-filter-order-02`, `lore-group-weight-02`, `hawser-budget-overflow-01`,
`hawser-capture-idle-01`), and `lantern` gained an input member (`reply.id`); the other budget cases had `removed`
converted to the range (same outcomes, as the brief says), and `lore-outlet-03` and `lore-static-zero-weights-02`
changed descriptions only. No listed value of a merged case changed, as the brief says.

## H. Review fixes

Four reviews of both branches (code, fixtures, these notes, the rulings) found no high-severity defect. What changed:

- **rp-core code.** `runCaseFile` reports the errors of a case that could not run even when its `expect` lists `turn`
  (it used to report a skip with no error). A continue with a target and another `reply.id` is a case error (R7-12,
  P7-26). A listed `writes[].value` compares by JSON equality, so a listed `null` needs a write whose value is `null`
  (P7-24). Prompt-transform records name a lore entry of a binding other than `"input"` as `lore:<binding>:<id>`, since
  FORMAT lets one id stand in two bindings (an rp-core extension record, not compared by any case). In
  `tools/trace03`, the prompt-target order is antisymmetric (the partial sorts after the history whatever order the
  observations arrive in), and the suite checks a member listed both flat and under `turn` with the runner's own
  Annex A rule, reporting it as not run with a case error. Comments, the CLI help and the trace03 README were brought
  up to date. Tests in `format-rev7.test.ts`, `preset-rev4.test.ts`, `trace03-observers.test.ts`.
- **MORS fixtures (`c96a626`).** The three overflow cases mark their R7-8 reading with `reading`, as the README's
  convention asks; the README drops a stale example and is rewrapped; the Lore README's `budget_used` rule names
  revisions 5 and 6; `lore-static-regex-03` gives no compile reason for `v`. Re-vendored into rp-core.
- **These notes, the Lore notes, the decisions file and ARCHITECTURE.** Counts (12 new cases with a `budget`, three
  bullets of "other cases", nine Lore bullets, three Lore table rows), the dangling Trace 0.3 link of the Trace 0.2
  spec, the R7-4 code location, the §8.3 open-questions name, two trimmed quotes, and pointers from D-336 and D-342.
