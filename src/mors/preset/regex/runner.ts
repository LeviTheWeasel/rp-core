// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// ECMAScript regex under a time budget (MORS Preset 0.1 §10.4 "Engines MUST run every transform and capture under a
// time budget", §9.4 captures, §10.2–10.3 transform order and replacement, §14; lead's note D-275). A running JavaScriptCore
// regex cannot be interrupted in-process, and a worker's terminate() does not stop it either, so jobs run in one
// long-lived child process (child.ts, `Bun.spawn` of `process.execPath` with IPC): started lazily, one per process,
// unref'd while idle so it never keeps a CLI alive, killed with SIGKILL on a deadline and started again on the next
// job.
//
// A job is an ordered list of steps over one text: `replace` steps (a transform pipeline for one message and one
// effect: each step works on the previous step's output) and `match` steps (captures: every match with its indices
// and groups, always global; a match step reads the current text and does not change it). The parent arms a timer
// per step: `stepBudgetMs` plus a small slack for the report to arrive, re-armed each time a step reports. The child
// streams each step's outcome as it finishes and itself marks a step `timed_out` when that step alone ran longer
// than the per-step budget (its output is discarded, the text stays as it was). When the timer fires the parent
// kills the child; the steps already reported stand; the step that was running is `timed_out` at once if it had
// used a full step budget, and otherwise the remaining steps are re-run one by one, each under its own per-step
// deadline, to find the one that times out. A step's result is
// never used once its deadline passed (JavaScriptCore's hidden backtracking limit makes a runaway regex return a
// wrong "no match" after ~0.6 s, so a late answer is not trustworthy). A child that dies mid-job is handled the
// same way; a step that kills it twice is reported as `error`.
//
// Step statuses (TR6): `ok`; `timed_out` (over the budget); `too_large` (the output cap, `MAX_STEP_OUTPUT`: the size
// limit §10.4 lets an engine skip with `transform.timeout`); `error` with a `failure`: `compile` (the pattern or its
// flags don't compile), `exception` (the regex engine threw while matching), `exited` (the child died twice on this
// step) or `unavailable` (the runner could not run the job at all). Callers map `error` to `transform.error`
// (transforms) or `capture.error` (captures; a capture's `timed_out` too, never `transform.timeout`).
//
// No code crosses the process boundary: a replacement is data, a list of parts — author template text
// (interpreted here with the `$` rules), literal text (output tags and name tokens the caller evaluated per message)
// and the whole-match token. Replacement-token expansion, `expandTemplate`, is a pure function exported for the
// capture templates of §9.4 too.
//
// Measured on the development machine (Bun 1.4.4; see test/mors-preset/regex-runner.test.ts, which logs them):
// cold start of the child ≈ 5–7 ms, warm round trip of a one-step job ≈ 0.05 ms (p90 ≈ 0.1 ms), SIGKILL to exit
// 0.2–1.7 ms, `(a+)+$` on 30 characters under a 50 ms budget comes back `timed_out` in ≈ 50.3–50.9 ms, respawn plus
// the next job ≈ 6 ms. A parent that calls process.exit() kills a busy child at once (exit hook); a parent that dies
// any other way (a signal, SIGKILL included) is noticed by the child's watchdog thread (watchdog.ts) within
// ≈ 100 ms, and the child kills itself even in the middle of a regex.

import { join } from 'node:path';
import type { Subprocess } from 'bun';

/**
 * Default budget per step, in milliseconds: one transform on one message, or one capture's matching on one reply
 * (each capture has its own, §9.4 step 3, W2-18).
 */
export const DEFAULT_STEP_BUDGET_MS = 100;

/** One piece of a replacement: author template text, a literal, or the whole match (after `trim`). */
export type ReplacePart = { t: 'tpl'; s: string } | { t: 'lit'; s: string } | { t: 'match' };

