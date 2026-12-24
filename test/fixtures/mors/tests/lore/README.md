# Lore tests

Fixtures for [MORS Lore 0.1](../../spec/lore/0.1/spec.md). Formats: `mors.lore.case` and `mors.lore.roll-cases` in
[FORMAT.md](../FORMAT.md). All fixtures are original material, CC0.

## What is here

- `cases/*.case.json`: 81 portable cases (`"policy": "portable"`), one lore activation each. Together they cover
  the steps of Lore §6 (scan buffer and scan depth, candidates, the step-4 filters and their order, probability,
  groups with `weight` / `order` / `score` selection, recursion by text and by tags, budgets per book (in tokens and
  as a `context_fraction`), merged and exempt, name substitution before costs),
  whole-word matching in Latin, Cyrillic and scripts without spaces, prefix keys, bindings and namespaces, timers
  across a swipe, retrieval evidence, unplaced slots and outlets (§5.1), unsupported features under the Keyword
  profile (§4.2), the Author's Note slots under the Keyword profile included, the static checks of §3.1 (repeated
  regex flags and the nested-count limit of regex triggers included), entries both disabled and invalid, entries
  without a usable id, broken parents as lints, the `empty_match` lint, lints on entries that are invalid for
  another reason, members of a group that disagree on `select` (an invalid member included), entries with empty
  content (`at_depth` included), `exclude_recursion` past `max_recursion` and in a pass that never runs, a
  `context_fraction` product that is not exact as a double, `placement` statuses (`bound`, `unbound`, `remapped`
  for an entry that fell back, `empty`), `matched_keys` found in a lore buffer on `exclude_recursion` and
  `recursion_limit`, step-4 filters that apply only to candidates (an entry whose keys do not match never reaches
  `window`), regex triggers that read the start, the end and the joins of the scan buffer (oldest first, texts not
  trimmed), a group with no member valid apart from `zero_weights`, an entry in two groups whose `select` differs
  from both, the `select` of a group whose first member is invalid only through `zero_weights` of another group,
  `zero_weights` counting invalid members, a weighted choice whose survivors weigh 0 (no value is drawn), an
  eligibility stop of an entry whose key matched (no `pass` or `matched_keys`), lints on entries without a
  usable id, `regex_pattern` and `empty_match` on one entry, the Keyword profile with regex triggers, with its
  Author's Note left out, with entries that are disabled, invalid or suppressed while using what it lacks, and with
  several fallen-back slots (the append slots included), unplaced slots and outlets that hold only an entry with
  empty content, group names that are equal after NFC, two members with one title, reserved member names inside
  `book.state` and `activation.when`, a reserved name in a book's `extensions` beside an entry that would fail
  `window_range` (the whole book is left unbound, with one finding), a reserved name that the schema also rejects
  (`schema` and `reserved_name` on one book), regex flags with a letter outside `imsu` (`schema` only: no
  `regex_pattern`, `empty_match` or `regex_errors`), a group `weight` that is not a number (it counts as 100 for
  `zero_weights`), one group name written two ways (one draw, at the address written after NFC, and `group.name`
  after NFC), ids whose UTF-16 and code point orders differ (in a group's `select` and draw, and within one slot),
  `group` on winners, a loser and a match stop, `cooldown` and `greeting` stops of entries whose key matched, and a
  regex trigger that matches only across the join of the scan buffer and the lore buffer on an entry that lore
  cannot trigger (`exclude_recursion`). No case has a budget with both `tokens` and `context_fraction`: the schema
  refuses it, so the whole book is invalid (§3.1).
- `books/*.json`: the Lore books those cases load by `path`. Every book is valid against
  [`schemas/lore/0.1/schema.json`](../../schemas/lore/0.1/schema.json); books that a static check must reject are
  wrong only in ways the schema cannot see. `lore-static-no-id-01` and `lore-static-no-id-02` carry their books inline
  instead, because entries without a usable id fail the schema (§3.1); `lore-static-reserved-01` carries its book
  inline because the repository check of this folder refuses reserved member names at any depth, the places §3.2
  exempts included; so do `lore-static-reserved-02` and `lore-static-reserved-03` for their books with reserved names
  outside the entries (the one of `-03` also fails the schema there), and `lore-static-regex-03` and
  `lore-static-zero-weights-03` carry theirs inline because they fail the schema inside `entries`.
- `roll-vectors.json` (`mors.lore.roll-cases`): addressed-roll rows for §6.7, the raw roll (`h`, `x`, `u`) and the
  weighted choice. Its `description` explains the columns.
- `native/sillybunny/`: five native snapshots of one build of SillyBunny, a SillyTavern fork
  (`"policy": "native:sillybunny@3021edcae"`). They are informative, not conformance cases; see
  [their README](native/sillybunny/README.md).

## Readings

Where the Lore text does not decide a point, the expectation rests on a reading, and the case says so: `reading` on
an expected item, or the case's top-level `readings` map, keyed by a JSON pointer to the expectation it explains
(`/expect/passes`, `/expect/decisions/2/roll`). Readings name the open point they depend on. They are annotations
and are never compared. Where an open point could be sidestepped at no cost in coverage, the case was built to
sidestep it, and the description says which. A case whose whole outcome waits on an open point says `HELD on …` at
the start of its description. No case is held now: `lore-recursion-0-tags-01` (LS-16) and `lore-budget-exempt-02`
(LS-56) were held until Lore 0.1 revision 2 settled their questions the way their readings assumed, so their
expectations stand. Lore 0.1 revision 3 and Trace 0.2 revision 3 change no expectation here. Revision 3 settles when
another pass runs (Lore §6 step 7), which members carry the `group_select` lint (step 6) and how `regex_errors` is
listed (§6.9), and the readings on these points are gone: the cases that left `passes` out on the step 7 reading now
list it, `lore-group-select-01` lists the lint's `ref`, and `lore-static-regex-02` no longer needs a reading for
`regex_errors`. `requires` no longer names `reason.window`, `reason.greeting` or `reason.manual_not_requested`,
which Trace §1 makes non-optional under `portable`. The eleven cases added for revision 3 carry no reading; where
they leave a member out because the text does not decide it, the description says so. Lore 0.1 revision 4 and Trace
0.2 revision 4 change no expectation either. They define every `placement.status` and what `requested` writes, say
in which pass `matched_keys` count (Trace §2), and make `by_slot` list only delivered entries (FORMAT), so six cases
now list members they used to leave out: `placement` in `lore-outlet-02`, `lore-empty-depth-01` and
`lore-unsupported-02`, `by_slot` in `lore-empty-depth-01`, and `matched_keys` on the `exclude_recursion` or
`recursion_limit` decision of `lore-recursion-exclude-01`, `lore-recursion-0-01` and `lore-recursion-2-01`.
Sixteen cases were added for revision 4: `lore-filter-order-02`, `lore-scan-02`, `lore-scan-03`,
`lore-group-select-03`, `lore-group-select-04`, `lore-group-select-05`, `lore-static-zero-weights-02`,
`lore-group-weight-02`, `lore-static-no-id-02`, `lore-static-empty-match-02`, `lore-static-reserved-01`,
`lore-unsupported-03`, `lore-unsupported-04`, `lore-unsupported-05`, `lore-note-off-01` and `lore-outlet-03`. They
carry no reading; where they leave a member out because the text does not decide it, the description says so.
`lore-outlet-03` names in its description the sentences that decide the decisions of an entry with empty content in
a slot or outlet that is not placed. Every one of them lists `budget_used`, and every decision that reached
admission lists its `cost` (Trace §2). Lore 0.1 revision 5 and Trace 0.2 revision 5 change no expectation either.
They decide the two points that cases of revision 4 left out, so `lore-group-weight-02` now lists its group's
address in `rolls` with `u` null (no value is drawn when the survivors' total weight is 0, §6.7), and
`lore-filter-order-02` lists `pass` and `matched_keys` as `null` on the `window` stop of `smokehouse`, an entry whose
key matched (an eligibility stop carries neither, Trace §2). `lore-outlet-03` and `lore-static-zero-weights-02` now
quote the revision 5 sentences that decide them (§5 and §6.9; §3.1). Lore 0.1 revision 6 changes no expectation
either: it names the timed-out trigger of `lore.regex_timeout` in `data.trigger` (§6.8), and no case relies on a
timeout (§6.2); and it makes a placed entry whose text is `""` after a preset's name substitution and prompt
transforms `fired_empty` (§6.9), which no conformance format observes yet. Eleven cases were added for revisions 5
and 6: `lore-static-reserved-02`, `lore-static-reserved-03`, `lore-static-regex-03`, `lore-static-zero-weights-03`,
`lore-group-weight-03`, `lore-group-weight-04`, `lore-group-select-06`, `lore-slot-order-01`,
`lore-filter-order-03`, `lore-filter-order-04` and `lore-recursion-exclude-03`. `lore-filter-order-03` (a
`cooldown` stop) and `lore-filter-order-04` (a `greeting` stop) were designed as one case and split, so that an
engine without `greetings` can run the cooldown half. Every one of them lists `budget_used` and the `cost` of every
decision that reached admission, and lists as `null` the members that Trace §2 says a decision does not carry where
the case tests them (`via`, `pass` and `matched_keys` on eligibility stops, `via` on match stops, `group` on the
members of a group that did not lose it, `index` on a book-level finding). One of them carries a reading:
`lore-recursion-exclude-03` reads "the first pass that ran whose lore buffer held the key" (§6.9, Trace §2) with
§6 step 7's definition of a match in the lore buffer, where a match across the join counts (`reading` on the
decision of `keeper`). FORMAT cannot assert that an entry has no decision, so in `lore-static-reserved-02` and
`lore-static-reserved-03` the entries of the unbound book are shown absent by `by_slot`, `texts`, `budget_used` and
the diagnostics, where no extra item is allowed.

Two rules hold for the whole suite:

- `passes` counts the scan passes that ran, the last pass that woke nothing included (1 = the direct scan only), as
  Trace 0.2 and Lore §6 step 7 say. Passes are numbered from 0, the direct scan.
- `budget_used` is Trace `budget.used`, defined with or without a merged budget; `lore-empty-depth-01` and the
  cases added for revisions 4, 5 and 6 list it without one, the other cases only where they have one.

A member a case leaves out of `expect` is not compared. Optional members are left out where their value would rest
on an open point that the case does not test.

## How they were made

First written by the first independent implementation from the Lore 0.1 text, and released here under CC0. The inputs
were designed first, with no expectations. The expectations were then derived by hand from the text, independently
twice, and the two derivations were adjudicated item by item; roll values were computed by two independent scripts and
checked by a third. That implementation's results were compared only afterwards and did not change any expectation: it
implements a native policy rather than the portable rules, and its differences are recorded on its side. The cases
added for revision 3 were made the same way: inputs first, two blind derivations from the text, adjudication item by
item; the implementation was run on them only after the adjudication, and changed no expectation. The members added
for revision 4 were derived from the text twice, independently, and the two derivations agreed. The cases added for
revision 4 were made like those of revision 3: inputs first, two blind derivations from the text, adjudication item
by item; the implementation was run on them only after the adjudication, and changed no expectation. The two members
added for revision 5 follow directly from the revision 5 text (§6.7, Trace §2). The cases added for revisions 5 and 6
were made the same way: inputs first, two blind derivations from the text, adjudication item by item, the roll values
computed by independent scripts; the two derivations agreed on every value and differed only in which optional
members they listed, which the adjudication settled by the text. The implementation was run on them only after the
adjudication, and changed no expectation.
