# tools/trace03

Experiment against the MORS Trace 0.3 revised draft (MORS PR #10, commit `aba2f60`; the first draft was `f9995f5`); not
a producer; will change or go when the text settles. Every script here follows `aba2f60`; every result is pinned to
that commit, and the cases run are the draft's own (`--cases`), not the vendored 08fc454 tree.

rp-core does not produce Trace 0.3. Its Trace 0.2 output, the native producer, the CLI and every conformance result are
unchanged. These scripts answer the draft's first review question: can rp-core's MORS Preset case runner write a
Preset case as a Trace 0.3 turn, and does that turn agree with the draft's worked example under the draft's own
comparison rules (§6)?

## What is here

| File | What it does |
|---|---|
| `map.ts` | Runs one `mors.preset.case` through `src/mors/preset/case.ts` with the opt-in observers and maps the run to a Trace 0.3 document. Also the §3.7 redaction (HMAC-SHA256). |
| `checks.ts` | The draft schema verdict (ajv, 2020 dialect, schema read from a path), the §7 checks on one document (findings with a severity, per-item skips, and a separate `warnings` list), and the §6.2 comparison of two documents with the §6.1 classes. |
| `preset-case-trace.ts` | Command line for `map.ts`: writes the document and prints the schema verdict, §7 findings (with `state_drift` from the case history) and warnings on stderr. |
| `recompute.ts` | An independent recomputation of the draft's Lantern examples from the spec text (its own RFC 8785 writer and §3.7 redaction): the `run.inputs` digests and the redacted example under the published test key. |
| `compare.ts` | Command line for `compare` and `checks`: one JSON report for two documents. |
| `suite.ts` | Every Preset case of a cases directory through the mapper, in memory: schema verdict, §7 findings (plus `state_drift` from the case history, one rule for continues), `compareCase` on the engine's own result (since rp-core rev7 the engine writes the history removals as the draft's one range itself), the Annex A round trip, a sensitivity check, refused presets written as §3.2 says, an optional shareable pass, and four synthetic probes for rules no case reaches. A case with `expect.turn` is listed as not run, never as passed; one that lists a member both flat and under `turn` (Annex A's stages) is listed as not run with a case error. A continue's partial text is a prompt-transform target (Preset rev 8 §8.2): its records name the target message and sort after the history. |
| `schema-probes.ts` | The re-check's schema probes: single-member mutations of the published examples, single records against one `$defs` entry, every case `expect` item against the schema's record definition (and every `null` in one), and the Lantern case's `expect` against the full example. |
| `privacy-scan.ts` | The re-check's privacy scan over case files: leaks (a plain string equal to a replaced text), known-plaintext pairs, plain members by path, plain diagnostic `data`, `extensions` strings, and `run.inputs` digests of trivial values. |
| `synth-chat.ts`, `size.ts`, `lore-size.ts` | The size measurement (below). |

The draft schema and examples are not vendored. Extract them from a MORS clone and pass the paths:

```sh
D=<a directory for the extract of aba2f60>
mkdir -p $D && git -C <mors> archive aba2f60 spec schemas examples tests tools | tar -x -C $D
```

The draft's own cases (`$D/tests/preset/cases`, 89 of them) are the ones to run: the vendored 08fc454 cases list one
budget removal per history message, and the Lantern case there has no `reply.id`. Without `--cases`, `suite.ts` runs
the vendored tree (its Annex A trace side then differs on the 7 budget cases that remove history, as expected).

## Usage

```sh
C=$D/tests/preset/cases
S=$D/schemas/trace/0.3/schema.json

# strict: only what the case gives under Annex A; readings and the one placeholder (turn.id) in the extensions
bun tools/trace03/preset-case-trace.ts lantern --cases $C --schema $S --preset-checks --out $D/strict.json

# inputs-aligned: under aba2f60 every input the example holds is mapped from the case, so nothing is copied and the
# aligned run is the strict run; --align reports the §6.1 inputs that still differ from the example (none for Lantern)
bun tools/trace03/preset-case-trace.ts lantern --cases $C --schema $S --align $D/examples/trace/lantern-turn.json --out $D/aligned.json

# the shareable form of §3.7 under the draft's published test key (--key-hex <hex> for a key in bytes; --key-file
# <path> or --key-env <NAME> keep a real key out of shell history and `ps`; a key under 32 bytes gets a warning;
# --summarise-above 256 for the recommended summarising)
bun tools/trace03/preset-case-trace.ts lantern --cases $C --schema $S --redact mors-trace-0.3-test-key-not-secret \
  --out $D/redacted.json

# the independent recomputation of the examples
bun tools/trace03/recompute.ts --draft $D

# §6.2 comparison and §7 checks on both documents (--case gives state_drift the case history; --key or --key-hex lets
# the comparator recompute digests of plain texts against the redacted example)
bun tools/trace03/compare.ts $D/strict.json $D/examples/trace/lantern-turn.json --schema $S \
  --preset $D/examples/preset/lantern.json --case $C/lantern.case.json [--key <hmac key> | --key-hex <hex>]
```

```sh
# every case of the draft (prints a summary; --json writes the per-case report, a few hundred KB); --redact or
# --key-hex adds the shareable pass, --summarise-above 256 summarises in it
bun tools/trace03/suite.ts --schema $S --cases $C [--json $D/suite.json] \
  [--redact mors-trace-0.3-test-key-not-secret | --key-hex <hex>] [--summarise-above 256] [--only <case id>]

# the schema probes and the privacy scan
bun tools/trace03/schema-probes.ts all --draft $D
bun tools/trace03/privacy-scan.ts $C > $D/privacy-scan.json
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
- **Mapped.** Inputs copied from the case under the draft's Annex A (`seed`, `gen`, `requested_target`, `clock`,
  `model`, `selections`, `run.mode: "replayed"`, `run.cost`, `run.settings`, `run.start_state`, the nine input
  digests, `reply.message_id` from `reply.id` or `"reply"`, `reasoning.R`), renamed shapes (origins, diagnostics
  `level` → `severity`), the removals as the engine writes them since rp-core rev7 (the history as one
  `{kind, from, to, count}`, examples by index), the `count` merge of identical reads, the binding `"input"` for case lore
  entries without one (§2.9), `R` with the prefill removed.
- **Tool-derived.** The resolved `placement` of a block that ran but laid out no message: the engine resolves it and
  keeps it only for blocks with messages; the slot a lore entry fell back to, for the order of lore transform targets;
  `reasoning.stored`/`display` (the case runner runs no reasoning transform).
- **Placeholders.** Only `turn.id` (the case id).
- **Readings.** Where the text does not decide, with the review's working id: an absent case member is digested as
  `null` (N-31); a quiet or impersonate case is still `replayed` (N-3); summarising scope and string form (N-18); bare
  `model`/`time` reads stay plain, a bare `gen` read (it holds `gen.speaker`) is redacted whole (N-40); only normative
  diagnostic `data` stays plain (N-41); `unmatched` with both effects lists `stored` first (N-38); the `$redacted`
  escape at any depth, length-only without a key (N-39).

## Known limits

- Read values are the evaluator's: above 1024 units rp-core records a summary instead of the value (noted per read),
  so two reads of different large values can merge into one record.
- `checks.ts` does not run `accounting`, `delivery_mismatch` and `lore_origin` (rp-core's case traces claim no lore),
  the wrapper half of `read_root`, or the lore-slot part of the transform record order (it needs the lore input);
  `state_drift` runs when the caller gives the input files as a state callback (`CheckOptions.inputs`; map.ts
  `caseInputs` replays a case history, a continue with a target by §3.6's rule, for every tool).
  For rp-core's own trace that is a self-check. A check that meets a redaction object it cannot decide is skipped for
  that item (`skipped` with `at`). The test-key warning is in `warnings`, never a finding (reading N-46). Readings: a
  preview's `target` is not judged (N-30); the reasoning text is a model output under `replayable` (N-24); `unmatched`
  with both effects lists `stored` first (N-38); `continue_mismatch` is not applied to `prompt.messages` (N-5).
- `checks.ts` cannot tell a summarised value from a redacted text. In a document with `summarise_above`, two
  redaction objects whose lengths differ by two or more (a string per string against its summarised RFC 8785 form),
  or a value holding redaction objects against one, are skipped, not failed; `compare()` reports them not comparable
  when the two traces' `summarise_above` differ. A real difference of such a pair goes unreported: a heuristic of the
  tool's, not of the text. `state_drift` fed a raw state holding a recorded `$redacted` map takes it for a redaction
  object and differs from the escaped value in the trace.
- `compare()` treats a member that one trace records and the other does not as coverage only at the level of the
  run, a turn, a stage or an event; inside a value a key on one side only is a difference.
- On a continue with a target, `commit_mismatch` checks only that the commit ends with the new writes, not that the
  part before them is the target's template part.
- No check enforces §3.2's "no quiet in a replay": a quiet case turn (written `replayed`, reading N-3) passes.
- Under `--redact`, diagnostic `message` is dropped and `data` members that are not normative are redacted.
- With `narrator: "omitted"`, the `redaction` check tests only records with `visibility: "narrator"` (messages, reads,
  writes); members without `visibility` (snapshot, staged, operations, events) are skipped.
- `compare.ts` has no lore-part comparison (§6.4; listed under `coverage.not_implemented` when both claim lore), and
  the normative `data` of MORS Lore §6.8 codes is not known to it (Preset §14's and this spec's are).

## Size measurement (`synth-chat.ts`, `size.ts`, `lore-size.ts`)

`synth-chat.ts` generates a seeded synthetic long chat for the Lantern example preset: original filler text from a
small neutral word list, message lengths drawn to target a long private chat's means (~5 700 characters per
assistant message with a long tail, ~260 per user message; the generated chat has 5 926 and 301), a 25-entry
generated book (84 934 characters) with ~6 entries delivered per turn, and on every reply the commit the preset would
make (visits, the barkeep pick, the `mood` capture, a `rumour` capture at a set rate). Rumour text has its own random
stream except at every 5th reply, so the rate changes the state but not the rest of the chat's text. `caseFor` writes
turn t as one `mors.preset.case` (history of 2t messages, the t-th reply).

`synth-chat.ts` also has `withLedger`, an original template accumulator for the same preset: a chat list `ledger`
that an early block rewrites on every reply with one more line, and (with `accumulator`) the commit that leaves.

`size.ts` builds those cases in memory, runs them through the case runner with the observers (and a memoising state
replay hook, which gives the same documents faster at long histories), maps them with `map.ts`, and prints canonical
byte counts per turn and per member as JSON, and per turn the bytes of `writes`, `staged` and `commit.template`.
Forms, the shareable one first: `hmac+s256` (`includes_text`, `includes_titles` and `includes_keys` false, HMAC digests
under the draft's published test key, `summarise_above: 256`), `length+s256` (`method: "length"`), `full`, then
`hmac`, `length` and `full+s256`. It reads the history range of `removed` and warns if any transform record, read or
`when_false` names a removed message (§2.5 says none). No document is written to disk.

```sh
T=1,10,25,50,100,200,277,300,400,500
# W = 16384 and 64512; rumours 1/5 and 1/1; the fit over t ≥ 100 and the 277- and 500-turn totals, with the lore part
# per turn added (--lore-full 78463, --lore-hmac 15358, --lore-length 9968 by default; --totals)
bun tools/trace03/size.ts --turns $T --windows 16384,64512 --rumours 5,1 --totals --check-memo --check-mapper --schema $S > sizes.json
bun tools/trace03/size.ts --turns $T --windows 0 --rumours 5,1 --totals > nolimit.json        # no limit
bun tools/trace03/size.ts --turns $T --windows 16384,64512,0 --accumulator --totals > acc.json   # template accumulator
bun tools/trace03/size.ts --turns 10,100,277,500 --rumours 5 --tidy --totals > tidy.json       # a `when` on every message
```

A window of 0 means no limit (`context_limit: null`). `--check-mapper` compares the composed shareable form with
`map.ts`'s own (`redactKey` and `summariseAbove`), byte for byte outside `extensions`.

The lore part of a trace is not produced by a preset case. `lore-size.ts` measures it on a replayed chat with rp-core's
Trace 0.2 explain replay, rewritten as the 0.3 shareable form with `includes_keys: false`, and prints aggregate
numbers only (the defaults above come from a private chat, not in the repository). rp-core's evaluator records a
summary instead of a read value above 1024 units; `size.ts` puts the snapshot's value back for reads of a plain chat
variable (also one read before its own write), since the draft summarises nothing without `summarise_above`.

```sh
bun tools/trace03/lore-size.ts --card <card> --lore <book> [--lore <book> …] [--preset <st-preset>] --chat <chat.jsonl>
```
