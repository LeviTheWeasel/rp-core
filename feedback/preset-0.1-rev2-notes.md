# MORS Preset 0.1, revision of 2026-12-23: notes from rp-core

rp-core, 23.12.2026. These notes answer the editors' brief for the revision of MORS Preset 0.1 published as
MORS-RP/mors `7d8c3aa` (spec `spec/preset/0.1/spec.md`, sha256 `aa00a8c6…`; schema
`schemas/preset/0.1/schema.json`, sha256 `bb2a0a13…`). rp-core vendors both, with the MORS conformance tests, in
`test/fixtures/mors/` (section F). The earlier report, `feedback/preset-v0-notes.md`, stays as it was written: it
describes rp-core before this revision.

The work was done in this order: the revised text was read against rp-core item by item (every item of the earlier
report, every hunk of the spec diff); rp-core was changed wherever its behaviour differed from the revised text; the
stale conformance expectations were derived again from the text by hand, twice and independently, without running
rp-core; the two derivations and rp-core were then compared and every difference was decided by the text. The rule
for rp-core was the same as before: **explicit text wins**, even where it looks like an oversight; where two
explicit sentences contradict each other, or the text is silent, rp-core keeps a labelled reading and the place is
listed in section A.

The module is `src/mors/preset/`; the CLI is `rp-core preset check | run | test` (`docs/USER-GUIDE.md`, "MORS
presets (draft standard)"). Every "rp-core now" below was checked against rp-core on 23.12.2026.

**How to read an item.** "§" points to the revised spec. Each item says *what* was met, *where*, the *proposed*
change or wording, and what *rp-core now* does. Ids are stable: an `N-…` id is the id the item had in rp-core's
reading of the revision (section and a running number); the earlier report's ids (L, G, R, I, AS, TR, ST, IN, FA,
FB, W) keep their meaning; items found while doing this revision and not in that reading are `W2-…`.

**Sections.** A. Problems in the revised text: wrong, contradictory or still silent. B. The brief's table, row by
row. C. Changes not in the table that rp-core made because the revised text says so. D. Readings rp-core keeps where
the text is silent or self-contradictory. E. The regenerated fixtures. F. Vendoring. G. Fixes after review.

**Counts.** A: 71 items (31 with `N-` ids, 40 new `W2-` items). B: 20 rows, all done. C: 16 items. D: 32
readings. E: 7 cases changed and 5 added; 12 Logic rows changed, 1 annotated and 42 added (537 → 579 rows). G (after
review): 2 cases added and 3 annotated, 4 Logic rows added and 4 annotated (579 → 583 rows), 3 rp-core fixes.

## A. Problems in the revised text

Ordered by spec section. Each item is still open in the text; where rp-core had to choose, its choice is in D as
well.

### A.1 Goals, options (§1, §4)

**W2-1. §1 points to the wrong section for groups.**
- *What.* §1 lists among the non-goals "Group chat beyond the basic variables in 7.4"; the group root is in §7.3.
- *Where.* §1.
- *Proposed.* "… beyond the basic `group` root in 7.3."
- *rp-core now.* Editorial; nothing depends on it.

**N-4-2. No reason name for a non-integer given to an `integer` option.**
- *What.* §4.2 names the reasons `count`, `duplicate`, `unknown`, `range` and `type`. A number like `2.5` stored for
  an `integer` option is none of these by the letter: it is in range and has the right JSON type.
- *Where.* §4.2.
- *Proposed.* "… out of range, not an integer where `integer` is set, or longer than `max_length` (`range`) …"
- *rp-core now.* `range` (reading). The other reasons use the §4.2 names (see C, N-4-2).

**W2-2. What an engine uses when an option's implicit default violates its declaration.**
- *What.* §4: an option whose implicit default would violate its own declaration "MUST declare" a default. A preset
  that does not (an `integer` number with `minimum: 0.5` and no default) is invalid, but an engine may still run an
  invalid preset (§7.8), and the text does not say which value it then uses. Valid values exist (1, 2, …) and no
  declared default was refused.
- *Where.* §4 "Implicit defaults", §7.8.
- *Proposed.* "… an engine that runs it anyway uses the implicit default as is" (or: "the smallest valid value").
- *rp-core now.* `preset.invalid` (`option_default`) at load; at run time the implicit default as is (0.5).

**W2-3. Option `when`: only computed members, or also a bare `opt`? (I3).**
- *What.* §4.3: "computed members (`opt[x]`) are a load error". The §7.8 roots table says `opt` "(as `opt.<id>`
  only)", which also excludes a bare `opt` (`len(opt)`, `'a' in opt`).
- *Where.* §4.3, §7.8 roots table.
- *Proposed.* Say which: "An option `when` reads other options only as `opt.<id>`; any other use of `opt` is a load
  error" (rp-core would follow), or keep §4.3 and write "(no computed members)" in the table.
- *rp-core now.* `opt[x]` is `logic.parse` at the `[` (`data.check: "computed_option_member"`); a bare `opt` stays
  legal (reading, §4.3 being the more specific sentence).

### A.2 Blocks and placement (§5)

**N-5.3-1. One reason per block needs a precedence.**
- *What.* §5.3 records `override_applied` or `override_blocked` "as the block's reason", and §15 keeps one reason
  per block. An override can apply while the result is empty (a whitespace-only card field, or `{{original}}` over
  empty output), and `override_blocked` can meet `source_empty`, `empty`, `trimmed` or `limit`.
- *Where.* §5.3, §5.2, §8.3, §15.
- *Proposed.* "When several reasons apply, the trace records the first of: `limit`, `trimmed`, `source_empty`,
  `empty`, `override_applied` / `override_blocked`." (rp-core's order), or let the trace carry a list.
- *rp-core now.* That order (reading); the block also keeps the side field `override` (`applied` / `blocked`).

**N-5.3-2. Does an override's `{{original}}` over examples include separators and name prefixes?**
- *What.* §5.3 says `{{original}}` "is the example messages' contents joined by `\n`" (and §6.1 says the same for a
  wrapper's `source`), but not whether the separator message and the `names` prefixes are part of "the example
  messages".
- *Where.* §5.3, §6.1, §6.2.
- *Proposed.* "… the contents of the messages the examples block would emit (separators and name prefixes
  included), joined by `\n`."
- *rp-core now.* Both included: `[***\nhi]` for a separator `***` and one example message `hi` (reading).

**N-5.3-3. `override` on the history block.**
- *What.* "The history block can't be overridden." The schema allows `override` on it, and the text does not say
  whether that is `preset.invalid`, a lint or silently ignored.
- *Where.* §5.3.
- *Proposed.* "`override` on the history block is ignored; validators SHOULD warn."
- *rp-core now.* Ignored, no diagnostic (reading).

**N-5.4-1. Does an invalid history block "exist"?**
- *What.* §5.4 puts depth insertions "where the history block stands (a history block that exists but does not
  run)". A history block with a load error (reason `invalid`) exists in the file but never runs; §6.3 says "valid
  block" explicitly where it means one, §5.4 does not.
- *Where.* §5.4.
- *Proposed.* Either "a valid history block that does not run" (then an invalid one counts as absent), or "a
  history block in the file, valid or not".
- *rp-core now.* An invalid history block counts as absent: insertions go after the last sequence message that is
  not a trailing assistant message, with `block.depth_without_history` (reading).

**W2-4. Depth order when there is no history to measure against.**
- *What.* With zero history messages (or no history block, AS5), every depth above 0 "exceeds the history", so
  "deepest first" puts a depth-3 block before a depth-0 block, and the order among insertions of different depths
  without a history block is not stated at all. The conformance case `toll-no-history-01` uses depth 0 only for
  this reason; `toll-depth-blocks-01` (added after review, G) places blocks at depths 3 and 0 and carries a reading
  for this order.
- *Where.* §5.4.
- *Proposed.* "Without a history block, or with an empty history, depth insertions are ordered deepest first, then
  by the order above, and inserted as one run."
- *rp-core now.* Deepest first, then the §5.4 order, as one run.

### A.3 Sources (§6)

**N-6.1-1. `keep_empty` over an empty source: is `content` evaluated? Which reason?**
- *What.* §6.1: a block with an empty source is skipped "unless `keep_empty` is true", and "When the source is
  empty, `content` is not evaluated" is now unconditional. Read together, a `keep_empty` wrapper over an empty source
  emits an empty message without evaluating its content (no draws, no `#set`, no picks). That is a reading of two
  sentences, and the trace reason of a block kept this way is not stated.
- *Where.* §6.1, §5.2, §15.
- *Proposed.* "… unless `keep_empty` is true; then it emits an empty message and its `content` is still not
  evaluated. Its trace reason is `null`."
- *rp-core now.* As proposed (reading): one empty message, content not evaluated, no draw taken (the next block
  takes draw 0), reason `null`. Pinned by `quay-empty-sources-01`.

**N-6.1-3. The history block and `source_empty`.**
- *What.* §6.1's rule ("A block whose source text is empty after trimming whitespace is skipped (trace
  `source_empty`)") has no exemption for `from: history`. Read literally, an empty or fully hidden history makes the
  history block `source_empty`, which collides with §5.4's "exists but does not run" and with §8.3's `trimmed`.
- *Where.* §6.1, §5.4, §8.3.
- *Proposed.* "… (the history block is exempt: it runs with no messages)."
- *rp-core now.* Exempt (reading): the history block runs, with no reason, when it has no messages.

### A.4 MORS Logic (§7)

**N-7.1-1. Which whitespace?**
- *What.* §7.1: "Whitespace means ECMAScript whitespace (U+00A0 included)". ECMAScript's WhiteSpace production does
  not contain U+2028/U+2029 (they are LineTerminators), while `String.prototype.trim` and `\s` do. The same word is
  used, without a reference, in §6.1 ("empty after trimming whitespace") and §5.2.
- *Where.* §7.1, §6.1, §5.2.
- *Proposed.* "Whitespace is what ECMAScript `String.prototype.trim` removes (WhiteSpace and LineTerminator, so
  U+00A0, U+2028 and U+3000 included); this holds everywhere the spec says whitespace."
- *rp-core now.* `trim` / `\s` everywhere (U+2028/U+2029 included). The fixture `quay-empty-sources-01` uses U+00A0
  and carries a reading for this.

