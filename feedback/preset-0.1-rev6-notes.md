# MORS Preset 0.1, revision 6: notes from rp-core

> **Superseded in part:** revisions 7 and 8 of 2026-12-24 (MORS c7b9747) answered this report; what rp-core did about it, and what is still open in the revised text, is in [`preset-0.1-rev7-notes.md`](preset-0.1-rev7-notes.md). Since then rp-core's budget removals have FORMAT's range shape (`{kind: "history", from, to, count}`, and examples items without `block`), R6-7 is moot (one block per source), R6-9 is superseded (the continue partial is rendered and costs that), and R6-1 … R6-6, R6-8 and R6-10 are text now. This report is kept as it was written.

rp-core, 24.12.2026. These notes answer the editors' third brief of 2026-12-24 for revision 6 of MORS Preset 0.1,
which answers rp-core's notes on revision 5 (`feedback/preset-0.1-rev5-notes.md`, which stays as the editors triaged
it, apart from a pointer line to these notes). The Lore 0.1 revision 4 and Trace 0.2 revision 4 rows of the same
brief are in `feedback/lore-0.1-rev4-notes.md`. The target is MORS-RP/mors `main` at `08fc454` (spec commit
`5f52aa6`): spec `spec/preset/0.1/spec.md`, sha256 `f70a97af…`; schema `schemas/preset/0.1/schema.json`, sha256
`9ea1709c…` (the strict root); `tests/FORMAT.md` `92ff6553…`.

The work was done in this order: the whole spec, schema and FORMAT diff (from `c9710e5`) was read against rp-core, the
brief's table row by row and every other changed sentence; a separate reader went through §8.3 alone, sentence by
sentence, and designed the first budget cases' inputs; a critic checked all readings against the code, and its
corrections won. rp-core was changed for every table row and for the out-of-table sentences that answer one of
rp-core's own notes or show a plain rp-core defect (section B). The new fixtures' expectations were derived from the
text by hand, twice and independently, without running rp-core (the budget derivers did not see the reader's
expectations); the derivations were adjudicated and then compared with rp-core: all 88 cases passed, the eight budget
cases at the first run; one rp-core runner defect was found and fixed, and no fixture was changed. The rule was the
same as before: **explicit text wins**; where the text is silent or contradicts itself, rp-core takes a labelled
reading (a code comment, a test and an item here), and the fixtures sidestep the point (no new Preset case carries a
`reading`).

