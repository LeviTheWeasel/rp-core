// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The human views of `rp-core explain` (D-252, trace v0 spec §5), drawn from the trace document
// itself and nothing else, so the text never says more than --json would:
// - per turn, one line per decision: ✅ delivered, ❌ stopped, ⚠️ fired but not sent (stopped at
//   placement, or fired with empty text); the ref and title; how it fired or why it stopped, in
//   words with the numbers; where it went and its units;
// - with --all, after the turns, the timeline (· no key matched, ✓ delivered, ✗ + a letter);
// - with --entry, that entry's history across the turns instead.
// Entry text appears only where the document carries it (`text`, which the builder sets only with
// --with-text and only on delivered and fired-empty decisions), so an unsent outlet's text can never
// reach the screen through this file.

import { refLabel } from '../explain/output.ts';
import type {
  TraceAnchor,
  TraceDecision,
  TraceDocument,
  TraceReason,
  TraceRef,
  TraceTurn,
  TraceVia,
} from '../explain/types.ts';
import type { Style } from './repl-render.ts';

/** Per-turn lines before the quiet ones (no key matched, disabled) are folded into one count line. */
const TURN_LINES = 40;
/** The widest entry label in the timeline before it is cut with '…'. */
const LABEL_MAX = 40;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const quote = (s: string): string => `«${s}»`;
const keysText = (keys: readonly string[] | undefined): string => (keys ?? []).map(quote).join(', ');
const messages = (n: number): string => plural(n, 'more message', 'more messages');
/** A share in [0, 1] as a percentage with one decimal, as ST's probability field reads. */
const percent = (x: number): string => `${(Math.round(x * 1000) / 10).toString()} %`;

/** An anchor in words: "after character", "depth 2 (system)", "outlet «scene»". */
export function anchorWords(a: TraceAnchor): string {
  switch (a.anchor) {
    case 'before_character':
      return 'before character';
    case 'after_character':
      return 'after character';
    case 'before_examples':
      return 'before examples';
    case 'after_examples':
      return 'after examples';
    case 'before_scenario':
      return 'before scenario';
    case 'after_scenario':
      return 'after scenario';
    case 'author_note_top':
      return "author's note, top";
    case 'author_note_bottom':
      return "author's note, bottom";
    case 'at_depth':
      return `depth ${a.depth ?? 0}${a.role ? ` (${a.role})` : ''}`;
    case 'named':
      return a.outlet !== undefined ? `outlet ${quote(a.outlet)}` : 'a named outlet';
    case 'personality_append':
      return 'after personality';
    case 'scenario_append':
      return 'after scenario text';
    case 'other':
      return 'another place';
    default: {
      const unknown: never = a.anchor;
      return String(unknown);
    }
  }
}

/** How a decision triggered, in words: "key «mill»", "sticky, 2 more messages", "recursion «x» (pass 2)". */
export function viaWords(d: TraceDecision): string {
  const via: TraceVia | undefined = d.via;
  if (via === undefined) return 'fired';
  const keys = keysText(d.matched_keys);
  switch (via) {
    case 'constant':
      return 'constant';
    case 'key':
      return keys ? `key ${keys}` : 'key';
    case 'secondary':
      return keys ? `keys ${keys} with secondary` : 'secondary keys';
    case 'sticky': {
      const left = d.timers?.sticky_left;
      return left !== undefined ? `sticky, ${messages(left)}` : 'sticky';
    }
    case 'recursion':
      return `recursion${keys ? ` ${keys}` : ''}${d.pass !== undefined ? ` (pass ${d.pass})` : ''}`;
    case 'regex':
      return keys ? `regex ${keys}` : 'regex';
    case 'tag':
      return 'tag';
    case 'semantic':
      return 'semantic match';
    case 'manual':
      return 'manual';
    default: {
      const unknown: never = via;
      return String(unknown);
    }
  }
}

