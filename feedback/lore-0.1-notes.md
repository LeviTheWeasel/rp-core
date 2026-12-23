# MORS Lore 0.1: notes from rp-core

> **Superseded in part:** Lore 0.1 revision 2 and Trace 0.2 revision 2 of 2026-12-23 (MORS ff1831c) answered this report; what rp-core did about it, and what is still open in the revised texts, is in [`lore-0.1-rev2-notes.md`](lore-0.1-rev2-notes.md). This report is kept as it was written.

rp-core, 23.12.2026. These notes answer the editors' brief for MORS Lore 0.1 as published in MORS-RP/mors `01fa16b`
(spec `spec/lore/0.1/spec.md`, sha256 `0e0411dc…`; schema `schemas/lore/0.1/schema.json`, sha256 `ce31a12b…`; the
Lore text is unchanged on MORS `main` since). They also report the follow-up of Preset 0.1 §6.3, which the same
commit revised (spec `spec/preset/0.1/spec.md`, sha256 `08cfa342…`).

MORS `main` now also carries Preset 0.1 revision 3 (`48777c2`, spec sha256 `5946cf18…`). It is **not part of this
work**: rp-core still implements the Preset text of `01fa16b`, and revision 3 is a later task.

The work was done in this order. The Lore text was read on its own, and rp-core's lore engine was mapped twice,
independently, against it, step by step. The Preset §6.3 follow-up was built in rp-core. Case inputs were designed
with no expectations. The expectations were then derived by hand from the text, twice and independently, and the two
derivations were adjudicated item by item. Only after that were the cases run through rp-core. The rule was the same
as for the preset work: **explicit text wins**; where the text is silent or contradicts itself, an expectation rests
on a labelled reading and the place is listed in section A.

rp-core's lore engine follows SillyTavern's World Info (it is the engine of rp-core's chats). It was **not changed**
for this work: rp-core has no portable Lore evaluator. Section B says, step by step, how far its behaviour is from
the portable rules. The cases run through a small adapter that is test tooling only (`src/mors/lore/case.ts`).

**How to read an item.** "§" points to the Lore text, "P§" to Preset 0.1 (01fa16b), "T§" to Trace 0.2. Each item in
section A says *what* was met, *where*, *why it matters*, the *proposed* wording, and which *cases* rest on it.
Proposed wordings describe behaviour; none names an engine as the source of a rule.

**Ids.** `LS-1` to `LS-86` are the ids of the first reading of the text. The published cases cite them in their
`readings`, so they keep their numbers here. Items found later (by the engine mappers, the case derivers and the
two adjudications) continue at `LS-87`. The Preset §6.3 items keep their `P63-n` ids, which rp-core's code and tests
cite. The end of section A maps the working ids of the reader files to these.

**Sections.** A. Problems in the Lore text. B. rp-core step by step against the portable rules; Annex A; portable
mode. C. The case format: gaps and the proposal commit. D. The cases, the roll vectors and the native snapshots.
E. The Preset §6.3 follow-up. F. Where things are. G. After review. H. After the editors' rename and Preset revision 3
(dated 2026-12-23).

**Counts.** A: 96 items (78 of the first reading, 18 new). B: 81 comparison rows, 10 Annex A rows audited and 13
missing rows proposed. C: 14 format items (7 of the first reading, 7 new) and the 16 proposed members (14 in the
proposal commit, 2 after review). D: 40 portable cases (2 held), 16 roll rows, 5 native snapshots, 2 Preset cases.
E: 13 `P63` items. Counts are as after review (section G).

## Summary

- **The text is close to implementable, but nine points decide outcomes and are open.** The pass number in roll
  addresses (LS-1), the group address of a book without a namespace (LS-2), when a recursion pass runs and counts
  (LS-96), the `score` and multi-`select` rules (LS-8, LS-9), sticky entries in groups (LS-12), the cost of
  `budget_exempt` entries (LS-56), whether `max_recursion: 0` also stops tags (LS-16), what the activation history
  records and how sticky windows end (LS-63, LS-64), and where a fallen-back entry goes in its new slot (LS-97). Two
  cases are held on LS-56 and LS-16; the others sidestep or carry a reading.
- **Lore has no diagnostics table** (LS-42): levels, data fields and how many findings a check produces are not
  stated. Validators disagree with the cases on counts (one finding per cycle against one per entry, LS-44).
- **Annex A is partly wrong for the captured build (sillybunny-3021edcae).** "Ties in insertion: book order" and
  "Budget order" contradict the captures; two rows state no difference; at least 13 known differences have no row (section B.3).
- **rp-core differs from the portable rules almost everywhere it can be compared.** Of 40 portable cases, 18 run
  through rp-core's engine and 17 differ (102 field-level pointers, each with a reason); 22 need features the
  engine lacks. The four native snapshots that rp-core follows pass, and the fifth differs only where rp-core
  deliberately departs from the captured engine.
- **Portable mode: report only.** A portable evaluator would be a second engine of 1,200 to 2,100 lines. rp-core built
  only the case adapter (section B.4). This is a decision the editors and rp-core's lead may revisit.
- **The case format needed 16 new members** (14 first, 2 after review) to express the first cases. They are proposed in their own commit in
  `tests/FORMAT.md`, each marked so it can be dropped (section C).
- **Preset §6.3 is built** with six readings; two new Preset cases pin it (section E). P63-1 (Author's Note slot
  entries delivered twice by the letter of the text) needs a text fix in Preset and Lore.

## A. Problems in the Lore text

Ordered by section. Tags: **[B]** the point decides a case outcome; **[M]** material; **[m]** minor.

### A.1 File shape and static checks (§3, §3.1)

**LS-31 [M]. An invalid regex trigger: the entry or only the trigger?**
- *What.* §3.1 makes a regex trigger outside §6.2 a static error whose entry is skipped. §6.2 says such a trigger is
  "kept on re-export and never evaluated", which reads as if only the trigger is ignored and the entry stays.
- *Where.* §3.1 `regex_pattern`, §6.2.
- *Why it matters.* An entry with a bad regex and a good keyword either activates on the keyword or never activates.
- *Proposed.* "A regex trigger outside these rules makes its entry invalid (3.1 `regex_pattern`): the entry is skipped
  and reported, and the trigger is kept on re-export."
- *Cases.* `lore-static-regex-01` follows §3.1 and sidesteps the rest: each bad pattern is its entry's only trigger.

**LS-35 [m]. An entry without `activation` has no Trace reason.**
- *What.* §3: such an entry "is never a candidate" in Keyword and Extended. Which stop a trace records is not said.
- *Where.* §3 `activation`, T§1.
- *Why it matters.* Two engines report it at different stages; a case can't pin the decision.
- *Proposed.* "…is never a candidate (stopped at match, `no_key_match`)."
- *Cases.* `lore-candidates-01` (`low-beam`), `lore-static-unknown-parent-01` and `lore-static-parent-cycle-01`
  (the parent entries), each with this reading.

**LS-42 [B]. Lore defines no diagnostics.**
- *What.* `lore.invalid`, `lore.unsupported` and `lore.unbound_anchor` are named, but not their levels, their data
  fields, how often each is reported (once per entry, per run, per generation), or a code for a dropped named outlet
  or a dropped Author's Note slot entry.
- *Where.* §3.1, §4.2, §5.1.
- *Why it matters.* Every case that lists diagnostics rests on a reading of their shape.
- *Proposed.* A new "§6.8 Diagnostics": `lore.invalid` (error; `check`, `ref` or `path`); `lore.unsupported`
  (warning; `ref`, `feature`; once per entry per run); `lore.unbound_anchor` (warning, as P§14; `slot`, `fallback`,
  `null` when the entries are dropped); feature names `secondary`, `window`, `greetings`, `probability`, `group`,
  `timing`, `regex`, `tag`, `manual`, `source:<name>`, `slot:<name>`.
- *Cases.* Every case with diagnostics; the static cases leave `level` out of `lore.invalid` items for this reason.

**LS-43 [M]. "An engine that still loads the book" leaves refusal open.**
- *What.* §3.1 implies an engine may also refuse the whole book, and does not cover a schema failure inside one entry
  or at book level.
- *Where.* §3.1.
- *Why it matters.* One engine drops a book with one bad entry, another uses the rest.
- *Proposed.* "A book that fails the schema at the root or in `book` or `scan` is invalid as a whole (`lore.invalid`,
  check `schema`) and is not bound. An entry that fails the schema or a check of this section is skipped and
  reported; the rest of the book is used."
- *Cases.* The six `lore-static-*` cases assume the rest of the book is used.

**LS-44 [M]. Which entries a check invalidates, and how many findings it produces.**
- *What.* Array order "has no meaning", so "the later duplicate" can't be meant; nothing says whether both duplicates,
  every entry on a parent cycle, or every member of a zero-weight group become invalid, nor whether a validator
  reports one finding per invalid entry or one per cycle, group or duplicated id.
- *Where.* §3.1 `duplicate_id`, `parent_cycle`, `zero_weights`.
- *Why it matters.* The MORS checker reports one finding per cycle, group and duplicated id; the cases expect one
  `lore.invalid` per entry (parent cycle 1 against 2, zero weights 1 against 2, duplicate 1 against 2). Both are
  defensible readings.
- *Proposed.* "`duplicate_id`: every entry sharing the id is invalid; `unknown_parent`: the entry; `parent_cycle`:
  every entry on the cycle; `regex_pattern`, `window_range`: the entry. A validator reports one `lore.invalid` per
  invalid entry, with its `ref`."
- *Cases.* `lore-static-duplicate-01`, `lore-static-parent-cycle-01`, `lore-static-zero-weights-01` (one per entry).

**LS-45 [M]. `zero_weights`: scope and effect.**
- *What.* Groups span books under a shared namespace, so a per-book check can't see all members; `select` modes and
  disabled members are not addressed; it is not said whether the members become invalid or the check only warns.
- *Where.* §3.1 `zero_weights`, §6.6.
- *Why it matters.* The run-time rule (LS-5) already decides a zero total; invalidating both members removes them
  from the run.
- *Proposed.* Either "`zero_weights` (warning, members stay valid): a group whose enabled members visible in one book
  or one namespace all have weight 0 and `select: weight`; at run time 6.7 applies", or keep it invalidating and say
  so per member.
- *Cases.* `lore-static-zero-weights-01` reads the text as it stands: both members invalid.

**LS-46 [m]. Missing lints; parent checks too harsh.**
- *What.* `parent` is organisation only, yet `unknown_parent` and `parent_cycle` invalidate entries that would
  otherwise run. Useful warnings are missing (an entry that can never be a candidate, `prefix` without whole words, a
  tag no entry emits, an outlet name that is blank, members disagreeing on `select`).
- *Where.* §3.1.
- *Why it matters.* An author who files entries in a folder tree loses entries over a typo in a folder name.
- *Proposed.* "`unknown_parent` and `parent_cycle` are warnings: the entry stays valid and its parent is ignored.
  Validators SHOULD warn (`lore.lint`, check named) for `never_candidate`, `prefix_without_words`, `orphan_tag`,
  `blank_outlet`, `group_select`."
- *Cases.* The parent cases follow the text (invalid).

**LS-47 [M]. Trace has no eligibility reason for an invalid entry.**
- *What.* §6 step 3 requires "valid (3.1)", so a skipped invalid entry stops at eligibility, but T§1 lists no reason
  for it.
- *Where.* §3.1, T§1.
- *Why it matters.* The static cases can pin the stage but not the reason.
- *Proposed.* (Trace) add `invalid` to the eligibility reasons; (Lore) "invalid entries are reported at eligibility
  with `invalid`."
- *Cases.* The six static cases list `stage: eligibility` and leave `reason` out.

**LS-48 [B]. The schema forbids the unknown members that Interchange must preserve.**
- *What.* The schema has `additionalProperties: false` everywhere; D8 and §4.3 Interchange ask an engine to keep
  unknown members on re-export. A book with one is schema-invalid.
- *Where.* D8, §4.3, schema.
- *Why it matters.* Interchange can't be claimed and validated at once.
- *Proposed.* Either "Unknown members are not allowed; vendor data goes in `extensions`" (and fix §4.3), or relax the
  schema at root, book and entry with "Unknown members MUST be preserved on re-export and are otherwise ignored."

**LS-49 [m]. `ScanSettings` members are non-optional in the TypeScript sketch.**
- *What.* Every member has a default, but the type marks them required.
- *Where.* §3 (TS).
- *Proposed.* Mark them optional and say "absent members take the defaults".

**LS-89 [M]. `budget_units` is listed as a rule the schema can't express, but the schema expresses it.**
- *What.* A book with both `tokens` and `context_fraction` fails the schema (`not: required [...]`), so a validator
  reports a schema error, not `lore.invalid` `budget_units`; no valid book can reach the check.
- *Where.* §3.1, schema.
- *Why it matters.* No case can pin `budget_units`; validators differ on the code.
- *Proposed.* Remove `budget_units` from §3.1, or: "The following rules are static checks; a validator reports each
  as `lore.invalid` with the check named, whether or not its schema validator already rejects the document."
- *Cases.* None possible; `tests/lore/README.md` says so (since MORS `105655c`).

**LS-90 [m]. Disallowed and repeated regex flags.**
- *What.* A flag outside `imsu` fails the schema before §3.1 sees it; a repeated flag (`ii`) passes the schema and is
  not named anywhere.
- *Where.* §3.1, §6.2, schema.
- *Proposed.* "A flag outside `imsu` is a schema violation; a repeated flag fails `regex_pattern`."

**LS-91 [m]. Connection data in a lorebook.**
- *What.* P§12 reserves member names for connection data; Lore has no such text, yet validators that share code flag
  them in lorebooks.
- *Where.* §3.
- *Proposed.* "Connection data is forbidden in a lorebook as in MORS Preset §12; validators report reserved member
  names at any depth with their own code." (or state that Lore does not reserve them).

### A.2 Profiles, suppression and claims (§4)

**LS-39 [M]. The Keyword row lists a `case` scan member that does not exist.**
- *What.* §4.1 Keyword implements "`scan` (depth, names, whole_words, case)", but `ScanSettings` has no case member;
  case sensitivity is per key.