The module is `src/mors/preset/`; the CLI is `rp-core preset check | run | test` (`docs/USER-GUIDE.md`, "MORS
presets (draft standard)"). Every "rp-core now" below was checked against rp-core on 24.12.2026.

**Ids.** `P5-n` and `R5-n` are the ids of the revision 5 notes, which the brief's table uses. `P6-n` is an item of
these notes: an out-of-table sentence rp-core built (section B), a point of §8.3 (section D), another problem in the
revision 6 text or in FORMAT (section E), the Trace 0.3 list (section F) or the editors' checker (section G). `R6-n`
is a reading rp-core takes for these revisions (labelled `R6-n` in code and tests; the list is shared with the Lore
notes, and section C lists all thirteen). Bracketed ids (`B-n`, `M-n`, `U-n`, `C-n`, adjudication numbers) are the
working ids of the reader maps, the critic and the adjudications.

**Sections.** A. The brief's table, row by row, and the rows it listed as "what you already do". B. Out-of-table
sentences: built. C. The readings. D. How §8.3 read when writing the budget cases. E. Other problems in the revision 6
text and in FORMAT. F. For Trace 0.3: FORMAT members awkward to produce. G. The editors' checker. H. The fixtures.
I. Corrections of the record.

**Counts.** A: 3 table rows, all done (2 with a code change, 1 confirmed with tests); of the 6 "already do" rows, 4
held (P5-5, P5-6, P5-10, P5-11), P5-8 held only in part (built), and P5-7 held for its own sentence while the
sentence added under it does not match rp-core (reported, R6-1). B: 3 items, all built. C: 13 readings (10 in the Preset
code), and the two revision 5 readings of the Preset code are text now. D: 21 points of §8.3, plus 3 the readers found
clear. E: 13 problems. F: 1 list of 10 members. G: 1 item. H: 20 new cases (8 with `budget`), no existing case edited,
no FORMAT proposal. I: 3 corrections.

**Commits.** rp-core branch `mors-rev6` (from `main` `e1fa9e5`): `1ca321a` (vendor `08fc454`; the strict root and
`$schema`), `ee2b263` (the Preset rows and the §8.3 readings), `1c5ab26` (the Lore rows, with one label in
`assemble.ts`), `5dd02e6` (re-vendor the new fixtures; the capture `no_match` fix), `d19e946` (these notes and the docs),
`10a0ddf` (review fixes; re-vendor `08b60d2`) and `2e02695` (notes and docs for the review fixes). MORS branch
`tests-rev6` (from `08fc454`): `51dc54e` (Lore fixtures), `8755bc3` (Preset fixtures, the first budget cases among
them), `08b60d2` (review fixes, `jetty-anchor-03`). `tests-rev6` is pushed as MORS-RP/mors#9; rp-core `mors-rev6` is
not merged or pushed yet.

## A. The brief's table

Files are under `src/mors/preset/` unless they say otherwise; tests are in `test/mors-preset/` (the new ones in
`preset-rev6.test.ts`, one describe per row or reading).

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| P5-4 | done | **What rp-core did before:** the report and the layout both tested the card depth prompt as written (`prompt !== ''`), so `""` already gave no message, but `"{{char}}"` with an empty card name laid out an empty system message and counted as a depth insertion. **Now** (`assemble.ts`): the prompt is judged after name substitution, for the layout and for the run form of `block.depth_without_history`: `""` after substitution gives no message and places nothing; whitespace is text. "Places a depth insertion" was already judged on the layout before the budget (R5-11, now text): a depth examples block the budget then empties still counts. Tests for `prompt: ""`, `{{char}}` with an empty name, and whitespace. Fixtures `hawser-depth-empty-01` (lore `at_depth` entries, one `""`, one emptied by a transform), `-02` (an empty card depth prompt), `-03` (depth blocks that give no message), `hawser-depth-space-01` (a one-space prompt: placed and reported). | — | `ee2b263` |
| P5-9 | done, confirmed | Already so: a variable `default` of the wrong type is a `logic.type` warning at load at `/variables/<i>/default` (with the variable's name as `id`, `data.check: "variable_default"`, both informative); a capture write of the wrong type is stored and reported at commit at `/captures/<i>/ops/<j>`. Tests for both paths; fixture `hawser-default-type-01`. | — | `ee2b263` |
| P5-12 | done | **The brief's row is not accurate about rp-core** ("rename `index` → `id` for history removals"): rp-core's history record was `{kind: "history", index, message}`, where `index` was a position in the generation history and the id was in `message`; and the examples record was `{kind: "examples", block, dialogue}`, which changed too. **Now** (`assemble.ts`, `AssemblyRemoval`): `{kind: "history", id}` (the case's message id; absent when a host message has none, F) and `{kind: "examples", index, block}`, where `index` is the dialogue's 0-based index in `card.examples` and `block`, the examples block's id, is an informative extra (two examples blocks can remove the same `index`, P6-13). The positional `index` and `message` are gone. Removal order was already right. The CLI text view (`src/cli/preset.ts`) and the tests follow. All eight budget cases list `removed` and pass. | R6-7 | `ee2b263` |

The rows the brief listed as describing what rp-core already does (P5-5, -6, -7, -8, -10, -11):

| Row | Held? | Evidence | Commit |
|---|---|---|---|
| P5-5 | yes | `lore.unbound_anchor` counts the admitted entries of an unplaced anchor or outlet, empty ones and ones the prompt transforms empty included (R5-8 is now text, labels changed). Fixture `hawser-unbound-empty-01`. | `1c5ab26` (label) |
| P5-6 | yes | A switch key that is not a value of a single-choice `by` gives one `placement_switch` at `/blocks/<i>/placement/cases/<value>` and never matches; a `by` that is not a single choice gives one at `/blocks/<i>/placement/by` and keys are not checked. Tests; fixture `hawser-switch-key-01`. | `ee2b263` (tests) |
| P5-7 | yes, but | P5-7 itself (a `find` that "does nothing" evaluates no `replace` tag) matched. The sentence added under it, "Every other transform evaluates its `replace` tags before the pipeline runs, whether or not its pattern then matches", does **not** match two paths where rp-core skips the transform for the message before the `replace` tags (a find tag over a limit; a find that does not compile after interpolation). rp-core keeps them, labels them R6-1 and reports the tension (P6-26). | `ee2b263` (label, test) |
| P5-8 | **in part** | rp-core produced the effective value of every option, toggles included, but compared `expect.options` only on the keys a case listed, so a missing or extra option passed. Our revision 5 note P5-8 said "rp-core now: as proposed", which over-claimed. Built (P6-2). | `ee2b263` |
| P5-10 | yes | A toggled block and its implicit toggle option share the id; an option declared with the same id is a `duplicate_id` on the later item (the block, since options come first). Test; fixture `hawser-toggle-dup-01`. | `ee2b263` (test) |
| P5-11 | yes | `pos` members compare only when listed, in the case runner and the Logic-row runner. No change. | — |

The brief's other parts:
- **§1 Vendor and re-read.** Done (`1ca321a`): the spec, the schema (strict root, `$schema`, the `extensions` key
  pattern) and `tests/**` from `08fc454` in one run of `tools/vendor-mors.ts`; the seven pins in `vendor.test.ts`, the
  schema hash in `schema.test.ts` and the byte copy `src/mors/preset/schema-0.1.json`. The strict root needed no code
  (P6-1). Then the new fixture files from MORS `tests-rev6` with per-file `--at` (`5dd02e6`).
- **§3 Fixtures.** Done on MORS `tests-rev6` (section H), the budget cases first.
- **§4 Feedback.** This file and the Lore notes; §8.3 has its own section (D).
- **§5 Trace 0.3.** Section F.

## B. Out-of-table sentences: built

**P6-1. The strict root and `$schema`.** *Built (tests and types; the behaviour came with the schema).* [u-preset,
u-fixtures B, critic U3]
- *What.* §3: "The schema allows no members it does not define, at the top level as everywhere else: an app's own
  data goes in `native` or `extensions` (§12), so a misspelt member is a schema violation instead of being ignored."
  §3 also gains `$schema?: string; // … engines ignore it`.
- *Where.* §3, §12; the schema's root, `$schema` and `extensions`.
- *Why it matters.* A preset with a misspelt member used to load.
- *Proposed.* No text change; the open point is P6-25.
- *rp-core now.* Any schema error already refused the file (`load.ts`: status `invalid_shape`, only `schema`
  diagnostics, nothing runs), so re-vendoring the schema was enough. New tests in `load.test.ts`: a misspelt top-level
  member is exactly one `preset.invalid` `schema` at its pointer and nothing runs; a top-level reserved name likewise
  (P6-25); a preset with `$schema` loads and runs, and its value is not scanned as template text (`$schema` joins
  `NOT_TEXT`); an `extensions` key outside `<vendor>.<name>` is a schema violation. The old test that put `api_key` at
  the top level now probes reserved names inside `native`. The `Preset` type has `$schema?: string`, and its stale
  "unknown top-level members are preserved" index signature is gone. Fixtures `gate-schema-07`, `gate-schema-08`,
  `hawser-schema-01`.

**P6-2. FORMAT `options` compared as a whole.** *Built (rp-core runner gap; the P5-8 row).*
- *What.* FORMAT: "`options`: the effective value of every option (Preset §4.1, §4.3), block toggles (Preset §4.4)
  included, compared by JSON equality."
- *Where.* FORMAT, `mors.preset.case`.
- *Why it matters.* A case that leaves an option out, or an engine that reports an extra one, passed.
- *Proposed.* No text change.
- *rp-core now.* `case.ts` compares `expect.options` with the effective options by JSON equality, whole. All eight
  older cases that list `options` already matched as a whole; test in `preset-rev6.test.ts`.

**P6-3. FORMAT `captures`: `no_match: false` on a capture that matched.** *Built (rp-core runner defect, found at
reconcile).*
- *What.* FORMAT: "`captures`: `{id, ran, no_match, matches, ranges, ops}` … one with no match, whether it ran or
  not, has `no_match: true`." The record has the member, so a capture that matched has `no_match: false`.
- *Where.* FORMAT, `captures`.
- *Why it matters.* `hawser-capture-idle-01` lists `no_match: false` on its capture that ran and matched; rp-core's
  record left the member out (the commit trace keeps it only when true), so the case failed.
- *Proposed.* One clause in FORMAT (P6-35).
- *rp-core now.* The case adapter writes `no_match: c.no_match === true` into every capture record; a test in
  `integration.test.ts` shows `false` passes and `true` or "absent" on a matched capture is a difference.

## C. The readings

### C.1 The readings rp-core takes (R6-n)

Each reading is labelled `R6-n` in the code and its tests, with one describe each in `preset-rev6.test.ts`. No new
fixture rests on one: the budget cases were designed so that every reading is sidestepped (section D says how), and
no other case needs one. The Lore readings and the adapter limit (R6-11 … R6-13) are explained in the Lore notes.

| Reading | What rp-core does | Code | Item |
|---|---|---|---|
| R6-1 | A transform skipped for a message by a find tag over a limit, or by a find that does not compile after interpolation, evaluates none of its `replace` tags (§7.8 "skipped for that message" read over §10.2 "every other transform"). | `transforms.ts` | P6-26 |
| R6-2 | Counter: a message costs ⌈n ÷ 4⌉, n its content's Unicode code points as written (not normalised); the list costs the sum; roles and framing cost nothing. | `budget.ts` | P6-6, P6-7 |
| R6-3 | The limit is the host's only, in a case `budget.limit_tokens`; `reply_tokens`, `context_tokens` and `model.context` are neither applied nor subtracted; without a limit (no case `budget`, or `limit_tokens: null`) nothing is trimmed. | `budget.ts`, `assemble.ts` | P6-9 |
| R6-4 | "Exceeds" is strictly greater; trimming stops as soon as the list fits (checked after every removal of either kind). | `budget.ts` | P6-4, P6-10 |
| R6-5 | Only the kinds `trim_order` lists, in its order, each exhausted before the next; a kind left out is never trimmed; `[]` trims nothing (then `budget.overflow`). | `budget.ts` | P6-5 |
| R6-6 | `keep_min_messages` counts the running history block's chat messages only: the generation target is excluded (§8.2), depth insertions never count, a greeting or a system message is an ordinary history message (counted, and removable when oldest). | `budget.ts`, `assemble.ts` | P6-11, P6-12 |
| R6-7 | Example units: one per dialogue per examples block that has no `content` and no applied override, numbered over all such blocks in document order; "last first" is the highest unit still in the list; a wrapper, an overridden examples block and a `keep_empty` empty message are never trimmed. | `budget.ts`, `assemble.ts` | P6-13, P6-15 |
| R6-8 | The list is laid out again from scratch for each trim state; insertions are never removed; insertions that meet at the top of a shortened history sort by depth descending, then `order`, kind and sequence. | `budget.ts`, `assemble.ts` | P6-17, P6-18 |
| R6-9 | The continue partial is appended to every layout, counted, never removed, and costs its stored text as is (no prompt transform, no name prefix). | `budget.ts`, `assemble.ts` | P6-19, P6-20 |
| R6-10 | `budget.overflow` is a warning with no id and no path; `data {tokens, limit}` is informative; the list emitted is the trimmed one. | `budget.ts`, `assemble.ts` | P6-22 |
| R6-11 | Lore: a non-number `weight` is not 0. | `src/mors/lore/check.ts` | Lore L4-9 |
| R6-12 | Lore adapter limit: an anchored regex over a multi-message chat is unsupported. | `src/mors/lore/case.ts` | Lore L4-4 |
| R6-13 | Lore: `empty_match` only for flags that are allowed letters. | `src/mors/lore/check.ts` | Lore L4-8 |

None of R6-2 … R6-10 changed rp-core's behaviour: they label what `budget.ts` and `assemble.ts` already did, so the
editors can see each choice.

### C.2 What became of the revision 5 readings in the Preset code

Both are text now: R5-8 (§6.3: "that has admitted entries (an entry with empty content counts, MORS Lore §5; so does
one the prompt transforms empty)") and R5-11 (§5.4 and §6.2 revision 6: "A block that contributes no message …, and a
depth prompt or entry that gives none …, places nothing; what the budget then removes (8.3) does not change the
report"). The comments and test titles say "was R5-n". The other eleven are in the Lore notes, C.2.

## D. How §8.3 read when writing the budget cases

No Preset case set `budget` before this round, so this is the first time §8.3 was read to write expectations. The
section was read alone, sentence by sentence, with every sentence elsewhere that bears on it (§5.2, §5.3, §5.4, §6.1,
§6.2, §7.3, §8.1, §8.2, §10.1, §14, §15, FORMAT); then a critic looked for what that reading missed, and the two
budget derivations and their adjudication added what writing the expectations showed. The points below are those
findings, deduplicated. Each gives the sentence, the question, what the eight budget cases assume, a proposed
sentence, and what rp-core does.

How the cases avoid the open points: one inline preset (`hawser`) with a sequence block, an empty lore block, one
examples block of three dialogues each after a `[Sample]`-style separator, the history block (`names: "none"`) and a
closing block; seven chat messages (nine in the re-layout case), ids `m1` …; no transforms, no greeting, no system
history messages, no continue, one examples block, no wrapper, no override, no `keep_empty`. Every text's code-point
count is divisible by 4 and holds no name token, so ⌈n/4⌉ = ⌊n/4⌋ = rounded, and per-message and whole-list counting
agree. The case gives `budget.limit_tokens` and `tokenizer: "codepoints/4"` explicitly; the preset carries neither
`reply_tokens` nor `context_tokens`. Every limit sits at least 2 tokens away from every reachable total.

The quoted paragraph is §8.3 at `08fc454`: "The limit is the host's; the preset's numbers are hints. Tokens are
counted per message content with the host's counter (conformance cases fix one, so results don't depend on a
provider's tokenizer). If the assembled list exceeds the limit, the engine removes, in `trim_order`: the **oldest**
history messages one by one (never below `keep_min_messages` history messages), then example dialogues whole (a unit
is one dialogue with its separator), last first. After each removal the list is laid out again, so depth insertions
are placed against the history that is left. A wrapper over examples is one message and is not trimmed. Lore budgets
are the lore engine's (MORS Lore). If the list is still too long, the engine reports `budget.overflow` and the host
decides. A block that lost all its messages gets the trace reason `trimmed` (the history block included, when it had
messages and the budget removed all of them); the trace lists everything removed."

### D.1 When to stop, and in which order

**P6-4. When removal stops.** *Silence.* [B-6, adjudicate-budget 1, R6-4]
- *Sentence.* "If the assembled list exceeds the limit, the engine removes, in `trim_order`: … one by one …, then
  example dialogues whole …" and "If the list is still too long, the engine reports `budget.overflow`".
- *Question.* Does the engine stop as soon as the list fits, checking after every removal (also between example
  dialogues), or remove everything the policy allows? "One by one" is said of history only; "until it fits" is said
  nowhere.
- *What the fixtures assume.* Stop as soon as the list fits: `history-01`, `relayout-01`, `examples-01`, `order-01`
  and `keep0-01` all end with units still removable (`examples-02` ends with nothing removable left, and the list
  then fits). This is the plain sense of "if … exceeds" with "still
  too long", but it is the one budget reading the cases do not sidestep.
- *Proposed.* "… the engine removes units, one at a time and in `trim_order`, until the list no longer exceeds the
  limit: …"
- *rp-core now.* As proposed (R6-4).

**P6-5. `trim_order` as a sequence of kinds.** *Silence.* [B-7, B-8, adjudicate-budget 2, R6-5]
- *Sentence.* "removes, in `trim_order`: the oldest history messages … then example dialogues …"
- *Question.* The sentence reads as a fixed history-then-examples sequence. With `["examples", "history"]` the reader
  must reinterpret it per kind. Is one kind exhausted before the next starts? Does a kind left out (the schema allows
  `["history"]` and `[]`) mean it is never removed?
- *What the fixtures assume.* Per kind, each exhausted before the next: `order-01` removes all three dialogues, then
  history. Leaving a kind out is not tested.
- *Proposed.* "For each kind in `trim_order` in turn, until the list fits: `history` removes the oldest history
  messages one by one, never below `keep_min_messages`; `examples` removes example dialogues whole, last first. A kind
  not listed is never removed."
- *rp-core now.* As proposed (R6-5); `[]` removes nothing and gives `budget.overflow`.

### D.2 Counting

**P6-6. The `codepoints/4` counter is defined for Lore cases only.** *Silence (FORMAT).* [B-1, adjudicate-budget 4,
R6-2]
- *Sentence.* FORMAT: "`"budget": { "limit_tokens": 2000, "tokenizer": "codepoints/4" }`" and "**Budget**: the
  host's limit and a fixed counter". The definition (⌈n ÷ 4⌉ over code points, as written) exists only for
  `mors.lore.case` `cost`.
- *Question.* Rounded up, down or to nearest? Per message or over the joined list? Is `tokenizer` required, and what
  does an absent one mean?
- *What the fixtures assume.* Nothing: every count is divisible by 4.
- *Proposed.* In FORMAT's Budget bullet: "`codepoints/4`: each message costs ⌈n ÷ 4⌉, where n is the number of
  Unicode code points of its content as written (not normalised); the list costs the sum. An absent `tokenizer`
  means `codepoints/4`."
- *rp-core now.* As proposed (R6-2); the runner accepts only `codepoints/4`.

**P6-7. "Per message content": roles and framing.** *Silence.* [B-2, R6-2]
- *Sentence.* "Tokens are counted per message content with the host's counter".
- *Question.* Do roles or per-message framing cost anything? Is the list's size the sum of its messages?
- *What the fixtures assume.* Contents only, summed (an engine adding a per-message overhead would trim more).
- *Proposed.* "The list's size is the sum of its messages' counts; roles and framing count nothing."
- *rp-core now.* As proposed (R6-2).

**P6-8. An empty message costs 0.** *Silence (harmless).* [B-3]
- *Sentence.* As P6-7, with "the oldest history messages one by one".
- *Question.* A history message with empty content costs ⌈0/4⌉ = 0; is removing it still one removal, listed in
  `removed`?
- *What the fixtures assume.* Nothing (no empty message).
- *Proposed.* "A message that costs nothing is still removed and listed like any other."
- *rp-core now.* Removed and listed (unit test in `preset-rev6.test.ts`, added after review).

### D.3 The limit

**P6-9. Which number is the limit.** *Silence.* [B-4, adjudicate-budget 5, critic M4, R6-3]
- *Sentence.* "The limit is the host's; the preset's numbers are hints." `context_tokens`: "hint; the host's real
  limit wins"; `reply_tokens`: "hint for max reply length"; §7.3 `model.context` "(tokens)".
- *Question.* With a host limit, is `context_tokens` ignored or is the limit `min(host, context_tokens)`? Is
  `reply_tokens` reserved out of the limit, as many engines do? Without a host limit (a case with no `budget`, or no
  `limit_tokens`), does the engine trim to `context_tokens`, to `model.context`, or not at all? FORMAT says only that
  the case gives "the host's limit".
- *What the fixtures assume.* The case's `limit_tokens` is the limit for the whole list; the presets carry neither
  hint, and `none-01` gives an explicit limit above the list (an absent budget is not tested here; the older
  `lantern-normal-01`, with `reply_tokens: 900` in the preset and no case `budget`, expects no trimming).
- *Proposed.* "In a case, `budget.limit_tokens` is the limit for the whole list; the preset's `reply_tokens` and
  `context_tokens` are not applied. Without a case `budget`, nothing is trimmed, and `removed` is `[]`." (critic M4:
  FORMAT's "one item per budget removal" gives `[]` when nothing is removed, but does not say whether a case without a
  limit lists `removed` at all.)
- *rp-core now.* As proposed (R6-3); `limit_tokens: null` also means no limit, which FORMAT does not mention. Without
  a limit rp-core leaves `removed` out of its result, and the case runner compares a missing `removed` as `[]`.

**P6-10. "Exceeds".** *Editorial (clear).* [B-5, R6-4]
- *Sentence.* "If the assembled list exceeds the limit".
- *Question.* None, strictly: a list exactly at the limit is kept. Listed because a reader of "fits" might use `<`.
- *What the fixtures assume.* Nothing: no limit equals a reachable total.
- *Proposed.* No change, or "(a list exactly at the limit fits)".
- *rp-core now.* `tokens > limit` (R6-4).

### D.4 What counts as a history message

**P6-11. `keep_min_messages` "history messages".** *Silence.* [B-9, B-10, critic M2, adjudicate-budget 6, R6-6]
- *Sentence.* "never trim below this many history messages, default 2" and "(never below `keep_min_messages` history
  messages)".
- *Question.* Do depth insertions laid into the history (§5.4) count? The generation target of a regenerate, swipe or
  continue (§8.2 already leaves it out of the history)? A `kind: "greeting"` message, or a history message with role
  `system` (narrator), which §10.1 treats specially ("System and narrator messages match no input")? Is the greeting
  protected from removal?
- *What the fixtures assume.* Only user and assistant chat messages with no `kind`; the minimum is reached only where
  no insertion stands in the history.
- *Proposed.* "History messages are the messages the history block lays out from the chat (not insertions, not the
  generation target); a greeting or system message counts and is removed like any other."
