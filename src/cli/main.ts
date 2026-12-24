#!/usr/bin/env bun
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The `rp-core` command (ARCHITECTURE.md §12.3, §12.4, §13, §14, §15 M1a/M1b/M2, §19.2 cli/main.ts):
// strict flag parsing with zero dependencies, global flags anywhere on the line, one function per
// subcommand. M1a: new, import, send, sessions, show. M1b: init, chat (the REPL), probe, models;
// config.toml's connections behind every turn. M2: import of presets and world info, new --preset /
// --lore, preview, --provider record:/replay:. M3: probe --active, a script's caps line, tool lines
// in send's text mode. M4.5: tui and new --tui
// (the full-screen host; OpenTUI is imported dynamically on that path only). M5a: --keep-requests on
// chat, tui and new (D-164). The RoleCall story import: `import <file.rolecall>` (D-185, import-story.ts).
// M6 adds `--stdio` (JSON-RPC 2.0 over JSONL) for external UIs. `explain` (D-245): lore diagnostics as
// MORS Trace 0.2 and a report a card creator can read, for a session's answers, a replayed chat or
// a saved trace (explain.ts). `preset check` (D-279): validate a MORS Preset 0.1 file and print its diagnostics
// (preset.ts). `preset run` (D-279): run one MORS preset conformance case and print the assembled messages.
// `preset test` (D-279): run conformance cases against their `expect` and print pass or fail per case.
//
// main() returns the exit code instead of exiting, so the entry point at the bottom can wait for
// stdout/stderr to drain first (see io.ts).

import { join } from 'node:path';
import { ConfigError } from '../config/config.ts';
import { Engine } from '../engine/engine.ts';
import { Refusal } from '../engine/api.ts';
import { systemClock, systemRandom } from '../engine/system.ts';
import { runRpc } from '../protocol/rpc.ts';
import { packageVersion } from '../version.ts';
import { listModels } from '../providers/probe.ts';
import { redactEvent } from './render.ts';
import { bool, list, parseArgs, str, UsageError, type FlagKind, type Parsed } from './args.ts';
import { cmdModels, cmdProbe, runProbe } from './catalog.ts';
import { cmdChat, runChat } from './chat.ts';
import { cmdCompact } from './compact.ts';
import { cmdImport, cmdInit, cmdNew, cmdSessions, cmdShow, CliError } from './commands.ts';
import { resolveHome, type Home } from './home.ts';
import { memoryChannel, processIo, type Io } from './io.ts';
import { EXIT, runSend } from './oneshot.ts';
import { cmdPreview } from './preview.ts';
import { cmdExplain, explainCtxOf } from './explain.ts';
import { parseEntryRef } from '../explain/output.ts';
import { wantColor } from '../explain/report/index.ts';
import { DEFAULT_REMOTE_WINDOW } from '../prompt/budget.ts';
import { parseProviderSpec, prepareProvider, ScriptFileError, type PreparedProvider } from './provider.ts';
import { engineOptions, loadRuntime, redactor, type Runtime } from './runtime.ts';
import { EXIT_SIGINT, EXIT_SIGTERM, type SignalSource } from './signals.ts';
import type { TurnKind } from '../session/entries.ts';

const GLOBAL_FLAGS: Record<string, FlagKind> = {
  home: 'string',
  sandbox: 'bool',
  debug: 'bool',
  help: 'bool',
  version: 'bool',
  stdio: 'bool',
};
const SHORT = { h: 'help' } as const;

interface Command {
  flags: Record<string, FlagKind>;
  usage: string;
  summary: string;
  help: string;
}

const PROVIDER_HELP = `  --provider script:<file>  play a scripted provider (JSONL, one call per line) for every role;
                            a first line {"caps": {...}} sets its caps (e.g. "tools": "prompted");
                            a script with no line {"agent": "recall", ...} makes no recall calls
                            (lexical) unless a recall mode is set
  --provider record:<file>  use the configured connections and append every model call to <file>
                            (JSONL; keys and header values are scrubbed)
  --provider replay:<file>  play a recording back instead of the network; a request that differs
                            from the recorded one fails with replay_mismatch and a diff`;
const PROVIDER_FLAG = '--provider script:<f>|record:<f>|replay:<f>';
const KEEP_HELP = `  --keep-requests           keep every provider request of a turn in
                            <home>/sessions/<session>.requests/<call key>.json: the engine's
                            provider-level request for each model call (messages, tools, samplers),
                            not the HTTP body (/preview --wire shows that), never headers or keys`;
/** tui/run.ts NEEDS_TERMINAL, repeated here so main never loads OpenTUI to say it. */
const NEEDS_TERMINAL = 'rp-core tui needs a terminal; use rp-core chat';