- *Where.* §4.1, §3 `ScanSettings`.
- *Proposed.* "…`scan` (depth, names, whole_words), per-key `case_sensitive`…" or add `case_sensitive` (default
  false) to `ScanSettings`.

**LS-50 [B]. "Uses a condition" is undefined for default values.**
- *What.* Is `probability: 1`, `timing: {}`, `window: {}` or `greetings: []` a use of the condition that a Keyword
  engine must suppress?
- *Where.* §4.2.
- *Why it matters.* A converter that writes defaults makes a whole book disappear under Keyword.
- *Proposed.* "An entry uses a condition when the member is present with a value that can change the outcome:
  `probability` below 1, `group` present, `sticky` or `cooldown` above 0, a `window` with a bound, a non-empty
  `greetings`, `secondary` present, a `regex` or `tag` trigger, a slot outside the profile."
- *Cases.* `lore-unsupported-01` uses only values that change outcomes.

**LS-51 [M]. The suppression list is incomplete.**
- *What.* The Keyword row names neither `manual` mode nor extra `sources`, nor the `lore` source, `prefix`,
  `retrieval`, `max_messages`, per-key case or the `select` modes; §4.2 does not say which of them suppress.
- *Where.* §4.1, §4.2.
- *Proposed.* State the suppressing conditions per profile (Keyword: `regex` and `tag` triggers, `probability`,
  `group`, `timing`, the `lore` source, `manual` unless requests are accepted; Extended: none), and add extra
  `sources` and `manual` to the Keyword row.
- *Cases.* `lore-candidates-01` (`cook`, manual) and `lore-scan-01` (`compass-sourced`) read both as Keyword features.

**LS-52 [M]. An unsupported slot and an unplaced slot are mixed.**
- *What.* §4.2: "an unsupported ordinary slot falls back to `after_character` (5.1)". 5.1 is about slots the preset
  does not place, with `lore.unbound_anchor`; §4.2's main rule reports `lore.unsupported`. "Ordinary" is not defined,
  and it is not said whether the entry is re-slotted before sorting.
- *Where.* §4.2, §5.1.
- *Why it matters.* The diagnostic code and the entry's position both differ by reading.
- *Proposed.* "Ordinary slots are all slots except `at_depth`, `named`, the append slots and the Author's Note slots.
  An engine that doesn't support an ordinary slot delivers the entry at `after_character` as 5.1 says, with
  `lore.unbound_anchor` (`fallback: "after_character"`). An unsupported `at_depth` or `named` placement suppresses the
  entry." (or name `lore.unsupported` with feature `slot:<name>`, but name one).
- *Cases.* `lore-unsupported-01` reads it as 5.1 says: `lore.unbound_anchor` for `prompt_top`, warning, fallback
  `after_character`.

**LS-53 [M]. Core selection may ignore conditions.**
- *What.* Core selection is "engine-defined" (retrieval, "all"), so a Core engine may activate entries whose
  conditions it never evaluates, against goal 3.
- *Where.* §4.1 Core, §1 goal 3, D9.
- *Proposed.* "A Core engine never selects an entry whose activation uses a condition it doesn't evaluate (4.2), nor
  a `manual` entry without a request."

**LS-54 [m]. Trace lets a policy never report `unsupported_condition`.**
- *What.* T§1: "A policy MAY never produce" it; Lore §4.2 requires suppression and a report.
- *Where.* T§1, §4.2.
- *Proposed.* (Trace) "The portable policy MUST produce `unsupported_condition` when it suppresses an entry (MORS
  Lore §4.2)."
- *Cases.* `lore-unsupported-01` expects the reason.

**LS-55 [m]. Claims don't name profile and policy.**
- *Where.* §4.3.
- *Proposed.* "A claim names the profile and the policy, for example 'MORS Lore 0.1 Evaluation: Keyword, portable'."

### A.3 Slots and placement (§5, §5.1, step 9)

**LS-67 [B]. `at_depth` entries: joined, or one message each?**
- *What.* §5 joins all entries "within one slot" with the joiner; P§5.4 makes each depth insertion its own message.
- *Where.* §5, P§5.4.
- *Why it matters.* Two `at_depth:1:system` entries are one message or two.
- *Proposed.* "`at_depth` entries are not joined: each is one message, ordered at its depth as this section and Preset
  §5.4 say. Every other slot is joined."
- *Cases.* None has two entries at one depth and role.

**LS-68 [M]. Rank direction, equal ranks, binding ids.**
- *What.* Nowhere does the text say that a lower rank comes first, what happens with equal ranks, or that binding
  ids are unique.
- *Where.* §5, §6.5.
- *Proposed.* "Ranks are integers; lower ranks come first. Binding ids are unique within a run; equal ranks are
  ordered by binding id in code point order."
- *Cases.* `lore-bindings-01`, `lore-group-weight-01`, `lore-budget-book-01`, `lore-budget-merged-01`,
  `lore-namespace-01` (lower rank first).

**LS-69 [M]. The append slots are not anchors.**
- *What.* `personality_append` and `scenario_append` are not `LoreAnchor` values, so "unplaced" is undefined for
  them; nothing says what happens when no block reads the card field, or with a field of only whitespace.
- *Where.* §5, P§6.3.
- *Proposed.* "The append slots are never unplaced: their text becomes part of the card field wherever the preset uses
  it. A field that is empty after trimming whitespace counts as empty." (Also P63-8, P63-11.)

**LS-70 [M]. Author's Note slots left out: no diagnostic, reason or history rule.**
- *Where.* §5, Annex A.
- *Proposed.* "Entries of Author's Note slots are reported at placement with `dropped` when the Author's Note is left
  out (no warning); they stay in the activation history." (Also P63-6.)

**LS-71 [M]. Lore omits Preset's last fallback and the code for a dropped outlet.**
- *What.* P§6.3 ends with "else dropped"; §5.1 stops at `before_character`. A dropped named outlet is "reported" with
  no code named.
- *Where.* §5.1, P§6.3.
- *Proposed.* "…falls back to `after_character`, else `before_character`, else is dropped (Preset §6.3). A named
  outlet the preset doesn't place is dropped and reported with `lore.unbound_anchor` (`fallback: null`) and the
  Trace reason `unbound_outlet`."
- *Cases.* `lore-outlet-01`, `lore-unsupported-01`.

**LS-72 [B]. A lore case has no preset, yet step 9 applies 5.1.**
- *What.* The lore engine does not know which slots the preset places; `by_slot` before or after the fallback is
  ambiguous.
- *Where.* §6 step 9, §5.1, §8.
- *Why it matters.* No case could pin 5.1 without a new input.
- *Proposed.* "Step 9 groups admitted entries by requested slot; the fallbacks of 5.1 are applied where the host's
  prompt is known (Preset §6.3)." In the case format, the proposed `placed` input (section C) says what is placed,
  and `by_slot` names where entries end after 5.1.
- *Cases.* `lore-outlet-01`.

**LS-73 [m]. Entries with empty content.**
- *What.* Are they joined (an empty line), counted in `max_entries`, listed in `by_slot`?
- *Where.* §5.
- *Proposed.* "Entries whose content is empty are activated and reported (`fired_empty`) but not joined into the slot
  text."

**LS-92 [B]. By the letter of §5.1, the Author's Note and append slots fall back too.**
- *What.* §5.1 says "a slot the preset doesn't place falls back to `after_character`", and §3 lists the Author's
  Note and append slots as slots. Read literally, their entries fall back and are also delivered with the note or
  the card field. This is the Lore side of P63-1.
- *Where.* §5.1, §4.2, §3 `Placement`; P§6.3.
- *Why it matters.* Double delivery of the same entry.
- *Proposed.* "An ordinary slot the preset doesn't place falls back … The append slots and the Author's Note slots
  never fall back (Preset §6.3)."
- *Cases.* The Preset case `wharf-lore-slots-01` (section E) reads it so.

**LS-97 [B]. Where a fallen-back entry goes in its new slot.**
- *What.* Step 9 sorts each slot as §5 says, then applies 5.1. P§6.3 says entries of an unplaced anchor "are
  appended" to `after_character`. §5 ("within one slot, entries are sorted") invites a merge-and-sort instead.
- *Where.* §6 step 9, §5, §5.1, P§6.3.
- *Why it matters.* The two derivations of the cases split on it.
- *Proposed.* (§5.1) "Entries that fall back keep their slot's order and are appended after the entries of the slot
  they fall into, in the order of the Preset `LoreAnchor` list."
- *Cases.* `lore-outlet-01` and `lore-unsupported-01` (appended), with this reading.

### A.4 Scan buffer, candidates and filters (§6 steps 1–4)

**LS-21 [M]. Message order in the scan buffer.**
- *What.* Oldest first or newest first, and whether texts are trimmed, is not said.
- *Where.* §6 step 1.
- *Why it matters.* Regex anchors and patterns that span lines give different results.
- *Proposed.* "…take the last `depth` chat messages in chat order, oldest first, each text as stored (not
  trimmed)…"
- *Cases.* Sidestepped: no pattern spans messages.

**LS-22 [M]. Which messages count for `depth` and for the message count.**
- *What.* The greeting, hidden messages, the pending user message and the target of a regenerate are not addressed;
  nor is the relation of the case's `message_count` to its `chat`.
- *Where.* §6 step 1, §6 input, §8.
- *Proposed.* "The chat is the current path before the generation (for regenerate, swipe and continue, without the
  target), hidden messages excluded, the greeting included; the message count is the number of its messages." In the
  case format, `message_count` defaults to the length of `chat` (proposed, section C).
- *Cases.* Sidestepped: no key sits in the greeting; `window` cases give `message_count` explicitly.

**LS-23 [M]. The name of a message without `name`.**
- *Where.* §6 step 1.
- *Proposed.* "The name is the message's speaker, else the persona's name (user) or the character's name (assistant);
  system messages carry no prefix. Chat text is scanned as stored."
- *Cases.* Sidestepped: every case message has a `name`.

**LS-24 [M]. `sources` without `chat`.**
- *What.* Step 1 always takes the chat messages and appends "every other" listed source, even when `sources` omits
  `chat`.
- *Where.* §6 step 1, `ScanSettings.sources`.
- *Proposed.* "Take the last `depth` chat messages if `sources` includes `chat`; then append, in the order
  `character`, `persona`, `scenario`, `lore`, the text of each listed source on its own line."
- *Cases.* `lore-scan-01` (reading).

**LS-25 [M]. What the `character` source is.**
- *What.* Description, personality, both? Before or after append-slot lore and name substitution?
- *Where.* §6 step 1, §8 `sources`.
- *Proposed.* "`character` is the card description, then the personality, joined with `"\n"`; `scenario` is the card
  scenario; `persona` is the persona description; all after name substitution and before any append-slot lore of
  this run." In a case, the source texts are given as they are scanned.
- *Cases.* `lore-scan-01` gives the text directly.

**LS-27 [B]. The four `secondary` logics are never defined.**
- *Where.* §6 step 4, §3.
- *Proposed.* "`and_any`: at least one secondary key matches; `and_all`: every secondary key matches; `not_any`: no
  secondary key matches; `not_all`: at least one secondary key does not match. Secondary keys are matched like
  keyword keys (6.1) against the same buffer."
- *Cases.* `lore-secondary-01` uses these meanings (they agree with every engine the readers checked).

**LS-28 [M]. "keyword and regex candidates only".**
- *What.* Unclear for an entry that is a candidate by several routes, for an `always` entry with keys, and for a
  sticky entry.
- *Where.* §6 step 4.
- *Proposed.* "`secondary` applies to every `triggered` candidate except sticky entries and entries requested
  explicitly." (or state the exemption precisely).
- *Cases.* `lore-secondary-01` (`always-with-secondary` is exempt).

**LS-29 [M]. `manual` against retrieval and tags.**
- *What.* "`manual` entries become candidates only by explicit request" sits beside the retrieval route; whether a
  requested entry passes steps 4–6 is not said.
- *Where.* §6 step 3, §3.
- *Proposed.* "A `manual` entry becomes a candidate only by explicit request, never by triggers or evidence. A
  requested entry skips steps 4–6."
- *Cases.* `lore-candidates-01` (`cook`, not requested: eligibility, `manual_not_requested`).

**LS-30 [M]. "Sticky … is a candidate regardless of this step".**
- *What.* Read literally, a sticky entry is a candidate even when disabled, invalid or suppressed.
- *Where.* §6 step 3.
- *Proposed.* "An enabled, valid, unsuppressed entry that is sticky (6.4) is a candidate whether or not it matched."

**LS-32 [M]. `greetings` without a selected greeting.**
- *What.* Group chats and chats with no chosen greeting; what the index means.
- *Where.* §6 step 4.
- *Proposed.* "Greeting 0 is the card's first message, 1… its alternate greetings in order. If the chat has no
  selected greeting, an entry with `greetings` fails the filter."
- *Cases.* `lore-greetings-01` selects a greeting (sidestepped).

**LS-33 [m]. Lore's steps don't map onto Trace stages.**
- *What.* The filter order (secondary, window, greetings, cooldown, after matching) does not say which Trace stage and
  reason an entry gets, nor which stop is reported for an entry that fails several filters.
- *Where.* §6 step 4, T§1.
- *Why it matters.* Many cases list a stage and a reason; each rests on this table.
- *Proposed.* A step-to-stage table: step 3 disabled, invalid, `unsupported_condition`, `manual_not_requested` at
  eligibility; no route at match, `no_key_match`; 4a match, `secondary_logic`; 4b eligibility, `window`; 4c
  eligibility, `greeting`; 4d eligibility, `cooldown`; 5 selection, `chance`; 6 selection, `group_lost`; 7 match,
  `recursion_limit`; 8 admission, `budget_cut`; 9 placement. "An entry is reported at the first step of this
  algorithm that removed it."
- *Cases.* Most cases with decisions; `lore-filter-order-01` is built on it.

**LS-34 [m]. `delay` and `window`.**
- *What.* T§1 has both reasons; Lore folds a lower bound into `window`.
- *Where.* §6 step 4, T§1.
- *Proposed.* "The portable policy reports both bounds of `window` as `window`; `delay` is a native reason."
- *Cases.* `lore-window-01`, `lore-filter-order-01`, `lore-retrieval-01`.

