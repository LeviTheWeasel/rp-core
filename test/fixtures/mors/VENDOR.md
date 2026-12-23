# Vendored MORS material

This directory mirrors files of the MORS repository, at their upstream paths (so relative paths inside them, such as
a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here: the files are
never edited in place; a change goes upstream and comes back by re-vendoring. Each file comes from the commit its row
names.

- Upstream: https://github.com/mors-rp/mors
- Commit: `ca59428dfb01a74e4150d1b78db84a3a2f91720b` (the default source commit)
- Note: spec, schema and tests from main ca59428 (Preset 0.1 revision 3); the new or changed fixture files from MORS tests-rev3: 3c7934f (revision 3 fixtures), 19443f2 (FORMAT proposal on load-error positions) and b634377 (review fixes)

Source commits:

- `ca59428` = `ca59428dfb01a74e4150d1b78db84a3a2f91720b` (Tests: name the native lore snapshots for their build, native:sillybunny@3021edcae), committed 2026-12-23T10:19:08+02:00; every file not listed with another commit
- `19443f2` = `19443f2c6d419d42be1649f647434f3619044076` (Tests: proposed FORMAT rule, what "first position" of a load error compares), committed 2026-12-23T12:07:51+02:00
- `b634377` = `b634377d16d9bd773d3bc5fa8079e9947ce52537` (Tests: revision 3 fixtures, review fixes), committed 2026-12-23T12:07:51+02:00
- `3c7934f` = `3c7934ff5110a7de1a5fb05ae0ea17517acc58da` (Tests: Preset 0.1 revision 3 fixtures), committed 2026-12-23T11:32:19+02:00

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
| `LICENSE.md` | CC BY 4.0 (a Markdown file in the upstream root) | `ca59428` | `f96617d1f63041618d80d5f27e52188280352db133f7d03f237c25570dee86cc` |
| `LICENSES/Apache-2.0.txt` | the licence texts themselves | `ca59428` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSES/CC-BY-4.0.txt` | the licence texts themselves | `ca59428` | `9e5f1b3c610b9c2da5c313bf81d577a7d1acec686bdb0384edefa6df0f90cd94` |
| `LICENSES/CC0-1.0.txt` | the licence texts themselves | `ca59428` | `a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499` |
| `examples/preset/lantern.json` | CC0 1.0 | `ca59428` | `b81c4f003a5e0c9d26dce91f4815c0a037d4486a4043331fd3e933a24c054c42` |
| `schemas/lore/0.1/schema.json` | CC0 1.0 | `ca59428` | `ce31a12bdf78e40cb6d642063a32a65223856d0c036ca37f0472ab9b49ce59dd` |
| `schemas/preset/0.1/schema.json` | CC0 1.0 | `ca59428` | `ae3363486289854593dc5e29bd6a0b683359fa6e863185297c344afdccc2b64d` |
| `spec/lore/0.1/spec.md` | CC BY 4.0 | `ca59428` | `0e0411dc5e5f73c8858bbebab5aea748be71ff374a623fe2da310907fc597d39` |
| `spec/preset/0.1/spec.md` | CC BY 4.0 | `ca59428` | `0c803aa7f315186f196690993c98bcba377d5b0d885e917bba1d888823031d26` |
| `tests/FORMAT.md` | CC0 1.0 | `19443f2` | `d756b1557d7ed54740d0538781bdfbd6ed378f6a20ecf2694f27c36c1364967a` |
| `tests/README.md` | CC0 1.0 | `b634377` | `41c4d5f2d68be149ea31e2aea31facc22494cf6cfa29058edc93697b69afc23b` |
| `tests/lore/README.md` | CC0 1.0 | `ca59428` | `6a0632ed2cd2132a1d7ad4d5542bba2261428a827b05f6aca082bd9942303b79` |
| `tests/lore/books/bindings-char.json` | CC0 1.0 | `ca59428` | `d3a58b7f5956b31626b0653686a8fd5a2ce3930cc87d74391c294032c7ec590b` |
| `tests/lore/books/bindings-chat.json` | CC0 1.0 | `ca59428` | `4a825a8099d4478bf658872b2a35cfc64ec2b08804fd406b3b14773bdf8deaf1` |
| `tests/lore/books/boundary-cjk.json` | CC0 1.0 | `ca59428` | `a78aa6a638e1e73dcb199117e64951caaeac493578ad8b87bfeb6bcd32651f10` |
| `tests/lore/books/boundary-cyrillic.json` | CC0 1.0 | `ca59428` | `01833a6f3353a5d3fe00c5e0600db3cd41e948fa421ec030d3235e7d8d70e9fe` |
| `tests/lore/books/boundary-latin.json` | CC0 1.0 | `ca59428` | `73ef88aca2609734080c9733d23eb7f24f4087ef4658b30d3414770185699384` |
| `tests/lore/books/budget-book-sea.json` | CC0 1.0 | `ca59428` | `3dc7373b665d520bf9c949b184814f331d4c9c00d09b21a428ed387d521ab0f6` |
| `tests/lore/books/budget-book-town.json` | CC0 1.0 | `ca59428` | `20630cfdb60486aa121ad4dd5b44b8839bd674aa91ed66826ab54170170a4837` |
| `tests/lore/books/budget-exempt-held.json` | CC0 1.0 | `ca59428` | `1adbbd9af8516cd4f343c4b4882aa1dabbcd6521640d3d097c9fbc56a509c12e` |
| `tests/lore/books/budget-exempt.json` | CC0 1.0 | `ca59428` | `39f965201f1df143976fc66b0da8e37341c87ebb51ba4f7036332ebe5397a3d6` |
| `tests/lore/books/budget-fraction.json` | CC0 1.0 | `ca59428` | `bd0a54c6e5762b5d20885dc41122e656cce76436903e709ef009f28c916b829e` |
| `tests/lore/books/budget-merged-char.json` | CC0 1.0 | `ca59428` | `f58b6542ee9a0549be75c1d9fe74db7f5817c1f3f160ba6366742482d49ae619` |
| `tests/lore/books/budget-merged-chat.json` | CC0 1.0 | `ca59428` | `dbf85c37d2c2b20816d8e64f96944d739bdc13c5fdf514e77b7bcf05b355d4c9` |
| `tests/lore/books/candidates.json` | CC0 1.0 | `ca59428` | `4feaef0bab4d8de8fcf0dc5925834e8e6debd69a72b729f43431ad216c2b5357` |
| `tests/lore/books/filter-order.json` | CC0 1.0 | `ca59428` | `fa5b6a327d112be7a5718ca4268198fb9a3852d78e45963cdf6ecca2debc0125` |
| `tests/lore/books/greetings.json` | CC0 1.0 | `ca59428` | `5e438785bc6981bb84e80cb27d655c7a7cfdd88ae50d445c13faa91490b90535` |
| `tests/lore/books/group-multi.json` | CC0 1.0 | `ca59428` | `190cfb4f22e8741318a5d3537f4a1b5adb84320db3c15d9cc90fc636ee7207cf` |
| `tests/lore/books/group-order.json` | CC0 1.0 | `ca59428` | `02b3bb2a21dc1c5a0b59209ab7cbffb29d9b9aa5e4833de94f2a5443d52b0a8e` |
| `tests/lore/books/group-score.json` | CC0 1.0 | `ca59428` | `0dfb1ee1ee0b774a4945968cec3e05dcb836af1922ea65b715ac4d4d4db6f178` |
| `tests/lore/books/group-weight-inn.json` | CC0 1.0 | `ca59428` | `095e790745c80ebdf5b00df7b8d2fe7ad891dab20df9104af3c5c426d12d1212` |
| `tests/lore/books/group-weight-light.json` | CC0 1.0 | `ca59428` | `9773d6268da029868668289bbb0f109e7f54c89b0cff0fabe8cb6bc324aceef8` |
| `tests/lore/books/group-weight-quay.json` | CC0 1.0 | `ca59428` | `286120f109f2fcf280cb0df1994b586a03095d5abfc7a5feb3b5b9e1060cbf3b` |
| `tests/lore/books/names.json` | CC0 1.0 | `ca59428` | `c3dfb3ab3bd3e7da0e18a089667dd3908949035695a7f4dd6342ef7af1d24e8a` |
| `tests/lore/books/namespace-canal.json` | CC0 1.0 | `ca59428` | `404de4b3c8bb817a88db1cdb69eae307fd50776949da9f397dc1099fedb07c58` |
| `tests/lore/books/namespace-inn.json` | CC0 1.0 | `ca59428` | `1af34bbacaaeb802ef0c60530e6ea3ad788084ec1921f9e101d9cb255306aca6` |
| `tests/lore/books/namespace-river.json` | CC0 1.0 | `ca59428` | `611526eb4236a0a1c286cc7311e94ffa685610d4dd096ba8ce0d9f81a2de686f` |
| `tests/lore/books/outlet.json` | CC0 1.0 | `ca59428` | `87ef06865120d15a189818ec561a02e22d0e2cc81e92c7ca4283bb4fcc1b1221` |
| `tests/lore/books/prefix.json` | CC0 1.0 | `ca59428` | `fde4d60e9ef1cfd5d0362b06a8be4ffceaaaeb4d7b4bce8b578b05c1486ffc5d` |
| `tests/lore/books/probability.json` | CC0 1.0 | `ca59428` | `7929583362a40679669b2501e2f6fb9e632a9eb7f8c9ad7498a7ee6d43deb4bc` |
| `tests/lore/books/recursion-0-tags.json` | CC0 1.0 | `ca59428` | `f447a4c711a8358dd68eb7625bb67d0f64c2f36fd4fb22e18e62450f2d8cf884` |
| `tests/lore/books/recursion-0.json` | CC0 1.0 | `ca59428` | `334982b636e44dd8ce27dbd86d1d518fde5b5c0e070b43173504fbd7ed196445` |
| `tests/lore/books/recursion-2.json` | CC0 1.0 | `ca59428` | `f1faca9338b4a0b35e801dde48f2cf6545f438d93996038c06d71e8442e42325` |
| `tests/lore/books/recursion-unlimited.json` | CC0 1.0 | `ca59428` | `719dcaa44049b9fe08be3acdac71da1abaa8a27cef622911f3c7718d5756cc61` |
| `tests/lore/books/retrieval.json` | CC0 1.0 | `ca59428` | `5c6381a296090d08216b8c7db512817b28a471b2128a47c442d710cae4998fcc` |
| `tests/lore/books/scan-depth.json` | CC0 1.0 | `ca59428` | `d8c9664bf1f9470d28517c279fdb303efc4e780d8c71c506b95093f72d6ecfed` |
| `tests/lore/books/scan.json` | CC0 1.0 | `ca59428` | `3764d4bf01d9fedf6cc268ce6b6b8fd6cb15135ef617a02ce703716cc4f3db05` |
| `tests/lore/books/secondary.json` | CC0 1.0 | `ca59428` | `5465d1fb31b01264d62a96f96fd4853eaca9e28b07dbdf839acdc5e136364d8e` |
| `tests/lore/books/static-duplicate.json` | CC0 1.0 | `ca59428` | `261e2db2ae3802297b88b8cd0b098a38ec623311dca646bbc1df86cd2d65c440` |
| `tests/lore/books/static-parent-cycle.json` | CC0 1.0 | `ca59428` | `a8193c548f1ab45d8aa1f968ee41213a6aceb40ef0ff0764808a45fef3602d49` |
| `tests/lore/books/static-regex.json` | CC0 1.0 | `ca59428` | `c0f6ae5013350fb33728b59497fd58233f83e39bc9379e784538b7cca9196636` |
| `tests/lore/books/static-unknown-parent.json` | CC0 1.0 | `ca59428` | `f444329970d7e8a126eb50365ca088f40f2876c76eaa71e0623de9fcfd88ecd2` |
| `tests/lore/books/static-window.json` | CC0 1.0 | `ca59428` | `cba5b7c97b6b52ffb09d64b0c4a9fc36a21c2f6cc7548ef8081e005b68ef0c3e` |
| `tests/lore/books/static-zero-weights.json` | CC0 1.0 | `ca59428` | `0aef0e2baf17c9227e7dbc75107c5a54d5ef725fa8fb2158b0cf9b22681fe115` |
| `tests/lore/books/tags.json` | CC0 1.0 | `ca59428` | `1782483761116a46878f4877c4045d041b058bd709d13cd1b308041f379f1a1e` |
| `tests/lore/books/timers.json` | CC0 1.0 | `ca59428` | `463834114dec10b87f594c5f6ce950e31bccb4befae9e4fda966edfd1460d79d` |
| `tests/lore/books/unsupported.json` | CC0 1.0 | `ca59428` | `c8c8ee4fa647779fce6399d1bfb5d3153686673e06c039141bec443f5813ab76` |
| `tests/lore/books/window.json` | CC0 1.0 | `ca59428` | `1bf744ec7a42cd5a9b94f9435bd3f51231ef23bbda18e162dfb9262d7330ce31` |
| `tests/lore/cases/lore-bindings-01.case.json` | CC0 1.0 | `ca59428` | `77c5986b6ae09821db19dec1fb42fe67dd812b1a790643ea418ad5f118e19411` |
| `tests/lore/cases/lore-boundary-cjk-01.case.json` | CC0 1.0 | `ca59428` | `a5362db8c800bc9dd7b0e5c69f65bcc8f94645d2c81735256c6d5034f67d23b8` |
| `tests/lore/cases/lore-boundary-cyrillic-01.case.json` | CC0 1.0 | `ca59428` | `46d2c01cab7e05d1341d121c908b4618e95709c0358e8375f9238b506f9189be` |
| `tests/lore/cases/lore-boundary-latin-01.case.json` | CC0 1.0 | `ca59428` | `c03d20e49d7789996092e15670098f04564b6b4485e90ca7f451fdc34b973db9` |
| `tests/lore/cases/lore-budget-book-01.case.json` | CC0 1.0 | `ca59428` | `f4f084096b44b087e1ac6d8fdaafc78f23bd1de75f7cf860863932ead4f29033` |
| `tests/lore/cases/lore-budget-exempt-01.case.json` | CC0 1.0 | `ca59428` | `d5b0c17014374beed6e42655ef6c9b4e263cc0018cbc3f8bc7afced3f20eb1ad` |
| `tests/lore/cases/lore-budget-exempt-02.case.json` | CC0 1.0 | `ca59428` | `2aff5800ca8bca72daa894dc672f80346ade498995f3158d858ed91abb8ed67a` |
| `tests/lore/cases/lore-budget-fraction-01.case.json` | CC0 1.0 | `ca59428` | `9029f3cbc687b50d4c5cbb126687ae59c167613bd34573d2bba64dbf0a629417` |
| `tests/lore/cases/lore-budget-merged-01.case.json` | CC0 1.0 | `ca59428` | `32d5274de492d723dc913ff62acc21d34bbf58aa4ae2ebac437b24c7b0a91686` |
| `tests/lore/cases/lore-candidates-01.case.json` | CC0 1.0 | `ca59428` | `aca2905f29ac6b38083dc9374a62caba7c5126555d59a1c09d75ff84d1bc3b45` |
| `tests/lore/cases/lore-filter-order-01.case.json` | CC0 1.0 | `ca59428` | `6351f58350572c8c31d1ad13fe25a64ca53586313c660367ae8a8af6fa3bb37b` |
| `tests/lore/cases/lore-greetings-01.case.json` | CC0 1.0 | `ca59428` | `323f79eda039e9a7f04c8d9382cd1c93761ccff60d42e965da48a46b58e2493a` |
| `tests/lore/cases/lore-group-multi-01.case.json` | CC0 1.0 | `ca59428` | `c8fc73a26b28de3f6c73071ba44ef8cbddf8ecc51d77f219c9b345df3d735c04` |
| `tests/lore/cases/lore-group-order-01.case.json` | CC0 1.0 | `ca59428` | `7813c207197773a9622398df47228b9c825b8092002047ef4c7367402e5ab0cf` |
| `tests/lore/cases/lore-group-score-01.case.json` | CC0 1.0 | `ca59428` | `9023047126e48f6303ceb59779fb29e8e0c51cf6a662d99516db6ed385e9a46d` |
| `tests/lore/cases/lore-group-weight-01.case.json` | CC0 1.0 | `ca59428` | `9697629309159a811d81d8b88952dbf0deab6cd3078d2b4774823eff2dd27693` |
| `tests/lore/cases/lore-names-01.case.json` | CC0 1.0 | `ca59428` | `14e58f888883972910adbb2f47096fd92d7c7a8d26c4b0daf9cfd26bfc1c5cd3` |
| `tests/lore/cases/lore-namespace-01.case.json` | CC0 1.0 | `ca59428` | `ff017818a6dfbc16a27ee96f7acf008e13094646c327b9a6c3e95aee2f74c558` |
| `tests/lore/cases/lore-outlet-01.case.json` | CC0 1.0 | `ca59428` | `d7a9ea6abbff33b801279d2eeef2ea45d0dd21a71617ddbe49cdc8c1c7beb200` |
| `tests/lore/cases/lore-prefix-01.case.json` | CC0 1.0 | `ca59428` | `54e5d8311729bfcb6dcd535899822f51572dfb0954767b1ea686906a65f1544f` |
| `tests/lore/cases/lore-probability-01.case.json` | CC0 1.0 | `ca59428` | `3239897c451266be71be77502f5679387dc4769748bbe4bb6c98df349d4228b6` |
| `tests/lore/cases/lore-recursion-0-01.case.json` | CC0 1.0 | `ca59428` | `4368c1d83d74c2d81282084085e67e119041cfd9b1275acae5452efd3d0a53db` |
| `tests/lore/cases/lore-recursion-0-tags-01.case.json` | CC0 1.0 | `ca59428` | `992c79b45ba2b49c3912180601b8c18ddc5d3f998918192bb93787f1edaf1d7b` |
| `tests/lore/cases/lore-recursion-2-01.case.json` | CC0 1.0 | `ca59428` | `33e677c008ed05c146ac50486a67be5be35fbe1e8396c57021e27d5a0dfca28f` |
| `tests/lore/cases/lore-recursion-unlimited-01.case.json` | CC0 1.0 | `ca59428` | `c0376be27cb924a99f6a770c336ef469cc82e22e58e52359310c2ea4145d6b9a` |
| `tests/lore/cases/lore-retrieval-01.case.json` | CC0 1.0 | `ca59428` | `77610188d565ed27dd19cc3d406186c1b7ea10ed5076ef6e859b7e3c9fd0b8dc` |
| `tests/lore/cases/lore-scan-01.case.json` | CC0 1.0 | `ca59428` | `d6edde7448f89c3039b3e5a76857ac549e66cc59707a4e132d6a2e865aff222d` |
| `tests/lore/cases/lore-scan-depth-01.case.json` | CC0 1.0 | `ca59428` | `f44bfb70c57ad079a7b8ba26728cb648b1ee36feff9f852e8cfefc2c761d6d8b` |
| `tests/lore/cases/lore-secondary-01.case.json` | CC0 1.0 | `ca59428` | `3de0a11d32173161809f491d2a91aaf313d5a1b93aabe7274f6fb371a65095b4` |
| `tests/lore/cases/lore-static-duplicate-01.case.json` | CC0 1.0 | `ca59428` | `95280649e2c5706d30b707cc990c790e0c2794c4b5eb5a43a83af31edaed45ce` |
| `tests/lore/cases/lore-static-parent-cycle-01.case.json` | CC0 1.0 | `ca59428` | `13f649cf3209c9d454c319fff6f0f5863f21c16dac7cefc116996428884d5445` |
| `tests/lore/cases/lore-static-regex-01.case.json` | CC0 1.0 | `ca59428` | `eed078df72c3a8512b047859bc0072c5f4a0e3fb1dffdd950c67215e1790cb59` |
| `tests/lore/cases/lore-static-unknown-parent-01.case.json` | CC0 1.0 | `ca59428` | `2c67853563af14af2465848be27678e799e8cdee8947438aa5a2d4dba3781052` |
| `tests/lore/cases/lore-static-window-01.case.json` | CC0 1.0 | `ca59428` | `6caa046bba7c92a32729d373f6e682d8b454d0bc66eab490f5a94f30c27d4827` |
| `tests/lore/cases/lore-static-zero-weights-01.case.json` | CC0 1.0 | `ca59428` | `b4a7593d15c58c1dc314224ed21d8cbfb4694f024e1d1639ffc6424afa91d1cc` |
| `tests/lore/cases/lore-tags-01.case.json` | CC0 1.0 | `ca59428` | `380faf2445b0422da7766b7cbd84618a5e7c22b35a3330bd6e428f6b20e63a52` |
| `tests/lore/cases/lore-timers-swipe-01.case.json` | CC0 1.0 | `ca59428` | `1869e1c8729f861a5bb9f76269302ee5e8ca85d3a4bec449b01451e64d802b49` |
| `tests/lore/cases/lore-timers-swipe-02.case.json` | CC0 1.0 | `ca59428` | `2aeb2f9455a5c8287f7f2612fd89b6748b0784203fa1d936d29373ebe527f6dd` |
| `tests/lore/cases/lore-unsupported-01.case.json` | CC0 1.0 | `ca59428` | `30b98a3e2f858bd153030f58190a1aa9d243d2325d8f7a769f41e0a4d3e9277a` |
| `tests/lore/cases/lore-window-01.case.json` | CC0 1.0 | `ca59428` | `a50e6726152c61f0c3e1d58cbe5fd025d873b17e26bc58215164c90f82d86e17` |
| `tests/lore/native/sillybunny/README.md` | CC0 1.0 | `ca59428` | `4ea76b080d17545682d8deb8baa6941ace88b6546db41713858dcc3f0495ec78` |
| `tests/lore/native/sillybunny/books/depth-sources.json` | CC0 1.0 | `ca59428` | `2012a1824927510a1addd5cca90785434c640034aeda0a9b39be284459710eb4` |
| `tests/lore/native/sillybunny/books/wi-budget.json` | CC0 1.0 | `ca59428` | `0177e0ee1f39d908aebefb3a4936c50e6081cfd6a49131e319b7217c69540e4b` |
| `tests/lore/native/sillybunny/books/wi-keys.json` | CC0 1.0 | `ca59428` | `f16ab9e16d81c5888c8dce623a51fbfd34e7f0d025a8613defe259647e420b10` |
| `tests/lore/native/sillybunny/books/wi-positions.json` | CC0 1.0 | `ca59428` | `f2a96bdf34a4201282a64245495580c191022d614ad065f625de557020b54866` |
| `tests/lore/native/sillybunny/books/wi-recursion.json` | CC0 1.0 | `ca59428` | `e812347bae40044d3a0f6fc976a1cad578f10868768b68f17e417c6d39675105` |
| `tests/lore/native/sillybunny/cases/depth-sources.case.json` | CC0 1.0 | `ca59428` | `41643abcc22441c2bd025b11c75b30ebab927b7ccfbb32b52fa2a1154bf79405` |
| `tests/lore/native/sillybunny/cases/wi-budget.case.json` | CC0 1.0 | `ca59428` | `4db897587fab4fde8fb7bb3ca6866f06d946160ccc030c8a12785740c869f6fa` |
| `tests/lore/native/sillybunny/cases/wi-keys.case.json` | CC0 1.0 | `ca59428` | `39d4cd11fb0a197647e8252ebec9905b2d0aa942796878a938925769ec212dfa` |
| `tests/lore/native/sillybunny/cases/wi-positions.case.json` | CC0 1.0 | `ca59428` | `461920018b6ad0cb3420430c4be1f7d433d33c8a00fd5109607c2db62133d67c` |
| `tests/lore/native/sillybunny/cases/wi-recursion.case.json` | CC0 1.0 | `ca59428` | `f7986748f08756b9f73fc77b600c964a152f7e8c2fcbfd072a74ab56bf5a8866` |
| `tests/lore/roll-vectors.json` | CC0 1.0 | `ca59428` | `fec1a753a7f02fa3d5533132063a5f3ccc28adf0714a845b35902cce2c14f986` |
| `tests/preset/cases/beacon-bool-01.case.json` | CC0 1.0 | `3c7934f` | `93e6b5c7c10e9d9020671724390820e8c63b36f5165dcc0778defc646d3f9c51` |
| `tests/preset/cases/beacon-bool-fail-01.case.json` | CC0 1.0 | `3c7934f` | `c3ea277fe5e451ffbc9e284b21c3ca376710e5266d4d577b22b666e57f7e8e0e` |
| `tests/preset/cases/beacon-bool-fail-02.case.json` | CC0 1.0 | `3c7934f` | `ec17ac49add342c6c5d92943c9b669b0bcf6a26d5c40b41db854c5243ae82779` |
| `tests/preset/cases/buoy-portable-01.case.json` | CC0 1.0 | `b634377` | `f3459e13db0f9c700828a62a6e4ec04d05b42870daa3a610858ad3c2dd0edf5b` |
| `tests/preset/cases/buoy-portable-02.case.json` | CC0 1.0 | `b634377` | `584ec98ab36f38baf25d67c37fc65fcabde2118b9fe1e9bf7230d22e4134dd42` |
| `tests/preset/cases/buoy-requires-01.case.json` | CC0 1.0 | `b634377` | `956ad78959958ab52666f7f597a2a658b4ad6563d3e850bd2518e3b6a4e572b8` |
| `tests/preset/cases/buoy-requires-02.case.json` | CC0 1.0 | `b634377` | `3a6a23209af0fef1cf9256ada771a96c552907fd1ed489191c12b9b65dc8b986` |
| `tests/preset/cases/buoy-tags-01.case.json` | CC0 1.0 | `b634377` | `c1ca10c86faff4fbe3732050c3e6a21249d965996eb808f2a488874ba7f13b26` |
| `tests/preset/cases/buoy-tags-02.case.json` | CC0 1.0 | `b634377` | `b3f2c8a2a3ec5213d18635d0b516d618bf21a310de176eab75663840d60f9251` |
| `tests/preset/cases/ferry-options-02.case.json` | CC0 1.0 | `3c7934f` | `0d381a90550d9b99420e43f2ff67eb63d77b82a7ba6adf76ef2a04beed87b605` |
| `tests/preset/cases/ferry-options.case.json` | CC0 1.0 | `3c7934f` | `2e51bed0c2dff9011b75c6209e8e8d67a2215a3831d484b8bb2b27f5f29c319d` |
| `tests/preset/cases/gate-invalid-01.case.json` | CC0 1.0 | `3c7934f` | `67715a144f5fd90b07fbc097c0a5bc6691183bc53c01cda4e6d94f878a3002a7` |
| `tests/preset/cases/gate-invalid-02.case.json` | CC0 1.0 | `3c7934f` | `369a3b57b44218bde96ceac357f08b4a3c9f02afbaf3acdcee120c2d63a3bcf5` |
| `tests/preset/cases/gate-invalid-03.case.json` | CC0 1.0 | `3c7934f` | `f115b67790142aee2275e27ad2ccd652a532927b497d3c3569e626dbe574ce3e` |
| `tests/preset/cases/gate-reserved-exempt-01.case.json` | CC0 1.0 | `3c7934f` | `3847a1f17390a01f868908a4a9b1b791faee024d07b14d595f2a8955ae09f969` |
| `tests/preset/cases/gate-schema-01.case.json` | CC0 1.0 | `3c7934f` | `f77c566d228d9a2d62d41840e7570e567a9c9ab15253e02ef3592401295f501c` |
| `tests/preset/cases/gate-schema-02.case.json` | CC0 1.0 | `3c7934f` | `b0893b2c6f296162068362fb13e3760c7508834566fbe6e0ef22c59b4e057365` |
| `tests/preset/cases/kettle-null-ops.case.json` | CC0 1.0 | `3c7934f` | `eb93ee84e21512e57009c86d2a2421ce3a9634f06e5213980bd42a56f6f00099` |
| `tests/preset/cases/lantern.case.json` | CC0 1.0 | `ca59428` | `69e74a43c155005e9650cd069e8ca9892e698a9dfcf68e62b0401b61828bb551` |
| `tests/preset/cases/ledger-continue-manual-01.case.json` | CC0 1.0 | `b634377` | `2cee881089307890ed925cd78e521dd4531482cf14241d0cb33e6ae216c431d3` |
| `tests/preset/cases/ledger-continue-manual-02.case.json` | CC0 1.0 | `b634377` | `4de5038c4dce6398d1f0017e81bd3c414d2e4746dd3e4c657ea7d549ef1696e4` |
| `tests/preset/cases/ledger-continue-manual-03.case.json` | CC0 1.0 | `b634377` | `5bce8185407f91a6fa19d7fe1ea277fabfdb4dbc1553cfa5cecd3803ed4dfec6` |
| `tests/preset/cases/ledger-continue-manual-04.case.json` | CC0 1.0 | `b634377` | `586aa5a1a36aecacc41b39e4347981ac8a8b6f102c9542ceef7dcbf6c6d5d77f` |
| `tests/preset/cases/ledger-continue-manual-05.case.json` | CC0 1.0 | `b634377` | `a7135dbdc8752257eddc1127c2a0335e15bb3ba18801bd687b16b0e1295f6572` |
| `tests/preset/cases/ledger-continue.case.json` | CC0 1.0 | `b634377` | `8000fe789d3d227badda0b834fa51bf9efa90fd534a47297025b087ef7145640` |
| `tests/preset/cases/ledger-resume.case.json` | CC0 1.0 | `ca59428` | `f7306f54d14c27ebbeefd3c41f17c580490a0ec84905e586c4001b01d34d1a22` |
| `tests/preset/cases/ledger-state.case.json` | CC0 1.0 | `3c7934f` | `3cc9cd1bfb25db3fc82e1efbe392add156852edc8a3885695113acdb516bb54b` |
| `tests/preset/cases/lighthouse-layout.case.json` | CC0 1.0 | `ca59428` | `8037484a33c82eac533c19cb52bf0d0c47cb3c90b0324d9027dd024fb0268987` |
| `tests/preset/cases/lock-capture-fail.case.json` | CC0 1.0 | `3c7934f` | `290495d57774d358093ddb38890601bf6a56edd44fe8be730e3c5666001a388b` |
| `tests/preset/cases/lock-stopped.case.json` | CC0 1.0 | `3c7934f` | `037188100137e54aea09f63b565ef28abfcb731d082eedac604224ee7bc7df04` |
| `tests/preset/cases/pier-capture-reasons-01.case.json` | CC0 1.0 | `b634377` | `ace8e476c7f41782bbd0f29dcf5e9c76a72e462fcadac3e56214f9ac041c5073` |
| `tests/preset/cases/pier-capture-reasons-02.case.json` | CC0 1.0 | `b634377` | `70efbc94563d8738dae2769610ff43b075a618caa28d0cf939c84e2278ce7fc1` |
| `tests/preset/cases/pier-capture-reasons-03.case.json` | CC0 1.0 | `b634377` | `76927498bc3026a42fc3e9641d8098b3c3d6f35f350d20f167ed121e7194ff0e` |
| `tests/preset/cases/pier-capture-reasons-04.case.json` | CC0 1.0 | `b634377` | `7236f9c35b0dc41d07769a5eccd52976e7f515791adb0461fa58cc194ce25147` |
| `tests/preset/cases/quay-capture-escapes-01.case.json` | CC0 1.0 | `b634377` | `8a0be7006489ad4ead1a81e66d3226fa27e0ee6f7ffc72103698f1c5e199f791` |
| `tests/preset/cases/quay-empty-sources.case.json` | CC0 1.0 | `3c7934f` | `ac0237d96bed6a5f50d7bebd81ef832ddbadfe88e047559c627faf6f33aa07f6` |
| `tests/preset/cases/signpost-transforms.case.json` | CC0 1.0 | `3c7934f` | `5ba116effdb0f9455d4c933f5fe317b7157bb51677a9e85267b2810da802e1f9` |
| `tests/preset/cases/tide-profiles-01.case.json` | CC0 1.0 | `3c7934f` | `81c42e0f2a7d655bfb0e9491ec9fff17fc10440061f9ec82d1f64a61d67f44ef` |
| `tests/preset/cases/tide-profiles-02.case.json` | CC0 1.0 | `3c7934f` | `33cd5959d946011cbd83fdab2cd743afd8102a4d681ff0dd4bac70b167169c9e` |
| `tests/preset/cases/tide-profiles-03.case.json` | CC0 1.0 | `3c7934f` | `f424580b44d8d1d43a9c071ece8fd88eed3cc772744259da33179e4388870cac` |
| `tests/preset/cases/tide-profiles-04.case.json` | CC0 1.0 | `b634377` | `02efe5624cf0ccb293985c804400756d48fc17fd160286a935ae20a94088aecf` |
| `tests/preset/cases/tide-profiles-05.case.json` | CC0 1.0 | `3c7934f` | `3b99f9634469453dc9f67c517f23278432536ffb3d03745cd9662ad45433904d` |
| `tests/preset/cases/tide-profiles-06.case.json` | CC0 1.0 | `3c7934f` | `e01d81139281b44e79d1e81fd4bb462c65895830da0117594c04733fb0d9b8dc` |
| `tests/preset/cases/tide-profiles-07.case.json` | CC0 1.0 | `3c7934f` | `5b5eede86fd4d8de39027695ba7432bcaf64c5c92f2d89afa74a097e7e6aa34f` |
| `tests/preset/cases/tide-profiles-08.case.json` | CC0 1.0 | `3c7934f` | `abc330a2497f36ce354d5f5d20382aed4b2dde93f13f689577bd96dd72aef64a` |
| `tests/preset/cases/tide-profiles-09.case.json` | CC0 1.0 | `b634377` | `c4c82f567844aa37ed16779176405b8839d098040697a7bc869c310d5160e606` |
| `tests/preset/cases/tinker-logic.case.json` | CC0 1.0 | `3c7934f` | `7ad77e5472f0213ae639bb8c2982d40354d9dd22c11502f470b247e66d9cc9de` |
| `tests/preset/cases/toll-depth-blocks.case.json` | CC0 1.0 | `3c7934f` | `32230365416c52dead8490db4cf3d52f9c868a9d5ae556c200818c13cdacee13` |
| `tests/preset/cases/toll-no-history.case.json` | CC0 1.0 | `3c7934f` | `82a30ee4c012c4f15e5c7502aad6994797a61e47bf6a824daa3c1ee7d611d2b6` |
| `tests/preset/cases/wharf-lore-slots.case.json` | CC0 1.0 | `ca59428` | `d6b61f6982a3024faa45fb81f675b6bfcb3d18f3106f760290600756d39216d3` |
| `tests/preset/cases/wharf-note-off.case.json` | CC0 1.0 | `ca59428` | `4b364f794b98a4b57a449037800ebd5fea4e877b2487d29a5c316e3a66fed19b` |
| `tests/preset/logic-cases.json` | CC0 1.0 | `b634377` | `a35d78952e491f84b1229469c261d40a90eac2cfe33ebd6b678166441b297328` |
| `tests/preset/presets/beacon.json` | CC0 1.0 | `3c7934f` | `dced4a0524f5ac524b406a0cdfab1a47e93ec34f3a9e8f379632cff8aa60db1f` |
| `tests/preset/presets/buoy.json` | CC0 1.0 | `b634377` | `df966201bab549e2557d3c401cdd32c36567eff780491a4f25b565345c04e606` |
| `tests/preset/presets/ferry-options.json` | CC0 1.0 | `ca59428` | `0334fdd3fe6e203505a46303455b2bd45b11923164cf4ccaba1fd228bac94170` |
| `tests/preset/presets/kettle.json` | CC0 1.0 | `ca59428` | `8bd0641d54f65c0dcca6a5693c1a0c129fbe55e5954ea465cf6d6d20603938df` |
| `tests/preset/presets/ledger.json` | CC0 1.0 | `ca59428` | `ad1ed6aac2a9df2795478a8de7f22347b00efcb0b4ceef5ef7a13383dbe8ae28` |
| `tests/preset/presets/lighthouse-layout.json` | CC0 1.0 | `ca59428` | `a01385cacd31a211c0e4ea529c045c174f5bc7dfc8e96f3955a2cb8a7c49cd7d` |
| `tests/preset/presets/lock.json` | CC0 1.0 | `ca59428` | `220d3253b2d41cd765ebf19c29fb97531579c47cd4be03c274b00d77ff02d45c` |
| `tests/preset/presets/pier.json` | CC0 1.0 | `b634377` | `97d24f83e3801fc79f3d547a682e2fa96f5e8c2e7ae5d073ef0de2381ba30f02` |
| `tests/preset/presets/quay.json` | CC0 1.0 | `ca59428` | `75a36a63e11781d8b6dd0f362659fe6e70a5940f74369ac7a34f823ce95e9314` |
| `tests/preset/presets/signpost.json` | CC0 1.0 | `ca59428` | `b0757c84def0f240ff05212dc06d7090a960674639129c28e27d38638b4ff7c7` |
| `tests/preset/presets/tinker-logic.json` | CC0 1.0 | `ca59428` | `157225d4282bebfb730e2d1c81d74bc0d97e8515f44fad4ecf316ce06a01453a` |
| `tests/preset/presets/toll-bridge.json` | CC0 1.0 | `ca59428` | `ed4c770279bb6ac07183773e32c1e8fb13f5753dcf79846b9c329618a1cd9aab` |
| `tests/preset/presets/toll-gate.json` | CC0 1.0 | `ca59428` | `01374c72f4bd0ae00eaa05891c922399ca82b106c537695c2d5a183d40222c74` |
| `tests/preset/presets/wharf.json` | CC0 1.0 | `ca59428` | `7634d1c6580f84f64ea045407c4c8d056a9c571336de0ba3976c803088854734` |

## Local changes

None.

## Re-vendoring

From the rp-core root, with a MORS checkout that has the commits. This set was made with:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit ca59428dfb01a74e4150d1b78db84a3a2f91720b \
  --at tests/FORMAT.md@19443f2c6d419d42be1649f647434f3619044076 \
  --at tests/README.md@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/beacon-bool-01.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/beacon-bool-fail-01.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/beacon-bool-fail-02.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/buoy-portable-01.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/buoy-portable-02.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/buoy-requires-01.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/buoy-requires-02.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/buoy-tags-01.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/buoy-tags-02.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/ferry-options-02.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/ferry-options.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/gate-invalid-01.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/gate-invalid-02.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/gate-invalid-03.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/gate-reserved-exempt-01.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/gate-schema-01.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/gate-schema-02.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/kettle-null-ops.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/ledger-continue-manual-01.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/ledger-continue-manual-02.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/ledger-continue-manual-03.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/ledger-continue-manual-04.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/ledger-continue-manual-05.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/ledger-continue.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/ledger-state.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/lock-capture-fail.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/lock-stopped.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/pier-capture-reasons-01.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/pier-capture-reasons-02.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/pier-capture-reasons-03.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/pier-capture-reasons-04.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/quay-capture-escapes-01.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/quay-empty-sources.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/signpost-transforms.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-01.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-02.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-03.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-04.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/tide-profiles-05.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-06.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-07.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-08.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/tide-profiles-09.case.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/cases/tinker-logic.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/toll-depth-blocks.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/cases/toll-no-history.case.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/logic-cases.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/presets/beacon.json@3c7934ff5110a7de1a5fb05ae0ea17517acc58da \
  --at tests/preset/presets/buoy.json@b634377d16d9bd773d3bc5fa8079e9947ce52537 \
  --at tests/preset/presets/pier.json@b634377d16d9bd773d3bc5fa8079e9947ce52537
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
```

The tool copies the listed paths with `git show <commit>:<path>` (never the checkout's working tree), removes
vendored files the commits no longer have, and rewrites this file, keeping the "Local changes" section. Then run
`TMPDIR=$HOME/.cache bun test test/mors-preset test/mors-lore` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts, and the KNOWN and UNSUPPORTED lists
in test/mors-lore/cases.test.ts.
