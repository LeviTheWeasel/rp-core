# Native SillyBunny snapshots

Five `mors.lore.case` fixtures with `"policy": "native:sillybunny@3021edcae"`. They are **informative snapshots of
one engine build**, SillyBunny 3021edcae, a SillyTavern fork
([SillyBunnyTeam/SillyBunny](https://github.com/SillyBunnyTeam/SillyBunny)). They are not conformance cases:
conformance never depends on a native annex ([decision 0001](../../../../decisions/0001-portable-and-native.md)). A
runner that does not implement this policy reports them as skipped. Their expectations are what that build actually
did, not what the portable rules of [Lore](../../../../spec/lore/0.1/spec.md) §6 would give; where the two differ,
the case pins the row of Lore Annex A (`native:sillytavern` notes, in the Lore text from MORS 01fa16b on) that this
build behaves like. Snapshots of SillyTavern itself will get their own policy, `native:sillytavern@<version>`, and
their own folder.

## Source

The rp-core project's golden snapshots (`test/golden/st/02…06`): original inputs (a lighthouse card,
short chats, a world info file per case) and the request that SillyBunny 3021edcae, a SillyTavern fork, sent to a
stand-in model server on 2026-10-26, with the engine's shipped world info settings (scan depth 2, budget 25 %,
names in the scan text, recursion on with no step limit, case-insensitive, whole words). The policy string names
that build.

Changes made in the conversion: the user persona is renamed to `Traveler` everywhere (chat names, the key and the
text of the speaker-name entry in `wi-keys`); nothing else is changed. The goldens' presets and captured requests
are not part of these fixtures.

## Books

`books/*.json` are the goldens' world info files, converted field by field (Lore §7, Annex A): `uid` → `id`,
`comment` → `title`, `disable` → `enabled`, `constant` → `mode`, plain keys → a `keyword` trigger, `/…/flags` keys →
a `regex` trigger, `keysecondary` + `selectiveLogic` 0/1/2/3 → `secondary` `and_any` / `not_all` / `not_any` /
`and_all`, `probability` / 100 (100 left out), `position` 0–7 → `before_character`, `after_character`,
`author_note_top`, `author_note_bottom`, `at_depth` (with `depth` and `role` 0/1/2 → system/user/assistant),
`before_examples`, `after_examples`, `named` (`outletName`), `scanDepth` / `matchWholeWords` → the entry's `scan`,
`caseSensitive` → `case_sensitive` on each key, `preventRecursion` / `excludeRecursion` → `recursion.can_trigger` /
`recursion.triggerable_by_lore` false, `ignoreBudget` → `budget_exempt`. No `priority` (the engine has none). The
engine's global settings become the book's `scan` (`max_recursion_steps` 0 → `"unlimited"`) and are kept as written
in `extensions["x-st"].settings`; each entry keeps its `uid` and `displayIndex` in `extensions["x-st"]`. A book does
not pre-compensate for the engine: whole words stay on where the file has them on.

## Cases

All cases: one `global` binding `world` (rank 3), the four-message chat (greeting at index 0), profile `extended`,
budget 949 tokens (25 % of 4095 − 300; `sillybunny-wi-budget-01`: 250), `codepoints/4` costs where no budget line is near.
Refs are `world/<uid>`.

| Case | Golden | What it pins | Annex A rows pinned |
|---|---|---|---|
| `sillybunny-wi-positions-01` | 02 | position 0–7 → slot; `order` inside a slot; an outlet the prompt places (`scene`) and one it does not (`nowhere`); a disabled entry; Author's Note slots with the note on | none (all ties are at distinct orders; the Author's Note is on, so the "dropped when disabled" row is not reached) |
| `sillybunny-wi-keys-01` | 03 | whole words, case sensitivity, a regex key, secondary logic, per-entry scan depth, the speaker name as a key | **Word boundaries** (`мир` fires inside `мирный`); **Ties in insertion** (equal `order`: reverse activation order, not book order) |
| `sillybunny-wi-budget-01` | 04 | budget 250 (25 % of 1200 − 200) with fixed costs; probability 0 never fires and costs nothing; `ignoreBudget` admitted after the overflow | **Budget overflow** (the walk stops at the first misfit); **Budget order**, partly (a higher `order` is admitted first; no constant entry competes for the budget) |
| `sillybunny-wi-recursion-01` | 05 | text recursion three levels deep; `excludeRecursion`; `preventRecursion` | **Ties in insertion** across passes (later passes first). Not pinned: `max_recursion: 0` → unlimited, because the chain is exactly three levels, which the portable default 3 also reaches |
| `sillybunny-depth-sources-01` | 06 | one entry at depth 1, role system | none |

Annex A rows no snapshot pins: probability vs groups, `delay`, the name prefix in the scan buffer, Min Activations,
Author's Note slots when the note is disabled, constant entries ahead of keyed ones under the budget.

Goldens 01 (default preset) and 07 (macros) have no world info, so they have no lore case.

## What is observed and what is inferred

A capture shows only the text a request carried. Slot contents, their order and their texts are captured. Why an
entry is absent (stage and reason) and how a delivered entry got in (`via`, `woken_by`) are inferred from the
engine's algorithm; such items carry a `reading`. Where the capture merges a slot with other text (the Author's
Note wraps its slots as top, note, bottom; insertions of one depth and role share a message; the outlet sits inside
a prompt's own words), `texts` holds only the entries' part and a `readings` entry says so. The two example-slot
entries of `sillybunny-wi-positions-01` have no `texts`: the engine parses that text as example dialogue and drops plain
lines, so only their presence is visible.

No roll is drawn (probabilities are 0 or 1), so the cases have no `seed`, and pass numbers are left out.
