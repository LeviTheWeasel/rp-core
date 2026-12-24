// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Experiment against the MORS Trace 0.3 revised draft (PR #10, aba2f60); not a producer; will change or go when the
// text settles (lead's note D-323).
//
// A seeded synthetic long chat for the Lantern example preset, written as `mors.preset.case` documents (one per
// sampled turn), for the size measurement in size.ts. All text is generated from a small neutral word list; nothing
// comes from any real chat, card, book or preset beyond the Lantern example preset itself (its option ids, capture
// tags and the `<sign>` markup it defines).
//
// Shape (aggregate figures only, from a long private chat that is not in the repository; the generated chat's own means
// are 5 926 and 301 characters, at any rumour rate):
// - assistant messages: target mean ~5 700 characters, long tail (largest ~35 000 in ~280 messages): log-normal,
//   sigma 0.65;
// - user messages: target mean ~260 characters, log-normal, sigma 0.8;
// - a 25-entry book of ~3 200 characters per entry; ~6 entries delivered per turn (4 before the character, 1 after,
//   1 at depth), chosen per turn with some carry-over from the turn before.
// Lantern state: every accepted reply carries the commit the preset would make (visits +1 from the `setup` block, the
// barkeep pick on the first reply, the `mood` capture, and the `rumour` capture's remove+push at a set rate), so the
// history replay (Preset §9.6) gives the state without running the turns one by one. Stored texts have the capture
// tags stripped and long ellipses normalised, as the preset's commit stage would leave them; one assistant message in
// four keeps a `<sign>…</sign>` line, which the `sign_prompt_trim` prompt transform removes at depth 2 and deeper.
//
// Turn t (1-based) is the t-th answer: its history is the greeting, t − 1 exchanges and the t-th user message (2t
// messages); its reply is the raw text of the t-th assistant message. Histories are prefixes of one chat, so the
// sampled cases are consistent with each other.
//
// Template accumulator (`accumulator: true`, with `withLedger` on the preset): an original addition to the Lantern
// preset, a chat list variable `ledger` that an early block rewrites on every turn with a template `set` of the whole
// list (`push(chat.ledger, 'Evening N: the room was <mood>.')`). Each reply's commit then carries that `set` with the
// whole list, as the template stage would leave it, so the replay gives the ledger of t − 1 evenings at turn t.

import type { CaseDocument, CaseHistoryMessage } from '../../src/mors/preset/case.ts';

/** mulberry32: a small deterministic PRNG. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = (
  'the a of and to in on at with from under over near by after before while then still again ' +
  'room door table bench window lamp candle fire hearth floor wall roof stair cellar yard road gate bridge river ' +
  'harbour dock rope sail boat net crate barrel cup bowl bread soup stew salt rain wind fog cloud night morning ' +
  'evening hour coin key letter map chair coat hat boot hand voice step shadow light smoke ash wood stone iron ' +
  'quiet slow warm cold wet dry old new small long short grey brown green dark pale low loud soft tired busy ' +
  'walks waits looks turns sits stands pours carries lifts sets opens closes listens answers asks nods smiles ' +
  'laughs shrugs counts writes reads leans watches pauses follows leaves returns knocks calls hums wipes'
).split(' ');
const MOODS = ['quiet', 'busy', 'uneasy', 'cheerful', 'tense', 'sleepy', 'loud', 'warm', 'gloomy', 'restless'];

function gauss(r: () => number): number {
  const u = Math.max(r(), 1e-12);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** A log-normal length with the given mean (characters) and sigma, at least `min`. */
function lengthOf(r: () => number, mean: number, sigma: number, min: number): number {
  const mu = Math.log(mean) - (sigma * sigma) / 2;
  return Math.max(min, Math.round(Math.exp(mu + sigma * gauss(r))));
}

function word(r: () => number): string {
  return WORDS[Math.floor(r() * WORDS.length)]!;
}

/** Neutral filler prose of about `n` characters: sentences of 6–16 words, paragraphs of 3–6 sentences. */
export function prose(r: () => number, n: number): string {
  const paras: string[] = [];
  let len = 0;
  while (len < n) {
    const sentences: string[] = [];
    const k = 3 + Math.floor(r() * 4);
    for (let s = 0; s < k && len < n; s++) {
      const w = 6 + Math.floor(r() * 11);
      const ws: string[] = [];
      for (let i = 0; i < w; i++) ws.push(word(r));
      const text = ws.join(' ');
      const sentence = text[0]!.toUpperCase() + text.slice(1) + (r() < 0.15 ? '?' : '.');
      sentences.push(sentence);
      len += sentence.length + 1;
    }
    paras.push(sentences.join(' '));
  }
  return paras.join('\n\n');
}

function phrase(r: () => number, words: number): string {
  const ws: string[] = [];
  for (let i = 0; i < words; i++) ws.push(word(r));
  return ws.join(' ');
}

