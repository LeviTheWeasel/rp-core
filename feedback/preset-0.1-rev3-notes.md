# MORS Preset 0.1, revision 3: notes from rp-core

> **Superseded in part:** revision 4 of 2026-12-23 (MORS ff1831c) answered this report; what rp-core did about it, and what is still open in the revised text, is in [`preset-0.1-rev4-notes.md`](preset-0.1-rev4-notes.md). This report is kept as it was written.

rp-core, 23.12.2026. These notes answer the editors' brief for revision 3 of MORS Preset 0.1, which answers
rp-core's notes on revision 2 (`feedback/preset-0.1-rev2-notes.md`, which stays as the editors triaged it). The
target is MORS-RP/mors `main` at `ca59428`: spec `spec/preset/0.1/spec.md`, sha256 `0c803aa7…`; schema
`schemas/preset/0.1/schema.json`, sha256 `ae336348…`. The brief names `f3cf120`; both files are byte-identical
there and at `ca59428` (the hashes are the brief's), so the difference only shows in `VENDOR.md` labels.

The work was done in this order: the whole spec and schema diff (from `01fa16b`) was read against rp-core, the
brief's table row by row and every other changed sentence; rp-core was changed for every table row and for four
sentences outside the table that are rp-core's own earlier proposals (section B); the new fixtures' expectations
were derived from the text by hand, twice and independently, without running rp-core; the two derivations were
compared with each other and then with rp-core, and every difference was settled by the text (rp-core was fixed,
never a fixture bent). The rule was the same as before: **explicit text wins**; where the text is silent or
contradicts itself, rp-core takes a labelled reading (a code comment, a test and an item here), and the fixtures
either sidestep the point or carry a `reading`.

The module is `src/mors/preset/`; the CLI is `rp-core preset check | run | test` (`docs/USER-GUIDE.md`, "MORS
presets (draft standard)"). Every "rp-core now" below was checked against rp-core on 23.12.2026.

**Ids.** `W2-…` and `N-…` are the ids of the rev2 notes, which the editors' answers use; the brief's table rows go
by them. `R3-n` is a reading rp-core takes for revision 3 (labelled `R3-n` in code and tests). `D-n` is a point
outside the brief's table: a sentence where rp-core differed, or an open point found next to one (section B).
`P3-n` is a problem in the revision 3 text (section C).

**Sections.** A. The brief's table, row by row. B. Differences outside the table: implemented or reported. C.
Problems in the revision 3 text, with every reading. D. The fixtures. E. Lore and Trace follow-ups.

**Counts.** A: 14 rows, all done. B: 12 items (4 implemented, 8 reported). C: 17 readings, 37 problems. D: 35 new
cases (28, then 7 after review), 11 existing cases changed, 42 new Logic rows (583 → 625), 3 FORMAT proposals.

**Commits.** rp-core branch `mors-preset-rev3`: `c6fdaa0` (vendor `ca59428`, `append` without `as`, native lore
policy), `c0dbb7b` (option `when`, profiles, reserved names, `matches()` counts, D-1–D-3), `cd330e3` (tags in
`find`, portable `u` escapes, `(.)*`, `requires` counts valid transforms, D-8), `0946e2a` (capture errors and
reasons, `as: "bool"`, normative `data`, continue snapshot), `feb7651` (re-vendor the fixtures, case runner),
`6adc258` (these notes and the docs), and the review fixes after it (`#set` key position, labels, re-vendor). MORS
branch `tests-rev3` (from `ca59428`): `8bc173e` (FORMAT proposals 1 and 2), `3c7934f` (fixtures), `19443f2` (FORMAT
proposal 3), `b634377` (fixture review fixes). Neither branch is pushed; the pull request the brief asks for is not
opened yet.

## A. The brief's table

Every row is done. Files are under `src/mors/preset/` unless they say otherwise; tests are in `test/mors-preset/`.

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| W2-3 | done | `logic/index.ts`, `logic/parse.ts`: in an option `when`, a bare `opt` (`opt`, `len(opt)`, `'a' in opt`, `keys(opt)`) is `logic.parse` (informative `data.check: "bare_option_root"`), one diagnostic per occurrence, at the token after `opt` or at the end of the expression when `opt` is last; the option is invalid, hence inactive. `opt[x]` stays `computed_option_member` at the `[`; `(opt).a` is `opt.a` (P3-11). A bare `opt` in other contexts (block `when`, templates, capture and transform `when`) stays legal. | R3-1 | `c0dbb7b` |
| W2-20 a | done | `state.ts` (`continueSnapshot`): the snapshot is the baseline, then the template part and picks, then the target's manual commits in order, also when the target has no commit of its own; a manual commit that does not apply is skipped whole with `state.replay`. The continue's captures still run from baseline + template part, without the manual commits (§9.4 Continue); `state_after` replays the manual commits after the new commit (§9.6). | R3-16; effects in P3-3 | `0946e2a` |
| W2-37 | done | `load.ts`: `evaluate: "normal"` no longer counts; any read or write of `chat` is State; the derived set is cumulative (State brings Logic; Core is always in). A declared `requires.profiles` is compared as written against the derived set; when it leaves something out, one `preset.profiles` warning at `/requires/profiles`, informative `data.missing` in profile order. `preset check` prints the derived set as before. | R3-2, R3-3 | `c0dbb7b` |
| W2-26, W2-27 | done | `regex/escape.ts`, `check.ts`: a tag in `find` may stand only where an atom may, judged by the `u` syntax: a tag in a class, in an escape before its `u` form is complete (`\c`, `\k<…>`, `\p`, `\P`, `\x`, `\u`, `\u{…}`, `\p{…}`), in a group name or opener, or in quantifier braces is `logic.parse` at the tag's `{{`, one per mistake; comment tags too. A `find` with tag errors gets no second `regex_pattern` error, and no `transform.not_portable` (reading R3-17: a transform whose `find` has a load error gets no portable verdict, while one invalid for another reason, such as its `when`, keeps its report; P3-14). W2-27 (control, empty and unterminated tags in `find` and `replace`) was already so in rp-core, so the table's "passes load" held only for W2-26. The run-time `transform.error` path stays as a guard (P3-23). | R3-5, R3-6, R3-7, R3-17 | `cd330e3` |
| W2-18 | done | `state.ts`: each capture's matching is its own runner step with its own budget (it already was); a timeout or a runner failure is `capture.error` only, never `transform.timeout`, `data: {capture, reason}` with `timeout` or `regex_error`, at `/captures/<i>/pattern`. Commit and reprocess share the capture runner, so both follow. | — | `0946e2a` |
| N-9.4-4 | done | `schema-0.1.json` is the revision 3 schema; `CaptureOp` is split (`append` joins `add`, no conversion); `resolveCaptureOp` expands `append`'s text and never converts it. A file with `as` on `append` fails the schema and is refused whole, as every schema error is. | R3-13 | `c6fdaa0` |
| W2-34 | done | `check.ts`: only transforms not in the invalid set count for `requires.transforms: "portable"`; the requires-level `transform.not_portable` at `/requires/transforms` (data `{requires, transforms}`) stays a separate diagnostic, and the per-transform reports are unchanged. | R3-11 | `cd330e3` |
| N-9.4-2 | done | `state.ts`: `as: "bool"` trims (`String.prototype.trim`), lowercases ASCII only, maps `true/yes/on/1` to `true` and `false/no/off/0` to `false`; anything else fails the operation, and with it the capture set, on `set`, `push` and `remove`. The failure reason is `not_bool`, outside §9.4's list. | R3-12; P3-1 | `0946e2a` |
| N-7.5-4 | done | `logic/functions.ts`, `logic/parse.ts`: a `matches()` pattern with a number above 1,000 in a braced quantifier (`{m}`, `{m,}`, `{m,n}`; leading zeros ignored) is refused: literal → `logic.parse` at the pattern literal; computed → `false` + `logic.type` (informative `reason: "count_too_large"`). Transforms and captures keep 1,000,000 (§10.4 rule 4). Quantifier numbers now reach the linear-time matcher without leading zeros (it read `{0003}` as text). | — | `c0dbb7b` |
| W2-36 | done | `load.ts`: reserved names are not checked in the keys of `/blocks/<i>/placement/cases` or anywhere inside `/variables/<i>/default`, matched by exact pointer, so `cases` and `default` members elsewhere (inside `native`, `extensions`) stay checked. An invalid switch keeps the exemption. | R3-4 | `c0dbb7b` |
| W2-29 | done | `regex/portable.ts`: `\p`, `\P` and `\u{…}` without `u` in the pattern's own flags fail the portable checks (reason `syntax`), in classes too: transforms get `transform.not_portable`, captures `preset.invalid` `capture_not_portable`. `matches()` always runs with `u`, so `\p{L}` stays allowed there. | R3-8, R3-9 | `cd330e3` |
| W2-32 | done | `regex/portable.ts`: an unbounded quantifier on a group (capturing or not, not a lookaround) whose only content is one unquantified broad atom, nested groups of that shape included (`((.))*`), is a broad wildcard for counting and for adjacency. `(.{2})*`, `(.?)*`, `(.\|\s)*` are not, and stay a reported hole. | R3-10 | `cd330e3` |
| W2-17 | done | `state.ts`: reasons from §9.4 step 3 only: `merge` with a non-map on either side `not_a_map`, a non-map in the way of a key path `path`, a failed `as: "number"` `not_numeric`, a failed `as: "json"` `json`; every `capture.error` `data` carries `capture`. The internal `var`, `op` and `undeclared` reasons are reachable only by replay (`state.replay`, informative `data`). | R3-12 | `0946e2a` |
| N-7.8-3, W2-39 | done | `diagnostics.ts` (`NORMATIVE_DATA`), `load.ts`, `check.ts`, `transforms.ts`, `case.ts`: `preset.invalid` `data.check` uses the §14 names (`option_range` → `number_range`; `capture_pattern`, `transform_pattern` → `regex_pattern`; not JSON and not a `mors.preset` → `schema`); where two checks overlap (an empty number range; a pattern that does not compile) rp-core keeps its single report, renamed. `logic.limit` carries `data.limit` everywhere (a transform tag over 1 MiB: `size`). The case runner and the Logic table runner compare only the §14 normative members of a listed `data`, ignoring listed informative ones. | R3-14, R3-15 | `0946e2a` |

The brief's other parts:
- **§1 Vendor and re-read.** Done: spec, schema and `tests/**` from `ca59428` in one run (`c6fdaa0`); then the new
  and changed fixture files from MORS `tests-rev3` `3c7934f` with per-file `--at` (`feb7651`), and after review the
  files of `19443f2` and `b634377` the same way. `vendor.test.ts` pins every hash; the Logic table runner's
  `KNOWN_STALE` and the preset case runner's `KNOWN` are empty.
- **§3 Fixtures.** Done on MORS `tests-rev3` (section D). Two items of the brief's list could not be Logic rows,
  because `matches()` always runs with `u` and the table has no row kind for capture conversions: `\p{L}` without
  `u` and the `as: "bool"` values are cases (P3-34).
- **§4 Feedback.** This file.

## B. Differences outside the table

The brief: "If a sentence now says something different from what rp-core does and it is not in this table, that is
a mistake in the spec: report it." Walking the diff found ten such sentences, plus two open points found next to
them (D-11 and the RE2 product). Four of them (D-1, D-2, D-3, D-8) are rp-core's own proposals from the rev2 notes
that the editors adopted and rp-core had simply not built; for those the sentence is right and rp-core was wrong, so
rp-core now does what they say. The others are reported only: rp-core is unchanged, and each has proposed wording.

### B.1 Implemented

**D-1. §7.1: `#set` target keys are 1 to 64 characters.** *Implemented.*
- *What.* §7.1 Targets: "a key is 1 to 64 characters of `[A-Za-z0-9_]`, the same grammar as capture `var` keys". The
  CHANGELOG lists "template keys are 1–64 characters" among the readings already used.
- *Where.* §7.1.
- *Why it matters.* rp-core had no upper bound in templates (only captures had one, through the schema), so the
  CHANGELOG's "no change" was not true for rp-core.
- *Proposed.* No text change.
- *rp-core now.* A 65-character key is the existing "bad key segment" `logic.parse` (`c0dbb7b`), reported at the
  first character of the first key segment that breaks the rule (§7.8: "the token that cannot be accepted"; first
  reported at the start of the target, moved after review). No fixture row pins it yet; one would (64 passes, 65 is
  `logic.parse` at the key).

**D-2. §7.7: dice modifier `0 ≤ M ≤ 1000`.** *Implemented.*
- *What.* §7.7 gives `1 ≤ N ≤ 100`, `1 ≤ S ≤ 1000` and `0 ≤ M ≤ 1000`; bad notation is `null` + `logic.type`, no draw.
- *Where.* §7.7.
- *Why it matters.* rp-core rolled `1d6+5000`.
- *Proposed.* No text change.
- *rp-core now.* A modifier above 1000 of either sign is bad notation (`c0dbb7b`). No fixture row yet (`1d6+1000`
  rolls; `1d6+1001` and `1d6-1001` are `null` + `logic.type`).

**D-3. §7.4: `null in map` is a silent `false`.** *Implemented.*
- *What.* §7.4: "`null in` a map or string is false. Any other combination is false with `logic.type`".
- *Where.* §7.4 Membership.
- *Why it matters.* rp-core warned on `null in m`, and `null not in m` gave `false`.
- *Proposed.* No text change.
- *rp-core now.* `null in m` is `false` with no diagnostic and `null not in m` is `true` (`c0dbb7b`). The table has
  `in.null_in_string` only; `in.null_in_map` and `in.null_not_in_map` would pin it.

**D-8. §10.4: comment tags count as nothing for the portable rules.** *Implemented.*
- *What.* §10.4: "After replacing each `{{ … }}` output tag by a single literal character (and each comment tag by
  nothing)". rp-core compiled with comments removed, but ran rules 1–4 with one placeholder for every tag, comments
  included, so `.*{{// c }}.*` passed rule 3. The rev2 notes' R2 row described the behaviour the text now has, not
  the one rp-core had.
- *Where.* §10.4.
- *Why it matters.* A comment between two broad wildcards hid their adjacency.
- *Proposed.* No text change.
- *rp-core now.* One rule source for compiling and for rules 1–4, comments as nothing, with the offset map kept
  (`cd330e3`). `.*{{// c }}.*` fails rule 3.

### B.2 Reported only

**D-4. §7.8: what opens a level of expression nesting.**
- *What.* §7.8 Limits: "each parenthesis, call, list or operand of an operator opens one level". rp-core opens a
  level for parentheses, list brackets, index brackets, call argument lists, ternary branches and prefix operators;
  a chain of binary operators (`a + b + c`, `a and b and c`) is one level for all its operands, as the grammar's
  repetition (`sum = product { ("+"|"-") product }`) reads.
- *Where.* §7.8 Limits; the vendored row `limit.depth_long_chain_is_flat` (199 `+`, output `"200"`).
- *Why it matters.* By the letter, `1 + (1 + (1 + …))` reaches 64 after about 32 steps (operand plus parenthesis)
  and a left-associative reading of "operand" makes the long-chain row a `depth` limit; index brackets and ternary
  branches are not in the list. The sentence was rp-core's own proposal (W2-12) and did not describe rp-core.
- *Proposed.* "each parenthesis, list, index bracket, call, ternary branch or prefix operator opens one level; a
  chain of binary operators is one level for all its operands."
- *rp-core now.* Unchanged; the vendored row rests on this.

**D-5. §7.8: `size` is measured on the output form.**
- *What.* §7.8: "any value a template builds, measured as the UTF-8 length of its output form (7.6)". rp-core
  measures strings in UTF-8 but lists and maps by a weight (UTF-16 length of strings plus one per element or key),
  not by their output form (`", "` between items; canonical JSON for maps).
- *Where.* §7.8 Limits.
- *Why it matters.* A list of 400,000 one-letter strings passes in rp-core (weight 800,001) and is over the limit by
  the text (output form 1,199,998 bytes). No vendored row is near the edge.
- *Proposed.* Keep the sentence (rp-core proposed it, N-7.8-1); rp-core will follow with a memoised output-length
  measure. Or, if a cheaper bound is wanted: "measured as at least the UTF-8 length of its strings".
- *rp-core now.* Unchanged (a known difference, size M).

**D-6. §5.3: "validators SHOULD warn" about `override` on the history block, with no code.**
- *What.* §5.3: "The history block can't be overridden: `override` on it is ignored, and validators SHOULD warn."
  §14 has no code that fits (`preset.invalid` is an error; `logic.type` is about types).
- *Where.* §5.3, §14.
- *Why it matters.* A validator that follows the SHOULD has to invent a code; with FORMAT's "no extra diagnostic",
  a case with such a preset cannot pass both kinds of validator (the same as P3-30).
- *Proposed.* Name a code in §14, for example "`block.override_ignored` | warning | 5.3", or drop the SHOULD.
- *rp-core now.* Ignores the override, no diagnostic.

**D-7. §10.3: "a `find` that is empty after interpolation does nothing".**
- *What.* §10.3 also makes every tag value one literal atom (`(?:value)` in rp-core). So the interpolated pattern is
  never empty, except a `find` made only of comment tags (the schema has `minLength: 1`); a single tag whose value
  is `""` gives `(?:)`, which matches at every position.
- *Where.* §10.3.
- *Why it matters.* As written the sentence almost never applies; the intent of the rev2 point (W2-28) was the
  empty-value case, where rp-core now inserts `replace` between every character.
- *Proposed.* "a `find` whose source is empty after removing comment tags, or whose only content is output tags
  that all give `""`, does nothing for that message."
- *rp-core now.* Runs as written (no skip).

**D-9. Annex B: the example splitter.**
- *What.* Annex B: a speaker prefix (`{{user}}:`, `<USER>:`, the persona's name) is removed; only the `<…>` forms
  are case-insensitive; `<START>` alone on its line. rp-core's splitter keeps the prefix in the message, matches
  every prefix case-insensitively, allows leading whitespace and spaces around `<START>`.
- *Where.* Annex B; §6.2 `names: always` "adds them even to examples that already carry one".
- *Why it matters.* Informative, so no conformance consequence, but a string `examples` assembles differently
  (`Mara: hi` against `hi`). §6.2's sentence presumes examples that keep their prefix, which by the Annex only a
  host that pre-splits produces.
- *Proposed.* Keep the Annex; add to §6.2: "(examples a host split itself may carry one)".
- *rp-core now.* Unchanged (changing it changes `assemble.test.ts` expectations); a known difference.

**D-10. §14: `block.depth_without_history` at load, "once for each depth placement".**
- *What.* rp-core reports it once per block with any depth placement (a switch with two depth cases gives one), and
  only when the preset has no history block at all; §5.4 says an invalid history block counts as absent.
- *Where.* §14, §5.4.
- *Why it matters.* Two readings of the count, observable under "no extra diagnostic".
- *Proposed.* "also at load, once for each block with a depth placement (a placement switch counts once) in a preset
  without a valid history block".
- *rp-core now.* Unchanged; `toll-depth-blocks-01` is unaffected either way.

**D-11. §9.4: `merge` with a `null` source.**
- *What.* §9.4: "Both the variable and the source must be maps (`null` counting as `{}`); anything else fails." The
  parenthesis can be read as covering the source too.
- *Where.* §9.4 Operations, `merge`.
- *Why it matters.* A captured JSON `null` either merges nothing or fails the whole capture set.
- *Proposed.* "The variable must be a map or `null` (counting as `{}`); the source must be a map." (rp-core's
  behaviour) or "… (`null` on either side counting as `{}`)".
- *rp-core now.* A `null` variable is `{}`; a `null` source fails with `not_a_map`.

**RE2 product of nested repeats (§7.5).**
- *What.* RE2-family matchers also bound the product of nested counted repeats at 1,000: `(?:a{100}){11}` and
  `(?:(?:a{10}){10}){11}` do not compile, `(?:a{10}){100}` does. These patterns pass §10.4 rules 1–4 and the new
  §7.5 cap.
- *Where.* §7.5 `matches()`.
- *Why it matters.* "A literal pattern is checked at load", yet rp-core loads such a literal clean and then returns
  `false` + `logic.type` at run time.
- *Proposed.* Add to §7.5 "and the product of the maxima of nested braced quantifiers is at most 1,000", or "an
  engine may refuse a pattern its linear-time matcher cannot compile (literal: `logic.parse`; computed: `false` +
  `logic.type`)".
- *rp-core now.* Unchanged: load passes, run time `false` + `logic.type` (`reason: "unsupported"`).

## C. Problems in the revision 3 text

### C.1 The readings rp-core takes

Each reading is labelled `R3-n` in the code and its tests; the fixtures that rest on one say so in plain words (no
rp-core ids).

| Reading | What rp-core does | Code | Tests | Fixtures | Item |
|---|---|---|---|---|---|
| R3-1 | A bare `opt` in an option `when` is reported at the token after `opt`, or at the end of the expression; one diagnostic per occurrence. `(opt).a` is `opt.a`. | `logic/index.ts`, `logic/parse.ts`, `check.ts` | `preset-rev3-logic.test.ts`, `logic-rev2.test.ts` | rows `cond.option_when_bare_opt_*` (5), `cond.option_when_computed_member` | P3-11 |
| R3-2 | Units and items count for the derived profiles whether or not they are valid. | `load.ts` | `preset-rev3-logic.test.ts` | `tide-profiles-05` | P3-9 |
| R3-3 | A declared `requires.profiles` is compared as written against the cumulative derived set; one `preset.profiles` warning at `/requires/profiles`. | `load.ts` | `preset-rev3-logic.test.ts` | `tide-profiles-01, -03, -04, -05, -07, -08` | P3-10 |
| R3-4 | An invalid placement switch keeps the `cases` exemption. | `load.ts` | `preset-rev3-logic.test.ts` | `gate-invalid-03` | P3-12 |
| R3-5 | "Where an atom may" is judged by the `u` syntax, whatever the pattern's flags; group openers and quantifier braces included. | `regex/escape.ts` | `portable.test.ts` | `buoy-tags-01`, `-02` | P3-16 |
| R3-6 | Comment tags fall under the atom rule. | `regex/escape.ts` | `portable.test.ts`, `lantern-check.test.ts` | `buoy-tags-01`, `-02` | P3-17 |
| R3-7 | In a run of three braces the leftmost `{{` starts the tag. | `regex/escape.ts`, `check.ts` | `portable.test.ts` | sidestepped (no `{{{`) | P3-18 |
| R3-8 | The list `\p`, `\P`, `\u{…}` is exhaustive. | `regex/portable.ts` | `portable.test.ts` | sidestepped (no other escape whose meaning depends on `u`) | P3-20 |
| R3-9 | `matches()`'s implicit `u` counts as its own flags. | `regex/portable.ts` | `portable.test.ts` | rows `fn.matches_negated_property_implicit_u`, `fn.matches_escapes` | P3-21 |
| R3-10 | A group-wrapped broad wildcard is one unquantified broad atom in groups, nested groups included; other shapes are not. | `regex/portable.ts` | `portable.test.ts` | rows `parse.matches_literal_nested_group_broad`, `fn.matches_group_{two_atoms,counted,alternation}_not_broad`; `buoy-portable-02` | P3-22 |
| R3-11 | The requires-level `transform.not_portable` is a separate diagnostic at `/requires/transforms`, counting valid transforms only. | `check.ts` | `transforms.test.ts` | `buoy-requires-01`, `-02` | P3-15 |
| R3-12 | A failed `as: "bool"` has reason `not_bool`, outside §9.4's list. | `state.ts` | `state.test.ts` | `beacon-bool-fail-01`, `-02` leave `reason` out | P3-1 |
| R3-13 | A schema-invalid file is refused whole. | `load.ts` (as before) | `state.test.ts`, `schema.test.ts` | `gate-schema-01` | P3-28 |
| R3-14 | A file that is not JSON, or not a `mors.preset`, is `preset.invalid` with check `schema`. | `load.ts` | `load.test.ts`, `check-cli.test.ts` | `gate-schema-02` | P3-24 |
| R3-15 | A transform tag whose text is over 1 MiB is `logic.limit` with `limit: "size"`. | `transforms.ts` | `transforms.test.ts` | — | P3-25 |
| R3-16 | A manual commit that does not apply is reported by each stage that replays it (the snapshot, then `state_after`). | `state.ts` | `state.test.ts` | `ledger-continue-manual-04`, `-05` | P3-4 |
| R3-17 | A transform whose `find` has a load error (a misplaced or malformed tag) gets no per-transform `transform.not_portable`; a transform invalid for another reason keeps it. | `check.ts` | `transforms.test.ts` | `buoy-tags-02`; sidestepped in `buoy-tags-01`, `buoy-requires-01`, `-02` | P3-14 |

One more choice has no label of its own and is listed for completeness: a number option with no default whose
implicit default breaks `integer` is `option_default` (P3-13).

### C.2 Capture operations and errors (§9.4, §9.5)

**P3-1. No `reason` for a failed `as: "bool"`.**
- *What.* §9.4 Operations makes text outside the list fail the operation for `bool`; step 3 gives `reason` as "one
  of `not_a_list`, `not_numeric`, `not_a_map`, `not_text`, `json`, `patch`, `path`, `timeout`, `regex_error`", and
  §14 makes it normative. No entry fits `bool`. The list also does not say that a failed `as: "number"` is
  `not_numeric` and a failed `as: "json"` is `json`, and §9.5 types `capture_error.reason` as a plain `string`.
- *Where.* §9.4 Operations and step 3; §9.5; §14.
- *Why it matters.* The very failure revision 3 introduces has no conforming reason, so no case can compare it
  (`beacon-bool-fail-01/-02` leave `reason` out).
- *Proposed.* Add `not_bool` to the list, and: "a failed `as` gives `not_numeric` (`number`), `json` (`json`) or
  `not_bool` (`bool`)"; §9.5 "`reason`: one of the §9.4 reasons".
- *rp-core now.* `not_bool` (R3-12); `number` → `not_numeric`, `json` → `json`.

**P3-2. `not_text` is a reason, but appending to non-text is not a failure.**
- *What.* The failure list is exhaustive ("fails only when it is impossible") and has no entry for `append` to a
  number, list, map or boolean; step 3 still lists `not_text`.
- *Where.* §9.4 Operations, step 3.
- *Why it matters.* Either the reason is dead or the list is incomplete; the result of such an `append` is undefined.
- *Proposed.* Add "`append` to a value that is not text (`null` counts as `""`)" to the failure list.
- *rp-core now.* Fails with `not_text`.

**P3-3. A continue reads three different states.**
- *What.* §8.2 puts the target's manual commits into the continue snapshot, so the templates see them. §9.4
  Continue re-runs the captures "from the target's baseline plus that template part", so capture `when`s and
  operations do not. §9.6 replays "its commit … then its manual commits", so the manual commits apply after the
  continue's own writes and can overwrite them: a manual `set chat.x = 5` and a continue template `#set chat.x =
  chat.x + 1` stage 6, and the next generation reads 5. A manual commit made on top of the target's capture part is
  applied in the snapshot without it (`add chat.coins 5` after a captured `[COINS -2]` reads 15 in the snapshot and 13
  in the history; a `patch` `test` that relied on the capture fails in the snapshot and applies in `state_after`).
  The text also does not say outright that the manual commits stay attached to the target after a continue, nor
  which state step 5's `stored`/`display` transforms read.
- *Where.* §8.2, §9.4 Continue, §9.6, §9.7, steps 4–5.
- *Why it matters.* The letter is consistent but the effects are surprising, and they are observable
  (`ledger-continue-manual-02`, `-04` follow the letter).
- *Proposed.* Confirm, or choose one state: "a continue's snapshot, its capture start and its stored transforms all
  read the baseline plus the target's template part and picks, capture part and manual commits; the continue's own
  writes replay after the manual commits."
- *rp-core now.* Follows the letter: snapshot with manual commits, captures without, `stored`/`display` on the state
  after the new commit, `state_after` with the manual commits last.

**P3-4. How often a failing manual commit is reported.**
- *What.* A manual commit that does not apply is skipped with `state.replay`. Within one continue it is replayed
  twice (the snapshot, §8.2; `state_after`, §9.6), against different states. The text does not say whether it is
  reported once or at each replay; `state.replay`'s "a path to the operation in the host's record" has no fixture
  form.
- *Where.* §9.6, §8.2, §14 `state.replay`.
- *Why it matters.* FORMAT's "no extra diagnostic" makes the count observable.
- *Proposed.* "Each replay that skips it reports it (the replays can differ)." and a FORMAT note on the path form.
- *rp-core now.* Reported by each stage that replays it (R3-16); `ledger-continue-manual-05` carries the reading.

**P3-5. §9.6's state definition omits the start-state manual commits.**
- *What.* §9.7 now attaches a manual commit "to the message … that was last when it was made, whatever its role;
  with an empty history, to the chat's start state", and still says it "replays after that reply's own commit". §9.6
  defines state as defaults and an empty pick map, then each message's commit and manual commits: nothing replays
  the start state's manual commits, and a user message has no commit.
- *Where.* §9.6, §9.7.
- *Why it matters.* A host that stores start-state manual commits has no rule for when they apply.
- *Proposed.* §9.6 "…an empty pick map, then the chat's start-state manual commits, then for each message …"; §9.7
  "after that message's own commit, if it has one".
- *rp-core now.* The case format's `state` is the start state, so nothing changes in rp-core.

**P3-6. FORMAT and §9.5: what `commit` equality covers.**
- *What.* FORMAT compares `commit` "by JSON equality", yet `capture_error` carries a prose `message` (covered by
  "prose fields are compared only when listed") and, in the bool cases, a `reason` the case cannot list (P3-1).
  Separately, §9.5 "`as` applied" does not say whether a resolved operation keeps or drops its `as` member.
- *Where.* tests/FORMAT.md; §9.5.
- *Why it matters.* Both are observable under JSON equality.
- *Proposed.* FORMAT: "`capture_error` compares on its listed members". §9.5: "a resolved operation has no `as`".
- *rp-core now.* Drops `as`; the runner compares `capture_error` on listed members.

**P3-7. S0 and a failing capture match.**
- *What.* §9.6 S0: "captured tags are still stripped". What happens when the matching fails or times out at S0 is
  not said.
- *Where.* §9.6 S0.
- *Why it matters.* A host at S0 either strips by the matches it has or strips nothing.
- *Proposed.* "At S0 a failed matching strips nothing and reports `capture.error`, as at S1."
- *rp-core now.* Reports the failure and strips nothing.

**P3-8. `add` with a non-finite result.**
- *What.* `add` fails on non-numeric operands; a sum that overflows to infinity is not mentioned.
- *Where.* §9.4 Operations.
- *Why it matters.* JSON cannot store the result.
- *Proposed.* "… or a sum that is not a finite double (`not_numeric`)".
- *rp-core now.* Fails with `not_numeric`.

### C.3 Options, profiles and reserved names (§4, §12, §13)

**P3-9. §13: do invalid units count for the derived profiles?**
- *What.* §13 counts what "the preset uses"; it does not say whether a unit with a load error (a block that fails to
  parse, an invalid transform, an option `when` that reads `chat`) counts. §10.4 now counts only valid transforms
  for `requires.transforms`.
- *Where.* §13; §10.4.
- *Why it matters.* Two rules for invalid items next to each other; a transform made invalid by a misplaced tag
  still makes the preset "use" Transforms in rp-core.
- *Proposed.* "Every unit and item counts, valid or not." (rp-core) or "Only valid units count."
- *rp-core now.* Counts everything present (R3-2); `tide-profiles-05` carries the reading.

**P3-10. §13: the `preset.profiles` warning.**
- *What.* "Validators warn (`preset.profiles`) when a declared `requires.profiles` leaves out a profile the preset
  uses." Not said: how many warnings (one, or one per profile); the path; whether a declared `["core", "state"]` is
  closed under "builds on" (does it leave out Logic?); whether `[]` leaves out Core. Members without a declared
  default (`captures: []`, `transforms: []`) are not mentioned either.
- *Where.* §13; §14 `preset.profiles`.
- *Why it matters.* All of it is observable under "no extra diagnostic".
- *Proposed.* "one warning at `/requires/profiles`; the declared list is taken as written, so it must name every
  derived profile, Core and the profiles a used profile builds on included. An empty `captures` or `transforms`
  list is not a use."
- *rp-core now.* As proposed (R3-3); `data.missing` (informative) lists the missing profiles.

**P3-11. §4.3: position of a bare-`opt` load error.**
- *What.* "the first character of the token that cannot be accepted" can be read as the `opt` token (its use is what
  is wrong) or the token after it (what an option `when` cannot accept after `opt`), as rp-core already reports
  `opt[x]` at the `[`. Also, for an end-of-input error after trailing whitespace (`opt `), "just after its last
  character" may mean after `opt` or after the space. Nor is it said whether a parenthesised `opt` (`(opt).a`) counts
  as `opt.<id>`.
- *Where.* §4.3, §7.8, §14.
- *Why it matters.* Load errors compare their first position.
- *Proposed.* "In an option `when`, a use of `opt` other than `opt.<id>` is reported at the token after `opt` (the
  end of the expression when `opt` is last); parentheses around `opt` do not change what it is", and in §14 "just
  after its last character that is not whitespace".
- *rp-core now.* The token after `opt` (R3-1); end of input is after the whole source, whitespace included. The
  parser folds a parenthesised name into a path, so `(opt).a` is `opt.a`, a named member known statically (R3-1).

**P3-12. §12: an invalid placement switch.**
- *What.* The keys of "a placement switch's `cases`" are exempt. A switch whose `by` is not a single choice is
  invalid (and falls back to its `default`); whether it is still a placement switch for §12 is not said.
- *Where.* §12, §5.4.
- *Why it matters.* Low stakes, but observable (`gate-invalid-03`).
- *Proposed.* "… the keys of a placement switch's `cases`, valid or not".
- *rp-core now.* Exempt (R3-4).

**P3-13. §4: a number option whose implicit default breaks `integer` has no check name.**
- *What.* §4: such an option MUST declare a default. With none, the check name is not given; `number_range` is about
  the range.
- *Where.* §4, §14 `data.check`.
- *Why it matters.* `data.check` is normative.
- *Proposed.* "(check `option_default`)".
- *rp-core now.* `option_default` (`gate-invalid-02`).

### C.4 Tags in `find` and the portable rules (§7.1, §10.3, §10.4)

**P3-14. Which invalid transforms still get a portable verdict.**
- *What.* §10.4: "Validators report `transform.not_portable` for every transform that fails the portable checks",
  and the checks run "after replacing each output tag by a single literal character". By that letter a transform
  with a misplaced tag still has a checkable pattern (`(?:he+)+[aX]` fails rule 2; `a{2,X}` fails the `u` syntax),
  though for some the verdict depends on the character chosen (`\c` + a letter is valid, `\c` + `+` is not), and a
  control, empty or unterminated tag has no replacement at all. Revision 3 makes such a `find` a load error, and
  rp-core reports no portable verdict for a transform whose `find` has tag, flag or compile errors, while one made
  invalid only by its `when` (or a duplicate id) keeps its report. That is a reading against the letter (R3-17).
- *Where.* §10.3, §10.4.
- *Why it matters.* `a{2,{{ n }}}`, `\x{{ n }}`, `\u{{ n }}` used to give `transform.not_portable` (`syntax`) and now
  give `logic.parse` only; any case built on such strings changes. The editors' checker follows the letter: on
  `buoy-tags-02` it gives `transform.not_portable` for six of these transforms (P3-36).
- *Proposed.* "A transform whose `find` has a load error gets no `transform.not_portable`; any other transform that
  fails the checks does, valid or not." Or keep the letter and define the replacement character.
- *rp-core now.* As proposed (R3-17). `buoy-tags-02` carries the reading; `buoy-tags-01` and `buoy-requires-01/-02`
  use misplaced tags whose pattern is portable once the tag is replaced, so they hold either way.

**P3-15. The requires-level report and what "valid" means.**
- *What.* "… and when `requires.transforms` says `portable` while a valid transform isn't." Not said: whether this is
  a second diagnostic or the same per-transform one; its path. Also, §7.8 lists what an engine skips in an invalid
  preset, but not whether a transform whose `group` is undeclared (`unknown_group`), or holding a reserved member
  name, is invalid; `enabled: false` transforms are valid.
- *Where.* §10.4, §7.8.
- *Why it matters.* The count and the set are observable.
- *Proposed.* "… validators also report one `transform.not_portable` at `/requires/transforms`. A transform is valid
  when it has no load error of its own."
- *rp-core now.* One extra diagnostic at `/requires/transforms` (R3-11); `unknown_group` and reserved names do not
  make a transform invalid; disabled transforms count.

**P3-16. §10.3: "where an atom may" in a pattern without `u`.**
- *What.* In a pattern without `u`, Annex B lets an atom stand where the `u` grammar does not: `\c{{x}}` (a literal
  backslash before a non-letter), `\p{{x}}`, `\u{{x}}`, `\k<{{x}}>` (no named groups), `a{ {{x}} }` (literal
  braces). Not said: is the position judged by the `u` syntax or by the pattern's flags; is a group opener
  (`(?{{x}}:a)`) a position; do braces that cannot form a quantifier count as "quantifier braces".
- *Where.* §10.3.
- *Why it matters.* Judged by the pattern's own flags, `\c{{x}}` and `a{2,{{n}}}` pass and silently mean something
  else at run time (`\c(?:A)` matches the text `\cA`; `a{2,3}` becomes a literal).
- *Proposed.* "Positions are judged by the syntax of the `u` flag, whatever the flags: a tag may not stand inside an
  escape, a group opener or name, a class or braces `{…}` after an atom."
- *rp-core now.* The `u` syntax (R3-5); an unescaped `{` that does not start a tag opens braces to the next `}`.

**P3-17. Comment tags under the atom rule.**
- *What.* "A tag may stand only where an atom may" names no kind. A comment inside quantifier braces
  (`a{2{{// c }}}`) contributes nothing and would compile.
- *Where.* §10.3.
- *Why it matters.* By the letter it is an error; the intent may differ.
- *Proposed.* Say which: "any tag, comments included" (rp-core) or "any output tag".
- *rp-core now.* Comments included (R3-6), as for classes before.

**P3-18. §7.1: a run of three braces.**
- *What.* §7.1 does not say which `{{` starts a tag in `{{{`. With the leftmost, `a{{{ n }}}` is an expression error
  at the `{` of `{ n`; read as `{` + tag + `}`, it is a tag in quantifier braces, reported at its `{{` (col 3).
- *Where.* §7.1, §10.3.
- *Why it matters.* Both are `logic.parse`, but positions differ.
- *Proposed.* "The leftmost `{{` of a run of braces starts the tag."
- *rp-core now.* Leftmost (R3-7); the fixtures sidestep it.

**P3-19. §10.3: count and positions of tag errors.**
- *What.* "control tags, empty tags and an unterminated `{{` … are load errors": one per construct, or one per tag
  (`{{#if …}}a{{/if}}` has two)? Where does an unterminated `{{` point (the `{{`, or the end-of-input rule), and an
  empty tag (the `{{` or the `}}`)?
- *Where.* §10.3, §14.
- *Why it matters.* Count and position are compared (`buoy-tags-01` and `-02` carry readings for both).
- *Proposed.* "one per tag, at its `{{`".
- *rp-core now.* One per tag, at the `{{`, as the Logic table's `parse.empty_tag` and `parse.unclosed_tag`.

**P3-20. §10.4: is the list of `u`-dependent escapes exhaustive?**
- *What.* "no escape whose meaning depends on `u` (`\p`, `\P`, `\u{…}`)". Other forms change meaning without `u` too:
  a surrogate pair written as escapes (`\uD83D\uDE00`) is one character under `u` and two units without it (it
  matters when quantified or in a class); `\w` and `\b` with `i` match U+017F and U+212A only under `u`.
- *Where.* §10.4.
- *Why it matters.* An exhaustive reading lets those through; an open one gives no testable rule.
- *Proposed.* Make it exhaustive: "(only `\p`, `\P` and `\u{…}`)".
- *rp-core now.* Exhaustive (R3-8).

**P3-21. "Its own flags include `u`" and `matches()`.**
- *What.* `matches()` runs "with flag `u`" (§7.5), so `\p{L}` should pass there; but its pattern has no flags of its
  own.
- *Where.* §7.5, §10.4.
- *Why it matters.* The vendored row `fn.matches_escapes` rests on it.
- *Proposed.* §7.5: "… is checked as a pattern with flag `u`".
- *rp-core now.* The implicit `u` counts (R3-9).

**P3-22. Rule 3: the shape of a group-wrapped broad wildcard.**
- *What.* "or on a group whose only content is one of these (`(.)*`, `(?:[\s\S])+`)". Not said: nested groups
  (`((.))*`), a quantified inner atom (`(.{2})*`, `(.?)*`), an alternation of broad atoms (`(.|\s)*`).
- *Where.* §10.4 rule 3.
- *Why it matters.* `((.))*((.))*` and `(.|\s)*(.|\s)*` are as slow as `(.)*(.)*`.
- *Proposed.* "… on a group whose only content is one of these, or such a group" (nesting); and decide the others.
- *rp-core now.* Nesting counts; the other shapes do not and are reported as a hole (R3-10).

**P3-23. §10.3: "a pattern that doesn't compile after interpolation".**
- *What.* With tags only in atom positions, every value escaped and wrapped, and comments removed at load and at run
  time, rp-core found no `find` that passes load and fails to compile at run time.
- *Where.* §10.3.
- *Why it matters.* Harmless, but a test can no longer reach the path; the sentence suggests a case that does not
  exist.
- *Proposed.* "(this cannot happen for a valid transform; engines may keep it as a guard)".
- *rp-core now.* Keeps the path as a guard; its test edits a compiled find.

### C.5 Diagnostics and `data` (§7.8, §14)

**P3-24. §14: `data.check` names that are missing or overlap.**
- *What.* (a) A file that is not JSON, or not a `mors.preset`, has no name in the list. (b) With an empty number
  range every default violates the declaration: `number_range`, `option_default`, or both? (c) A capture or
  transform pattern that does not compile is also not portable: `regex_pattern` only, or also
  `capture_not_portable` / `transform.not_portable`?
- *Where.* §14 `data.check`, §4, §10.4.
- *Why it matters.* `data.check` is normative; counts are compared.
- *Proposed.* (a) "`schema` (the document is not JSON or not a MORS preset, or fails the schema)"; (b) and (c) "one
  report: `number_range`; `regex_pattern`".
- *rp-core now.* `schema` (R3-14); one report each, `number_range` and `regex_pattern`. The fixtures avoid (b) and
  (c).

**P3-25. §14: the `logic.limit` row.**
- *What.* The row still says "the block contributes nothing", while §7.8 now also covers a `when` (false) and
  transform tags (skipped for that message). Which limit a transform tag's text over 1 MiB reports is not said
  (`output` is "per block").
- *Where.* §14, §7.8.
- *Why it matters.* `data.limit` is normative.
- *Proposed.* Row: "7.8"; §7.8: "a transform tag over 1 MiB is `size`".
- *rp-core now.* `size` (R3-15).

**P3-26. §14 "patterns that don't compile" and literal `matches()` patterns.**
- *What.* `preset.invalid` covers "patterns that don't compile"; §7.5 makes a literal `matches()` pattern that is
  invalid `logic.parse` at the literal. `matches('a', '[')` fits both.
- *Where.* §14, §7.5.
- *Why it matters.* Count and code are compared.
- *Proposed.* §14: "capture and transform patterns that don't compile (`regex_pattern`)".
- *rp-core now.* One `logic.parse`.

**P3-27. §7.8 and FORMAT: load errors compare code and first position only.**
- *What.* §7.8 "conformance compares codes and the first position only" (echoed by FORMAT) contradicts §14, which
  makes `data.check` of `preset.invalid`, a load error, normative; read literally, no case can ever compare it.
- *Where.* §7.8, §14, tests/FORMAT.md.
- *Why it matters.* The new `gate-*` cases compare `data.check`.
- *Proposed.* §7.8 "… codes, the first position and the normative `data` members of §14". FORMAT proposal 1
  (MORS `8bc173e`) says so for cases.
- *rp-core now.* Compares the listed normative members.

**P3-28. How many diagnostics one schema violation gives, and whether the file is refused.**
- *What.* (a) The text has no "one diagnostic per violation" rule, and validators differ: one error, a summary plus
  the closest shape's detail (rp-core, for a `oneOf` miss), or one per alternative. (b) §7.8's list of what an engine
  that runs an invalid preset skips is silent on schema errors: is the whole file refused, or the item?
- *Where.* §7.8, §14.
- *Why it matters.* `gate-schema-01` (`as` on `append` is necessarily a `oneOf` miss) cannot pin a count no text
  supports; partial loading would change every result.
- *Proposed.* (a) "how many diagnostics a schema violation gives is up to the validator"; FORMAT proposal 2 (MORS
  `8bc173e`): a case lists one `schema` item per violation and further `schema` diagnostics of a refused preset are
  not extra. (b) "A file that fails the schema is refused as a whole."
- *rp-core now.* Refused whole (R3-13), two diagnostics for a `oneOf` miss; the runner follows the proposal.

**P3-29. FORMAT cannot say that a preset is refused.**
- *What.* §7.8 "Validators MUST reject such a preset"; FORMAT has no way to say a case expects the refusal, or
  whether such a case lists `messages`.
- *Where.* tests/FORMAT.md.
- *Why it matters.* `gate-schema-01/-02` list only `diagnostics`; rp-core's runner first treated the refusal as a
  case error.
- *Proposed.* "A case whose preset is refused lists only `diagnostics`; any other expectation is a difference."
- *rp-core now.* As proposed (`CaseRun.refused`, `feb7651`).

**P3-30. A SHOULD diagnostic against "no extra diagnostic".**
- *What.* The load-time `lore.unbound_anchor` (§6.3) is a SHOULD, but FORMAT forbids extra diagnostics, so a case
  whose preset places neither character anchor cannot pass both kinds of conforming engine. D-6 is the same shape.
- *Where.* §6.3, §14, tests/FORMAT.md.
- *Why it matters.* Every new preset had to add a `lore_after` block to sidestep it.
- *Proposed.* Make it MUST or MAY consistently, or let FORMAT ignore unlisted SHOULD diagnostics.
- *rp-core now.* Warns (SHOULD followed).

**P3-31. "A `path` to the member".**
- *What.* §14 does not say which member a path names: for a duplicate (the first or the second item), for
  `unknown_group` (the block or its `group`), for `transform.not_portable` and `capture_not_portable` (the item, its
  `find`/`pattern`, or its `flags`), for a `capture.error` of a failed matching (the capture or its `pattern`).
- *Where.* §7.8, §14.
- *Why it matters.* `path` is compared when listed; the fixtures leave it out on every such item.
- *Proposed.* "the member that holds the mistake (`group`, `find`, `pattern`); a duplicate names the later item".
- *rp-core now.* The later item's `id`; the referring member (`/blocks/<i>/group`, `/groups/<i>/parent`);
  `/transforms/<i>/find`; `/captures/<i>/pattern`, also for a matching failure.

**P3-32. Listed informative `data` members.**
- *What.* FORMAT compares normative members "only when the expected item lists it", but does not say what a runner
  does with a listed informative member (the Logic table lists `check` and `reason`).
- *Where.* tests/FORMAT.md, §14.
- *Why it matters.* §14 says "conformance compares only them".
- *Proposed.* "Listed informative members are not compared."
- *rp-core now.* Ignores them, in the case runner and the Logic table runner.

### C.6 The test formats

**P3-33. `captures` records for captures that did not run.**
- *What.* FORMAT says lists of records "must have the same length", but not whether `captures` holds a record for a
  capture that was inactive, skipped as invalid or did not match.
- *Where.* tests/FORMAT.md.
- *Why it matters.* The length is compared.
- *Proposed.* "one record per capture of the preset, in document order; one that did not run or match has
  `no_match: true`".
- *rp-core now.* As proposed; the new cases follow the existing ones.

**P3-34. No Logic row kind for capture conversions or flagged patterns.**
- *What.* The brief asks for Logic rows for `as: "bool"` values and `\p{L}` without `u`. The table reaches regexes
  only through `matches()` (always `u`) and the `transform` check context (tags only), and has no row kind for a
  capture conversion. Nor does the `transform` context say whether a tag stands in `find` or in `replace`, which
  §10.3 now treats differently.
- *Where.* tests/FORMAT.md, brief §3.
- *Why it matters.* These became cases (`beacon-bool-01`, `-fail-01/-02`, `buoy-portable-01`,
  `quay-capture-escapes-01`), which is heavier.
- *Proposed.* If rows are wanted, a `capture_op` row kind (`{as, text}` → value or `fails`), and a `find` / `replace`
  member on the `transform` context.
- *rp-core now.* Cases only.

**P3-35. `tests/README.md` lagged the text.**
- *What.* The README on `main` said the `limit` names are the table's own and that the text names no `data`
  vocabulary; the table's description and §14 now name them.
- *Where.* tests/README.md.
- *Why it matters.* Contradicted the table it describes.
- *Proposed.* Done in the fixtures commit `3c7934f` (Status paragraph rewritten).
- *rp-core now.* —

**P3-36. The MORS checker lags revision 3.**
- *What.* Not a text problem, noted for the editors. Run on `b634377` (the inline presets passed to `checkText`):
  - `buoy-tags-01` (6 expected `logic.parse`): the checker gives the 4 in `replace` and misses the 2 tags in a class.
  - `buoy-tags-02` (11 expected `logic.parse`, no warning): the checker gives 6 errors (2 `regex_pattern` for the
    group-name and backreference-name tags, the 4 control, empty and unterminated ones) and 6 `not_portable`
    warnings (quantifier braces, the four escapes, the unterminated tag), following the letter of §10.4 (P3-14).
  - `buoy-requires-01`: it misses the tag in a class and gives the requires-level warning, which §10.4 now limits to
    valid transforms (`when_bad` is invalid).
  - `buoy-portable-02` and `buoy.json`'s former `nest` / `pair`: it flags `pair` (`(.{2})*(.)*`) and not `nest`
    (`((.))*((.))*`), the opposite of rp-core's reading R3-10 on both (P3-22).
  - `tide-profiles-09`: it derives Core and State without Logic (not cumulative), though it still warns.
  Its own test passes, because presets with load errors are inline in their cases (the repository requires every
  file in `tests/preset/presets/` to load without errors; `buoy.json` and `pier.json` do).
- *Where.* tools/checker.
- *Why it matters.* The checker and the fixtures disagree.
- *Proposed.* Update the checker to §10.3, §10.4 and §13 as revised.
- *rp-core now.* —

### C.7 Added after review

**P3-37. Where a run-time `matches()` diagnostic points.**
- *What.* A computed `matches()` pattern that is not allowed gives `false` + `logic.type` at run time. §7.8 asks a
  diagnostic for "the item id and source position", but not which position for a call (the call, the pattern
  argument, or the offending quantifier inside a value that has no source position).
- *Where.* §7.5, §7.8, §14.
- *Why it matters.* Positions are compared when listed; the new rows `fn.matches_dynamic_count_1001`, `_1000000`,
  `_open_1001` and `fn.matches_dynamic_group_broad_adjacent` carry the reading.
- *Proposed.* "A run-time diagnostic of a call points at the start of the call."
- *rp-core now.* The start of the call, as the older row `fn.matches_dynamic_invalid`.

## D. The fixtures

On MORS branch `tests-rev3` (from `ca59428`), four commits, not pushed:

- `8bc173e` — tests/FORMAT.md only, both marked "proposed (rp-core, 2026-12-23)": (1) load errors also compare the
  §14 normative `data` members the expected item lists (P3-27); (2) one `schema` item per violation, further
  `schema` diagnostics of a refused preset are not extra (P3-28).
- `3c7934f` — the fixtures (43 files).
- `19443f2` — tests/FORMAT.md only, marked the same way: (3) for a load error, "first position" is its `path` and
  `pos`, and `level` and `id` compare when listed (several `buoy-tags` items share a column and differ only by
  `path`).
- `b634377` — review fixes (23 files): splits and new cases, listed below.

**How.** The inputs (presets, cases and rows without expectations) were written first; two derivations from the
revision 3 text were made by hand and independently, without running rp-core. They agreed on every value that
decides pass or fail; they differed only on which members to list (settled by FORMAT and the existing cases'
practice). Then rp-core ran them: 38 of 44 cases passed at once. Of the six differences, five came from two bugs in
rp-core's case runner (positions compared with rp-core's own `offset`; a refused preset treated as "did not run"),
fixed in `feb7651`. The sixth, the count of schema diagnostics in `gate-schema-01`, is not decided by the text: it was
settled by FORMAT proposal 2 and reworded `gate-schema-*` readings, and the runner follows the proposal. The three
presets with deliberate load errors were also moved inline into their cases, because the MORS checker's own test
requires every file in `tests/preset/presets/` to load without errors. No fixture was changed where the text decides.
The Logic table: 625 of 625 rows pass. Every preset is original, CC0, `org.mors-rp.tests.*`, "MORS contributors"
(except the inline document of `gate-schema-02`, which by design is not a MORS preset); no reading cites rp-core's
ids.

**Cases added (28).**
- `ledger-continue-manual-01` … `-05` (W2-20 a): the snapshot with the target's manual commits in order (01); a
  manual commit the captures do not see, which replays after them (02); a target with a manual commit and no commit
  of its own (03); a manual commit made on top of the capture part, skipped in the snapshot and applied after (04);
  one that never applies, reported at each replay (05, R3-16).
- `beacon-bool-01` (N-9.4-2): `yes`, `OFF`, ` 1 `, `No` on a remove, values padded with U+00A0 and U+3000; the set
  applies. `beacon-bool-fail-01` (`maybe`) and `-02` (`yeſ`, U+017F, which Unicode case mapping would turn into
  `YES`): the set fails; `reason` left out (P3-1).
- `buoy-portable-01` (W2-29, W2-32): `\p{Lu}`, `\P{L}`, `[\p{L}]`, `\u{41}` without `u` not portable, with `u`
  portable; `(.)*(.)*` not portable; `z{2,1001}` portable (the 1,000 cap is `matches()`'s alone). No reading.
- `buoy-requires-01`, `-02` (W2-34): an invalid non-portable transform (through its `when`) and one invalid through a
  tag in a class give no requires-level report; a valid non-portable one brings it back.
- `buoy-tags-01` (W2-26, W2-27): a tag and a comment tag in a class, control, empty and unterminated tags in
  `replace`: 6 expected diagnostics, positions included; three valid transforms still run.
- `quay-capture-escapes-01` (W2-29 for captures): `\p{Lu}` and `\u{41}` without `u` are `capture_not_portable`.
- `gate-reserved-exempt-01` (W2-36): a `cases` key `proxy` and a `password` entry inside a default; valid, runs.
- `gate-invalid-01` … `-03` (W2-39): one mistake per static check, each with its §14 `data.check`.
- `gate-schema-01` (N-9.4-4): `as` on `append` is `schema`, the file refused (R3-13); `gate-schema-02`: another
  `format` is `schema` (R3-14).
- `tide-profiles-01` … `-08` (W2-37): a missing State; defaults that do not count; State brings Logic; an empty
  list; an invalid transform still counts (R3-2); a superset; `evaluate: "early"`; three missing in one warning.
- `ferry-options-02` (N-4-2): a non-integer stored for an `integer` option is `range`, with the implicit default.

**After review (`b634377`).** Two cases mixed points the text decides with readings, so an engine with another
reading would have failed the whole case; they were split, and the coverage gaps the review found were filled:
- `buoy-tags-01` keeps only misplaced tags whose pattern is portable once the tag is replaced (so its expectation
  does not depend on R3-17) and gained an unterminated tag in `replace`; `buoy-tags-02` (new) has the tags in group
  names, backreference names, quantifier braces and escapes and the malformed tags in `find`: 11 expected
  diagnostics, carrying R3-17. Its position reading now names the grammar: the syntax rules of the `u` flag (R3-5).
- `buoy-requires-01/-02`: `tag_bad` is `he+[a{{ opt.mark }}]`, portable apart from the tag.
- `buoy-portable-02` (new, inline): `nest` and `pair` (R3-10) moved out of `buoy.json`.
- `pier-capture-reasons-01` … `-04` (new, preset `pier.json`): the capture failure reasons `not_a_map`, `path`, `json`
  and `patch`, one failing operation per case.
- `tide-profiles-09` (new): a read of `chat` with no variable declared is State.
- Readings dropped where the text settles them (`tide-profiles-04`: Core is used because `blocks` is required; the
  escape list in `buoy-portable-01` and `quay-capture-escapes-01`, whose patterns have no other `u`-dependent
  escape; the lazy row, below); kept or restored where it does not: numeric-string elements of `min`/`max`
  (`fn.min_max`) and which commit a continue's `commit` names (`ledger-continue`, `ledger-continue-manual-01` …
  `-05`).
- README: 51 cases, "without load errors", the FORMAT note also names `quay-capture-escapes-01`.
rp-core passes all 51 cases and all 625 rows; nothing in rp-core changed for them.

**Cases changed (11).** §14 `data` added to `ferry-options` (six `data.reason`), `ledger-state` and
`lock-capture-fail` (`capture`, `match`, `op`, `reason`), `tinker-logic` (`data.limit`). Readings the text now
settles were dropped from `ledger-continue`, `ledger-state`, `lock-capture-fail`, `lock-stopped`,
`quay-empty-sources`, `signpost-transforms`, `toll-no-history`, `toll-depth-blocks`, `kettle-null-ops`; the
`wharf` readings (Lore §6.3) stay.

**Logic rows added (42; 583 → 625).** Bare `opt`: `cond.option_when_bare_opt_*` (5), `cond.option_when_computed_member`,
`cond.option_when_member_then_index`, and bare `opt` allowed in `condition`, capture `when` and template contexts.
`matches()` counts at 1,000 / 1,001 / 1,000,000, literal and computed, open and range forms, leading zeros, braces
that are not quantifiers (15 rows). Group-wrapped broad wildcards: one and separated pass; adjacent, three, braced,
lazy, named, nested and non-capturing fail; two atoms, counted and alternation are not broad; computed forms (16
rows; a lazy `+?` counts as `+` because in ECMAScript grammar it is that quantifier made lazy, so the row carries
no reading since `b634377`). `fn.matches_negated_property_implicit_u` (R3-9). 27 rows lost a `reading` the text now
settles (`fn.min_max` got a shorter one back after review, for numeric-string elements);
`fn.matches_escapes` gained R3-9's; the two `*_quantifier_too_large` notes cite §7.5; the table's description says
`check` and `reason` are informative and `limit` normative.

**Not covered by a fixture.** D-1, D-2, D-3 and D-8 (rp-core unit tests only; rows proposed in B.1).

## E. Lore and Trace follow-ups

- **Native lore snapshots.** The editors renamed them (MORS `ca59428`): policy `native:sillybunny@3021edcae`, folder
  `tests/lore/native/sillybunny/`, ids `sillybunny-*`. rp-core re-vendored them in `c6fdaa0`; its native-policy
  matcher is now exactly that string, so any other native policy, `native:sillytavern@…` included, is skipped (the
  CHANGELOG reserves that prefix for snapshots of SillyTavern itself, which may differ from the build). The `KNOWN`
  key is `sillybunny-wi-keys-01`. All five snapshots pass as before (four clean, one with the known G-4 difference).
- **Lore regex triggers.** Lore §6.2 takes the rules of Preset `matches()` by reference, so the 1,000 cap (N-7.5-4)
  and `(.)*` as a broad wildcard (W2-32) now apply to Lore regex triggers. rp-core has no portable Lore evaluator
  (report only), so nothing changes in code; a dated section in `feedback/lore-0.1-notes.md` says so.
- **Trace.** rp-core's own `producer.policy` (`TRACE_POLICY`) is now `native:sillybunny@3021edcae`, the editors' name
  for the build its lore engine follows; the explain tests and docs that quote it were updated, and the report's
  rules line still names SillyTavern's rules. Trace 0.2 itself is not vendored: rp-core's copies under
  `test/fixtures/standards/` are hand copies. The hand copy of the worked example (`trace-harbor-town.json`) had been
  left at the old string; after review it matches MORS `ca59428`'s `examples/trace/harbor-town.json` byte for byte.
  The 0.2 spec text changed only in its policy example (`native:sillytavern@1.20.1`). Vendoring Trace under
  `VENDOR.md` is a later task.
