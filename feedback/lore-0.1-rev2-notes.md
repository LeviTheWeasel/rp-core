# MORS Lore 0.1, revision 2, and Trace 0.2, revision 2: notes from rp-core

> **Superseded in part:** Lore 0.1 revision 3 and Trace 0.2 revision 3 of 2026-12-23 (MORS c9710e5) answered this report; what rp-core did about it, and what is still open in the revised texts, is in [`lore-0.1-rev3-notes.md`](lore-0.1-rev3-notes.md). One line here was wrong when written: L2-28's "rp-core now" (the native producer put `regex_errors` on every decision that reached matching, `no_key_match` included, not only on `regex_error`); the correction is item L3-2 there. This report is kept as it was written.

rp-core, 23.12.2026. These notes answer the editors' brief of 2026-12-23 for MORS Lore 0.1 revision 2 and Trace 0.2
revision 2, which answer rp-core's notes on Lore 0.1 (`feedback/lore-0.1-notes.md`, which stays as the editors
triaged it, apart from a pointer line to these notes). The Preset 0.1 revision 4 rows of the same brief are in `feedback/preset-0.1-rev4-notes.md`; the Trace
rows are here, because Trace revision 2 follows Lore §6.9. The target is MORS-RP/mors `main` at `ff1831c` (spec
commit `5a435d8`): `spec/lore/0.1/spec.md` sha256 `ce9d6b8c…`, `schemas/lore/0.1/schema.json` `341b2da5…`,
`spec/trace/0.2/spec.md` `f277025c…`, `schemas/trace/0.2/schema.json` `ac5b7001…`, `tests/FORMAT.md` `0effd667…`
(all seven hashes of the brief are pinned in `test/mors-preset/vendor.test.ts`).

The work was done in this order. The whole diff of the three specs, the schemas and FORMAT (from the texts rp-core
last vendored) was read against rp-core, the brief's tables row by row and every other changed sentence. rp-core was
changed for every table row and for the out-of-table sentences that answer one of rp-core's own notes or that show a
plain rp-core defect (section C). The new and changed fixtures' expectations were derived from the text by hand,
twice and independently, without running rp-core; the two derivations were adjudicated, and only then compared with
rp-core: no difference was left for the text to settle, so no fixture was bent and no rp-core code changed in that
step. The rule was the same as before: **explicit text wins**; where the text is silent or contradicts itself,
rp-core takes a labelled reading (a code comment, a test and an item here), and the fixtures either sidestep the
point or carry a `reading`.

What rp-core is, for these specs. rp-core's lore engine (`src/lore/**`) follows the native rules of the build it was
written against (`native:sillybunny@3021edcae`) and is not a portable Lore engine; that did not change. New in this
round is a standalone Lore **validator**, `src/mors/lore/check.ts` (a library: the schema, §3.1, §3.2 and the §6.8
lints), and the test adapter `src/mors/lore/case.ts`, which runs `portable` cases through the validator and then the
native engine wherever that engine can represent the case. rp-core's trace producer (`rp-core explain`) is native and
produces no portable traces. Every "rp-core now" below was checked against rp-core on 23.12.2026.

**Ids.** `LS-n` are the ids of the Lore notes, which the brief's table uses; `P63-n` the ids of their Preset §6.3
section; `D4-n` a sentence outside the brief's tables where rp-core differed (section C); `R4-n` a reading rp-core
takes for these revisions (labelled `R4-n` in code and tests; the list is shared with the Preset notes, and the ones
that live in the Lore and Trace code are in section D.1); `L2-n` a problem in the Lore revision 2 or Trace revision 2
text (section D).

**Sections.** A. The brief's Lore table. B. The brief's Trace table. C. Differences outside the tables: implemented,
accepted or reported. D. Problems in the texts: the readings, the two editorial points, the rest. E. The fixtures.

**Counts.** A: 15 rows, all done (11 with a code change, 4 already so or not applicable). B: 3 rows, all done. C: 28
items (9 implemented, 7 accepted with no change, 12 reported). D: 11 readings in Lore and Trace code, 2 editorial
points, 39 problems (five of them, L2-5, -9, -20, -22 and -24, already answered by the text and kept as editorial).
E: 3 new Lore cases and 3 new books, all 40 existing cases and the roll table changed (two rows replaced), no FORMAT
proposal; after the review, 9 cases and the roll table touched again (`bc34d6a`).

**Commits.** rp-core branch `mors-rev4` (from `main` `31f1642`): `7f5a953` (vendor `ff1831c`, schema `maximum` and
`default`, Trace `invalid`), `3aabc90` (the Preset rows, including the Lore slot drops), `6439054` (Lore validator and
case adapter), `0d12d20` (Trace field rules in explain), `f43572d` (re-vendor the fixtures), `7ea4455` (these notes
and the docs), and the review-fix commit after it (code, tests, re-vendor, these notes). MORS branch `tests-rev4`
(from `ff1831c`): `176f551` (Lore fixtures), `f261c4d` (Preset fixtures), `bc34d6a` (review fixes to both). Neither branch is pushed; the pull request the brief asks for is not opened yet.

## A. The brief's Lore table