**N-7.1-2. `#set` target keys: "the same grammar as capture `var` keys" is not quite true.**
- *What.* §7.1: "a key is `[A-Za-z0-9_]+`, the same grammar as capture `var` keys". The schema caps capture keys at
  64 characters; nothing caps template keys. Key segments into an undeclared turn variable are silent.
- *Where.* §7.1, §9.4, schema.
- *Proposed.* One form in both places: "a key is 1–64 characters of `[A-Za-z0-9_]`".
- *rp-core now.* `[A-Za-z0-9_]+` in templates, the schema's limit in captures.

**N-7.2-1. `\u{…}`: 1–6 digits in the prose, unbounded in the grammar.**
- *What.* The prose says "`\u{…}` takes 1–6 hex digits"; the grammar line `"u{" hex { hex } "}"` does not bound the
  count. ECMAScript allows any number of leading zeros (`\u{0000041}`), and the earlier report's G21 had no limit.
- *Where.* §7.2.
- *Proposed.* Make the grammar say it: `"u{" hex [hex [hex [hex [hex [hex]]]]] "}"`, or write "1 or more hex
  digits" in the prose if leading zeros are meant to be allowed.
- *rp-core now.* 1–6 digits as the prose says; `\u{0000041}` is `logic.parse` (rows `parse.escape_u_seven_digits`,
  `out.escape_u_max`).

**W2-5. Postfix on literals: the grammar is clear, the summaries are not.**
- *What.* The grammar (`postfix = ( name | call | list | "(" expr ")" ) { … } | literal`) and the prose ("Postfix
  applies to names, calls, lists and parenthesised expressions, not to literals") ban postfix on every literal —
  numbers, strings, `true`, `false`, `null` — and allow it on a list (`[1, 2][0]`), since `list` is its own
  production. The brief's row and the CHANGELOG name only `1.x`, and the MORS stale table listed one row, so a reader
  of the summaries would miss `'abc'[0]` and `null.x`, or might think a list literal is a literal.
- *Where.* §7.2; CHANGELOG.
- *Proposed.* Add the example to the prose: "`1.x`, `'abc'[0]` and `null.x` are parse errors; `[1, 2][0]` and
  `('abc')[0]` are not."
- *rp-core now.* As the grammar says. Rows `parse.member_on_number_literal`, `parse.index_on_string_literal`,
  `parse.member_on_null_literal`, `parse.member_on_true_literal` and five more expect `logic.parse`;
  `expr.index_on_list_literal` expects `"1|b|2"`.

**W2-6. Unary plus.**
- *What.* `'+1'` is now a numeric string (FB1), but the grammar has no unary `+`, so `{{ +1 }}` is a parse error
  while `{{ '+1' * 1 }}` is 1. Authors will try the first.
- *Where.* §7.2, §7.4.
- *Proposed.* One sentence in §7.2: "There is no unary `+`; `-` is the only prefix operator on numbers."
- *rp-core now.* `logic.parse` at the `+` (row `parse.unary_plus`).

**W2-7. Positions of load errors are not defined.**
- *What.* §14 defines the position format and one rule ("An error at the end of an expression points just after its
  last character"), but not which character an error inside an expression points at. The fixtures need one: the
  older row `parse.trailing_dot_number` (`{{ 1. }}`) reports just after the dot (the end-of-expression rule), the new
  postfix rows report at the `.` or `[` itself, and a disallowed literal `matches()` pattern (W2-11) reports at the
  pattern literal.
- *Where.* §14, §7.2, §7.8.
- *Proposed.* "A load error points at the first character of the token that cannot be accepted (the end-of-input
  rule above applies when there is none)."
- *rp-core now.* That rule. The rows that rest on it carry a `reading`.

**N-7.3-1. Indexing `null`.**
- *What.* "`.x` on `null` gives `null` silently. Indexing: … anything else `null` with `logic.type`." Indexing
  `null` (`global.missing[0]`) falls under "anything else" by the letter, which makes `x.y[0]` warn when `x.y` is
  absent although `x.y.z` does not.
- *Where.* §7.3.
- *Proposed.* "`.x` and `[i]` on `null` give `null` silently."
- *rp-core now.* Silent (reading; row `root.index_null`).

**W2-8. `.x` on a boolean; `time` without a clock.**
- *What.* §7.3 lists `.x` "on a string, number or list" (null + `logic.type`) and on `null` (silent), but not on a
  boolean reached through a name (`global.flag.x`). For `time`, "`null` without a clock" does not say whether the
  root or its members are null.
- *Where.* §7.3.
- *Proposed.* "`.x` on a string, number, boolean or list gives `null` with `logic.type`"; "without a clock, every
  member of `time` is `null`".
- *rp-core now.* A boolean warns like a number; without a clock the members are `null`.

**N-7.4-1. Numeric strings whose number is not finite.**
- *What.* Every string of the form `[+-]?[0-9]+(\.[0-9]+)?` is numeric, but one of about 310 digits or more is
  outside double range. Read as a number it is ±Infinity, so two different huge strings compare equal and
  `number(x)` would print `Infinity`, which §7.6 cannot express. §7.2 covers only a number *literal* that is too
  large (a load error).
- *Where.* §7.4, §7.6.
- *Proposed.* "A numeric string whose value is not a finite double is not numeric."
- *rp-core now.* As proposed (reading): such a string compares, orders and converts as text (`number(x)` is
  `null`). Rows `eq.numstr_non_finite`, `ord.numstr_non_finite`, `arith.numstr_non_finite`,
  `fn.number_non_finite`, each with a reading.

**N-7.4-3. An example uses syntax the grammar does not have.**
- *What.* §7.4's example `{"x": true} == {"x": 1}` is false is written with a map literal; §7.2 has no map
  literal.
- *Where.* §7.4.
- *Proposed.* "A map `{x: true}` and a map `{x: 1}` are not equal."
- *rp-core now.* Editorial.

**W2-9. Membership against a map, and of a boolean or list in a string.**
- *What.* §7.4 defines `x in list`, `key in map` and `substring in string`, but not a number on the left against a
  map (`1 in m`, while `m[1]` is a type error), nor a boolean or list against a string.
- *Where.* §7.4.
- *Proposed.* "`x in map` tests `x` as a key when it is a string, and is `false` with `logic.type` otherwise; `x in
  string` needs a string `x`, else `false` with `logic.type`."
- *rp-core now.* A number tests its output text as a key; a boolean or list against a string is `false` with
  `logic.type`.

**N-7.5-1b. `min` and `max`: no arguments, and one list.**
- *What.* "`min`/`max` of nothing: `null`" and "calls with the wrong number of arguments are load-time errors": is
  `min()` legal? The one-list form `min(list)` is not stated, and under the new wrong-type rule `min([4, 2])` would be
  `null` with `logic.type`.
- *Where.* §7.5.
- *Proposed.* "`min(a, b, …)` or `min(list)`; an empty list gives `null`; `min()` is a load error."
- *rp-core now.* `min()` is a load error; one list argument is spread; an empty list gives `null` (reading).

**N-7.5-2. `get` on a list.**
- *What.* The signature is `get(map, key, d?)` and "An argument of the wrong type gives `null` with `logic.type`",
  so a list is a wrong type. The old conformance row `fn.get_list` indexed a list. The text does not say whether the
  default `d` is used on a wrong type ("returns `d` only when the key is absent").
- *Where.* §7.5.
- *Proposed.* Either admit lists ("`get(list, i, d?)` indexes, `d` when out of range") or say "a non-map first
  argument gives `null` with `logic.type`; `d` is not used".
- *rp-core now.* A list is a wrong type: `null` + `logic.type`, the default is not used (reading). Rows
  `fn.get_list_wrong_type`, `fn.get_list_default_unused`, `fn.get_list_bad_index`.

**W2-10. `number(x)`: silent `null` or the wrong-type rule?**
- *What.* The table says `number(x)` gives a "number from a number or numeric string, else `null`"; the general rule
  gives `null` *with* `logic.type` for a wrong argument type. Does `number('x')` warn?
- *Where.* §7.5.
- *Proposed.* "… else `null` (no diagnostic: `number` is how a template tests a value)."
- *rp-core now.* Silent.

**W2-11. A literal `matches()` pattern that is not allowed: which code, where, and `data.reason`.**
- *What.* §7.5: a literal pattern "is checked at load" for portability and the absence of lookaround and
  backreferences, but no code is named. `logic.parse` (§7.8 load errors) and `preset.invalid` (§14 lists "patterns
  that don't compile") both fit, and no position is given. A computed pattern gives `false` + `logic.type`; the
  `data.reason` values a row may compare (`invalid`, as in `fn.matches_dynamic_invalid`) are not defined anywhere.
- *Where.* §7.5, §7.8, §14.
- *Proposed.* "A literal pattern that is invalid or not allowed is a `logic.parse` error at the pattern literal."
  For `data`, see N-7.8-3.
- *rp-core now.* `logic.parse` at the pattern literal (rows `parse.matches_literal_lookahead`,
  `_backreference`, `_lookbehind`, each with a reading); computed: `false` + `logic.type` with `data.reason`.

**N-7.5-4. `matches()` "runs in linear time", but counted repeats may reach 1,000,000.**
- *What.* §7.5 asks for patterns with no lookaround and no backreferences "so it runs in linear time"; §10.4 rule 4
  allows braced numbers up to 1,000,000. Linear-time engines refuse counted repeats far below that (around 1,000).
- *Where.* §7.5, §10.4.
- *Proposed.* "In `matches()`, every number in a braced quantifier is at most 1,000" (checked like the rest: literal
  at load, computed at run time), or "an engine may refuse larger counts with `false` + `logic.type`".
- *rp-core now.* `false` + `logic.type` for a computed `a{2000}`; a literal one passes load (rule 4) and returns
  `false` + `logic.type` at run time.

**N-7.7-1. Dice notation: `N` optional in a parenthesis, required in the regex.**
- *What.* "Dice notation is `^N d S ([+-] M)?$` … (`N` may be omitted for 1)": the regex in the same sentence
  shows `N` as required, the spaces read as literal, and M has no bound. The §7.5 `roll` entry still lists `NdS`,
  `NdS+M`, `NdS-M` only.
- *Where.* §7.7, §7.5.
- *Proposed.* "`^([0-9]+)?d([0-9]+)([+-][0-9]+)?$`, `1 ≤ N ≤ 100` (empty `N` is 1), `1 ≤ S ≤ 1000`, `0 ≤ M ≤
  1000`"; add `dS` to the §7.5 entry.
- *rp-core now.* `d6` = `1d6`, as the parenthesis says (rows `rand.roll_omitted_count`,
  `rand.roll_omitted_count_modifier`, both with a reading; `2d` and `d` stay bad notation).

**N-7.8-1. The 1 MiB limit names strings and lists, not maps, and gives no measure for a list.**
- *What.* "1 MiB … of output per block and for any string or list a template builds". A map built by repeated
  `#set` grows the same way (sharing makes it exponential), and "UTF-8 bytes" has no meaning for a list.
- *Where.* §7.8.
- *Proposed.* "… for any value a template builds, measured as the UTF-8 length of its output form (§7.6)."
- *rp-core now.* Strings, lists and maps a template builds are all limited (`data.limit: "size"`).

**N-7.8-2. Work bound units.**
- *What.* "every function call counts the size of its arguments (a string its length, …) and every `~` the length
  it builds": length in UTF-16 units or code points; do scalars, map keys and lazy `default()` arguments count?
  Results near the bound are engine-specific.
- *Where.* §7.8.
- *Proposed.* Define the units (UTF-16 code units, keys and values, every argument evaluated) or say that
  conformance never tests near the bound.
- *rp-core now.* String lengths in UTF-16 units (`logic.limit` with `limit: "work"`); conformance rows stay far
  from the bound.

**N-7.8-3. Limit names and `data` vocabularies are not listed.**
- *What.* "`logic.limit` is reported with the limit's name" without the names. The Logic rows compare
  `data.limit` (`loops`, `draws`, `depth`, `output`, `size`), `data.check` and `data.reason` values that no text
  defines.
- *Where.* §7.8, §14; tests/FORMAT.md.
- *Proposed.* List the names in §7.8 and say which `data` members are normative, or drop `data` from the rows'
  comparisons.
- *rp-core now.* The names above, `work` for the work bound.

**W2-12. A limit hit in a condition or a transform tag; one level of nesting.**
- *What.* §14 says of `logic.limit` "the block contributes nothing", but a `when` condition and the tags of a
  transform's `find` / `replace` can hit a §7.8 limit too: is the condition false, is the transform skipped, and is
  that `logic.limit` or the new `transform.error`? What one level of expression nesting is is not defined.
- *Where.* §7.8, §10.3, §14.
- *Proposed.* "A `when` that hits a limit is false; a transform whose tags hit one is skipped for that message
  (`logic.limit`)"; "each parenthesis, call, list or operator operand opens one level".
- *rp-core now.* A condition that hits a limit is false; a transform whose tag hits one is skipped for that
  message with `logic.limit`.

### A.5 Assembly (§8)

**W2-13. What `gen.type` and `on` see when nothing is excluded.**
- *What.* §8.2: for a regenerate, swipe or continue without a target, "otherwise nothing is excluded and the
  generation assembles like normal". Does `gen.type` (and `on`) then see `normal` or the requested type?
- *Where.* §8.2.
- *Proposed.* "… assembles like normal; `gen.type` keeps the requested type."
- *rp-core now.* The requested type.

**W2-14. Does a continue's partial text count toward the budget?**
- *What.* §8.2 appends the partial text "after layout and budget, never trimmed". Whether it counts toward the
  limit (so that history is trimmed further to make room) is not said.
- *Where.* §8.2, §8.3.
- *Proposed.* "… never trimmed; it counts toward the budget like a protected message."
- *rp-core now.* Counted, never trimmed.

**N-8.3-2. Can the history block be `trimmed`?**
- *What.* "A block that lost all its messages gets the trace reason `trimmed`." The history block can lose all its
  messages (`keep_min_messages: 0`); the sentence covers it by the letter, but N-6.1-3 exempts the history block
  from `source_empty`, so editors may want it exempt here too.
- *Where.* §8.3.
- *Proposed.* Confirm: "… the history block included, when it had messages and the budget removed all of them."
- *rp-core now.* `trimmed` in exactly that case (see C, N-8.3-2).

### A.6 State (§9)

**W2-15. A stopped reply: `continue`, display text, raw text.**
- *What.* §9.3: "a stopped reply that the host keeps is stored after `stored` transforms, with no captures and no
  commit". Not covered: a stopped `continue` (does it extend the target or replace it?), whether a kept stopped reply
  gets `display` text, and which raw text the host keeps.
- *Where.* §9.3, §9.4 Continue.
- *Proposed.* "A kept stopped `continue` stores only the continuation, appended to the target's stored text by the
  host; the target keeps its commit. A kept stopped reply gets display text like any stored message; its raw text
  is the returned text."
- *rp-core now.* As proposed (reading): the stored text of a stopped continue is the continuation alone; display
  text is made; raw is the reply text (`lock-stopped-01` pins the plain case).

**N-9.4-2. `as: bool` is truthiness.**
- *What.* "`bool` is the text's truthiness": it never fails, and `[FLAG: no]` or `[FLAG: false]` is `true` (any
  non-empty text is truthy). This is new (the earlier report never proposed it) and not in the brief's table; it is
  probably not what an author writing `as: "bool"` expects.
- *Where.* §9.4.
- *Proposed.* "`bool` accepts `true`, `false`, `1`, `0` (ASCII case-insensitive); other text fails the operation."
  If truthiness is meant, an example in the text would prevent surprise.
- *rp-core now.* Truthiness, as written (it used to accept only `true`/`false`/`1`/`0`).

**W2-16. `as: number` on non-numeric text is not in the list of failures.**
- *What.* "`number` must be a numeric string (7.4)", but the exhaustive list "An operation **fails** only when it
  is impossible: …" names `add` of non-numeric text and invalid JSON, not a failed `as: number`.
- *Where.* §9.4 Operations.
- *Proposed.* Add "an `as` conversion that fails" to the list.
- *rp-core now.* A failed `as: number` fails the operation (and so the capture set).

**N-9.4-3. `merge` with a list or scalar source.**
- *What.* "other lists, and top-level lists, are replaced" against "fails only when … `merge` into a non-map". For a
  list variable with a list source, one sentence says replace and the other fail; a top-level list source into a map,
  and any scalar source, are unclear.
- *Where.* §9.4.
- *Proposed.* "`merge` needs a map on both sides (`null` counting as `{}`); anything else fails. Inside the maps,
  lists that are not lists of maps are replaced."
- *rp-core now.* Every one of these fails.

**N-9.4-4. `as` on `append`.**
- *What.* "`as` is allowed on `set`, `push` and `remove`; `append` takes text." The `CaptureOp` type and schema 0.1
  still allow `as` on `append`, and no consequence is named.
- *Where.* §9.4, schema.
- *Proposed.* Drop `append` from the `as` branch of the type and the schema, or say "`as` on `append` is ignored".
- *rp-core now.* Accepted and applied, no diagnostic.

**N-9.4-1. `null` with `remove`, `pop`, `shift`, and `patch`.**
- *What.* "`null` counts as … `[]` for list operations" and "`pop` and `shift` on an empty list do nothing": does
  `remove` / `pop` / `shift` on `null` leave `null` or store `[]`? `patch` on `null` is not mentioned.
- *Where.* §9.4.
- *Proposed.* "A list operation on `null` stores the resulting list (`[]` for `remove`, `pop`, `shift`). `patch`
  applies to `null` as a JSON document."
- *rp-core now.* `[]` is stored (reading; `kettle-null-ops-01` pins it with a reading); `patch` applies to the value
  as it is, `null` included.

**N-9.4-5. With the prefill shown, what is stored?**
- *What.* "`R` is the text the model returned, without the prefill (a host that shows the prefill as part of the
  message still runs captures on the returned text only)." For such a host, whether the stored message includes the
  prefill, and where strip ranges sit relative to it, is not said.
