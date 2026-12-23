// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The portable profile checker and the find/replace scanners (MORS Preset 0.1 §7.1, §10.3, §10.4, flags §9.4/§10;
// lead's note D-275). A table of patterns with the rules each one breaks (rule numbers of §10.4, applied literally
// after replacing each `{{ … }}` output tag by one literal character and each comment tag by nothing, D-8; `syntax` =
// not valid under the `u` flag, newer than ES2018, R15, or `\p`/`\P`/`\u{…}` without `u` in the own flags, W2-29),
// rule 2 on every outer quantifier whose maximum is over 1 (R1), rule 3 on group-wrapped wildcards (W2-32; §10.4 rev 4, was R3-10),
// rule 4 on every braced number (R6), the holes reported without failing, flag sets for transforms and captures, and
// tags refused where an atom may not stand (W2-26; §10.3 and §7.1 rev 4). Then literal
// insertion: every escaped value matches itself, with and without `u`; comment tags end at the first `}}` (N-10.3-1).
import { describe, expect, test } from 'bun:test';
import { checkFlags, checkPortable, type PatternKind, type PortableHole } from '../../src/mors/preset/regex/portable.ts';
import { isPortableMatchPattern } from '../../src/mors/preset/check.ts';
import { loadPreset } from '../../src/mors/preset/index.ts';
import { buildFindPattern, escapeForPattern, findTagEnd, parseReplaceTemplate, PATTERN_ESCAPE_SET, scanFindTags, tagsAsCharacters } from '../../src/mors/preset/regex/escape.ts';

type Row = {
  p: string;
  flags?: string;
  kind?: PatternKind;
  /** Rules broken (sorted, unique; `syntax` = R15); [] = portable. */
  rules: Array<number | 'syntax'>;
  holes?: PortableHole['kind'][];
  valid?: boolean;
  note?: string;
};

const R = (n: number, c = 'a') => c.repeat(n);

