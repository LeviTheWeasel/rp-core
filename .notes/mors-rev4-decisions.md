# MORS Lore 0.1 rev 2, Preset 0.1 rev 4, Trace 0.2 rev 2 in rp-core: the lead's decisions (D-300…D-305)

Status: lead's rulings for branch `mors-rev4` (rp-core) and branch `tests-rev4` (MORS), 2026-12-23, short form. Target
MORS `main` `ff1831c` (spec commit `5a435d8`; Lore spec sha256 `ce9d6b8c…`, Lore schema `341b2da5…`, Preset spec
`61636f28…`, Preset schema `d5214919…`, Trace spec `f277025c…`, Trace schema `ac5b7001…`, FORMAT `0effd667…`). In
ARCHITECTURE: revision 26, §10.7, §10.8, D-300…D-305, question 35. The feedback is `feedback/lore-0.1-rev2-notes.md`
(Lore and Trace) and `feedback/preset-0.1-rev4-notes.md` (Preset); readings are labelled `R4-n` in code and tests.

**Superseded in part (rev5, 2026-12-23):** `.notes/mors-rev5-decisions.md` (D-307…D-313) supersedes R4-7, R4-19,
`floorProduct` and the "Reported only" list below; R4-16 and the other readings the revision 5 texts state are text
now (R4-5 keeps its label). The marks below say which.

**Rulings note.** The rulings were written before building, from six reader maps (Lore static, Lore run, Preset,
Trace, the whole diff, fixtures) and a critic's pass over them, whose corrections won where they disagreed (the
product walk must fold a closed group into its parent; re2js is not a stand-in for the product rule because it drops
`x{0}`; a literal `matches()` pattern is already portability-checked; invalid entries are taken out of the engine
input, not relabelled afterwards). Inputs kept outside the repository; this file is their short form.

- **D-300. The rule and the scope.** Explicit text wins; where it is silent or contradictory, rp-core takes a
  labelled reading (code comment + test + feedback item, `R4-1`…`R4-18`), and fixtures sidestep the point or carry a
  `reading`. Every row of the brief's three tables is built. Outside the tables, a changed sentence that differs from
  rp-core is implemented when it answers one of rp-core's own notes (the CHANGELOG "Decided"/"Settled"/"Clarified"
  lists) or is a plain rp-core defect: Lore §6.8 levels (D4-2), Preset §13 "does not parse adds nothing" (D4-4,
  R4-1: a parser syntax error, not a static-rule error), `trim: [""]` via the schema (D4-5), the adapter's merged
  `context_fraction` budget (D4-11), unlisted fixed costs make a case invalid (D4-3, R4-2: "needs" read statically),
  empty entries not joined (Lore §5, R4-3), `pass: 0` on `no_key_match` in the native producer (D4-1). Reported only:
  keyword-profile §4.2 suppression in the adapter, `regex_errors` exclusivity, the info-level
  `transform.not_portable` path, the `state.replay` path, Lore §4.2 against §5.1/§6.8 for append and Author's Note
  slots (rp-core follows §5.1/§6.8), the empty-match SHOULD lint (no warning), `pass` of `secondary_logic` /
  `regex_error` under native policies, FORMAT `budget_used` vs Trace `budget.used`, `at_depth` as an ordinary slot,
  `exclude_recursion` vs `recursion_limit`, "could be woken", `budget.limit` without tokens, which history the lore
  chat is, policy-optional vs required under `portable`. *[Superseded by D-307 (rev5): the revision 3/5 texts decide
  every item of this list; rp-core now builds the keyword suppression, `regex_errors` exclusivity, the `profile`
  path, the `state.replay` path, the Keyword slot fallback, the `empty_match` lint, the `at_depth` rule, exclude vs
  limit, "could be woken" and the portable claims; the rest is reported again in the rev5 notes.]*
  **Engine boundary (D-290, exception).** The ST-mode lore engine keeps its behaviour and its tests unchanged. One
  reporting-only field was added, labelled "explain-only detail (D-290 exception, rev4)": the verdict's `room`
  (limit − used, unclamped) for Trace `cost.left`. `matched_keys` is computed in `src/explain/map.ts`.
- **D-301. Lore validator and case adapter.** New library `src/mors/lore/check.ts` (no CLI): the Lore schema (byte
  copy `schema-0.1.json`, run by the shared interpreter, which gained `maximum` and `default`; `schema.test.ts`
  checks the keyword set against the union of both schemas), §3.1 checks, §3.2 reserved names, §6.8 lints, regex
  triggers through the `matches()` rules and the shared product helper. Readings: R4-4 (an unbound book takes no part,
  no decisions), R4-5 (parents over every id as written; `parent_cycle` per entry on a cycle), R4-6 (one finding per
  entry and check), R4-7 (`<binding>/#<index>`; *superseded by L2-8 and R5-6, rev5*), R4-8 (effective select: first member valid apart from
  `zero_weights`), R4-9 (`group_select` per differing member), R4-10 (disabled + invalid = invalid), R4-11 (a repeated
  flag fails `regex_pattern`, the pattern in `regex_errors`). The adapter runs it for `portable` cases only, before
  mapping: unbound books leave; invalid entries leave the engine input and get `{stopped, eligibility, invalid}` (+
  `regex_errors`), no pass/matched_keys/via/cost; groups run on the effective select; LS-64 sticky reinjections;
  LS-50 defaults; Author's Note entries dropped with the note are `unbound_slot`, status `unbound`, `requested` at
  their slot, no diagnostic; every diagnostic carries `level`; `PORTABLE_CAPABILITIES` claims
  `reason.unsupported_condition`. LS-18, LS-63, LS-12, LS-24, LS-40, LS-2: no behaviour change.