- *Where.* §9.4.
- *Proposed.* "The stored message is made from `R`; a host that shows the prefill prepends it for display only."
- *rp-core now.* Stored from `R` (reading); a case with `includes_prefill: true` has the prefill removed from the
  reply's start before captures.

**W2-17. `capture_error`: reason vocabulary and the base of `match` and `op`.**
- *What.* §9.4 step 3 asks `capture.error` to name "the capture, the match, the operation and the reason", and §9.5
  stores `capture_error`. No reason vocabulary is defined, and whether `match` and `op` count from 0 or 1 is not
  stated.
- *Where.* §9.4 step 3, §9.5.
- *Proposed.* "`match` and `op` are 0-based indexes; `reason` is one of …" with a short list, for example rp-core's.
- *rp-core now.* 0-based; reasons `not_a_list`, `not_numeric`, `not_a_map`, `not_an_object`, `not_text`, `json`,
  `patch`, `var`, `op`, and `timeout` or `regex_error` for the matching step. The fixtures read 0-based and do not
  compare the reason.

**W2-18. A capture timeout, and a capture runner that fails.**
- *What.* A capture step that exceeds the budget is `capture.error` (§9.4 step 3) and also `transform.timeout`
  (§10.4)? "for each capture step of a reply" leaves the budget unit unclear (all captures, or each?). A capture whose
  runner fails for another reason (the new `transform.error` case for transforms) is not covered.
- *Where.* §9.4 step 3, §10.4, §14.
- *Proposed.* "The captures of a reply share one budget. A timeout or runner failure is `capture.error` only."
- *rp-core now.* One budget per capture's match step; a timeout reports both codes; a runner failure is
  `capture.error` with `data.reason: "regex_error"`.

**W2-19. Picks staged by a `continue` itself.**
- *What.* §9.4 Continue keeps the target's picks; a pick key the target never drew but the continue assembly draws
  (a block that runs only on `continue`) is not covered: does it join the kept picks or is it dropped?
- *Where.* §8.2, §9.4 Continue, §7.7.
- *Proposed.* "Picks the continue stages itself are added to the target's picks."
- *rp-core now.* Added (reading).

**W2-20. `continue`: the target's manual commits, the stored text, the partial text.**
- *What.* (a) The continue snapshot is "the target's baseline plus that template part" and picks: the target's
  manual commits (§9.7), which replay after its commit, are left out. (b) The stored message after a continue is
  not described: rebuilding it from the raw texts drops a user's edits to the target's stored text. (c) Which text
  is "the target's partial text" in the prompt (stored? after prompt transforms? with a name prefix?) is open.
