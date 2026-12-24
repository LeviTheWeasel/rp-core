# Vendored MORS material

This directory mirrors files of the MORS repository, at their upstream paths (so relative paths inside them, such as
a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here: the files are
never edited in place; a change goes upstream and comes back by re-vendoring. Each file comes from the commit its row
names.

- Upstream: https://github.com/mors-rp/mors
- Commit: `c7b9747653bdf362a324608f1c9066ce9f4d3df9` (the default source commit)
- Note: spec, schemas and tests from main c7b9747 (Lore 0.1 revision 6, Preset 0.1 revision 8, Trace 0.2 revision 5; merge of the Trace 0.3 review, PR #10); the new and changed test files from MORS tests-rev7 (5fad9b8 Lore revision 5 and 6 fixtures, 61d770d Preset revision 7 and 8 fixtures, c96a626 review fixes)

Source commits:

- `c7b9747` = `c7b9747653bdf362a324608f1c9066ce9f4d3df9` (Merge pull request #10 from MORS-RP/trace-0.3), committed 2026-12-24T17:59:38+02:00; every file not listed with another commit
- `c96a626` = `c96a6265d0b43281d5a834e75eebc531e58c85e2` (Tests: review fixes for the revision 5-8 fixtures), committed 2026-12-24T21:01:42+02:00
- `5fad9b8` = `5fad9b8ee4b5eadc2a4f297b14c7f526f4282643` (Tests: Lore 0.1 revision 5 and 6 fixtures), committed 2026-12-24T21:01:42+02:00
- `61d770d` = `61d770d92b75c747d841e05368ceea321cbdd100` (Tests: Preset 0.1 revision 7 and 8 fixtures (budget, duplicate sources, refused files)), committed 2026-12-24T21:01:42+02:00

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
src/mors/preset/schema-0.1.json is a byte copy of the vendored Preset schema; test/mors-lore/check.test.ts checks
that src/mors/lore/schema-0.1.json is a byte copy of the vendored Lore schema.

| File | Licence | Commit | sha256 |
|---|---|---|---|
| `LICENSE.md` | CC BY 4.0 (a Markdown file in the upstream root) | `c7b9747` | `1f19370cd3223d62085b8352f92b988eb036c132e773a966a4edcff21c318176` |
| `LICENSES/Apache-2.0.txt` | the licence texts themselves | `c7b9747` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSES/CC-BY-4.0.txt` | the licence texts themselves | `c7b9747` | `9e5f1b3c610b9c2da5c313bf81d577a7d1acec686bdb0384edefa6df0f90cd94` |
| `LICENSES/CC0-1.0.txt` | the licence texts themselves | `c7b9747` | `a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499` |
| `examples/preset/lantern.json` | CC0 1.0 | `c7b9747` | `b81c4f003a5e0c9d26dce91f4815c0a037d4486a4043331fd3e933a24c054c42` |
| `examples/trace/harbor-town.json` | CC0 1.0 | `c7b9747` | `b58c3e35be671a87962e7e2cbf814927851e646e7bed0f910b99d0c6152faba5` |
| `schemas/lore/0.1/schema.json` | CC0 1.0 | `c7b9747` | `e269468a06898df7e69e1074d97de36db9adde701654c0e3723559b99a534c9a` |
| `schemas/preset/0.1/schema.json` | CC0 1.0 | `c7b9747` | `9ea1709c88f83d8adf0002a674f478d87e8ef53c869eb552a8857cefdb68d87f` |
| `schemas/trace/0.2/schema.json` | CC0 1.0 | `c7b9747` | `f81debe663c7fdd0a474c8ccab4b9aa3287282dae7008ad0e2c7c9510f0658d6` |
| `spec/lore/0.1/spec.md` | CC BY 4.0 | `c7b9747` | `2a2dcbaef8dddec2c2565f048015bac7756cc72d11c8f3823dc5e25b460fb392` |
| `spec/preset/0.1/spec.md` | CC BY 4.0 | `c7b9747` | `41defc00f6b693c6d4e9561ff0fe42ae0734206e60a12302a5e3b261750c9229` |
| `spec/trace/0.2/spec.md` | CC BY 4.0 | `c7b9747` | `4c20f81fe5b6b5560ce5492e3eac37c8b6aec4bb9df8160b3aef28f2f0ab7c94` |
| `tests/FORMAT.md` | CC0 1.0 | `c7b9747` | `ec28e3d376fd0711ca2fab907811bd4b2e5634aea952bfe5ed6d885c03a3cf1d` |
| `tests/README.md` | CC0 1.0 | `c96a626` | `6bd07c1c55e634d11f724205731c41dfd5e8a7369e4a7de833b477bb50c84e0c` |
| `tests/lore/README.md` | CC0 1.0 | `c96a626` | `7c219592d423758ba35be59a21373e245897ac61f3862aa25fb3305425b67ddb` |
| `tests/lore/books/bell-tower.json` | CC0 1.0 | `c7b9747` | `0c75d390ca5ec644ff63a585d447110e2eb94533b888507251e9b7e385d3fd6a` |
| `tests/lore/books/bindings-char.json` | CC0 1.0 | `c7b9747` | `d3a58b7f5956b31626b0653686a8fd5a2ce3930cc87d74391c294032c7ec590b` |
| `tests/lore/books/bindings-chat.json` | CC0 1.0 | `c7b9747` | `4a825a8099d4478bf658872b2a35cfc64ec2b08804fd406b3b14773bdf8deaf1` |
| `tests/lore/books/boundary-cjk.json` | CC0 1.0 | `c7b9747` | `a78aa6a638e1e73dcb199117e64951caaeac493578ad8b87bfeb6bcd32651f10` |
| `tests/lore/books/boundary-cyrillic.json` | CC0 1.0 | `c7b9747` | `01833a6f3353a5d3fe00c5e0600db3cd41e948fa421ec030d3235e7d8d70e9fe` |
| `tests/lore/books/boundary-latin.json` | CC0 1.0 | `c7b9747` | `73ef88aca2609734080c9733d23eb7f24f4087ef4658b30d3414770185699384` |
| `tests/lore/books/budget-book-sea.json` | CC0 1.0 | `c7b9747` | `3dc7373b665d520bf9c949b184814f331d4c9c00d09b21a428ed387d521ab0f6` |
| `tests/lore/books/budget-book-town.json` | CC0 1.0 | `c7b9747` | `20630cfdb60486aa121ad4dd5b44b8839bd674aa91ed66826ab54170170a4837` |
| `tests/lore/books/budget-exempt-held.json` | CC0 1.0 | `c7b9747` | `1adbbd9af8516cd4f343c4b4882aa1dabbcd6521640d3d097c9fbc56a509c12e` |
| `tests/lore/books/budget-exempt.json` | CC0 1.0 | `c7b9747` | `39f965201f1df143976fc66b0da8e37341c87ebb51ba4f7036332ebe5397a3d6` |
| `tests/lore/books/budget-fraction-dark.json` | CC0 1.0 | `c7b9747` | `a0cb004673ca231a2f2fa23995280aed19836184046a729c727918730fe35294` |
| `tests/lore/books/budget-fraction.json` | CC0 1.0 | `c7b9747` | `bd0a54c6e5762b5d20885dc41122e656cce76436903e709ef009f28c916b829e` |
| `tests/lore/books/budget-merged-char.json` | CC0 1.0 | `c7b9747` | `f58b6542ee9a0549be75c1d9fe74db7f5817c1f3f160ba6366742482d49ae619` |
| `tests/lore/books/budget-merged-chat.json` | CC0 1.0 | `c7b9747` | `dbf85c37d2c2b20816d8e64f96944d739bdc13c5fdf514e77b7bcf05b355d4c9` |
| `tests/lore/books/candidates.json` | CC0 1.0 | `c7b9747` | `4feaef0bab4d8de8fcf0dc5925834e8e6debd69a72b729f43431ad216c2b5357` |
| `tests/lore/books/empty-depth.json` | CC0 1.0 | `c7b9747` | `ea38d5f934bf85b7cef7f601aa360c9d0dbaff70014f088f97c5bd4ee05edeb9` |
| `tests/lore/books/filter-order-forge.json` | CC0 1.0 | `5fad9b8` | `d4b811a1cdbf3b135a61596e753a85fb7f04aa37ed0cd85bd6f90da3450c3ccd` |
| `tests/lore/books/filter-order-kiln.json` | CC0 1.0 | `5fad9b8` | `083d82880494a69ebe5e0f08ac7d20fea73e29da88f6f72389f6e23d6393fb47` |
| `tests/lore/books/filter-order-yard.json` | CC0 1.0 | `c7b9747` | `720d32dd5d16412c073c70f2206d17fb64158b6bd4aa0e9793010ab84ac9a704` |
| `tests/lore/books/filter-order.json` | CC0 1.0 | `c7b9747` | `fa5b6a327d112be7a5718ca4268198fb9a3852d78e45963cdf6ecca2debc0125` |
| `tests/lore/books/greetings.json` | CC0 1.0 | `c7b9747` | `5e438785bc6981bb84e80cb27d655c7a7cfdd88ae50d445c13faa91490b90535` |
| `tests/lore/books/group-multi.json` | CC0 1.0 | `c7b9747` | `190cfb4f22e8741318a5d3537f4a1b5adb84320db3c15d9cc90fc636ee7207cf` |
| `tests/lore/books/group-order.json` | CC0 1.0 | `c7b9747` | `02b3bb2a21dc1c5a0b59209ab7cbffb29d9b9aa5e4833de94f2a5443d52b0a8e` |
| `tests/lore/books/group-score.json` | CC0 1.0 | `c7b9747` | `0dfb1ee1ee0b774a4945968cec3e05dcb836af1922ea65b715ac4d4d4db6f178` |
| `tests/lore/books/group-select-ferry.json` | CC0 1.0 | `c7b9747` | `6d9449ab2aebf139ca03cd27b6f6544040385be37570b251c7c41994dbe311b8` |
| `tests/lore/books/group-select-inn.json` | CC0 1.0 | `c7b9747` | `836b04192c22edf62e8389dbcad7f053867253587613ae8cdd5432da55e66cf9` |
| `tests/lore/books/group-select-invalid.json` | CC0 1.0 | `c7b9747` | `66edf6e5d82d2f51ac9a69f93f4db51d6c9a05a2860680c63d2e89d2b9a3f655` |
| `tests/lore/books/group-select-lamps.json` | CC0 1.0 | `c7b9747` | `5f41a85218675bca42ca605a784b08d64c0dab5eed71431b1d21446107ab992f` |
| `tests/lore/books/group-select-signal.json` | CC0 1.0 | `5fad9b8` | `9189fdebe2d9ebd4ea0fefdd549ddddbfbba335382bf6ee0ba89983644d539da` |
| `tests/lore/books/group-weight-inn.json` | CC0 1.0 | `c7b9747` | `095e790745c80ebdf5b00df7b8d2fe7ad891dab20df9104af3c5c426d12d1212` |
| `tests/lore/books/group-weight-lamp-room.json` | CC0 1.0 | `5fad9b8` | `c976512949ba68b48a4b712440a1ea5f19d56d4070554ef143ff93694a951551` |
| `tests/lore/books/group-weight-light.json` | CC0 1.0 | `c7b9747` | `9773d6268da029868668289bbb0f109e7f54c89b0cff0fabe8cb6bc324aceef8` |
| `tests/lore/books/group-weight-quay.json` | CC0 1.0 | `c7b9747` | `286120f109f2fcf280cb0df1994b586a03095d5abfc7a5feb3b5b9e1060cbf3b` |
| `tests/lore/books/group-weight-ropewalk.json` | CC0 1.0 | `c7b9747` | `61c10fd7a9d3e19a9fce4e12d381befcf6b7414b1af83d186a545e4bfe0b67e3` |
| `tests/lore/books/group-weight-terrace.json` | CC0 1.0 | `5fad9b8` | `ff278787ed4a4e4c071521d54cd913ae23df3a10b80fb3e080300db6c6e21648` |
| `tests/lore/books/names.json` | CC0 1.0 | `c7b9747` | `c3dfb3ab3bd3e7da0e18a089667dd3908949035695a7f4dd6342ef7af1d24e8a` |
| `tests/lore/books/namespace-canal.json` | CC0 1.0 | `c7b9747` | `404de4b3c8bb817a88db1cdb69eae307fd50776949da9f397dc1099fedb07c58` |
| `tests/lore/books/namespace-inn.json` | CC0 1.0 | `c7b9747` | `1af34bbacaaeb802ef0c60530e6ea3ad788084ec1921f9e101d9cb255306aca6` |
| `tests/lore/books/namespace-river.json` | CC0 1.0 | `c7b9747` | `611526eb4236a0a1c286cc7311e94ffa685610d4dd096ba8ce0d9f81a2de686f` |
| `tests/lore/books/note-off-lock.json` | CC0 1.0 | `c7b9747` | `65b963ba252959855042897d14afa74e3a885f10483671facdf0191939051b00` |
| `tests/lore/books/outlet-empty.json` | CC0 1.0 | `c7b9747` | `9e509cf5b0dd09205e8d8de1200016ce7a954c9d58240d85c3cf815aa5dacc18` |
| `tests/lore/books/outlet.json` | CC0 1.0 | `c7b9747` | `7dd2369d325babd8c25c119dc1990b398a792c5bd930216090001f1d25fca62a` |
| `tests/lore/books/prefix.json` | CC0 1.0 | `c7b9747` | `fde4d60e9ef1cfd5d0362b06a8be4ffceaaaeb4d7b4bce8b578b05c1486ffc5d` |
| `tests/lore/books/probability.json` | CC0 1.0 | `c7b9747` | `7929583362a40679669b2501e2f6fb9e632a9eb7f8c9ad7498a7ee6d43deb4bc` |
| `tests/lore/books/recursion-0-tags.json` | CC0 1.0 | `c7b9747` | `f447a4c711a8358dd68eb7625bb67d0f64c2f36fd4fb22e18e62450f2d8cf884` |
| `tests/lore/books/recursion-0.json` | CC0 1.0 | `c7b9747` | `334982b636e44dd8ce27dbd86d1d518fde5b5c0e070b43173504fbd7ed196445` |
| `tests/lore/books/recursion-2.json` | CC0 1.0 | `c7b9747` | `f1faca9338b4a0b35e801dde48f2cf6545f438d93996038c06d71e8442e42325` |
| `tests/lore/books/recursion-exclude-keep.json` | CC0 1.0 | `c7b9747` | `ebd391e997f7a661edd0ca46dee802363a0fead738e0944f6186335584e3c7ab` |
| `tests/lore/books/recursion-exclude-light.json` | CC0 1.0 | `5fad9b8` | `b280ffd863ab2e689baf91d0acb5b746bbe015fc1bd52c1db362ea6c7a958cc4` |
| `tests/lore/books/recursion-exclude-reef.json` | CC0 1.0 | `c7b9747` | `b2f0daa3bc7c4542fed7f2e3d232c0e2498fb4f795927f8df4daddc290eaeecd` |
| `tests/lore/books/recursion-exclude-wall.json` | CC0 1.0 | `c7b9747` | `c0dd9b43502363ad19d47179dbd30158254b57f1af5a767e8a06c5215aa5668c` |
| `tests/lore/books/recursion-unlimited.json` | CC0 1.0 | `c7b9747` | `719dcaa44049b9fe08be3acdac71da1abaa8a27cef622911f3c7718d5756cc61` |
| `tests/lore/books/reserved-pier.json` | CC0 1.0 | `5fad9b8` | `f9592ce92be2fc7d6c55213e858c351fc7bb8e505c0b8095512e8be2da87c07f` |
| `tests/lore/books/retrieval.json` | CC0 1.0 | `c7b9747` | `5c6381a296090d08216b8c7db512817b28a471b2128a47c442d710cae4998fcc` |
| `tests/lore/books/scan-anchors.json` | CC0 1.0 | `c7b9747` | `1946bc4012dc3f509a8b53997b9d5e676bd559bb44ac107e33d1777b951fe6a0` |
| `tests/lore/books/scan-depth.json` | CC0 1.0 | `c7b9747` | `d8c9664bf1f9470d28517c279fdb303efc4e780d8c71c506b95093f72d6ecfed` |
| `tests/lore/books/scan-join.json` | CC0 1.0 | `c7b9747` | `58f22354eb6510d61348f3b7976bde42cbf70bb88c676416711b18c9092a57b9` |
| `tests/lore/books/scan.json` | CC0 1.0 | `c7b9747` | `3764d4bf01d9fedf6cc268ce6b6b8fd6cb15135ef617a02ce703716cc4f3db05` |
| `tests/lore/books/secondary.json` | CC0 1.0 | `c7b9747` | `5465d1fb31b01264d62a96f96fd4853eaca9e28b07dbdf839acdc5e136364d8e` |
| `tests/lore/books/slot-order-pennants.json` | CC0 1.0 | `5fad9b8` | `53d5bc4d1ea60eb857304a8c9045a511603e9e27a83544dbaa63e6b323acf98c` |
| `tests/lore/books/static-disabled-invalid.json` | CC0 1.0 | `c7b9747` | `64f1c34baf95161cfbaa992d59402dde3eb9bc4668ddc0b0ae5ff2c388c536dc` |
| `tests/lore/books/static-duplicate.json` | CC0 1.0 | `c7b9747` | `261e2db2ae3802297b88b8cd0b098a38ec623311dca646bbc1df86cd2d65c440` |
| `tests/lore/books/static-empty-match-gauge.json` | CC0 1.0 | `c7b9747` | `4bdd2ce529987b26428e85acb85fec4da0e79401cca786fbca02b0a7a17f8736` |
| `tests/lore/books/static-empty-match.json` | CC0 1.0 | `c7b9747` | `ae07501be87173dd6daa0e60da8b3c3fbb3f6a67b7e3bc42b237c3fec3358a40` |
| `tests/lore/books/static-lint-invalid.json` | CC0 1.0 | `c7b9747` | `ef7e626772a39c9df74ca5cdb3b4a2bcefbb9d325626b6541e5637a74fbef4fb` |
| `tests/lore/books/static-parent-cycle.json` | CC0 1.0 | `c7b9747` | `a8193c548f1ab45d8aa1f968ee41213a6aceb40ef0ff0764808a45fef3602d49` |
| `tests/lore/books/static-regex.json` | CC0 1.0 | `c7b9747` | `c0f6ae5013350fb33728b59497fd58233f83e39bc9379e784538b7cca9196636` |
| `tests/lore/books/static-unknown-parent.json` | CC0 1.0 | `c7b9747` | `f444329970d7e8a126eb50365ca088f40f2876c76eaa71e0623de9fcfd88ecd2` |
| `tests/lore/books/static-window.json` | CC0 1.0 | `c7b9747` | `cba5b7c97b6b52ffb09d64b0c4a9fc36a21c2f6cc7548ef8081e005b68ef0c3e` |
| `tests/lore/books/static-zero-weights-loft.json` | CC0 1.0 | `c7b9747` | `7e618d414588822f37c46206afdcae6b8c57e429aee2b43214de599ede4fbc3e` |
| `tests/lore/books/static-zero-weights.json` | CC0 1.0 | `c7b9747` | `0aef0e2baf17c9227e7dbc75107c5a54d5ef725fa8fb2158b0cf9b22681fe115` |
| `tests/lore/books/tags.json` | CC0 1.0 | `c7b9747` | `1782483761116a46878f4877c4045d041b058bd709d13cd1b308041f379f1a1e` |
| `tests/lore/books/tide-board.json` | CC0 1.0 | `c7b9747` | `2c83c74fe3da6c6a3e47a66738080999119042f6ab311fb61355f9efd81324e0` |
| `tests/lore/books/timers.json` | CC0 1.0 | `c7b9747` | `463834114dec10b87f594c5f6ce950e31bccb4befae9e4fda966edfd1460d79d` |
| `tests/lore/books/unsupported-fallback-order.json` | CC0 1.0 | `c7b9747` | `145e2b26e743ee70b4b69a60d84b1a1ea2ebb0495a75b1dd543aa82032ffd4b7` |
| `tests/lore/books/unsupported-note-slots.json` | CC0 1.0 | `c7b9747` | `85f703582890d75cc8e7f01f10d2564750cab59d238b885001dc34eaf23fc7ed` |
| `tests/lore/books/unsupported-precedence.json` | CC0 1.0 | `c7b9747` | `69d48fcd0969d01ef8cae63f11412f97225ec1084c3e79659bd854b4d51d487a` |
| `tests/lore/books/unsupported-regex-buoys.json` | CC0 1.0 | `c7b9747` | `20b6c68dc9a235d71d0443e0c85a79f4af55e595e6f0341ad8f69f5f2fcc20a6` |
| `tests/lore/books/unsupported.json` | CC0 1.0 | `c7b9747` | `c8c8ee4fa647779fce6399d1bfb5d3153686673e06c039141bec443f5813ab76` |
| `tests/lore/books/watch-house.json` | CC0 1.0 | `c7b9747` | `c8aafea7069ed7666d647aeac0830506ea09ae1a62f7a820590a0cdc5d0da043` |
| `tests/lore/books/window.json` | CC0 1.0 | `c7b9747` | `1bf744ec7a42cd5a9b94f9435bd3f51231ef23bbda18e162dfb9262d7330ce31` |
| `tests/lore/cases/lore-bindings-01.case.json` | CC0 1.0 | `c7b9747` | `c58813abca1f1d6e419cb46ed6f7e9e8c3f588482e4e9109f6e8c1a7e1a9e3f1` |
| `tests/lore/cases/lore-boundary-cjk-01.case.json` | CC0 1.0 | `c7b9747` | `fe66bb71ffa0f3de3149f95942bf567a72039f60c4c9d9003707b7eb5011d266` |
| `tests/lore/cases/lore-boundary-cyrillic-01.case.json` | CC0 1.0 | `c7b9747` | `833e432bad2b4647becd53db1b7b2c6bee6b3d10bfd80ffb6074d2a2db0bcefa` |
| `tests/lore/cases/lore-boundary-latin-01.case.json` | CC0 1.0 | `c7b9747` | `99d557181a3b751b8eacb12993cbf940c7622da57b65269d4861a046afb9bc7b` |
| `tests/lore/cases/lore-budget-book-01.case.json` | CC0 1.0 | `c7b9747` | `26d79d4d2b8bce3249ff4ff55f8af44c973f6fa24b2099449a288bb11fb7888f` |
| `tests/lore/cases/lore-budget-exempt-01.case.json` | CC0 1.0 | `c7b9747` | `14bf73ce7e15c82e80b985a8164f396c2b910c721af1063d9711c344d6676747` |
| `tests/lore/cases/lore-budget-exempt-02.case.json` | CC0 1.0 | `c7b9747` | `2d8ba2edfa9763e4520c7e10385cc4f609c524e6b79c55c17d780eec54a17fa6` |
| `tests/lore/cases/lore-budget-fraction-01.case.json` | CC0 1.0 | `c7b9747` | `5ea509477e4f8688c63a127dc86e6df2923ead15e8de11486fdf10c480cb866d` |
| `tests/lore/cases/lore-budget-fraction-02.case.json` | CC0 1.0 | `c7b9747` | `f960d3290db04481cc32665eba5e67ca60982216554d08eb3dff085745708b1f` |
| `tests/lore/cases/lore-budget-merged-01.case.json` | CC0 1.0 | `c7b9747` | `a9a6a175bfb218ada2cd55be2821266d8c9e534f23c9b7012dd79e2de2364b1a` |
| `tests/lore/cases/lore-candidates-01.case.json` | CC0 1.0 | `c7b9747` | `20c7bf61364d455faf35006ada5137b09ecf93c5a913eda6b990587218a44b22` |
| `tests/lore/cases/lore-empty-depth-01.case.json` | CC0 1.0 | `c7b9747` | `9bc0124cd667e1163e8ac171035e30cda08731d02e28779127c53b6e658a660e` |
| `tests/lore/cases/lore-filter-order-01.case.json` | CC0 1.0 | `c7b9747` | `f4a667fe1d2b677d8df0c61c4d43ffa70c706cb14a403f696b8db6a38cd50871` |
| `tests/lore/cases/lore-filter-order-02.case.json` | CC0 1.0 | `c7b9747` | `de7468a3db717f80082390d87d9fc2559fa71aae882ffcccb7f157972ce5c5e7` |
| `tests/lore/cases/lore-filter-order-03.case.json` | CC0 1.0 | `5fad9b8` | `7253c37d1cd1516c41a98a597ea8291cfe4ea63e8f19b96191827368664fe4b5` |
| `tests/lore/cases/lore-filter-order-04.case.json` | CC0 1.0 | `5fad9b8` | `7366d5c30c00f8d33d3106c7210bdbf67e51c8da95f8a847ca238322c97af584` |
| `tests/lore/cases/lore-greetings-01.case.json` | CC0 1.0 | `c7b9747` | `682ac555d86a6da9f1ce6d03e2831e9c54665416ba3e7688a92e5d75a664d0c8` |
| `tests/lore/cases/lore-group-multi-01.case.json` | CC0 1.0 | `c7b9747` | `2b97def5258e2c229a7391c49b710de4aa89fa5e767dd749e85e3869816bed49` |
| `tests/lore/cases/lore-group-order-01.case.json` | CC0 1.0 | `c7b9747` | `f3873f631b5617e49721dd99c00090efdc6f0a353664a6b828a7a2d8f13ccda9` |
| `tests/lore/cases/lore-group-score-01.case.json` | CC0 1.0 | `c7b9747` | `9524e37b972fabcd25ad3a1c99c6cb01738f8b6bd1899bdffc88efa00cbda6c7` |
| `tests/lore/cases/lore-group-select-01.case.json` | CC0 1.0 | `c7b9747` | `4159d2b47a1e7b2d83a65963ec98631b660e03cf9593dbcd212d14560611171c` |
| `tests/lore/cases/lore-group-select-02.case.json` | CC0 1.0 | `c7b9747` | `727a66ea5e39db755e2ca21748b423107e2863e22acde41a3ac084ac4ee735af` |
| `tests/lore/cases/lore-group-select-03.case.json` | CC0 1.0 | `c7b9747` | `7a15632e1867a8cf62f83006d9daea7579f36d0a5c5003d81462c8687c5e40fa` |
| `tests/lore/cases/lore-group-select-04.case.json` | CC0 1.0 | `c7b9747` | `94a6ccd22bd738717c2bf913b96523aede9e06a8b9a889efbe4ef48927188987` |
| `tests/lore/cases/lore-group-select-05.case.json` | CC0 1.0 | `c7b9747` | `6801014d650d5adcb67608c407047c69db2136e83ce67da664c337483ba19255` |
| `tests/lore/cases/lore-group-select-06.case.json` | CC0 1.0 | `5fad9b8` | `5ab39e41a5d1292ccaf50381432ae97adfaedb95a3e2e0a62d8622ee4ca36e74` |
| `tests/lore/cases/lore-group-weight-01.case.json` | CC0 1.0 | `c7b9747` | `9693d1f73b9df84e8223c2dc5d62ab162df4ee3e5b1db5039f257c44d0fc7075` |
| `tests/lore/cases/lore-group-weight-02.case.json` | CC0 1.0 | `c7b9747` | `0deb1a7b0ec1d2904c8343b01cee848bdbce476e811e73f45d267c3c644ffdc3` |
| `tests/lore/cases/lore-group-weight-03.case.json` | CC0 1.0 | `5fad9b8` | `612e6e8169b8e05a40d9d62b8cc41833b305a775768302638cd02ee23829d15c` |
| `tests/lore/cases/lore-group-weight-04.case.json` | CC0 1.0 | `5fad9b8` | `4f3c6bafa5bd86e1cf89bf3e109c2c2db87960d1c837526181811a2409cf5190` |
| `tests/lore/cases/lore-names-01.case.json` | CC0 1.0 | `c7b9747` | `4e1c99edcaa43469a3a90927ccedf971e3fcf8a1d91a3223865c3e90f0a33059` |
| `tests/lore/cases/lore-namespace-01.case.json` | CC0 1.0 | `c7b9747` | `d499b198b679238a24f9faa88a0eb300986b9eda670d48c8fc88ef9c7db9beb5` |
| `tests/lore/cases/lore-note-off-01.case.json` | CC0 1.0 | `c7b9747` | `c0ad564ba6d114da55edf3478c4130d3db28bfd05a1466fe5aa0c9eaf48b5e52` |
| `tests/lore/cases/lore-outlet-01.case.json` | CC0 1.0 | `c7b9747` | `ceff489c2dd8818186ac8dc7881883d98d2d4917f7efcbaf649a22e458093600` |
| `tests/lore/cases/lore-outlet-02.case.json` | CC0 1.0 | `c7b9747` | `013c020bb55448441841e11cd51d5eeaa54764775086f63dc6975b82946bace7` |
| `tests/lore/cases/lore-outlet-03.case.json` | CC0 1.0 | `c7b9747` | `e0bde6abf2f68c2af50da1a4684c26b4d04c6ab1551389768e8ffe9c5f679c73` |
| `tests/lore/cases/lore-prefix-01.case.json` | CC0 1.0 | `c7b9747` | `29f996edd4768df04fe44b165b55a291fb076640db510fbf2328b28cfc29740b` |
| `tests/lore/cases/lore-probability-01.case.json` | CC0 1.0 | `c7b9747` | `21131207ec87c6900c50cd2f03929e03602c31aae427faa007aeda3f72525f40` |
| `tests/lore/cases/lore-recursion-0-01.case.json` | CC0 1.0 | `c7b9747` | `ad6c4df6838b6f1205343fecc0b10d474cfeeda03bf3e0cd7862eda47f2cc534` |
| `tests/lore/cases/lore-recursion-0-tags-01.case.json` | CC0 1.0 | `c7b9747` | `048cba9efc74c4a5bc6d604c0e722a1e118d35f7129da147e6a3819c1f537027` |
| `tests/lore/cases/lore-recursion-2-01.case.json` | CC0 1.0 | `c7b9747` | `0bb0f8670d0a6b2c652423193a03da9f310aa4760fb229bd6bf121c6d1c807ac` |
| `tests/lore/cases/lore-recursion-exclude-01.case.json` | CC0 1.0 | `c7b9747` | `45d15bf6bdf13dfde65f30790b7870b2b5afd4866f3c49d47d556cdfa771cc48` |
| `tests/lore/cases/lore-recursion-exclude-02.case.json` | CC0 1.0 | `c7b9747` | `e01a32a145867a5fdfa8bcb0b3863f1740dd58358720cd2f87d3b6ce770cfb55` |
| `tests/lore/cases/lore-recursion-exclude-03.case.json` | CC0 1.0 | `5fad9b8` | `faced1d0d2bee61b29a4f52d64d58737fec4f626b644227023c14a1ee9ea1e2d` |
| `tests/lore/cases/lore-recursion-unlimited-01.case.json` | CC0 1.0 | `c7b9747` | `4e7b0cf3f3261a2996b34016193bae4d14fd223b13e515465d8689fbab04f24b` |
| `tests/lore/cases/lore-regex-count-01.case.json` | CC0 1.0 | `c7b9747` | `63955e7cf8f8217629b4c64215ba4bc55033cf575c5499cda58d00841c66bff6` |
| `tests/lore/cases/lore-retrieval-01.case.json` | CC0 1.0 | `c7b9747` | `0a3d42da0586482f27badfb75bd741780f34da779f32716293dc930f291dd53a` |
| `tests/lore/cases/lore-scan-01.case.json` | CC0 1.0 | `c7b9747` | `8f1f4be530264d5398449ce30c758203dbf4c5c2c6a7b499a2a428c4722d1686` |
| `tests/lore/cases/lore-scan-02.case.json` | CC0 1.0 | `c7b9747` | `970705933be886d5c3b46ad934b343dbc301ed97efbc40ba111b112654206661` |
| `tests/lore/cases/lore-scan-03.case.json` | CC0 1.0 | `c7b9747` | `16b4f9d9edd45e261e0cc2c550ff4b955c5b0879dc60bd25512d7ad6d2a57954` |
| `tests/lore/cases/lore-scan-depth-01.case.json` | CC0 1.0 | `c7b9747` | `1fd515e027945b081c4e7b650e8d3d7d6a3693da0ec1d10d0226cb08d8b8e406` |
| `tests/lore/cases/lore-secondary-01.case.json` | CC0 1.0 | `c7b9747` | `c395acb022bd6ceccaa425533266cdf1e94b8614d81a42dc70f2cb6234ad2576` |
| `tests/lore/cases/lore-slot-order-01.case.json` | CC0 1.0 | `5fad9b8` | `78a979697cc2e5aa57aef32075b5d013406a22de903873afc5cd409bcc8a074f` |
| `tests/lore/cases/lore-static-disabled-invalid-01.case.json` | CC0 1.0 | `c7b9747` | `a0e2d77c8e81602e37bdb2ec9cf4304f24b2d52799fd32f6a8878520a91e4fa9` |
| `tests/lore/cases/lore-static-duplicate-01.case.json` | CC0 1.0 | `c7b9747` | `e851355f430f2d1b6632ab994de6e11872156359dbc6054d12b24bec95ecfb21` |
| `tests/lore/cases/lore-static-empty-match-01.case.json` | CC0 1.0 | `c7b9747` | `22deee3c643766eb3ff8e2f69575cf6781a2d03d79fddbdc900c96eadb4d340d` |
| `tests/lore/cases/lore-static-empty-match-02.case.json` | CC0 1.0 | `c7b9747` | `32803308b7b20752d4e804c9e79ebb6918d282cf8a2e2f718dcbfa8a001870f5` |
| `tests/lore/cases/lore-static-lint-invalid-01.case.json` | CC0 1.0 | `c7b9747` | `0cdebccc1d2a7a6bd31187b5f438d0ba4f295dcc2484d7659a780cd25254278f` |
| `tests/lore/cases/lore-static-no-id-01.case.json` | CC0 1.0 | `c7b9747` | `c8028fca5c03094deb723284e93b2a2d0ffeaadbc7ae82d568d4461d11947cea` |
| `tests/lore/cases/lore-static-no-id-02.case.json` | CC0 1.0 | `c7b9747` | `3fad816a3ca9ef7b7cd44fbd1112d386e4c4c6d9615a0f13fdd70508cce1ee2c` |
| `tests/lore/cases/lore-static-parent-cycle-01.case.json` | CC0 1.0 | `c7b9747` | `362cafab665ddb413e9dd085d6425bd59532020ea791ced990c91091f5c542a4` |
| `tests/lore/cases/lore-static-regex-01.case.json` | CC0 1.0 | `c7b9747` | `aa04aa2e7ab118588fa54d432746d59f7062aee30dafddb6615807d4881e63a6` |
| `tests/lore/cases/lore-static-regex-02.case.json` | CC0 1.0 | `c7b9747` | `94ca26302a6cd8fc867204472cddb6dae38282a2e8b41120db978b763573ef25` |
| `tests/lore/cases/lore-static-regex-03.case.json` | CC0 1.0 | `c96a626` | `97e6daca55b7c59e961a35f95113a8aac09fd81c82b5b256e817f679c91a483f` |
| `tests/lore/cases/lore-static-reserved-01.case.json` | CC0 1.0 | `c7b9747` | `adb9b4bf570105591ae8397b52e862c1c06880f51733371ad2ac0aba08b70f4f` |
| `tests/lore/cases/lore-static-reserved-02.case.json` | CC0 1.0 | `5fad9b8` | `afbdb52340ce74a4ca318209a5862ca2bf51f7838b9804921980b65924311c63` |
| `tests/lore/cases/lore-static-reserved-03.case.json` | CC0 1.0 | `5fad9b8` | `f20f9b899689b925c3413b89e6c62844827106ed57dfea6d38016b5ada8c795f` |
| `tests/lore/cases/lore-static-unknown-parent-01.case.json` | CC0 1.0 | `c7b9747` | `0f10ae2750d2718f657db7d7c95cff2513eed6deb27e76aed29f4ff344a9b905` |
| `tests/lore/cases/lore-static-window-01.case.json` | CC0 1.0 | `c7b9747` | `c988ab9286ee93cd4188d1e1be024a529e7f83f68392704fce11fc6d9e977f3a` |
| `tests/lore/cases/lore-static-zero-weights-01.case.json` | CC0 1.0 | `c7b9747` | `3b5a0cfa9232f5bc1f869cad77e9106692a0174344cf9693a6516fccc5e7a061` |
| `tests/lore/cases/lore-static-zero-weights-02.case.json` | CC0 1.0 | `c7b9747` | `c14313e17e13483c60d22830dedf5c3f19b6aae9e0dbb6b0c1cacc7274be852f` |
| `tests/lore/cases/lore-static-zero-weights-03.case.json` | CC0 1.0 | `5fad9b8` | `aff8adfde97d4b6a1105b5c1cba4ca6ffe874bbe37fa0dcff1d2622884e9dd3d` |
| `tests/lore/cases/lore-tags-01.case.json` | CC0 1.0 | `c7b9747` | `a08bad1f521a2b0f2fd26e8ea046499f8f41a700a607064fbf54977904ea700e` |
| `tests/lore/cases/lore-timers-swipe-01.case.json` | CC0 1.0 | `c7b9747` | `045a45227d9289265f6567df2568dc466a2eaf23cfd245faa077a33b441e6a73` |
| `tests/lore/cases/lore-timers-swipe-02.case.json` | CC0 1.0 | `c7b9747` | `494c7bb072aed109cc701ed6c7cc5137b76dd2c74fe03ec7859b5bef8b3309f6` |
| `tests/lore/cases/lore-unsupported-01.case.json` | CC0 1.0 | `c7b9747` | `0ad35e66006943c82756f1ca11e2995e717f4a24abe932834a94d99bbdc0d0b5` |
| `tests/lore/cases/lore-unsupported-02.case.json` | CC0 1.0 | `c7b9747` | `4c44b590fce56581fb004a0ffe414b7310ba6d059a1a6450e3d5ca8f05b348a8` |
| `tests/lore/cases/lore-unsupported-03.case.json` | CC0 1.0 | `c7b9747` | `19d2e0832017b8ad617a6de6c713654da7daa096f4e0ace9177996941d73fb50` |
| `tests/lore/cases/lore-unsupported-04.case.json` | CC0 1.0 | `c7b9747` | `ab63af56a5695db946d1c2974c88be848a7db6f1d555f29fd0d6a4ccc6094ee8` |
| `tests/lore/cases/lore-unsupported-05.case.json` | CC0 1.0 | `c7b9747` | `5ed0dd06fe668eafb577deb3e4bca40f622455dfd0cf7a55a0ec4ebdd6c8126f` |
| `tests/lore/cases/lore-window-01.case.json` | CC0 1.0 | `c7b9747` | `db79887ca98fd67d6dada55bff88d6ff694f5601acb6510403c5753619e42d96` |
| `tests/lore/native/sillybunny/README.md` | CC0 1.0 | `c7b9747` | `91de7e9429a3041b848415c59bf3baccdefce39796fe1764c4299682736cba54` |
| `tests/lore/native/sillybunny/books/depth-sources.json` | CC0 1.0 | `c7b9747` | `2012a1824927510a1addd5cca90785434c640034aeda0a9b39be284459710eb4` |
| `tests/lore/native/sillybunny/books/wi-budget.json` | CC0 1.0 | `c7b9747` | `0177e0ee1f39d908aebefb3a4936c50e6081cfd6a49131e319b7217c69540e4b` |
| `tests/lore/native/sillybunny/books/wi-keys.json` | CC0 1.0 | `c7b9747` | `f16ab9e16d81c5888c8dce623a51fbfd34e7f0d025a8613defe259647e420b10` |
| `tests/lore/native/sillybunny/books/wi-positions.json` | CC0 1.0 | `c7b9747` | `f2a96bdf34a4201282a64245495580c191022d614ad065f625de557020b54866` |
| `tests/lore/native/sillybunny/books/wi-recursion.json` | CC0 1.0 | `c7b9747` | `e812347bae40044d3a0f6fc976a1cad578f10868768b68f17e417c6d39675105` |
| `tests/lore/native/sillybunny/cases/depth-sources.case.json` | CC0 1.0 | `c7b9747` | `41643abcc22441c2bd025b11c75b30ebab927b7ccfbb32b52fa2a1154bf79405` |
| `tests/lore/native/sillybunny/cases/wi-budget.case.json` | CC0 1.0 | `c7b9747` | `4db897587fab4fde8fb7bb3ca6866f06d946160ccc030c8a12785740c869f6fa` |
| `tests/lore/native/sillybunny/cases/wi-keys.case.json` | CC0 1.0 | `c7b9747` | `39d4cd11fb0a197647e8252ebec9905b2d0aa942796878a938925769ec212dfa` |
| `tests/lore/native/sillybunny/cases/wi-positions.case.json` | CC0 1.0 | `c7b9747` | `461920018b6ad0cb3420430c4be1f7d433d33c8a00fd5109607c2db62133d67c` |
| `tests/lore/native/sillybunny/cases/wi-recursion.case.json` | CC0 1.0 | `c7b9747` | `f7986748f08756b9f73fc77b600c964a152f7e8c2fcbfd072a74ab56bf5a8866` |
| `tests/lore/roll-vectors.json` | CC0 1.0 | `c7b9747` | `bca31ebdffdbdcdeaa2f8125cfc17f01ea0d6debdcd7323b8701791e3704a865` |
| `tests/preset/cases/beacon-bool-01.case.json` | CC0 1.0 | `c7b9747` | `93e6b5c7c10e9d9020671724390820e8c63b36f5165dcc0778defc646d3f9c51` |
| `tests/preset/cases/beacon-bool-fail-01.case.json` | CC0 1.0 | `c7b9747` | `b3a6ebc47ead7786941971b306e5b4894e66da053c135f5128dd7741f4c3d3e4` |
| `tests/preset/cases/beacon-bool-fail-02.case.json` | CC0 1.0 | `c7b9747` | `e7661379a153ca5804e408953ba12e96d8effcdf2104220331327b69c5eec2c2` |
| `tests/preset/cases/berth-depth-01.case.json` | CC0 1.0 | `c7b9747` | `38f87fa1081c39a3551429e801e07bce4174f495b87a73e8eecdc740d1860574` |
| `tests/preset/cases/brine-dropped-01.case.json` | CC0 1.0 | `c7b9747` | `85f91ef176ced4ef798a872464fc8f01118b06441d0e0454d4a303a87b0f7723` |
| `tests/preset/cases/buoy-portable-01.case.json` | CC0 1.0 | `c7b9747` | `f3459e13db0f9c700828a62a6e4ec04d05b42870daa3a610858ad3c2dd0edf5b` |
| `tests/preset/cases/buoy-portable-02.case.json` | CC0 1.0 | `c7b9747` | `9f0a25f8e3f008f5fa63c64ba35883a520b92e94c18c27166e2c9f456c0270f3` |
| `tests/preset/cases/buoy-requires-01.case.json` | CC0 1.0 | `c7b9747` | `aaeee56aa137982558fc8aaf80732078eca49e6ac14ca7bdec11d6db45d5e7c3` |
| `tests/preset/cases/buoy-requires-02.case.json` | CC0 1.0 | `c7b9747` | `eab3dce0b65a9dd17f40fc36faf2b4cf459823aec550cb727b9eba4237eb2ef3` |
| `tests/preset/cases/buoy-tags-01.case.json` | CC0 1.0 | `c7b9747` | `dc83f2ee840800d83a3ec03fdca348981b90834aaf4be39a48e96f88c9940020` |
| `tests/preset/cases/buoy-tags-02.case.json` | CC0 1.0 | `c7b9747` | `c958cdece15034513cbf57aeb583ab7ace9e41adab83cac5c5fae1c89e84622e` |
| `tests/preset/cases/crane-override-01.case.json` | CC0 1.0 | `c7b9747` | `950df10482dc54bcfcae8fc487d964df39d0b5f0dd1c62b9088b53a9acfeb95d` |
| `tests/preset/cases/ferry-options-02.case.json` | CC0 1.0 | `c7b9747` | `0d381a90550d9b99420e43f2ff67eb63d77b82a7ba6adf76ef2a04beed87b605` |
| `tests/preset/cases/ferry-options.case.json` | CC0 1.0 | `c7b9747` | `2e51bed0c2dff9011b75c6209e8e8d67a2215a3831d484b8bb2b27f5f29c319d` |
| `tests/preset/cases/gate-invalid-01.case.json` | CC0 1.0 | `c7b9747` | `8a49ce6169d1bd6f66d5e443ba06e85f553e12d622493074e1c4ad3419a2544b` |
| `tests/preset/cases/gate-invalid-02.case.json` | CC0 1.0 | `c7b9747` | `6a52e2ff82d37c5b9b4eee67bd41f5b89eb42fa2fca3a573f371e2500f86a2b7` |
| `tests/preset/cases/gate-invalid-03.case.json` | CC0 1.0 | `c7b9747` | `583b1cbaabe7f86795648be9cd13f41df112d821ba601d886204efa717793bd6` |
| `tests/preset/cases/gate-reserved-exempt-01.case.json` | CC0 1.0 | `c7b9747` | `3847a1f17390a01f868908a4a9b1b791faee024d07b14d595f2a8955ae09f969` |
| `tests/preset/cases/gate-schema-01.case.json` | CC0 1.0 | `c7b9747` | `3b5739f7e57597a3ddf41eb6afe035626f2b336e0ca832623b4cfe0ffa87f0a4` |
| `tests/preset/cases/gate-schema-02.case.json` | CC0 1.0 | `c7b9747` | `b50e274b546174d83bf6134c4a0297260c85da56b74ef3d3916a1bd7e8f8ad55` |
| `tests/preset/cases/gate-schema-03.case.json` | CC0 1.0 | `c7b9747` | `cbd90aec6f4f79d7337a9678eae7aa4fe460827820258bf9427f76852dd3c458` |
| `tests/preset/cases/gate-schema-04.case.json` | CC0 1.0 | `c7b9747` | `65c9823c55c78f2e9e8df214fafff5389676d784d034da3e839a97f50b8d5aac` |
| `tests/preset/cases/gate-schema-05.case.json` | CC0 1.0 | `c7b9747` | `00450f9650d982405a573ff3933013085a424d57e4d6bcfea033f3584d28ec82` |
| `tests/preset/cases/gate-schema-06.case.json` | CC0 1.0 | `c7b9747` | `93fcc4aad651109b9ba3d87e47193759090034bed47a68c2458dbb3a6e489380` |
| `tests/preset/cases/gate-schema-07.case.json` | CC0 1.0 | `c7b9747` | `b160e3c49c1a7275dc34a337248b579755c5cc3747bb56ed66c10d286f86c0a2` |
| `tests/preset/cases/gate-schema-08.case.json` | CC0 1.0 | `c7b9747` | `a186f163d0b14ef31349eef66ba91327f92d21eda46a51f06dd4f60d321b687a` |
| `tests/preset/cases/gate-schema-09.case.json` | CC0 1.0 | `61d770d` | `d378e1bb03fac903e8a5d735060d9c4b0c57b2629c6d0d44f325a07283d8962c` |
| `tests/preset/cases/gate-source-01.case.json` | CC0 1.0 | `61d770d` | `8864c4bfe6335dcf8801c40e581f9e3b40fb1242d4d56426a15bd380678137ce` |
| `tests/preset/cases/gate-source-02.case.json` | CC0 1.0 | `61d770d` | `c3c1775c370e4c578d6f2084c1a9cf10532df4a1bc24e7cccb3eddc820c28e7c` |
| `tests/preset/cases/hawser-budget-continue-01.case.json` | CC0 1.0 | `61d770d` | `312962c429df2feb8b955167a47e2362b17ffe42c33eb701df7439d1d2baf8c9` |
| `tests/preset/cases/hawser-budget-depth-min-01.case.json` | CC0 1.0 | `61d770d` | `86fa0f0a61a34b998010ca8b467e8b099fc6b638a271226f4698b087bd56c656` |
| `tests/preset/cases/hawser-budget-depth-top-01.case.json` | CC0 1.0 | `61d770d` | `564993f4e877731f305318b064629e8e7971a11a9c0050609279798c2fe3e305` |
| `tests/preset/cases/hawser-budget-emptied-01.case.json` | CC0 1.0 | `61d770d` | `d41c5e9afb62d376e77edc1874299837f3143d5668cc38943a0fd844a2c552be` |
| `tests/preset/cases/hawser-budget-exact-01.case.json` | CC0 1.0 | `61d770d` | `9c5893583d8fac192495ed2440493bd5486c0e6bd70b9d7d816d813f0e3ba948` |
| `tests/preset/cases/hawser-budget-examples-01.case.json` | CC0 1.0 | `c7b9747` | `4e1714e47309557204110a29986fe54ea40f880f10ab81019d942f061c22c266` |
| `tests/preset/cases/hawser-budget-examples-02.case.json` | CC0 1.0 | `c7b9747` | `55d63988359c2f08b423b02b1aed06961c3fede886fde0e141722a394ec36bea` |
| `tests/preset/cases/hawser-budget-greeting-01.case.json` | CC0 1.0 | `61d770d` | `990998df00a745c4a8be67f4a678f9ef86c6206236a4fef1db4fd16dcf8ac32a` |
| `tests/preset/cases/hawser-budget-history-01.case.json` | CC0 1.0 | `c7b9747` | `512fcdeb1ebfc8036db00b7a6e48078afd2dfaa6a08ff854f2017ee3240fb6b4` |
| `tests/preset/cases/hawser-budget-keep0-01.case.json` | CC0 1.0 | `c7b9747` | `841297447e76825f1b0f4f6928a5bc3978f8497d26955ddf94391ad5feb90ec5` |
| `tests/preset/cases/hawser-budget-none-01.case.json` | CC0 1.0 | `c7b9747` | `65b2f9f65beb834a9c9a2e4fafed06649c2fb344d4b3fcaae0e095ee0cfcd4eb` |
| `tests/preset/cases/hawser-budget-order-01.case.json` | CC0 1.0 | `c7b9747` | `c0014a06c9554b3a555d38ef08a906ac457a6eeb657adfebc06893278e17e0fd` |
| `tests/preset/cases/hawser-budget-order-02.case.json` | CC0 1.0 | `c96a626` | `3968eb7fb750c99650bf7b4b40831aa29f6989e2cbabd060427c204d12b4b333` |
| `tests/preset/cases/hawser-budget-order-03.case.json` | CC0 1.0 | `c96a626` | `2a0218b51be9c73c6c93965443dc21da7eda4f15b5a6cc2d0973feaf632fb130` |
| `tests/preset/cases/hawser-budget-overflow-01.case.json` | CC0 1.0 | `c7b9747` | `dad9f8a2db5c44c9aa7f57cb4b69cfd3be55c94b1539ae8d6818aab94f46658b` |
| `tests/preset/cases/hawser-budget-override-01.case.json` | CC0 1.0 | `c96a626` | `af4fb056606bb38cca1163c2de0a10df45a56c1bf9ba8958b4ecb3b2e1fd7953` |
| `tests/preset/cases/hawser-budget-relayout-01.case.json` | CC0 1.0 | `c7b9747` | `f38fb4c928282058ba2418e873f94c502c0d229f66ce7769e01cfa1750379997` |
| `tests/preset/cases/hawser-budget-rounding-01.case.json` | CC0 1.0 | `61d770d` | `54bca03d735d265ab31832a470f59216eb9963e7ffcb41703066beabb7705eed` |
| `tests/preset/cases/hawser-budget-wrapper-01.case.json` | CC0 1.0 | `61d770d` | `8405f4896010c4e19f798ddf3c75569587c97bf214035c813efc578f3bdbe887` |
| `tests/preset/cases/hawser-capture-idle-01.case.json` | CC0 1.0 | `c7b9747` | `9c785615b6a845f659314de43aa01d0dd59cdeb7765805cba1ca143db4d3abcc` |
| `tests/preset/cases/hawser-default-type-01.case.json` | CC0 1.0 | `c7b9747` | `f2f4c2b73533b4c38a131b9cf73fbfaa9bb9af369a8406d4c8d7295832322cc4` |
| `tests/preset/cases/hawser-depth-empty-01.case.json` | CC0 1.0 | `c7b9747` | `57093d01be89c35bb27613c91544602921d0ed3ff971c1b1aad35361784123a3` |
| `tests/preset/cases/hawser-depth-empty-02.case.json` | CC0 1.0 | `c7b9747` | `da745b1949a22dedb39d061fafda27efaa393766537707089d5be09c4b42b305` |
| `tests/preset/cases/hawser-depth-empty-03.case.json` | CC0 1.0 | `c7b9747` | `34642f2576547e260abe67fa58bb9c78b32eb7a1f5bea37904df626c62499708` |
| `tests/preset/cases/hawser-depth-space-01.case.json` | CC0 1.0 | `c7b9747` | `cd24df185df49fd27675cf3057c5b11b1c646020b4d844ac1e2cf780221653e9` |
| `tests/preset/cases/hawser-schema-01.case.json` | CC0 1.0 | `c7b9747` | `0a73a764d96cb7a78c0ab61f596221fce8a7e7b7ea44b1cee1a85ec2e6f4f204` |
| `tests/preset/cases/hawser-source-01.case.json` | CC0 1.0 | `61d770d` | `de1edffad780788daae823bcc268d86016ce5d7cd6899f433d08b9e73c71f4ee` |
| `tests/preset/cases/hawser-switch-key-01.case.json` | CC0 1.0 | `c7b9747` | `4f380c7916cc3475d25db2ccbfdb721a81d80b003bef266080510fb9c11f12e5` |
| `tests/preset/cases/hawser-toggle-dup-01.case.json` | CC0 1.0 | `c7b9747` | `3e822ef5624ebe00fa42c283d0c3507688da65612442b1dbe4d5b83d78ab6dc2` |
| `tests/preset/cases/hawser-unbound-empty-01.case.json` | CC0 1.0 | `c7b9747` | `90e9d8a788121d6992b435bbbdc174c6e94cc996a7886f757aa5f4238d5c2d13` |
| `tests/preset/cases/hawser-variable-dup-01.case.json` | CC0 1.0 | `61d770d` | `ca5368fa2b4e391696113fdd4cc4e7f82ae93776cdaca69124f2fd402d8c33cf` |
| `tests/preset/cases/jetty-anchor-01.case.json` | CC0 1.0 | `c7b9747` | `d04902c3752ec090da4a4b730f1efce915c197cada83e27ec6a624d170af2b14` |
| `tests/preset/cases/jetty-anchor-02.case.json` | CC0 1.0 | `c7b9747` | `fd7fa471556f75ae43e85e68430148a89a3da83f2eae54eacaec0970d6199d94` |
| `tests/preset/cases/jetty-anchor-03.case.json` | CC0 1.0 | `c7b9747` | `2de527a14199df71966271c03f3c9523f21fa615242dd7a835c7eb9b91fc1c11` |
| `tests/preset/cases/kettle-null-ops.case.json` | CC0 1.0 | `c7b9747` | `eb93ee84e21512e57009c86d2a2421ce3a9634f06e5213980bd42a56f6f00099` |
| `tests/preset/cases/lantern.case.json` | CC0 1.0 | `c7b9747` | `054dfbc8cc5c1f2484016b71121fea01a993469eea8ce8c310e1fe5da8c2b95c` |
| `tests/preset/cases/ledger-continue-manual-01.case.json` | CC0 1.0 | `c7b9747` | `0847c8fb110db420c15b2e892edaeda09beb7435e220ea91dc296caae2dff5d0` |
| `tests/preset/cases/ledger-continue-manual-02.case.json` | CC0 1.0 | `c7b9747` | `fa4f19d1b15c469557e1321957607ff83c9130cb0c44e3909641ee9303f54cf0` |
| `tests/preset/cases/ledger-continue-manual-03.case.json` | CC0 1.0 | `c7b9747` | `51c6eeda2e464a097348341017613133383719f05ab7d2ce418951e70052e8ac` |
| `tests/preset/cases/ledger-continue-manual-04.case.json` | CC0 1.0 | `c7b9747` | `7fe2ab23438383ccdeeae5328341c0bf95de51ba7a2007878dcee3e00e834366` |
| `tests/preset/cases/ledger-continue-manual-05.case.json` | CC0 1.0 | `c7b9747` | `d4a268a0cbcb07d1bbd62c227ef9e6485fffaa63f9da0900eb4ff89bd1be9231` |
| `tests/preset/cases/ledger-continue.case.json` | CC0 1.0 | `c7b9747` | `62dfb57578d06d5aac95556745f20be96821178919ba3abf7eb7a47c091917e3` |
| `tests/preset/cases/ledger-resume.case.json` | CC0 1.0 | `c7b9747` | `f7306f54d14c27ebbeefd3c41f17c580490a0ec84905e586c4001b01d34d1a22` |
| `tests/preset/cases/ledger-state.case.json` | CC0 1.0 | `c7b9747` | `3cc9cd1bfb25db3fc82e1efbe392add156852edc8a3885695113acdb516bb54b` |
| `tests/preset/cases/lighthouse-layout.case.json` | CC0 1.0 | `c7b9747` | `e5c3455cca275201044d93e196b95b958062dcd428c0964b79ba1960833b3889` |
| `tests/preset/cases/lock-capture-fail.case.json` | CC0 1.0 | `c7b9747` | `290495d57774d358093ddb38890601bf6a56edd44fe8be730e3c5666001a388b` |
| `tests/preset/cases/lock-stopped.case.json` | CC0 1.0 | `c7b9747` | `a832b6226985e2212312f7d6de3a93980f3c069146c637956f6d3ee5d04eefa0` |
| `tests/preset/cases/pennant-hints-01.case.json` | CC0 1.0 | `c7b9747` | `0802bb38e6a4b5f8dd9996d8b03b959d6e973af0aadbed9f1790d660b8b25613` |
| `tests/preset/cases/pier-capture-reasons-01.case.json` | CC0 1.0 | `c7b9747` | `ace8e476c7f41782bbd0f29dcf5e9c76a72e462fcadac3e56214f9ac041c5073` |
| `tests/preset/cases/pier-capture-reasons-02.case.json` | CC0 1.0 | `c7b9747` | `70efbc94563d8738dae2769610ff43b075a618caa28d0cf939c84e2278ce7fc1` |
| `tests/preset/cases/pier-capture-reasons-03.case.json` | CC0 1.0 | `c7b9747` | `76927498bc3026a42fc3e9641d8098b3c3d6f35f350d20f167ed121e7194ff0e` |
| `tests/preset/cases/pier-capture-reasons-04.case.json` | CC0 1.0 | `c7b9747` | `7236f9c35b0dc41d07769a5eccd52976e7f515791adb0461fa58cc194ce25147` |
| `tests/preset/cases/pilings-empty-depth-01.case.json` | CC0 1.0 | `c7b9747` | `f52c266e9650a603d1a1585f4a9aa45378c5ff15370a4651675a6577e702b0fb` |
| `tests/preset/cases/pilings-history-off-01.case.json` | CC0 1.0 | `c7b9747` | `63808372dbcef1eb0bff8ef4a7ab843259a509bd1f375698d878ffb1ac085a2a` |
| `tests/preset/cases/pilings-quiet-find-01.case.json` | CC0 1.0 | `c7b9747` | `0f372830186275bbdd78e9cb3893c7329e5439f8f05a22d145bdf61a20aaf787` |
| `tests/preset/cases/pilings-switch-default-01.case.json` | CC0 1.0 | `c7b9747` | `54bd8529d593721a24a0953ee3db0bf8caec135df924a6f2dd003e1972b677ed` |
| `tests/preset/cases/quay-capture-escapes-01.case.json` | CC0 1.0 | `c7b9747` | `239531ad7d0ae22940c326fe9fa71bb7ea5bfc26d2083a52881024965c18e5c4` |
| `tests/preset/cases/quay-empty-sources.case.json` | CC0 1.0 | `c7b9747` | `ac0237d96bed6a5f50d7bebd81ef832ddbadfe88e047559c627faf6f33aa07f6` |
| `tests/preset/cases/signpost-transforms.case.json` | CC0 1.0 | `c7b9747` | `5ba116effdb0f9455d4c933f5fe317b7157bb51677a9e85267b2810da802e1f9` |
| `tests/preset/cases/skiff-merge-null-01.case.json` | CC0 1.0 | `c7b9747` | `3a27704bfc0deaf6d96b02e30c2fec8fad2dc7b73701e12f2d58b8ff1b3dc5d7` |
| `tests/preset/cases/slipway-display-01.case.json` | CC0 1.0 | `c7b9747` | `f9638395ea1929fa348d87f2482a70e9625d1d10681cd83ddb4c573d6d93d6e6` |
| `tests/preset/cases/tally-multi-01.case.json` | CC0 1.0 | `c7b9747` | `5c6bc589d1a4e99254fc9b6b4a08fd45949df521bcc1588eec9288570c8a1447` |
| `tests/preset/cases/tide-profiles-01.case.json` | CC0 1.0 | `c7b9747` | `eecc346d0467aebdf8f89832cbe63fa9a4df44124e60b6d8002338a8abfc19b6` |
| `tests/preset/cases/tide-profiles-02.case.json` | CC0 1.0 | `c7b9747` | `33cd5959d946011cbd83fdab2cd743afd8102a4d681ff0dd4bac70b167169c9e` |
| `tests/preset/cases/tide-profiles-03.case.json` | CC0 1.0 | `c7b9747` | `d918608df23adb400742b64197197e5f13e850b747c2a486dc411f71541db958` |
| `tests/preset/cases/tide-profiles-04.case.json` | CC0 1.0 | `c7b9747` | `fe9c2b67f4925ed0c0bc15dde3829aa4971ff0861693969ead9ec58ac91a90f8` |
| `tests/preset/cases/tide-profiles-05.case.json` | CC0 1.0 | `c7b9747` | `b004308750ed2a52023364cf7fea7bf825b904bbdec1d853948fb03f3d6b89a7` |
| `tests/preset/cases/tide-profiles-06.case.json` | CC0 1.0 | `c7b9747` | `e01d81139281b44e79d1e81fd4bb462c65895830da0117594c04733fb0d9b8dc` |
| `tests/preset/cases/tide-profiles-07.case.json` | CC0 1.0 | `c7b9747` | `02236f33712bf4c7e3d678879e2418a7b8494297aebfdc9d86b4ebf123d3442d` |
| `tests/preset/cases/tide-profiles-08.case.json` | CC0 1.0 | `c7b9747` | `628f589f28f999a22ddb6d8be6cfb6c0437c9a88ef4b6cec26f7cb433dd11053` |
| `tests/preset/cases/tide-profiles-09.case.json` | CC0 1.0 | `c7b9747` | `9725acd30de2c3ab980ba1c0c2f24c865a01610acbc6ace94ea733a1e4d2423e` |
| `tests/preset/cases/tinker-logic.case.json` | CC0 1.0 | `c7b9747` | `7ad77e5472f0213ae639bb8c2982d40354d9dd22c11502f470b247e66d9cc9de` |
| `tests/preset/cases/toll-depth-blocks.case.json` | CC0 1.0 | `c7b9747` | `32230365416c52dead8490db4cf3d52f9c868a9d5ae556c200818c13cdacee13` |
| `tests/preset/cases/toll-no-history.case.json` | CC0 1.0 | `c7b9747` | `82a30ee4c012c4f15e5c7502aad6994797a61e47bf6a824daa3c1ee7d611d2b6` |
| `tests/preset/cases/wharf-lore-slots.case.json` | CC0 1.0 | `c7b9747` | `6826ceef1ec8c42e242114e5ceb1ab048981592d6608e83c45b0f972ecb3dd76` |
| `tests/preset/cases/wharf-note-off.case.json` | CC0 1.0 | `c7b9747` | `ba15342a69e6eff8e80930fc12cdf2ce2540284fc69a3d99320761f42a8f7662` |
| `tests/preset/logic-cases.json` | CC0 1.0 | `c7b9747` | `2cc717c5eddd3aca4c063de60937b5f125ea2cb6e0d136845e01d402306c48c0` |
| `tests/preset/presets/beacon.json` | CC0 1.0 | `c7b9747` | `dced4a0524f5ac524b406a0cdfab1a47e93ec34f3a9e8f379632cff8aa60db1f` |
| `tests/preset/presets/buoy.json` | CC0 1.0 | `c7b9747` | `df966201bab549e2557d3c401cdd32c36567eff780491a4f25b565345c04e606` |
| `tests/preset/presets/ferry-options.json` | CC0 1.0 | `c7b9747` | `0334fdd3fe6e203505a46303455b2bd45b11923164cf4ccaba1fd228bac94170` |
| `tests/preset/presets/kettle.json` | CC0 1.0 | `c7b9747` | `8bd0641d54f65c0dcca6a5693c1a0c129fbe55e5954ea465cf6d6d20603938df` |
| `tests/preset/presets/ledger.json` | CC0 1.0 | `c7b9747` | `ad1ed6aac2a9df2795478a8de7f22347b00efcb0b4ceef5ef7a13383dbe8ae28` |
| `tests/preset/presets/lighthouse-layout.json` | CC0 1.0 | `c7b9747` | `a01385cacd31a211c0e4ea529c045c174f5bc7dfc8e96f3955a2cb8a7c49cd7d` |
| `tests/preset/presets/lock.json` | CC0 1.0 | `c7b9747` | `220d3253b2d41cd765ebf19c29fb97531579c47cd4be03c274b00d77ff02d45c` |
| `tests/preset/presets/pennant.json` | CC0 1.0 | `c7b9747` | `75e256a7cc19bbccb5c1fbdf697a739b013636053cc3063164e00b2f6467ca02` |
| `tests/preset/presets/pier.json` | CC0 1.0 | `c7b9747` | `97d24f83e3801fc79f3d547a682e2fa96f5e8c2e7ae5d073ef0de2381ba30f02` |
| `tests/preset/presets/quay.json` | CC0 1.0 | `c7b9747` | `75a36a63e11781d8b6dd0f362659fe6e70a5940f74369ac7a34f823ce95e9314` |
| `tests/preset/presets/signpost.json` | CC0 1.0 | `c7b9747` | `b0757c84def0f240ff05212dc06d7090a960674639129c28e27d38638b4ff7c7` |
| `tests/preset/presets/tinker-logic.json` | CC0 1.0 | `c7b9747` | `157225d4282bebfb730e2d1c81d74bc0d97e8515f44fad4ecf316ce06a01453a` |
| `tests/preset/presets/toll-bridge.json` | CC0 1.0 | `c7b9747` | `ed4c770279bb6ac07183773e32c1e8fb13f5753dcf79846b9c329618a1cd9aab` |
| `tests/preset/presets/toll-gate.json` | CC0 1.0 | `c7b9747` | `01374c72f4bd0ae00eaa05891c922399ca82b106c537695c2d5a183d40222c74` |
| `tests/preset/presets/wharf.json` | CC0 1.0 | `c7b9747` | `7634d1c6580f84f64ea045407c4c8d056a9c571336de0ba3976c803088854734` |

## Local changes

None. Three notes on this set:

- The vendored Lore and Preset specs link to `../../trace/0.3/spec.md` and the vendored Trace 0.2 spec to
  `../0.3/spec.md` (MORS Trace 0.3). Trace 0.3 is not vendored (rp-core does not produce it, and the briefs do not
  list it), so those links dangle here; they resolve upstream.
- The round-4 brief of 2026-12-24 gives the hashes of MORS `d2088bd`. The brief asks to vendor from `main`, which
  is now `c7b9747` (Lore 0.1 revision 6, Preset 0.1 revision 8, Trace 0.2 revision 5), so this set and the pins in
  test/mors-preset/vendor.test.ts are `c7b9747`'s. Four files differ from the brief's table: `spec/lore/0.1/spec.md`
  (`2a2dcbaef8dddec2c2565f048015bac7756cc72d11c8f3823dc5e25b460fb392`), `spec/preset/0.1/spec.md`
  (`41defc00f6b693c6d4e9561ff0fe42ae0734206e60a12302a5e3b261750c9229`), `spec/trace/0.2/spec.md`
  (`4c20f81fe5b6b5560ce5492e3eac37c8b6aec4bb9df8160b3aef28f2f0ab7c94`) and `tests/FORMAT.md`
  (`ec28e3d376fd0711ca2fab907811bd4b2e5634aea952bfe5ed6d885c03a3cf1d`); the three schemas are the brief's bytes.
- The new and changed test files (the Lore revision 5 and 6 cases and books, the Preset revision 7 and 8 cases, and
  the two READMEs that count them) come from MORS branch `tests-rev7` (`5fad9b8`, `61d770d`, and `c96a626` with the
  review fixes, rebased on `main` `82c9169`, which changes no file under `spec/`, `schemas/` or `tests/` since
  `c7b9747`; pull request #11), which is not on `main` yet; once it merges (a squash gives other commits),
  re-vendor from `main`. No spec, schema or FORMAT file changes there, so the pins stay `c7b9747`'s.

## Re-vendoring

From the rp-core root, with a MORS checkout that has the commits. This set was made with:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit c7b9747653bdf362a324608f1c9066ce9f4d3df9 \
  --at tests/README.md@c96a6265d0b43281d5a834e75eebc531e58c85e2 \
  --at tests/lore/README.md@c96a6265d0b43281d5a834e75eebc531e58c85e2 \
  --at tests/lore/books/filter-order-forge.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/books/filter-order-kiln.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/books/group-select-signal.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/books/group-weight-lamp-room.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/books/group-weight-terrace.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/books/recursion-exclude-light.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/books/reserved-pier.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/books/slot-order-pennants.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-filter-order-03.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-filter-order-04.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-group-select-06.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-group-weight-03.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-group-weight-04.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-recursion-exclude-03.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-slot-order-01.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-static-regex-03.case.json@c96a6265d0b43281d5a834e75eebc531e58c85e2 \
  --at tests/lore/cases/lore-static-reserved-02.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-static-reserved-03.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/lore/cases/lore-static-zero-weights-03.case.json@5fad9b8ee4b5eadc2a4f297b14c7f526f4282643 \
  --at tests/preset/cases/gate-schema-09.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/gate-source-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/gate-source-02.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-continue-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-depth-min-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-depth-top-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-emptied-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-exact-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-greeting-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-order-02.case.json@c96a6265d0b43281d5a834e75eebc531e58c85e2 \
  --at tests/preset/cases/hawser-budget-order-03.case.json@c96a6265d0b43281d5a834e75eebc531e58c85e2 \
  --at tests/preset/cases/hawser-budget-override-01.case.json@c96a6265d0b43281d5a834e75eebc531e58c85e2 \
  --at tests/preset/cases/hawser-budget-rounding-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-budget-wrapper-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-source-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100 \
  --at tests/preset/cases/hawser-variable-dup-01.case.json@61d770d92b75c747d841e05368ceea321cbdd100
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
cp test/fixtures/mors/schemas/lore/0.1/schema.json src/mors/lore/schema-0.1.json
```

The tool copies the listed paths with `git show <commit>:<path>` (never the checkout's working tree), removes
vendored files the commits no longer have, and rewrites this file, keeping the "Local changes" section. Then run
`TMPDIR=$HOME/.cache bun test test/mors-preset test/mors-lore` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts, and the KNOWN and UNSUPPORTED lists
in test/mors-lore/cases.test.ts.