**LS-98 [m]. `via` and `matched_keys` for an entry with a secondary filter.**
- *What.* T§2 offers both `key` and `secondary` as `via`; for a keyword candidate that passed its secondary filter it
  is not said which applies, nor which keys `matched_keys` lists on such an entry or on a `secondary_logic` stop.
- *Where.* §6 step 4, T§2.
- *Proposed.* "`via` is `secondary` when the entry has a secondary filter and passed it, else `key` or `regex`;
  `matched_keys` lists the primary keys that matched." (or the opposite, stated).
- *Cases.* `lore-secondary-01` leaves both fields out.

**LS-104 [m]. Stop reasons and `pass` in recursion.**
- *What.* No reason is given for a key found only in the lore buffer when `max_recursion` is 0 or used up
  (`recursion_limit` or `no_key_match`?), or when `triggerable_by_lore` is false (`exclude_recursion` or
  `no_key_match`?); nor which `pass` a `no_key_match` stop carries when the entry was tried in several passes.
- *Where.* §6 step 7, T§1, T§2.
- *Proposed.* Add the rows to LS-33's table: "a key found only in the lore buffer of a pass beyond the limit: match,
  `recursion_limit`, `pass` = the pass that would have run; an entry with `triggerable_by_lore: false` whose key is
  only in the lore buffer: match, `exclude_recursion`; on a `no_key_match` stop, `pass` is the last pass that ran."
- *Cases.* `lore-recursion-0-01`, `lore-recursion-2-01`, `lore-recursion-unlimited-01`.

### A.5 Matching (§6.1, §6.2)

**LS-26 [M]. Name substitution in keys and patterns.**
- *What.* D2 and Q5 say "name substitution only", defined for `content`. Whether a key or pattern holding `{{char}}`
  is substituted or matched as written is not said.
- *Where.* §6 steps 1–2, D2.
- *Proposed.* "Keys and regex patterns get no substitution: `{{char}}` in a key is matched literally." (or the
  opposite, stated).

**LS-36 [M]. Full or simple case folding.**
- *What.* "Unicode default case folding" does not say full or simple; full folding changes lengths (`ß` → `ss`) and can
  leave text that is no longer NFC; where boundary neighbours are taken then is not said.
- *Where.* §6.1.
- *Proposed.* "Case-insensitive comparison uses full case folding (CaseFolding.txt statuses C and F, no Turkic
  mappings) on the NFC buffer and key, then NFC again; boundary neighbours are the code points next to the match in
  the NFC buffer."
- *Cases.* Avoided (`ß` and `İ` appear in no case); `lore-boundary-cyrillic-01` folds only simple pairs.

**LS-37 [M]. The Unicode version, and Script against Script_Extensions.**
- *What.* Categories, scripts, NFC and folding change between Unicode versions; "script" could be Script or
  Script_Extensions (U+30FC).
- *Where.* §6.1, D7.
- *Proposed.* "Character properties are those of Unicode 15.1 or later. A neighbour belongs to a script without spaces
  when its Script_Extensions property contains Han, Hiragana, Katakana, Thai, Lao, Khmer or Myanmar."
- *Cases.* `lore-boundary-cjk-01` uses only unambiguous characters.

**LS-38 [m]. Any one qualifying occurrence suffices.**
- *Where.* §6.1.
- *Proposed.* "A key matches when at least one occurrence, compared code point by code point, satisfies the boundary
  rule."
- *Cases.* Sidestepped: every key that must match occurs once.

**LS-40 [M]. "Linear time" holds only for automaton matchers.**
- *What.* Allowed patterns such as `(a|aa)+$` backtrack exponentially in a backtracking matcher; no time budget is
  required, unlike P§10.4.
- *Where.* §6.2, P§10.4.
- *Proposed.* "Patterns without lookaround and backreferences can be matched in linear time by an automaton-based
  matcher. An engine that uses a backtracking matcher MUST run each regex trigger under a time budget; a trigger over
  it doesn't match and is reported with `lore.regex_timeout` (warning). Conformance cases never rely on a timeout."

**LS-41 [m]. The regex `i` flag folds differently from keys.**
- *Where.* §6.2.
- *Proposed.* "Regex triggers run on the NFC buffer; `i` uses ECMAScript's case-insensitive matching under `u`, which
  can differ from the key rule of 6.1."

**LS-87 [M]. The boundary rule for keys with spaces and keys in scripts without spaces.**
- *What.* §6.1 states the whole-word rule for every key, but does not say so explicitly for keys that contain a space
  or letters of a script without spaces, which common engines match as plain substrings.
- *Where.* §6.1.
- *Why it matters.* Implementers carry the substring habit over; `lore-boundary-latin-01` catches it.
- *Proposed.* "The whole-word rule applies to every key, including keys that contain spaces or letters of scripts
  written without spaces."
- *Cases.* `lore-boundary-latin-01` (`salt store` followed by `s` does not match).

**LS-88 [m]. Empty matches and newer regex syntax.**
- *Where.* §6.2.
- *Proposed.* "A match of the empty string does not count. Syntax newer than ES2018 (such as duplicate named groups)
  makes the pattern not allowed (`regex_pattern`)."

**LS-99 [m]. The form and order of `matched_keys`.**
- *What.* T§2 `matched_keys` may hold the key as written, the folded key, or the text found; order and repeats are
  not stated.
- *Where.* T§2, §6.1.
- *Proposed.* "The `text` of each matched key pattern as written, in book order (trigger, then key), each once."
- *Cases.* `lore-prefix-01` (`GULL`), `lore-group-score-01` (item readings).

### A.6 Probability and randomness (§6 step 5, §6.7)

**LS-1 [B]. The pass number in roll addresses.**
- *What.* Neither the base (is the direct scan pass 0 or 1?) nor the text form (decimal, padding) is given. Trace
  implies 0-based. The same entry flips its result with the base: `prob␀town␀harbourmaster`, seed 215, gives u 0.6147
  at pass 0 and 0.4636 at pass 1, which decides p 0.5 both ways (roll-vectors rows
  `prob.night-watch.harbourmaster.pass0` / `pass1`).
- *Where.* §6.7, §6 step 7.
- *Why it matters.* Every roll value of every case rests on it.
- *Proposed.* "Passes are numbered from 0: the direct scan is pass 0. In an address, `pass` is written in decimal
  ASCII digits without sign or leading zeros. Trace `pass` uses the same numbering."
- *Cases.* All roll values and `pass` members; seeds were chosen so no outcome changes with the base.

**LS-2 [B]. The group address of a book without a namespace.**
- *What.* The address and the resolution order use `namespace`; local groups have none, so two same-named local
  groups in different books would share rolls and tie in order.
- *Where.* §6.7, §6.6, §6 step 6.
- *Proposed.* "A group's scope is `n:` + namespace when its book declares `book.namespace`, else `b:` + binding id.
  The group address is `group` ␀ scope ␀ name ␀ pass; groups are resolved in (scope, name) code point order."
- *Cases.* Shared groups are namespaced; two roll rows show both readings (`""` and `b:inn`).

**LS-3 [M]. FNV-1a and the SplitMix64 finaliser are cited by name only.**
- *Where.* §6.7, P§7.7.
- *Proposed.* "FNV-1a 64: offset basis `0xcbf29ce484222325`, prime `0x100000001b3`, per byte (XOR, then multiply).
  mix64(z): z ← (z ⊕ (z >> 30)) × `0xBF58476D1CE4E5B9`; z ← (z ⊕ (z >> 27)) × `0x94D049BB133111EB`; z ⊕ (z >> 31), all
  mod 2^64." Point to the roll table in the suite.
- *Cases.* `tests/lore/roll-vectors.json`.

**LS-4 [M]. Which seed.**
- *What.* "The seed" is not tied to the generation's seed; its JSON form differs between §8 (decimal) and the preset
  case rules (also `0x`).
- *Where.* §6.7, §8.
- *Proposed.* "The seed is the generation's 64-bit seed (Preset §7.7). In JSON it is a decimal string up to 2^64−1 or
  `0x` with up to 16 hex digits."

**LS-5 [M]. Weighted choice with a zero total, one survivor, and float sums.**
- *What.* When the survivors' weights sum to 0 no member is chosen, against "keep exactly one"; float summation is
  not specified. The adjudication found a second gap: whether a group with one survivor (or a `score` group with one
  top scorer) draws a roll at all.
- *Where.* §6.7, §6 step 6, §3.1.
- *Proposed.* "A weighted choice is drawn only among two or more members. Weights are summed in IEEE-754 double
  precision in member order. If the survivors' total weight is 0, the first surviving member in (binding rank, id)
  order wins."
- *Cases.* `lore-probability-01` and `lore-group-weight-01` leave one-survivor rolls out; `lore-group-score-01`
  lists no rolls.

**LS-6 [m]. D12 describes rolls by binding and entry; group rolls have neither.**
- *Where.* §2 D12.
- *Proposed.* "Each roll is a function of the seed and the roll's address (6.7)."

**LS-7 [m]. Rolls at probability 0 and 1.**
- *What.* T§2 says probability 0 and 1 draw nothing; Lore always rolls. The proposed `rolls` member (`u: null`)
  makes the difference observable.
- *Where.* §6 step 5, T§2.
- *Proposed.* "No roll is made when `probability` is 0 (the candidate stops with `chance`) or 1 (it is kept)."
- *Cases.* `lore-probability-01` follows T§2: `roll: null` and `u: null` rows for p 0 and p 1 (after review; before,
  it listed nothing for them).

**LS-102 [m]. Precision of the weighted choice.**
- *What.* The precision of `u × total` and of the running sum is not stated, nor which member wins at an exact tie.
- *Where.* §6.7.
- *Proposed.* "`u × total` and the running sum are IEEE-754 doubles, summed in member order; the first member whose
  running sum is strictly greater wins."

### A.7 Groups (§6 step 6, §6.6)

**LS-8 [B]. Members can disagree on `select`.**
- *Where.* §6 step 6, §3 `group.select`.
- *Proposed.* "All members of a group SHOULD declare the same `select`; a validator warns (`group_select`) when visible
  members disagree. At run time the group uses the `select` of its first bound member in (binding rank, id) order."
- *Cases.* Every group case gives all members the same `select`.

**LS-9 [B]. `score` is undefined.**
- *What.* Distinct keys or occurrences; secondary keys or not; regex and tag triggers; candidates by `always`,
  evidence or request; "then `weight` among them" as highest weight or as a weighted choice.
- *Where.* §6 step 6.
- *Proposed.* "An entry's score is the number of distinct key patterns of its keyword triggers that matched, plus
  matched regex triggers, plus fired tag triggers, in the pass where it became a candidate; secondary keys don't
  count; candidates by `always`, evidence or request score 0. Among the members with the highest score, the winner is
  chosen as for `weight` (6.7)."
- *Cases.* `lore-group-score-01` (every count gives 2/1/1; unique top scorer).

**LS-10 [M]. `order`: ties, and the direction.**
- *What.* Ties at the highest `order` are unresolved, and "highest wins" is the opposite of placement.
- *Where.* §6 step 6.
- *Proposed.* "`order`: the member with the highest `order` wins (the opposite of placement, where lower comes first);
  ties go to the first in (binding rank, id) order."
- *Cases.* `lore-group-order-01` (no tie).

**LS-11 [B]. A later pass can add a second winner.**
- *What.* Groups are resolved per pass, against §3's "at most one winner per group name".
- *Where.* §6 step 6, §3, step 7.
- *Proposed.* "A group has at most one activated member per run. In a later pass, a group that already has an
  activated member admits no new member: its new candidates stop with `group_lost`."
- *Cases.* Sidestepped: every group's candidates appear in the direct scan.

**LS-12 [B]. Sticky entries and groups.**
- *What.* Sticky entries skip steps 4–5 but not 6, so a sticky entry can lose its group, and two sticky members can't
  both stay.
- *Where.* §6 steps 3 and 6, §6.4.
- *Proposed.* "Sticky entries are not subject to group selection. A group with one or more sticky members keeps all
  of them and removes its other candidates (`group_lost`)." (or state that sticky entries compete).
- *Cases.* Sidestepped: no group has sticky members.

**LS-13 [m]. A loser's other groups.**
- *What.* The text says a winner leaves its other groups, not that a loser leaves the run and its unresolved groups.
- *Where.* §6 step 6.
- *Proposed.* "An entry that loses any group is removed from the activated set and from every group not yet
  resolved; an entry that wins a group is removed from the groups not yet resolved."
- *Cases.* `lore-group-multi-01` (the entry in two groups wins the first; the loser case is not reached).

**LS-75 [m]. How tag and group names compare.**
- *Where.* §6.6.
- *Proposed.* "Tag and group names compare by exact code points after NFC; they are case-sensitive."
- *Cases.* `lore-namespace-01`.

**LS-101 [m]. Trace `group.name` is bare or qualified.**
- *What.* Two same-named local groups can't be told apart in a trace.
- *Where.* T§2, §6.6.
- *Proposed.* "`group.name` is the name as written; the group is identified with the binding (local) or the namespace
  (shared)."
- *Cases.* `lore-group-weight-01` (as written).

### A.8 Chaining and recursion (§6 step 7)

**LS-14 [B]. "New candidates only".**
- *What.* "Repeat steps 3–7 for new candidates only" does not define "new". With `pass` in the address, an entry that
  failed its roll and is retried in a later pass gets a fresh roll.
- *Where.* §6 step 7.
- *Proposed.* "Each entry goes through steps 3–6 at most once per run, in the first pass in which it becomes a
  candidate. An entry that stopped at steps 3–6 is not reconsidered."
- *Cases.* Sidestepped: each recursion key appears first in its predecessor's content.

**LS-15 [B]. Which `max_recursion` bounds the run.**
- *What.* Books, and entries through their own `scan`, can declare different limits.
- *Where.* §6 step 7, `ScanSettings`.
- *Proposed.* "Passes continue while the previous pass activated something. An entry may become a candidate in pass
  p ≥ 1 only if p is at most its effective `max_recursion` (entry, else book, else 3); `"unlimited"` has no bound.
  Otherwise it is reported at match with `recursion_limit`."