- *Where.* §8.2, §9.4 Continue, §9.7.
- *Proposed.* "(a) The snapshot also replays the target's manual commits. (b) The stored message is steps 4–5 run
  on the raw original followed by the raw continuation. (c) The partial text is the target's stored text, as the
  history would render it."
- *rp-core now.* (a) left out of the snapshot, as written; since the review (G), `state_after` replays them after
  the new commit, as §9.6 does for the history, and the stored and display transforms read the state after the new
  commit, before them (reading); (b) steps 4–5 over raw original + raw continuation; (c) the stored text.
  `ledger-continue-01` carries readings for (b) and (c).

**W2-21. `state.replay`: which id and path.**
- *What.* §14 says diagnostics "carry the id of the block, option, capture or transform". A `state.replay` comes
  from a history message's commit, which is none of these.
- *Where.* §9.6, §14.
- *Proposed.* "`state.replay` carries the history message's id and a path to the operation in the host's record."
- *rp-core now.* The message id, a JSON pointer into the case's history, and `data: {part, op, reason}`
  (reading).

**W2-22. S0 "once per block that tried" and captures.**
- *What.* §9.6 at S0: writes, picks and captures are ignored with `state.unsupported` "once per block that tried".
  Captures are not blocks.
- *Where.* §9.6.
- *Proposed.* "… once per block or capture that tried."
- *rp-core now.* Once per capture that matched and has operations.

**W2-23. Reprocess reads the stored text; §9.4 keeps the raw text for reprocessing.**
- *What.* §9.7: reprocess runs "over the message's current stored text, as edited"; §9.4: "Hosts keep the raw text
  of a reply as long as it can be continued or reprocessed". One of them needs to change.
- *Where.* §9.7, §9.4.
- *Proposed.* §9.4: "… as long as it can be continued."
- *rp-core now.* Reprocess reads the current text, as §9.7 says.

**W2-24. Manual commits on a user message or an empty history.**
- *What.* §9.7: a manual commit is "attached to the reply (the swipe) that was last when it was made". Not covered:
  a last message that is a user message, or an empty history.
- *Where.* §9.7.
- *Proposed.* "… to the last message (or the active swipe), whatever its role; with an empty history, to the chat's
  start state."
- *rp-core now.* Any message, whatever its role, accepts manual commits.

**W2-40. A `continue` carries the target's template part, ops that no longer apply included.**
- *What.* §9.4 Continue: the commit keeps the target's template part. When an op of that part no longer applies
  (§9.6: a variable the preset no longer declares, or a failing op), the snapshot skips it with `state.replay`, but
  the text does not say whether the new commit carries it again (to be skipped at every later replay) or drops it.
- *Where.* §9.4 Continue, §9.6.
- *Proposed.* "A continue's commit carries the target's template part as it is; an op that does not apply is
  skipped whenever the commit is applied, as on replay."
- *rp-core now.* As proposed (reading): the op is carried, and skipped in the snapshot and in `state_after` alike.
  Before the review fix (G) it was skipped in the snapshot but applied in `state_after`.

### A.7 Transforms and regex (§10)

**W2-25. `when` is evaluated even for a transform whose `when` is false?**
- *What.* §10.2: the engine evaluates `when`, then the `find` tags, then the `replace` tags of every transform that
  applies; "A transform filtered out by input, effect, depth or `enabled` evaluates nothing". `when` is not in that
  list (nor `on_edit` on an edit), so a literal reading evaluates the tags of a transform whose `when` is false.
- *Where.* §10.2.
- *Proposed.* "… filtered out by input, effect, depth, `enabled`, `on_edit` or a false `when` evaluates nothing
  further."
- *rp-core now.* Skips the tags; also skips `replace` tags after a `find` tag that hit a limit or a `find` that
  does not compile.

**W2-26. "A value is therefore always one literal atom" is false outside atom position.**
- *What.* §10.3 escapes tag values in `find` so that "A value is therefore always one literal atom". That holds
  where an atom may stand; a tag in a group name (`(?<{{ x }}>a)`), in `\k<…>`, after `\c` / `\x` / `\u` / `\p`, or
  inside quantifier braces is not an atom. Only the character-class case is ruled on (a load error).
- *Where.* §10.3.
- *Proposed.* "A tag may stand only where an atom may; elsewhere (inside a character class, a group name, an
  escape or quantifier braces) it is a load error."
- *rp-core now.* Such a `find` passes load (the tag is checked as one literal character) and is skipped with
  `transform.error` at every message where it does not compile with the value in.

**W2-27. `find` tags that are control tags, empty or unterminated; the code for a tag in a class.**
- *What.* §10.3 allows output and comment tags in `find`, but does not say what a control tag (`{{#if}}`), an empty
  tag or an unterminated `{{` is, and "a tag inside a character class is a load error" names no code.
- *Where.* §10.3, §14.
- *Proposed.* "In `find` and `replace`, only output and comment tags are allowed; any other tag, an empty tag and an
  unterminated `{{` are `logic.parse` errors, as is a tag inside a character class."
- *rp-core now.* `logic.parse` for all of these.

**W2-28. An empty tag value in `find` (TR5).**
- *What.* The earlier report's TR5 proposed two halves: a single-tag `find` whose value is empty does nothing, and a
  short value next to a quantifier is wrapped. Only the wrapping went in; a `find` that is one tag with an empty
  value is `(?:)`, which matches at every position.
- *Where.* §10.3.
- *Proposed.* "A `find` that is empty after interpolation does nothing."
- *rp-core now.* Runs as written (`(?:)` matches everywhere).

**N-10.4-1. `transform.not_portable` at three levels, one level in §14.**
- *What.* §10.4 gives `profile: "native"` on a passing transform level info, a non-portable transform that runs a
  warning and a refused one an error; §14 lists `transform.not_portable` with the single level warning, and the info
  case names no code.
- *Where.* §10.4, §14.
- *Proposed.* §14: "`transform.not_portable` | info, warning or error | 10.4 (declared native but portable: info;
  run anyway: warning; refused: error)."
- *rp-core now.* Info for declared native but passing, warning otherwise (rp-core runs non-portable transforms).

**W2-29. "Valid under the syntax rules of the `u` flag" does not rule out a different meaning without `u` (R15).**
- *What.* `\p{L}` is valid under `u`, but a transform whose flags lack `u` reads it as the literal text `p{L}`; the
  same goes for `\u{3}`. The check as written lets through a pattern that means something else when it runs.
- *Where.* §10.4.
- *Proposed.* "… valid under the syntax rules of the `u` flag and, when the pattern's own flags lack `u`, using no
  escape whose meaning depends on `u` (`\p`, `\P`, `\u{…}`)."
- *rp-core now.* Portable, as written (`\p{L}+` with flags `g` passes).

**W2-30. The sentence order puts `u`-validity before the tag replacement (R2).**
- *What.* "A pattern is portable when it is valid under the syntax rules of the `u` flag …, uses no syntax newer
  than ES2018, and, after replacing each `{{ … }}` tag by a single literal character: 1. … 4." Read literally, a
  `find` with a tag is checked for `u`-validity with `{{` still in it, which is never valid. §14's "patterns that
  don't compile" has the same problem.
- *Where.* §10.4, §14.
- *Proposed.* "After replacing each `{{ … }}` tag by a single literal character (a comment tag by nothing), a
  pattern is portable when it is valid under …, uses …, and: 1. … 4."
- *rp-core now.* Replaces the tags first, then checks everything.

**W2-31. Rule 2's parenthesis reuses `n` (R1).**
- *What.* "(`*`, `+`, `{n}`, `{n,}`, `{m,n}` with `n > 1`)" can be read as applying `n > 1` to `{n,}` too, which
  would let `{0,}` and `{1,}` through.
- *Where.* §10.4 rule 2.
- *Proposed.* "(`*`, `+`, `{n,}`, and `{n}` or `{m,n}` with `n > 1`)".
- *rp-core now.* Fails every `{n,}`, `{n}` with n ≥ 2 and `{m,n}` with n ≥ 2.

**W2-32. Rule 3: a wildcard inside a group is not "broad" by the letter.**
- *What.* A broad wildcard is "an unbounded quantifier on" one of the listed atoms; `(.)*` and `(?:[\s\S])+` put the
  quantifier on a group, so `(.)*(.)*(.)*` passes rule 3.
- *Where.* §10.4 rule 3.
- *Proposed.* "… on one of these atoms, or on a group whose only content is one of them."
- *rp-core now.* Passes, as written.

