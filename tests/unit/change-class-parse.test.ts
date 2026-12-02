import { describe, it, expect } from 'vitest';
import {
  parseDeclaration, evidenceForm, parseRoutes, registryMarkerPresent, visibleLines, INTERNAL_TOOL_MARKER,
} from '../../scripts/lib/change-class.mjs';

const body = (line: string, extra = '') => `## Summary\n\nSome words.\n\n${line}\n${extra}`;

describe('parseDeclaration: the three line forms (spec §1)', () => {
  it('accepts a correction with evidence and a surface', () => {
    const r = parseDeclaration(body('Change class: correction — corrects: fb-a1b2 — surface: the Needs-you list'), { prNumber: 9 });
    expect(r).toMatchObject({ ok: true, declaration: { cls: 'correction', corrects: 'fb-a1b2', surface: 'the Needs-you list', internal: false } });
  });
  it('accepts a capability with one dark: route and with several', () => {
    expect(parseDeclaration(body('Change class: capability — ladder: dark: foo.enabled'))).toMatchObject({ ok: true, declaration: { cls: 'capability', routes: [{ kind: 'dark', key: 'foo.enabled' }] } });
    const two = parseDeclaration(body('Change class: capability — ladder: dark: a.on; dark: b.on'));
    expect(two.ok && two.declaration.routes.map((r: { key: string }) => r.key)).toEqual(['a.on', 'b.on']);
  });
  it('accepts entry: and not applicable: routes', () => {
    expect(parseDeclaration(body('Change class: capability — ladder: entry: needs-you-gate'))).toMatchObject({ ok: true });
    expect(parseDeclaration(body('Change class: capability — ladder: not applicable: dev-process gate with no fleet runtime'))).toMatchObject({ ok: true });
  });
  it('accepts no-behaviour-change with a reason and refuses it without one', () => {
    expect(parseDeclaration(body('Change class: no-behaviour-change — rename only'))).toMatchObject({ ok: true, declaration: { cls: 'no-behaviour-change' } });
    expect(parseDeclaration(body('Change class: no-behaviour-change'))).toMatchObject({ ok: false, refusal: { kind: 'policy' } });
  });
  it('refuses an unknown class, a correction missing its parts, and an empty surface', () => {
    expect(parseDeclaration(body('Change class: fix — corrects: fb-1 — surface: x')).ok).toBe(false);
    expect(parseDeclaration(body('Change class: correction — surface: x')).ok).toBe(false);
    expect(parseDeclaration(body('Change class: correction — corrects: fb-1 — surface: ')).ok).toBe(false);
  });
  it('refuses zero lines and two lines', () => {
    expect(parseDeclaration('no line here')).toMatchObject({ ok: false, refusal: { reason: expect.stringMatching(/no Change class/) } });
    const twice = body('Change class: no-behaviour-change — a', 'Change class: no-behaviour-change — b');
    expect(parseDeclaration(twice)).toMatchObject({ ok: false, refusal: { reason: expect.stringMatching(/more than one/) } });
  });
  it('ignores a line inside a code block or a comment, so one only there is refused', () => {
    const fenced = '```\nChange class: no-behaviour-change — x\n```\n';
    expect(parseDeclaration(fenced).ok).toBe(false);
    const commented = '<!--\nChange class: no-behaviour-change — x\n-->\n';
    expect(parseDeclaration(commented).ok).toBe(false);
    const real = `${fenced}\nChange class: no-behaviour-change — real\n`;
    expect(parseDeclaration(real)).toMatchObject({ ok: true, declaration: { reason: 'real' } });
  });
  it('refuses surface: internal: until the registry authorises it, then accepts it', () => {
    const line = body('Change class: correction — corrects: CMT-2387 — surface: internal: safe-merge');
    expect(parseDeclaration(line)).toMatchObject({ ok: false, refusal: { reason: expect.stringMatching(/not yet authorised/) } });
    expect(parseDeclaration(line, { internalAuthorised: true })).toMatchObject({ ok: true, declaration: { internal: true } });
  });
});

