// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The book report (D-265 item 2): a header, ROOM, SUGGESTIONS, ENTRIES and CHANGES over a whole
// chat, laid out to the terminal width. Everything before CHANGES aims at one screen
// (REPORT_LINES); ENTRIES folds to stay under it.

import {
  REASON_WORDS,
  VIA_WORDS,
  count,
  engineName,
  keyList,
  noteKind,
  outcomeShort,
  percent,
  rulesOwner,
  rulesWords,
  say,
  settingWords,
  stopSentence,
  turnLabel,
  turnRange,
  viaSentence,
  windowSize,
} from '../words.ts';
import {
  entryStats,
  changes as changeFacts,
  fitName,
  isOk,
  mostCommon,
  room,
  suggestions,
  unavailableWhy,
  type EntryStat,
  type Model,
  type Suggestion,
} from './analysis.ts';
import {
  ENTRY_ROWS_MIN,
  FOLD_ENTRIES_OVER,
  FULL_LAST,
  NAMES_SHOWN,
  NAME_MAX,
  NAME_MIN,
  NAME_SHARE,
  PAIRS_SHOWN,
  REACHED_SHOWN,
  REASON_MIN,
  RECENT_CHANGES,
  REPORT_LINES,
  SUGGESTIONS_MAX,
  SUGGESTION_LINES,
} from './heuristics.ts';
import { flat, heightOf, padEnd, padStart, prose, unbreakable, width, type Line } from './width.ts';

const INDENT = '  ';
const MORE = '    ';
/** A suggestion's detail lines: one step right of where its ⚠ sentence continues. */
const DETAIL = '      ';
const P = (t: string, hang = 2): Line => prose(t, hang);
const PI = (t: string): Line => prose(INDENT + t, INDENT.length + 2);

/** Names for a fold line, at most NAMES_SHOWN, each one piece for the wrap. */
const names = (stats: readonly EntryStat[]): string[] => {
  const shown = stats.slice(0, NAMES_SHOWN).map((s) => unbreakable(s.row.name));
  return stats.length > NAMES_SHOWN ? [...shown, '…'] : shown;
};

const sizeOf = (s: EntryStat): string => (s.size !== undefined ? count(s.size) : say.sizeUnknown);

// ---- header -----------------------------------------------------------------------------------------

export function headerLines(m: Model): Line[] {
  const { doc } = m;
  const run = doc.run;
  const bookNames = m.books.map((b) => flat(b.name) || b.binding);
  const total = m.books.reduce((a, b) => a + (b.entries ?? m.rows.filter((r) => r.ref.binding === b.binding).length), 0);
  const first = m.ok[0];
  const last = m.ok.at(-1);
  const parts = [
    bookNames.length > 0 ? bookNames.join(' + ') : say.noBooks,
    say.entriesCount(total),
    say.repliesHead(m.ok.length, run.mode, first && last ? turnRange(first.index, last.index) : ''),
  ];
  const lost = m.turns.filter((t) => !isOk(t));
  if (lost.length > 0) {
    const labels = lost.slice(0, FULL_LAST).map((t) => turnLabel(t.index));
    parts.push(say.unavailableHead(lost.length, lost.length > FULL_LAST ? `${labels.join(', ')}, …` : labels.join(', ')));
  }
  if (run.filter) parts.push(say.filtered(m.rows.length));
  const lines: Line[] = [P(parts.join(' · '))];

  const scale = run.cost.scale;
  lines.push(P(say.rules(rulesWords(doc.producer.policy), m.unit, run.cost.tokenizer, scale, first?.index)));

  const diags = run.diagnostics ?? [];
  const ignored = diags.filter((d) => d.code === 'import.book_setting_ignored');
  if (ignored.length > 0) {
    const byBook = new Map<string, string[]>();
    for (const d of ignored) {
      const binding = typeof d.data?.['binding'] === 'string' ? (d.data['binding'] as string) : (d.ref?.binding ?? '');
      const field = typeof d.data?.['field'] === 'string' ? (d.data['field'] as string) : undefined;
      if (field === undefined) continue;
      const words = settingWords(field, d.data?.['value']);
      const list = byBook.get(binding) ?? [];
      if (!list.includes(words)) list.push(words);
      byBook.set(binding, list);
    }
    const one = m.books.length <= 1 && byBook.size <= 1;
    // What the rules use instead: the book's settings as the trace states them (books[].settings).
    const used = (binding: string): string | undefined => {
      const st = (m.books.find((b) => b.binding === binding) ?? m.books[0])?.settings;
      const depth = st?.['scan_depth'];
      const recursion = st?.['recursion'];
      return say.usedSettings(typeof depth === 'number' ? depth : undefined, typeof recursion === 'boolean' ? recursion : undefined);
    };
    const said = [...byBook].map(([binding, settings]) =>
      say.ignoredSettings(one ? undefined : flat(m.books.find((b) => b.binding === binding)?.name ?? '') || binding || undefined, settings, used(binding)),
    );
    if (said.length > 0) lines.push(P(said.join(' ')));
  }
  const differs = diags.some((d) => d.code === 'replay.policy_differs_from_source');
  if (differs) {
    const engine = run.source?.engine;
    const rules = rulesOwner(doc.producer.policy);
    lines.push(P(engine === undefined || engine === 'unknown' ? say.sourceUnknown(rules) : say.sourceDiffers(engineName(engine), rules)));
  }
  const others = diags.filter((d) => d.code !== 'import.book_setting_ignored' && d.code !== 'replay.policy_differs_from_source');
  if (others.length > 0) {
    const kinds = [...new Set(others.map((d) => noteKind(d.code)))];
    lines.push(P(say.otherNotes(others.length, kinds)));
  }
  return lines;
}