Files are under `src/mors/lore/` unless they say otherwise; tests are in `test/mors-lore/`. "Validator" is
`check.ts`, "adapter" is `case.ts`. The validator runs in the adapter for `portable` cases only, before the books are
mapped onto the engine; native snapshots keep the native behaviour.

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| LS-18 | done, no change | The engine never tied text recursion to `scan.sources` (`src/lore/engine.ts`: the lore buffer is scanned from the first recursion loop whatever the sources); the adapter accepts `lore` in `sources` and it changes nothing. Comment only. | — | `6439054` |
| LS-46 | done | Validator: `unknown_parent` and `parent_cycle` are `lore.lint` warnings (informative `data.check`), the entry stays valid and its `parent` is ignored. Parents resolve over every entry of the book with a non-empty string id as written; `parent_cycle` once for each entry on a cycle (a self-parent counts), none for an entry whose chain only leads into one. `lore-static-unknown-parent-01` now passes whole; `lore-static-parent-cycle-01` differs only in the native tie order (section E). Since the review, lints go on valid entries only: an invalid entry gets no `unknown_parent`, `parent_cycle` or `group_select`. | R4-5, R4-19 | `6439054`, review fix |
| LS-45 | done | Validator: `zero_weights` only for a group of a book without a namespace whose effective `select` is `weight`, when the weights of those members total 0; every member of such a group is invalid, one finding each. Other zero totals reach the engine, whose own rule applies. | R4-8 | `6439054` |
| LS-44 | done | Validator: one `lore.invalid` per (invalid entry, check), with the entry's ref; `duplicate_id` on every sharer, same ref; several failing triggers of one entry give one `regex_pattern` finding. Book-level findings carry the binding id and count once per (book, check). | R4-6, R4-7 | `6439054` |
| LS-47 | done | Adapter: an invalid entry is taken out of the engine input (so it cannot match, spend budget, win a group or wake anything) and gets the decision `{result: stopped, stage: eligibility, reason: invalid}`, plus `regex_errors` (the failing trigger patterns as written, in trigger order, once each) when it failed `regex_pattern`; no `pass`, `matched_keys`, `via` or `cost`. Entries of a book that is not bound get no decisions. `lore-static-duplicate-01`, `-regex-01`, `-regex-02`, `-window-01`, `-zero-weights-01` pass whole. | R4-4, R4-10, R4-11 | `6439054` |
| LS-2 | done, no change | The engine reports no group rolls (its group choice uses its own stream; `lore-group-weight-01` keeps its KNOWN pointers). The new address is checked where rp-core computes §6.7 rolls: `test/mors-lore/roll-vectors.test.ts` recomputes all 16 rows, the two new `lgroup` rows included. | — | `f43572d` |
| LS-8 | done | Validator: a group's effective `select` is the `select` of its first member, in (binding rank, binding id, entry id) order, that is valid apart from `zero_weights`; one `group_select` lint (`lore.lint`, warning) for each member whose `select` differs, with that member's ref. Adapter: the group runs on the engine when its effective `select` is `weight`, else the case is unsupported (`lore-group-select-01`: effective `order`). | R4-8, R4-9 | `6439054` |
| LS-63 | done, no change | The engine's fired set already is the admitted set, placement stops included and budget stops excluded; the adapter takes a case's `activated` lists as given. Comment only. | — | `6439054` |
| LS-12, LS-64 | done | LS-12: no engine change (D-290); the native group rule lets a sticky member win, which agrees with §6 step 6 for one sticky member and can differ for two (no case has two). LS-64: the adapter now marks an `activated` entry that was sticky at that message as a sticky reinjection (`why: sticky`), which starts no window, so stickiness cannot renew itself; the engine already did so on its own path. Sticky candidates are reported at pass 0 (§6.9 is silent: L2-22). | — | `6439054` |
| LS-24, LS-50 | done | LS-24: the adapter maps only `chat` (with `lore`, which changes nothing); a case with an entry whose sources leave out `chat`, or list another source, is unsupported, so `chat` is never scanned unlisted. LS-50: an empty `greetings` list and `timing` with zero `sticky`/`cooldown` no longer make a case unsupported. | — | `6439054` |
| LS-40 | done, not applicable | rp-core's lore matcher is re2js, an automaton-based matcher, so the time budget and `lore.regex_timeout` are never due; no case relies on them. | — | — |
| LS-89, LS-90 | done | Validator: the Lore schema (`schema-0.1.json`, a byte copy of the vendored schema, run by the shared interpreter, which gained `maximum` and `default`); `budget_units` is a schema failure (check `schema`), not a check of its own. A repeated regex flag fails `regex_pattern`, and its pattern is listed in `regex_errors`; a flag outside `imsu` is a schema failure, and one that is also repeated (`gg`) fails both checks. | R4-11 | `7f5a953`, `6439054` |
| LS-91 | done | Validator: §3.2 reserved names (the list of Preset §12) at any depth; under `/entries/<i>` the entry is invalid (`reserved_name`), elsewhere the book is not bound; `book.state` and `activation.when` are not walked. | R4-6 | `6439054` |
| E-2, D-RE2 | done | Validator: a regex trigger is checked as `matches()` checks a literal: ECMAScript syntax with `u`, no lookaround or backreference, no braced number above 1,000, the nested product at most 1,000 (one helper, `repeatCountError` in `src/mors/preset/logic/functions.ts`, shared with Preset), and the §10.4 portable rules. re2js is not used for the decision: it drops `x{0}` before its own count, so `(?:(?:a{1000}){0}){2}` compiles there although the product rule refuses it. Adapter (since the review): a portable trigger reaches the engine as the RE2 translation `matches()` uses (`translatePattern`: `\s`, `.`, `\u{…}`, `[^]` keep their ECMAScript meaning; `s` folds into `.`), so it means what §6.2 says; `^`/`$` under `m` (ECMAScript ends lines at `\r`, U+2028 and U+2029 too) and a valid trigger re2js still refuses make the case unsupported. Before, the pattern went to re2js as written, with RE2 meanings. `lore-regex-count-01` passes whole. | R4-15 | `3aabc90`, `6439054`, review fix |
| P63-1, -3, -4, -6, -7, -9, -11, -12 | done | Preset assembly (`src/mors/preset/assemble.ts`): the drop set is decided before the prompt transforms, and dropped entries (an unplaced named outlet, Author's Note slots while the note is out, an ordinary slot with no placed anchor and no fallback) are not transformed; transform records keep each entry's full-list index; `lore.unbound_anchor` counts use the slot's entries. Append slots: field, `"\n\n"`, slot text, one separator per slot, never a fallback (as before). Adapter: Author's Note entries dropped with the note stop at placement with `unbound_slot`, placement status `unbound`, `requested` at their own slot, no diagnostic, never `lore.unbound_anchor`. Detail in the Preset notes (A, P63-12). | R4-3 | `3aabc90`, `6439054` |

The brief's other Lore parts:
- **§1 Vendor and re-read.** Done (`7f5a953`): the three specs, the three schemas, `tests/**` and the examples from
  `ff1831c` in one run of `tools/vendor-mors.ts`, no per-file overrides; then the new and changed fixture files from
  MORS `tests-rev4` with per-file `--at` (`f43572d`).
- **§3 Fixtures.** Done on MORS `tests-rev4` (section E).
- **§4 Feedback.** This file and the Preset notes.

## B. The brief's Trace table

Files are under `src/explain/` unless they say otherwise; tests are in `test/explain/`.

| Row | Done | How (the behaviour now) | Readings | Commit |
|---|---|---|---|---|
| T1 | done | Eligibility reason `invalid` in the vocabularies (`types.ts`), the words ("has a mistake", "has a mistake, so it never runs: a broken pattern …" with `regex_errors`), the glyph `x`; the native producer's never-produced list in the tests (`NEVER_PRODUCED`, `test/explain/acceptance-mapping.test.ts`) includes it (its engine has no static checks). The Lore adapter produces it for portable cases (A, LS-47). | — | `7f5a953` |
| T2 | done, no change | The native producer counts timers in chat messages (`native:sillybunny@3021edcae`, Lore Annex A "Timers"), as before; the report's words say "messages". rp-core produces no portable traces, so the generation wording is not needed. | — | — |
| fields | done | `pass`: from 0; on `no_key_match` it is 0 whatever loop judged the entry last (out of table, C.1); `recursion_limit` keeps the loop that would have run. `matched_keys`: the primary keys that matched, once each, in book order, no secondary keys, computed in `map.ts` from the entry's keys (`DecisionContext.primaryKeys`, passed by the trace builder and the adapter; a regex trigger is listed by its pattern as written). `woken_by`, a bare `group.name`, `budget.used` with `limit: null`: already so; now pinned by tests from a real engine run. `cost.left`: the room, limit − used, unclamped (negative after budget-exempt text), from a new explain-only verdict field `room` in `src/lore/engine.ts` (behaviour-neutral; the engine's clamped `detail.left` is unchanged); the report says "the budget was already N over" for a negative left. `unsupported_condition` under `portable`: the adapter compares portable cases with its own capability list (`PORTABLE_CAPABILITIES`, which claims `reason.unsupported_condition` and, since the review, `reason.window`), not the native producer's. The budget words say why an entry that needs exactly the room left is cut ("…, and the lore budget must stay below its limit"), since `left` is now limit − used while the engine's check stays strict. | R4-18 | `0d12d20`, `6439054`, review fix |

The Trace text and schema are now vendored (`spec/trace/0.2/spec.md`, `schemas/trace/0.2/schema.json`,
`examples/trace/harbor-town.json`, through `tools/vendor-mors.ts`, `7f5a953`); the explain tests read them, and the
hand copies rp-core kept under `test/fixtures/standards/` are gone. The worked example passes the schema test; it
still differs from the field rules in three small ways (L2-31).

