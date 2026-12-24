# MORS Lore 0.1, revision 3, and Trace 0.2, revision 3: notes from rp-core

> **Superseded in part:** Lore 0.1 revision 4 and Trace 0.2 revision 4 of 2026-12-24 (MORS 08fc454) answered this report; what rp-core did about it, and what is still open in the revised texts, is in [`lore-0.1-rev4-notes.md`](lore-0.1-rev4-notes.md). One sentence here said more than rp-core did: section F, C-1 ("a portable case in which the engine overflows is now unsupported") held only when the engine skipped a later entry after the overflow, not for the overflowing entry alone; the correction is F.1 there. This report is kept as it was written.

rp-core, 23.12.2026. These notes answer the editors' second brief of 2026-12-23 for MORS Lore 0.1 revision 3 and
Trace 0.2 revision 3, which answer rp-core's notes on revision 2 (`feedback/lore-0.1-rev2-notes.md`, which stays as
the editors triaged it, apart from a pointer line to these notes). The Preset 0.1 revision 5 rows of the same brief
are in `feedback/preset-0.1-rev5-notes.md`. The target is MORS-RP/mors `main` at `c9710e5` (spec commit `d883254`):
`spec/lore/0.1/spec.md` sha256 `a4e64e55…`, `schemas/lore/0.1/schema.json` `e7057998…`, `spec/trace/0.2/spec.md`
`79618a66…`, `schemas/trace/0.2/schema.json` `a3aeaca0…`, `tests/FORMAT.md` `f9bc52da…` (all seven hashes of the
brief are pinned in `test/mors-preset/vendor.test.ts`; Trace has no old §7 any more, so its open questions are §7).

The work was done in the same order as last time. The whole diff of the three specs, the schemas and FORMAT (from
the texts rp-core last vendored, `ff1831c`/`67f6e5d`) was read against rp-core, the brief's table row by row and every
other changed sentence; a critic checked those readings against the code, and its corrections won where they
disagreed. rp-core was changed for every table row and for the out-of-table sentences that answer one of rp-core's
own notes or show a plain rp-core defect (section B.1). The new and changed fixtures' expectations were derived from
the text by hand, twice and independently, without running rp-core; the two derivations were adjudicated, and only
then compared with rp-core: no difference was left for the text to settle, so no fixture was bent and no rp-core
code changed in that step (section E). The rule did not change: **explicit text wins**; where the text is silent or
contradicts itself, rp-core takes a labelled reading (a code comment, a test and an item here), and the fixtures
either sidestep the point or carry a `reading`.

What rp-core is, for these specs, did not change either. rp-core's lore engine (`src/lore/**`) follows the native
rules of `native:sillybunny@3021edcae` and is not a portable Lore engine. `src/mors/lore/check.ts` is a standalone
Lore validator (a library: the schema, §3.1, §3.2 and the §6.8 lints); `src/mors/lore/case.ts` is the test adapter
that runs `portable` cases through the validator and then the native engine wherever that engine can represent the
case, and reports the rest as unsupported. rp-core's trace producer (`rp-core explain`) is native and writes no
portable traces. Every "rp-core now" below was checked against rp-core on 23.12.2026.

**Ids.** `L2-n` and `C.3` are the ids of the revision 2 notes, which the brief's table uses. `L3-n` is an item of
these notes: an out-of-table sentence that rp-core built or reported (section B), or a problem in the revision 3
text (section D). `R5-n` is a reading rp-core takes for these revisions (labelled `R5-n` in code and tests; the list
is shared with the Preset notes, and all thirteen are in section C here). `D5-n`, `T3-n`, `F5-n`, `O-n` and `S-n` are
the working ids of the reader maps and adjudications; they appear only in brackets, to tie an item to its source.

**Sections.** A. The brief's table (the Lore and Trace rows). B. Out-of-table sentences: built or reported. C. The
readings, and what became of the revision 2 readings. D. Problems in the texts. E. The fixtures. F. What three reviews
of this work found, and what changed.

**Counts.** A: 14 rows, all done (11 with a code change, 3 confirmed with tests); the brief asked to check L2-11, and
rp-core did not comply (an entry-level `reserved_name` leaked from an unbound book); its "already so" held only in
part for L2-3. B: 9 items (6 built, 3 reported). C: 13 readings (11 in the Lore and Trace code, R5-11 in the Preset
code, R5-8 in both), and of the 11 revision 2 readings in this code, 8 are text now (R4-8 with its membership narrowed
by R5-1), 2 are superseded and 1 is kept. D: 25 problems (4 contradictions, one of them also a silence; 16 silences;
3 editorial; 2 example or fixture mistakes). E: 11 new Lore cases and 10 new books, 19 cases edited, no outcome
changed, no FORMAT proposal. F: 8 code findings (7 changed rp-core, 1 a label), 1 fixture finding fixed, 13 notes
findings fixed.

**Commits.** rp-core branch `mors-rev5` (from `main` `5f9e1a5`): `8eb1aae` (vendor `c9710e5`; FORMAT `pos`,
`no_match` and roll checks; Trace capabilities, `regex_errors`, `data.binding`), `21256c5` (the Preset rows),
`7daf6be` (the Lore static rows), `f77e457` (the Lore run rows), `b4e9904` (re-vendor the fixtures) and the commit
that adds these notes and the docs (`fe1eccd`), then the review fixes (section F). MORS branch `tests-rev5` (from
`c9710e5`): `d46ba50` (Lore fixtures), `004a020` (Preset fixtures), `c027827` (review fixes). Neither branch is
pushed; the pull request the brief asks for is not opened yet.

## A. The brief's table (Lore and Trace rows)