- *Cases.* The recursion and group cases (one book or equal limits).

**LS-16 [B]. Does `max_recursion: 0` stop tag chaining?**
- *What.* Tag candidates arise only in step 7, which `0` turns off "for recursion"; whether tags count as recursion
  is not said.
- *Where.* §6 step 7, Annex A.
- *Proposed.* "Tag chaining and text recursion share the passes: tag-triggered entries become candidates in the pass
  after the emitting entry was activated. With `max_recursion: 0` neither tags nor lore text wake further entries."
  (or: "`max_recursion` limits text recursion only").
- *Cases.* **`lore-recursion-0-tags-01` is held** on this item (written with the first reading).
  `lore-tags-01` sidesteps it.

**LS-17 [M]. Recursion flags and tags.**
- *Where.* §6 step 7, §3 `recursion`.
- *Proposed.* "`recursion.triggerable_by_lore` and `recursion.can_trigger` govern only text matching against the lore
  buffer; tag triggers and `emits` are not affected."

**LS-18 [M]. The lore buffer and `sources`.**
- *What.* Step 1 appends the lore buffer only when `sources` lists `lore` (default `["chat"]`); step 7 recurses by
  default. The §10 example recurses with `sources: ["chat"]`.
- *Where.* §6 steps 1 and 7, `ScanSettings.sources`.
- *Proposed.* "In passes ≥ 1, an entry with `triggerable_by_lore` also matches its keys and regex triggers against
  the lore buffer; listing `lore` in `sources` is not needed and has no further effect." (or default `sources` to
  `["chat", "lore"]`).
- *Cases.* The recursion cases list `lore` in `sources` (sidestep). The portable twin of the native recursion snapshot
  depends on it (section D.3).

**LS-19 [M]. The lore buffer is under-defined.**
- *What.* Cumulative or last pass only; separator; order; substitution; whether the chat is matched again; one string
  with the chat or a separate buffer.
- *Where.* §6 step 7.
- *Proposed.* "The lore buffer of pass p is the content, after name substitution, of the entries activated in passes
  before p whose `can_trigger` is true, in (pass, binding rank, id) order, joined with `"\n"`, appended on its own
  line to the entry's buffer."
- *Cases.* Sidestepped (see LS-14).

**LS-20 [m]. Recursion runs before the budget.**
- *What.* Consequence not stated: an entry woken by an entry the budget later cuts stays activated.
- *Where.* §6 steps 7–8.
- *Proposed.* Add to step 8: "Entries woken in step 7 stay activated even when the entry that woke them is cut here."

**LS-96 [B]. When a recursion pass runs, and how passes are counted.**
- *What.* Lore step 7 never says when another pass runs: after every pass that activated an entry (a pass that then
  wakes nothing still runs and counts), or only when step 7 yields new candidates. T§2: "`passes` counts the scan
  passes that ran (1 = direct scan only, a pass that woke nothing included)". Both readings fit both sentences.
- *Where.* §6 step 7, T§2 `passes`.
- *Why it matters.* It shifts `passes` by one in every Extended case with an activation; the two derivations of the
  cases split on it, in both groups.
- *Proposed.* (step 7) "Passes are numbered from 0 (the direct scan). After a pass that activated at least one entry,
  another pass runs while `max_recursion` allows; it counts even when it activates nothing. A Keyword engine runs
  only pass 0." (or: "a pass runs only when step 7 of the previous pass yields new candidates", stated).
- *Cases.* The suite follows the Trace wording: `lore-recursion-unlimited-01` has `passes: 7` with this reading;
  `passes` is left out where it is not the subject (namespace, timers ×2, outlet, static-regex, static-zero-weights,
  probability, the group cases).

### A.9 Budget (§6 step 8)

**LS-56 [B]. Do `budget_exempt` entries use up the budget?**
- *What.* "Always fit and don't count toward `max_entries`" says nothing about their cost and "what is left".
- *Where.* §6 step 8.
- *Why it matters.* An exempt entry of cost 80 under a budget of 100 decides whether a 30 fits. The portable twin of
  the native budget snapshot also depends on it.
- *Proposed.* "`budget_exempt` entries are admitted without a check; their cost is subtracted from what is left
  (which may become negative), and they don't count toward `max_entries`." (or "is not subtracted", stated).
- *Cases.* **`lore-budget-exempt-02` is held** on this item; `lore-budget-exempt-01` was built so only `budget_used`
  depends on it (70, with "subtracted").

**LS-57 [M]. The merged budget: over which entries.**
- *What.* "then the merged budget of the run to all of them": all activated entries, or only those that passed their
  book's budget? How is an entry cut twice reported?
- *Where.* §6 step 8.
- *Proposed.* "…then walk the entries that passed their book's budget, in the same order, against the merged budget.
  An entry is cut at most once; Trace `cost.left` is the room of the budget that cut it."
