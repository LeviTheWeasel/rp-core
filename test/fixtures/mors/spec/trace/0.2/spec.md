# MORS Trace 0.2 — draft

Status: **draft**, 2026-12-22, superseded by [MORS Trace 0.3](../0.3/spec.md), which keeps this lore part and adds the
rest of the turn. Revision 2, 2026-12-23: adds the eligibility reason `invalid`, fixes the unit of timer
counts, and says how the portable policy reports each step of MORS Lore (see the changelog). Revision 3, 2026-12-23:
answers the implementation's notes on revision 2; it says which values the `portable` policy must produce, when
`cost` and `cost.left` are present, and how entries without an id and unbound books are accounted (see the
changelog). Revision 4, 2026-12-24: answers the implementation's notes on revision 3; it defines every
`placement.status` and what `requested` writes, and says in which pass `matched_keys` count (see the changelog).
Revision 5, 2026-12-24: answers the implementation's notes on revision 4; it says when `pass`, `matched_keys` and
`group` are present, writes `group.name` after NFC, and says which keys match in a lore buffer (see the changelog).
Part of **MORS — Measurable Open Roleplay Standard**; traces describe how MORS Lore books
([MORS Lore](../../lore/0.1/spec.md)) were evaluated. Schema:
[`schemas/trace/0.2/schema.json`](../../../schemas/trace/0.2/schema.json) (`version: "0.2"`).
Worked example: [`examples/trace/harbor-town.json`](../../../examples/trace/harbor-town.json) (validated).

