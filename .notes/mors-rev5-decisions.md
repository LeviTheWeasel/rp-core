# MORS Lore 0.1 rev 3, Preset 0.1 rev 5, Trace 0.2 rev 3 in rp-core: the lead's decisions (D-307…D-314)

Status: lead's rulings for branch `mors-rev5` (rp-core, from `main` `5f9e1a5`) and branch `tests-rev5` (MORS, from
`c9710e5`), 2026-12-23, short form. Target MORS `main` `c9710e5` (spec commit `d883254`; Lore spec sha256
`a4e64e55…`, Lore schema `e7057998…`, Preset spec `bdb63f64…`, Preset schema `d5214919…`, Trace spec `79618a66…`,
Trace schema `a3aeaca0…`, FORMAT `f9bc52da…`). In ARCHITECTURE: revision 27, §10.7, §10.8, §12, §14, D-307…D-314,
question 36. The feedback is `feedback/lore-0.1-rev3-notes.md` (Lore and Trace, items `L3-n`) and
`feedback/preset-0.1-rev5-notes.md` (Preset, items `P5-n`); readings are labelled `R5-n` in code and tests. The
previous round is `.notes/mors-rev4-decisions.md` (D-300…D-306, readings `R4-n`).

> **Superseded in part (2026-12-24):** Lore 0.1 revision 4, Preset 0.1 revision 6 and Trace 0.2 revision 4 (MORS `08fc454`) settled most of the readings below; see `.notes/mors-rev6-decisions.md` (D-315…D-321). R5-2 and R5-10 are superseded, R5-3 is dropped, R5-13 is half text, R5-4 is kept, and the rest are text. D-314's overflow rule covered only entries the engine skipped after an overflow, not the overflowing entry itself (corrected in D-319).

**Rulings note.** The rulings were written before building, from six reader maps (Lore static, Lore run, Preset,
Trace, the whole diff, fixtures) and a critic's pass over them, whose corrections won where they disagreed (on
`regex_errors` the Trace map was right and the diff map wrong: rp-core's native producer put the field on every
decision that reached matching; the brief asked to check L2-11 and rp-core did not comply; one more test broke with P4-2; the fallback must follow
`LORE_SLOT_ORDER`; one engine field serves L2-18, L2-19 and the portable `pass`). Inputs kept outside the repository;
this file is their short form.

## The rulings

- **Repos and identities (unchanged).** rp-core commits as in earlier rounds (`-s`, the Co-Authored-By line); MORS
  commits with its own contributor identity and never name an engine. Explicit-path staging, no pushes, one full suite
  at a time with `TMPDIR` under the home cache; the disk is nearly full, so no installs and no big files. Original
  material only in fixtures; neutral wording about MORS; no executable code in presets; no personal names, e-mails or
  absolute local paths in tracked files.
- **Scope.** Explicit text wins; where it is silent or contradictory, rp-core takes a labelled reading (code comment +
  test + feedback item, `R5-n`), and fixtures sidestep the point or carry a `reading`. Every row of the brief's table
  is built, or confirmed with a test where rp-core already did it. Out-of-table sentences that differ from rp-core are
  built when they answer one of rp-core's own notes or are a plain rp-core defect, otherwise reported; the notes call
  the first "built" and keep "spec mistake" for real text problems.
