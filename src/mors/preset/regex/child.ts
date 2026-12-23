// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The child-process side of the regex runner (MORS Preset 0.1 §10.4 time budget, §9.4 captures, §10.2–10.3, §14;
// lead's note D-275). Started by runner.ts with IPC; runs one job at a time, step by step, and sends each step's
// outcome as soon as it is known, so the parent knows which step was running if it has to kill this process. A step
// that ran longer than the per-step budget is reported `timed_out` and its output is discarded. A failing step is
// `too_large` (the output cap) or `error` with a `failure` (`compile`, `exception`), so the caller can tell
// `transform.timeout` from `transform.error` (TR6). Jobs are data only (patterns, flags, replacement parts); nothing
// received here is ever evaluated as code. The process exits when the parent goes away: on IPC disconnect between
// jobs, and through the watchdog thread (watchdog.ts) while a step is running.

import { join } from 'node:path';
import { executeStep, OutputTooLarge, StepCompileError, type ChildMessage, type ChildRequest, type StepOutcome } from './runner.ts';

new Worker(join(import.meta.dir, 'watchdog.ts')).unref();

const cache = new Map<string, RegExp>();

function send(msg: ChildMessage): void {
  process.send!(msg);
}

function runJob(req: ChildRequest): void {
  let text = req.text;
  req.steps.forEach((step, i) => {
    const t0 = performance.now();
    let outcome: Omit<StepOutcome, 'index' | 'id' | 'kind'>;
    try {
      const r = executeStep(step, text, cache);
      const ms = performance.now() - t0;
      if (ms > req.stepBudgetMs) outcome = { status: 'timed_out', ms };
      else {
        outcome = { status: 'ok', ms };
        if (r.text !== undefined) {
          outcome.text = r.text;
          outcome.replaced = r.replaced ?? 0;
          text = r.text;
        }
        if (r.matches) outcome.matches = r.matches;
      }
    } catch (e) {
      const ms = performance.now() - t0;
      const error = (e as Error).message;
      if (e instanceof OutputTooLarge) outcome = { status: 'too_large', ms, error };
      else outcome = { status: 'error', failure: e instanceof StepCompileError ? 'compile' : 'exception', ms, error };
    }
    send({ type: 'step', jobId: req.jobId, i, outcome });
  });
  send({ type: 'done', jobId: req.jobId });
}

process.on('message', (msg: ChildRequest) => {
  if (msg && msg.type === 'job') runJob(msg);
});
process.on('disconnect', () => process.exit(0));
send({ type: 'ready' });