export type SynthOptions = {
  /** Number of answers to generate (the chat holds 2·turns messages plus the last reply). Default 500. */
  turns?: number;
  /** PRNG seed. Default 20261224. */
  seed?: number;
  /** One `[RUMOUR: …]` tag every `rumourEvery` replies (1 = every reply). Default 5. */
  rumourEvery?: number;
  /** Each reply's commit also rewrites the `ledger` list with a template `set` (see `withLedger`). Default false. */
  accumulator?: boolean;
};

/** The ledger line the `ledger` block of `withLedger` writes at turn k, when the mood before the turn is `mood`. */
export const ledgerLine = (k: number, mood: string): string => `Evening ${k}: the room was ${mood}.`;

/**
 * The Lantern preset with a template accumulator: a chat list variable `ledger` and an early block, right after
 * `setup`, that rewrites it on every accepted reply with one more line. Original material for the size measurement.
 */
export function withLedger(preset: unknown): unknown {
  const p = JSON.parse(JSON.stringify(preset)) as { variables: unknown[]; blocks: Array<{ id: string }> };
  p.variables.push({ name: 'ledger', scope: 'chat', type: 'list', default: [], description: 'One line per evening, rewritten by the template on every turn (synthetic).' });
  const at = p.blocks.findIndex((b) => b.id === 'setup') + 1;
  p.blocks.splice(at, 0, {
    id: 'ledger',
    title: 'Ledger (synthetic accumulator, outputs nothing)',
    evaluate: 'early',
    content:
      "{{#if gen.type == 'normal' or gen.type == 'regenerate' or gen.type == 'swipe'}}{{#set chat.ledger = push(chat.ledger, 'Evening ' ~ text(chat.visits) ~ ': the room was ' ~ chat.mood ~ '.')}}{{/if}}",
  } as { id: string });
  return p;
}

export type SynthEntry = { id: string; content: string };

export type SynthChat = {
  /** messages[0] is the greeting; messages[2k-1] is the k-th user message; messages[2k] the k-th reply as stored. */
  messages: CaseHistoryMessage[];
  /** raw[k] is the k-th reply as the model returned it (k = 1…turns), with its capture tags. */
  raw: string[];
  book: SynthEntry[];
  /** The ids of the entries delivered at turn t, per slot. */
  lore: (t: number) => { before: string[]; after: string[]; depth: string[] };
  rumourCount: (t: number) => number;
};

/** Generates the chat once; cases for any turn are slices of it. */
export function synthChat(opts: SynthOptions = {}): SynthChat {
  const turns = opts.turns ?? 500;
  const every = Math.max(1, opts.rumourEvery ?? 5);
  const r = prng(opts.seed ?? 20261224);
  // Rumour text: at every 5th reply from the main stream (the chat's text at one rumour per 5 replies is the reference
  // shape), at any other reply from a stream of its own, so the rumour rate changes the state and the rumour lines
  // but not the rest of the chat's text.
  const rr = prng((opts.seed ?? 20261224) ^ 0x7a11);

  const book: SynthEntry[] = [];
  for (let i = 0; i < 25; i++) book.push({ id: `entry_${String(i + 1).padStart(2, '0')}`, content: prose(r, lengthOf(r, 3200, 0.5, 600)) });

  const messages: CaseHistoryMessage[] = [{ id: 'm0', role: 'assistant', kind: 'greeting', content: prose(r, 900) }];
  const raw: string[] = [''];
  const rumourAt: number[] = [0];
  const seen = new Set<string>();
  const seenMain = new Set<string>();
  let rumours = 0;
  const ledger: string[] = [];
  let moodBefore = 'quiet';
  for (let k = 1; k <= turns; k++) {
    messages.push({ id: `m${2 * k - 1}`, role: 'user', content: prose(r, lengthOf(r, 260, 0.8, 20)) });
    let body = prose(r, lengthOf(r, 5700, 0.65, 200));
    const sign = r() < 0.25 ? `<sign>${phrase(r, 3 + Math.floor(r() * 4))}</sign>` : undefined;
    const dots = r() < 0.2;
    if (dots) body = body.replace(/\.(\s)/, '.....$1');
    const mood = MOODS[Math.floor(r() * MOODS.length)]!;
    let rumour: string | undefined;
    if (k % every === 0) {
      if (k % 5 === 0) {
        do rumour = phrase(r, 8 + Math.floor(r() * 4));
        while (seenMain.has(rumour));
        seenMain.add(rumour);
        // A main-stream rumour that an own-stream one already took is redrawn from the own stream, so the main
        // stream's draws never depend on the rate.
        while (seen.has(rumour)) rumour = phrase(rr, 8 + Math.floor(rr() * 4));
      } else {
        do rumour = phrase(rr, 8 + Math.floor(rr() * 4));
        while (seen.has(rumour) || seenMain.has(rumour));
      }
      seen.add(rumour);
      rumours++;
    }
    rumourAt.push(rumours);
    const rawText = [body, ...(rumour ? [`[RUMOUR: ${rumour}]`] : []), ...(sign ? [sign] : []), `[MOOD: ${mood}]`].join('\n');
    const stored = [dots ? body.replace(/\.{4,12}/g, '...') : body, ...(sign ? [sign] : [])].join('\n');
    const captures: unknown[] = [{ op: 'set', var: 'chat.mood', value: mood }];
    if (rumour) captures.push({ op: 'remove', var: 'chat.rumours', value: rumour }, { op: 'push', var: 'chat.rumours', value: rumour });
    const template: unknown[] = [{ op: 'set', var: 'chat.visits', value: k }];
    if (opts.accumulator) {
      ledger.push(ledgerLine(k, moodBefore));
      template.push({ op: 'set', var: 'chat.ledger', value: [...ledger] });
    }
    moodBefore = mood;
    const commit: Record<string, unknown> = { template, captures };
    if (k === 1) commit.picks = { barkeep_name_for_user: 'friend' };
    messages.push({ id: `m${2 * k}`, role: 'assistant', content: stored, commit });
    raw.push(rawText);
  }

  // Lore per turn: six of the 25 entries, about half carried over from the turn before.
  const loreTurns: Array<{ before: string[]; after: string[]; depth: string[] }> = [{ before: [], after: [], depth: [] }];
  const lr = prng((opts.seed ?? 20261224) ^ 0x5eed);
  let prev: number[] = [];
  for (let t = 1; t <= turns; t++) {
    const pick = new Set<number>();
    for (const p of prev) if (lr() < 0.5) pick.add(p);
    while (pick.size < 6) pick.add(Math.floor(lr() * book.length));
    prev = [...pick];
    const ids = prev.map((i) => book[i]!.id);
    loreTurns.push({ before: ids.slice(0, 4), after: ids.slice(4, 5), depth: ids.slice(5, 6) });
  }

  return {
    messages,
    raw,
    book,
    lore: (t) => loreTurns[t]!,
    rumourCount: (t) => rumourAt[t - 1] ?? 0,
  };
}

