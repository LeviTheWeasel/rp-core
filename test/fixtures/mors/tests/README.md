# Conformance tests

Fixtures every implementation runs. Formats: [FORMAT.md](FORMAT.md). All fixtures are original material, CC0.

## Preset

- `preset/cases/*.case.json`: sixteen generation cases:
  - Lantern (a normal generation);
  - options (`ferry-options-01`);
  - layout (`lighthouse-layout-01`, wrappers over empty sources);
  - transforms (`signpost-transforms-01`);
  - state (`ledger-state-01`), a case `state` with history commits replayed on top (`ledger-resume-01`) and
    continue (`ledger-continue-01`);
  - Logic in assembly (`tinker-logic-01`, standalone block `{{#set}}` / `{{/set}}` lines);
  - capture operations on `null` chat variables (`kettle-null-ops-01`);
  - a failed capture set that strips nothing (`lock-capture-fail-01`);
  - a stopped reply the host keeps (`lock-stopped-01`);
  - whitespace-only sources and `keep_empty` (`quay-empty-sources-01`);
  - depth insertions without a history block, from the card and lore (`toll-no-history-01`) and from depth
    placements in the preset (`toll-depth-blocks-01`);
  - the §6.3 lore slots of the 01fa16b revision: append slots, Author's Note slots and a dropped named outlet
    (`wharf-lore-slots-01`), and the same with the Author's Note left out (`wharf-note-off-01`).
- `preset/presets/`: the presets they use (Lantern lives in `examples/preset/`).
- `preset/logic-cases.json`: 583 MORS Logic rows.

First written by the rp-core implementation from the Preset 0.1 draft text (expectations derived by hand, then
compared with rp-core and with an earlier sketch), and released here under CC0.

### Status

The fixtures match the spec revision of 2026-12-23. After that revision they were regenerated from the revised text:
expectations were derived by hand from the text, independently twice, and then compared with rp-core, which passes
every case and every Logic row. No expectation is known to be stale.

Where the text does not decide a point, the expectation rests on a reading, and the fixture says so: `reading` on an
expected item or a Logic row, or the case's top-level `readings` map. These are annotations and are never compared.
Two readings hold for the whole Logic table and are stated once, in its `description`, rather than on each row: the
position of a load error (`logic.parse`) is the token the table puts it at, and the `check`, `reason` and `limit`
members of a diagnostic's `data` use the table's own names, since the text names no such vocabulary.

## Lore

- `lore/cases/*.case.json`: 40 portable activation cases covering the steps of Lore §6, whole-word matching across
  scripts, bindings and namespaces, timers, retrieval evidence, unplaced slots (§5.1), the Keyword profile's
  unsupported features (§4.2) and the static checks (§3.1).
- `lore/books/`: the books they load.
- `lore/roll-vectors.json`: addressed-roll rows for §6.7.
- `lore/native/sillybunny/`: five informative native snapshots of one build of SillyBunny, a SillyTavern fork (not
  conformance cases).

First written by the rp-core implementation from the Lore 0.1 text, and released here under CC0. Expectations were
derived by hand from the text, independently twice, and adjudicated; readings follow the Preset convention above.
Details: [lore/README.md](lore/README.md).

## Trace

To be added.
