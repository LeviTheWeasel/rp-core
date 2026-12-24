# MORS Lore 0.1, revisions 5 and 6, and Trace 0.2, revision 5: notes from rp-core

rp-core, 24.12.2026. These notes answer the editors' fourth brief of 2026-12-24 for MORS Lore 0.1 revision 5 and
Trace 0.2 revision 5, which answer rp-core's notes on revision 4 (`feedback/lore-0.1-rev4-notes.md`, which stays as
the editors triaged it, apart from a pointer line to these notes). The Preset 0.1 revision 7 rows of the same brief
are in `feedback/preset-0.1-rev7-notes.md`.

**The target: `main` at `c7b9747`, not the brief's `d2088bd`.** The brief's hash table is that of MORS-RP/mors
`d2088bd`; all seven hashes were checked and are equal there. The brief asks to re-vendor "from MORS `main`", which
has since moved to `c7b9747` (the merge of the Trace 0.3 review, PR #10): Lore 0.1 revision 6, Preset 0.1 revision
8, a Trace 0.2 header line ("superseded by MORS Trace 0.3") and FORMAT changes. rp-core vendored and pins
`c7b9747`; `tests/README.md` there already pins the new hashes. The three schemas did not change
(`schemas/lore/0.1/schema.json` `e269468a…`, `schemas/trace/0.2/schema.json` `f81debe6…`, the Preset schema
`9ea1709c…`); four files differ from the brief's table (sha256, recomputed):

```
spec/lore/0.1/spec.md    d2088bd 3c23bfec915017773b03965e553e8d9a3ee1b4430f384508da133178f499c64e
                         c7b9747 2a2dcbaef8dddec2c2565f048015bac7756cc72d11c8f3823dc5e25b460fb392
spec/trace/0.2/spec.md   d2088bd 47ca46d557317c7231177e663317923cdf050ddfc0024f74058ea5098e9f37aa
                         c7b9747 4c20f81fe5b6b5560ce5492e3eac37c8b6aec4bb9df8160b3aef28f2f0ab7c94
spec/preset/0.1/spec.md  d2088bd 46bc5ce40818817469ed04c8620dca780c50ebada9a38335e6943d883f95635e
                         c7b9747 41defc00f6b693c6d4e9561ff0fe42ae0734206e60a12302a5e3b261750c9229
tests/FORMAT.md          d2088bd afaebe78e2c74ac3cdae0f8d372a71851cab47891042533e696e5aaf3eefe7b8
                         c7b9747 ec28e3d376fd0711ca2fab907811bd4b2e5634aea952bfe5ed6d885c03a3cf1d
```

Lore revision 6 adds two sentences for Trace 0.3 (B, L5-1); the new Lore cases cite "Lore 0.1 revision 6". Trace
0.3 is not vendored (not on the brief's list; rp-core does not produce it), so the vendored Lore and Preset specs'
link to `../../trace/0.3/spec.md` and the vendored Trace 0.2 spec's link to `../0.3/spec.md` dangle under
`test/fixtures/mors/` (`VENDOR.md` says so).

The work was done in the same order as the last rounds: readers over the whole diff (Lore, Trace with FORMAT, the
editors' checker, the editors' edits to the merged fixtures with a probe run), a critic over their claims against
the code (its corrections won), rp-core changed for every table row, and the new fixtures derived from the text by
hand, twice and blind, adjudicated, compared with the earlier derivations as a third check, and only then run through
rp-core (section E). The rule did not change: **explicit text wins**; where the text is silent or contradicts itself,
rp-core takes a labelled reading (a code comment, a test and an item here), and the fixtures sidestep the point or
name it in the description. No sentence was found that differs from rp-core outside the brief's table, so no spec
mistake in the brief's sense is reported; the items in D are contradictions and silences.

What rp-core is, for these specs, did not change. Its lore engine (`src/lore/**`) follows the native rules of
`native:sillybunny@3021edcae` and is not a portable Lore engine; nothing under `src/lore/**` changed in this round.
`src/mors/lore/check.ts` is a standalone Lore validator (the schema, §3.1, §3.2 and the §6.8 lints);
`src/mors/lore/case.ts` is the test adapter that runs `portable` cases through the validator and then the native
engine wherever that engine can represent the case, and reports the rest as unsupported. rp-core's trace producer
(`rp-core explain`) is native and writes no portable traces. Every "rp-core now" below was checked against rp-core on
24.12.2026.

**Ids.** `L4-n` and `R6-n` are the ids of the revision 4 notes, which the brief's table uses. `L5-n` is an item of
these notes: an out-of-table point (B), a problem in the revision 5/6 texts or in FORMAT (D), or the editors' tools
(D.4). `R7-n` is a reading rp-core takes for these revisions, labelled in code and tests; the list is shared with the
Preset notes, and section C lists all twelve (R7-12 came with the review fixes, Preset notes H).

**Sections.** A. The brief's table (the Lore and Trace rows), the open `iiv` rule, and what became of the revision 4
items. B. Out-of-table sentences. C. The readings. D. Problems in the texts, and the editors' tools. E. The fixtures.

**Counts.** A: 3 table rows (5 items), all done (1 with a code change, 4 confirmed with tests), and the `iiv`
answer. B: 2 items (1 matched, 1 reported). C: 12 readings `R7-n` (2 in the Lore validator, 1 adapter limit, 9 in
the Preset code and its case runner); of the revision 4 readings in the Lore code, R6-11 and R6-13 are text now and R6-12 (an adapter
limit) stays; R5-13 is text now. D: 15 problems (2 contradictions, 11 silences, 2 editorial) and 1 item on the
editors' tools. E: 11 new Lore cases and 8 new books, no merged case edited, no FORMAT proposal.

**Commits.** rp-core branch `mors-rev7` (from `main` `84092f7`): `6ccf245` (vendor `c7b9747`; the Lore schema copy;
the FORMAT runner rules), `6914eed` (the Preset rows), `07d66cf` (the Lore rows), `ce543f4` (vendor the new
fixtures), and the commit that adds these notes and the docs. MORS branch `tests-rev7` (rebased on `main` `82c9169`, which changes no spec, schema, FORMAT or test file since
`c7b9747`; pull request #11): `5fad9b8`
(Lore fixtures), `61d770d` (Preset fixtures), `c96a626` (review fixes: the Lore README's `budget_used` rule, the
`lore-static-regex-03` description). The rp-core branch is not merged yet.

## A. The brief's table (Lore and Trace rows)

Files are under `src/mors/lore/` unless they say otherwise; tests are in `test/mors-lore/`. "Validator" is `check.ts`,
"adapter" is `case.ts`.

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| L4-11 | done | **Before:** the adapter passed portable group names and the namespace to the engine as written (only the effective-`select` lookup used the validator's NFC key), so two members spelling one name two ways were two groups, with two draws. **Now** (adapter): portable group names and namespaces go to the engine after NFC (the validator's `groupKey`), once per entry however many spellings it lists; the reported `group.name` is then the NFC name. A group name ending in whitespace makes the case unsupported (the engine trims group strings, which could merge two groups §6.6 keeps apart; a leading space survives behind the scope). Native snapshots keep the engine's raw names; the native Trace 0.2 producer writes the engine's group string and is documented, not changed (D, L5-9). The roll address: rp-core's engine draws from its own `lore.group` stream and reports no addressed group roll (a known difference, as before). Tests: one group spelt both ways (one draw, NFC `group.name`), namespaces spelt both ways, native keeps two groups, R7-9. Fixture `lore-group-weight-03` (KNOWN only for the missing addressed roll). | R7-9 | `07d66cf` |
| L4-16 | done, confirmed | Already so: an eligibility stop carries neither `pass` nor `matched_keys`, even after a key matched (the engine reports `cooldown`, `window` and `greeting` stops before matching, so the adapter has no match facts to give). New test (a cooldown and a window stop after a key matched). Fixtures `lore-filter-order-03` (passes) and `-04` (unsupported: greetings). | — | `07d66cf` (test) |
| L4-8 | done, confirmed | Already so for single letters: flags outside `imsu` (`a` with `v`, `a*` with `g`) are a schema finding only: no `regex_pattern`, no `empty_match`, no `regex_errors`. R6-13 is text now (§6.2 "flags that fail the schema don't"). Tests in the validator and in a run. Fixture `lore-static-regex-03`. Two edges stay readings: `iiv` (R7-1, below) and a bad pattern under bad flags (R7-2). | R7-1, R7-2 | `07d66cf` (tests, labels) |
| L4-9 | done, confirmed | Already so: a member whose `weight` is not a number counts as the default 100 (R6-11 is text now, §3.1). Test; fixture `lore-static-zero-weights-03` (`schema` on the member with `weight: null`, the other member stays valid, no `zero_weights`). | — | `07d66cf` (test, labels) |
| L4-10 | done, confirmed | The comparison matches: with a zero total the case lists `u: null` at the `lgroup` address, and rp-core reports no group roll, so it compares clean. The engine still draws from its own stream on a zero total and picks the first survivor in its own gather order (the SillyTavern row of Annex A, now written there); the outcome differs only when that order differs from (binding rank, id). That stays the known difference U4 of the revision 4 notes (L4-6): a test pins it, no case is unsupported for it. Test (`u: null` compares clean); fixture `lore-static-zero-weights-03` (a sole survivor, no draw). | — | `07d66cf` (test, labels) |

### A.1 The open rule: flags that repeat a letter and hold one outside `imsu` (`iiv`)

The brief: "The editors' tools treat them as schema-only; say what you do." **rp-core gives `iiv` (and `gg`) both
checks: `schema` and `regex_pattern`, one finding each, and lists the pattern in `regex_errors`** (reading R7-1; the
entry's decision is `invalid`). No `empty_match` (§6.2 "flags that fail the schema don't"). The text supports both
answers:
- For both checks: §3.1 "`regex_pattern`: a regex trigger's pattern doesn't compile or isn't allowed, or its flags
  repeat a letter (6.2); the entry is invalid." §6.2 "Flags are a subset of `imsu`, each at most once … A pattern
  outside these rules, or a repeated flag, fails the static check `regex_pattern`". §6.9: a trigger fails "when its
  pattern breaks the rules of 6.2 or its flags repeat a letter". The schema's own description: "a repeated flag fails
  the static check regex_pattern (spec 6.2); any other letter fails only this schema", which speaks of the letter.
- For schema only: §3.1, the next sentence: "Flags that are not a string, or hold a letter outside `imsu`, fail the
  schema only." The revision 5 changelog: flags that hold a letter outside `imsu` "fail the schema only, with no
  `regex_pattern` and no `empty_match`", which speaks of the flags as a whole; and the editors' checker.

rp-core keeps its behaviour because three sentences and the schema description say a repeated letter is a repeated
flag whatever else the flags hold. It is reported as a contradiction (D, L5-3), with the second edge the same
sentence raises (L5-4). No fixture holds `iiv` (the rule is open).

### A.2 What became of the revision 4 items

Answered in the revision 5/6 texts or the CHANGELOG: L4-7 (§5: an empty entry is `fired_empty` only when placed; a
dropped slot or outlet, or the Author's Note left out, is the placement stop, as rp-core does), L4-8, L4-9, L4-10,
L4-11 (the table), L4-12 (step 6 and §3.1 joined; code-point order everywhere), L4-13 (`recursion_limit` names its pass
"whether or not pass p runs"; R5-13 is text), L4-16, L4-17 (`group` only on `group_lost`, none on a winner), L4-18 (a
match across the join counts as in the lore buffer), L4-19 (a book-level reserved name unbinds the book), L4-20
(`activation.when` is preserved and not evaluated), L4-21 (Preset P6-25: a refused preset gets `reserved_name` too),
L4-22 (every point fixed in the editors' checker). L4-15 is answered on the Lore side (§6.9 revision 6: a placed entry
whose text is `""` after the preset's name substitution and prompt transforms is `fired_empty`, "no conformance format
observes this yet"). Still open: L4-14 (D, L5-15). L4-1 … L4-6 and L4-23 asked nothing.

## B. Out-of-table sentences

**L5-1. The other changed sentences of Lore revisions 5 and 6 and Trace 0.2 revision 5.** *Matched (or nothing to
observe).* [u-lore §3]
Checked one by one: §4.2 `activation.when` "is not a condition in this version (section 9): an engine preserves it and evaluates
the entry as if it were absent" (the adapter never reads it; the reserved walk skips it); §5 empty content ("If it
is placed, its result is `fired_empty`; if its slot or outlet is dropped (5.1), or the Author's Note is left out, it
stops at placement"); "Wherever this section orders by `id`, binding id or name, it compares code points" (the
validator's group order; the engine's own tie order is the known ST difference); step 6 "taken out of" every group
not yet resolved (wording only); step 7 "a match across the `"\n"` that joins them counts" (the engine matches the
joined text); `recursion_limit` "whether or not pass p runs"; §6.2 `empty_match` "(flags that fail the schema
don't)"; §6.7 the zero total and the NFC address; Annex A's new "Zero total weight in a group" row (the engine
follows its SillyTavern column); Trace §2 `pass`/`matched_keys` iff the entry reached match, `group` only on
`group_lost`. Two sentences have nothing in rp-core to meet: `lore.regex_timeout` names the trigger in `data.trigger`
(rp-core's regex keys run on re2js, which never times out, so the diagnostic is never emitted), and §6.9's
`fired_empty` after a preset's prompt transforms (no Lore decision is made in a Preset assembly; the Lore case has no
transforms). The headers of `check.ts`, `case.ts` and the labels name revision 6.

**L5-2. What the new Lore cases show about the adapter.** *Reported (rp-core differences, all known kinds).*
[reconcile §1]
Of the 11 new cases, six pass whole; `lore-filter-order-04` is unsupported (`greetings`, an adapter limit, which is
why the design was split); four are KNOWN, each for a difference rp-core already lists for other cases: no §6.7
addressed group roll (`lore-group-weight-03`, `-04`, `lore-group-select-06`: the winners, the NFC `group.name` and the
code-point effective `select` match) and equal-order entries in reverse activation order (`lore-group-weight-04`,
`lore-slot-order-01`; Annex A "Ties in insertion"; portable §5 orders by order, rank, then id in code points). No
rp-core bug was found, and no fixture changed. R7-9 is the one new adapter limit; no case reaches it.

## C. The readings

### C.1 The readings rp-core takes (R7-n)

The Preset readings (R7-3 … R7-8, R7-10 … R7-12) are explained in the Preset notes, C.1 and D; they are listed here so
the whole set is in one place. No new Lore case rests on a reading of rp-core's; one case carries a reading of the
text that the derivers and rp-core share (E).

| Reading | What rp-core does | Code | Tests | Fixtures | Item |
|---|---|---|---|---|---|
| R7-1 | Flags that repeat a letter fail `regex_pattern` whatever else they hold, so `iiv` and `gg` fail both `schema` and `regex_pattern` (one finding each), and the pattern is listed in `regex_errors`; no `empty_match`. | `check.ts` | `check.test.ts`, `cases.test.ts` | none (open rule) | L5-3 |
| R7-2 | The pattern of a trigger whose flags fail the schema (a letter outside `imsu`, or flags that are not a string, read as none) is still checked: `(` with flags `g` fails `schema` and `regex_pattern`, `regex_errors ["("]`. `empty_match` is the exception the text makes. | `check.ts` | same | none | L5-4 |
| R7-3 … R7-8 | Preset: an invalid earlier block owns its source; a duplicate-source block keeps its toggle; a non-`mors.preset` document is schema-only; the partial's `names`; the partial's state; overflow when no removable unit is left. | `src/mors/preset/` | `test/mors-preset/preset-rev7.test.ts` | R7-8 in three budget cases | Preset P7-4, P7-5, P7-9, P7-12, P7-13, P7-18 |
| R7-9 | Adapter limit, not a reading of the text: a portable group name ending in whitespace makes the case unsupported (the engine trims group strings). | `case.ts` | `cases.test.ts` | none | L5-2 |
| R7-10, R7-11 | Preset case runner: `card.examples` as one string is a case error; the removed range's `count` over a hidden message. | `src/mors/preset/` | `format-rev7.test.ts`, `preset-rev6.test.ts` | none | Preset P7-23, P7-22 |
| R7-12 | Preset case runner: a continue with a target and another `reply.id` is a case error (added with the review fixes). | `src/mors/preset/case.ts` | `format-rev7.test.ts` | none | Preset P7-26 |

### C.2 What became of the revision 4 readings in the Lore code

| Reading | Now | Where it is said |
|---|---|---|
| R6-11 (a non-number `weight` is not 0) | text | Lore §3.1 "A member whose `weight` is not a number counts as the default 100" (L4-9) |
| R6-12 (an anchored regex over a multi-message scan buffer, or a lore buffer the engine joins in another order: unsupported) | kept | an adapter limit, not a question for the editors |
| R6-13 (`empty_match` only for allowed flags) | text | Lore §6.2 "(flags that fail the schema don't)" (L4-8) |
| R5-13 (`recursion_limit` at the pass that would have run) | text | Lore §6.9 "the pass in which a route would make it a candidate (step 7), whether or not that pass runs" (L4-13) |
| R5-4 ("has not been a candidate") | kept | unchanged since the revision 4 notes |

The comments say "was R6-11", "was R6-13", "was reading R5-13; text since Lore 0.1 revision 5".

## D. Problems in the texts

Each problem names its kind: a **contradiction**, a **silence** or **editorial**. Duplicates across the readers, the
critic's list, the Lore adjudication and the reconcile were merged; the bracketed ids say where each came from.

### D.1 Static checks (Lore §3.1, §6.2, §6.8)

**L5-3. `iiv`: "its flags repeat a letter" against "hold a letter outside `imsu`, fail the schema only".**
*Contradiction.* [u-lore §2, u-checker 1.10, critic §4, R7-1]
- *What.* As A.1: §3.1's `regex_pattern` sentence (and §6.2, §6.9, the schema description) makes a repeated letter
  `regex_pattern`; the sentence after it and the revision 5 changelog make flags with a letter outside `imsu`
  schema-only. `iiv` is both.
- *Why it matters.* `regex_pattern` makes the entry invalid in its own right and puts the pattern in `regex_errors`;
  two validators disagree on the findings of one book.
- *Proposed.* Either "Flags that are not a string, or hold a letter outside `imsu`, fail the schema only, whatever
  else they hold (a repeated letter included)", or "… fail the schema; a repeated letter is also `regex_pattern`
  (6.2)".
- *rp-core now.* Both checks (R7-1).

**L5-4. A disallowed pattern under flags that fail the schema.** *Silence.* [u-lore §2, u-checker 1.10, critic §4,
R7-2]
- *What.* §3.1: "`regex_pattern`: a regex trigger's pattern doesn't compile or isn't allowed …" and "Flags that are not
  a string, or hold a letter outside `imsu`, fail the schema only." Does "fail the schema only" speak of the flags (the
  pattern is still checked) or of the whole trigger? The changelog's "with no `regex_pattern`" leans to the trigger.
- *Why it matters.* `(` with flags `g`: `schema` only, or `schema` and `regex_pattern` with `regex_errors ["("]`.
- *Proposed.* "… fail the schema only, and the trigger is not checked further", or "… the flags fail the schema only;
  the pattern is still checked".
- *rp-core now.* The pattern is still checked (R7-2); the editors' checker drops the whole trigger.

**L5-5. How many `schema` findings a lore case lists.** *Silence (FORMAT).* [adjudicate-lore 5.5]
- *What.* FORMAT's Preset rule, inherited by `mors.lore.case` ("Comparison rules are those of `mors.preset.case`"),
  gives "one `preset.invalid` item with `data.check` `schema` per schema violation"; Lore §3.1 and §6.8 report
  "one `lore.invalid` per invalid entry and check", and once per book and check.
- *Why it matters.* An entry or book with several schema violations: one item or several. The new cases have one each.
- *Proposed.* In the Lore part of FORMAT: "one `schema` item per entry (or book), however many violations".
- *rp-core now.* One per entry or book and check, as Lore §3.1 says.

### D.2 Activation and Trace fields (Lore §6, §6.4, §6.6, §6.9; Trace §2, §3)

**L5-6. `exclude_recursion`: "whose lore buffer held the key".** *Editorial.* [adjudicate-lore 5.1, critic §4]
- *What.* Lore §6.9 and Trace §2: on `exclude_recursion`, `pass` is "the first pass that ran whose lore buffer held
  the key". A pattern that matches only across the `"\n"` joining the scan buffer and the lore buffer is held by
  neither alone, yet step 7 says such a match counts as a match in the lore buffer.
- *Why it matters.* `pass` on such a stop; `lore-recursion-exclude-03` carries the reading (the step 7 definition) on
  its decision.
- *Proposed.* "… the first pass that ran in which the key matched in the lore buffer (step 7)".
- *rp-core now.* Pass 1, as the case (the engine matches the joined text).

**L5-7. Step 7 and §6.9 for an entry that lore cannot trigger.** *Silence (implied).* [adjudicate-lore 5.2]
- *What.* Step 7: only an entry whose `triggerable_by_lore` is true "also matches its keys and regex triggers against
  the lore buffer"; §6.9 decides `exclude_recursion` by whether a key of a `false` entry "matches only there".
- *Why it matters.* An engine reading step 7 literally never looks, so never reports `exclude_recursion`.
- *Proposed.* In step 7: "(an entry whose `triggerable_by_lore` is false is matched too, only to report
  `exclude_recursion`, 6.9)".
- *rp-core now.* The engine re-checks such an entry against the joined text and reports `exclude_recursion`.

**L5-8. Group membership after NFC.** *Editorial.* [adjudicate-lore 5.8]
- *What.* §6.6: group names "compare by code points after NFC"; step 6 defines members as entries "whose
  `activation.group.names` lists its name", without repeating it.
- *Proposed.* Step 6: "… lists its name (compared after NFC, 6.6)".
- *rp-core now.* One group (L4-11).

**L5-9. `group.name` after NFC under a native policy.** *Silence.* [u-lore §4.3, u-traceformat §11, critic §4]
- *What.* Trace §2: "`name` is the group's name after NFC (MORS Lore §6.6)". A native producer whose engine does not
  normalise keeps two spellings as two groups; writing both names after NFC would make two groups look like one.
- *Why it matters.* What a native trace may write; the Trace schema cannot tell.
- *Proposed.* "… after NFC under the `portable` policy; a native trace writes the engine's name".
- *rp-core now.* The portable adapter writes the NFC name (L4-11); the native producer writes the engine's group
  string as is (documented in `src/explain/map.ts`, not changed).

**L5-10. `timing.sticky` and `timing.cooldown` have no stated default.** *Silence.* [adjudicate-lore 5.6]
- *What.* Lore §3 gives no default for them; §4.2 ("`timing` with `sticky` or `cooldown` above 0") implies 0.
- *Why it matters.* `lore-filter-order-03` depends on it (a default of 1 or more would make its entry sticky).
- *Proposed.* "`sticky?: number; // default 0`", and the same for `cooldown`.
- *rp-core now.* 0.

**L5-11. `timers.cooldown_left` on a cooldown stop.** *Silence (minor).* [adjudicate-lore 5.7]
- *What.* Trace §2 names the member, not its value: `sticky + cooldown − (g − a)`, or one less?
- *Proposed.* A worked line: "… generations left before the entry can be a candidate again".
- *rp-core now.* The engine counts chat messages (Annex A "Timers"); no case lists the member.

**L5-12. The form of `group.winner` in an expected decision.** *Silence (FORMAT).* [adjudicate-lore 5.9]
- *What.* Trace 0.2 `Ref` is `{binding, entry}`; FORMAT names entries by string refs and compares object-valued fields
  by JSON equality, and does not say which form a nested `winner` takes.
- *Proposed.* FORMAT: "`group.winner` is a string ref, as `entry`".
- *rp-core now.* A string ref, as the merged cases.

**L5-13. Group draws on members' decisions.** *Silence.* [adjudicate-lore 5.10]
- *What.* Trace §2 `roll` is shaped for probability rolls; whether a group draw is recorded on the members' decisions
  is not said.
- *Proposed.* "A group draw is not a decision's `roll`; it is listed in `rolls`", or the reverse.
- *rp-core now.* No group roll is reported (known difference); cases assert draws through `rolls`.

**L5-14. `cost` on a decision that stopped before admission.** *Silence.* [adjudicate-lore 5.11]
- *What.* Trace §2: "`cost` is required on admission stops; on the other decisions that reached admission it MUST be
  present under the `portable` policy". Whether it may appear before admission is not said, so no case can list
  `cost: null` there.
- *Proposed.* "A decision that did not reach admission has no `cost`."
- *rp-core now.* No `cost` before admission.

**L5-15. Trace §3: run or turn diagnostics for an id-less finding (L3-14, L4-14).** *Silence, still open.* [u-checker
§2]
- *What.* Trace §3: "an entry that MORS Lore cannot name (no usable id, Lore §3.1) has no decision; its diagnostics
  (`lore.invalid`, and any `lore.lint`) name it by `data.binding` and `data.index`". The next bullet sends an unbound
  book's findings to `run.diagnostics`; nothing says where an id-less entry's go.
- *Proposed.* "… go to `run.diagnostics`".
- *rp-core now.* No portable traces; the native producer has no such finding.

### D.3 FORMAT for `mors.lore.case`

**L5-16. FORMAT cannot assert that an entry has no decision.** *Silence (FORMAT).* [adjudicate-lore 5.3, critic §4]
- *What.* FORMAT: "`decisions`: compared by `entry` (a ref), not by position or length; entries not listed are not
  compared." Lore §3.1: an unbound book's entries "take no part in the run, and a trace lists neither the book nor
  decisions for its entries".
- *Why it matters.* `lore-static-reserved-02` and `-03` can show the unbound book's entries absent only through
  `by_slot`, `texts`, `budget_used` and the diagnostics.
- *Proposed.* An expected decision `{entry, absent: true}`, or a `no_decision: [refs]` member.
- *rp-core now.* No decision for those entries; the cases pass.

**L5-17. FORMAT's null rule cites Trace 0.3 for Lore cases.** *Contradiction (narrow).* [adjudicate-lore 5.4,
u-traceformat §1, critic §4]
- *What.* FORMAT: "A field given as `null` inside an expected item means the engine must not produce it, unless the
  specification defines `null` as a value of that field (MORS Trace 0.3 §6.5)". `mors.lore.case` decisions are Trace
  0.2 `Decision`s, and Trace 0.2 has no §6.5.
- *Why it matters.* Harmless today: Trace 0.2 defines no null value for any member the cases list as `null` (`via`,
  `pass`, `matched_keys`, `group`, `index`), so each such `null` asserts absence. It may not stay harmless.
- *Proposed.* "… (for a Lore case, as Trace 0.2 §2 defines the field; for a Preset case, Trace 0.3 §6.5)".
- *rp-core now.* A listed `null` on those members means absent.

### D.4 The editors' tools

**L5-18. The editors' checker on the new books, and three disagreements found by reading it.** *Reported (tooling,
not the spec).* [reconcile §2, u-checker 1.5, 1.10, u-lore §4]
- `node src/cli.js --json` over the four inline books and the eight new path books agrees with every case on
  load-time findings: `belfry` (`lore-static-regex-03`: `schema` on two triggers only, no `regex_pattern`, no
  `empty_match`), `office` (`lore-static-reserved-02`: one `reserved_name` in `extensions`, no entry finding),
  `station` (`lore-static-reserved-03`: `schema` and `reserved_name` at `/api_key`), `loft`
  (`lore-static-zero-weights-03`: `schema` on one member only, no `zero_weights`), `group-select-signal`
  (`group_select` on `😀`; the first valid member in code-point order is `｡`); the other path books have no finding.
  It has no lore-case evaluator, so run-time decisions were not compared. Its tests pass (81) before and after the
  MORS commits.
- Disagreements with rp-core, none of which a case reaches: (1) in a book that is unbound (a schema failure outside
  `entries`, or a book-level reserved name) the checker still reports each entry's `reserved_name` (its own test says
  so, citing Lore §3.2 "fails both checks"), while §3.1 says the unbound book's "entries are not checked" and "fails
  both checks" speaks of a name the schema itself rejects; rp-core gives only the book-level finding, as the brief's
  planned case asked. *Sentences.* §3.1: an unbound book "is not bound: its entries are not checked"; §3.2: "a
  reserved name that the schema also rejects fails both checks". *Proposed* (§3.2): "… once for the entry or the book
  however many reserved names it holds; the entries of a book that is not bound (3.1) are not checked for reserved
  names either; a reserved name that the schema also rejects fails both checks". (2) `iiv` and `gg`: schema only (L5-3). (3) A bad pattern under bad flags: the checker drops the
  whole trigger (L5-4).