const COMMANDS: Record<string, Command> = {
  stdio: {
    flags: { provider: 'string' },
    usage: `rp-core --stdio [--home <dir>] [${PROVIDER_FLAG}]`,
    summary: 'JSON-RPC 2.0 over JSONL for external UIs',
    help: `Reads one JSON-RPC 2.0 request per UTF-8 line from stdin. Writes responses and live event
notifications to stdout, one JSON object per line. Send initialize with protocol:1 first.
shutdown or EOF closes every open session. Methods cover sessions, turns, conflict decisions,
history, memory, lore, the Director, models and capabilities. See docs/STDIO.md for details.
${PROVIDER_HELP}`,
  },
  init: {
    flags: { json: 'bool' },
    usage: 'rp-core init [--json]',
    summary: 'write a starter config.toml into the home (never overwrites)',
    help: `Writes <home>/config.toml with commented examples (Ollama, llama.cpp, LM Studio, OpenRouter)
unless the file exists, and prints its path. Edit [connections] and [roles] narrator next.
  --json  print {"path","created"}`,
  },
  new: {
    flags: {
      card: 'string',
      persona: 'string',
      model: 'string',
      'max-tokens': 'string',
      title: 'string',
      json: 'bool',
      'no-chat': 'bool',
      tui: 'bool',
      provider: 'string',
      preset: 'string',
      lore: 'list',
      'keep-requests': 'bool',
    },
    usage: `rp-core new --card <file> [--model conn:model] [--preset <id|file>] [--lore <id|file>]... [--max-tokens n] [--persona <id|file>] [--title text] [--tui | --no-chat] [--json] [--keep-requests] [${PROVIDER_FLAG}]`,
    summary: 'import a card and start a session (opens the chat on a terminal)',
    help: `Imports the card (PNG or JSON, CCv1/V2/V3) into the library and creates a session with its
greetings; its config starts from config.toml ([roles], [narrator], [director]). On a terminal
the chat opens right away; otherwise (or with --no-chat / --json) the session id is printed.
--card may also name a character already in the library (its id).
  --model conn:model  the narrator's binding; the connection must be in config.toml
  --preset <id|file>  the session's preset: builtin, a library id, or a SillyTavern chat-completion
                      preset file (imported into the library first)
  --lore <id|file>    a lorebook for the session: a library id, or a SillyTavern world info /
                      character_book file (imported first); repeat for more books
  --max-tokens <n>    the narrator's reply limit, kept free in the window (default: the preset's,
                      e.g. an ST preset's openai_max_tokens, else 2048, or 8192 from a 24576-token
                      window; never more than half the window)
  --persona <file|id> a persona JSON {name, description, aliases?, book?}, or an id from
                      library/personas; book is scanned before the card's
  --title <text>      the session title (default: the character's name)
  --tui               open the new session full-screen (rp-core tui) instead of the line REPL
  --no-chat           only create the session and print its id
  --json              print {"sessionId","title","greetings":[{id,text}]} (implies --no-chat)
${KEEP_HELP}
${PROVIDER_HELP}`,
  },
  chat: {
    flags: { provider: 'string', 'keep-requests': 'bool' },
    usage: `rp-core chat <session> [--keep-requests] [${PROVIDER_FLAG}]`,
    summary: 'open a session in the REPL (swipe, continue, edit, rewind, /model, /preset, /lore, /memory, /search, ...)',
    help: `Opens the session (lock + recovery of an interrupted answer) and reads lines: text is your
message, /help lists the commands (/r swipe, /c continue, /e edit, /rewind n, /tails, /goto,
/fork, /model, /persona, /preset, /lore, /memory, /search, /director, /preview, /usage, /trace, /probe,
/quit). The
banner says whether the narrator can use tools (native, prompted or off). Ctrl+C stops an answer and keeps
what arrived; twice at the prompt quits. Piped stdin is a script: each line waits for the
previous answer. The Compendium files the story in the background between turns (its lines start
with ⋯ memory:); a script does not wait for it unless it says /memory wait. RP_CORE_LANE=manual
runs that work only at /memory wait. Before a reply, recall picks the entries the narrator will need
(/memory mode: auto, sync, prefetch, lexical, off; its lines start with ⋯ recall:); with
RP_CORE_LANE=manual it never prefetches (auto on a local server and prefetch act as on_miss).
RP_CORE_RECALL=lexical (or off) is the mode of every session that sets none: no recall calls.
${KEEP_HELP}
${PROVIDER_HELP}
Exit 0 at /quit or the end of input; 3 under --provider script: or replay: when an answer failed
(a piped script or replay also stops at the first replay_mismatch, or when it runs out of calls).`,
  },
  tui: {
    flags: { provider: 'string', 'keep-requests': 'bool' },
    usage: `rp-core tui [session] [--keep-requests] [${PROVIDER_FLAG}]`,
    summary: 'choose a story or open a session full-screen (needs a terminal)',
    help: `Without a session id, opens the story browser first (F5 opens it again inside a session).
The same chat as rp-core chat (every slash command, held lines, Ctrl+C rules), on one screen:
the models and hotkeys on the left, the chat in the middle, the agents and their tool calls on the
right (the side panes fold away on narrow terminals; F2 toggles them). Enter sends; Shift+Enter,
Alt+Enter or Ctrl+J start a new line. Hotkeys: Ctrl+R swipe, Ctrl+G guided re-roll, Ctrl+O continue,
Ctrl+E edit the last message in the input (Enter saves, Esc cancels), Alt+Left/Right versions,
PgUp/PgDn and Ctrl+Home/End scroll, Ctrl+D the Director, F1 help, F3 mouse wheel on/off,
F4 choose the narrator model from the configured connections (type to filter; F9 connects OpenRouter
with a key for this run; ↑/↓, Enter, Esc), F5 browse stories
and branches (F2 names the selected one), F6 create a story from a library card with persona, preset and lorebook choices,
F7 choose or edit the current session's persona, F8 change its preset and lorebooks. Ctrl+C
stops an answer and keeps what arrived; twice at the prompt quits. /e edits in place (no $EDITOR).
Errors and debug lines also go to <home>/logs/tui.log. Needs a terminal on stdin and stdout: pipes
and scripts use rp-core chat.
${KEEP_HELP}
${PROVIDER_HELP}
Exit 0 at /quit; 3 under --provider script: or replay: when an answer failed; 64 without a terminal.`,
  },
  import: {
    flags: { as: 'string', json: 'bool', chat: 'string', card: 'string', persona: 'string', model: 'string', compendium: 'string', 'dry-run': 'bool', new: 'bool', 'keep-raw': 'bool' },
    usage:
      'rp-core import <file> [--as name] [--json]\n       rp-core import <chat.jsonl> --card <library id> [--persona <file>] [--model conn:model] [--as title] [--dry-run] [--new] [--json]\n       rp-core import <story.rolecall> [--chat main|all|<id prefix>[,…]] [--model conn:model] [--compendium on|off] [--as title] [--dry-run] [--new] [--keep-raw] [--json]',
    summary: 'import a card, preset, lorebook, SillyTavern chat or RoleCall story',
    help: `Detects RoleCall story exports (.rolecall zip), SillyTavern solo chats (.jsonl), PNG and
JSON cards (CCv1/V2/V3), SillyTavern chat-completion presets and world info, RoleCall Compendium
exports (compendium-v1.0.0), and bare character_books.
Cards, presets and lorebooks land in library/characters, library/presets or library/lorebooks as
<id>.json, where id is
the name in lower case with its words joined by "-". The name is the file's own name field when
it has one (cards, Compendium exports and character_books do); SillyTavern writes none into
presets and world info, so those are named after the file: "My Preset.json" becomes my-preset.
The preset id "builtin" is the built-in layout's: a preset of that name becomes builtin-2.
Importing the same file twice is a no-op; a different file with the same name gets id-2.
Warnings name what the file holds that rp-core does not honour.
  --as <name>  save under this name instead
  --json       print {"kind","id","path","name","warnings"}

A SillyTavern solo chat export (.jsonl) becomes a session. Import its character card first, then
give its library id with --card. The chat's text, swipes, chosen versions and hidden messages are
kept. The file has no character card or preset; the new session uses config.toml defaults.
  --card <id>            a character already in the library (required for a .jsonl chat)
  --persona <json file>  override the user name in the chat export with a persona
  --model conn:model     the new session's narrator (default: config.toml's)
  --dry-run              check and report without writing
  --new                  import the same file once more as a new session

A RoleCall story export (RoleCall's per-story .rolecall zip; its account backup, a .rolecall JSON
file, is not one) becomes library items and sessions: the character, the persona, the preset (and a
copy "<preset> (<story>)" when the chat's own settings change it), the lorebooks (identical ones
once), then one session per chat with its messages, swipes as versions, the reasoning split off as
RoleCall did, the Story Director's state and the lorebooks attached. The Compendium is turned on
after the imported past (it is not filed again; the lorebooks carry it). Trackers, storyboards and
RoleCall's chat summary are not carried (a warning says each; warnings name the session or library
item they are about). Everything is written at once or not at all. A chat imported before is skipped
(refused when it is all that was asked); an equal library item is reused. Each imported session's
next request is then built, never sent: one that does not fit the narrator's window is a warning.
  --chat main|all|<prefix>  the main chat (default), every chat (an exact copy of another is
                            skipped), or the chats whose id starts so (comma-separated, main may
                            stand among them; the session lines show each chat's id)
  --model conn:model        the sessions' narrator (default: config.toml's)
  --compendium on|off       turn the Compendium on after the import (default on)
  --as <title>              the story's title (default: the main chat's)
  --dry-run                 print what would be imported, write nothing
  --new                     import again as new sessions
  --keep-raw                copy each chat's tracker, storyboard and Director files to
                            <home>/imports/<session>/ (a line says what was kept where)
  --json                    print {"dryRun","library","sessions","skipped","kept","warnings"}`,
  },
  send: {
    flags: { kind: 'string', guidance: 'string', json: 'bool', provider: 'string' },
    usage: `rp-core send <session> [text] [--kind reply|swipe|continue] [--guidance text] [--json] [${PROVIDER_FLAG}]`,
    summary: 'run one turn and print it',
    help: `reply (the default) appends your text and answers it; "-" reads the text from stdin.
swipe re-rolls the last answer as a sibling; continue extends it. Both take no text.
The session's bindings pick the connection from config.toml.
  --guidance <text>         swipe only: steer the re-roll
  --json                    stdout carries only events, one JSON object per line
${PROVIDER_HELP}
In text mode stdout carries only the answer; notices, the narrator's tool calls and the Story
Director's outcome (one line each, e.g. "⋯ search_history "caravan" → 2 hits", "⋯ director:
planned — arcs +1 · seeds +1") go to stderr.
A failure after output keeps the partial answer, marked [interrupted].
Ctrl+C stops the turn and keeps what arrived; Ctrl+C again quits at once.
Exit codes: 0 done, 2 stopped, 3 failed, 4 conflict, 5 refused before the turn opened.`,
  },
  preview: {
    flags: { draft: 'string', turn: 'string', wire: 'bool', verdicts: 'bool', json: 'bool', provider: 'string' },
    usage: `rp-core preview <session> [--draft text] [--turn id] [--wire] [--verdicts] [--json] [${PROVIDER_FLAG}]`,
    summary: 'print the exact request a turn would send, without sending it',
    help: `Opens the session (no turn runs; the preview sends and writes nothing) and prints the request
of the next turn: a reply when your message is the last one, else a swipe of the last answer. Each
message comes numbered with its role, its source in the preset and its token count, then its
full text; then prefill, max tokens, the samplers the connection sends (the ones it drops on
their own line), and the lore that fired. This process draws its own seed: {{random}}, {{roll}}
and lore entries with a probability below 100 % can differ in the next send (inside the chat,
/preview uses the next answer's own seed).
  --draft <text>  the request of a reply to this text, as if you had sent it
  --turn <id>     rebuild the request of a past answer (an id or a unique prefix, as show prints)
  --verdicts      also every lore entry's verdict: fired or not, and why
  --wire          print the HTTP body the connection would send (stdout) instead; the URL, the
                  notices and the verdicts go to stderr
  --json          print the whole preview result as one JSON object
${PROVIDER_HELP}
Exit 5 when the request cannot be built (the reason as for send's refusals; --turn naming no
message is not_found).`,
  },
  explain: {
    flags: {
      turn: 'string',
      all: 'bool',
      entry: 'string',
      json: 'bool',
      'with-text': 'bool',
      provider: 'string',
      card: 'string',
      lore: 'list',
      persona: 'string',
      preset: 'string',
      chat: 'string',
      seed: 'string',
      window: 'string',
      report: 'string',
      last: 'string',
      timeline: 'bool',
      ids: 'bool',
      'no-titles': 'bool',
      changes: 'string',
      'source-engine': 'string',
    },
    usage: `rp-core explain <session> [--turn id | --all | --last N] [--entry book:id] [view flags] [--json] [--with-text] [--provider script:<f>|replay:<f>]
       rp-core explain --card <file|id> [--lore <file|id>]... [--persona <file>] [--preset <file|id>] --chat <file> [--turn N | --all | --last N] [--entry book:id] [--seed N] [--window N] [--source-engine name] [view flags] [--json] [--with-text]
       rp-core explain --report <trace.json> [--turn N | --all | --last N] [--entry book:id] [view flags] [--json] [--with-text]
       view flags: [--timeline] [--ids] [--no-titles] [--changes all]`,
    summary: 'show why each lore entry reached the model or where it stopped (MORS Trace 0.2)',
    help: `For every entry of every bound lorebook, on each answer explained: whether it reached the model
and, if not, the stage where it stopped (eligibility, match, selection, admission, placement) and
why, with the numbers (didn't fit: needs 1 100, 900 left; lost its group to another entry; fired,
but the preset never places outlet «hidden»). Nothing is sent to a model, nothing written.

With a session (recorded): the session's past answers. The journal is read without opening the
session, so it works while a chat or the TUI has it open. Each answer's lore is recomputed from its
own stored seed and time with today's books, preset and config; when that delivers other entries
than the answer really sent (a book was edited since), the turn says so (trace.inputs_changed).
Answers continued with Continue or imported without a trace cannot be rebuilt: --turn refuses
them; --all and --last list them as unavailable, with a notice on stderr.

With --card and --chat (replayed): a SillyTavern chat export (or a RoleCall story export, .rolecall)
replayed answer by answer over the card, books, persona and preset given, with sticky, cooldown and
delay simulated from the earlier answers' fires. Chat files keep no seeds: each answer's seed comes
from --seed and its position. Files are read in place and ids from the library; nothing is imported
or created in the home. The trace shows what SillyTavern's rules would send; a chat another engine
wrote (no SillyTavern signs in the file, a RoleCall story, --source-engine) says so in the trace.

With --report: a trace saved by --json, shown again without the engine. It prints what the live run
printed (the turn view compares with the previous answer only when that answer is in the file).

What is shown: --all or --last N print the book report (room in the budget, suggestions, one row per
entry, what changed from answer to answer); --turn or no answer flag print one answer (what changed
since the previous answer, what was sent and what was not); --entry prints that entry's history.
  --turn <id>        session: the answer to explain (an id or a unique prefix, as show prints);
                     default: the latest answer on the active path
  --turn <N>         --card: the answer's position in the chat (0 = the first message); default:
                     the last answer; a greeting or a user message is not an answer
                     --report: the turn's index as the trace numbers it
  --all              every answer on the active path, oldest first: the book report
  --last <N>         the newest N answers (every earlier one is still replayed for its timers)
  --entry <book:id>  only that entry: its history across the answers (all of them unless --turn;
                     book = the binding the trace names: @card, @persona, @notes, a library id or a
                     --lore file's name as an id)
  --timeline         add a row per entry and a column per answer (or per few answers, as wide as the
                     terminal), with its legend; alone it covers every answer (as --all);
                     not with --turn
  --ids              also show book:id after the names, and the request's message numbers (#N)
  --no-titles        leave entry titles out (the --json trace says includes_titles false); the views
                     also hide matched keys, group names and outlet names
  --changes all      every changed answer in the report (default: the last 15)
  --json             print one MORS Trace 0.2 document (canonical JSON) and a newline; --last,
                     --entry and --no-titles narrow it; --timeline, --ids and --changes are refused
  --with-text        also the text of each delivered entry; without it no entry text is printed
                     and the text of an entry that fired but was not sent is never printed
  --card <file|id>   the character card (PNG or JSON) or a library character id
  --lore <file|id>   a lorebook file (world info, character_book, Compendium export) or a library
                     id; repeat for more books, in binding order
  --persona <file>   a persona JSON {name, description}; default: the chat's user name
  --preset <file|id> builtin, a SillyTavern chat-completion preset file or a library id
  --chat <file>      the chat to replay: a SillyTavern export (.jsonl) or a RoleCall story (.rolecall)
  --seed <N>         the run seed, 0 to 18446744073709551615 (default 0)
  --window <N>       the context window in tokens (default: the preset's max context, else
                     ${DEFAULT_REMOTE_WINDOW})
  --source-engine <name>  --card: the engine that wrote the chat, when the file does not show it
                     (sillytavern, or any other name: the trace then says the rules differ)
  --report <file>    a trace saved with --json (MORS Trace 0.2): shown with the flags above
  --provider <spec>  a session only: the connection its narrator binding resolves to, as for
                     preview (script:<file> or replay:<file>; not record:, as no call is made)
Budget numbers are o200k tokens times the session's token correction (1 in a replay). Lines are cut
to the terminal width (COLUMNS, else the terminal's, else 100); colour only on a terminal without
NO_COLOR. Secrets are redacted as in preview. Load notes go to stderr as before. Exit 5 when nothing
can be explained: no such session, answer, entry or file, a session and --card together or neither,
a file that cannot be read or is not a 0.2 trace (the reason in the refusal line). Exit 64 for a
flag mistake (--turn with --all or --last, a view flag with --json, --timeline on one answer).`,
  },
  preset: {
    flags: { json: 'bool' },
    usage: 'rp-core preset check <file> [--json]\n       rp-core preset run <case.json> [--json]\n       rp-core preset test <case.json|dir>... [--json]',
    summary: 'validate a MORS preset file (draft standard), or run its test cases',
    help: `check loads a MORS Preset 0.1 file ("format": "mors.preset") and validates it: the schema, the rules
the schema can't express (one id namespace, option defaults, placement switches, one block per source,
declared chat variables, no member named like connection data), every template, condition and
transform tag (MORS Logic load errors) and the regex rules (captures must be portable). Nothing in the
file is evaluated; "<% %>" stays literal text and is reported as foreign_template. Nothing is written.
While the file fails the schema, only the schema errors and the reserved member names are listed: the
other checks run once the schema errors are fixed.
One line per diagnostic: level code id path line:col message ("-" where a diagnostic has no id, path
or position; path is a JSON pointer into the file, line:col a position inside that string). The counts
and the profiles the preset uses (Core, Logic, State, Transforms) go to stderr.
  --json  print the diagnostics as one JSON array: {code, level, message, id?, path?, pos?, data?}
Exit 0 with no error, 1 with any error, 5 when the file cannot be read or is not a MORS preset (not
UTF-8, not JSON, or no "format": "mors.preset"), 64 for a flag mistake.
run reads a conformance case ("format": "mors.preset.case": a preset path or inline preset, options,
state, card, persona, lore, history, model, generation type, seed and clock) and assembles the prompt:
the message list with where each message came from, then every block's decision (ran or skipped, and
why), then what the budget removed (the oldest history messages as one range, and each example
dialogue), then the diagnostics. Nothing is sent to a model; display text, when a case produces it, is
shown sanitised.
When the case has a reply, the commit stage follows: each capture (how many matches and ops, or why
it did not run), the state after the reply (or why it was discarded), the stored text and the display
text.
  --json  print the whole result as one JSON object (messages, diagnostics, extensions, commit)
Exit 0 with no error, 1 with any error, 5 when the case cannot be read, is not a valid case or cannot
run, 64 for a flag mistake.
test runs every case named and every *.case.json under each directory named (recursively), and
compares each run with the case's "expect": only the fields expect lists. One line per case: PASS,
FAIL with the first difference (its JSON pointer, then the expected and actual values) or SKIP for a
case without expect, or one whose expect lists "turn" (a MORS Trace 0.3 part, which this runner does
not compare; never counted as passed). A case that cannot be read or run is a FAIL. The counts go to stderr.
  --json  print one JSON array: {file, case, status, reason?, errors?, differences?} per case
          (reason "turn" on a skipped turn case)
Exit 0 when every compared case passed, 1 when any failed, 5 when a path cannot be read, a directory
holds no case file or no case has expect, 64 for a flag mistake.`,
  },
  probe: {
    flags: { write: 'bool', json: 'bool', active: 'bool' },
    usage: 'rp-core probe [connection[:model]] [--active] [--write] [--json]',
    summary: "ask a server for its models, windows and slots; show a model's caps",
    help: `Reads the server's catalog (/models, llama.cpp /props, Ollama /api/show and /api/ps, LM Studio,
koboldcpp, OpenRouter supported_parameters) for the connection (default: every connection in
config.toml) and prints the server kind, the models with their context windows, reported slots
(advice only: capacity stays at max_in_flight) and the caps the model would get.
  --active  also call the model (one <connection>:<model> only): a tiny reply, one tool offered
            with tool_choice auto, a json_schema reply; at most 6 calls, replies capped at 96
            tokens for a ping and 512-1024 for the tool and JSON calls, room for a thinking model
            (they cost money on a paid API). It shows whether the model calls tools natively, leaks
            them as text (prompted) or the server refuses them, and how usage and structured output
            arrive; a probe that learned nothing (a timeout, a reply cut short) says inconclusive
  --write   store the catalog (and with --active the probe facts) in <home>/caps-cache.json; new
            turns use them; [caps."conn:model"] in config.toml still wins
  --json    print an array of {connection, ok, server, models, slots, notes, model, caps, active?}
Exit 1 when a server did not answer or refused the key (nothing is stored for it then).`,
  },
  bench: {
    flags: { rounds: 'string', 'prompt-tokens': 'string', 'tail-tokens': 'string', 'agent-tokens': 'string', 'agent-shared': 'string', pin: 'string', json: 'bool' },
    usage:
      'rp-core bench ttft [connection:model] [--rounds N] [--prompt-tokens N] [--tail-tokens N] [--agent-tokens N] [--agent-shared PCT] [--pin auto|on|off] [--json]',
    summary: "time a server's first token and check that it keeps the narrator's prompt cached",
    help: `ttft makes REAL model calls (3 per round; on a paid API they cost money) and never touches a
session. It first prints how many calls it will make, then the server info and the slot pinning
verdict. The model defaults to the narrator in [roles]. Each round sends, with stream, temperature 0
and at most 16 output tokens:
  1. a narrator prompt P;
  2. an agent prompt A as agent filing, starting with part of P as an agent prompt shares the
     system prompt and card (--agent-shared); slot pinning sends it to the agents' slot;
  3. P again plus a new tail T.
The prompts are made-up words from a fixed seed; no story text is sent. Per call it prints the
first-token time, the total time and the server's prompt counts. Call 3's ratio is the tokens the
server processed over the new ones (its prompt_tokens minus call 1's): PASS when it is at most 1.5.
A server that reports no prompt counts (LM Studio) gets the timings only, and says why.
  --rounds N         rounds (default 3)
  --prompt-tokens N  size of P (default 4000, o200k estimate)
  --tail-tokens N    size of T (default 200)
  --agent-tokens N   size of A (default 1500)
  --agent-shared PCT how much of A is P's own start, as an agent prompt shares the system prompt and
                     card with the narrator's (default 50; 0 makes A unrelated)
  --pin auto|on|off  llama.cpp id_slot: auto follows the rule a session uses (2 or more slots and a
                     build from b11552, or max_in_flight 1); on sends slot 0 for the narrator and 1
                     for the agent; off sends none
  --json             print one JSON object on stdout (the call count goes to stderr)
Server setups to compare (you start the server; the bench only calls it):
  llama-server -np 1 --cache-ram N     one slot, P kept in the host-RAM prompt cache
  llama-server -np 1 --cache-ram 0     one slot, no host cache: call 3 processes P again
  llama-server -np 2 --no-kv-unified   two slots, pinned: the narrator keeps slot 0
Exit 0 when every round passed or the ratio is unknown, 1 on a FAIL, 3 when a call failed.`,
  },
  models: {
    flags: { json: 'bool' },
    usage: 'rp-core models <connection> [--json]',
    summary: "list a connection's model ids",
    help: `Walks the /models ladder of the connection's server and prints one model id per line.
  --json  print [{"id","contextLength"?}]`,
  },
  sessions: {
    flags: { json: 'bool' },
    usage: 'rp-core sessions [--json]',
    summary: 'list sessions, newest first',
    help: '  --json  print [{"id","title","updated"}]',
  },
  compact: {
    flags: { json: 'bool' },
    usage: 'rp-core compact <session> [--json]',
    summary: "shrink a session's journal: drop the checkpoints of finished turns",
    help: `Opens the session (an interrupted answer is recovered first), closes it, then rewrites its
journal without the chk lines (the answer checkpointed while it streamed) and prep lines (what the
turn sent) of finished turns. Only crash recovery reads them. Every other line stays byte for byte:
the story, its versions and the Story Director's plans do not change. The rewrite is atomic (a temp
file, fsync, rename); a session with nothing to remove is left untouched.
The file keeps its mode and modification time. A row whose removal would change what the reader
accepts is kept ("kept" in --json).
  --json  print {"sessionId","before","after","removed","kept"?} on stdout (sizes in bytes, lines
          removed); events of the recovery go to stderr as JSON lines
Exit 5 when another process has the session open or the journal changed meanwhile (session_locked),
an answer held by a conflict waits for a decision (turn_open), or the recovery just saved an unsent
draft (draft_recovered: it is shown first; run compact again).`,
  },
  show: {
    flags: { json: 'bool' },
    usage: 'rp-core show <session> [--json]',
    summary: 'print the active path of a session',
    help: `Reads the journal without taking the lock (safe while a turn runs elsewhere). Markers:
[interrupted] (recovered after a crash or a failure), [stopped], [hidden], [edited].
  --json  print the path as a JSON array of messages`,
  },
};

