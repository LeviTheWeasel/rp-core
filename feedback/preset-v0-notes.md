# MORS Preset v0: notes from rp-core

> **Superseded in part:** the revision of 2026-12-23 (MORS 7d8c3aa) answered this report; what rp-core did about it, and what is still open in the revised text, is in [`preset-0.1-rev2-notes.md`](preset-0.1-rev2-notes.md). This report is kept as it was written.

rp-core, 23.12.2026. rp-core is the second, independent reading of the MORS Preset v0 draft
(`preset-v0-spec.md`, sha256 `d6aa9e27…`, and `preset-v0.schema.json`, sha256 `84fc01d3…`, both vendored at
`test/fixtures/standards/`; the schema also byte-identical in `src/mors/preset/`). The first reading is the
non-normative Python sketch that came with the draft, together with its Lantern golden. rp-core never ported the
sketch: it read the text, and every place where the two readings differ, or where the text does not decide, is
listed here.

The module is `src/mors/preset/`; the CLI is `rp-core preset check | run | test` (`docs/USER-GUIDE.md`, "MORS
presets (draft standard)"); the design decisions are D-269…D-282 in `docs/ARCHITECTURE.md`. Every item below was
checked against what rp-core does on 23.12.2026, with small cases run through the library or the CLI; items that
did not hold up were dropped.

**How to read an item.** "§" points to the spec, "schema" to the JSON Schema. Each item says *what* was met,
*where*, the *proposed* change or wording, and what *rp-core now* does. Ids are stable across rp-core's working
notes, so a reviewer can follow one question through the code and the tests:

| Prefix | Area |
|---|---|
| L | loading, the schema, static checks, options |
| G | MORS Logic (pinned by rows of `test/fixtures/mors-preset/logic-cases.json`, row ids in brackets) |
| R | regex: dialect, the portable checker, the time budget |
| I | load-time Logic and regex checks, `preset check` |
| AS | assembly, budget, the case format as first built |
| TR | transforms |
| ST | state, captures, commits |
| IN | state and transforms wired into conformance cases |
| FA, FB | questions met while deriving the conformance cases by hand from the text |
| AD | the adjudication: rp-core against the golden, the hand-derived cases and the sketch |
| W | found while writing this file |

Where two ids asked the same question they are merged under the first and the other is named in the title.

**Sections.** A. Disagreements with the golden. B. Disagreements with the sketch. C. Ambiguities, with proposed
wording. D. Hard, slow or unclear to implement, and guesses. E. A conformance input format. F. A trace shape for
Trace 0.3. G. The state level. H. Phases done, partly done, not started. At the end: where the first reading's
lists went.

## A. Disagreements with the golden (Lantern)

**AD1. Lantern, field by field.**
- *What.* `test/mors-preset/lantern-golden.test.ts` projects rp-core's run of the Lantern case into the golden's
  vocabulary and diffs it generically; a new difference fails the test, and so does a named one that disappears.
  Equal: the 22 messages (role and content; the golden's `from` is not compared); every block decision but one;
  the override list (`style_end`); the staged write `visits: 3` and the staged pick
  `barkeep_name_for_user: friend`; the two draws (draw 0 `random` in `prefill` → "Somewhere near the hearth,",
  draw 1 `pick` in `greeting_rule` → "friend") and the effects tuples; no assembly or commit diagnostic (the case
  runs at S2 and the preset requires S2, so there is no `state.level`); the stored text, the display text, the
  captured matches and the chat variables after the commit. Three differences remain: AS1, ST2 and the order of
  the block trace (F, AS20).
- *Where.* The golden; §5.2, §6.1, §7.7, §9.5, §15.
- *Proposed.* Update the golden for AS1 and ST2; take the trace shape from section F.
- *rp-core now.* `rp-core preset test test/fixtures/mors-preset/cases` passes `lantern-normal-01`; the case's
  `expect` is the golden plus AS1 and ST2.

**AS1. `lore_after` is `empty`, not `source_empty` (also AD4 f).**
- *What.* `lore_after` has a source and no content. §6.1 defines `source_empty` for a wrapper ("a block with both
  source and content"); a plain source block with empty text produces an empty message, which §5.2 calls
  `empty`. The golden says `source_empty`. The text supports rp-core; the intent may be the golden's.
- *Where.* §5.2, §6.1, §15.
- *Proposed.* §6.1: "A block whose source text is empty is skipped (trace `source_empty`), with or without
  `content` (a wrapper's content is then not evaluated), unless `keep_empty` is true." Then the golden is right and
  rp-core changes one line.
- *rp-core now.* `empty` for a plain source block, `source_empty` only for a wrapper.

**ST2. `state_after` leaves out the pick.**
- *What.* §7.7: a pick "is staged as a chat write … and therefore committed with the reply". The state after the
  Lantern reply therefore holds `barkeep_name_for_user: friend`; the golden's `state_after` has only the chat
  variables. Its chat part equals rp-core's.
- *Where.* §7.7, §9.5, §9.6.
- *Proposed.* §9.6: "State is the chat variables plus the pick map (§7.7); both replay with the commits." Add
  the pick to the golden's `state_after`.
- *rp-core now.* `state_after` is `{chat, picks}`; picks are a separate map and are not readable as `chat.*`.

**AS20. What the golden does not record (draw results, reads, commit shape, block order).**
- *What.* §15 asks for every random draw with its result and every variable read and write with values; the
  golden's effects list draws as `["draw", 0, "random"]` without a result, has no reads, gives the commit as a
  summary (captures and `state_after`) rather than the ordered list §9.5 describes, and lists the blocks that did
  not run before those that ran, with overrides in a side list.
- *Where.* §9.5, §15.
- *Proposed.* The shapes in section F: draws with `u` and `result`, reads, the commit as `{template, picks,
  captures, capture_error?}`, blocks in document order with `override_applied` as a block reason.
- *rp-core now.* It records all of these under `extensions["rp-core"]` (F).

**I12. Lantern loads with no diagnostic at all.**
- *What.* With every check wired (schema, static checks, Logic, regex portability, `foreign_template`), Lantern
  gives zero errors, warnings and info.
- *Where.* The Lantern example.
- *Proposed.* Nothing to change; the conformance suite can pin "`preset check` on Lantern: exit 0, `[]`".
- *rp-core now.* `test/mors-preset/lantern-check.test.ts` pins it.

Two more Lantern questions agree with the golden but are open in the text: the prefill is not part of the reply
text `R` (ST3), and Lantern's start state cannot be derived from its history (IN1, section E).

## B. Disagreements with the sketch

The sketch reproduces the golden byte for byte. Where it differs from rp-core on other inputs, the difference
was settled by the text when the text decides, and recorded as an ambiguity when it does not.

**AD4. The sketch against rp-core on the hand-derived cases.**
- *What.* The six hand-derived cases (`test/fixtures/mors-preset/cases/`) were converted to the sketch's harness
  format by a scratch script and run through a copy of the sketch. The harness cannot express commits, swipes or
  manual commits in history, `continue`/`regenerate` targets, the card's depth prompt, or lore entry lists with
  `order`, so those parts were not compared. Every remaining difference:

| # | Case and input | Sketch | rp-core | Verdict |
|---|---|---|---|---|
| a | ferry-options: an invalid multi-select without `default` (`cargo`, three values, `max: 2`) | falls back to `[]` | the implicit default `["salt"]` | text supports rp-core: §4 "if absent: the first `min` choices" is the default |
| b | ferry-options: a duplicate in a multi-select (`["fog","fog"]`) | de-duplicates silently | `option.invalid_selection`, default | text supports rp-core (§4.2 "MUST NOT silently truncate"), but does not name duplicates (L8) |
| c | ferry-options: a single choice stored as a list (`["dry"]`) | accepts it | wrong type, default | text weakly supports rp-core (§4.1 the value is a string) (L6) |
| d | ferry-options: a number above `maximum`, a text over `max_length` | uses them | `option.invalid_selection`, default | text supports rp-core (§4.2 "out of range") |
| e | ferry-options: an invalid value of an inactive option | `option.invalid_selection` | nothing reported | text silent (L8) |
| f | every case: `lore_before`/`lore_after` with no entries | `source_empty` | `empty` | AS1 |
| g | lighthouse-layout: a wrapper over a whitespace-only memory | skipped, `source_empty` | runs ("Memory: [   ]") | text literal supports rp-core; intent unclear (AS2) |
| h | lighthouse-layout: lore for an anchor the preset does not place | dropped, nothing reported | falls back to `after_character`, `lore.unbound_anchor` | text supports rp-core (§6.3) |
| i | lighthouse-layout: three insertions clamped to the top | by `order` across depths | deeper first | text silent (AS4) |
| j | lighthouse-layout: an unknown channel | empty text, no diagnostic | `source.unknown_channel` (info) | text supports rp-core (§6.3) |
| k | signpost-transforms: `trim: ["((", "))"]` | ignores `trim` | removes them from the match | text supports rp-core (§10.3) |
| l | signpost-transforms: a prompt transform reading `chat.sky` on an older message | the current state | the state for the history ending at that message | text supports rp-core (§10.3) |
| m | signpost-transforms: a `native` transform failing rule 2 | warns only for transforms declared portable | `transform.not_portable` (warning), runs it | text silent (I5) |
| n | ledger-state: overlapping strip ranges | drops the overlapping match's tail | strips the union | text supports rp-core (§9.4 step 4 "the union") |
| o | ledger-state: tidy | trailing spaces removed on every line | only on lines that held a removed range | text supports rp-core (§9.4 "on affected lines") (ST4) |
| p | ledger-continue: `continue`, `merge` | the harness cannot express `continue`; no `merge` op | as §9.4 | the sketch is incomplete; not adjudicated further |
| q | tinker-logic: `{{~// comment }}` | refuses the preset ("unknown tag") | a comment with `~` | text silent (G4) |
| r | tinker-logic: a block over the loop limit | aborts the whole run | drops that block, rolls back its writes, keeps its draws | text supports rp-core on the abort (§7.8); the rest is G23 |
| s | tinker-logic: `#each` over a map | insertion order | `keys()` order | text silent (G8) |
| t | tinker-logic: lines holding only `{{#set turn.note}}` / `{{/set}}` | standalone | not standalone | text supports rp-core (§7.1 names inline `#set` only) (G1) |

- *Where.* As in the table.
- *Proposed.* For the "text silent" rows, the wording in the item named.
- *rp-core now.* As in the table; every case passes `rp-core preset test`.

**The sketch's own bugs.** The first reading also ran the sketch on small probes and listed where it departs from
the text. Each row was re-checked against rp-core:

| # | Sketch | Spec | rp-core now |
|---|---|---|---|
| 1 | `x + 0`, `x - 0`, `x * 0` raise ZeroDivisionError (`/` and `%` are computed eagerly) | §7.4: only division by zero gives `null` | `5 + 0` = 5; `5 / 0` → `null` + `logic.type` |
| 2 | strip drops the tail of overlapping ranges | §9.4 step 4: the union | the union (AD4 n) |
| 3 | `var: "chat.m.k"` writes `chat.m` whole | §9.4 allows key segments | nested writes; missing maps created; a non-map in the way fails the op |
| 4 | tidy trims trailing spaces on every line, and runs when nothing was removed | §9.4: affected lines; tidy after a strip | affected lines only, only after a removal (ST4) |
| 5 | options: `when` in declaration order; stored values not type-checked; ranges and `max_length` not enforced; fallback to the raw `default`; duplicates de-duplicated; no `option.invalid_selection` | §4, §4.2, §4.3 | dependency order, every check, the effective default (L9, AD4 a–e) |
| 6 | block `#set`/`/set` lines standalone; raw content merged into text, so standalone and `~` can eat it | §7.1 | not standalone (G1); raw content untouched (G3) |
| 7 | `{{~// c ~}}` and `{{ // c }}` are load errors | §7.1 allows `~` on tags | comments (G4) |
| 8 | `{{ match }}` evaluated as a root; `<USER>`/`<BOT>`/`<CHAR>` and `{{Char}}` not substituted in `replace`; `$10` with one group literal | §10.3, §6.4 | `{{ match }}` is the match; name tokens substituted; `$10` = group 1 + "0" (R10, R12) |
| 9 | portable check replaces tags by `x`; adjacency resets at `)`; `{n}` not checked; length in code points | §10.4 | tags removed; adjacency across groups; length in UTF-16 units (R1–R3, R14) |
| 10 | no history block (or one that does not run): depth insertions silently dropped | §5.4: end of sequence + `block.depth_without_history` | placed and reported (AS5) |
| 11 | whitespace-only source is empty; plain source blocks `source_empty`; no override on `source_empty` wrappers | §6.1, §5.2, §5.3 | AS1, AS2, AS3 |
| 12 | prompt-transform `when`/tags read the current state; system messages treated as `user`; no `lore` input; no `trim` | §10.1, §10.3 | per-message state (TR3); system messages match no input (W3); lore input; `trim` |
| 13 | names substituted in author's note and memory; examples ignore `content`, placement, role and `names` | §6.2, §6.4 | not substituted there (AS8); examples honour them (AS9, AS10) |
| 14 | picks missing from `state_after`; `merge`/`patch` unimplemented; type errors crash; no `logic.type` for declared-type mismatches; commit for every generation type | §7.7, §9.2–§9.5 | ST2, ST5, ST6, ST12 |
| 15 | `%` floored; `round` half-even; Python number output; map JSON sorted by code point; Unicode digits numeric; `null in 'abc'` true; map equality via Python `==`; unbounded integers | §7.4–§7.6 (several silent) | G12, G18, G16, G17, G13, G14, G15 |
| 16 | function edges crash: `get` on a list, `split(s, '')`, `slice(l, null)`, `roll('x')`, `pick([], k)`, `'\u{}'`; `randint(5, 1)` returns 3; `len(12)` = 2 | §7.8: a runtime problem must not abort assembly | `null` + `logic.type`, no draw (G18, G19, G21) |
| 17 | limits abort the whole run; 1 MiB not enforced; depth counts template nesting only | §7.8 | one block fails; 1 MiB enforced; both depths (G23) |
| 18 | any load error aborts the run | §7.8 lets an engine skip invalid blocks | invalid items skipped with reason `invalid` (L7, I1) |
| 19 | `foreign_template` only in block content; matches a lone `%>` | §11.1 | every string but `native`, `extensions`, `when` and regex sources; `<%` … `%>` pairs only (L10) |
| 20 | transform tags scanned over `replace + find` concatenated; Python's escape set | §10.3 | each string scanned on its own, string-aware; an ECMAScript escape set valid with and without `u` (R9) |
| 21 | turn defaults aliased; switch without default → sequence; `depth_without_history` warned for all-`sequence` switches; negative list indices | — | fresh values per assembly; `sequence` (AS6); warned only where a depth placement exists; negative indices kept (G11) |

**What the sketch gets right that a second reading could easily get wrong.** Draws follow evaluation order, not
layout order (layout order would give `stranger` and "The" for Lantern); block `when` is decided before any
evaluation, so it reads the snapshot (`visits` 2), not staged writes; an override inserts `{{original}}` after
name-substituting the card field, so block output is never substituted again; all captures read the same raw
reply and a failing op cancels only the capture part; display reads the state after the commit ("Mood: uneasy",
not "busy"); depth beyond the history clamps to the top. rp-core agrees on all of them.

## C. Ambiguities, with proposed wording

Ordered by spec section. Where the text decides, rp-core does what it says even when it looks like an oversight,
and the item says why the sentence is probably wrong. Where the text is silent, rp-core's choice is marked as its
reading.

### C.1 File, options, static checks (§3, §4, §14)

**L1. Static checks have no §14 code.**
- *What.* §14 defines `preset.invalid` as "schema violation". The rules the schema cannot express (one id
  namespace, choice ranges, defaults, placement switches, one history block, declared capture variables, groups,
  option cycles) need a code.
- *Where.* §14; §3, §4, §5, §9.4.
- *Proposed.* "`preset.invalid` | error | schema violation, or a static rule of §3–§10 the schema cannot
  express."
- *rp-core now.* `preset.invalid` with `data.check`: `duplicate_id`, `duplicate_variable`, `duplicate_group`,
  `unknown_group`, `group_cycle`, `duplicate_choice`, `choice_range`, `option_range`, `option_default`,
  `placement_switch`, `history_blocks`, `capture_var`, `option_cycle`, `capture_pattern`,
  `capture_not_portable`, `transform_pattern`; schema violations carry `data.check: "schema"`.

**L2. Choice values unique within an option.**
- *What.* Two choices with the value `a` make a stored selection ambiguous. The schema's `uniqueItems` cannot
  express uniqueness of `value` across choice objects.
- *Where.* §4.
- *Proposed.* "Choice `value`s are unique within an option."
- *rp-core now.* `duplicate_choice` error at the second value.

**L3. Groups: unique ids, dangling references, cycles.**
- *What.* §3 gives groups "no semantics", and the shared namespace lists only options, blocks, captures and
  transforms.
- *Where.* §3.
- *Proposed.* "Group ids are unique among groups (a separate namespace); `group` and `parent` name a declared
  group; parents form a tree." Alternative: warnings only, since groups carry no semantics.
- *rp-core now.* `duplicate_group`, `unknown_group`, `group_cycle` errors; nothing is disabled at run time.

**L4. `min` without `max` is invalid by the defaults.**
- *What.* `min` defaults to 1, `max` to 1, and `min ≤ max`; a choice with `min: 2` and no `max` is invalid.
- *Where.* §4.
- *Proposed.* "`max` defaults to `max(1, min)`", or "a choice with `min > 1` MUST declare `max`".
- *rp-core now.* `choice_range` error; the option is disabled (reads `null`).

**L5. Implicit defaults of number and text options.**
- *What.* Only toggles have a stated default. rp-core's reading: text `""`, number `minimum` if declared, else 0.
  With `integer: true, minimum: 0.5`, or `maximum: -1` and no minimum, that default breaks the declaration. `step`
  is never said to constrain values.
- *Where.* §4.
- *Proposed.* "Number default: `minimum` if declared, else 0; text default: `""`. An option whose implicit default
  would violate its declaration MUST declare `default`." Say whether `step` constrains values or is a hint for
  the UI.
- *rp-core now.* `option_default` error ("declare one"); an empty range (`minimum > maximum`, or `integer` with
  no integer in range) is `option_range` and disables the option; `step` is not checked.

**L6. The two forms of a choice `default` (also AD4 c).**
- *What.* The type allows `Id | Id[]` for any `max`. Is a stored selection held to the value's shape?
- *Where.* §4, §4.1, §4.2.
- *Proposed.* "A `default` may be written as a value or a list of values. A stored selection has the value's
  shape (4.1): one value (or `null`) when `max` is 1, a list otherwise."
- *rp-core now.* Both forms accepted for `default`; a stored `["dry"]` for a single choice is `option.invalid_selection`
  (`reason: "type"`).

**W1. "MUST NOT silently … reorder" against "in declaration order".**
- *What.* §4.1 says multi-select values are in declaration order (not click order); §4.2 says an engine MUST NOT
  silently reorder a selection. Read together, a valid selection stored in click order is both normalised and not
  reordered.
- *Where.* §4.1, §4.2.
- *Proposed.* §4.2: "Engines MUST NOT repair an invalid selection (for example by truncating it). The value of a
  valid multi-select is always in declaration order (4.1)."
- *rp-core now.* A valid selection is normalised to declaration order without a diagnostic.

**L8. Which selections are reported (also AD4 b, e).**
- *What.* §4.2 lists "too many, unknown value, out of range, wrong type". Duplicates are not named; nothing says
  whether an inactive option's stored value is validated, or what happens to selections for ids that are not
  options.
- *Where.* §4.2, §4.3.
- *Proposed.* §4.2: "…(too many, a duplicate, an unknown value, out of range, wrong type)…". §4.3: "An inactive
  option's stored selection is not validated. Selections for undeclared ids are ignored."
- *rp-core now.* Exactly that: `reason` is `count`, `duplicate`, `unknown`, `range`, `type`, …; inactive options
  and unknown ids are silent.

**L9. Option `when` dependency order.**
- *What.* Does an option whose `when` reads another option see that option's effective value, inactivity
  included, or its stored selection?
- *Where.* §4.3, §8.1 step 1.
- *Proposed.* "Options are resolved in dependency order; `when` reads other options' effective values, inactive
  ones as `false`/`null`."
- *rp-core now.* Resolved lazily in dependency order, each `when` at most once.

**I3. Option `when` cycles through computed members (also I4).**
- *What.* "Cycles are invalid" can be checked statically only through `opt.<id>` reads; `opt['x']` or
  `opt[expr]` hides the dependency. The text also does not say which options a cycle affects: those on the cycle,
  the whole strongly connected component, or options that merely read into it.
- *Where.* §4.3.
- *Proposed.* "`when` reads other options only as `opt.<id>` (computed members are a load error), and the graph of
  those reads MUST be acyclic; an engine treats every option on a cycle as inactive." Alternative: allow computed
  members and count a computed read as reading every option.
- *rp-core now.* Tarjan SCC over `opt.<name>` reads: one `preset.invalid` per component (`option_cycle`,
  `data.cycle` one walk, `data.members` the component); every member reads as inactive; options that read into the
  component see the members as inactive. A cycle through computed members is met at run time: the option reached
  again while its own `when` is being decided reads as inactive, reported once.

**I11. Run-time problems in an option `when`.**
- *What.* An option `when` can hit a type problem (ordering two strings, for example). Whether `logic.type` is
  reported during option resolution, before any block runs, is not said.
- *Where.* §4.3, §8.1 step 1.
- *Proposed.* §8.1 step 1: "… apply `when` (4.3); run-time problems are reported as in 7.8, with the option id."
- *rp-core now.* Reported with the option id, `/options/i/when` and the position.

**L15. Unit of a text option's `max_length`.**
- *What.* Not stated.
- *Where.* §4.
- *Proposed.* "in code points" (as JSON Schema's `maxLength` and `len()`).
- *rp-core now.* Code points.

**W2. Places where the schema and the text disagree.**
- *What.* (1) Schema `max` has `minimum: 1`, the text allows `0 ≤ min ≤ max`. (2) The schema forbids `outlet`
  on a lore source unless the anchor is `named`; the type allows `outlet?` on any. (3) The schema forbids `depth`
  unless `position` is `depth`. (4) Capture `var` key segments are `[A-Za-z0-9_]{1,64}` in the schema; the text
  gives no key grammar (L13). (5) A `source: examples` block with `content` is schema-valid and has no meaning in
  the text (AS9). (6) Capture `pattern` `maxLength: 1000` counts code points, §10.4 rule 1 counts UTF-16 units
  (R14).
- *Where.* Schema; §4, §6, §5, §9.4, §10.4.
- *Proposed.* Align each: (1) say `max ≥ 1`; (2), (3) put the schema's rule in the text; (4) one key grammar
  (L13); (5) AS9; (6) R14.
- *rp-core now.* The schema decides shape (D-270: rp-core's own interpreter of the schema, checked against `ajv`
  on the same corpus); the text decides meaning.

**I10. Tools that detect file kinds by shape.**
- *What.* Lantern has `name` and `description`, which lenient readers of old character cards accept; rp-core's own
  `import` read it as a character card until `format` was checked first.
- *Where.* §3 (an informative note).
- *Proposed.* "Tools that detect file kinds by shape SHOULD check `format` first: a MORS preset carries `name` and
  `description` and can look like a minimal character card."
- *rp-core now.* `rp-core import` refuses `"format": "mors.preset"` with a pointer to `rp-core preset check`.

**L14. The schema's `flags` pattern needs backtracking.**
- *What.* `Capture.flags` and `Transform.flags` use `^(?!.*(.).*\1)[imsu]*$`: a lookahead with a backreference.
  Valid ECMAScript, but JSON Schema validators built on linear-time regex libraries cannot compile it.
- *Where.* Schema `Capture.flags`, `Transform.flags`.
- *Proposed.* Express "no repeated flag" without backreferences (`^i?m?s?u?$` and `^g?i?m?s?u?$`, which fix the
  order, or an enum of permutations), or move the rule to the text.
- *rp-core now.* Its schema interpreter evaluates `pattern` with ECMAScript `RegExp`, so it accepts the schema as
  it is.

**L16. Two rules only the schema enforces.**
- *What.* "A history block MUST NOT have content" (§5) and "`outlet` required for `named`" (§6) are enforced by the
  schema's `if`/`then`, so their errors come out as schema violations.
- *Where.* §5, §6; schema.
- *Proposed.* No change; the conformance suite should test them as schema cases.
- *rp-core now.* `preset.invalid` with `data.check: "schema"`.

### C.2 Blocks, sources, name substitution (§5, §6)

**AS2. "Empty" source: the empty string only? (also AD4 g).**
- *What.* §6.1 skips a wrapper whose source is "empty". The sketch strips whitespace first.
- *Where.* §6.1.
- *Proposed.* Say which. If whitespace-only counts: "empty after trimming whitespace (§5.2)".
- *rp-core now.* Literal: only `""` is empty; a wrapper over `"   "` is evaluated (and its trimmed output may then
  be `empty` by §5.2).

**AS3. Card overrides in detail (also FA6).**
- *What.* Unspecified: whether the override applies to a block that does not run, to empty output, to a wrapper
  whose source was empty; whether a whitespace-only card field is "non-empty"; the order of name substitution and
  `{{original}}`; which spellings of `{{original}}` count; whether the result is trimmed and checked by §5.2; what
  an override on an `examples` block replaces.
- *Where.* §5.3, §6.4.
- *Proposed.* "Override applies only to a block that runs. After the block's output is computed and trimmed (even
  if empty, including `source_empty`), if the card field is a non-empty string, the message text is the field after
  name substitution, with every exact, case-sensitive `{{original}}` replaced by that output; the result is trimmed
  and subject to 5.2. Other spellings stay literal like any other `{{…}}` in data."
- *rp-core now.* Exactly that rp-core reading; trace reason `override_applied`, or `override_blocked` when the
  host turns overrides off. `{{ original }}` stays literal; an override on a wrapper whose source was empty gives
  `{{original}}` = `""`; an override on an `examples` block replaces its whole list with one message
  (`{{original}}` = the example messages joined by "\n"); the history block is never replaced.

**AS4. Depth ties with three kinds of insertion, and clamped depths (also FA3, FA4, AD4 i).**
- *What.* §5.4 ranks "preset blocks before lore entries"; the card's depth prompt (§6.2) has no rank and no
  `order`. Insertions deeper than the history all land at the top, and §5.4 speaks only of "insertions at the same
  depth".
- *Where.* §5.4, §6.2.
- *Proposed.* "…ordered by `order` ascending (lore entries and the card's depth prompt: their own `order`,
  default 100), then preset blocks, then the card's depth prompt, then lore entries, then document order (lore: the
  lore engine's order). Insertions whose depth exceeds the history are placed at the top in order of declared
  depth, deepest first, then by the rules above."
- *rp-core now.* That order. A run with block depth 6, lore depth 5 and a two-message history gives "block depth
  6", "lore depth 5", then the history; at depth 0: block `order` 50, block `order` 100, card depth prompt, lore.

**AS5. Depth insertions without a running history block.**
- *What.* Taken literally, with no history block the insertions go to the very end, after a trailing prefill
  (which then stops being the prefill). A history block that exists but does not run is not covered.
- *Where.* §5.4.
- *Proposed.* "If no history block runs, depth insertions are placed, in 5.4 order, where the history block stands,
  or, without one, after the last sequence message that is not a trailing assistant message;
  `block.depth_without_history` is reported."
- *rp-core now.* No history block: at the very end, after the prefill (literal), with `block.depth_without_history`
  (`data.check: "no_history_block"`). A history block that does not run: where it stands
  (`data.check: "history_not_run"`), before the prefill.

**AS6. A placement switch with no matching case and no default (also FA7).**
- *What.* Not said.
- *Where.* §5 (PlacementSwitch), §5.4.
- *Proposed.* "`default`: used when the value has no case or the option is `null`; without it the block is placed
  in sequence."
- *rp-core now.* `{position: "sequence"}` at its document position.

**AS7. The lore anchor fallback chain (also FA8).**
- *What.* §6.3 says an unplaced anchor falls back to `after_character`; if that is unplaced too, nothing is said.
  Nor how often `lore.unbound_anchor` is reported, where fallback entries go, or whether "placed" is static. The
  validator lint ("a preset that places no `before_character` / `after_character`") could mean neither or either.
- *Where.* §6.3.
- *Proposed.* "Entries of an anchor with no lore source in the preset are appended to `after_character`, else to
  `before_character`, else dropped. An anchor counts as placed when a valid block names it, whether or not that
  block runs. Engines report `lore.unbound_anchor` once per assembly for each such anchor that has entries.
  Validators SHOULD warn when a preset places neither `before_character` nor `after_character`."
- *rp-core now.* That chain; `lore.unbound_anchor` with `data.anchor`, `outlet`, `fallback` (or `null`) and
  `entries`; an anchor without entries is never reported. Placed anchors keep their own entries first; fallen-back
  entries are appended after them in a fixed order (anchors in the order of the `LoreAnchor` list, then named
  outlets by code point), never in the order of the host's map keys, so equal lore decisions give equal prompts
  (`{prompt_top: [T], after_character: [A]}` and the same map with its keys swapped both give `A`, `T`). The
  proposed wording should say "appended, in anchor-list order". The load-time lint fires only when neither of the two
  is placed (`lore.unbound_anchor`, `data.check: "no_character_anchor"`, L11).

**AS8. Where name substitution applies, and the `card`/`persona` roots (also FA5).**
- *What.* §6.4 lists "text from the card" without naming fields; the depth prompt is card text named nowhere. §7.3
  says text from `card` and `persona` "is output as is", while §6.4 says card text gets name substitution.
- *Where.* §6.4, §7.3.
- *Proposed.* List every source in §6.4: card description, personality, scenario, examples, depth prompt, the
  override fields; the persona description; lore entry text. Say that `card.*` and `persona.*` roots carry the
  substituted text (or the raw text, but say which).
- *rp-core now.* Substitution in exactly those; never in the author's note, memory, channel text, option text,
  example separators or history. Tokens: `{{char}}`/`{{user}}` with no inner whitespace, ASCII case-insensitive
  (`{{Char}}` works, `{{ char }}` stays literal); `<BOT>`, `<CHAR>`, `<USER>`, case-sensitive. The roots carry
  the substituted text, so `{{ card.scenario }}` and a `card.scenario` source give the same text.

**AS9. Example dialogues.**
- *What.* §6.2 turns "the card's example dialogues" into messages without a splitting rule; a wrapper over
  `examples` is schema-valid and undefined.
- *Where.* §6.2; schema (W2).
- *Proposed.* A normative splitting rule, or "examples come pre-split from the host"; and either forbid `content`
  on an `examples` source or define its `source` string.
- *rp-core now.* Accepts dialogues pre-split (`[[{role, content}]]`) or one string, split by rp-core's reading:
  a line holding only `<START>` (ASCII case-insensitive) separates dialogues; a line starting with `{{user}}:`,
  `<USER>:` or the persona name starts a user message, `{{char}}:`, `<BOT>:`, `<CHAR>:` or the character name an
  assistant message; other lines continue the current message; text before `<START>` is a dialogue of one system
  message. The separator (if set and non-empty) precedes each dialogue as a system message. A wrapper over
  `examples` gets the messages joined by "\n" as `source`.

**AS10. `names` prefixes.**
- *What.* Which name, on which roles, before or after prompt transforms.
- *Where.* §6.2.
- *Proposed.* "The prefix is `<name>: `, on user and assistant messages only; the name is the message's own, else
  the persona's (user) or the character's (assistant); it is added after prompt transforms."
- *rp-core now.* Exactly that; `group` prefixes only when `gen.group` is true. `always` on examples that already
  carry "Name:" doubles the prefix.

**AS13. `time.weekday` and the clock.**
- *What.* The format of `time.weekday` is not given.
- *Where.* §7.3.
- *Proposed.* An English day name ("Tuesday") or an ISO number; say which.
- *rp-core now.* The case gives `clock {instant, zone}`; `time.date` `YYYY-MM-DD`, `time.time` `HH:MM` (24 h),
  `time.weekday` an English day name, `time.zone` the IANA zone, all in that zone; without a clock they read
  `null`. The instant must carry an offset (`Z` or `±HH:MM`): without one it would be read in the host machine's
  zone (`2026-12-22T23:30:00` with zone UTC gave 23:30 on one machine and 14:30 on another), so it is an input
  error, and a case with such an instant is not a valid case. Proposed for E: "`clock.instant` is an RFC 3339
  date-time with an offset".

**AS14. Root members the text leaves open.**
- *What.* Defaults and exact meaning of several root members.
- *Where.* §7.3.
- *Proposed.* State a default for each member.
- *rp-core now.* `history.*` count the assembly's history (the target of regenerate/swipe/continue excluded);
  `last_user`/`last_assistant` are the raw texts (`null` when none); `group.members`/`group.active` are empty lists
  outside a group; `gen.speaker` defaults to the character's name; `model.system_role` defaults to true,
  `prefill`/`reasoning` to false.

**AS15. Block `when` and the snapshot.**
- *What.* §8.1 step 4 says a block's `when` "uses only options and the snapshot", but a `when` may also read the
  card, model, generation, history and time roots.
- *Where.* §8.1 step 4.
- *Proposed.* "This uses options, the snapshot and the read-only roots, never `turn` or writes staged in this
  assembly."
- *rp-core now.* Decided before evaluation against the snapshot: a `when` reading a chat variable that an early
  block sets sees the old value.

**AS18. Name substitution and prompt transforms on lore.**
- *What.* Order not stated.
- *Where.* §6.4, §10.1.
- *Proposed.* "Lore entry text is name-substituted, then prompt transforms with input `lore` run on it, then the
  entries of an anchor are joined."
- *rp-core now.* That order.

### C.3 MORS Logic (§7)

Every item here is pinned by rows of `test/fixtures/mors-preset/logic-cases.json` (row ids in brackets).

**G1. The standalone list taken literally (also AD4 t).**
- *What.* §7.1 names `#if`, `#elif`, `#else`, `/if`, `#each`, `/each`, inline `#set` and comments. A line holding a
  block `{{#set x}}` or `{{/set}}`, or `#raw` tags, is therefore not standalone: `A\n{{#set turn.x}}\nhi\n{{/set}}\nB`
  gives `A\n\nB`, `A\n{{#raw}}{{/raw}}\nB` gives `A\n\nB`. Lantern's `setup` block shows why authors expect
  otherwise: its first line is a block `#set`, and the stray line break is hidden only by the block trim.
- *Where.* §7.1.
- *Proposed.* "(`#if`, `#elif`, `#else`, `/if`, `#each`, `/each`, `#set` in both forms, `/set`, comments). `#raw`
  tags make a line non-standalone." Or say the exclusion is deliberate.
- *rp-core now.* Literal. [ws.block_set_not_standalone, ws.raw_not_standalone]

**G2. `~` on a standalone line.**
- *What.* "Standalone first, then `~`" lets a `~` on a standalone tag eat the previous line break:
  `A\n{{~#if true}}\nB{{/if}}` → `AB`; `A\n{{#if true~}}\n\nB{{/if}}` → `A\nB`.
- *Where.* §7.1.
- *Proposed.* Add both as worked examples, or say that a tag on a standalone line does not trim.
- *rp-core now.* As written. [ws.standalone_then_tilde_left, ws.standalone_then_tilde_right]

**G3. How far `~` reaches.**
- *What.* "Up to the next non-whitespace character": does it cross a neighbouring tag or a raw section?
- *Where.* §7.1.
- *Proposed.* "…up to the next non-whitespace character or the neighbouring tag; raw content is never trimmed."
- *rp-core now.* Only the adjacent text: `a  {{#set turn.x = 1}}  {{~ 'y' }}` → `a  y`. [ws.tilde_stops_at_tag,
  ws.tilde_stops_at_raw, raw.content_untouched_by_tilde]

**G4. Tag head grammar (also AD4 q).**
- *What.* §7.1 gives none: are `{{~// c ~}}`, `{{ // c }}`, `{{ #if x }}`, `{{#if(x)}}` tags?
- *Where.* §7.1.
- *Proposed.* `"{{" "~"? ws* head ws* "~"? "}}"` for every tag, comments included.
- *rp-core now.* That grammar; the `~` must touch the braces (`{{ x ~ }}` is a parse error); `{{#else x}}`,
  `{{/if x}}`, `{{#raw x}}` and unknown `{{#name}}` are errors. [comment.*, raw.*, if.paren_head,
  parse.else_with_expr, parse.unknown_tag]

**G5. Whitespace and line breaks.**
- *What.* Undefined.
- *Where.* §7.1.
- *Proposed.* "Line breaks are CRLF, LF and CR. Whitespace on a standalone line is ECMAScript whitespace other
  than line terminators; `~` trims ECMAScript whitespace including line breaks."
- *rp-core now.* That; U+00A0 counts; `#set` block bodies are trimmed with ECMAScript `trim`. [ws.crlf,
  ws.cr_only, ws.nbsp_is_whitespace]

**G6. Comments end at the first `}}`, even inside quotes.**
- *What.* As written, `{{// '}}' }}` leaves `' }}` as text. Tags are string-aware, comments are not.
- *Where.* §7.1.
- *Proposed.* Keep it; add it as an example.
- *rp-core now.* As written. [comment.ends_at_first_close]

**G7. `#set` targets and key segments (also L13).**
- *What.* "Optionally followed by `.<key>` segments into a declared map" gives no key grammar; the schema's capture
  key grammar `[A-Za-z0-9_]{1,64}` admits keys (`HP`, `1st`) that an expression's `.name` cannot read; nothing says
  what happens with a missing or non-map intermediate.
- *Where.* §7.1, §9.4; schema `CaptureOp.var`.
- *Proposed.* One key grammar shared by `#set`, capture `var` and expressions, plus "missing intermediate maps are
  created; a non-map in the way makes the write a `logic.type` no-op".
- *rp-core now.* Keys `[A-Za-z0-9_]+` (so `chat.m.0` is writable but read as `chat.m['0']`); missing or `null`
  intermediates become maps; a non-map intermediate skips the write with `logic.type`; a whole-root target, a
  read-only root, a loop variable or an unknown root is a load error. [set.*, parse.set_*]

**I9. `#set` keys into a variable not declared as a map (also L13).**
- *What.* "Segments into a declared map": is a `#set chat.v.k` with `v` declared `text` a load error, a run-time
  problem or a lint? The same question for capture `var`s.
- *Where.* §7.1, §9.2, §9.4.
- *Proposed.* "Key segments are allowed only into variables declared `map` or `any`; validators SHOULD warn
  otherwise."
- *rp-core now.* A load-time `logic.type` lint (`data.check: "set_var_type"`, capture: `capture_var_type`); at run
  time a non-map intermediate skips the write (G7).

**G8. `#each` details (also AD4 s).**
- *What.* The order of a map's values, what non-iterables do, and the loop name's scope are not given.
- *Where.* §7.1.
- *Proposed.* "Over a map, the values in the order of `keys(map)` (§7.5); over anything else, nothing, with
  `logic.type`. The loop name must not be a root, a reserved word or `loop`; a nested `#each` shadows `loop`."
- *rp-core now.* That. [each.*]

**G9. `and` / `or` return booleans.**
- *What.* Boolean or operand (the `x or 'fallback'` idiom)?
- *Where.* §7.2, §7.4.
- *Proposed.* "`and` and `or` return `true` or `false`; use `default()` for a fallback."
- *rp-core now.* Booleans: `0 or 'f'` is `true`. [logic.and_or_return_bool]

**G10. Reserved words and odd keys as members.**
- *What.* Ids may be `in`, `not`, `null` (schema Id pattern). Is `opt.in` legal? How are `__proto__` or
  inherited names read?
- *Where.* §7.2, §7.3.
- *Proposed.* "After `.` a reserved word is a member name. Members are own data only."
- *rp-core now.* That; keys that are not names are read with `[...]`; `global.m['constructor']` is `null`,
  `'toString' in m` is false. [root.reserved_word_member, root.proto_key_*, root.inherited_key_absent]

**G11. Indexing.**
- *What.* Negative indices, out of range, wrong key types.
- *Where.* §7.3, §7.4.
- *Proposed.* State: "`list[i]` with an integer (negative counts from the end), out of range `null`; `map[k]`
  with a string; anything else `null` with `logic.type`."
- *rp-core now.* That; an integer numeric string indexes a list (`l['1']`); indexing `null` and `.name` on `null`
  give `null` silently. [root.index_*, root.member_of_*]

**G12. `%` is the remainder of truncating division.**
- *What.* Truncated (`-7 % 3 == -1`) or floored (`2`)? The sketch floors.
- *Where.* §7.4.
- *Proposed.* "`%` is the remainder of truncating division, as in ECMAScript."
- *rp-core now.* `-7 % 3` = -1, `7 % -3` = 1, `5.5 % 2` = 1.5; `% 0` → `null` + `logic.type`.
  [arith.remainder_*]

**G13. Numeric strings.**
- *What.* Which digits, which forms; `"00"` is truthy yet `== 0`.
- *Where.* §7.4.
- *Proposed.* Say "ASCII digits", give the pattern `-?[0-9]+(\.[0-9]+)?`, and add the `"00"` example (or make every
  numeric string equal to 0 falsy, a bigger change). See also FB1 for a leading `+`.
- *rp-core now.* That pattern; `'01' == 1`, `'1' == '1.0'`; `' 1'`, `'+1'`, `'1.'`, `'.5'`, `'1e1'` and
  non-ASCII digits are not numeric; `"00"` truthy and `== 0`. [eq.*, truthy.str00, truthy.str0_0]

**G14. Membership edges.**
- *What.* `null in 'abc'`, `x in null`, numbers against map keys and substrings.
- *Where.* §7.4.
- *Proposed.* "`y` not a list, map or string → false with `logic.type`; `null in` a string → false; a number is
  matched by its output text."
- *rp-core now.* That; `5 in 'a5'` is true; `x not in y` with a type problem is also false. [in.*]

**G15. List and map equality.**
- *What.* Element-wise with §7.4 equality, or JSON equality?
- *Where.* §7.4.
- *Proposed.* "Element-wise, with this section's equality; maps need the same key set."
- *rp-core now.* Element-wise: `{"x": 1} == {"x": "1"}` and `[1, 2] == ['1', '2.0']` are true,
  `{"x": true} == {"x": 1}` false. [eq.list_numeric_elements, eq.map_*]

**G16. Number output and non-finite results.**
- *What.* Output of non-integers, large and tiny values, `-0`, overflow.
- *Where.* §7.4, §7.6.
- *Proposed.* "Numbers are output as ECMAScript `Number::toString` (which agrees with RFC 8785); a non-finite
  result is `null` with `logic.type`."
- *rp-core now.* `1e+21`, `1e-7`, `0.30000000000000004`, `-0` → `0`; overflow → `null` + `logic.type`; a literal too
  large for a double is a load error. [out.*, arith.overflow, parse.number_too_large]

**G17. Two sort orders.**
- *What.* `keys()` sorts by code point (§7.5), map output by UTF-16 units (RFC 8785, §7.6); they differ for astral
  keys: `keys` gives `｡, 😀`, the JSON `{"😀":…,"｡":…}`.
- *Where.* §7.5, §7.6.
- *Proposed.* Pick one; UTF-16 everywhere is simplest (it is what RFC 8785 and the JavaScript sort use).
- *rp-core now.* Both as written; `#each` follows `keys()`. [fn.keys_code_point_order, out.map_utf16_key_order,
  each.map_values_code_point_order]

**G18. Function edges.**
- *What.* Arity errors, argument types, rounding, splitting, slicing, case mapping, `get` defaults, `min`/`max` of
  empty input, `choice_text` with choices that have no `text`.
- *Where.* §7.5.
- *Proposed.* One sentence for arity (load error) and argument types (`null` + `logic.type`), plus the edge rules
  below, or "null is accepted as `''` / `[]` by string and list functions" if the strict rule is unwanted (it makes
  `trim(opt.language)` warn when the option is inactive).
- *rp-core now.* Wrong arity → load error; wrong type → `null` + `logic.type` (`trim(null)` warns); `round` half
  away from zero on the exact binary value (`round(2.5)` = 3, `round(-2.5)` = -3, `round(2.675, 2)` = 2.67),
  negative digits allowed; `split(s, '')` → code points; `slice` adds the length to negative indices, then clamps
  (`slice([1,2,3], -5, 2)` = `[1, 2]`); `lower`/`upper` locale-independent; `replace(s, '', b)` = `s`;
  `get(map, k, d)` → `d` only when the key is absent (a stored `null` is returned); `min`/`max` of nothing → `null`;
  `len` of a number → `null` + `logic.type`. [fn.*]

**FA1. `choice_text` with nothing selected.**
- *What.* An inactive option (value `null`) or a `min: 0` choice with no selection.
- *Where.* §7.5.
- *Proposed.* "…joined by the option's `separator`; `""` when nothing is selected or the option is inactive."
- *rp-core now.* `""` (ferry-options-01 pins it).

**FA2. `choice_text` when a selected choice has no `text`.**
- *What.* Skip it, or contribute `""` so separators still appear?
- *Where.* §7.5, §4.
- *Proposed.* "Selected choices without `text` are skipped."
- *rp-core now.* Skipped: "[Rain.]", not "[Rain.\n\n]".

**G19. Degenerate random calls.**
- *What.* Whether a degenerate call consumes a draw, and the exact `roll` notation.
- *Where.* §7.7.
- *Proposed.* "A die is `1 + floor(u·S)`. These calls return `null` with `logic.type` and consume no draw:
  `random()`, `random([])`, `pick([], k)`, `weighted` with mismatched or empty lists, a negative weight or zero
  total, `randint` with non-integers or `lo > hi`, `roll` with bad notation (`^N d S ([+-] M)?$`, lowercase `d`,
  1 ≤ N ≤ 100, 1 ≤ S ≤ 1000)."
- *rp-core now.* That: `roll('d6')`, `roll('0d6')`, `roll('2D6')` and `randint(5, 1)` → `null`, no draw.
  [rand.*]

**G20. `matches()`: flags, engine, portability.**
- *What.* No flags are given; whether portability is checked at load or at run time is not said.
- *Where.* §7.5.
- *Proposed.* "`matches(s, pattern)` tests with flag `u`; `pattern` must be portable; a literal pattern is checked
  at load, a computed one at run time (invalid or not portable: false with `logic.type`)." Consider saying that
  lookaround in `matches` is not portable: it cannot be evaluated in guaranteed linear time.
- *rp-core now.* That reading; a literal `(?i)a` is a load error. See W10 for the engine.
  [fn.matches_*]

**G21. String escapes.**
- *What.* `\u{}` ranges, other escapes, raw line breaks inside strings.
- *Where.* §7.2.
- *Proposed.* State the range rule (`\u{…}` within 0–10FFFF, no surrogates, not empty) and whether raw line breaks
  are allowed.
- *rp-core now.* `\u{}`, values above 10FFFF, surrogates, `\uXXXX` without braces and any other escape are load
  errors at the backslash; raw line breaks are allowed. [parse.escape_*, out.raw_newline_in_string]

**G22. `choice_text` needs a literal too.**
- *What.* §7.8 names only `choice_label`.
- *Where.* §7.8.
- *Proposed.* "…wrong `choice_label` / `choice_text` option ids".
- *rp-core now.* Both need a string literal naming a choice option. [parse.choice_*]

**G23. Limits: what is rolled back, what counts (also FA10).**
- *What.* When a block hits a limit: are its earlier writes kept, do its draws and loop iterations stay spent,
  what does "nesting depth 64" count, and in what unit is 1 MiB?
- *Where.* §7.8.
- *Proposed.* "…1 MiB of output per block, and 1 MiB for any value a template builds. A block that exceeds a
  limit contributes no message; its `turn` and `chat` writes and picks are undone (values return to what they
  were before the block); the draws and loop iterations it consumed stay consumed." Define depth.
- *rp-core now.* That; depth 64 counted separately for block tags and for expressions (`a + b + c …` chains are
  flat), reported only when the deep part is reached; 1 MiB = 1 048 576 UTF-8 bytes; the 1 MiB rule also applies to
  every string and list a template builds (`data.limit: "size"`), since 30 doublings would otherwise need 2^30
  bytes before any output exists. [limit.*]

**G25. Which roots each kind of expression may read (also I2).**
- *What.* §7.3 binds `source` "only in wrapper blocks"; §8.1 decides `when` before sources are resolved. Capture
  and transform `when` read "opt and chat". Nothing gathers the rules in one place; `gen` in a capture `when` (to
  skip on `continue`) is therefore a load error.
- *Where.* §7.3, §7.8, §8.1, §9.4, §10.
- *Proposed.* One table in §7.8: block `when` — every root but `turn` and `source`, no random functions; option
  `when` — `opt`; capture and transform `when` — `opt`, `chat`; transform tags — `opt`, `chat`, `global`, `char`,
  `user`; `source` — only in the `content` of a wrapper.
- *rp-core now.* That table; `source` in any `when` is `logic.parse` with `data.check: "source_outside_wrapper"`.
  [cond.*]

**G26. Members of strings, numbers and lists.**
- *What.* "A missing member of an existing root reads as null" does not cover `.x` on a non-map (`user.name`,
  since `user` is a string).
- *Where.* §7.3.
- *Proposed.* Say it: `null` with `logic.type`.
- *rp-core now.* That. [root.member_of_string]

**G27. Postfix on number literals.**
- *What.* The grammar lets `1.x` parse as `1` then member `x`, while `1.` and `.5` are errors.
- *Where.* §7.2.
- *Proposed.* Allow postfix only on names, calls, lists and parentheses, or say that `1.x` is an error.
- *rp-core now.* Follows the grammar: `1.x` → `null` + `logic.type`. [expr.member_on_number_literal,
  parse.trailing_dot_number]

**G28. Seed encoding.**
- *What.* A 64-bit seed does not fit a JSON number above 2^53.
- *Where.* §7.7.
- *Proposed.* The conformance format carries the seed as a decimal or `0x` string (E).
- *rp-core now.* Decimal string (≤ 2^64−1), `0x…` (≤ 16 digits), a safe integer or a bigint. [rng.seed_*]

**G29. How many load errors a validator reports.**
- *What.* Not said.
- *Where.* §7.8.
- *Proposed.* No change to the spec; conformance compares codes and the first position only.
- *rp-core now.* Every error it can find in one template, sorted by position; an error at the end of an
  expression points just after its last character. [parse.two_errors_in_one_tag, parse.endif_with_expr]

**G30. `pick` without the State profile.**
- *What.* Must a Logic-only engine reject `pick`, or may it draw every time?
- *Where.* §7.7, §13.
- *Proposed.* Say which.
- *rp-core now.* `pick` reads and stages through the pick store the caller passes; at S0 nothing is staged and it
  draws every time (AS16).

**L12. Variable defaults against the declared type.**
- *What.* §9.2 covers writes only.
- *Where.* §9.2.
- *Proposed.* "A `default` must match `type`; `null` always does."
- *rp-core now.* A mismatching default is a `logic.type` warning at load (`variable_default`).

### C.4 Assembly (§8) and the items an engine skips (§7.8)

**L7. Which items an engine skips when a static check fails.**
- *What.* §7.8 says only that invalid *blocks* are skipped.
- *Where.* §7.8.
- *Proposed.* List them in §7.8 (see I1 for templates).
- *rp-core now.* The later of two items sharing an id is not run (a later duplicate option is dropped; the first
  keeps the id); extra history blocks are not run; an option without any valid value reads as inactive; a capture
  writing an undeclared chat variable is disabled; a placement switch whose `by` is not a single choice uses its
  `default` (else sequence); a refused option default gives way to the implicit default; a dangling group
  reference does nothing.

**I1. Load errors outside blocks.**
- *What.* Option `when`, capture `when`, transform `when` and the tags in transform `find`/`replace` are also
  checked at load; nothing says what an engine that still runs the preset does with them: disable the item, treat
  the condition as true, or refuse the preset.
- *Where.* §7.8.
- *Proposed.* "An engine that still runs such a preset MUST skip every invalid block, capture and transform, and
  MUST treat an option whose `when` is invalid as inactive; it reports `logic.parse`."
- *rp-core now.* That; a skipped block's trace reason is `invalid` (AS17).

**AS11. Generation types: the target and the partial text.**
- *What.* Which message is "the message being replaced or extended", and where a `continue`'s partial text goes.
- *Where.* §8.2.
- *Proposed.* "For `continue`, the canonical list ends with the partial text of the message being extended, as an
  assistant message, after any prefill."
- *rp-core now.* `gen.target` names it (case format); default: the last message if it is an assistant message,
  else nothing is excluded (a `regenerate` after a user message assembles like `normal`). A target in the middle
  excludes it and everything after it. The `continue` partial is appended after layout and after the budget, never
  trimmed; with a prefill block that also runs on `continue`, the list ends with two assistant messages (the
  prefill, then the partial).

**AS12. The budget.**
- *What.* Where the limit comes from, what is counted, what a unit of examples is, and whether depth placement is
  computed before or after trimming.
- *Where.* §8.3.
- *Proposed.* "Tokens are counted per message content. A unit of examples is one dialogue with its separator.
  After each removal the list is laid out again, so depth insertions are placed against the history that is left."
- *rp-core now.* The limit is the host's (`budget.limit_tokens` in a case; the preset's numbers are hints); cases
  count code points / 4, rounded up, per message; a wrapper over examples is one message and is not trimmed;
  `keep_min_messages` counts history messages; a block that lost all its messages gets reason `trimmed`; removals
  are listed (`removed: [{kind: "history", index, message} | {kind: "examples", block, dialogue}]`);
  `budget.overflow` when the list still does not fit.

**AS16. S0 inside assembly.**
- *What.* "`chat` reads return declared defaults; writes … are ignored": are staged writes visible in the same
  assembly, and what does `pick` do?
- *Where.* §9.6.
- *Proposed.* "At S0 staged writes are not visible in the same assembly either, and `pick` draws on every call."
- *rp-core now.* Reads give defaults; `#set chat.*` and pick staging are ignored, also inside the block that
  makes them (a later read in the same block sees the default, and three `pick` calls with one key take three
  draws), so whether a write is visible never depends on block boundaries; the trace lists such writes with
  `staged: false`; `state.unsupported` once per block that tried.

**AS17. Trace reasons missing from §15 (also FA9).**
- *What.* A block skipped for load errors, and a block that ran and hit a §7.8 limit, have no reason.
- *Where.* §15.
- *Proposed.* Add `invalid` (not run, load error) and `limit` (ran, contributed nothing).
- *rp-core now.* Both, beside the seven of §15.

**W8. `state.level` "once per chat".**
- *What.* An engine below `requires.state` "reports `state.level` once per chat". An engine (or a conformance run)
  that assembles one generation at a time has no chat to count in.
- *Where.* §9.6.
- *Proposed.* "…reports `state.level` (once per chat where the engine keeps chats, else once per assembly)."
- *rp-core now.* Once per assembly, with `data.required` and `data.engine`.

### C.5 State, captures, commits (§9)

**ST3. Is the prefill part of the reply text `R`?**
- *What.* Lantern's prompt ends with a prefill; `R` starts after it. Most APIs return only the continuation; a host
  that shows the prefill as part of the message has two texts.
- *Where.* §8.1, §9.4.
- *Proposed.* §9.4: "`R` is the text the model returned; if the host shows the prefill as part of the message, it
  is prepended before captures run" (or the opposite, but say which).
- *rp-core now.* `R` is the reply as given; a tag inside the prefill is not captured. The case's
  `reply.includes_prefill` is recorded and not used. Agrees with the golden.

**ST4. Strip and tidy in detail (also FB8, AD4 o).**
- *What.* (a) Does a capture whose `when` is false strip its matches? (b) Does strip run when step 3 failed?
  (c) Which lines are "affected", and are the line-break collapse and the trim global? (d) Does tidy run when
  nothing was removed? Also: spaces inside a line are not trailing, so `x <<tag>> y` becomes `x  y`; a removed range
  that spans a line break joins two lines.
- *Where.* §9.4 step 4.
- *Proposed.* State (a)–(d). For (b) say why: the model's tags never reach the stored text. Add "A removed range
  that spans a line break joins the lines; the joined line is affected." Consider "a run of spaces or tabs left
  around a removed range collapses to one".
- *rp-core now.* (a) no: a capture with a false `when` finds no matches; (b) yes, literal ("remove the matched text
  of every capture with strip: true"), so a failed set still loses its tags and reprocess can no longer read them;
  (c) trailing spaces and tabs only on lines that held a removed range, the 3+ line-break collapse and the trim on
  the whole text; (d) tidy only after something non-empty was removed. `x <<N 3>> y` → `x  y`.

**ST5. When an op fails, and `null`.**
- *What.* §9.2 says a write that does not match the declared type is stored with `logic.type`; §9.4 says ops fail.
  Which mismatches are failures? And `null`: §9.4 is silent on `add` to `null` and `merge` into `null`.
- *Where.* §9.2, §9.4.
- *Proposed.* "A declared-type mismatch only warns. An op fails only when it is impossible. `null` counts as 0 for
  `add`, as `{}` for `merge`, as `[]` for list ops and as `""` for `append`."
- *rp-core now.* A mismatch warns (`logic.type`, the capture id, `/captures/i/ops/j`); `null` counts as `[]` for
  push/remove/pop/shift and as `""` for append; taken literally, `add` to `null` fails (`not_numeric`) and so does
  `merge` into `null` (`not_an_object`), so a chat variable declared without a default cannot be counted or merged
  into.

**ST6. Ops the text leaves open.**
- *What.* Equality in `remove`; `append` with `as`; `pop`/`shift` on an empty list; `unset`; `merge` of `null`,
  lists and top-level lists; `patch` details.
- *Where.* §9.4.
- *Proposed.* State these, or point at the RFCs and §7.4 explicitly. For `append`, allow `as` only on
  set/push/remove, or define append of non-text.
- *rp-core now.* `remove` uses §7.4 equality (the string "2" removes the number 2); `append` needs a string after
  `as`; `pop`/`shift` on an empty list do nothing; `unset` sets `null`; `merge` sets `null` for `null` in the
  source (not RFC 7386), never merges top-level lists, merges lists with `key` only when every element on both
  sides is a map; `patch` is RFC 6902 on the variable's value, `remove ""` fails, `test` uses strict JSON equality
  (`"1"` ≠ 1), all or nothing.

**FB1. Signed numbers in captures.**
- *What.* `"+5"` is not a numeric string (§7.4), so `[COINS +5]` with `add` fails and the whole capture set of the
  reply is lost. Signed deltas like `[HP +5]` are a very common tag shape.
- *Where.* §7.4, §9.4.
- *Proposed.* Numeric strings `[+-]?digits[.digits]`, or, keeping `+` out of comparisons, "`add` and `as: number`
  also accept a leading `+`".
- *rp-core now.* As written: `capture.error`, `reason: "not_numeric"`.

**FB2. The order of a list merged by `key`.**
- *What.* Existing elements in place and new ones appended, or the source's order? Also elements without the key
  and duplicate keys.
- *Where.* §9.4.
- *Proposed.* "Lists of objects are merged by `key`: an element whose key matches an existing element is merged
  into it in place; other elements, including those without the key, are appended in order. Other lists are
  replaced."
- *rp-core now.* That: `[rope]` merged with `[lamp, rope]` → `[rope (merged), lamp]`.

**ST7. A capture set that runs out of time.**
- *What.* Not said.
- *Where.* §9.4, §10.4.
- *Proposed.* "If matching exceeds the time budget, the capture step fails as in step 3 and no text is stripped."
- *rp-core now.* That: `capture.error` with reason `timeout` plus `transform.timeout` with the capture id; no op
  applied, nothing stripped. This is the one case where a failed set strips nothing (compare ST4 b).

**ST8. `continue` and the commit (also FB5).**
- *What.* Taken literally (§8.2, §9.4, §9.5): the continue assembly starts from the message's baseline, captures
  re-read the raw original followed by the raw continuation, and the new commit replaces the old one. Nothing is
  applied twice, but a block that runs on normal/regenerate/swipe only loses its write (`visits` goes back from 1
  to 0), its pick is lost, and a pick in a block that does run on `continue` draws again from a baseline without
  it, so a name already written in the text can change (ledger-continue-01: clerk Sef → Bram, weather fog → rain).
  Re-reading the original needs its raw text, which the stored text has lost.
- *Where.* §8.2, §9.4, §9.5.
- *Proposed.* "A continue keeps the message's template part and picks; the continue assembly sees the baseline
  plus that part; its own staged writes are appended; captures re-run over the raw original plus the raw
  continuation. Hosts keep the raw text of a reply while it can still be continued."
- *rp-core now.* Literal; the case format carries `raw` on history messages (E).

**ST9. Manual commits on swipes, and their shape (also FB3).**
- *What.* "Attached to the message that was last" does not say what happens on a message with swipes, nor the
  order against the message's own commit.
- *Where.* §9.7.
- *Proposed.* "A manual commit is attached to the reply (the swipe) that was last when it was made and replays
  after that reply's own commit."
- *rp-core now.* Attached to the swipe shown, so switching swipes switches the manual changes with it;
  `{ops: [resolved ops]}`, all or nothing, after the message's own commit, declared chat variables only.

**ST10. Replaying a commit that no longer applies.**
- *What.* A commit replays onto the baseline it was made on, so it applies, unless the preset changed (types,
  defaults) or the history was edited by hand. §14 has no code.
- *Where.* §9.6, §14.
- *Proposed.* "A commit op that cannot be applied on replay is skipped and reported (`state.replay`)."
- *rp-core now.* A template op that does not apply is skipped; a capture part or manual commit that does not
  apply is skipped whole; the library returns these as problems, the case runner makes them case errors.

**ST11. Reprocess details.**
- *What.* The working state, the timeout case, S0, and a message whose capture step had failed.
- *Where.* §9.7.
- *Proposed.* State the timeout case (the old commit stays), and that reprocess also clears a previous
  `capture_error`.
- *rp-core now.* Working state = baseline + the message's template part (its picks kept, not readable); a timeout
  keeps the old commit; at S0 the capture part is empty; a failed capture part (`captures: null`) is replaced when
  reprocess now succeeds.

**ST12. Discarded generations.**
- *What.* Whether `stored` transforms run on a stopped reply that the host keeps.
- *Where.* §9.3, §9.4.
- *Proposed.* "A stopped reply that the host keeps is stored after `stored` transforms, with no captures and no
  commit."
- *rp-core now.* `quiet`, `impersonate`, stopped and failed replies commit nothing (`commit: null`, `state_after` =
  the baseline) and get no stored text.

**AD2. The commit of a failed capture set (also FB4).**
- *What.* §9.5 says what a commit contains, not its form when step 3 failed, nor which ops the trace records for
  the failed set. The hand derivation of ledger-state-01 left out the failure record; rp-core adds it.
- *Where.* §9.4 step 3, §9.5, §15.
- *Proposed.* "When step 3 fails, the reply's commit has no capture part and records which capture, match and
  operation failed; `capture.error` carries the same. The trace records each capture's matches and the resolved
  operations up to and including the one that failed."
- *rp-core now.* `{template, picks, captures: null, capture_error: {capture, match, op, reason, message}}`; the
  capture trace keeps matches, ranges and resolved ops.

### C.6 Transforms and regex (§10)

**W3. History messages that are neither user nor assistant.**
- *What.* System or narrator messages in history match which transform input?
- *Where.* §10.1.
- *Proposed.* "System and narrator messages match no input."
- *rp-core now.* That: a prompt transform on `assistant` and `user` leaves a system history message untouched.

**TR1. Which state prompt transforms read on lore entries.**
- *What.* "The state for the history that ends at that message", but a lore entry is not a message.
- *Where.* §10.1, §10.3.
- *Proposed.* "Lore entries (input `lore`) read the snapshot of the assembly (§8.1 step 2)."
- *rp-core now.* The snapshot.

**TR2. `depth` and lore entries.**
- *What.* A lore entry has no distance.
- *Where.* §10.1.
- *Proposed.* "`depth` does not apply to input `lore`."
- *rp-core now.* Never depth-filtered.

**TR3. Which state `when` reads (and how a host supplies it).**
- *What.* `when` "reads opt and chat"; output tags read "the state for the history that ends at that message".
- *Where.* §10, §10.3.
- *Proposed.* "`when` is evaluated against the same state as the output tags (§10.3)."
- *rp-core now.* The same per-message state for both; the host gives one state per target
  (`createPromptTransforms({stateFor})`); without it every history message reads the assembly snapshot, which is
  exact only for the latest message.

**W4. The reply being committed: its distance and its state.**
- *What.* `depth` is defined over history; for the display of the reply just generated, distance 0 is implied but
  not stated. "The history that ends at that message" should say whether that message's own commit is included
  (Lantern's display needs it: "Mood: uneasy").
- *Where.* §10.1, §10.3.
- *Proposed.* "The reply being committed has distance 0. The state for a message includes that message's commit."
- *rp-core now.* Both.

**TR4. "Once per message and pass".**
- *What.* What a pass is, and whether the tags of a transform that is filtered out are evaluated.
- *Where.* §10.3.
- *Proposed.* "…evaluated once per message and effect, only for transforms that apply to that message, before any
  transform of that effect runs."
- *rp-core now.* That: each applying transform's `when`, then its `find` tags, then its `replace` tags, before the
  message's one regex job; a filtered-out transform reports nothing.

**TR5. An empty or short tag value next to a quantifier (also R2, FB6).**
- *What.* Escaping keeps a value literal, but a quantifier written after a tag repeats whatever ends up before it:
  `x{{ chat.w }}+` with `w = ""` is `x+`; `{{ chat.w }}+` with `w = ""` is `+`, which does not compile; a `find` that
  is only a tag becomes the empty pattern, which matches between every two characters.
- *Where.* §10.3, §10.4.
- *Proposed.* "A tag in `find` is inserted as a non-capturing group `(?:…)` around the escaped value; if the pattern
  after interpolation is empty, the transform does nothing for that message." Or: "a tag directly followed by a
  quantifier is a load error".
- *rp-core now.* The first proposal: each tag's escaped value is inserted as `(?:…)`, so the value is one atom
  whatever it holds. A quantifier after a tag repeats the whole value (`x{{ chat.w }}+` with `w = "ab"` matches
  `xabab`), an empty value before a quantifier compiles (`(?:)+`, which matches the empty string), and a value
  that starts with a digit after a backreference stays a digit: with escaping alone, `(a)\1{{ chat.n }}` with
  `n = "0"` became `(a)\10`, the legacy octal escape U+0008, so on `aa0 a\b` it replaced `a\b` instead of `aa0`
  (§10.3's "a value can never change the pattern's structure" did not hold). An empty pattern still runs as built
  (`{{ chat.w }}` with `w = ""` on `ab` gives `-a-b-`); a pattern that does not compile skips the transform for
  that message with `logic.type` (`data.check: "find_pattern"`).

**TR6. No code for a transform that fails at run time.**
- *What.* A pattern that stops compiling once tag values are in, and a regex process that dies twice on the same
  step.
- *Where.* §14.
- *Proposed.* `transform.error` (warning): "a transform could not run on a message; it is skipped for that
  message."
- *rp-core now.* `logic.type` (`find_pattern`) and `transform.timeout` with `data.status: "error"`; the transform
  is skipped for that message only.

**TR7. `flags` without `g`.**
- *What.* `flags` replaces the default `"g"`, so `"flags": "i"` replaces only the first match. Authors converting
  regex scripts may not expect it.
- *Where.* §10, §10.2.
- *Proposed.* "`flags` replaces the default entirely; write `gi` for a global case-insensitive transform."
- *rp-core now.* Follows the text: `A a A` with `find: "a"`, `flags: "i"` → `b a A`.

**TR8. `on_edit` re-runs on transformed text.**
- *What.* A `stored` transform re-run after an edit sees text it already changed once; a rule like `a` → `aa`
  applies twice.
- *Where.* §10.1.
- *Proposed.* "On edit, `stored` transforms run again on the edited stored text. Authors should make `on_edit`
  rules idempotent."
- *rp-core now.* rp-core does not edit messages; it exposes the flag and `applyStored(text, {edit: true})`.

**TR9. Reasoning in history.**
- *What.* `inputs: ["reasoning"]` applies "where the engine keeps one", but §6.2 does not say whether reasoning is
  ever laid out as history, so the prompt effect on reasoning may have nothing to act on.
- *Where.* §6.2, §10.1.
- *Proposed.* Say whether history includes reasoning, and that reasoning takes its message's distance.
- *rp-core now.* The transforms API takes reasoning as its own target with its message's distance; assembly never
  puts reasoning in the prompt, so nothing passes one yet.

**R1. Rule 2 names `*`, `+`, `{m,n}` as the outer repetition.**
- *What.* `{n}` is a hole and `{0,1}` against `?` is inconsistent: `(a+){8}` passes (polynomial; n = 40 took
  0.9 s when measured), `(a+){0,1}` fails, `(a+)?` passes; nested bounded repetition `(a{1,30}){1,30}` passes.
- *Where.* §10.4 rule 2.
- *Proposed.* "No group that contains an unbounded quantifier (`*`, `+`, `{n,}`) is itself repeated by a
  quantifier whose maximum is greater than 1 (`*`, `+`, `{n}`, `{n,}`, `{m,n}` with n > 1)."
- *rp-core now.* As written (`{n,}` outside read as a form of `{m,n}`); the checker reports holes it recognises
  (`exact_repeat_of_unbounded`, `nested_bounded_repetition`) without failing them.

**R2. "After removing tags" changes the pattern.**
- *What.* `.*{{ chat.x }}.*` becomes `.*.*` (adjacent broad wildcards) although a value always stands between them
  at run time; `{{ chat.x }}+` becomes `+`.
- *Where.* §10.4.
- *Proposed.* "…after replacing each `{{ … }}` tag by a single literal character", for the rules and for validity
  alike; plus TR5.
- *rp-core now.* The four rules run with tags removed (literal); the compile check replaces each output tag by one
  literal character, so `{{ x }}+` is valid at load.

**R3. Rule 3 "adjacent" is undefined.**
- *What.* Across group boundaries? Across zero-width assertions or optional atoms?
- *Where.* §10.4 rule 3.
- *Proposed.* "Two broad wildcards are adjacent when nothing stands between them but group delimiters, zero-width
  assertions or atoms that can match the empty string."
- *rp-core now.* Adjacency on the token sequence: group delimiters and quantifiers are transparent (`(.*)(.*)`
  fails), `|` separates (`(.*)|(.*)` passes), zero-width tokens separate (`.*\b.*` passes, reported as hole
  `broad_separated_by_zero_width`).

**R4. Rule 3 makes very common patterns non-portable.**
- *What.* `\s`, `\w`, `\d` and their complements count as broad, so `\w+\s+\w+` fails (three broad, two adjacent
  pairs) while `(\w+) (\w+)` passes. If the 685-pattern calibration pack holds patterns of that shape, the rule as
  written is not what was calibrated.
- *Where.* §10.4 rule 3; open question Q5.
- *Proposed.* Check against the corpus; if narrower was meant: "broad: `.`, `\S`, `\W`, `\D`, `[^]`, a class and its
  complement in one set; `\s`, `\w`, `\d` are narrow".
- *rp-core now.* As written.

**R5. "Equivalent two-class sets".**
- *What.* Which sets are equivalent to `[\s\S]`; near-universal classes.
- *Where.* §10.4 rule 3.
- *Proposed.* List the sets explicitly; say whether `\p{…}` pairs count.
- *rp-core now.* Broad iff the class is a class escape and its complement (`[\s\S]`, `[\w\W]`, `[\d\D]`, either
  order, and `[\p{X}\P{X}]` under `u`) or `[^]`. `[\s\S\n]` and `[^\n]` are narrow; `[^\n]*.*` passes (hole
  `near_broad_adjacent`); `[^<]*[^<]*!` passes and is cubic (hole `adjacent_same_unbounded`).

**R6. Rule 4 names only `{m,n}`.**
- *What.* `a{2000000}` and `a{2000000,}` pass.
- *Where.* §10.4 rule 4.
- *Proposed.* "Every number in a braced quantifier is at most 1 000 000."
- *rp-core now.* As written; reported as hole `huge_exact_or_min_bound`.

**R9. Escaping in `find`.**
- *What.* "Escapes every regex metacharacter" does not say which; under `u`, escaping a non-syntax character
  (`\-`, `\#`) is a syntax error. Tags inside character classes, literal `{{`, control tags and `~` are not covered.
- *Where.* §10.3.
- *Proposed.* "…escapes exactly `^ $ \ . * + ? ( ) [ ] { } | /`. A tag inside a character class is a load error.
  Write `\{\{` for literal braces. Only output and comment tags are allowed; `~` has no effect."
- *rp-core now.* That set (checked on all ASCII, lone surrogates and astral characters with and without `u`); a
  tag inside a class is `logic.parse` (`tag_in_class`); control and empty tags are load errors; comment tags
  contribute nothing; `~` is accepted and trims nothing.

**R10. Replacement `$` tokens: the exact algorithm.**
- *What.* The list omits `` $` `` and `$'`; `$0` is not an ECMAScript token; the two-digit rule is not stated.
- *Where.* §10.3, §9.4.
- *Proposed.* "`$` sequences follow ECMAScript GetSubstitution, except that index 0 (`$0`, `$00`) is the whole
  match and `` $` `` / `$'` are not interpreted."
- *rp-core now.* That: `$10` with one group is group 1 plus "0"; a reference to a missing group stays literal;
  `$&` is the whole match in transforms; in capture templates `$&` and `{{match}}` are literal ("nothing else is
  interpreted") and `$<name>` with an unknown name is `""`. Checked against the native replace on more than 30 000
  combinations where the tokens agree.

**R11. `trim` details.**
- *What.* Order, scope (the whole match or groups too), empty strings.
- *Where.* §10.3.
- *Proposed.* "Each `trim` string, in order, is removed everywhere in the matched text before it is substituted
  for `$0`, `$&` and `{{match}}`; groups are not affected."
- *rp-core now.* That; empty strings are ignored; the order matters (`["ab", "a"]` vs `["a", "ab"]`).

**R12. `{{match}}` spelling and name tokens in `replace`.**
- *What.* `{{ match }}`, `{{Match}}`, `{{ char }}` against `{{char}}`, `$<USER>`.
- *Where.* §10.3, §6.4.
- *Proposed.* State: "a tag whose head is exactly `match` is the whole match; `{{char}}`/`{{user}}` without inner
  whitespace and `<BOT>`, `<CHAR>`, `<USER>` are name tokens; `{{ char }}` is an output tag".
- *rp-core now.* That: `{{ match }}` and `{{match}}` give the match, `{{Char}}` the character's name, `<USER>` the
  persona's; `$<USER>` is a named-group reference.

**R13. Capture patterns and tags.**
- *What.* §10.4 speaks of removing tags from patterns in general; §9.4 calls the capture pattern "ECMAScript regex
  source".
- *Where.* §9.4, §10.4.
- *Proposed.* §9.4: "Capture patterns contain no tags."
- *rp-core now.* `{{x}}` in a capture pattern is regex text; `g` in capture flags is refused (the schema agrees).

**R14. Pattern length: code points or UTF-16 units.**
- *What.* Rule 1 counts UTF-16 code units; the schema's `maxLength: 1000` counts code points (W2).
- *Where.* §10.4 rule 1; schema `Capture.pattern`.
- *Proposed.* Align them.
- *rp-core now.* Rule 1 in UTF-16 units, as the text says.

**R15. Annex B and syntax newer than ES2018.**
- *What.* Without `u`, browsers accept Annex B forms (`a{`, a lone `]`, `\-`, octal escapes, `{{x}}` as literal
  braces) that other engines reject; current engines also accept later syntax (modifier groups `(?i:a)`, duplicate
  named groups).
- *Where.* §10.4.
- *Proposed.* "Portable patterns are valid under the `u` flag's syntax rules (no Annex B) and use no syntax after
  ES2018", or say what engines do with later syntax.
- *rp-core now.* Compiles with the runtime's `RegExp`, so it accepts both; the checker lists later syntax in
  `newerSyntax` without failing.

**R16. Zero-length matches.**
- *What.* The advance after an empty match.
- *Where.* §9.4, §10.2.
- *Proposed.* State the ECMAScript global-matching advance, and note that transforms without `u` can split a
  surrogate pair.
- *rp-core now.* One code point with `u`, one code unit without.

**I5. `profile: "native"` on a transform that passes the four rules (also AD4 m).**
- *What.* §10.4: a transform declared `native` (or failing the checks) "MAY be refused … with
  `transform.not_portable`". Should a validator warn for a declared-native transform that passes, and does an engine
  that runs a non-portable transform report it?
- *Where.* §10.4.
- *Proposed.* "Validators report `transform.not_portable` for a transform that fails the portable checks, whatever
  its `profile` says. `profile: "native"` on a passing transform is allowed and reported as info. An engine that
  runs a non-portable transform reports a warning; one that refuses it, an error."
- *rp-core now.* A warning in both cases (path `/transforms/i/find`, or `/transforms/i/profile` with
  `data.portable: true` when only declared), and the transform runs.

**W9. `requires.transforms` against the transforms themselves.**
- *What.* `requires.transforms` is "`native` if any transform is outside the portable profile", but no rule says
  what a validator does when a preset declares `portable` and holds a non-portable transform.
- *Where.* §3 (Requirements), §10.4.
- *Proposed.* "A validator reports `transform.not_portable` on the requirement too when it understates the
  transforms."
- *rp-core now.* Not checked; each transform warns on its own.

**I6. Codes for pattern errors.**
- *What.* No code covers a capture pattern or `find` that is not valid ECMAScript, a non-portable capture
  ("Captures MUST be portable"), or a malformed tag in `find`/`replace`.
- *Where.* §14, §9.4, §10.3, §10.4.
- *Proposed.* With L1: "`preset.invalid` … including patterns that are not valid ECMAScript 2018 and capture
  patterns outside the portable profile"; §10.3: "`find` and `replace` contain output tags only; any other tag, and a
  tag inside a character class, is a load error (`logic.parse`)."
- *rp-core now.* Tag errors are `logic.parse` (`control_tag`, `empty_tag`, `unterminated_tag`, `tag_in_class`)
  with a position; a pattern that does not compile is `preset.invalid` (`capture_pattern`, `transform_pattern`); a
  non-portable capture is `preset.invalid` (`capture_not_portable`, with `data.rules`); all disable the item.

### C.7 Diagnostics and data (§11, §14)

**I7. What a position points into (also I8).**
- *What.* §14 says "for templates, a source position". A `find` or `replace` holds several tags, and line breaks are
  not defined.
- *Where.* §14.
- *Proposed.* "`pos` is a position in the string value that `path` points to: 1-based line and column in UTF-16
  code units, and the 0-based UTF-16 offset; lines end at LF, CRLF or CR."
- *rp-core now.* That, for load and run-time diagnostics alike (`foreign_template` positions included).

**L10. `foreign_template`: which strings, which pattern.**
- *What.* §11.1 says "in a MORS file"; which members are scanned, and is a lone `<%` reported?
- *Where.* §11.1.
- *Proposed.* Name the scanned members and the pair pattern.
- *rp-core now.* One warning per string containing a `<%` … `%>` pair (a lone `<%` or `%>` is not reported), at
  the first `<%`, in every string of the document except `native` and `extensions` (opaque data), `when` (where
  `<%` is a parse error anyway) and the regex sources `find` and `pattern` (where `<%` is text to match, for
  example a transform that strips such templates from replies).

**L11. Load-time lints without a code.**
- *What.* §6.3's "Validators SHOULD warn when a preset places no `before_character` / `after_character`" names no
  code; §5.4's `block.depth_without_history` is described for assembly only.
- *Where.* §5.4, §6.3, §14.
- *Proposed.* Say that these codes are also the static ones.
- *rp-core now.* `lore.unbound_anchor` with `data.check: "no_character_anchor"`, and
  `block.depth_without_history` with `data.check: "static"` for any block whose placement (or switch case or
  default) is a depth.

## D. Hard, slow or unclear to implement, and guesses

**R7. Portable is not fast.**
- *What.* Patterns that pass all four rules still run for seconds or minutes: `(a|a)*$` (n = 28: 0.9 s),
  `(a|aa)*c`, `[^<]*[^<]*!` (n = 8000: over 60 s), `.*x.*y` with `g` on 5000 characters (40 s).
- *Where.* §10.4; open question Q5.
- *Proposed.* A note: "The profile is a lint, not a performance bound; the time budget is the only guard and
  applies to portable patterns too."
- *rp-core now.* Every transform and capture runs under the budget whatever its profile; the checker reports the
  shapes it recognises as holes (`ambiguous_repeated_alternation`, `adjacent_same_unbounded`, …).

**R8. The time budget: unit, late results, value.**
- *What.* Per message, per transform or per effect? Is a step that finishes late kept? A JavaScript engine cannot
  interrupt a running regex in the same thread, and terminating a worker does not stop one either, so the budget
  needs another process. JavaScriptCore also returns "no match" silently at a hidden backtracking limit (≈0.6–0.9 s:
  `/(a+)+$|b$/.test('a'×30 + 'b')` is false), so a late answer can be wrong.
- *Where.* §10.4.
- *Proposed.* "The budget applies to each transform per message and effect, and to each capture of a reply. A
  transform that exceeds it is skipped even if it completes. A timeout makes the output machine-dependent:
  conformance tests never rely on one. Engines SHOULD allow at least 50 ms."
- *rp-core now.* A long-lived child process runs every regex job (one message's pipeline for one effect, or all
  captures of one reply); the parent kills it when the budget runs out, respawns it lazily and re-runs the job step
  by step to find the step that timed out; that step is skipped and its output discarded even if it finished.
  The parent's deadline is per step (the budget plus 20 ms for the report to arrive, re-armed as each step
  reports), so a slow first step of fifty is stopped near its own budget, not after fifty budgets. A child whose
  parent dies by a signal kills itself within about 100 ms even in the middle of a regex (a watchdog thread in the
  child watches its parent process id), and `preset run` / `preset test` kill the child on SIGINT, SIGTERM and
  SIGHUP. A replace step may not grow its text past 1 Mi UTF-16 units (or the input's length, when longer): a
  chain of amplifying steps (`(?:)` → ten characters, six times) fails that step (`transform.timeout` with
  `data.status: "error"`) instead of building megabytes (rp-core reading; proposed with SF2: "an engine MAY skip a
  transform whose output exceeds a size limit, with `transform.timeout`").
  Default 100 ms, at most 60 000 ms, per case `engine.transform_timeout_ms`. Measured on 23.12.2026 (the regex-runner tests): cold
  start and first job 5.9 ms, warm round trip 0.042 ms (median), `(a+)+$` under a 50 ms budget returns
  `timed_out` in 50.1 ms, respawn and next job 5.7 ms.

**G24. Limits bound counts, not work.**
- *What.* 10 000 iterations × a 1 MiB `replace` each is about 10 GB of work in one assembly; §7.8 does not stop it.
- *Where.* §7.8.
- *Proposed.* A per-assembly budget on bytes produced (for example 64 MiB across all built values) would make
  "always terminates" also "terminates quickly".
- *rp-core now.* A work limit (rp-core reading, beyond §7.8): every function call counts the size of its
  arguments (a string its length, a list or map its total size), every `~` the length it builds; above 64 Mi units
  in one assembly the block hits `logic.limit` with `data.limit: "work"` and contributes nothing, as for the other
  limits. The count is deterministic. A 639-character template that ran `replace` on a 512 KiB string 256 times
  (6.5 s; minutes at 10 000 iterations) now stops after about 128 calls. `matches()` is counted by its input only,
  so a pattern with a large counted repeat (`\p{L}{1000}`) still costs more per unit. Also: a map built by `#set`
  counts against the 1 MiB value limit like a list (a map that doubled by sharing its parts grew exponentially
  before). Proposed (also SF1): name a work bound in §7.8.

**W10. `matches()` must be synchronous and bounded.**
- *What.* MORS Logic evaluation is synchronous and must not hang, but `matches()` takes an ECMAScript pattern,
  and ECMAScript regex has no time limit (R8). The child process cannot be used from inside an expression.
- *Where.* §7.5, §7.8, §10.4.
- *Proposed.* With G20: make lookaround and backreferences non-portable inside `matches()`, so every portable
  pattern can run on a linear-time engine.
- *rp-core now.* `matches()` runs on a linear-time regex library after a translation that keeps the ECMAScript
  meaning for a yes/no test (`.`, `\s` and `\S` also inside a class, so `[\s\S]` and `[^\S]` work, `\u{…}`,
  `[^]`, named groups). A pattern that needs lookaround or
  backreferences returns false with `logic.type` (`data.reason: "needs_backtracking"`); a repeat bound over 1000
  and a few rarer forms return false with `unsupported`. A deviation, recorded.

**W11. Lore anchors come pre-decided.**
- *What.* The brief asked for rp-core's own lore engine when a lore book is given. rp-core reads no MORS Lore
  document, and its own engine's books and placements are a different model (no lore conditions on `opt`/`chat`).
- *Where.* §6.3; the MORS Lore draft.
- *Proposed.* None for this spec; the conformance format takes anchor contents as entry lists (E).
- *rp-core now.* Lore comes from the case: `lore.anchors`, `lore.named`, `lore.at_depth`, joined by `lore.joiner`.

**W12. Validating the schema without a validator library.**
- *What.* rp-core keeps its schema validator out of the runtime, so it interprets the keywords the schema uses
  itself (D-270). An unknown keyword in a future schema fails a test, so the schema cannot be half-checked silently.
- *Where.* Schema.
- *Proposed.* Keep the schema within a small keyword set (it is today); L14.
- *rp-core now.* The interpreter and `ajv` give the same verdict on Lantern, every fixture, a table of broken
  documents and mutations of Lantern.

**W13. What rp-core had to guess.** Every place where the text is silent and rp-core chose, listed in one line each
with the item that proposes wording:
- options: implicit number/text defaults (L5); dependency order (L9); inactive options not validated (L8); cycles
  through computed members (I3);
- blocks and sources: whitespace-only sources (AS2); overrides on empty output (AS3); clamped depths deeper first
  and the card's depth prompt between preset and lore (AS4); insertions where a non-running history block stands
  (AS5); the lore fallback chain (AS7); `card.*` roots substituted (AS8); example splitting (AS9); name prefixes
  after prompt transforms (AS10); the `continue` partial after the prefill (AS11); the budget's counting (AS12);
  English weekday names (AS13);
- Logic: tag heads (G4); `and`/`or` booleans (G9); truncating `%` (G12); ASCII numeric strings (G13);
  membership (G14); element-wise equality (G15); number output (G16); function edges (G18); degenerate draws (G19);
  `matches` flags (G20); limits and rollback (G23);
- state: `null` in ops (ST5); merge order (FB2); a capture timeout strips nothing (ST7); manual commits on swipes
  (ST9); the commit's form (AD2, F);
- transforms: lore reads the snapshot (TR1); no depth for lore (TR2); `when` reads the per-message state (TR3);
  system messages match no input (W3); tags evaluated once per message and effect (TR4); `$` tokens (R10); the
  escape set (R9); the budget unit (R8).

## E. A conformance input format

rp-core reads `mors.preset.case` 0.1: one JSON file per case, holding every input of one generation and,
optionally, what the run must produce. It replaces the sketch's harness format. Seven cases use it today:
`test/fixtures/mors-preset/cases/` (Lantern, converted by hand once from the sketch's input, and six cases written
for this work with expectations derived by hand from the text, then compared with rp-core: AD2).

```jsonc
{
  "format": "mors.preset.case", "version": "0.1",
  "id": "lantern-normal-01", "description": "…",
  "preset": { "path": "../../standards/preset-lantern.json" },      // relative to the case, or { "inline": {…} }
  "engine": { "state_level": "S2", "allow_overrides": true, "transform_timeout_ms": 100 },
  "options": { "muses": ["cartographer", "cook"], "planning": true },  // stored selections, raw (invalid ones allowed)
  "global": {},
  "state": { "chat": { "visits": 2 }, "picks": {} },                // optional: pins the snapshot (IN1)
  "card": { "name": "Mara", "description": "…", "personality": "…", "scenario": "…", "tags": [],
            "system_prompt": "", "post_history_instructions": "{{original}} …",
            "depth_prompt": { "depth": 4, "prompt": "…", "role": "system", "order": 100 },
            "examples": [[{ "role": "user", "content": "{{user}}: …" }, { "role": "assistant", "content": "{{char}}: …" }]] },
  "persona": { "name": "Ilya", "description": "…", "pronouns": null },
  "group": null,
  "lore": { "anchors": { "before_character": [{ "id": "sallow", "content": "…", "order": 100 }] },
            "named": {}, "at_depth": [{ "id": "fog", "depth": 2, "order": 100, "role": "system", "content": "…" }],
            "joiner": "\n" },
  "channels": { "summary": "" }, "author_note": "", "memory": "",
  "history": [
    { "id": "m0", "role": "assistant", "kind": "greeting", "content": "…" },
    { "id": "m1", "role": "user", "content": "…" },
    { "id": "m2", "role": "assistant", "content": "…", "raw": "… [TAG] …",
      "commit": { "template": [{ "op": "set", "var": "chat.visits", "value": 1 }], "picks": { "clerk": "Sef" },
                  "captures": [{ "op": "add", "var": "chat.coins", "value": -2 }] },
      "manual": [{ "ops": [{ "op": "set", "var": "chat.bag", "value": "empty" }] }] },
    { "id": "m3", "role": "assistant", "swipes": [{ "content": "…", "commit": {…} }, { "content": "…" }], "active": 1 }
  ],
  "model": { "id": "example-model", "context": 32000, "prefill": true, "system_role": true, "reasoning": false },
  "gen": { "type": "normal", "group": false, "speaker": "Mara", "target": null },   // target: a message id
  "seed": "42",                                              // decimal or "0x…" string (G28)
  "clock": { "instant": "2026-12-22T19:30:00Z", "zone": "Asia/Nicosia" },
  "budget": { "limit_tokens": 2000, "tokenizer": "codepoints/4" },
  "reply": { "text": "…", "includes_prefill": false, "status": "completed", "reasoning": null },
  "expect": { "messages": […], "blocks": […], "draws": […], "writes": […], "picks": […], "removed": […],
              "options": {…}, "snapshot": {…}, "staged": {…}, "diagnostics": […],
              "commit": {…}, "state_after": {…}, "stored": "…", "display": "…", "captures": […] },
  "readings": { "/expect/blocks/1": "why this expectation rests on a reading" }
}
```

The choices behind it: history carries per-message commits, swipes and manual commits, so the snapshot (§9.6) and
the baseline of `regenerate`/`swipe`/`continue` (§8.2) are derived, not given; the seed is a string; the clock is
an instant and a zone, and the engine derives `time.*`; lore is given per anchor as entry lists (activation is the
lore standard's job) and joined by `joiner`; card override fields use their usual card names; commit ops are
stored resolved (F).

**AS19. Choices made when the format was first built.**
- *What.* The draft format left open: whether `state` is allowed at S2, whether history ids are required, the
  seed's type, the names of the override fields, how lore entries are joined.
- *Where.* This section.
- *Proposed.* As built: `state` is a pinned snapshot usable at any level (IN1); without it, a history that
  carries commits needs replay; history messages need ids; the seed is a string; the run's diagnostics are load,
  then assembly, then the commit stage, plus `assembly.prefill_unsupported` when `model.prefill` is not `true`
  (absent counts as false, as for the `model.prefill` root) and the list ends with an assistant message.
- *rp-core now.* As proposed.

**IN1. A pinned snapshot cannot give each message its own state (also Lantern A10).**
- *What.* Lantern's start state (`visits: 2`, mood `busy`, one rumour) cannot be derived from its four messages:
  only one is a generated reply. The case therefore pins `state`. But §10.3 wants prompt tags and `when` to read
  the state for the history that ends at each message; a pinned state is only the state at the end.
- *Where.* §9.6, §10.3; this section.
- *Proposed.* "`state` is the state before the first history message; the runner replays the history's commits on
  top of it (§9.6), so every message has its own state."
- *rp-core now.* With a pinned `state` (or at S0, S1) every history message reads the snapshot; per-message states
  only at S2 with a replayed state. Lantern's output does not depend on it.

**IN3. What "passes" means (also AD3, FA11, FB7).**
- *What.* A runner needs comparison rules, and hand-derived cases need a place to say which expectation rests on a
  reading.
- *Where.* This section.
- *Proposed.* "`expect` lists what a conforming engine must produce; a runner compares only the listed fields.
  `messages` compares the whole list (role and content). Lists of records (`draws`, `writes`, `picks`, `removed`,
  `captures`) compare item by item on the fields each expected item lists and must have the same length; `blocks`
  compares the listed blocks by id; `diagnostics` compares as a multiset and allows no extra diagnostic. A field
  given as `null` inside an item means the engine must not produce it. Other fields compare by JSON equality.
  Prose fields (`message`) are compared only when listed: an expected `commit.capture_error` is compared on its
  listed fields. `reading` (on any expected item) and the top-level `readings` map are annotations and MUST NOT be
  compared. A case without `expect` is not a test."
- *rp-core now.* Exactly that. `rp-core preset test` reports a case without `expect` as SKIP and exits 5 when
  nothing was compared, so an empty suite never looks green. Open: whether extra `info` diagnostics should be
  allowed; rp-core allows no extra of any level.

**FB7. What a case cannot test yet.**
- *What.* `expect.display` covers only the new reply, so a display `depth` window can be tested only at distance
  0; the per-effect transform record (F) is not compared.
- *Where.* This section; §10.1.
- *Proposed.* An optional `expect.display_history: [{id, text}]` for history messages at their distances; fix the
  transform record's shape (F) and compare it.
- *rp-core now.* Neither exists.

**G29 (repeated). Positions in cases.** Conformance should compare codes and the first position of a load error,
not every error a validator finds.

## F. A trace shape for Trace 0.3

What rp-core records today, under `extensions["rp-core"]` of the assembly result and in the commit stage of
`rp-core preset run --json`, proposed as the assembly and commit stages of Trace 0.3 (§15). Shown on Lantern.

**Assembly stage.**

```jsonc
{
  "options": { "pov": "third_past", "muses": ["cartographer", "cook"], "planning": true, … },   // effective values
  "seed": "42",
  "clock": { "instant": "2026-12-22T19:30:00Z", "zone": "Asia/Nicosia", "date": "2026-12-22", "time": "21:30",
             "weekday": "Tuesday" },
  "target": null,                                   // { id, index } of the message replaced or extended
  "snapshot": { "chat": { "visits": 2, … }, "picks": {} },        // what the assembly started from
  "blocks": [                                       // every block, in document order
    { "id": "setup", "ran": true, "phase": "early", "messages": [], "reason": "empty" },
    { "id": "main", "ran": true, "phase": "normal", "messages": [0], "placement": { "position": "sequence" } },
    { "id": "pov_second", "ran": false, "reason": "when_false", … },
    { "id": "style_end", "ran": true, "reason": "override_applied", "override": "applied", "messages": [20], … }
  ],
  "reads":  [{ "block": "pov_second", "unit": "when", "pos": { "line": 1, "col": 1, "offset": 0 },
               "path": "opt.pov", "value": "third_past" }, …],
  "writes": [{ "block": "setup", "pos": {…}, "target": "chat.visits", "value": 3, "staged": true }, …],
  "draws":  [{ "index": 0, "fn": "random", "block": "prefill", "pos": {…}, "u": 0.7415648787718233,
               "result": "Somewhere near the hearth," },
             { "index": 1, "fn": "pick", "block": "greeting_rule", "pos": {…}, "u": 0.1599103928769201,
               "result": "friend" }],
  "picks":  [{ "block": "greeting_rule", "pos": {…}, "key": "barkeep_name_for_user", "value": "friend", "drawn": true }],
  "origins": [{ "from": "block", "block": "main" },             // one per message
              { "from": "history", "index": 0, "block": "history", "message": "m0" },
              { "from": "lore", "index": 0, "entry": "fog" }, …],
  "staged": { "chat": { "visits": 3 }, "picks": { "barkeep_name_for_user": "friend" } },
  "removed": [{ "kind": "history", "index": 0, "message": "m0" }],   // budget removals, when any
  "tokens": 812                                     // when a budget is set
}
```

**Commit stage.**

```jsonc
{
  "status": "committed",                            // or a `discarded` reason (ST12)
  "raw": "…[RUMOUR: …]\n…\n[MOOD: uneasy]",        // R
  "captures": [{ "id": "mood", "ran": true, "matches": ["[MOOD: uneasy]"], "ranges": [[181, 195]],
                 "ops": [{ "op": "set", "var": "chat.mood", "value": "uneasy" }] }, …],
  "stripped": [[73, 124], [181, 195]],
  "commit": { "template": [{ "op": "set", "var": "chat.visits", "value": 3 }],
              "picks": { "barkeep_name_for_user": "friend" },
              "captures": [{ "op": "set", "var": "chat.mood", "value": "uneasy" }, …] },
  "state_after": { "chat": { "mood": "uneasy", "visits": 3, … }, "picks": { "barkeep_name_for_user": "friend" } },
  "stored": "…", "display": "…",                    // display is untrusted HTML (§11.4)
  "transforms": { "stored": [{ "id": "ellipsis", "messages": ["#0"], "replaced": 1 }],
                  "display": [{ "id": "sign_card", "messages": ["#0"], "replaced": 1 }] }
}
```

**AS20 (shape).** Blocks are listed in document order with `{id, ran, reason?, phase, placement?, messages,
override?}`; `override_applied` is a block reason (the golden keeps overrides in a side list); reads carry the
unit (`when` or `content`) and position; draws carry `u` and the result; every message has an origin. A read
value, or a turn write's value, larger than 1024 units (about one per character, list item or map member) is
recorded as a summary `{truncated: true, type, length, preview?}` (a string keeps its first 256 UTF-16 units):
a template that builds a long string step by step would otherwise keep every intermediate in the trace (1024
writes of a 512 KiB string took 582 MB). Chat writes keep their whole value, since they are the commit's
template ops. Proposed for Trace 0.3: "a trace MAY summarise values above a size it states".

**ST1. The commit's form.**
- *What.* §9.5 names the parts of a commit but gives no shape; the golden has only captures and `state_after`.
- *Where.* §9.5, §15.
- *Proposed.* `{template: Op[], picks: {key: value}, captures: Op[] | null, capture_error?: {capture, match?,
  op?, reason, message}}`, with ops stored *resolved*: the capture template expanded, `as` applied, merge and patch
  values parsed, `add` holding a number. Replay then never reads text again.
- *rp-core now.* That shape; the template part is one `set` per staged chat write, in evaluation order.

**ST13 and IN2. The capture trace and the unit of ranges.**
- *What.* The golden lists captures as `{capture, matches}`; nothing says in what unit "the match ranges" of §9.4
  step 4 are counted, which a trace and a case that compare ranges need.
- *Where.* §9.4, §15.
- *Proposed.* "Match positions and ranges are counted in UTF-16 code units of `R`, start inclusive, end exclusive.
  A trace records, per capture in document order: its id, whether it ran (and why not), the matched texts and ranges
  in text order, the resolved ops, and `no_match` when its pattern matched nothing."
- *rp-core now.* `captures: [{id, ran, reason?, matches, ranges, ops, no_match?, regex?}]`, then `stripped` (the
  merged ranges), `raw`, `commit`, `state_after`, `stored`, `display`, `replaces` (the message whose commit a
  `continue` replaces), `discarded`, and `transforms` per effect.

**W5. Per-block tokens.**
- *What.* §15 asks for each block's tokens. rp-core counts tokens only when a budget is set, and records the
  total.
- *Where.* §15.
- *Proposed.* Make per-block tokens optional, or say which counter (the host's or a fixed one) a trace uses; a
  trace compared for conformance cannot depend on the host's tokenizer.
- *rp-core now.* `tokens` for the whole list only.

**W6. The prompt effect's transform record.**
- *What.* §15 records "the transforms applied per effect" in the commit stage; prompt transforms run during
  assembly, on history and lore, and have no place.
- *Where.* §15.
- *Proposed.* An assembly-stage `transforms.prompt: [{id, messages, replaced, timed_out?}]`, with message refs as
  history ids and `lore:<id>` for lore entries.
- *rp-core now.* The transforms module produces these records; the assembly result does not carry them yet.

## G. The state level

**ST14. What rp-core can claim.**
- *What.* The library is **S2 by construction**: the snapshot is always replayed from the case's history in path
  order (declared defaults, then each message's commit — the active swipe's, for swipes — then its manual commits;
  one replacing commit after a `continue` or a reprocess). Swipes, regenerations, branches and `continue` are
  history-correct because nothing but the history is read. rp-core's chat sessions do not run MORS presets at all,
  so the product is **not integrated**: written naively into today's sessions it would be S0, and stored in the
  sessions' existing per-reply variable slot it would honestly be S1.
- *Where.* §9.6, §13.
- *Proposed.* An engine statement of the form "MORS Preset 0.1: Core, Logic, State (S2, library only),
  Transforms (portable)" should be allowed, or the spec should say that a level is claimed for a chat model, not
  for a function.
- *rp-core now.* As above.

**What S2 in rp-core's sessions needs.** rp-core's session is an append-only journal holding a message tree;
swipes are siblings, the state of a path is folded from per-reply variable diffs, regeneration folds at the
replaced reply's parent, and forks copy the path. That is most of S2. The gaps:
1. **A JSON-valued commit field.** Today's per-reply variable diff holds strings, numbers and `null` only, as one
   flat map. A MORS commit needs JSON values, the template and capture parts kept apart (reprocess replaces only the
   capture part, §9.7), the picks, and a capture error.
2. **Replay by path order.** The fold orders by journal sequence; a `continue` made on an earlier message after a
   rewind is newer than that message's children and would apply after them. The fold must go by path position,
   and per message: its commit, replaced by the latest `continue` or reprocess, then its manual commits.
3. **The `continue` baseline.** A continue folds at the continued message, so the snapshot includes that message's
   own commit and the continue's diff is added on top. MORS needs the snapshot at the parent and a commit that
   replaces the old one (ST8).
4. **No commit for stopped or interrupted replies.** Today a stopped reply keeps its streamed text and commits its
   variables; crash recovery commits the prepared variables. §9.3 discards them.
5. **Reprocess and manual entries** (§9.7): new edit reasons carrying the MORS commit, with before and after values
   for the trace.
6. **Keep the raw reply** while it can still be continued or reprocessed (ST8).
7. **Hidden messages.** rp-core never deletes; it hides. Whether a hidden message on the path keeps its commit is
   not said (§9.6 lists "deleting messages"). Proposed: "a message excluded from the prompt but still on the path
   keeps its commit; only messages off the path lose theirs".
8. Tests: swipe, rewind, fork, `continue`, rewind onto an assistant message then `continue`, hide.

Nothing in the journal format has to break: a new optional field and new edit reasons.

## H. Phases

Checked against the code on 23.12.2026 (`src/mors/preset/`, `test/mors-preset/`: 1185 tests in 17 files, all
passing).

| Phase (brief) | Status | What exists | What is missing |
|---|---|---|---|
| 1. Load and validate (§3, §4, §7.8, §14) | done | schema (own interpreter, cross-checked with `ajv`), every static check, template and regex load checks, `rp-core preset check` | `requires.profiles` is neither derived nor checked (W7); `requires.transforms` not checked (W9); forbidden connection fields (§12) not checked (W7) |
| 2. MORS Logic (§7) | done | scanner, parser, values, all functions, SplitMix64 (the brief's vectors), limits; a 547-row data table | `matches()` refuses patterns that need backtracking (W10) |
| 3. Assembly (§5, §6, §8) | done | options, three passes, layout, every source, depth, switches, overrides, generation types, budget, `rp-core preset run` | lore from a lore document (W11) |
| 4. State, captures, commits (§9) | done in the library | staged writes, picks, captures, commits, replay with swipes and manual commits, `continue`, reprocess and manual commits | not in rp-core's sessions (G); reprocess has no case-format or CLI entry |
| 5. Transforms (§10) | done | three effects, inputs, depth, `when`, tags in `find`/`replace`, `$` tokens, `trim`, the portable checker, the time budget in a child process, sanitised display in the CLI | the prompt effect's records are not in the result (W6); reasoning targets are never passed (TR9); `on_edit` is exposed but rp-core never edits (TR8) |
| 6. Cross-check | done | Lantern against the golden (AD1), six own presets and cases derived by hand, the sketch run on them (AD4), `rp-core preset test` | — |
| Feedback file | done | this file | — |

Out of scope, as planned: importers from other preset formats (so `import.connection_dropped` is never produced),
session integration (G), Trace 0.3 schema changes (F is a proposal), instruct and text completion, display
rendering, groups beyond the `group` and `gen` roots, re-export (so preserving unknown members and `extensions` is
untested).

**W7. Profiles and forbidden fields.**
- *What.* §13: "validators derive [`requires.profiles`] if absent", but no rule says which constructs imply which
  profile (is a `#set turn.x` Logic? is `pick` State?). §12 forbids connection data "anywhere in the file", but a
  validator cannot tell an API key from text.
- *Where.* §12, §13.
- *Proposed.* A table in §13 from constructs to profiles. For §12: reserve member names that importers must drop
  (`api_key`, `endpoint`, `proxy`, …) and let validators check those names only.
- *rp-core now.* Neither is checked.

## Where the first reading's lists went

The first reading of the draft (before any code) listed 66 ambiguities (B1–B66), 21 sketch bugs (section B) and,
on Lantern, 6 differences (D1–D6) and 10 open points (A1–A10). Every one was re-checked; where each went:

| First reading | Item |
|---|---|
| B1 | W1 |
| B2, B3, B5, B7 | AD4 b, L6, AD4 a, L8 |
| B4 | L5 |
| B6 | L9, I3 |
| B8 | W2 |
| B9 | AS3 |
| B10, B11, B12, B13 | AS5, AS4, AS4, AS6 |
| B14 | AS1, AS2 |
| B15, B16 | AS9 |
| B17, B18, B19 | AS10, AS8, AS7 |
| B20–B24 | G1–G5 |
| B25 | G7, I9 |
| B26–B41 | G8–G22 (B26 G8, B27 G9, B28 G10, B29 G11, B30 G12, B31–B32 G13, B33 G14, B34 G15, B35 G16, B36 G17, B37 G18, B38 G19, B39 G20, B40 G21, B41 G22) |
| B42, B43 | G28, G30 |
| B44, B45 | G23 |
| B46 | L7, I1 |
| B47, B48, B49 | AS11, ST8, ST3 |
| B50 | AS15, G25 |
| B51 | AS12 |
| B52, B53, B54, B55 | ST5, ST6, ST4, R16 |
| B56, B57, B58, B59 | G25, TR3, W3, TR8 |
| B60, B61, B62, B63 | R9, R2, R3 and R5, R7 and R8 |
| B64, B65, B66 | I6, L10, L1 |
| D1, D2, D3 | AS1, ST2, ST1 |
| D4, D5, D6 | AS20 |
| A1, A2, A3 | ST3, G1, AS4 (fixture lighthouse-layout-01) |
| A4 | G18 (`slice` clamps) |
| A5, A6 | W4 |
| A7, A8, A9, A10 | AS13, G28, AS9, IN1 |