/** Why a decision stopped, in words with its numbers ("budget: needs 210, 36 left"). */
export function stopWords(d: TraceDecision): string {
  const reason: TraceReason | undefined = d.reason;
  if (reason === undefined) return `stopped${d.stopped_at ? ` at ${d.stopped_at}` : ''}`;
  const keys = keysText(d.matched_keys);
  const requested = d.placement?.requested;
  switch (reason) {
    case 'disabled':
      return 'disabled';
    case 'delay': {
      const left = d.timers?.delay_left;
      return left !== undefined ? `delay: ${messages(left)}` : 'delayed';
    }
    case 'cooldown': {
      const left = d.timers?.cooldown_left;
      return left !== undefined ? `cooldown: ${messages(left)}` : 'cooling down';
    }
    case 'window':
      return 'outside its message window';
    case 'generation_type':
      return 'not for this kind of generation';
    case 'character_filter':
      return 'filtered out for this character';
    case 'greeting':
      return 'not on a greeting';
    case 'manual_not_requested':
      return 'manual, not requested';
    case 'unsupported_condition':
      return 'has a condition this engine does not support';
    case 'no_key_match':
      return 'no key matched';
    case 'secondary_logic':
      return keys ? `key ${keys} matched, but the secondary keys did not` : 'the secondary keys did not match';
    case 'regex_error':
      return `a regex key does not compile${d.regex_errors?.length ? `: ${d.regex_errors.join(', ')}` : ''}`;
    case 'exclude_recursion':
      return 'only recursion matched it, and it excludes recursion';
    case 'recursion_limit':
      return `recursion would wake it on pass ${d.pass ?? '?'}, past the limit`;
    case 'chance':
      return d.roll !== undefined
        ? `chance: rolled ${percent(d.roll.value)}, needed below ${percent(d.roll.needed)}`
        : 'chance: probability 0, never rolled';
    case 'group_lost': {
      const g = d.group;
      if (g === undefined) return 'lost its group';
      return `lost group ${quote(g.name)}${g.winner ? ` to ${refLabel(g.winner)}` : ''}`;
    }
    case 'budget_cut':
      return `budget: needs ${d.cost?.units ?? '?'}, ${d.cost?.left ?? '?'} left`;
    case 'budget_overflowed':
      return `budget overflowed, not tried (needs ${d.cost?.units ?? '?'})`;
    case 'unbound_outlet':
      if (requested?.outlet === undefined && requested?.anchor === 'other') return 'fired, but its outlet has no name → not sent';
      return `fired, but ${requested?.outlet !== undefined ? `outlet ${quote(requested.outlet)}` : 'its outlet'} is not in the preset → not sent`;
    case 'unbound_slot':
      return `fired, but the preset has no place for ${requested ? anchorWords(requested) : 'its slot'} → not sent`;
    case 'disallowed_role':
      return 'fired, but its role is not allowed there → not sent';
    default: {
      const unknown: never = reason;
      return String(unknown);
    }
  }
}

/** ✅ delivered, ⚠️ fired but not sent (placement stop, empty text), ❌ any other stop. */
export function decisionIcon(d: TraceDecision): string {
  if (d.result === 'delivered') return '✅';
  if (d.result === 'fired_empty' || d.stopped_at === 'placement') return '⚠️';
  return '❌';
}

/** The words of one decision after its ref: how it fired and where it went, or why it stopped. */
export function decisionWords(d: TraceDecision, turn: TraceTurn): string {
  switch (d.result) {
    case 'delivered': {
      const at = d.placement?.delivery !== undefined ? turn.deliveries[d.placement.delivery] : undefined;
      const where = at ? anchorWords(at.at) : d.placement ? anchorWords(d.placement.requested) : 'the request';
      // #N numbers the request's messages as `preview` does (1-based); the JSON's `message` is 0-based.
      const msg = at?.message !== undefined ? ` in #${at.message + 1}` : '';
      return `${viaWords(d)} → ${where}${msg}${d.cost ? ` · ${d.cost.units}` : ''}`;
    }
    case 'fired_empty':
      return `${viaWords(d)}, but its text is empty → nothing to send`;
    case 'stopped':
      return stopWords(d);
    default: {
      const unknown: never = d.result;
      return String(unknown);
    }
  }
}

const label = (d: TraceDecision): string => `${refLabel(d.ref)}${d.title?.trim() ? ` "${d.title.trim()}"` : ''}`;

/** The text a decision carries (--with-text), indented under its line. */
function textLines(d: TraceDecision, indent: string, style: Style): string[] {
  if (d.text === undefined) return [];
  if (d.text === '') return [style.dim(`${indent}(empty)`)];
  return d.text.split('\n').map((l) => style.dim(`${indent}│ ${l}`));
}

