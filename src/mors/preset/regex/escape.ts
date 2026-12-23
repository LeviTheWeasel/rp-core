// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Literal insertion into regex patterns and the scanners for `{{ … }}` tags in transform `find` and `replace`
// (MORS Preset 0.1 §7.1, §10.3, §10.4; lead's note D-275, D-276). A tag ends at the first `}}` that is not inside a
// string literal; a comment tag (`{{// … }}`) ends at the first `}}` even inside quotes (§7.1, N-10.3-1). For the
// portable checks each output tag stands for one literal character and each comment tag for nothing
// (`tagsAsCharacters`, §10.4). A value produced by an output tag in `find` is inserted escaped with
// exactly `^ $ \ . * + ? ( ) [ ] { } | /`, which is valid both with and without the `u` flag, inside a
// non-capturing group `(?:…)` (§10.3), so that a value can never change the pattern's structure: escaping
// alone lets a leading digit extend a backreference before it, and lets a quantifier after the tag bind to the
// value's last character. A tag may stand only where an atom may (§10.3, W2-26): a tag inside a character class, an
// escape, a group name or opener, or quantifier braces is a load error (`scanFindTags`). `replace` is
// split into author template text (interpreted later by runner.ts with the ECMAScript `$` rules), the whole-match
// token `{{match}}`, the name tokens of §6.4 and output tags; output tags and name tokens are resolved by the caller
// per message and handed to the runner as literal parts, so no code ever reaches the regex child process.

/** The characters escaped for literal insertion (D-275). Every one is a SyntaxCharacter or `/`. */
export const PATTERN_ESCAPE_SET = '^$\\.*+?()[]{}|/';

const ESCAPE_RE = /[\^$\\.*+?()[\]{}|/]/g;

/** Escapes `value` so that it matches itself literally in an ECMAScript pattern, with or without the `u` flag. */
export function escapeForPattern(value: string): string {
  return value.replace(ESCAPE_RE, '\\$&');
}

/** One `{{ … }}` tag found in a `find` or `replace` string. Offsets are UTF-16 code units into that string. */
export type ScannedTag = {
  /** `output` = `{{ expr }}`; `comment` = `{{// … }}` (contributes nothing). Control tags are errors. */
  kind: 'output' | 'comment';
  /** The expression source, `~` markers and surrounding whitespace removed. Empty for comments. */
  expr: string;
  /** The tag as written, braces included. */
  raw: string;
  /** Offset of `{{`. */
  start: number;
  /** Offset just past `}}`. */
  end: number;
  /** Offset of the first character of `expr` (for diagnostics positions). */
  exprOffset: number;
};

export type TagScanError = {
  check: 'tag_in_class' | 'tag_in_escape' | 'tag_in_group_name' | 'tag_in_group' | 'tag_in_quantifier' | 'unterminated_tag' | 'control_tag' | 'empty_tag';
  message: string;
  offset: number;
};