## C. Differences outside the tables

The brief: "If a sentence now says something different from what rp-core does and it is not in these tables, that is
a mistake in the spec: report it." Walking the diff found 25 such sentences; the review of the branch added three
(D4-15, D4-16, D4-17). Where the sentence answers one of
rp-core's own notes (the CHANGELOG "Decided" and "Settled" lists) or shows a plain rp-core defect, rp-core now does
what it says (C.1). Where the editors took another answer than rp-core proposed and rp-core's code already agrees, or
nothing in rp-core depends on it, the answer is accepted with no change (C.2). The rest is reported only (C.3);
rp-core is unchanged there.

### C.1 Implemented

**D4-1. Trace §2: `pass` is 0 on `no_key_match`.** *Implemented.*
- *What.* Trace §2 field rules: "On `no_key_match`, `pass` is 0", with no policy scope; Lore §6.9 says it for the
  portable policy. rp-core's LS-104 proposal ("the last pass that ran") was not taken.
- *Where.* Trace §2; Lore §6.9.
- *Why it matters.* rp-core's native producer reported the last loop that re-judged the entry.
- *Proposed.* No text change; but see L2-25 on the scope.
- *rp-core now.* `pass: 0` on `no_key_match` in `map.ts`, for the native producer and the adapter (`0d12d20`);
  `test/explain/gen-trace.ts` follows. KNOWN lost `lore-timers-swipe-01` `/decisions/1/pass`, which now agrees.

**D4-2. Lore §6.8: `lore.invalid` is an error.** *Implemented.*
- *What.* The §6.8 table gives every code a level; FORMAT compares `level` when listed.
- *Where.* Lore §6.8; FORMAT diagnostic items.
- *Why it matters.* The adapter emitted diagnostics without `level`, so a case listing one failed.
- *Proposed.* No text change.
- *rp-core now.* Every adapter diagnostic carries `level`: `lore.invalid` error, `lore.lint` warning (`6439054`).

**D4-3. Lore §8 and FORMAT `cost`: an unlisted `fixed` cost.** *Implemented, and the first editorial point (L2-1).*
- *What.* FORMAT: "a runner that needs the cost of an unlisted entry reports the case as invalid". The adapter costed
  such an entry at ⌈code points ÷ 4⌉, which is neither FORMAT nor rp-core's own LS-60 proposal (cost 0).
- *Where.* Lore §8; FORMAT `cost`.
- *Why it matters.* A case with a gap in its cost list ran with a cost no text gives.
- *Proposed.* L2-1.
- *rp-core now.* A case whose `fixed` costs leave out any entry of a bound book is `invalid`, with the entry named
  (reading R4-2: "needs" read statically; `6439054`). All vendored `fixed`-cost cases list every entry.

**D4-11. Lore §6 step 8: a merged `context_fraction` budget.** *Implemented.*
- *What.* "A `context_fraction` budget is that fraction of the host's context size, in the cost function's units,
  rounded down"; FORMAT's `context` is adopted. The adapter treated such a budget as unlimited.
- *Where.* Lore §6 step 8; FORMAT `context`.
- *Why it matters.* A plain rp-core defect: a budget silently ignored.
- *Proposed.* No text change (but L2-32 on `budget.limit` for such a budget).
- *rp-core now.* ⌊fraction × `context.tokens`⌋ when the case gives the context size, the product taken as decimal
  since the review (L2-41); otherwise the case is `unsupported` with the reason (`6439054`). No vendored case has a merged `context_fraction`.

**Lore §5: entries with empty text are not joined.** *Implemented.*
- *What.* Lore §5 joins the entries of a slot; an entry with empty content adds nothing and no joiner. Preset §6.3
  joins "as the lore spec says". rp-core joined empty texts too (a stray joiner).
- *Where.* Lore §5; Preset §6.3.
- *Why it matters.* A plain rp-core defect.
- *Proposed.* Say what happens to an entry a prompt transform turns into `""` (P4-15 in the Preset notes).
- *rp-core now.* An entry whose text is `""` at join time, after the prompt transforms, is left out (reading R4-3;
  `3aabc90`); whitespace is text.

**Trace §1: `unsupported_condition` is required under `portable`.** *Implemented (also in B, the "fields" row;
listed here because it needed a capability list rp-core did not have).*
- *What.* The adapter compared portable cases under the native producer's capabilities.
- *Where.* Trace §1; FORMAT `requires`.
- *Why it matters.* A portable case listing `unsupported_condition` would have been skipped as not claimed.
- *Proposed.* L2-33.
- *rp-core now.* `PORTABLE_CAPABILITIES` in the adapter (`6439054`).

**D4-12. Annex A rewrite: stale reasons in rp-core's KNOWN list.** *Implemented (housekeeping).*
- *What.* Annex A now has rows for whitespace in keys, the recursion limit, timers in messages and ties in insertion.
- *Where.* Lore Annex A; `test/mors-lore/cases.test.ts`.
- *Why it matters.* Four KNOWN reasons quoted the old Annex.
- *Proposed.* No text change.
- *rp-core now.* The reasons quote the new rows (`7f5a953`, `f43572d`).

**D4-15. Trace §1 and Lore §6.9: the portable policy reports both bounds of `window` with `window`.** *Implemented
(found in review).*
- *What.* "The `portable` policy never produces `delay` … it reports both bounds of `window` with `window`"; §6.9:
  "`delay` is for native policies". The adapter maps `window.min_messages` onto the engine's `delay`, and a portable
  case got the stop as `delay` with `timers.delay_left` (hidden, because no portable case with only `min_messages`
  runs, and `reason.window` was not claimed).
- *Where.* Trace §1; Lore §6.9.
- *Why it matters.* A plain rp-core defect in the test adapter.
- *Proposed.* No text change (see L2-33 on whether `window` is required under `portable`).
- *rp-core now.* For portable cases the stop is reported as `window`, without `delay_left`, and
  `PORTABLE_CAPABILITIES` claims `reason.window`; native snapshots keep `delay`. The engine's `budget_overflowed`
  (which portable never produces either) stays a KNOWN native difference (the budget walk, `lore-names-01`).

