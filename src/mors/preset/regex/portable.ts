// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The portable profile checker (MORS Preset 0.1 §10.4; flags §9.4, §10; lead's note D-275). A pattern is portable
// when it is valid under the syntax rules of the `u` flag (no Annex B forms) and uses no syntax newer than ES2018
// (R15: reason `syntax`), and passes the four rules of §10.4. A small tokenizer over ECMAScript 2018 pattern syntax
// (groups including named groups and lookaround, character classes, escapes, quantifiers including lazy ones and
// `{m,n}`) builds a tree, and the rules are applied literally to the pattern after replacing each `{{ … }}` output
// tag by one literal character and each comment tag by nothing (§10.4, D-8; regex/escape.ts `tagsAsCharacters`):
//   1. at most 1000 UTF-16 code units;
//   2. no group that contains an unbounded quantifier (`*`, `+`, `{n,}`) is itself repeated by a quantifier whose
//      maximum is greater than 1 (`*`, `+`, `{n}`, `{n,}`, `{m,n}` with n > 1; R1): `?`, `{1}`, `{0,1}` pass;
//   3. at most two broad wildcards (an unbounded quantifier on `.`, `\s`, `\S`, `\w`, `\W`, `\d`, `\D`, `[\s\S]` and
//      the other complementary two-class sets, `[^]`, or on a group whose only content is one of these, unquantified,
//      nested groups of that shape included: `(.)*`, `((.))*`, W2-32; §10.4 rev 4, was reading R3-10), no two adjacent on the token
//      sequence; group delimiters and a group's own quantifier are transparent for adjacency, alternation bars and
//      assertions are not;
//   4. every number in a braced quantifier is at most 1,000,000 (`{n}`, `{n,}` and `{m,n}`; R6).
// The syntax checks compile that same pattern: once with its own flags (a failure makes the pattern invalid) and
// once with `u` added (a failure is the reason `syntax`; the pattern stays valid and runs with its own flags). Newer
// syntax that the host engine accepts (modifier groups, duplicate group names) is found by the tokenizer and is also
// the reason `syntax`, and so is an escape whose meaning depends on `u` (`\p`, `\P`, `\u{…}`, inside a class too)
// in a pattern whose own flags lack `u` (W2-29; §10.4 rev 4 gives the list, "only `\p`, `\P` and `\u{…}`"; was reading R3-8). `matches()` patterns
// always run with `u`, which counts as their own flags (§7.5 rev 4; was reading R3-9).
// The checker also reports, without failing the pattern, the holes it sees in those rules (ambiguous repeated
// alternation, nested bounded repetition, …): the rules are a lint, never a speed guarantee; the runner's time
// budget is the guard. Captures accept flags from `imsu` (matching is always global); transforms from `gimsu`; `y`,
// `d`, `v` are refused.

import { scanFindTags, tagsAsCharacters } from './escape.ts';

export const MAX_PORTABLE_LENGTH = 1000;
export const MAX_PORTABLE_BOUND = 1_000_000;

/** A failed check: rules 1–4 of §10.4, or `syntax` (not valid under `u`, or newer than ES2018; R15). */
export type PortableReason = { rule: 1 | 2 | 3 | 4 | 'syntax'; message: string; offset?: number };

/** A pattern feature that the four rules let through but that can still be slow (reported, never failing). */
export type PortableHole = {
  kind: 'nested_bounded_repetition' | 'adjacent_same_unbounded' | 'near_broad_adjacent' | 'broad_separated_by_zero_width' | 'group_wrapped_wildcard' | 'ambiguous_repeated_alternation';
  message: string;
  offset?: number;
};

export type PortableReport = {
  /** True when the pattern is valid (flags, tags, syntax), valid under `u`, ES2018 only, and passes rules 1–4. */
  portable: boolean;
  /** False when the flags, the tags or the syntax are wrong; `portable` is then false too. */
  valid: boolean;
  reasons: PortableReason[];
  holes: PortableHole[];
  flagErrors: string[];
  tagErrors: string[];
  /** Compile error of `ruleSource` with the pattern's own flags, if any. */
  syntaxError?: string;
  /** Compile error of the same pattern with `u` added, when it compiles without (R15: not portable, still valid). */
  uSyntaxError?: string;
  /** The pattern the rules were applied to and that was compiled (output tag = one literal character, comment = nothing). */
  ruleSource: string;
  /** `ruleSource.length` (UTF-16 code units). */
  length: number;
  broadWildcards: number;
  /** Capturing groups (numbered and named). */
  groupCount: number;
  /** Named groups in order (a name repeated in alternatives appears twice). */
  namedGroups: string[];
  /** Syntax newer than ECMAScript 2018 that the host engine accepted (modifier groups, duplicate group names); each one is also a `syntax` reason (R15). */
  newerSyntax: string[];
};