// ---- ROOM -------------------------------------------------------------------------------------------

function roomLines(m: Model, stats: readonly EntryStat[]): Line[] {
  const r = room(m, stats);
  const lines: Line[] = [{ head: say.room }];
  if (m.ok.length === 0) return [...lines, INDENT + say.noReplies];
  if (r.unlimited) lines.push(INDENT + say.noBudget);
  else if (r.limit !== undefined) {
    const lim =
      r.limitLow !== undefined && r.limitHigh !== undefined && r.limitLow !== r.limitHigh
        ? `${count(r.limitLow)}–${count(r.limitHigh)}`
        : count(r.limit);
    // The creator's setting is a share of the window after the reply's reserve: say it so when the
    // trace states both and the limit is that share (it is not when something else took a part).
    const share = m.doc.run.settings?.['budget_share'];
    const reserve = m.doc.run.settings?.['reserve'];
    const asShare =
      r.window !== undefined && typeof share === 'number' && typeof reserve === 'number' && Math.abs(share * (r.window - reserve) - r.limit) <= 1
        ? say.ofWindowAfter(percent(share), windowSize(r.window), count(reserve))
        : undefined;
    const ofWindow = asShare ?? (r.window !== undefined ? say.ofWindow(percent(r.limit / r.window), windowSize(r.window)) : undefined);
    lines.push(PI(say.budget(lim, m.unit, ofWindow, r.fill !== undefined ? percent(r.fill) : undefined)));
  }
  if (!r.unlimited) {
    if (r.full.length > 0) {
      const last = r.full.slice(-FULL_LAST).map((t) => turnLabel(t.index));
      lines.push(PI(say.fullAndCutting(r.full.length, m.ok.length, last)));
    } else lines.push(INDENT + say.neverFull);
  }
  if (r.alwaysOn.length > 0) {
    const share = r.limit !== undefined && r.limit > 0 ? percent(r.alwaysOnUnits / r.limit) : undefined;
    const head = say.alwaysOn(r.alwaysOn.length, count(r.alwaysOnUnits), m.unit, share, r.missedEntries + r.grouped === 0);
    const grouped = r.grouped > 0 ? say.alwaysOnGrouped(r.grouped) : '';
    const missed = r.missedEntries > 0 ? say.alwaysOnMissed(r.missedEntries, r.missedReplies) : '';
    lines.push(PI(`${head}${grouped}${missed}.`));
  } else lines.push(INDENT + say.noAlwaysOn);
  return lines;
}

// ---- SUGGESTIONS ------------------------------------------------------------------------------------

/** A section head with its note: wraps, the note continuing under itself. */
const sectionHead = (name: string, note: string): Line => ({ head: `${name}  ${note}`, hang: width(name) + 2 });