Files are under `src/mors/lore/` unless they say otherwise; tests are in `test/mors-lore/`. "Validator" is `check.ts`,
"adapter" is `case.ts`. The validator runs in the adapter for `portable` cases only; native snapshots keep the native
behaviour. The Preset rows (P4-5, P4-11, P4-2, P4-12, P4-15) are in the Preset notes; L2-40 and P4-2 share one
fallback step, described in both.

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| L2-39 | done | Validator: `unknown_parent`, `parent_cycle`, `group_select` and `empty_match` are reported whether or not the entry is invalid for another reason (§6.8); the validity filter is gone and R4-19 is superseded. Group members are every entry of a bound book whose `activation.group.names` is a well-formed array that lists the group, valid or not; the effective `select` is the first valid member's in (binding rank, binding id, entry id) order; a group with no valid member has no effective `select` and gives no `group_select`; `group_select` goes once to every member whose `select` differs, valid or not; id-less members sort last. `LoreGroupInfo.members` (what the adapter runs) stays valid-only. Tests: `check.test.ts` "lints on invalid entries"; fixtures `lore-static-lint-invalid-01`, `lore-group-select-02`. | R5-1, R5-2 | `7daf6be` |
| L2-41 | done | Adapter: a merged `context_fraction` budget is `Math.floor(fraction × context.tokens)` with the product an IEEE-754 double (§6 step 8): 0.29 of 100 is 28. The decimal snap (`floorProduct`) is removed. The inline test shows 28 through `cost.left` of one entry that costs 29; fixture `lore-budget-fraction-02`. | — | `7daf6be` |
| L2-3 | done, confirmed | One `group_select` per member whose `select` differs, with that member's ref, as before (R4-9, now text). **Only in part "already so"**: with L2-39 the lint now also reaches invalid members, which rp-core did not report before. Pinned in `check.test.ts`; `lore-group-select-01` now lists `ref: "town/bell-watch"`. | R5-1 | `7daf6be` |
| L2-10 | done, confirmed | An entry both disabled and invalid is `invalid` (R4-10, now text): the validator decides validity before the adapter looks at `enabled`. `check.test.ts`, `cases.test.ts`; fixture `lore-static-disabled-invalid-01`. | — | `7daf6be` |
| L2-18 | done | Portable `passes` follows the step 7 rule, computed in the adapter (`portablePasses`) from the engine's verdicts; native cases keep the engine's loop count. "Has not been a candidate" needs to know when an entry first got past matching, which the engine forgets when it re-judges group losers and secondary failures in later loops, so the engine has a second reporting-only field under D-290 (after `room`): `LoreVerdict.candidate`, the entry's first candidacy (its loop, its `why` and the keys it matched then), labelled "explain-only detail (D-290 exception, rev5)"; it decides nothing, and `test/explain/engine-fields.test.ts` runs every scenario with and without explain and finds the same outcomes. Of the eleven cases of the brief, six run and give the brief's numbers (`lore-group-weight-01`, `lore-outlet-01`, `lore-probability-01`, `lore-static-regex-01`, `lore-static-zero-weights-01`: 1; `lore-timers-swipe-02`: 2); `lore-timers-swipe-01` runs and differs (rp-core 2: its message-unit timers give a different pass-0 candidate set; a KNOWN difference); four are unsupported in rp-core and never run (`lore-group-multi-01`, `-order-01`, `-score-01` for their group select, `lore-namespace-01` for tags), so rp-core has not confirmed their 1, 1, 1 and 3. Inline tests: an `always`-only book (1), a pass after `can_trigger: false` activations while an entry is still wakeable (2), a re-judged group loser (pass 0, passes 1), a native case (engine count). | R5-3, R5-4 | `f77e457` |
| L2-33 | done | `PORTABLE_REQUIRED` = `invalid`, `window`, `greeting`, `manual_not_requested`, `unsupported_condition` (Trace §1), always claimed under `portable`; `PORTABLE_CAPABILITIES` adds only what rp-core really produces there (`via.regex`). A valid, enabled `manual` entry the engine did not fire is reported `eligibility`/`manual_not_requested` (no `pass`, no `matched_keys`); a sticky manual entry the engine activated keeps its activation. One precedence table (`ELIGIBILITY_PRECEDENCE`): invalid > disabled > unsupported_condition > manual_not_requested. `lore-candidates-01` lost its KNOWN pointer and passes whole. rp-core is not a portable engine, so "every portable engine runs the steps that produce them" is met by claiming the values and leaving cases it cannot represent (a non-empty `greetings`) unsupported. One known difference stays: the engine judges `delay` before matching (L3-7). | R5-5 | `f77e457` |
| L2-36 | done, confirmed | `cost` is on every decision that reached admission (explain's mapping puts it on every fired and admission decision); `left` only where Trace §2 says. One inline test in `cases.test.ts`. | — | `f77e457` |
| L2-19 | done | Portable: an `exclude_recursion` in a pass that did not run (pass ≥ the portable `passes`) becomes `{match, no_key_match, pass 0, matched_keys []}` (§6.9 last paragraph); a secondary failure the engine relabels `exclude_recursion` (it looks again with the lore buffer) stays `secondary_logic` at its first pass (through `candidate`), with the keys it matched in that pass; so does one the engine's recursion-limit probe finds later (section F, C-2 and C-3). The approved portable-only mapping of `max_recursion: 0`: the book stays recursive (it feeds the lore buffer) and each entry whose effective `max_recursion` is 0 is excluded from the lore buffer, its stop relabelled `recursion_limit`; native snapshots keep a non-recursive book. `lore-recursion-0-01` lost its KNOWN pointers; fixtures `lore-recursion-exclude-01`/`-02` pass. | — | `f77e457` |
| L2-8 | done | An entry without a usable id gets no decision; its findings carry `ref` = the binding id and `index` (FORMAT diagnostic items); a trace would name it by `data.binding` and `data.index` (Trace §3). Lints on such an entry take the same shape. R4-7's `<binding>/#<index>` ref is superseded. Fixture `lore-static-no-id-01` (inline book). | R5-6 | `7daf6be` |
| L2-13 | done | Validator: `empty_match` (`lore.lint`, warning) for each regex trigger whose pattern passes `regex_pattern` and whose flags are a subset of `imsu` with none repeated: the pattern runs with its flags plus `u` (ECMAScript) on `""`; a match gives one lint per entry, at the first such trigger's path (`/entries/<i>/activation/triggers/<k>`), after `group_select` in the lint order. The adapter reports it in runs like the other lints. Fixture `lore-static-empty-match-01`. | R5-7 | `7daf6be` |
| L2-15 | done | Adapter: `at_depth` is always placed, whatever `placed.slots` lists (FORMAT `placed`, §5.1). Fixture `lore-outlet-02` leaves `at_depth` out of `placed`; `lore-outlet-01` keeps it listed. | — | `f77e457` |
| L2-11 | done | **The brief asked to check; rp-core did not comply**: the validator walked the whole book for reserved names and kept an entry-level `reserved_name` finding even when the book then turned out unbound, and the adapter copied it into the case diagnostics. Now an unbound book's entries are not checked (§3.1): only the book-level findings are reported, its `invalid` set is empty, and it has no decisions (R4-4 is text). Test in `check.test.ts` (a book with a schema failure outside `entries` and a reserved name in one entry). | — | `7daf6be` |
| L2-40 | done | One fallback step for the Lore adapter and the Preset assembly (`loreFallbackSlot` in `src/mors/preset/types.ts`): under `portable`, an unplaced ordinary slot's entries go to `after_character` if placed, else `before_character` if placed, else they are dropped (`unbound_slot`). Moved entries are appended after the target's own entries, slots in `LORE_SLOT_ORDER`, each with `placement {requested: own slot, status: "remapped"}`. One `lore.unbound_anchor` {`slot`, `fallback`} per unplaced slot or outlet with admitted entries, empty entries included (outlets: `slot: "named:<outlet>"`, `fallback: null`). `lore-outlet-01` lost its KNOWN pointers. Fixture `lore-outlet-02`. | R5-8 | `f77e457` (Preset side `21256c5`) |
| C3-1 | done | Adapter, `profile: "keyword"`, portable only: Lore §4.2 suppression. The §4.2 features are computed per entry; a suppressed entry leaves the engine input and stops at `eligibility`/`unsupported_condition`, with one `lore.unsupported` {ref, feature} per entry and feature, only for entries whose decision is `unsupported_condition` (a disabled or invalid entry keeps that decision). `emits` are not followed. Every slot Keyword lacks, the Author's Note and append slots included, uses the L2-40 fallback (§4.2 first exception), also with `author_note: false`. `lore-unsupported-01` left UNSUPPORTED and passes whole; fixture `lore-unsupported-02`. This also retracts the revision 2 notes' L2-14 position that the Author's Note and append slots never fall back: they do, under a profile that lacks them. | R5-9, R5-10 | `f77e457` |

The brief's other parts:
- **§1 Vendor and re-read.** Done (`8eb1aae`): the three specs, the schemas (Lore and Trace descriptions changed;
  Preset unchanged) and `tests/**` from `c9710e5` in one run of `tools/vendor-mors.ts` (no `--at` needed); the seven
  pins, the Lore schema byte copy (`src/mors/lore/schema-0.1.json`), the Trace schema hash and `VENDOR.md` follow. Then
  the new and changed fixture files from MORS `tests-rev5` with per-file `--at` (`b4e9904`).
- **§3 Fixtures.** Done on MORS `tests-rev5` (section E).
- **§4 Feedback.** This file and the Preset notes.

## B. Out-of-table sentences

The brief: "If a sentence now says something different from what rp-core does and it is not in this table, that is a
mistake in the spec: report it." Most such sentences found in this round are not mistakes: they are the editors'
answers to rp-core's own notes (Trace §1 capabilities answers L2-29, `regex_errors` answers L2-28, roll rows answer
L2-35, the portable `pass` answers L2-22 and L2-25), or they show a plain rp-core defect. Those rp-core built
(B.1). The rest are rp-core differences or tooling points that rp-core reports without a change (B.2). Real text
problems are in section D, where "spec mistake" is kept for them.

### B.1 Built

**L3-1. Trace §1: `delay`, `regex_error` and `budget_overflowed` are policy-optional.** *Built (answers L2-29).*
- *What.* Trace §1: "A policy MAY never produce `invalid`, `delay`, `window`, … `regex_error`, `budget_overflowed` …
  The producer lists the ones it does produce in `producer.capabilities`." rp-core's native producer produced all
  three but claimed only `reason.routed` and `via.regex`.
- *Where.* Trace §1; FORMAT `requires`.
- *Why it matters.* A reader may not assume an unclaimed value, and a case that `requires` one of them would lose that
  field from the comparison.
