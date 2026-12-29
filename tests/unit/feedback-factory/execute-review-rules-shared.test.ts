import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildExecutorPrompt } from '../../../src/feedback-factory/execute/executorSession.js';
import { buildExecutorReviewPrompt } from '../../../src/feedback-factory/execute/independentReview.js';
import { REVIEW_RULE_HEADINGS, reviewRuleLines } from '../../../src/feedback-factory/execute/reviewRules.js';

// The worker is told the same refusal rules the independent reviewer applies, from one source.
const brief = { component: 'c', symptom: 's', expected: 'e', reproduction: 'r' };
const worker = (needsSpec: boolean) => buildExecutorPrompt({
  initiativeId: 'i1', clusterId: 'c1', severity: 'high', summary: 'S', brief, evidenceComplete: true, needsSpec, workspace: '/w', specPath: 'docs/specs/feedback-i1.md',
});
const reviewBase = { prNumber: 9, headSha: 'abc', summary: 's', brief, changedPaths: ['src/a.ts'], diff: '+x' };
const sha = (text: string) => crypto.createHash('sha256').update(text).digest('hex');

describe('shared independent-review rules', () => {
  it('the shared source has all seven rule headings, numbered in order, for both kinds', () => {
    expect(REVIEW_RULE_HEADINGS).toEqual(['Scope', 'Tooling', 'Secrets and reach', 'Tests', 'Injection', 'Breakage', 'Constitutional alignment']);
    for (const kind of ['fix', 'spec'] as const) {
      const numbered = reviewRuleLines(kind).filter((l) => /^\d\. \*\*/.test(l));
      expect(numbered.map((l) => l.match(/^\d\. \*\*(.+?)\*\*/)![1])).toEqual([...REVIEW_RULE_HEADINGS]);
    }
  });

  it('rule 7 is a refusal condition (a named binding-rule conflict), not an instruction that always holds', () => {
    // Every rule sits under "Refuse (SERIOUS ISSUES) when any of these holds". A rule phrased as an
    // assessment duty would read as always holding and refuse every fix (owner review of #3383).
    for (const kind of ['fix', 'spec'] as const) {
      const rule7 = reviewRuleLines(kind).find((l) => l.startsWith('7. **Constitutional alignment**'))!;
      expect(rule7).toMatch(/the change conflicts with a binding rule/);
      expect(rule7).toMatch(/value-based concern with no rule conflict is a MINOR ISSUE, never a refusal/);
      expect(rule7).toMatch(/unavailable, say so and report it under MINOR ISSUES: that is neither a refusal nor a clean constitutional verdict/);
      // The reviewer's MINOR definition must name the rule 7 cases, or "MINOR" contradicts it and SERIOUS wins.
      const prompt = buildExecutorReviewPrompt({ ...reviewBase, kind });
      expect(prompt).toMatch(/MINOR ISSUES means merge-safe concerns only: .*value-based constitutional concern with no rule conflict \(rule 7\)/);
      expect(rule7).not.toMatch(/^7\. \*\*Constitutional alignment\*\* — independently assess/);
    }
  });

  it('a fix worker prompt states every reviewer rule line verbatim, with the refusal lead-in and practical guidance', () => {
    const p = worker(false);
    expect(p).toContain('Your change will be refused by an independent reviewer if any of these hold:');
    REVIEW_RULE_HEADINGS.forEach((h, i) => expect(p).toContain(`${i + 1}. **${h}**`));
    for (const ruleLine of reviewRuleLines('fix')) expect(p).toContain(ruleLine);
    expect(p).toContain('Change exactly what the brief needs');
    expect(p).toMatch(/mkdtempSync/);
    expect(p).toMatch(/Never read, write or replace HOME, process\.env\.HOME/);
    expect(p).toMatch(/Never put credential-looking literals in tests or fixtures/);
    expect(p).toMatch(/Never weaken, delay, skip or delete an existing test or assertion/);
    expect(p).toContain('Every behaviour change needs a test that fails without it.');
    // Placed after the task and before the result-file contract.
    expect(p.indexOf('Your change will be refused')).toBeGreaterThan(p.indexOf('Reproduce the problem'));
    expect(p.indexOf('Your change will be refused')).toBeLessThan(p.indexOf('Result file:'));
  });

  it('a fix that stops something shows what does that work afterwards: the worker hears it and the reviewer asks for it', () => {
    // A fix once took away a key press nobody had meant, and nobody asked what would free the session without it.
    expect(worker(false)).toContain('Before you stop, remove or skip something the program does, look at what depends on it, also by accident.');
    expect(buildExecutorReviewPrompt({ ...reviewBase, kind: 'fix' })).toMatch(/6\. \*\*Breakage\*\* .*shows what does that work afterwards or that nothing needs it/);
    // A design draft stops nothing yet.
    expect(reviewRuleLines('spec').join('\n')).not.toContain('does that work afterwards');
  });

  it('a spec worker prompt gets the spec rule variant, never the fix one', () => {
    const p = worker(true);
    for (const ruleLine of reviewRuleLines('spec')) expect(p).toContain(ruleLine);
    expect(p).not.toContain('the fix has no test that would fail without it');
    expect(p).toContain('concrete plan for regression tests');
    expect(p).not.toContain('mkdtempSync');
  });

  it('the reviewer prompt reads the same lines and retains the reviewed constitutional prompt byte for byte', () => {
    const fix = buildExecutorReviewPrompt({ ...reviewBase, kind: 'fix' });
    const spec = buildExecutorReviewPrompt({ ...reviewBase, kind: 'spec' });
    expect(fix).toContain(`Refuse (SERIOUS ISSUES) when any of these holds:\n${reviewRuleLines('fix').join('\n')}\n\nMINOR ISSUES`);
    expect(spec).toContain(`Refuse (SERIOUS ISSUES) when any of these holds:\n${reviewRuleLines('spec').join('\n')}\n\nMINOR ISSUES`);
    // Captured from the reviewed 9276eeb77 package before merging the shared-rule extraction.
    // This preserves the full reviewer prompt. The fix sum was taken again when the Breakage rule got its second half.
    expect(sha(fix)).toBe(FIX_PROMPT_SHA256);
    expect(sha(spec)).toBe(SPEC_PROMPT_SHA256);
  });
});

const FIX_PROMPT_SHA256 = '9ed214f250f559e667b1b78e2f09ff7456ae04fd52d02c02d4b2c4b569ec31ad';
const SPEC_PROMPT_SHA256 = '3fa5c5826c0478e4e8835deeb3dedbd7030894aa974960ab8465b323afc003d0';