- *Cases.* `lore-budget-merged-01` (built so a book-cut entry can't fit the merged room either).

**LS-58 [M]. `tokens: 0` and `max_entries: 0`.**
- *Where.* §6 step 8, schema.
- *Proposed.* "`tokens: 0` and `max_entries: 0` admit no entry except `budget_exempt` ones. To set no limit, leave the
  member out."

**LS-59 [B]. `context_fraction` has no base.**
- *What.* Fraction of what (model context, context minus reply)? The case format has no context size.
- *Where.* §6 step 8, §8.
- *Proposed.* "`context_fraction` is a fraction of the host's context limit in the cost function's units, rounded
  down." In the case format, a `context` input.
- *Cases.* `lore-budget-fraction-01` (after review), with the proposed `context` input and a reading: the fraction
  of `context.tokens` in the cost function's units; 0.25 × 400 is exact, so rounding is not reached.

**LS-60 [B]. The cost of an entry is undefined.**
- *What.* Which text (content after substitution?), with or without joiners; `codepoints/4` has no rounding; the cost
  of an entry missing from a `fixed` table.
- *Where.* §6 step 8, §8.
- *Proposed.* "The cost of an entry is the cost of its content after name substitution, without joiners.
  `codepoints/4` is ⌈n ÷ 4⌉ with n the number of code points. With fixed costs, an entry not listed costs 0." Move the
  cost function's definition from §8 into §6.
- *Cases.* Budget cases use fixed costs only; the proposed FORMAT member defines `codepoints/4` (section C).

**LS-61 [m]. "Fits", and `max_entries`.**
- *What.* `≤` or `<`; the reason for an entry that fits the tokens but not `max_entries`, its `cost.left`, and
  whether the walk continues.
- *Where.* §6 step 8.
- *Proposed.* "An entry fits when its cost is at most what is left and admitting it keeps the admitted non-exempt
  count at most `max_entries`; otherwise it is cut (`budget_cut`, `cost.left` the token room) and the walk continues."
- *Cases.* `lore-budget-book-01`, `lore-budget-merged-01`, `lore-budget-exempt-01` (no cost equals the room left).

**LS-62 [m]. A sticky entry cut by the budget.**
- *What.* Sticky entries have no place of their own in the budget order and can be cut; whether a cut sticky entry
  stays sticky depends on LS-63.
- *Where.* §6 step 8, §6.4.
- *Proposed.* Covered by LS-63.

**LS-100 [m]. Trace `budget.used` without a merged budget.**
- *What.* T§2 `budget.used` (and the proposed `budget_used`) is "the cost charged to the run's merged budget". With
  no merged budget it is undefined; so is whether exempt entries and entries later dropped at placement count.
- *Where.* T§2, §6 step 8.
- *Proposed.* "`budget.used` is the total cost of the entries admitted at step 8, exempt ones included, whether or not
  a merged budget is set (`limit: null` without one)."
- *Cases.* `budget_used` is listed only where a case has a merged budget.

### A.10 Timers (§6.4)

**LS-63 [B]. What the activation history records.**
- *What.* The selected set (after steps 6–7), the admitted set (after step 8), or the delivered set (after placement)?
- *Where.* §6.4.
- *Proposed.* "The activation history of a generation is the set of entries admitted at step 8, including those
  later dropped at placement (5.1) or with the Author's Note; entries cut by the budget are not in it."
- *Cases.* `lore-timers-swipe-01/02` (the history is given; no cut entries).

**LS-64 [B]. Sticky renews itself.**
- *What.* A sticky entry is a candidate in each sticky generation and is recorded as activated, so "stays sticky for
  the next `sticky` generations" renews forever and cooldown never starts.
- *Where.* §6.4.
- *Proposed.* "A generation fires an entry when it activated the entry while the entry was not sticky. Number the
  generations of the path 0, 1, …; for the current generation g and the latest fire a, the entry is sticky when
  1 ≤ g − a ≤ `sticky` and in cooldown when `sticky` < g − a ≤ `sticky` + `cooldown`."
- *Cases.* Sidestepped: no sticky entry appears in two generations.

**LS-65 [B]. Generations or messages.**
- *What.* Lore counts timers in generations; T§1 says "Timer counts are messages of chat length".
- *Where.* §6.4, T§1.
- *Proposed.* (Trace) "Timer counts are in the policy's unit: generations for the portable policy (MORS Lore §6.4),
  messages for policies that say so."
- *Cases.* `lore-timers-swipe-01/02` count generations.

**LS-66 [M]. What a generation is.**
- *What.* Continue, impersonate, group chats, greetings and stopped text that is kept are not addressed.
- *Where.* §6.4.
- *Proposed.* "Each message on the path that a generation produced counts as one generation, with the history of its
  latest accepted generation (a continue replaces the history of the message it extends). Greetings and messages
  typed by people carry no history and don't count. A stopped generation whose text is kept is accepted." In the case
  format, `activated` present marks a generation (section C).

### A.11 Bindings and evidence (§6.3, §6.5)

**LS-74 [M]. Binding kinds and default ranks.**
- *What.* Lore uses `chat | persona | character | global`, Trace's `scope` uses `card`; default rank numbers are not
  given.
- *Where.* §6.5, §8, T§2.
- *Proposed.* "`kind` is `chat`, `persona`, `character` or `global` (Trace scope `card` = `character`). Default
  rank: the position in that order, then binding order."

**LS-76 [M]. Evidence for unknown, non-retrieval or `manual` entries.**
- *What.* Also: is `score` used, and which pass does evidence apply to?
- *Where.* §6.3.
- *Proposed.* "Evidence for an unknown ref is ignored (info `lore.unknown_evidence`); evidence for an entry without
  `retrieval: true` is ignored. `score` is informative only. Evidence applies to pass 0 only."
- *Cases.* `lore-retrieval-01` (a non-retrieval entry in the evidence stays out).

**LS-103 [m]. Evidence and Trace `via`.**
- *What.* Lore says "retrieval evidence", Trace's `via` is `semantic`; nothing links them.
- *Where.* §6.3, T§2.
- *Proposed.* "An entry that became a candidate through evidence is reported with Trace `via: "semantic"`."
- *Cases.* `lore-retrieval-01` (reading).

### A.12 Cross-module, goals and mapping (§1, §7, P§8.1)

**LS-77 [M]. Preset says lore conditions may read state; Lore defines none.**
- *Where.* P§8.1 step 3.
- *Proposed.* (Preset) "Lore activation (MORS Lore §6). Lore 0.1 reads no state; when the state module defines
  `activation.when`, it may read `opt`, `chat`, `global`, never `turn`."

**LS-78 [m]. Goal 2 lists too few inputs.**
- *What.* "Given the same chat, books and seed" omits the history, evidence, cost function and budget.
- *Where.* §1 goal 2.
- *Proposed.* "…given the same inputs (section 6)…"

**LS-93 [M]. The mapping section lacks value tables and rows.**
- *What.* No value tables for the native position 0–7, secondary logic 0–3 and role 0–2 enums; no rows for per-entry
  case sensitivity, the two recursion flags, the budget-ignore flag, the extra scan-source flags, or the global scan
  settings (recursion on/off, step limit, budget percent). The fixture conversions follow the MORS converter and
  rp-core's importer, which agree.
- *Where.* §7.
- *Proposed.* Add the three enum tables and rows: per-entry case sensitivity → `case_sensitive` on every key;
  prevent recursion → `recursion.can_trigger: false`; exclude recursion → `recursion.triggerable_by_lore: false`;
  ignore budget → `budget_exempt`; scan-source flags → `scan.sources`; a step limit of 0 → `max_recursion:
  "unlimited"`.

**LS-94 [M]. Regex secondary keys can't be expressed.**
- *What.* `secondary` takes `KeyPattern` only; formats with regex secondary keys lose them, and dropping a secondary
  filter makes the entry fire more often. An entry mixing plain and regex keys needs two triggers (not stated).
- *Where.* §3 `secondary`, §7.
- *Proposed.* Either allow regex triggers in `secondary`, or: "a converter that can't express a secondary key disables
  the entry or reports the loss for that entry."

**LS-95 [M]. Converting to a less capable format.**
- *What.* No rule for a converter writing to a format that lacks a condition (`greetings`, `max_messages`); the
  condition becomes a note while the entry stays enabled.
- *Where.* §7.
- *Proposed.* "A converter MUST NOT drop a condition the target format can't express so that the entry activates more
  often. It keeps the condition by disabling the entry, or reports the loss for each entry."

### A.13 Where the working ids went

The reader files used their own ids. Every one of them is above or in section C, E or B.3:

| Working id | Here | Working id | Here |
|---|---|---|---|
| R1–R7 | LS-1 to LS-7 | K7, K8 | LS-87, LS-88 |
| G1–G6 | LS-8 to LS-13 | S10, S11, S12 | LS-89, LS-90, LS-91 |
| C1–C7 | LS-14 to LS-20 | L8 | LS-92 (and P63-1) |
| F1–F14 | LS-21 to LS-35 (F11 → LS-32, S9 → LS-31) | X3, X4, X5 | LS-93, LS-94, LS-95 |
| K1–K6 | LS-36 to LS-41 | P-PASSES, "pass count" | LS-96 |
| S1–S9 | LS-42 to LS-49, LS-31 | "fallback position" | LS-97 |
| P1–P6 | LS-50 to LS-55 | P-VIA, P-MK | LS-98, LS-99 |
| B1–B6 | LS-56 to LS-61 | P-BUDGET, "budget_used" | LS-100 |
| T1–T4 | LS-63 to LS-66 | P-GN, P-PREC | LS-101, LS-102 |
| L1–L7 | LS-67 to LS-73 | "evidence via" | LS-103 |
| L9–L16 | P63-2, P63-4, P63-5, P63-7, P63-9, P63-10, P63-12, P63-13 | "recursion stop reasons" | LS-104 |
| N1–N3 | LS-74, LS-75, LS-76 | P-ROLLCMP, P-ABSENT | LS-105, LS-106 (section C) |
| X1, X2 | LS-77, LS-78 | FC1–FC3 | LS-82, LS-83, LS-84 (section C) |
| AX1 | LS-86 (section B.3) | "LS-5 / LS-9 one survivor" | folded into LS-5 and LS-9 |

## B. rp-core step by step against the portable rules

rp-core has no MORS Lore reader. The comparison assumes the obvious mapping of Lore fields onto rp-core's
`LoreEntry` (`src/formats/native.ts`), which is what the case adapter does (`src/mors/lore/case.ts`). Two engine
mappers did it independently; every claim was checked in the source (rp-core `a74d736`; the lore engine has not
changed since).

**Verdicts.** *portable*: the same decision as the portable text for every input the text defines.
*native:sillytavern (row)*: matches the named Annex A row. *neither*: matches neither the portable text nor an Annex
A row (behaviour of the native engine with no Annex A row is marked *candidate row*). *not implemented*: rp-core
cannot represent the field.

### B.1 The comparison

| Step | Rule (Lore text) | rp-core (where) | Verdict |
|---|---|---|---|
| §3.1 | `duplicate_id` → `lore.invalid`, entries skipped | the importer renames the second to `id-2` silently; both live (`src/formats/wire.ts`) | neither |
| §3.1 | `unknown_parent`, `parent_cycle` | no `parent` field | not implemented |
| §3.1 | `regex_pattern`: static error, never activated | re2js compile; failure → a literal fallback that can fire; no portability gate (`src/lore/keys.ts`) | neither |
| §3.1 | `zero_weights` | the first member wins (total 0, `acc >= 0`) (`src/lore/engine.ts`) | neither |
| §3.1 | `window_range`, `budget_units` | no `max_messages`, no book budgets | not implemented |
| §4.2 | unsupported condition → suppress + `lore.unsupported` | the ST importer warns `not_honoured` and the entry runs without the condition (`src/formats/st-worldinfo.ts`) | neither |
| §4.2 | unsupported ordinary slot → `after_character` | slots it lacks can't be expressed | not implemented |
| §5 | in-slot sort `order` asc, rank, `id` | `order` asc, ties in reverse acceptance order (`src/lore/place.ts`); `before_examples` by `order` descending (`src/prompt/assemble/lore.ts`) | neither (Annex A "Ties in insertion" is wrong, B.3) |
| §5 | joiner of the later entry's book | always `"\n"`, the book `joiner` ignored | portable for the default joiner only; neither otherwise (the §7 mapping row `joiner` gives the native engine `"\n"`; Annex A has no row) |
| §5 | `at_depth` d, role default `system` | `role ?? 'system'`, one insertion per entry (`place.ts`) | portable |
| §5 | `before_scenario`, `after_scenario`, `before_chat`, `personality_append`, `scenario_append` | no such positions | not implemented |
| §5 | Author's Note slots only when the note is in the prompt | the ST prompt path wraps them round the note and sends them even with no note (`src/prompt/assemble.ts`) | neither (Annex A "Author's Note slots" states no difference) |
| §5.1 | unplaced ordinary slot, ST prompt path | not sent; listed in `trace.lore.unsent` (`src/prompt/assemble.ts`) | neither (candidate row) |
| §5.1 | unplaced ordinary slot, MORS preset path | after → before → dropped, `lore.unbound_anchor` (`src/mors/preset/assemble.ts`) | portable |
| §5.1 | unplaced `named` outlet, ST prompt path | not sent, listed in `unsent` | portable (no `lore.unbound_anchor` on this path) |
| §5.1 | unplaced `named` outlet, MORS preset path | dropped, `lore.unbound_anchor` with `fallback: null` (since `1565a72`, section E) | portable |
| step 1 | depth, per-entry override, 0, `"all"` | `scanText` (`src/lore/scan.ts`) | portable |
| step 1 | `include_names` → `"{name}: {text}"` | always on, name by role, text trimmed, hidden messages skipped (`scan.ts`) | portable with names on; `include_names: false` not implemented (Annex A "Name prefix": rp-core does not write the marker either) |
| step 1 | message order | newest first | portable only because the text is silent (LS-21); a candidate row |
| step 1 | extra sources (character, persona, scenario) | none | not implemented |
| steps 1, 7 | lore buffer | chat + `"\n"` + all fed text for every recursive entry, whatever `sources` says (`engine.ts`) | portable under the first reading of LS-18 |
| §6.1 | NFC | yes (`keys.ts`) | portable |
| §6.1 | default case folding | JS `iu`, simple folding (`straße` ≠ `STRASSE`) | neither |
| §6.1 | word characters L, N, M, Pc | L, N, M and `_` only (`src/text/normalize.ts`) | neither (an edge) |
| §6.1 | seven scripts without spaces never block | Han, Hiragana, Katakana, Thai only | neither for Lao, Khmer, Myanmar (an rp-core gap: the native engine's ASCII rule would not block either) |
| §6.1 | boundary on every whole-word key | keys with whitespace or a no-space letter match as substrings | neither (multi-word substring is native: candidate row) |
| §6.1 | single-word boundary, any occurrence | per-occurrence loop; `мир` not in `мирный` | portable (Annex A "Word boundaries": rp-core deliberately departs from the native engine, its deviation G-4) |
| §6.1 | `prefix: true` | none | not implemented |
| §6.1 | per-key `case_sensitive` / `whole_words` | per entry or book only | not implemented |
| §6.1 | keys and substitution | every macro expanded in keys (`src/prompt/assemble/lore.ts`) | neither (LS-26; more than "name substitution only") |
| §6.2 | ECMAScript with `u`, portable subset, flags within `imsu` | re2js (RE2 dialect), flags i/s/m, g/u/y ignored | neither |
| §6.2 | invalid pattern → static error | literal fallback | neither |
| step 3 | enabled | disabled → verdict only (`engine.ts`) | portable |
| step 3 | valid (3.1), not suppressed (4.2) | no checks, no suppression | neither |
| step 3 | `always` | `constant` | portable |
| step 3 | `triggered` + keyword/regex match | primary keys over the entry's buffer | portable (within 6.1 and 6.2) |
| step 3 | retrieval evidence | none | not implemented |
| step 3 | `manual` on request | none | not implemented |
| step 3 | sticky: candidate regardless, skips 4–5 | sticky checked after delay; skips secondary, cooldown and roll (`engine.ts`) | portable for step 3 (its group and budget effects are below) |
| step 4 | order secondary → window → greetings → cooldown | delay → sticky → cooldown → constant → keys → secondary | the activated set is the same; the reported reason can differ (cooldown against secondary): neither for decisions |
| 4a | four logics; keyword/regex candidates only | `secondaryPasses` (`keys.ts`); constants skip it | portable (rp-core also accepts regex secondary keys: a superset) |
| 4b | `window.min_messages` | `delay`: blocked while the chat length is below it; the length counts visible path messages, greeting and the answered message included | portable if the message count is counted the same (LS-22) (Annex A "`delay`" states no difference) |
| 4b | `window.max_messages` | none | not implemented |
| 4c | `greetings` | none | not implemented |
| 4d | cooldown in generations | chat messages, lazy re-arm after sticky (`src/lore/timers.ts`) | neither (candidate row) |
| step 5 | roll **before** groups | roll after groups | native:sillytavern ("Probability vs groups"; the row should state the order) |
| step 5 | keep if `u < probability` | `rolled × 100 < p`, p in 0–100, ≥ 100 no roll, ≤ 0 fail | portable (the comparison) |
| step 5, §6.7 | addressed roll, FNV-1a 64 + SplitMix64, 64-bit seed | mulberry32 sub-stream `lore.prob`, draw = gather index, 32-bit seed | neither |
| steps 5, 7 | a failed roll is not retried later | never re-examined | portable under LS-14's proposal |
| step 6 | `select: weight` | sequential `lore.group` stream, members sticky first then gather order, `acc >= roll` | neither (the stream and member order differ; `>=` against "exceeds" alone matters only at exact boundaries) |
| step 6 | `select: order` / `score` | not implemented; native fields warned, drawn by weight | neither (a §4.2 violation) |
| step 6 | members in (rank, id) order | sticky first, gather order | neither |
| step 6 | a winner leaves its other groups | the loser of any group leaves all; a group can end with no winner | neither (candidate row) |
| step 6 | groups in (namespace, name) order | first-met order | neither |
| step 6 | sticky entries go through groups | sticky members keep the group, all kept, no draw | neither (candidate row; the text itself is questioned in LS-12) |
| step 6, §6.6 | groups local unless the namespace is shared | global names (`test/lore/groups.test.ts` pins it) | neither |
| step 6 | a group won in an earlier pass | later members lose | portable (LS-11's proposal) |
| steps 6, 7 | group losers re-examined in later passes | yes | neither under LS-14's proposal (candidate row) |
| step 7 | `tag` triggers / `emits` | none | not implemented |
| step 7 | `can_trigger` | `!preventRecursion`; a non-recursive book feeds nothing | portable |
| step 7 | `triggerable_by_lore` | `excludeRecursion`: not looked at in loops ≥ 1 | portable (a corner: re-examined group losers) |
| step 7 | lore buffer = activated entries (before the budget) | admitted (after the budget) expanded text; an overflow ends recursion | neither (candidate row; "`max_recursion: 0`" says only "bounded by the budget") |
| step 7 | `max_recursion` default 3 | 3 loops after the direct scan | portable |
| step 7 | `max_recursion: 0` | per book: `excludeRecursion` on each of its entries | portable through the mapping for text recursion; tags not representable (the native "unlimited" is not reproduced: rp-core deviation G-5) |
| step 7 | `max_recursion` N ≠ 3, `"unlimited"` | fixed at 3 | neither (G-5) |
| step 8 | budget once, after the fixed point | per loop, interleaved with roll and acceptance | neither |
| step 8 | sort: exempt, always, priority desc, order asc, rank, id | sticky first, then gather order (`order` descending); no priority, no always-first | neither (Annex A "Budget order" does not match the native engine either, B.3) |
| step 8 | skip and continue | stop at the first overflow; exempt entries still admitted | native:sillytavern ("Budget overflow"; the row should mention exempt entries) |
| step 8 | per-book budgets, `max_entries`, `context_fraction` | one merged token figure from the caller | not implemented |
| step 8 | `budget_exempt` always fits | `ignoreBudget` skips the check and survives the overflow | portable |
| step 8 | exempt cost and "what is left" | exempt text counts against later entries | portable under the literal reading of LS-56 (the timing of the deduction differs with the sort) |
| step 8 | cost from the run's cost function | `count()` of the cumulative joined text (+ `"\n"`), strict `<` | neither |
| §6.3 | retrieval evidence | none | not implemented |
| §6.4 | derived from path history | `pathFires` from path traces; cut entries are not fires | portable |
| §6.4 | units: generations | chat messages | neither (candidate row) |
| §6.4 | re-activation while sticky | `why: 'sticky'` starts no window | portable under LS-64's proposal |
| §6.4 | discarded generations leave nothing | only committed answers' traces | portable |
| §6.5 | identity (binding, id) | `entryKey(book, id)` | portable |
| §6.5 | default ranks chat, persona, character, global | persona, card, notes, session books (chat and global merged); a world named twice is read once | neither (candidate row) |
| §6.5 | ties by rank, then id | source index, array position; never id | neither |
| §6.6 | namespaces | none | not implemented |

**Summary.** Of the 81 rows: 30 portable (several only under a reading, or for default values only), 2
native:sillytavern, 34 neither, 15 not implemented. The two places where the mappers disagreed were about which code
path to look at (§5.1 on the ST prompt path against the MORS preset path: both rows are listed) and how to name a
behaviour the text leaves open (exempt cost, `max_recursion: 0` through the mapping).

### B.2 What the cases showed

The cases confirm the table. Where a portable case runs through rp-core, every difference falls on a *neither* or
*not implemented* row: tie order (5 cases), the book joiner, Pc and the missing no-space scripts, keys with spaces,
`manual`, the roll and group streams, the missing §5.1 fallback on the engine path, the reporting of recursion stops,
the 3-loop cap, the missing static checks, the regex stop stage, and timers in messages. The first runs also showed
`passes: 2` on every Keyword case; that came from the adapter, which ignored the case's `profile`, not from the
engine. After review the adapter maps `keyword` to a run without recursion (the engine already supports it), and
those differences are gone (section G).

### B.3 Annex A (LS-86)

LS-86 [m] is the whole of this subsection: two rows state no difference, two contradict the captures, one omits the
order it is about, and known differences have no row. Evidence: the native snapshots (section D.3; captures of one
fork build, 2026-10-26), a source reading of that build by one mapper, and the MORS converter. Rows by their topic,
in Annex A order:

| Row | Finding | Proposed (informative; describes the engine) |
|---|---|---|
| Probability vs groups | A real difference, but the native order is not stated: the group is drawn first, then the winner rolls; a winner that fails leaves the group empty for that pass. No snapshot pins it (all probabilities are 0 or 1). | "Groups are resolved before the roll; a winner that fails its roll leaves the group without a member in that pass." |
| Budget overflow | Correct (`st-wi-budget-01`); it omits that exempt entries are still admitted after the overflow, and that the check is on the joined text. | Add "entries marked to ignore the budget are still admitted after the overflow". |
| Budget order | Wrong for the captured build: sticky entries first, then the book strategy order, each by `order` **descending**; no constants-first step was seen. `st-wi-budget-01` pins the descending order. | "Sticky entries first, then the book strategy order, each by `order` descending (no priority field)." |
| Word boundaries | Right in spirit (`st-wi-keys-01` pins `мир` firing inside `мирный`). It should say that the neighbour test is `[A-Za-z0-9_]` and that keys with whitespace match as substrings. | "A neighbour outside `[A-Za-z0-9_]`; keys containing whitespace match anywhere." |
| `max_recursion: 0` | The converter maps native step limits N to Lore N − 1; the row names neither the field nor the offset. No snapshot pins it (`st-wi-recursion-01` is exactly three levels deep, which the portable default 3 also reaches). | Add the N ↔ N − 1 note; pin it with a four-level capture. |
| `delay` | States the same behaviour on both sides. | Replace with the timer row: sticky and cooldown count chat messages and are stored in chat metadata, with a lazy cooldown re-arm after a sticky window. |
| Name prefix in the scan buffer | The marker is in the engine's source; no snapshot depends on it. | Keep, and name the version. |
| Min Activations | Not pinned (the setting is absent from the captures). | Keep. |
| Ties in insertion | **Wrong** for the captured build: `st-wi-keys-01` and `st-wi-recursion-01` show equal-`order` entries in **reverse** activation order (later passes first, later book entries first); `before_examples` runs descending. | "Equal `order`: reverse activation order." |
| Author's Note slots | States the same behaviour on both sides. | Remove, or state an actual difference (on the native prompt path the slots are wrapped round the note). |

**Missing rows** (each to be pinned by a capture of a stated version): the scan buffer newest first; multi-word keys
as substrings; lower-casing without NFC; regex keys without `u`; group names global; sticky members win their group
(all kept); a loser leaves every group; group losers re-examined in later passes; groups, roll and budget per
recursion pass, with cut entries feeding nothing and an overflow ending recursion; exempt text counted against later
entries; timers in messages; the book joiner ignored (always `"\n"`); `before_examples` sorted descending.

Not Annex A rows (rp-core's own departures from the native engine, `docs/LORE-DEVIATIONS.md`): G-4 (Unicode word
characters) and G-5 (at most three recursion loops even for "unlimited").

### B.4 Portable mode: the decision and its cost

**Decision: report only** (lead's ruling). rp-core's ST-mode lore engine (`src/lore/**`, `src/formats/st-worldinfo.ts`,
`src/prompt/**`) is unchanged. The differences are structural, not a few flags: the budget after a fixed point
against per pass, the roll before groups, skip and continue, per-book then merged budgets with `max_entries`,
addressed 64-bit rolls, three group modes with namespaces and another multi-group rule, tags, timers in
generations, full case folding, and the §3.1 and §4.2 handling. The two mappers' estimates:

| Option | Size | Risk |
|---|---|---|
| A. A switch inside the lore engine | 700–1,000 changed lines in contract files (types, engine, timers, keys, explain mapping) | high: about 1,500 lines of lore tests, the explain tests and the ST goldens; against "don't change ST mode" |
| B. A separate portable evaluator | 1,200–2,100 lines, plus a generated case-folding table (about 1,500 pairs) and 450–1,000 test lines | none on existing tests; two engines to keep apart; the open points of A force guesses |
| C. B for the Keyword profile only | about 650 lines, plus the folding table and about 250 test lines | still a new engine |
| D. A case adapter only (case → engine inputs, verdicts → Trace decisions) | 250–350 lines | none; needed anyway for the native cases |

rp-core built **D**, as test tooling: `src/mors/lore/case.ts` (482 lines), `test/mors-lore/cases.test.ts` and
`tools/lore-case-run.ts`. Pieces reusable if B is wanted later: SplitMix64 and the seed parser
(`src/mors/preset/logic/rng.ts`; the Lore roll is `splitmix64(seed ⊕ h, 0)`, checked against every row of the roll
vectors by `test/mors-lore/roll-vectors.test.ts`),
about 15 lines of FNV-1a 64, the portability check (`src/mors/preset/regex/portable.ts`), the pattern translation
(`src/mors/preset/logic/functions.ts`), the case comparator (`src/mors/preset/case.ts`) and the Trace mapping
(`src/explain/map.ts`).

Three small portable fixes (regex keys through the portability check, Pc, Lao/Khmer/Myanmar) would change the ST-mode
engine and are left as an open decision.

## C. The case format

### C.1 The proposal commit

MORS `1bd11bf` on branch `tests-lore` ("Tests: propose mors.lore.case members needed by the first Lore cases") adds
to `tests/FORMAT.md` the members the first cases need, each marked "proposed (rp-core, 2026-12-23)" with its meaning
and its default when absent, so the editors can drop any one. Everything else keeps the shape of 01fa16b, and the
comparison rules are those of `mors.preset.case`.

| Member | Why | Item |
|---|---|---|
| `policy` (`"portable"`, or `"native:<engine>@<version>"`; absent = portable) | Native snapshots and portable cases must be told apart; a runner that doesn't implement a policy reports the case skipped, never passed (decision 0001). | LS-79 |
| `activated` as the generation marker (present, `[]` allowed, exactly on assistant messages that were generations) | Timers count generations (§6.4); without a marker a greeting or an imported reply would count. The old example put `activated` on m0, which may be the greeting. | LS-66, LS-107 |
| `message_count` default (the length of `chat`) | §6 input lists a message count separately from the chat. | LS-22 |
| `placed` (`slots`, `outlets` the host prompt places; absent = all placed) | A lore case has no preset, so 5.1 and step 9 can't be tested without it. | LS-72 |
| `author_note` (boolean; absent = `true`) | Author's Note slots are delivered only while the note is in the prompt (§5). | LS-80 |
| `names` (`{char, user}`; absent = no substitution) | Name substitution (D2) is seen by `texts` and by `codepoints/4` costs. | LS-80 |
| ref splitting (at the first `/`; binding ids contain no `/`) | Entry ids may contain `/`; Trace refs are objects. | LS-83 |
| `codepoints/4` definition (⌈code points of content after substitution ÷ 4⌉, joiners free; the default `cost`) | §8 names the cost function without rounding or text. | LS-60 |
| slot keys `at_depth:<depth>:<role>` (role always written) and `named:<outlet>`; each listed key compared alone, `[]` / `""` = empty | `by_slot` keys for depth and outlets were undefined, and "only listed fields" was unclear for whole maps. | LS-81 |
| `decisions` compared by `entry`, with any Trace 0.2 Decision field; `delivered` = admitted and placed | §8 ("the decision of any listed entry") contradicts the preset rule that record lists have the same length. | LS-82, LS-84 |
| `rolls` (`address` parts, pass in decimal; `u` truncated to 10 decimals; `null` = never drawn) | Group rolls can't be seen in any decision; the roll rule is the heart of §6.7. | LS-85 |
| `passes` (Trace `passes`) | Recursion limits are only observable through it. | LS-85, LS-96 |
| `budget_used` (Trace `budget.used`) | The merged budget's use is the observable of step 8. | LS-85, LS-100 |
| diagnostic items (`code`, `level`, `ref`, and per code `check`, `feature`, `slot` + `fallback`) | Lore defines no diagnostic shape. | LS-42, LS-85 |
| `context` (`{tokens}`; absent = the case must not use `context_fraction`), after review | A `context_fraction` budget has nothing to be a fraction of without it. | LS-59, LS-80 |
| `requires` on an expected decision (Trace capability names; an unclaimed one leaves `via` or `reason` out of the comparison), after review | T§1 makes some vias and reasons policy-optional and tests them only when claimed. | LS-111 |

Not proposed (no case of the first set needs them; a case needing one is out of scope for 0.1): explicit requests
for `manual` entries, the generation type and target, a list of features for partial engines beyond `profile`. After
review the commit `105655c` also adds the `mors.lore.roll-cases` section (LS-109) and says that a duplicate ref
compares every entry with that ref.

### C.2 Format items

**LS-79 [B]. No `policy` field.** Native snapshot cases can't be told apart from portable ones. *Proposed:* as C.1.

**LS-80 [B]. Missing inputs.** Explicit `manual` requests, Author's Note presence, context size, placed anchors,
names for substitution, generation type and target. *Proposed:* `author_note`, `placed` and `names` as C.1;
`requests: ["binding/entry"]` and `context: n` when the cases need them; "`chat` is the path before the generation."

**LS-81 [B]. `by_slot` keys for depth and outlets.** *Proposed:* as C.1.

**LS-82 [B]. `decisions`: by entry or by length.** *Proposed:* "`decisions` compares by `entry`: each listed entry
must have a decision with the listed fields; entries not listed are not compared."

**LS-83 [M]. Refs with `/`.** *Proposed:* "A ref string is `binding/entry`, split at the first `/`; binding ids MUST
NOT contain `/`. Object refs `{binding, entry}` are also accepted."

**LS-84 [M]. Which decision fields an expectation may list, and the result of an admitted entry.** *Proposed:* "Any
Trace 0.2 Decision field; `stage` maps to `stopped_at`." The proposal uses `delivered` for "admitted and placed in a
slot" rather than a new `admitted` result.

**LS-85 [M]. Rolls, passes, budget, diagnostics.** *Proposed:* as C.1, and a `mors.lore.roll-cases` table like the
Logic rng rows (LS-109).

**LS-105 [m]. Comparing a truncated `u`.** *What.* `u` is truncated to 10 decimals and then parsed as a JSON double,
so a strict equality on the double can fail across languages. *Proposed (FORMAT).* "`u` and `roll.value` compare as
the 10-decimal truncation (or within 5e-11)."

**LS-106 [m]. Saying why a member is deliberately left out.** *What.* There is no stated place for a reading that
explains an intentionally unlisted member. The cases put it on the parent pointer (`/expect` for `passes`).
*Proposed (FORMAT).* "A reading may sit on the parent pointer to explain an intentionally unlisted member."

**LS-107 [M]. A marker for generated messages.** See C.1 (`activated`). Without it, timers can't count generations.

**LS-108 [m]. Native snapshots: what the capture can't show.** *What.* A capture can make a slot's text unobservable
(the native engine parses example-slot text as dialogue and drops plain lines), and can merge a slot with other text
(the Author's Note wraps its slots; insertions of one depth share a message). Today the only way to say "not
observable" is to leave the key out, with a reading. *Proposed (FORMAT).* A sentence that native cases may leave a
key out for that reason, and that `readings` say where a slot text was split out of merged text.

**LS-109 [m]. The roll table format is not described.** `tests/lore/roll-vectors.json` uses `mors.lore.roll-cases`,
modelled on the Logic table; FORMAT did not describe it (it does since `105655c`, marked proposed). *Proposed:* a short FORMAT section (rows `roll` with address
and seed, expected `h`, `x`, `u`; rows `choice` with members in (rank, id) order and `winner`).

**LS-110 [m]. The validator does not see lore fixtures.** MORS `tools/validate.py` (as on `main`) validates books only
under `tests/*/presets/` and resolves only `preset.path` in cases: it neither validates `tests/lore/books/` nor
resolves `books[].book.path`. The fixtures were checked with a separate jsonschema run (section D). *Proposed:* extend
the validator to lore books and lore case paths.

**LS-111 [m]. Policy-optional values in cases.** *What.* T§1 lets a producer never produce some reasons (`window`,
`greeting`, `manual_not_requested`, `unsupported_condition`, …) and vias (`tag`, `regex`, `semantic`, `manual`), and
says a suite tests only what the producer claims; nothing in a case said which expected values those were.
*Proposed (FORMAT, done in `105655c`):* `requires` on an expected decision, compared against `producer.capabilities`.

**Editorial.** `tests/FORMAT.md` on `tests-lore` said "no fixtures yet" under `mors.lore.case`, stale after
`d92c901`; fixed in `105655c`. It also carries the Preset 0.1 revision 3 wording from `main`, which rp-core does not implement yet.

## D. The cases

All fixtures are original material (a small harbour town and its mill, lighthouse and inn), CC0, in MORS
`tests/lore/`. Inputs were designed first; expectations were then derived by hand from the text, twice and
independently, and adjudicated item by item; rp-core was run only afterwards and changed no expectation. All 51
books are valid against the Lore schema (jsonschema, Draft 2020-12); all 45 case files parse, every book path
resolves and no book is unused. (The three cases added after review were designed and derived by hand in the same
way, but by one deriver only; section G.)

Two choices hold for the whole suite (`tests/lore/README.md`): `passes` counts the scan passes that ran, the last
pass that woke nothing included (LS-96), and `budget_used` is listed only where the case has a merged budget
(LS-100). Optional members are left out where their value would rest on an open point the case does not test.

### D.1 Portable cases

**rp-core result.** *known*: the case runs through rp-core's engine and differs; the differing pointers are listed in
`KNOWN` with the reason (`test/mors-lore/cases.test.ts`), and each must still differ. *unsupported*: the engine lacks
a feature the case needs; listed in `UNSUPPORTED`. *pass*: no difference; only `lore-scan-depth-01`, added after
review.

| Case | Profile | What it covers | Readings | rp-core |
|---|---|---|---|---|
| `lore-candidates-01` | keyword | step 3 routes: `always`; key hit and miss; disabled with the key present; no `activation`; `manual` not requested | LS-29, LS-35, LS-51 | known (1): no `manual` mode (the stage; the reason is gated by `requires`) |
| `lore-scan-depth-01` | keyword | step 1: depth `"all"`, 0 and 1 against the default 2 (after review) | none | pass |
| `lore-scan-01` | keyword | step 1: book depth, per-entry depth, the speaker name through the prefix, `include_names: false`, an extra `character` source | LS-22, LS-23, LS-24, LS-25, LS-51 | unsupported: extra sources, `include_names` per entry |
| `lore-secondary-01` | keyword | the four logics, a pass and a fail each; an `always` entry exempt | LS-27, LS-28 | known (2): reverse tie order |
| `lore-window-01` | keyword | `window` bounds inclusive at the message count | LS-22, LS-33, LS-34 | unsupported: `max_messages` |
| `lore-greetings-01` | keyword | `greetings` with greeting 1 selected | LS-32, LS-33 | unsupported: `greetings` |
| `lore-filter-order-01` | extended | step 4 order: an entry failing several filters is reported at the first | LS-15, LS-22, LS-33, LS-34, LS-64 | unsupported: `greetings`, `max_messages` |
| `lore-prefix-01` | keyword | `prefix`, per-key `whole_words` and `case_sensitive` | LS-99 (item reading) | unsupported: prefix keys |
| `lore-boundary-latin-01` | keyword | neighbours: letter, `_`, U+FF3F (Pc), `-`, digit, U+0332 (Mn), a two-word key followed by `s` | none (LS-87) | known (8): U+FF3F does not block; a key with a space matches as a substring |
| `lore-boundary-cyrillic-01` | keyword | `мост`/`мостовой`, comma, folding, `case_sensitive`, `мир`/`мирный`, NFC of `е` + U+0308, a prefix key | LS-36 | unsupported: prefix keys |
| `lore-boundary-cjk-01` | keyword | Han keys between Hiragana and after a space; a Latin key between Han; a Latin key before Lao | LS-37 | known (5): Lao blocks (an rp-core gap) |
| `lore-probability-01` | extended | roll before groups with addressed rolls; p 0, p 1, p 0.5; an entry removed at step 4 never rolls (seed 215) | LS-1, LS-5, LS-7, LS-15 | known (11): rp-core's own roll stream |
| `lore-group-weight-01` | extended | weighted choice across two books sharing a namespace, (rank, id) order; a same-named local group kept apart (seed 221) | LS-1, LS-2, LS-5, LS-15, LS-68, LS-101 | known (9): group stream; tie order by rank |
| `lore-group-order-01` | extended | `select: order` | LS-1, LS-2, LS-10, LS-15 | unsupported: `select: order` |
| `lore-group-score-01` | extended | `select: score`, unique top scorer | LS-5, LS-9, LS-15, LS-99 | unsupported: `select: score` |
| `lore-group-multi-01` | extended | an entry in two groups wins the first in name order | LS-1, LS-2, LS-13, LS-15 | unsupported: `select: order` |
| `lore-tags-01` | extended | tag chain of length 2 under `max_recursion: 2`; an unfired tag | LS-1, LS-16, LS-33, LS-96 | unsupported: tags, `max_recursion` 2 |
| `lore-recursion-0-01` | extended | text recursion off | LS-1, LS-15, LS-33 | known (2): the stop is reported at match/`no_key_match`, pass 0 |
| `lore-recursion-0-tags-01` | extended | **held on LS-16**: tag chaining under `max_recursion: 0` | LS-1, LS-16, LS-33 | unsupported: tags |
| `lore-recursion-2-01` | extended | a chain needing three recursion passes under a limit of 2 | LS-1, LS-15, LS-33 | unsupported: `max_recursion` 2 |
| `lore-recursion-unlimited-01` | extended | a five-pass chain; `can_trigger: false` feeds nothing; `triggerable_by_lore: false` not woken | LS-1, LS-33, LS-96 | known (10): 3-loop cap (G-5); tie order |
| `lore-budget-book-01` | keyword | per-book tokens and `max_entries`, skip and continue; id tie-break | LS-61, LS-68 | unsupported: per-book budgets |
| `lore-budget-merged-01` | keyword | per-book then merged budget; sort always, priority, order | LS-57, LS-61, LS-68 | unsupported: per-book budgets, priority, `max_entries` |
| `lore-budget-fraction-01` | keyword | a per-book `context_fraction` budget with the proposed `context` input (after review) | LS-59, LS-61 | unsupported: per-book budgets |
| `lore-names-01` | keyword | name substitution before `codepoints/4` costs and in the slot text, near a merged budget line (after review) | LS-61 | known (11): budget order and overflow (Annex A); the substituted costs agree |
| `lore-budget-exempt-01` | keyword | an exempt entry admitted and not counted in `max_entries` | LS-56, LS-61 | unsupported: priority, `max_entries` |
| `lore-budget-exempt-02` | keyword | **held on LS-56**: an exempt cost decides whether another entry fits | LS-56 | unsupported: priority |
| `lore-timers-swipe-01` | extended | sticky, cooldown and an expired cooldown from the history of the kept swipe; the sticky entry is delivered only if steps 4 and 5 are skipped | LS-1, LS-33, LS-96 | known (9): timers in messages; rp-core's own roll |
| `lore-timers-swipe-02` | extended | the same chat, the other swipe on the path: the entry rolls (seed 3) | LS-1, LS-33, LS-96 | known (5): rp-core's own roll |
| `lore-bindings-01` | keyword | equal ids in two books; rank tie-break; the joiner of the later entry's book | LS-68 | known (1): the book joiner ignored |
| `lore-namespace-01` | extended | a tag crossing books in a shared namespace; the same tag name outside it not woken | LS-1, LS-33, LS-68, LS-96 | unsupported: tags |
| `lore-outlet-01` | extended | `placed`: an unplaced outlet dropped; an unplaced `before_examples` falls back (appended); a placed outlet; a depth entry | LS-1, LS-71, LS-96, LS-97 | known (5): no §5.1 fallback, no diagnostics on the engine path |
| `lore-retrieval-01` | keyword | evidence: a retrieval entry becomes a candidate; another removed by `window`; a non-retrieval entry in the evidence stays out | LS-33, LS-34, LS-76, LS-103 | unsupported: retrieval |
| `lore-unsupported-01` | keyword | §4.2: `probability`, `group` and a tag trigger suppressed; `emits` not followed; `prompt_top` falls back | LS-1, LS-42, LS-52, LS-54, LS-97 | unsupported: tags |
| `lore-static-duplicate-01` | keyword | `duplicate_id` | LS-42, LS-43, LS-44, LS-47, LS-83 | unsupported: duplicate ids |
| `lore-static-unknown-parent-01` | keyword | `unknown_parent` | LS-35, LS-42, LS-43, LS-47 | known (5): no check |
| `lore-static-parent-cycle-01` | keyword | `parent_cycle` (a 2-cycle) | LS-35, LS-42, LS-43, LS-44, LS-47 | known (8): no check |
| `lore-static-regex-01` | extended | `regex_pattern`: lookbehind, an unbalanced group, a backreference; an allowed pattern | LS-1, LS-31, LS-42, LS-43, LS-47, LS-96 | known (3): stops at match/`regex_error`, not eligibility |
| `lore-static-zero-weights-01` | extended | `zero_weights` | LS-1, LS-42, LS-43, LS-45, LS-47, LS-96 | known (7): no check; the group resolves anyway |
| `lore-static-window-01` | keyword | `window_range` | LS-42, LS-43, LS-47 | unsupported: `max_messages` |

Every bullet of the brief's case list has at least one case. Not covered (not in the brief's list): `manual`
requests, Author's Note slots (the outcome rests on LS-70 and LS-92), append slots and `budget_units` (no valid book
can carry it, LS-89). `context_fraction`, name substitution and scan depths `"all"` / 0 got cases after review.

**Totals.** 18 cases run: 17 with 102 field-level KNOWN pointers in 19 groups, and `lore-scan-depth-01` with no
difference; 22 cases are unsupported. (At `0241b7e`: 16 cases, 99 pointers in 25 groups, 21 unsupported; section G
says what changed.) Each KNOWN group gives its reason: an ST-mode difference with its Annex A row or the note that
there is none, or a portable feature rp-core lacks.

### D.2 Roll vectors

`tests/lore/roll-vectors.json` (`mors.lore.roll-cases`): 16 rows, 14 raw rolls (`h`, `x`, `u`) and 2 weighted choices
(`u`, `winner`). Two derivers' scripts gave identical values; a third, independent script reproduced every value and
self-checked FNV-1a 64 against the standard vectors and SplitMix64 against the six rng rows of the Logic table. The
four rows added after review were computed by a fresh script and checked by the reviewer's script, and
`test/mors-lore/roll-vectors.test.ts` now recomputes every row in TypeScript. `u`
is written at full double precision; the case files use the 10-decimal Trace truncation.

- Free of readings (4): `prob.seed0`, `prob.seed-max.cyrillic` (a multi-byte id, seed 2^64 − 1), `prob.han.pass12`
  (a two-digit pass), `choice.integer-weights` (winner `hold/deckhand`).
- LS-1 rows (10): the ferry and the bell at pass 0 and 1 (seed 3, the timers cases; the bell's roll is never drawn,
  the rows show that it would fail p 0.3), the lamplighter and the ferryman at pass 0 and the harbourmaster at pass 0
  and 1 (seed 215, the probability case; the harbourmaster pair is the LS-1 flip), the `brindle`/`lookout` roll and choice (seed 221, winner `light/keeper`; the
  choice also carries LS-68).
- LS-2 rows (2): the inn's local group `lookout` with the namespace part `""` (literal) and `"b:inn"` (proposed).

### D.3 Native snapshots

`tests/lore/native/sillytavern/` holds five `mors.lore.case` fixtures converted from rp-core's SillyTavern golden
snapshots (inputs written for rp-core; requests captured from one fork build on 2026-10-26). They are informative
snapshots of one engine build, not conformance cases (decision 0001), with a README that says so and says what is
observed and what is inferred.

- **Policy string, flagged for the editors:** `"native:sillytavern@sillybunny-3021edcae"` names a fork build, not a
  SillyTavern release (its base is about SillyTavern 1.18, inferred). Editors may rename it.
- **Persona renamed:** the goldens' user persona carried a personal handle; it is now `Traveler` everywhere (chat
  names, and the key and text of the speaker-name entry in `wi-keys`). No other names changed.
- **Goldens 01 and 07 skipped:** they have no world info (the default preset and macros).
- Books map the native fields field by field with no `priority` and no compensation for the engine (whole words stay
  on where the file has them on); the engine's global settings become the book's `scan`, kept as written in
  `extensions["x-st"]`.

| Case | Golden | Pins | rp-core |
|---|---|---|---|
| `st-wi-positions-01` | 02 | position 0–7 → slot, order in a slot, a placed and an unplaced outlet, a disabled entry, Author's Note slots with the note on | pass |
| `st-wi-keys-01` | 03 | whole words, case, a regex key, secondary logic, per-entry depth, the speaker name; Annex A "Word boundaries" and "Ties in insertion" | known (3): G-4, `мир` stops at match in rp-core |
| `st-wi-budget-01` | 04 | budget 250 with fixed costs; "Budget overflow"; "Budget order" in part | pass |
| `st-wi-recursion-01` | 05 | three levels of text recursion, the two recursion flags; "Ties in insertion" across passes | pass |
| `st-depth-sources-01` | 06 | one depth-1 system entry | pass |

**What a portable twin would give instead** (no twin files were written): 02 and 06 identical (02 would add a
`lore.unbound_anchor` for the unplaced outlet); 03 differs on `мир` and on the tie order (id order instead of reverse
activation); 04 depends on LS-56 (`[5,4,3,2]` if exempt costs are not charged, `[5,4,3]` if they are) and differs on
two Annex A rows at once; 05 depends on LS-18 (`[0,1,2,3,5]` if the lore buffer needs no `sources` entry, `[0,5]` if
it does) and differs on the tie order under either reading.

## E. The Preset §6.3 follow-up

MORS 01fa16b revised Preset §6.3 together with Lore 0.1: a named outlet the preset does not place is dropped (not
moved); the append slots join the card fields; the Author's Note slots ride the note. rp-core commit `1565a72`
implements it.

### E.1 What rp-core changed

- `src/mors/preset/types.ts`: the append slots and the Author's Note slots as their own lists, and a slot order for
  the transform batch.
- `src/mors/preset/assemble.ts`, in the lore step of §8.1:
  - an unplaced **named** outlet with entries is dropped and reported `lore.unbound_anchor` with `fallback: null`,
    whether or not a character anchor is placed (explicit in the text);
  - **Author's Note slots** never fall back and are never reported unbound. An explicit `lore` block naming one takes
    its entries (P63-4, reading A); otherwise they ride the `author_note` source: top text, the note, bottom text,
    joined by `"\n"`, empty parts left out (P63-2). The note gets no substitution; the entries get theirs. With the
    note left out they are dropped, with no diagnostic (P63-5, P63-6);
  - **append slots** never fall back: their text is appended to the card's personality or scenario after the
    field's name substitution, with `"\n\n"` between when the field is not blank after trimming, and alone otherwise
    (P63-7, P63-8, P63-10), before the `card.*` sources and roots read it;
  - ordinary anchors are unchanged (after, then before, then dropped).
- `src/mors/preset/case.ts`: `lore.anchors` accepts `personality_append` and `scenario_append`; `author_note` is a
  string or `null`; absent means `null`, the host leaves the note out (P63-5; the default was `""`).
- Tests: the two tests that pinned the old outlet fallback were rewritten; a new describe block covers outlets with
  and without a character anchor, the append slots over `"Kind."`, `""`, `"  "` and `"Kind.\n"`, a `when` that reads
  the appended scenario, single substitution, the Author's Note parts, `null`/absent/`""` notes and the explicit block.
  `vendor.test.ts` pins the new spec hash.

### E.2 Readings

| Id | Reading | Where |
|---|---|---|
| P63-2 | AN text parts top, note, bottom joined by `"\n"`, empty parts left out | `assemble.ts`, `assemble.test.ts` |
| P63-4 A | an explicit lore block naming an AN slot takes its entries | same |
| P63-5 | `author_note` `null` or absent = the host leaves the note out; the runner default is `null` | `case.ts`, `run-cli.test.ts` |
| P63-6 | no diagnostic when AN slot entries are dropped | `assemble.ts` |
| P63-7 | the separator before the append text is exactly `"\n\n"`; the field is not trimmed | `assemble.ts`, `assemble.test.ts` |
| P63-8 | a field of only whitespace counts as empty: the slot text replaces it | same |

P63-1, P63-3 and P63-10 are implemented as their proposals say (no double delivery, no unbound report for AN or
append slots, nothing substituted twice). P63-12 is left as it was: dropped entries are still transformed.

### E.3 Problems in the §6.3 text

**P63-1 [B]. The literal text delivers Author's Note slot entries twice.**
- *What.* `author_note_top` and `author_note_bottom` are still `LoreAnchor` members and not `named`, so §6.3 ¶2 makes
  them ordinary anchors that fall back to `after_character` when unplaced; ¶3 also delivers them with the
  `author_note` source. A block placing the anchor delivers them a third way. Lore §5.1 has the same problem (LS-92).
- *Where.* P§6, P§6.3 ¶1–3; Lore §5.1, §4.2.
- *Proposed (P§6.3 ¶2).* "Entries of an **ordinary** anchor (any `LoreAnchor` other than `named`, `author_note_top` and
  `author_note_bottom`) that is not placed are appended to …"; (Lore §5.1) "The append slots and the Author's Note
  slots never fall back (Preset §6.3)."

**P63-2 [M]. Where AN slot entries sit relative to the note, and the joiner.**
- *Proposed.* "The `author_note` source text is the `author_note_top` text, the Author's Note, and the
  `author_note_bottom` text, in that order, joined by `"\n"`, leaving out parts that are empty after trimming. Each
  slot's entries are joined as MORS Lore §5 says. The note itself gets no name substitution (6.4); the entries get
  theirs and the prompt transforms as lore text."

**P63-3 [M]. Whether an AN slot is ever unplaced, and whether `lore.unbound_anchor` applies.**
- *Proposed.* "Author's Note slot entries are part of the `author_note` source text and go wherever it goes; they are
  never unplaced."

**P63-4 [M]. A block that names an AN slot as a lore anchor.**
- *Proposed (A, non-breaking).* "A block that names an Author's Note slot as a lore anchor places its entries there
  instead; they are then not part of the `author_note` source. Either way they are delivered only while the host's
  Author's Note is in the prompt." (B, removing the two values from `LoreAnchor`, is cleaner but changes the schema.)

**P63-5 [M]. What "the host leaves the Author's Note out" means, and how a case says it.**
- *What.* A disabled note and an enabled note with empty text are different; the case format had only a string.
- *Proposed.* "The host states whether its Author's Note is in the prompt; when it is not, the `author_note` source is
  empty and the slot entries are dropped. A note in the prompt with empty text still carries its slot entries."
  (FORMAT) "`author_note`: the note's text, or `null` when the host leaves it out (default `null`)."

**P63-6 [m]. Is dropping AN slot entries reported?** *Proposed.* "…dropped (no diagnostic; a trace records them as
`dropped`)."

