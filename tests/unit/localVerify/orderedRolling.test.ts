import { it, expect } from 'vitest';
import { classifySolo, rollingDecision, rollingWindow } from '../../../src/localVerify/orderedRolling.js';
import type { QueueEntry } from '../../../src/localVerify/LocalVerifyService.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { RemoteMarker } from '../../../src/localVerify/peer.js';

const atFront = { atFront: true, invalid: false, retired: false, helperExited: false,
  helperResult: 'unknown' as const, independentEligible: false, takeoverRequired: false };
it('keeps a single owner while the leader catches the helper', () => {
  expect(rollingDecision(atFront)).toBe('wait');
  expect(rollingDecision({ ...atFront, independentEligible: true })).toBe('independent');
  expect(rollingDecision({ ...atFront, atFront: false, helperResult: 'passed', helperExited: true })).toBe('advance');
  expect(rollingDecision({ ...atFront, helperResult: 'passed' })).toBe('wait');
  expect(rollingDecision({ ...atFront, helperResult: 'passed', helperExited: true })).toBe('prove');
});
it('retirement defeats late success, and a solo retry waits for confirmed exit', () => {
  expect(rollingDecision({ ...atFront, takeoverRequired: true })).toBe('retire');
  expect(rollingDecision({ ...atFront, invalid: true, helperResult: 'failed' })).toBe('retire');
  const retired = { ...atFront, retired: true, helperResult: 'passed' as const };
  expect(rollingDecision(retired)).toBe('await-exit');
  expect(rollingDecision({ ...retired, helperExited: true })).toBe('solo');
});
const sha = (n: number) => String(n).repeat(40);
const entry = (pr: number) => ({ pr, headSha: sha(pr), baseSha: sha(9), baseRefName: 'main' } as QueueEntry);
it('pins consecutive ordinary heads and refuses to skip or replace an intermediate', () => {
  const marker = { state: 'accepted', dispatched: entry(1) } as unknown as RemoteMarker;
  const q = [entry(2), entry(3), entry(4)];
  for (const n of [1, 2, 3]) expect(rollingWindow(marker, q, n)).toEqual(q.slice(0, n));
  for (const n of [0, 4]) expect(rollingWindow(marker, q, n)).toBeNull();
  for (const e of [entry(1), entry(2), { ...entry(3), baseSha: sha(8) }, { ...entry(3), explicitRerun: true as const }])
    expect(rollingWindow(marker, [q[0], e, q[2]], 3)).toBeNull();
});
it('keeps unmatched failures out of the reproduction count', () => {
  const red = { repo: 'local', pr: 2, headSha: sha(2), outcome: 'failure', mergeTree: sha(3),
    verifierVersion: 'v', policyHash: 'p', attempt: { id: 'one' }, failedFiles: ['a', 'b'] } as LocalVerifyRecord;
  const repeat = { ...red, attempt: { id: 'two' } } as LocalVerifyRecord;
  expect(classifySolo(red, red)).toBe('unknown');
  expect(classifySolo(red, { ...repeat, attempt: undefined })).toBe('unknown');
  expect(classifySolo(red, { ...repeat, outcome: 'success' })).toBe('clean-repeat');
  expect(classifySolo(red, { ...repeat, failedFiles: ['b', 'a'] })).toBe('same-failed-files');
  expect(classifySolo(red, { ...repeat, failedFiles: ['a'] })).toBe('different-failed-files');
  expect(classifySolo(red, { ...repeat, rerunCutOff: ['a'] })).toBe('unknown');
  for (const delta of [{ verifierVersion: 'w' }, { policyHash: 'q' }, { headSha: sha(4) }, { mergeTree: sha(5) }])
    expect(classifySolo(red, { ...repeat, ...delta })).toBe('changed-inputs');
});