/** A transform step: `String.prototype.replace` with `flags` (`g` replaces all) and a data replacement. */
export type ReplaceStep = {
  kind: 'replace';
  id?: string;
  pattern: string;
  flags: string;
  parts: ReplacePart[];
  /** Literal strings removed from the matched text before it is substituted for the whole-match tokens (§10.3). */
  trim?: string[];
};

/** A capture step: every non-overlapping match of the pattern in the current text (always global). */
export type MatchStep = { kind: 'match'; id?: string; pattern: string; flags: string };

export type RegexStep = ReplaceStep | MatchStep;

export type RegexJob = { text: string; steps: RegexStep[]; stepBudgetMs?: number };

/** One match. Offsets are UTF-16 code units; unmatched groups are null; `groups` is null without named groups. */
export type RegexMatch = {
  index: number;
  end: number;
  match: string;
  captures: Array<string | null>;
  groups: Record<string, string | null> | null;
};

export type StepStatus = 'ok' | 'timed_out' | 'too_large' | 'error';

/** Why a step is `error` (TR6). */
export type StepFailure = 'compile' | 'exception' | 'exited' | 'unavailable';

export type StepOutcome = {
  index: number;
  id?: string;
  kind: RegexStep['kind'];
  status: StepStatus;
  /** Time the step ran (child-measured; parent-observed for a step that was killed). */
  ms: number;
  /** replace, ok: the text after this step. */
  text?: string;
  /** replace, ok: how many matches were replaced. */
  replaced?: number;
  /** match, ok: the matches. */
  matches?: RegexMatch[];
  /** error, too_large: why, in words. */
  error?: string;
  /** error: what kind of failure it was. */
  failure?: StepFailure;
  /** The outcome comes from the step-by-step re-run after a kill. */
  rerun?: boolean;
};

export type JobResult = {
  /** The text after every replace step that completed in time. */
  text: string;
  steps: StepOutcome[];
  /** Wall time of the job in the parent, queueing excluded. */
  ms: number;
  /** Some step timed out. */
  timedOut: boolean;
  /** How many times the child was killed or died during this job. */
  kills: number;
};

// ---------------------------------------------------------------------------------------------------------------
// Pure part: template expansion and one step (run by child.ts, usable in-process by tests)

export type TemplateDialect = 'transform' | 'capture';

export type MatchView = {
  /** The whole match (transforms: after `trim`). */
  match: string;
  /** Groups 1…n; undefined for a group that did not participate. */
  captures: ReadonlyArray<string | null | undefined>;
  /** Named groups, or undefined when the pattern has none. */
  groups: Readonly<Record<string, string | null | undefined>> | undefined;
};

const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9';

/**
 * Expands `$` tokens in author template text. Both dialects follow the ECMAScript GetSubstitution rules for
 * `$$` and `$1`…`$99` (a two-digit reference above the group count is a one-digit reference plus a digit; a
 * reference to a group that does not exist stays literal), and read index 0 (`$0`, also `$00`) as the whole match.
 * - `transform`: `$&` is the whole match; `$<name>` follows ECMAScript (no named groups → literal `$<`; unknown name
 *   → ""); `` $` `` and `$'` are not MORS tokens and stay literal.
 * - `capture` (§9.4 capture templates): only `$0`…`$99`, `$<name>` (unknown or no named groups → ""), `$$`.
 */
