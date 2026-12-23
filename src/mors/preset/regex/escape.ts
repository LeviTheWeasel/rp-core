// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// Literal insertion into regex patterns and the scanners for `{{ … }}` tags in transform `find` and `replace`
// (MORS Preset 0.1 §7.1, §10.3, §10.4; lead's note D-275, D-276). A tag ends at the first `}}` that is not inside a
// string literal; a comment tag (`{{// … }}`) ends at the first `}}` even inside quotes (§7.1, N-10.3-1). For the
// portable checks each tag stands for one literal character (`tagsAsCharacters`, §10.4, R2). A value produced by an
// output tag in `find` is inserted escaped with
// exactly `^ $ \ . * + ? ( ) [ ] { } | /`, which is valid both with and without the `u` flag, inside a
// non-capturing group `(?:…)` (rp-core reading, so that a value can never change the pattern's structure: escaping
// alone lets a leading digit extend a backreference before it, and lets a quantifier after the tag bind to the
// value's last character). A tag inside a character class is a load error (rp-core reading). `replace` is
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
  check: 'tag_in_class' | 'unterminated_tag' | 'control_tag' | 'empty_tag';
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

/**
 * Scans a transform `find` pattern for `{{ … }}` tags. The scan follows regex syntax far enough to know what is an
 * escape (`\{\{` is never a tag) and what is inside a character class (a tag there is a load error).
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
  while (i < find.length) {
    const c = find[i]!;
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (inClass) {
      if (c === ']') inClass = false;
      else if (c === '{' && find[i + 1] === '{') {
        errors.push({ check: 'tag_in_class', message: 'A {{ }} tag inside a character class is not allowed; write \\{ for a literal brace.', offset: i });
        // Skip the tag so one mistake gives one error.
        const end = findTagEnd(find, i);
        i = end < 0 ? find.length : end;
        continue;
      }
      i++;
      continue;
    }
    if (c === '[') {
      inClass = true;
      i++;
      continue;
    }
    if (c === '{' && find[i + 1] === '{') {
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
 * The pattern the portable rules read (§10.4, R2): each tag, comments included, replaced by one literal character,
 * and a map from each offset of the result back to the original string (a tag's character maps to its `{{`; the
 * extra last entry is the original length).
 */
export function tagsAsCharacters(find: string, scan: FindTemplate = scanFindTags(find)): { text: string; origin: number[] } {
  let text = '';
  const origin: number[] = [];
  for (const p of scan.parts) {
    if (p.t === 'tag') {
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