**W2-33. Rule 3 adjacency: adopted wording differs from what was proposed (R3).**
- *What.* The adopted definition ("Two broad wildcards are adjacent when only group delimiters and quantifiers stand
  between them; `|` and zero-width assertions separate them") is the opposite of the earlier report's proposed R3
  wording, though it matches what rp-core implemented. The brief says everything outside the table went in as
  proposed; this one did not, and rp-core prefers the adopted text.
- *Where.* §10.4 rule 3.
- *Proposed.* No change; recorded so the editors know the text is theirs, not the proposal.
- *rp-core now.* As the adopted text.

**W2-34. Does an invalid transform count for `requires.transforms: "portable"`?**
- *What.* Validators report `transform.not_portable` "when `requires.transforms` says `portable` while a transform
  isn't". A transform that is invalid (it will never run) is not addressed.
- *Where.* §10.4.
- *Proposed.* "… while a valid transform isn't."
- *rp-core now.* Every transform in the document counts, invalid ones too (reading).

**N-ed-1. Two type comments.**
- *What.* The §10 Transform `flags` comment ends with a stray quote (`replaces the default "g" entirely"`); the §9.4
  capture `flags` comment lacks "each at most once", which the schema's description cites §9.4 for.
- *Where.* §9.4, §10.
- *Proposed.* Fix both comments.
- *rp-core now.* Refuses repeated flags in both.

### A.8 Forbidden fields, profiles, diagnostics (§12, §13, §14)

**W2-35. Reserved member names: no code, no level (W7).**
- *What.* §12: "Validators check the reserved member names, at any depth", with no diagnostic code or level;
  `import.connection_dropped` is for importers, and §14 has no row for validators.
- *Where.* §12, §14.
- *Proposed.* §14: "`preset.invalid` | error | … ; a reserved member name (12)" — or a new warning code if a
  validator should not reject the file.
- *rp-core now.* `preset.invalid`, `data.check: "reserved_name"`, level error, at the member's pointer (reading);
  nothing is disabled at run time.

**W2-36. Reserved names collide with author data.**
- *What.* Choice values are ids, so `password`, `proxy` and `endpoint` are valid values, and a placement switch's
  `cases` keyed by them then holds reserved member names. The same goes for map variable defaults, capture value maps
  and other vendors' `extensions`. "At any depth" makes all of these invalid.
- *Where.* §12, §4, §5.4, §9.2.
- *Proposed.* "… at any depth, except keys that are author data: `cases` of a placement switch, `default` of a map
  variable" — or forbid these names as choice values.
- *rp-core now.* Every member name at any depth, author data included; values are never checked.

**W2-37. Profile derivation: what counts, and the State row.**
- *What.* (a) The table does not say whether presence or a non-default value counts (`evaluate: "normal"`,
  `requires.state: "S0"`). (b) Reads of `global.*`, read-only `turn` / `global` declarations and transform `when` /
  tags that read `chat` are unassigned. (c) The first table defines "State = Logic + …", but the derivation table
  gives a preset that uses `#set chat.*` and no Logic feature State without Logic (the new fixture `kettle` derives
  Core, State, Transforms; the earlier fixture `signpost` does too). (d) No code says what happens when a declared
  `requires.profiles` omits a derived profile.
- *Where.* §13.
- *Proposed.* "(a) A member counts when present with a value other than its default. (b) Reading `chat` counts as
  State. (c) Derived profiles include the profiles they build on (State implies Logic). (d) Validators SHOULD warn
  (`preset.profiles`, new) when a declared list omits a derived profile."
- *rp-core now.* (a) `evaluate` counts when present (even `"normal"`), `requires.state` when above S0; (b) reading
  `chat` anywhere (transforms included) is State; (c) the literal set, not cumulative (`signpost`: Core, State,
  Transforms); (d) no diagnostic.

**W2-38. One condition found at load and again at run: one diagnostic or two?**
- *What.* §14 lets `block.depth_without_history` (§5.4) and `transform.not_portable` (§10.4) be reported at load
  and at run time; `foreign_template` probably too. The text does not say whether a validator-and-engine reports
  that once or twice, nor which `id` the run-time report carries. The case `toll-no-history-01` avoids a depth
  block in the preset for this reason; `toll-depth-blocks-01` (added after review, G) has two and pins rp-core's
  count with a `readings` entry, as `toll-no-history-01` now does for its single run-time report.
- *Where.* §14, §5.4, §10.4, §11.
- *Proposed.* "A condition found at load is not reported again when the same run meets it."
- *rp-core now.* `transform.not_portable` once (load); `block.depth_without_history` twice when the preset itself
  has a depth block (once at load, once at run, from the block that inserts); once when only the card or lore
  inserts at depth.

**W2-39. No diagnostic member for a reason.**
- *What.* §4.2 asks `option.invalid_selection` to carry a reason and §9.4 step 3 asks `capture.error` to name one;
  §14 lists the diagnostic members (code, level, message, id, path, pos) and none carries a reason.
- *Where.* §14, §4.2, §9.4.
- *Proposed.* "Diagnostics may carry `data`, an object; `data.reason` holds the reason §4.2 and §9.4 name."
- *rp-core now.* `data.reason`. The ferry-options fixture lists the six §4.2 reasons in its description only.

### A.9 Annex and the test formats

**N-AnnexB. Annex B describes rp-core's splitter wrongly.**
- *What.* Annex B (informative) copies the earlier report's AS9 description, which misdescribed rp-core's splitter:
  it splits speaker lines before the first `<START>` too, needs `Name:` with a colon, matches `<user>:`
  case-insensitively and drops empty messages. Annex B also does not say what a dialogue starting with a non-speaker
  line is.
- *Where.* Annex B; §6.2.
- *Proposed.* Write the procedure as the editors intend it; rp-core will follow it (§6.2 takes pre-split examples, so
  this is informative only). The correction belongs to the earlier report.
- *rp-core now.* Unchanged splitter (a non-speaker line with no current message becomes a system message).

**N-FORMAT-1. tests/FORMAT.md does not describe what the Logic table uses.**
- *What.* Not listed: the row annotations `note` and `reading` (never compared) and the row field `check`; input
  keys `draws_before`, `loops_before`, `choices`, `chatTypes`, `turnTypes`; the `$range` / `$repeat` input
  expanders (used before this revision); how diagnostics are compared; which `data` members are compared (see
  N-7.8-3).
- *Where.* tests/FORMAT.md.
- *Proposed.* Add them to the Logic table section.
- *rp-core now.* Implements all of them in its runner; the new rows use `reading`.

**N-FORMAT-2. tests/FORMAT.md and non-committed replies, partial state, history commits.**
- *What.* Not defined: `reply.status: "stopped"` (used by `lock-stopped-01`); how "no commit" is expected (the cases
  write `expect.commit: null`, which follows only by stretching the rule for `null` inside an expected item); what
  `commit`, `state_after`, `captures` and `stored` mean for stopped or failed replies; whether a partial
  `state.chat` is completed from the declared defaults (IN1); malformed versus non-applying history commits (ST10);
  the draw field is `fn` in the cases and "function" in the trace text; readings keys are JSON pointers from the case
  root (`/expect/…`).
- *Where.* tests/FORMAT.md.
- *Proposed.* One paragraph each.
- *rp-core now.* `commit: null` is no commit; a stopped reply has `stored` and `display` and no captures; a partial
  `state.chat` is completed from the defaults (reading); an op that no longer applies is `state.replay`, a malformed
  commit is a case error.

## B. The brief's table

Every row is done. "Files" are under `src/mors/preset/` unless they say otherwise; tests are in `test/mors-preset/`.

| Item | Done | How (files; the behaviour now) |
|---|---|---|
| AS1 | done | `assemble.ts`: every block with a source works out its source text first; empty after trim with `keep_empty` off is `source_empty` for plain, wrapper, examples, lore and channel blocks, and the override still applies with an empty `{{original}}` (§5.3). An examples block's source text is its joined example messages. The history block is exempt (N-6.1-3). |
| AS2 | done | Same check, `src.trim() === ''` (ECMAScript trim, so U+00A0 and U+3000 count). `lighthouse-layout-01` lost its `Memory: [   ]` message; `quay-empty-sources-01` pins NBSP-only sources. |
| G1 | done | `logic/scan.ts`: block `{{#set x}}` and `{{/set}}` are standalone; `#raw` tags still make a line non-standalone. Rows `ws.block_set_standalone*`. |
| FB1 | done | `logic/values.ts`: numeric strings are `^[+-]?[0-9]+(\.[0-9]+)?$` for every caller (equality, ordering, arithmetic, `number()`, indexing, `randint`/`round`/`abs`/`min`/`max`, capture `as: number` and `add`). A string of that form whose number is not finite is not numeric (N-7.4-1). |
| ST5 | done | `state.ts`: `null` is 0 for `add`, `{}` for `merge`, `[]` for the list operations (stored as `[]`, N-9.4-1) and `""` for `append`. `kettle-null-ops-01`. |
| ST4 b | done | `state.ts`: a failed or timed-out capture set strips nothing and skips the tidy; stored = the `stored` transforms over raw `R`. `ledger-state-01`, `lock-capture-fail-01`. |
| ST8 | done | `state.ts` (`continueSnapshot`), `case.ts`: a continue's snapshot is the target's baseline plus its template part and picks; its own writes are appended to the template part; captures re-run over raw original + raw continuation from that baseline and replace the capture part. Picks the continue stages itself join the kept ones (W2-19). `ledger-continue-01`. |
| G17 | done | `logic/functions.ts`, `logic/eval.ts`: `keys()` and `#each` over a map use the default UTF-16 sort, like map output (`keysByUtf16`). Rows `fn.keys_utf16_order*`, `each.map_values_utf16_order`. |
| G27 | done | `logic/parse.ts`: `.` or `[` right after a literal (number, string, `true`, `false`, `null`) is `logic.parse` at that token (position: W2-7); `(1).x`, `('abc')[0]` and `[1, 2][0]` keep postfix. |
| I3 | done | `logic/index.ts`, `check.ts`: in an option `when`, a computed `opt` member is `logic.parse` at the `[` with `data.check: "computed_option_member"`, which makes the option invalid (so inactive); a bare `opt` stays legal (W2-3). |
| AS5 | done | `assemble.ts`, `load.ts`: without a (valid) history block, depth insertions go before the trailing run of assistant messages, so a prefill stays last; `block.depth_without_history` at load and at run (W2-38). `toll-no-history-01`. |
| 9.3 / ST12 | done | `state.ts`: a stopped reply that the host keeps gets `raw`, `stored` (the `stored` transforms on the reply text, nothing stripped) and `display`; `commit: null`, state unchanged, no captures. `preset run` prints `commit: discarded (stopped)`. `lock-stopped-01`. |
| R1 | done | `regex/portable.ts`: rule 2 fails any outer quantifier whose maximum is over 1 (`{n}` n ≥ 2, `{n,}`, `{m,n}` n ≥ 2, `*`, `+`); `?`, `{1}`, `{0,1}` pass. The `{n}` hole is gone. It reaches captures (`capture_not_portable`) and literal `matches()` patterns. |
| R2 | done | `regex/portable.ts`: rules 1–4 run on the pattern with every output tag replaced by one literal character and every comment tag by nothing, with an origin map so offsets point into the written `find`. |
| R6 | done | `regex/portable.ts`: rule 4 checks every number of `{n}`, `{n,}` and `{m,n}` against 1,000,000. |
| R15 | done | `regex/portable.ts`: a portable pattern must also compile with `u` added and use no syntax newer than ES2018 (modifier groups, duplicate group names); a failure is reason `syntax` (`data.rules` may hold `"syntax"`); the pattern stays valid and runs with its own flags. A capture that fails it is `preset.invalid` (`capture_not_portable`). |
| I5 / W9 | done | `check.ts`: `requires.transforms: "portable"` with any non-portable transform adds `transform.not_portable` at `/requires/transforms`, `data: {requires, transforms: [ids]}`; every transform counts (W2-34). |
| TR6 | done | `diagnostics.ts`, `transforms.ts`, `regex/runner.ts`, `regex/child.ts`: new code `transform.error` (warning). Runner statuses are `ok`, `timed_out`, `too_large`, `error` (failure `compile`, `exception`, `exited`, `unavailable`); the output cap stays `transform.timeout` (§10.4); a `find` that does not compile with tag values in is `transform.error` with `data.check: "find_pattern"`, skipped for that message. Captures stay on `capture.error`. |
| ST10 | done | `state.ts`, `case.ts`, `diagnostics.ts`: new code `state.replay` (warning) for a commit operation that no longer applies, an op on a variable the preset no longer declares included; a template op is skipped alone, a capture part or manual commit whole; `data: {part, op, reason}` (W2-21). Only a malformed commit stays a case error. |
| W7 | done | `load.ts`: (§12) every object member name equal to a reserved name, at any depth, `native` and `extensions` included, is `preset.invalid` with `data.check: "reserved_name"` (W2-35, W2-36); values are never checked. (§13) `LoadedPreset.profiles` is derived by the table, in the order Core, Logic, State, Transforms (W2-37); `rp-core preset check` prints it at the end of the stderr summary (`…; profiles Core, Logic, State, Transforms` for Lantern) and `--json` is unchanged. |

## C. Changes not in the table, made because the revised text says so

The brief: "If a sentence now says something different from what you implemented and it is not in this table, that
is a mistake in the spec: report it." Each item below is a place where the revised text says something different
from what rp-core did before, rp-core now does what the text says, and the change is not in the table. **Please
confirm that each sentence says what you meant.** Items the text says but rp-core thinks are probably not meant
(`as: bool` truthiness, `N` omitted in dice, `\u{…}` with at most 6 digits, `get` on a list) are in A with their
proposals, and rp-core follows them too.

**N-4-1. A choice's `max` defaults to `max(1, min)`.** *Confirm.*
- *Text.* §4: "max?: number; // most selections, default max(1, min)".
- *Before.* `min` above 1 with no `max` was a `choice_range` error (the earlier report's L4 offered this default as
  its first alternative).
- *Now.* `options.ts` `choiceBounds`: `max` is `max(1, min)`, so a choice with `min: 2` and no `max` is a valid
  multi-select whose value is a list; a placement switch over it is then invalid (N-7.8-5).

**N-4-2. Invalid-selection reasons use the §4.2 names.** *Confirm.*
- *Text.* §4.2: `count`, `duplicate`, `unknown`, `range`, `type`.
- *Before.* `unknown_value`, `max_length`, `integer` (the earlier report's L8 quoted rp-core's names wrongly).
- *Now.* The §4.2 names in `data.reason`; text over `max_length` is `range`; a non-integer for an `integer` option is
  `range` (reading, A N-4-2).

**N-5.3-1. `override_blocked` is the block's reason.** *Confirm.*
- *Text.* §5.3: "The trace records `override_applied` or `override_blocked` as the block's reason"; §15 lists it.
- *Before.* A side field `override` only.
- *Now.* `assemble.ts`: reason `override_blocked` when overrides are off and the card field is non-empty, with the
  precedence of A N-5.3-1; the side field stays.

**N-6.3-1. "Placed" counts only valid blocks.** *Confirm.*
- *Text.* §6.3: "An anchor counts as **placed** when a valid block names it"; the lint uses the same code.
- *Before.* The `no_character_anchor` lint counted invalid lore blocks too.
- *Now.* `load.ts`: the lint runs after the hooks and counts valid lore blocks only.

**N-7.5-1. A literal `matches()` pattern with lookaround or a backreference is a load error.** *Confirm.*
- *Text.* §7.5: "`pattern` must be portable (§10.4) and use no lookaround and no backreferences … A literal pattern
  is checked at load; a computed one at run time".
- *Before.* `false` + `logic.type` at run time for both (the earlier report proposed this in G20 and W10).
- *Now.* `logic/index.ts`: `logic.parse` at the pattern literal (code and position: W2-11). R1, R6 and R15 reach
  `matches()` through the same check.

**N-7.8-5. A placement switch whose `by` is not a single choice uses its `default`.** *Confirm.*
- *Text.* §7.8: "A placement switch whose `by` is not a single choice uses its `default`, else `sequence`."
- *Before.* Such a switch still applied a matching case (a text option whose value matched a key).
- *Now.* `load.ts` lists it in `loaded.invalid.switches`; `assemble.ts` never reads its `cases`.

**N-9.4-1. `null` is `[]` for `remove`, `pop` and `shift`.** *Confirm (A N-9.4-1).*
- *Text.* §9.4: "`null` counts as … `[]` for list operations".
- *Before.* `remove` / `pop` / `shift` on `null` left `null` (only `push` treated it as a list).
- *Now.* `state.ts`: the variable becomes `[]`.

**N-9.4-5. `R` is without the prefill.** *Confirm (A N-9.4-5).*
- *Text.* §9.4: "`R` is the text the model returned, without the prefill".
- *Before.* `reply.includes_prefill` was validated and never used.
- *Now.* `case.ts`: with `includes_prefill: true`, the assembled prefill is removed from the reply's start before
  captures; a reply that does not start with it is a case error.

**N-8.3-2. The history block can be `trimmed`.** *Confirm (A N-8.3-2).*
- *Text.* §8.3: "A block that lost all its messages gets the trace reason `trimmed`".
- *Before.* The history block was exempt.
- *Now.* `assemble.ts`, `budget.ts`: `trimmed` when it had history messages and the budget removed every one.

**N-15-2. Prompt-effect transform records in the result.** *Confirm.*
- *Text.* §15: the assembly stage records "the prompt-effect transform records (history ids, `lore:<id>` for lore
  entries)".
