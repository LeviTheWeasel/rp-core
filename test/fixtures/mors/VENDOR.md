# Vendored MORS material

This directory mirrors files of the MORS repository, at their upstream paths (so relative paths inside them, such as
a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here: the files are
never edited in place; a change goes upstream and comes back by re-vendoring. Each file comes from the commit its row
names.

- Upstream: https://github.com/mors-rp/mors
- Commit: `ff1831ccde910f816dccdb04b6af3909b1f0ae6a` (the default source commit)
- Note: spec, schemas and tests from main ff1831c (Lore 0.1 revision 2, Preset 0.1 revision 4, Trace 0.2 revision 2; spec commit 5a435d8); the revision 2 / revision 4 fixtures from MORS tests-rev4 (Lore 176f551, Preset f261c4d, review fixes bc34d6a)

Source commits:

- `ff1831c` = `ff1831ccde910f816dccdb04b6af3909b1f0ae6a` (Checker and converter: follow the 2026-12-23 revisions), committed 2026-12-23T14:58:53+02:00; every file not listed with another commit
- `176f551` = `176f551e502362ddb979f6a80c75486e1f4d48fd` (Tests: Lore 0.1 revision 2 fixtures), committed 2026-12-23T16:45:33+02:00
- `bc34d6a` = `bc34d6a5ddff48b043786baba7f6408f12fa140e` (Tests: review fixes for the Lore rev 2 / Preset rev 4 fixtures), committed 2026-12-23T17:28:42+02:00
- `f261c4d` = `f261c4d905e26c08251b76b240c97359404783ed` (Tests: Preset 0.1 revision 4 fixtures), committed 2026-12-23T16:45:40+02:00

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
| `LICENSE.md` | CC BY 4.0 (a Markdown file in the upstream root) | `ff1831c` | `f96617d1f63041618d80d5f27e52188280352db133f7d03f237c25570dee86cc` |
| `LICENSES/Apache-2.0.txt` | the licence texts themselves | `ff1831c` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSES/CC-BY-4.0.txt` | the licence texts themselves | `ff1831c` | `9e5f1b3c610b9c2da5c313bf81d577a7d1acec686bdb0384edefa6df0f90cd94` |
| `LICENSES/CC0-1.0.txt` | the licence texts themselves | `ff1831c` | `a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499` |
| `examples/preset/lantern.json` | CC0 1.0 | `ff1831c` | `b81c4f003a5e0c9d26dce91f4815c0a037d4486a4043331fd3e933a24c054c42` |
| `examples/trace/harbor-town.json` | CC0 1.0 | `ff1831c` | `2871ec30b68a1d28342711a1113a69ee30cc91c3ec990b70b2d17d300c530aef` |
| `schemas/lore/0.1/schema.json` | CC0 1.0 | `ff1831c` | `341b2da5f32de8a5849eb80ca57984379df2c3378e5d991b2c3db874020985e0` |
| `schemas/preset/0.1/schema.json` | CC0 1.0 | `ff1831c` | `d5214919a675928daad0439469564932b69cfec59c810893c095cb7ab74953a8` |
| `schemas/trace/0.2/schema.json` | CC0 1.0 | `ff1831c` | `ac5b70012bd80dd05d74a11e6fc99233242d06afb9b04c7445a43d956e1ed6d6` |
| `spec/lore/0.1/spec.md` | CC BY 4.0 | `ff1831c` | `ce9d6b8c88e0d2d6a1cf312c76de993e4d3a580b726cf4f7604c74df40f6a8d7` |
| `spec/preset/0.1/spec.md` | CC BY 4.0 | `ff1831c` | `61636f289ee32c62a3b2df812fd6640aa41894ab370561a355edd900f14ac259` |
| `spec/trace/0.2/spec.md` | CC BY 4.0 | `ff1831c` | `f277025c48c1cf2e8039b2caef9fc071e154c30efe9e7f29ee08b2e8c919c2bc` |
| `tests/FORMAT.md` | CC0 1.0 | `ff1831c` | `0effd667234c1659f61860b15c3f43a44528809fb599089bbda0f0ccc8e729bb` |
| `tests/README.md` | CC0 1.0 | `f261c4d` | `ed23ccab84491bdca9cd4e6b5069f5310b16e904f18ac012d6038e1f6d6c97fa` |
| `tests/lore/README.md` | CC0 1.0 | `176f551` | `df0d9559a5154fbdfd00fa3f91debd44616c0125349db8625690318472ac4e9d` |
| `tests/lore/books/bell-tower.json` | CC0 1.0 | `176f551` | `0c75d390ca5ec644ff63a585d447110e2eb94533b888507251e9b7e385d3fd6a` |
| `tests/lore/books/bindings-char.json` | CC0 1.0 | `ff1831c` | `d3a58b7f5956b31626b0653686a8fd5a2ce3930cc87d74391c294032c7ec590b` |
| `tests/lore/books/bindings-chat.json` | CC0 1.0 | `ff1831c` | `4a825a8099d4478bf658872b2a35cfc64ec2b08804fd406b3b14773bdf8deaf1` |
| `tests/lore/books/boundary-cjk.json` | CC0 1.0 | `ff1831c` | `a78aa6a638e1e73dcb199117e64951caaeac493578ad8b87bfeb6bcd32651f10` |
| `tests/lore/books/boundary-cyrillic.json` | CC0 1.0 | `ff1831c` | `01833a6f3353a5d3fe00c5e0600db3cd41e948fa421ec030d3235e7d8d70e9fe` |
| `tests/lore/books/boundary-latin.json` | CC0 1.0 | `ff1831c` | `73ef88aca2609734080c9733d23eb7f24f4087ef4658b30d3414770185699384` |
| `tests/lore/books/budget-book-sea.json` | CC0 1.0 | `ff1831c` | `3dc7373b665d520bf9c949b184814f331d4c9c00d09b21a428ed387d521ab0f6` |
| `tests/lore/books/budget-book-town.json` | CC0 1.0 | `ff1831c` | `20630cfdb60486aa121ad4dd5b44b8839bd674aa91ed66826ab54170170a4837` |
| `tests/lore/books/budget-exempt-held.json` | CC0 1.0 | `ff1831c` | `1adbbd9af8516cd4f343c4b4882aa1dabbcd6521640d3d097c9fbc56a509c12e` |
| `tests/lore/books/budget-exempt.json` | CC0 1.0 | `ff1831c` | `39f965201f1df143976fc66b0da8e37341c87ebb51ba4f7036332ebe5397a3d6` |
| `tests/lore/books/budget-fraction.json` | CC0 1.0 | `ff1831c` | `bd0a54c6e5762b5d20885dc41122e656cce76436903e709ef009f28c916b829e` |
| `tests/lore/books/budget-merged-char.json` | CC0 1.0 | `ff1831c` | `f58b6542ee9a0549be75c1d9fe74db7f5817c1f3f160ba6366742482d49ae619` |
| `tests/lore/books/budget-merged-chat.json` | CC0 1.0 | `ff1831c` | `dbf85c37d2c2b20816d8e64f96944d739bdc13c5fdf514e77b7bcf05b355d4c9` |
| `tests/lore/books/candidates.json` | CC0 1.0 | `ff1831c` | `4feaef0bab4d8de8fcf0dc5925834e8e6debd69a72b729f43431ad216c2b5357` |
| `tests/lore/books/filter-order.json` | CC0 1.0 | `ff1831c` | `fa5b6a327d112be7a5718ca4268198fb9a3852d78e45963cdf6ecca2debc0125` |
| `tests/lore/books/greetings.json` | CC0 1.0 | `ff1831c` | `5e438785bc6981bb84e80cb27d655c7a7cfdd88ae50d445c13faa91490b90535` |
| `tests/lore/books/group-multi.json` | CC0 1.0 | `ff1831c` | `190cfb4f22e8741318a5d3537f4a1b5adb84320db3c15d9cc90fc636ee7207cf` |
| `tests/lore/books/group-order.json` | CC0 1.0 | `ff1831c` | `02b3bb2a21dc1c5a0b59209ab7cbffb29d9b9aa5e4833de94f2a5443d52b0a8e` |
| `tests/lore/books/group-score.json` | CC0 1.0 | `ff1831c` | `0dfb1ee1ee0b774a4945968cec3e05dcb836af1922ea65b715ac4d4d4db6f178` |
| `tests/lore/books/group-weight-inn.json` | CC0 1.0 | `ff1831c` | `095e790745c80ebdf5b00df7b8d2fe7ad891dab20df9104af3c5c426d12d1212` |
| `tests/lore/books/group-weight-light.json` | CC0 1.0 | `ff1831c` | `9773d6268da029868668289bbb0f109e7f54c89b0cff0fabe8cb6bc324aceef8` |
| `tests/lore/books/group-weight-quay.json` | CC0 1.0 | `ff1831c` | `286120f109f2fcf280cb0df1994b586a03095d5abfc7a5feb3b5b9e1060cbf3b` |
| `tests/lore/books/names.json` | CC0 1.0 | `ff1831c` | `c3dfb3ab3bd3e7da0e18a089667dd3908949035695a7f4dd6342ef7af1d24e8a` |
| `tests/lore/books/namespace-canal.json` | CC0 1.0 | `ff1831c` | `404de4b3c8bb817a88db1cdb69eae307fd50776949da9f397dc1099fedb07c58` |
| `tests/lore/books/namespace-inn.json` | CC0 1.0 | `ff1831c` | `1af34bbacaaeb802ef0c60530e6ea3ad788084ec1921f9e101d9cb255306aca6` |
| `tests/lore/books/namespace-river.json` | CC0 1.0 | `ff1831c` | `611526eb4236a0a1c286cc7311e94ffa685610d4dd096ba8ce0d9f81a2de686f` |
| `tests/lore/books/outlet.json` | CC0 1.0 | `ff1831c` | `87ef06865120d15a189818ec561a02e22d0e2cc81e92c7ca4283bb4fcc1b1221` |
| `tests/lore/books/prefix.json` | CC0 1.0 | `ff1831c` | `fde4d60e9ef1cfd5d0362b06a8be4ffceaaaeb4d7b4bce8b578b05c1486ffc5d` |
| `tests/lore/books/probability.json` | CC0 1.0 | `ff1831c` | `7929583362a40679669b2501e2f6fb9e632a9eb7f8c9ad7498a7ee6d43deb4bc` |
| `tests/lore/books/recursion-0-tags.json` | CC0 1.0 | `ff1831c` | `f447a4c711a8358dd68eb7625bb67d0f64c2f36fd4fb22e18e62450f2d8cf884` |
| `tests/lore/books/recursion-0.json` | CC0 1.0 | `ff1831c` | `334982b636e44dd8ce27dbd86d1d518fde5b5c0e070b43173504fbd7ed196445` |
| `tests/lore/books/recursion-2.json` | CC0 1.0 | `ff1831c` | `f1faca9338b4a0b35e801dde48f2cf6545f438d93996038c06d71e8442e42325` |
| `tests/lore/books/recursion-unlimited.json` | CC0 1.0 | `ff1831c` | `719dcaa44049b9fe08be3acdac71da1abaa8a27cef622911f3c7718d5756cc61` |
| `tests/lore/books/retrieval.json` | CC0 1.0 | `ff1831c` | `5c6381a296090d08216b8c7db512817b28a471b2128a47c442d710cae4998fcc` |
| `tests/lore/books/scan-depth.json` | CC0 1.0 | `ff1831c` | `d8c9664bf1f9470d28517c279fdb303efc4e780d8c71c506b95093f72d6ecfed` |
| `tests/lore/books/scan.json` | CC0 1.0 | `ff1831c` | `3764d4bf01d9fedf6cc268ce6b6b8fd6cb15135ef617a02ce703716cc4f3db05` |
| `tests/lore/books/secondary.json` | CC0 1.0 | `ff1831c` | `5465d1fb31b01264d62a96f96fd4853eaca9e28b07dbdf839acdc5e136364d8e` |
| `tests/lore/books/static-duplicate.json` | CC0 1.0 | `ff1831c` | `261e2db2ae3802297b88b8cd0b098a38ec623311dca646bbc1df86cd2d65c440` |
| `tests/lore/books/static-parent-cycle.json` | CC0 1.0 | `ff1831c` | `a8193c548f1ab45d8aa1f968ee41213a6aceb40ef0ff0764808a45fef3602d49` |
| `tests/lore/books/static-regex.json` | CC0 1.0 | `ff1831c` | `c0f6ae5013350fb33728b59497fd58233f83e39bc9379e784538b7cca9196636` |
| `tests/lore/books/static-unknown-parent.json` | CC0 1.0 | `ff1831c` | `f444329970d7e8a126eb50365ca088f40f2876c76eaa71e0623de9fcfd88ecd2` |
| `tests/lore/books/static-window.json` | CC0 1.0 | `ff1831c` | `cba5b7c97b6b52ffb09d64b0c4a9fc36a21c2f6cc7548ef8081e005b68ef0c3e` |
| `tests/lore/books/static-zero-weights.json` | CC0 1.0 | `ff1831c` | `0aef0e2baf17c9227e7dbc75107c5a54d5ef725fa8fb2158b0cf9b22681fe115` |
| `tests/lore/books/tags.json` | CC0 1.0 | `ff1831c` | `1782483761116a46878f4877c4045d041b058bd709d13cd1b308041f379f1a1e` |
| `tests/lore/books/tide-board.json` | CC0 1.0 | `176f551` | `2c83c74fe3da6c6a3e47a66738080999119042f6ab311fb61355f9efd81324e0` |
| `tests/lore/books/timers.json` | CC0 1.0 | `ff1831c` | `463834114dec10b87f594c5f6ce950e31bccb4befae9e4fda966edfd1460d79d` |
| `tests/lore/books/unsupported.json` | CC0 1.0 | `ff1831c` | `c8c8ee4fa647779fce6399d1bfb5d3153686673e06c039141bec443f5813ab76` |
| `tests/lore/books/watch-house.json` | CC0 1.0 | `176f551` | `c8aafea7069ed7666d647aeac0830506ea09ae1a62f7a820590a0cdc5d0da043` |
| `tests/lore/books/window.json` | CC0 1.0 | `ff1831c` | `1bf744ec7a42cd5a9b94f9435bd3f51231ef23bbda18e162dfb9262d7330ce31` |
| `tests/lore/cases/lore-bindings-01.case.json` | CC0 1.0 | `176f551` | `c58813abca1f1d6e419cb46ed6f7e9e8c3f588482e4e9109f6e8c1a7e1a9e3f1` |
| `tests/lore/cases/lore-boundary-cjk-01.case.json` | CC0 1.0 | `176f551` | `fe66bb71ffa0f3de3149f95942bf567a72039f60c4c9d9003707b7eb5011d266` |
| `tests/lore/cases/lore-boundary-cyrillic-01.case.json` | CC0 1.0 | `176f551` | `833e432bad2b4647becd53db1b7b2c6bee6b3d10bfd80ffb6074d2a2db0bcefa` |
| `tests/lore/cases/lore-boundary-latin-01.case.json` | CC0 1.0 | `176f551` | `99d557181a3b751b8eacb12993cbf940c7622da57b65269d4861a046afb9bc7b` |
| `tests/lore/cases/lore-budget-book-01.case.json` | CC0 1.0 | `bc34d6a` | `26d79d4d2b8bce3249ff4ff55f8af44c973f6fa24b2099449a288bb11fb7888f` |
| `tests/lore/cases/lore-budget-exempt-01.case.json` | CC0 1.0 | `176f551` | `14bf73ce7e15c82e80b985a8164f396c2b910c721af1063d9711c344d6676747` |
| `tests/lore/cases/lore-budget-exempt-02.case.json` | CC0 1.0 | `176f551` | `2d8ba2edfa9763e4520c7e10385cc4f609c524e6b79c55c17d780eec54a17fa6` |
| `tests/lore/cases/lore-budget-fraction-01.case.json` | CC0 1.0 | `bc34d6a` | `5ea509477e4f8688c63a127dc86e6df2923ead15e8de11486fdf10c480cb866d` |
| `tests/lore/cases/lore-budget-merged-01.case.json` | CC0 1.0 | `176f551` | `a9a6a175bfb218ada2cd55be2821266d8c9e534f23c9b7012dd79e2de2364b1a` |
| `tests/lore/cases/lore-candidates-01.case.json` | CC0 1.0 | `176f551` | `b9b34e394f1d6635ac7d8be053af8d4bc004918a9a0b5b7d9d21cc8dbca76436` |
| `tests/lore/cases/lore-filter-order-01.case.json` | CC0 1.0 | `176f551` | `f96c09a7ccd4a4bd620e7be8b2f7ce8d901101a810d164d2a23f5538932c0c63` |
| `tests/lore/cases/lore-greetings-01.case.json` | CC0 1.0 | `176f551` | `46293e6a5416de909dcfea71a45a2e234a00b628b533d7ad6282cd6a2308023a` |
| `tests/lore/cases/lore-group-multi-01.case.json` | CC0 1.0 | `176f551` | `3398876b579d79a5ae21c8d955ea0304401de0f40313c15619e2777ce40e7a3e` |
| `tests/lore/cases/lore-group-order-01.case.json` | CC0 1.0 | `176f551` | `009d21e4d2e362c0699ec820b82913012e48a6a092ea89517736dc1d7acc8d9d` |
| `tests/lore/cases/lore-group-score-01.case.json` | CC0 1.0 | `176f551` | `83db5d6ac6117bc46d6cdfe772ec43ff7a70aa6f6c49d3ce7819a0d391eed917` |
| `tests/lore/cases/lore-group-select-01.case.json` | CC0 1.0 | `176f551` | `8f02f247f3f498c3dc62bf366e4c42cb43caa24074ce751e0cf737e91cd3137e` |
| `tests/lore/cases/lore-group-weight-01.case.json` | CC0 1.0 | `176f551` | `200c19bb891f636c097f99f72e2e2a581ba18c8bc7ed8843c956a73df97bbf91` |
| `tests/lore/cases/lore-names-01.case.json` | CC0 1.0 | `bc34d6a` | `4e1c99edcaa43469a3a90927ccedf971e3fcf8a1d91a3223865c3e90f0a33059` |
| `tests/lore/cases/lore-namespace-01.case.json` | CC0 1.0 | `176f551` | `c4e96b29d7102e68ea2cb6a56f2574ba5388c50e19a6b50463afeee1ef330676` |
| `tests/lore/cases/lore-outlet-01.case.json` | CC0 1.0 | `176f551` | `11042446b9c3152ab9371365d363ffea04e742d2dda63587d5021043a79ae793` |
| `tests/lore/cases/lore-prefix-01.case.json` | CC0 1.0 | `176f551` | `29f996edd4768df04fe44b165b55a291fb076640db510fbf2328b28cfc29740b` |
| `tests/lore/cases/lore-probability-01.case.json` | CC0 1.0 | `bc34d6a` | `0890b32694765be299786986ce3d97782615e1d517121b4ef56fa8bc47f501af` |
| `tests/lore/cases/lore-recursion-0-01.case.json` | CC0 1.0 | `176f551` | `d23c6e1d086d9415645fab862efec7b34378987f2ccc7246a6845d10e6e652f9` |
| `tests/lore/cases/lore-recursion-0-tags-01.case.json` | CC0 1.0 | `176f551` | `048cba9efc74c4a5bc6d604c0e722a1e118d35f7129da147e6a3819c1f537027` |
| `tests/lore/cases/lore-recursion-2-01.case.json` | CC0 1.0 | `176f551` | `c4845479ac7021f6749d0c88133f7eb895011fbbd56f6c72f8c546c1c2bd54a2` |
| `tests/lore/cases/lore-recursion-unlimited-01.case.json` | CC0 1.0 | `bc34d6a` | `faf0f954d8e77e74afe15a519bf0ae64ab37a97c85ce2e44dd9f21a6216f4b99` |
| `tests/lore/cases/lore-regex-count-01.case.json` | CC0 1.0 | `176f551` | `63955e7cf8f8217629b4c64215ba4bc55033cf575c5499cda58d00841c66bff6` |
| `tests/lore/cases/lore-retrieval-01.case.json` | CC0 1.0 | `176f551` | `1d154e9aeb8acc3cbb5f0b0138161d31ec65a9cbab0f715efba6b3c817620500` |
| `tests/lore/cases/lore-scan-01.case.json` | CC0 1.0 | `176f551` | `8f1f4be530264d5398449ce30c758203dbf4c5c2c6a7b499a2a428c4722d1686` |
| `tests/lore/cases/lore-scan-depth-01.case.json` | CC0 1.0 | `bc34d6a` | `1fd515e027945b081c4e7b650e8d3d7d6a3693da0ec1d10d0226cb08d8b8e406` |
| `tests/lore/cases/lore-secondary-01.case.json` | CC0 1.0 | `176f551` | `c395acb022bd6ceccaa425533266cdf1e94b8614d81a42dc70f2cb6234ad2576` |
| `tests/lore/cases/lore-static-duplicate-01.case.json` | CC0 1.0 | `176f551` | `e851355f430f2d1b6632ab994de6e11872156359dbc6054d12b24bec95ecfb21` |
| `tests/lore/cases/lore-static-parent-cycle-01.case.json` | CC0 1.0 | `176f551` | `362cafab665ddb413e9dd085d6425bd59532020ea791ced990c91091f5c542a4` |
| `tests/lore/cases/lore-static-regex-01.case.json` | CC0 1.0 | `176f551` | `d08297ef11e9703f84829780a6c5d53704e897dfdab35c9fb9c970a071502cf6` |
| `tests/lore/cases/lore-static-regex-02.case.json` | CC0 1.0 | `176f551` | `c568772d7a70e5938bcaa91168f5bda368d252bbd44131613ff52999f730f24b` |
| `tests/lore/cases/lore-static-unknown-parent-01.case.json` | CC0 1.0 | `176f551` | `0f10ae2750d2718f657db7d7c95cff2513eed6deb27e76aed29f4ff344a9b905` |
| `tests/lore/cases/lore-static-window-01.case.json` | CC0 1.0 | `176f551` | `c988ab9286ee93cd4188d1e1be024a529e7f83f68392704fce11fc6d9e977f3a` |
| `tests/lore/cases/lore-static-zero-weights-01.case.json` | CC0 1.0 | `176f551` | `144eeb7a5db974fda2ae4b2a60b2a0eefe30da12590d1a7edd6500b76962437a` |
| `tests/lore/cases/lore-tags-01.case.json` | CC0 1.0 | `176f551` | `a08bad1f521a2b0f2fd26e8ea046499f8f41a700a607064fbf54977904ea700e` |
| `tests/lore/cases/lore-timers-swipe-01.case.json` | CC0 1.0 | `bc34d6a` | `59ee760f0dd243ffe4f72f2635621c99629e7ada08d0a69ec0cf9b8eccbaebb1` |
| `tests/lore/cases/lore-timers-swipe-02.case.json` | CC0 1.0 | `bc34d6a` | `222231d2f7b2f5486c0891c69ec99ff37ee7df44d9b84b1d4b8e53a0badeb1dc` |
| `tests/lore/cases/lore-unsupported-01.case.json` | CC0 1.0 | `bc34d6a` | `0ad35e66006943c82756f1ca11e2995e717f4a24abe932834a94d99bbdc0d0b5` |
| `tests/lore/cases/lore-window-01.case.json` | CC0 1.0 | `176f551` | `2b8f07a4868ed1e3ebc105fcd1b839b899c65df0387b1863d7f6c1469d96c4a5` |
| `tests/lore/native/sillybunny/README.md` | CC0 1.0 | `ff1831c` | `4ea76b080d17545682d8deb8baa6941ace88b6546db41713858dcc3f0495ec78` |
| `tests/lore/native/sillybunny/books/depth-sources.json` | CC0 1.0 | `ff1831c` | `2012a1824927510a1addd5cca90785434c640034aeda0a9b39be284459710eb4` |
| `tests/lore/native/sillybunny/books/wi-budget.json` | CC0 1.0 | `ff1831c` | `0177e0ee1f39d908aebefb3a4936c50e6081cfd6a49131e319b7217c69540e4b` |
| `tests/lore/native/sillybunny/books/wi-keys.json` | CC0 1.0 | `ff1831c` | `f16ab9e16d81c5888c8dce623a51fbfd34e7f0d025a8613defe259647e420b10` |
| `tests/lore/native/sillybunny/books/wi-positions.json` | CC0 1.0 | `ff1831c` | `f2a96bdf34a4201282a64245495580c191022d614ad065f625de557020b54866` |
| `tests/lore/native/sillybunny/books/wi-recursion.json` | CC0 1.0 | `ff1831c` | `e812347bae40044d3a0f6fc976a1cad578f10868768b68f17e417c6d39675105` |
| `tests/lore/native/sillybunny/cases/depth-sources.case.json` | CC0 1.0 | `ff1831c` | `41643abcc22441c2bd025b11c75b30ebab927b7ccfbb32b52fa2a1154bf79405` |
| `tests/lore/native/sillybunny/cases/wi-budget.case.json` | CC0 1.0 | `ff1831c` | `4db897587fab4fde8fb7bb3ca6866f06d946160ccc030c8a12785740c869f6fa` |
| `tests/lore/native/sillybunny/cases/wi-keys.case.json` | CC0 1.0 | `ff1831c` | `39d4cd11fb0a197647e8252ebec9905b2d0aa942796878a938925769ec212dfa` |
| `tests/lore/native/sillybunny/cases/wi-positions.case.json` | CC0 1.0 | `ff1831c` | `461920018b6ad0cb3420430c4be1f7d433d33c8a00fd5109607c2db62133d67c` |
| `tests/lore/native/sillybunny/cases/wi-recursion.case.json` | CC0 1.0 | `ff1831c` | `f7986748f08756b9f73fc77b600c964a152f7e8c2fcbfd072a74ab56bf5a8866` |
| `tests/lore/roll-vectors.json` | CC0 1.0 | `bc34d6a` | `810e7bf2a0feee798a77be59ac26621245d430f57e7f94e5dbd9d80c2250eda2` |
| `tests/preset/cases/beacon-bool-01.case.json` | CC0 1.0 | `ff1831c` | `93e6b5c7c10e9d9020671724390820e8c63b36f5165dcc0778defc646d3f9c51` |
| `tests/preset/cases/beacon-bool-fail-01.case.json` | CC0 1.0 | `f261c4d` | `b3a6ebc47ead7786941971b306e5b4894e66da053c135f5128dd7741f4c3d3e4` |
| `tests/preset/cases/beacon-bool-fail-02.case.json` | CC0 1.0 | `f261c4d` | `e7661379a153ca5804e408953ba12e96d8effcdf2104220331327b69c5eec2c2` |
| `tests/preset/cases/berth-depth-01.case.json` | CC0 1.0 | `f261c4d` | `38f87fa1081c39a3551429e801e07bce4174f495b87a73e8eecdc740d1860574` |
| `tests/preset/cases/brine-dropped-01.case.json` | CC0 1.0 | `bc34d6a` | `c1ea12a751a3bb7da2b7454a62b36829d40b458e9d971da1edfd6a89f9960d2c` |
| `tests/preset/cases/buoy-portable-01.case.json` | CC0 1.0 | `ff1831c` | `f3459e13db0f9c700828a62a6e4ec04d05b42870daa3a610858ad3c2dd0edf5b` |
| `tests/preset/cases/buoy-portable-02.case.json` | CC0 1.0 | `f261c4d` | `9f0a25f8e3f008f5fa63c64ba35883a520b92e94c18c27166e2c9f456c0270f3` |
| `tests/preset/cases/buoy-requires-01.case.json` | CC0 1.0 | `f261c4d` | `aaeee56aa137982558fc8aaf80732078eca49e6ac14ca7bdec11d6db45d5e7c3` |
| `tests/preset/cases/buoy-requires-02.case.json` | CC0 1.0 | `f261c4d` | `eab3dce0b65a9dd17f40fc36faf2b4cf459823aec550cb727b9eba4237eb2ef3` |
| `tests/preset/cases/buoy-tags-01.case.json` | CC0 1.0 | `f261c4d` | `dc83f2ee840800d83a3ec03fdca348981b90834aaf4be39a48e96f88c9940020` |
| `tests/preset/cases/buoy-tags-02.case.json` | CC0 1.0 | `f261c4d` | `c958cdece15034513cbf57aeb583ab7ace9e41adab83cac5c5fae1c89e84622e` |
| `tests/preset/cases/crane-override-01.case.json` | CC0 1.0 | `f261c4d` | `02aeb3f89abdece73cf52e04a1a2e86047f3c432b0c5bc15298947d089c286bb` |
| `tests/preset/cases/ferry-options-02.case.json` | CC0 1.0 | `ff1831c` | `0d381a90550d9b99420e43f2ff67eb63d77b82a7ba6adf76ef2a04beed87b605` |
| `tests/preset/cases/ferry-options.case.json` | CC0 1.0 | `ff1831c` | `2e51bed0c2dff9011b75c6209e8e8d67a2215a3831d484b8bb2b27f5f29c319d` |
| `tests/preset/cases/gate-invalid-01.case.json` | CC0 1.0 | `f261c4d` | `8a49ce6169d1bd6f66d5e443ba06e85f553e12d622493074e1c4ad3419a2544b` |
| `tests/preset/cases/gate-invalid-02.case.json` | CC0 1.0 | `f261c4d` | `6a52e2ff82d37c5b9b4eee67bd41f5b89eb42fa2fca3a573f371e2500f86a2b7` |
| `tests/preset/cases/gate-invalid-03.case.json` | CC0 1.0 | `f261c4d` | `c3c668d1eaaa972574044d7caac038b8712c67ecef838b68f2b333f13cb8090b` |
| `tests/preset/cases/gate-reserved-exempt-01.case.json` | CC0 1.0 | `ff1831c` | `3847a1f17390a01f868908a4a9b1b791faee024d07b14d595f2a8955ae09f969` |
| `tests/preset/cases/gate-schema-01.case.json` | CC0 1.0 | `f261c4d` | `3b5739f7e57597a3ddf41eb6afe035626f2b336e0ca832623b4cfe0ffa87f0a4` |
| `tests/preset/cases/gate-schema-02.case.json` | CC0 1.0 | `f261c4d` | `b50e274b546174d83bf6134c4a0297260c85da56b74ef3d3916a1bd7e8f8ad55` |
| `tests/preset/cases/gate-schema-03.case.json` | CC0 1.0 | `f261c4d` | `cbd90aec6f4f79d7337a9678eae7aa4fe460827820258bf9427f76852dd3c458` |
| `tests/preset/cases/gate-schema-04.case.json` | CC0 1.0 | `f261c4d` | `65c9823c55c78f2e9e8df214fafff5389676d784d034da3e839a97f50b8d5aac` |
| `tests/preset/cases/gate-schema-05.case.json` | CC0 1.0 | `f261c4d` | `00450f9650d982405a573ff3933013085a424d57e4d6bcfea033f3584d28ec82` |
| `tests/preset/cases/gate-schema-06.case.json` | CC0 1.0 | `f261c4d` | `93fcc4aad651109b9ba3d87e47193759090034bed47a68c2458dbb3a6e489380` |
| `tests/preset/cases/jetty-anchor-01.case.json` | CC0 1.0 | `f261c4d` | `d2fe7eff5f403b82fac4fd2ee10e6ac480f8616d3547e553291dfdc31930f291` |
| `tests/preset/cases/jetty-anchor-02.case.json` | CC0 1.0 | `f261c4d` | `8fd1dae974341801febd251120457b76fc8868e3d66ccbe137b661164b59845f` |
| `tests/preset/cases/kettle-null-ops.case.json` | CC0 1.0 | `ff1831c` | `eb93ee84e21512e57009c86d2a2421ce3a9634f06e5213980bd42a56f6f00099` |
| `tests/preset/cases/lantern.case.json` | CC0 1.0 | `ff1831c` | `69e74a43c155005e9650cd069e8ca9892e698a9dfcf68e62b0401b61828bb551` |
| `tests/preset/cases/ledger-continue-manual-01.case.json` | CC0 1.0 | `ff1831c` | `2cee881089307890ed925cd78e521dd4531482cf14241d0cb33e6ae216c431d3` |
| `tests/preset/cases/ledger-continue-manual-02.case.json` | CC0 1.0 | `ff1831c` | `4de5038c4dce6398d1f0017e81bd3c414d2e4746dd3e4c657ea7d549ef1696e4` |
| `tests/preset/cases/ledger-continue-manual-03.case.json` | CC0 1.0 | `ff1831c` | `5bce8185407f91a6fa19d7fe1ea277fabfdb4dbc1553cfa5cecd3803ed4dfec6` |
| `tests/preset/cases/ledger-continue-manual-04.case.json` | CC0 1.0 | `f261c4d` | `70f57268024be913414cf4094eadc1d0a524e20d9e1caa4ede3533e1682a57e3` |
| `tests/preset/cases/ledger-continue-manual-05.case.json` | CC0 1.0 | `f261c4d` | `fc55f8cfc24fcba1d4f6ad0dd23727af32c46eae6c2e31a2abc0b089620a96e6` |
| `tests/preset/cases/ledger-continue.case.json` | CC0 1.0 | `ff1831c` | `8000fe789d3d227badda0b834fa51bf9efa90fd534a47297025b087ef7145640` |
| `tests/preset/cases/ledger-resume.case.json` | CC0 1.0 | `ff1831c` | `f7306f54d14c27ebbeefd3c41f17c580490a0ec84905e586c4001b01d34d1a22` |
| `tests/preset/cases/ledger-state.case.json` | CC0 1.0 | `ff1831c` | `3cc9cd1bfb25db3fc82e1efbe392add156852edc8a3885695113acdb516bb54b` |
| `tests/preset/cases/lighthouse-layout.case.json` | CC0 1.0 | `ff1831c` | `8037484a33c82eac533c19cb52bf0d0c47cb3c90b0324d9027dd024fb0268987` |
| `tests/preset/cases/lock-capture-fail.case.json` | CC0 1.0 | `ff1831c` | `290495d57774d358093ddb38890601bf6a56edd44fe8be730e3c5666001a388b` |
| `tests/preset/cases/lock-stopped.case.json` | CC0 1.0 | `ff1831c` | `037188100137e54aea09f63b565ef28abfcb731d082eedac604224ee7bc7df04` |
| `tests/preset/cases/pennant-hints-01.case.json` | CC0 1.0 | `f261c4d` | `0802bb38e6a4b5f8dd9996d8b03b959d6e973af0aadbed9f1790d660b8b25613` |
| `tests/preset/cases/pier-capture-reasons-01.case.json` | CC0 1.0 | `ff1831c` | `ace8e476c7f41782bbd0f29dcf5e9c76a72e462fcadac3e56214f9ac041c5073` |
| `tests/preset/cases/pier-capture-reasons-02.case.json` | CC0 1.0 | `ff1831c` | `70efbc94563d8738dae2769610ff43b075a618caa28d0cf939c84e2278ce7fc1` |
| `tests/preset/cases/pier-capture-reasons-03.case.json` | CC0 1.0 | `ff1831c` | `76927498bc3026a42fc3e9641d8098b3c3d6f35f350d20f167ed121e7194ff0e` |
| `tests/preset/cases/pier-capture-reasons-04.case.json` | CC0 1.0 | `ff1831c` | `7236f9c35b0dc41d07769a5eccd52976e7f515791adb0461fa58cc194ce25147` |
| `tests/preset/cases/quay-capture-escapes-01.case.json` | CC0 1.0 | `f261c4d` | `239531ad7d0ae22940c326fe9fa71bb7ea5bfc26d2083a52881024965c18e5c4` |
| `tests/preset/cases/quay-empty-sources.case.json` | CC0 1.0 | `ff1831c` | `ac0237d96bed6a5f50d7bebd81ef832ddbadfe88e047559c627faf6f33aa07f6` |
| `tests/preset/cases/signpost-transforms.case.json` | CC0 1.0 | `ff1831c` | `5ba116effdb0f9455d4c933f5fe317b7157bb51677a9e85267b2810da802e1f9` |
| `tests/preset/cases/skiff-merge-null-01.case.json` | CC0 1.0 | `f261c4d` | `3a27704bfc0deaf6d96b02e30c2fec8fad2dc7b73701e12f2d58b8ff1b3dc5d7` |
| `tests/preset/cases/slipway-display-01.case.json` | CC0 1.0 | `f261c4d` | `f9638395ea1929fa348d87f2482a70e9625d1d10681cd83ddb4c573d6d93d6e6` |
| `tests/preset/cases/tally-multi-01.case.json` | CC0 1.0 | `f261c4d` | `1d604922c175a08b6ea6aab74a529f16af269f90b0b722d781c15500f8ce7388` |
| `tests/preset/cases/tide-profiles-01.case.json` | CC0 1.0 | `f261c4d` | `eecc346d0467aebdf8f89832cbe63fa9a4df44124e60b6d8002338a8abfc19b6` |
| `tests/preset/cases/tide-profiles-02.case.json` | CC0 1.0 | `ff1831c` | `33cd5959d946011cbd83fdab2cd743afd8102a4d681ff0dd4bac70b167169c9e` |
| `tests/preset/cases/tide-profiles-03.case.json` | CC0 1.0 | `f261c4d` | `d918608df23adb400742b64197197e5f13e850b747c2a486dc411f71541db958` |
| `tests/preset/cases/tide-profiles-04.case.json` | CC0 1.0 | `f261c4d` | `d69dfcac142d13b7c9c9f557821c760f5ad6c352b643c23e1eabf9b52c4c1422` |
| `tests/preset/cases/tide-profiles-05.case.json` | CC0 1.0 | `f261c4d` | `23a5dedd9f68e6d2f0b13a4a46a49c7361905a791fc64998e83263d929287cfa` |
| `tests/preset/cases/tide-profiles-06.case.json` | CC0 1.0 | `ff1831c` | `e01d81139281b44e79d1e81fd4bb462c65895830da0117594c04733fb0d9b8dc` |
| `tests/preset/cases/tide-profiles-07.case.json` | CC0 1.0 | `f261c4d` | `02236f33712bf4c7e3d678879e2418a7b8494297aebfdc9d86b4ebf123d3442d` |
| `tests/preset/cases/tide-profiles-08.case.json` | CC0 1.0 | `f261c4d` | `e58a0b1e8bf5cd97b3ca29de0c0b8f20f58a2e9faa9b8df4d188313ef53c71ec` |
| `tests/preset/cases/tide-profiles-09.case.json` | CC0 1.0 | `f261c4d` | `bbd15caf4d818d1aa3d93c03b9f05d6ca5ca34f094ea025eb65606c7e0389f03` |
| `tests/preset/cases/tinker-logic.case.json` | CC0 1.0 | `ff1831c` | `7ad77e5472f0213ae639bb8c2982d40354d9dd22c11502f470b247e66d9cc9de` |
| `tests/preset/cases/toll-depth-blocks.case.json` | CC0 1.0 | `ff1831c` | `32230365416c52dead8490db4cf3d52f9c868a9d5ae556c200818c13cdacee13` |
| `tests/preset/cases/toll-no-history.case.json` | CC0 1.0 | `ff1831c` | `82a30ee4c012c4f15e5c7502aad6994797a61e47bf6a824daa3c1ee7d611d2b6` |
| `tests/preset/cases/wharf-lore-slots.case.json` | CC0 1.0 | `f261c4d` | `925fdcd1a19f0691faa8df3ab28ea781f2bc6cac7d647529a3b83f6ab48f5597` |
| `tests/preset/cases/wharf-note-off.case.json` | CC0 1.0 | `f261c4d` | `6efee52310095af0990b11d415b1439500fe467f91f815905adf0c8d62e86587` |
| `tests/preset/logic-cases.json` | CC0 1.0 | `f261c4d` | `2f7935d3a9d5006c6a654907b99f6363721a8b0851aa551bb8040bb52bc1092b` |
| `tests/preset/presets/beacon.json` | CC0 1.0 | `ff1831c` | `dced4a0524f5ac524b406a0cdfab1a47e93ec34f3a9e8f379632cff8aa60db1f` |
| `tests/preset/presets/buoy.json` | CC0 1.0 | `ff1831c` | `df966201bab549e2557d3c401cdd32c36567eff780491a4f25b565345c04e606` |
| `tests/preset/presets/ferry-options.json` | CC0 1.0 | `ff1831c` | `0334fdd3fe6e203505a46303455b2bd45b11923164cf4ccaba1fd228bac94170` |
| `tests/preset/presets/kettle.json` | CC0 1.0 | `ff1831c` | `8bd0641d54f65c0dcca6a5693c1a0c129fbe55e5954ea465cf6d6d20603938df` |
| `tests/preset/presets/ledger.json` | CC0 1.0 | `ff1831c` | `ad1ed6aac2a9df2795478a8de7f22347b00efcb0b4ceef5ef7a13383dbe8ae28` |
| `tests/preset/presets/lighthouse-layout.json` | CC0 1.0 | `ff1831c` | `a01385cacd31a211c0e4ea529c045c174f5bc7dfc8e96f3955a2cb8a7c49cd7d` |
| `tests/preset/presets/lock.json` | CC0 1.0 | `ff1831c` | `220d3253b2d41cd765ebf19c29fb97531579c47cd4be03c274b00d77ff02d45c` |
| `tests/preset/presets/pennant.json` | CC0 1.0 | `f261c4d` | `75e256a7cc19bbccb5c1fbdf697a739b013636053cc3063164e00b2f6467ca02` |
| `tests/preset/presets/pier.json` | CC0 1.0 | `ff1831c` | `97d24f83e3801fc79f3d547a682e2fa96f5e8c2e7ae5d073ef0de2381ba30f02` |
| `tests/preset/presets/quay.json` | CC0 1.0 | `ff1831c` | `75a36a63e11781d8b6dd0f362659fe6e70a5940f74369ac7a34f823ce95e9314` |
| `tests/preset/presets/signpost.json` | CC0 1.0 | `ff1831c` | `b0757c84def0f240ff05212dc06d7090a960674639129c28e27d38638b4ff7c7` |
| `tests/preset/presets/tinker-logic.json` | CC0 1.0 | `ff1831c` | `157225d4282bebfb730e2d1c81d74bc0d97e8515f44fad4ecf316ce06a01453a` |
| `tests/preset/presets/toll-bridge.json` | CC0 1.0 | `ff1831c` | `ed4c770279bb6ac07183773e32c1e8fb13f5753dcf79846b9c329618a1cd9aab` |
| `tests/preset/presets/toll-gate.json` | CC0 1.0 | `ff1831c` | `01374c72f4bd0ae00eaa05891c922399ca82b106c537695c2d5a183d40222c74` |
| `tests/preset/presets/wharf.json` | CC0 1.0 | `ff1831c` | `7634d1c6580f84f64ea045407c4c8d056a9c571336de0ba3976c803088854734` |

## Local changes

None.

## Re-vendoring

From the rp-core root, with a MORS checkout that has the commits. This set was made with:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit ff1831ccde910f816dccdb04b6af3909b1f0ae6a \
  --at tests/lore/README.md@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/books/bell-tower.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/books/tide-board.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/books/watch-house.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-bindings-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-boundary-cjk-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-boundary-cyrillic-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-boundary-latin-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-budget-book-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-budget-exempt-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-budget-exempt-02.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-budget-fraction-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-budget-merged-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-candidates-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-filter-order-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-greetings-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-group-multi-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-group-order-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-group-score-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-group-select-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-group-weight-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-names-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-namespace-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-outlet-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-prefix-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-probability-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-recursion-0-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-recursion-0-tags-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-recursion-2-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-recursion-unlimited-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-regex-count-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-retrieval-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-scan-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-scan-depth-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-secondary-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-static-duplicate-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-static-parent-cycle-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-static-regex-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-static-regex-02.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-static-unknown-parent-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-static-window-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-static-zero-weights-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-tags-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/cases/lore-timers-swipe-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-timers-swipe-02.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-unsupported-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/lore/cases/lore-window-01.case.json@176f551e502362ddb979f6a80c75486e1f4d48fd \
  --at tests/lore/roll-vectors.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/README.md@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/beacon-bool-fail-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/beacon-bool-fail-02.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/berth-depth-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/brine-dropped-01.case.json@bc34d6a5ddff48b043786baba7f6408f12fa140e \
  --at tests/preset/cases/buoy-portable-02.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/buoy-requires-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/buoy-requires-02.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/buoy-tags-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/buoy-tags-02.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/crane-override-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-invalid-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-invalid-02.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-invalid-03.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-schema-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-schema-02.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-schema-03.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-schema-04.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-schema-05.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/gate-schema-06.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/jetty-anchor-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/jetty-anchor-02.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/ledger-continue-manual-04.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/ledger-continue-manual-05.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/pennant-hints-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/quay-capture-escapes-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/skiff-merge-null-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/slipway-display-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tally-multi-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tide-profiles-01.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tide-profiles-03.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tide-profiles-04.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tide-profiles-05.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tide-profiles-07.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tide-profiles-08.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/tide-profiles-09.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/wharf-lore-slots.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/cases/wharf-note-off.case.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/logic-cases.json@f261c4d905e26c08251b76b240c97359404783ed \
  --at tests/preset/presets/pennant.json@f261c4d905e26c08251b76b240c97359404783ed
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
cp test/fixtures/mors/schemas/lore/0.1/schema.json src/mors/lore/schema-0.1.json
```

The tool copies the listed paths with `git show <commit>:<path>` (never the checkout's working tree), removes
vendored files the commits no longer have, and rewrites this file, keeping the "Local changes" section. Then run
`TMPDIR=$HOME/.cache bun test test/mors-preset test/mors-lore` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts, and the KNOWN and UNSUPPORTED lists
in test/mors-lore/cases.test.ts.