**D4-16. Trace §2: `placement.requested` is where the entry asked to go.** *Implemented (found in review).*
- *What.* The adapter copied every fired entry's `placement` into the case decision with `requested: {anchor:
  "other"}` (only Author's Note entries dropped with the note had their own slot) and, for a delivered entry, a
  `delivery: 0` that points at nothing (a lore case has no deliveries).
- *Where.* Trace §2 `placement`; FORMAT `decisions` (any Decision field may be listed).
- *Why it matters.* A case that lists `placement` would have failed on rp-core's error.
- *Proposed.* Say what `placement.delivery` is in a lore case (L2-40).
- *rp-core now.* `requested` is the entry's own slot (`at_depth` with depth and role, `named` with the outlet), and
  the case decision keeps `requested` and `status` only.

### C.2 Accepted, no change

Each of these is an answer the editors gave differently from what rp-core proposed in the Lore notes, or a change
rp-core takes as it is; rp-core's code already agrees, or no conformance path depends on it.

- **D4-13. The `slot` feature name.** The second editorial point (L2-2). The adapter emits no `lore.unsupported` (a
  case it cannot represent is `unsupported` as a whole), so nothing changed in code.
- **D4-17. The Lore schema is strict** (CHANGELOG Lore rev 2: unknown members are not allowed; §4.3 no longer
  promises to keep them). rp-core gets it as it is: `src/mors/lore/schema-0.1.json` is a byte copy of the vendored
  schema.

- **D4-6 (LS-66). Lore §6.4: stopped replies record no history**, kept or not. Consistent with Preset (no commit for
  a stopped reply). rp-core's native timers are not a conformance claim; no case has a stopped reply.
- **D4-7 (LS-36). Lore §6.1: boundary neighbours are read in the folded text** for a case-insensitive key. Better
  than rp-core's NFC-buffer proposal (a match can start inside an expansion). No case depends on it.
- **D4-8 (LS-88). Lore §6.2: an empty regex match counts.** The engine and `matches()` already count it. The SHOULD
  lint that comes with it has no code (L2-13).
- **D4-9 (LS-28). Lore §6 step 4: tag, evidence, `always`, sticky and requested candidates skip `secondary`.** The
  adapter has no tag or evidence routes; `lore-secondary-01` agrees. One sentence is still worth adding (L2-24).
- **D4-10 (LS-76). Lore §6.3: evidence for unknown entries is ignored silently**, no diagnostic. Evidence is
  unsupported in the adapter.

### C.3 Reported only

- **Lore §4.2 suppression under `profile: "keyword"`.** The adapter does not suppress entries with Extended
  conditions and emits no `lore.unsupported`; a case that needs it (`lore-unsupported-01`) stays unsupported. Not a
  text problem; an rp-core gap in test tooling.
- **Trace §2 `regex_errors`: exclusive or not.** rp-core lists `regex_errors` only on `invalid`, but reads the rule as
  non-exclusive (L2-28).
- **Lore §6.8 against itself (and §4.2) for append and Author's Note slots.** rp-core follows §5.1 and the last
  sentence of §6.8 for slots the preset leaves unplaced: they never fall back and are never `lore.unbound_anchor`.
  The adapter represents both Author's Note slots and both append slots, so the §4.2 case (a slot the consumer does
  not support at all) never arises for them (L2-14).
- **Lore §6.2: "Validators SHOULD warn when a pattern can match the empty string".** No code in §6.8; rp-core does
  not warn (L2-13).
- **Trace §2 `pass` for `secondary_logic` and `regex_error` under a native policy.** rp-core keeps the loop that
  judged the entry last (L2-26).
- **FORMAT `budget_used` against Trace `budget.used`.** rp-core's adapter compares `budget_used` only where a case
  lists it (L2-17).
- **Lore §5.1 and Preset §6.3 on `at_depth`** (L2-15), **`exclude_recursion` against `recursion_limit`** (L2-19),
  **"could be woken"** (L2-18), **`budget.limit` without a token limit** (L2-32), **which history the lore chat is**
  (L2-21), **policy-optional against required under `portable`** (L2-33): no rp-core change; each a problem below.

## D. Problems in the texts

### D.1 The readings rp-core takes (Lore and Trace)

Each reading is labelled `R4-n` in the code and its tests; the fixtures that rest on one say so in plain words (no
rp-core ids). The Preset readings (R4-1, R4-3, R4-12 … R4-17) are in the Preset notes, C.1.

| Reading | What rp-core does | Code | Tests | Fixtures | Item |
|---|---|---|---|---|---|
| R4-2 | Under fixed costs, "needs" is read statically: every entry of a bound book must be listed, else the case is invalid. | `case.ts` | `cases.test.ts` (inline, "D4-3 / R4-2") | sidestepped (every list is complete) | L2-1 |
| R4-4 | A book that is not bound takes no part: its entries are not checked and get no decisions; only its book-level findings are reported. | `check.ts`, `case.ts` | `check.test.ts`, `cases.test.ts` | sidestepped | L2-11 |
| R4-5 | Parents resolve over every entry with a non-empty string id as written (valid or not, enabled or not), so a parent naming a duplicated id is not unknown; `parent_cycle` on each entry on a cycle, none on a chain leading into one. | `check.ts` | `check.test.ts` | `lore-static-parent-cycle-01` has no chain into the cycle; no duplicated parent | L2-9 |
| R4-6 | One `lore.invalid` per (entry, check): a reserved name that is also a schema failure gives both; two reserved names in one entry give one `reserved_name` finding. | `check.ts` | `check.test.ts` | sidestepped | L2-7 |
| R4-7 | An entry with no usable id (missing, not a string, empty) has the ref `<binding>/#<index>`. | `check.ts` | `check.test.ts` | sidestepped | L2-8 |
| R4-8 | A group's effective `select` is that of its first member, in (binding rank, binding id, entry id) order, that is valid apart from `zero_weights`; `zero_weights` then applies when that select is `weight`. A one-member group with weight 0 is invalid by the letter. | `check.ts`, `case.ts` | `check.test.ts`, `cases.test.ts` | nominal in `lore-group-select-01`, `lore-static-zero-weights-01` (no circularity arises) | L2-4 |
| R4-9 | One `group_select` lint per member whose `select` differs from the effective one, with that member's ref. | `check.ts` | `check.test.ts` | `lore-group-select-01` (count; `ref` left out) | L2-3 |
| R4-10 | An entry both disabled and invalid is reported `invalid`. | `check.ts` | `check.test.ts` | sidestepped | L2-10 |
| R4-11 | A repeated regex flag fails `regex_pattern`, and the trigger's pattern (as written, without flags) is listed in `regex_errors`. | `check.ts` | `check.test.ts` | `lore-static-regex-02` (both flag-only lists) | L2-6 |
| R4-18 | `cost.left` is the room, limit − used, unclamped, as the worked example reads it. | `src/explain/map.ts`, `src/lore/engine.ts` (`room`) | `map.test.ts`, `build.test.ts`, `engine-fields.test.ts` | nominal in `lore-budget-exempt-02` (left 20) | L2-27 |
| R4-19 | Lints go on valid entries only: an invalid entry (a `zero_weights` member included) gets no `unknown_parent`, `parent_cycle` or `group_select`; it still counts as a parent target and as a cycle member. | `check.ts` | `check.test.ts` | sidestepped | L2-39 |

R4-15 (unbraced quantifiers in a chain) also governs Lore regex triggers, through the shared helper; it is listed
with the Preset readings (P4-6) and pinned for Lore in `check.test.ts` and `lore-regex-count-01`.

### D.2 The two editorial points

**L2-1. Unlisted `fixed` costs (Lore §8 against FORMAT).**
- *What.* Lore §8: "`fixed` costs are listed per entry, and `tests/FORMAT.md` says what an unlisted entry costs".
  FORMAT gives no cost: "a runner that needs the cost of an unlisted entry reports the case as invalid". And "needs"
  depends on the runner: one that costs every entry up front needs all of them, one that costs at step 8 only the
  admitted candidates, while Lore §6.9 defines `budget.used` whether or not a merged budget is set.
- *Where.* Lore §8; FORMAT `cost`.
- *Why it matters.* Two runners can disagree on whether the same case is invalid. No vendored case has a gap, so
  nothing fails today.
- *Proposed.* Make the rule static. FORMAT: "`costs` lists every entry of every bound book; a case that leaves one
  out is invalid." Lore §8: "`fixed` costs are listed per entry (`tests/FORMAT.md`)." This also asks for costs of
  invalid entries, which are never costed; harmless, and simpler than "every valid entry".
- *rp-core now.* As proposed (R4-2, D4-3).