export type PatternKind = 'transform' | 'capture';

/** Checks a flags string: transforms take a subset of `gimsu`, captures of `imsu`; no repeats. */
export function checkFlags(flags: string, kind: PatternKind): string[] {
  const allowed = kind === 'capture' ? 'imsu' : 'gimsu';
  const errs: string[] = [];
  const seen = new Set<string>();
  for (const f of flags) {
    if (seen.has(f)) errs.push(`flag "${f}" is repeated`);
    seen.add(f);
    if (f === 'y' || f === 'd' || f === 'v') errs.push(`flag "${f}" is not allowed`);
    else if (!allowed.includes(f)) errs.push(kind === 'capture' && f === 'g' ? 'captures take no "g" flag (matching is always global)' : `flag "${f}" is not one of "${allowed}"`);
  }
  return errs;
}

// ---------------------------------------------------------------------------------------------------------------
// Tokenizer and tree

type ClassItem = { k: 'esc'; letter: string; prop?: string } | { k: 'char' } | { k: 'range' };

type Atom =
  | { k: 'char'; raw: string }
  | { k: 'dot' }
  | { k: 'esc'; letter: string; raw: string } // \d \D \s \S \w \W and \p{…}/\P{…} (letter p/P, raw includes body)
  | { k: 'otheresc'; raw: string } // any other escape: \n, \x41, \u{…}, \1, \k<x>, identity
  | { k: 'class'; raw: string; negated: boolean; items: ClassItem[] }
  | { k: 'assert'; raw: string } // ^ $ \b \B
  | { k: 'group'; group: Group }
  | { k: 'missing' }; // a quantifier with nothing before it (a removed tag stood there)

type Quant = { min: number; max: number; lazy: boolean; raw: string; form: 'star' | 'plus' | 'opt' | 'exact' | 'min' | 'range' };

type Term = { atom: Atom; quant?: Quant; start: number; end: number };

type GroupKind = 'capture' | 'named' | 'noncap' | 'lookahead' | 'neglookahead' | 'lookbehind' | 'neglookbehind';

type Group = { kind: GroupKind; name?: string; alts: Term[][]; start: number };

/** A flat token for adjacency: a quantified atom, an alternation bar, or an assertion. */
type Flat = { k: 'term'; term: Term } | { k: 'bar' } | { k: 'assert'; term: Term };

class Parser {
  i = 0;
  groupCount = 0;
  named: string[] = [];
  newer: string[] = [];
  /** Offsets of `\p`, `\P` and `\u{` read without `u` (their meaning depends on `u`; W2-29). */
  uEscapes: number[] = [];
  constructor(
    readonly src: string,
    readonly unicode: boolean,
  ) {}

  parse(): Group {
    const top: Group = { kind: 'noncap', alts: [], start: 0 };
    this.parseAlts(top, true);
    return top;
  }

  private parseAlts(g: Group, top = false): void {
    let seq: Term[] = [];
    g.alts.push(seq);
    while (this.i < this.src.length) {
      const c = this.src[this.i]!;
      if (c === ')') {
        if (!top) return;
        // An unbalanced ')' at top level: skip it (the compile check reports the syntax error).
        this.i++;
        continue;
      }
      if (c === '|') {
        this.i++;
        seq = [];
        g.alts.push(seq);
        continue;
      }
      const q = this.readQuant();
      if (q) {
        const last = seq[seq.length - 1];
        if (last && !last.quant && last.atom.k !== 'assert') {
          last.quant = q;
          last.end = this.i;
        } else {
          seq.push({ atom: { k: 'missing' }, quant: q, start: this.i - q.raw.length, end: this.i });
        }
        continue;
      }
      seq.push(this.readAtom());
    }
  }

