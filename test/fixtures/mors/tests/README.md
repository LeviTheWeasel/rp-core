# Conformance tests

Fixtures every implementation runs. Formats: [FORMAT.md](FORMAT.md). All fixtures are original material, CC0.

## Preset

- `preset/cases/*.case.json`: one hundred and five generation cases:
  - Lantern (a normal generation);
  - options (`ferry-options-01`);
  - layout (`lighthouse-layout-01`, wrappers over empty sources);
  - transforms (`signpost-transforms-01`);
  - state (`ledger-state-01`), a case `state` with history commits replayed on top (`ledger-resume-01`) and
    continue (`ledger-continue-01`);
  - Logic in assembly (`tinker-logic-01`, standalone block `{{#set}}` / `{{/set}}` lines);
  - capture operations on `null` chat variables (`kettle-null-ops-01`);
  - a failed capture set that strips nothing (`lock-capture-fail-01`);
  - a stopped reply the host keeps (`lock-stopped-01`);
  - whitespace-only sources and `keep_empty` (`quay-empty-sources-01`);
  - depth insertions without a history block, from the card and lore (`toll-no-history-01`) and from depth
    placements in the preset (`toll-depth-blocks-01`);
  - the §6.3 lore slots of the 01fa16b revision: append slots, Author's Note slots and a dropped named outlet
    (`wharf-lore-slots-01`), and the same with the Author's Note left out (`wharf-note-off-01`);
  - added for the spec revision 3 text (2026-12-23):
    - a continue whose target has manual commits (§8.2, §9.4 Continue, §9.6): in order, as text the captures
      don't see, without a commit of its own, one that applies only after the new commit, and one that never
      applies (`ledger-continue-manual-01` to `-05`);
    - capture conversion `as: "bool"` (§9.4): accepted words, trimming and ASCII case (`beacon-bool-01`), and
      values outside the list that fail the capture set (`beacon-bool-fail-01`, `-02`);
    - the capture failure reasons `not_a_map`, `path`, `json` and `patch` (§9.4 step 3) (`pier-capture-reasons-01`
      to `-04`);
    - the portable checks of §10.4 on transforms: `\p` / `\P` / `\u{…}` without `u`, group-wrapped broad
      wildcards (`buoy-portable-01`, nested group shapes in `-02`); `requires.transforms: "portable"` counting valid
      transforms only (`buoy-requires-01`, `-02`); tags in `find` outside an atom position and malformed tags in
      `find` / `replace` (`buoy-tags-01`, `-02`);
    - non-portable captures (`quay-capture-escapes-01`);
    - reserved member names in the places §12 exempts (`gate-reserved-exempt-01`), and the `data.check` names
      of `preset.invalid` (§14) for static checks and schema failures (`gate-invalid-01` to `-03`,
      `gate-schema-01`, `-02`);
    - derived profiles and the `preset.profiles` warning (§13) (`tide-profiles-01` to `-09`);
    - a non-integer number option, reason `range` (`ferry-options-02`);
  - added for the spec revision 4 text (2026-12-23):
    - `override` on the history block, ignored with the load warning `block.override_ignored` (§5.3, §14)
      (`crane-override-01`);
    - a preset that places neither character anchor: the load warning `lore.unbound_anchor`, alone and together
      with the assembly's own report for an unplaced anchor that has entries (§6.3, §14) (`jetty-anchor-01`, `-02`);
    - the load lint on `==` / `!=` between a multi-select `opt.<id>` and a string literal (§4.1)
      (`tally-multi-01`);
    - a display transform whose `find` is made only of tags that give `""` (§10.3) (`slipway-display-01`);
    - `merge` with a `null` source (§9.4) (`skiff-merge-null-01`);
    - `block.depth_without_history` at load and per assembly when the only history block is invalid (§5.4, §14)
      (`berth-depth-01`);
    - dropped lore entries are not transformed (§6.3) (`brine-dropped-01`);
    - the hints `sampling.bias`, `reasoning_effort: "auto"` and `delivery`, and an empty string in `trim` (§10.3,
      §12) (`pennant-hints-01`), and schema failures of the new members (`gate-schema-03` to `-06`);
  - added for the spec revision 5 text (2026-12-23):
    - a valid history block that does not run and a depth block: the insertion stands where the history block
      stands, and neither form of `block.depth_without_history` is reported (§5.4, §14)
      (`pilings-history-off-01`);
    - an invalid placement switch (its `by` names a multi-select choice) with depth cases and a `sequence` default
      in a preset without a history block: the switch uses its default, and no `block.depth_without_history` at
      load or at run (§7.8, §14) (`pilings-switch-default-01`);
    - `find`s made only of tags that give `""` (a comment tag alone, an empty output tag) do not evaluate their
      `replace` tags, while a literal `find` that does not match still does (§10.2, §10.3)
      (`pilings-quiet-find-01`);
    - an `at_depth` lore entry that is empty, or that a prompt transform empties, gives no message (§6.3)
      (`pilings-empty-depth-01`);
  - added for the spec revision 6 text (2026-12-24):
    - the first cases with a preset `budget` (§8.3; the case's `budget` gives `limit_tokens` and
      `tokenizer: "codepoints/4"`): history trimmed down to `keep_min_messages`, `removed` listing
      the history removed as one range `{kind: "history", from, to, count}` (`hawser-budget-history-01`); depth insertions that survive the
      trimming and are placed against the history that is left (`hawser-budget-relayout-01`; laying the list out
      again from scratch and deleting from the first layout give the same list there); example dialogues removed whole, last first,
      `{kind: "examples", index}` (`hawser-budget-examples-01`), until the examples block loses all its messages and
      gets `trimmed` (`hawser-budget-examples-02`); a list still too long after everything allowed is removed,
      `budget.overflow` (`hawser-budget-overflow-01`); `trim_order: ["examples", "history"]`
      (`hawser-budget-order-01`); `keep_min_messages: 0` with the history block `trimmed` (`hawser-budget-keep0-01`);
      a budget that nothing needs to trim, `removed: []` (`hawser-budget-none-01`). Every message's length in code
      points is a multiple of 4; the limit of every case that trims lies strictly between two totals the removals can
      reach, the overflow limit strictly below the smallest one, and the limit of `hawser-budget-none-01` above the
      untrimmed total;
    - no valid history block, and only depth sources that give no message: lore `at_depth` entries that are empty or
      that a prompt transform empties (`hawser-depth-empty-01`), a card depth prompt `""` (`hawser-depth-empty-02`),
      depth blocks that contribute nothing (`hawser-depth-empty-03`, the load form only): no run form of
      `block.depth_without_history` (§5.4, §6.2, §6.3); a depth prompt of one space is text and gives one
      (`hawser-depth-space-01`);
    - unplaced slots and an outlet whose only entries give no text, falling back and dropped: `lore.unbound_anchor`
      with its `slot` and `fallback` (§6.3, §14) (`hawser-unbound-empty-01`); an ordinary anchor whose only entry is
      empty, with neither character anchor placed: dropped, the run form with `fallback` `null` beside the load form
      (`jetty-anchor-03`);
    - switch keys that are not values of a single-choice `by`: `placement_switch` at
      `/blocks/<i>/placement/cases/<value>` (§5.4, §14) (`hawser-switch-key-01`);
    - the strict root (§3, §7.8, §12): a misspelt top-level member (`gate-schema-07`) and an `extensions` key outside
      the `<vendor>.<name>` pattern (`gate-schema-08`) give one `preset.invalid` `schema` and nothing runs; a preset
      that carries `$schema` and a well-formed `extensions` key runs normally (`hawser-schema-01`);
    - captures that did not run, `ran: false` and `no_match: true`, beside one that ran (FORMAT `captures`, §9.4)
      (`hawser-capture-idle-01`);
    - variable defaults of the wrong type: `logic.type` warnings at `/variables/<i>/default` (§9.2, §14)
      (`hawser-default-type-01`);
    - an option and a toggled block sharing an id: `duplicate_id` on the block (§4.4, §14) (`hawser-toggle-dup-01`);
  - added for the spec revision 7 and 8 text (2026-12-24):
    - budget cases that §8.3 now decides: a list exactly at the limit fits (`hawser-budget-exact-01`);
      `trim_order: ["history"]` and `trim_order: []` (`hawser-budget-order-02`, `-03`); a greeting as the oldest
      history message, removed like any other (`hawser-budget-greeting-01`); a depth insertion standing between the
      history messages when `keep_min_messages` binds, not counted toward it (`hawser-budget-depth-min-01`), and,
      after trimming, insertions whose depth equals or exceeds the number of history messages left, at the top,
      deepest first (`hawser-budget-depth-top-01`); a wrapper over examples and an examples block that an override
      replaces, one message each and never trimmed (`hawser-budget-wrapper-01`, `hawser-budget-override-01`); a
      history message that a prompt transform empties, which stays, counts toward `keep_min_messages` and is removed
      at cost 0 (`hawser-budget-emptied-01`); texts whose code-point counts are not multiples of 4, where rounding
      per message and rounding the whole list would remove different messages (`hawser-budget-rounding-01`); a
      continue under a budget with `names: "always"`, whose partial text is rendered as the history would render it,
      costed and never removed (§8.2) (`hawser-budget-continue-01`). `hawser-budget-order-02`, `-03` and
      `hawser-budget-override-01` end with `budget.overflow` while units the budget may not remove are left; their
      descriptions name the wording point of §8.3 ("when no unit is left to remove") they read;
    - one block per source (§5): a later block with the same card field, the same lore anchor or the same outlet is
      `duplicate_source` and skipped, while a different outlet is another source (`gate-source-01`); a later
      duplicate that would run while the earlier does not (`gate-source-02`); a second examples block whose
      `separator` and `names` differ, under a budget that removes a dialogue of the one examples block
      (`hawser-source-01`);
    - a file the schema refuses, still checked for reserved names and nothing else: `schema` and `reserved_name`
      for a top-level `api_key`, `reserved_name` inside `extensions`, nothing for a `default` or a repeated id
      (§12) (`gate-schema-09`);
    - two declarations of one variable: the first default counts, and the later, whose default has the wrong type,
      is `duplicate_variable` with no `logic.type` (§9.2) (`hawser-variable-dup-01`).
