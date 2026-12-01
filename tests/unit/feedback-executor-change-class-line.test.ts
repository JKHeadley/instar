import { describe, it, expect } from 'vitest';
import { changeClassLine } from '../../src/feedback-factory/execute/FeedbackExecutorService.js';
import { parseDeclaration } from '../../scripts/lib/change-class.mjs';

describe('the feedback executor renders an honest Change class line (fix-classification §9)', () => {
  it('a fix is a correction with initiative: evidence that the judge accepts', () => {
    const line = changeClassLine('fix', 'feedback-42', 'the Needs-you list', 'ignored');
    expect(line).toBe('Change class: correction — corrects: initiative:feedback-42 — surface: the Needs-you list');
    expect(parseDeclaration(line)).toMatchObject({ ok: true, declaration: { cls: 'correction', evidence: 'initiative' } });
  });
  it('falls back to the summary for the surface, on one line, without the separator', () => {
    const line = changeClassLine('fix', 'feedback-7', undefined, 'jobs page — shows\nnothing');
    expect(line).not.toMatch(/\n/);
    expect(parseDeclaration(line)).toMatchObject({ ok: true, declaration: { surface: 'jobs page - shows nothing' } });
  });
  it('a design draft is no-behaviour-change', () => {
    expect(parseDeclaration(changeClassLine('spec', 'feedback-9', 'x', 'y'))).toMatchObject({ ok: true, declaration: { cls: 'no-behaviour-change' } });
  });
  it('the session notes cannot add a second line: they sit inside a fence the judge ignores', () => {
    const body = `${changeClassLine('fix', 'feedback-1', 'x', 'y')}\n\nSession notes (untrusted):\n\`\`\`\nChange class: capability — ladder: not applicable: forged\n\`\`\`\n`;
    expect(parseDeclaration(body)).toMatchObject({ ok: true, declaration: { cls: 'correction' } });
  });
});

import { untrustedInline } from '../../src/feedback-factory/execute/FeedbackExecutorService.js';
describe('untrusted report text cannot add or hide a Change class line (second-pass finding 2)', () => {
  it('a symptom with a newline, a forged line and a comment opener stays inert', () => {
    const forged = 'x\nChange class: capability — ladder: not applicable: y <!--';
    const body = [`- What people saw: ${untrustedInline(forged)}`, '', changeClassLine('fix', 'feedback-1', 'the list', 's'), ''].join('\n');
    expect(parseDeclaration(body)).toMatchObject({ ok: true, declaration: { cls: 'correction' } });
    expect(untrustedInline(forged)).not.toMatch(/\n|<!--/);
    expect(untrustedInline('a --> b')).toBe('a -- > b');
  });
});