export function expandTemplate(tpl: string, m: MatchView, dialect: TemplateDialect): string {
  if (!tpl.includes('$')) return tpl;
  const n = m.captures.length;
  let out = '';
  let i = 0;
  while (i < tpl.length) {
    const c = tpl[i]!;
    if (c !== '$' || i + 1 >= tpl.length) {
      out += c;
      i++;
      continue;
    }
    const d = tpl[i + 1]!;
    if (d === '$') {
      out += '$';
      i += 2;
    } else if (d === '&' && dialect === 'transform') {
      out += m.match;
      i += 2;
    } else if (isDigit(d)) {
      let count = isDigit(tpl[i + 2]) ? 2 : 1;
      let index = Number(tpl.slice(i + 1, i + 1 + count));
      if (count === 2 && index > n) {
        count = 1;
        index = Number(d);
      }
      if (index >= 1 && index <= n) out += m.captures[index - 1] ?? '';
      else if (index === 0) out += m.match;
      else out += tpl.slice(i, i + 1 + count);
      i += 1 + count;
    } else if (d === '<') {
      if (dialect === 'transform' && m.groups === undefined) {
        out += '$<';
        i += 2;
        continue;
      }
      const close = tpl.indexOf('>', i + 2);
      if (close < 0) {
        out += '$<';
        i += 2;
        continue;
      }
      const name = tpl.slice(i + 2, close);
      const g = m.groups;
      out += g !== undefined && Object.hasOwn(g, name) ? (g[name] ?? '') : '';
      i = close + 1;
    } else {
      out += '$';
      i++;
    }
  }
  return out;
}

/** Removes every occurrence of each `trim` string, in order. */
export function applyTrim(match: string, trim: readonly string[] | undefined): string {
  if (!trim) return match;
  let m = match;
  for (const t of trim) if (t) m = m.split(t).join('');
  return m;
}

const ALLOWED_FLAGS: Readonly<Record<RegexStep['kind'], string>> = { replace: 'gimsu', match: 'imsu' };

/** Compiles a step's pattern; refuses flags outside the step's set (y, d, v are never allowed). */
export function compileStep(step: RegexStep, cache?: Map<string, RegExp>): RegExp {
  let flags = step.flags;
  const allowed = ALLOWED_FLAGS[step.kind];
  for (const f of flags) {
    if (!allowed.includes(f) && !(step.kind === 'match' && f === 'g')) throw new Error(`flag "${f}" is not allowed`);
  }
  if (step.kind === 'match' && !flags.includes('g')) flags += 'g';
  const key = `${flags}/${step.pattern}`;
  const hit = cache?.get(key);
  if (hit) {
    hit.lastIndex = 0;
    return hit;
  }
  const re = new RegExp(step.pattern, flags);
  if (cache) {
    if (cache.size >= 256) cache.delete(cache.keys().next().value!);
    cache.set(key, re);
  }
  return re;
}

/**
 * The most UTF-16 units a replace step may output (rp-core reading; the spec sets no bound): 1 Mi, or the input's
 * length when that is longer. A step that would grow its text past it fails (`error`, its output discarded), so a
 * chain of amplifying patterns (`(?:)` → ten characters, six times) cannot blow a message up to megabytes.
 */
export const MAX_STEP_OUTPUT = 1 << 20;

/** Thrown by `executeStep` when a replace step's output would pass `MAX_STEP_OUTPUT` (status `too_large`). */
export class OutputTooLarge extends Error {
  override readonly name = 'OutputTooLarge';
}

/** Thrown by `executeStep` when the step's pattern or flags don't compile (status `error`, failure `compile`). */
export class StepCompileError extends Error {
  override readonly name = 'StepCompileError';
}

/**
 * Runs one step on `text` in this process. Throws `StepCompileError` on a compile error, `OutputTooLarge` when the
 * output would pass the cap, and whatever the regex engine throws while matching.
 */