- `preset/presets/`: the presets they use (Lantern lives in `examples/preset/`); a preset with load errors is written
  inline in its case instead, so that every file here loads without load errors (some give warnings, such as
  `transform.not_portable` in `buoy.json`). The cases added for revisions 6, 7 and 8 carry their presets inline.
- `preset/logic-cases.json`: 646 MORS Logic rows (revision 4 added the product rule of `matches()` for nested braced
  quantifiers, §7.5, and end-of-expression positions with trailing whitespace, §14).

First written by the first independent implementation from the Preset 0.1 draft text (expectations derived by hand,
then compared with that implementation and with an earlier sketch), and released here under CC0.

### Status

The fixtures follow the spec revision 8 text of 2026-12-24 (Preset spec sha256 `41defc00…`, Preset schema
`9ea1709c…`, with the strict root; with Lore spec `2a2dcbae…` (revision 6) and schema `e269468a…`, Trace 0.2 spec
`4c20f81f…` and schema `f81debe6…`, and FORMAT.md `ec28e3d3…`). Preset revision 8 and Lore revision 6 add the
sentences Trace 0.3 needs and change no expectation. Revision 7 changes no expectation: `hawser-budget-overflow-01`
now lists the trimmed `messages` and `hawser-capture-idle-01` lists `ops: []` on the captures that did not run. The
seven budget cases that remove history now list it as one `removed` range (FORMAT); their outcomes are the same. The
rows and cases added for revisions 3, 4 and 5 were derived by hand from the text of their revision, independently
twice, and the two derivations were adjudicated against the text before they were compared with any implementation;
readings that revision 4 now settles were removed from the older fixtures (among them the `reason` `not_bool` of a
failed `as: "bool"`, now listed, and the `path` members §14 now fixes in `gate-invalid-01` and
`quay-capture-escapes-01`). Revision 5 settles more of them, and they were removed too: the position and operand
order of the multi-select lint (`tally-multi-01` now lists `pos`), the load-only `block.override_ignored`
(`crane-override-01`), the `state.replay` path of a manual commit skipped whole (`ledger-continue-manual-04`, `-05`
now list it), which commit a continue's `commit` names (the six continue cases), `staged` of a stopped reply
(`lock-stopped-01`), the two `matches()` rows of revision 4, and the undeclared-read reading of `tide-profiles-09`.
The `lore.unbound_anchor` items now list what §14 fixes: `path` `/blocks` on the load form (`jetty-anchor-*`), and
the normative `data` and no `path` on the run form. Revision 6 changes no expectation; `pilings-switch-default-01`
and `gate-invalid-03` now list the `placement_switch` path §14 fixes, and the reading of the former is gone. The
twenty cases added for revision 6, the eight budget cases among them, were made the same way: inputs first, two
blind derivations from the text, adjudication item by item, and an implementation run on them only afterwards; none
carries a reading. A twenty-first, `jetty-anchor-03`, added after review, is `jetty-anchor-02` with its entry
emptied; its expectation follows from the §6.3 sentences its description quotes. The sixteen cases added for
revisions 7 and 8 were made the same way, and an implementation run on them afterwards changed no expectation. Three
of them, the budget cases that end in `budget.overflow` (`hawser-budget-order-02`, `-order-03`,
`hawser-budget-override-01`), carry a `reading` on that diagnostic: how they read §8.3's "when no unit is left to
remove", which their descriptions explain. Where the text does not decide a member, the case leaves it out and its
description says why.