- **Readings.** R5-1 group membership (every entry whose well-formed `group.names` lists the group, valid or not;
  effective select = first valid member's; no valid member, no `group_select`). R5-2 `zero_weights` total over members
  valid apart from the check (*superseded by Lore rev 4 §3.1, L3-11: every member, valid or not; D-319*). R5-3 portable `passes` capped at the engine's loops after a budget overflow (*dropped at rev 6: it hid an outcome difference; replaced by an unsupported rule, D-319*). R5-4 a
  `delay`/`cooldown` stop is a candidate only when its route matched. R5-5 eligibility precedence invalid > disabled >
  unsupported_condition > manual_not_requested, one table. R5-6 lints on an id-less entry: `ref` = binding + `index`.
  R5-7 `empty_match` only for patterns that pass `regex_pattern`, flags ⊆ imsu unrepeated, run with `u` on `""`, one
  per entry, profile-agnostic. R5-8 "has entries" counts input entries, empty ones included. R5-9 `lore.unsupported`
  only for `unsupported_condition` decisions. R5-10 Keyword + `author_note: false`: §4.2 wins (*superseded by Lore rev 4 §4.2, L3-18: dropped in every profile; D-319*). R5-11 an empty
  `at_depth` entry is not a placed depth insertion; decided before the §8.3 budget. R5-12 native `/re/flags` key in
  `regex_errors`: the text between the delimiters as written, without flags, deduplicated. R5-13 (added after the code
  review, D-314): under the max_recursion 0 mapping, `recursion_limit` at the pass that would have run even when the
  step 7 rule runs no such pass.
  *Rev 6 (D-315…D-321):* text now: R5-1, R5-5, R5-6, R5-7 (apart from non-string flags, R6-13), R5-8 ("admitted"
  for "input"), R5-9, R5-11, R5-12; half text: R5-13; kept: R5-4; superseded: R5-2, R5-10; dropped: R5-3.
- **Superseded.** R4-7 (`<binding>/#<index>`, by L2-8 and R5-6), R4-19 (lints on valid entries only, by L2-39),
  `floorProduct` (the decimal snap, by L2-41), R4-16 (now text, P4-11), and the rev4 "reported only" list (each item
  now decided by the text and built, or reported again in the rev5 notes). R4-2, R4-4, R4-6, R4-8, R4-9, R4-10,
  R4-11, R4-18 and the Preset R4-1, R4-3, R4-12 … R4-17 are text now; R4-5 keeps its label.
- **Fixtures.** Derived from the text first: design inputs, two blind derivations, adjudication by the text, then the
  comparison with rp-core; never bend a fixture to rp-core where the text decides.

## Decisions

- **D-307. The rule, the scope and the engine boundary.** As the rulings above. Built outside the table: native
  `TRACE_CAPABILITIES` claims `reason.delay`, `reason.regex_error`, `reason.budget_overflowed` (guard: produced ∩
  optional ⊆ claimed ⊆ produced); `regex_errors` only on `regex_error` (native) and `invalid` (portable) stops, R5-12;
  `data.binding` on book-level load findings; FORMAT `pos` member-wise with `offset`; FORMAT `no_match` on captures
  that did not run; roll rows compare `h`/`x` whenever listed (BigInt); portable chat texts untrimmed; the portable
  `pass` is the pass of candidacy (T3-7). Reported only: R5-2, the static vs run-time select (D5-4), the worked
  example without `capabilities`, R5-11, R5-10, the transform-emptied entry's Trace result, CHANGELOG claims with no
  hunk, §3.1's "with the entry's ref", group membership, `fired_empty` in `by_slot`, placement `empty`, `matched_keys`
  on `exclude_recursion`, `requested` roles, the append-slot order, FORMAT `pos` wording, the stale README and
  readings (fixed in the fixtures), the `empty_match` silences, `cost.left` of `budget_overflowed` with two budgets,
  the native `wi-budget` snapshot without `requires`, the checker's per-group `group_select` and missing
  `empty_match`, the ST-order `window` misreport and the newest-first chat join (rp-core differences).
  **Engine boundary (D-290, second exception).** One more reporting-only verdict field, labelled "explain-only detail
  (D-290 exception, rev5)": `LoreVerdict.candidate`, the entry's first candidacy: loop, `why` and matched keys (an
  explain-only probe for `delay`/`cooldown` stops; renamed from `candidateLoop` and given the keys in D-314). It decides nothing; `test/explain/engine-fields.test.ts` runs every
  scenario with and without explain and finds the same outcomes.
- **D-308. Lore static rows.** L2-39: lints on invalid entries too; R5-1, R5-2; `LoreGroupInfo.members` (what the
  adapter runs) stays valid-only; id-less members sort last. L2-41: `Math.floor` of the IEEE-754 product, `floorProduct`
  removed, the inline test shows 28 through `cost.left`. L2-8: no decision for an id-less entry, `ref` = binding +
  `index`, R5-6. L2-13: `empty_match` at the trigger's path, after `group_select` in the lint order, R5-7. L2-11: an
  unbound book's entries are not checked (the entry `reserved_name` leak fixed; the brief asked to check, and rp-core
  did not comply).
  L2-3, L2-10 confirmed with tests. D5-7: portable chat texts are not trimmed. Commit `7daf6be`.
- **D-309. Lore run rows.** L2-18: portable `passes` by the step 7 rule in the adapter (`portablePasses`), R5-3, R5-4;
  native keeps the engine count; `lore-timers-swipe-01` `passes` is a KNOWN difference (message-unit timers). T3-7:
  stops after candidacy report the candidacy pass. L2-33: `PORTABLE_REQUIRED` always claimed, `manual_not_requested`
  produced, `ELIGIBILITY_PRECEDENCE` (R5-5); the ST-order `window` misreport stays a known difference. L2-36
  confirmed. L2-19: `exclude_recursion` in a pass that did not run → `no_key_match` pass 0; a relabelled secondary
  failure stays `secondary_logic`; the approved portable-only `max_recursion: 0` mapping (book recursive, entry
  excluded, stop `recursion_limit`), native untouched. L2-15: `at_depth` always placed. L2-40 + C3-1: one fallback
  step (`loreFallbackSlot`, shared with the Preset assembly; `LORE_SLOT_ORDER`), `remapped` placements,
  `lore.unbound_anchor` {slot, fallback} per slot/outlet with admitted entries (R5-8); Keyword suppression with
  `unsupported_condition` and `lore.unsupported` per entry and feature (R5-9), every slot Keyword lacks falls back
  (R5-10). KNOWN `lore-candidates-01`, `lore-outlet-01`, `lore-recursion-0-01` and UNSUPPORTED `lore-unsupported-01`
  gone. Commit `f77e457`.