/** A no-key-match or disabled decision: a large book's bulk, folded when there are many. */
const isQuiet = (d: TraceDecision): boolean => d.result === 'stopped' && (d.reason === 'no_key_match' || d.reason === 'disabled');

/** One turn's head line: where it is, what kind, its seed. */
function turnHead(t: TraceTurn): string {
  const parts = [`turn t${t.index}`];
  if (t.message_id !== undefined) parts.push(`message ${t.message_id.slice(0, 8)}`);
  if (t.generation !== 'normal') parts.push(t.generation);
  parts.push(`chat length ${t.chat_length}`);
  if (t.seed !== undefined) parts.push(`seed ${t.seed}`);
  return parts.join(' · ');
}

/** The totals line under a turn. */
function turnTotals(t: TraceTurn): string {
  const delivered = t.entries.filter((d) => d.result === 'delivered').length;
  const notSent = t.entries.filter((d) => d.result === 'fired_empty' || d.stopped_at === 'placement').length;
  const parts = [`${delivered} of ${plural(t.entries.length, 'entry', 'entries')} delivered`];
  if (notSent > 0) parts.push(`${notSent} fired but not sent`);
  const limit = t.budget.limit;
  parts.push(`budget ${t.budget.used}${limit !== undefined && limit !== null ? ` of ${limit}` : ''}${t.budget.overflowed ? ', overflowed' : ''}`);
  if (t.passes !== undefined && t.passes > 1) parts.push(plural(t.passes, 'pass', 'passes'));
  return parts.join(' · ');
}

function diagnosticLines(t: TraceTurn, style: Style, indent: string): string[] {
  return (t.diagnostics ?? []).map((d) =>
    style.dim(`${indent}${d.severity}: ${d.message ?? d.code}${d.ref ? ` [${refLabel(d.ref)}]` : ''} (${d.code})`),
  );
}

/** The per-turn view: one line per decision (the quiet bulk folded past TURN_LINES), totals, diagnostics. */
export function renderTurn(t: TraceTurn, style: Style): string {
  const lines = [style.bold(turnHead(t))];
  if (t.entries.length === 0) lines.push(style.dim('  no lore entries in the books read'));
  const quiet = t.entries.filter(isQuiet);
  const fold = t.entries.length > TURN_LINES;
  const shown = fold ? t.entries.filter((d) => !isQuiet(d)) : t.entries;
  const width = Math.max(0, ...shown.map((d) => label(d).length));
  for (const d of shown) {
    const line = `  ${decisionIcon(d)} ${label(d).padEnd(width)}  ${decisionWords(d, t)}`;
    lines.push(d.result === 'stopped' && d.stopped_at !== 'placement' ? style.dim(line) : line);
    lines.push(...textLines(d, '       ', style));
  }
  if (fold && quiet.length > 0) {
    const none = quiet.filter((d) => d.reason === 'no_key_match').length;
    const off = quiet.length - none;
    const what = [...(none > 0 ? [`no key matched ${none}`] : []), ...(off > 0 ? [`disabled ${off}`] : [])].join(', ');
    lines.push(style.dim(`  ❌ ${plural(quiet.length, 'more entry', 'more entries')}: ${what} (--entry book:id shows one)`));
  }
  lines.push(`  ${turnTotals(t)}`);
  lines.push(...diagnosticLines(t, style, '  '));
  return lines.join('\n');
}

// ---- timeline (--all) --------------------------------------------------------------------------