Where the text does not decide a point, the expectation rests on a reading, and the fixture says so: `reading` on an
expected item or a Logic row, or the case's top-level `readings` map. These are annotations and are never compared.
The Logic table states once, in its `description`, the position rules it follows and how its `data` names are read.
Preset §14 makes some `data` members normative (`reason` of `option.invalid_selection`; `reason`, `capture`, `match`
and `op` of `capture.error`; `limit` of `logic.limit`; `slot` and `fallback` of `lore.unbound_anchor` at run; `check`
of `preset.invalid`); conformance compares only those, and the cases list them. Other `data` members in the fixtures
(such as `check` on a `logic.parse` row) are informative.

Two of the revision 3 points have no Logic row kind, so they are cases: `as: "bool"` values (`beacon-*`) and `\p{L}`
without `u` (`buoy-portable-01`, `quay-capture-escapes-01`; `matches()` always runs with `u`). The `gate-*` cases and
`quay-capture-escapes-01` compare `data.check` on load errors, as FORMAT.md's load-error rule says ("What passes
means").

## Lore

- `lore/cases/*.case.json`: 81 portable activation cases covering the steps of Lore §6, whole-word matching across
  scripts, bindings and namespaces, timers, retrieval evidence, unplaced slots (§5.1), the Keyword profile's
  unsupported features (§4.2) and the static checks and lints (§3.1, §6.8).