const GLOBAL_HELP = `Global flags:
  --home <dir>   data directory (else $RP_CORE_HOME, else ~/.rp-core)
  --sandbox      use a temporary home, removed at exit
  --debug        raw provider errors and stack traces on stderr
  -h, --help     help (also: rp-core help <command>)
  --version      print the version`;

function generalHelp(): string {
  const width = Math.max(...Object.keys(COMMANDS).map((c) => c.length));
  const rows = Object.entries(COMMANDS).map(([name, c]) => `  ${name.padEnd(width)}  ${c.summary}`);
  return `rp-core — headless roleplay agent core (milestone M9)

Usage: rp-core <command> [flags]

Commands:
${rows.join('\n')}

Getting started: rp-core init, edit <home>/config.toml, rp-core probe <connection>,
then rp-core new --card <file> --model <connection>:<model>.

${GLOBAL_HELP}

Exit codes: 0 ok, 1 error, 2 stopped, 3 failed, 4 conflict, 5 refused, 64 usage or config.toml
error, 130/143 interrupted by SIGINT/SIGTERM.
`;
}

function commandHelp(name: string): string {
  const c = COMMANDS[name]!;
  return `Usage: ${c.usage}\n\n${c.help}\n\n${GLOBAL_HELP}\n`;
}

function version(): string {
  return packageVersion();
}

