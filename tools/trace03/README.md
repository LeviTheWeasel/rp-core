# tools/trace03

Experiment against the MORS Trace 0.3 draft of 2026-12-24 (MORS PR #10, commit `f9995f5`); not a producer; will change
or go when the text settles.

rp-core does not produce Trace 0.3. Its Trace 0.2 output, the native producer, the CLI and every conformance result are
unchanged. These scripts answer the draft's first review question: can rp-core's MORS Preset case runner write a
Preset case as a Trace 0.3 turn, and does that turn agree with the draft's worked example under the draft's own
comparison rules (§6)?

## What is here

| File | What it does |
|---|---|
| `map.ts` | Runs one `mors.preset.case` through `src/mors/preset/case.ts` with the opt-in observers and maps the run to a Trace 0.3 document. Also the §3.7 redaction (HMAC-SHA256). |
| `checks.ts` | The draft schema verdict (ajv, 2020 dialect), the cheap §7 checks on one document, and the §6.2 comparison of two documents. |
| `preset-case-trace.ts` | Command line for `map.ts`: writes the document and prints the schema verdict and §7 findings on stderr. |
| `compare.ts` | Command line for `compare` and `checks`: one JSON report for two documents. |
| `suite.ts` | Every vendored Preset case through the mapper, in memory: schema verdict, §7 findings (plus `state_drift` from the case history), the Annex A round trip against `compareCase`, a sensitivity check, an optional redacted pass, and four synthetic probes for rules no vendored case reaches. |

The draft schema and examples are not vendored. Extract them from a MORS clone and pass the paths:

```sh
D=~/.cache/trace03-draft
mkdir -p $D/schemas/trace/0.3 $D/examples/trace
git -C <mors> show origin/pr-10:schemas/trace/0.3/schema.json > $D/schemas/trace/0.3/schema.json
git -C <mors> show origin/pr-10:examples/trace/lantern-turn.json > $D/examples/trace/lantern-turn.json
git -C <mors> show origin/pr-10:examples/trace/lantern-turn.redacted.json > $D/examples/trace/lantern-turn.redacted.json
```

## Usage

```sh
C=test/fixtures/mors/tests/preset/cases/lantern.case.json
S=$D/schemas/trace/0.3/schema.json

# strict: only what the case and §3.4 give, placeholders listed in the document's extensions
bun tools/trace03/preset-case-trace.ts $C --schema $S --preset-checks --out $D/strict.json

# inputs-aligned: copy from the example the inputs a case lacks (run.mode, run.seed, message_count; run.cost, the
# run.settings members transform_timeout_ms / context_limit and reply.message_id only where the strict run wrote a
# placeholder)
bun tools/trace03/preset-case-trace.ts $C --schema $S --align $D/examples/trace/lantern-turn.json --out $D/aligned.json

# the shareable form of §3.7 under the draft's published test key
bun tools/trace03/preset-case-trace.ts $C --schema $S --redact mors-trace-0.3-test-key-not-secret \
  --align $D/examples/trace/lantern-turn.redacted.json --out $D/redacted.json

# §6.2 comparison and §7 checks on both documents
bun tools/trace03/compare.ts $D/strict.json $D/examples/trace/lantern-turn.json --schema $S \
  --preset test/fixtures/mors/examples/preset/lantern.json [--key <hmac key>]
```

```sh
# every vendored preset case (prints a summary; --json writes the per-case report, a few hundred KB)
bun tools/trace03/suite.ts --schema $S [--json $D/suite.json] [--redact mors-trace-0.3-test-key-not-secret] [--only <case id>]
```

Documents are written in canonical form (RFC 8785). Use `TMPDIR` on a disk with room if `/tmp` is small.

## Where each member comes from

Every document carries `extensions["rp-core.trace03"]` with the lists below, so a reader can tell what the engine
produced from what the tool wrote.

- **Engine.** The case runner's result (`CaseRun`): options, snapshot, blocks, messages, block reads, writes, draws,
  picks, staged state, removals, diagnostics, and the commit stage (status, captures, stripped ranges, commit, state
  after, stored and display text). Five opt-in observers (`src/mors/preset/observe.ts`) add what the engine computes
  and used to drop: transform `when` reads, tag reads and per-target outcomes (records, `when_false`, `unmatched`);
  capture `when` reads; picks the pick map answers; the lore entries a block message carries and the example dialogue
  and message indexes. With no observer the engine behaves exactly as before.
- **Mapped.** Inputs copied from the case under the draft's Annex A (`seed`, `gen`, `clock`, `model`, `selections`,
  `run.start_state`, the input digests), renamed shapes (origins, diagnostics `level` → `severity`), the `count`
  merge of identical reads, the binding `"input"` for case lore entries without one (§2.9), `R` with the prefill
  removed.