- `lore/books/`: the books they load.
- `lore/roll-vectors.json`: addressed-roll rows for §6.7.
- `lore/native/sillybunny/`: five informative native snapshots of one build of SillyBunny, a SillyTavern fork (not
  conformance cases).

First written by the first independent implementation from the Lore 0.1 text, and released here under CC0.
Expectations were derived by hand from the text, independently twice, and adjudicated; readings follow the Preset
convention above. Lore 0.1 revision 2 and Trace 0.2 revision 2 (2026-12-23) settle most of the open points these
readings name; no case is held any more. Revision 3 of both (2026-12-23) changes no expectation; it settles the step
7 pass rule and the other points the remaining readings named, so those readings are gone and, until the revision
5/6 cases, no portable Lore case carried one (the native snapshots keep theirs). Eleven cases were added for
revision 3, made the same way. Revision 4 of both (2026-12-24) changes no expectation either; six cases now list
members it defines (`placement`, `by_slot`, the lore-buffer `matched_keys`). Sixteen cases were added for revision
4, made the same way and carrying no reading:

- step-4 filters that apply only to candidates: an entry that fails `window` and whose keys do not match, and one
  that fails `secondary` and `window` (`lore-filter-order-02`);
- regex triggers anchored with `^` / `$` on the scan buffer (`lore-scan-02`) and spanning the join of two chat
  messages, oldest first, texts not trimmed (`lore-scan-03`);
