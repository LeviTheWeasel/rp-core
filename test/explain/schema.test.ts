// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The vendored MORS Trace 0.2 schema (D-254, D-257): it is the upstream file byte for byte, the
// worked example validates against it, hand-made broken documents do not (the 0.2 rules included),
// and rp-core's producer object fits it. Since rev4 both come from test/fixtures/mors/ (vendored from MORS c7b9747,
// Trace 0.2 revision 5, schema unchanged since revision 4, through tools/vendor-mors.ts; the hand copies in test/fixtures/standards/ are gone), and the
// revision's eligibility reason `invalid` (T1) is in the vocabularies.
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LORE_DEVIATIONS, RETIRED_LORE_DEVIATIONS, traceProducer } from '../../src/explain/producer.ts';
import {
  TRACE_ANCHOR_NAMES,
  TRACE_DELIVERY_IN,
  TRACE_PLACEMENT_STATUSES,
  TRACE_RESULTS,
  TRACE_STAGE_REASONS,
  TRACE_STAGES,
  TRACE_TURN_STATUSES,
  TRACE_VERSION,
  TRACE_VIAS,
} from '../../src/explain/types.ts';
import { TRACE_SCHEMA_PATH, validateTrace } from './schema-helper.ts';

const EXAMPLE = join(import.meta.dir, '..', 'fixtures', 'mors', 'examples', 'trace', 'harbor-town.json');
/** Trace 0.2 revision 4, the hash the 2026-12-24 round-3 brief gives (also pinned in test/mors-preset/vendor.test.ts). */
const SCHEMA_SHA256 = 'f81debe663c7fdd0a474c8ccab4b9aa3287282dae7008ad0e2c7c9510f0658d6';

const example = (): Record<string, any> => JSON.parse(readFileSync(EXAMPLE, 'utf8')) as Record<string, any>;

describe('the vendored schema', () => {
  test('is the upstream file, unedited', () => {
    expect(createHash('sha256').update(readFileSync(TRACE_SCHEMA_PATH)).digest('hex')).toBe(SCHEMA_SHA256);
  });

  test('the worked example validates, and it is 0.2', () => {
    const d = example();
    expect(validateTrace(d)).toEqual([]);
    expect(d.version).toBe('0.2');
  });

  test('a top-level `$schema` string validates (revision 4); another unknown top-level member does not', () => {
    expect(validateTrace({ $schema: 'https://example.org/trace.json', ...example() })).toEqual([]);
    expect(validateTrace({ ...example(), $schema: 1 })).not.toEqual([]);
    expect(validateTrace({ ...example(), schema: 'x' })).not.toEqual([]);
  });

  test('an eligibility stop with reason invalid validates, with regex_errors and no pass (revision 2, T1)', () => {
    const d = example();
    d.turns[0].entries[9] = { ref: { binding: 'b0', entry: 'old_draft' }, result: 'stopped', stopped_at: 'eligibility', reason: 'invalid', regex_errors: ['lamp('] };
    expect(validateTrace(d)).toEqual([]);
    delete d.turns[0].entries[9].regex_errors;
    expect(validateTrace(d)).toEqual([]);
  });
});

describe("the TypeScript vocabularies are the schema's", () => {
  test('version, anchors, stages, reasons, vias, results, placement statuses, turn statuses, delivery places', () => {
    const schema = JSON.parse(readFileSync(TRACE_SCHEMA_PATH, 'utf8')) as Record<string, any>;
    const d = schema.$defs as Record<string, any>;
    expect(schema.properties.version.const).toBe(TRACE_VERSION);
    expect(d.Anchor.properties.anchor.enum).toEqual([...TRACE_ANCHOR_NAMES]);
    expect(d.Decision.properties.stopped_at.enum).toEqual([...TRACE_STAGES]);
    expect(d.Decision.properties.reason.enum).toEqual(Object.values(TRACE_STAGE_REASONS).flat());
    expect(d.Decision.properties.via.enum).toEqual([...TRACE_VIAS]);
    expect(d.Decision.properties.result.enum).toEqual([...TRACE_RESULTS]);
    expect([...d.Decision.properties.placement.properties.status.enum].sort()).toEqual([...TRACE_PLACEMENT_STATUSES].sort());
    expect(d.Turn.properties.status.enum).toEqual([...TRACE_TURN_STATUSES]);
    expect(d.Delivery.properties.in.enum).toEqual([...TRACE_DELIVERY_IN]);
  });
});

