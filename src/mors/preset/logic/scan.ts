// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The tag scanner of MORS Logic (MORS Preset 0.1 spec §7.1, vendored at MORS ff1831c, revision 4; lead's note D-272): template
// text → tags → whitespace rules → a node tree with source offsets.
//
// - A comment `{{// … }}` ends at the first `}}`; `{{#raw}}` ends at the first `{{/raw}}`; any other tag ends at
//   the first `}}` that is not inside a string literal. Every tag head has the form
//   "{{" "~"? ws* head ws* "~"? "}}" (comments and raw tags included; rp-core reading).
// - The standalone-line rule is applied first: a line holding only whitespace and the tags §7.1 lists (`#if`,
//   `#elif`, `#else`, `/if`, `#each`, `/each`, `#set` in both forms, `/set`, comments) is removed with its line
//   break (item G1). `#raw` tags make a line non-standalone. Line breaks are `\r\n`, `\n` and `\r`.
// - Then `~` trimming: a `~` touching the braces removes whitespace (line breaks included) on that side up to
//   the next non-whitespace character; a neighbouring tag or raw section stops it. Raw content is never touched
//   by either rule.
// Nesting deeper than 64 block tags becomes a `too_deep` node that fails with `logic.limit` when it is reached.

import { MAX_DEPTH, parseEachHead, parseExpression, parseSetHead, type Expr, type ParseError, type Scope, type SetTarget } from './parse.ts';

export type TagKind = 'out' | 'if' | 'elif' | 'else' | 'endif' | 'each' | 'endeach' | 'set' | 'setblock' | 'endset' | 'comment' | 'bad';

/** One scanned token. Offsets are UTF-16 offsets into the template. */
export type ScanTok =
  | { t: 'text'; s: string; start: number }
  | { t: 'raw'; s: string; start: number; trimL: boolean; trimR: boolean; tagStart: number }
  | { t: 'tag'; kind: TagKind; head: string; headStart: number; start: number; end: number; trimL: boolean; trimR: boolean; why?: string };

/** A template node. */
export type TNode =
  | { k: 'text'; text: string; pos: number }
  | { k: 'out'; expr: Expr; pos: number }
  | { k: 'if'; branches: Array<{ cond: Expr; pos: number; body: TNode[] }>; otherwise: TNode[] | undefined; pos: number }
  | { k: 'each'; name: string; list: Expr; body: TNode[]; pos: number }
  | { k: 'set'; target: SetTarget; value: Expr; pos: number }
  | { k: 'setblock'; target: SetTarget; body: TNode[]; pos: number }
  /** A block tag nested deeper than 64: reaching it is a `logic.limit`. */
  | { k: 'too_deep'; pos: number };