**L2-2. The `slot` feature name of `lore.unsupported`.**
- *What.* §6.8 `feature`: "`secondary`, `window`, `greetings`, `probability`, `group`, `timing`, `regex`, `tag`,
  `slot`"; FORMAT agrees. rp-core proposed `slot:<name>` (LS-42). A bare `slot` loses nothing, because the entry's
  ref names its one placement. But under §4.2 an unsupported ordinary slot falls back with `lore.unbound_anchor`, so
  `slot` can only ever name an `at_depth` or `named` placement (or an append or Author's Note slot, if L2-14 is
  settled that way); a reader can report both codes for an ordinary slot.
- *Where.* Lore §4.2, §6.8; FORMAT diagnostic items.
- *Why it matters.* A case with an unsupported ordinary slot is listed one way by one engine, two ways by another.
- *Proposed.* Accept the bare name, and add to §6.8: "`slot`: an unsupported `at_depth` or `named` placement (4.2);
  an unsupported ordinary slot falls back instead."
- *rp-core now.* No `lore.unsupported` is produced (C.2, D4-13).

### D.3 Static checks and lints (§3.1, §3.2, §6 step 6, §6.8)

**L2-3. `group_select`: which members carry it, how many, which ref.**
- *What.* §6 step 6: "validators warn (`lore.lint`, check `group_select`) when members they can see disagree"; §6.8:
  `lore.lint` "is reported the same way" as `lore.invalid` (once per entry and check, with the entry's ref). A group
  is not an entry: one finding per group, one per member, or one per member whose `select` differs? The editors'
  checker gives one per group, with ref `group "<name>"`.
- *Where.* Lore §6 step 6, §6.8.
- *Why it matters.* Under FORMAT's "no extra diagnostic" the count decides pass or fail; `lore-group-select-01`
  could list its item only because its group has one disagreeing member, and leaves `ref` out.
- *Proposed.* "one `group_select` for each member whose `select` differs from the group's, with that member's ref".
- *rp-core now.* As proposed (R4-9).

**L2-4. `zero_weights` and the effective `select` depend on each other.**
- *What.* §3.1 `zero_weights` applies to "a group with `select: weight`"; step 6 gives a disagreeing group "the
  `select` of its first valid member", and validity depends on `zero_weights`. Members A (`select: order`, weight 0)
  and B (`select: weight`, weight 0), A first: a weight group or not? Also, a one-member group with weight 0 is
  invalid by the letter of §3.1, while §6.7 lets a sole survivor win without a draw.
- *Where.* Lore §3.1, §6 step 6, §6.7.
- *Why it matters.* Validity of entries rests on an order the text does not give.
- *Proposed.* "For `zero_weights` and group selection, the group's `select` is that of its first member, in
  (binding rank, id) order, that is valid apart from `zero_weights`"; and say whether a one-member group is meant.
- *rp-core now.* As proposed; a one-member group with weight 0 is invalid (R4-8).

**L2-5. Who reports `group_select` in a run.** *Editorial: the text already answers it.*
- *What.* Step 6 says "validators warn"; §6.8 already says `lore.lint` "is reported the same way, by validators and
  by an engine when it loads the books", so an engine reports it too.
- *Where.* Lore §6 step 6, §6.8.
- *Why it matters.* Only that a reader of step 6 alone may miss it.
- *Proposed.* Optional: step 6 "validators and engines (at load) warn".
- *rp-core now.* The adapter reports it in runs (§6.8).

**L2-6. `regex_errors` for a fault of `flags`.**
- *What.* §6.9: "For an entry that fails `regex_pattern`, `regex_errors` lists the failing patterns". A repeated
  flag fails `regex_pattern` while the pattern itself is valid; and the order and duplicates of the list are not
  said (the Trace schema's wording: "on invalid for a failed regex_pattern check").
- *Where.* Lore §6.2, §6.9; Trace §2.
- *Why it matters.* Listing a valid pattern hides the fault and cannot tell two triggers with one pattern apart.
- *Proposed.* "the pattern of each failing trigger as written, in trigger order", or allow `/pattern/flags`.
- *rp-core now.* The pattern as written, in trigger order, once each (R4-11).

**L2-7. Reserved names: one finding or several.**
- *What.* §3.1 "one `lore.invalid` per invalid entry and check"; §3.2 "a reserved name is `lore.invalid` (check
  `reserved_name`) at its path". Two reserved names in one entry: one finding or two? And the schema is strict, so
  most reserved names are also schema failures: both checks, or one?
- *Where.* Lore §3.1, §3.2.
- *Why it matters.* Lore diagnostics have no `path` member to tell two items apart; FORMAT compares a multiset.
- *Proposed.* "one per entry and check; a name that also fails the schema is reported by both checks".
- *rp-core now.* As proposed (R4-6).

**L2-8. The ref of an entry without a usable id.**
- *What.* "with the entry's ref": an entry whose `id` is missing or not a string (a schema failure) has none.
- *Where.* Lore §3.1, §6.8.
- *Why it matters.* Such a finding cannot be compared.
- *Proposed.* "`<binding>/#<index>`, the entry's index in the book", or "no ref".
- *rp-core now.* `<binding>/#<index>` (R4-7); fixtures avoid it.

**L2-9. Parents: a duplicated id, and a chain into a cycle.** *Editorial: the text already answers it.*
- *What.* §3.1 already settles both: `parent_cycle` is "reported for every entry on the cycle", so an entry whose
  chain only leads into a cycle gets none; and a `parent` naming a duplicated id does name an entry, so it is not
  `unknown_parent` ("a `parent` that names no entry").
- *Where.* Lore §3.1, §6.8.
- *Why it matters.* Only the lint count, and the text gives it.
- *Proposed.* None needed; optionally "parents resolve over every entry with an id, valid or not".
- *rp-core now.* So (R4-5).

**L2-10. An entry both disabled and invalid.**
- *What.* Step 3 lists "enabled, valid", and the §6.9 table puts `disabled` first.
- *Where.* Lore §6 step 3, §6.9.
- *Why it matters.* The reason of the decision.
- *Proposed.* "An invalid entry is `invalid`, whether or not it is enabled."
- *rp-core now.* `invalid` (R4-10).

**L2-11. The entries of a book that is not bound.**
- *What.* Trace §3: "exactly one decision per entry of every book read on that turn … invalid … entries included";
  Lore §3.1: a book failing the schema outside `entries` "is not bound". Do its entries get decisions?
- *Where.* Lore §3.1; Trace §3.
- *Why it matters.* A trace either lists them (with which reason?) or not.
- *Proposed.* "A book that is not bound is not read: its entries get no decisions."
- *rp-core now.* As proposed (R4-4).

**L2-12. The product rule through plain groups and unbraced quantifiers.**
- *What.* Preset §7.5, which Lore §6.2 takes by reference: "along any chain of nested braced quantifiers". Does a
  plain group close a chain (`(?:(?:a{100})){11}`)? Does `*` or `?` between two braced quantifiers break it
  (`(?:(?:a{10})*){200}`)? Same point as P4-6.
- *Where.* Preset §7.5; Lore §6.2.
- *Why it matters.* Validity of triggers; automaton-based matchers, which the rule exists for, refuse all three
  examples.
- *Proposed.* "Plain groups and unbraced quantifiers neither count nor break a chain."
- *rp-core now.* As proposed (R4-15).

**L2-13. A SHOULD lint without a code.**
- *What.* §6.2: "Validators SHOULD warn when a pattern can match the empty string"; §6.8's `lore.lint` checks are
  only `unknown_parent`, `parent_cycle`, `group_select`.
- *Where.* Lore §6.2, §6.8.
- *Why it matters.* With FORMAT's "no extra diagnostic", a case with such a pattern cannot pass both a validator
  that follows the SHOULD and one that does not (the shape of the old Preset D-6).
- *Proposed.* Name a check (`lore.lint`, `empty_match`) and make it MUST, or make it MAY and say cases never list it.
- *rp-core now.* No warning.

**L2-14. §6.8 against itself, and §4.2: unsupported append and Author's Note slots.**
- *What.* §5.1 keeps the two cases apart: its append and Author's Note slots "never fall back and are never reported
  unbound", and "A consumer that doesn't support a slot at all is a different case (4.2)". §4.2 then sends an
  unsupported slot "other than `at_depth` and `named`" to `after_character` with `lore.unbound_anchor`, which
  includes the append and Author's Note slots. §6.8 holds both sides: its `lore.unbound_anchor` row reads "5.1; also
  an unsupported slot (4.2)", while its last sentence says "the append slots and the Author's Note slots are never
  reported unbound (5.1)", with no exception for 4.2. A second, smaller point: §4.2 names only `after_character`,
  while §5.1's chain continues to `before_character` or drops.
- *Where.* Lore §6.8 (the `lore.unbound_anchor` row against its last sentence), §4.2, §5.1.
- *Why it matters.* An engine that lacks an append or Author's Note slot gets two answers for the diagnostic;
  `lore-unsupported-01` sidesteps it.
- *Proposed.* "§4.2's fallback covers ordinary slots only; an append or Author's Note slot the engine lacks is
  suppressed (feature `slot`)", or, if the fallback is meant, add "except an unsupported slot (4.2)" to §6.8's last
  sentence; and give §4.2 the whole chain of §5.1.
- *rp-core now.* Follows §5.1 and the last sentence of §6.8 for slots the preset leaves unplaced (no fallback, no
  `lore.unbound_anchor`). The adapter represents both Author's Note slots and both append slots, so the §4.2 case
  never arises for them.

### D.4 Activation (§5, §6)

**L2-15. `at_depth` is an ordinary slot in Lore, not in Preset.**
- *What.* Lore §5.1: an ordinary slot is "any slot except `named`, the append slots and the Author's Note slots";
  that includes `at_depth`. Preset §6.3 inserts depth entries itself (5.4), and `at_depth` is not a `LoreAnchor`.
  FORMAT `placed` lets a case leave `at_depth` out, so by Lore its entries would fall back with
  `lore.unbound_anchor`; and one unplaced `at_depth` covers several depth keys (`at_depth:<depth>:<role>`), so it is
  not said which `slot` the diagnostic names.
- *Where.* Lore §5.1; Preset §6.3, §5.4; FORMAT `placed`.
- *Why it matters.* A case that leaves `at_depth` out has two readings.
- *Proposed.* Lore §5.1 "any slot except `at_depth`, `named`, …", and FORMAT `placed.slots` without `at_depth`.
- *rp-core now.* The adapter drops unplaced depth entries with no fallback; no case leaves `at_depth` out.

**L2-16. FORMAT `activated` holds the admitted set.**
- *What.* FORMAT: "the entries that generation activated … which holds the entries it admitted"; Lore §6 Terms:
  "activated" passed steps 3–6, "admitted" passed the budget.
- *Where.* FORMAT `chat[].activated`; Lore §6, §6.4.
- *Why it matters.* The member name now contradicts the defined term.
- *Proposed.* "Despite its name, `activated` lists the admitted entries", or rename before the format freezes.
- *rp-core now.* Reads the list as the admitted set.

**L2-17. FORMAT `budget_used` against Trace `budget.used`.**
- *What.* FORMAT: "Only a case with a merged `budget` lists it"; Lore §6.9 and Trace §2 define `budget.used` "whether
  or not a merged budget is set (`limit: null` without one)".
- *Where.* FORMAT `budget_used`; Lore §6.9; Trace §2.
- *Why it matters.* Cases without a merged budget could check the value and may not.
- *Proposed.* Let any case list `budget_used`.
- *rp-core now.* Compares it where listed.

**L2-18. "Some entry could be woken".**
- *What.* Step 7: "another pass runs if some entry could be woken in it (its effective `max_recursion` allows the
  pass)". Do decided, invalid, disabled or suppressed entries count?