- *rp-core now.* As proposed (R6-6; unit tests for depth insertions, the regenerate target, a greeting and, added
  after review, a system message).

**P6-12. A history message that a prompt transform empties.** *Silence.* [critic M1]
- *Sentence.* §10.1: prompt transforms run on "a copy of the message's text while it is laid out as history"; §8.1
  step 6 drops empty *blocks* only.
- *Question.* Is a history message left `""` still laid out? Does it count toward `keep_min_messages`? Is it removed,
  and listed, at cost 0?
- *What the fixtures assume.* Nothing: no transforms.
- *Proposed.* "A history message a transform empties is still a history message: it is laid out empty, counts toward
  `keep_min_messages`, and is removed like any other."
- *rp-core now.* As proposed: an empty laid-out message that counts and is removable (R6-6; unit test in
  `preset-rev6.test.ts`, added after review).

### D.5 Example dialogues

**P6-13. "Last first" with more than one examples block.** *Silence, and a FORMAT gap.* [B-13, adjudicate-budget 8,
critic C4, u-preset P5-12, R6-7]
- *Sentence.* "then example dialogues whole (a unit is one dialogue with its separator), last first"; FORMAT:
  "`{kind: "examples", index}` for an example dialogue (its 0-based index in `card.examples`)".
- *Question.* A preset may have several `examples` blocks (only the history block is limited to one), each emitting
  every dialogue. Is "last" the last dialogue of the last block in document order, in layout order, or by index? Is a
  dialogue removed from every block at once? FORMAT's item cannot say which block lost a dialogue: two removals print
  the same.