- *Proposed.* No text change.
- *rp-core now.* `TRACE_CAPABILITIES` (`src/explain/producer.ts`) = `reason.delay`, `reason.routed`,
  `reason.regex_error`, `reason.budget_overflowed`, `via.regex`, in §1's order. A guard in
  `test/explain/acceptance-mapping.test.ts` checks claimed = the policy-optional values the real runs produce (produced
  ∩ optional ⊆ claimed ⊆ produced). `reason.invalid` stays unclaimed: the native producer has no static checks.

**L3-2. Trace §2: `regex_errors` only on `regex_error` and `invalid`, without flags.** *Built (answers L2-28); and a
correction of the revision 2 notes.*
- *What.* Trace §2: "**`regex_errors`** is present only on a `regex_error` stop and on an `invalid` stop when the entry
  failed the `regex_pattern` check (MORS Lore §3.1). It lists failing patterns as written (without flags), in the
  entry's trigger order, each once, never compiler messages."
- *Where.* Trace §2; trace schema description.
- *Why it matters.* The field's meaning.
- *Proposed.* No text change; the remaining silence is L3-30.
- *rp-core now.* The native producer puts `regex_errors` only on `regex_error` stops; a native `/re/flags` key is
  listed as the text between its delimiters as written (before `\/` is unescaped), without flags, deduplicated after
  the flags go (`src/explain/map.ts`, `regexKeyPatternAsWritten`; R5-12). Portable cases list it
  only on `invalid` (the validator), as before.
- **Correction of the record.** The revision 2 notes, L2-28, said "*rp-core now.* Only on `invalid` (portable) and
  `regex_error` (native)". That was wrong for the native producer: `src/explain/map.ts` wrapped every decision that
  reached matching (fires, `chance`, `group_lost`, budget stops, `no_key_match`, …) in `withErrors`, so an entry with
  a broken key carried `regex_errors` on any of them, and `test/explain/map.test.ts` asserted it for a `key` fire. The
  portable side was right. The revision 2 note may have suggested the exclusive wording; it is true of rp-core only
  since `8eb1aae`.

**L3-3. Trace §3: a finding about a whole book carries `data.binding`.** *Built (rp-core defect).*
- *What.* Trace §3: "A finding about a whole book carries `data.binding` (a `ref` names an entry)." rp-core added
  `binding` to `import.book_setting_ignored` only; `import.field_kept` for an unknown book field and the other book
  import findings had none.
- *Where.* Trace §3 (load diagnostics).
- *Why it matters.* A reader cannot tell which book a load finding is about.
- *Proposed.* No text change.
- *rp-core now.* `src/explain/replay.ts`: every finding that came from reading a book carries `data.binding` (an
  entry-level one from the same book carries it too, which `data` allows); a card's own fields do not. The stderr
  lines are unchanged. Tests in `test/explain/replay.test.ts`.

**L3-4. Trace §2: under `portable`, the `pass` of a stop is the pass in which the entry became a candidate.** *Built
(answers L2-22 and L2-25).*
- *What.* Trace §2: "For any other stop, `pass` is the pass in which the stop was decided: under the `portable`
  policy the pass in which the entry became a candidate; under a policy that judges an entry again in later passes,
  the last pass that judged it." The adapter reported a re-judged group loser at the engine's last loop (2 where the
  text gives 0).
- *Where.* Trace §2.
- *Why it matters.* `pass` in portable cases.
- *Proposed.* No text change.
- *rp-core now.* The adapter reports `secondary_logic`, `selection` and `admission` stops at the loop of the engine's
  `candidate` (the L2-18 engine field), with the keys matched then; native cases keep the last loop. Inline tests in
  `cases.test.ts`.

**L3-5. FORMAT roll cases: `choice` rows may list `h` and `x`.** *Built (answers L2-35).*
- *What.* FORMAT `mors.lore.roll-cases`: a `choice` row "lists `u` and `winner` …, and may add `h` and `x`"; `h` and
  `x` "compare as integers". rp-core's roll test compared them for `roll` rows only, as hex strings.
- *Where.* FORMAT, roll cases.
- *Why it matters.* A listed value went unchecked.
- *Proposed.* No text change.
- *rp-core now.* `test/mors-lore/roll-vectors.test.ts` compares `h` and `x` whenever listed, as `BigInt`.

**L3-6. Lore §6 step 1: chat texts "as stored (not trimmed)", oldest first.** *Built in part; the rest reported.*
- *What.* Step 1: "take the last `depth` chat messages … oldest first, each text as stored (not trimmed)". The
  adapter trimmed every chat text, and the engine joins the messages newest first (`src/lore/scan.ts`). Neither is a
  revision 3 change (the words are older), so neither is a spec mistake.
- *Where.* Lore §6 step 1.
- *Why it matters.* A regex trigger anchored with `^`/`$` (without `m`) or spanning a line break can match
  differently; keyword matching is order-insensitive.