- **D-310. Preset rows.** P4-5: the run form only without a valid history block and with a placed depth insertion;
  `history_not_run` gone; R5-11. P4-2: run-form `data` {slot, fallback} (`named:<outlet>` for outlets; `entries`
  informative), `NORMATIVE_DATA` lists them, load form at `/blocks`. P4-15: an empty or transform-emptied `at_depth`
  entry gives no message (the brief's "confirm" held for joined slots only). P4-11, P4-12 confirmed with tests and
  relabelled. Commit `21256c5`.
- **D-311. Trace and FORMAT (out of the table).** As listed in D-307; the `pos.offset` comparison reverses the rev 25
  runner decision (D-277 "rev 3" note, D-297: `offset` was rp-core's own member). Commits `8eb1aae` (capabilities,
  `regex_errors`, `data.binding`, `pos`, `no_match`, roll rows), `7daf6be` (the untrimmed chat, D5-7) and `f77e457`
  (the portable candidacy `pass`, T3-7).
- **D-312. Vendoring and fixtures.** Base `c9710e5` in one run of `tools/vendor-mors.ts` (`8eb1aae`); then per-file
  `--at` from MORS `tests-rev5` (`d46ba50` Lore: 11 new cases, 10 new books, 19 cases edited; `004a020` Preset: 4 new
  cases, 16 edited, two Logic rows' readings dropped, `tests/README.md`), `b4e9904`. Expectations derived twice,
  adjudicated, then compared with rp-core: nothing for the text to settle, no fixture bent, no rp-core code changed in
  that step. No FORMAT proposal. Preset: 68 cases, 646 Logic rows, `KNOWN`/`KNOWN_STALE` empty. Lore: 54 portable
  cases, 23 pass whole, 10 with KNOWN pointers (62 in 13 groups), 21 unsupported (after D-314; 11, 73 in 14 and 20
  before); 5 native snapshots, 4 whole, 1 with G-4.
- **D-313. Feedback and docs.** `feedback/lore-0.1-rev3-notes.md` (A table rows, B out-of-table built/reported, C
  readings and the fate of R4-n, D problems `L3-n`, E fixtures; corrects the rev2 note L2-28's "rp-core now") and
  `feedback/preset-0.1-rev5-notes.md` (A, B, C, D problems `P5-n`, E); pointer lines on top of the rev2/rev4 notes.
  ARCHITECTURE revision 27; USER-GUIDE counts and feedback links; superseded marks in `.notes/mors-rev4-decisions.md`
  and `.notes/explain-v02-decisions.md`. One sweep of the labels rev 5 settles (R4-n now text, "vendored at ff1831c,
  revision 4" headers).
- **D-314. Review fixes.** *(Rev 6, D-319: the overflow rule below covered only entries the engine skipped after the
  overflow, not the overflowing entry itself; any budget cut while another pass could run is now unsupported too.)*
  Three read-only reviews (code, fixtures, notes); every finding checked first. Code: a
  portable case in which the engine stops the budget walk at an overflow is unsupported (Trace §1: portable skips and
  continues; `lore-names-01` moved from KNOWN to UNSUPPORTED); the engine field became `candidate` {loop, why,
  matched}, so a decision moved to its candidate pass lists the keys matched then; any match-stage verdict of an entry
  whose first candidacy was a secondary failure is `secondary_logic` at that pass (§6 step 7, also after the
  recursion-limit probe); an entry removed at steps 4–6 that the engine re-judges and lets pass makes a portable case
  unsupported; a portable empty entry nothing takes stops at placement instead of `fired_empty` (native unchanged);
  `regexKeyPatternAsWritten` moved out of `src/lore/**` into `src/explain/map.ts`; R5-7 says it is schema-blind
  (`pattern: ""`); R5-1 states the non-string `names` edge; R5-13 is new; R5-4 and R5-5 labelled in their tests.
  Fixtures (MORS `c027827`, re-vendored): `lore-outlet-02` lists `placement` only where the text defines the status;
  stale "(a reading)" annotations in three Preset cases and one Logic row note cite the settling sentence; the README
  scopes "no Lore case carries a reading" to portable cases. Notes and docs: the thirteen notes findings (section F of
  the Lore notes).