- *What the fixtures assume.* Nothing: one examples block.
- *Proposed.* "With several examples blocks, units are taken last first in layout order", and in FORMAT
  `{kind: "examples", index, block}` (the block id).
- *rp-core now.* Units numbered over the blocks in document order, highest first; the record carries `block` as an
  informative extra (R6-7).

**P6-14. `card.examples` given as one text.** *Silence (FORMAT).* [B-14]
- *Sentence.* FORMAT: "its 0-based index in `card.examples`".
- *Question.* If a host gives the examples as one string (Annex B), is `index` an index into the split list?
- *What the fixtures assume.* Nothing: lists.
- *Proposed.* "(after the host splits a text into dialogues)".
- *rp-core now.* A string is split; `index` is into the split list.

**P6-15. A wrapper over examples, an overridden examples block, an empty `keep_empty` message.** *Silence.* [B-15,
critic M5, adjudicate-budget 10, R6-7]
- *Sentence.* "A wrapper over examples is one message and is not trimmed." §5.3: an override "replaces its whole list
  with one message"; §6.1: `keep_empty` "emits one empty message".
- *Question.* (a) Does "not trimmed" mean its dialogues are never removed (so `examples` in `trim_order` has nothing
  there), or that the wrapper's `source` is recomputed without removed dialogues? (b) Is an overridden examples block
  "one message" in the same sense? (c) Is a `keep_empty` examples block's empty message a unit? (d) Does a separator
  count among the block's "messages" for "lost all its messages" (moot while separators leave with their dialogue)?