**P63-7 [m]. "Blank line".** A field ending in `"\n"` plus a blank line could gain one or two line breaks.
*Proposed.* "…the field, `"\n\n"`, and the slot's text (no trimming)."

**P63-8 [m]. "When the field is not empty" and whitespace.** *Proposed.* "…when the field is not empty after trimming
whitespace; otherwise the slot's text replaces it."

**P63-9 [m]. One blank line, or one per entry.** Preset reads as a blank line between entries; Lore §5 says the
slot's text. *Proposed.* "The text of the `personality_append` / `scenario_append` slot (its entries joined as MORS
Lore §5 says) is appended to …"

**P63-10 [m]. Order of name substitution and the append.** *Proposed.* "…appended to the card field after its name
substitution; the slot's text has had its own substitution and prompt transforms. Nothing is substituted twice."

**P63-11 [m]. Append slots when nothing reads the card field.** *Proposed.* "The append slots are never unplaced:
their text becomes part of the card field wherever the preset uses it." (Also LS-69.)

**P63-12 [m]. Prompt transforms on dropped entries.** The §15 records list text that never reached the prompt.
*Proposed.* "Entries that are dropped are not transformed."

**P63-13 [m]. "Anchors are the ones MORS Trace uses".** They are a subset (Trace `Anchor` has the append slots).
*Proposed.* "Anchors are a subset of the ones MORS Trace uses; the append slots and the Author's Note slots are
delivered through card fields and the `author_note` source."