export function executeStep(step: RegexStep, text: string, cache?: Map<string, RegExp>): { text?: string; replaced?: number; matches?: RegexMatch[] } {
  let re: RegExp;
  try {
    re = compileStep(step, cache);
  } catch (e) {
    throw new StepCompileError((e as Error).message);
  }
  if (step.kind === 'match') {
    const matches: RegexMatch[] = [];
    for (const m of text.matchAll(re)) {
      const groups = m.groups ? Object.fromEntries(Object.entries(m.groups).map(([k, v]) => [k, v ?? null])) : null;
      matches.push({ index: m.index, end: m.index + m[0].length, match: m[0], captures: m.slice(1).map((v) => v ?? null), groups });
    }
    return { matches };
  }
  let replaced = 0;
  const parts = step.parts;
  const limit = Math.max(MAX_STEP_OUTPUT, text.length);
  let size = text.length;
  const out = text.replace(re, (...args: unknown[]) => {
    replaced++;
    let k = args.length - 1;
    let groups: Record<string, string | undefined> | undefined;
    if (typeof args[k] !== 'string') {
      groups = args[k] as Record<string, string | undefined>;
      k--;
    }
    // args: match, p1…pn, offset, string[, groups]
    const captures = args.slice(1, k - 1) as Array<string | undefined>;
    const match = applyTrim(args[0] as string, step.trim);
    const view: MatchView = { match, captures, groups };
    let s = '';
    for (const p of parts) s += p.t === 'lit' ? p.s : p.t === 'match' ? match : expandTemplate(p.s, view, 'transform');
    size += s.length - (args[0] as string).length;
    if (size > limit) throw new OutputTooLarge(`the output would be longer than ${limit} characters`);
    return s;
  });
  return { text: out, replaced };
}

// ---------------------------------------------------------------------------------------------------------------
// The protocol between runner and child

export type ChildRequest = { type: 'job'; jobId: number; text: string; steps: RegexStep[]; stepBudgetMs: number };

export type ChildMessage =
  | { type: 'ready' }
  | { type: 'step'; jobId: number; i: number; outcome: Omit<StepOutcome, 'index' | 'id' | 'kind'> }
  | { type: 'done'; jobId: number };

// ---------------------------------------------------------------------------------------------------------------
// The parent side

// A file path, not a URL's pathname: a checkout path with a space or non-ASCII letters must not be percent-encoded.
const CHILD_PATH = join(import.meta.dir, 'child.ts');

/** The largest delay a timer takes (a larger one fires at once). */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * Slack added to the per-step budget before the parent kills the child: the step's outcome needs an IPC message to
 * arrive, and a step that finished in time must not be killed on the way. The child itself reports a step that ran
 * longer than the budget as timed out, so the slack never lets a slow step's result through.
 */
const KILL_SLACK_MS = 20;

/** Children alive in this process; killed when the process exits so a busy one is never left running. */
const live = new Set<Subprocess>();
let exitHook = false;
function track(p: Subprocess): void {
  live.add(p);
  if (exitHook) return;
  exitHook = true;
  process.on('exit', () => {
    for (const c of live) {
      try {
        c.kill(9);
      } catch {
        // already gone
      }
    }
  });
}

/** How long the child may take to start before the job fails (not a regex budget). */
const START_TIMEOUT_MS = 15_000;

type Attempt = {
  /** Outcomes the child reported, in step order (a prefix of the steps sent). */
  got: Array<Omit<StepOutcome, 'index' | 'id' | 'kind'>>;
  finished: boolean;
  cause?: 'timeout' | 'exit';
  /** For an unfinished attempt: how long the step that was running had run. */
  runningMs: number;
};

type Pending = {
  jobId: number;
  onStep: (i: number, o: Omit<StepOutcome, 'index' | 'id' | 'kind'>) => void;
  onDone: () => void;
  onExit: () => void;
};

export type RegexRunnerOptions = { stepBudgetMs?: number };

export type RegexRunnerStats = { spawns: number; kills: number; jobs: number };

/** Runs regex jobs in a child process under a per-step time budget. Jobs run one at a time, in call order. */
export class RegexRunner {
  readonly stepBudgetMs: number;
  private proc: Subprocess | undefined;
  private gen = 0;
  private ready: Promise<void> | undefined;
  private readyResolve: (() => void) | undefined;
  private readyReject: ((e: Error) => void) | undefined;
  private pending: Pending | undefined;
  private jobSeq = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private closed = false;
  private readonly counters: RegexRunnerStats = { spawns: 0, kills: 0, jobs: 0 };