export interface MainDeps {
  io: Io;
  env: Record<string, string | undefined>;
  /** Leave the process now (second SIGINT). The sandbox is removed before this is called. */
  exit: (code: number) => void;
  signals?: SignalSource;
  /** Read all of stdin (for `send <session> -`). */
  readStdin?: () => Promise<string>;
  /** Byte stream for --stdio; defaults to process.stdin. */
  input?: AsyncIterable<Uint8Array>;
  /** stdin and stdout are a terminal: `new` then opens the chat right away. Default false. */
  tty?: boolean;
  /** stdout alone: whether it is a terminal and its width (explain's human views: colour, width). */
  stdout?: { tty: boolean; columns?: number };
  /** For probe / models (default globalThis.fetch). */
  fetch?: typeof fetch;
  /** The wall clock (probe cache as_of). Default the system clock. */
  clock?: () => Date;
}

function noPositionals(p: Parsed, command: string, max: number): void {
  if (p.positionals.length > max) throw new UsageError(`unexpected argument ${JSON.stringify(p.positionals[max])}`, command);
}

const KINDS: readonly TurnKind[] = ['reply', 'swipe', 'continue'];

/**
 * --provider script:|record:|replay:<file>, its file read or opened now (a bad file fails before
 * anything is opened). `interactive`: a chat with a person at a terminal (a replayed call that was
 * stopped while recording then waits for Ctrl+C instead of failing at once).
 */
