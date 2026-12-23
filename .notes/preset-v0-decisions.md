# MORS Preset v0 in rp-core: the lead's decisions (D-269…D-282)

Status: lead's note, 2026-12-22. Authoritative for the builders of branch `mors-preset-v0`. It becomes ARCHITECTURE
revision 22 and question 31 when the work lands.

Inputs: the brief (task "MORS Preset v0 in rp-core, reference implementation, first pass"), the spec
`test/fixtures/standards/preset-v0-spec.md` (sha256 d6aa9e27…), the schema `preset-v0.schema.json` (sha256
84fc01d3…, vendored byte-identical), the Lantern example (CC0) with the sketch's harness input and golden. The
Python sketch `mors_preset.py` is non-normative: it is read as a hint and is **never ported**, never vendored.
(Since 2026-12-23 the spec, schema, Lantern and the conformance tests are vendored from MORS 7d8c3aa into
`test/fixtures/mors/` at their upstream paths, see `VENDOR.md` there; the sketch's input and golden are retired.)

## The rule that decides everything else

rp-core is the **second, independent reading** of the spec. Its main product tonight is the list of places where the
reading differs from the sketch or where the text does not decide. So:

1. **Explicit text wins**, even where it looks like an oversight. rp-core does what the sentence says, and the
   feedback file says why the sentence is probably wrong and proposes wording.
2. **Where the text is silent**, rp-core makes the choice below, labelled *rp-core reading*, and the feedback file
   lists it as an ambiguity with that choice and the alternatives.
3. **Every disagreement with the sketch or the golden** is recorded with: what, which side the spec text supports
   (section), or "spec is ambiguous" with a proposed wording.
4. Neutral wording in code and docs: behaviour is described, no engine is named as the source of a MORS rule.
5. No executable code from a preset is ever evaluated. `<% … %>` is literal text plus `foreign_template`.
6. Privacy and licences: fixtures and docs use only the Lantern example and presets written for this work. Never
   the user's own presets or chats, never community presets found on disk.

## D-269. Scope and layout

A new self-contained module, `src/mors/preset/`. Nothing in the existing assembler (`src/prompt/assemble.ts`,
native `Preset`, `injectAtDepth`, the ST macro engine) is used or changed: their tie-breaks and macro semantics
differ from MORS on purpose (depth ranks, blank-insert dropping, re-expanding card text).

```
src/mors/preset/
  types.ts          the file's types (§3–§10) and the run/case types below
  diagnostics.ts    MorsDiagnostic, codes (§14), a collector
  schema.ts         a JSON Schema 2020-12 subset interpreter (D-270)
  schema-0.1.json   byte-identical copy of the vendored schema (was preset-v0.schema.json; checked by vendor.test.ts)
  load.ts           parse → schema → static checks (§3, §4, §7.8, §10.4 captures) → LoadedPreset
  logic/scan.ts     tags, standalone lines, ~ trimming → a node tree with source positions
  logic/parse.ts    expressions (§7.2) → AST, with static facts (roots read, writes, random calls)
  logic/values.ts   values, truthiness, equality, ordering, membership, arithmetic, output (§7.4, §7.6)
  logic/functions.ts  §7.5
  logic/rng.ts      SplitMix64 on BigInt (§7.7)
  logic/eval.ts     evaluator with limits (§7.8), draws, reads/writes log
  options.ts        §4 resolution
  assemble.ts       §5, §6, §8 → AssemblyResult
  budget.ts         §8.3 (if time allows)
  state.ts          §9: snapshot by replay, staged writes, picks, captures, commit
  transforms.ts     §10 effects pipelines (uses regex/)
  regex/portable.ts §10.4 checker
  regex/escape.ts   literal insertion into a pattern (find tags)
  regex/runner.ts   ECMAScript regex under a time budget (D-275)
  regex/child.ts    the child process side of the runner
  sanitize.ts       §11.4 floor, for anything rp-core shows
  case.ts           the conformance case format (D-277): read, validate, run
  index.ts          public entry points
```

Touch points outside the module (keep minimal, existing fixtures must stay byte-identical):
`src/formats/import.ts` (a `mors.preset` file must not be detected as a V1 card: it is refused with a clear message
pointing at `rp-core preset`), `src/cli/main.ts` + a `src/cli/preset.ts` for the new verb, docs.

Out of scope tonight (say so in the feedback): engine/session integration (library kind, admission, journal
commits), importers, Trace 0.3 schema, instruct, display rendering, groups beyond the roots.

## D-270. Validation without ajv in src

ajv stays a devDependency (src never imports it; precedent `src/explain/read-trace.ts`). src carries a byte-identical
copy of the schema and a small interpreter of the JSON Schema 2020-12 keywords the schema uses (`$ref`/`$defs`,
`type`, `properties`, `required`, `additionalProperties`, `patternProperties`, `propertyNames`, `enum`, `const`,
`pattern`, `minLength`/`maxLength` (code points, as JSON Schema), `minimum`/`maximum`/`exclusive*`, `items`,
`minItems`/`maxItems`, `uniqueItems`, `allOf`/`anyOf`/`oneOf`/`not`, `if`/`then`/`else`, and whatever else the
schema actually contains — enumerate them from the file). An unknown keyword in the schema is a test failure, so a
future schema cannot be half-checked silently. Tests run the interpreter and ajv (`Ajv2020({strict:false})`) over the
same corpus (Lantern, every fixture, and a table of broken documents, plus mutations of Lantern) and require the
same accept/reject verdict. Errors become `preset.invalid` with a JSON pointer `path`.

## D-271. Diagnostics

```ts
type MorsLevel = 'error' | 'warning' | 'info';
type MorsDiagnostic = {
  code: string;                 // §14 codes; see below for static checks
  level: MorsLevel;
  message: string;              // plain English, one sentence
  id?: string;                  // block / option / capture / transform / variable id
  path?: string;                // JSON pointer into the preset file
  pos?: { line: number; col: number; offset: number };  // in the template string: 1-based line/col, UTF-16 offset
  data?: Record<string, unknown>;
};
```

§14 defines `preset.invalid` as "schema violation" only. Static checks the schema cannot express (shared id namespace,
option defaults vs min/max, option `when` reading only `opt` and acyclic, placement switches, at most one history
block, `named` anchors with an outlet, capture portability, chat variable declarations of capture `var`s,
group references) are reported as `preset.invalid` with `data.check` naming the check (`duplicate_id`,
`option_default`, `option_when`, `option_cycle`, `placement_switch`, `history_blocks`, `lore_outlet`,
`capture_not_portable`, `capture_var`, …). The feedback proposes widening §14. Template load errors (§7.8) are
`logic.parse`. Levels follow §14.

## D-272. MORS Logic: rp-core's readings

*rev2:* the revision of 2026-12-23 decided several points below differently: block `#set` / `/set` lines are
standalone (G1), `keys` sorts by UTF-16 (G17), numeric strings may be signed (FB1), postfix after a literal is a parse
error (G27), a literal `matches()` pattern with lookaround or a backreference is a load error, `roll('d6')` is `1d6`,
`\u{…}` takes 1–6 digits, `get` on a list is a wrong type. See the rev2 section (D-288).

Explicit text, implemented as written (each is also a feedback item when it looks wrong):
- Standalone lines: the list in §7.1 is taken literally: `#if`, `#elif`, `#else`, `/if`, `#each`, `/each`, **inline**
  `#set`, comments. A line holding a block `{{#set x}}` or `{{/set}}` (or `#raw` tags) is **not** standalone.
  (The sketch treats block `#set` as standalone: a disagreement to record.)
- Standalone first, then `~`. A `~` on a standalone line's tag still trims (it may eat the previous line break).
- `~` trims whitespace up to the next non-whitespace character; a neighbouring tag stops it (a tag is not
  whitespace).
- Comments end at the first `}}`; `{{#raw}}` ends at the first `{{/raw}}`; any other tag ends at the first `}}` not
  inside a string literal. Raw content is text that standalone and `~` never touch.
- `keys` sorts by code point (§7.5); map output is RFC 8785 (UTF-16 key order) (§7.6). Both as written.
- Load errors include `choice_label` with a non-literal or non-choice option id; `choice_text` gets the same rule
  (the brief says so; §7.8 names only `choice_label` → feedback).

rp-core readings (spec silent):
- Tag heads: `"{{" "~"? ws* head ws* "~"? "}}"` for every tag, comments included (`{{~// c ~}}` is a comment).
- `and` / `or` return booleans.
- `%` is ECMAScript remainder (truncated: `-7 % 3 == -1`).
- Numeric strings: `^-?[0-9]+(\.[0-9]+)?$`, ASCII digits, leading zeros allowed. `"00"` is truthy and `== 0`.
- Number output is ECMAScript `Number.prototype.toString` (which gives the §7.6 form for integers below 2^53); a
  non-finite arithmetic result is `null` + `logic.type`.
- Equality of lists and maps is element-wise with §7.4 equality.
- `x in y` with `y` not a list, map or string → `false` + `logic.type`; `null in 'abc'` → `false`; *rev3 (D-3):* `null in`
  a map → `false` with no diagnostic (`null not in` a map → `true`).
- Indexing: `list[i]` with an integer `i` (negative counts from the end); out of range → `null`; `map[k]` with a
  string; anything else → `null` (+ `logic.type` when the index has the wrong type).
- Functions: wrong arity is a load error (`logic.parse`); a wrong argument type at run time returns `null` +
  `logic.type`. `round` is half away from zero, `digits` may be negative. `split(s, '')` splits into code points.
  `slice` clamps after adding the length to negative indices. `lower`/`upper` are locale-independent
  (`toLowerCase`). `trim` trims ECMAScript whitespace. `replace(s, '', b)` returns `s`. `get(map, key, d)` returns
  `d` only when the key is absent; `get(list, i, d)` indexes. `min`/`max` take numbers or one list; empty → `null`.
  `choice_text` skips choices without `text`; `choice_label` with an unknown value → `null` + `logic.type`.
  `len` of a number or bool → `null` + `logic.type`.
- Randomness: a die maps `u` to `1 + floor(u·S)`. Degenerate calls consume **no** draw and return `null` +
  `logic.type`: `random()` / `random([])`, `pick([], k)`, `weighted` with mismatched lengths, a negative weight or
  zero total, `randint` with `lo > hi` or non-integers, `roll` with bad notation or N > 100 / S > 1000 (*rev3, D-2:* or a modifier
  |M| > 1000).
  `roll('d6')` (no N) is bad notation.
- `matches(s, pattern)`: a literal pattern is checked at load (compile + portable, else `logic.parse`); a computed
  pattern at run time (else `false` + `logic.type`). Evaluation is synchronous and must not hang: it runs on
  `re2js` (already a dependency, linear time) when the pattern compiles there; a pattern that needs lookaround or
  backreferences returns `false` + `logic.type` with `data.reason: "needs_backtracking"` tonight (a deviation,
  recorded; the full answer is the runner of D-275 in a synchronous form).
- `\u{…}` escapes outside 0..10FFFF, surrogates and empty braces are load errors.
- Limits (§7.8): 10 000 loop iterations and 10 000 draws per assembly; nesting depth 64 counted separately for
  template tags and for expressions; 1 MiB per block = 1 048 576 UTF-8 bytes of output. A block that exceeds a
  limit contributes nothing, its `turn`/`chat` writes and picks are rolled back, draws it consumed **stay
  consumed** (later draw indices do not move), `logic.limit`.
- `#each` over a map iterates values in `keys` order; over anything else iterates nothing + `logic.type`. The loop
  name must not be a root, a reserved word or `loop`. Nested loops shadow `loop`.
- `#set` targets: `turn.<name>` / `chat.<name>` plus `.<key>` segments. Missing intermediate maps are created; a
  non-map intermediate → the write is skipped + `logic.type`. Declared-type mismatches store the value and warn
  (§9.2).

The Logic tests are a **data table** (`test/fixtures/mors/tests/preset/logic-cases.json`, vendored): each row `{id, template,
inputs?, seed?, expect: {output?, diagnostics?: [{code, pos?}], writes?, draws?}}`. It seeds the conformance suite.
SplitMix64 vectors from the brief are rows too.

## D-273. Options and assembly: rp-core's readings

Options (§4):
- Resolve in dependency order of `when` (a `when` sees other options' effective values, inactivity included).
- A valid multi-select value is normalised to declaration order; duplicates, a single choice stored as a list,
  unknown values, counts outside min/max, wrong types, numbers outside minimum/maximum/integer, text over
  `max_length` are invalid → the **effective** default (implicit "first `min` choices" included) +
  `option.invalid_selection` (not reported for an inactive option). *rev2:* reasons use the §4.2 names (`count`,
  `duplicate`, `unknown`, `range`, `type`; a non-integer for an integer option is `range`); a choice's `max`
  defaults to `max(1, min)`.
- Defaults: toggle `false`, text `""`, number `minimum` if declared else `0` (rp-core reading).
- Block toggles are options with the block's id (§4.4).

Assembly (§5, §6, §8):
- Run decision before any evaluation (§5.1); reasons `generation_type`, `toggle_off`, `when_false`.
- Passes early → normal → late, document order inside a pass; layout in document order.
- Empty: output trimmed, empty → no message (`empty`), unless `keep_empty`.
- *rev2 (AS1, AS2; replaces the v0 rule):* every block with a source works out its source text first; empty after
  ECMAScript trim (whitespace-only included) with `keep_empty` off → `source_empty`, content not evaluated, for
  plain, wrapper, examples, lore and channel blocks alike. The history block is exempt (rp-core reading). A
  `keep_empty` block over an empty source emits one empty message and does not evaluate content (rp-core reading).
  (v0, superseded: only a wrapper over `""` was `source_empty`; a plain source block was `empty`.)
- Overrides (§5.3): apply to every block that runs and whose evaluation completed (also when its output is empty or
  its wrapper source was empty — rp-core reading; the sketch skips `source_empty`: record). "Non-empty card field" =
  length > 0. The card field gets name substitution, then every exact `{{original}}` is replaced by the block's
  output (never re-substituted), then trimmed and checked by §5.2. Trace `override_applied`; `override_blocked`
  when the case's engine settings turn overrides off. *rev2:* both are the block's reason, one reason per block in
  the order `limit`, `trimmed`, `source_empty`, `empty`, then the override reason (rp-core reading); the side field
  `override` stays.
- Name substitution (§6.4) exactly in: card fields, persona description, examples, lore entry text, card override
  fields. Tokens `{{char}}` and `{{user}}` with no inner whitespace, ASCII case-insensitive, and `<BOT>`, `<CHAR>`,
  `<USER>` (case-sensitive). Not in: author note, memory, channel text, option text, separators, history.
- Examples: the case gives dialogues pre-split (`[[{role, content}]]`). A card that carries one `mes_example` string
  is split by rp-core's reading: `<START>` (case-insensitive, own line) separates dialogues; a line starting with
  `{{user}}:` / `{{char}}:` (or the names) starts a `user` / `assistant` message; other lines continue the current
  message. Separator (if set) precedes each dialogue as a system message.
- `names` (history/examples): `group` prefixes only in group chats, `always` always, `none` never; prefix
  `"<name>: "` on user and assistant messages, never on system; applied after prompt transforms.
- Depth (§5.4): order by `order` ascending, then preset blocks, then the card depth prompt, then lore entries (lore
  order, default `order` 100), then document order. Depth larger than the history → top; clamped insertions keep
  their declared depth for ordering among themselves (deeper first) (rp-core reading). Sequence blocks after the
  history block follow all depth-0 insertions.
- *rev2 (AS5; replaces the v0 rule):* no (valid) history block → depth insertions go before the trailing run of
  assistant messages, so a prefill stays last, + `block.depth_without_history`; an invalid history block counts as
  absent (rp-core reading). A history block that does not run → insertions where it stands (rp-core reading). (v0,
  superseded: at the very end, even after a trailing prefill.)
- *rev2:* a placement switch whose `by` is not a single choice uses its `default`, else `sequence` (§7.8).
- Lore anchors (§6.3): an anchor with no lore source in the preset falls back to `after_character`, then to
  `before_character`, then the entries are dropped; `lore.unbound_anchor` each time.
  *Rev3 (MORS 01fa16b, Lore 0.1 follow-up):* only ordinary anchors fall back. A `named` outlet that is not placed is
  dropped, never moved (`lore.unbound_anchor` with `fallback: null`; supersedes "named outlets the same").
  `personality_append` / `scenario_append` (case `lore.anchors` keys) are appended to the card field, after its name
  substitution, with `"\n\n"` between when the field is not blank (P63-7, P63-8), before `card.*` sources and roots
  read it. Author's Note slots never fall back and are never reported: an explicit lore block naming one takes it
  (P63-4 A), otherwise they ride the `author_note` source (top, note, bottom joined by `"\n"`, blank parts left out;
  P63-2); dropped silently when the host leaves the note out (`author_note` null/absent; P63-5, P63-6).
- Unknown channel → empty text + `source.unknown_channel` (info).
- Prefill: a trailing assistant message. The canonical list is never changed for `model.prefill = false`;
  `assembly.prefill_unsupported` is the adapter's, so the case runner reports it only when the case says the model
  has no prefill and the list ends with an assistant message.
- Generation types (§8.2): `regenerate`/`swipe`/`continue` exclude the target message from history; the snapshot is
  its baseline. For `continue`, the partial text of the target is appended after layout as a trailing assistant
  message (rp-core reading; the text says only that history excludes it).
- Budget (§8.3) if time allows, with a pluggable token counter (cases use `codepoints/4` rounded up; the CLI uses
  rp-core's tokenizer). Removals are listed in the result. *rev2:* the history block is `trimmed` when it had
  messages and the budget removed all of them.

## D-274. State, captures, commits

- Pure functions only tonight: `snapshot(preset, history)` = declared defaults, then each history message's commit
  in path order (§9.6); `commit(...)` from an assembly's staged writes and a reply. Chat variables are JSON values;
  picks live in a separate reserved map (`picks`), not visible as `chat.*`.
- Commit shape: `{ template: Op[], picks: {key: value}, captures: Op[] | null, capture_error?: {...} }`, ordered
  (template writes in evaluation order, then capture ops in §9.4 order). `state_after` includes picks.
- Staged writes and picks are discarded for `quiet` and `impersonate` and when the reply is not `completed`.
  *rev2 (ST12):* a stopped reply that the host keeps is still stored (`stored` transforms on its text, nothing
  stripped) and gets display text (rp-core reading), with no captures and no commit.
- Captures (§9.4) as written: same raw `R` for all, document order, matches in text order, ops in order on a working
  copy (snapshot + staged), atomic, then strip the union of ranges of `strip: true` captures, then tidy **only when
  something was removed**: trailing spaces/tabs removed on lines that contained a removed range, runs of three or
  more line breaks → two, trim; then `stored` transforms. *rev2 (ST4b):* a failed or timed-out capture set strips
  nothing (v0, superseded: strip even if the ops failed). `R` is without the prefill: with `includes_prefill` the
  case runner removes the assembled prefill from the reply's start.
- Op semantics (rp-core reading; §9.2 vs §9.4 reconciled): a declared-type mismatch only warns (`logic.type`); an op
  **fails** only when it is impossible: `push`/`remove`/`pop`/`shift` on a non-list (null counts as an empty list;
  *rev2:* stored as `[]`), `add` with non-numeric operands (*rev2, ST5:* null counts as 0; numeric strings may be
  signed), `append` to a non-string (null counts as ""), `as` conversion failure (`number`: numeric string; `bool`:
  *rev3 (N-9.4-2, D-296):* `true/yes/on/1` or `false/no/off/0` after trim and ASCII lowercasing, anything else
  fails with `not_bool` (R3-12) — rev2 read the text's truthiness, v0 accepted only `true`/`false`/`1`/`0`; `json`:
  must parse; *rev3 (N-9.4-4):* `as` is not allowed on `append`, a schema error), `merge`
  of non-objects (*rev2, ST5:* null counts as `{}`), a failed or invalid `patch`, a non-map intermediate in a nested `var`. `unset` sets `null`.
  `pop`/`shift` on an empty list do nothing. `merge` is a deep merge of objects; lists of objects with `key` merge
  by that key, other lists are replaced. `patch` is RFC 6902 in full (add, remove, replace, move, copy, test).
- Capture templates: `$0`, `$1`…`$99` (ECMAScript rule: `$10` with one group is `$1` + `"0"`), `$<name>` (unknown
  group → `""`), `$$`; nothing else.
- Zero-length matches advance by one code point (`u`) or one code unit, as ECMAScript global matching.
- *rev2 (ST8; replaces the v0 rule):* `continue` keeps the target's template part and picks: its snapshot is the
  target's baseline plus that part and the picks; its own staged writes are appended to the template part (picks it
  stages itself join the kept ones: rp-core reading); captures re-run over the raw original plus the raw
  continuation from that baseline, and their result replaces the target's capture part. (v0, superseded: the
  continue started from the message's baseline and its commit replaced the message's whole commit, losing template
  writes.)
- *rev2 (ST10, IN1):* on replay, an op that no longer applies (an undeclared variable included) is skipped and
  reported as `state.replay` (a template op alone, a capture part or manual commit whole); only malformed commits
  are case errors. A case's `state` is the state before the first history message; the history's commits replay on
  top (a partial `state.chat` is completed from the defaults: rp-core reading).
- Reprocess and manual commits (§9.7) as pure functions if time allows.
- **State level claim**: the library is S2 by construction (state is always derived by replay from the case's
  history, including swipes, continue and manual commits). rp-core sessions do not run MORS presets at all, so the
  product level is "not integrated" (S0 if it were wired naively, S1 if written into today's `vars` slot). The
  feedback states what S2 in sessions needs (journal JSON-valued commit field with template/capture parts and picks;
  fold by path order with replace-on-continue/reprocess; continue baseline at the parent; no commit for stopped or
  interrupted replies; reprocess/manual entry kinds).

## D-275. Regex: dialect, portability, time budget

- Dialect: ECMAScript 2018 `RegExp` with the given flags (`y`, `d`, `v` forbidden). Captures are always global.
- Portable checker (§10.4) literal: tags **removed** (not replaced) before checking; length in UTF-16 units; rule 2
  counts `*`, `+`, `{m,n}` as the text says (so `(a+){8}` passes: record and propose adding `{n}` and `?`); rule 3
  broad-wildcard list as written; adjacency is checked on the token sequence after removal, across group boundaries.
  The checker is a small tokenizer over pattern syntax, not a regex over the pattern.
- Find tags: `{{ expr }}` in `find` are output tags evaluated against the transform's state; values are inserted
  escaped with the set `^ $ \ . * + ? ( ) [ ] { } | /` (valid with and without `u`); a tag inside a character class
  is a load error (rp-core reading). *rev3 (W2-26, D-296):* the text now says it, wider: a tag may stand only where an
  atom may (class, escape, group name or opener, quantifier braces → `logic.parse` at the `{{`).
- **Time budget**: every transform and capture runs in a **long-lived child process** (`Bun.spawn` of
  `process.execPath` on `regex/child.ts`, IPC), one job = one message's pipeline for one effect (or all captures of
  one reply). The parent arms a timer per job; on expiry it kills the child (SIGKILL), respawns lazily, and re-runs
  the job step by step to find the step that timed out; that step is skipped with `transform.timeout` (captures: the
  whole capture set fails, nothing stripped; *rev3 (W2-18, D-296):* `capture.error` only, never `transform.timeout`,
  each capture's matching its own step and budget). Budget default 100 ms per
  transform per message, configurable; a case can set it. Measured: warm IPC round trip ≈ 0.04 ms, kill 1.4 ms,
  respawn 5–18 ms; `Worker.terminate()` cannot interrupt a running JSC regex, so workers are not used.
  Results from a step that hit the deadline are discarded. Portable is a lint, not a speed guarantee: the budget
  applies to every pattern.
- `native` / non-portable transforms run (rp-core does not refuse them) under the same budget, with
  `transform.not_portable` (warning) at load. Non-portable captures are invalid (`preset.invalid`,
  `capture_not_portable`) and disabled at run time.
- `matches()` in Logic: see D-272.

## D-276. Transforms (§10)

- Effects are independent pipelines from the stored text; document order inside an effect; `g` replaces all.
- `depth` filters prompt/display by distance from the end (0 = latest); the reply being committed has distance 0
  for display; `stored` ignores depth.
- Inputs: `assistant`, `user`, `lore` (prompt effect on lore entry text before it is joined), `reasoning` (where a
  message carries one). System/narrator history messages match no input (rp-core reading).
- Replacement: `$0`/`$&`/`{{match}}` (also `{{ match }}`), `$1`…`$99`, `$<name>`, `$$`, name tokens (§6.4 tokens),
  `{{ expr }}` output tags reading `opt`, `chat`, `global`, `char`, `user`; interpolated values literal. `trim`
  strings are removed from the matched text before it is substituted for `$0`/`$&`/`{{match}}`.
- State for output tags and `when`: the state for the history that ends at that message, **including** that
  message's commit (S2). The display of the new reply therefore reads the state after its commit.
- `on_edit`: exposed as a flag in the API; rp-core does not edit messages tonight.
- Display output is never rendered by rp-core; the CLI's human view of a case result passes it through
  `sanitize.ts` (no `<script>`, event-handler attributes, `javascript:` URLs, frames, forms; CSS allowed). JSON output
  carries the raw display text, labelled untrusted.

## D-277. The conformance case format

rp-core takes `mors.preset.case` 0.1 (one JSON file per case; the proposal written for the feedback):
`{format, version, id, description, preset: {path} | {inline}, engine: {state_level, allow_overrides,
transform_timeout_ms}, options, global, state?: {chat, picks} (override for S0/S1 cases only), card, persona,
group, lore: {anchors: {<anchor>: [{id, content, order?}]}, named: {<outlet>: [...]}, at_depth: [{id, depth, order?,
role, content}], joiner}, channels, author_note, memory, history: [{id, role, kind?, name?, content | swipes +
active, commit?, manual?}], model, gen: {type, group, speaker, target?}, seed: "<decimal or 0x…>", clock: {instant,
zone}, budget?, reply?: {text, includes_prefill, status, reasoning?}, expect?: {...}}`.

`expect` mirrors the result shape (messages, blocks, draws, writes, snapshot, commit, state_after, stored, display,
diagnostics); a runner compares only what `expect` lists. The Lantern harness input is converted **once, by hand**
into `lantern.case.json` (now vendored from MORS, `test/fixtures/mors/tests/preset/cases/`); the sketch's
`preset-lantern.input.json` was retired on 2026-12-23.

## D-278. Result and trace shape

`AssemblyResult = { messages: {role, content}[], diagnostics, extensions: { "rp-core": { options (effective values),
seed, clock, blocks: [{id, ran, reason?, phase, placement?, messages: number[], override?}], reads: [{block, pos,
path, value}], writes: [{block, pos, target, value, staged}], draws: [{index, fn, block, pos, u, result}],
picks: [{key, value, drawn}], removed?: [...] } } }`. Blocks in document order. The commit stage adds `commit`,
`state_after`, `stored`, `display`, `captures: [{id, matches, ops, no_match?}]`, `transforms: {effect: [{id,
messages, timed_out?}]}`. The feedback proposes this as the Trace 0.3 assembly/commit stages.

## D-279. CLI

`rp-core preset check <file> [--json]`: load and validate; prints diagnostics (one per line, `level code id path
line:col message`) or a JSON array. Exit 0 with no error-level diagnostics, 1 with any, 5 when the file can't be read
or is not a `mors.preset` document, 64 for flag mistakes.
`rp-core preset run <case.json> [--json]`: run one case (assembly, then the commit stage if the case has a reply);
prints the message list and decisions (human, display text sanitised) or the JSON result.
`rp-core preset test <case.json|dir>…`: run cases with `expect` and print pass/fail per case with the first
difference; exit 1 on any failure.
Help text, usage and the USER-GUIDE command reference follow the existing verbs.

## D-280. Fixtures and tests

- `test/fixtures/mors/` (since 2026-12-23; vendored MORS 7d8c3aa at upstream paths, `VENDOR.md` with hashes): the
  schema and spec, `examples/preset/lantern.json`, and under `tests/preset/` the following.
- `logic-cases.json` (D-272), `cases/*.case.json` (Lantern + 3–5 own presets in
  `presets/*.json`, all CC0-style, written for this work), each with `expect` derived **by hand from the spec text**
  by someone who did not run rp-core, then compared with rp-core's run; every difference adjudicated by the spec.
- The own presets cover what Lantern does not: multi-select with `min`, inactive options, `#each` over a map,
  `continue` with captures, a failing capture op, a non-portable transform, an EJS literal, depth-0 lore vs preset
  ties, whitespace-only sources, overrides with empty output, standalone vs `~`.
- `test/mors-preset/*.test.ts`. Test runs one `bun test` process at a time with `TMPDIR=$HOME/.cache`. Existing test
  suites must stay green and existing fixtures byte-identical.

## D-281. Feedback file

`feedback/preset-v0-notes.md` at the repo root (the brief asks for that path; `.notes/` keeps the lead's notes).
Sections: A. disagreements with the golden; B. disagreements with the sketch (bugs in either); C. ambiguities with
proposed wording (spec section, readings, rp-core's choice); D. hard/slow/unclear to implement, guesses; E. the
proposed conformance input format (D-277); F. the trace shape for Trace 0.3 (D-278); G. the state level and what S2
in sessions needs (D-274); H. phases done / partly / not started. Item style as `.notes/trace-v0-feedback.md`:
"**C12. Title.**" then *What / Where / Proposed / rp-core now*. The second reading of the scouts
(spec-vs-sketch B1–B66, sketch bugs 1–21, Lantern D1–D6 and A1–A10) is the seed list; every item is re-checked
against rp-core's own behaviour before it goes in.

## D-282. Docs

USER-GUIDE: a section "MORS presets (draft standard)" (what works, `preset check/run/test`, the case format in
brief, the state level, what is not done) and command-reference rows. ARCHITECTURE (Russian): revision 22, a §10.x
for the module, decisions D-269…D-282 as one table row plus entries, question 31, test-count paragraph. Neutral
wording about engines.

## Acceptance

1. Each phase ends in a green targeted run (tsc + the touched test dirs) and its own commit on `mors-preset-v0`;
   the last commit has a green full suite (known load-sensitive timing tests rerun alone).
2. The vendored schema's hash is pinned; the src copy is byte-identical to it.
3. The schema interpreter and ajv agree on the whole corpus.
4. The Logic table covers every function, operator, tag and limit, and the SplitMix64 vectors.
5. Lantern: messages, block decisions, staged write `visits: 3`, staged pick `barkeep_name_for_user: friend`, 2 draws,
   state after, stored and display text equal the golden; every other difference is a feedback item.
6. Existing preset formats and fixtures unchanged (their tests green, no fixture diff).
7. No private or community preset anywhere; neutral wording; no evaluation of anything but MORS Logic.
8. `feedback/preset-v0-notes.md` complete per D-281.

## rev2: the revision of 2026-12-23 (D-283…D-289)

Status: lead's rulings for branch `mors-preset-rev2`, 2026-12-23, short form. In ARCHITECTURE: revision 23,
D-283…D-289, question 32. The feedback is `feedback/preset-0.1-rev2-notes.md`.

- **D-283. The rule.** Explicit text of the new spec (MORS 7d8c3aa) wins, even where it contradicts another sentence
  or looks like an oversight; where two explicit sentences contradict each other or the text is silent, rp-core
  keeps its behaviour as a labelled "rp-core reading" and the feedback reports it. Every item with status
  change_needed is built (the brief's 20 rows and 16 more). Out of scope: the §6.3 follow-up of MORS 01fa16b and the
  session integration.
- **D-284. Vendoring.** `test/fixtures/mors/` mirrors MORS paths (spec, schema, Lantern, tests/FORMAT.md,
  tests/README.md, tests/preset/**, LICENSE.md, LICENSES/); `VENDOR.md` with upstream, commit, date, licence map,
  every file + sha256 and a "Local changes" section; `tools/vendor-mors.ts` copies with `git show <commit>:<path>`;
  `vendor.test.ts` re-hashes every file and checks the src schema copy `src/mors/preset/schema-0.1.json`. Retired:
  `test/fixtures/standards/preset-*`, `test/fixtures/mors-preset/`, `lantern-golden.test.ts`.
- **D-285. KNOWN_STALE.** `KNOWN_STALE` (Logic rows) and `KNOWN` (case pointers) list vendored expectations a
  revision made stale, each with its decision id; state `stale` must fail. Emptied when the regenerated tests were
  re-vendored from MORS `tests-rev2` (2cee7fb); the mechanism stays.
- **D-286. W7.** §12 reserved member names at any depth (native and extensions included) → `preset.invalid`,
  `data.check: "reserved_name"`, error; values never checked. §13 profiles derived in load (`LoadedPreset.profiles`,
  literal set, order Core, Logic, State, Transforms), printed in the `preset check` stderr summary; `--json`
  unchanged; no diagnostic when a declared `requires.profiles` differs. *Superseded by D-295 (rev3):* no reserved-name
  check in placement-switch `cases` keys or inside a variable's `default`; profiles cumulative, `evaluate: "normal"`
  does not count, `preset.profiles` warning.
- **D-287. New codes.** `transform.error` (warning; runner statuses ok | timed_out | too_large | error; the output cap
  stays `transform.timeout`); `state.replay` (warning; message id, pointer into the history, data {part, op,
  reason}).
- **D-288. Readings.** As written: `d6` = `1d6`; `\u{…}` 1–6 digits; `as: bool` truthiness; `get` on a list → null +
  logic.type, default unused; keep_empty wrapper over an empty source → empty message, content not evaluated; history
  block `trimmed`. Kept: history block exempt from source_empty; invalid history block counts as absent; indexing
  null silent; a non-finite numeric string is not numeric; min/max spread one list; bare `opt` legal, `opt[x]` a load
  error at the `[`; non-integer → reason `range`; postfix after a number, string, true, false or null literal →
  logic.parse at the `.`/`[` (a list literal keeps postfix, as the grammar says; the first ruling also named list
  literals, which the text does not); load-error positions at the first character of the offending token; a case's
  `state` is the state before the first history message; with `includes_prefill` the prefill is removed from the
  reply's start first.
  *Superseded by rev3 (D-295, D-296):* `as: bool` is the fixed list (N-9.4-2); a bare `opt` in an option `when` is a
  load error (W2-3); only valid transforms count for `requires.transforms` (W2-34).
- **D-289. Fixtures, feedback, docs.** Stale expectations regenerated from the text (two independent hand
  derivations, then compared with rp-core) on MORS branch `tests-rev2` (2cee7fb; not pushed yet), vendored into
  rp-core; readings kept only where an expectation still rests on one. Feedback `feedback/preset-0.1-rev2-notes.md`
  (A–F); one pointer line on top of `feedback/preset-v0-notes.md`. USER-GUIDE and ARCHITECTURE follow the new
  behaviour.
  After review: MORS `ac777de` on `tests-rev2` (portable `matches()` rows, Logic readings, toll-depth-blocks and
  ledger-resume cases; 14 cases, 583 rows), re-vendored; rp-core fixes for `continue` state (declared vars, the
  target's manual commits) and for `matches()` portability in option and capture `when`; notes section G.

## rev3: Preset 0.1 revision 3 (D-294…D-299)

Status: lead's rulings for branch `mors-preset-rev3`, 2026-12-23, short form. Target MORS `main` `ca59428` (spec
sha256 `0c803aa7…`, schema `ae336348…`). In ARCHITECTURE: revision 25, D-294…D-299, question 34. The feedback is
`feedback/preset-0.1-rev3-notes.md`; readings are labelled `R3-n` in code and tests.

- **D-294. The rule and the scope.** Explicit text wins; where it is silent or contradictory, rp-core takes a
  labelled reading (code comment + test + feedback item) and fixtures sidestep the point or carry a `reading`. All 14
  rows of the brief's table are built. Outside the table, a changed sentence that differs from rp-core is a spec
  problem to report, except where it is rp-core's own earlier proposal that the editors adopted and rp-core never
  built: D-1 (template keys 1–64), D-2 (dice `|M| ≤ 1000`), D-3 (`null in map` silent false), D-8 (comment tags as
  nothing in the portable rules) are implemented and reported. Reported only: D-4 (nesting count; the vendored
  long-chain row rests on rp-core's way), D-5 (size of the output form), D-6 (history-override SHOULD-warn, no code),
  D-7 (empty `find` after interpolation), D-9 (Annex B splitter), D-10 (depth diagnostic count at load), `merge` with
  a `null` source, the RE2 nested-repeat product.
- **D-295. Options, profiles, reserved names.** W2-3: a bare `opt` in an option `when` is `logic.parse`
  (`bare_option_root`) at the token after `opt` or the end of input, one per occurrence; other contexts keep bare `opt`
  (R3-1). W2-37: `evaluate: "normal"` does not count; any read or write of `chat` is State; derived set cumulative
  (State brings Logic, Core always); units count valid or not (R3-2); a declared `requires.profiles` is compared as
  written; one `preset.profiles` warning at `/requires/profiles`, informative `data.missing` (R3-3). W2-36: no
  reserved-name check for keys of `/blocks/<i>/placement/cases` or inside `/variables/<i>/default` (exact pointers);
  an invalid switch keeps the exemption (R3-4).
- **D-296. Regex and captures.** N-7.5-4: `matches()` refuses a braced number above 1,000 (leading zeros ignored;
  literal `logic.parse` at the literal, computed `false` + `logic.type`); transforms keep 1,000,000. W2-26/27: tags in
  `find` only where an atom may, judged by the `u` syntax (R3-5), comments included (R3-6), leftmost `{{` of a brace
  run (R3-7); `logic.parse` at the tag's `{{`, one per mistake; such a transform is invalid, so it gets no
  `transform.not_portable` (reading R3-17; §10.4's letter reports every failing transform) and does not count for
  `requires`. W2-29: `\p`, `\P`, `\u{…}` without own `u` fail the
  portable checks, list exhaustive (R3-8); `matches()`'s implicit `u` counts (R3-9). W2-32: a group of one
  unquantified broad atom (nested such groups included) under an unbounded quantifier is broad (R3-10). W2-34: only
  valid transforms count for `requires.transforms: "portable"`; the requires-level report stays separate (R3-11).
  W2-18: one budget per capture; timeout or runner failure → `capture.error` only, `{capture, reason}`
  (`timeout`/`regex_error`), commit and reprocess. N-9.4-2: `as: "bool"` list, trim + ASCII lowercase, else fails
  with `not_bool` (R3-12), on set, push, remove. N-9.4-4: re-vendored schema (no `as` on `append`), `CaptureOp`
  split; schema-invalid file refused whole (R3-13). W2-17: reasons from §9.4 (`not_a_map`, `path`, `not_numeric`,
  `json`), `capture` in every `capture.error` data. W2-20 a: continue snapshot = baseline + template part + picks +
  the target's manual commits, also without a commit; a failing manual commit skipped whole with `state.replay`,
  reported by each stage that replays it (R3-16); the continue's captures still start from baseline + template part.
- **D-297. Normative `data`.** `preset.invalid` `data.check` from §14 (`number_range`, `regex_pattern`; not JSON / not a
  preset → `schema`, R3-14); overlapping checks keep one report, renamed. `logic.limit` carries `data.limit`
  everywhere (transform tag over 1 MiB: `size`, R3-15). `NORMATIVE_DATA` in diagnostics.ts; the case runner and the
  Logic table runner compare only the normative members of a listed `data`. Case runner after reconciliation: `pos`
  compared on line and col; a refused preset is a result (`CaseRun.refused`, only `diagnostics` expected); further
  `schema` diagnostics of a refused preset are not extra when the case lists a `schema` item.
- **D-298. Vendoring and fixtures.** Spec, schema and `tests/**` from `ca59428` in one run; the new and changed
  fixture files from MORS `tests-rev3` `3c7934f` with per-file `--at`; KNOWN_STALE and KNOWN empty. Fixtures on MORS
  `tests-rev3` (from `ca59428`, not pushed): FORMAT proposals `8bc173e` (load errors compare listed normative `data`;
  schema-diagnostic count), fixtures `3c7934f` (28 new cases, 11 changed, 42 Logic rows, 583 → 625). Expectations
  derived from the text twice and independently, then compared with rp-core; disagreements settled by the text.
  `\p{L}` without `u` and `as: "bool"` values are cases (FORMAT has no row kind).
- **D-299. Lore/Trace follow-ups, feedback, docs.** Native lore policy matcher exactly `native:sillybunny@3021edcae`
  (folder `tests/lore/native/sillybunny/`, KNOWN key `sillybunny-wi-keys-01`); rp-core's `TRACE_POLICY` the same
  string; Trace stays unvendored (*superseded by D-304, rev4: Trace 0.2 is vendored*). Feedback `feedback/preset-0.1-rev3-notes.md` (A table rows, B out-of-table, C
  readings and problems `P3-n`, D fixtures, E Lore/Trace) and a dated section H in `feedback/lore-0.1-notes.md`
  (rename; the `matches()` rules reach Lore regex triggers). ARCHITECTURE revision 25; USER-GUIDE follows the new
  behaviour.

Revision 4 of Preset 0.1 (with Lore 0.1 revision 2 and Trace 0.2 revision 2) is in `.notes/mors-rev4-decisions.md`
(D-300…D-305); it settles every R3-n reading above and builds D-5, D-6, D-7, D-10, D-11 and the RE2 product.