- *Proposed.* No text change.
- *rp-core now.* Portable cases pass the chat texts untrimmed (no vendored outcome changed; native snapshots keep the
  engine's trim). The newest-first join is the engine's own and stays: it is stated on the `chat` line of the
  adapter's header as a documented adapter difference; no vendored case depends on it.

### B.2 Reported only

**L3-7. The `window` stop under `portable`: rp-core reports it before matching.** *Reported (rp-core difference).*
`window` is now compared in every portable case (L2-33). The engine judges `delay` (and `cooldown`) before matching,
in SillyTavern's order, so an entry the window rule would remove is reported at eligibility with `window` also
when the text reports it at match: an entry whose keys never match is match/`no_key_match` by the text (it never
became a candidate), and an entry that fails `secondary` is match/`secondary_logic` (it became a candidate at step 3,
and the window is a step 4 filter, after secondary). No vendored ran case hits it (the window cases are unsupported for `max_messages`), and the
new fixtures were designed not to depend on it. Fixing it needs per-entry match knowledge in the adapter; until then
it is a known difference, named in the adapter's header.

**L3-8. `lore-timers-swipe-01` `passes`.** *Reported (rp-core difference).* The case lists `passes: 1` (step 7 on the
generation-unit timers of §6.4); rp-core reports 2, because its timers count chat messages (Annex A "Timers"), so a
different set of entries becomes a candidate in pass 0. The case is right by the text; rp-core keeps a KNOWN pointer
next to the case's existing message-unit timer pointers. `lore-recursion-unlimited-01` keeps its KNOWN `passes` (7 in
the case, 4 in rp-core: the engine's 3-loop cap, G-5).

**L3-9. The editors' checker on Lore books.** *Reported (tooling, not the spec).* `tools/checker` has no `empty_match`
lint at all: on `lore-static-empty-match-01` it reports `regex_pattern` on the echo-bell entry as the case does, but
not the `empty_match` warning on the foghorn entry, whose triggers `(?:foghorn)?` (flag `i`) and `(?:moan)*` both
match `""`. It also loops `group_select` per group, so an entry in two groups that both disagree with it gets two
findings, where §6.8 says lints are "reported the same way" as `lore.invalid`, "once per invalid entry and check". On every other new or changed book the checker agrees
with the cases (group_select on an invalid member, unknown_parent on an invalid entry, window_range once on a disabled
and invalid entry, the three schema errors of the id-less book).

## C. The readings

### C.1 The readings rp-core takes (R5-n)

Each reading is labelled `R5-n` in the code and its tests; the fixtures that rest on one say so in plain words (no
rp-core ids). None of the new or changed fixtures rests on a reading: each one is sidestepped, or coincides with the
text (R5-1 for `group_select` on an invalid member, which the text decides).

| Reading | What rp-core does | Code | Tests | Fixtures | Item |
|---|---|---|---|---|---|
| R5-1 | A group's members are every entry of a bound book whose `activation.group.names` is an array that lists the group among its string items, valid or not (an array that also holds non-string items fails `schema`, and its string items still count). The effective `select` is that of the first valid member in (binding rank, binding id, entry id) order; a group with no valid member has no effective `select` and gives no `group_select`; `group_select` goes to every member whose `select` differs, valid or not, once per entry and check; id-less members sort last. | `check.ts` | `check.test.ts` | coincides with the text in `lore-group-select-02`; the open edges are sidestepped | L3-10 |
| R5-2 | `zero_weights`: the all-zero total is over the members that are valid apart from this check. | `check.ts` | `check.test.ts` | sidestepped (`lore-static-zero-weights-01` has valid members only) | L3-11 |
| R5-3 | Portable `passes` is at most the engine's own loop count when the engine stopped recursion on a budget overflow (a stop the step 7 rule does not see). | `case.ts` (`portablePasses`) | `cases.test.ts` | sidestepped (no case overflows a budget and recurses) | rp-core only |
| R5-4 | "Has not been a candidate": an entry the engine stopped at `delay`/`cooldown` counts as a candidate only when its route matched (the engine's explain-only probe); whether it would have become one through the lore buffer in a later pass, rp-core cannot see. | `case.ts`, `src/lore/engine.ts` (`candidate`) | `test/explain/engine-fields.test.ts` (the probe) | sidestepped | rp-core only (the letter is clear) |
| R5-5 | Precedence of synthesized eligibility stops: invalid > disabled > unsupported_condition > manual_not_requested (§6.9 table order, step 3), in one table. | `case.ts` (`ELIGIBILITY_PRECEDENCE`) | `cases.test.ts` | `lore-static-disabled-invalid-01` (invalid over disabled is text) | L3-19 |
| R5-6 | Lints on an entry without a usable id carry `ref` = the binding and `index`, like its `lore.invalid`. | `check.ts` | `check.test.ts` | sidestepped (`lore-static-no-id-01` has no lint on an id-less entry) | L3-13 |
| R5-7 | `empty_match` only for a trigger whose pattern passes `regex_pattern` with flags ⊆ `imsu`, none repeated; run with its flags plus `u` on `""`; one lint per entry; profile-agnostic (a Keyword run that suppresses the entry still reports it); schema-blind (a trigger with `pattern: ""` fails `schema` and also gets `empty_match`). | `check.ts` | `check.test.ts` | `lore-static-empty-match-01` has no `empty_match` on its `regex_pattern` entry (a pattern that fails the check is never "allowed": text) | L3-15, L3-16 |
| R5-8 | "Has entries" for `lore.unbound_anchor` counts the input entries, empty ones included; an empty list counts as none. | `case.ts`, `src/mors/preset/assemble.ts` | `cases.test.ts`, `test/mors-preset/preset-rev5.test.ts` | sidestepped | L3-21 (Preset P5-5) |
| R5-9 | Under Keyword, `lore.unsupported` only for entries whose decision is `unsupported_condition`, one per entry and feature (a disabled or invalid suppressed entry gets its own decision and no `lore.unsupported`). | `case.ts` | `cases.test.ts` | sidestepped (`lore-unsupported-01`'s suppressed entries are valid and enabled) | L3-19 |
| R5-10 | Keyword with `author_note: false`: §4.2 wins; an Author's Note slot entry falls back, with `lore.unbound_anchor`. | `case.ts` | `cases.test.ts` | sidestepped (`lore-unsupported-02` keeps the note in) | L3-18 |
| R5-11 | Preset §5.4: an `at_depth` entry left out as `""` does not count as a placed depth insertion; "placed" is decided before the §8.3 budget. | `src/mors/preset/assemble.ts` | `test/mors-preset/preset-rev5.test.ts` | sidestepped | Preset P5-4 |
| R5-12 | A native `/re/flags` key in `regex_errors` is the text between its delimiters as written (before `\/` is unescaped), without flags, deduplicated. | `src/explain/map.ts` | `test/explain/map.test.ts` | — (no case lists a native `regex_errors`) | L3-30 |
| R5-13 | Under the approved `max_recursion: 0` mapping, an entry whose key is in the lore buffer of pass 1 stops at `recursion_limit` with `pass` 1, "the pass that would have run", even when the step 7 rule runs no pass 1 (so its `pass` equals `passes`). | `case.ts` (`portableDecision`) | `cases.test.ts` | sidestepped | L3-34 |

### C.2 What became of the revision 2 readings (R4-n) in the Lore and Trace code

| Reading | Now | Where it is said |
|---|---|---|
| R4-2 (fixed costs: every entry listed, else the case is invalid) | text | FORMAT `cost` ("a case that leaves one out is invalid"); Lore §8 |
| R4-4 (an unbound book takes no part) | text, and the code fixed (L2-11) | Lore §3.1, Trace §3 |
| R4-5 (parents over every id as written; `parent_cycle` per entry on a cycle) | kept as a label | the text already answered it in rp-core's view (L2-9); unchanged |
| R4-6 (one finding per entry and check) | text | Lore §3.2 ("once for the entry or the book … fails both checks") |
| R4-7 (`<binding>/#<index>`) | superseded by R5-6 and the text | Lore §3.1, FORMAT, Trace §3 (L2-8) |
| R4-8 (effective `select`: first member valid apart from `zero_weights`) | text; membership narrowed by R5-1 | Lore §3.1, §6 step 6 |
| R4-9 (`group_select` per differing member) | text | Lore §6 step 6 |
| R4-10 (disabled and invalid is `invalid`) | text | Lore §6 step 3, §6.9 |
| R4-11 (a repeated flag: `regex_pattern`, pattern in `regex_errors`) | text | Lore §6.2, §6.9; Trace §2 |
| R4-18 (`cost.left` = limit − used, unclamped) | text | Lore §6 step 8; Trace §2 |
| R4-19 (lints on valid entries only) | superseded (L2-39) | Lore §6.8 |

The comments and test titles that carried these labels now cite the section ("was R4-n"); R4-5 keeps its label.

## D. Problems in the texts

Each problem names its kind: a **spec mistake** (the text is wrong; none this round), a **contradiction** (two
sentences disagree), a **silence** (the text does not decide), **editorial** (the text decides, but a reader can
trip), or an **example or fixture mistake** (an example or a fixture disagrees with the text). Duplicates across
the reader maps, the two fixture adjudications and the reconcile were merged; the bracketed ids say where each came
from.

### D.1 Static checks and lints (§3.1, §6 step 6, §6.2, §6.8)

**L3-10. Group membership.** *Silence.* [S-8, D5-15, R5-1]
- *What.* Step 6: "the group uses the `select` of its first valid member in (binding rank, id) order, whether or not
  that member is a …"; validators warn "once for each member they can see whose `select` differs from the group's,
  with that member's ref"; §6.8: "A lint is reported whether or not the entry is invalid for another reason". A
  "first valid member" presupposes invalid members, but no sentence says who is a member. Unsaid: whether an entry
  whose own `group` object fails the schema (`select: "random"`, `names` not strings) is a member, and what `select` a
  group with no valid member has (the editors' checker falls back to the first member).
- *Where.* Lore §3.1, §6 step 6, §6.8.
- *Why it matters.* Since lints apply to invalid entries, membership decides `group_select` on invalid entries and the
  `zero_weights` total (L3-11).
- *Proposed.* "A group's members are the entries of its scope that list it in a well-formed `activation.group`,
  valid or not. A group with no valid member has no `select` and gives no `group_select`."
- *rp-core now.* As proposed (R5-1), with one more edge: a `names` array that also holds non-string items fails
  `schema`, and the entry is a member of the groups its string items name.

**L3-11. `zero_weights`: which members count toward the zero total.** *A question of intent; the letter counts
every member.* [D5-3, X-2, R5-2]
- *What.* §3.1: "every member of a group whose `select` is `weight` has weight 0, a group of one member included; all
  its members are invalid. For this check the group's `select` is that of its first member, in (binding rank, id)
  order, that is valid apart from this check (step 6)." Validity is named for the `select`, not for "every member".
  With R5-1's membership (invalid entries are members), the letter counts every member: members `a` (weight 0,
  valid) and `d` (weight 100, duplicated id) do not all have weight 0, so `a` is valid. Counting only members that
  can run, `a` would be `zero_weights`.
- *Where.* Lore §3.1.
- *Why it matters.* Whether a valid entry is invalid.
- *Proposed.* Confirm the letter ("every member, valid or not"), or, if only members that can run were meant, say
  "every member that is valid apart from this check has weight 0".
- *rp-core now.* Only members valid apart from this check count (R5-2, the lead's ruling for this revision, which
  called the point silent). That departs from the letter as R5-1 reads membership, so rp-core keeps R5-2 only as a
  question about intent and will follow the editors' answer. The editors' checker counts all members, as the letter
  does. No fixture rests on it.

**L3-12. The static `select` and the run-time `select` of a group with a member in two groups.** *Silence.* [D5-4]
- *What.* §3.1 takes the `select` of the first member "valid apart from this check"; step 6 at run time takes "its
  first valid member". Entry X in groups g1 and g2: g1 is all-zero, so X is invalid (`zero_weights`). For g2 the
  static rule still takes X's `select` (X is valid apart from `zero_weights`), the run-time rule skips X and takes the
  next member's. If X picks `order` and the next member, weight 0, picks `weight`, g2 is not `zero_weights` at load
  but is a zero-weight `weight` group at run.
- *Where.* Lore §3.1, §6 step 6.
- *Why it matters.* The group rule that runs.
- *Proposed.* "For an entry in several groups, the group's `select` at run time is the one 3.1 fixed."
- *rp-core now.* So: the adapter runs the validator's effective `select`.

**L3-13. Findings and lints on an entry without a usable id.** *Contradiction.* [S-6, D5-13, D5-14, R5-6]
- *What.* §3.1: an id-less entry "has no ref: its finding carries the binding and `data.index`", and two sentences
  later "A validator reports one `lore.invalid` per invalid entry and check, with the entry's ref." Since lints apply
  to invalid entries (§6.8), an id-less entry can carry `unknown_parent`, `group_select` or `empty_match`, yet §6.8's
  `data` column, FORMAT ("`index` for a `lore.invalid` item about an entry without a usable id … whose `ref` is then
  the binding id") and Trace §3 ("its `lore.invalid` diagnostic names it by `data.binding` and `data.index`") name
  `index` for `lore.invalid` only. Trace names the binding `data.binding`, FORMAT names it `ref`; a book-level item
  also has `ref` = the binding id, so only `index` tells them apart.
- *Where.* Lore §3.1, §6.8; FORMAT diagnostic items; Trace §3.
- *Why it matters.* The shape of every finding about such an entry.
- *Proposed.* §3.1: "… with the entry's ref (for an entry without a usable id, the binding and `data.index`); a
  `lore.lint` about such an entry is named the same way." §6.8 `data` for `lore.lint`: "`index` for an entry without a
  usable id". FORMAT: "a book-level item has no `index`".
- *rp-core now.* Lints take the `lore.invalid` shape (R5-6).

**L3-14. Trace §3: run or turn diagnostics for the id-less finding.** *Silence.* [u-trace 6]
- *What.* Trace §3 places an unbound book's findings in `run.diagnostics`; for the id-less entry it says only that
  "its `lore.invalid` diagnostic names it by `data.binding` and `data.index`".
- *Where.* Trace §3.
- *Why it matters.* Where a reader looks for it.
- *Proposed.* "… goes to `run.diagnostics`, naming it by `data.binding` and `data.index`."
- *rp-core now.* No portable traces; the native producer has no such finding.

**L3-15. `empty_match`: the flags, the count, and what "matches the empty string" means.** *Silence.* [S-7,
u-lore-static 3 and 4, R5-7]
- *What.* §6.2: "A regex trigger whose allowed pattern finds a match in the empty string (run with its flags on
  `""`) is a `lore.lint` warning, check `empty_match`." (a) The same section says "`u` always applies", but the
  parenthesis names only "its flags". (b) The condition is per trigger, the lint per entry (§6.8 "reported the same
  way"); two triggers that match `""` are one lint or two? (c) A pattern with an allowed body but repeated flags (`ii`)
  fails `regex_pattern`, and ECMAScript cannot run it at all; flags outside `imsu` are a schema failure. (d) The
  revision 2 SHOULD warned when a pattern "can match the empty string"; `""` only misses patterns that match empty
  inside a non-empty buffer but not in `""` itself: `\b`, or with flag `m` `(?<=\n)` and `^(?=\w)`, none of which
  matches `""`.
- *Where.* Lore §6.2, §6.8.
- *Why it matters.* The diagnostics multiset of a static case.
- *Proposed.* "A regex trigger whose allowed pattern (flags included) finds a match in `""` (run with its flags and `u`)
  is a `lore.lint` warning, check `empty_match`, once per entry however many of its triggers do so." And say whether
  "`""` only" is meant.
- *rp-core now.* As proposed, `""` only (R5-7).

**L3-16. `empty_match` under the Keyword profile.** *Silence.* [u-lore-static 5, R5-7]
- *What.* A Keyword engine has no regex (§4.1) and suppresses a regex entry (§4.2, `lore.unsupported`, feature
  `regex`). §6.8 has engines report lints "when it loads the books", without a profile clause.
- *Where.* Lore §4.1, §4.2, §6.8.
- *Why it matters.* Whether a Keyword run's diagnostics hold both items for one entry.
- *Proposed.* "Lints do not depend on the profile: a Keyword engine that reports lints reports `empty_match` too."
- *rp-core now.* So (R5-7): the validator is profile-agnostic.

### D.2 Profiles and slots (§4.2, §5, §5.1, FORMAT `author_note`)

**L3-17. §4.2's first exception.** *Editorial.* [D5-10 a, S-4]
- *What.* §4.2: "an engine that doesn't support a slot other than `at_depth` and `named` treats it as an unplaced
  ordinary slot (5.1): its entries go to `after_character`, else `before_character`, else are dropped, with
  `lore.unbound_anchor`". §5.1 now says "if it is placed" for both targets; this sentence does not (the "(5.1)" covers
  it). Nor does it say outright that such an entry is not suppressed and gets no `lore.unsupported` (feature `slot`);
  §6.8's "5.1; also an unsupported slot (4.2)" implies it.
- *Where.* Lore §4.2, §5.1, §6.8.
- *Why it matters.* An engine could report `lore.unsupported` for the slot as well.
- *Proposed.* "… its entries go to `after_character` if it is placed, else to `before_character` if it is placed, else
  are dropped, with `lore.unbound_anchor` and without `lore.unsupported`; the entry is not suppressed."
- *rp-core now.* So (C3-1).

**L3-18. Keyword with `author_note: false`.** *Contradiction (narrow).* [D5-10 b, O-6, u-lore-static 6, R5-10]
- *What.* §5: while the note is left out, Author's Note slot entries "are dropped with no diagnostic, and their
  decisions are `placement` stops, reason `unbound_slot`"; FORMAT `author_note`: with `false` they are dropped, "no
  fallback, no diagnostic". §4.2: a slot the engine does not support falls back with `lore.unbound_anchor`, "this
  covers the append and Author's Note slots too". Under Keyword (slots `before_character` and `after_character` only,
  §4.1) with the note left out, both apply. §6.8 leans one way: "the append slots and the Author's Note slots are
  never reported unbound because of the preset (5.1); an engine that doesn't support them at all handles them as 4.2
  says", which supports §4.2 winning. What is left is that §5 and FORMAT `author_note` state no exception for a
  profile that lacks the Author's Note slots.
- *Where.* Lore §4.2, §5; FORMAT `author_note`.
- *Why it matters.* Decisions and diagnostics of such entries.
- *Proposed.* One sentence in §4.2: "This holds whether or not the host's Author's Note is in the prompt" (or the
  reverse, "while the note is left out, §5 applies"), and the same exception in §5 and FORMAT `author_note`.
- *rp-core now.* §4.2 wins (R5-10). No fixture rests on it (`lore-unsupported-02` keeps the note in).

**L3-19. `lore.unsupported` for an entry that is also invalid or disabled.** *Silence.* [u-lore-static 7, R5-9]
- *What.* §6.9 orders the decisions (`invalid` before `disabled` before `unsupported_condition`); §4.2 says an engine
  "suppresses the entry and reports `lore.unsupported`", and §6.8 "`lore.unsupported` is reported once per run for
  each entry and feature", without saying whether an entry that never reaches the condition (invalid, disabled) is
  reported.
- *Where.* Lore §4.2, §6.8, §6.9.
- *Why it matters.* The diagnostics multiset of a Keyword case.
- *Proposed.* "`lore.unsupported` is reported for an entry whose decision is `unsupported_condition`."
- *rp-core now.* So (R5-9; precedence R5-5).

**L3-20. Append slots in the fallback order.** *Silence.* [u-lore-static 8, O-5]
- *What.* §5.1: "when several slots fall back, they are appended in the order of the Preset `LoreAnchor` list". §4.2
  now lets the append slots fall back too, but `LoreAnchor` (Preset §6) has no `personality_append` or
  `scenario_append`.
- *Where.* Lore §4.2, §5.1; Preset §6.
- *Why it matters.* The joined text when an append slot falls back with another slot.
- *Proposed.* "… in the order of the Preset `LoreAnchor` list, the append slots last (`personality_append`, then
  `scenario_append`)", or name the order rp-core uses.
- *rp-core now.* `LORE_SLOT_ORDER` (`src/mors/preset/types.ts`), which puts the append slots after the slots of
  `LoreAnchor`; no fixture has two fallen slots with an append slot.

**L3-21. "Has entries" for `lore.unbound_anchor`.** *Silence.* [R5-8, u-lore-run, Preset 7]
- *What.* §5.1: "Each unplaced slot or outlet that has entries is reported once with `lore.unbound_anchor`"; Preset
  §6.3: "each unplaced ordinary anchor or outlet that has entries". An entry whose content is empty "goes through
  every step like any other" (§5), but such entries (in the input, or `""` after the prompt transforms) are not
  joined and give no message.
- *Where.* Lore §5, §5.1, §6.8; Preset §6.3, §14.
- *Why it matters.* Whether a slot holding only empty entries is reported.
- *Proposed.* "… that has admitted entries (empty ones included)", or "… that has entries that reach a message".
- *rp-core now.* The input entries count, empty ones included (R5-8), in the adapter and the Preset assembly.

**L3-22. FORMAT `author_note: true` against Lore §4.2.** *Contradiction.* [S-3]
- *What.* FORMAT `author_note`: "With `true` they are listed under their own slot keys". The slot-key rule says "an
  entry that fell back is listed under the slot it fell into", and under a profile without Author's Note slots §4.2
  moves them.
- *Where.* FORMAT `author_note`, slot keys; Lore §4.2.
- *Why it matters.* Which `by_slot` key a Keyword case lists.
- *Proposed.* "With `true` they are listed under their own slot keys (under a profile that does not support those
  slots, Lore §4.2, under the slot they fell into)."