### E.4 The two Preset cases

MORS `560d61b` on `tests-lore` adds `tests/preset/cases/wharf-lore-slots.case.json`,
`tests/preset/cases/wharf-note-off.case.json` and their preset `tests/preset/presets/wharf.json`, with
expectations derived from the text.

- `wharf-lore-slots-01`: the Author's Note in the prompt. `personality_append` entries follow the personality after a
  blank line, both substituted once; `scenario_append` entries fill an empty scenario, so `card.scenario != ''` is
  true and the scenario block is not `source_empty`; the named outlet `cellar`, which the preset does not place, is
  dropped and reported; an unplaced `prompt_top` falls back to `after_character`; the AN slot entries sit before and
  after the note and nowhere else.
- `wharf-note-off-01`: the same inputs with `author_note: null`: the AN slot entries are dropped, the note block is
  `source_empty`, and nothing else changes.
- Readings on both: `"\n\n"` with one separator for the whole slot (P63-7, P63-9, P63-10); AN slots not ordinary for
  the fallback (P63-1); `lore.unbound_anchor` for `prompt_top` and `cellar` only (P63-3); the note's parts and joiner
  (P63-2); `null` = left out (P63-5, on the second case).

Both pass in rp-core (`rp-core preset test`, and `test/mors-preset/conformance-cases.test.ts`, which also asserts
that they are present).