/** The timeline letter of a stop (spec §5 uses b for budget, c for chance). Capitals: reasons rp-core never gives. */
export function reasonLetter(reason: TraceReason): { letter: string; words: string } {
  switch (reason) {
    case 'disabled':
      return { letter: 'x', words: 'disabled' };
    case 'delay':
      return { letter: 'd', words: 'delay' };
    case 'cooldown':
      return { letter: 'w', words: 'cooldown' };
    case 'no_key_match':
      return { letter: 'k', words: 'no key matched' };
    case 'secondary_logic':
      return { letter: 's', words: 'secondary keys' };
    case 'regex_error':
      return { letter: 'r', words: 'regex error' };
    case 'exclude_recursion':
      return { letter: 'e', words: 'excludes recursion' };
    case 'recursion_limit':
      return { letter: 'l', words: 'recursion limit' };
    case 'chance':
      return { letter: 'c', words: 'chance' };
    case 'group_lost':
      return { letter: 'g', words: 'lost its group' };
    case 'budget_cut':
      return { letter: 'b', words: 'budget' };
    case 'budget_overflowed':
      return { letter: 'o', words: 'budget overflowed, not tried' };
    case 'unbound_outlet':
      return { letter: 'u', words: 'outlet not in the preset' };
    case 'unbound_slot':
      return { letter: 'p', words: 'slot not in the preset' };
    case 'window':
      return { letter: 'W', words: 'message window' };
    case 'generation_type':
      return { letter: 'T', words: 'generation type' };
    case 'character_filter':
      return { letter: 'F', words: 'character filter' };
    case 'greeting':
      return { letter: 'G', words: 'greeting' };
    case 'manual_not_requested':
      return { letter: 'M', words: 'manual, not requested' };
    case 'unsupported_condition':
      return { letter: 'U', words: 'unsupported condition' };
    case 'disallowed_role':
      return { letter: 'R', words: 'role not allowed' };
    default: {
      const unknown: never = reason;
      return { letter: '?', words: String(unknown) };
    }
  }
}

/** One timeline cell: · no key matched, ✓ delivered, ○ fired empty, ✗ + letter, blank when not decided that turn. */
function cell(d: TraceDecision | undefined, used: Map<string, string>): string {
  if (d === undefined) return '';
  if (d.result === 'delivered') return '✓';
  if (d.result === 'fired_empty') {
    used.set('○', 'fired, empty text');
    return '○';
  }
  if (d.reason === undefined) return '✗';
  if (d.reason === 'no_key_match') return '·';
  const { letter, words } = reasonLetter(d.reason);
  used.set(letter, words);
  return `✗${letter}`;
}

/** Every ref the turns decided, books in run.books order, entries in book order (first seen). */
function rowsOf(doc: TraceDocument): { ref: TraceRef; title?: string }[] {
  const byBook = new Map<string, Map<string, { ref: TraceRef; title?: string }>>();
  for (const b of doc.run.books) byBook.set(b.binding, new Map());
  for (const t of doc.turns) {
    for (const d of t.entries) {
      let book = byBook.get(d.ref.binding);
      if (!book) byBook.set(d.ref.binding, (book = new Map()));
      if (!book.has(d.ref.entry)) book.set(d.ref.entry, { ref: d.ref, ...(d.title?.trim() ? { title: d.title.trim() } : {}) });
    }
  }
  return [...byBook.values()].flatMap((m) => [...m.values()]);
}

const cut = (s: string, max: number): string => (Array.from(s).length > max ? `${Array.from(s).slice(0, max - 1).join('')}…` : s);

/** The --all timeline: a row per entry, a column per turn, then the legend. */
export function renderTimeline(doc: TraceDocument, style: Style): string {
  const rows = rowsOf(doc);
  if (doc.turns.length === 0 || rows.length === 0) return style.dim('timeline: nothing to show');
  const labels = rows.map((r) => cut(`${refLabel(r.ref)}${r.title ? ` "${r.title}"` : ''}`, LABEL_MAX));
  const width = Math.max('entry'.length, ...labels.map((l) => Array.from(l).length));
  const heads = doc.turns.map((t) => `t${t.index}`);
  const colWidth = Math.max(3, ...heads.map((h) => h.length + 1));
  const pad = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - Array.from(s).length));
  const used = new Map<string, string>();
  const lines = [style.bold(`${pad('entry', width)}  ${heads.map((h) => pad(h, colWidth)).join('').trimEnd()}`)];
  rows.forEach((r, i) => {
    const cells = doc.turns.map((t) => {
      const d = t.entries.find((x) => x.ref.binding === r.ref.binding && x.ref.entry === r.ref.entry);
      return pad(cell(d, used), colWidth);
    });
    lines.push(`${pad(labels[i]!, width)}  ${cells.join('').trimEnd()}`);
  });
  const legend = ['· no key matched', '✓ delivered', ...[...used].map(([l, w]) => (l === '○' ? `○ ${w}` : `✗${l} ${w}`))];
  lines.push(style.dim(legend.join(' · ')));
  return lines.join('\n');
}