- group `select` (§6 step 6): a group with no member valid apart from `zero_weights`, and an entry in two groups
  whose `select` differs from both (`lore-group-select-03`); an entry invalid only through `zero_weights` of one
  group and first in another (`lore-group-select-04`); group names equal after NFC and two members with one title
  (`lore-group-select-05`);
- `zero_weights` counting every member, valid or not (§3.1) (`lore-static-zero-weights-02`), and a weighted choice
  whose survivors weigh 0 (§6.7) (`lore-group-weight-02`);
- lints on inline entries without a usable id, with `index` (`lore-static-no-id-02`); `regex_pattern` and
  `empty_match` on one entry (`lore-static-empty-match-02`); reserved member names inside `book.state` and
  `activation.when` (§3.2) (`lore-static-reserved-01`);
- the Keyword profile (§4.2): a regex trigger that matches `""` (`lore-unsupported-03`), entries that are disabled
  or invalid while using what it lacks (`lore-unsupported-04`), two fallen-back slots, one of them an append slot
  (`lore-unsupported-05`), and the Author's Note left out (`lore-note-off-01`);
- an unplaced slot and an unplaced outlet that hold only entries with empty content (§5.1) (`lore-outlet-03`).

Revision 5 of both (2026-12-24) changes no expectation: `lore-group-weight-02` now lists its zero-total group
address with `u` null, and `lore-filter-order-02` lists `pass` and `matched_keys` as `null` on an eligibility stop.
Lore revision 6 changes no expectation either. Eleven cases were added for revisions 5 and 6, made the same way (an
implementation run on them afterwards changed no expectation):

- books that fail only outside their entries: a reserved name in a book's `extensions` beside an entry that would
  fail `window_range`, one `reserved_name` and no entry finding (`lore-static-reserved-02`), and a top-level
  `api_key` beside `book`, `schema` and `reserved_name` (`lore-static-reserved-03`);
- regex flags outside `imsu`: `schema` only, no `regex_pattern`, `empty_match` or `regex_errors`
  (`lore-static-regex-03`); a group `weight` that is not a number, which counts as 100 for `zero_weights`
  (`lore-static-zero-weights-03`);
- groups: one group name written two ways, one draw at the address after NFC and `group.name` after NFC
  (`lore-group-weight-03`); `group` as `null` on delivered winners and a match stop (`lore-group-weight-04`); ids
  whose UTF-16 and code-point orders differ, in a group's `select` and draw (`lore-group-select-06`) and within one
  slot (`lore-slot-order-01`);
- eligibility stops of entries whose key matched, with `pass` and `matched_keys` listed as `null`: `cooldown`
  (`lore-filter-order-03`) and `greeting` (`lore-filter-order-04`), one design split in two so that an engine
  without greetings can run the first;
- a regex trigger that matches only across the `"\n"` between the scan buffer and the lore buffer, on an entry lore
  cannot trigger (`exclude_recursion`) (`lore-recursion-exclude-03`). It is the one portable Lore case that carries a
  reading: the pass it reports (`reading` on its decision; see [lore/README.md](lore/README.md)).

Seven cases (`lore-static-no-id-01`, `-02`, `lore-static-reserved-01` to `-03`, `lore-static-regex-03` and
`lore-static-zero-weights-03`) carry their books inline. Details:
[lore/README.md](lore/README.md).

## Trace

Trace conformance cases are to be added. Until then, the Trace 0.3 worked examples in `examples/trace/` are
validated by `tools/validate.py`, and every Preset case's `expect` is, member for member, a part of a Trace 0.3 turn
(MORS Trace 0.3, Annex A).