const TABLE: Row[] = [
  // Plain, everyday patterns.
  { p: 'abc', rules: [] },
  { p: '\\*\\*(.+?)\\*\\*', rules: [] },
  { p: '<thinking>[\\s\\S]*?</thinking>', rules: [] },
  { p: '\\[MOOD: (\\w+)\\]', rules: [] },
  { p: '^\\s+|\\s+$', rules: [] },
  { p: '(?<name>[A-Z][a-z]+) says', rules: [] },
  { p: '(?<=\\$)\\d+(?:\\.\\d+)?', rules: [] },
  { p: '(?<!\\\\)"', rules: [] },
  { p: '\\b(?:cat|dog)s?\\b', rules: [] },
  { p: '[^<>]*', rules: [] },
  { p: '[ \\t]*\\n', rules: [] },
  { p: '\\u{1F600}+', flags: 'gu', rules: [] },
  { p: '\\p{Lu}\\p{Ll}*', flags: 'gu', rules: [] },
  { p: '😀+', flags: 'gu', rules: [] },
  { p: 'a{2,5}', rules: [] },
  { p: 'a{3}', rules: [] },
  { p: 'a{0,}', rules: [] },
  { p: '.+?', rules: [] },
  { p: '', rules: [] },
  // Rule 1: length in UTF-16 code units, each tag counted as one character (R2).
  { p: R(1000), rules: [] },
  { p: R(1001), rules: [1] },
  { p: R(500, '😀'), flags: 'gu', rules: [], note: '1000 code units, 500 code points' },
  { p: R(501, '😀'), flags: 'gu', rules: [1] },
  { p: R(989) + '{{ chat.word }}' + R(10), rules: [], note: 'R2: the tag counts as one character' },
  { p: R(990) + '{{ chat.word }}' + R(10), rules: [1], note: 'R2: 1001 with the tag as one character' },
  { p: R(989) + '{{// a note }}' + R(10), rules: [], note: 'D-8: a comment tag counts as nothing (999 units)' },
  { p: R(990) + '{{// a note }}' + R(10), rules: [], note: 'D-8: 1000 units with the comment as nothing' },
  { p: R(991) + '{{// a note }}' + R(10), rules: [1], note: 'D-8: 1001 units' },
  // Rule 2: nested repetition, every outer quantifier with a maximum over 1 (R1).
  { p: '(a+)+$', rules: [2] },
  { p: '(a*)*', rules: [2] },
  { p: '(?:a+)*b', rules: [2] },
  { p: '(a+){2,3}', rules: [2] },
  { p: '(a+){0,1}', rules: [], note: 'R1: maximum 1 is not a repetition' },
  { p: '(a+){1,1}', rules: [], note: 'R1' },
  { p: '(a+){1}', rules: [], note: 'R1' },
  { p: '(a+){0}', rules: [], note: 'R1' },
  { p: '(a{2,})+', rules: [2], note: '{n,} is unbounded inside' },
  { p: '(a+){2,}', rules: [2], note: '{n,} outside read as {m,n} without its upper bound' },
  { p: '((a+)b)+', rules: [2], note: 'the unbounded quantifier may sit deeper inside' },
  { p: '(?:x(?:y(?:z+)))*', rules: [2] },
  { p: '(?<w>\\w+\\s?)+', rules: [2] },
  { p: '(?=a+)*b', rules: [2, 'syntax'], note: 'a quantified lookahead is a group; an Annex B form (R15)' },
  { p: '(a+)?', rules: [], note: '`?` is not named by rule 2 and adds no nesting' },
  { p: '(a+){8}', rules: [2], note: 'R1: {n} with n > 1 counts' },
  { p: '(a+){8}$', rules: [2], note: 'R1' },
  { p: '(?:a*b){2}', rules: [2], note: 'R1' },
  { p: '(a{1,3}){1,3}', rules: [], holes: ['nested_bounded_repetition'] },
  { p: '(ab)+', rules: [] },
  { p: '(a|b)*', rules: [] },
  { p: '(a|aa)*c', rules: [], holes: ['ambiguous_repeated_alternation'] },
  { p: '(a|a)*$', rules: [], holes: ['ambiguous_repeated_alternation'] },
  { p: '(?:foo|bar)+', rules: [] },
  // Rule 3: broad wildcards — count and adjacency.
  { p: '.*', rules: [] },
  { p: '.*x.*', rules: [] },
  { p: '.*x.*y', rules: [], note: 'two non-adjacent broad wildcards pass (and are quadratic under /g)' },
  { p: '.*x.*y.*', rules: [3] },
  { p: '.*.*', rules: [3] },
  { p: '.+.*', rules: [3] },
  { p: '.*?.+?', rules: [3], note: 'lazy quantifiers are unbounded too' },
  { p: '\\s*\\S+', rules: [3] },
  { p: '\\w+\\s+\\w+', rules: [3], note: 'three broad, two adjacent pairs' },
  { p: '(\\w+) (\\w+)', rules: [] },
  { p: '\\d+\\.\\d+', rules: [] },
  { p: '\\d+\\d+', rules: [3] },
  { p: '[\\s\\S]*[\\s\\S]*', rules: [3] },
  { p: '[\\S\\s]+[\\w\\W]+', rules: [3] },
  { p: '[\\d\\D]*x[\\D\\d]*', rules: [] },
  { p: '[^]*[^]*', rules: [3] },
  { p: '[^]*x', rules: [] },
  { p: '[\\p{L}\\P{L}]*[\\s\\S]*', flags: 'gu', rules: [3], note: 'complementary \\p pair read as an equivalent two-class set' },
  { p: '[\\s\\Sx]*.*', rules: [], note: 'three items: not a two-class set' },
  { p: '[^<]*[^<]*!', rules: [], holes: ['adjacent_same_unbounded'], note: 'narrow classes do not count' },
  { p: '[^\\n]*.*', rules: [], holes: ['near_broad_adjacent'] },
  { p: '(.*)(.*)', rules: [3], note: 'adjacency across group boundaries' },
  { p: '(?:a|.*)(.*)', rules: [3] },
  { p: '(.*)|(.*)', rules: [], note: 'an alternation bar separates' },
  { p: '.*\\b.*', rules: [], holes: ['broad_separated_by_zero_width'] },
  { p: '.*^.*', flags: 'gm', rules: [], holes: ['broad_separated_by_zero_width'] },
  { p: '.*x?.*', rules: [], holes: ['broad_separated_by_zero_width'] },
  { p: '.*(?=y).*', rules: [], holes: ['broad_separated_by_zero_width'] },
  { p: '(?=.*.*)x', rules: [3], note: 'adjacency inside a lookaround' },
  { p: '(?<=\\s*)\\s*x', rules: [], note: 'a lookaround is one zero-width token' },
  // W2-32: an unbounded quantifier on a group whose only content is one unquantified broad atom (§10.4 rev 4; was reading R3-10).
  { p: '(?:.)*x', rules: [], note: 'one broad wildcard' },
  { p: '(.)*(.)*(.)*', rules: [3], note: 'W2-32: three broad wildcards, adjacent too' },
  { p: '(.)*(.)*', rules: [3], note: 'W2-32: adjacent group-wrapped wildcards' },
  { p: '(.)*x(.)*', rules: [], note: 'W2-32: two, not adjacent' },
  { p: '(?:[\\s\\S])+.*', rules: [3], note: 'W2-32: adjacent to a bare one' },
  { p: '(.)*|(.)*', rules: [], note: 'W2-32: an alternation bar separates' },
  { p: '(?<n>.)+.*', rules: [3], note: 'W2-32: named groups count' },
  { p: '(.)+?x(.){2,}y(.)*', rules: [3], note: 'W2-32: lazy and {n,} are unbounded' },
  { p: '((.))*.*', rules: [3], note: '§10.4: nested groups of that shape count' },
  { p: '((?:.))*x((.))*y.*', rules: [3], note: '§10.4: three, nesting included' },
  { p: '(.{2})*.*', rules: [], holes: ['nested_bounded_repetition', 'group_wrapped_wildcard'], note: '§10.4: a quantified inner atom is not that shape' },
  { p: '(.?)*.*', rules: [], holes: ['group_wrapped_wildcard'], note: '§10.4' },
  { p: '(.|\\s)*.*', rules: [], holes: ['group_wrapped_wildcard'], note: '§10.4: an alternation of broad atoms is not that shape' },
  { p: '(.).*', rules: [], note: 'an unquantified group is not broad' },
  { p: '(.*)*', rules: [2], note: 'rule 2, not a group-wrapped wildcard' },
  { p: '.{0,1000}.{0,1000}', rules: [], note: 'bounded: not broad' },
  { p: '.{2,}.*', rules: [3], note: '{n,} on . is broad' },
  { p: '.*{{ chat.x }}.*', rules: [], note: 'R2: the tag is one literal character between them' },
  { p: '.*{{// c }}.*', rules: [3], note: 'D-8: a comment tag is nothing, so the two are adjacent' },
  { p: '.*{{// c }}x.*', rules: [] },
  { p: '({{ chat.x }}+)+', rules: [2], note: 'R2: a quantified tag is a quantified character' },
  { p: '\\s*{{ chat.x }}x\\s*', rules: [] },
  // Rule 4: bounds.
  { p: 'a{1,1000000}', rules: [] },
  { p: 'a{1,1000001}', rules: [4] },
  { p: 'a{0,2000000}?', rules: [4] },
  { p: 'a{2000000}', rules: [4], note: 'R6: every number in a braced quantifier' },
  { p: 'a{1000001,}', rules: [4], note: 'R6' },
  { p: 'a{1000001,1000002}', rules: [4], note: 'R6' },
  { p: 'a{1000000}', rules: [] },
  { p: 'a{1000000,}', rules: [] },
  // Several rules at once.
  { p: '(.*)+' + R(1000), rules: [1, 2] },
  { p: '(a+)+.*.*b{1,9999999}', rules: [2, 3, 4] },
  // Tags: removed for the check, refused inside a class or as control tags.
  { p: '{{ chat.who }}: (.*)', rules: [] },
  { p: '\\{\\{.*\\}\\}', rules: [], note: 'escaped braces are not a tag' },
  { p: "{{ 'a}}b' }}x", rules: [], note: 'a string literal may hold }}' },
  { p: '[{{ chat.x }}]', rules: [], valid: false },
  { p: '[a-z{{x}}]+', rules: [], valid: false },
  { p: '{{#if x}}a{{/if}}', rules: [], valid: false },
  { p: 'a{{ x', rules: [], valid: false },
  { p: '{{// a comment }}abc', rules: [] },
  { p: '{{ chat.x }}+', rules: [], note: 'compiles with the value in place' },
  // Tags only where an atom may (§10.3, W2-26; judged by the u syntax, comment tags too: §10.3 rev 4, P3-16).
  { p: '(?<{{ chat.x }}>a)', rules: [], valid: false },
  { p: '\\k<{{ chat.x }}>(?<x>a)', rules: [], valid: false },
  { p: 'a{2,{{ chat.x }}}', rules: [], valid: false },
  { p: 'a{ {{ chat.x }} }', rules: [], valid: false, note: '§10.3: under u a lone { opens quantifier braces' },
  { p: '\\c{{ chat.x }}', rules: [], valid: false },
  { p: '\\x{{ chat.x }}', rules: [], valid: false },
  { p: '\\u{{ chat.x }}', rules: [], valid: false },
  { p: '\\p{L{{ chat.x }}}', flags: 'gu', rules: [], valid: false },
  { p: '(?{{ chat.x }}:a)', rules: [], valid: false },
  { p: 'a{2{{// c }}}', rules: [], valid: false, note: '§10.3: a comment tag too' },
  { p: '({{ chat.x }}?:a)', rules: [], note: 'the tag is the group\'s first atom' },
  { p: '(?<={{ chat.x }})a', rules: [] },
  { p: '\\x41{{ chat.x }}', rules: [], note: 'the escape is complete' },
  { p: 'a{2}{{ chat.x }}', rules: [] },
  { p: 'a{{{ chat.x }}}', rules: ['syntax'], note: '§7.1 rev 4 (P3-18): the leftmost {{ starts the tag; its expression fails in Logic, not here' },
  // Syntax and flags.
  { p: '(abc', rules: [], valid: false },
  { p: 'a**', rules: [], valid: false },
  { p: '\\p{Nope}', flags: 'gu', rules: [], valid: false },
  { p: 'abc', flags: 'gy', rules: [], valid: false },
  { p: 'abc', flags: 'gd', rules: [], valid: false },
  { p: 'abc', flags: 'gv', rules: [], valid: false },
  { p: 'abc', flags: 'gg', rules: [], valid: false },
  { p: 'abc', flags: 'gimsu', rules: [] },
  // R15: valid under the `u` flag (no Annex B forms) and nothing newer than ES2018.
  { p: 'a\\-b', rules: ['syntax'], note: 'identity escape of a non-syntax character' },
  { p: '[\\w\\-]+', rules: [], note: '\\- inside a class is valid under u' },
  { p: '\\/x\\{\\}', rules: [], note: 'escaped / and syntax characters are valid under u' },
  { p: 'a{', rules: ['syntax'], note: 'a lone brace' },
  { p: 'a]', rules: ['syntax'], note: 'a lone ]' },
  { p: '\\8', rules: ['syntax'], note: 'a decimal escape with no group' },
  { p: '\\c1', rules: ['syntax'] },
  { p: '(?i:a)b', rules: ['syntax'], note: 'modifier group (newer than ES2018)' },
  { p: '(?<x>a)|(?<x>b)', rules: ['syntax'], note: 'duplicate group names (newer than ES2018)' },
  { p: '(?<x>a)|(?<y>b)', rules: [] },
  { p: 'a{{ chat.x }}b', rules: [], note: 'the tag check uses the placeholder, so a find with tags can be u-valid' },
  { p: '\\-', kind: 'capture', flags: 'i', rules: ['syntax'], note: 'captures too' },
  // Captures: no tags (a `{{` is regex text), flags from imsu.
  { p: '\\[SET (\\w+)=(\\d+)\\]', kind: 'capture', flags: '', rules: [] },
  { p: '\\[SET (\\w+)=(\\d+)\\]', kind: 'capture', flags: 'i', rules: [] },
  { p: 'x', kind: 'capture', flags: 'g', rules: [], valid: false },
  { p: 'x', kind: 'capture', flags: 'imsu', rules: [] },
  { p: '{{x}}', kind: 'capture', flags: '', rules: ['syntax'], note: 'R15: literal braces compile without u but are not valid under u' },
  { p: '{{x}}', kind: 'capture', flags: 'u', rules: [], valid: false },
  // W2-29: `\p`, `\P`, `\u{…}` need `u` in the pattern's own flags (§10.4 rev 4: "only `\p`, `\P` and `\u{…}`"; was reading R3-8).
  { p: '\\p{L}+', rules: ['syntax'] },
  { p: '\\P{L}', rules: ['syntax'] },
  { p: '\\u{41}', rules: ['syntax'] },
  { p: '[\\p{L}]', rules: ['syntax'], note: 'inside a class too' },
  { p: '\\p{L}+', flags: 'gu', rules: [] },
  { p: '[\\p{L}\\u{41}]', flags: 'gu', rules: [] },
  { p: '\\u0041\\x41', rules: [], note: '§10.4: not in the list' },
  { p: '\\\\p{L}', rules: ['syntax'], note: 'an escaped backslash, then a lone brace (not valid under u)' },
  { p: '\\p{L}', kind: 'capture', flags: 'i', rules: ['syntax'] },
  { p: '\\p{L}', kind: 'capture', flags: 'iu', rules: [] },
  { p: '(\\w+)+:', kind: 'capture', flags: '', rules: [2] },
];

