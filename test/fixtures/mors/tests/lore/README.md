# Lore tests

Fixtures for [MORS Lore 0.1](../../spec/lore/0.1/spec.md). Case format: `mors.lore.case` in
[FORMAT.md](../FORMAT.md) (its proposed members are marked there). All fixtures are original material, CC0.

## What is here

- `cases/*.case.json`: 40 portable cases (`"policy": "portable"`), one lore activation each. Together they cover
  the steps of Lore §6 (scan buffer and scan depth, candidates, the step-4 filters and their order, probability,
  groups with `weight` / `order` / `score` selection, recursion by text and by tags, budgets per book (in tokens and
  as a `context_fraction`), merged and exempt, name substitution before costs),
  whole-word matching in Latin, Cyrillic and scripts without spaces, prefix keys, bindings and namespaces, timers
  across a swipe, retrieval evidence, unplaced slots and outlets (§5.1), unsupported features under the Keyword
  profile (§4.2) and the static checks of §3.1. No case covers `budget_units`: a book with both `tokens` and
  `context_fraction` already fails the schema, so no valid book reaches that check.
- `books/*.json`: the Lore books those cases load by `path`. Every book is valid against
  [`schemas/lore/0.1/schema.json`](../../schemas/lore/0.1/schema.json); books that a static check must reject are
  wrong only in ways the schema cannot see.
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
the start of its description.

Two choices hold for the whole suite:

- `passes` counts the scan passes that ran, the last pass that woke nothing included (1 = the direct scan only),
  following the wording of Trace 0.2. Where another reading would give a different count, the case either carries
  the reading under `/expect/passes` or leaves `passes` out.
- `budget_used` is listed only where the case has a merged budget.

A member a case leaves out of `expect` is not compared. Optional members are left out where their value would rest
on an open point that the case does not test.

## How they were made

First written by the rp-core implementation from the Lore 0.1 text, and released here under CC0. The inputs were
designed first, with no expectations. The expectations were then derived by hand from the text, independently
twice, and the two derivations were adjudicated item by item; roll values were computed by two independent scripts
and checked by a third. rp-core's results were compared only afterwards and did not change any expectation: rp-core
implements lore in SillyTavern's way rather than the portable rules, and its differences are recorded on its side.
