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

# inputs-aligned: copy from the example the inputs a case lacks
bun tools/trace03/preset-case-trace.ts $C --schema $S --align $D/examples/trace/lantern-turn.json --out $D/aligned.json

# the shareable form of §3.7 under the draft's published test key
bun tools/trace03/preset-case-trace.ts $C --schema $S --redact mors-trace-0.3-test-key-not-secret \
  --align $D/examples/trace/lantern-turn.redacted.json --out $D/redacted.json

# §6.2 comparison and §7 checks on both documents
bun tools/trace03/compare.ts $D/strict.json $D/examples/trace/lantern-turn.json --schema $S \
  --preset test/fixtures/mors/examples/preset/lantern.json [--key <hmac key>]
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
  id, and the effective `transform_timeout_ms` / `context_limit` when the case leaves them out.

## Known limits

- `message_count` is written as rp-core's 0.2 producer writes it (the length of its own list); the draft does not
  define it.
- Read values are the evaluator's: above 1024 units rp-core records a summary instead of the value (noted per read).
- Lore transform targets follow the assembler's slot order (named outlets after the append slots).
- The §7 checks `state_drift`, `accounting`, `delivery_mismatch` and `lore_origin` are not run (one turn, no lore).
- Diagnostic `message` is dropped and non-id `data` strings are redacted under `--redact` (rp-core's reading).
