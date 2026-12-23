# Vendored MORS material

This directory mirrors files of the MORS repository, at their upstream paths (so relative paths inside them, such as
a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here: the files are
never edited in place; a change goes upstream and comes back by re-vendoring. Each file comes from the commit its row
names.

- Upstream: https://github.com/mors-rp/mors
- Commit: `ac777de5ccfdfb9532950bc4fcd4521637734089` (the default source commit)
- Note: tests/** and the rest from MORS branch tests-rev2 ac777de (pull request pending); the Preset spec, Lore spec and Lore schema from main 01fa16b (the 2026-12-23 Lore revision); re-vendor from one commit once the branches meet

Source commits:

- `ac777de` = `ac777de5ccfdfb9532950bc4fcd4521637734089` (Tests: review fixes for the Preset 0.1 fixtures), committed 2026-12-23T07:32:52+02:00; every file not listed with another commit
- `01fa16b` = `01fa16bb28bb5fef9e7599279f4a87c6772e9bb0` (Lore 0.1: revise with the agreed review findings and the editors' decisions), committed 2026-12-23T05:32:16+02:00

## Licences

As upstream `LICENSE.md` assigns them (copyright 2026 The MORS contributors):

- `spec/`: CC BY 4.0 (`LICENSES/CC-BY-4.0.txt`). Attribution: *MORS — Measurable Open Roleplay Standard,
  https://mors-rp.org, CC BY 4.0*.
- `schemas/`, `tests/`, `examples/`: CC0 1.0 (`LICENSES/CC0-1.0.txt`).
- `LICENSE.md` (an upstream root Markdown file): CC BY 4.0. `LICENSES/` is copied whole, so it also holds the
  Apache-2.0 text that upstream uses for its `tools/` (none of which is vendored).

The name "MORS" is not covered by these licences (upstream `TRADEMARK.md`, not vendored).

## Files

Every vendored file with its source commit and sha256. test/mors-preset/vendor.test.ts re-hashes each one, fails on
a file here that is not listed or a commit the list above does not name, and checks that
src/mors/preset/schema-0.1.json is a byte copy of the vendored schema.

| File | Licence | Commit | sha256 |
|---|---|---|---|
| `LICENSE.md` | CC BY 4.0 (a Markdown file in the upstream root) | `ac777de` | `4ee88f5f32b3f49d0c955cfc17e5a3d30ea3f07400a4e4cbe6cdbe6dc092f100` |
| `LICENSES/Apache-2.0.txt` | the licence texts themselves | `ac777de` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSES/CC-BY-4.0.txt` | the licence texts themselves | `ac777de` | `9e5f1b3c610b9c2da5c313bf81d577a7d1acec686bdb0384edefa6df0f90cd94` |
| `LICENSES/CC0-1.0.txt` | the licence texts themselves | `ac777de` | `a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499` |
| `examples/preset/lantern.json` | CC0 1.0 | `ac777de` | `b81c4f003a5e0c9d26dce91f4815c0a037d4486a4043331fd3e933a24c054c42` |
| `schemas/lore/0.1/schema.json` | CC0 1.0 | `01fa16b` | `ce31a12bdf78e40cb6d642063a32a65223856d0c036ca37f0472ab9b49ce59dd` |
| `schemas/preset/0.1/schema.json` | CC0 1.0 | `ac777de` | `bb2a0a13510101ee6bdf1233fce6003e2c9dc8ba1d0acb1c80df7b7dcadabe92` |
| `spec/lore/0.1/spec.md` | CC BY 4.0 | `01fa16b` | `0e0411dc5e5f73c8858bbebab5aea748be71ff374a623fe2da310907fc597d39` |
| `spec/preset/0.1/spec.md` | CC BY 4.0 | `01fa16b` | `08cfa3424483acdbe62a08f293c7e93be11bd91a91ae975762ad2d2ac5935200` |
| `tests/FORMAT.md` | CC0 1.0 | `ac777de` | `d0f441402a2cc149f0cedfb27e1e658efb7022938bb1687c5bb5ab81c3a3ec38` |
| `tests/README.md` | CC0 1.0 | `ac777de` | `9ce514630208e890b15e901dd44e7f23d2f9ec3a6bb6a2293dc33da181700e0e` |
| `tests/preset/cases/ferry-options.case.json` | CC0 1.0 | `ac777de` | `90b75465dfe0c22ef27ab62fccdee0b1d8596c8350c688dad78f8230bc17340f` |
| `tests/preset/cases/kettle-null-ops.case.json` | CC0 1.0 | `ac777de` | `0a25b1ef48cc0cacffbad19297565196454c7555a22011777ad341ab59f6ece0` |
| `tests/preset/cases/lantern.case.json` | CC0 1.0 | `ac777de` | `69e74a43c155005e9650cd069e8ca9892e698a9dfcf68e62b0401b61828bb551` |
| `tests/preset/cases/ledger-continue.case.json` | CC0 1.0 | `ac777de` | `7942525df7ef4197c3016ca4fd83101b32aa7ee4aac880b1d688cd6d24e121aa` |
| `tests/preset/cases/ledger-resume.case.json` | CC0 1.0 | `ac777de` | `f7306f54d14c27ebbeefd3c41f17c580490a0ec84905e586c4001b01d34d1a22` |
| `tests/preset/cases/ledger-state.case.json` | CC0 1.0 | `ac777de` | `8aa2bd130b504cc8546928fd241fb475dc554cc63f69298f1fa81393d37f6122` |
| `tests/preset/cases/lighthouse-layout.case.json` | CC0 1.0 | `ac777de` | `8037484a33c82eac533c19cb52bf0d0c47cb3c90b0324d9027dd024fb0268987` |
| `tests/preset/cases/lock-capture-fail.case.json` | CC0 1.0 | `ac777de` | `b956899ef03d734111eb7af6a0e7ea840620641929b908b4ae1046731d0dd197` |
| `tests/preset/cases/lock-stopped.case.json` | CC0 1.0 | `ac777de` | `971f7488cf53faf047a674f20a4a75e5c514dfd1ce2e41f1a8fc07c0664e91ec` |
| `tests/preset/cases/quay-empty-sources.case.json` | CC0 1.0 | `ac777de` | `0be9a7f6056303f41062b5295f007a14feb97c48013aaa1f049c11049a532e19` |
| `tests/preset/cases/signpost-transforms.case.json` | CC0 1.0 | `ac777de` | `0ed53d681f1089e24dffed97f2189107bf82d8d41b2c277bd62ca7349186fc58` |
| `tests/preset/cases/tinker-logic.case.json` | CC0 1.0 | `ac777de` | `9d33e5aa175deb28f71c0ac96ac4fead2ed287eec3cb47b05990a49bdd9726cd` |
| `tests/preset/cases/toll-depth-blocks.case.json` | CC0 1.0 | `ac777de` | `d05076a576c5953c2d9062ac07fd671f00e7d0d9851ea031aebdaa3e2befa14e` |
| `tests/preset/cases/toll-no-history.case.json` | CC0 1.0 | `ac777de` | `fcb33b000fe5ce382aa18489bbc7a93bbaf97c33b4df4fcee2229e63fe602aee` |
| `tests/preset/logic-cases.json` | CC0 1.0 | `ac777de` | `e93da346ecf55dd3cee7934572fc6cb8716dfaef44c3518db4946e9c5fe2a1ff` |
| `tests/preset/presets/ferry-options.json` | CC0 1.0 | `ac777de` | `0334fdd3fe6e203505a46303455b2bd45b11923164cf4ccaba1fd228bac94170` |
| `tests/preset/presets/kettle.json` | CC0 1.0 | `ac777de` | `8bd0641d54f65c0dcca6a5693c1a0c129fbe55e5954ea465cf6d6d20603938df` |
| `tests/preset/presets/ledger.json` | CC0 1.0 | `ac777de` | `ad1ed6aac2a9df2795478a8de7f22347b00efcb0b4ceef5ef7a13383dbe8ae28` |
| `tests/preset/presets/lighthouse-layout.json` | CC0 1.0 | `ac777de` | `a01385cacd31a211c0e4ea529c045c174f5bc7dfc8e96f3955a2cb8a7c49cd7d` |
| `tests/preset/presets/lock.json` | CC0 1.0 | `ac777de` | `220d3253b2d41cd765ebf19c29fb97531579c47cd4be03c274b00d77ff02d45c` |
| `tests/preset/presets/quay.json` | CC0 1.0 | `ac777de` | `75a36a63e11781d8b6dd0f362659fe6e70a5940f74369ac7a34f823ce95e9314` |
| `tests/preset/presets/signpost.json` | CC0 1.0 | `ac777de` | `b0757c84def0f240ff05212dc06d7090a960674639129c28e27d38638b4ff7c7` |
| `tests/preset/presets/tinker-logic.json` | CC0 1.0 | `ac777de` | `157225d4282bebfb730e2d1c81d74bc0d97e8515f44fad4ecf316ce06a01453a` |
| `tests/preset/presets/toll-bridge.json` | CC0 1.0 | `ac777de` | `ed4c770279bb6ac07183773e32c1e8fb13f5753dcf79846b9c329618a1cd9aab` |
| `tests/preset/presets/toll-gate.json` | CC0 1.0 | `ac777de` | `01374c72f4bd0ae00eaa05891c922399ca82b106c537695c2d5a183d40222c74` |

## Local changes

None.

## Re-vendoring

From the rp-core root, with a MORS checkout that has the commits. This set was made with:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit ac777de5ccfdfb9532950bc4fcd4521637734089 \
  --at spec/preset/0.1/spec.md@01fa16bb28bb5fef9e7599279f4a87c6772e9bb0 \
  --at spec/lore/0.1/spec.md@01fa16bb28bb5fef9e7599279f4a87c6772e9bb0 \
  --at schemas/lore/0.1/schema.json@01fa16bb28bb5fef9e7599279f4a87c6772e9bb0
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
```

The tool copies the listed paths with `git show <commit>:<path>` (never the checkout's working tree), removes
vendored files the commits no longer have, and rewrites this file, keeping the "Local changes" section. Then run
`TMPDIR=$HOME/.cache bun test test/mors-preset` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts.
