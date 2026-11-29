import { describe, it, expect } from 'vitest';
import { checkRecreateApproval } from '../../src/server/GraphOwnerRecreateApprovalCheck.js';
import { HASH, REQ, manifest, setup } from './helpers/recreateApprovalFixture.js';

describe('graph-owner-groups-recreate stored approval re-verification', () => {
  it('a genuine stored approval re-verifies and yields the hold input', () => {
    expect(checkRecreateApproval(manifest, HASH, setup())).toEqual({ ok: true, approval: { manifestHash: HASH, creatorMachineId: manifest.creatorMachineId, memberIds: [manifest.creatorMachineId], verified: true } });
  });
  it.each([
    ['a missing approval', () => checkRecreateApproval(manifest, 'e'.repeat(64), setup()), 'recreate-approval-missing'],
    ['an expired approval', () => checkRecreateApproval(manifest, HASH, setup({ expiresAt: '2026-11-29T12:00:00Z' })), 'recreate-approval-expired'],
    ['a signed line for another manifest', () => checkRecreateApproval(manifest, HASH, setup({ line: `approve-widening ${REQ} ${'d'.repeat(64)}` })), 'recreate-approval-line-mismatch'],
    ['a signature over something else', () => checkRecreateApproval(manifest, HASH, setup({ tamperSig: true })), 'recreate-approval-signature-invalid'],
    ['an acceptance that changed since', () => checkRecreateApproval(manifest, HASH, setup({ acceptanceId: 'acc-2' })), 'recreate-approval-acceptance-changed'],
    ['a presence key that changed since', () => checkRecreateApproval(manifest, HASH, setup({ keyChanged: true })), 'recreate-approval-key-changed'],
    ['a phone no longer on the allowlist', () => checkRecreateApproval(manifest, HASH, setup({ approvedVia: 'dashboard-pin' })), 'recreate-approver-paired-by-disallowed-path'],
  ])('refuses %s', (_label, run, reason) => {
    expect(run()).toEqual({ ok: false, reason });
  });
});