- *Where.* Lore §6 step 7.
- *Why it matters.* It decides `passes`; eleven cases leave `passes` out because of it.
- *Proposed.* "if some entry that is not yet decided, is valid and enabled, and whose effective `max_recursion`
  allows the pass, could be woken in it".
- *rp-core now.* The native engine's own rule; KNOWN where it differs.

**L2-19. `exclude_recursion` against `recursion_limit`.**
- *What.* An entry with `triggerable_by_lore: false` whose key first appears in the lore buffer of a pass beyond its
  `max_recursion`: §6.9 has both rows and no precedence; and "the first pass whose lore buffer held the key" is
  undefined when that pass never runs.
- *Where.* Lore §6 step 7, §6.9; Trace §2.
- *Why it matters.* Reason and `pass` of the decision.
- *Proposed.* State the precedence (`recursion_limit` first, as the pass never runs) and that `pass` is the pass
  that would have run.
- *rp-core now.* Native engine; no case.

**L2-20. `matched_keys` on `no_key_match`.** *Editorial: the text already answers it.*
- *What.* Trace §2 already says "On a match-stage stop, `matched_keys` lists the keys that did match", which is `[]`
  on `no_key_match`; it is only not said next to "On `no_key_match`, `pass` is 0".
- *Where.* Trace §2; Lore §6.9.
- *Proposed.* Optional: "On `no_key_match`, `pass` is 0 and `matched_keys` is `[]`."
- *rp-core now.* `[]`.

**L2-21. Which history the lore chat is.**
- *What.* Lore §6 Input: "the messages of the current path that the prompt's history would carry (Preset §6.2,
  §8.2)": before or after Preset §8.3 trimming? Lore runs at Preset §8.1 step 3, before trimming, and lore text feeds
  the budget, so "after" would be circular.
- *Where.* Lore §6 Input; Preset §8.1, §8.3.
- *Proposed.* "(before trimming, Preset §8.3)".
- *rp-core now.* Before trimming.

**L2-22. The pass of a sticky candidate.** *Editorial: the text already answers it.*
- *What.* §6.9 reports an entry "in the pass where it became a candidate", and step 3 makes a sticky entry a
  candidate in pass 0; only §6.9's list of `pass` rules (`recursion_limit`, `exclude_recursion`, `no_key_match`) does
  not repeat it.
- *Where.* Lore §6 step 3, §6.9.
- *Proposed.* Optional: "A sticky candidate belongs to pass 0."
- *rp-core now.* Pass 0 (`lore-timers-swipe-01` expects it).

**L2-23. Step 1 without `chat`.**
- *What.* "Then append the text of each other listed source, each on its own line": with `chat` absent, is there a
  line break before the first source?
- *Where.* Lore §6 step 1.
- *Proposed.* "joined by `\n`" for the whole buffer.
- *rp-core now.* Other sources are unsupported in the adapter.

**L2-24. `secondary` and the `recursion` route.** *Editorial: the text already answers it.*
- *What.* Step 4 applies `secondary` to "a keyword or regex match", and a key matched in the lore buffer is one; only
  §6.9 reports such an entry `via: recursion`, not `secondary`, which can make a reader doubt it.
- *Where.* Lore §6 step 4, §6.9.
- *Proposed.* Optional: "a candidate woken through the lore buffer is a keyword candidate for `secondary`".
- *rp-core now.* As step 4 says.