function providerOf(p: Parsed, command: string, interactive = false): PreparedProvider | undefined {
  const spec = str(p, 'provider');
  return spec !== undefined ? prepareProvider(spec, command, { interactive }) : undefined;
}

/**
 * config.toml and its connections, with --provider attached (script/replay: the override; record:
 * every connection wrapped). ConfigError propagates to main (exit 64). --debug wires the raw-failure tap,
 * --keep-requests the engine's request keeper.
 */
function runtimeOf(home: Home, deps: MainDeps, p: Parsed, provider?: PreparedProvider): Runtime {
  const debug = bool(p, 'debug') ? (line: string): void => deps.io.err.write(`rp-core: debug: ${line}\n`) : undefined;
  const rt = loadRuntime(home.dir, deps.env, debug ? { debug } : {});
  provider?.attach(rt);
  // Only chat, tui and new know the flag; the others' parse refuses it.
  if (bool(p, 'keep-requests')) rt.keepRequests = true;
  return rt;
}

/** What a chat takes from MainDeps: the signal source, and fetch and clock for /probe --active. */
function chatExtras(deps: MainDeps): { signals?: SignalSource; fetch?: typeof fetch; clock?: () => Date } {
  return { ...(deps.signals ? { signals: deps.signals } : {}), ...(deps.fetch ? { fetch: deps.fetch } : {}), ...(deps.clock ? { clock: deps.clock } : {}) };
}

function positiveInt(p: Parsed, flag: string, command: string): number | undefined {
  const v = str(p, flag);
  if (v === undefined) return undefined;
  if (!/^[1-9][0-9]{0,6}$/.test(v)) throw new UsageError(`--${flag} must be a whole number from 1 to 9999999, got ${JSON.stringify(v)}`, command);
  return Number(v);
}