/** A comment tag's opening: `{{`, an optional `~`, whitespace, `//` (§7.1; the same test as the template scanner). */
const COMMENT_OPEN = /\{\{~?\s*\/\//y;

/**
 * Finds the end of a tag that starts at `start` (pointing at `{{`): the first `}}` not inside a string literal
 * (`'…'` or `"…"`, backslash escapes); for a comment tag, the first `}}` whatever stands before it (§7.1,
 * N-10.3-1). Returns the offset just past `}}`, or -1 when unterminated.
 */
export function findTagEnd(src: string, start: number): number {
  COMMENT_OPEN.lastIndex = start;
  const comment = COMMENT_OPEN.exec(src);
  if (comment) {
    const close = src.indexOf('}}', start + comment[0].length);
    return close < 0 ? -1 : close + 2;
  }
  let i = start + 2;
  let quote: string | null = null;
  while (i < src.length) {
    const c = src[i]!;
    if (quote) {
      if (c === '\\') i += 2;
      else {
        if (c === quote) quote = null;
        i++;
      }
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      i++;
      continue;
    }
    if (c === '}' && src[i + 1] === '}') return i + 2;
    i++;
  }
  return -1;
}

/** Classifies the inside of a tag (between the braces). */
function classify(src: string, start: number, end: number): { tag?: ScannedTag; error?: TagScanError } {
  const raw = src.slice(start, end);
  let a = start + 2;
  let b = end - 2;
  if (src[a] === '~') a++;
  if (b > a && src[b - 1] === '~') b--;
  while (a < b && /\s/.test(src[a]!)) a++;
  while (b > a && /\s/.test(src[b - 1]!)) b--;
  const head = src.slice(a, b);
  if (head.startsWith('//')) return { tag: { kind: 'comment', expr: '', raw, start, end, exprOffset: a } };
  if (head === '') return { error: { check: 'empty_tag', message: 'An empty tag {{ }} is not an output tag.', offset: start } };
  if (head.startsWith('#') || head.startsWith('/') || head === 'else' || /^else\s/.test(head)) {
    return { error: { check: 'control_tag', message: `Only output tags are allowed here, not ${raw}.`, offset: start } };
  }
  return { tag: { kind: 'output', expr: head, raw, start, end, exprOffset: a } };
}

/** A `find` pattern split into pattern text and tags. */
export type FindTemplate = {
  /** Alternating pieces in order: pattern text (kept as written) and tags. */
  parts: Array<{ t: 'text'; s: string; offset: number } | { t: 'tag'; tag: ScannedTag }>;
  tags: ScannedTag[];
  errors: TagScanError[];
};

/** The message of each misplaced-tag error (§10.3: "a tag may stand only where an atom may"). */
const MISPLACED: Readonly<Record<'tag_in_class' | 'tag_in_escape' | 'tag_in_group_name' | 'tag_in_group' | 'tag_in_quantifier', string>> = {
  tag_in_class: 'A {{ }} tag inside a character class is not allowed; write \\{ for a literal brace.',
  tag_in_escape: 'A {{ }} tag inside an escape (\\c, \\k, \\p, \\P, \\x, \\u) is not allowed; a tag stands only where an atom may.',
  tag_in_group_name: 'A {{ }} tag inside a group name is not allowed; a tag stands only where an atom may.',
  tag_in_group: 'A {{ }} tag inside a group opener such as (?: is not allowed; a tag stands only where an atom may.',
  tag_in_quantifier: 'A {{ }} tag inside quantifier braces is not allowed; write \\{ for a literal brace.',
};

const HEX = /[0-9a-fA-F]/;

/**
 * Scans a transform `find` pattern for `{{ … }}` tags (§10.3). A tag may stand only where an atom may; a tag
 * anywhere else is a load error, judged by the syntax rules of the `u` flag whatever the pattern's own flags
 * (§10.3 rev 4, P3-16), so that a position means the same in every pattern:
 * - inside a character class (`tag_in_class`);
 * - inside an escape before its `u` form is complete (`tag_in_escape`): directly after `\c`, `\k`, `\p` or `\P`;
 *   after `\x` with fewer than two hex digits; after `\u` with fewer than four, or anywhere inside `\u{…}`,
 *   `\p{…}` or `\P{…}`;
 * - inside a group name, `(?<…>` or `\k<…>` (`tag_in_group_name`), or inside a group opener before the group's
 *   content starts, as in `(?{{ x }}:…)` (`tag_in_group`);
 * - inside quantifier braces (`tag_in_quantifier`): under `u` an unescaped `{` that does not start a tag always
 *   opens a braced quantifier, which runs to the next `}` (or to the end of the pattern).
 * Comment tags fall under the same rule (§10.3: "A tag of any kind, comments included"). In a run of three or more
 * braces the leftmost `{{` starts the tag (§7.1 rev 4, P3-18: `a{{{ n }}}` is the tag `{{{ n }}` and an expression
 * error). One misplaced tag gives one
 * error at its `{{`, and the tag is skipped (it stays pattern text; the transform is invalid anyway).
 */
export function scanFindTags(find: string): FindTemplate {
  const parts: FindTemplate['parts'] = [];
  const tags: ScannedTag[] = [];
  const errors: TagScanError[] = [];
  let textStart = 0;
  let inClass = false;
  let i = 0;
  const flushText = (upto: number) => {
    if (upto > textStart) parts.push({ t: 'text', s: find.slice(textStart, upto), offset: textStart });
  };
  const isTag = (k: number): boolean => find[k] === '{' && find[k + 1] === '{';
  /** Reports the misplaced tag at `k` and returns the offset just past it. */
  const misplaced = (k: number, check: keyof typeof MISPLACED): number => {
    errors.push({ check, message: MISPLACED[check], offset: k });
    const end = findTagEnd(find, k);
    return end < 0 ? find.length : end;
  };
  /** Scans from `k` to just past the next `close` (or the end), reporting every tag on the way as `check`. */
  const until = (k: number, close: string, check: keyof typeof MISPLACED): number => {
    while (k < find.length) {
      if (isTag(k)) k = misplaced(k, check);
      else if (find[k] === '\\') k += 2;
      else if (find[k] === close) return k + 1;
      else k++;
    }
    return k;
  };
  /** Reads up to `n` hex digits from `k`; a tag where a digit is still due is misplaced. */
  const hex = (k: number, n: number): number => {
    let read = 0;
    while (read < n && HEX.test(find[k] ?? '')) {
      k++;
      read++;
    }
    return read < n && isTag(k) ? misplaced(k, 'tag_in_escape') : k;
  };
  /** The end of the escape at `k` (pointing at `\`) in its `u` form, reporting tags inside it. */
  const escape = (k: number): number => {
    const n = find[k + 1];
    const j = k + 2;
    if (n === undefined) return j;
    if (n === 'c' || n === 'k' || n === 'p' || n === 'P' || n === 'x' || n === 'u') {
      if (isTag(j)) return misplaced(j, 'tag_in_escape');
    }
    if (n === 'c') return /[A-Za-z]/.test(find[j] ?? '') ? j + 1 : j;
    if (n === 'k') return find[j] === '<' ? until(j + 1, '>', 'tag_in_group_name') : j;
    if (n === 'p' || n === 'P') return find[j] === '{' ? until(j + 1, '}', 'tag_in_escape') : j;
    if (n === 'x') return hex(j, 2);
    if (n === 'u') return find[j] === '{' ? until(j + 1, '}', 'tag_in_escape') : hex(j, 4);
    return j;
  };
  /** The offset where the content of the group opened at `k` (pointing at `(`) starts, reporting tags in its opener. */
  const groupOpener = (k: number): number => {
    if (find[k + 1] !== '?') return k + 1;
    let j = k + 2;
    if (isTag(j)) return misplaced(j, 'tag_in_group');
    const c = find[j];
    if (c === ':' || c === '=' || c === '!') return j + 1;
    if (c === '<') return find[j + 1] === '=' || find[j + 1] === '!' ? j + 2 : until(j + 1, '>', 'tag_in_group_name');
    // Anything else (modifier groups such as `(?i:…)`, newer than ES2018, or a syntax error): the opener runs over
    // letters and `-` up to the `:`.
    while (j < find.length) {
      if (isTag(j)) j = misplaced(j, 'tag_in_group');
      else if (/[A-Za-z-]/.test(find[j]!)) j++;
      else break;
    }
    return find[j] === ':' ? j + 1 : j;
  };
  while (i < find.length) {
    const c = find[i]!;
    if (inClass) {
      if (c === '\\') i += 2;
      else if (c === ']') {
        inClass = false;
        i++;
      } else if (isTag(i)) i = misplaced(i, 'tag_in_class');
      else i++;
      continue;
    }
    if (c === '\\') {
      i = escape(i);
      continue;
    }
    if (c === '[') {
      inClass = true;
      i++;
      continue;
    }
    if (c === '(') {
      i = groupOpener(i);
      continue;
    }
    if (c === '{' && !isTag(i)) {
      i = until(i + 1, '}', 'tag_in_quantifier');
      continue;
    }
    if (isTag(i)) {
      const end = findTagEnd(find, i);
      if (end < 0) {
        errors.push({ check: 'unterminated_tag', message: 'A {{ tag is not closed with }}.', offset: i });
        break;
      }
      const r = classify(find, i, end);
      flushText(i);
      if (r.error) errors.push(r.error);
      else if (r.tag) {
        parts.push({ t: 'tag', tag: r.tag });
        tags.push(r.tag);
      }
      textStart = end;
      i = end;
      continue;
    }
    i++;
  }
  flushText(find.length);
  return { parts, tags, errors };
}

/** The character a tag stands for in the portable checks (§10.4: "a single literal character"). */
export const TAG_PLACEHOLDER = 'x';

/**
 * The pattern the portable rules read (§10.4): each output tag replaced by one literal character and each comment
 * tag by nothing (D-8), and a map from each offset of the result back to the original string (an output tag's
 * character maps to its `{{`; the extra last entry is the original length).
 */
export function tagsAsCharacters(find: string, scan: FindTemplate = scanFindTags(find)): { text: string; origin: number[] } {
  let text = '';
  const origin: number[] = [];
  for (const p of scan.parts) {
    if (p.t === 'tag') {
      if (p.tag.kind === 'comment') continue;
      origin.push(p.tag.start);
      text += TAG_PLACEHOLDER;
      continue;
    }
    for (let k = 0; k < p.s.length; k++) origin.push(p.offset + k);
    text += p.s;
  }
  origin.push(find.length);
  return { text, origin };
}

/**
 * Builds the final pattern from a scanned `find`: pattern text as written, each output tag replaced by its value
 * escaped for literal matching and wrapped in a non-capturing group `(?:…)`, comments removed. The group makes the
 * value one atom whatever it holds: a digit after a backreference (`(a)\1{{ n }}`) stays a digit, a quantifier
 * after the tag repeats the whole value, and an empty value before a quantifier still compiles. `values` maps a tag (by its index in `scan.tags`) to its output text.
 */
export function buildFindPattern(scan: FindTemplate, values: readonly string[]): string {
  let out = '';
  let k = 0;
  for (const p of scan.parts) {
    if (p.t === 'text') out += p.s;
    else {
      const v = values[k++] ?? '';
      if (p.tag.kind === 'output') out += `(?:${escapeForPattern(v)})`;
    }
  }
  return out;
}

/**
 * One piece of a parsed `replace` template.
 * - `tpl`: author text, interpreted by the runner with the `$` rules (`$$`, `$&`, `$0`…`$99`, `$<name>`).
 * - `match`: `{{match}}` / `{{ match }}`, the whole match (after `trim`).
 * - `name`: a §6.4 name token (`{{char}}`, `{{user}}` with no inner whitespace, ASCII case-insensitive; `<BOT>`,
 *   `<CHAR>`, `<USER>`); the caller substitutes the name as a literal.
 * - `expr`: an output tag; the caller evaluates it per message and substitutes the text as a literal.
 */
export type ReplaceTemplatePart =
  | { t: 'tpl'; s: string }
  | { t: 'match' }
  | { t: 'name'; which: 'char' | 'user'; raw: string }
  | { t: 'expr'; tag: ScannedTag };

export type ReplaceTemplate = { parts: ReplaceTemplatePart[]; errors: TagScanError[] };

const ANGLE_TOKENS: ReadonlyArray<[string, 'char' | 'user']> = [
  ['<BOT>', 'char'],
  ['<CHAR>', 'char'],
  ['<USER>', 'user'],
];

/**
 * Splits a transform `replace` template (§10.3). `$` sequences stay in `tpl` text untouched (a `$` that starts a
 * token also keeps its next character, so `$<USER>` is a named-group reference and `$$<USER>` is `$` plus a name).
 */
export function parseReplaceTemplate(replace: string): ReplaceTemplate {
  const parts: ReplaceTemplatePart[] = [];
  const errors: TagScanError[] = [];
  let buf = '';
  const flush = () => {
    if (buf) parts.push({ t: 'tpl', s: buf });
    buf = '';
  };
  let i = 0;
  while (i < replace.length) {
    const c = replace[i]!;
    if (c === '$') {
      const n = replace[i + 1];
      if (n !== undefined && (n === '$' || n === '&' || n === '<' || n === '`' || n === "'" || (n >= '0' && n <= '9'))) {
        buf += c + n;
        i += 2;
      } else {
        buf += c;
        i++;
      }
      continue;
    }
    if (c === '<') {
      const hit = ANGLE_TOKENS.find(([tok]) => replace.startsWith(tok, i));
      if (hit) {
        flush();
        parts.push({ t: 'name', which: hit[1], raw: hit[0] });
        i += hit[0].length;
        continue;
      }
    }
    if (c === '{' && replace[i + 1] === '{') {
      const inner = /^\{\{(char|user)\}\}/i.exec(replace.slice(i, i + 8));
      if (inner) {
        flush();
        parts.push({ t: 'name', which: inner[1]!.toLowerCase() as 'char' | 'user', raw: inner[0] });
        i += inner[0].length;
        continue;
      }
      const end = findTagEnd(replace, i);
      if (end < 0) {
        errors.push({ check: 'unterminated_tag', message: 'A {{ tag is not closed with }}.', offset: i });
        buf += replace.slice(i);
        break;
      }
      const r = classify(replace, i, end);
      if (r.error) errors.push(r.error);
      else if (r.tag && r.tag.kind === 'output') {
        flush();
        parts.push(r.tag.expr === 'match' ? { t: 'match' } : { t: 'expr', tag: r.tag });
      }
      i = end;
      continue;
    }
    buf += c;
    i++;
  }
  flush();
  return { parts, errors };
}
