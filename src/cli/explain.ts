// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// `rp-core explain` (D-245, D-252): for every entry of every bound lorebook on every requested turn,
// whether it reached the model and, if not, where and why it stopped, as an Open Lorebook trace v0
// document (--json) or as the human views of explain-render.ts. Two modes, decided by what is given:
// - a session (recorded, D-250): its past answers rebuilt read-only from the journal (no lock, no
//   recovery, no write), so it works while a chat or the TUI holds the session;
// - --card with --chat (replayed, D-251): a SillyTavern chat replayed over the card, books, persona
//   and preset files, all read without writing under the home.
//
// Output contract, as for preview: stdout carries the product (the canonical JSON document and a
// newline, or the human view); notices and skipped answers go to stderr. A refusal exits 5 with
// {"type":"refusal","code","message"} as the last stderr line; with --json, stdout also gets
// {"ok":false,"code","message"} as preview prints it. Every string is scrubbed of the secrets this
// process knows, as preview's output is. Entry text only with --with-text (D-252 privacy).

import { Refusal, type RefusalCode } from '../engine/api.ts';
import { systemTimeZone } from '../engine/system.ts';
import { canonicalTrace } from '../explain/canonical.ts';
import { hasEntry, redactTrace, refLabel, selectEntry } from '../explain/output.ts';
import {
  explainRecorded,
  explainReplayed,
  readRecordedSession,
  readReplayInputs,
  type ExplainCtx,
  type ExplainOutcome,
} from '../explain/replay.ts';
import type { TraceRef } from '../explain/types.ts';
import { defaultCounter } from '../prompt/tokens.ts';
import { renderExplain } from './explain-render.ts';
import type { Io } from './io.ts';
import { EXIT } from './oneshot.ts';
import { resolveMessageId } from './repl-journal.ts';
import { makeStyle } from './repl-render.ts';
import { redactor, type Runtime } from './runtime.ts';

/** The flags of one call, checked for syntax by main.ts; the mode is decided here (a refusal, exit 5). */
export interface ExplainArgs {
  home: string;
  /** The positional: a session id (session mode). */
  sessionId?: string;
  /** --card (file mode). */
  card?: string;
  /** --lore, every value in order (file mode). */
  lore: string[];
  persona?: string;
  preset?: string;
  chat?: string;
  /** --turn as typed: a message id prefix (session mode, hex) or a path index (file mode, digits). */
  turn?: string;
  all: boolean;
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
  io: Io;
  rt: Runtime;
  env: Record<string, string | undefined>;
}

type Failure = { code: RefusalCode | Extract<ExplainOutcome, { ok: false }>['code']; message: string };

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

/** Which mode the given flags ask for, or why they ask for none (invalid_params). */
function modeOf(a: ExplainArgs): { mode: 'session' | 'file' } | Failure {
  const session = a.sessionId !== undefined;
  const file = a.card !== undefined;
  if (session && file) {
    return { code: 'invalid_params', message: 'give a session or --card, not both: a session explains its own answers, --card replays a chat file' };
  }
  if (!session && !file) return { code: 'invalid_params', message: 'which chat? give a session id, or --card <file> with --chat <st-chat.jsonl>' };
  if (session) {
    const fileOnly = [
      a.lore.length > 0 ? '--lore' : null,
      a.persona !== undefined ? '--persona' : null,
      a.preset !== undefined ? '--preset' : null,
      a.chat !== undefined ? '--chat' : null,
      a.seed !== undefined ? '--seed' : null,
      a.window !== undefined ? '--window' : null,
    ].filter((f): f is string => f !== null);
    if (fileOnly.length > 0) {
      return { code: 'invalid_params', message: `${fileOnly.join(', ')} ${fileOnly.length === 1 ? 'is' : 'are'} for file mode (--card); a session reads its own books, persona and preset` };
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

/** Run the chosen mode; a Refusal thrown while reading the inputs comes back as a failure. */
function explain(a: ExplainArgs, mode: 'session' | 'file'): ExplainOutcome | Failure {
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
      const r = explainRecorded(explainCtxOf(a.rt), s, { ...(turn !== undefined ? { turn } : {}), all: a.all, withText: a.withText });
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
      all: a.all,
      withText: a.withText,
      ...(a.seed !== undefined ? { seed: a.seed } : {}),
      ...(a.window !== undefined ? { window: a.window } : {}),
    });
  } catch (e) {
    if (e instanceof Refusal) return { code: e.code, message: e.message };
    throw e;
  }
}

export async function cmdExplain(a: ExplainArgs): Promise<number> {
  const redact = redactor(a.rt);
  const mode = modeOf(a);
  if (!('mode' in mode)) return refuse(a, mode, redact);
  const r = explain(a, mode.mode);
  if (!('ok' in r) || !r.ok) return refuse(a, r, redact);

  for (const n of r.notices) a.io.err.write(`rp-core: ${redact(n)}\n`);
  for (const s of r.skipped) a.io.err.write(`rp-core: skipped t${s.index} (message ${s.messageId}): ${redact(s.reason)}\n`);
  let doc = r.trace;
  if (a.entry) {
    if (!hasEntry(doc, a.entry)) {
      const books = doc.run.books.map((b) => b.binding).join(', ');
      return refuse(a, { code: 'not_found', message: `--entry: no entry ${refLabel(a.entry)} in the books read${books ? ` (${books})` : ''}` }, redact);
    }
    doc = selectEntry(doc, a.entry);
  }
  doc = redactTrace(doc, redact);
  if (a.json) {
    a.io.out.write(`${canonicalTrace(doc)}\n`);
    return EXIT.done;
  }
  const view = renderExplain(doc, { all: a.all, ...(a.entry ? { entry: a.entry } : {}) }, makeStyle(false));
  a.io.out.write(`${view}\n`);
  return EXIT.done;
}