- Two nits: the checker's comment for the flags rule cites "Lore §6.9" (the sentence is §3.1); the schema's
  description names revision 5 (the schema is unchanged in revision 6; fine if intended).

## E. The fixtures

On MORS branch `tests-rev7` (rebased on `main` `82c9169`), commit `5fad9b8`: 11 new cases under `tests/lore/cases/` and 8 new books
under `tests/lore/books/`, with `tests/lore/README.md` (70 → 81 cases; the coverage list; a revision 5/6 paragraph
listing the eleven cases, the split, the listing rule, the one reading and the absent-decision note) and the Lore part
of `tests/README.md`. No merged case was edited; no FORMAT proposal. Seven cases now carry their books inline (the four
new ones whose books fail the schema or hold a reserved name outside the entries among them). Pull request #11. The tree holds 81 portable cases and 81 books. Commit `c96a626` (review fixes) corrects the Lore
README's `budget_used` rule (the cases of revisions 4, 5 and 6 list it without a merged budget) and drops a compile
reason from the `lore-static-regex-03` description; no expectation changed.

**How.** Inputs first (the ten designs of the lorefix reader, with `filter-order-03` split into a cooldown case and a
greeting case, so that an engine without greetings can run the cooldown half), every expectation stripped. Two blind
derivations from the revision 6 text agreed on every value of all eleven cases: `by_slot`, `texts`, every decision's
stage, reason, result, `via`, `pass`, `matched_keys`, `group`, the rolls (addresses and `u`), `passes`,
`budget_used`, the diagnostics. They differed only in which optional members they listed; the adjudication took the
union where the text supports it (`cost` and `placement` on every delivered decision; `null` for members Trace §2 says
a decision does not carry, where the case tests them) and left out two (`group: null` on an entry in no group, as
off-topic; `cost: null` before admission, which the text does not support, L5-14). The earlier lorefix derivations
and the critic agree on every value; the rolls were recomputed by four independent scripts (u = 0.9579364904687262,
0.988377423413607, 0.4504793555544848, truncated to ten decimals). Then rp-core ran them (L5-2); no fixture changed.
`python3 -I tools/validate.py` passes.