describe('portable profile (§10.4)', () => {
  test('the table has at least 80 patterns', () => {
    expect(TABLE.length).toBeGreaterThanOrEqual(80);
  });
  for (const row of TABLE) {
    const label = `${row.kind ?? 'transform'} /${row.p.length > 60 ? row.p.slice(0, 40) + '…' : row.p}/${row.flags ?? ''}${row.note ? ` — ${row.note}` : ''}`;
    test(label, () => {
      const opts: { flags?: string; kind?: PatternKind } = {};
      if (row.flags !== undefined) opts.flags = row.flags;
      if (row.kind !== undefined) opts.kind = row.kind;
      const r = checkPortable(row.p, opts);
      const valid = row.valid ?? true;
      expect({ valid: r.valid, flagErrors: r.flagErrors, tagErrors: r.tagErrors, syntaxError: r.syntaxError }).toMatchObject({ valid });
      expect([...new Set(r.reasons.map((x): number | string => x.rule))].sort()).toEqual(row.rules);
      expect(r.portable).toBe(valid && row.rules.length === 0);
      if (row.holes) for (const h of row.holes) expect(r.holes.map((x) => x.kind)).toContain(h);
      else expect(r.holes).toEqual([]);
    });
  }

  test('reasons carry offsets into the original pattern (each tag one character, R2)', () => {
    const r = checkPortable('{{ chat.x }}(a+)+');
    expect(r.reasons).toEqual([{ rule: 2, message: expect.any(String), offset: 12 }]);
    expect(r.ruleSource).toBe('x(a+)+');
    expect(r.length).toBe(6);
    const c = checkPortable('a{{// note }}.*.*');
    expect(c.ruleSource).toBe('a.*.*');
    expect(c.reasons).toEqual([{ rule: 3, message: expect.any(String), offset: 15 }]);
    // W2-29 reasons point at the backslash of the escape.
    expect(checkPortable('{{ chat.x }}a\\p{L}').reasons).toEqual([{ rule: 'syntax', message: expect.any(String), offset: 13 }]);
  });

  test('group count and named groups', () => {
    const r = checkPortable('(a)(?:b)(?<x>c)(?=d)(?<!e)(?<y>f)\\((g)[(]', { flags: 'g' });
    expect(r.groupCount).toBe(4);
    expect(r.namedGroups).toEqual(['x', 'y']);
    expect(r.broadWildcards).toBe(0);
  });

  test('syntax newer than ES2018 or invalid under u fails the profile, the pattern stays valid (R15)', () => {
    expect(checkPortable('(?i:a)b').newerSyntax).toHaveLength(1);
    expect(checkPortable('(?<x>a)|(?<x>b)').newerSyntax).toHaveLength(1);
    expect(checkPortable('(?<x>a)|(?<y>b)').newerSyntax).toEqual([]);
    const m = checkPortable('(?i:a)b');
    expect([m.valid, m.portable, m.reasons.map((x) => x.rule)]).toEqual([true, false, ['syntax']]);
    const b = checkPortable('a\\-b', { flags: 'g' });
    expect([b.valid, b.portable, b.uSyntaxError !== undefined, b.reasons.map((x) => x.rule)]).toEqual([true, false, true, ['syntax']]);
    // A pattern that does not compile at all is invalid, not a second `syntax` reason.
    const bad = checkPortable('(a');
    expect([bad.valid, bad.reasons]).toEqual([false, []]);
  });

  test('broad wildcard count', () => {
    expect(checkPortable('.*a\\s+b[^]*c').broadWildcards).toBe(3);
    expect(checkPortable('(.*)|(\\d+)').broadWildcards).toBe(2);
    // W2-32: a group-wrapped wildcard counts once (the inner atom is unquantified).
    expect(checkPortable('(.)*x(.)*').broadWildcards).toBe(2);
    expect(checkPortable('((.))*').broadWildcards).toBe(1);
    expect(checkPortable('(.{2})*').broadWildcards).toBe(0);
  });

  test('flag sets', () => {
    expect(checkFlags('g', 'transform')).toEqual([]);
    expect(checkFlags('', 'transform')).toEqual([]);
    expect(checkFlags('gimsu', 'transform')).toEqual([]);
    expect(checkFlags('imsu', 'capture')).toEqual([]);
    expect(checkFlags('g', 'capture')).toHaveLength(1);
    for (const f of ['y', 'd', 'v']) {
      expect(checkFlags(f, 'transform')).toHaveLength(1);
      expect(checkFlags(f, 'capture')).toHaveLength(1);
    }
    expect(checkFlags('x', 'transform')).toHaveLength(1);
    expect(checkFlags('ii', 'transform')).toHaveLength(1);
  });
});

