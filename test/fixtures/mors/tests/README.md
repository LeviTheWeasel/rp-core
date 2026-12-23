# Conformance tests

Fixtures every implementation runs. Formats: [FORMAT.md](FORMAT.md). All fixtures are original material, CC0.

## Preset

- `preset/cases/*.case.json`: twelve generation cases:
  - Lantern (a normal generation);
  - options (`ferry-options-01`);
  - layout (`lighthouse-layout-01`, wrappers over empty sources);
  - transforms (`signpost-transforms-01`);
  - state (`ledger-state-01`) and continue (`ledger-continue-01`);
  - Logic in assembly (`tinker-logic-01`, standalone block `{{#set}}` / `{{/set}}` lines);
  - capture operations on `null` chat variables (`kettle-null-ops-01`);
  - a failed capture set that strips nothing (`lock-capture-fail-01`);
  - a stopped reply the host keeps (`lock-stopped-01`);
  - whitespace-only sources and `keep_empty` (`quay-empty-sources-01`);
  - depth insertions without a history block (`toll-no-history-01`).
- `preset/presets/`: the presets they use (Lantern lives in `examples/preset/`).
- `preset/logic-cases.json`: 579 MORS Logic rows.

First written by the rp-core implementation from the Preset 0.1 draft text (expectations derived by hand, then
compared with rp-core and with an earlier sketch), and released here under CC0.

### Status

The fixtures match the spec revision of 2026-12-23. After that revision they were regenerated from the revised text:
expectations were derived by hand from the text, independently twice, and then compared with rp-core, which passes
every case and every Logic row. No expectation is known to be stale.

Where the text does not decide a point, the expectation rests on a reading, and the fixture says so: `reading` on an
expected item or a Logic row, or the case's top-level `readings` map. These are annotations and are never compared.

## Lore and trace

To be added.