- **D-302. Preset rows.** `block.override_ignored` at `/blocks/<i>/override` on each history-source block that
  carries override, load only (R4-12); the §4.1 multi-select `logic.type` lint at the operator, either order,
  informative `data.check: "multi_select_equality"`, multi-select by declared max (R4-13); `merge` null on either side
  = `{}`, null into null `{}` (R4-14); the D-RE2 product rule in `repeatCountError` with the critic's fix (a closed
  group's value reaches its parent), unbraced quantifiers transparent, `{0}` counts as 1, single-number check first,
  one error per literal (R4-15), literal → `logic.parse`, computed → `false` + `logic.type`; `size` on the output form
  (D-5); a find made only of tags whose output tags all give "" does nothing, replace tags not evaluated, not applied
  (R4-16, the text, narrower than the brief; *rev5: §10.2/§10.3 state it, P4-11*); load-time `block.depth_without_history` needs a valid history block,
  once per block, a switch once, invalid depth blocks count (R4-17); end-of-input positions ignore trailing whitespace
  (P3-11); a continue's stored/display read `state_after` (P3-3); E1–E3 typed, accepted, preserved, never change the
  messages; P63-12: drop set before the prompt transforms, dropped entries not transformed, `lore:<index>` refs keep
  the full-list index. Relabels where the text now decides (P3-1, P3-28, P3-16/P3-18, D-4, P3-31, R3-17, §7.7, §7.8);
  every R3-n reading is settled by revision 4.
- **D-303. Trace.** T1: eligibility reason `invalid` (types, words, glyph; NEVER_PRODUCED for the native producer).
  T2: the native producer counts messages; no portable wording (rp-core produces no portable traces). Fields: `pass`
  from 0, 0 on `no_key_match`; `matched_keys` = primary keys that matched, once each; `woken_by`, bare `group.name`,
  `budget.used` with `limit: null` verified by tests; `cost.left` = limit − used, unclamped (R4-18), so the
  USER-GUIDE examples read one higher and a negative left reads "the budget was already N over".
- **D-304. Vendoring and fixtures.** `tools/vendor-mors.ts` now lists `spec/trace/0.2/spec.md`,
  `schemas/trace/0.2/schema.json` and `examples/trace/harbor-town.json`; the explain tests read them; the hand copies
  in `test/fixtures/standards/` are gone. **Supersedes D-299's "Trace stays unvendored".** Base `ff1831c` in one run,
  then per-file `--at` from MORS `tests-rev4` (`176f551` Lore: 3 new cases, 3 new books, all 40 existing cases and the
  roll table changed, two rows replaced by `lgroup` rows; `f261c4d` Preset: 13 new cases, 24 changed, 21 Logic rows,
  625 → 646). Expectations derived from the text twice and independently, adjudicated, then compared with rp-core:
  nothing for the text to settle. No FORMAT proposal. Preset `KNOWN`/`KNOWN_STALE` empty; Lore: 8 portable cases pass
  whole, 14 with KNOWN pointers (80 in 16 groups), 21 unsupported.
- **D-305. Feedback and docs.** `feedback/lore-0.1-rev2-notes.md` (A Lore table, B Trace table, C out-of-table, D
  readings, the two editorial points and problems `L2-n`, E fixtures) and `feedback/preset-0.1-rev4-notes.md` (A
  table, B out-of-table, C readings `R4-n` and problems `P4-n`, D fixtures); a pointer line on top of the two notes they
  answer. ARCHITECTURE revision 26; USER-GUIDE (feedback links, what works, the `left` wording). One sweep of the
  labels revision 4 settles (R3-n readings, "FORMAT proposal", "rp-core reading P63-5", stale "vendored at" headers).
- **D-306. Review fixes (three reviews of the branch: code, fixtures, feedback).** Code: a portable Lore regex
  trigger reaches the engine as `translatePattern`'s RE2 form (ECMAScript meaning: `\s`, `.`, `\u{…}`, `[^]`; `s`
  folded in; `^`/`$` under `m` → unsupported), translatePattern gained flags for it; R4-1 narrowed to syntax errors:
  the parser marks the §7.8 rule errors (`rule: true`), so a unit with only those still counts toward the profiles;
  case decisions keep `placement.requested` as the entry's own slot and drop the delivery index (D4-16); portable
  `delay` stops are reported as `window`, `PORTABLE_CAPABILITIES` claims `reason.window` (D4-15); a merged
  `context_fraction` room takes the decimal product (`floorProduct`, L2-41; *superseded by rev5: the IEEE-754 double
  product, `floorProduct` removed, D-308*); budget words explain an exact-fit cut;
  lints only on valid entries (new reading R4-19, L2-39; *superseded by rev5: lints on invalid entries too, D-308*); comments for R4-11 (`gg`) and the sources reason; the
  VENDOR.md template copies the Lore schema too. Fixtures (MORS `bc34d6a`): settled readings moved into
  descriptions, `lore-unsupported-01` without `requires`, the passes reading's other outcome, the roll row's seed
  note, a control in `brine-dropped-01`; re-vendored per file. Notes: D4-7 of the Preset notes is D4-14 (the Lore
  notes keep D4-7 for LS-36); L2-14, -15, -31, -32 corrected; L2-5, -9, -20, -22, -24 marked editorial; D4-13 and the
  strict schema (D4-17) under "accepted"; L2-39…L2-41 added. Dismissed: "wharf-lore-slots-01" in `wharf-note-off-01`
  is that case's id (the file name has no `-01`).