- *Before.* Not recorded.
- *Now.* `transforms.ts` (`onRecords`), `case.ts`: `extensions["rp-core"].transforms.prompt`, one record per
  transform `{id, messages, replaced, timed_out?, failed?}`.

**IN1. A case's `state` is the state before the first history message.** *Confirm.*
- *Text.* tests/FORMAT.md: "`state` is the state before the first history message; the runner replays the history's
  commits on top of it."
- *Before.* `state` replaced the replayed state.
- *Now.* `case.ts`, `state.ts`: the history's commits replay on top of `state`, for the snapshot and for each
  message's state in the prompt and display effects; a partial `state.chat` is completed from the declared defaults
  (reading, A N-FORMAT-2).

**N-10.4-1. `profile: "native"` on a passing transform is info.** *Confirm (A N-10.4-1).*
- *Text.* §10.4: "`profile: "native"` on a passing transform is allowed (info)".
- *Before.* A warning.
- *Now.* `check.ts`: `transform.not_portable` at level info, `data.declared: "native"`.

**N-10.3-1. A comment tag in `find` / `replace` ends at the first `}}`.** *Confirm.*
- *Text.* §7.1: "a comment ends at the first `}}` even inside quotes"; §10.3 allows comment tags in `find` and
  `replace`.
- *Before.* The regex scanner ended every tag at the first `}}` outside a string, comments included.
- *Now.* `regex/escape.ts` ends a comment tag at the first `}}`, as `logic/scan.ts` does.

**N-11-1. `foreign_template` skips `when`, `find` and `pattern` only where they are template or regex members.**
  *Confirm.*
- *Text.* §11.1: "in every string of the document except `native` and `extensions` (opaque data), `when` … and the
  regex sources `find` and `pattern`".
- *Before.* Any member named `when`, `find` or `pattern` was skipped, at any depth.
- *Now.* `load.ts`: `when` only on options, blocks, captures and transforms; `find` only at `/transforms/i/find`;
  `pattern` only at `/captures/i/pattern`.

**N-schema-flags. Schema 0.1: flags and the capture pattern length.** *Confirm.*
- *Text.* CHANGELOG: "flag patterns without backreferences (repeats are a text rule); capture `pattern` length left
  to the text (UTF-16 units)"; the schema has no `maxLength`.
- *Before.* The schema refused repeated flags and long patterns itself.
- *Now.* `schema-0.1.json` (byte copy of the vendored schema), `schema.ts` (no `maxLength` keyword). Repeated flags
  (§9.4, §10) and a capture pattern over 1,000 UTF-16 units (§10.4 rule 1) are `preset.invalid` from the loader, as
  before, now pinned as load tests.

**N-vendor-golden. The sketch's golden is retired.** *Confirm.*
- *Text.* Brief: "The Python sketch is gone. rp-core is the reading we compare against now."
- *Before.* rp-core compared Lantern with the sketch's golden and kept its input file.
- *Now.* Both files and the golden test are gone; every golden value lives in the vendored `lantern.case.json`
  `expect`, and the three named differences of the earlier report are decided by the text (AS1, block order by §15,
  picks in state by §9.6).

## D. Readings rp-core keeps

Where the revised text is silent or contradicts itself, rp-core does the following. Each is labelled "rp-core
reading" in the code and is an item in A (id in brackets).

1. Dice: "`N` may be omitted for 1" is taken as written, `d6` = `1d6` [N-7.7-1].
2. `\u{…}` takes 1–6 hex digits, as the prose says; more is `logic.parse` [N-7.2-1].
3. `as: bool` is truthiness, as written [N-9.4-2].
4. `get(map, key, d?)` on a list is a wrong type: `null` + `logic.type`, the default is not used [N-7.5-2].
5. A `keep_empty` wrapper over an empty source does not evaluate its content and emits one empty message, reason
   `null` [N-6.1-1].
6. The history block is `trimmed` when it had messages and the budget removed all of them [N-8.3-2].
7. The history block is exempt from `source_empty` [N-6.1-3].
8. An invalid history block counts as absent for depth placement [N-5.4-1].
9. Indexing `null` is silent [N-7.3-1].
10. A numeric string whose number is not finite is not numeric [N-7.4-1].
11. `min` / `max` with one list argument spread it; `min()` is a load error [N-7.5-1b].
12. In an option `when`, `opt[x]` is a load error at the `[`; a bare `opt` stays legal [W2-3].
13. A non-integer for an `integer` option has the invalid-selection reason `range` [N-4-2].
14. Postfix `.` or `[` right after a number, string, `true`, `false` or `null` literal is `logic.parse` at that
    token; a list literal keeps postfix, as the grammar says [W2-5].
