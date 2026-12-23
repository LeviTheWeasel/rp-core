# `rp-core explain` decisions (the lead's design note; authoritative for the build)

The lead, 2026-12-22. `rp-core explain` prints, for every entry of every bound lorebook on every requested turn,
whether the entry reached the model and, if not, where and why it stopped, as an **Open Lorebook trace v0**
document (`--json`) or as a human view. rp-core is the trace format's reference implementation, so where rp-core
cannot express something or the draft looks wrong, we write it down in `.notes/trace-v0-feedback.md` instead of
bending the output. These decisions become D-245…D-256 in ARCHITECTURE.md (question 29).

Inputs read for this note: the task brief and the trace v0 draft (spec, schema, worked example), and five code maps
of the lore engine, placement, preview, the ST chat import and the tests (working notes, not tracked).
The schema is vendored byte-identical at `test/fixtures/standards/trace-v0.schema.json`
(sha256 `257e41cd94431785c13155932b7c0e36850e63faecd705cc0b8f15db6dc7755b`). It is not AGPL: its licence is still
being decided upstream, so it carries no header and nothing in `src/` imports it.

## A. Decisions

**D-245. Scope.** One verb, two modes, one optional RPC method:
1. session mode, `run.mode = "recorded"`: `rp-core explain <session> [--turn <id> | --all] [--entry <book:id>]
   [--json] [--with-text]`;
2. file mode, `run.mode = "replayed"`: `rp-core explain --card <file|id> [--lore <file|id> ...] [--persona <file>]
   [--preset <file|id>] --chat <st-chat.jsonl> [--turn N | --all] [--entry book:id] [--seed N] [--window N]
   [--json] [--with-text]`;
3. `--stdio` method `lore/explain` with the session-mode parameters (D-256).
Not in scope: the `portable` policy, `--compare`, `policy_notes`, the lorebook format itself, a web viewer, any change
to how lore is evaluated. An engine bug found on the way is written down and fixed in a separate change.

**D-246. Reporting-only engine fields.** The schema needs facts the engine computes but drops. Add them to the
explain output only; nothing that decides what is sent changes, and the golden and engine tests must pass unchanged.
- `LoreVerdict.via?: LoreFireReason` — set on a skipped verdict that passed match (`chance`, `group-lost`,
  `budget-cut`): how it triggered (`constant`, `key`, `secondary`, `sticky`, `recursion`). For a fired verdict `via`
  equals `why`. Not set when the entry stopped at eligibility or match.
- `LoreVerdict.detail.group?: { name: string; winner?: { book: string; id: string } }` on `group-lost` (the group it
  lost, and the entry that won it, when one did). An entry in several groups reports the group that decided its fate.
- `LoreRunResult.passes?: number` with explain: the number of scan loops that ran (1 = no recursion).
These are additive fields on contract types; their tests sit next to the engine's explain tests.

**D-247. Placement and delivery records.** `placeLore` keeps texts only. Add, explain only:
- `placeLoreRefs(fired)` in `src/lore/place.ts` (new function, same sort as `placeLore`, the existing signature
  untouched): the refs `{book, id}` of each bucket in join order; empty texts skipped exactly as `placeLore` skips
  them. `examples_before` is re-sorted in `assemble/lore.ts`; the refs follow the same re-sort.