  /** Reads a quantifier at the cursor (with its lazy `?`), or returns undefined. */
  private readQuant(): Quant | undefined {
    const s = this.src;
    const at = this.i;
    const c = s[at];
    let q: Omit<Quant, 'lazy' | 'raw'> | undefined;
    let len = 0;
    if (c === '*') {
      q = { min: 0, max: Infinity, form: 'star' };
      len = 1;
    } else if (c === '+') {
      q = { min: 1, max: Infinity, form: 'plus' };
      len = 1;
    } else if (c === '?') {
      q = { min: 0, max: 1, form: 'opt' };
      len = 1;
    } else if (c === '{') {
      const m = /^\{(\d+)(?:(,)(\d*))?\}/.exec(s.slice(at));
      if (!m) return undefined;
      const lo = Number(m[1]);
      len = m[0].length;
      if (!m[2]) q = { min: lo, max: lo, form: 'exact' };
      else if (m[3] === '') q = { min: lo, max: Infinity, form: 'min' };
      else q = { min: lo, max: Number(m[3]), form: 'range' };
    }
    if (!q) return undefined;
    let lazy = false;
    if (s[at + len] === '?') {
      lazy = true;
      len++;
    }
    this.i = at + len;
    return { ...q, lazy, raw: s.slice(at, at + len) };
  }

  private readAtom(): Term {
    const s = this.src;
    const start = this.i;
    const c = s[start]!;
    if (c === '(') return this.readGroup();
    if (c === '[') {
      const cls = this.readClass();
      return { atom: cls, start, end: this.i };
    }
    if (c === '.') {
      this.i++;
      return { atom: { k: 'dot' }, start, end: this.i };
    }
    if (c === '^' || c === '$') {
      this.i++;
      return { atom: { k: 'assert', raw: c }, start, end: this.i };
    }
    if (c === '\\') {
      const atom = this.readEscape(false) as Atom;
      return { atom, start, end: this.i };
    }
    // A literal; under `u` a surrogate pair is one atom.
    const cp = s.codePointAt(start)!;
    const width = this.unicode && cp > 0xffff ? 2 : 1;
    this.i += width;
    return { atom: { k: 'char', raw: s.slice(start, this.i) }, start, end: this.i };
  }

  /** Reads an escape at `\`; inside a class `\b` is a backspace character. */
  private readEscape(inClass: boolean): Atom | ClassItem {
    const s = this.src;
    const start = this.i;
    const n = s[start + 1];
    this.i += 2;
    if (n === undefined) return inClass ? { k: 'char' } : { k: 'otheresc', raw: '\\' };
    if ('dDsSwW'.includes(n)) return inClass ? { k: 'esc', letter: n } : { k: 'esc', letter: n, raw: s.slice(start, this.i) };
    if (!this.unicode && (n === 'p' || n === 'P' || (n === 'u' && s[this.i] === '{'))) this.uEscapes.push(start);
    if ((n === 'p' || n === 'P') && this.unicode && s[this.i] === '{') {
      const close = s.indexOf('}', this.i);
      const end = close < 0 ? s.length : close + 1;
      const prop = s.slice(this.i + 1, end - 1);
      this.i = end;
      return inClass ? { k: 'esc', letter: n, prop } : { k: 'esc', letter: n, raw: s.slice(start, end) };
    }
    if (!inClass && (n === 'b' || n === 'B')) return { k: 'assert', raw: s.slice(start, this.i) };
    if (n === 'u') {
      if (this.unicode && s[this.i] === '{') {
        const close = s.indexOf('}', this.i);
        this.i = close < 0 ? s.length : close + 1;
      } else if (/^[0-9a-fA-F]{4}/.test(s.slice(this.i, this.i + 4))) {
        this.i += 4;
        // A surrogate pair written as two \u escapes is one character under `u`.
        if (this.unicode && /^\\u[dD][c-fC-F][0-9a-fA-F]{2}/.test(s.slice(this.i, this.i + 6))) {
          const hi = parseInt(s.slice(this.i - 4, this.i), 16);
          if (hi >= 0xd800 && hi <= 0xdbff) this.i += 6;
        }
      }
    } else if (n === 'x') {
      if (/^[0-9a-fA-F]{2}/.test(s.slice(this.i, this.i + 2))) this.i += 2;
    } else if (n === 'c') {
      if (/^[A-Za-z]/.test(s[this.i] ?? '')) this.i += 1;
    } else if (n === 'k' && s[this.i] === '<' && (this.unicode || this.hasNamedGroups())) {
      const close = s.indexOf('>', this.i);
      this.i = close < 0 ? s.length : close + 1;
    } else if (n >= '1' && n <= '9') {
      while (this.i < s.length && /[0-9]/.test(s[this.i]!)) this.i++;
    } else if (n === '0') {
      if (!this.unicode) while (this.i < s.length && this.i < start + 4 && /[0-7]/.test(s[this.i]!)) this.i++;
    } else if (this.unicode) {
      const cp = s.codePointAt(start + 1)!;
      if (cp > 0xffff) this.i++;
    }
    return inClass ? { k: 'char' } : { k: 'otheresc', raw: s.slice(start, this.i) };
  }