describe('literal insertion (§10.3)', () => {
  test('the escape set is exactly ^ $ \\ . * + ? ( ) [ ] { } | /', () => {
    expect([...PATTERN_ESCAPE_SET].sort()).toEqual(['$', '(', ')', '*', '+', '.', '/', '?', '[', '\\', ']', '^', '{', '|', '}'].sort());
    expect(escapeForPattern('a.b')).toBe('a\\.b');
    expect(escapeForPattern('-#, &<>"\'`~=!:')).toBe('-#, &<>"\'`~=!:');
  });

  const nasty = ['', 'a.b', '$1', '(a+)+$', '[x]', '{{x}}', 'a|b', '/slash/', '\\d', '^start', 'end$', '😀', 'a\nb', '\uD800', '{2}', '(?<n>x)', '-', ']', '}', '?:', String.fromCharCode(...Array.from({ length: 128 }, (_, i) => i))];
  for (const flags of ['', 'u', 'i', 'iu']) {
    test(`every escaped value matches itself literally (flags "${flags}")`, () => {
      for (const v of nasty) {
        const re = new RegExp(`^${escapeForPattern(v)}$`, flags);
        expect(re.test(v)).toBe(true);
        expect(new RegExp(escapeForPattern(v), flags + 'g').source).toBeDefined();
      }
    });
  }

  test('inserted values never add groups or quantifiers: each is one non-capturing atom (rp-core reading)', () => {
    const scan = scanFindTags('(\\w+) said {{ chat.word }}+');
    expect(scan.errors).toEqual([]);
    const pat = buildFindPattern(scan, ['(a+)+']);
    expect(pat).toBe('(\\w+) said (?:\\(a\\+\\)\\+)+');
    const m = new RegExp(pat).exec('Mira said (a+)+(a+)+!');
    expect(m?.[0]).toBe('Mira said (a+)+(a+)+');
    expect(m?.length).toBe(2);
  });

  test('a digit value after a backreference stays a digit; an empty value before a quantifier compiles', () => {
    const back = buildFindPattern(scanFindTags('(a)\\1{{ chat.n }}'), ['0']);
    expect(back).toBe('(a)\\1(?:0)');
    expect('aa0 a\b'.replace(new RegExp(back, 'g'), '[X]')).toBe('[X] a\b');
    const empty = buildFindPattern(scanFindTags('x{{ chat.w }}+'), ['']);
    expect(empty).toBe('x(?:)+');
    expect(() => new RegExp(empty, 'u')).not.toThrow();
  });
});