- **Tool-derived.** The resolved `placement` of a block that ran but laid out no message: the engine resolves it and
  keeps it only for blocks with messages.
- **Placeholders.** What no input gives: `run.mode`, `run.seed`, `run.cost` without a case budget, the reply's message
  id, `transform_timeout_ms` when the case leaves it out (100, rp-core's own default: MORS defines none) and
  `context_limit` without a budget (`null`).

## Known limits

- `message_count` is written as rp-core's 0.2 producer writes it (the length of its own list); the draft does not
  define it.
- Read values are the evaluator's: above 1024 units rp-core records a summary instead of the value (noted per read).
- Lore transform targets follow the assembler's slot order (named outlets after the append slots).
- The §7 checks `state_drift`, `accounting`, `delivery_mismatch` and `lore_origin` are not run by `checks.ts` (one
  turn, no lore); `suite.ts` runs `state_drift` from the case history, which `run.inputs.chat` fingerprints.
- Diagnostic `message` is dropped and non-id `data` strings are redacted under `--redact` (rp-core's reading).
- The `{block, lore}` origin comes from the source slot texts: a block whose `content` reads `source` but does not
  output it still lists the entries (a block whose `content` never reads `source`, or whose message is `""`, lists
  none).
- `compare.ts` follows §6.2's steps, with these gaps: events are compared only by their count (alignment), not member
  by member; `first_divergence` is the first input difference, else the first decision difference, not the first in
  document order; diagnostics compare the normative `data` of Preset §14 only (not Lore §6.8's or the trace's own
  codes'), which matters only once a trace has a lore part. `checks.ts` lists the §7 checks it does not run in
  `skipped` (among them `read_root`'s "source outside a wrapper" and the target order of `transform_mismatch`).

## Size measurement (`synth-chat.ts`, `size.ts`)

`synth-chat.ts` generates a seeded synthetic long chat for the Lantern example preset: original filler text from a
small neutral word list, message lengths drawn to target a long private chat's means (~5 700 characters per
assistant message with a long tail, ~260 per user message; the generated chat has 5 926 and 301), a 25-entry
generated book (84 934 characters) with ~6 entries delivered per turn, and on every reply the commit the preset would
make (visits, the barkeep pick, the `mood` capture, a `rumour` capture at a set rate). Rumour text has its own random
stream except at every 5th reply, so the rate changes the state but not the rest of the chat's text. `caseFor` writes
turn t as one `mors.preset.case` (history of 2t messages, the t-th reply).

`size.ts` builds those cases in memory, runs them through the case runner with the observers (and a memoising state
replay hook, which gives the same documents faster at long histories), maps them with `map.ts`, and prints canonical
byte counts per turn and per member as JSON. Forms: full (`includes_text: true`), the shareable form of §3.7 with HMAC
digests under the draft's published test key, the same with `method: "length"`, each without and with
`summarise_above: 256`. No document is written to disk.

```sh
# t = 10, 50, 100, 200, 277, 300, 400, 500; W = 16384 and 64512; rumours 1/5 and 1/1; with the fit over t ≥ 100 and
# the 277- and 500-turn totals (lore part per turn added: --lore-full 78463, --lore-bare 8947 by default)
bun tools/trace03/size.ts --schema $S --check-memo --totals > sizes.json
bun tools/trace03/size.ts --tidy --rumours 5 --totals > tidy.json   # plus one prompt transform with a `when` on every message
```

The lore part of a trace is not produced by a preset case; add it from Trace 0.2 measurements. rp-core's evaluator
records a summary instead of a read value above 1024 units; `size.ts` puts the snapshot's value back for reads of a
plain chat variable, since the draft summarises nothing without `summarise_above`.
