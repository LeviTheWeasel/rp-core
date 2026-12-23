# Lore deviations

rp-core's lore engine follows SillyTavern's world info as SillyBunny `3021edcae` implements it
(`PROVENANCE.md`; the golden cases in `test/golden/st/` were captured from that commit). This file
lists every place where it knowingly does something else. `rp-core explain` names the same list in
every MORS Trace it writes: `producer.policy` is `native:sillybunny@3021edcae` (the name the MORS
editors give that build's snapshots),
and `producer.deviations` holds the ids of the [current deviations](#current-deviations) below
(D-252, D-253 in `docs/ARCHITECTURE.md`).

## The rules for ids

- **Ids are public and stable.** A trace carries them, and other tools compare traces by them. An id
  never changes its meaning and is never renamed.
- **An id names one deviation that is true in the code today.** When rp-core is changed to behave as
  SillyTavern does, the id moves to [Retired ids](#retired-ids) and leaves `producer.deviations`. A
  retired id is never reused, not even for a related deviation that turns up later.
- **The source of truth is `src/explain/producer.ts`.** Its `LORE_DEVIATIONS` and
  `RETIRED_LORE_DEVIATIONS` lists and this file are kept in the same order and say the same thing;
  a change to one is a change to both.
- **The form** is the trace schema's: dot-separated words of `a-z`, `0-9` and `_`. The first word
  names the area (`keys`, `timers`, `placement`, …).
- **Not every difference is a deviation.** Rules that reproduce SillyTavern, even surprising ones, are
  not listed (see [Not deviations](#not-deviations)). Neither are rp-core-only extensions that a
  SillyTavern setup never meets, except the two `sources.*` ids, which change what a trace contains.

"§" points to `docs/ARCHITECTURE.md`; "G-n" to the named differences in `test/golden/st/README.md`;
"lore note n" to "Readings and named deviations" in `.notes/m2-contract-lore.md`.

## Current deviations

These ids are listed in `producer.deviations`, in this order.

| Id | What rp-core does, and what SillyTavern does | Documented / decided |
|---|---|---|
| `recursion.max_steps_3` | Recursion stops after 3 loops; SillyBunny's default `max_recursion_steps` 0 loops until nothing new fires. An entry the next loop would wake is reported as `recursion_limit`. | §10.3 step 8; G-5 |
| `keys.unicode_boundary` | Whole-word keys use a Unicode word boundary (letters, numbers, marks, underscore), checked code point by code point. SillyTavern's ASCII `\W` boundary fires `мир` inside `мирный`. | D-46; G-4; lore note 12 |
| `keys.spaceless_scripts` | Letters of spaceless scripts (Han, Hiragana, Katakana, Thai) do not count as word glue, and a key written in such a script is matched as a substring, so it still matches next to them. | D-46; `src/lore/keys.ts` header |
| `keys.regex_re2js` | `/re/` keys run on re2js: linear time, no lookaround, no backreferences. A key that needs them works in SillyTavern and not here. | §10.3 step 4; lore note 7 |
| `keys.regex_fallback_literal` | A `/re/` key re2js refuses is matched as its pattern text without the slashes, under the entry's case and whole-word options (RoleCall's rule). SillyTavern matches a JS-invalid key as the whole literal `/…/`. | §10.3 step 4; lore note 7 |
| `keys.nfc` | Keys and the scanned text are NFC-normalised before matching, so a decomposed letter matches its composed form. | `src/lore/keys.ts` header |
| `keys.regex_unescape_all` | Every escaped `\/` in a `/re/` key becomes `/`; SillyTavern's own replace unescaped only the first. | `src/lore/keys.ts` (`parseRegexKey`) |
| `activation.sticky_before_constant` | Inside its sticky window a constant entry fires as `sticky`, not `constant`: timers are derived from fires, and a `constant` fire would restart the window. Visible in a trace's `via`. | lore note 1; `src/lore/engine.ts` header |
| `rng.seeded_streams` | Probability rolls and group draws come from seeded sub-streams of the turn's seed (`lore.prob` by gather position, `lore.group` per contested group) instead of `Math.random`. Same distribution, reproducible. | D-44; lore note 5 |
| `budget.counter_correction` | The budget counts o200k tokens times the model's learned correction factor, not the model's own tokenizer. | D-50; §11 |
| `budget.estimated_far_from_limit` | Far from the budget, the sum of per-entry counts (plus 3 tokens of slack each) stands for the count of the joined text; near the budget the joined text is counted exactly. The same result as SillyTavern for an additive counter. | `.notes/m2-contract-fix.md` item 5; `src/lore/engine.ts` (runLore step 4) |
| `groups.no_override_or_scoring` | Inclusion group override (priority) and group scoring are not honoured: members are drawn by weight only. The import warns. | `.notes/m2-contract-lore.md` Gaps 2; D-70 |
| `timers.path_derived` | Sticky, cooldown and delay are derived from the fires on the active path, so a swipe, a rewind or a fork sees its own path's timers. SillyTavern keeps timed effects in chat metadata. | §5.10, §10.3 |
| `timers.rehide_shift` | A message hidden after a fire shifts that fire's position, because positions use today's hidden state; SillyTavern's stored effect start does not move. | `.notes/m2-contract-final-fix.md` "Not done" |
| `placement.depth_unmerged` | At-depth entries with the same depth and role stay separate messages, one per entry. SillyTavern merges them into one message, together with the author's note and the card's depth prompt at that depth. | D-47; G-3 |
| `placement.examples_one_message` | The examples slot is one system message of `Name: text` lines; SillyTavern sends an `[Example Chat]` marker and one named message per line. | §10.2; G-1 |
| `placement.examples_plain_text_kept` | Example-positioned lore without `Name:` lines is sent. SillyTavern keeps only the empty marker and drops the text. | G-2 |
| `eligibility.unhonoured_fields` | Character filters, generation-type triggers, delay until recursion, vectorized activation, extra match sources (persona and character description, scenario, creator notes, …) and automation ids are not honoured. The import warns and keeps them in extras. | D-70; §10.5 |
| `sources.notes_book` | rp-core only: the notes book (`@notes`: the player's notes, stem matching, scan depth 4, no recursion) is gathered as its own group right after the card's book. | §5.8, §10.3 step 1 |
| `sources.compendium_routed` | rp-core only: Compendium-typed entries of library books leave the lore run and reach the prompt through the Compendium block; the block's minimum share shrinks the lore budget. A trace decides these entries at eligibility with reason `routed` (MORS Trace 0.2; until 0.2 they had no decision). | D-142, D-155; §10.3 step 1 |

## Retired ids

Deviations that rp-core has since fixed. They are never listed in a trace and never reused. The
sample ids in the trace v0 worked example (`placement.tie_order`, `budget.ignore_budget_text`,
`timers.cooldown_start`) are among them: rp-core does not claim them.

| Id | What was different | Fixed by |
|---|---|---|
| `placement.tie_order` | Entries with equal order were placed in acceptance order. Now reverse acceptance order, as in SillyTavern (example entries before the chat: acceptance order, since SillyTavern sorts them the other way). | M2 integration (`.notes/m2-contract-integrate.md` item 2); lore note 10 superseded |
| `budget.ignore_budget_text` | The text of an ignore-budget entry did not count against the entries after it. Now it does, as in SillyTavern. | M2 fix (`.notes/m2-contract-fix.md`, the architect's note); lore note 11 superseded |
| `timers.cooldown_start` | The cooldown after a sticky window started exactly at the window's end. Now it starts at the first scan at or after the end, as in SillyTavern. | M2 fix (`.notes/m2-contract-fix.md` item 2); lore note 9 |
| `timers.hidden_messages` | Timers counted hidden messages. Now they count visible messages only, as in SillyTavern. What remains is `timers.rehide_shift`. | M2 final fix (`.notes/m2-contract-final-fix.md` item 1); lore note 9 |
| `timers.continue_offset` | A continue's fires sat at the message's own position. Now one message later, as in SillyTavern. | M2 fix (`.notes/m2-contract-fix.md` item 2); lore note 9 |

## Not deviations

These rp-core rules reproduce SillyTavern and are written down only because they surprise people:

- delay is checked before everything else, so a delayed constant entry waits too (lore note 1);
- a group loser is looked at again in the next recursion loop (lore note 2);
- exclude-recursion entries are skipped entirely in recursion loops (lore note 3);
- a probability roll passes when it is strictly below the probability, and group draws are weighted;
- probability is checked before the budget, and once one entry overflows the budget no later entry
  without ignore-budget is tried (`budget_overflowed` in a trace);
- an entry that fired into a place the preset does not send still starts its sticky and cooldown.

Two reporting rules of rp-core are not deviations either, because SillyTavern reports nothing: a
`regex-error` verdict replaces only a no-key-match or a secondary-logic one (lore note 6), and a
verdict's loop is the last loop that judged the entry (lore note 8).