export type CaseFor = {
  chat: SynthChat;
  /** The turn (1-based answer number). */
  turn: number;
  /** The Lantern preset document (inline). */
  preset: unknown;
  /** budget.limit_tokens; `null` for no limit (`context_limit: null`; `model.context` absent, so `null` in the trace). */
  window: number | null;
};

/** The `mors.preset.case` for turn t: the Lantern preset inline, the history of 2t messages, the t-th reply. */
export function caseFor({ chat, turn, preset, window }: CaseFor): CaseDocument {
  const byId = new Map(chat.book.map((e) => [e.id, e]));
  const entry = (id: string) => ({ id, content: byId.get(id)!.content });
  const lore = chat.lore(turn);
  return {
    format: 'mors.preset.case',
    version: '0.1',
    id: `synth-lantern-t${turn}${window === null ? '-nolimit' : ''}`,
    description: 'Generated: seeded synthetic chat for the Trace 0.3 size measurement (tools/trace03/synth-chat.ts).',
    preset: { inline: preset },
    engine: { state_level: 'S2', allow_overrides: true },
    options: { muses: ['cartographer', 'cook'], plan_place: 'last_user', planning: true, language: '' },
    global: {},
    card: {
      name: 'Barkeep',
      description: 'The {{char}} keeps a small tavern near the harbour and talks little.',
      personality: 'Patient, dry, watchful.',
      scenario: 'An evening at the tavern; {{user}} comes in from the road.',
      tags: ['tavern'],
      system_prompt: '',
      post_history_instructions: '',
      examples: [
        [
          { role: 'user', content: '{{user}}: Is there soup tonight?' },
          { role: 'assistant', content: '{{char}}: There is always soup.' },
        ],
      ],
    } as CaseDocument['card'],
    persona: { name: 'Traveller', description: 'Someone passing through on the coast road.', pronouns: null } as CaseDocument['persona'],
    group: null,
    lore: {
      anchors: { before_character: lore.before.map(entry), after_character: lore.after.map(entry) },
      named: {},
      at_depth: lore.depth.map((id) => ({ ...entry(id), depth: 4, role: 'system' as const })),
      joiner: '\n',
    } as CaseDocument['lore'],
    channels: { summary: '' },
    author_note: '',
    memory: '',
    history: chat.messages.slice(0, 2 * turn),
    model: { id: 'synthetic-model', ...(window !== null ? { context: window } : {}), prefill: true, system_role: true, reasoning: false },
    gen: { type: 'normal', group: false, speaker: 'Barkeep', target: null } as CaseDocument['gen'],
    seed: String(1000 + turn),
    clock: { instant: '2026-12-22T19:30:00Z', zone: 'UTC' },
    budget: { limit_tokens: window, tokenizer: 'codepoints/4' },
    reply: { text: chat.raw[turn]!, includes_prefill: false, status: 'completed', reasoning: null },
  };
}