/**
 * A suggestion's lines: its ⚠ sentence, then detail sentences (wrapped as prose) or blocks laid out
 * already (the pairs).
 */
function suggestionLines(m: Model, s: Suggestion): [string, ...(string | Line[])[]] {
  switch (s.kind) {
    case 'placement': {
      if (s.items.length === 1) {
        const e = s.items[0]!;
        const turns = e.placementStops.slice(0, FULL_LAST).map((p) => turnLabel(p.turn.index));
        const p = e.placementStops[0]!;
        const list = e.placementStops.length > FULL_LAST ? `${turns.join(', ')}, …` : turns.join(', ');
        return [say.placementOne(e.row.name, e.placementStops.length, list, stopSentence(p.d, m.ctx(p.turn)))];
      }
      const rows = s.items.slice(0, SUGGESTION_LINES - 1).map((e) => {
        const p = e.placementStops[0]!;
        return say.placementRow(unbreakable(e.row.name), e.placementStops.length, stopSentence(p.d, m.ctx(p.turn)));
      });
      return [say.placementMany(s.items.length), ...rows];
    }
    case 'pairs': {
      const shown = s.pairs.slice(0, PAIRS_SHOWN);
      const left = shown.map((p) => say.sizedItem(p.a.row.name, sizeOf(p.a)));
      const w = Math.max(...left.map(width));
      const head = say.pairsHead(s.pairs.length, count(s.saves), m.unit);
      const rows = shown.map((p, i) => ({
        left: left[i]!,
        right: say.sizedItem(p.b.row.name, sizeOf(p.b)),
        keys: m.o.hide || p.keys.length === 0 ? undefined : keyList(p.keys, 2),
      }));
      // The pairs are a table: every row laid out the same way, never broken inside a name. A row
      // with its keys when every one fits; else the keys on a line of their own; else the right
      // entry on the line under the left one, its keys after it (wrapping under it).
      const W = m.o.width;
      const UNDER = `${DETAIL}  `;
      const fits = (keys: boolean): boolean =>
        rows.every((r) => width(DETAIL + say.pairRow(padEnd(r.left, w), r.right, keys ? r.keys : undefined)) <= W);
      const blocks: Line[][] = fits(true)
        ? rows.map((r) => [DETAIL + say.pairRow(padEnd(r.left, w), r.right, r.keys)])
        : fits(false)
          ? rows.map((r) => [DETAIL + say.pairRow(padEnd(r.left, w), r.right, undefined), ...(r.keys ? [prose(UNDER + r.keys, UNDER.length)] : [])])
          : rows.map((r) => [
              `${DETAIL}${r.left}  ⇄`,
              prose(`${UNDER}${r.right}${r.keys ? `  ${r.keys}` : ''}`, UNDER.length, UNDER.length + r.right.length),
            ]);
      return [s.pairs.length > PAIRS_SHOWN ? `${head} ${say.morePairs(s.pairs.length - PAIRS_SHOWN)}` : head, ...blocks];
    }
    case 'budget': {
      const head = s.full ? say.budgetFull(s.cut, s.n, s.fill !== undefined ? percent(s.fill) : undefined) : say.budgetSome(s.cut, s.n);
      if (s.top.length === 0) return [head];
      return [head, say.cutMost(s.top.map((e) => unbreakable(say.cutItem(e.row.name, sizeOf(e), e.budgetStops))))];
    }
    case 'recursion': {
      const head = say.recursionShare(s.k, s.n, count(s.units), m.unit, turnLabel(s.turn.index));
      return s.wakers.length > 0 ? [head, say.wakers(s.wakers.map((r) => unbreakable(m.nameOf(r))))] : [head];
    }
    case 'costly': {
      const limit = room(m, []).limit;
      const share = (e: EntryStat): string | undefined => (limit !== undefined && limit > 0 && e.size !== undefined ? percent(e.size / limit) : undefined);
      if (s.items.length === 1) return [say.costlyOne(s.items[0]!.row.name, sizeOf(s.items[0]!), share(s.items[0]!))];
      return [say.costlyMany(s.items.map((e) => unbreakable(say.sizedItem(e.row.name, share(e) !== undefined ? `${sizeOf(e)} (${share(e)!})` : sizeOf(e)))))];
    }
    case 'common': {
      const keys = m.o.hide ? undefined : keyList(s.keys, 4);
      if (s.excluding) {
        const last = s.stat.sentTurns.slice(-REACHED_SHOWN).map((t) => turnLabel(t.index));
        return [say.commonExcluding(s.stat.row.name, keys), say.reachedOn(s.stat.sent, last)];
      }
      return [say.commonPlain(s.stat.row.name, sizeOf(s.stat), keys, percent(s.share))];
    }
    case 'never': {
      const rows = s.items.map((e) => unbreakable(say.neverSentRow(e.row.name, mostCommon(e.shorts) ?? say.dash)));
      const shown = rows.slice(0, NAMES_SHOWN);
      const list = rows.length > NAMES_SHOWN ? [...shown, '…'] : shown;
      return [say.neverSent(s.items.length), list.join(', '), ...(s.off > 0 ? [say.switchedOffToo(s.off)] : [])];
    }
    default: {
      const unknown: never = s;
      return [String(unknown)];
    }
  }
}

