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
- `x in y` with `y` not a list, map or string → `false` + `logic.type`; `null in 'abc'` → `false`.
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
  zero total, `randint` with `lo > hi` or non-integers, `roll` with bad notation or N > 100 / S > 1000.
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
  `option.invalid_selection` (not reported for an inactive option).
- Defaults: toggle `false`, text `""`, number `minimum` if declared else `0` (rp-core reading).
- Block toggles are options with the block's id (§4.4).

Assembly (§5, §6, §8):
- Run decision before any evaluation (§5.1); reasons `generation_type`, `toggle_off`, `when_false`.
- Passes early → normal → late, document order inside a pass; layout in document order.
- Empty: output trimmed, empty → no message (`empty`), unless `keep_empty`.
- Wrappers (block with source **and** content): source text `""` → skipped without evaluating content
  (`source_empty`). Taken literally: only the empty string is empty; whitespace-only is not. A source block
  **without** content whose text is empty is `empty` (§5.2), not `source_empty` — the golden says `source_empty`
  for `lore_after`: record as a disagreement, text supports `empty`.
- Overrides (§5.3): apply to every block that runs and whose evaluation completed (also when its output is empty or
  its wrapper source was empty — rp-core reading; the sketch skips `source_empty`: record). "Non-empty card field" =
  length > 0. The card field gets name substitution, then every exact `{{original}}` is replaced by the block's
  output (never re-substituted), then trimmed and checked by §5.2. Trace `override_applied`; `override_blocked`
  when the case's engine settings turn overrides off.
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
- No history block at all → depth insertions at the end of the sequence (literal, even after a trailing prefill) +
  `block.depth_without_history`. A history block that does not run → insertions where it stands (rp-core reading).
- Lore anchors (§6.3): an anchor with no lore source in the preset falls back to `after_character`, then to
  `before_character`, then the entries are dropped; `lore.unbound_anchor` each time.
- Unknown channel → empty text + `source.unknown_channel` (info).
- Prefill: a trailing assistant message. The canonical list is never changed for `model.prefill = false`;
  `assembly.prefill_unsupported` is the adapter's, so the case runner reports it only when the case says the model
  has no prefill and the list ends with an assistant message.
- Generation types (§8.2): `regenerate`/`swipe`/`continue` exclude the target message from history; the snapshot is
  its baseline. For `continue`, the partial text of the target is appended after layout as a trailing assistant
  message (rp-core reading; the text says only that history excludes it).
- Budget (§8.3) if time allows, with a pluggable token counter (cases use `codepoints/4` rounded up; the CLI uses
  rp-core's tokenizer). Removals are listed in the result.

## D-274. State, captures, commits

- Pure functions only tonight: `snapshot(preset, history)` = declared defaults, then each history message's commit
  in path order (§9.6); `commit(...)` from an assembly's staged writes and a reply. Chat variables are JSON values;
  picks live in a separate reserved map (`picks`), not visible as `chat.*`.
- Commit shape: `{ template: Op[], picks: {key: value}, captures: Op[] | null, capture_error?: {...} }`, ordered
  (template writes in evaluation order, then capture ops in §9.4 order). `state_after` includes picks.
- Staged writes and picks are discarded for `quiet` and `impersonate` and when the reply is not `completed`.
- Captures (§9.4) as written: same raw `R` for all, document order, matches in text order, ops in order on a working
  copy (snapshot + staged), atomic, then strip the union of ranges of `strip: true` captures **even if the ops
  failed** (step 4 is unconditional: record), then tidy **only when something was removed**: trailing spaces/tabs
  removed on lines that contained a removed range, runs of three or more line breaks → two, trim; then `stored`
  transforms.
- Op semantics (rp-core reading; §9.2 vs §9.4 reconciled): a declared-type mismatch only warns (`logic.type`); an op
  **fails** only when it is impossible: `push`/`remove`/`pop`/`shift` on a non-list (null counts as an empty list),
  `add` with non-numeric operands, `append` to a non-string (null counts as ""), `as` conversion failure (`number`:
  numeric string; `bool`: `true`/`false`/`1`/`0`, ASCII case-insensitive; `json`: must parse), `merge` of
  non-objects, a failed or invalid `patch`, a non-map intermediate in a nested `var`. `unset` sets `null`.
  `pop`/`shift` on an empty list do nothing. `merge` is a deep merge of objects; lists of objects with `key` merge
  by that key, other lists are replaced. `patch` is RFC 6902 in full (add, remove, replace, move, copy, test).
- Capture templates: `$0`, `$1`…`$99` (ECMAScript rule: `$10` with one group is `$1` + `"0"`), `$<name>` (unknown
  group → `""`), `$$`; nothing else.
- Zero-length matches advance by one code point (`u`) or one code unit, as ECMAScript global matching.
- `continue`: taken literally (§8.2, §9.4, §9.5): the continue assembly starts from the message's baseline, captures
  re-run over the raw original plus the raw continuation, and the new commit **replaces** the message's commit. This
  can lose template writes of the original assembly (a block not run on `continue`): show it in a fixture and
  propose wording.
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
  is a load error (rp-core reading).
- **Time budget**: every transform and capture runs in a **long-lived child process** (`Bun.spawn` of
  `process.execPath` on `regex/child.ts`, IPC), one job = one message's pipeline for one effect (or all captures of
  one reply). The parent arms a timer per job; on expiry it kills the child (SIGKILL), respawns lazily, and re-runs
  the job step by step to find the step that timed out; that step is skipped with `transform.timeout` (captures: the
  whole capture set fails, `capture.error` + `transform.timeout`, nothing stripped). Budget default 100 ms per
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
