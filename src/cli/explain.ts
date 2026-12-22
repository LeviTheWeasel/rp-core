// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core explain` (D-245, D-252, D-265): for every entry of every bound lorebook on every requested
// turn, whether it reached the model and, if not, where and why it stopped, as a MORS Trace 0.2
// document (--json) or as the human views of src/explain/report (the book report, the turn view, the
// entry view, the timeline). Three modes, decided by what is given:
// - a session (recorded, D-250): its past answers rebuilt read-only from the journal (no lock, no
//   recovery, no write), so it works while a chat or the TUI holds the session;
// - --card with --chat (replayed, D-251): a SillyTavern chat (or a RoleCall story export) replayed
//   over the card, books, persona and preset files, all read without writing under the home;
// - --report <trace.json> (D-265 item 8): a saved 0.2 trace, narrowed and shown, with no engine.
// The human views are rendered from the trace document alone, so --report on a saved --json prints
// what the live run printed.
//
// Output contract, as for preview: stdout carries the product (the canonical JSON document and a
// newline, or the human view and a newline); notices and skipped answers go to stderr. A refusal exits
// 5 with {"type":"refusal","code","message"} as the last stderr line; with --json, stdout also gets
// {"ok":false,"code","message"} as preview prints it. Every string is scrubbed of the secrets this
// process knows, as preview's output is. Entry text only with --with-text (D-252 privacy).

import { Refusal, type RefusalCode } from '../engine/api.ts';
import { systemTimeZone } from '../engine/system.ts';
import { canonicalTrace } from '../explain/canonical.ts';
import { hasEntry, redactTrace, refLabel, selectEntry, withoutTitles } from '../explain/output.ts';
import { readTraceFile } from '../explain/read-trace.ts';
import { isOk, render, resolveWidth, type RenderOptions } from '../explain/report/index.ts';
import {
  FIRST_TURN_CODES,
  explainRecorded,
  explainReplayed,
  readRecordedSession,
  readReplayInputs,
  type ExplainCtx,
  type ExplainOutcome,
} from '../explain/replay.ts';
import type { TraceDocument, TraceRef, TraceTurn } from '../explain/types.ts';
import { defaultCounter } from '../prompt/tokens.ts';
import type { Io } from './io.ts';
import { EXIT } from './oneshot.ts';
import { resolveMessageId } from './repl-journal.ts';
import { redactor, type Runtime } from './runtime.ts';

/** The flags of one call, checked for syntax by main.ts; the mode is decided here (a refusal, exit 5). */
export interface ExplainArgs {
  home: string;
  /** The positional: a session id (session mode). */
  sessionId?: string;
  /** --report: a saved trace file (report mode). */
  report?: string;
  /** --card (file mode). */
  card?: string;
  /** --lore, every value in order (file mode). */
  lore: string[];
  persona?: string;
  preset?: string;
  chat?: string;
  /** --source-engine (file mode): the engine that wrote the chat, for run.source (D-262). */
  sourceEngine?: string;
  /**
   * --turn as typed: a message id prefix (session mode, hex), a path index (file mode, digits) or a
   * turn.index of the saved trace (report mode, digits).
   */
  turn?: string;
  all: boolean;
  /** --last N: the newest N answers (implies --all; main.ts refuses it with --turn). */
  last?: number;
  entry?: TraceRef;
  /** --seed as a u64 (file mode). */
  seed?: bigint;
  /** --window (file mode). */
  window?: number;
  /** --provider was given (session mode only: the narrator's connection for the rebuild). */
  provider: boolean;
  /** --provider record:<file> was given: refused (no call is made, so there is nothing to record). */
  providerRecord?: boolean;
  json: boolean;
  withText: boolean;
  /** false with --no-titles: run.includes_titles false, and the views hide keys, groups and outlets too. */
  titles: boolean;
  /** --timeline (a human view of several answers; main.ts refuses it with --json or one turn). */
  timeline: boolean;
  /** --ids (human views). */
  ids: boolean;
  /** --changes all (the book report's CHANGES in full). */
  changesAll: boolean;
  /** stdout's terminal width, when stdout is a terminal (the views' width after COLUMNS). */
  columns?: number;
  /** Colour the human views (stdout is a terminal and NO_COLOR is unset; main.ts decides). */
  color: boolean;
  io: Io;
  rt: Runtime;
  env: Record<string, string | undefined>;
}

