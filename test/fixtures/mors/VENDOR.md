# Vendored MORS material

This directory mirrors files of the MORS repository at one commit, at their upstream paths (so relative paths inside
them, such as a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here:
the files are never edited in place; a change goes upstream and comes back by re-vendoring.

- Upstream: https://github.com/mors-rp/mors
- Commit: `2cee7fb8f960df41b621cabb146aeb8d5759c8d6` (Tests: regenerate Preset 0.1 fixtures for the 2026-12-23 revision)
- Commit date: 2026-12-23T06:51:47+02:00
- Note: MORS branch tests-rev2 2cee7fb, pull request pending; re-vendor from main once merged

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
| `tests/README.md` | CC0 1.0 | `509dd09ee61dff8f2a446f8f315fc9e00113dc71eb7bfce5643374f5f9158b00` |
| `tests/preset/cases/ferry-options.case.json` | CC0 1.0 | `90b75465dfe0c22ef27ab62fccdee0b1d8596c8350c688dad78f8230bc17340f` |
| `tests/preset/cases/kettle-null-ops.case.json` | CC0 1.0 | `0a25b1ef48cc0cacffbad19297565196454c7555a22011777ad341ab59f6ece0` |
| `tests/preset/cases/lantern.case.json` | CC0 1.0 | `69e74a43c155005e9650cd069e8ca9892e698a9dfcf68e62b0401b61828bb551` |
| `tests/preset/cases/ledger-continue.case.json` | CC0 1.0 | `7942525df7ef4197c3016ca4fd83101b32aa7ee4aac880b1d688cd6d24e121aa` |
| `tests/preset/cases/ledger-state.case.json` | CC0 1.0 | `8aa2bd130b504cc8546928fd241fb475dc554cc63f69298f1fa81393d37f6122` |
| `tests/preset/cases/lighthouse-layout.case.json` | CC0 1.0 | `8037484a33c82eac533c19cb52bf0d0c47cb3c90b0324d9027dd024fb0268987` |
| `tests/preset/cases/lock-capture-fail.case.json` | CC0 1.0 | `b956899ef03d734111eb7af6a0e7ea840620641929b908b4ae1046731d0dd197` |
| `tests/preset/cases/lock-stopped.case.json` | CC0 1.0 | `971f7488cf53faf047a674f20a4a75e5c514dfd1ce2e41f1a8fc07c0664e91ec` |
| `tests/preset/cases/quay-empty-sources.case.json` | CC0 1.0 | `ebfbc7f238da45b4a33f86c39a598659733657ec5e6b5e3d118a11faf62a01e6` |
| `tests/preset/cases/signpost-transforms.case.json` | CC0 1.0 | `0ed53d681f1089e24dffed97f2189107bf82d8d41b2c277bd62ca7349186fc58` |
| `tests/preset/cases/tinker-logic.case.json` | CC0 1.0 | `9d33e5aa175deb28f71c0ac96ac4fead2ed287eec3cb47b05990a49bdd9726cd` |
| `tests/preset/cases/toll-no-history.case.json` | CC0 1.0 | `82a30ee4c012c4f15e5c7502aad6994797a61e47bf6a824daa3c1ee7d611d2b6` |
| `tests/preset/logic-cases.json` | CC0 1.0 | `4aea0a7809528ca4a1440c25c9d9d78dec222162a2ca9f6c6f4da101585ee1c2` |
| `tests/preset/presets/ferry-options.json` | CC0 1.0 | `0334fdd3fe6e203505a46303455b2bd45b11923164cf4ccaba1fd228bac94170` |
| `tests/preset/presets/kettle.json` | CC0 1.0 | `8bd0641d54f65c0dcca6a5693c1a0c129fbe55e5954ea465cf6d6d20603938df` |
| `tests/preset/presets/ledger.json` | CC0 1.0 | `46b84c72a7b284c081e73160c36fa2c2bd5785b2b42e255ad9f4c72f671531bd` |
| `tests/preset/presets/lighthouse-layout.json` | CC0 1.0 | `a01385cacd31a211c0e4ea529c045c174f5bc7dfc8e96f3955a2cb8a7c49cd7d` |
| `tests/preset/presets/lock.json` | CC0 1.0 | `220d3253b2d41cd765ebf19c29fb97531579c47cd4be03c274b00d77ff02d45c` |
| `tests/preset/presets/quay.json` | CC0 1.0 | `75a36a63e11781d8b6dd0f362659fe6e70a5940f74369ac7a34f823ce95e9314` |
| `tests/preset/presets/signpost.json` | CC0 1.0 | `769656d3ffd00c273551f3a207d6f56c9ed993f8e3bcf2aa99dfbed9c7b0323d` |
| `tests/preset/presets/tinker-logic.json` | CC0 1.0 | `157225d4282bebfb730e2d1c81d74bc0d97e8515f44fad4ecf316ce06a01453a` |
| `tests/preset/presets/toll-bridge.json` | CC0 1.0 | `ed4c770279bb6ac07183773e32c1e8fb13f5753dcf79846b9c329618a1cd9aab` |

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
