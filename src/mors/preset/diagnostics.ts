// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Diagnostics of the MORS Preset 0.1 module (spec §14, MORS 7d8c3aa; lead's note .notes/preset-v0-decisions.md D-271;
// rev2 items TR6 `transform.error`, ST10 `state.replay`). Every stage (load, Logic, assembly, state, transforms)
// reports through one collector, so a run's diagnostics come out in the order they were found. A diagnostic names the
// item it is about (block, option, capture, transform or variable id), a JSON pointer into the preset file, and for
// templates a source position.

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