- *rp-core now.* Under the slot they fell into. `lore-unsupported-02` leaves those keys out.

### D.3 Activation and the Trace fields (§5, §6, Trace §1, §2)

**L3-23. The step 7 rule is structural.** *Editorial.* [u-lore-run]
- *What.* Step 7: "After a pass that activated at least one entry, another pass runs if some entry could be woken in
  it". The rule does not ask whether the lore buffer grew: a pass runs after a pass whose only activations have
  `can_trigger: false` or empty content, as long as some entry is still wakeable. `lore-namespace-01` (passes 3)
  relies on the same reading for tags.
- *Where.* Lore §6 step 7.
- *Why it matters.* `passes`; a reader may expect a pass only when there is new text.
- *Proposed.* Add "whether or not the lore buffer changed".
- *rp-core now.* The letter (L2-18).

**L3-24. `placement.status`: `bound`, `unbound`, `empty`, `disallowed`.** *Silence.* [S-1, O-2]
- *What.* Trace §1 states only `remapped` ("Placed elsewhere than requested … a slot that fell back") and `unbound`
  (Author's Note slots with the note left out: "Their `placement` has `requested` at their own slot and `status:
  "unbound"`"). The closed enum is `"bound"|"unbound"|"remapped"|"disallowed"|"dropped"|"empty"`; no sentence defines
  `bound`, the status of an `unbound_outlet` or `unbound_slot` (§5.1) entry, or when `empty` and `disallowed` apply.
  `lore-outlet-02` first listed `bound` and `unbound` (outlet) by elimination over the enum and the worked example;
  after the fixture review it lists `placement` only for its `remapped` entry (`c027827`).
- *Where.* Trace §1, §2.
- *Why it matters.* Every case that lists `placement`.
- *Proposed.* After the `dropped` bullet: "An entry placed where it asked has `status: "bound"`; an entry stopped with
  `unbound_outlet` or `unbound_slot` has `requested` at its own slot or outlet and `status: "unbound"`; an admitted
  entry with empty content has `status: "empty"`; `disallowed` goes with the `disallowed_role` stop."
- *rp-core now.* As proposed: explain's mapping, which the adapter reuses, writes `bound` for an entry placed where it
  asked, `unbound` on `unbound_outlet` and `unbound_slot` stops, `empty` for `fired_empty`; the adapter writes
  `remapped` for a fallen-back entry. No case lists the placement of an empty entry yet.

**L3-25. `matched_keys` on `exclude_recursion`.** *Silence.* [S-2, O-3]
- *What.* Trace §2: "On a match-stage stop, `matched_keys` lists the keys that did match." On `exclude_recursion` the
  key is found only in the lore buffer, which the entry may not read: did it "match"?
- *Where.* Trace §2; Lore §6.9.
- *Why it matters.* `lore-recursion-exclude-01` leaves `matched_keys` out of `keep/wall-keeper` because of it.
- *Proposed.* "On `exclude_recursion` it lists the keys that matched in the lore buffer."
- *rp-core now.* Lists them (the engine's evaluation of the lore buffer).

**L3-26. `placement.requested` for `at_depth` and Author's Note anchors.** *Silence.* [O-4]
- *What.* Whether `requested` writes the default `role` (`system`) of an `at_depth` entry that does not give one, and
  whether Author's Note anchors in `requested` carry `depth` and `role` (Trace §2: "Author's note anchors carry
  `depth` and `role` (the note's place in the chat). They are part of `at`" names only `at`).
- *Where.* Trace §2; FORMAT `decisions`.
- *Why it matters.* Whether two producers' `placement` compare equal.
- *Proposed.* "`requested` is the entry's own slot as the book gives it, with the default role written; Author's
  Note anchors in `requested` carry no `depth` or `role`."
- *rp-core now.* The entry's slot with the role written. `lore-unsupported-02` and `lore-outlet-02` leave those
  placements out.

**L3-27. `fired_empty` in `by_slot`, and `at_depth` texts with an empty entry.** *Contradiction (counted here), and a
silence.* [O-1, S-5, u-lore-run]
- *What.* FORMAT: `by_slot` and `texts` "name where entries end after Lore §5.1"; "an admitted, placed entry with empty
  content is `fired_empty`". Whether `by_slot` lists a `fired_empty` entry is not said. For an `at_depth` key, `texts`
  is "the entries' contents in slot order, joined with the joiners of Lore §5 as if they shared one message", which
  would join an empty entry (a stray joiner), while §5 says an empty entry "is not joined into its slot's text, and an
  `at_depth` entry with empty content gives no message".
- *Where.* FORMAT slot keys, `decisions`; Lore §5.
- *Why it matters.* `lore-empty-depth-01` leaves `by_slot` out for this reason.
- *Proposed.* "`by_slot` lists the entries that give text (a `fired_empty` entry is not listed)", or the reverse; and
  "For an `at_depth` key, `texts` is the contents of the entries that give a message, …".
- *rp-core now.* `by_slot` lists no `fired_empty` entry (`placeLoreRefs` leaves out empty texts); `texts` joins only
  non-empty contents.

**L3-28. The Trace result of an entry a prompt transform empties.** *Silence.* [D5-11]
- *What.* Preset §6.3 leaves out an entry whose text is `""` "after name substitution and the prompt transforms, as
  MORS Lore §5 leaves out an entry with empty content". Lore §5 gives `fired_empty` only for empty *content*; Trace §1
  `dropped` is "placed, but its text did not survive request assembly". Which one such an entry gets is not said.
- *Where.* Preset §6.3; Lore §5; Trace §1.
- *Why it matters.* Preset traces (reserved for a later Trace version) will need it.
- *Proposed.* "An entry a prompt transform empties is `fired_empty` (placement status `empty`)", or `dropped`.
- *rp-core now.* No Preset traces; nothing depends on it.

**L3-29. `cost.left` of `budget_overflowed` with two limited budgets.** *Silence.* [u-trace 8]
- *What.* Trace §2: for `budget_cut`, "the room of the budget that cut the entry (its book's or the merged one)"; for
  `budget_overflowed`, "the room when its turn came", without saying which budget when both the book's and the merged
  one have a limit.
- *Where.* Trace §2.
- *Why it matters.* `left` from a native policy with per-book budgets.
- *Proposed.* "… for `budget_overflowed`, the room of the budget that overflowed, when its turn came …".
- *rp-core now.* Not affected: rp-core's native engine has one budget, and a portable case in which that engine
  would stop at an overflow is unsupported (the engine stops after the first overflow, where portable skips the entry
  and continues, Trace §1; section F, C-1), so the adapter never writes `budget_overflowed` under `portable`.

**L3-30. `regex_errors` "as written" for a native delimited key.** *Silence.* [u-trace 2, R5-12]
- *What.* Trace §2: `regex_errors` "lists failing patterns as written (without flags)". For a native key written
  `/mi(ll/i`, is the pattern "as written" `mi(ll` or `/mi(ll/`? And for `/a\/b(/`, before or after `\/` is unescaped?
  Also unsaid: whether a broken key the policy never evaluated counts (rp-core's engine evaluates primary keys, then
  the secondary keys it reaches), and whether `matched_keys` lists such a native key by the same delimited text.
- *Where.* Trace §2.
- *Why it matters.* Comparing native traces.
- *Proposed.* "For a policy that writes regex keys as `/pattern/flags`, the pattern is the text between the
  delimiters as written."
- *rp-core now.* The text between the delimiters, before unescaping, deduplicated (R5-12); only keys the engine
  evaluated. `matched_keys` of a native decision lists the key as the book writes it (`/mi(ll/i` with its delimiters
  and flags).

**L3-34. `recursion_limit` in a pass the step 7 rule does not run.** *Silence.* [code review, R5-13]
- *What.* Step 7: an entry may become a candidate in pass p ≥ 1 "only if p is at most its effective `max_recursion`
  …; otherwise it stops at match with `recursion_limit`, `pass` p"; §6.9 and Trace §2: on `recursion_limit`, `pass`
  is "the pass that would have run", the one exception to "Every `pass` is below `passes`". The same rule runs pass
  p only if some entry "could be woken in it", and an entry whose `max_recursion` does not allow p does not count.
  So when the only entry whose key is in the lore buffer of pass 1 has `max_recursion: 0`, pass 1 does not run: is
  that entry `recursion_limit` at pass 1 (the pass that would have run, had anything been wakeable) or
  `no_key_match` (as §6.9 says of an excluded entry "in a pass that did not run")?
- *Where.* Lore §6 step 7, §6.9; Trace §2.
- *Why it matters.* The decision and `pass` of such an entry, and whether `pass` may equal `passes`.
- *Proposed.* "`recursion_limit` is reported for the pass whose lore buffer would wake the entry, whether or not
  that pass runs", or the reverse, as for `exclude_recursion`.
- *rp-core now.* `recursion_limit` at pass 1 (R5-13); `passes` stays 1.

### D.4 Examples, fixtures and the CHANGELOG

**L3-31. The Trace worked example claims no capabilities.** *Example mistake.* [D5-8]
- *What.* `examples/trace/harbor-town.json` (under `native:sillybunny@3021edcae`) has an entry with `reason:
  "budget_overflowed"`, now policy-optional, but its `producer` has no `capabilities` member, while Trace §1 says
  "The producer lists the ones it does produce in `producer.capabilities`". Otherwise the example follows the new
  field rules (`matched_keys: []` on the `constant` admission stops, no `group` on the winner, `left: 36`).
- *Where.* `examples/trace/harbor-town.json`; Trace §1.
- *Why it matters.* The example is the first thing producers copy.
- *Proposed.* Add `"capabilities": ["reason.budget_overflowed"]` (and any other optional value it uses) to its
  `producer`.
- *rp-core now.* The vendored example passes the schema test as it is.

**L3-32. The native `wi-budget` snapshot lacks its `requires`.** *Fixture mistake.* [u-trace 1]
- *What.* `tests/lore/native/sillybunny/cases/wi-budget.case.json` has a decision `world/4` with `reason:
  "budget_overflowed"` and no `requires: ["reason.budget_overflowed"]`, although FORMAT says `requires` lists the
  policy-optional values a reason uses.
- *Where.* That case; FORMAT `requires`.
- *Why it matters.* Harmless for native snapshots (they never count), but inconsistent with the rule, and a runner
  whose producer does not claim the value would compare it anyway.
- *Proposed.* Add the `requires` to that item.
- *rp-core now.* rp-core claims `reason.budget_overflowed` (L3-1), so the item compares either way. Not changed in
  `tests-rev5`: the native snapshots are copies of an upstream engine's output, and rp-core does not edit them.

**L3-33. CHANGELOG claims with no hunk.** *Editorial.* [D5-12, u-trace 7]
- *What.* Lore revision 3, "Clarified: … parents with duplicated ids": no hunk touches the parent sentences of §3.1
  (the text already answered L2-9). Trace revision 3, "Field rules for `pass`, `matched_keys`, …": no `matched_keys`
  sentence changed (only the example gained `matched_keys: []`).
- *Where.* CHANGELOG, Lore 0.1 revision 3 and Trace 0.2 revision 3.
- *Why it matters.* A reader looking for the change finds none.
- *Proposed.* "unchanged; the text already said so" for those two, or drop them.
- *rp-core now.* —

## E. The fixtures

On MORS branch `tests-rev5` (from `c9710e5`), not pushed. `d46ba50`: `tests/lore/**` (10 new books, 11 new cases, 19
edited cases, the outlet book's description, `tests/lore/README.md`) and the Lore paragraph of `tests/README.md`;
`c027827`: the review fixes (section F). No FORMAT proposal: no case needed one.

**How.** The case inputs were written first; two derivations from the Lore revision 3 and Trace revision 3 texts were
made by hand and independently, without running rp-core. Their `expect` objects were identical, member for member,
in 10 of the 11 new cases; in the eleventh they differed only in whether `budget_used` is listed (the value agreed;
left out by design, so that `budget_used` without a merged budget is shown in one case only). Both confirmed the
eleven `passes` values of the brief. One adjudication point was soft (`bound`/`unbound` placements in
`lore-outlet-02`, kept by elimination over the closed enum and the worked example; L3-24); the fixture review found
no sentence for it, so `c027827` lists `placement` in that case only for the `remapped` entry. Then rp-core ran them: all
eleven new cases passed with no difference; the only new difference was `lore-timers-swipe-01` `passes` (L3-8), a
KNOWN rp-core difference. No fixture was edited after the comparison. `python3 -I tools/validate.py` and the editors'
checker test pass on the branch.

**New cases and books (11 cases, 10 books).**
- `lore-static-empty-match-01` (book `static-empty-match.json`): `empty_match` on an entry whose triggers match `""`,
  none on an entry whose pattern fails `regex_pattern` (L2-13).
- `lore-static-disabled-invalid-01` (`static-disabled-invalid.json`): an entry both disabled and invalid is `invalid`,
  `window_range` once (L2-10).
- `lore-static-lint-invalid-01` (`static-lint-invalid.json`): `unknown_parent` on an entry that is also invalid
  (`window_range`), away from group membership (L2-39).
- `lore-group-select-02` (`group-select-invalid.json`): `group_select` on an invalid member, against "its first valid
  member's" `select` (L2-39, L2-3; decided by the text, no reading).
- `lore-recursion-exclude-01` (`recursion-exclude-wall.json`, `recursion-exclude-keep.json`): `exclude_recursion` in
  a pass that ran, whatever `max_recursion`, `passes` 2 (L2-19).
- `lore-recursion-exclude-02` (`recursion-exclude-reef.json`): `no_key_match` when the pass never runs, `passes` 1
  (L2-19, L2-18).
- `lore-unsupported-02` (`unsupported-note-slots.json`): Author's Note slots under Keyword fall back (C3-1), with the
  note in.
- `lore-outlet-02` (`outlet.json`): a fallen-back entry's `placement` (`remapped`, `requested` at its own slot),
  `at_depth` left out of `placed` and still placed, an unplaced outlet (L2-40, L2-15).
- `lore-budget-fraction-02` (`budget-fraction-dark.json`): `context_fraction` 0.29 of 100 is 28 (L2-41).
- `lore-empty-depth-01` (`empty-depth.json`): empty entries, an empty `at_depth` entry among them (no message), and
  `budget_used` without a merged budget.
- `lore-static-no-id-01` (inline book): entries without a usable id: no decision, `ref` = the binding and `index`
  (L2-8).

**Cases changed (19; no outcome change).** `passes` listed on the eleven cases of the brief (`lore-group-multi-01`,
`-order-01`, `-score-01`, `-weight-01`, `lore-outlet-01`, `lore-probability-01`, `lore-static-regex-01`,
`lore-static-zero-weights-01`, `lore-timers-swipe-01` → 1; `lore-timers-swipe-02` → 2; `lore-namespace-01` → 3) and
their readings dropped; `lore-group-select-01` lists `ref: "town/bell-watch"`; `lore-static-regex-02` dropped its two
`regex_errors` readings; `requires` on `reason.window`, `reason.greeting` and `reason.manual_not_requested` dropped in
five cases (the `via.*` ones kept); `lore-recursion-unlimited-01` keeps `passes` 7 without its reading (revision 3
rules out 6); `lore-outlet-01` keeps `at_depth` listed. `roll-vectors.json` is unchanged.

**In rp-core (`b4e9904`).** Re-vendored with per-file `--at` (42 Lore files from `d46ba50`, and `tests/README.md`
from `004a020`; the commit message of `b4e9904` says 43 and 22, which counts `tests/README.md` twice). 54 portable
cases: 23 pass whole (the 8 of revision 2, `lore-candidates-01`, `lore-outlet-01`, `lore-recursion-0-01`,
`lore-unsupported-01` and all 11 new cases); 10 run with known differences (62 pointers in 13 groups, each with its
reason); 21 are unsupported (`lore-unsupported-01` left the list; `lore-names-01` joined it after the code review,
section F, C-1). The five native snapshots: four pass whole,
`sillybunny-wi-keys-01` differs only by G-4. `check.test.ts` pins the validator's findings on the four new books
with findings.

**Not covered by a fixture.** R5-2, R5-3, R5-4, R5-6, R5-8, R5-9, R5-10, R5-13 (sidestepped by design; rp-core unit
tests only); L3-7 (the window order); `woken_by` (a SHOULD, listed nowhere). Possible later cases: two fallen slots with an
append slot under Keyword (L3-20, once the order is said), Keyword with `author_note: false` (L3-18, once decided),
the placement of an empty entry (L3-24, L3-27).

## F. The three reviews

Three read-only reviews checked this work after `fe1eccd` / `d46ba50` / `004a020`: one of the code, one of the
fixtures, one of these notes and the docs. Each finding was checked before it was acted on; the fixes are in one
rp-core commit on top of `fe1eccd` and in MORS `c027827`. Nothing here changes an expectation the text decides.

**Code (C-n).**
- **C-1. Portable cases produced `budget_overflowed`.** Held. The engine stops the budget walk at the first entry that
  does not fit; Trace §1 says the portable policy "skips an entry that does not fit and continues", so a later entry
  that would fit is admitted there and never in the engine. Relabelling would hide an outcome difference, so a
  portable case in which the engine overflows is now unsupported (`portableUnsupported` in `case.ts`). `lore-names-01`
  moved from KNOWN (11 pointers) to UNSUPPORTED; L3-29's "rp-core now" is corrected. Native snapshots still report
  `budget_overflowed`.
- **C-2. Wrong `matched_keys` when `pass` moved back to the candidate pass.** Held. The engine's later look included
  the lore buffer, so a secondary failure listed keys found only there. The explain-only engine field is now
  `LoreVerdict.candidate` = {loop, why, matched} (still the one labelled D-290 field, renamed from `candidateLoop`), and
  every decision whose `pass` moves to the candidate pass takes the keys matched then (Trace §2: "On a match-stage
  stop, `matched_keys` lists the keys that did match"; §6.9 the pass where it became a candidate).
- **C-3. A secondary failure later hit by the recursion-limit probe was `recursion_limit`.** Held. §6 step 7: "an entry
  removed at steps 4–6 is not reconsidered". Any match-stage verdict of an entry whose first candidacy was a secondary
  failure is now `secondary_logic` at that pass, with that pass's keys.
- **C-4. An empty entry nothing takes was `fired_empty`.** Held. FORMAT: "an admitted, placed entry with empty content
  is `fired_empty`"; §5: an entry whose content is empty "goes through every step like any other". Under `portable`
  an empty entry in a dropped slot, in the Author's Note slots while the note is left out, or in an unsent outlet now
  stops at placement (`unbound_slot` / `unbound_outlet`, placement status `unbound`, `cost` kept). Native snapshots
  keep the producer's `fired_empty` (assemble never lists an empty entry as unsent).
- **C-5. The engine's re-judgement could change an outcome.** Held. An entry removed at steps 4–6 (a secondary failure,
  a group loser) that the engine judges again and lets pass in a later loop (activated, or stopped at chance or the
  budget) makes a portable case unsupported; the adapter header lists it, and also the remaining known difference (a
  group loser drawn again before its group has an admitted winner, that loses again, keeps its first pass, but the
  second draw happened). No vendored case was affected.
- **C-6. A second change under `src/lore/**`.** Held. `regexKeyPatternAsWritten` moved from `src/lore/keys.ts` to
  `src/explain/map.ts` (not exported); `src/lore/**` differs from `main` only by the labelled field and its probe.
- **C-7. `empty_match` on a trigger the schema rejects.** Held as a wording point; no behaviour change. R5-7 now says
  the check is schema-blind: a trigger with `pattern: ""` fails `schema` and, since lints apply to invalid entries
  (§6.8), also gets `empty_match`. Pinned in `check.test.ts`.
- **C-8. Two readings not stated.** Held. (1) The max_recursion 0 relabel in a pass the rule does not run is now
  reading R5-13 (L3-34), pinned in `cases.test.ts`. (2) R5-1 now says a `names` array with non-string items fails
  `schema` and its string items still make the entry a member; pinned in `check.test.ts`.

**Fixtures.** LOW-1 (`lore-outlet-02` relied on `bound`/`unbound`, which no sentence defines) held: `c027827` lists
`placement` only for `sample-line` (`remapped`, which Trace §1 defines) and says why in the description (L3-24).
INFO-1 (README pins 8-hex prefixes) dismissed: that is the README's house style since revision 3, and the full hashes
are pinned in rp-core's `vendor.test.ts`. INFO-2 (stale "(a reading)" annotations in `tide-profiles-04`, `-05`, `-08`
and one Logic row note) fixed in `c027827`: each now cites the §13 or §7.5 sentence that settles it. INFO-3 (no
`empty_match` in the editors' checker) is L3-9. INFO-4 (the `b4e9904` message counts) is corrected in section E; the
commit message stays (commits are not rewritten). INFO-5 (trailer order) needs nothing.

**These notes and the docs.** All thirteen findings held and are fixed in place: the L2-11 wording (the brief asked to
check, it did not say "already so"; and P4-15 was "confirm"), the L2-18 row (six of the eleven cases run and agree,
one differs, four are unsupported), the counts (19 Lore and 16 Preset cases edited, 21 Preset files plus
`tests/README.md`), L3-11 (the letter, with R5-1's membership, counts every member; R5-2 is a question of intent),
L3-18 (§6.8's sentence), L3-15(d) (`^` with `m` does match `""`; `(?<=\n)` and `^(?=\w)` do not), the R5-4 and R5-5
labels in code and tests, L3-6, L3-7, L3-2, the D-311 commits (`7daf6be` for the untrimmed chat, `f77e457` for the
candidate pass), the USER-GUIDE Preset counts, and the nits (L3-21's quote, L3-27's kind, the explain-v02 mark, the
rev2 pointer, L3-30, L3-9, the stale revision label in `cases.test.ts`, L3-31/L3-32 as example and fixture mistakes,
the MORS README sentence now scoped to portable cases).