function suggestionsLines(m: Model, stats: readonly EntryStat[]): Line[] {
  const all = suggestions(m, stats, room(m, stats)).slice(0, SUGGESTIONS_MAX);
  const lines: Line[] = [sectionHead(say.suggestions, say.suggestionsNote)];
  if (all.length === 0) return [...lines, INDENT + say.nothingToSuggest];
  for (const s of all) {
    const [first, ...rest] = suggestionLines(m, s).slice(0, SUGGESTION_LINES) as ReturnType<typeof suggestionLines>;
    lines.push(prose(`${INDENT}⚠ ${first}`, MORE.length));
    for (const l of rest) lines.push(...(typeof l === 'string' ? [prose(DETAIL + l, DETAIL.length + 2)] : l));
  }
  return lines;
}

// ---- ENTRIES ----------------------------------------------------------------------------------------

function entryReason(s: EntryStat): string {
  if (s.reached === 0) return say.notInBooks;
  if (s.sent === s.reached) return s.constant ? VIA_WORDS.constant.short : say.dash;
  const common = mostCommon(s.shorts) ?? say.dash;
  // A stop at placement is a preset bug: name it even when it is not the most common reason.
  const placed = s.placementStops[0]?.d;
  const short = placed ? outcomeShort(placed) : undefined;
  return short !== undefined && short !== common ? `${common} ${say.alongside(s.placementStops.length, short)}` : common;
}

function entriesLines(m: Model, stats: readonly EntryStat[], room: number): Line[] {
  const W = m.o.width;
  const n = m.ok.length;
  if (stats.length === 0) return [{ head: say.entries }, INDENT + (m.ok.length === 0 && m.turns.length > 0 ? say.noDecisions : say.noEntries)];

  let rows = [...stats];
  const folds: string[] = [];
  if (stats.length > FOLD_ENTRIES_OVER) {
    const every = rows.filter((s) => n > 0 && s.sent === n);
    if (every.length > 1) {
      folds.push(say.sentEveryFold(every.length, names(every)));
      rows = rows.filter((s) => !every.includes(s));
    }
  }
  const allowed = Math.max(ENTRY_ROWS_MIN, room);
  // A fold is prose and can take more than one terminal line.
  const foldsHeight = (): number => heightOf(folds.map(PI), W);
  if (rows.length + foldsHeight() > allowed) {
    const quiet = rows.filter((s) => s.sent === 0 && s.reached > 0 && mostCommon(s.shorts) === REASON_WORDS.no_key_match.short);
    if (quiet.length > 1) {
      folds.push(say.neverMentionedFold(quiet.length, names(quiet)));
      rows = rows.filter((s) => !quiet.includes(s));
    }
  }
  let hidden = 0;
  if (rows.length + foldsHeight() > allowed) {
    const keep = Math.max(0, allowed - foldsHeight() - 1);
    hidden = rows.length - keep;
    rows = rows.slice(0, keep);
  }

  const nameW = Math.max(NAME_MIN, Math.min(Math.max(0, ...rows.map((s) => width(s.row.name))), NAME_MAX, Math.floor(NAME_SHARE * W)));
  const sentW = Math.max(width(say.sentColumn), 2 * String(n).length + 3);
  const reasonW = W - INDENT.length - nameW - 2 - sentW - 4;
  const withReason = reasonW >= REASON_MIN;
  // The reason column's label: the short one when the long one would be cut.
  const reasonLabel = width(say.reasonColumn) <= reasonW ? say.reasonColumn : say.reasonColumnShort;
  const head = `${padEnd(say.entries, INDENT.length + nameW + 2)}${padStart(say.sentColumn, sentW)}${withReason ? `    ${reasonLabel}` : ''}`;
  const lines: Line[] = [{ head }];
  for (const f of folds) lines.push(PI(f));
  for (const s of rows) {
    const reason = withReason ? `    ${entryReason(s)}` : '';
    lines.push(`${INDENT}${fitName(s.row, nameW)}  ${padStart(say.sentOf(s.sent, n), sentW)}${reason}`);
  }
  if (hidden > 0) lines.push(INDENT + say.moreEntries(hidden));
  return lines;
}