15. Load-error positions: 1-based line and column in UTF-16 units of the first character of the offending token
    [W2-7].
16. A literal `matches()` pattern that is not allowed is `logic.parse` at the pattern literal [W2-11].
17. One reason per block: `limit`, `trimmed`, `source_empty`, `empty`, then `override_applied` / `override_blocked`
    [N-5.3-1].
18. The examples' `{{original}}` and wrapper source include separators and name prefixes [N-5.3-2].
19. `override` on the history block is ignored [N-5.3-3].
20. Whitespace everywhere is what ECMAScript `trim` removes [N-7.1-1].
21. `remove`, `pop` and `shift` on `null` store `[]` [N-9.4-1].
22. With `reply.includes_prefill`, the assembled prefill is removed from the reply's start; the stored message is
    made from `R` [N-9.4-5].
23. A kept stopped reply gets display text; a stopped `continue` stores the continuation alone [W2-15].
24. Picks a `continue` stages itself join the target's kept picks [W2-19].
25. `state.replay` carries the history message's id, a pointer into the history and `data: {part, op, reason}`
    [W2-21].
26. A case's partial `state.chat` is completed from the declared defaults [N-FORMAT-2].
27. Reserved member names are `preset.invalid` (`reserved_name`, error) at any depth, author data included
    [W2-35, W2-36].
28. Profiles are derived as the literal set the table gives (not cumulative); a declared `requires.profiles` that
    differs gets no diagnostic [W2-37].
29. Every transform, invalid ones included, counts for `requires.transforms: "portable"` [W2-34].
30. After a `continue`, the target's manual commits replay after the new commit in `state_after`; the stored and
    display transforms read the state before them [W2-20].
31. A `continue`'s commit carries the target's template ops as they are, one that no longer applies included; it is
    skipped whenever the commit is applied [W2-40].
32. `number(x)` of a value that is not a number or numeric string (`true`, `'x'`) is `null`, silently [W2-10].

## E. The regenerated fixtures

