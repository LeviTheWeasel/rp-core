// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Diagnostics of the MORS Preset 0.1 module (spec §14, vendored at MORS c9710e5, revision 5; lead's note .notes/preset-v0-decisions.md D-271;
// rev2 items TR6 `transform.error`, ST10 `state.replay`; rev3 N-7.8-3 / W2-39: the normative `data` members; rev 5
// P4-2: `lore.unbound_anchor` slot and fallback). Every
// stage (load, Logic, assembly, state, transforms) reports through one collector, so a run's diagnostics come out in
// the order they were found. A diagnostic names the item it is about (block, option, capture, transform or variable
// id), a JSON pointer into the preset file, and for templates a source position.

/** Severity, as §14 gives it per code. */
export type MorsLevel = 'error' | 'warning' | 'info';

/** A position inside a template or expression string: 1-based line and column, 0-based UTF-16 offset. */
export type MorsPos = { line: number; col: number; offset: number };

export type MorsDiagnostic = {
  /** A §14 code (`logic.parse`, `capture.error`, …). Static checks the schema can't do are `preset.invalid` with `data.check`. */
  code: string;
  level: MorsLevel;
  /** One plain sentence. */
  message: string;
  /** The block, option, capture, transform or variable the diagnostic is about. */
  id?: string;
  /** JSON pointer into the preset document (RFC 6901), e.g. `/blocks/3/content`. */
  path?: string;
  /** Position inside the template or expression at `path`. */
  pos?: MorsPos;
  data?: Record<string, unknown>;
};

/** The level §14 gives each code. Diagnostics.add uses the level the caller passes, else this one, else `warning`. */
export const CODE_LEVELS: Readonly<Record<string, MorsLevel>> = {
  'preset.invalid': 'error',
  'preset.profiles': 'warning',
  'logic.parse': 'error',
  'logic.type': 'warning',
  'logic.limit': 'error',
  'option.invalid_selection': 'warning',
  'block.depth_without_history': 'warning',
  'lore.unbound_anchor': 'warning',
  'source.unknown_channel': 'info',
  'assembly.prefill_unsupported': 'warning',
  'budget.overflow': 'warning',
  'state.unsupported': 'warning',
  'state.level': 'warning',
  'state.replay': 'warning',
  'capture.error': 'error',
  'transform.timeout': 'warning',
  'transform.not_portable': 'warning',
  'transform.error': 'warning',
  foreign_template: 'warning',
  'import.connection_dropped': 'info',
};

/**
 * The normative `data` members of each code (§14 rev3, N-7.8-3 / W2-39): "conformance compares only them". Every
 * other member, and every member of a code not listed here, is informative. `lore.unbound_anchor` (§14 rev 5, P4-2):
 * "`data.slot` and `data.fallback` … at run, as MORS Lore §6.8 gives them"; the load form carries neither (its
 * informative `check` is all it has), so a case lists them on the run item only.
 */
export const NORMATIVE_DATA: Readonly<Record<string, readonly string[]>> = {
  'option.invalid_selection': ['reason'],
  'capture.error': ['capture', 'match', 'op', 'reason'],
  'logic.limit': ['limit'],
  'preset.invalid': ['check'],
  'lore.unbound_anchor': ['slot', 'fallback'],
};

/**
 * The normative `data` members whose `null` is a value (tests/FORMAT.md at MORS c7b9747, the null rule:
 * "`lore.unbound_anchor`'s `data.fallback`, Preset §14"): a listed null there is the value null and compares by JSON
 * equality, so an engine that leaves the member out differs.
 */
export const NULL_AS_VALUE_DATA: Readonly<Record<string, readonly string[]>> = {
  'lore.unbound_anchor': ['fallback'],
};

/**
 * Whether an actual diagnostic `data` matches an expected one on the normative members of `code` the expectation
 * lists (tests/FORMAT.md: each only when the expected item lists it); listed informative members are ignored. A
 * listed member that is null expects it absent (`same`, the caller's value equality), except a member of
 * NULL_AS_VALUE_DATA, which compares by `sameValue` (JSON equality, the member present) when the caller gives it.
 */
export function normativeDataDiffs(
  code: unknown,
  expected: unknown,
  actual: unknown,
  same: (a: unknown, b: unknown) => boolean,
  sameValue?: (a: unknown, b: unknown) => boolean,
): string[] {
  const members = typeof code === 'string' ? (NORMATIVE_DATA[code] ?? []) : [];
  const valued = typeof code === 'string' ? (NULL_AS_VALUE_DATA[code] ?? []) : [];
  const exp = typeof expected === 'object' && expected !== null && !Array.isArray(expected) ? (expected as Record<string, unknown>) : {};
  const act = typeof actual === 'object' && actual !== null && !Array.isArray(actual) ? (actual as Record<string, unknown>) : {};
  return members.filter((m) => Object.hasOwn(exp, m) && !(sameValue && valued.includes(m) ? sameValue(exp[m], act[m]) : same(exp[m], act[m])));
}

/** Collects diagnostics in the order they are found. */
export class Diagnostics {
  readonly list: MorsDiagnostic[] = [];

  /** Adds one; `level` defaults to the §14 level of `code` (else `warning`). */
  add(d: Omit<MorsDiagnostic, 'level'> & { level?: MorsLevel }): MorsDiagnostic {
    const full: MorsDiagnostic = { ...d, level: d.level ?? CODE_LEVELS[d.code] ?? 'warning' };
    this.list.push(full);
    return full;
  }

  /** True when any diagnostic so far is an error. */
  get hasErrors(): boolean {
    return this.list.some((d) => d.level === 'error');
  }
}
