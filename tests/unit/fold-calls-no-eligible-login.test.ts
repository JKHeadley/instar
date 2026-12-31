/**
 * Unit — the fold's call sites under a login refusal (docs/specs/internal-call-pool-login.md
 * §2.2): each marks its call with its kind, maps NoEligibleLoginError to no-judge with the reason,
 * and keeps every other failure exactly as before. The shadow-log row keeps the reason as a code.
 */
import { describe, it, expect } from 'vitest';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';
import { NoEligibleLoginError, foldCallKind, NO_ELIGIBLE_REASONS, type NoEligibleReason } from '../../src/core/internalCallLogin.js';
import { auditHandoff } from '../../src/monitoring/foldAudit.js';
import { generateProbeQuestions } from '../../src/monitoring/foldProbe.js';
import { gradeAnswer, applyGradeRules, settleQuestions } from '../../src/monitoring/foldGrade.js';
import { codesOnly } from '../../src/monitoring/foldShadowLog.js';
import { foldHandoff as h, foldItems as items, foldMaterial, foldGradeInput as gradeInput, foldQuestion } from '../helpers/foldCallFixtures.js';

const none = { contested: [], unmentioned: [] };
const material = foldMaterial();

function refusing(reason: NoEligibleReason, seen: IntelligenceOptions[]): IntelligenceProvider {
  return { evaluate: async (_p: string, o?: IntelligenceOptions) => { if (o) seen.push(o); throw new NoEligibleLoginError(reason); } } as unknown as IntelligenceProvider;
}
function failing(seen: IntelligenceOptions[]): IntelligenceProvider {
  return { evaluate: async (_p: string, o?: IntelligenceOptions) => { if (o) seen.push(o); throw new Error('boom'); } } as unknown as IntelligenceProvider;
}

describe('FoldAudit', () => {
  it('marks its call as audit and maps a refusal to no-judge with the reason', async () => {
    const seen: IntelligenceOptions[] = [];
    const out = await auditHandoff({ intelligence: refusing('all-cooling-down', seen) }, { handoff: h, anchorText: 'a', ledgerText: 'l', check: none });
    expect(out).toEqual({ status: 'no-judge', reason: 'all-cooling-down' });
    expect(foldCallKind(seen[0])).toBe('audit');
  });
  it('any other failure is still invalid', async () => {
    const out = await auditHandoff({ intelligence: failing([]) }, { handoff: h, anchorText: 'a', ledgerText: 'l', check: none });
    expect(out.status).toBe('invalid');
  });
});

describe('FoldProbe (question generation)', () => {
  it('marks its call as probe and maps a first-ask refusal to no-judge with zero calls', async () => {
    const seen: IntelligenceOptions[] = [];
    const out = await generateProbeQuestions({ intelligence: refusing('no-usable-account', seen) }, material, items, { foldId: 'f1' });
    expect(out).toEqual({ status: 'no-judge', calls: 0, reason: 'no-usable-account' });
    expect(foldCallKind(seen[0])).toBe('probe');
  });
  it('any other failure is still error', async () => {
    const out = await generateProbeQuestions({ intelligence: failing([]) }, material, items, { foldId: 'f1' });
    expect(out.status).toBe('error');
  });
});

describe('FoldProbe (the check before the quiz)', () => {
  const all = [{ question: foldQuestion, evidence: 'Never cut an operator quote.' }];
  it('marks its call as probe, maps a refusal to no-judge with the reason, and any other failure to error', async () => {
    const seen: IntelligenceOptions[] = [];
    expect(await settleQuestions({ intelligence: refusing('all-cooling-down', seen) }, all)).toEqual({ status: 'no-judge', calls: 0, reason: 'all-cooling-down' });
    expect(foldCallKind(seen[0])).toBe('probe');
    expect(await settleQuestions({ intelligence: failing([]) }, all)).toEqual({ status: 'error', calls: 1 });
  });
});

describe('FoldGrade', () => {
  it('marks its call as grade and a refusal is ungraded as no-judge, never a pass', async () => {
    const seen: IntelligenceOptions[] = [];
    const out = await gradeAnswer({ intelligence: refusing('mac-locked', seen) }, gradeInput());
    expect(out.final).toBe('ungraded');
    expect(out.modelGrade).toBe('no-judge');
    expect(foldCallKind(seen[0])).toBe('grade');
    expect(out).toEqual(applyGradeRules(gradeInput(), 'no-judge'));
  });
  it('any other failure is still invalid (ungraded)', async () => {
    const out = await gradeAnswer({ intelligence: failing([]) }, gradeInput());
    expect(out.modelGrade).toBe('invalid');
  });
});

describe('shadow-log row', () => {
  it('keeps every refusal reason as a sub-code of no-judge', () => {
    for (const reason of NO_ELIGIBLE_REASONS) {
      const row = codesOnly({ outcome: 'aborted', reason: `no-judge: ${reason}` } as never);
      expect(row.reason).toBe(`no-judge: ${reason}`);
    }
  });
});