| Case | What it pins | rp-core |
|---|---|---|
| `lore-static-reserved-02` | a book-level reserved name (in `extensions`) beside an entry with `window_range`: one `reserved_name` with the binding, the book unbound, no decision and no entry finding | passes |
| `lore-static-reserved-03` | a top-level `api_key` beside `book`: `schema` and `reserved_name` | passes |
| `lore-static-regex-03` | `a*` with flags `g` (one `schema`, no `regex_pattern`, no `empty_match`) and `a` with flags `v` (`schema` only, no `regex_errors`) | passes |
| `lore-static-zero-weights-03` | a group `{a: weight 0, b: weight null}`: `schema` on `b` only; `a` stays valid and wins alone, no draw | passes |
| `lore-group-weight-03` | one group name spelt both ways, both candidates: one weighted draw at the NFC address, `group.name` after NFC | KNOWN: no addressed roll |
| `lore-group-weight-04` | two groups, one with a sole survivor (`u: null`), a delivered winner with `"group": null` | KNOWN: no addressed roll; tie order |
| `lore-group-select-06` | ids whose UTF-16 and code-point orders differ (`｡` U+FF61, `😀` U+1F600) in a group with different `select`s | KNOWN: no addressed roll |
| `lore-slot-order-01` | the same ids in one slot with equal `order`: code-point order | KNOWN: tie order |
| `lore-filter-order-03` | a `cooldown` stop of an entry whose key matched: `pass` and `matched_keys` listed as `null` | passes |
| `lore-filter-order-04` | a `greeting` stop of an entry whose key matched, likewise | unsupported: greetings |
| `lore-recursion-exclude-03` | a regex trigger that matches only across the `"\n"` between the scan buffer and the lore buffer, on a `triggerable_by_lore: false` entry: `exclude_recursion`, pass 1, the pattern in `matched_keys` (carries the L5-6 reading) | passes |

All nine Lore bullets of the brief's §3 (ten designs, eleven cases after the split) are covered. No case holds `iiv` (the open rule).

**In rp-core (`ce543f4`).** Re-vendored with per-file `--at` (the 11 cases, 8 books and both READMEs from `5fad9b8`;
the pins stay `c7b9747`'s). `test/mors-lore/cases.test.ts`: 81 portable cases, 37 whole, 19 with `KNOWN` (80 pointers
in 23 groups), 25 unsupported; 5 native snapshots, 4 whole, 1 with G-4. Before this round: 70 portable cases, 31
whole, 15 with `KNOWN` (73 pointers in 18 groups), 24 unsupported. The validator's "vendored books" test gained one
row (`group-select-signal`: `group_select` on `😀`, as the case and the editors' checker list).
