# MORS Lore 0.1 in rp-core: the lead's decisions (D-290…D-293)

Status: lead's rulings for branch `mors-lore-0.1` (rp-core) and branch `tests-lore` (MORS), 2026-12-23, short form.
In ARCHITECTURE: revision 24, §10.8, D-290…D-293, question 33. The feedback is `feedback/lore-0.1-notes.md`.

Inputs: the editors' brief for MORS Lore 0.1; the texts of MORS `01fa16b` (Lore spec sha256 `0e0411dc…`, Lore schema
`ce31a12b…`, Preset spec `08cfa342…`). Preset 0.1 revision 3 (MORS `48777c2`) is out of scope: a later task.

- **D-290. The rule and the scope.** Explicit Lore text wins; where it is silent or contradicts itself, an expectation
  rests on a labelled reading (`reading` on the item or the case's `readings` map, with the `LS-n` id) and the place
  goes to the feedback. Prefer a case design that sidesteps an open point when that costs no coverage. Portable mode:
  **report only**. rp-core's ST-mode lore engine (`src/lore/**`, `src/formats/st-worldinfo.ts`, `src/prompt/**`) is
  not changed (*rev4, D-300:* one explain-only verdict field, `room`, as a labelled exception) and there is no
  portable evaluator; the step-by-step comparison is section B of the feedback. Neutral
  wording: no engine is named as the source of a MORS rule; native cases are labelled native snapshots. Fixtures are
  original material only.
- **D-291. The case adapter is test tooling.** `src/mors/lore/case.ts` maps a `mors.lore.case` onto `runLore` inputs
  where the engine can represent it (anything else makes the case `unsupported`, one reason per feature, with the
  entries named), runs it with explain, maps verdicts and placements to the expectation shape and compares like the
  preset comparator. `test/mors-lore/cases.test.ts` runs every vendored case: native snapshots (exactly
  `native:sillybunny@3021edcae` since MORS ca59428; other native policies are skipped) must pass except the pointers
  in `KNOWN` (rp-core's named deviations, G-4 on `sillybunny-wi-keys-01`, until ca59428 `st-wi-keys-01`); portable cases either run
  and match apart from `KNOWN` pointers (each with a why: an ST-mode difference with its Annex A row or the note that
  there is none, or a portable feature rp-core lacks) or are listed in `UNSUPPORTED`. Every `KNOWN` pointer must
  still differ and every `UNSUPPORTED` case must still be unsupported, so drift is noticed. `tools/lore-case-run.ts`
  prints rp-core's result per case.
- **D-292. Preset §6.3 follow-up.** An unplaced `named` outlet with entries is dropped and reported
  `lore.unbound_anchor` with `fallback: null`. Append slots are appended to the card field after its substitution,
  `"\n\n"` between (P63-7), a whitespace-only field counting as empty (P63-8), nothing substituted twice (P63-10).
  Author's Note slots never fall back and are never reported (P63-1, P63-3): an explicit lore block naming one takes
  it (P63-4 A; *rev4:* the text now says so), otherwise they ride the `author_note` source (top, note, bottom joined by `"\n"`, empty parts left
  out; P63-2); `author_note` `null` or absent = the host leaves the note out, the runner default (P63-5); no
  diagnostic for the dropped entries (P63-6). Two MORS preset cases pin it (`wharf-lore-slots-01`,
  `wharf-note-off-01`). The long form is the "Rev3" note under D-273 in `.notes/preset-v0-decisions.md`.
- **D-293. Vendoring, fixtures, feedback, docs.** `tools/vendor-mors.ts` takes `--at <path>@<sha>` for a listed path or
  any file or directory under one (the most specific wins) and lists `tests/lore/`; `VENDOR.md` records each file's
  source commit; `vendor.test.ts` pins the normative hashes with their commits. The spec texts and the Lore schema
  come from `01fa16b`; `tests/lore/**`, `tests/FORMAT.md`, `tests/README.md` and the wharf files from `tests-lore`
  `3ebdf89`; the rest from `tests-rev2` `ac777de`. The fixtures live in MORS on `tests-lore` (commits under the MORS
  contributor identity, signed off, never pushed by a builder): the FORMAT proposal in its own commit, each member marked "proposed
  (rp-core, 2026-12-23)"; 37 portable cases with hand-derived expectations (two derivations, adjudicated; rp-core run
  only afterwards); roll vectors computed by two scripts and checked by a third; five native snapshots from the
  goldens 02–06 with `"policy": "native:sillytavern@sillybunny-3021edcae"` (a string the editors may rename) and the
  persona renamed `Traveler`. Feedback `feedback/lore-0.1-notes.md` (A–F); `.notes/m2-contract-lore.md` items 10 and
  11 corrected to the code; ARCHITECTURE and USER-GUIDE updated.

Lore 0.1 revision 2 and Trace 0.2 revision 2: `.notes/mors-rev4-decisions.md` (D-300…D-305).