type Failure = { code: RefusalCode | Extract<ExplainOutcome, { ok: false }>['code']; message: string };
type Mode = 'session' | 'file' | 'report';

/** The read-only context a recorded rebuild runs in: the runtime's connections, the engine's zone and counter. */
export function explainCtxOf(rt: Runtime): ExplainCtx {
  return {
    home: rt.home,
    connections: rt.connections,
    ...(rt.provider ? { providerOverride: rt.provider } : {}),
    // The same defaults Engine.open takes when given none, so explain counts and dates as a turn did.
    timeZone: systemTimeZone(),
    counter: defaultCounter(),
  };
}

/** The flags of `names` that were given, by their names. */
const given = (pairs: readonly [string, boolean][]): string[] => pairs.filter(([, on]) => on).map(([n]) => n);
const isAre = (flags: readonly string[]): string => `${flags.join(', ')} ${flags.length === 1 ? 'is' : 'are'}`;

/** Which mode the given flags ask for, or why they ask for none (invalid_params). */
function modeOf(a: ExplainArgs): { mode: Mode } | Failure {
  const session = a.sessionId !== undefined;
  const file = a.card !== undefined;
  const report = a.report !== undefined;
  if ([session, file, report].filter(Boolean).length > 1) {
    return {
      code: 'invalid_params',
      message: report
        ? 'give one of a session, --card or --report: --report shows a saved trace, a session or --card makes one'
        : 'give a session or --card, not both: a session explains its own answers, --card replays a chat file',
    };
  }
  if (!session && !file && !report) {
    return { code: 'invalid_params', message: 'which chat? give a session id, or --card <file> with --chat <st-chat.jsonl>, or --report <trace.json>' };
  }
  const fileFlags: [string, boolean][] = [
    ['--lore', a.lore.length > 0],
    ['--persona', a.persona !== undefined],
    ['--preset', a.preset !== undefined],
    ['--chat', a.chat !== undefined],
    ['--seed', a.seed !== undefined],
    ['--window', a.window !== undefined],
    ['--source-engine', a.sourceEngine !== undefined],
  ];
  if (report) {
    const engineOnly = given([...fileFlags, ['--provider', a.provider]]);
    if (engineOnly.length > 0) return { code: 'invalid_params', message: `${isAre(engineOnly)} for making a trace; --report shows the saved one as it is` };
    if (a.turn !== undefined && !/^[0-9]{1,9}$/.test(a.turn)) {
      return { code: 'invalid_params', message: `--turn takes a turn's index in the trace (as the trace numbers it) with --report, got ${JSON.stringify(a.turn)}` };
    }
    return { mode: 'report' };
  }
  if (session) {
    const fileOnly = given(fileFlags);
    if (fileOnly.length > 0) {
      return { code: 'invalid_params', message: `${isAre(fileOnly)} for file mode (--card); a session reads its own books, persona and preset` };
    }
    if (a.providerRecord) {
      return { code: 'invalid_params', message: '--provider record: has nothing to record: explain makes no model call; use script:<file> or replay:<file>, or no --provider' };
    }
    if (a.turn !== undefined && !/^[0-9a-f]+$/i.test(a.turn)) {
      return { code: 'invalid_params', message: `--turn takes a message id (hex) for a session, got ${JSON.stringify(a.turn)}` };
    }
    return { mode: 'session' };
  }
  if (a.chat === undefined) return { code: 'invalid_params', message: '--card needs --chat <st-chat.jsonl>: the chat to replay' };
  if (a.provider) return { code: 'invalid_params', message: '--provider is for a session; file mode calls no model and needs no connection' };
  if (a.turn !== undefined && !/^[0-9]{1,9}$/.test(a.turn)) {
    return { code: 'invalid_params', message: `--turn takes the position of an answer in the chat (0, 1, 2, …) with --card, got ${JSON.stringify(a.turn)}` };
  }
  return { mode: 'file' };
}

/** A refusal as preview reports one: JSON on stdout with --json, words on stderr, the refusal line last. */
function refuse(a: ExplainArgs, f: Failure, redact: (text: string) => string): number {
  const message = redact(f.message);
  if (a.json) a.io.out.write(`${JSON.stringify({ ok: false, code: f.code, message })}\n`);
  else a.io.err.write(`rp-core: ${message}\n`);
  a.io.err.write(`${JSON.stringify({ type: 'refusal', code: f.code, message })}\n`);
  return EXIT.refused;
}

