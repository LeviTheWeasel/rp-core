# Vendored MORS material

This directory mirrors files of the MORS repository, at their upstream paths (so relative paths inside them, such as
a case's `"../../../examples/preset/lantern.json"`, resolve unchanged). rp-core follows MORS here: the files are
never edited in place; a change goes upstream and comes back by re-vendoring. Each file comes from the commit its row
names.

- Upstream: https://github.com/mors-rp/mors
- Commit: `c9710e535182d6c3c82a4b0a9c81ea4eb8b984f0` (the default source commit)
- Note: spec, schemas and tests from main c9710e5 (Lore 0.1 revision 3, Preset 0.1 revision 5, Trace 0.2 revision 3; spec commit d883254), with the revision 3 Lore fixtures and revision 5 Preset fixtures of MORS tests-rev5 d46ba50 and 004a020, and their review fixes c027827

Source commits:

- `c9710e5` = `c9710e535182d6c3c82a4b0a9c81ea4eb8b984f0` (Checker: follow the round-2 revisions), committed 2026-12-23T20:23:37+02:00; every file not listed with another commit
- `d46ba50` = `d46ba507d38d68af02feb6e87811023d2f839897` (Tests: Lore 0.1 revision 3 fixtures), committed 2026-12-23T21:46:35+02:00
- `c027827` = `c0278271d94ca27f589bf00c6f6a117b9d4dca4c` (Tests: review fixes for the round-2 fixtures), committed 2026-12-23T22:36:37+02:00
- `004a020` = `004a020850714e98e9c3299f30133fe44f5fc134` (Tests: Preset 0.1 revision 5 fixtures), committed 2026-12-23T21:46:43+02:00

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
| `LICENSE.md` | CC BY 4.0 (a Markdown file in the upstream root) | `c9710e5` | `f96617d1f63041618d80d5f27e52188280352db133f7d03f237c25570dee86cc` |
| `LICENSES/Apache-2.0.txt` | the licence texts themselves | `c9710e5` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSES/CC-BY-4.0.txt` | the licence texts themselves | `c9710e5` | `9e5f1b3c610b9c2da5c313bf81d577a7d1acec686bdb0384edefa6df0f90cd94` |
| `LICENSES/CC0-1.0.txt` | the licence texts themselves | `c9710e5` | `a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499` |
| `examples/preset/lantern.json` | CC0 1.0 | `c9710e5` | `b81c4f003a5e0c9d26dce91f4815c0a037d4486a4043331fd3e933a24c054c42` |
| `examples/trace/harbor-town.json` | CC0 1.0 | `c9710e5` | `aad9a9d2bc8e30c678d73f56557e322aec42929db6a31dedebc394b92ad877a1` |
| `schemas/lore/0.1/schema.json` | CC0 1.0 | `c9710e5` | `e70579989fb1befe233a62e62034fb66b8ab2378c46bd467930e5a391faca5d2` |
| `schemas/preset/0.1/schema.json` | CC0 1.0 | `c9710e5` | `d5214919a675928daad0439469564932b69cfec59c810893c095cb7ab74953a8` |
| `schemas/trace/0.2/schema.json` | CC0 1.0 | `c9710e5` | `a3aeaca0eb798306787884a30b9467df6d0e29c7d73b1239f34753cbd68a5580` |
| `spec/lore/0.1/spec.md` | CC BY 4.0 | `c9710e5` | `a4e64e55ed8539893fc1b2f7a5fd95a4ad2d3f573f1d9db5302de917e769918c` |
| `spec/preset/0.1/spec.md` | CC BY 4.0 | `c9710e5` | `bdb63f64a6141875809c07ccdfd86f7eda1b9921610a36a0dcd9cd99e0ccbd65` |
| `spec/trace/0.2/spec.md` | CC BY 4.0 | `c9710e5` | `79618a669f083460db229609601db9483112804c824b04456ad12858d66bf6af` |
| `tests/FORMAT.md` | CC0 1.0 | `c9710e5` | `f9bc52dafe89614a05075e6c2d0dd7aceb1fa6333754254c6aca0e0913989e6c` |
| `tests/README.md` | CC0 1.0 | `c027827` | `18739814293bec6ac317187e0f57e54c8543bb32f8ba8f712912cfa29ba26231` |
| `tests/lore/README.md` | CC0 1.0 | `d46ba50` | `91f1e375cc8e28d69ecbfd538090103859293651f8dc1a9a2aa47b15cf371fe3` |
| `tests/lore/books/bell-tower.json` | CC0 1.0 | `c9710e5` | `0c75d390ca5ec644ff63a585d447110e2eb94533b888507251e9b7e385d3fd6a` |
| `tests/lore/books/bindings-char.json` | CC0 1.0 | `c9710e5` | `d3a58b7f5956b31626b0653686a8fd5a2ce3930cc87d74391c294032c7ec590b` |
| `tests/lore/books/bindings-chat.json` | CC0 1.0 | `c9710e5` | `4a825a8099d4478bf658872b2a35cfc64ec2b08804fd406b3b14773bdf8deaf1` |
| `tests/lore/books/boundary-cjk.json` | CC0 1.0 | `c9710e5` | `a78aa6a638e1e73dcb199117e64951caaeac493578ad8b87bfeb6bcd32651f10` |
| `tests/lore/books/boundary-cyrillic.json` | CC0 1.0 | `c9710e5` | `01833a6f3353a5d3fe00c5e0600db3cd41e948fa421ec030d3235e7d8d70e9fe` |
| `tests/lore/books/boundary-latin.json` | CC0 1.0 | `c9710e5` | `73ef88aca2609734080c9733d23eb7f24f4087ef4658b30d3414770185699384` |
| `tests/lore/books/budget-book-sea.json` | CC0 1.0 | `c9710e5` | `3dc7373b665d520bf9c949b184814f331d4c9c00d09b21a428ed387d521ab0f6` |
| `tests/lore/books/budget-book-town.json` | CC0 1.0 | `c9710e5` | `20630cfdb60486aa121ad4dd5b44b8839bd674aa91ed66826ab54170170a4837` |
| `tests/lore/books/budget-exempt-held.json` | CC0 1.0 | `c9710e5` | `1adbbd9af8516cd4f343c4b4882aa1dabbcd6521640d3d097c9fbc56a509c12e` |
| `tests/lore/books/budget-exempt.json` | CC0 1.0 | `c9710e5` | `39f965201f1df143976fc66b0da8e37341c87ebb51ba4f7036332ebe5397a3d6` |
| `tests/lore/books/budget-fraction-dark.json` | CC0 1.0 | `d46ba50` | `a0cb004673ca231a2f2fa23995280aed19836184046a729c727918730fe35294` |
| `tests/lore/books/budget-fraction.json` | CC0 1.0 | `c9710e5` | `bd0a54c6e5762b5d20885dc41122e656cce76436903e709ef009f28c916b829e` |
| `tests/lore/books/budget-merged-char.json` | CC0 1.0 | `c9710e5` | `f58b6542ee9a0549be75c1d9fe74db7f5817c1f3f160ba6366742482d49ae619` |
| `tests/lore/books/budget-merged-chat.json` | CC0 1.0 | `c9710e5` | `dbf85c37d2c2b20816d8e64f96944d739bdc13c5fdf514e77b7bcf05b355d4c9` |
| `tests/lore/books/candidates.json` | CC0 1.0 | `c9710e5` | `4feaef0bab4d8de8fcf0dc5925834e8e6debd69a72b729f43431ad216c2b5357` |
| `tests/lore/books/empty-depth.json` | CC0 1.0 | `d46ba50` | `ea38d5f934bf85b7cef7f601aa360c9d0dbaff70014f088f97c5bd4ee05edeb9` |
| `tests/lore/books/filter-order.json` | CC0 1.0 | `c9710e5` | `fa5b6a327d112be7a5718ca4268198fb9a3852d78e45963cdf6ecca2debc0125` |
| `tests/lore/books/greetings.json` | CC0 1.0 | `c9710e5` | `5e438785bc6981bb84e80cb27d655c7a7cfdd88ae50d445c13faa91490b90535` |
| `tests/lore/books/group-multi.json` | CC0 1.0 | `c9710e5` | `190cfb4f22e8741318a5d3537f4a1b5adb84320db3c15d9cc90fc636ee7207cf` |
| `tests/lore/books/group-order.json` | CC0 1.0 | `c9710e5` | `02b3bb2a21dc1c5a0b59209ab7cbffb29d9b9aa5e4833de94f2a5443d52b0a8e` |
| `tests/lore/books/group-score.json` | CC0 1.0 | `c9710e5` | `0dfb1ee1ee0b774a4945968cec3e05dcb836af1922ea65b715ac4d4d4db6f178` |
| `tests/lore/books/group-select-invalid.json` | CC0 1.0 | `d46ba50` | `66edf6e5d82d2f51ac9a69f93f4db51d6c9a05a2860680c63d2e89d2b9a3f655` |
| `tests/lore/books/group-weight-inn.json` | CC0 1.0 | `c9710e5` | `095e790745c80ebdf5b00df7b8d2fe7ad891dab20df9104af3c5c426d12d1212` |
| `tests/lore/books/group-weight-light.json` | CC0 1.0 | `c9710e5` | `9773d6268da029868668289bbb0f109e7f54c89b0cff0fabe8cb6bc324aceef8` |
| `tests/lore/books/group-weight-quay.json` | CC0 1.0 | `c9710e5` | `286120f109f2fcf280cb0df1994b586a03095d5abfc7a5feb3b5b9e1060cbf3b` |
| `tests/lore/books/names.json` | CC0 1.0 | `c9710e5` | `c3dfb3ab3bd3e7da0e18a089667dd3908949035695a7f4dd6342ef7af1d24e8a` |
| `tests/lore/books/namespace-canal.json` | CC0 1.0 | `c9710e5` | `404de4b3c8bb817a88db1cdb69eae307fd50776949da9f397dc1099fedb07c58` |
| `tests/lore/books/namespace-inn.json` | CC0 1.0 | `c9710e5` | `1af34bbacaaeb802ef0c60530e6ea3ad788084ec1921f9e101d9cb255306aca6` |
| `tests/lore/books/namespace-river.json` | CC0 1.0 | `c9710e5` | `611526eb4236a0a1c286cc7311e94ffa685610d4dd096ba8ce0d9f81a2de686f` |
| `tests/lore/books/outlet.json` | CC0 1.0 | `d46ba50` | `7dd2369d325babd8c25c119dc1990b398a792c5bd930216090001f1d25fca62a` |
| `tests/lore/books/prefix.json` | CC0 1.0 | `c9710e5` | `fde4d60e9ef1cfd5d0362b06a8be4ffceaaaeb4d7b4bce8b578b05c1486ffc5d` |
| `tests/lore/books/probability.json` | CC0 1.0 | `c9710e5` | `7929583362a40679669b2501e2f6fb9e632a9eb7f8c9ad7498a7ee6d43deb4bc` |
| `tests/lore/books/recursion-0-tags.json` | CC0 1.0 | `c9710e5` | `f447a4c711a8358dd68eb7625bb67d0f64c2f36fd4fb22e18e62450f2d8cf884` |
| `tests/lore/books/recursion-0.json` | CC0 1.0 | `c9710e5` | `334982b636e44dd8ce27dbd86d1d518fde5b5c0e070b43173504fbd7ed196445` |
| `tests/lore/books/recursion-2.json` | CC0 1.0 | `c9710e5` | `f1faca9338b4a0b35e801dde48f2cf6545f438d93996038c06d71e8442e42325` |
| `tests/lore/books/recursion-exclude-keep.json` | CC0 1.0 | `d46ba50` | `ebd391e997f7a661edd0ca46dee802363a0fead738e0944f6186335584e3c7ab` |
| `tests/lore/books/recursion-exclude-reef.json` | CC0 1.0 | `d46ba50` | `b2f0daa3bc7c4542fed7f2e3d232c0e2498fb4f795927f8df4daddc290eaeecd` |
| `tests/lore/books/recursion-exclude-wall.json` | CC0 1.0 | `d46ba50` | `c0dd9b43502363ad19d47179dbd30158254b57f1af5a767e8a06c5215aa5668c` |
| `tests/lore/books/recursion-unlimited.json` | CC0 1.0 | `c9710e5` | `719dcaa44049b9fe08be3acdac71da1abaa8a27cef622911f3c7718d5756cc61` |
| `tests/lore/books/retrieval.json` | CC0 1.0 | `c9710e5` | `5c6381a296090d08216b8c7db512817b28a471b2128a47c442d710cae4998fcc` |
| `tests/lore/books/scan-depth.json` | CC0 1.0 | `c9710e5` | `d8c9664bf1f9470d28517c279fdb303efc4e780d8c71c506b95093f72d6ecfed` |
| `tests/lore/books/scan.json` | CC0 1.0 | `c9710e5` | `3764d4bf01d9fedf6cc268ce6b6b8fd6cb15135ef617a02ce703716cc4f3db05` |
| `tests/lore/books/secondary.json` | CC0 1.0 | `c9710e5` | `5465d1fb31b01264d62a96f96fd4853eaca9e28b07dbdf839acdc5e136364d8e` |
| `tests/lore/books/static-disabled-invalid.json` | CC0 1.0 | `d46ba50` | `64f1c34baf95161cfbaa992d59402dde3eb9bc4668ddc0b0ae5ff2c388c536dc` |
| `tests/lore/books/static-duplicate.json` | CC0 1.0 | `c9710e5` | `261e2db2ae3802297b88b8cd0b098a38ec623311dca646bbc1df86cd2d65c440` |
| `tests/lore/books/static-empty-match.json` | CC0 1.0 | `d46ba50` | `ae07501be87173dd6daa0e60da8b3c3fbb3f6a67b7e3bc42b237c3fec3358a40` |
| `tests/lore/books/static-lint-invalid.json` | CC0 1.0 | `d46ba50` | `ef7e626772a39c9df74ca5cdb3b4a2bcefbb9d325626b6541e5637a74fbef4fb` |
| `tests/lore/books/static-parent-cycle.json` | CC0 1.0 | `c9710e5` | `a8193c548f1ab45d8aa1f968ee41213a6aceb40ef0ff0764808a45fef3602d49` |
| `tests/lore/books/static-regex.json` | CC0 1.0 | `c9710e5` | `c0f6ae5013350fb33728b59497fd58233f83e39bc9379e784538b7cca9196636` |
| `tests/lore/books/static-unknown-parent.json` | CC0 1.0 | `c9710e5` | `f444329970d7e8a126eb50365ca088f40f2876c76eaa71e0623de9fcfd88ecd2` |
| `tests/lore/books/static-window.json` | CC0 1.0 | `c9710e5` | `cba5b7c97b6b52ffb09d64b0c4a9fc36a21c2f6cc7548ef8081e005b68ef0c3e` |
| `tests/lore/books/static-zero-weights.json` | CC0 1.0 | `c9710e5` | `0aef0e2baf17c9227e7dbc75107c5a54d5ef725fa8fb2158b0cf9b22681fe115` |
| `tests/lore/books/tags.json` | CC0 1.0 | `c9710e5` | `1782483761116a46878f4877c4045d041b058bd709d13cd1b308041f379f1a1e` |
| `tests/lore/books/tide-board.json` | CC0 1.0 | `c9710e5` | `2c83c74fe3da6c6a3e47a66738080999119042f6ab311fb61355f9efd81324e0` |
| `tests/lore/books/timers.json` | CC0 1.0 | `c9710e5` | `463834114dec10b87f594c5f6ce950e31bccb4befae9e4fda966edfd1460d79d` |
| `tests/lore/books/unsupported-note-slots.json` | CC0 1.0 | `d46ba50` | `85f703582890d75cc8e7f01f10d2564750cab59d238b885001dc34eaf23fc7ed` |
| `tests/lore/books/unsupported.json` | CC0 1.0 | `c9710e5` | `c8c8ee4fa647779fce6399d1bfb5d3153686673e06c039141bec443f5813ab76` |
| `tests/lore/books/watch-house.json` | CC0 1.0 | `c9710e5` | `c8aafea7069ed7666d647aeac0830506ea09ae1a62f7a820590a0cdc5d0da043` |
| `tests/lore/books/window.json` | CC0 1.0 | `c9710e5` | `1bf744ec7a42cd5a9b94f9435bd3f51231ef23bbda18e162dfb9262d7330ce31` |
| `tests/lore/cases/lore-bindings-01.case.json` | CC0 1.0 | `c9710e5` | `c58813abca1f1d6e419cb46ed6f7e9e8c3f588482e4e9109f6e8c1a7e1a9e3f1` |
| `tests/lore/cases/lore-boundary-cjk-01.case.json` | CC0 1.0 | `c9710e5` | `fe66bb71ffa0f3de3149f95942bf567a72039f60c4c9d9003707b7eb5011d266` |
| `tests/lore/cases/lore-boundary-cyrillic-01.case.json` | CC0 1.0 | `c9710e5` | `833e432bad2b4647becd53db1b7b2c6bee6b3d10bfd80ffb6074d2a2db0bcefa` |
| `tests/lore/cases/lore-boundary-latin-01.case.json` | CC0 1.0 | `c9710e5` | `99d557181a3b751b8eacb12993cbf940c7622da57b65269d4861a046afb9bc7b` |
| `tests/lore/cases/lore-budget-book-01.case.json` | CC0 1.0 | `c9710e5` | `26d79d4d2b8bce3249ff4ff55f8af44c973f6fa24b2099449a288bb11fb7888f` |
| `tests/lore/cases/lore-budget-exempt-01.case.json` | CC0 1.0 | `c9710e5` | `14bf73ce7e15c82e80b985a8164f396c2b910c721af1063d9711c344d6676747` |
| `tests/lore/cases/lore-budget-exempt-02.case.json` | CC0 1.0 | `c9710e5` | `2d8ba2edfa9763e4520c7e10385cc4f609c524e6b79c55c17d780eec54a17fa6` |
| `tests/lore/cases/lore-budget-fraction-01.case.json` | CC0 1.0 | `c9710e5` | `5ea509477e4f8688c63a127dc86e6df2923ead15e8de11486fdf10c480cb866d` |
| `tests/lore/cases/lore-budget-fraction-02.case.json` | CC0 1.0 | `d46ba50` | `f960d3290db04481cc32665eba5e67ca60982216554d08eb3dff085745708b1f` |
| `tests/lore/cases/lore-budget-merged-01.case.json` | CC0 1.0 | `c9710e5` | `a9a6a175bfb218ada2cd55be2821266d8c9e534f23c9b7012dd79e2de2364b1a` |
| `tests/lore/cases/lore-candidates-01.case.json` | CC0 1.0 | `d46ba50` | `20c7bf61364d455faf35006ada5137b09ecf93c5a913eda6b990587218a44b22` |
| `tests/lore/cases/lore-empty-depth-01.case.json` | CC0 1.0 | `d46ba50` | `b5af431d6140d42f8be02fd85833d1b28ef8c9bf094cd06de0151d52976bea45` |
| `tests/lore/cases/lore-filter-order-01.case.json` | CC0 1.0 | `d46ba50` | `f4a667fe1d2b677d8df0c61c4d43ffa70c706cb14a403f696b8db6a38cd50871` |
| `tests/lore/cases/lore-greetings-01.case.json` | CC0 1.0 | `d46ba50` | `682ac555d86a6da9f1ce6d03e2831e9c54665416ba3e7688a92e5d75a664d0c8` |
| `tests/lore/cases/lore-group-multi-01.case.json` | CC0 1.0 | `d46ba50` | `2b97def5258e2c229a7391c49b710de4aa89fa5e767dd749e85e3869816bed49` |
| `tests/lore/cases/lore-group-order-01.case.json` | CC0 1.0 | `d46ba50` | `f3873f631b5617e49721dd99c00090efdc6f0a353664a6b828a7a2d8f13ccda9` |
| `tests/lore/cases/lore-group-score-01.case.json` | CC0 1.0 | `d46ba50` | `9524e37b972fabcd25ad3a1c99c6cb01738f8b6bd1899bdffc88efa00cbda6c7` |
| `tests/lore/cases/lore-group-select-01.case.json` | CC0 1.0 | `d46ba50` | `cf61bb5c9a15596f3b075feb5458a735b26dcf5973a7d9e44629f27068c4639b` |
| `tests/lore/cases/lore-group-select-02.case.json` | CC0 1.0 | `d46ba50` | `fcf4673c27cc1bc26fbf1c323455f456a2a3aedd1769ca2b7e51e3724873a887` |
| `tests/lore/cases/lore-group-weight-01.case.json` | CC0 1.0 | `d46ba50` | `9693d1f73b9df84e8223c2dc5d62ab162df4ee3e5b1db5039f257c44d0fc7075` |
| `tests/lore/cases/lore-names-01.case.json` | CC0 1.0 | `c9710e5` | `4e1c99edcaa43469a3a90927ccedf971e3fcf8a1d91a3223865c3e90f0a33059` |
| `tests/lore/cases/lore-namespace-01.case.json` | CC0 1.0 | `d46ba50` | `d499b198b679238a24f9faa88a0eb300986b9eda670d48c8fc88ef9c7db9beb5` |
| `tests/lore/cases/lore-outlet-01.case.json` | CC0 1.0 | `d46ba50` | `ceff489c2dd8818186ac8dc7881883d98d2d4917f7efcbaf649a22e458093600` |
| `tests/lore/cases/lore-outlet-02.case.json` | CC0 1.0 | `c027827` | `3ca6df56894978dfeba64007c4d922e1f185779c631449b98a01e0330e0a9d23` |
| `tests/lore/cases/lore-prefix-01.case.json` | CC0 1.0 | `c9710e5` | `29f996edd4768df04fe44b165b55a291fb076640db510fbf2328b28cfc29740b` |
| `tests/lore/cases/lore-probability-01.case.json` | CC0 1.0 | `d46ba50` | `21131207ec87c6900c50cd2f03929e03602c31aae427faa007aeda3f72525f40` |
| `tests/lore/cases/lore-recursion-0-01.case.json` | CC0 1.0 | `c9710e5` | `d23c6e1d086d9415645fab862efec7b34378987f2ccc7246a6845d10e6e652f9` |
| `tests/lore/cases/lore-recursion-0-tags-01.case.json` | CC0 1.0 | `c9710e5` | `048cba9efc74c4a5bc6d604c0e722a1e118d35f7129da147e6a3819c1f537027` |
| `tests/lore/cases/lore-recursion-2-01.case.json` | CC0 1.0 | `c9710e5` | `c4845479ac7021f6749d0c88133f7eb895011fbbd56f6c72f8c546c1c2bd54a2` |
| `tests/lore/cases/lore-recursion-exclude-01.case.json` | CC0 1.0 | `d46ba50` | `6cb2118bc616aa9b778218bf18cef0ed482d38365d8b9bb0a39ac59f2c5390c1` |
| `tests/lore/cases/lore-recursion-exclude-02.case.json` | CC0 1.0 | `d46ba50` | `e01a32a145867a5fdfa8bcb0b3863f1740dd58358720cd2f87d3b6ce770cfb55` |
| `tests/lore/cases/lore-recursion-unlimited-01.case.json` | CC0 1.0 | `d46ba50` | `4e7b0cf3f3261a2996b34016193bae4d14fd223b13e515465d8689fbab04f24b` |
| `tests/lore/cases/lore-regex-count-01.case.json` | CC0 1.0 | `c9710e5` | `63955e7cf8f8217629b4c64215ba4bc55033cf575c5499cda58d00841c66bff6` |
| `tests/lore/cases/lore-retrieval-01.case.json` | CC0 1.0 | `d46ba50` | `0a3d42da0586482f27badfb75bd741780f34da779f32716293dc930f291dd53a` |
| `tests/lore/cases/lore-scan-01.case.json` | CC0 1.0 | `c9710e5` | `8f1f4be530264d5398449ce30c758203dbf4c5c2c6a7b499a2a428c4722d1686` |
| `tests/lore/cases/lore-scan-depth-01.case.json` | CC0 1.0 | `c9710e5` | `1fd515e027945b081c4e7b650e8d3d7d6a3693da0ec1d10d0226cb08d8b8e406` |
| `tests/lore/cases/lore-secondary-01.case.json` | CC0 1.0 | `c9710e5` | `c395acb022bd6ceccaa425533266cdf1e94b8614d81a42dc70f2cb6234ad2576` |
| `tests/lore/cases/lore-static-disabled-invalid-01.case.json` | CC0 1.0 | `d46ba50` | `a0e2d77c8e81602e37bdb2ec9cf4304f24b2d52799fd32f6a8878520a91e4fa9` |
| `tests/lore/cases/lore-static-duplicate-01.case.json` | CC0 1.0 | `c9710e5` | `e851355f430f2d1b6632ab994de6e11872156359dbc6054d12b24bec95ecfb21` |
| `tests/lore/cases/lore-static-empty-match-01.case.json` | CC0 1.0 | `d46ba50` | `22deee3c643766eb3ff8e2f69575cf6781a2d03d79fddbdc900c96eadb4d340d` |
| `tests/lore/cases/lore-static-lint-invalid-01.case.json` | CC0 1.0 | `d46ba50` | `0cdebccc1d2a7a6bd31187b5f438d0ba4f295dcc2484d7659a780cd25254278f` |
| `tests/lore/cases/lore-static-no-id-01.case.json` | CC0 1.0 | `d46ba50` | `c8028fca5c03094deb723284e93b2a2d0ffeaadbc7ae82d568d4461d11947cea` |
| `tests/lore/cases/lore-static-parent-cycle-01.case.json` | CC0 1.0 | `c9710e5` | `362cafab665ddb413e9dd085d6425bd59532020ea791ced990c91091f5c542a4` |
| `tests/lore/cases/lore-static-regex-01.case.json` | CC0 1.0 | `d46ba50` | `aa04aa2e7ab118588fa54d432746d59f7062aee30dafddb6615807d4881e63a6` |
| `tests/lore/cases/lore-static-regex-02.case.json` | CC0 1.0 | `d46ba50` | `94ca26302a6cd8fc867204472cddb6dae38282a2e8b41120db978b763573ef25` |
| `tests/lore/cases/lore-static-unknown-parent-01.case.json` | CC0 1.0 | `c9710e5` | `0f10ae2750d2718f657db7d7c95cff2513eed6deb27e76aed29f4ff344a9b905` |
| `tests/lore/cases/lore-static-window-01.case.json` | CC0 1.0 | `c9710e5` | `c988ab9286ee93cd4188d1e1be024a529e7f83f68392704fce11fc6d9e977f3a` |
| `tests/lore/cases/lore-static-zero-weights-01.case.json` | CC0 1.0 | `d46ba50` | `3b5a0cfa9232f5bc1f869cad77e9106692a0174344cf9693a6516fccc5e7a061` |
| `tests/lore/cases/lore-tags-01.case.json` | CC0 1.0 | `c9710e5` | `a08bad1f521a2b0f2fd26e8ea046499f8f41a700a607064fbf54977904ea700e` |
| `tests/lore/cases/lore-timers-swipe-01.case.json` | CC0 1.0 | `d46ba50` | `045a45227d9289265f6567df2568dc466a2eaf23cfd245faa077a33b441e6a73` |
| `tests/lore/cases/lore-timers-swipe-02.case.json` | CC0 1.0 | `d46ba50` | `494c7bb072aed109cc701ed6c7cc5137b76dd2c74fe03ec7859b5bef8b3309f6` |
| `tests/lore/cases/lore-unsupported-01.case.json` | CC0 1.0 | `c9710e5` | `0ad35e66006943c82756f1ca11e2995e717f4a24abe932834a94d99bbdc0d0b5` |
| `tests/lore/cases/lore-unsupported-02.case.json` | CC0 1.0 | `d46ba50` | `a621ef2f6858b30b4fb5fb8c89c76f0d14ef70127e707771b23e749f265a75f0` |
| `tests/lore/cases/lore-window-01.case.json` | CC0 1.0 | `d46ba50` | `db79887ca98fd67d6dada55bff88d6ff694f5601acb6510403c5753619e42d96` |
| `tests/lore/native/sillybunny/README.md` | CC0 1.0 | `c9710e5` | `91de7e9429a3041b848415c59bf3baccdefce39796fe1764c4299682736cba54` |
| `tests/lore/native/sillybunny/books/depth-sources.json` | CC0 1.0 | `c9710e5` | `2012a1824927510a1addd5cca90785434c640034aeda0a9b39be284459710eb4` |
| `tests/lore/native/sillybunny/books/wi-budget.json` | CC0 1.0 | `c9710e5` | `0177e0ee1f39d908aebefb3a4936c50e6081cfd6a49131e319b7217c69540e4b` |
| `tests/lore/native/sillybunny/books/wi-keys.json` | CC0 1.0 | `c9710e5` | `f16ab9e16d81c5888c8dce623a51fbfd34e7f0d025a8613defe259647e420b10` |
| `tests/lore/native/sillybunny/books/wi-positions.json` | CC0 1.0 | `c9710e5` | `f2a96bdf34a4201282a64245495580c191022d614ad065f625de557020b54866` |
| `tests/lore/native/sillybunny/books/wi-recursion.json` | CC0 1.0 | `c9710e5` | `e812347bae40044d3a0f6fc976a1cad578f10868768b68f17e417c6d39675105` |
| `tests/lore/native/sillybunny/cases/depth-sources.case.json` | CC0 1.0 | `c9710e5` | `41643abcc22441c2bd025b11c75b30ebab927b7ccfbb32b52fa2a1154bf79405` |
| `tests/lore/native/sillybunny/cases/wi-budget.case.json` | CC0 1.0 | `c9710e5` | `4db897587fab4fde8fb7bb3ca6866f06d946160ccc030c8a12785740c869f6fa` |
| `tests/lore/native/sillybunny/cases/wi-keys.case.json` | CC0 1.0 | `c9710e5` | `39d4cd11fb0a197647e8252ebec9905b2d0aa942796878a938925769ec212dfa` |
| `tests/lore/native/sillybunny/cases/wi-positions.case.json` | CC0 1.0 | `c9710e5` | `461920018b6ad0cb3420430c4be1f7d433d33c8a00fd5109607c2db62133d67c` |
| `tests/lore/native/sillybunny/cases/wi-recursion.case.json` | CC0 1.0 | `c9710e5` | `f7986748f08756b9f73fc77b600c964a152f7e8c2fcbfd072a74ab56bf5a8866` |
| `tests/lore/roll-vectors.json` | CC0 1.0 | `c9710e5` | `810e7bf2a0feee798a77be59ac26621245d430f57e7f94e5dbd9d80c2250eda2` |
| `tests/preset/cases/beacon-bool-01.case.json` | CC0 1.0 | `c9710e5` | `93e6b5c7c10e9d9020671724390820e8c63b36f5165dcc0778defc646d3f9c51` |
| `tests/preset/cases/beacon-bool-fail-01.case.json` | CC0 1.0 | `c9710e5` | `b3a6ebc47ead7786941971b306e5b4894e66da053c135f5128dd7741f4c3d3e4` |
| `tests/preset/cases/beacon-bool-fail-02.case.json` | CC0 1.0 | `c9710e5` | `e7661379a153ca5804e408953ba12e96d8effcdf2104220331327b69c5eec2c2` |
| `tests/preset/cases/berth-depth-01.case.json` | CC0 1.0 | `c9710e5` | `38f87fa1081c39a3551429e801e07bce4174f495b87a73e8eecdc740d1860574` |
| `tests/preset/cases/brine-dropped-01.case.json` | CC0 1.0 | `004a020` | `85f91ef176ced4ef798a872464fc8f01118b06441d0e0454d4a303a87b0f7723` |
| `tests/preset/cases/buoy-portable-01.case.json` | CC0 1.0 | `c9710e5` | `f3459e13db0f9c700828a62a6e4ec04d05b42870daa3a610858ad3c2dd0edf5b` |
| `tests/preset/cases/buoy-portable-02.case.json` | CC0 1.0 | `c9710e5` | `9f0a25f8e3f008f5fa63c64ba35883a520b92e94c18c27166e2c9f456c0270f3` |
| `tests/preset/cases/buoy-requires-01.case.json` | CC0 1.0 | `c9710e5` | `aaeee56aa137982558fc8aaf80732078eca49e6ac14ca7bdec11d6db45d5e7c3` |
| `tests/preset/cases/buoy-requires-02.case.json` | CC0 1.0 | `c9710e5` | `eab3dce0b65a9dd17f40fc36faf2b4cf459823aec550cb727b9eba4237eb2ef3` |
| `tests/preset/cases/buoy-tags-01.case.json` | CC0 1.0 | `c9710e5` | `dc83f2ee840800d83a3ec03fdca348981b90834aaf4be39a48e96f88c9940020` |
| `tests/preset/cases/buoy-tags-02.case.json` | CC0 1.0 | `c9710e5` | `c958cdece15034513cbf57aeb583ab7ace9e41adab83cac5c5fae1c89e84622e` |
| `tests/preset/cases/crane-override-01.case.json` | CC0 1.0 | `004a020` | `950df10482dc54bcfcae8fc487d964df39d0b5f0dd1c62b9088b53a9acfeb95d` |
| `tests/preset/cases/ferry-options-02.case.json` | CC0 1.0 | `c9710e5` | `0d381a90550d9b99420e43f2ff67eb63d77b82a7ba6adf76ef2a04beed87b605` |
| `tests/preset/cases/ferry-options.case.json` | CC0 1.0 | `c9710e5` | `2e51bed0c2dff9011b75c6209e8e8d67a2215a3831d484b8bb2b27f5f29c319d` |
| `tests/preset/cases/gate-invalid-01.case.json` | CC0 1.0 | `c9710e5` | `8a49ce6169d1bd6f66d5e443ba06e85f553e12d622493074e1c4ad3419a2544b` |
| `tests/preset/cases/gate-invalid-02.case.json` | CC0 1.0 | `c9710e5` | `6a52e2ff82d37c5b9b4eee67bd41f5b89eb42fa2fca3a573f371e2500f86a2b7` |
| `tests/preset/cases/gate-invalid-03.case.json` | CC0 1.0 | `c9710e5` | `c3c668d1eaaa972574044d7caac038b8712c67ecef838b68f2b333f13cb8090b` |
| `tests/preset/cases/gate-reserved-exempt-01.case.json` | CC0 1.0 | `c9710e5` | `3847a1f17390a01f868908a4a9b1b791faee024d07b14d595f2a8955ae09f969` |
| `tests/preset/cases/gate-schema-01.case.json` | CC0 1.0 | `c9710e5` | `3b5739f7e57597a3ddf41eb6afe035626f2b336e0ca832623b4cfe0ffa87f0a4` |
| `tests/preset/cases/gate-schema-02.case.json` | CC0 1.0 | `c9710e5` | `b50e274b546174d83bf6134c4a0297260c85da56b74ef3d3916a1bd7e8f8ad55` |
| `tests/preset/cases/gate-schema-03.case.json` | CC0 1.0 | `c9710e5` | `cbd90aec6f4f79d7337a9678eae7aa4fe460827820258bf9427f76852dd3c458` |
| `tests/preset/cases/gate-schema-04.case.json` | CC0 1.0 | `c9710e5` | `65c9823c55c78f2e9e8df214fafff5389676d784d034da3e839a97f50b8d5aac` |
| `tests/preset/cases/gate-schema-05.case.json` | CC0 1.0 | `c9710e5` | `00450f9650d982405a573ff3933013085a424d57e4d6bcfea033f3584d28ec82` |
| `tests/preset/cases/gate-schema-06.case.json` | CC0 1.0 | `c9710e5` | `93fcc4aad651109b9ba3d87e47193759090034bed47a68c2458dbb3a6e489380` |
| `tests/preset/cases/jetty-anchor-01.case.json` | CC0 1.0 | `004a020` | `d04902c3752ec090da4a4b730f1efce915c197cada83e27ec6a624d170af2b14` |
| `tests/preset/cases/jetty-anchor-02.case.json` | CC0 1.0 | `004a020` | `fd7fa471556f75ae43e85e68430148a89a3da83f2eae54eacaec0970d6199d94` |
| `tests/preset/cases/kettle-null-ops.case.json` | CC0 1.0 | `c9710e5` | `eb93ee84e21512e57009c86d2a2421ce3a9634f06e5213980bd42a56f6f00099` |
| `tests/preset/cases/lantern.case.json` | CC0 1.0 | `c9710e5` | `69e74a43c155005e9650cd069e8ca9892e698a9dfcf68e62b0401b61828bb551` |
| `tests/preset/cases/ledger-continue-manual-01.case.json` | CC0 1.0 | `004a020` | `0847c8fb110db420c15b2e892edaeda09beb7435e220ea91dc296caae2dff5d0` |
| `tests/preset/cases/ledger-continue-manual-02.case.json` | CC0 1.0 | `004a020` | `fa4f19d1b15c469557e1321957607ff83c9130cb0c44e3909641ee9303f54cf0` |
| `tests/preset/cases/ledger-continue-manual-03.case.json` | CC0 1.0 | `004a020` | `51c6eeda2e464a097348341017613133383719f05ab7d2ce418951e70052e8ac` |
| `tests/preset/cases/ledger-continue-manual-04.case.json` | CC0 1.0 | `004a020` | `7fe2ab23438383ccdeeae5328341c0bf95de51ba7a2007878dcee3e00e834366` |
| `tests/preset/cases/ledger-continue-manual-05.case.json` | CC0 1.0 | `004a020` | `d4a268a0cbcb07d1bbd62c227ef9e6485fffaa63f9da0900eb4ff89bd1be9231` |
| `tests/preset/cases/ledger-continue.case.json` | CC0 1.0 | `004a020` | `62dfb57578d06d5aac95556745f20be96821178919ba3abf7eb7a47c091917e3` |
| `tests/preset/cases/ledger-resume.case.json` | CC0 1.0 | `c9710e5` | `f7306f54d14c27ebbeefd3c41f17c580490a0ec84905e586c4001b01d34d1a22` |
| `tests/preset/cases/ledger-state.case.json` | CC0 1.0 | `c9710e5` | `3cc9cd1bfb25db3fc82e1efbe392add156852edc8a3885695113acdb516bb54b` |
| `tests/preset/cases/lighthouse-layout.case.json` | CC0 1.0 | `004a020` | `e5c3455cca275201044d93e196b95b958062dcd428c0964b79ba1960833b3889` |
| `tests/preset/cases/lock-capture-fail.case.json` | CC0 1.0 | `c9710e5` | `290495d57774d358093ddb38890601bf6a56edd44fe8be730e3c5666001a388b` |
| `tests/preset/cases/lock-stopped.case.json` | CC0 1.0 | `004a020` | `a832b6226985e2212312f7d6de3a93980f3c069146c637956f6d3ee5d04eefa0` |
| `tests/preset/cases/pennant-hints-01.case.json` | CC0 1.0 | `c9710e5` | `0802bb38e6a4b5f8dd9996d8b03b959d6e973af0aadbed9f1790d660b8b25613` |
| `tests/preset/cases/pier-capture-reasons-01.case.json` | CC0 1.0 | `c9710e5` | `ace8e476c7f41782bbd0f29dcf5e9c76a72e462fcadac3e56214f9ac041c5073` |
| `tests/preset/cases/pier-capture-reasons-02.case.json` | CC0 1.0 | `c9710e5` | `70efbc94563d8738dae2769610ff43b075a618caa28d0cf939c84e2278ce7fc1` |
| `tests/preset/cases/pier-capture-reasons-03.case.json` | CC0 1.0 | `c9710e5` | `76927498bc3026a42fc3e9641d8098b3c3d6f35f350d20f167ed121e7194ff0e` |
| `tests/preset/cases/pier-capture-reasons-04.case.json` | CC0 1.0 | `c9710e5` | `7236f9c35b0dc41d07769a5eccd52976e7f515791adb0461fa58cc194ce25147` |
| `tests/preset/cases/pilings-empty-depth-01.case.json` | CC0 1.0 | `004a020` | `f52c266e9650a603d1a1585f4a9aa45378c5ff15370a4651675a6577e702b0fb` |
| `tests/preset/cases/pilings-history-off-01.case.json` | CC0 1.0 | `004a020` | `63808372dbcef1eb0bff8ef4a7ab843259a509bd1f375698d878ffb1ac085a2a` |
| `tests/preset/cases/pilings-quiet-find-01.case.json` | CC0 1.0 | `004a020` | `0f372830186275bbdd78e9cb3893c7329e5439f8f05a22d145bdf61a20aaf787` |
| `tests/preset/cases/pilings-switch-default-01.case.json` | CC0 1.0 | `004a020` | `19d58647ce219b80d64541801071ed81bfa5a93a70507a483bd697fed9b2b848` |
| `tests/preset/cases/quay-capture-escapes-01.case.json` | CC0 1.0 | `c9710e5` | `239531ad7d0ae22940c326fe9fa71bb7ea5bfc26d2083a52881024965c18e5c4` |
| `tests/preset/cases/quay-empty-sources.case.json` | CC0 1.0 | `c9710e5` | `ac0237d96bed6a5f50d7bebd81ef832ddbadfe88e047559c627faf6f33aa07f6` |
| `tests/preset/cases/signpost-transforms.case.json` | CC0 1.0 | `c9710e5` | `5ba116effdb0f9455d4c933f5fe317b7157bb51677a9e85267b2810da802e1f9` |
| `tests/preset/cases/skiff-merge-null-01.case.json` | CC0 1.0 | `c9710e5` | `3a27704bfc0deaf6d96b02e30c2fec8fad2dc7b73701e12f2d58b8ff1b3dc5d7` |
| `tests/preset/cases/slipway-display-01.case.json` | CC0 1.0 | `c9710e5` | `f9638395ea1929fa348d87f2482a70e9625d1d10681cd83ddb4c573d6d93d6e6` |
| `tests/preset/cases/tally-multi-01.case.json` | CC0 1.0 | `004a020` | `5c6bc589d1a4e99254fc9b6b4a08fd45949df521bcc1588eec9288570c8a1447` |
| `tests/preset/cases/tide-profiles-01.case.json` | CC0 1.0 | `c9710e5` | `eecc346d0467aebdf8f89832cbe63fa9a4df44124e60b6d8002338a8abfc19b6` |
| `tests/preset/cases/tide-profiles-02.case.json` | CC0 1.0 | `c9710e5` | `33cd5959d946011cbd83fdab2cd743afd8102a4d681ff0dd4bac70b167169c9e` |
| `tests/preset/cases/tide-profiles-03.case.json` | CC0 1.0 | `c9710e5` | `d918608df23adb400742b64197197e5f13e850b747c2a486dc411f71541db958` |
| `tests/preset/cases/tide-profiles-04.case.json` | CC0 1.0 | `c027827` | `fe9c2b67f4925ed0c0bc15dde3829aa4971ff0861693969ead9ec58ac91a90f8` |
| `tests/preset/cases/tide-profiles-05.case.json` | CC0 1.0 | `c027827` | `b004308750ed2a52023364cf7fea7bf825b904bbdec1d853948fb03f3d6b89a7` |
| `tests/preset/cases/tide-profiles-06.case.json` | CC0 1.0 | `c9710e5` | `e01d81139281b44e79d1e81fd4bb462c65895830da0117594c04733fb0d9b8dc` |
| `tests/preset/cases/tide-profiles-07.case.json` | CC0 1.0 | `c9710e5` | `02236f33712bf4c7e3d678879e2418a7b8494297aebfdc9d86b4ebf123d3442d` |
| `tests/preset/cases/tide-profiles-08.case.json` | CC0 1.0 | `c027827` | `628f589f28f999a22ddb6d8be6cfb6c0437c9a88ef4b6cec26f7cb433dd11053` |
| `tests/preset/cases/tide-profiles-09.case.json` | CC0 1.0 | `004a020` | `9725acd30de2c3ab980ba1c0c2f24c865a01610acbc6ace94ea733a1e4d2423e` |
| `tests/preset/cases/tinker-logic.case.json` | CC0 1.0 | `c9710e5` | `7ad77e5472f0213ae639bb8c2982d40354d9dd22c11502f470b247e66d9cc9de` |
| `tests/preset/cases/toll-depth-blocks.case.json` | CC0 1.0 | `c9710e5` | `32230365416c52dead8490db4cf3d52f9c868a9d5ae556c200818c13cdacee13` |
| `tests/preset/cases/toll-no-history.case.json` | CC0 1.0 | `c9710e5` | `82a30ee4c012c4f15e5c7502aad6994797a61e47bf6a824daa3c1ee7d611d2b6` |
| `tests/preset/cases/wharf-lore-slots.case.json` | CC0 1.0 | `004a020` | `6826ceef1ec8c42e242114e5ceb1ab048981592d6608e83c45b0f972ecb3dd76` |
| `tests/preset/cases/wharf-note-off.case.json` | CC0 1.0 | `004a020` | `ba15342a69e6eff8e80930fc12cdf2ce2540284fc69a3d99320761f42a8f7662` |
| `tests/preset/logic-cases.json` | CC0 1.0 | `c027827` | `2cc717c5eddd3aca4c063de60937b5f125ea2cb6e0d136845e01d402306c48c0` |
| `tests/preset/presets/beacon.json` | CC0 1.0 | `c9710e5` | `dced4a0524f5ac524b406a0cdfab1a47e93ec34f3a9e8f379632cff8aa60db1f` |
| `tests/preset/presets/buoy.json` | CC0 1.0 | `c9710e5` | `df966201bab549e2557d3c401cdd32c36567eff780491a4f25b565345c04e606` |
| `tests/preset/presets/ferry-options.json` | CC0 1.0 | `c9710e5` | `0334fdd3fe6e203505a46303455b2bd45b11923164cf4ccaba1fd228bac94170` |
| `tests/preset/presets/kettle.json` | CC0 1.0 | `c9710e5` | `8bd0641d54f65c0dcca6a5693c1a0c129fbe55e5954ea465cf6d6d20603938df` |
| `tests/preset/presets/ledger.json` | CC0 1.0 | `c9710e5` | `ad1ed6aac2a9df2795478a8de7f22347b00efcb0b4ceef5ef7a13383dbe8ae28` |
| `tests/preset/presets/lighthouse-layout.json` | CC0 1.0 | `c9710e5` | `a01385cacd31a211c0e4ea529c045c174f5bc7dfc8e96f3955a2cb8a7c49cd7d` |
| `tests/preset/presets/lock.json` | CC0 1.0 | `c9710e5` | `220d3253b2d41cd765ebf19c29fb97531579c47cd4be03c274b00d77ff02d45c` |
| `tests/preset/presets/pennant.json` | CC0 1.0 | `c9710e5` | `75e256a7cc19bbccb5c1fbdf697a739b013636053cc3063164e00b2f6467ca02` |
| `tests/preset/presets/pier.json` | CC0 1.0 | `c9710e5` | `97d24f83e3801fc79f3d547a682e2fa96f5e8c2e7ae5d073ef0de2381ba30f02` |
| `tests/preset/presets/quay.json` | CC0 1.0 | `c9710e5` | `75a36a63e11781d8b6dd0f362659fe6e70a5940f74369ac7a34f823ce95e9314` |
| `tests/preset/presets/signpost.json` | CC0 1.0 | `c9710e5` | `b0757c84def0f240ff05212dc06d7090a960674639129c28e27d38638b4ff7c7` |
| `tests/preset/presets/tinker-logic.json` | CC0 1.0 | `c9710e5` | `157225d4282bebfb730e2d1c81d74bc0d97e8515f44fad4ecf316ce06a01453a` |
| `tests/preset/presets/toll-bridge.json` | CC0 1.0 | `c9710e5` | `ed4c770279bb6ac07183773e32c1e8fb13f5753dcf79846b9c329618a1cd9aab` |
| `tests/preset/presets/toll-gate.json` | CC0 1.0 | `c9710e5` | `01374c72f4bd0ae00eaa05891c922399ca82b106c537695c2d5a183d40222c74` |
| `tests/preset/presets/wharf.json` | CC0 1.0 | `c9710e5` | `7634d1c6580f84f64ea045407c4c8d056a9c571336de0ba3976c803088854734` |

## Local changes

None.

## Re-vendoring

From the rp-core root, with a MORS checkout that has the commits. This set was made with:

```sh
bun tools/vendor-mors.ts --mors <path to the MORS checkout> --commit c9710e535182d6c3c82a4b0a9c81ea4eb8b984f0 \
  --at tests/lore/README.md@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/budget-fraction-dark.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/empty-depth.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/group-select-invalid.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/outlet.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/recursion-exclude-keep.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/recursion-exclude-reef.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/recursion-exclude-wall.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/static-disabled-invalid.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/static-empty-match.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/static-lint-invalid.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/books/unsupported-note-slots.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-budget-fraction-02.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-candidates-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-empty-depth-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-filter-order-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-greetings-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-group-multi-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-group-order-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-group-score-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-group-select-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-group-select-02.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-group-weight-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-namespace-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-outlet-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-outlet-02.case.json@c0278271d94ca27f589bf00c6f6a117b9d4dca4c \
  --at tests/lore/cases/lore-probability-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-recursion-exclude-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-recursion-exclude-02.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-recursion-unlimited-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-retrieval-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-static-disabled-invalid-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-static-empty-match-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-static-lint-invalid-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-static-no-id-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-static-regex-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-static-regex-02.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-static-zero-weights-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-timers-swipe-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-timers-swipe-02.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-unsupported-02.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/lore/cases/lore-window-01.case.json@d46ba507d38d68af02feb6e87811023d2f839897 \
  --at tests/README.md@c0278271d94ca27f589bf00c6f6a117b9d4dca4c \
  --at tests/preset/cases/brine-dropped-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/crane-override-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/jetty-anchor-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/jetty-anchor-02.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/ledger-continue-manual-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/ledger-continue-manual-02.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/ledger-continue-manual-03.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/ledger-continue-manual-04.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/ledger-continue-manual-05.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/ledger-continue.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/lighthouse-layout.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/lock-stopped.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/pilings-empty-depth-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/pilings-history-off-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/pilings-quiet-find-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/pilings-switch-default-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/tally-multi-01.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/tide-profiles-04.case.json@c0278271d94ca27f589bf00c6f6a117b9d4dca4c \
  --at tests/preset/cases/tide-profiles-05.case.json@c0278271d94ca27f589bf00c6f6a117b9d4dca4c \
  --at tests/preset/cases/tide-profiles-08.case.json@c0278271d94ca27f589bf00c6f6a117b9d4dca4c \
  --at tests/preset/cases/tide-profiles-09.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/wharf-lore-slots.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/cases/wharf-note-off.case.json@004a020850714e98e9c3299f30133fe44f5fc134 \
  --at tests/preset/logic-cases.json@c0278271d94ca27f589bf00c6f6a117b9d4dca4c
cp test/fixtures/mors/schemas/preset/0.1/schema.json src/mors/preset/schema-0.1.json
cp test/fixtures/mors/schemas/lore/0.1/schema.json src/mors/lore/schema-0.1.json
```

The tool copies the listed paths with `git show <commit>:<path>` (never the checkout's working tree), removes
vendored files the commits no longer have, and rewrites this file, keeping the "Local changes" section. Then run
`TMPDIR=$HOME/.cache bun test test/mors-preset test/mors-lore` and update the known-stale lists in
test/mors-preset/conformance-cases.test.ts and test/mors-preset/logic.test.ts, and the KNOWN and UNSUPPORTED lists
in test/mors-lore/cases.test.ts.