- *What the fixtures assume.* Nothing: no wrapper, no override, no `keep_empty`.
- *Proposed.* "A wrapper over examples, an examples block replaced by an override, and the empty message of a
  `keep_empty` examples block are one message each: the budget never removes them or their dialogues."
- *rp-core now.* As proposed (R6-7); `source` is never recomputed (step 7 lays out again, it does not evaluate
  again).

**P6-16. An examples block placed at depth.** *Silence.* [critic M3]
- *Sentence.* §8.3 never trims depth insertions; an examples block with a depth placement is one; §5.4: "what the
  budget then removes (8.3) does not change the report".
- *Question.* Can "example dialogues whole, last first" remove units from such an insertion?
- *What the fixtures assume.* Nothing: the examples block is in the sequence.
- *Proposed.* "Example dialogues are removed wherever their block is placed, at depth included."
- *rp-core now.* Its units are trimmed like any others (unit test in `preset-rev6.test.ts`, added after review); the
  P5-4 report is not re-checked (decided before the budget, as §5.4 says).

### D.6 Laying out again

**P6-17. "Laid out again": from scratch, or deleting from the first layout.** *Editorial.* [B-16, adjudicate-budget
7, R6-8]
- *Sentence.* "After each removal the list is laid out again, so depth insertions are placed against the history that
  is left."
- *Question.* Insertions are not in `trim_order`, so their cost is constant and re-layout never changes whether the
  list fits; it changes where they stand. Under §5.4 laying out from scratch gives the same order as deleting the
  removed messages, except for insertions that meet at the top (P6-18). Is that all that is meant, or is more (for
  example a depth re-checked against `history.count`, which §7.3 fixes before the budget)?
- *What the fixtures assume.* `relayout-01` (three insertions of the three kinds §5.4 names, at depths 7, 6 and 2,
  nine messages, four removed) is built so that both readings give one list: the two deep insertions move to the top,
  deepest first; the depth prompt stays two messages from the end.
- *Proposed.* "… the list is laid out again from the start (5.4) with the history that is left; templates are not
  evaluated again."
- *rp-core now.* From scratch for each trim state; templates are not re-evaluated (R6-8).

**P6-18. Insertions that meet at the top of a shortened history.** *Silence.* [B-17, R6-8]
- *Sentence.* §5.4: "Deeper than the history: insertions whose depth exceeds the number of history messages go to
  the top of the history, deepest first, then by the order above."
- *Question.* After trimming, an insertion whose depth equals the count stands before the first message, at the same
  place as the clamped ones. Clamped first and then the others, or all by depth descending, or all by the general
  order (`order`, kind, document order)? The budget makes this common.
- *What the fixtures assume.* Nothing: `relayout-01` has no insertion whose depth equals a reachable count.
- *Proposed.* "Insertions at the top of the history, clamped or not, sort by depth descending, then by the order
  above."
- *rp-core now.* As proposed (R6-8).

### D.7 Protected messages and continue

**P6-19. "Protected" is not defined.** *Silence.* [B-18, R6-9]
- *Sentence.* §8.2: the continue partial is "counted toward the budget like a protected message"; §8.3 never uses
  the word.
- *Question.* Which messages are protected?
- *What the fixtures assume.* Nothing: no continue.
- *Proposed.* In §8.3: "Every message that is not a history message or an example unit is protected: counted, never
  removed."
- *rp-core now.* As proposed (R6-9).

**P6-20. The text the continue partial costs.** *Silence.* [B-19, R6-9]
- *Sentence.* §8.2: "its stored text, as the history would render it".
- *Question.* With the history's prompt transforms and its `names` prefix, or as stored? It changes the count.
- *What the fixtures assume.* Nothing.
- *Proposed.* Say which: "… costs its stored text as is", or "… as the history block lays it out".
- *rp-core now.* Its stored text as is (R6-9).

**P6-21. Templates do not see the trim.** *Silence (harmless).* [B-20]
- *Sentence.* §8.1 puts evaluation (step 5) before the budget (step 7).
- *Question.* `history.count` and a wrapper's `source` are read before the budget; does laying out again re-evaluate
  them? Implied by §8.1, not said in §8.3.
- *What the fixtures assume.* Nothing reads them.
- *Proposed.* With P6-17: "templates are not evaluated again".
- *rp-core now.* Not re-evaluated.

### D.8 Overflow and trace reasons

**P6-22. `budget.overflow`: its shape, and which list is emitted.** *Silence.* [B-21, adjudicate-budget 3, R6-10]
- *Sentence.* "If the list is still too long, the engine reports `budget.overflow` and the host decides." §14:
  "`budget.overflow` | warning | 8.3", with no normative `data`, `id` or `path`.
- *Question.* Is the emitted list the trimmed one or the original? Does "the host decides" leave `messages`
  unspecified for a case? Which `data`, if any?
- *What the fixtures assume.* `overflow-01` lists `{code: "budget.overflow", level: "warning"}` only, and leaves
  `messages` out, saying why in its description; `removed` and the block reasons stay (everything allowed is removed
  before "still too long" can be judged).
- *Proposed.* "… the engine emits the trimmed list and reports `budget.overflow` (no path); the host decides whether
  to send it."