## F. Where things are

**MORS** (MORS-RP/mors), branch `tests-lore`, on `main` at `48777c2` (which has the merged tests-rev2 pull request and
Preset 0.1 revision 3). Nothing is pushed and the pull request is not opened yet.

| Commit | What |
|---|---|
| `1bd11bf` | Tests: propose `mors.lore.case` members needed by the first Lore cases (`tests/FORMAT.md`, section C) |
| `560d61b` | Tests: Preset §6.3 cases for the 01fa16b lore slots (the wharf files and the preset lines of `tests/README.md`) |
| `d92c901` | Tests: first Lore 0.1 cases, books and roll vectors (37 cases, 43 books, `roll-vectors.json`, `tests/lore/README.md`, the Lore section of `tests/README.md`) |
| `3ebdf89` | Tests: native SillyTavern lore snapshots from rp-core's captures (`tests/lore/native/**`, 11 files) |
| `105655c` | Tests: review fixes for the Lore 0.1 cases (section G) |

The link from `tests/lore/README.md` to the native README resolves only once `3ebdf89` is applied with `d92c901`.

**rp-core**, branch `mors-lore-0.1`:

| Commit | What |
|---|---|
| `1565a72` | the Preset §6.3 follow-up; vendoring by `path@commit`; the Lore spec and schema vendored from `01fa16b` |
| `c76721a` | the case adapter (`src/mors/lore/case.ts`), `test/mors-lore/cases.test.ts`, `tools/lore-case-run.ts` |
| `0241b7e` | vendor MORS `tests-lore` (Lore cases, native snapshots, §6.3 cases); the KNOWN and UNSUPPORTED lists |
| `e56966e` | these notes and the docs |
| this commit | review fixes (section G) |

**Vendoring.** `test/fixtures/mors/` mirrors MORS paths; `VENDOR.md` records each file's source commit and sha256.
138 files: 104 from `105655c` (`tests/lore/**`, `tests/FORMAT.md`, `tests/README.md` and the three wharf files), 31
from `ac777de` (the other `tests/preset` files, the Preset schema, Lantern, the licences) and 3 from `01fa16b` (the
Preset spec, the Lore spec, the Lore schema). `tools/vendor-mors.ts` lists `tests/lore/` and takes `--at
<path>@<sha>` for a listed path or any file or directory under one, the most specific winning.
`test/mors-preset/vendor.test.ts` re-hashes every file and pins the normative hashes with their commits.

**Running the cases.** `bun tools/lore-case-run.ts <case.json | directory>...` prints rp-core's result per case in the
expectation shape, or why it is unsupported or skipped, with the differences. `TMPDIR=$HOME/.cache bun test
test/mors-lore test/mors-preset` runs them all with the preset suite (1424 tests at `0241b7e`, 1451 after review).

## G. After review

Three reviews read the work after `e56966e`: one re-derived every portable expectation and roll by hand and by
script, one read the rp-core code, one checked these notes, the counts and the privacy rules. None found a high
severity problem or an expectation that the Lore text contradicts. What changed:

**MORS `105655c`** ("Tests: review fixes for the Lore 0.1 cases", re-vendored here):

- `requires` (proposed, LS-111) on every expected decision whose `via` or `reason` is policy-optional in T§1
  (`lore-tags-01`, `-namespace-01`, `-static-regex-01`, `-retrieval-01`, `-window-01`, `-greetings-01`,
  `-candidates-01`, `-filter-order-01`, `-unsupported-01`).
- `lore-probability-01`: the p 1 and p 0 entries now say `roll: null`, with `u: null` rows, as T§2 decides (LS-7).
- `lore-timers-swipe-01/02`: `bell` gets p 0.3 and a secondary key that is not in the current buffer, so its delivery
  in -01 checks that a sticky entry skips both step 4 and step 5 (before, a roll for it would have passed anyway).
  -02 is unchanged: `bell` is not a candidate there. A secondary key was used rather than `window.max_messages` so
  that -02's stop stays decided by step 3 alone and both cases keep running through rp-core.
- Three new cases: `lore-names-01` (the proposed `names`), `lore-scan-depth-01`, `lore-budget-fraction-01` (with
  the proposed `context`, LS-59). No portable case sets `author_note: false`: its outcome rests on LS-70 and LS-92;
  the adapter's handling has an inline test.
- `tests/FORMAT.md`: `requires`, `context`, the duplicate-ref rule (every entry with the ref is compared, as
  `lore-static-duplicate-01` needs), the `mors.lore.roll-cases` section (LS-109), and "fixtures in `lore/`".
- `matched_keys` readings in both boundary cases; four roll rows (the bell's would-be roll, the harbourmaster pair
  cited under LS-1); `tests/lore/README.md` now says why no case covers `budget_units` (LS-89); the native README's
  budget line names `st-wi-budget-01`'s 250.

**rp-core** (this commit):

- `src/mors/lore/case.ts`: regex patterns escape every unescaped `/` (a `//` was missed and the key silently became
  literal text); profile `keyword` runs without recursion, which removes the seven `passes` KNOWN entries; only
  `author_note` decides the Author's Note slots; a text the adapter cannot split into entry texts is an error, not a
  guess; two entries with the same text and different costs make the case unsupported; probabilities map without
  float noise; a book needs `path` or `inline`; the comparator skips `requires`-gated fields that rp-core's producer
  does not claim (`TRACE_CAPABILITIES`) and compares every entry with a duplicate ref; `findLoreCaseFiles` replaces
  two copies of a walk helper.
- `src/mors/preset/assemble.ts`: an append slot whose text is blank after trimming appends nothing (it used to add
  `"\n\n"`), as empty Author's Note parts are left out (P63-2); the exported `AuthorNoteSlot` type is used.
- `test/mors-lore/cases.test.ts`: `UNSUPPORTED` lists feature names that must appear in the adapter's reasons;
  `NATIVE_ST_POLICY` is imported; the `lore-bindings-01` reason names the §7 mapping row; inline tests for each
  adapter fix. `test/mors-lore/roll-vectors.test.ts` recomputes every roll row.
- These notes: the counts, the LS-1 example (now a pair a reader can check), the Annex A wording, LS-7, LS-59, LS-89,
  LS-109, LS-111, B.2, B.4, C, D and F.

**Not changed, with the reason:**

- The order of the MORS commits. `d92c901` alone links the native README that only `3ebdf89` adds, and `1bd11bf`
  has no Co-Authored-By line. Fixing either rewrites commits that rp-core's vendoring and these notes cite; the
  branch tip is consistent, and the lead may squash when opening the pull request.
- The personal name in the header of `docs/ARCHITECTURE.md` predates this branch, which only changed the revision
  number on that line.

## H. 2026-12-23: after the editors' rename and Preset revision 3

**The native snapshots were renamed** (MORS `ca59428`, after the pull request with these cases was merged as
`c1bb639`). The policy flagged in D.3 is now `native:sillybunny@3021edcae`, the folder `tests/lore/native/sillybunny/`
and the ids `sillybunny-*`: `st-wi-positions-01`, `st-wi-keys-01`, `st-wi-budget-01`, `st-wi-recursion-01` and
`st-depth-sources-01` in D.3 are now `sillybunny-wi-positions-01` and so on, with the same suffix. The CHANGELOG reserves
`native:sillytavern@<version>` for snapshots of SillyTavern itself. This file keeps the old names where it was
written; rp-core follows the new ones: it re-vendored the snapshots, its native-policy matcher is exactly
`native:sillybunny@3021edcae` (any other native policy, `native:sillytavern@…` included, is skipped), the `KNOWN` key
is `sillybunny-wi-keys-01`, and its own Trace `producer.policy` and its hand copy of the Trace worked example use the
same string. The five snapshots give the same
results as before (four pass, one differs only by G-4).

**Lore regex triggers now take two more rules.** §6.2 takes the rules of Preset `matches()` by reference (P§7.5,
P§10.4), and Preset revision 3 changed both: a `matches()` pattern may have no number above 1,000 in a braced
quantifier (P§7.5; transforms keep 1,000,000), and an unbounded quantifier on a group whose only content is a broad
atom (`(.)*`, `(?:[\s\S])+`) is a broad wildcard for rule 3 (P§10.4). So `/a{1001}/` and `/(.)*(.)*/` are now static
errors (3.1 `regex_pattern`) as Lore triggers. One consequence for the Lore text:

- *What.* §6.2 paraphrases the rules ("ECMAScript syntax evaluated with flag `u`, a portable pattern, no lookaround and
  no backreferences") and the paraphrase does not mention the 1,000 cap, so a reader of Lore alone misses it.
- *Where.* §6.2.
- *Why it matters.* A Lore implementer who reads only the paraphrase accepts `a{1001}`; the editors' answer to LS-40
  rests on the linear-time subset, which the cap is part of.
- *Proposed.* "… no lookaround, no backreferences and no number above 1,000 in a braced quantifier (P§7.5)". The open
  points of the Preset notes on these rules reach Lore too: the shape of a group-wrapped broad wildcard (rev3 notes
  P3-22), `u` escapes (P3-20, P3-21) and the product of nested counted repeats (rev3 notes, section B).

rp-core has no portable Lore evaluator (report only, section B), so nothing changes in code. Its lore engine already
refuses counts above 1,000 (its regex library does), but then matches the key as literal text
(`keys.regex_fallback_literal` in `docs/LORE-DEVIATIONS.md`) rather than skipping the trigger, and it applies no
rule 3; both fall under the §3.1 `regex_pattern` and §6.2 rows of section B.1. Details:
`feedback/preset-0.1-rev3-notes.md`, section E.
