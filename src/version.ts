// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The package version, read from package.json at run time. `rp-core --version` and the trace
// producer (explain) both report it, so it lives in one place: a second reader could drift.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** package.json's `version`, or 'unknown' when the file is missing or has none (a stripped install). */
export function packageVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(join(import.meta.dir, '..', 'package.json'), 'utf8')) as { version?: unknown };
    return typeof pkg.version === 'string' ? pkg.version : 'unknown';
  } catch {
    return 'unknown';
  }
}