- *rp-core now.* The trimmed list; a warning with no id and no path; `data {tokens, limit}` informative (R6-10).

**P6-23. The `trimmed` reason at its edges.** *Silence in (b) and (c); (a) is editorial.* [B-22, adjudicate-budget 9]
- *Sentence.* "A block that lost all its messages gets the trace reason `trimmed` (the history block included, when
  it had messages and the budget removed all of them)"; §5.2: one reason, "the first of: `limit`, `trimmed`,
  `source_empty`, `empty`, `override_applied` / `override_blocked`"; §6.1: "The history block is exempt: with no
  messages it simply lays out nothing".
- *Question.* (a) An examples block whose reason would be `override_blocked` and that loses every unit: `trimmed`?
  §5.2's ordered list already decides it (`trimmed` comes before `override_blocked`); listed only because the §8.3
  sentence does not point there. (b) Are the history block's "messages" its chat messages only, not insertions standing at
  its place? (c) What is the reason of a history block that ran with no messages at all: `null` is the only candidate,
  since §6.1 exempts it from `source_empty`, but the text does not name it.
- *What the fixtures assume.* `examples-02`, `order-01`, `overflow-01`: the examples block `trimmed`; `keep0-01`: the
  history block `trimmed`; every other block `null` (the empty lore block keeps `source_empty`).
- *Proposed.* "… `trimmed` replaces any later reason in 5.2's list; the history block's messages are its chat
  messages; a history block with no messages has the reason `null`."
- *rp-core now.* As proposed.

**P6-24. The trace and `removed` list "everything removed".** *Editorial.* [B-23, critic C4]
- *Sentence.* "the trace lists everything removed"; FORMAT `removed`: "one item per budget removal (Preset §8.3), in
  removal order".
- *Question.* None for history and single-block examples (P5-12 is done). The gap is P6-13 (which block) and F (a
  host message without an id).
- *What the fixtures assume.* Every case lists `removed`, `none-01` as `[]`.
- *Proposed.* As P6-13.
- *rp-core now.* As FORMAT, plus `block`.

Read as clear and not listed above: "oldest" is taken from the history that already excludes the generation target
(B-11); a unit is a dialogue with its separator, and with no separator the dialogue alone (B-12); depth insertions
are never removed (B-16).

## E. Other problems in the revision 6 text and in FORMAT

Each problem names its kind, as in D. The bracketed ids say where each came from.

**P6-25. A top-level reserved name under the strict root.** *Silence (and a difference from Lore).* [critic U3]
- *What.* With `additionalProperties: false` at the root, a top-level `api_key` is a schema violation, and §7.8 refuses
  the file ("nothing in it runs"). §12 says "A reserved member name is `preset.invalid` (check `reserved_name`) at the
  member's path", but not whether a validator still reports it for a file the schema refuses. Lore §3.2 says "a
  reserved name that the schema also rejects fails both checks"; FORMAT excuses only further `schema` items on a
  refused preset, so an engine that also gives `reserved_name` would fail a case that lists only `schema`.
- *Where.* §3, §7.8, §12, §14; FORMAT; Lore §3.2.
- *Why it matters.* The diagnostics of a refused preset; the two modules disagree.
- *Proposed.* In §12 either "a reserved name that the schema also rejects fails both checks", as Lore says, or "a
  file the schema refuses gets no further checks", and the same in Lore §3.2.
- *rp-core now.* The Preset loader stops at the schema (one `schema` item, no `reserved_name`); rp-core's Lore
  validator reports both. No fixture rests on it; a test pins the Preset behaviour.

**P6-26. §10.2 "every other transform evaluates its `replace` tags" and §7.8 "skipped for that message".**
*Contradiction (narrow).* [u-preset, critic 2.4, R6-1]
- *What.* §10.2 (revision 6): "one whose `find` does nothing for that message (it is made only of tags whose output
  tags all give `""`, 10.3) does not evaluate its `replace` tags. Every other transform evaluates its `replace` tags
  before the pipeline runs, whether or not its pattern then matches." §7.8: "A transform whose `find` or `replace`
  tags exceed a limit is skipped for that message." §10.3: "A pattern that doesn't compile after interpolation skips
  the transform for that message (`transform.error`)".
- *Where.* §7.8, §10.2, §10.3.
- *Why it matters.* Read literally, a transform already skipped by a find-tag limit (or whose interpolated find does
  not compile) still evaluates its `replace` tags and reports their problems.
- *Proposed.* "Every other transform that is not skipped for that message (7.8, 10.3) evaluates its `replace` tags
  …"
- *rp-core now.* A skipped transform evaluates no `replace` tag (R6-1). No fixture can tell the difference today.

**P6-27. §14: the path of `preset.invalid` `capture_var`.** *Silence.* [adjudicate-preset 1]
- *What.* §14 lists paths for many checks; "the member that holds the mistake" for a capture that writes an
  undeclared variable could be `/captures/<i>`, `/captures/<i>/ops/<j>` or `…/var`.
- *Where.* §14.
- *Why it matters.* `hawser-capture-idle-01` and the older `gate-invalid-03` leave `path` out.
- *Proposed.* "`/captures/<i>/ops/<j>/var` for `capture_var`."
- *rp-core now.* `/captures/<i>/ops/<j>/var`; the static lint on key segments into a non-map variable uses the same
  member.

**P6-28. §14: the `id` of a `logic.type` on a variable's default.** *Silence.* [adjudicate-preset 2]
- *What.* §14: "Diagnostics carry the id of the block, option, capture or transform"; a variable has no id, and the
  new path `/variables/<i>/default` names no id rule.
- *Where.* §14.
- *Why it matters.* `hawser-default-type-01` leaves `id` out.
- *Proposed.* "(the variable's `name` for a problem in a variable)", or "no id".
- *rp-core now.* The variable's name as `id`.

**P6-29. §14: no path for `option.invalid_selection`, no id or path for the run form of
`block.depth_without_history`.** *Silence.* [adjudicate-preset 3]
- *What.* The §14 path list has neither; an insertion from the card depth prompt or a lore entry has no block id.
- *Where.* §14.
- *Why it matters.* Cases leave both out.
- *Proposed.* "`/options/<i>` for `option.invalid_selection` (a block toggle's at its block, `/blocks/<i>`); the run
  form of `block.depth_without_history` has no id and no path."
- *rp-core now.* `option.invalid_selection` at the option's path (`/options/<i>`, or `/blocks/<i>` for a block
  toggle); the run form of `block.depth_without_history` with no id and no path.

**P6-30. FORMAT `captures`: `ops` of a capture that did not run.** *Silence (FORMAT).* [adjudicate-preset 4]
- *What.* FORMAT defines `ops` as "the resolved operations (Preset §9.5)" and says only that a capture that did not
  run has `ran: false`; §9.4 "finds nothing and strips nothing" fixes `matches: []` and `ranges: []` but not `ops`.