The stale expectations listed in MORS `tests/README.md` were regenerated, and rows and cases were added for the new
decisions, on MORS branch `tests-rev2`, commit `2cee7fb` ("Tests: regenerate Preset 0.1 fixtures for the 2026-12-23
revision", parent `7d8c3aa`; 22 files). The branch is committed and not yet pushed; it is ready to be opened as the
pull request the brief asks for. rp-core vendors it (section F).

**How.** Two derivations from the revised text, made by hand and independently, without running rp-core; then the
two were compared with each other and with rp-core, and every difference was decided by the text. Neither found a
bug in rp-core: every expectation derived from the text passes. Where the text does not decide, the expectation
rests on a reading, and the fixture says so with `reading` (on an expected item or a Logic row) or the case's
top-level `readings` map; both are annotations and never compared. Readings that cited rp-core's private decision
notes were removed everywhere; readings the revised text now decides were dropped; the rest were reworded to cite
the spec. All fixtures are original, CC0, with `org.mors-rp.tests.*` ids and "MORS contributors" as authors (the
`ledger` and `signpost` presets lacked `authors` at `2cee7fb` and got them after review, G); none
names an engine as the source of a rule; `<% %>` appears only as the existing literal text in `lighthouse-layout`.

`tests/README.md` now says the fixtures match the revision, lists the twelve cases and 579 rows and explains the
annotations; its stale table is gone. `tests/FORMAT.md` is unchanged (its gaps are N-FORMAT-1 and N-FORMAT-2).

**Result in rp-core.** `rp-core preset test test/fixtures/mors/tests/preset/cases`: 12 passed, 0 failed, 0 skipped.
The Logic table: 579 of 579 rows pass. `preset check` on each new preset: 0 errors, 0 warnings, 0 info.

### E.1 Cases changed

| Case | Pointer | Old → new | Why |
|---|---|---|---|
| `tinker-logic` | `/expect/messages/1/content` | "…- 2\n\nKeys: …" → "…- 2\nKeys: …" | G1, §7.1: block `#set` / `/set` lines are standalone |
| `tinker-logic` | `/expect/blocks/limit_hit/reason` | absent → `"limit"` | §7.8, §15 name the reason |
| `tinker-logic` | readings | all item readings and the `readings` map removed | they cited decision notes or contradicted `source_empty`; §7.8 decides the rest (the map's keys were malformed) |
| `lighthouse-layout` | `/expect/messages` | 20 → 19 messages; "Memory: [   ]" removed, the rest unchanged | AS2, §6.1 |
| `lighthouse-layout` | `/expect/blocks/memory_wrap/reason` | `null` → `"source_empty"` | AS2 |
| `lighthouse-layout` | readings | all 12 dropped (9 on messages, 2 on blocks, 1 on a diagnostic) | §5.3, §5.4, §6.3 now decide each |
| `ledger-state` | `/expect/stored` | stripped and tidied → the reply text unchanged | ST4b, §9.4 step 3 (no stored transforms in that preset) |
| `ledger-state` | `/expect/commit/capture_error/reason` | `"not_a_list"` → not compared | §9.5 defines no reason vocabulary (W2-17) |
| `ledger-state` | `/expect/diagnostics/0` | + `id: "trade"` | §14: a diagnostic carries the capture's id |
| `ledger-state` | readings | one kept on `/expect/commit` (match and op 0-based; reason and message not compared); snapshot, merge order, stored and captures dropped | |
| `ledger-continue` | `/expect/snapshot` | visits 0 → 1; picks {} → {clerk: Sef, weather: fog} | ST8, §8.2 |
| `ledger-continue` | `/expect/messages/0` | "Clerk: Bram. Weather: rain … Visit 0." → "Clerk: Sef. Weather: fog … Visit 1." | ST8 |
| `ledger-continue` | `/expect/draws` | two pick draws → none | ST8: the target's picks are kept |
| `ledger-continue` | `/expect/staged` | picks {Bram, rain} → `{chat: {}, picks: {}}` | ST8 |
| `ledger-continue` | `/expect/commit` | template [] → [set chat.visits 1]; picks → {Sef, fog}; capture ops unchanged | ST8, §9.4 Continue |
| `ledger-continue` | `/expect/state_after` | visits 1, picks Sef / fog; capture results unchanged | ST8 |
| `ledger-continue` | readings | kept and reworded: `/expect/messages/5` (the partial text is the stored text), `/expect/commit` (for a continue, the target's whole commit after it); new `/expect/stored` (steps 4–5 over raw original + raw continuation); literal-continue and merge-order readings dropped | W2-20 |
| `ferry-options` | readings | all 12 item readings and the `readings` map dropped | §4, §4.1–§4.3, §7.5 decide each; the six §4.2 reasons (count, duplicate, unknown, type, range, range) go in the description only, since §14 has no member for them (W2-39) |
| `signpost-transforms` | readings | one kept: `/expect/diagnostics` (`transform.not_portable` reported once); the others dropped | W2-38 |
| `lantern` | description | references to the retired sketch, its golden and input removed; says the empty source blocks report `source_empty` | §6.1 |

Preset descriptions: `tinker-logic` (block `#set` / `/set` lines are standalone), `lighthouse-layout` (both wrappers
are skipped), `ledger` and `signpost` ("Preset v0" → "Preset 0.1").

### E.2 Cases added

| Case | Preset | What it pins | Readings |
|---|---|---|---|
| `kettle-null-ops-01` | `kettle` | `null` on chat variables: 0 for `add` (signed `"+2"`), `{}` for `merge`, `[]` for `push`, `remove`, `pop`, `shift`, `""` for `append`; strip and tidy, then a stored transform; captures listed in document order, not text order | remove / pop / shift on `null` leave `[]` (N-9.4-1) |
| `lock-capture-fail-01` | `lock` | `add "high"` fails the whole capture set, so a valid `push` is not applied either; the tags stay; the stored transform still runs; the template write commits; `capture_error` = {capture: level, match 0, op 0}; the display badge reads the state after a commit with null captures | match and op 0-based (W2-17) |
| `lock-stopped-01` | `lock` | a kept stopped reply: stored after the stored transforms, tag not stripped, `commit: null`, staged writes discarded, display reads the snapshot | `commit: null` means no commit; `staged` describes the assembly (N-FORMAT-2) |
| `toll-no-history-01` | `toll-bridge` | no history block: the card depth prompt (order 100) and two lore entries at depth 0 (order 40; order 100 with role user) go after `rules`, the last sequence message that is not a trailing assistant message; the prefill stays last; a mid-list assistant block is not trailing; exactly one `block.depth_without_history` (the preset has no depth block of its own, so the load-time form does not apply) | none at `2cee7fb`; after review, one on how often the run-time diagnostic is reported (W2-38, G) |
| `quay-empty-sources-01` | `quay` | whitespace-only sources (U+00A0 included); a `keep_empty` plain block emits an empty message; a `keep_empty` wrapper emits an empty message without evaluating its content (its `random` takes no draw, so the next block takes draw 0); a wrapper and a plain block without `keep_empty` are `source_empty` | content not evaluated, reason `null` for a kept block (N-6.1-1); whitespace is §7.1's (N-7.1-1) |

New presets: `kettle` (profiles Core, State, Transforms), `lock` (Core, Logic, State, Transforms), `quay` (Core,
Logic), `toll-bridge` (Core).

### E.3 Logic rows changed (old id → new id: new expectation)

1. `eq.plus_not_numeric` → `eq.numstr_plus`: `"true"` (FB1: `+1` is numeric).
2. `ws.block_set_not_standalone` → `ws.block_set_standalone`: `"A\nB"`, writes `turn.x = "hi"` (G1).
3. `fn.keys_code_point_order` → `fn.keys_utf16_order`: `"😀, ｡"` (G17; the old note "unlike map output" replaced).
4. `each.map_values_code_point_order` → `each.map_values_utf16_order`: `"astralbmp"` (G17: `#each` follows
   `keys()`).
5. `expr.member_on_number_literal` → `parse.member_on_number_literal`: `logic.parse` at 1:6 (G27).
6. `root.member_of_literal_null` → `parse.member_on_null_literal`: `logic.parse` at 1:9 (G27).
7. `root.member_of_true` → `parse.member_on_true_literal`: `logic.parse` at 1:9 (G27).
8. `root.index_string` → `parse.index_on_string_literal`: `logic.parse` at 1:10 (G27).
9. `fn.matches_lookahead` → `parse.matches_literal_lookahead`: `logic.parse` at 1:17 (N-7.5-1; reading W2-11).
10. `fn.matches_backreference` → `parse.matches_literal_backreference`: `logic.parse` at 1:18 (N-7.5-1; reading).
11. `rand.roll_bad_no_count` → `rand.roll_omitted_count`: `"[5]"`, one draw `{index 0, roll, result 5}` (N-7.7-1;
    reading).
12. `fn.get_list` → `fn.get_list_wrong_type`: `"||"` with three `logic.type` at 1:4, 1:25, 1:47 (N-7.5-2; reading).

Annotated only: `fn.get_list_bad_index` gets the same `get` reading; its expectation is unchanged. The positions of
rows 5–8 rest on W2-7.

### E.4 Logic rows added (42)

- **Signed numbers (13):** `eq.numstr_signed`, `eq.numstr_sign_not_doubled` (`++1`, `+-1`, `+` and `+ 1` are not
  numeric), `ord.signed_numeric_strings`, `arith.signed_numeric_strings`, `arith.negative_fraction_literal`,
  `fn.number_signed`, `fn.abs_round_signed`, `out.signed_numeric_string_as_is`, `truthy.signed_zero_strings`,
  `root.index_list_signed_numeric_string`, `in.list_signed_numeric`, `rand.randint_signed_numeric_strings`,
  `parse.unary_plus` (`logic.parse` at 1:4; W2-6).
- **Non-finite numeric strings (4, each with a reading):** `eq.numstr_non_finite`, `ord.numstr_non_finite`,
  `arith.numstr_non_finite`, `fn.number_non_finite` (400 nines; the finite contrast is 300 nines).
- **Standalone block `#set` (7):** `ws.block_set_standalone_tilde_left` (`AB`), `_tilde_right` (`A\nB`),
  `_multiline`, `_body_tags`, `_indented_crlf`, `ws.block_set_with_text_not_standalone`,
  `ws.block_set_with_raw_not_standalone`.
- **Postfix (8):** `parse.member_on_fraction_literal` (1:7), `parse.index_on_number_literal` (1:5),
  `parse.member_on_string_literal` (1:8), `parse.member_on_false_literal` (1:9), `parse.index_on_null_literal`
  (1:8); `expr.index_on_list_literal` (`[1, 2][0]` and two more: `"1|b|2"`, no diagnostics);
  `expr.postfix_on_parenthesised_literal` (`"[][2]"` plus `logic.type` at 1:11); `root.index_string_value`
  (`global.s[0]`: `null` plus `logic.type` at 1:13, the run-time case the old `root.index_string` covered).
- **Escapes (2):** `parse.escape_u_seven_digits` (`logic.parse` at 1:5), `out.escape_u_max`.
- **`get` / `keys` (2):** `fn.get_list_default_unused` (reading), `fn.keys_utf16_order_mixed` (`keys()`, `#each`
  and map output agree).
- **`roll` (3):** `rand.roll_omitted_count_modifier` (`d20+3` = 18, die 15; reading), `rand.roll_bad_no_faces`
  (`2d`), `rand.roll_bad_d_only` (`d`).
- **`matches` (3):** `parse.matches_literal_lookbehind` (`logic.parse` at 1:18; reading);
  `fn.matches_dynamic_lookahead` and `fn.matches_dynamic_backreference` (pattern from `global.p`: `false` plus
  `logic.type`, `data.reason` not compared).

21 rows carry a `reading` at `2cee7fb` (27 after review, G). The table's description now says that `note` and `reading` are annotations and never
compared, and states no row count.

### E.5 Decisions the derivations met

- **Postfix on a list literal.** One derivation wrote `[1, 2][0]` as `logic.parse`, following a summary that put
  list literals under G27; the other flagged the conflict. The grammar decides: `list` is not a `literal`, and §7.2
  says postfix applies to lists. The row expects `"1|b|2"`, and rp-core passes it (W2-5).
- **Depth without history, reported twice.** Both derivations' first no-history cases kept a depth block in the
  preset; rp-core reports `block.depth_without_history` for it at load and at run, the derivations read one report.
  The text does not decide (W2-38), so the added case leaves the preset's own depth block out. After review, a
  second case (`toll-depth-blocks-01`) has the depth blocks and a reading for the count (G).
- **Duplicates.** Overlapping rows and cases from the two derivations were merged, keeping the one with more
  coverage; inputs repeated hundreds of times use the existing `$repeat` expander.

## F. Vendoring

rp-core follows MORS, not the other way round. `test/fixtures/mors/` mirrors MORS files at their upstream paths, so
relative paths inside them resolve unchanged (a case's `"../../../examples/preset/lantern.json"`):

- `spec/preset/0.1/spec.md` (CC BY 4.0), `schemas/preset/0.1/schema.json`, `examples/preset/lantern.json`,
  `tests/FORMAT.md`, `tests/README.md` and the whole `tests/preset/` tree (CC0), with `LICENSE.md` and `LICENSES/`;
- `VENDOR.md`: upstream, commit (now `ac777de`, branch `tests-rev2`: `2cee7fb` plus the review fixes of G; with a
  note to re-vendor from `main` once the pull request is merged), commit date, the licence map, every file with its sha256, and a "Local changes" section
  (none: vendored files are never edited in place; a change goes upstream and comes back by re-vendoring).
- `src/mors/preset/schema-0.1.json` is a byte copy of the vendored schema (rp-core validates without a schema
  library at run time).
- `test/mors-preset/vendor.test.ts` re-hashes every file `VENDOR.md` lists, fails on an unlisted file, pins the
  brief's spec and schema hashes (`aa00a8c6…`, `bb2a0a13…`) and checks that the `src` schema copy is identical.

**Re-vendoring**, from the rp-core root with a MORS checkout that has the commit:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit <sha> [--note "<one line>"]
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
TMPDIR=$HOME/.cache bun test test/mors-preset
```

The tool reads every file with `git show <commit>:<path>` (never the checkout's working tree, so the result depends
only on the commit), removes vendored files the commit no longer has and rewrites `VENDOR.md`, keeping its "Local
changes" section.

**Known-stale lists.** Between a revision of the text and the regenerated fixtures, rp-core runs the vendored
fixtures with two lists: `KNOWN_STALE` (Logic rows, `test/mors-preset/logic.test.ts`) and `KNOWN` (case pointers,
`test/mors-preset/conformance-cases.test.ts`). Each entry names the decision that made it stale and must *fail*, so
an entry that starts passing is noticed; a test also fails when an entry names a row or case that is not in the
table. After vendoring `7d8c3aa` the lists held the 12 rows and 10 case pointers of E.1 and E.3; after vendoring
`tests-rev2` both are empty, and every case and row passes.

## G. Fixes after review

Three reviews (spec, fixtures, quality) read rp-core and MORS `tests-rev2` (`2cee7fb`) against the revised text. Each
finding was reproduced with a small run, then fixed or rejected; the fixture fixes are MORS commit `ac777de` on
`tests-rev2` (parent `2cee7fb`, not pushed), which rp-core vendors (section F).

**rp-core.**
- *`continue` state (§9.6, ST8, ST10).* The commit stage applied the target's template part without the declared
  variables, so an op on a chat variable the preset no longer declares was skipped in the snapshot (`state.replay`)
  but applied in `state_after`, for completed and discarded continues alike. It now applies every commit as a
  replay does. `state_after` also replays the target's manual commits after the new commit (§9.6 "its commit (… a
  `continue` … replaces it), then its manual commits"); one that no longer applies is `state.replay` (W2-20, W2-40).
- *`matches()` in an option or capture `when` (§7.5).* A computed pattern was checked for portability (§10.4) in
  block content and transforms only; in an option `when` and a capture `when` a non-portable pattern such as
  `(?:a+){2}` returned `true`. Both now give `false` + `logic.type`.
- *A literal pattern that does not compile* (`matches('a', '[')`) was reported twice at load (does not compile, and
  not portable); it is now one `logic.parse`. Found while running the table with the portable check.
- *Code.* The dead `declared` parameter of `readCommit` / `readManual` is gone (undeclared variables are a replay
  matter since ST10); `asNumber` reuses `isNumericString`; the portable-reason wording of `check.ts` is one helper.
  Kept: `applyCommit` / `applyManual` return both `problems` (sentences, part of the exported shape) and `failures`;
  the `?? 'warning'` after `CODE_LEVELS[…]` is needed under `noUncheckedIndexedAccess`.

**Fixtures (MORS `ac777de`).**
- *Logic table, 583 rows.* Four rows for the portable requirement of `matches()`: `parse.matches_literal_not_portable`
  and `parse.matches_literal_quantifier_too_large` (load errors at the pattern literal, with the position reading of
  the other literal rows), `fn.matches_dynamic_not_portable` and `fn.matches_dynamic_quantifier_too_large` (`false`
  + `logic.type`). rp-core's table runner now runs every row with the portable check. Readings added on
  `root.index_null` (N-7.3-1), `fn.min_max` and `fn.min_empty` (N-7.5-1b) and `fn.number_not_numeric_is_null`
  (W2-10). Two readings that hold for the whole table — load-error positions (W2-7) and the `data` vocabularies
  `check`, `reason`, `limit` (N-7.8-3) — are stated once in the table's description and in `tests/README.md`
  instead of on each of the 118 and 25 rows they touch.
- *`toll-depth-blocks-01`* (new preset `toll-gate`): blocks at depths 3 and 0 and the card's depth prompt, no history
  block; the order across depths and the three `block.depth_without_history` (two at load, one at run) carry
  readings (W2-4, W2-38). `toll-no-history-01` gets a reading for its single run-time report.
- *`ledger-resume-01`*: a case `state` with a history commit replayed on top (FORMAT, IN1); a runner that ignores
  the replay fails it.
- *`quay-empty-sources-01`*: the whitespace reading (N-7.1-1) now sits on every expectation it decides
  (`/expect/messages/1`, `/expect/blocks/1`, `/expect/blocks/4`), not only `/expect/blocks/3`.
- *`ledger`, `signpost`*: `authors`.
- *README*: fourteen cases, 583 rows, the table-wide readings.

**Result in rp-core.** The conformance cases: 14 of 14 pass; the Logic table: 583 of 583 rows; `test/mors-preset`:
1362 tests, 0 failures.
