# Vendored MORS material

This directory mirrors files of the MORS repository at one commit, at their upstream paths (so relative paths inside
them, such as a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here:
the files are never edited in place; a change goes upstream and comes back by re-vendoring.

- Upstream: https://github.com/mors-rp/mors
- Commit: `7d8c3aa6eff56981022d27f87a2eb41f2e95d497` (Preset 0.1: revise after the first independent implementation)
- Commit date: 2026-12-23T05:09:27+02:00

## Licences

As upstream `LICENSE.md` assigns them (copyright 2026 The MORS contributors):

- `spec/`: CC BY 4.0 (`LICENSES/CC-BY-4.0.txt`). Attribution: *MORS — Measurable Open Roleplay Standard,
  https://mors-rp.org, CC BY 4.0*.
- `schemas/`, `tests/`, `examples/`: CC0 1.0 (`LICENSES/CC0-1.0.txt`).
- `LICENSE.md` (an upstream root Markdown file): CC BY 4.0. `LICENSES/` is copied whole, so it also holds the
  Apache-2.0 text that upstream uses for its `tools/` (none of which is vendored).

The name "MORS" is not covered by these licences (upstream `TRADEMARK.md`, not vendored).

## Files

Every vendored file with its sha256. test/mors-preset/vendor.test.ts re-hashes each one, fails on a file here that
is not listed, and checks that src/mors/preset/schema-0.1.json is a byte copy of the vendored schema.

| File | Licence | sha256 |
|---|---|---|
| `LICENSE.md` | CC BY 4.0 (a Markdown file in the upstream root) | `4ee88f5f32b3f49d0c955cfc17e5a3d30ea3f07400a4e4cbe6cdbe6dc092f100` |
| `LICENSES/Apache-2.0.txt` | the licence texts themselves | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSES/CC-BY-4.0.txt` | the licence texts themselves | `9e5f1b3c610b9c2da5c313bf81d577a7d1acec686bdb0384edefa6df0f90cd94` |
| `LICENSES/CC0-1.0.txt` | the licence texts themselves | `a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499` |
| `examples/preset/lantern.json` | CC0 1.0 | `b81c4f003a5e0c9d26dce91f4815c0a037d4486a4043331fd3e933a24c054c42` |
| `schemas/preset/0.1/schema.json` | CC0 1.0 | `bb2a0a13510101ee6bdf1233fce6003e2c9dc8ba1d0acb1c80df7b7dcadabe92` |
| `spec/preset/0.1/spec.md` | CC BY 4.0 | `aa00a8c6da3753f708b824640a0766039c79013ec8b98a1d26b4e1b35914ae03` |
| `tests/FORMAT.md` | CC0 1.0 | `d0f441402a2cc149f0cedfb27e1e658efb7022938bb1687c5bb5ab81c3a3ec38` |
| `tests/README.md` | CC0 1.0 | `ccf0e592d600e12956177561deeddf3e2824096e48ce6a3d61fe4d4ebd897592` |
| `tests/preset/cases/ferry-options.case.json` | CC0 1.0 | `230a4c5a15765f1b9214afb27aa139a00368d4ec052ba95e024edee1fa4f6358` |
| `tests/preset/cases/lantern.case.json` | CC0 1.0 | `68f54735eab7b32e7185aac0e3359e55708dcf4a1f0a026ecadf368e5e6d2816` |
| `tests/preset/cases/ledger-continue.case.json` | CC0 1.0 | `563252b67fb61c90f383674636dddb640ee73cc93781d0864ebcdac0adb21842` |
| `tests/preset/cases/ledger-state.case.json` | CC0 1.0 | `2d60107de26dd206783e603b35d8b4a0104b86d35d4821b3043dab0ea07481f5` |
| `tests/preset/cases/lighthouse-layout.case.json` | CC0 1.0 | `cd67808bed2327e0bf97f81b067fb58f651677203b2e9efb17cb12b9fcc7a61d` |
| `tests/preset/cases/signpost-transforms.case.json` | CC0 1.0 | `0b41ba163907342d3133e0577101f161054f7ef4f722496a5f83d532075929f6` |
| `tests/preset/cases/tinker-logic.case.json` | CC0 1.0 | `407496ee43b7dd281802d070bcecfb3408f759b2a162d25adfc9bd6fcf71fcc6` |
| `tests/preset/logic-cases.json` | CC0 1.0 | `27cd30645dbcfc8a5fca65d7260f87effdac35ef5d05551f8f6ff72b2468a3b6` |
| `tests/preset/presets/ferry-options.json` | CC0 1.0 | `0334fdd3fe6e203505a46303455b2bd45b11923164cf4ccaba1fd228bac94170` |
| `tests/preset/presets/ledger.json` | CC0 1.0 | `aacc202c412edfa2c380625fa4e18a8191e3c782806d29f807388126d6d5b3d6` |
| `tests/preset/presets/lighthouse-layout.json` | CC0 1.0 | `869d7bd48985614943d4f3d2009787edf767a1fa558ceb3d6cbf73c90473f2b9` |
| `tests/preset/presets/signpost.json` | CC0 1.0 | `336ee67a465474a63fda7d3bcbae8c835b612ee66bc169dfe2f48dd9922caf43` |
| `tests/preset/presets/tinker-logic.json` | CC0 1.0 | `f5c9787d7d168b38927887a8033037be5dc5821c6cbab835b1fdea8ae3bfae50` |

## Local changes

None.

## Re-vendoring

From the rp-core root, with a MORS checkout that has the commit:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit <sha>
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
```

The tool copies the listed paths with `git show <commit>:<path>` (never the checkout's working tree), removes
vendored files the commit no longer has, and rewrites this file, keeping the "Local changes" section. Then run
`TMPDIR=$HOME/.cache bun test test/mors-preset` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts.