async function runCommand(name: string, p: Parsed, home: Home, deps: MainDeps): Promise<number> {
  const { io } = deps;
  const json = bool(p, 'json');
  /** A second signal leaves at once; the sandbox goes first. */
  const exitNow = (code: number): void => {
    home.dispose();
    deps.exit(code);
  };
  switch (name) {
    case 'stdio': {
      noPositionals(p, name, 0);
      const rt = runtimeOf(home, deps, p, providerOf(p, name));
      const engine = await Engine.open(engineOptions(rt));
      const redact = redactor(rt);
      const abort = new AbortController();
      let stopTurns = (): void => {};
      let interrupted = false;
      let terminated = false;
      const signals = deps.signals ?? process;
      const onInt = (): void => {
        if (interrupted || terminated) return exitNow(EXIT_SIGINT);
        interrupted = true;
        stopTurns();
      };
      const onTerm = (): void => {
        if (terminated) return exitNow(EXIT_SIGTERM);
        terminated = true;
        abort.abort();
        if (!deps.input) process.stdin.destroy();
      };
      signals.on('SIGINT', onInt);
      signals.on('SIGTERM', onTerm);
      const connection = (id: string) => {
        const c = rt.connections[id];
        if (!c) throw new Refusal('no_connection', `connection ${id} is not configured`);
        return c;
      };
      try { await runRpc(deps.input ?? process.stdin, (line) => io.out.write(line), engine, home.dir, (event) => redactEvent(event, redact), {
        modelsList: async (conn) => {
          const c = connection(conn);
          if (!c.baseUrl) throw new Refusal('no_connection', `connection ${conn} has no model catalog URL`);
          let key: string | null = null;
          try { key = c.resolveKey ? await c.resolveKey() : (c.key ?? null); } catch { /* public catalogs may work without a key */ }
          return listModels(c.baseUrl, { fetch: deps.fetch ?? fetch, key, signal: abort.signal, dialect: c.dialect, apiVersion: c.apiVersion });
        },
        capsGet: (conn, model) => {
          const c = connection(conn);
          return c.capsFor?.(model) ?? c.caps;
        },
        capsProbe: async (conn, model, active) => {
          connection(conn);
          const quiet: Io = { out: memoryChannel(), err: memoryChannel() };
          const report = await runProbe({ rt, io: quiet, json: true, target: conn, model, write: false, active, fetch: deps.fetch, clock: deps.clock ?? systemClock, signal: abort.signal });
          return report.results[0];
        },
      }, { signal: abort.signal, sessionDefaults: rt.config.sessionDefaults, onReady: (control) => { stopTurns = control.stopTurns; }, explain: explainCtxOf(rt), redact });
      } finally {
        signals.removeListener('SIGINT', onInt);
        signals.removeListener('SIGTERM', onTerm);
      }
      return terminated ? EXIT_SIGTERM : EXIT.done;
    }
    case 'init':
      noPositionals(p, name, 0);
      return cmdInit({ home: home.dir, json, io });
    case 'new': {
      noPositionals(p, name, 0);
      const card = str(p, 'card');
      if (card === undefined) throw new UsageError('--card <file> is required', name);
      const maxTokens = positiveInt(p, 'max-tokens', name);
      const tui = bool(p, 'tui');
      if (tui && (json || bool(p, 'no-chat'))) throw new UsageError(`--tui opens the chat; it cannot be combined with ${json ? '--json' : '--no-chat'}`, name);
      if (tui && deps.tty !== true) {
        io.err.write(`${NEEDS_TERMINAL}\n`);
        return EXIT.usage;
      }
      const chat = deps.tty === true && !json && !bool(p, 'no-chat');
      const rt = runtimeOf(home, deps, p, providerOf(p, name, chat));
      // Loaded before the session exists: a TUI that cannot load must not leave a locked session.
      const tuiModule = tui ? await import('./tui/index.ts') : null;
      return cmdNew({
        home: home.dir,
        card,
        json,
        io,
        rt,
        ...(tuiModule ? { reopen: 'tui' as const } : {}),
        ...(chat
          ? {
              chat: (engine, session) =>
                tuiModule
                  ? tuiModule.runTui(engine, session, { rt, io, exitNow, env: deps.env, ...chatExtras(deps) })
                  : runChat(engine, session, { rt, io, exitNow, ...chatExtras(deps) }),
            }
          : {}),
        ...(maxTokens !== undefined ? { maxTokens } : {}),
        ...(str(p, 'preset') !== undefined ? { preset: str(p, 'preset')! } : {}),
        ...(list(p, 'lore').length > 0 ? { lore: list(p, 'lore') } : {}),
        ...(str(p, 'persona') !== undefined ? { persona: str(p, 'persona')! } : {}),
        ...(str(p, 'model') !== undefined ? { model: str(p, 'model')! } : {}),
        ...(str(p, 'title') !== undefined ? { title: str(p, 'title')! } : {}),
      });
    }
    case 'chat': {
      noPositionals(p, name, 1);
      const sessionId = p.positionals[0];
      if (sessionId === undefined) throw new UsageError('which session? rp-core chat <session>', name);
      const rt = runtimeOf(home, deps, p, providerOf(p, name, deps.tty === true));
      return cmdChat({ rt, io, sessionId, exitNow, ...chatExtras(deps) });
    }
    case 'tui': {
      noPositionals(p, name, 1);
      const sessionId = p.positionals[0];
      // Checked before OpenTUI loads: a pipe never needs the native library.
      if (deps.tty !== true) {
        io.err.write(`${NEEDS_TERMINAL}\n`);
        return EXIT.usage;
      }
      const rt = runtimeOf(home, deps, p, providerOf(p, name, true));
      // T-2: OpenTUI is loaded on this path only.
      const { cmdTui } = await import('./tui/index.ts');
      return cmdTui({ rt, io, sessionId, exitNow, tty: true, env: deps.env, ...chatExtras(deps) });
    }
    case 'probe': {
      noPositionals(p, name, 2);
      const [target, model] = p.positionals;
      const rt = runtimeOf(home, deps, p);
      return cmdProbe({
        rt,
        io,
        json,
        write: bool(p, 'write'),
        active: bool(p, 'active'),
        clock: deps.clock ?? systemClock,
        ...(deps.fetch ? { fetch: deps.fetch } : {}),
        ...(target !== undefined ? { target } : {}),
        ...(model !== undefined ? { model } : {}),
      });
    }
    case 'bench': {
      noPositionals(p, name, 2);
      const [what, target] = p.positionals;
      if (what === undefined) throw new UsageError('which benchmark? rp-core bench ttft', name);
      if (what !== 'ttft') throw new UsageError(`unknown benchmark ${JSON.stringify(what)}; there is ttft`, name);
      const rounds = positiveInt(p, 'rounds', name);
      const promptTokens = positiveInt(p, 'prompt-tokens', name);
      const tailTokens = positiveInt(p, 'tail-tokens', name);
      const agentTokens = positiveInt(p, 'agent-tokens', name);
      const pin = str(p, 'pin');
      const sharedRaw = str(p, 'agent-shared');
      if (sharedRaw !== undefined && !/^[0-9]{1,2}$/.test(sharedRaw)) throw new UsageError(`--agent-shared must be a whole percent from 0 to 90, got ${JSON.stringify(sharedRaw)}`, name);
      // A fresh salt per run, so a rerun is measured cold; RP_CORE_BENCH_SALT (tests: '') replaces it.
      const salt = deps.env.RP_CORE_BENCH_SALT ?? `run ${Array.from(systemRandom(4), (b) => b.toString(16).padStart(2, '0')).join('')}. `;
      const { cmdBench } = await import('./bench.ts');
      return cmdBench({
        rt: runtimeOf(home, deps, p),
        io,
        json,
        clock: deps.clock ?? systemClock,
        serverInfo: deps.env.RP_CORE_SERVER_INFO === 'off' ? 'off' : 'auto',
        ...(deps.fetch ? { fetch: deps.fetch } : {}),
        ...(target !== undefined ? { target } : {}),
        ...(rounds !== undefined ? { rounds } : {}),
        ...(promptTokens !== undefined ? { promptTokens } : {}),
        ...(tailTokens !== undefined ? { tailTokens } : {}),
        ...(agentTokens !== undefined ? { agentTokens } : {}),
        ...(pin !== undefined ? { pin } : {}),
        ...(sharedRaw !== undefined ? { agentShared: Number(sharedRaw) } : {}),
        salt,
      });
    }
    case 'models': {
      noPositionals(p, name, 1);
      const conn = p.positionals[0];
      if (conn === undefined) throw new UsageError('which connection? rp-core models <connection>', name);
      const rt = runtimeOf(home, deps, p);
      return cmdModels({ rt, io, json, conn, clock: deps.clock ?? systemClock, ...(deps.fetch ? { fetch: deps.fetch } : {}) });
    }
    case 'import': {
      noPositionals(p, name, 1);
      const file = p.positionals[0];
      if (file === undefined) throw new UsageError('which file? rp-core import <file>', name);
      const as = str(p, 'as');
      const story = {
        ...(str(p, 'chat') !== undefined ? { chat: str(p, 'chat')! } : {}),
        ...(str(p, 'model') !== undefined ? { model: str(p, 'model')! } : {}),
        ...(str(p, 'compendium') !== undefined ? { compendium: str(p, 'compendium')! } : {}),
        dryRun: bool(p, 'dry-run'),
        fresh: bool(p, 'new'),
        keepRaw: bool(p, 'keep-raw'),
      };
      return cmdImport({ home: home.dir, file, json, io, story, st: { ...(str(p, 'card') !== undefined ? { card: str(p, 'card')! } : {}), ...(str(p, 'persona') !== undefined ? { persona: str(p, 'persona')! } : {}) }, rt: () => runtimeOf(home, deps, p), ...(as !== undefined ? { as } : {}) });
    }
    case 'sessions':
      noPositionals(p, name, 0);
      return cmdSessions({ home: home.dir, json, io });
    case 'show': {
      noPositionals(p, name, 1);
      const id = p.positionals[0];
      if (id === undefined) throw new UsageError('which session? rp-core show <session>', name);
      return cmdShow({ home: home.dir, id, json, io });
    }
    case 'compact': {
      noPositionals(p, name, 1);
      const sessionId = p.positionals[0];
      if (sessionId === undefined) throw new UsageError('which session? rp-core compact <session>', name);
      return cmdCompact({ home: home.dir, sessionId, json, io });
    }
    case 'send': {
      noPositionals(p, name, 2);
      const [sessionId, rawText] = p.positionals;
      if (sessionId === undefined) throw new UsageError('which session? rp-core send <session> [text]', name);
      const kindArg = str(p, 'kind') ?? 'reply';
      if (!(KINDS as readonly string[]).includes(kindArg)) throw new UsageError(`--kind must be reply, swipe or continue, got ${JSON.stringify(kindArg)}`, name);
      const kind = kindArg as TurnKind;
      if (kind === 'reply' && rawText === undefined) throw new UsageError('a reply needs text: rp-core send <session> "text" (or "-" for stdin)', name);
      if (kind !== 'reply' && rawText !== undefined) throw new UsageError(`--kind ${kind} takes no text`, name);
      const guidance = str(p, 'guidance');
      // Checked here, not left to the engine: submit() has no guidance, so a reply would write the
      // user's line before the refusal.
      if (guidance !== undefined && kind !== 'swipe') throw new UsageError('--guidance only applies to --kind swipe', name);
      let text = rawText;
      if (text === '-') {
        if (!deps.readStdin) throw new UsageError('reading the text from stdin is not available here', name);
        text = (await deps.readStdin()).replace(/\r?\n$/, '');
      }
      const rt = runtimeOf(home, deps, p, providerOf(p, name));
      return runSend({
        home: home.dir,
        sessionId,
        kind,
        json,
        debug: bool(p, 'debug'),
        io,
        rt,
        exitNow,
        ...(text !== undefined ? { text } : {}),
        ...(guidance !== undefined ? { guidance } : {}),
        ...(rt.provider ? { provider: rt.provider } : {}),
        ...(deps.signals ? { signals: deps.signals } : {}),
      });
    }
    case 'preview': {
      noPositionals(p, name, 1);
      const sessionId = p.positionals[0];
      if (sessionId === undefined) throw new UsageError('which session? rp-core preview <session>', name);
      const draft = str(p, 'draft');
      const turn = str(p, 'turn');
      if (draft !== undefined && turn !== undefined) throw new UsageError('--draft and --turn cannot be combined: a draft is a new message, --turn a past answer', name);
      if (turn !== undefined && !/^[0-9a-f]+$/i.test(turn)) throw new UsageError(`--turn takes a message id (hex), got ${JSON.stringify(turn)}`, name);
      const rt = runtimeOf(home, deps, p, providerOf(p, name));
      return cmdPreview({
        home: home.dir,
        sessionId,
        json,
        wire: bool(p, 'wire'),
        verdicts: bool(p, 'verdicts'),
        io,
        rt,
        ...(draft !== undefined ? { draft } : {}),
        ...(turn !== undefined ? { turn: turn.toLowerCase() } : {}),
      });
    }
    case 'preset': {
      const [what, ...rest] = p.positionals;
      if (what === undefined) throw new UsageError('which preset command? rp-core preset check <file>, preset run <case.json> or preset test <case.json|dir>...', name);
      if (what !== 'check' && what !== 'run' && what !== 'test') throw new UsageError(`unknown preset command ${JSON.stringify(what)}; there are check, run and test`, name);
      if (what === 'test') {
        if (rest.length === 0) throw new UsageError('preset test needs case files or directories', name);
        const { cmdPresetTest } = await import('./preset.ts');
        return cmdPresetTest({ io, paths: rest, json });
      }
      noPositionals(p, name, 2);
      const file = rest[0];
      if (file === undefined) throw new UsageError(what === 'check' ? 'preset check needs a file' : 'preset run needs a case file', name);
      if (what === 'run') {
        const { cmdPresetRun } = await import('./preset.ts');
        return cmdPresetRun({ io, file, json });
      }
      const { cmdPresetCheck } = await import('./preset.ts');
      return cmdPresetCheck({ io, file, json });
    }
    case 'explain': {
      noPositionals(p, name, 1);
      const turn = str(p, 'turn');
      const all = bool(p, 'all');
      if (turn !== undefined && all) throw new UsageError('--turn and --all cannot be combined: --turn explains one answer, --all every one', name);
      const last = positiveInt(p, 'last', name);
      if (turn !== undefined && last !== undefined) throw new UsageError('--turn and --last cannot be combined: --turn explains one answer, --last the newest N', name);
      const entryText = str(p, 'entry');
      const entry = entryText !== undefined ? parseEntryRef(entryText) : undefined;
      if (entry === null) throw new UsageError(`--entry takes book:id (as the trace names them, e.g. @card:3), got ${JSON.stringify(entryText)}`, name);
      const seedText = str(p, 'seed');
      if (seedText !== undefined && !(/^[0-9]{1,20}$/.test(seedText) && BigInt(seedText) <= 0xffffffffffffffffn)) {
        throw new UsageError(`--seed must be a whole number from 0 to 18446744073709551615, got ${JSON.stringify(seedText)}`, name);
      }
      const window = positiveInt(p, 'window', name);
      const changes = str(p, 'changes');
      if (changes !== undefined && changes !== 'all' && changes !== 'recent') {
        throw new UsageError(`--changes takes all (every changed answer) or recent (the default), got ${JSON.stringify(changes)}`, name);
      }
      const timeline = bool(p, 'timeline');
      const ids = bool(p, 'ids');
      // Options of the human views only: with --json they would change nothing, so they are a mistake.
      if (json) {
        const human = [timeline ? '--timeline' : null, ids ? '--ids' : null, changes !== undefined ? `--changes ${changes}` : null].filter((f): f is string => f !== null);
        if (human.length > 0) throw new UsageError(`${human.join(', ')} ${human.length === 1 ? 'is' : 'are'} for the human views, not --json`, name);
      }
      // The timeline is a row per entry over several answers: --all, --last or --entry, never --turn.
      // Alone it means every answer, as --all --timeline.
      if (timeline && turn !== undefined) {
        throw new UsageError('--timeline needs several answers: give --all, --last N or --entry (without --turn)', name);
      }
      const timelineAll = timeline && !all && last === undefined && entry === undefined;
      const sessionId = p.positionals[0];
      const report = str(p, 'report');
      const card = str(p, 'card');
      const persona = str(p, 'persona');
      const preset = str(p, 'preset');
      const chat = str(p, 'chat');
      const sourceEngine = str(p, 'source-engine');
      // File mode calls no model: its --provider is refused by cmdExplain, never opened here. Nor is
      // record:, which explain refuses too: opening it would create its file, and no call is made to
      // record. Parsing it first keeps a malformed spec a usage error, as for preview. --report reads a
      // file and opens no connection either.
      const providerSpec = str(p, 'provider');
      const record = providerSpec !== undefined && parseProviderSpec(providerSpec, name).scheme === 'record';
      const rt = runtimeOf(home, deps, p, card === undefined && report === undefined && !record ? providerOf(p, name) : undefined);
      const out = deps.stdout;
      return cmdExplain({
        home: home.dir,
        lore: list(p, 'lore'),
        all: all || timelineAll,
        provider: providerSpec !== undefined,
        providerRecord: record,
        json,
        withText: bool(p, 'with-text'),
        titles: !bool(p, 'no-titles'),
        timeline,
        ids,
        changesAll: changes === 'all',
        color: wantColor(deps.env, out?.tty === true),
        io,
        rt,
        env: deps.env,
        ...(out?.columns !== undefined ? { columns: out.columns } : {}),
        ...(sessionId !== undefined ? { sessionId } : {}),
        ...(report !== undefined ? { report } : {}),
        ...(card !== undefined ? { card } : {}),
        ...(persona !== undefined ? { persona } : {}),
        ...(preset !== undefined ? { preset } : {}),
        ...(chat !== undefined ? { chat } : {}),
        ...(sourceEngine !== undefined ? { sourceEngine } : {}),
        ...(turn !== undefined ? { turn } : {}),
        ...(last !== undefined ? { last } : {}),
        ...(entry !== undefined ? { entry } : {}),
        ...(seedText !== undefined ? { seed: BigInt(seedText) } : {}),
        ...(window !== undefined ? { window } : {}),
      });
    }
    default:
      throw new UsageError(`unknown command ${JSON.stringify(name)}`);
  }
}