### D.5 Trace (§1, §2, §3, the worked example)

**L2-25. The `pass` rules: every policy or `portable`.**
- *What.* Lore §6.9 states the `pass` rules "under the portable policy"; Trace §2 states them for every policy.
- *Where.* Trace §2; Lore §6.9.
- *Why it matters.* A native producer whose engine re-judges an entry in every pass has a different natural answer.
- *Proposed.* Keep them for every policy (rp-core follows, C.1 D4-1), and say so in Lore §6.9.
- *rp-core now.* Every policy.

**L2-26. `pass` for `secondary_logic` and `regex_error` under a native policy.**
- *What.* Trace §2 gives rules for three reasons only; under a native policy an entry can be re-examined in several
  passes.
- *Where.* Trace §2.
- *Proposed.* "otherwise, the pass in which the entry was last judged".
- *rp-core now.* The loop that judged it last.

**L2-27. `cost.left` "room".**
- *What.* Trace §2 `cost.left`: "room" is undefined for an engine with a strict check (`total < budget`); the worked
  example reads limit − used.
- *Where.* Trace §2; `examples/trace/harbor-town.json`.
- *Proposed.* "`left` is the budget's limit minus the cost already used when the entry was tried; it may be
  negative."
- *rp-core now.* As proposed (R4-18); before, the engine's clamped `left`, one lower.

**L2-28. `regex_errors`: exclusive?**
- *What.* Trace §2 names the occasions; the schema allows the field on any decision.
- *Where.* Trace §2, schema.
- *Proposed.* "only on `invalid` and `regex_error`".
- *rp-core now.* Only on `invalid` (portable) and `regex_error` (native).

**L2-29. `invalid` is not in the policy-optional list.**
- *What.* Trace §1 "Policy-optional values" omits `invalid`, though only policies with static checks can produce it;
  same for `delay`, `regex_error`, `budget_overflowed`, which `portable` never produces.
- *Where.* Trace §1.
- *Proposed.* Add them, or say the list is of claims a reader may not assume.
- *rp-core now.* The native producer lists `invalid` among the reasons it never produces.

**L2-30. Placement-stop timers for forks.**
- *What.* Trace §1 Timers names only `native:sillytavern` for "also start timers for placement stops"; a fork policy
  is covered only through Lore Annex A.
- *Where.* Trace §1.
- *Proposed.* "`native:sillytavern` and its forks".
- *rp-core now.* Its policy `native:sillybunny@3021edcae` starts them.

**L2-31. The worked example against the field rules.**
- *What.* (a) The two `constant` admission stops give `pass: 0` and no `matched_keys`, while §2 says both are
  present together and `always` candidates "list none" (`[]`). (b) The delivered winner `rain` carries
  `group: {name: "weather"}`, while §2 says `group` names the group whose resolution removed the entry. (c) In turn 4,
  `smugglers` (`budget_overflowed`) has no `cost.left`, while §2 gives `left` for `budget_overflowed` too: "the room
  when its turn came".
- *Where.* `examples/trace/harbor-town.json`; Trace §2.
- *Proposed.* Add `"matched_keys": []`; "or, on its winner, the group it won" in the `group` rule; and add `left`
  to `smugglers`, or say whether `left` is MAY or SHOULD on `budget_overflowed`.
- *rp-core now.* Emits `[]`; gives `group` only on `group_lost`, as the rule says; gives `left` (the room) on
  `budget_overflowed`, so its output differs from the example there too.

**L2-32. `budget.limit` for a merged budget without a token limit.**
- *What.* Lore §6.9 "`limit: null` without one"; a merged budget with only `max_entries`, or a `context_fraction`
  one: `limit` null, or the computed room?
- *Where.* Lore §6.9; Trace §2, schema.
- *Proposed.* "`limit` is the budget in cost units when it has one (a `context_fraction` budget computed), else
  null."
- *rp-core now.* The native producer gives the computed limit (`src/explain/build.ts`); the case adapter compares
  only `budget_used`, and computes a merged `context_fraction` room as D4-11 says.

**L2-33. Required under `portable` against policy-optional.**
- *What.* Trace §1 still lists `unsupported_condition` among values "a policy MAY never produce", and FORMAT
  `requires` lets a producer that does not claim it skip it, while §1 now says a portable producer that suppresses an
  entry reports it so. The same question stands for `window`, `greeting`, `manual_not_requested` and via `semantic`,
  which Lore §6.9 maps the portable steps onto.
- *Where.* Trace §1; FORMAT `requires`.
- *Proposed.* "A portable producer claims `reason.unsupported_condition`"; and say whether the others stay
  optional.
- *rp-core now.* Claims `reason.unsupported_condition` and, since the review, `reason.window` for portable cases
  (C.1, D4-15). On the fixture side, `lore-unsupported-01` no longer puts `requires` on its suppressed entries
  (`bc34d6a`), so a portable runner cannot drop the reason from comparison.

**L2-34. The placement status of Author's Note entries dropped with the note.**
- *What.* Trace says `unbound_slot`; it does not say the `placement.status`.
- *Where.* Trace §1, §2; Lore §5.
- *Proposed.* "status `unbound`".
- *rp-core now.* `unbound`, `requested` at their own slot.

### D.6 Fixtures, formats and tools

**L2-35. FORMAT choice rows.**
- *What.* "kind `choice`: also `members` … in the row, and `u` and `winner` … in `expect`" leaves `h` and `x`
  unclear; the existing choice rows list only `u`, `winner`.
- *Where.* FORMAT roll cases.
- *Proposed.* "`expect` lists `u` and `winner` (`h` and `x` may be added)".

**L2-36. `cost` is a SHOULD, yet cases compare it.**
- *What.* Trace §2: "`cost` SHOULD be present on every decision that reached admission"; `lore-budget-exempt-02` and
  others compare `cost`, so a producer that omits it fails.
- *Where.* Trace §2; FORMAT.
- *Proposed.* Make `cost` required under `portable`, or give it a `requires`-style escape.

**L2-37. The editors' checker on Lore books.** *(informative; for the tool, not the spec)*
- *What.* `tools/checker` reports `regex_pattern` once per failing trigger, not per entry and check; its effective
  `select` ignores validity; it gives `group_select` once per group with ref `group "<name>"`. On the rev 2 fixtures
  it agrees with the cases on every count (`lore-group-select-01` has one disagreeing member).
- *Where.* `tools/checker/src/lore.js`.
- *Proposed.* Follow §3.1/§6.8 counts, and whatever L2-3 settles.

**L2-38. `passes` stays unlisted in eleven cases.** Because of L2-18 the cases `lore-group-multi-01`, `-order-01`,
`-score-01`, `-weight-01`, `lore-namespace-01`, `lore-outlet-01`, `lore-probability-01`, `lore-static-regex-01`,
`lore-static-zero-weights-01`, `lore-timers-swipe-01`/`-02` do not list `passes` (one reading citing step 7);
settling L2-18 would let them.

### D.7 Found in the review of the branch

**L2-39. Lints on an invalid entry.**
- *What.* §6.8 defines `lore.lint` as "a finding that leaves the entry valid (3.1, step 6)", and §3.1 reports
  `unknown_parent` "for the entry that names it" and `parent_cycle` "for every entry on the cycle", whether or not
  that entry is invalid for another reason. An entry with a duplicated id and an unknown parent, or a `zero_weights`
  member whose `select` differs, could carry a lint and an invalid finding.