describe('tag scanners', () => {
  test('find: tags, offsets, expressions', () => {
    const s = scanFindTags('a{{ chat.x }}b{{~ opt.y ~}}c');
    expect(s.tags.map((t) => [t.expr, t.start, t.end, t.exprOffset])).toEqual([
      ['chat.x', 1, 13, 4],
      ['opt.y', 14, 27, 18],
    ]);
    expect(s.parts.map((p) => (p.t === 'text' ? p.s : `<${p.tag.expr}>`)).join('')).toBe('a<chat.x>b<opt.y>c');
  });

  test('find: escapes and classes', () => {
    expect(scanFindTags('\\{{x}}').tags).toEqual([]);
    expect(scanFindTags('[\\]{{x}}]').errors.map((e) => e.check)).toEqual(['tag_in_class']);
    expect(scanFindTags('[]{{x}}').errors.map((e) => e.check)).toEqual([]);
    expect(scanFindTags('[\\]]{{x}}').tags.map((t) => t.expr)).toEqual(['x']);
    expect(scanFindTags('{{ }}').errors.map((e) => e.check)).toEqual(['empty_tag']);
    expect(scanFindTags('{{else}}').errors.map((e) => e.check)).toEqual(['control_tag']);
    expect(scanFindTags('{{#raw}}').errors.map((e) => e.check)).toEqual(['control_tag']);
    expect(scanFindTags('{{/if}}').errors.map((e) => e.check)).toEqual(['control_tag']);
    expect(scanFindTags('{{ "x }}').errors.map((e) => e.check)).toEqual(['unterminated_tag']);
    expect(scanFindTags("{{ len('}}') }}").tags.map((t) => t.expr)).toEqual(["len('}}')"]);
  });

  test('find: a tag stands only where an atom may (§10.3, W2-26; u syntax)', () => {
    const errs = (p: string) => scanFindTags(p).errors.map((e) => [e.check, e.offset]);
    // Group names and openers.
    expect(errs('(?<{{x}}>a)')).toEqual([['tag_in_group_name', 3]]);
    expect(errs('(?<a{{x}}>a)')).toEqual([['tag_in_group_name', 4]]);
    expect(errs('\\k<{{x}}>(?<x>a)')).toEqual([['tag_in_group_name', 3]]);
    expect(errs('(?{{x}}:a)')).toEqual([['tag_in_group', 2]]);
    expect(errs('(?i{{x}}:a)')).toEqual([['tag_in_group', 3]]);
    // Escapes before their u form is complete.
    expect(errs('\\c{{x}}')).toEqual([['tag_in_escape', 2]]);
    expect(errs('\\k{{x}}')).toEqual([['tag_in_escape', 2]]);
    expect(errs('\\x{{x}}')).toEqual([['tag_in_escape', 2]]);
    expect(errs('\\x4{{x}}')).toEqual([['tag_in_escape', 3]]);
    expect(errs('\\u{{x}}')).toEqual([['tag_in_escape', 2]]);
    expect(errs('\\u00{{x}}')).toEqual([['tag_in_escape', 4]]);
    expect(errs('\\u{{{x}}}')).toEqual([['tag_in_escape', 2]]);
    expect(errs('\\u{4{{x}}}')).toEqual([['tag_in_escape', 4]]);
    expect(errs('\\p{{{x}}}')).toEqual([['tag_in_escape', 2]]);
    expect(errs('\\P{L{{x}}}')).toEqual([['tag_in_escape', 4]]);
    // Quantifier braces: under u a `{` that does not start a tag opens them, up to the next `}`.
    expect(errs('a{2,{{x}}}')).toEqual([['tag_in_quantifier', 4]]);
    expect(errs('a{{{x}},5}')).toEqual([]); // §7.1: the leftmost {{ starts the tag `{{{x}}`
    expect(errs('a{ {{x}} }')).toEqual([['tag_in_quantifier', 3]]);
    expect(errs('a{2 {{x}}')).toEqual([['tag_in_quantifier', 4]]);
    // Comment tags fall under the rule too (§10.3).
    expect(errs('a{2{{// c }}}')).toEqual([['tag_in_quantifier', 3]]);
    expect(errs('[{{// c }}]')).toEqual([['tag_in_class', 1]]);
    expect(errs('(?<{{// c }}n>a)')).toEqual([['tag_in_group_name', 3]]);
    // One error per mistake, and scanning goes on after it.
    expect(errs('(?<{{x}}>a){{y}}[{{z}}]')).toEqual([['tag_in_group_name', 3], ['tag_in_class', 17]]);
    expect(scanFindTags('(?<{{x}}>a){{y}}').tags.map((t) => t.expr)).toEqual(['y']);
    expect(errs('\\x{{ "}}')).toEqual([['tag_in_escape', 2]]);
    // Atom positions: no error.
    for (const p of ['({{x}}?:a)', '(?<={{x}})', '(?<!{{x}})', '(?={{x}})', '(?!{{x}})', '(?:{{x}})', '(?<n>{{x}})', '\\1{{x}}', '\\0{{x}}', '\\{{{x}}', '\\x41{{x}}', '\\u0041{{x}}', '\\u{41}{{x}}', '\\p{L}{{x}}', '\\cA{{x}}', '\\k<n>{{x}}', 'a{2}{{x}}', 'a{2,}{{x}}', '{{x}}{2}', '[a]{{x}}', '\\b{{x}}', '(a)|{{x}}']) {
      expect([p, errs(p)]).toEqual([p, []]);
      expect([p, scanFindTags(p).tags.length]).toEqual([p, 1]);
    }
  });

  test('tagsAsCharacters replaces each output tag by one character, each comment by nothing, and keeps an origin map (D-8)', () => {
    const r = tagsAsCharacters('ab{{ x }}cd{{// c }}e');
    expect(r.text).toBe('abxcde');
    expect(r.origin).toEqual([0, 1, 2, 9, 10, 20, 21]);
  });

  test("comment tags end at the first }} even inside quotes (§7.1, N-10.3-1)", () => {
    const f = scanFindTags("a{{// '}}' }}b");
    expect(f.errors).toEqual([]);
    expect(f.tags.map((t) => [t.kind, t.raw])).toEqual([['comment', "{{// '}}"]]);
    expect(f.parts.map((p) => (p.t === 'text' ? p.s : '<c>')).join('')).toBe("a<c>' }}b");
    expect(scanFindTags('{{~ // x "}} y').tags.map((t) => t.raw)).toEqual(['{{~ // x "}}']);
    expect(parseReplaceTemplate("a{{// '}}' }}b").parts).toEqual([{ t: 'tpl', s: "a' }}b" }]);
    expect(parseReplaceTemplate('a{{~// "}}b').parts).toEqual([{ t: 'tpl', s: 'ab' }]);
    // An output tag still skips string literals.
    expect(parseReplaceTemplate("{{ len('}}') }}").parts).toEqual([{ t: 'expr', tag: expect.objectContaining({ expr: "len('}}')" }) }]);
    expect(findTagEnd("{{// '}}' }}", 0)).toBe(8);
    expect(findTagEnd("{{ '}}' }}", 0)).toBe(10);
  });

  test('replace: tpl, match, names, expressions', () => {
    const t = parseReplaceTemplate('<b>$1</b> {{match}}|{{ match }}|{{char}}|{{USER}}|<BOT>|<CHAR>|<USER>|{{ char }}|{{ opt.x }}');
    expect(t.errors).toEqual([]);
    expect(t.parts).toEqual([
      { t: 'tpl', s: '<b>$1</b> ' },
      { t: 'match' },
      { t: 'tpl', s: '|' },
      { t: 'match' },
      { t: 'tpl', s: '|' },
      { t: 'name', which: 'char', raw: '{{char}}' },
      { t: 'tpl', s: '|' },
      { t: 'name', which: 'user', raw: '{{USER}}' },
      { t: 'tpl', s: '|' },
      { t: 'name', which: 'char', raw: '<BOT>' },
      { t: 'tpl', s: '|' },
      { t: 'name', which: 'char', raw: '<CHAR>' },
      { t: 'tpl', s: '|' },
      { t: 'name', which: 'user', raw: '<USER>' },
      { t: 'tpl', s: '|' },
      { t: 'expr', tag: expect.objectContaining({ expr: 'char' }) },
      { t: 'tpl', s: '|' },
      { t: 'expr', tag: expect.objectContaining({ expr: 'opt.x' }) },
    ]);
  });

  test('replace: `$` keeps the token it starts', () => {
    expect(parseReplaceTemplate('$<USER>').parts).toEqual([{ t: 'tpl', s: '$<USER>' }]);
    expect(parseReplaceTemplate('$$<USER>').parts).toEqual([{ t: 'tpl', s: '$$' }, { t: 'name', which: 'user', raw: '<USER>' }]);
    expect(parseReplaceTemplate('${{char}}').parts).toEqual([{ t: 'tpl', s: '$' }, { t: 'name', which: 'char', raw: '{{char}}' }]);
    expect(parseReplaceTemplate('<bot>').parts).toEqual([{ t: 'tpl', s: '<bot>' }]);
    expect(parseReplaceTemplate('{{#if x}}y{{/if}}').errors.map((e) => e.check)).toEqual(['control_tag', 'control_tag']);
    expect(parseReplaceTemplate('{{// note }}x').parts).toEqual([{ t: 'tpl', s: 'x' }]);
  });
});

