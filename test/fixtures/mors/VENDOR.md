# Vendored MORS material

This directory mirrors files of the MORS repository, at their upstream paths (so relative paths inside them, such as
a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here: the files are
never edited in place; a change goes upstream and comes back by re-vendoring. Each file comes from the commit its row
names.

- Upstream: https://github.com/mors-rp/mors
- Commit: `ac777de5ccfdfb9532950bc4fcd4521637734089` (the default source commit)
- Note: tests/lore/**, tests/FORMAT.md, tests/README.md and the three wharf files (Preset §6.3 cases) from MORS branch tests-lore 3ebdf89 (pull request pending); the other tests/preset files, the Preset schema, Lantern and the licences from tests-rev2 ac777de; the Preset spec, Lore spec and Lore schema from main 01fa16b. tests/FORMAT.md at tests-lore also carries wording of Preset 0.1 revision 3 (MORS 48777c2), which rp-core does not implement yet

Source commits:

- `ac777de` = `ac777de5ccfdfb9532950bc4fcd4521637734089` (Tests: review fixes for the Preset 0.1 fixtures), committed 2026-12-23T07:32:52+02:00; every file not listed with another commit
- `01fa16b` = `01fa16bb28bb5fef9e7599279f4a87c6772e9bb0` (Lore 0.1: revise with the agreed review findings and the editors' decisions), committed 2026-12-23T05:32:16+02:00
- `3ebdf89` = `3ebdf891a3c4d7afca5ea71a489d31bcac5dfa98` (Tests: native SillyTavern lore snapshots from rp-core's captures), committed 2026-12-23T09:03:05+02:00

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
| `tests/FORMAT.md` | CC0 1.0 | `3ebdf89` | `42bc60d02fa82e3cab4f08a8ebff21a796c47a7e184bf374eb9c5ec33a6830e6` |
| `tests/README.md` | CC0 1.0 | `3ebdf89` | `3994eb2f47a6a98272e5bf93f0184f4c142877cd0d089be168f916ad0aab34bf` |
| `tests/lore/README.md` | CC0 1.0 | `3ebdf89` | `fdc9a92341cbc3bdd189bd98b6045efd87f428e27e5e8bf21461f50561dfe2b0` |
| `tests/lore/books/bindings-char.json` | CC0 1.0 | `3ebdf89` | `d3a58b7f5956b31626b0653686a8fd5a2ce3930cc87d74391c294032c7ec590b` |
| `tests/lore/books/bindings-chat.json` | CC0 1.0 | `3ebdf89` | `4a825a8099d4478bf658872b2a35cfc64ec2b08804fd406b3b14773bdf8deaf1` |
| `tests/lore/books/boundary-cjk.json` | CC0 1.0 | `3ebdf89` | `a78aa6a638e1e73dcb199117e64951caaeac493578ad8b87bfeb6bcd32651f10` |
| `tests/lore/books/boundary-cyrillic.json` | CC0 1.0 | `3ebdf89` | `01833a6f3353a5d3fe00c5e0600db3cd41e948fa421ec030d3235e7d8d70e9fe` |
| `tests/lore/books/boundary-latin.json` | CC0 1.0 | `3ebdf89` | `73ef88aca2609734080c9733d23eb7f24f4087ef4658b30d3414770185699384` |
| `tests/lore/books/budget-book-sea.json` | CC0 1.0 | `3ebdf89` | `3dc7373b665d520bf9c949b184814f331d4c9c00d09b21a428ed387d521ab0f6` |
| `tests/lore/books/budget-book-town.json` | CC0 1.0 | `3ebdf89` | `20630cfdb60486aa121ad4dd5b44b8839bd674aa91ed66826ab54170170a4837` |
| `tests/lore/books/budget-exempt-held.json` | CC0 1.0 | `3ebdf89` | `1adbbd9af8516cd4f343c4b4882aa1dabbcd6521640d3d097c9fbc56a509c12e` |
| `tests/lore/books/budget-exempt.json` | CC0 1.0 | `3ebdf89` | `39f965201f1df143976fc66b0da8e37341c87ebb51ba4f7036332ebe5397a3d6` |
| `tests/lore/books/budget-merged-char.json` | CC0 1.0 | `3ebdf89` | `f58b6542ee9a0549be75c1d9fe74db7f5817c1f3f160ba6366742482d49ae619` |
| `tests/lore/books/budget-merged-chat.json` | CC0 1.0 | `3ebdf89` | `dbf85c37d2c2b20816d8e64f96944d739bdc13c5fdf514e77b7bcf05b355d4c9` |
| `tests/lore/books/candidates.json` | CC0 1.0 | `3ebdf89` | `4feaef0bab4d8de8fcf0dc5925834e8e6debd69a72b729f43431ad216c2b5357` |
| `tests/lore/books/filter-order.json` | CC0 1.0 | `3ebdf89` | `fa5b6a327d112be7a5718ca4268198fb9a3852d78e45963cdf6ecca2debc0125` |
| `tests/lore/books/greetings.json` | CC0 1.0 | `3ebdf89` | `5e438785bc6981bb84e80cb27d655c7a7cfdd88ae50d445c13faa91490b90535` |
| `tests/lore/books/group-multi.json` | CC0 1.0 | `3ebdf89` | `190cfb4f22e8741318a5d3537f4a1b5adb84320db3c15d9cc90fc636ee7207cf` |
| `tests/lore/books/group-order.json` | CC0 1.0 | `3ebdf89` | `02b3bb2a21dc1c5a0b59209ab7cbffb29d9b9aa5e4833de94f2a5443d52b0a8e` |
| `tests/lore/books/group-score.json` | CC0 1.0 | `3ebdf89` | `0dfb1ee1ee0b774a4945968cec3e05dcb836af1922ea65b715ac4d4d4db6f178` |
| `tests/lore/books/group-weight-inn.json` | CC0 1.0 | `3ebdf89` | `095e790745c80ebdf5b00df7b8d2fe7ad891dab20df9104af3c5c426d12d1212` |
| `tests/lore/books/group-weight-light.json` | CC0 1.0 | `3ebdf89` | `9773d6268da029868668289bbb0f109e7f54c89b0cff0fabe8cb6bc324aceef8` |
| `tests/lore/books/group-weight-quay.json` | CC0 1.0 | `3ebdf89` | `286120f109f2fcf280cb0df1994b586a03095d5abfc7a5feb3b5b9e1060cbf3b` |
| `tests/lore/books/namespace-canal.json` | CC0 1.0 | `3ebdf89` | `404de4b3c8bb817a88db1cdb69eae307fd50776949da9f397dc1099fedb07c58` |
| `tests/lore/books/namespace-inn.json` | CC0 1.0 | `3ebdf89` | `1af34bbacaaeb802ef0c60530e6ea3ad788084ec1921f9e101d9cb255306aca6` |
| `tests/lore/books/namespace-river.json` | CC0 1.0 | `3ebdf89` | `611526eb4236a0a1c286cc7311e94ffa685610d4dd096ba8ce0d9f81a2de686f` |
| `tests/lore/books/outlet.json` | CC0 1.0 | `3ebdf89` | `87ef06865120d15a189818ec561a02e22d0e2cc81e92c7ca4283bb4fcc1b1221` |
| `tests/lore/books/prefix.json` | CC0 1.0 | `3ebdf89` | `fde4d60e9ef1cfd5d0362b06a8be4ffceaaaeb4d7b4bce8b578b05c1486ffc5d` |
| `tests/lore/books/probability.json` | CC0 1.0 | `3ebdf89` | `7929583362a40679669b2501e2f6fb9e632a9eb7f8c9ad7498a7ee6d43deb4bc` |
| `tests/lore/books/recursion-0-tags.json` | CC0 1.0 | `3ebdf89` | `f447a4c711a8358dd68eb7625bb67d0f64c2f36fd4fb22e18e62450f2d8cf884` |
| `tests/lore/books/recursion-0.json` | CC0 1.0 | `3ebdf89` | `334982b636e44dd8ce27dbd86d1d518fde5b5c0e070b43173504fbd7ed196445` |
| `tests/lore/books/recursion-2.json` | CC0 1.0 | `3ebdf89` | `f1faca9338b4a0b35e801dde48f2cf6545f438d93996038c06d71e8442e42325` |
| `tests/lore/books/recursion-unlimited.json` | CC0 1.0 | `3ebdf89` | `719dcaa44049b9fe08be3acdac71da1abaa8a27cef622911f3c7718d5756cc61` |
| `tests/lore/books/retrieval.json` | CC0 1.0 | `3ebdf89` | `5c6381a296090d08216b8c7db512817b28a471b2128a47c442d710cae4998fcc` |
| `tests/lore/books/scan.json` | CC0 1.0 | `3ebdf89` | `3764d4bf01d9fedf6cc268ce6b6b8fd6cb15135ef617a02ce703716cc4f3db05` |
| `tests/lore/books/secondary.json` | CC0 1.0 | `3ebdf89` | `5465d1fb31b01264d62a96f96fd4853eaca9e28b07dbdf839acdc5e136364d8e` |
| `tests/lore/books/static-duplicate.json` | CC0 1.0 | `3ebdf89` | `261e2db2ae3802297b88b8cd0b098a38ec623311dca646bbc1df86cd2d65c440` |
| `tests/lore/books/static-parent-cycle.json` | CC0 1.0 | `3ebdf89` | `a8193c548f1ab45d8aa1f968ee41213a6aceb40ef0ff0764808a45fef3602d49` |
| `tests/lore/books/static-regex.json` | CC0 1.0 | `3ebdf89` | `c0f6ae5013350fb33728b59497fd58233f83e39bc9379e784538b7cca9196636` |
| `tests/lore/books/static-unknown-parent.json` | CC0 1.0 | `3ebdf89` | `f444329970d7e8a126eb50365ca088f40f2876c76eaa71e0623de9fcfd88ecd2` |
| `tests/lore/books/static-window.json` | CC0 1.0 | `3ebdf89` | `cba5b7c97b6b52ffb09d64b0c4a9fc36a21c2f6cc7548ef8081e005b68ef0c3e` |
| `tests/lore/books/static-zero-weights.json` | CC0 1.0 | `3ebdf89` | `0aef0e2baf17c9227e7dbc75107c5a54d5ef725fa8fb2158b0cf9b22681fe115` |
| `tests/lore/books/tags.json` | CC0 1.0 | `3ebdf89` | `1782483761116a46878f4877c4045d041b058bd709d13cd1b308041f379f1a1e` |
| `tests/lore/books/timers.json` | CC0 1.0 | `3ebdf89` | `fcb26b1d5b0340073929b35fc755dbb3f19993524da83e53f9faceea51563b83` |
| `tests/lore/books/unsupported.json` | CC0 1.0 | `3ebdf89` | `c8c8ee4fa647779fce6399d1bfb5d3153686673e06c039141bec443f5813ab76` |
| `tests/lore/books/window.json` | CC0 1.0 | `3ebdf89` | `1bf744ec7a42cd5a9b94f9435bd3f51231ef23bbda18e162dfb9262d7330ce31` |
| `tests/lore/cases/lore-bindings-01.case.json` | CC0 1.0 | `3ebdf89` | `77c5986b6ae09821db19dec1fb42fe67dd812b1a790643ea418ad5f118e19411` |
| `tests/lore/cases/lore-boundary-cjk-01.case.json` | CC0 1.0 | `3ebdf89` | `61fa295fb0980ebe3f5926b92b2d005988a30648597514d84eb563703ebe9dd4` |
| `tests/lore/cases/lore-boundary-cyrillic-01.case.json` | CC0 1.0 | `3ebdf89` | `0df45e4bf88f7437270e968b354b8cff9ff6ad888c8d01627b8e82398fef69a2` |
| `tests/lore/cases/lore-boundary-latin-01.case.json` | CC0 1.0 | `3ebdf89` | `c03d20e49d7789996092e15670098f04564b6b4485e90ca7f451fdc34b973db9` |
| `tests/lore/cases/lore-budget-book-01.case.json` | CC0 1.0 | `3ebdf89` | `f4f084096b44b087e1ac6d8fdaafc78f23bd1de75f7cf860863932ead4f29033` |
| `tests/lore/cases/lore-budget-exempt-01.case.json` | CC0 1.0 | `3ebdf89` | `d5b0c17014374beed6e42655ef6c9b4e263cc0018cbc3f8bc7afced3f20eb1ad` |
| `tests/lore/cases/lore-budget-exempt-02.case.json` | CC0 1.0 | `3ebdf89` | `2aff5800ca8bca72daa894dc672f80346ade498995f3158d858ed91abb8ed67a` |
| `tests/lore/cases/lore-budget-merged-01.case.json` | CC0 1.0 | `3ebdf89` | `32d5274de492d723dc913ff62acc21d34bbf58aa4ae2ebac437b24c7b0a91686` |
| `tests/lore/cases/lore-candidates-01.case.json` | CC0 1.0 | `3ebdf89` | `4ec8444c7ba0f066da795c1ff72cf3cfc50268937e60d2ae32d11fb962924af7` |
| `tests/lore/cases/lore-filter-order-01.case.json` | CC0 1.0 | `3ebdf89` | `fe858310ad871ae051bac26fdc2ea70311dc5c424774169b92f4520a21d11dc2` |
| `tests/lore/cases/lore-greetings-01.case.json` | CC0 1.0 | `3ebdf89` | `4687f5c75dcc932487a2322c16a5711f48792cd52aac94ad8ae094e21ab217bc` |
| `tests/lore/cases/lore-group-multi-01.case.json` | CC0 1.0 | `3ebdf89` | `c8fc73a26b28de3f6c73071ba44ef8cbddf8ecc51d77f219c9b345df3d735c04` |
| `tests/lore/cases/lore-group-order-01.case.json` | CC0 1.0 | `3ebdf89` | `7813c207197773a9622398df47228b9c825b8092002047ef4c7367402e5ab0cf` |
| `tests/lore/cases/lore-group-score-01.case.json` | CC0 1.0 | `3ebdf89` | `9023047126e48f6303ceb59779fb29e8e0c51cf6a662d99516db6ed385e9a46d` |
| `tests/lore/cases/lore-group-weight-01.case.json` | CC0 1.0 | `3ebdf89` | `9697629309159a811d81d8b88952dbf0deab6cd3078d2b4774823eff2dd27693` |
| `tests/lore/cases/lore-namespace-01.case.json` | CC0 1.0 | `3ebdf89` | `64a64635bc830e7542164ab38efa1555d22bdaed0ebe1e7807b7aa56d7d52f98` |
| `tests/lore/cases/lore-outlet-01.case.json` | CC0 1.0 | `3ebdf89` | `d7a9ea6abbff33b801279d2eeef2ea45d0dd21a71617ddbe49cdc8c1c7beb200` |
| `tests/lore/cases/lore-prefix-01.case.json` | CC0 1.0 | `3ebdf89` | `54e5d8311729bfcb6dcd535899822f51572dfb0954767b1ea686906a65f1544f` |
| `tests/lore/cases/lore-probability-01.case.json` | CC0 1.0 | `3ebdf89` | `e0d70f60e60d291e8bbe8d9c3aabff83c37bffd2dc062744daa094709bb118e2` |
| `tests/lore/cases/lore-recursion-0-01.case.json` | CC0 1.0 | `3ebdf89` | `4368c1d83d74c2d81282084085e67e119041cfd9b1275acae5452efd3d0a53db` |
| `tests/lore/cases/lore-recursion-0-tags-01.case.json` | CC0 1.0 | `3ebdf89` | `992c79b45ba2b49c3912180601b8c18ddc5d3f998918192bb93787f1edaf1d7b` |
| `tests/lore/cases/lore-recursion-2-01.case.json` | CC0 1.0 | `3ebdf89` | `33e677c008ed05c146ac50486a67be5be35fbe1e8396c57021e27d5a0dfca28f` |
| `tests/lore/cases/lore-recursion-unlimited-01.case.json` | CC0 1.0 | `3ebdf89` | `c0376be27cb924a99f6a770c336ef469cc82e22e58e52359310c2ea4145d6b9a` |
| `tests/lore/cases/lore-retrieval-01.case.json` | CC0 1.0 | `3ebdf89` | `b6bab3de1131fed9979c17a3a27eeac53cd50bb7885ebcc8cab4669a55860118` |
| `tests/lore/cases/lore-scan-01.case.json` | CC0 1.0 | `3ebdf89` | `d6edde7448f89c3039b3e5a76857ac549e66cc59707a4e132d6a2e865aff222d` |
| `tests/lore/cases/lore-secondary-01.case.json` | CC0 1.0 | `3ebdf89` | `3de0a11d32173161809f491d2a91aaf313d5a1b93aabe7274f6fb371a65095b4` |
| `tests/lore/cases/lore-static-duplicate-01.case.json` | CC0 1.0 | `3ebdf89` | `95280649e2c5706d30b707cc990c790e0c2794c4b5eb5a43a83af31edaed45ce` |
| `tests/lore/cases/lore-static-parent-cycle-01.case.json` | CC0 1.0 | `3ebdf89` | `13f649cf3209c9d454c319fff6f0f5863f21c16dac7cefc116996428884d5445` |
| `tests/lore/cases/lore-static-regex-01.case.json` | CC0 1.0 | `3ebdf89` | `13facd4c58a620ed6e2b7f16c883ff931292548350f59f7ce0ccff505793b261` |
| `tests/lore/cases/lore-static-unknown-parent-01.case.json` | CC0 1.0 | `3ebdf89` | `2c67853563af14af2465848be27678e799e8cdee8947438aa5a2d4dba3781052` |
| `tests/lore/cases/lore-static-window-01.case.json` | CC0 1.0 | `3ebdf89` | `6caa046bba7c92a32729d373f6e682d8b454d0bc66eab490f5a94f30c27d4827` |
| `tests/lore/cases/lore-static-zero-weights-01.case.json` | CC0 1.0 | `3ebdf89` | `b4a7593d15c58c1dc314224ed21d8cbfb4694f024e1d1639ffc6424afa91d1cc` |
| `tests/lore/cases/lore-tags-01.case.json` | CC0 1.0 | `3ebdf89` | `f322f33ff012c2f5ec8caf48b6b3b040181cffc59b0e4d056c9faec00990e963` |
| `tests/lore/cases/lore-timers-swipe-01.case.json` | CC0 1.0 | `3ebdf89` | `2097be6b10b8e777b665f9b967bbf19ab69500a3bb0296e79738ce175142ad16` |
| `tests/lore/cases/lore-timers-swipe-02.case.json` | CC0 1.0 | `3ebdf89` | `f9e5c2c370f38273ca293f7310ec6d2c653e6c8eefd200ea9b2205621afa4101` |
| `tests/lore/cases/lore-unsupported-01.case.json` | CC0 1.0 | `3ebdf89` | `f6e875e23d4a0af2c96dd7aac8762af836234c6b0dee353bc31bc1c8c07916ed` |
| `tests/lore/cases/lore-window-01.case.json` | CC0 1.0 | `3ebdf89` | `542fcae29c49cce0f344b35d5ee7eb932078d95cf8943146f9dcd9ecba1d2522` |
| `tests/lore/native/sillytavern/README.md` | CC0 1.0 | `3ebdf89` | `d831d6f46ea4173d356c87b8eb98cee6f4e745b448810613d06e6216869eab26` |
| `tests/lore/native/sillytavern/books/depth-sources.json` | CC0 1.0 | `3ebdf89` | `1c0e9d1ed2b9271ceebe206653193d4f96644ce3bc092c16e37bf22fa0c230f5` |
| `tests/lore/native/sillytavern/books/wi-budget.json` | CC0 1.0 | `3ebdf89` | `bd10b0395430e79842848aedd202762199dc8d4e18e0506f3edb9eaa84921b18` |
| `tests/lore/native/sillytavern/books/wi-keys.json` | CC0 1.0 | `3ebdf89` | `f1736d49dcf5d15f04f896831ea434306571584e3346fbf6879fdc89558b0c08` |
| `tests/lore/native/sillytavern/books/wi-positions.json` | CC0 1.0 | `3ebdf89` | `08587c0d0ddb91bfaa0081b88f51da558ac25739c8f99c23d7500d3693ac62d8` |
| `tests/lore/native/sillytavern/books/wi-recursion.json` | CC0 1.0 | `3ebdf89` | `3d0bbc10942024e474c82869d5f3ff9b65566d7fcada8e292472499190b9a316` |
| `tests/lore/native/sillytavern/cases/depth-sources.case.json` | CC0 1.0 | `3ebdf89` | `ccf69225f515ec356e48e00f12733e73e901b27c913161d0d4ab2ef2f69499e1` |
| `tests/lore/native/sillytavern/cases/wi-budget.case.json` | CC0 1.0 | `3ebdf89` | `4d5960011f275a06dc0e07cfcea5a37a3564b912c6b5f2443a743d348f0b8fdd` |
| `tests/lore/native/sillytavern/cases/wi-keys.case.json` | CC0 1.0 | `3ebdf89` | `5ec770a315326e2457a2d883235cd6940a8ea0ae6f3352715ac9798556ec6f9b` |
| `tests/lore/native/sillytavern/cases/wi-positions.case.json` | CC0 1.0 | `3ebdf89` | `98c5d7bcd9533a564d4d2dd3caec9c1c806bd6115a158415673bd17a0313c280` |
| `tests/lore/native/sillytavern/cases/wi-recursion.case.json` | CC0 1.0 | `3ebdf89` | `983af1df4155b794cd134813f3e0514ca311f8cd4496b9ffeb743d07ceba7a40` |
| `tests/lore/roll-vectors.json` | CC0 1.0 | `3ebdf89` | `7c0d1507af58edcc31e91e679c44dfbfbc453bf8f1fb2035881db5e7cff949da` |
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
| `tests/preset/cases/wharf-lore-slots.case.json` | CC0 1.0 | `3ebdf89` | `d6b61f6982a3024faa45fb81f675b6bfcb3d18f3106f760290600756d39216d3` |
| `tests/preset/cases/wharf-note-off.case.json` | CC0 1.0 | `3ebdf89` | `4b364f794b98a4b57a449037800ebd5fea4e877b2487d29a5c316e3a66fed19b` |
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
| `tests/preset/presets/wharf.json` | CC0 1.0 | `3ebdf89` | `7634d1c6580f84f64ea045407c4c8d056a9c571336de0ba3976c803088854734` |

## Local changes

None.

## Re-vendoring

From the rp-core root, with a MORS checkout that has the commits. This set was made with:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit ac777de5ccfdfb9532950bc4fcd4521637734089 \
  --at spec/preset/0.1/spec.md@01fa16bb28bb5fef9e7599279f4a87c6772e9bb0 \
  --at spec/lore/0.1/spec.md@01fa16bb28bb5fef9e7599279f4a87c6772e9bb0 \
  --at schemas/lore/0.1/schema.json@01fa16bb28bb5fef9e7599279f4a87c6772e9bb0 \
  --at tests/FORMAT.md@3ebdf891a3c4d7afca5ea71a489d31bcac5dfa98 \
  --at tests/README.md@3ebdf891a3c4d7afca5ea71a489d31bcac5dfa98 \
  --at tests/lore/@3ebdf891a3c4d7afca5ea71a489d31bcac5dfa98 \
  --at tests/preset/cases/wharf-lore-slots.case.json@3ebdf891a3c4d7afca5ea71a489d31bcac5dfa98 \
  --at tests/preset/cases/wharf-note-off.case.json@3ebdf891a3c4d7afca5ea71a489d31bcac5dfa98 \
  --at tests/preset/presets/wharf.json@3ebdf891a3c4d7afca5ea71a489d31bcac5dfa98
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
```

The tool copies the listed paths with `git show <commit>:<path>` (never the checkout's working tree), removes
vendored files the commits no longer have, and rewrites this file, keeping the "Local changes" section. Then run
`TMPDIR=$HOME/.cache bun test test/mors-preset test/mors-lore` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts, and the KNOWN and UNSUPPORTED lists
in test/mors-lore/cases.test.ts.