- *Where.* FORMAT; §9.4.
- *Why it matters.* `hawser-capture-idle-01` leaves `ops` out for its two captures that did not run.
- *Proposed.* "… has `ran: false` and `ops: []`."
- *rp-core now.* `ops: []`.

**P6-31. A default of the wrong type is still the starting value.** *Editorial.* [adjudicate-preset 5]
- *What.* §9.2: "A `default` must match `type` (`null` always does); a mismatch is a `logic.type` warning at load";
  §9.6 builds the snapshot from "declared defaults". No sentence says outright that the mismatching default is used,
  in contrast with §7.8, where a refused option default gives way to the implicit one.
- *Where.* §9.2, §9.6.
- *Why it matters.* The snapshot of `hawser-default-type-01`.
- *Proposed.* "A default that does not match its `type` is still the variable's starting value."
- *rp-core now.* Used as declared.

**P6-32. §7.8 "writes to undeclared chat variables".** *Editorial.* [adjudicate-preset 6]
- *What.* §7.8 lists "writes to undeclared chat variables" among load-time errors without limiting it to templates;
  read literally, a capture writing one could be a `logic.parse` error as well as `capture_var`.
- *Where.* §7.8, §9.4.
- *Why it matters.* A second diagnostic on such a capture.
- *Proposed.* "(a capture that does so is `capture_var` only)".
- *rp-core now.* `capture_var` only.