  private namedCache: boolean | undefined;
  private hasNamedGroups(): boolean {
    if (this.namedCache === undefined) this.namedCache = /\(\?<[^=!]/.test(this.src);
    return this.namedCache;
  }

  private readClass(): Atom {
    const s = this.src;
    const start = this.i;
    this.i++;
    let negated = false;
    if (s[this.i] === '^') {
      negated = true;
      this.i++;
    }
    const items: ClassItem[] = [];
    while (this.i < s.length && s[this.i] !== ']') {
      let item: ClassItem;
      if (s[this.i] === '\\') item = this.readEscape(true) as ClassItem;
      else {
        const cp = s.codePointAt(this.i)!;
        this.i += this.unicode && cp > 0xffff ? 2 : 1;
        item = { k: 'char' };
      }
      // A range `a-z` (a class escape on either side makes `-` a literal outside `u`; both count as items).
      if (s[this.i] === '-' && s[this.i + 1] !== ']' && s[this.i + 1] !== undefined && item.k === 'char') {
        const save = this.i;
        this.i++;
        let right: ClassItem;
        if (s[this.i] === '\\') right = this.readEscape(true) as ClassItem;
        else {
          const cp = s.codePointAt(this.i)!;
          this.i += this.unicode && cp > 0xffff ? 2 : 1;
          right = { k: 'char' };
        }
        if (right.k === 'char') {
          items.push({ k: 'range' });
          continue;
        }
        this.i = save;
      }
      items.push(item);
    }
    if (s[this.i] === ']') this.i++;
    return { k: 'class', raw: s.slice(start, this.i), negated, items };
  }

  private readGroup(): Term {
    const s = this.src;
    const start = this.i;
    this.i++;
    let kind: GroupKind = 'capture';
    let name: string | undefined;
    if (s[this.i] === '?') {
      const two = s.slice(this.i, this.i + 3);
      if (two.startsWith('?:')) {
        kind = 'noncap';
        this.i += 2;
      } else if (two.startsWith('?=')) {
        kind = 'lookahead';
        this.i += 2;
      } else if (two.startsWith('?!')) {
        kind = 'neglookahead';
        this.i += 2;
      } else if (two === '?<=') {
        kind = 'lookbehind';
        this.i += 3;
      } else if (two === '?<!') {
        kind = 'neglookbehind';
        this.i += 3;
      } else if (two.startsWith('?<')) {
        kind = 'named';
        const close = s.indexOf('>', this.i);
        name = s.slice(this.i + 2, close < 0 ? s.length : close);
        this.i = close < 0 ? s.length : close + 1;
      } else {
        // Modifier groups `(?i:…)` / `(?-i:…)` (newer than ES2018): read as non-capturing.
        const m = /^\?[a-z]*(?:-[a-z]*)?:/.exec(s.slice(this.i));
        if (m) this.newer.push(`modifier group (${m[0]}…) at ${start}`);
        kind = 'noncap';
        this.i += m ? m[0].length : 1;
      }
    }
    if (kind === 'capture' || kind === 'named') {
      this.groupCount++;
      if (name !== undefined) {
        if (this.named.includes(name)) this.newer.push(`duplicate group name "${name}" at ${start}`);
        this.named.push(name);
      }
    }
    const g: Group = { kind, alts: [], start };
    if (name !== undefined) g.name = name;
    this.parseAlts(g);
    if (s[this.i] === ')') this.i++;
    return { atom: { k: 'group', group: g }, start, end: this.i };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rule helpers

const COMPLEMENT: Readonly<Record<string, string>> = { d: 'D', D: 'd', s: 'S', S: 's', w: 'W', W: 'w', p: 'P', P: 'p' };

const isUnbounded = (q: Quant | undefined): boolean => q !== undefined && q.max === Infinity;

/** Rule 2's outer repetition (R1): any quantifier whose maximum is greater than 1. */
const isRule2Outer = (q: Quant | undefined): boolean => q !== undefined && q.max > 1;

function isBroadAtom(a: Atom): boolean {
  if (a.k === 'dot') return true;
  if (a.k === 'esc') return 'dDsSwW'.includes(a.letter);
  if (a.k === 'class') {
    if (a.negated) return a.items.length === 0; // [^]
    if (a.items.length !== 2) return false;
    const [x, y] = a.items;
    if (x?.k !== 'esc' || y?.k !== 'esc') return false;
    if (COMPLEMENT[x.letter] !== y.letter) return false;
    return x.letter === 'p' || x.letter === 'P' ? x.prop === y.prop : true;
  }
  return false;
}

/** A near-universal atom that rule 3 does not list: a negated class of one or two single characters, like `[^\n]`. */
function isNearBroadAtom(a: Atom): boolean {
  return a.k === 'class' && a.negated && a.items.length > 0 && a.items.length <= 2 && a.items.every((x) => x.k === 'char');
}

/**
 * A group (not a lookaround) whose only content is one unquantified broad atom, or a group of that same shape
 * (`(.)`, `(?:[\s\S])`, `((.))`; W2-32; §10.4 rev 4, was reading R3-10). Other shapes, such as `(.{2})` or `(.|\s)`, are not.
 */
function wrapsBroad(a: Atom): boolean {
  if (a.k !== 'group' || isLookaround(a.group) || a.group.alts.length !== 1 || a.group.alts[0]!.length !== 1) return false;
  const inner = a.group.alts[0]![0]!;
  return inner.quant === undefined && (isBroadAtom(inner.atom) || wrapsBroad(inner.atom));
}

/** A broad wildcard of rule 3: an unbounded quantifier on a broad atom or on a group that only wraps one. */
const isBroadTerm = (t: Term): boolean => isUnbounded(t.quant) && (isBroadAtom(t.atom) || wrapsBroad(t.atom));

function containsQuant(g: Group, pred: (q: Quant) => boolean): boolean {
  for (const alt of g.alts) {
    for (const t of alt) {
      if (t.quant && pred(t.quant)) return true;
      if (t.atom.k === 'group' && containsQuant(t.atom.group, pred)) return true;
    }
  }
  return false;
}

/** Walks every term, depth first, in text order. */
function eachTerm(g: Group, f: (t: Term) => void): void {
  for (const alt of g.alts) {
    for (const t of alt) {
      f(t);
      if (t.atom.k === 'group') eachTerm(t.atom.group, f);
    }
  }
}

const isLookaround = (g: Group): boolean => g.kind === 'lookahead' || g.kind === 'neglookahead' || g.kind === 'lookbehind' || g.kind === 'neglookbehind';

/**
 * The token sequences for adjacency. Group delimiters and group quantifiers are transparent; a group that is itself
 * a broad wildcard (`(.)*`) is one token; a lookaround is one zero-width token in its sequence, and its own content
 * is a separate sequence.
 */
function flatten(g: Group, out: Flat[], seqs: Flat[][]): void {
  g.alts.forEach((alt, ai) => {
    if (ai > 0) out.push({ k: 'bar' });
    for (const t of alt) {
      if (t.atom.k === 'group' && isLookaround(t.atom.group)) {
        out.push({ k: 'assert', term: t });
        const inner: Flat[] = [];
        seqs.push(inner);
        flatten(t.atom.group, inner, seqs);
      } else if (t.atom.k === 'group' && !isBroadTerm(t)) flatten(t.atom.group, out, seqs);
      else if (t.atom.k === 'assert') out.push({ k: 'assert', term: t });
      else out.push({ k: 'term', term: t });
    }
  });
}

/** True when a term can match the empty string on its own (optional atom or zero-width). */
function canBeEmpty(t: Term): boolean {
  if (t.quant && t.quant.min === 0) return true;
  if (t.atom.k === 'group') {
    if (isLookaround(t.atom.group)) return true;
    return t.atom.group.alts.some((alt) => alt.every(canBeEmpty));
  }
  return false;
}

/** The first atom's raw text of an alternative, when it is a plain character (for the ambiguity heuristic). */
function firstChar(alt: Term[]): string | undefined {
  const t = alt[0];
  if (!t) return '';
  if (t.atom.k === 'char') return t.atom.raw;
  if (t.atom.k === 'group' && t.atom.group.alts.length === 1) return firstChar(t.atom.group.alts[0]!);
  return undefined;
}


/** Rule 3 adjacency and the adjacency holes over one token sequence. */
function checkAdjacency(flat: Flat[], src: string, at: (off: number) => number, reasons: PortableReason[], holes: PortableHole[]): void {
  for (let k = 0; k + 1 < flat.length; k++) {
    const a = flat[k]!;
    const b = flat[k + 1]!;
    if (a.k !== 'term' || b.k !== 'term') continue;
    const ta = a.term;
    const tb = b.term;
    if (isBroadTerm(ta) && isBroadTerm(tb)) {
      reasons.push({ rule: 3, message: 'two broad wildcards are adjacent', offset: at(tb.start) });
      continue;
    }
    if (isUnbounded(ta.quant) && isUnbounded(tb.quant)) {
      const rawA = src.slice(ta.start, ta.end - ta.quant!.raw.length);
      const rawB = src.slice(tb.start, tb.end - tb.quant!.raw.length);
      if (rawA === rawB) {
        holes.push({ kind: 'adjacent_same_unbounded', message: `two adjacent unbounded repetitions of the same atom ${rawA}`, offset: at(tb.start) });
      } else if ((isBroadAtom(ta.atom) || isNearBroadAtom(ta.atom)) && (isBroadAtom(tb.atom) || isNearBroadAtom(tb.atom))) {
        holes.push({ kind: 'near_broad_adjacent', message: 'a near-universal negated class is adjacent to another wide repetition; rule 3 does not count it', offset: at(tb.start) });
      }
    }
  }
  // Broad wildcards separated only by zero-width or optional tokens.
  const terms = flat.map((f) => (f.k === 'bar' ? undefined : f.term));
  for (let k = 0; k < flat.length; k++) {
    const f = flat[k]!;
    if (f.k !== 'term' || !isBroadTerm(f.term)) continue;
    let j = k + 1;
    let between = 0;
    while (j < flat.length) {
      const g = flat[j]!;
      if (g.k === 'bar') break;
      const t = terms[j]!;
      if (g.k === 'term' && isBroadTerm(t)) {
        if (between > 0) holes.push({ kind: 'broad_separated_by_zero_width', message: 'two broad wildcards are separated only by zero-width or optional tokens', offset: at(t.start) });
        break;
      }
      if (g.k === 'assert' || canBeEmpty(t)) {
        between++;
        j++;
        continue;
      }
      break;
    }
  }
}

/** The allowed compile flags of a flags string, each once (a flag error must not hide a syntax error). */
function compileFlags(flags: string): string {
  return [...new Set(flags)].filter((f) => 'imsu'.includes(f)).join('');
}

/**
 * Checks a pattern against the portable profile (§10.4). `kind` selects the flag set; in a transform pattern each
 * output tag stands for one literal character and each comment tag for nothing, both in the rules and in the
 * compile checks. Captures have no tags: their pattern is regex source as written.
 */
export function checkPortable(pattern: string, opts: { flags?: string; kind?: PatternKind } = {}): PortableReport {
  const kind = opts.kind ?? 'transform';
  const flags = opts.flags ?? (kind === 'transform' ? 'g' : '');
  const flagErrors = checkFlags(flags, kind);
  const tagErrors: string[] = [];
  let ruleSource = pattern;
  let origin: number[] | undefined;
  if (kind === 'transform') {
    const scan = scanFindTags(pattern);
    for (const e of scan.errors) tagErrors.push(`${e.message} (offset ${e.offset})`);
    const lit = tagsAsCharacters(pattern, scan);
    ruleSource = lit.text;
    origin = lit.origin;
  }
  const unicode = flags.includes('u');
  const own = compileFlags(flags);
  let syntaxError: string | undefined;
  let uSyntaxError: string | undefined;
  try {
    new RegExp(ruleSource, own);
  } catch (e) {
    syntaxError = (e as Error).message;
  }
  if (syntaxError === undefined && !unicode) {
    try {
      new RegExp(ruleSource, own + 'u');
    } catch (e) {
      uSyntaxError = (e as Error).message;
    }
  }
  const at = (off: number): number => (origin ? (origin[off] ?? pattern.length) : off);

  const parser = new Parser(ruleSource, unicode);
  const tree = parser.parse();
  const reasons: PortableReason[] = [];
  const holes: PortableHole[] = [];

  // R15: valid under `u`, nothing newer than ES2018 (only for a pattern that compiles and whose tags are right).
  if (syntaxError === undefined && tagErrors.length === 0) {
    if (uSyntaxError !== undefined) reasons.push({ rule: 'syntax', message: `the pattern is not valid under the u flag (${uSyntaxError})` });
    for (const n of parser.newer) reasons.push({ rule: 'syntax', message: `${n} is newer than ECMAScript 2018` });
    // W2-29: `\p`, `\P`, `\u{…}` mean something else without `u`; the pattern's own flags must include it.
    for (const off of parser.uEscapes) {
      reasons.push({ rule: 'syntax', message: `the escape ${ruleSource.slice(off, off + 2)} depends on the u flag, which the pattern's own flags lack`, offset: at(off) });
    }
  }

  // Rule 1.
  if (ruleSource.length > MAX_PORTABLE_LENGTH) {
    reasons.push({ rule: 1, message: `the pattern is ${ruleSource.length} UTF-16 code units long, each output tag counted as one (at most ${MAX_PORTABLE_LENGTH})` });
  }

  // Rules 2 and 4, and the repetition holes.
  eachTerm(tree, (t) => {
    const q = t.quant;
    if (q && (q.min > MAX_PORTABLE_BOUND || (q.max !== Infinity && q.max > MAX_PORTABLE_BOUND))) {
      reasons.push({ rule: 4, message: `a number in ${q.raw} is over ${MAX_PORTABLE_BOUND}`, offset: at(t.start) });
    }
    if (t.atom.k !== 'group' || !q) return;
    const g = t.atom.group;
    if (isRule2Outer(q) && containsQuant(g, (iq) => iq.max === Infinity)) {
      reasons.push({ rule: 2, message: `a group with an unbounded quantifier inside is repeated by ${q.raw}`, offset: at(t.start) });
      return;
    }
    if (q.max > 1 && containsQuant(g, (iq) => iq.max > 1 && iq.max !== Infinity) && !containsQuant(g, (iq) => iq.max === Infinity)) {
      holes.push({ kind: 'nested_bounded_repetition', message: `a group with a bounded repetition inside is repeated by ${q.raw}`, offset: at(t.start) });
    }
    if (q.max > 1 && g.alts.length >= 2) {
      const firsts = g.alts.map(firstChar);
      const seen = new Set<string>();
      for (const f of firsts) {
        if (f === undefined || f === '') continue;
        if (seen.has(f)) {
          holes.push({ kind: 'ambiguous_repeated_alternation', message: `a repeated group has alternatives that start with the same character "${f}"`, offset: at(t.start) });
          break;
        }
        seen.add(f);
      }
    }
    // Shapes close to a group-wrapped wildcard that rule 3 does not count (§10.4): every alternative one broad atom
    // (or group-wrapped one) under a bounded quantifier or none, as in `(.{2})*`, `(.?)*`, `(.|\s)*`.
    if (isUnbounded(q) && !isLookaround(g) && !wrapsBroad(t.atom) && g.alts.every((alt) => alt.length === 1 && !isUnbounded(alt[0]!.quant) && (isBroadAtom(alt[0]!.atom) || wrapsBroad(alt[0]!.atom)))) {
      holes.push({ kind: 'group_wrapped_wildcard', message: `${q.raw} on a group holding only wildcards, not in the one shape rule 3 counts, is not a broad wildcard`, offset: at(t.start) });
    }
  });

  // Rule 3 and the adjacency holes.
  let broad = 0;
  eachTerm(tree, (t) => {
    if (isBroadTerm(t)) broad++;
  });
  if (broad > 2) reasons.push({ rule: 3, message: `${broad} broad wildcards (at most 2)` });
  const main: Flat[] = [];
  const seqs: Flat[][] = [main];
  flatten(tree, main, seqs);
  for (const flat of seqs) checkAdjacency(flat, ruleSource, at, reasons, holes);

  const valid = flagErrors.length === 0 && tagErrors.length === 0 && syntaxError === undefined;
  const report: PortableReport = {
    portable: valid && reasons.length === 0,
    valid,
    reasons,
    holes,
    flagErrors,
    tagErrors,
    ruleSource,
    length: ruleSource.length,
    broadWildcards: broad,
    groupCount: parser.groupCount,
    namedGroups: parser.named,
    newerSyntax: parser.newer,
  };
  if (syntaxError !== undefined) report.syntaxError = syntaxError;
  if (uSyntaxError !== undefined) report.uSyntaxError = uSyntaxError;
  return report;
}
