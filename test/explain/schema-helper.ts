// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Trace v0 schema validation for tests (D-254). The schema is vendored byte-identical under
// test/fixtures/standards/ (its licence is decided upstream, so it carries no header and src/ never
// imports it). ajv's draft 2020-12 build, strict mode off: the schema's `if/then` blocks name no
// `type`, which strict mode rejects although they are valid JSON Schema.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020';

export const TRACE_SCHEMA_PATH = join(import.meta.dir, '..', 'fixtures', 'standards', 'trace-v0.schema.json');

let compiled: ValidateFunction | undefined;

function validator(): ValidateFunction {
  if (!compiled) {
    const ajv = new Ajv2020({ strict: false, allErrors: true });
    compiled = ajv.compile(JSON.parse(readFileSync(TRACE_SCHEMA_PATH, 'utf8')) as object);
  }
  return compiled;
}

/** The schema errors of `doc`, as "path: message" lines; [] when it validates. */
export function validateTrace(doc: unknown): string[] {
  const validate = validator();
  if (validate(doc)) return [];
  return (validate.errors ?? []).map((e: ErrorObject) => `${e.instancePath || '/'}: ${e.message ?? e.keyword}`);
}