/** Every answer of the run, not one: --all, --last, or --entry without --turn (D-265: --entry implies --all). */
const several = (a: ExplainArgs): boolean => a.all || a.last !== undefined || (a.entry !== undefined && a.turn === undefined);

/** Which human view the flags ask for (D-265 item 1). */
export function viewOf(a: Pick<ExplainArgs, 'all' | 'last' | 'entry' | 'turn'>): 'report' | 'turn' | 'entry' {
  if (a.entry !== undefined) return 'entry';
  return a.all || a.last !== undefined ? 'report' : 'turn';
}

/** Run the engine mode; a Refusal thrown while reading the inputs comes back as a failure. */
function explain(a: ExplainArgs, mode: 'session' | 'file'): ExplainOutcome | Failure {
  const many = several(a);
  const choice = {
    ...(a.last !== undefined ? { last: a.last } : many ? { all: true } : {}),
    withText: a.withText,
    // The human turn view says what changed since the previous answer; --json stays one turn.
    ...(!a.json && viewOf(a) === 'turn' ? { previous: true } : {}),
  };
  try {
    if (mode === 'session') {
      const s = readRecordedSession(a.home, a.sessionId!);
      for (const n of s.notices) a.io.err.write(`rp-core: ${n}\n`);
      let turn: string | undefined;
      if (a.turn !== undefined) {
        const found = resolveMessageId({ header: s.header, entries: s.entries, tree: s.tree }, a.turn);
        if (!found.ok) return { code: found.message.startsWith('no message') ? 'not_found' : 'invalid_params', message: `--turn: ${found.message}` };
        turn = found.id;
      }
      // The journal's notices were printed above; the outcome repeats them, so they are dropped there.
      const r = explainRecorded(explainCtxOf(a.rt), s, { ...(turn !== undefined ? { turn } : {}), ...choice });
      return r.ok ? { ...r, notices: r.notices.filter((n) => !s.notices.includes(n)) } : r;
    }
    const inputs = readReplayInputs({
      home: a.home,
      card: a.card!,
      lore: a.lore,
      ...(a.persona !== undefined ? { persona: a.persona } : {}),
      ...(a.preset !== undefined ? { preset: a.preset } : {}),
      chat: a.chat!,
      env: a.env,
    });
    return explainReplayed(inputs, {
      ...(a.turn !== undefined ? { turn: Number(a.turn) } : {}),
      ...choice,
      ...(a.seed !== undefined ? { seed: a.seed } : {}),
      ...(a.window !== undefined ? { window: a.window } : {}),
      ...(a.sourceEngine !== undefined ? { sourceEngine: a.sourceEngine } : {}),
    });
  } catch (e) {
    if (e instanceof Refusal) return { code: e.code, message: e.message };
    throw e;
  }
}

/**
 * The document with only `turns`, as the live run of the narrower choice would have made it: run
 * facts kept whole (they are the run's), and a first-turn note moved to the first built turn kept.
 */
function withTurns(doc: TraceDocument, turns: TraceTurn[]): TraceDocument {
  const notes = doc.turns.flatMap((t) => (t.diagnostics ?? []).filter((d) => FIRST_TURN_CODES.has(d.code)));
  if (notes.length === 0) return { ...doc, turns };
  const first = turns.find(isOk);
  return {
    ...doc,
    turns: turns.map((t) => {
      const rest = (t.diagnostics ?? []).filter((d) => !FIRST_TURN_CODES.has(d.code));
      const diagnostics = t === first ? [notes[0]!, ...rest] : rest;
      const { diagnostics: _old, ...bare } = t;
      return diagnostics.length > 0 ? { ...bare, diagnostics } : bare;
    }),
  };
}

/** The closest turn before `at` (by position) that was built, or undefined. */
function previousOk(turns: readonly TraceTurn[], at: number): TraceTurn | undefined {
  for (let i = at - 1; i >= 0; i--) if (isOk(turns[i]!)) return turns[i];
  return undefined;
}

/**
 * A saved trace narrowed as a live run of the same flags would have made it (D-265 item 8): --turn N
 * the turn with that index (for the human turn view, after the closest earlier built turn, as the
 * live view gets it), --last N the last N turns, --all or --entry every turn, no flag the last turn.
 */