describe('invalid documents fail', () => {
  const broken: [string, (d: Record<string, any>) => void, RegExp][] = [
    ['wrong format', (d) => (d.format = 'lorebook-trace'), /\/format/],
    ['unknown top-level field', (d) => (d.extra = 1), /additional properties/],
    ['seed is not a decimal string', (d) => (d.run.seed = 'abc'), /\/run\/seed/],
    ['tokenizer method without a tokenizer', (d) => delete d.run.cost.tokenizer, /\/run\/cost/],
    ['stopped without a reason', (d) => delete d.turns[0].entries[0].reason, /\/turns\/0\/entries\/0/],
    ['delivered with a stopped_at', (d) => (d.turns[0].entries[1].stopped_at = 'match'), /\/turns\/0\/entries\/1/],
    ['delivered without via', (d) => delete d.turns[0].entries[1].via, /\/turns\/0\/entries\/1/],
    ['delivered without placement', (d) => delete d.turns[0].entries[1].placement, /\/turns\/0\/entries\/1/],
    ['a reason of another stage', (d) => (d.turns[0].entries[0].reason = 'chance'), /\/turns\/0\/entries\/0/],
    // Revision 2: `invalid` belongs to eligibility only.
    ['invalid at match', (d) => (d.turns[0].entries[0].reason = 'invalid'), /\/turns\/0\/entries\/0/],
    ['admission stop without cost', (d) => delete d.turns[0].entries[6].cost, /\/turns\/0\/entries\/6/],
    ['roll value of 1', (d) => (d.turns[0].entries[5].roll.value = 1), /\/roll\/value/],
    ['at_depth without depth', (d) => delete d.turns[0].deliveries[1].at.depth, /\/deliveries\/1\/at/],
    ['named anchor with an empty outlet', (d) => (d.turns[0].entries[4].placement.requested.outlet = ''), /\/outlet/],
    ['a delivery with no entries', (d) => (d.turns[0].deliveries[0].entries = []), /\/deliveries\/0\/entries/],
    ['deviation id with a capital letter', (d) => (d.producer.deviations = ['Placement.tie_order']), /\/producer\/deviations/],
    // 0.2 takes any lowercase algorithm and lowercase hex ('md5:abc' is valid now).
    ['a digest with an uppercase algorithm', (d) => (d.run.books[0].digest = 'MD5:abc'), /\/run\/books\/0\/digest/],
    ['a digest that is not hex', (d) => (d.run.books[0].digest = 'sha256:xyz'), /\/run\/books\/0\/digest/],
    // 0.2 rules.
    ['a replayed run without a seed', (d) => delete d.run.seed, /\/run/],
    ['an ok turn without a budget', (d) => delete d.turns[0].budget, /\/turns\/0/],
    ['an unavailable turn with entries', (d) => Object.assign(d.turns[0], { status: 'unavailable', diagnostics: [{ code: 'turn.unbuildable', severity: 'warning' }] }), /\/turns\/0\/entries/],
    ['an unavailable turn without diagnostics', (d) => {
        Object.assign(d.turns[0], { status: 'unavailable', entries: [], deliveries: [] });
        delete d.turns[0].diagnostics;
      }, /\/turns\/0: must have required property 'diagnostics'/],
    ['a match stop without pass', (d) => delete d.turns[0].entries[0].pass, /\/turns\/0\/entries\/0/],
    ['an eligibility stop with matched keys', (d) => (d.turns[0].entries[8].matched_keys = []), /\/turns\/0\/entries\/8/],
    ['a match stop with via', (d) => (d.turns[0].entries[0].via = 'key'), /\/turns\/0\/entries\/0/],
    ['delivered without placement.delivery', (d) => delete d.turns[0].entries[1].placement.delivery, /\/turns\/0\/entries\/1/],
    ['woken_by on a key activation', (d) => (d.turns[0].entries[1].woken_by = [{ binding: 'b0', entry: 'rain' }]), /\/turns\/0\/entries\/1/],
    ['an empty woken_by', (d) => Object.assign(d.turns[0].entries[1], { via: 'recursion', woken_by: [] }), /\/woken_by/],
    ['an empty filter', (d) => (d.run.filter = { refs: [] }), /\/run\/filter/],
    ['repeated placement.deliveries', (d) => (d.turns[0].entries[1].placement.deliveries = [0, 0]), /\/placement\/deliveries/],
    ['a delivery in neither message nor prefill', (d) => (d.turns[0].deliveries[0].in = 'tail'), /\/deliveries\/0\/in/],
    ['an empty anchor label', (d) => (d.turns[0].deliveries[0].at.label = ''), /\/deliveries\/0\/at\/label/],
    ['a cost scale of 0', (d) => (d.run.cost.scale = 0), /\/run\/cost\/scale/],
    ['a non-portable policy without native:', (d) => (d.producer.policy = 'sillytavern'), /\/producer\/policy/],
  ];
  for (const [name, breakIt, where] of broken) {
    test(name, () => {
      const d = example();
      breakIt(d);
      const errors = validateTrace(d);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.join('\n')).toMatch(where);
    });
  }
});

describe("rp-core's producer", () => {
  test('fits the schema in place of the example producer', () => {
    const d = example();
    d.producer = traceProducer();
    expect(validateTrace(d)).toEqual([]);
    expect(d.producer).toMatchObject({ name: 'rp-core', policy: 'native:sillybunny@3021edcae' });
    expect(d.producer.policy_notes).toBeUndefined();
    // The policy-optional values rp-core emits (D-258).
    expect(d.producer.capabilities).toEqual(['reason.delay', 'reason.routed', 'reason.regex_error', 'reason.budget_overflowed', 'via.regex']);
  });

  test('version is package.json version', () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dir, '..', '..', 'package.json'), 'utf8')) as { version: string };
    expect(traceProducer().version).toBe(pkg.version);
  });

  test('deviation ids are unique, well-formed and never both current and retired', () => {
    const current = LORE_DEVIATIONS.map((x) => x.id);
    const retired = RETIRED_LORE_DEVIATIONS.map((x) => x.id);
    expect(new Set([...current, ...retired]).size).toBe(current.length + retired.length);
    for (const id of [...current, ...retired]) expect(id).toMatch(/^[a-z0-9_]+(\.[a-z0-9_]+)*$/);
    expect(traceProducer().deviations).toEqual(current);
    // The brief's sample ids are fixed in rp-core (D-253): retired, never claimed.
    for (const id of ['placement.tie_order', 'budget.ignore_budget_text', 'timers.cooldown_start', 'timers.hidden_messages']) {
      expect(retired).toContain(id);
      expect(current).not.toContain(id);
    }
  });
});