**P6-33. "The later of two items sharing an id": later across the four arrays.** *Silence.* [adjudicate-preset 7,
u-preset, u-checker 2.3]
- *What.* §3: "Ids of options, blocks, captures and transforms share one namespace"; §4.4 and §14 give the finding to
  "the later item". "Later" across the arrays (file order, or §3's enumeration) is not defined, nor whether a
  skipped toggled block's implicit toggle option still exists.
- *Where.* §3, §4.4, §14.
- *Why it matters.* Which item is invalid; moot in `hawser-toggle-dup-01`, where both readings put the block later.
- *Proposed.* "Later in the order options, blocks, captures, transforms; a block skipped as a duplicate declares no
  toggle option."
- *rp-core now.* As proposed (the editors' checker reads it the same way).

**P6-34. FORMAT `staged`: only what was staged.** *Editorial (FORMAT).* [adjudicate-preset 8]
- *What.* "`snapshot`, `staged` and `state_after`: `{chat, picks}` … the writes and picks it staged". One deriver
  hesitated whether `staged.chat` holds the whole working state.
- *Proposed.* "… only the writes and picks it staged, not the whole working state".
- *rp-core now.* Only what was staged (as the existing cases list).

**P6-35. FORMAT `captures`: say that a matched capture has `no_match: false`.** *Editorial (FORMAT).* [reconcile]
- *What.* FORMAT spells out only the `true` case of `no_match`; the record lists the member, so a capture that
  matched has `false` (P6-3).
- *Proposed.* "… has `no_match: true`; a capture that matched has `no_match: false`."
- *rp-core now.* As proposed (P6-3).

**P6-36. A duplicate variable declaration's default.** *Silence.* [u-checker 2.3]
- *What.* §9.2 lints a default of the wrong type; whether the default of a variable declared a second time (itself
  `duplicate_variable`) is linted too is not said.
- *Proposed.* "A duplicate declaration is not checked further."
- *rp-core now.* Not linted (the editors' checker lints it).

**P6-37. The path of the capture key-segment lint.** *Silence (minor).* [u-preset P5-9]
- *What.* rp-core's static lint for a capture `var` with key segments into a variable that is not a map has no path
  in §14.
- *Proposed.* With P6-27: "`…/ops/<j>/var` for a problem in a capture's target".
- *rp-core now.* `/captures/<i>/ops/<j>/var`.

## F. For Trace 0.3: FORMAT members awkward to produce

**P6-38.** The brief says Trace 0.3 adopts the FORMAT case shapes verbatim, so a Preset case's `expect` becomes part
of a trace turn. rp-core produces every member today; these are the ones that cost something or lose information.
[u-traceformat §3, adjudicate-preset, reconcile]
1. **`removed` examples items** have no block: with two examples blocks (or one block rendering `card.examples` twice),
   two removals print the same `{kind: "examples", index}` (P6-13). A turn would want the block id; rp-core already
   carries `block`.
2. **`removed` history items** assume an id. Cases require history ids; a live host may not have them. rp-core then
   leaves `id` out and gives no position (`{kind: "history"}`), which says too little. Trace 0.3 needs a fallback (the
   position in the history) or must require ids.
3. **`options` as a whole, by JSON equality**: a turn repeats every option and toggle every turn, and a producer cannot
   leave unchanged ones out.
4. **`snapshot`, `staged` and `state_after` as wholes**: the whole chat state per turn makes a long trace heavy; there
   is no diff form.
5. **Two spellings of one finding.** FORMAT items use `level`, Trace `Diagnostic` uses `severity`; Lore case items flatten
   `data` members (`check`, `index`, `feature`, `slot`, `fallback`) that Trace keeps under `data`. Adopting both shapes
   verbatim puts two spellings in one document; rp-core maps between them today.
6. **Extra members.** rp-core's capture records carry `regex`, and its removal items `block`; FORMAT comparison ignores
   them, a strict Trace 0.3 schema would refuse them. Say whether extras are allowed.
7. **`messages`** compare role and content only; an engine knows each message's origin (block id, history id, lore
   entry, depth insertion), which a trace would want and FORMAT has no member for.
8. **`captures`**: the record lists `no_match` always (P6-3, P6-35) while the commit trace keeps it only when true, and
   `ops` of a capture that did not run is unspecified (P6-30). A trace shape should fix both.
9. **`budget.overflow`** has no normative `data`; a trace turn would want the total and the limit (rp-core gives
   `{tokens, limit}`, informative).
10. (If the Lore case shape is ever adopted.) Its `stage` stands for Trace `stopped_at`, and its `placement` has no
   `delivery`, which Trace requires on `delivered`.

## G. The editors' checker

**P6-39. The editors' checker on the new presets.** *Reported (tooling, not the spec).* [reconcile §4, u-checker 2]
`mors-check --json` agrees with every new preset's load-form diagnostics: `gate-schema-07`; `gate-schema-08` (two
`schema` items, which FORMAT allows); `hawser-switch-key-01` (both `placement_switch`); `hawser-toggle-dup-01`;
`hawser-default-type-01`; `hawser-depth-empty-03` (the load form for both blocks); `hawser-capture-idle-01`
(`capture_var`). Run-time diagnostics (`option.invalid_selection`, the run forms, `lore.unbound_anchor` at run) are
outside it. Points for the editors:
1. Its message for the bad `extensions` key in `gate-schema-08` prints the key as `[object Object]` (`"[object
   Object]" is not written in the expected form`).
2. It still runs the static checks on a preset the schema refuses, so it can list findings beside `schema` (§14 leaves
   the count of diagnostics to the validator; a case lists only the `schema` item). This is the U3 question of P6-25.
3. It lints the default of a duplicate variable declaration; rp-core does not (P6-36).
4. It reads "later" across the four arrays in §3's order, as rp-core does (P6-33): no difference, but the text is
   silent.

## H. The fixtures

On MORS branch `tests-rev6` (from `08fc454`), pull request MORS-RP/mors#9. `8755bc3`: 20 new cases under `tests/preset/cases/`, all
with inline presets, and the Preset part of `tests/README.md` (68 → 88 cases, a revision 6 list, the status
paragraph). No existing case and no Logic row was edited (646 rows). No FORMAT proposal: no case needed one.

**How.** The inputs were written first (the budget inputs from the §8.3 reader's designs, without their
expectations); two derivations from the revision 6 text were made by hand and independently for each domain, without
running rp-core. Budget: the two derivations gave identical `messages`, `blocks` and `removed` in all eight cases, and
an independent re-derivation reproduced every list and every total. They differed in what is listed: `options: {}`,
`draws: []`, `writes: []`, `picks: []` (listed: decided by FORMAT), and in `overflow-01` the `budget.overflow` item
(listed as `{code, level}` only: §14 makes no `data` normative) and its message list (left out, P6-22). Other Preset
cases: the derivations agreed on every member of 11 of 12 cases; in `hawser-capture-idle-01` `staged` was listed
(`{chat: {}, picks: {}}`, FORMAT "the writes and picks it staged") and `ops` of the two captures that did not run was
left out (P6-30). Two inputs were corrected at adjudication: `gate-schema-07` held a transform whose `inputs` the
schema also rejects (now only the misspelt member fails), and `hawser-depth-space-01` reused another case's preset
id. Then rp-core ran them: all 20 passed except `hawser-capture-idle-01`, whose `no_match: false` rp-core's runner did
not write (P6-3, fixed); no fixture was changed. `python3 -I tools/validate.py` and the editors' checker test pass on
the branch; each inline preset validates against the schema.

**The budget cases (8), the first with `budget`.** One preset, five blocks (`yard`, `lore_after` with no entries,
`samples` over three dialogues, `history`, `ask`); `relayout-01` adds the depth block `walk_note` at depth 7, a lore
`at_depth` entry at depth 6 and a card depth prompt at depth 2.

| Case | `keep_min_messages`, `trim_order`, limit | `removed` | Reasons |
|---|---|---|---|
| `hawser-budget-history-01` | 2, history then examples, 95 | m1 … m5 | none `trimmed` |
| `hawser-budget-relayout-01` | 2, history then examples, 148 | m1 … m4 | none `trimmed`; insertions laid out again |
| `hawser-budget-examples-01` | 3, history then examples, 73 | m1 … m4, examples 2, 1 | none `trimmed` |
| `hawser-budget-examples-02` | 3, history then examples, 53 | m1 … m4, examples 2, 1, 0 | `samples` `trimmed` |
| `hawser-budget-overflow-01` | 3, history then examples, 43 | as `examples-02` | `samples` `trimmed`; `budget.overflow` |
| `hawser-budget-order-01` | 2, examples then history, 62 | examples 2, 1, 0, m1 … m3 | `samples` `trimmed` |
| `hawser-budget-keep0-01` | 0, history then examples, 73 | m1 … m7 | `history` `trimmed` |
| `hawser-budget-none-01` | 2, history then examples, 137 | `[]` | none |

**The other new cases (12).** P5-4: `hawser-depth-empty-01`, `-02`, `-03`, `hawser-depth-space-01`. P5-5:
`hawser-unbound-empty-01` (two unplaced slots and an unplaced outlet, each with one admitted entry that gives no
text: the two slots fall back, the outlet's entry is dropped). P5-6: `hawser-switch-key-01`. The strict root: `gate-schema-07` (a misspelt top-level member),
`gate-schema-08` (a bad `extensions` key), `hawser-schema-01` (`$schema` and a well-formed `extensions` key: runs as
without them). P5-2: `hawser-capture-idle-01` (a capture with `ran: false` and `no_match: true`, beside one that ran
and an invalid one). P5-9: `hawser-default-type-01`. P5-10: `hawser-toggle-dup-01` (an option reusing a toggled
block's id: `duplicate_id` on the block).

**In rp-core (`5dd02e6`).** Re-vendored with per-file `--at` (the 20 cases and `tests/README.md` from `8755bc3`).
`conformance-cases.test.ts` runs 88 cases, `logic.test.ts` 646 rows; `KNOWN` and `KNOWN_STALE` stay empty.

**After review (MORS `08b60d2`, re-vendored in rp-core `10a0ddf`).** No expectation changed. Descriptions: `hawser-toggle-dup-01`
says the block is "later" both in the file and in §3's order (P6-33); `hawser-budget-relayout-01` says what it shows
(the insertions survive the trimming and are placed against the history left) and that both readings of "laid out
again" give its list (P6-17); `hawser-budget-overflow-01` and `tests/README.md` say that the overflow limit lies
below the smallest reachable total and the `none-01` limit above the list. One new case, `jetty-anchor-03`
(`jetty-anchor-02` with its `after_character` entry emptied): with neither character anchor placed, the empty entry
is dropped, and the run form of `lore.unbound_anchor` (`fallback: null`) comes beside the load form at `/blocks`
(§6.3 "an entry with empty content counts"); its expectation follows from those sentences, without the two blind
derivations of the others. Preset cases 88 → 89; rp-core passes all 89.

**Not covered by a fixture.** R6-1, and of the §8.3 readings everything but "stop as soon as the list fits" (P6-4):
R6-2's rounding, R6-3's hints, R6-5's left-out kinds, R6-6, R6-7, R6-8's ties, R6-9 and R6-10's message list (rp-core
unit tests in `preset-rev6.test.ts`); P6-25.

## I. Corrections of the record

**I.1. Our revision 5 note P5-12 misdescribed rp-core's record.** It said "rp-core's records are `{kind: "history",
index}` and `{kind: "examples", unit}`". Those were the internal steps of `budget.ts`; the record rp-core emitted was
`{kind: "history", index, message}` (a position and the id) and `{kind: "examples", block, dialogue}`. The brief's
row, which names only a rename of the history `index` to `id`, followed that note; the record now is FORMAT's (row
P5-12).

**I.2. Our revision 5 note P5-8 over-claimed.** It said "rp-core now: as proposed" for "compared by JSON equality";
the runner compared only the options a case listed. Built in `ee2b263` (P6-2).

**I.3. The brief's "already do" list.** P5-8 held in part (I.2), and P5-7 held for its own sentence but not for the
sentence added under it (P6-26). The Lore rows are corrected in the Lore notes, F.
