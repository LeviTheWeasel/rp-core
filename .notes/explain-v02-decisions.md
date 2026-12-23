# `rp-core explain` → MORS Trace 0.2 and the creator's report (the lead's design note; authoritative)

The lead, 2026-12-22. Two parts:
1. `explain` emits **MORS Trace 0.2**, the version the upstream draft became after taking in almost all of
   `.notes/trace-v0-feedback.md` (items A1–D5).
2. The human output becomes a **report a card creator can read**.

The first real run, over a long private chat, printed thousands of lines, most of them wider than 100 columns, and
the closing grid of symbols was many times wider than any terminal. Its reader called it "not clear, especially the
timeline".

These decisions become D-257…D-268 in ARCHITECTURE.md, revision 21, question 30. They extend D-245…D-256
(`.notes/explain-decisions.md`, which stays as history). Where this note and the old one disagree, this one wins.

Inputs read for this note: the task brief, the 0.2 spec, schema and worked example, the upstream triage of our
feedback, and four code maps (what 0.2 changes in the emitted document; the engine side; load notices and the
chat's source; the human view). The maps are working notes and are not tracked.

**Privacy, first.** The private chat, card, preset and book exist only outside the repo. They are used to look at
behaviour and to show the result to the user. They are **never** committed in any form, and their titles, keys,
numbers or text never appear anywhere tracked: not as fixtures, goldens, doc examples, test names or feedback
items. Tests use made-up books; the long-chat acceptance test uses a fixture the test generates. Tracked text calls
that run "the first real run" and names nobody.

## A. Decisions

**D-257. Emit 0.2 only.**
- `version: "0.2"`.
- The vendored schema at `test/fixtures/standards/trace-v0.schema.json` is replaced byte-identically (sha256
  `1d2068aff4c5fea1d1c556ca704ecc53fe7b1dc73407d7576fd2ad48d96dc5ec`), and the hash pin in
  `test/explain/schema.test.ts` follows. `trace-harbor-town.json` is replaced by the 0.2 example.
- There is no 0.1 output and no upgrade path, because nothing was published.
- Tests that pinned 0.1 specifics change with it. For example, `md5:abc` is a valid digest pattern in 0.2.

**D-258. The stopgaps become 0.2 fields.**

| Today | 0.2 |
|---|---|
| `extensions["rp-core"].skipped`, stderr-only skips under `--all` | `turns[]` with `status: "unavailable"`, empty `entries`/`deliveries`, a diagnostic (D-263) |
| `delivered` with no delivery + `delivery.missing` | `stopped` / `placement` / `dropped`, `placement.status: "dropped"`; `delivery.missing` is gone |
| `accounting.compendium_routed`, routed entries missing | one decision per routed entry: `eligibility` + `routed`, book order. A routed entry that is switched off is `disabled`. Library arcs routed to `{{recap}}` are `routed` too. `run.books[].entries` counts the whole book. No deliveries for routed entries. |
| one entry in two deliveries | `placement.deliveries` (all, in delivery order); `placement.delivery` = the first |
| `extensions["rp-core"].entry` | `run.filter: {refs: [ref]}` |
| shadowed book left out + `accounting.book_shadowed` | the shadowed book is listed in `run.books` with `shadowed_by: <binding read instead>`, has no decisions, and keeps the diagnostic |
| `run.settings.token_scale`, `token_scale_by_turn` | `run.cost.scale` (always emitted, 1 in replays) and `turn.cost_scale` on turns whose factor differs from it |
| `run.settings.scan_depth_by_book`, `recursion_by_book`, and the scalar `scan_depth`/`recursion` | `run.books[].settings: {scan_depth, recursion}` on every book read; not in `run.settings` |
| `run.settings.budget_by_turn` | gone (`turn.budget.limit` carries it); `run.settings.budget` = the newest ok turn's limit |
| prefill text: `message` omitted + `delivery.message_unknown` info | `Delivery.in: "prefill"`, no `message`, no diagnostic. `delivery.message_unknown` stays only for a real failure to find the message (warning). |
| recorded mode `run.seed: "0"` | `run.seed` absent in recorded mode |
| top / bottom / recap places mapped to `other` | `prompt_top`, `prompt_bottom`; the recap slot and other rp-core-only places stay `other` with `label` (`"recap"`, …). A blank outlet stays `other` with no label (spec §1). `before_chat` is used where rp-core has such a place (the map's table decides) |
| roll value rounded to 10 decimals in canonical.ts | truncated toward zero in the emitted document (D-260) |

Also new:
- `turn.message_count` = the number of messages in the producer's own list.
- `turn.mode` is never emitted, because rp-core never mixes modes.
- `trace.inputs_changed` gains `data.cause`, an array of strings from `preset`, `book:<binding>`, `window`,
  `history`, `model`. A cause rp-core cannot name stays in the message only.
- `producer.capabilities = ["reason.routed", "via.regex"]`. rp-core reports `via: "regex"` when every key that
  matched an entry is a `/re/` key and none of them is in `regexErrors`; a mixed match stays `key`. This is decided in
  the explain layer; the engine does not change for it.
  *[Superseded in part by D-307 (rev5, Trace 0.2 revision 3 §1): `delay`, `regex_error` and `budget_overflowed` are
  policy-optional now, so `producer.capabilities = ["reason.delay", "reason.routed", "reason.regex_error",
  "reason.budget_overflowed", "via.regex"]`; a guard test checks produced ∩ policy-optional ⊆ claimed ⊆ produced. `regex_errors` is now only on
  `regex_error` stops, patterns between the delimiters without flags (R5-12).]*

**D-259. `woken_by`, the one new engine field (explain only).**
- `LoreVerdict.wokenBy?: {book, id}[]`. When explain is on, the engine keeps the list of entries whose expanded text
  fed the recursion buffer, in acceptance order. For each verdict whose activation was recursion (fired, or stopped
  after match), it matches that verdict's matched keys against each fed text with a separate matcher that exists
  only under explain.
- Keys the chat alone already holds are left out, and so are `not_*` secondary keys. A match that only exists across
  the join of two texts names no one: `wokenBy` is then left out (the schema wants at least one item).
- Nothing that decides what is sent may change. With and without explain, these must stay equal and be tested
  equal: fired, cut, used, `regexErrors`, the verdicts minus `wokenBy`, the `expand()` call sequence, the `count()`
  call sequence, and RNG draws.
- `woken_by` is emitted only with `via: "recursion"`, because the schema forbids it elsewhere. Stops at
  `exclude_recursion` and `recursion_limit` would benefit too; that goes to the 0.3 feedback.

**D-260. Numbers and canonical form.**
- `roll.value` is the exact binary value truncated toward zero to 10 decimals (string truncation of
  `toFixed(100)`, not `Math.trunc(v * 1e10)`, which misreads 0.73). The pass rule was already decided on the unrounded
  value. canonical.ts no longer rounds anything.
- Canonical serialisation is RFC 8785:
  - keys are sorted by UTF-16 code units (JS default sort);
  - numbers and escapes are as today;
  - a lone surrogate throws, which is a producer bug. Strings from books and files have lone surrogates replaced by
    U+FFFD when the document is built, so the throw is never reached from data.
  - Determinism tests compare JCS bytes.

**D-261. Load findings go into `run.diagnostics`, and stderr keeps its exact text.**
- `ImportWarning` gains an optional `data`. `StChat.warnings` becomes `ImportWarning[]`.
- Explain keeps one list of `LoadFinding {text, diagnostic}`: stderr prints `text`, and `run.diagnostics` gets
  `diagnostic`, so the two cannot drift. Codes:
  - book scan settings the policy ignores → `import.book_setting_ignored`, **one per field**, `data: {field,
    value}`. Read from the book's kept extras (`scan_depth`, `recursive_scanning`, …), so recorded mode gets them
    too.
  - unknown field kept in extras → `import.field_kept`, `data: {field}`.
  - unknown macro sent as literal text → `import.unknown_macro`, `data: {macro}`.
  - a RoleCall preset read with RoleCall's rules (`rc_export`, `rc_signs`) → `import.preset_rules`, `data:
    {rules: "rolecall"}`.
  - every other import code → `import.<rp-core code>`; journal notices → `journal.<code>`.
- A session book that was not read (`lorebook_missing`, today silently dropped in session mode) →
  `accounting.book_missing`, warning, `data: {name}`. It is printed on stderr too.
- `data` never holds a file path; messages may name the file as given on the command line.
- RPC `lore/explain` carries the same `run.diagnostics`.

**D-262. Where the chat came from: `run.source`.**

| Input | `run.source` | `replay.policy_differs_from_source` |
|---|---|---|
| file mode, ST JSONL with SillyTavern's own signs (header names `unused`, `chat_metadata.integrity`, `extra.api`/`model`, `gen_started`, `swipe_info`; see the inputs map) | `{engine: "sillytavern", format: "st-chat-jsonl"}` | no |
| file mode, ST JSONL without those signs | `{engine: "unknown", format: "st-chat-jsonl"}` | yes |
| file mode, `--source-engine <name>` (new flag, file mode only) | `{engine: <name>, format}` | unless `<name>` is `sillytavern` |
| file mode, `--chat <story>.rolecall` (new: the RoleCall story export, read with the existing pure reader moved from `src/cli/` into `src/formats/`) | `{engine: "rolecall", version?: appVersion, format: "rolecall-story"}` | yes |
| session (recorded) | `{engine: "rp-core", version, format: "rp-core-journal"}` | no; an imported session adds info `source.imported`, `data: {from}` |

- The warning is run-level, emitted once, and says the trace shows what SillyTavern's rules would send, not what the
  source engine sent.
- A RoleCall story replays its active path. Speakers are named as the story names them. A group story is refused,
  as a group ST chat is.

**D-263. Turns that cannot be built are listed, not skipped.**
- `--all` and `--last` emit them with `status: "unavailable"`, `entries: []`, `deliveries: []` and one diagnostic,
  with `data.code` where useful. The codes:
  - `replay.continue_skipped` (an answer extended with Continue);
  - `turn.not_recorded` (an imported answer with no stored trace);
  - `turn.context_exceeded`;
  - `turn.unbuildable`.
- `--turn` on such an answer still refuses with exit 5, as today. The stderr skip notices stay.
- A wanted turn is never silently missing.

**D-264. Settings.**
- `run.settings = {window, budget, reserve, budget_share, include_names, max_recursion, time_zone, speaker_names,
  chat_author_note, chat_books}`.
  - File mode: `time_zone` is `"UTC"`, `speaker_names` is `"cast"` (as the scan buffer names them), and
    `chat_author_note` and `chat_books` are `false`, because file mode does not read `chat_metadata`. That gap is
    stated, not fixed here.
  - Recorded mode: the system zone and the session's values.
- `run.books[].settings = {scan_depth, recursion}`.
- `run.cost.scale` and `turn.cost_scale` are as in D-258.

**D-265. The human output is a report over the trace document.**

All human views are rendered from a 0.2 trace document alone: `src/explain/report/*.ts`, which imports no engine
module. This is enforced by a test that reads the imports.

1. **Default views.**
   - `--all` or `--last N` → the **book report**.
   - `--turn` or no turn flag → the **turn view**.
   - `--entry book:id` → the **entry view**. `--entry` implies `--all` unless `--turn` is given.
   - `--timeline` adds the timeline after the report, or after the entry view for one row.
2. **The book report**, in order:
   - a header: book names, entry count, answers and range, the rules line, ignored book settings with their values,
     the source line, and one count line for the other load notes;
   - **ROOM**: budget and window share, usual fill (median), the answers where the budget was full and cutting
     (count and the last three), and always-on entries with their share of the budget;
   - **SUGGESTIONS**, labelled as heuristics, not decisions; at most 5, each at most 3 lines, each naming entries and
     tokens at stake:
     - same-keyword pairs: observed matched keys Jaccard ≥ 0.5 and sent together on ≥ 85 % of the answers where
       either was sent;
     - budget pressure, with the entries cut most often and their sizes;
     - the recursion share, with the top wakers from `woken_by`;
     - costly always-on entries (≥ 10 % of the budget, by size only, never by title words);
     - large entries woken by common keys (a key matched on ≥ 60 % of the turns the entry reached match, cost ≥ 5 %
       of the budget), with the special wording for entries that ignore others but have everyday keys;
     - placement stops: the preset never places an outlet;
     - entries never sent.
   - **ENTRIES**: one row per entry; sent `k / n`; the most common reason when not sent. Entries sent on every
     answer with one via fold into one line when the book has more than 15 entries.
   - **CHANGES**: answers whose sent set differs from the previous ok answer, ✓ newly sent and ✗ no longer sent, each
     with one sentence and its numbers.
     - Entries that come and go on more than 10 % of answers are folded into one line at the top.
     - By default only the last 15 changed answers are shown, with a count of the earlier ones and
       `--changes all`.
     - The first ok answer prints "starts with k of n sent".
     - An answer back to each entry's usual state prints "back to the usual set".
   - Thresholds are named constants in one module (`src/explain/report/heuristics.ts`), tested on made-up traces.
3. **The turn view** prints, in order:
   - "Changed since the previous answer" (the human view also rebuilds the previous answer; `--json --turn` stays
     one turn; with `--report`, the previous turn in the document, else a line saying it is not there);
   - Sent (k), each with its sentence, the place in plain words and the size;
   - Not sent (k). More than 8 with the same short reason fold into one line.
   The `#message` index shows only with `--ids`.
4. **The entry view** prints runs of answers with the same outcome class: "t2–t330 sent every reply (the chat
   mentioned «mill») · t332 didn't fit (needs 1 100, 900 left)". One run per line.
5. **The timeline** (`--timeline`) is never wider than the terminal.
   - The name column is at most min(24, 30 % of the width), names cut with ….
   - With one column per answer, one glyph per outcome from the wording module.
   - When answers outnumber the columns, they are bucketed: share glyphs `█ ▆ ▃ ▁ ·`, and `b` when any budget stop
     happened in the bucket. A ruler line and "each column = k answers" go with it.
   - The legend is printed every time, built from the glyphs used, and wrapped to the width.
6. **Width and wording.**
   - Width W = `COLUMNS`, else `stdout.columns`, else 100, minimum 40. Every line is measured with
     `Bun.stringWidth` and kept within W as the last step, so the terminal never wraps a line. Table rows and
     the timeline are cut with …; prose (the header notes, ROOM, suggestions, folds, the sentence after a
     row's columns, CHANGES) wraps at spaces onto indented lines, at most 6 per sentence, and the line
     budget of acceptance 3 counts the wrapped lines. (Amended after the first look at a real run: cut
     suggestions ended mid-word and could not be read.)
   - Glyphs are ✓ ✗ ⚠; no emoji.
   - Colour only when stdout is a TTY and `NO_COLOR` is unset: ✗ red, ⚠ yellow, section heads bold.
   - Every via, reason, result, placement status and anchor has a short phrase and a full sentence in
     `src/explain/words.ts`, the only place words live, so they can be translated later. Its test reads the schema's
     enums and fails when one has no words.
   - Numbers group thousands with a plain space (one shared helper). Percentages are whole numbers ("98 %").
7. **Names.**
   - Names come first: the title, else `«book» #id`. Ids show only with `--ids`.
   - `--no-titles` sets `run.includes_titles: false`, so decisions carry no `title`. The view then names entries by id
     and also hides matched keys, group names and outlet names, because they are as spoilery as titles; the spec gap
     goes to the 0.3 feedback.
   - Entry text appears only with `--with-text`, as today.
8. **New flags.**
   - `--report <trace.json>` is a third input mode, with no engine.
     - It reads only `format: "mors.trace"`, `version: "0.2"`, checked by a small hand-written structural check in
       `src/`. ajv stays test-only.
     - A 0.1 trace or not-a-trace → invalid_params (exit 5); a missing file → not_found.
     - It takes `--turn N` (by `turn.index`), `--all`, `--last N`, `--entry`, `--timeline`, `--ids`, `--no-titles`,
       `--changes all`. With `--json` it re-emits the narrowed document as JCS.
   - `--timeline`, `--ids` and `--changes all` with `--json` → exit 64. `--timeline` with a single turn → 64.
   - `--last N` implies `--all` and narrows `--json` as well; every earlier answer is still replayed for its timers.
     With `--turn` → 64.
   - `--source-engine <name>` is file mode only.
   - Exit codes are otherwise as today.

**D-266. RPC.**
- `lore/explain` returns the 0.2 document: unavailable turns instead of `extensions` skipped, `run.diagnostics`, and
  `run.filter` for `entry`.
- New optional params `last` and `titles` (false = `includes_titles: false`).
- The protocol schema is regenerated.

**D-267. Feedback for 0.3** goes to a new `.notes/trace-v0.2-feedback.md`, in the same format as the 0.1 file, which
stays as history. Seed items:
- standard keys for `run.settings` (window, budget) and `books[].settings` (scan depth, recursion);
- an optional per-book entry catalogue (keys, size), without which the same-keyword and common-key heuristics must
  guess;
- `includes_titles` should also cover matched keys, group names and outlet names;
- `woken_by` on `exclude_recursion` and `recursion_limit` stops;
- roll truncation of the binary value vs its shortest decimal;
- `matched_keys` cannot say whether a key matched in the chat or in another entry;
- the card or character name has no place in the trace;
- whatever the build finds.

**D-268. Docs.**
- USER-GUIDE: the explain section is rewritten around the report, with every example from made-up books, real output.
- STDIO: the `lore/explain` changes.
- ARCHITECTURE: rev 21, D-257…D-268, question 30, the module list, the test table.
- LORE-DEVIATIONS: changes only if an id changes.
- PROVENANCE: nothing is ported. The vendored schema and example keep their undecided licence and no header.

## B. Acceptance (the brief's, made testable)

1. Every `--json` output in both modes validates against the 0.2 schema, including unavailable turns, routed
   decisions, dropped stops, `placement.deliveries`, prefill deliveries, `run.filter` and shadowed books. Each of
   these is produced by a real fixture, not a hand-made document.
2. Determinism: two runs give identical JCS bytes. A different seed gives different bytes.
3. On a generated replay of at least 200 answers over a book of at least 25 entries, the default `--all` output has
   at most 50 lines before `CHANGES`.
4. No output line of any human view is wider than W (tested at W = 60, 100 and 160 via `COLUMNS`). The timeline
   never wraps.
5. Every via, reason, result, placement status and anchor in the vendored schema has words. A new enum value without
   words fails a test.
6. `explain --report trace.json` prints byte-identical human output to the live run that produced `trace.json`, for
   the report, the turn view (when the previous turn is in the document), the entry view and the timeline.
7. `woken_by` parity: as in D-259, plus attribution tests (cross-pass, secondary-only, `not_*` excluded, an entry
   with prevent-recursion is never a waker).
8. Load findings: stderr text unchanged, byte for byte, against today's output on fixture inputs. The same findings
   appear in `run.diagnostics` with the codes of D-261.
9. Privacy: no entry text without `--with-text`. No titles, keys, group names or outlet names with `--no-titles`.
   The repo contains nothing from the private inputs (a grep of their distinctive strings over the tree, run by the
   lead).
10. Show the report on the private chat to the user before calling it done (D-265; acceptance 5 of the brief).
