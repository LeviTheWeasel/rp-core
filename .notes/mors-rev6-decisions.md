# MORS Lore 0.1 rev 4, Preset 0.1 rev 6, Trace 0.2 rev 4 in rp-core: the lead's decisions (D-315…D-321)

Status: lead's rulings for branch `mors-rev6` (rp-core, from `main` `e1fa9e5`) and branch `tests-rev6` (MORS, from
`08fc454`), 2026-12-24, short form. Target MORS `main` `08fc454` (spec commit `5f52aa6`; Lore spec sha256
`f18ba7c1…`, Lore schema `827927fe…`, Preset spec `f70a97af…`, Preset schema `9ea1709c…` (strict root), Trace spec
`8e217229…`, Trace schema `f81debe6…`, FORMAT `92ff6553…`). In ARCHITECTURE: revision 28, §10.7, §10.8, §12, §14,
D-315…D-321, question 37. The feedback is `feedback/lore-0.1-rev4-notes.md` (Lore and Trace, items `L4-n`) and
`feedback/preset-0.1-rev6-notes.md` (Preset, items `P6-n`, with the section "How §8.3 read when writing the budget
cases"); readings are labelled `R6-n` in code and tests. The previous round is `.notes/mors-rev5-decisions.md`
(D-307…D-314, readings `R5-n`).

> **Next round:** `.notes/mors-rev7-decisions.md` (D-351…D-356; Lore 0.1 rev 5/6, Preset 0.1 rev 7/8, Trace 0.2 rev 5,
> MORS `c7b9747`). There R6-7 is moot (one block per source), R6-9 superseded (the continue partial is rendered and
> costs that), R6-11 and R6-13 are text, and so are R6-1 … R6-6, R6-8 and R6-10; R6-12 stays an adapter limit.

**Rulings note.** The rulings were written before building, from six reader maps (Lore, Preset, the §8.3 budget,
Trace and FORMAT, the editors' fixture edits with a probe run, the editors' checker) and a critic's pass over them,
whose corrections won where they disagreed (the brief's P5-12 row misdescribed rp-core's record; L3-26 and P5-8 were
not fully "already so"; P5-7's new sentence does not match two skip paths; R5-3 hid an outcome difference; the native
producer's empty-unsent order; the canonical prefix of the worked example; a top-level reserved name under the strict
root is a new silence). Inputs kept outside the repository; this file is their short form.

## The rulings

- **Repos and identities (unchanged).** rp-core commits as in earlier rounds (`-s`, the Co-Authored-By line); MORS
  commits with its own contributor identity and never name an engine. Explicit-path staging, no pushes, one full suite
  at a time with `TMPDIR` under the home cache; the disk is nearly full, so no installs and no big files. Original
  material only in fixtures; neutral wording about MORS; no executable code in presets; no personal names, e-mails or
  absolute local paths in tracked files.
- **Scope (unchanged).** Explicit text wins; where it is silent or contradictory, rp-core takes a labelled reading
  (code comment + test + feedback item, `R6-n`), and fixtures sidestep the point or say it in the case description
  (portable Lore cases carry no `reading`; Preset cases one only where unavoidable: none needed one). Every row of the
  brief's table is built, or confirmed with a test. Out-of-table sentences that differ from rp-core are built when they
  answer one of rp-core's own notes or are a plain rp-core defect, otherwise reported.
- **Readings.** R6-1 a transform skipped by a find-tag limit or a find that does not compile evaluates no `replace`
  tag (§7.8 over §10.2). §8.3, keeping rp-core's behaviour where the text is silent: R6-2 counter ⌈code points ÷ 4⌉
  per message content, summed, roles free; R6-3 the limit is the case's `limit_tokens` only, the preset's hints and
  `model.context` neither applied nor subtracted, no limit → no trimming; R6-4 stop as soon as the list fits,
  "exceeds" = strictly greater; R6-5 a kind left out of `trim_order` is never trimmed; R6-6 `keep_min_messages` counts
  the running history block's chat messages only (target excluded, insertions never, a greeting ordinary); R6-7
  example units over all examples blocks in document order, highest first, wrapper/override/`keep_empty` messages
  never trimmed (*rev 7:* moot, D-353); R6-8 laid out again from scratch, top ties by depth descending, `order`, kind; R6-9 continue partial
  counted, never removed, raw stored text (*rev 7:* superseded, D-353); R6-10 `budget.overflow` a warning, no id or path, informative
  `{tokens, limit}`, the trimmed list emitted. Lore: R6-11 a non-number `weight` is not 0 (*rev 7:* text, D-354); R6-12 (adapter limit, not
  a reading) an anchored regex trigger over a multi-message scan buffer makes a portable case unsupported; R6-13
  `empty_match` only when `flags` are absent or a string of allowed letters (*rev 7:* text, D-354).
- **Fate of the R5-n readings.** Text: R5-1, R5-5, R5-6, R5-7 (apart from the non-string flags edge, R6-13), R5-8
  ("input" reworded "admitted"), R5-9, R5-11, R5-12. Half text: R5-13 (Trace §2 now supports it; Lore §6.9 asked).
  Kept: R5-4. Superseded: R5-2 (L3-11), R5-10 (L3-18). Dropped: R5-3 (replaced by an unsupported rule).
- **Report only.** U3 (a top-level reserved name under the strict Preset root gives `schema` only; Lore §3.2 says
  "fails both checks"); the §10.2 replace-tag sentence (R6-1); the empty-entry contradiction of Lore §5/§6.9 against
  §5.1 (rp-core keeps the placement stop); the `empty_match` flags tension (R6-13); U4 (a zero-total group draw follows
  the engine's gather order: KNOWN, not unsupported); L3-7 (window before matching: the new fixture is unsupported for
  `window.max_messages`); §8.3's open points (B-1…B-24, critic M1–M5, the budget adjudication); the editors' checker
  disagreements.
- **Fixtures.** Derived from the text first: design inputs, two blind derivations per domain, adjudication by the
  text, then the comparison with rp-core; never bend a fixture to rp-core where the text decides. The budget cases use
  code-point counts divisible by 4, explicit `limit_tokens` and `tokenizer`, limits strictly between reachable totals,
  and none of two examples blocks, wrappers, `keep_empty`, continue, greetings, transforms on history,
  `reply_tokens`/`context_tokens`.

## Decisions

- **D-315. The rule, the scope and the engine boundary.** As the rulings above. No change under `src/lore/**` this
  round (D-290's two labelled fields stay the only engine exceptions; *review, D-322:* one more explain-only output of
  the assembly in `src/prompt/assemble.ts`, `loreUnplacedEmpty`). Built outside the table: the native producer's
  `requested` without the note's depth and role (L3-26, which held only for the portable adapter), the native
  empty-unsent order (an empty entry in an unsent slot or outlet is the unbound stop, as in the portable adapter),
  `$schema` in the trace reader and `TraceDocument`, FORMAT `options` compared whole (P5-8, which over-claimed), the
  capture record's `no_match: false` (found at reconcile). Reported only: the list in the rulings.
- **D-316. Vendoring and the strict root.** `tools/vendor-mors.ts --commit 08fc454` in one run; seven pins, both
  schema hashes, the byte copies of the Lore and Preset schemas, the canonical prefix of the worked example (it gained
  `producer.capabilities`). The strict Preset root needed no code (`load.ts` already refused a file on any schema
  error); tests: a misspelt top-level member is one `preset.invalid` `schema` at its pointer and nothing runs, a
  top-level reserved name likewise (U3), `$schema` loads and runs and is not template text (`NOT_TEXT`), a bad
  `extensions` key is a schema violation; the old top-level `api_key` probe moved into `native`; `Preset` gained
  `$schema?` and lost its stale index signature. Commit `1ca321a`.
- **D-317. Trace and the native producer.** `requested` of an Author's Note anchor carries neither depth nor role,
  `at` keeps both (Trace §2 rev 4); the note-place plumbing that served only `requested` is removed. The native
  mapping checks "unsent" before empty text (*review, D-322:* that alone changed only a blank outlet name, since
  `trace.lore.unsent` never lists an empty entry; the assembly now reports those apart). The trace reader accepts `$schema`. R5-12 relabelled as text. Commit
  `1ca321a`.
- **D-318. Preset rows.** P5-4: the card depth prompt is judged after name substitution, for the layout and the run
  form of `block.depth_without_history` (before: as written, so `"{{char}}"` with an empty name gave an empty system
  message). P5-12: `removed` items `{kind: "history", id}` and `{kind: "examples", index, block}` (`block`
  informative; the positional `index` and `message` gone); CLI text view follows. FORMAT `options` whole. R6-1
  labelled. R6-2…R6-10 labelled in `budget.ts`/`assemble.ts` with one describe each in `preset-rev6.test.ts`, no
  behaviour change. P5-9, the toggle id rule (P5-10) and `placement_switch` keys (P5-6) confirmed with tests. Commit
  `ee2b263`.
- **D-319. Lore rows.** L3-11: `zero_weights` when every member, valid or not, weighs exactly 0 (`every`, never a
  sum), all members flagged once; R5-2 superseded; R6-11. L3-18: with `author_note` false the note slots' entries are
  dropped in every profile (`unbound_slot`, status `unbound`, no diagnostic), Keyword included; with it true they still
  fall back under Keyword; R5-10 superseded. R5-3 dropped: a non-Keyword portable run in which the engine cut any
  entry at the budget while the step 7 rule could still wake an entry is unsupported; the cap is deleted; this also
  completes C-1 / D-314, whose check missed the overflowing entry itself. R6-12 (adapter limit) and R6-13. U4 pinned by
  a test (no unsupported). Confirmation tests: L3-10, the L3-12 corner (validator and run), L3-13, L3-15, L3-19, L3-24
  (a fallen-back empty entry), L3-25, L3-27. Labels: R5-1, R5-5…R5-9 text, R5-13 half text; headers name revision 4.
  No vendored case changed status. Commit `1c5ab26`.
- **D-320. Fixtures and the reconcile.** MORS `tests-rev6`: `51dc54e` (Lore: 16 cases, 14 books,
  `tests/lore/README.md`, the Lore part of `tests/README.md`), `8755bc3` (Preset: 20 cases, the first eight with
  `budget`, the Preset part of `tests/README.md`); no existing case edited; no FORMAT proposal; no case carries a
  reading; `tools/validate.py` and the checker test pass. Re-vendored into rp-core with per-file `--at` (pins stay
  `08fc454`). Reconcile: every Preset case passes (88; `KNOWN` and `KNOWN_STALE` empty; 646 Logic rows); one runner
  defect fixed (a capture that matched has `no_match: false` in its record); Lore: UNSUPPORTED `lore-filter-order-02`
  (`window.max_messages`), `lore-group-select-05` (group select `order`), `lore-scan-02` (R6-12); KNOWN `lore-scan-03`
  (R6-12), `lore-group-select-04` (addressed roll), the engine's tie order in `lore-group-weight-02`,
  `lore-static-reserved-01`, `lore-static-zero-weights-02`. Lore totals: 70 portable cases, 31 whole, 15 with KNOWN
  (73 pointers in 18 groups), 24 unsupported; 5 native snapshots, 4 whole, 1 with G-4. No fixture changed at
  reconcile. Commit `5dd02e6`.
- **D-321. Feedback and docs.** `feedback/lore-0.1-rev4-notes.md` (A table rows and the "already do" rows, B
  out-of-table built/reported, C readings `R6-n` and the fate of `R5-n`, D problems `L4-n` and the editors' tools, E
  fixtures, F corrections: the C-1 / D-314 overflow sentence, L3-26, L3-21) and `feedback/preset-0.1-rev6-notes.md` (A,
  B, C, D "How §8.3 read when writing the budget cases", E other problems, F "For Trace 0.3: FORMAT members awkward to
  produce", G checker, H fixtures, I corrections: P5-12 and P5-8 of the rev5 notes); pointer lines on top of the
  rev3/rev5 notes. ARCHITECTURE revision 28; USER-GUIDE counts, feedback links and the strict root; superseded and
  "text" marks in `.notes/mors-rev5-decisions.md`.
- **D-322. Review fixes (three reviews: code, fixtures, feedback).** Native producer: with explain, the assembly
  returns `loreUnplacedEmpty`, the fired empty entries whose slot or outlet nothing took (the `unsent` rule; an
  explain-only exception to D-290 like `room`), and the turn builder (`unplacedEmpty`) gives them the
  `unbound_outlet` / `unbound_slot` stop; `trace.lore.unsent`, the stored record, drift and `lore_unsent` unchanged.
  Lore adapter: R6-12 counts only enabled `triggered` entries and extends to the lore buffer (two or more feeders and a
  pass p ≥ 1); §6 step 8 is replayed over the engine's activated set and a different admitted set is unsupported
  (`budgetWalkDiffers`: walk order, loop by loop, the strict check). No vendored case changed status. MORS `08b60d2`:
  five descriptions and the README fixed with no expectation changed; new `jetty-anchor-03`; re-vendored (89 Preset
  cases). Notes: L4-2 corrected, L4-4 extended, new L4-23; P6-2, P6-4, P6-9, P6-23, P6-39, H corrected; unit tests for
  P6-8, P6-12, P6-16 and a system history message (R6-6). Nits: anchor.ts comment, Trace rev 4 citations. Commits
  `10a0ddf` (code, tests, vendor) and the notes commit after it; MORS `08b60d2`.