- A destination log built during assembly: one record per place a bucket's joined text lands in, `{ at: Anchor
  (trace v0 shape), src: <assembled message src>, refs: Ref[], text: string }`. A bucket used in two places (an outlet
  named twice, `{{lore::before}}` in two blocks) gives two records. Only the layout that is sent is logged.
- `Delivery.message`: the index into rp-core's shaped message list (= `trace.blocks` index), found by the
  destination's `src` among the shaped srcs split on `+`. Omitted (with diagnostic `delivery.message_unknown`) when
  the src is not found exactly once, and for a prefill destination. This is rp-core's message list, which an adapter
  may lift into a provider `system` field: feedback.
- `Delivery.units`: the budget units of the bucket's joined lore text (`'\n'`-joined entry texts, without wi_format
  wrappers, example headers or the author's note text). Deliveries are ordered by `message`, then template order.
- Anchors: before/after → `before_character`/`after_character`; examples_before/after →
  `before_examples`/`after_examples`; note_before/after → `author_note_top`/`author_note_bottom` (+ the note's depth
  and role); `{depth, role}` → `at_depth` (+ normalised depth, role default system); `{outlet}` → `named` (+ trimmed
  outlet); top/bottom/recap (RoleCall/Compendium positions, never ST) → `other` + feedback.
- Depth entries are one message each (D-47), so one delivery each: deviation `placement.depth_unmerged`.
The log rides on `AssembleResult` / the build-request result / `PreviewResult` under explain, like `loreUse`.

**D-248. Mapping (normative).** One exhaustive `switch` over `LoreFireReason | LoreSkipReason` with a `never` check
(`src/explain/map.ts`), so a new engine reason fails to compile until mapped:
- fired: `via = why`; `result = "delivered"` with `placement {requested, status:"bound", delivery}`, or
  `"fired_empty"` (`placement.status "empty"`) when its expanded text is `''`, or stopped at `placement` when its
  label is in the turn's unsent set: `{{outlet::…}}` → `unbound_outlet`, `{{lore::…}}` → `unbound_slot`,
  `placement.status "unbound"`.
- `disabled`/`delay`/`cooldown` → `eligibility` + same reason; `detail.remaining` → `timers.delay_left` /
  `cooldown_left`; a sticky fire's `remaining` → `timers.sticky_left`.
- `no-key-match` → `match` + `no_key_match`, or `recursion_limit` when `detail.recursionLimit`; `secondary-logic`,
  `regex-error` (+ `regex_errors`), `exclude-recursion` → `match` + snake_case.
- `chance` → `selection` + `chance`, `roll {value: rolled, needed}` only when `rolled` is present (probability 0
  rolls nothing); `group-lost` → `selection` + `group_lost` + `group`.
- `budget-cut` → `admission` + `budget_cut`, or `budget_overflowed` when `detail.overflowed`; `cost {units: cost ??
  tokens, left}`.
- `matched_keys` = `matched`; `pass` = `loop` (for `recursion_limit`, the loop that would have woken it).
- reasons rp-core never produces (`window`, `generation_type`, `character_filter`, `greeting`,
  `manual_not_requested`, `unsupported_condition`, `disallowed_role`; via `regex`, `tag`, `semantic`, `manual`) are
  listed in the feedback file. A `/re/` key match stays `via: key` (rp-core does not tell them apart).

**D-249. Bindings and complete accounting.** `ref.binding` = the lore source key: `@persona`, `@card`, `@notes`, or
the session book's library id (file mode: `canonicalId(book name)` with a numeric suffix on collision, as an import
would give). `ref.entry` = `LoreEntry.id`. Books in source order (persona, card, notes, session books in config
order), entries in book order — the order `runLore` already returns verdicts in. Scope: `@card` card, `@persona`
persona, `@notes` other (and no `entries` count: notes change per turn), library books session. `revision` = rp-core's
16-hex book hash; `digest` is not set (sha256 is not what rp-core keeps: feedback).
Entries the Compendium takes out before lore runs (typed entries, D-142) get no decision: diagnostic
`accounting.compendium_routed` (warning, once per turn, count in the message), and feedback for a stage or reason.
File mode runs with the Compendium off, so all its entries are lore.

**D-250. Recorded mode reads, never opens.** Session mode does not open the session (no lock, no recovery, no write):
it reads the journal like `turnId()` does, folds the view at each answer's parent and rebuilds that answer's request
read-only with the answer's stored seed and time, its path's stored fires, and today's config, preset, books and
narrator caps — the same inputs `session.preview({turn, explain:true})` uses, factored into a shared read-only
function, so both give equal verdicts (a test checks it). Works while a chat or TUI holds the session.
- Answers: assistant answers on the active path with `gen.kind = "model"` and a stored trace. `--turn <id>` resolves
  like `preview --turn`; default = the head's latest answer; `--all` = all such answers, oldest first.
- Generation: reply → `normal`, swipe → `swipe`. A continue's own scan cannot be rebuilt: such an answer and an
  answer without a trace (imported) are refused for `--turn` (`not_found`, exit 5) and skipped by `--all` with a
  stderr notice naming each.
- Drift: the recomputed delivered set vs the stored `trace.lore.fired` minus `unsent` (from that message's own trace
  row, not `latestTrace`); different → diagnostic `trace.inputs_changed` (warning) naming added and missing refs, and
  the recomputed decisions are still printed.
- `run.seed = "0"`: a recorded run has no run seed; each turn carries its stored u32 seed (feedback).

**D-251. Replayed mode: files in, nothing written.** File mode reads the card, books, persona and preset with pure
converters (`readCard`, `worldInfoToLoreBook`, `characterBookToLoreBook`, `readCompendium`, `stPresetToPreset`,
`validatePersona`) or read-only library lookups for ids; `importFile` is split into a non-writing `readImportFile` it
calls. The chat comes from `parseStChat`. Nothing is created under the home (`Engine.open`, session logs and the
library are not touched). Each assistant answer on the active path is replayed by `buildRequest` over a view folded at
its parent, with `fires` = the simulated fires of earlier turns: after turn k, the turn's `traceForSent(...).lore.fired`
(unsent outlet entries included, cut entries not — what a live turn commits) is appended.
- `--turn N`: `Turn.index`, the 0-based position on the active path of an assistant answer; a greeting or a user
  message is refused (`not_found`). Default: the last answer. `--all`: every answer, oldest first. Greetings are not
  turns.
- Seeds: ST chats have none. Turn seed = splitmix32 of (`--seed`, default 0, and the turn index), a u32;
  `run.seed` = `--seed`; diagnostic `replay.simulated_seed` (info) on the first turn.
- Time: the message's `send_date` when parseable, else the run's fixed epoch; time zone UTC.
- Window: `--window N`, else the preset's max context, else the engine's default; token correction factor 1 (raw
  o200k; there are no samples to learn from). Both go into `run.settings` (`window`, `token_scale`).
- `generation`: `normal` for every replayed answer.
- A turn whose request cannot be built (`context_length_exceeded`, `assemble_failed`) still appears, with no
  decisions it cannot make honestly: it is skipped with a stderr notice (feedback: the schema has no turn-level
  failure).

**D-252. Output.** `producer = {name: "rp-core", version: <package.json version>, policy:
"native:sillybunny@3021edcae", deviations: [...]}` (until 2026-12-23 `native:sillytavern@sillybunny-3021edcae`; renamed
to the MORS editors' name for the build, MORS ca59428); no `policy_notes`, no `capabilities`.
`run.cost = {method: "tokenizer", tokenizer: "o200k"}`; budget numbers are rp-core's budget units (o200k × the turn's
token correction, D-50), and `run.settings.token_scale` says which factor applied (recorded: the factor in force
when explaining; feedback). `run.settings` also carries `scan_depth`, `include_names`, `budget`, `recursion`,
`max_recursion` as resolved. `run.includes_text` = `--with-text`.
- `--json` prints one trace document in canonical form (spec §4: keys sorted by code point, no whitespace, shortest
  numbers, `roll.value` rounded to 10 decimals) and a newline. Determinism: same inputs and seed → identical bytes.
- Without `--json`: the per-turn view of spec §5 (one line per decision: ✅/❌/⚠️, ref, how it fired or why it
  stopped, anchor, units), and with `--all` the timeline; `--entry book:id` prints that entry's history across the
  turns instead. Output contract as `preview`: product on stdout, notices on stderr, a refusal is one JSON refusal line
  and exit 5 (`--json` prints `{"ok":false,...}` on stdout as preview does). Secrets are redacted as in preview.
- Privacy: entry text only with `--with-text` (`text` on delivered and fired-empty decisions, and in human mode). The
  text of an unsent or unbound entry is never printed without `--with-text`.

**D-253. Deviations.** `producer.deviations` lists the stable ids in `docs/LORE-DEVIATIONS.md` that are still true
in the code; the file also lists retired ids (fixed deviations) so ids are never reused. The brief's sample ids
`placement.tie_order`, `budget.ignore_budget_text`, `timers.cooldown_start` and `timers.hidden_messages` are fixed in
rp-core and are listed as retired, not claimed (feedback: the worked example claims them).

**D-254. Schema validation in tests.** `ajv` 8 (MIT) as a devDependency, draft 2020-12 (`ajv/dist/2020`), strict
mode off for the vendored schema's `if/then` without `type`. Test-only; nothing in `src/` imports it.

**D-255. Golden cases.** The ST golden cases end on a pending user message, so the turn they test is the next reply
(no assistant message to point `--turn` at). Their test drives the shared explain core on the pending turn (as
`preview` does for a draft) and checks that every delivery's joined text occurs in the expected request message it
names (after the same normalisation `st-golden.test.ts` applies), and that delivered refs equal the entries whose
text the expected request carries.

**D-256. `--stdio` method `lore/explain`.** Params `{sessionId, turnId?, all?, entry?, withText?}`, result the trace
document (object, not canonical text). Uses the read-only path of D-250 on the connection's open session. The
protocol schema is regenerated with the method; the redaction applied to events is applied to this result.

## B. Module contracts (build to these)

- `src/lore/engine.ts`: D-246 fields. No behaviour change.
- `src/lore/place.ts`: `export function placeLoreRefs(fired: readonly LoreHit[]): LorePlacementRefs` with the same
  bucket shape as `LorePlacement` but `{book, id}[]` instead of `string[]` (depth: `{book, id, depth, role}`).
- `src/prompt/assemble*.ts`, `src/engine/request.ts`, `src/engine/session.ts`: under explain, return
  `loreDestinations: LoreDestination[]` (`{ at: TraceAnchor; src: string; refs: {book,id}[]; text: string }`),
  passed through to `PreviewResult`.
- `src/explain/types.ts`: the trace v0 TypeScript types (spec §2), `TraceAnchor`.
- `src/explain/map.ts`: the exhaustive mapping (D-248) and anchors (D-247).
- `src/explain/build.ts`: `buildTraceTurn(input) → TraceTurn` from {verdicts, passes, fired order, unsent, destinations,
  shaped srcs, stored delivered set?, sources/books, seed, index, chatLength, generation, withText}; and
  `buildTrace(producer, run, turns)`.
- `src/explain/canonical.ts`: canonical JSON (spec §4).
- `src/explain/replay.ts`: read-only inputs and the per-turn rebuild for both modes (D-250, D-251).
- `src/cli/explain.ts` + `src/cli/explain-render.ts`: the verb, flags, output contract and human views.
- `docs/LORE-DEVIATIONS.md`, `.notes/trace-v0-feedback.md`, `docs/USER-GUIDE.md` section, ARCHITECTURE D-245…D-256.