/** Parse, dispatch, report. Returns the exit code; never throws. */
export async function main(argv: readonly string[], deps: MainDeps): Promise<number> {
  const { io } = deps;
  let debug = argv.includes('--debug');
  let home: Home | null = null;
  try {
    // Global flags may come before the command; the command's own parse accepts them anywhere.
    const headFlags = argv.includes('--stdio') ? { ...GLOBAL_FLAGS, ...COMMANDS.stdio!.flags } : GLOBAL_FLAGS;
    const head = parseArgs(argv, { flags: headFlags, short: SHORT }, { stopAtPositional: true });
    const [givenName, ...rest] = head.positionals;
    if (bool(head, 'stdio') && givenName !== undefined) throw new UsageError('--stdio takes no command');
    const name = bool(head, 'stdio') ? 'stdio' : givenName;
    if (name === 'help') {
      const topic = rest[0];
      if (topic !== undefined && !Object.hasOwn(COMMANDS, topic)) throw new UsageError(`unknown command ${JSON.stringify(topic)}`);
      io.out.write(topic !== undefined ? commandHelp(topic) : generalHelp());
      return EXIT.done;
    }
    if (name === undefined) {
      if (bool(head, 'version')) {
        io.out.write(`rp-core ${version()}\n`);
        return EXIT.done;
      }
      if (bool(head, 'help')) {
        io.out.write(generalHelp());
        return EXIT.done;
      }
      throw new UsageError('no command given');
    }
    const command = COMMANDS[name];
    if (!Object.hasOwn(COMMANDS, name) || !command) throw new UsageError(`unknown command ${JSON.stringify(name)}`);
    const p = parseArgs(rest, { flags: { ...GLOBAL_FLAGS, ...command.flags }, short: SHORT }, { command: name });
    // Globals given before the command count too (a repeat across the two halves is an error).
    for (const [k, v] of Object.entries(head.flags)) {
      if (Object.hasOwn(p.flags, k)) throw new UsageError(`--${k} given twice`, name);
      p.flags[k] = v;
    }
    debug = bool(p, 'debug');
    if (bool(p, 'help')) {
      io.out.write(commandHelp(name));
      return EXIT.done;
    }
    if (bool(p, 'version')) {
      io.out.write(`rp-core ${version()}\n`);
      return EXIT.done;
    }
    const homeFlag = str(p, 'home');
    home = resolveHome({ sandbox: bool(p, 'sandbox'), env: deps.env, ...(homeFlag !== undefined ? { home: homeFlag } : {}) });
    if (home.sandbox && debug) io.err.write(`rp-core: sandbox home ${home.dir} (removed at exit)\n`);
    return await runCommand(name, p, home, deps);
  } catch (e) {
    if (e instanceof UsageError) {
      io.err.write(`rp-core: ${e.message}\n`);
      const usage = e.command && COMMANDS[e.command] ? COMMANDS[e.command]!.usage : 'rp-core <command> [flags]; rp-core --help';
      io.err.write(`usage: ${usage}\n`);
      return EXIT.usage;
    }
    if (e instanceof CliError) {
      io.err.write(`rp-core: ${e.message}\n`);
      return e.exitCode;
    }
    if (e instanceof ConfigError) {
      // The message starts with the key path (or "line N"); the file is named once in front.
      const file = home ? join(home.dir, 'config.toml') : 'config.toml';
      io.err.write(`rp-core: config error in ${file}: ${e.message}\n`);
      return EXIT.usage;
    }
    if (e instanceof ScriptFileError) {
      io.err.write(`rp-core: ${e.message}\n`);
      return EXIT.error;
    }
    io.err.write(`rp-core: error: ${e instanceof Error ? e.message : String(e)}\n`);
    if (debug && e instanceof Error && e.stack) io.err.write(`${e.stack}\n`);
    else io.err.write('rp-core: (run with --debug for details)\n');
    return EXIT.error;
  } finally {
    home?.dispose();
  }
}

async function readAllStdin(): Promise<string> {
  return await new Response(Bun.stdin.stream()).text();
}

if (import.meta.main) {
  const io = processIo();
  const code = await main(process.argv.slice(2), {
    io,
    env: process.env,
    exit: (c) => process.exit(c),
    readStdin: readAllStdin,
    tty: process.stdin.isTTY === true && process.stdout.isTTY === true,
    stdout: { tty: process.stdout.isTTY === true, ...(process.stdout.columns ? { columns: process.stdout.columns } : {}) },
  });
  // Only exit once both channels have drained; a bare process.exit can cut a piped stdout short.
  await io.out.flush();
  await io.err.flush();
  process.exit(code);
}