- *Where.* Lore §3.1, §6 step 6, §6.8.
- *Why it matters.* The diagnostics multiset of a static case.
- *Proposed.* "Lints are reported for valid entries only; an invalid entry still counts as a parent and as a group
  member where 3.1 and step 6 say so."
- *rp-core now.* As proposed (R4-19); no fixture has the combination.

**L2-40. `placement` in a lore case decision.**
- *What.* FORMAT lets a lore case list any Trace `Decision` field, and Trace §1 says a delivered entry's
  `placement.delivery` "MUST point at a delivery record"; a lore case has no delivery records.
- *Where.* FORMAT `decisions`; Trace §1, §2.
- *Why it matters.* A case that lists `placement` for a delivered entry cannot give a `delivery` that means anything.
- *Proposed.* FORMAT: "in a lore case, `placement` has `requested` and `status` only".
- *rp-core now.* So (D4-16).

**L2-41. "Rounded down" of a decimal product.**
- *What.* §6 step 8: a `context_fraction` budget is "that fraction of the host's context size … rounded down". With
  binary floating point, 0.29 × 100 is 28.999…, which a plain floor makes 28.
- *Where.* Lore §6 step 8; FORMAT `context`.
- *Why it matters.* Two engines can disagree by one unit on the room.
- *Proposed.* "rounded down, the product taken exactly (as decimal numbers)", or limit `context_fraction` to values
  whose product is exact; cases already pick exact products (`lore-budget-fraction-01`: 0.25 × 400).
- *rp-core now.* The adapter takes the product as decimal (a binary product within 10⁻⁹ of an integer is that
  integer), so 0.29 × 100 gives 29.

## E. The fixtures

On MORS branch `tests-rev4` (from `ff1831c`), not pushed. `176f551`: 48 files under `tests/lore/` (all 40 existing
cases, `roll-vectors.json`, `README.md`, three new books and three new cases). No FORMAT proposal: no case needed one.

**How.** The case inputs were written first; two derivations from the Lore revision 2 and Trace revision 2 texts were
made by hand and independently, without running rp-core. They agreed on every expected value; they differed only on
shape and scope (whether a choice row lists `members`, decision order, which empty members to keep, where a reading
goes), each settled by FORMAT or the existing cases' practice. The roll values were computed by two scripts and
checked by a third. Then rp-core ran them: every difference was rp-core test bookkeeping (pins for the new books, the
KNOWN and UNSUPPORTED lists) or one of the KNOWN native differences (such as the tie order in
`lore-static-parent-cycle-01`), none a difference the text had to settle; no fixture was edited after the
comparison. `python3 -I tools/validate.py` and the editors' checker test pass on the branch.

**Cases that change outcome (as the brief lists them).**
- `lore-static-unknown-parent-01`: `town/salt-cellar` valid and delivered (`via: key`), `after_character`
  `[town/salt-cellar, town/spice-rack]`, one `lore.lint` warning `unknown_parent`.
- `lore-static-parent-cycle-01`: `town/north-pier` and `town/south-pier` valid and delivered, `after_character`
  `[town/east-pier, town/north-pier, town/south-pier]`, two `lore.lint` warnings `parent_cycle`.
- `lore-group-multi-01`, `lore-group-order-01`: roll addresses `["lgroup", "<binding>", name, "0"]`, `u` stays `null`.
- `roll-vectors.json`: the rows of the rejected options replaced in place by two `lgroup` rows, so the table keeps 16
  rows: `["lgroup", "inn", "lookout", "0"]` seed 42 → `u` 0.90232930475297 (h `0xa071476c2c6b0db8`, x
  `0xe6ff0da622ecaba8`), as the brief asked us to confirm; and a `choice` row `["lgroup", "town", "watch", "0"]` seed
  7 → `u` 0.20459454719878556, winner `town/bell-watch`. rp-core recomputes all 16.

**Cases with fields or readings updated (no outcome change).** `lore-static-{duplicate,regex,window,zero-weights}-01`:
`reason: "invalid"`, `regex_errors` in the regex case, `level` on diagnostics; `lore-unsupported-01`: levels stated,
the LS-52 and fallback readings dropped; `lore-recursion-0-tags-01` and `lore-budget-exempt-02` released (no
"HELD", the LS-16 and LS-56 readings dropped, expectations kept); every reading the text now settles dropped (LS-1,
2, 5, 7–10, 13, 15, 16, 18, 19, 22–25, 27, 28, 31–37, 42–47, 50–52, 54, 56, 57, 59, 61, 63–68, 71, 72, 75, 76, 83;
B16, K7); optional additions both derivations made (`u: null` rolls in group-score, group-weight and probability;
`via`, `matched_keys` and `pass` in secondary-01; `matched_keys` of `ferry-times` in regex-01). Descriptions lost
their "Open points touched" lists.

**New cases and books.**
- `lore-regex-count-01` (book `bell-tower.json`): triggers near the product cap: `bel(?:(?:l{1,100})){1,11}` is a
  chain 100 × 11 through a plain group (refused), `bel(?:(?:l{1000}){0}){2}` is 2,000 because `{0}` counts as 1
  (refused), and allowed neighbours.
- `lore-static-regex-02` (book `tide-board.json`): repeated flags (R4-11 on both flag-only lists).
- `lore-group-select-01` (book `watch-house.json`): members that disagree on `select`; one `group_select`, `ref`
  left out (R4-9 on the count).

**In rp-core (`f43572d`).** Re-vendored with per-file `--at <path>@176f551`. 43 portable cases: 8 pass whole
(`lore-regex-count-01`, `lore-scan-depth-01`, `lore-static-duplicate-01`, `-regex-01`, `-regex-02`,
`-unknown-parent-01`, `-window-01`, `-zero-weights-01`); 14 run with known differences (80 pointers in 16 groups,
each with its reason: a native difference with its Annex A row, or a portable feature rp-core lacks;
`lore-static-parent-cycle-01` now differs only in the native tie order of the two piers); 21 are unsupported
(`lore-group-select-01` added, effective `select` `order`). The native snapshots pass as before (G-4 on
`sillybunny-wi-keys-01`). `check.test.ts` pins the validator's findings on the three new books.

**After the review (`bc34d6a`).** Readings that only explained text revision 2 settles moved into the case
descriptions (`lore-probability-01`, `lore-timers-swipe-01`/`-02`, `lore-names-01`, `lore-scan-depth-01`,
`lore-budget-book-01`, `lore-budget-fraction-01`), with the stale LS-33 pointer; `lore-recursion-unlimited-01`'s
`passes` reading states the other outcome (6) again; `lore-unsupported-01` lost the `requires` on its three
suppressed entries (Trace §1, L2-33); the `lgroup.inn.lookout` roll row says its seed 42 is an example (the case that
binds the group uses 221). No expectation changed. Re-vendored into rp-core per file at `bc34d6a`; the counts above
hold.

**Not covered by a fixture.** R4-2, R4-4, R4-6, R4-7, R4-10, R4-19 (sidestepped by design; rp-core unit tests only),
D4-11 (no case has a merged `context_fraction`), D4-15 (no portable case runs with only `min_messages`), D4-16 (no
case lists `placement`), LS-64 (no sticky entry in two generations; an inline adapter test pins it). Possible later
cases, beyond the brief: Author's Note slots with `author_note: false` in a lore case, LS-64 across generations, LS-45
in a namespaced group, LS-91 in a book, LS-18 and LS-50.