describe('matches() literal patterns follow the same profile (R1, R6, R15)', () => {
  test('isPortableMatchPattern (Logic runs patterns with u)', () => {
    expect(isPortableMatchPattern('a{1000000}')).toBe(true);
    expect(isPortableMatchPattern('a{1000001}')).toBe(false);
    expect(isPortableMatchPattern('(?:a+){2}')).toBe(false);
    expect(isPortableMatchPattern('(?:a+)?')).toBe(true);
    expect(isPortableMatchPattern('(?i:a)')).toBe(false);
    expect(isPortableMatchPattern('(?<x>a)|(?<x>b)')).toBe(false);
    // W2-32 reaches matches(): group-wrapped wildcards count.
    expect(isPortableMatchPattern('(.)*(.)*(.)*')).toBe(false);
    expect(isPortableMatchPattern('(.)*(.)*')).toBe(false);
    expect(isPortableMatchPattern('(.)*x(.)*')).toBe(true);
    // W2-29 does not: matches() always runs with u, its own flags (§7.5 rev 4: "checked as a pattern whose flags are `u`"; was R3-9).
    expect(isPortableMatchPattern('\\p{L}+\\u{41}')).toBe(true);
  });
});

describe('captures must be portable: the new checks reach load (R1, R6, R15)', () => {
  const loadCapture = (pattern: string) =>
    loadPreset({
      format: 'mors.preset',
      version: '0.1',
      id: 'test.captures',
      name: 'Captures',
      blocks: [{ id: 'history', source: { from: 'history' } }],
      variables: [{ name: 'mood', scope: 'chat', type: 'text', default: '' }],
      captures: [{ id: 'c', pattern, ops: [{ op: 'set', var: 'chat.mood', value: '$1' }] }],
    });
  for (const [pattern, rules] of [
    ['\\[MOOD: (\\w+)\\]', null],
    ['(\\w ){3}', null],
    ['(\\w+ ){3}', [2]],
    ['((?:\\w+ )+){2}', [2, 2]],
    ['(\\w){2000000}', [4]],
    ['\\[MOOD\\: (\\w+)\\]', ['syntax']],
    ['(?i:MOOD) (\\w+)', ['syntax']],
    ['\\[MOOD: (\\p{L}+)\\]', ['syntax'], 'W2-29: \\p without u in the own flags'],
    ['(.)*(.)*', [3], 'W2-32'],
  ] as ReadonlyArray<readonly [string, ReadonlyArray<number | string> | null, string?]>) {
    test(`/${pattern}/ → ${rules ? JSON.stringify(rules) : 'portable'}`, () => {
      const r = loadCapture(pattern);
      if (r.status !== 'loaded') throw new Error(r.status);
      const bad = r.diagnostics.filter((d) => (d.data as { check?: string } | undefined)?.check === 'capture_not_portable');
      if (rules === null) expect(bad).toEqual([]);
      else {
        expect(bad.map((d) => [d.code, d.level, d.id, d.path, (d.data as { rules: unknown }).rules])).toEqual([['preset.invalid', 'error', 'c', '/captures/0/pattern', rules]]);
        expect(r.loaded.invalid.captures.has(0)).toBe(true);
      }
    });
  }
});