  constructor(opts: RegexRunnerOptions = {}) {
    this.stepBudgetMs = opts.stepBudgetMs ?? DEFAULT_STEP_BUDGET_MS;
  }

  /** Process id of the current child, if one is running (for tests and diagnostics). */
  get pid(): number | undefined {
    return this.proc?.pid;
  }

  stats(): RegexRunnerStats {
    return { ...this.counters };
  }

  /** Runs one job. Never rejects for a regex problem: those are step outcomes. */
  run(job: RegexJob): Promise<JobResult> {
    if (this.closed) return Promise.reject(new Error('the regex runner is closed'));
    const p = this.chain.then(() => this.exec(job));
    this.chain = p.catch(() => undefined);
    return p;
  }

  /** Kills the child; later jobs are refused. */
  close(): void {
    this.closed = true;
    this.kill();
  }

  /** Kills the child now (it is started again by the next job). */
  kill(): void {
    const p = this.proc;
    if (!p) return;
    this.proc = undefined;
    this.ready = undefined;
    this.gen++;
    try {
      p.kill(9);
    } catch {
      // already gone
    }
    p.unref();
  }

  private ensureChild(): Promise<void> {
    if (this.proc && this.ready) return this.ready;
    const gen = ++this.gen;
    this.counters.spawns++;
    this.ready = new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => {
        this.readyResolve = this.readyReject = undefined;
        if (gen === this.gen) this.kill();
        reject(new Error('the regex child process did not start'));
      }, START_TIMEOUT_MS);
      this.readyResolve = () => {
        clearTimeout(t);
        this.readyResolve = this.readyReject = undefined;
        resolve();
      };
      this.readyReject = (e) => {
        clearTimeout(t);
        this.readyResolve = this.readyReject = undefined;
        reject(e);
      };
    });
    this.proc = Bun.spawn([process.execPath, CHILD_PATH], {
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, RP_CORE_REGEX_PARENT: String(process.pid) },
      serialization: 'advanced',
      ipc: (msg: ChildMessage) => this.onMessage(gen, msg),
      onExit: () => this.onExit(gen),
    });
    const proc = this.proc;
    track(proc);
    void proc.exited.then(() => live.delete(proc));
    // Referenced while a job waits on it, unreferenced while idle.
    proc.ref();
    return this.ready;
  }

  private onMessage(gen: number, msg: ChildMessage): void {
    if (gen !== this.gen) return;
    if (msg.type === 'ready') {
      this.readyResolve?.();
      return;
    }
    const p = this.pending;
    if (!p || msg.jobId !== p.jobId) return;
    if (msg.type === 'step') p.onStep(msg.i, msg.outcome);
    else if (msg.type === 'done') p.onDone();
  }

  private onExit(gen: number): void {
    if (gen !== this.gen) return;
    // The child died on its own.
    this.proc = undefined;
    this.ready = undefined;
    this.gen++;
    this.readyReject?.(new Error('the regex child process exited before it was ready'));
    this.pending?.onExit();
  }

  /**
   * Sends `steps` over `text` and waits for the outcomes, the deadline or the child's death. The deadline is per
   * step: the timer is armed for the first step and re-armed each time a step reports, so no step runs much longer
   * than `budget` (plus a small slack for the report to arrive) whatever the number of steps.
   */
  private async attempt(text: string, steps: RegexStep[], budget: number): Promise<Attempt> {
    await this.ensureChild();
    const proc = this.proc!;
    proc.ref();
    const jobId = ++this.jobSeq;
    return new Promise<Attempt>((resolve) => {
      const got: Attempt['got'] = [];
      let lastAt = performance.now();
      let settled = false;
      const finish = (a: Omit<Attempt, 'got'>) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.pending = undefined;
        this.proc?.unref();
        resolve({ got, ...a });
      };
      const onDeadline = () => {
        const runningMs = performance.now() - lastAt;
        this.counters.kills++;
        this.kill();
        finish({ finished: false, cause: 'timeout', runningMs });
      };
      const stepDelay = Math.min(budget + KILL_SLACK_MS, MAX_TIMER_MS);
      let timer = setTimeout(onDeadline, stepDelay);
      this.pending = {
        jobId,
        onStep: (_i, o) => {
          got.push(o);
          lastAt = performance.now();
          clearTimeout(timer);
          if (got.length < steps.length) timer = setTimeout(onDeadline, stepDelay);
        },
        onDone: () => finish({ finished: true, runningMs: 0 }),
        onExit: () => {
          this.counters.kills++;
          finish({ finished: false, cause: 'exit', runningMs: performance.now() - lastAt });
        },
      };
      const req: ChildRequest = { type: 'job', jobId, text, steps, stepBudgetMs: budget };
      try {
        proc.send(req);
      } catch {
        this.counters.kills++;
        this.kill();
        finish({ finished: false, cause: 'exit', runningMs: 0 });
      }
    });
  }

  private async exec(job: RegexJob): Promise<JobResult> {
    this.counters.jobs++;
    const budget = job.stepBudgetMs ?? this.stepBudgetMs;
    const t0 = performance.now();
    const steps = job.steps;
    const out: StepOutcome[] = [];
    let text = job.text;
    let kills = 0;
    const record = (i: number, o: Omit<StepOutcome, 'index' | 'id' | 'kind'>, rerun: boolean) => {
      const step = steps[i]!;
      const full: StepOutcome = { index: i, kind: step.kind, ...o };
      if (step.id !== undefined) full.id = step.id;
      if (rerun) full.rerun = true;
      if (full.status === 'ok' && step.kind === 'replace' && full.text !== undefined) text = full.text;
      out.push(full);
    };
    if (steps.length > 0) {
      const first = await this.attempt(text, steps, budget);
      first.got.forEach((o, i) => record(i, o, false));
      let i = first.got.length;
      if (!first.finished) {
        kills++;
        if (first.cause === 'timeout' && first.runningMs >= budget && i < steps.length) {
          record(i, { status: 'timed_out', ms: first.runningMs }, false);
          i++;
        }
        // The rest, one step per attempt, each under its own deadline.
        for (; i < steps.length; i++) {
          let a = await this.attempt(text, [steps[i]!], budget);
          if (!a.finished && a.cause === 'exit') {
            kills++;
            a = await this.attempt(text, [steps[i]!], budget);
          }
          if (a.finished && a.got[0]) record(i, a.got[0], true);
          else if (!a.finished && a.cause === 'timeout') {
            kills++;
            record(i, { status: 'timed_out', ms: a.runningMs }, true);
          } else {
            if (!a.finished) kills++;
            record(i, { status: 'error', failure: 'exited', ms: a.runningMs, error: 'the regex child process exited while running this step' }, true);
          }
        }
      }
    }
    return { text, steps: out, ms: performance.now() - t0, timedOut: out.some((o) => o.status === 'timed_out'), kills };
  }
}

/**
 * Runs a job and never rejects: when the runner itself fails (the child process cannot start, the runner is
 * closed), every step comes back `error` (failure `unavailable`) with the reason, the text unchanged, so callers
 * report per-step outcomes.
 */
export async function runJobSafely(run: (job: RegexJob) => Promise<JobResult>, job: RegexJob): Promise<JobResult> {
  try {
    return await run(job);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    const steps: StepOutcome[] = job.steps.map((st, index) => ({ index, kind: st.kind, status: 'error', failure: 'unavailable', ms: 0, error, ...(st.id !== undefined ? { id: st.id } : {}) }));
    return { text: job.text, steps, ms: 0, timedOut: false, kills: 0 };
  }
}

let shared: RegexRunner | undefined;

/** The process-wide runner (one child per process), created on first use. */
export function regexRunner(): RegexRunner {
  if (!shared) shared = new RegexRunner();
  return shared;
}
