// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The security floor for display output (MORS Preset v0 spec §11.4; lead's note D-276). Display transforms produce
// untrusted HTML; rp-core never renders it, but any view that shows it passes it through sanitizeDisplay first.
// The floor, and nothing more (the full rendering contract is a later module):
// - no scripts: `<script>` elements are removed with their content;
// - no frames: `iframe`, `frameset`, `object` elements are removed with their content, `frame` and `embed` tags
//   (void elements) are removed;
// - elements whose content a browser may re-read as markup are removed with their content: `noscript`, `noembed`,
//   `noframes`, `plaintext` (to the end of the text);
// - no forms: `form`, `input`, `button`, `select`, `textarea`, `option`, `optgroup` tags are removed (the text
//   between them stays; the raw text of `textarea` and `xmp` stays as escaped text);
// - `base`, `meta` and `link` tags are removed;
// - SVG animation elements (`animate`, `set`, `animatemotion`, `animatetransform`) are removed: they can rewrite
//   another attribute (an `href`) after the floor has looked at it;
// - no event-handler attributes (any attribute whose name starts with `on`);
// - no `javascript:` (or `vbscript:`) URLs anywhere in an attribute value, after entity decoding and with control
//   characters and whitespace ignored, as browsers read them (a `;`-separated animation value list included);
// - HTML comments, `<!…>` declarations and processing instructions are removed.
// CSS is allowed: `<style>` elements and `style` attributes stay. The kept raw text of `style` and `title` never
// carries a `<` (CSS gets the escape `\3c `, a title `&lt;`), so it cannot turn into markup where a browser parses it
// as foreign content (inside `<svg>` or `<math>`). Text outside tags is kept as it is. The scanner is a small
// tokenizer over tags and attributes; a malformed tag (`<` not followed by a tag name) is text.

const DROP_WITH_CONTENT = new Set(['script', 'iframe', 'frameset', 'object', 'noscript', 'noembed', 'noframes', 'plaintext']);
const DROP_TAG = new Set([
  'form', 'input', 'button', 'select', 'textarea', 'option', 'optgroup', 'base', 'meta', 'link', 'frame', 'embed',
  'xmp', 'animate', 'set', 'animatemotion', 'animatetransform',
]);
/** Raw-text elements: their content is never read as tags. `textarea` and `xmp` lose the tag and keep the text. */
const RAW_TEXT = new Set(['style', 'textarea', 'title', 'xmp']);

/** Index of the first `</name` at or after `from`, ASCII case-insensitive, in the original string; -1 if none. */
function findClose(html: string, name: string, from: number): number {
  const re = new RegExp(`</${name}`, 'gi');
  re.lastIndex = from;
  const m = re.exec(html);
  return m ? m.index : -1;
}

type Attr = { name: string; value?: string; quote?: '"' | "'" };