describe('evidenceForm (spec §7)', () => {
  it.each([
    'fb-abc123', 'FB-ABC123', 'topic:141385#150828', 'app:3f2a9c1e-1111#4', 'slack:C0123#1700000000.0001',
    'WC-12', 'CMT-2387', 'initiative:feedback-42',
    'https://github.com/JKHeadley/instar/issues/12', 'https://github.com/jkheadley/INSTAR-2/pull/7',
    'https://github.com/JKHeadley/instar/actions/runs/123456',
  ])('accepts %s', (ref) => { expect(evidenceForm(ref, { prNumber: 999 }).ok).toBe(true); });
  it('accepts observed: with an advisory', () => {
    expect(evidenceForm('observed: the list showed nothing')).toMatchObject({ ok: true, advisory: expect.any(String) });
  });
  it.each([
    ['this PR itself', 'https://github.com/JKHeadley/instar/pull/999'],
    ['this PR as an issue URL', 'https://github.com/JKHeadley/instar/issues/999'],
    ['another repository', 'https://github.com/someone/else/issues/1'],
    ['free text', 'it was broken'],
    ['empty', ''],
  ])('refuses %s', (_label, ref) => { expect(evidenceForm(ref, { prNumber: 999 }).ok).toBe(false); });
});

describe('parseRoutes (spec §5)', () => {
  it('refuses a duplicated dark: key, a mix with entry:, and an unknown route', () => {
    expect(parseRoutes('dark: a; dark: a').ok).toBe(false);
    expect(parseRoutes('dark: a; entry: b').ok).toBe(false);
    expect(parseRoutes('flag: a').ok).toBe(false);
    expect(parseRoutes('').ok).toBe(false);
  });
});

describe('registryMarkerPresent (spec §1, fix 5)', () => {
  const article = (inside: string, after = '') =>
    `# Registry\n\n## Shipping\n\n### User-Facing Fixes Ship Live\n\nThe exception.\n\n${inside}\n\n### Maturation Path\n\n${after}\n`;
  it('accepts the exact whole line inside the article section', () => {
    expect(registryMarkerPresent(article(INTERNAL_TOOL_MARKER))).toBe(true);
  });
  it.each([
    ['quoted in prose', `The line "${INTERNAL_TOOL_MARKER}" is what authorises it.`],
    ['as a blockquote', `> ${INTERNAL_TOOL_MARKER}`],
    ['as a list item', `- ${INTERNAL_TOOL_MARKER}`],
    ['with trailing space', `${INTERNAL_TOOL_MARKER} `],
    ['with a different spelling', 'Internal-tool corrections: authorized'],
    ['inside a backtick fence', '```\n' + INTERNAL_TOOL_MARKER + '\n```'],
    ['inside an unterminated tilde fence', '~~~\n' + INTERNAL_TOOL_MARKER],
    ['inside a one-line comment', `<!-- ${INTERNAL_TOOL_MARKER} -->`],
    ['inside a multi-line comment', `<!--\n${INTERNAL_TOOL_MARKER}\n-->`],
    ['as indented code', `    ${INTERNAL_TOOL_MARKER}`],
  ])('refuses the marker %s', (_label, inside) => {
    expect(registryMarkerPresent(article(inside))).toBe(false);
  });
  it('refuses the marker in another article only', () => {
    expect(registryMarkerPresent(article('Nothing here.', INTERNAL_TOOL_MARKER))).toBe(false);
  });
  it('refuses a CRLF line (the closed direction) and a registry without the article', () => {
    expect(registryMarkerPresent(article(INTERNAL_TOOL_MARKER).replace(/\n/g, '\r\n'))).toBe(false);
    expect(registryMarkerPresent(`# Registry\n\n${INTERNAL_TOOL_MARKER}\n`)).toBe(false);
  });
});

describe('visibleLines', () => {
  it('drops fenced, commented and indented-code lines and keeps prose', () => {
    const t = 'a\n```\nb\n```\nc <!-- d --> e\n<!--\nf\n-->\n\n    g\nh';
    expect(visibleLines(t).map((l: { text: string }) => l.text.trim())).toEqual(['a', 'c  e', 'h']);
  });
});

import { artifactChangeClassLine } from '../../scripts/lib/change-class.mjs';
describe('artifactChangeClassLine', () => {
  it('reads the field, with or without backticks or the prefix, and ignores the placeholder', () => {
    expect(artifactChangeClassLine('x\n**Change class:** `Change class: no-behaviour-change — a`\n')).toBe('Change class: no-behaviour-change — a');
    expect(artifactChangeClassLine('**Change class:** no-behaviour-change — a')).toBe('Change class: no-behaviour-change — a');
    expect(artifactChangeClassLine('**Change class:** `[the exact line]`')).toBeNull();
    expect(artifactChangeClassLine('no field')).toBeNull();
  });
});