0.2 folds in the first reference run (an independent implementation's explain tool over a long real chat) and the
implementer's feedback.
The human rendering (§5) was rewritten after the first real user said the 0.1 rendering was hard to read.

A trace answers one question for every entry of every attached book, on every turn: **did this entry reach the
model, and if not, where and why did it stop?** It is the shared output of three things:

1. **Diagnostics for creators.** "Open my card, replay my chat, show me why the mill entry vanished on turn 14."
2. **Conformance.** Two engines given the same inputs under the same policy produce traces that agree (§6).
3. **The harness benchmark.** Deliveries say which facts reached which place in the request, before any model runs.

Key words MUST, SHOULD, MAY as in RFC 2119.

---

## 1. Stage model

Every entry moves through five stages. It is **delivered** if it passes all of them, or it stops at the first one
that rejects it.

```
eligibility ─▶ match ─▶ selection ─▶ admission ─▶ placement ─▶ delivered
 (may it run?)  (did it   (did it win   (did it fit   (did the request
                trigger?)  the roll and  the budget?)  really carry it?)
                           its group?)
```

| Stage | Reasons it can stop here |
|---|---|
| `eligibility` | `disabled`, `invalid`, `delay`, `cooldown`, `window`, `generation_type`, `character_filter`, `greeting`, `manual_not_requested`, `unsupported_condition`, `routed` |
| `match` | `no_key_match`, `secondary_logic`, `regex_error`, `exclude_recursion`, `recursion_limit` |
| `selection` | `chance`, `group_lost` |
| `admission` | `budget_cut` (tried, did not fit), `budget_overflowed` (not tried: the policy stops after the first overflow) |
| `placement` | `unbound_outlet`, `unbound_slot`, `disallowed_role`, `dropped` |

- `invalid`: the schema or a static check made the entry invalid (MORS Lore §3.1), so it never runs. If it failed
  the `regex_pattern` check, `regex_errors` lists the failing patterns. `regex_error` (match) is for a policy
  that finds a broken pattern only when it evaluates it.
- `routed`: the producer delivers the entry through another channel (for example a memory system) and takes it out
  of the lore run.
- `dropped`: the entry was placed, but its text did not survive request assembly (for example a macro swallowed the
  outlet). Placed elsewhere than requested is **not** a stop (`placement.status: "remapped"`): a remapped role, or a
  slot that fell back (MORS Lore §5.1, §4.2). An entry with empty content keeps `status: "empty"` wherever it was
  placed (§2).
- `unbound_slot` also covers the entries of the Author's Note slots while the host leaves its Author's Note out
  (MORS Lore §5). They were never placed, so the reason is not `dropped`. Their `placement` has `requested` at their
  own slot and `status: "unbound"`.
- A blank outlet name is a `placement` stop, `unbound_outlet`, with `requested.anchor: "other"`.

**Policy-optional values.** A policy MAY never produce `invalid`, `delay`, `window`, `generation_type`,
`character_filter`, `greeting`, `manual_not_requested`, `unsupported_condition`, `routed`, `regex_error`,
`budget_overflowed`, `disallowed_role`, or the vias `regex`, `tag`, `semantic`, `manual`. The producer lists the
ones it does produce in `producer.capabilities` (`reason.<name>`, `via.<name>`). A conformance suite only tests
capabilities the producer claims. Under the `portable` policy, `invalid`, `window`, `greeting`,
`manual_not_requested` and `unsupported_condition` are not optional: every portable engine runs the steps that
produce them (MORS Lore §4.1, §6.9), and a producer that suppresses an entry (MORS Lore §4.2) reports it at
eligibility with `unsupported_condition`. The vias `regex`, `tag`, `semantic` and `manual` stay optional there.
The `portable` policy never produces `delay`, `regex_error` or `budget_overflowed`: it reports both bounds of
`window` with `window`, makes an entry with a broken pattern `invalid`, and skips an entry that does not fit and
continues.

An entry that passed match carries `via`: `constant`, `key`, `secondary`, `regex`, `tag`, `recursion`, `sticky`,
`semantic` or `manual`. A regex key match SHOULD be reported as `regex`; a producer that cannot tell MAY report
`key` and does not claim `via.regex`. A keyword or regex match is `secondary` when the entry has a `secondary` filter
(which it passed), else `key` or `regex`. An entry that became a candidate through retrieval evidence (MORS Lore
§6.3) is `semantic`.

`result` is one of:

- `delivered`: its text reached the request; `placement.delivery` MUST point at a delivery record;
- `fired_empty`: it passed every stage but has empty content (a router that only wakes others);
- `stopped`: with `stopped_at` and `reason`.

**Timers.** The policy says which decisions start timers (sticky, cooldown). Under the `portable` policy, a
generation's activation history is the set of entries it admitted: every entry that passed admission, including
entries then stopped at placement; a budget stop starts no timer (MORS Lore §6.4). A native policy starts timers as
its engine does: for `native:sillytavern` and the builds that MORS Lore Annex A covers, placement stops start timers
too, and budget stops don't. Timer counts are in the policy's unit: **generations** under the `portable` policy
(MORS Lore §6.4), **chat messages** under policies whose engine counts messages, such as `native:sillytavern`.

Stages are a reporting model, not an algorithm. A policy MAY evaluate in another order. It MUST report each entry at
the stage where its fate was decided.

**The portable policy.** Each step of MORS Lore §6 reports its stops at the stage and reason that the table of
[Lore §6.9](../../lore/0.1/spec.md#69-decisions-in-a-trace) gives. An entry is reported at the step that removed it, in the
pass where it became a candidate; an eligible entry that never became one is reported at match.

## 2. File shape

```ts
type Trace = {
  $schema?: string;   // the URL of this schema, for editors; engines ignore it
  format: "mors.trace"; version: "0.2";
  producer: { name: string; version?: string;
              policy: "portable" | `native:${string}`;   // e.g. "native:sillytavern@1.20.1"
              deviations?: string[];                     // stable ids of documented deviations from that engine
              capabilities?: string[] };                 // "reason.window", "via.regex", ...
  run: {
    mode: "recorded" | "replayed" | "preview";
    seed?: string;                       // u64 decimal; REQUIRED unless mode is "recorded"
    source?: { engine: string; version?: string; format?: string };  // where the chat came from
    books: Book[];
    cost: { method: "tokenizer" | "chars" | "fixed"; tokenizer?: string; scale?: number };
    settings?: object;                   // run-wide effective settings (§3 Replays)
    includes_text?: boolean;             // default false
    includes_titles?: boolean;           // default true
    filter?: { refs: Ref[] };            // trace narrowed to these entries (§3 Accounting)
    diagnostics?: Diagnostic[];          // load/import findings
  };
  turns: Turn[];
};

type Book = { binding: string; name: string; scope: "card"|"persona"|"chat"|"global"|"session"|"other";
              revision?: string; digest?: string;        // "<algorithm>:<hex>" over the book's JCS form
              entries?: number;                          // absent: accounted per turn (§3)
              settings?: object;                         // per-book effective settings
              shadowed_by?: string };                    // binding read in its place; such a book has no decisions

type Turn = {
  index: number; message_id?: string; chat_length: number;
  mode?: "recorded" | "replayed" | "preview";            // overrides run.mode for this turn
  status?: "ok" | "unavailable";                         // default "ok"
  generation: "normal"|"continue"|"swipe"|"regenerate"|"impersonate"|"quiet"|"preview";
  greeting_index?: number; seed?: string; recomputed?: boolean;
  passes?: number; cost_scale?: number; message_count?: number;
  budget?: { limit?: number | null; used: number; overflowed: boolean };   // required when status is "ok"
  entries: Decision[]; deliveries: Delivery[]; diagnostics?: Diagnostic[];
};

type Decision = {
  ref: Ref; title?: string;
  result: "delivered" | "fired_empty" | "stopped";
  stopped_at?: Stage; reason?: Reason;    // required when stopped, forbidden otherwise
  via?: Via;                              // present iff the entry passed match
  woken_by?: Ref[];                       // via recursion or tag: the accepted entries whose text/emits woke it
  matched_keys?: string[]; pass?: number; // present iff the entry reached match
  roll?: { value: number; needed: number };            // only when a value was drawn
  group?: { name: string; winner?: Ref };
  cost?: { units: number; left?: number };
  timers?: { sticky_left?: number; cooldown_left?: number; delay_left?: number };   // in the policy's unit (§1)
  placement?: { requested: Anchor; status: "bound"|"unbound"|"remapped"|"disallowed"|"dropped"|"empty";
                delivery?: number; deliveries?: number[] };
  regex_errors?: string[];                // failing patterns as written, never compiler messages
  text?: string;                          // only with run.includes_text
  policy_notes?: { policy: string; rule: string; would: Result; detail?: string }[];
};

type Anchor = { anchor: "before_character"|"after_character"|"before_examples"|"after_examples"
                       |"before_scenario"|"after_scenario"|"author_note_top"|"author_note_bottom"
                       |"at_depth"|"named"|"personality_append"|"scenario_append"
                       |"prompt_top"|"prompt_bottom"|"before_chat"|"other";
                depth?: number; role?: "system"|"user"|"assistant"; outlet?: string; label?: string };

type Delivery = { index: number; at: Anchor; in?: "message" | "prefill"; message?: number;
                  entries: Ref[]; units: number };
type Diagnostic = { code: string; severity: "info"|"warning"|"error"; ref?: Ref; message?: string; data?: object };
```

### Field rules

- **`via`, `pass`, `matched_keys`.** `via` is absent on eligibility and match stops, present otherwise. `pass` and
  `matched_keys` are present iff the entry reached the match stage: on match stops, on stops at a later stage, and on
  `delivered` and `fired_empty` entries. An eligibility stop carries neither, even one that MORS Lore decides after
  matching (`window`, `greeting`, `cooldown`; Lore §6 step 4). Passes are numbered from 0, the direct scan, as MORS
  Lore §6 numbers them. `matched_keys` lists the `text` of each matched primary key as written, in book order
  (trigger, then key), each once; a matched regex trigger adds its pattern. Secondary keys are not listed, and tag,
  `always`, sticky, evidence and requested candidates list none. Keys are those matched in the pass that `pass`
  names; on `exclude_recursion` and `recursion_limit` they are the keys that match in that pass's lore buffer as
  MORS Lore §6 step 7 defines it (a match across the join counts; on `recursion_limit` that pass may not have run),
  and on `no_key_match` there are none.
- **`passes`** counts the scan passes that ran (1 = direct scan only, a pass that woke nothing included). Every
  `pass` is below `passes`, except on `recursion_limit`, whose `pass` is the pass that would have run. On
  `exclude_recursion`, `pass` is the first pass that ran whose lore buffer held the key. On `no_key_match`, `pass` is
  0. For any other stop, `pass` is the pass in which the stop was decided: under the `portable` policy the pass in
  which the entry became a candidate; under a policy that judges an entry again in later passes, the last pass that
  judged it.
- **`woken_by`** names the entries selected in an earlier pass whose text (recursion) or `emits` (tag) matched; they
  may still be cut at admission. This is the creator's first question about recursion. Producers SHOULD fill it.
- **`roll`** is present only when a value was drawn: probability 0 and 1 draw nothing, and a `chance` stop MAY have
  no `roll`. `value` is truncated toward zero to 10 decimals; the pass rule is decided on the unrounded value.
- **`group`** names the group whose resolution removed the entry, so only a `group_lost` stop has it; an entry is
  removed once, so there is one such group, and a winner has none. `name` is the group's name after NFC (MORS Lore
  §6.6); its scope follows from the entry's binding (a local group) or its book's namespace (a shared group).
  `winner` is the member that won that resolution; if several members were kept together (sticky), it is the first
  in the policy's order. It need not have been delivered.
- **`cost`** is required on admission stops; on the other decisions that reached admission it MUST be present under
  the `portable` policy and SHOULD be under other policies. `left` is present on every admission stop whose budget
  has a limit in cost units, and only there: for `budget_cut`, the room of the budget that cut the entry (its book's
  or the merged one) when it was tried, which is its limit minus the cost already charged to it, budget-exempt
  entries included (absent when that budget has no limit in cost units); for `budget_overflowed`, the room of the
  budget that overflowed when its turn came, counting ignore-budget text accepted after the overflow. `left` can be
  negative: budget-exempt entries are charged without a check.
- **`budget.used`** is the total cost of the admitted entries, budget-exempt ones included, whether or not the run
  has a merged budget; `limit` is the merged budget's limit in cost units (a fraction of the context as computed),
  `null` when the run has no merged budget or one that sets only an entry count.
- **`timers`** count in the policy's unit (§1). `delay_left` belongs to native policies and counts messages.
- **`regex_errors`** is present only on a `regex_error` stop and on an `invalid` stop when the entry failed the
  `regex_pattern` check (MORS Lore §3.1). It lists failing patterns as written (without flags), in the entry's
  trigger order, each once, never compiler messages. A key written as `/pattern/flags` (a native policy's form) is
  listed as the text between its delimiters as written, before any unescaping. On a `regex_error` stop it lists the
  broken patterns the policy evaluated.
- **`placement`.** `status` is `bound` for an entry placed where it asked; `remapped` for one placed elsewhere
  (§1: a remapped role, or a slot that fell back); `unbound` on an `unbound_outlet` or `unbound_slot` stop;
  `disallowed` on a `disallowed_role` stop; `dropped` on a `dropped` stop; and `empty` for a `fired_empty`
  entry, wherever it was placed. `requested` is the placement the entry's book asks for, with its defaults
  written: `at_depth` with its `depth` and its `role` (`system` when the book gives none), `named` with its
  `outlet`, any other slot by name alone.
- **Author's note anchors** in `at` carry `depth` and `role` (the note's place in the chat); in `requested` they
  carry neither.
- **`Delivery.units`** is the cost of the bucket's joined text, separators included, wrappers (format strings,
  example headers, the note's own text) excluded. There is no sum rule between `budget.used` and the deliveries.
- **`Delivery.message`** indexes the producer's own message list before provider adaptation. It is informative and
  never compared. `in: "prefill"` marks text placed into the assistant prefill (then `message` is absent).
  Deliveries are ordered by `message`, then by where their text sits in it.
- **One entry, several places.** If a bucket is placed more than once (an outlet referenced twice),
  `placement.deliveries` lists all, and `placement.delivery` is the first.

## 3. Rules

**Accounting.** A turn with `status: "ok"` MUST contain exactly one decision per entry of every book read on that
turn, disabled, invalid and routed entries included. Order: books in `run.books` order, entries in book order.
Exceptions:

- a book with `shadowed_by` is listed in `run.books` and has no decisions (diagnostic `accounting.book_shadowed`);
- a book without `entries` (one that exists on some turns only, such as a notes book) is accounted per turn;
- with `run.filter`, accounting covers only the listed refs; `run.books` and `deliveries` stay whole;
- an entry that MORS Lore cannot name (no usable id, Lore §3.1) has no decision; its diagnostics (`lore.invalid`,
  and any `lore.lint`) name it by `data.binding` and `data.index`;
- a book that MORS Lore leaves unbound (Lore §3.1) is not read: it is not in `run.books`, and its findings go to
  `run.diagnostics` with `data.binding`.

A turn that cannot be built (it no longer fits the window, a continue whose own scan cannot be rebuilt) is listed with
`status: "unavailable"`, empty `entries` and `deliveries`, and a diagnostic saying why (for example
`turn.context_exceeded`, `replay.continue_skipped`). Leaving a turn out silently is not allowed.

**Modes.** A turn's mode is `turn.mode`, else `run.mode`.
- `recorded`: a turn that really happened. Recomputed decisions (`recomputed: true`) use **today's** book, preset,
  window and model caps with the **recorded** seed and timer history. If the recomputed delivered set differs from the
  stored one, emit `trace.inputs_changed` with `data.cause` (`preset`, `book:<binding>`, `window`, `history`,
  `model`). `run.seed` MAY be absent.
- `replayed`: simulated turn by turn over a chat with no stored traces. Timers come from simulated earlier turns.
  Without stored seeds, seeds derive from `run.seed` (diagnostic `replay.simulated_seed`).
- `preview`: a turn that has not happened, including **the next turn of an existing chat**. A replayed document MAY
  end with a preview turn.

**Replays state their inputs.** `run.settings` MUST hold the context window and the lore budget, and SHOULD hold the
time zone used for date macros, how speakers are named in the scan buffer, and whether the chat's author's note and
chat-bound books were read. Per-book values go into `run.books[].settings`.

**Source and policy.** `run.source` says which engine produced the chat. If it differs from the policy's engine,
emit `replay.policy_differs_from_source`: the trace then describes what the policy would send, not what the source
engine sent.

**Load diagnostics.** Findings made while reading inputs go into `run.diagnostics`, not only to stderr. Suggested
codes: `import.book_setting_ignored` (with `data.field`), `import.unknown_macro`, `import.field_kept`. A finding
about a whole book carries `data.binding` (a `ref` names an entry).

**Privacy.** Entry text is omitted unless `includes_text`. Titles are included unless `includes_titles` is false; a
report meant for players of a shared card SHOULD omit them (titles can be spoilers). A tool MUST NOT reveal the text of
a book the viewer may not read.

**Units.** `run.cost.method` applies everywhere. `scale` is a run-wide correction factor (for example tokens learned
from the model's own counts); `turn.cost_scale` overrides it per turn.

**Semantic validation** (beyond the schema): every `ref` resolves; `placement.delivery(ies)` index the same turn's
deliveries; every delivered entry appears in at least one delivery, and each delivery's refs point back to it;
accounting as above. Stable error codes for validators are part of the conformance suite.

## 4. Canonical form

Canonical serialisation is **RFC 8785 (JSON Canonicalization Scheme)**, so off-the-shelf libraries apply. Golden files
and byte comparisons use it. Human-facing output may be pretty-printed.

## 5. Human rendering (informative)

The first real run showed that printing every entry on every turn buries what a creator needs. Tools SHOULD
answer the creator's questions in this order and SHOULD speak in the creator's words, not the engine's.

**Default view: the book report over a whole chat.**

1. **Room.** Budget and how full it runs; how many turns overflowed; what the always-on entries cost.
2. **Findings**, clearly marked as *suggestions* (they are heuristics, not trace data): entries that always fire
   together with the same keys; budget at ≥90% on most turns; large entries woken by very common keywords; entries
   that never reached the model; book settings the policy ignored (from `run.diagnostics`).
3. **Entries.** One row per entry: how often it was sent, and the most common reason it was not.
4. **Changes.** Turns where something changed compared with the previous turn, and only what changed.

**Turn view** (one turn): entries grouped into *Sent* and *Not sent*, each with one plain sentence; "changed since the
previous turn" first. **Entry view** (one entry): its history as runs ("t2–t330 sent every reply; t332 didn't fit").

**Timelines** MUST fit the terminal width (bucket turns, or show the last N), print their legend every time, and name
entries, not only ids. A grid with one column per turn wraps into noise.

**Creator wording.** Suggested sentences (translatable; `«…»` are the data):

| Value | Wording |
|---|---|
| via `constant` | always on |
| via `key` / `secondary` | the chat mentioned «mill» |
| via `recursion` | pulled in by another entry: «harbour» in *Harbor Town* (uses `woken_by`) |
| via `tag` | pulled in by *Mill* |
| via `sticky` | still active from an earlier reply (2 more replies) |
| `disabled` | switched off |
| `invalid` | has a mistake, so it never runs: «two entries share this id» |
| `unsupported_condition` | uses something this app can't do: «probability» |
| `delay` / `cooldown` / `window` | waits until message 10 / resting for 2 more replies / outside its message range |
| `no_key_match` | not mentioned in the last 2 messages |
| `secondary_logic` | mentioned, but its extra condition failed |
| `exclude_recursion` | only other entries mention it, and it ignores them |
| `recursion_limit` | the chain of entries pulling each other in was too long |
| `regex_error` | a pattern key is broken: «…» |
| `chance` | random roll said no this time (0.62, needed under 0.50) |
| `group_lost` | its group «weather» picked *Rain* instead |
| `budget_cut` | didn't fit: needs 900, 420 left |
| `budget_overflowed` | not tried: the lore budget was already full |
| `unbound_outlet` / `unbound_slot` | fired, but your preset never places «hidden» / has no place for it |
| `unbound_slot` (Author's Note slot) | fired, but the Author's Note is not in the prompt |
| `dropped` | fired, but its text was lost while the request was built |
| `routed` | sent another way (memory) |

Timer counts use the policy's unit (§1): "replies" under the `portable` policy, "messages" under policies that count
messages.

## 6. Comparing traces (conformance)

Two traces under the same policy **agree** when, for every turn and every `ref`, `result`, `stopped_at`, `reason`,
`via` and `pass` are equal, and, for every anchor `at` (anchor, depth, role, outlet, label), the delivered refs are
the same and in the same order. Delivery records, `message`, `in` and how buckets are split into messages are
**layout**, not lore decisions, and are not compared. `units`, `cost` and `budget` are compared only with the same cost
method, tokenizer and scale. Traces under different policies are compared only to produce a difference report.

## 7. Open questions

- **Evidence spans.** Pointing at the message and offsets that matched is useful, but costs size and can leak text.
- **Group scope.** `group.name` is bare; a qualified name or a `scope` member would name a shared group's namespace
  without looking at the book.
- **Correlated fragments** (a JanitorAI entry writing both personality and scenario): one decision with several
  placements is now possible via `placement.deliveries`; is that enough?
- **Semantic evidence:** provider, rank and score on the decision.
- **Commit as an event stream:** timers started after acceptance, separate from per-turn decisions.
- **Per-character visibility** (who may know a fact) as a stage before match.
- **Continue:** part of the answer's turn (current text) or a turn of its own.