const NAMED: Record<string, string> = { colon: ':', tab: '\t', newline: '\n', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Decodes character references the way an attribute value is read (enough to see a hidden `javascript:`). */
function decodeEntities(s: string): string {
  return s.replace(/&(#[xX][0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);?/g, (m, ref: string) => {
    if (ref.startsWith('#')) {
      const cp = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    return NAMED[ref.toLowerCase()] ?? m;
  });
}

/** True when an attribute value holds a script URL anywhere (a URL, or one item of an animation value list). */
function scriptUrl(value: string): boolean {
  const v = decodeEntities(value)
    .replace(/[\u0000- \u007f-\u009f]/g, '')
    .toLowerCase();
  return v.includes('javascript:') || v.includes('vbscript:');
}

function parseAttrs(src: string): Attr[] {
  const out: Attr[] = [];
  let i = 0;
  while (i < src.length) {
    while (i < src.length && /[\s/]/.test(src[i]!)) i++;
    if (i >= src.length) break;
    let j = i;
    while (j < src.length && !/[\s/>=]/.test(src[j]!)) j++;
    if (j === i) j = i + 1;
    const name = src.slice(i, j);
    i = j;
    while (i < src.length && /\s/.test(src[i]!)) i++;
    if (src[i] !== '=') {
      out.push({ name });
      continue;
    }
    i++;
    while (i < src.length && /\s/.test(src[i]!)) i++;
    const q = src[i];
    if (q === '"' || q === "'") {
      const end = src.indexOf(q, i + 1);
      const value = end < 0 ? src.slice(i + 1) : src.slice(i + 1, end);
      out.push({ name, value, quote: q });
      i = end < 0 ? src.length : end + 1;
    } else {
      let e = i;
      while (e < src.length && !/\s/.test(src[e]!)) e++;
      out.push({ name, value: src.slice(i, e) });
      i = e;
    }
  }
  return out;
}

/** Finds the `>` that ends a tag starting at `from`, skipping quoted attribute values; -1 when unterminated. */
function tagEnd(html: string, from: number): number {
  let q: string | undefined;
  for (let i = from; i < html.length; i++) {
    const c = html[i]!;
    if (q) {
      if (c === q) q = undefined;
    } else if (c === '"' || c === "'") {
      // Quotes only open a value right after `=` (possibly with spaces).
      let k = i - 1;
      while (k >= from && /\s/.test(html[k]!)) k--;
      if (html[k] === '=') q = c;
    } else if (c === '>') return i;
  }
  return -1;
}

function rebuild(name: string, attrs: Attr[], selfClose: boolean): string {
  const parts = attrs.map((a) => {
    if (a.value === undefined) return a.name;
    const v = a.value.replace(/"/g, '&quot;');
    return `${a.name}="${v}"`;
  });
  return `<${name}${parts.length > 0 ? ' ' + parts.join(' ') : ''}${selfClose ? ' /' : ''}>`;
}

/** The display floor of §11.4 applied to untrusted HTML. */
export function sanitizeDisplay(html: string): string {
  let out = '';
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    // Comments, declarations, processing instructions.
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const end = html.indexOf('>', lt);
      i = end < 0 ? html.length : end + 1;
      continue;
    }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)/.exec(html.slice(lt, lt + 80));
    if (!m) {
      out += '&lt;';
      i = lt + 1;
      continue;
    }
    const closing = m[1] === '/';
    const name = m[2]!.toLowerCase();
    const end = tagEnd(html, lt + m[0].length);
    if (end < 0) {
      // An unterminated tag: everything after it is unsafe to keep.
      i = html.length;
      continue;
    }
    const inner = html.slice(lt + m[0].length, end);
    i = end + 1;
    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing) {
        const close = findClose(html, name, i);
        if (close < 0) i = html.length;
        else {
          const ce = html.indexOf('>', close);
          i = ce < 0 ? html.length : ce + 1;
        }
      }
      continue;
    }
    if (DROP_TAG.has(name)) {
      if (!closing && RAW_TEXT.has(name)) {
        // textarea, xmp: the raw text stays as text, escaped.
        const close = findClose(html, name, i);
        const text = close < 0 ? html.slice(i) : html.slice(i, close);
        out += text.replace(/</g, '&lt;');
        if (close < 0) i = html.length;
        else {
          const ce = html.indexOf('>', close);
          i = ce < 0 ? html.length : ce + 1;
        }
      }
      continue;
    }
    if (closing) {
      out += `</${name}>`;
      continue;
    }
    const selfClose = /\/\s*$/.test(inner);
    const attrs = parseAttrs(selfClose ? inner.replace(/\/\s*$/, '') : inner).filter((a) => {
      const n = a.name.toLowerCase();
      if (n.startsWith('on')) return false;
      if (!/^[a-z_:][a-z0-9_:.-]*$/i.test(a.name)) return false;
      if (a.value !== undefined && scriptUrl(a.value)) return false;
      return true;
    });
    out += rebuild(name, attrs, selfClose);
    if (RAW_TEXT.has(name)) {
      // style (CSS is allowed), title: the text is kept up to the closing tag, never read as tags, and without a
      // single `<`, so a foreign-content parse (inside svg/math) finds no markup in it either.
      const close = findClose(html, name, i);
      const text = close < 0 ? html.slice(i) : html.slice(i, close);
      out += text.replace(/</g, name === 'style' ? '\\3c ' : '&lt;');
      if (close < 0) i = html.length;
      else {
        const ce = html.indexOf('>', close);
        out += `</${name}>`;
        i = ce < 0 ? html.length : ce + 1;
      }
    }
  }
  return out;
}