const STANDALONE: ReadonlySet<TagKind> = new Set(['if', 'elif', 'else', 'endif', 'each', 'endeach', 'set', 'setblock', 'endset', 'comment']);
const RAW_OPEN = /\{\{(~?)\s*#raw\s*(~?)\}\}/y;
const RAW_CLOSE = /\{\{(~?)\s*\/raw\s*(~?)\}\}/g;
const COMMENT_OPEN = /\{\{(~?)\s*\/\//y;

/** Splits a template into text, raw and tag tokens. */
export function scan(src: string): { toks: ScanTok[]; errors: ParseError[] } {
  const toks: ScanTok[] = [];
  const errors: ParseError[] = [];
  let i = 0;
  let textStart = 0;
  const flushText = (end: number): void => {
    if (end > textStart) toks.push({ t: 'text', s: src.slice(textStart, end), start: textStart });
  };
  while (i < src.length) {
    const open = src.indexOf('{{', i);
    if (open === -1) break;
    flushText(open);
    RAW_OPEN.lastIndex = open;
    const raw = RAW_OPEN.exec(src);
    if (raw) {
      const contentStart = open + raw[0].length;
      RAW_CLOSE.lastIndex = contentStart;
      const close = RAW_CLOSE.exec(src);
      if (!close) {
        errors.push({ offset: open, message: '{{#raw}} is never closed with {{/raw}}' });
        i = textStart = src.length;
        break;
      }
      toks.push({
        t: 'raw',
        s: src.slice(contentStart, close.index),
        start: contentStart,
        trimL: raw[1] === '~',
        trimR: close[2] === '~',
        tagStart: open,
      });
      i = textStart = close.index + close[0].length;
      continue;
    }
    COMMENT_OPEN.lastIndex = open;
    const comment = COMMENT_OPEN.exec(src);
    if (comment) {
      const close = src.indexOf('}}', open + comment[0].length);
      if (close === -1) {
        errors.push({ offset: open, message: 'comment is never closed with }}' });
        i = textStart = src.length;
        break;
      }
      const body = src.slice(open + comment[0].length, close);
      toks.push({
        t: 'tag',
        kind: 'comment',
        head: body,
        headStart: open + comment[0].length,
        start: open,
        end: close + 2,
        trimL: comment[1] === '~',
        trimR: body.endsWith('~'),
      });
      i = textStart = close + 2;
      continue;
    }
    // Any other tag ends at the first `}}` outside a string literal.
    let j = open + 2;
    let quote: string | undefined;
    let close = -1;
    while (j < src.length) {
      const c = src[j];
      if (quote) {
        if (c === '\\') j += 2;
        else {
          if (c === quote) quote = undefined;
          j++;
        }
        continue;
      }
      if (c === "'" || c === '"') {
        quote = c;
        j++;
        continue;
      }
      if (c === '}' && src[j + 1] === '}') {
        close = j;
        break;
      }
      j++;
    }
    if (close === -1) {
      errors.push({ offset: open, message: quote ? 'unterminated string inside a tag' : 'tag is never closed with }}' });
      i = textStart = src.length;
      break;
    }
    let inner = src.slice(open + 2, close);
    let innerStart = open + 2;
    const trimL = inner.startsWith('~');
    if (trimL) {
      inner = inner.slice(1);
      innerStart++;
    }
    const trimR = inner.endsWith('~');
    if (trimR) inner = inner.slice(0, -1);
    const lead = inner.length - inner.trimStart().length;
    const head = inner.trim();
    toks.push({ t: 'tag', ...classify(head), head, headStart: innerStart + lead, start: open, end: close + 2, trimL, trimR });
    i = textStart = close + 2;
  }
  flushText(src.length);
  return { toks, errors };
}

function classify(head: string): { kind: TagKind; why?: string } {
  if (head === '') return { kind: 'bad', why: 'empty tag' };
  if (head[0] !== '#' && head[0] !== '/') return { kind: 'out' };
  const m = /^([#/][A-Za-z]*)/.exec(head) as RegExpExecArray;
  const word = m[1] as string;
  const rest = head.slice(word.length);
  const bare = rest.trim() === '';
  switch (word) {
    case '#if':
      return { kind: 'if' };
    case '#elif':
      return { kind: 'elif' };
    case '#else':
      return bare ? { kind: 'else' } : { kind: 'bad', why: '{{#else}} takes nothing; use {{#elif expr}}' };
    case '#each':
      return { kind: 'each' };
    case '#set':
      return /^\s*[A-Za-z][A-Za-z0-9_.]*\s*=(?!=)/.test(rest) ? { kind: 'set' } : { kind: 'setblock' };
    case '/if':
      return bare ? { kind: 'endif' } : { kind: 'bad', why: '{{/if}} takes nothing' };
    case '/each':
      return bare ? { kind: 'endeach' } : { kind: 'bad', why: '{{/each}} takes nothing' };
    case '/set':
      return bare ? { kind: 'endset' } : { kind: 'bad', why: '{{/set}} takes nothing' };
    case '#raw':
      return { kind: 'bad', why: '{{#raw}} takes nothing' };
    case '/raw':
      return { kind: 'bad', why: '{{/raw}} without {{#raw}}' };
    default:
      return { kind: 'bad', why: `unknown tag ${word}` };
  }
}

type Piece = { tok: ScanTok } | { nl: string; start: number };

const isNl = (p: Piece): p is { nl: string; start: number } => 'nl' in p;

/** Applies the standalone-line rule, then `~` trimming. Returns new tokens (text may become empty). */
export function applyWhitespace(toks: ScanTok[]): ScanTok[] {
  // Split text tokens into pieces at line breaks.
  const pieces: Piece[] = [];
  for (const tok of toks) {
    if (tok.t !== 'text') {
      pieces.push({ tok });
      continue;
    }
    const re = /\r\n|\n|\r/g;
    let last = 0;
    for (let m = re.exec(tok.s); m; m = re.exec(tok.s)) {
      if (m.index > last) pieces.push({ tok: { t: 'text', s: tok.s.slice(last, m.index), start: tok.start + last } });
      pieces.push({ nl: m[0], start: tok.start + m.index });
      last = m.index + m[0].length;
    }
    if (last < tok.s.length) pieces.push({ tok: { t: 'text', s: tok.s.slice(last), start: tok.start + last } });
  }
  // Standalone lines: whitespace + standalone tags only (at least one tag) → drop the whitespace and the break.
  const keep = pieces.map(() => true);
  let lineStart = 0;
  for (let i = 0; i <= pieces.length; i++) {
    const end = i === pieces.length || isNl(pieces[i] as Piece);
    if (!end) continue;
    let tags = 0;
    let ok = true;
    for (let j = lineStart; j < i; j++) {
      const p = pieces[j] as Piece;
      if (isNl(p)) continue;
      const tok = p.tok;
      if (tok.t === 'raw') ok = false;
      else if (tok.t === 'tag') {
        if (STANDALONE.has(tok.kind)) tags++;
        else ok = false;
      } else if (!/^[^\S\r\n]*$/.test(tok.s)) ok = false;
      if (!ok) break;
    }
    if (ok && tags > 0) {
      for (let j = lineStart; j <= i && j < pieces.length; j++) {
        const p = pieces[j] as Piece;
        if (isNl(p) || p.tok.t === 'text') keep[j] = false;
      }
    }
    lineStart = i + 1;
  }
  // Merge back into tokens.
  const out: ScanTok[] = [];
  pieces.forEach((p, i) => {
    if (!keep[i]) return;
    const text = isNl(p) ? { t: 'text' as const, s: p.nl, start: p.start } : p.tok;
    const prev = out[out.length - 1];
    if (text.t === 'text' && prev && prev.t === 'text' && prev.start + prev.s.length === text.start) {
      out[out.length - 1] = { t: 'text', s: prev.s + text.s, start: prev.start };
    } else out.push(text.t === 'text' ? { ...text } : text);
  });
  // `~` trimming: only the adjacent text token is trimmed; any other token stops it.
  for (let i = 0; i < out.length; i++) {
    const tok = out[i] as ScanTok;
    if (tok.t === 'text') continue;
    if (tok.trimL) {
      const prev = out[i - 1];
      if (prev && prev.t === 'text') out[i - 1] = { ...prev, s: prev.s.replace(/\s+$/, '') };
    }
    if (tok.trimR) {
      const next = out[i + 1];
      if (next && next.t === 'text') {
        const s = next.s.replace(/^\s+/, '');
        out[i + 1] = { t: 'text', s, start: next.start + (next.s.length - s.length) };
      }
    }
  }
  return out;
}

type Frame = {
  kind: 'root' | 'if' | 'each' | 'setblock';
  body: TNode[];
  node?: TNode;
  /** For `if`: whether `{{#else}}` was seen. */
  inElse?: boolean;
  scope: Scope;
  depth: number;
  start: number;
  /** Nodes under a too-deep tag are parsed for errors but not kept. */
  discard: boolean;
};

/** Builds the node tree from whitespace-processed tokens, parsing every tag's expression. */
export function buildTree(toks: ScanTok[], scope: Scope): { nodes: TNode[]; errors: ParseError[] } {
  const errors: ParseError[] = [];
  const root: Frame = { kind: 'root', body: [], scope, depth: 0, start: 0, discard: false };
  const stack: Frame[] = [root];
  const top = (): Frame => stack[stack.length - 1] as Frame;
  const add = (n: TNode): void => {
    const f = top();
    if (f.discard) return;
    const prev = f.body[f.body.length - 1];
    if (n.k === 'text' && prev && prev.k === 'text') prev.text += n.text;
    else f.body.push(n);
  };
  const push = (kind: Frame['kind'], node: TNode, start: number, s: Scope = top().scope): Frame => {
    const parent = top();
    const depth = parent.depth + 1;
    let discard = parent.discard;
    if (!discard && depth > MAX_DEPTH) {
      add({ k: 'too_deep', pos: start });
      discard = true;
    } else add(node);
    const f: Frame = { kind, body: [], node, scope: s, depth, start, discard };
    stack.push(f);
    return f;
  };
  const expr = (head: string, base: number, s: Scope): Expr => {
    const r = parseExpression(head, base, s);
    errors.push(...r.errors);
    return r.expr ?? { k: 'lit', value: null, pos: base };
  };
  const names: Record<Frame['kind'], string> = { root: '', if: '{{#if}}', each: '{{#each}}', setblock: '{{#set}}' };
  const close = (kind: Frame['kind'], tok: { start: number; head: string }): boolean => {
    const f = top();
    if (f.kind === kind) {
      stack.pop();
      return true;
    }
    errors.push({
      offset: tok.start,
      message: f.kind === 'root' ? `{{${tok.head}}} has no opening tag` : `{{${tok.head}}} closes nothing here: ${names[f.kind]} is still open`,
    });
    return false;
  };

  for (const tok of toks) {
    if (tok.t === 'text' || tok.t === 'raw') {
      if (tok.s !== '') add({ k: 'text', text: tok.s, pos: tok.start });
      continue;
    }
    const after = (word: string): { src: string; base: number } => ({ src: tok.head.slice(word.length), base: tok.headStart + word.length });
    switch (tok.kind) {
      case 'comment':
        break;
      case 'bad':
        errors.push({ offset: tok.start, message: tok.why ?? 'bad tag' });
        break;
      case 'out':
        add({ k: 'out', expr: expr(tok.head, tok.headStart, top().scope), pos: tok.headStart });
        break;
      case 'if': {
        const a = after('#if');
        const cond = expr(a.src, a.base, top().scope);
        push('if', { k: 'if', branches: [{ cond, pos: tok.start, body: [] }], otherwise: undefined, pos: tok.start }, tok.start);
        const f = top();
        if (f.node?.k === 'if') f.body = (f.node.branches[0] as { body: TNode[] }).body;
        break;
      }
      case 'elif':
      case 'else': {
        const f = top();
        if (f.kind !== 'if' || f.inElse) {
          errors.push({ offset: tok.start, message: f.kind !== 'if' ? `{{${tok.head}}} outside {{#if}}` : `{{${tok.head}}} after {{#else}}` });
          if (tok.kind === 'elif') expr(after('#elif').src, after('#elif').base, f.scope);
          break;
        }
        const node = f.node as Extract<TNode, { k: 'if' }>;
        if (tok.kind === 'elif') {
          const a = after('#elif');
          const branch = { cond: expr(a.src, a.base, f.scope), pos: tok.start, body: [] as TNode[] };
          node.branches.push(branch);
          f.body = branch.body;
        } else {
          node.otherwise = [];
          f.body = node.otherwise;
          f.inElse = true;
        }
        break;
      }
      case 'endif':
        close('if', tok);
        break;
      case 'each': {
        const a = after('#each');
        const h = parseEachHead(a.src, a.base, top().scope);
        errors.push(...h.errors);
        const name = h.name ?? '_';
        const locals = new Set(top().scope.locals);
        locals.add(name);
        locals.add('loop');
        const node: TNode = { k: 'each', name, list: h.list ?? { k: 'lit', value: null, pos: a.base }, body: [], pos: tok.start };
        const f = push('each', node, tok.start, { locals });
        f.body = node.body;
        break;
      }
      case 'endeach':
        close('each', tok);
        break;
      case 'set': {
        const a = after('#set');
        const h = parseSetHead(a.src, a.base, top().scope);
        errors.push(...h.errors);
        if (h.target && h.value) add({ k: 'set', target: h.target, value: h.value, pos: tok.start });
        break;
      }
      case 'setblock': {
        const a = after('#set');
        const h = parseSetHead(a.src, a.base, top().scope);
        errors.push(...h.errors);
        const node: TNode = { k: 'setblock', target: h.target ?? { scope: 'turn', name: '_', keys: [], pos: a.base }, body: [], pos: tok.start };
        const f = push('setblock', node, tok.start);
        f.body = node.body;
        break;
      }
      case 'endset':
        close('setblock', tok);
        break;
    }
  }
  for (let k = stack.length - 1; k > 0; k--) {
    const f = stack[k] as Frame;
    errors.push({ offset: f.start, message: `${names[f.kind]} is never closed` });
  }
  return { nodes: root.body, errors };
}