// ---- CHANGES ----------------------------------------------------------------------------------------

export function changesLines(m: Model): Line[] {
  const facts = changeFacts(m);
  const lines: Line[] = [sectionHead(say.changes, say.changesNote)];
  if (m.turns.length === 0) return [...lines, INDENT + say.noReplies];
  if (facts.comeAndGo.length > 0) {
    const shown = facts.comeAndGo.slice(0, NAMES_SHOWN).map((r) => unbreakable(r.name));
    lines.push(PI(say.comeAndGo(facts.comeAndGo.length > NAMES_SHOWN ? [...shown, '…'] : shown, facts.comeAndGo.length)));
  }
  let items = facts.items;
  const changed = items.filter((i) => i.kind !== 'start');
  if (m.o.changes === 'recent' && changed.length > RECENT_CHANGES) {
    lines.push(INDENT + say.earlier(changed.length - RECENT_CHANGES));
    items = changed.slice(-RECENT_CHANGES);
  }
  const labelW = Math.max(0, ...items.map((i) => width(turnLabel(i.turn.index))));
  const pad = ' '.repeat(labelW);
  // Continuation lines start under the sentence, after the label and the ✓/✗ mark.
  const hang = INDENT.length + labelW + 4;
  for (const item of items) {
    const label = padEnd(turnLabel(item.turn.index), labelW);
    switch (item.kind) {
      case 'start':
        lines.push(`${INDENT}${label}  ${say.startsWith(item.sent, item.total)}`);
        break;
      case 'usual': {
        const said = [...item.added.map((r) => say.addedShort(r.name)), ...item.removed.map((r) => say.removedShort(r.name))].map(unbreakable);
        lines.push(prose(`${INDENT}${label}  ${said.length > 0 ? say.backToUsualWith(said) : say.backToUsual}`, hang));
        break;
      }
      case 'unavailable':
        lines.push(prose(`${INDENT}${label}  ${say.unavailable(unavailableWhy(item.turn))}`, hang));
        break;
      case 'diff': {
        const ctx = m.ctx(item.turn);
        const said = [
          ...item.added.map((a) => say.added(a.row.name, viaSentence(a.d, ctx))),
          ...item.removed.map((r) => say.removed(r.row.name, stopSentence(r.d, ctx))),
        ];
        said.forEach((s, i) => lines.push(prose(`${INDENT}${i === 0 ? label : pad}  ${s}`, hang)));
        break;
      }
      default: {
        const unknown: never = item;
        lines.push(String(unknown));
      }
    }
  }
  if (changed.length === 0 && m.ok.length > 1) lines.push(INDENT + (facts.comeAndGo.length > 0 ? say.onlyComeAndGo : say.noChanges));
  return lines;
}

// ---- the whole report -------------------------------------------------------------------------------

/** The book report's lines: header, ROOM, SUGGESTIONS, ENTRIES, CHANGES (blank lines between). */
export function reportLines(m: Model): Line[] {
  const stats = entryStats(m);
  const before: Line[] = [...headerLines(m), '', ...roomLines(m, stats), '', ...suggestionsLines(m, stats), ''];
  // ENTRIES gets what is left of the screen (in terminal lines, wrapped prose counted as it prints):
  // its head, its rows, and the blank before CHANGES.
  const entries = entriesLines(m, stats, REPORT_LINES - heightOf(before, m.o.width) - 2);
  return [...before, ...entries, '', ...changesLines(m)];
}
