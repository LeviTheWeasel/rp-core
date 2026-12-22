// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The vendored trace v0 schema (D-254): it is the upstream file byte for byte, the worked example
// validates against it, hand-made broken documents do not, and rp-core's producer object fits it.
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LORE_DEVIATIONS, RETIRED_LORE_DEVIATIONS, traceProducer } from '../../src/explain/producer.ts';
import { TRACE_SCHEMA_PATH, validateTrace } from './schema-helper.ts';

const EXAMPLE = join(import.meta.dir, '..', 'fixtures', 'standards', 'trace-harbor-town.json');
const SCHEMA_SHA256 = '4a1653b2141d660f791585823e61fc8573ac49ac7c252f28d580c83ffa1ba7f4';

const example = (): Record<string, any> => JSON.parse(readFileSync(EXAMPLE, 'utf8')) as Record<string, any>;

describe('the vendored schema', () => {
  test('is the upstream file, unedited', () => {
    expect(createHash('sha256').update(readFileSync(TRACE_SCHEMA_PATH)).digest('hex')).toBe(SCHEMA_SHA256);
  });

  test('the worked example validates', () => {
    expect(validateTrace(example())).toEqual([]);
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
    ['admission stop without cost', (d) => delete d.turns[0].entries[6].cost, /\/turns\/0\/entries\/6/],
    ['roll value of 1', (d) => (d.turns[0].entries[5].roll.value = 1), /\/roll\/value/],
    ['at_depth without depth', (d) => delete d.turns[0].deliveries[1].at.depth, /\/deliveries\/1\/at/],
    ['named anchor with an empty outlet', (d) => (d.turns[0].entries[4].placement.requested.outlet = ''), /\/outlet/],
    ['a delivery with no entries', (d) => (d.turns[0].deliveries[0].entries = []), /\/deliveries\/0\/entries/],
    ['deviation id with a capital letter', (d) => (d.producer.deviations = ['Placement.tie_order']), /\/producer\/deviations/],
    ['a revision digest that is not sha256', (d) => (d.run.books[0].digest = 'md5:abc'), /\/run\/books\/0\/digest/],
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
    expect(d.producer).toMatchObject({ name: 'rp-core', policy: 'native:sillytavern@sillybunny-3021edcae' });
    expect(d.producer.policy_notes).toBeUndefined();
    expect(d.producer.capabilities).toBeUndefined();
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