function narrowSaved(a: ExplainArgs, doc: TraceDocument): { doc: TraceDocument } | Failure {
  const human = !a.json && viewOf(a) === 'turn';
  if (a.turn !== undefined) {
    const index = Number(a.turn);
    const at = doc.turns.findIndex((t) => t.index === index);
    if (at < 0) {
      const have = doc.turns.map((t) => t.index);
      const list = have.length > 12 ? `${have.slice(0, 5).join(', ')}, …, ${have.slice(-5).join(', ')}` : have.join(', ');
      return { code: 'not_found', message: `--turn: no turn ${index} in the trace${have.length > 0 ? ` (its turns: ${list})` : ' (it has no turns)'}` };
    }
    const prev = human ? previousOk(doc.turns, at) : undefined;
    return { doc: withTurns(doc, prev ? [prev, doc.turns[at]!] : [doc.turns[at]!]) };
  }
  if (a.last !== undefined) return { doc: withTurns(doc, doc.turns.slice(-a.last)) };
  if (several(a)) return { doc };
  const at = doc.turns.length - 1;
  if (at < 0) return { code: 'not_found', message: 'the trace has no turns' };
  const prev = human ? previousOk(doc.turns, at) : undefined;
  return { doc: withTurns(doc, prev ? [prev, doc.turns[at]!] : [doc.turns[at]!]) };
}

/** The options of the human view: the flags, the terminal's width and colour (D-265 item 6). */
export function renderOptionsOf(
  a: Pick<ExplainArgs, 'all' | 'last' | 'entry' | 'turn' | 'titles' | 'timeline' | 'ids' | 'changesAll' | 'withText' | 'columns' | 'color' | 'env'>,
  turn: number | undefined,
): RenderOptions {
  const view = viewOf(a);
  return {
    view,
    width: resolveWidth(a.env, a.columns),
    color: a.color,
    ids: a.ids,
    titles: a.titles,
    changes: a.changesAll ? 'all' : 'recent',
    timeline: a.timeline,
    withText: a.withText,
    ...(view === 'turn' && turn !== undefined ? { turn } : {}),
    ...(view === 'entry' && a.entry ? { entry: a.entry } : {}),
  };
}

export async function cmdExplain(a: ExplainArgs): Promise<number> {
  const redact = redactor(a.rt);
  const mode = modeOf(a);
  if (!('mode' in mode)) return refuse(a, mode, redact);

  let doc: TraceDocument;
  /** The turn the human turn view shows (by turn.index): the one asked for, not the previous one. */
  let shown: number | undefined;
  if (mode.mode === 'report') {
    const read = readTraceFile(a.report!);
    if (!read.ok) return refuse(a, read, redact);
    const narrowed = narrowSaved(a, read.doc);
    if (!('doc' in narrowed)) return refuse(a, narrowed, redact);
    doc = narrowed.doc;
    shown = doc.turns.at(-1)?.index;
  } else {
    const r = explain(a, mode.mode);
    if (!('ok' in r) || !r.ok) return refuse(a, r, redact);
    for (const n of r.notices) a.io.err.write(`rp-core: ${redact(n)}\n`);
    for (const s of r.skipped) a.io.err.write(`rp-core: skipped t${s.index} (message ${s.messageId}): ${redact(s.reason)}\n`);
    shown = r.trace.turns.at(-1)?.index;
    doc = !a.json && viewOf(a) === 'turn' && r.withPrevious ? r.withPrevious : r.trace;
  }

  /** The document before --entry narrows it: its titles name the wakers and winners the entry view mentions. */
  const wide = doc;
  if (a.entry) {
    if (!hasEntry(doc, a.entry)) {
      // The books read: a shadowed book was not read, so none of its entries can be asked for.
      const books = doc.run.books.filter((b) => b.shadowed_by === undefined).map((b) => b.binding).join(', ');
      return refuse(a, { code: 'not_found', message: `--entry: no entry ${refLabel(a.entry)} in the books read${books ? ` (${books})` : ''}` }, redact);
    }
    doc = selectEntry(doc, a.entry);
  }
  if (!a.titles) doc = withoutTitles(doc);
  doc = redactTrace(doc, redact);
  if (a.json) {
    a.io.out.write(`${canonicalTrace(doc)}\n`);
    return EXIT.done;
  }
  const titlesFrom = a.entry && a.titles ? { titlesFrom: redactTrace(wide, redact) } : {};
  a.io.out.write(`${render(doc, { ...renderOptionsOf(a, shown), ...titlesFrom })}\n`);
  return EXIT.done;
}