// ---- one entry's history (--entry) -------------------------------------------------------------

/** A turn's outcome for an entry in a few words, for the history line. */
function outcomeWords(d: TraceDecision | undefined): string {
  if (d === undefined) return 'not in the books read';
  switch (d.result) {
    case 'delivered':
      return 'delivered';
    case 'fired_empty':
      return 'fired with empty text';
    case 'stopped':
      return stopWords(d);
    default: {
      const unknown: never = d.result;
      return String(unknown);
    }
  }
}

/**
 * --entry: "harbor:mill "Mill": delivered on t2, t3; on t4 lost group «weather» to harbor:rain"
 * (neighbouring turns with the same outcome share a segment), then the turn lines with the numbers.
 */
export function renderEntryHistory(doc: TraceDocument, ref: TraceRef, style: Style): string {
  const pick = (t: TraceTurn): TraceDecision | undefined => t.entries.find((d) => d.ref.binding === ref.binding && d.ref.entry === ref.entry);
  const title = doc.turns.map(pick).find((d) => d?.title?.trim())?.title?.trim();
  const segments: { words: string; turns: string[] }[] = [];
  for (const t of doc.turns) {
    const words = outcomeWords(pick(t));
    const last = segments.at(-1);
    if (last && last.words === words) last.turns.push(`t${t.index}`);
    else segments.push({ words, turns: [`t${t.index}`] });
  }
  const history = segments.map((s) => (s.words === 'delivered' ? `delivered on ${s.turns.join(', ')}` : `on ${s.turns.join(', ')} ${s.words}`)).join('; ');
  const lines = [style.bold(`${refLabel(ref)}${title ? ` "${title}"` : ''}`), `  ${history || 'no turns'}`];
  const width = Math.max(0, ...doc.turns.map((t) => `t${t.index}`.length));
  for (const t of doc.turns) {
    const d = pick(t);
    if (!d) continue;
    lines.push(`  ${`t${t.index}`.padEnd(width)}  ${decisionIcon(d)} ${decisionWords(d, t)}`);
    lines.push(...textLines(d, `  ${' '.repeat(width)}     `, style));
    lines.push(...diagnosticLines(t, style, `  ${' '.repeat(width)}  `));
  }
  return lines.join('\n');
}

// ---- the whole view ----------------------------------------------------------------------------

/** The document's head: the mode in words, the books and the units. */
function docHead(doc: TraceDocument): string[] {
  const run = doc.run;
  const how =
    run.mode === 'recorded'
      ? "recorded session: each answer's lore recomputed from its seed with today's books, preset and config"
      : run.mode === 'replayed'
        ? `replayed from files: timers simulated turn by turn, seeds derived from --seed ${run.seed}`
        : 'preview';
  const books = run.books.map((b) => `${b.binding} "${b.name}" (${b.scope}${b.entries !== undefined ? `, ${plural(b.entries, 'entry', 'entries')}` : ''})`);
  const scale = run.settings?.['token_scale'];
  const units =
    run.cost.method === 'tokenizer'
      ? `${run.cost.tokenizer ?? 'tokenizer'} tokens${typeof scale === 'number' && scale !== 1 ? ` ×${scale.toFixed(2)}` : ''}`
      : run.cost.method;
  return [
    `explain · ${how}`,
    `books: ${books.length > 0 ? books.join(', ') : 'none'}`,
    `units: ${units}; ✅ delivered · ❌ stopped · ⚠️ fired but not sent`,
  ];
}

export interface ExplainView {
  /** --all: the timeline after the turns. */
  all: boolean;
  /** --entry: that entry's history instead of the turns. */
  entry?: TraceRef;
}

/** Everything `rp-core explain` prints on stdout without --json. */
export function renderExplain(doc: TraceDocument, view: ExplainView, style: Style): string {
  const out = [docHead(doc).join('\n')];
  if (doc.turns.length === 0) {
    out.push('no turn could be explained');
    return out.join('\n\n');
  }
  if (view.entry) {
    out.push(renderEntryHistory(doc, view.entry, style));
    return out.join('\n\n');
  }
  for (const t of doc.turns) out.push(renderTurn(t, style));
  if (view.all) out.push(renderTimeline(doc, style));
  return out.join('\n\n');
}
