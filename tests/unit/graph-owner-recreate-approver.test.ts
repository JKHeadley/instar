import { describe, it, expect } from 'vitest';
import { recreateApproverVerdict, RECREATE_APPROVED_VIA_ALLOWLIST, type RecreateApproverDeps } from '../../src/core/trustJourney/recreateApprover.js';
import type { DeviceAcceptanceRecord, DeviceApprovalRecord } from '../../src/core/trustJourney/TrustJourneyStore.js';

type Dev = { deviceKind: 'phone' | 'computer'; approvedVia?: string | null; active?: boolean };
function world(devices: Record<string, Dev>, acceptances: DeviceAcceptanceRecord[], approvals: DeviceApprovalRecord[] = []): RecreateApproverDeps {
  return {
    device: (id) => devices[id] ? { deviceId: id, name: id, active: devices[id].active ?? true, keyFingerprint: 'fp', presenceKeyHash: 'pk', deviceKind: devices[id].deviceKind, localInstall: false, approvedVia: devices[id].approvedVia ?? null } : null,
    currentAcceptance: (id) => acceptances.filter(a => a.deviceId === id && !a.withdrawnAt).at(-1) ?? null,
    acceptanceHistory: () => acceptances.map(a => ({ ...a, withdrawn: !!a.withdrawnAt })),
    deviceApproval: (id) => approvals.find(a => a.approvalId === id) ?? null,
  };
}
const acc = (acceptanceId: string, deviceId: string, via: DeviceAcceptanceRecord['via'], approvalId?: string, withdrawnAt?: string): DeviceAcceptanceRecord =>
  ({ acceptanceId, principal: 'owner', deviceId, keyFingerprint: 'fp', presenceKeyHash: 'pk', keyPolicy: 'biometryCurrentSet', disclosureHash: 'd', via, ...(approvalId ? { approvalId } : {}), acceptedAt: '2026-11-01T00:00:00Z', ...(withdrawnAt ? { withdrawnAt } : {}) });
const appr = (approvalId: string, approverDeviceId: string, approverAcceptanceId: string, deviceId: string): DeviceApprovalRecord =>
  ({ approvalId, approverDeviceId, approverAcceptanceId, deviceId, keyFingerprint: 'fp', disclosureHash: 'd', expiresAt: '2027-01-01T00:00:00Z', at: '2026-11-01T00:00:00Z' });

describe('graph-owner-groups-recreate approver rules (phone, allowlist, rooted in a phone)', () => {
  it('the allowlist is exactly owner-phone and telegram-dm', () => {
    expect([...RECREATE_APPROVED_VIA_ALLOWLIST]).toEqual(['owner-phone', 'telegram-dm']);
  });
  it('accepts a phone paired by telegram-dm whose acceptance is local-install on itself', () => {
    expect(recreateApproverVerdict('p1', world({ p1: { deviceKind: 'phone', approvedVia: 'telegram-dm' } }, [acc('a1', 'p1', 'local-install')]))).toEqual({ ok: true });
  });
  it('accepts a phone accepted by another phone, rooted in a phone', () => {
    const w = world({ p1: { deviceKind: 'phone', approvedVia: 'telegram-dm' }, p2: { deviceKind: 'phone', approvedVia: 'owner-phone' } },
      [acc('a1', 'p1', 'local-install'), acc('a2', 'p2', 'accept-device', 'x1')], [appr('x1', 'p1', 'a1', 'p2')]);
    expect(recreateApproverVerdict('p2', w)).toEqual({ ok: true });
  });
  it.each(['dashboard-pin', 'owner-agent', 'local-install', 'at-computer', 'person-phone', 'team-invite', null])('refuses a phone paired by %s', (via) => {
    expect(recreateApproverVerdict('p1', world({ p1: { deviceKind: 'phone', approvedVia: via } }, [acc('a1', 'p1', 'local-install')]))).toEqual({ ok: false, reason: 'recreate-approver-paired-by-disallowed-path' });
  });
  it('refuses a chain rooted in a phone that was paired by PIN (every phone in the chain needs an allowed pairing path)', () => {
    const w = world({ p1: { deviceKind: 'phone', approvedVia: 'dashboard-pin' }, p2: { deviceKind: 'phone', approvedVia: 'owner-phone' } },
      [acc('a1', 'p1', 'local-install'), acc('a2', 'p2', 'accept-device', 'x1')], [appr('x1', 'p1', 'a1', 'p2')]);
    expect(recreateApproverVerdict('p2', w)).toEqual({ ok: false, reason: 'recreate-approver-not-rooted-in-phone' });
  });
  it('refuses a recorded computer, even one approved by an allowed path', () => {
    expect(recreateApproverVerdict('c1', world({ c1: { deviceKind: 'computer', approvedVia: 'owner-phone' } }, [acc('a1', 'c1', 'local-install')]))).toMatchObject({ ok: false, reason: 'recreate-approver-not-phone' });
  });
  it('refuses a phone whose acceptance chain is rooted in a computer', () => {
    const w = world({ c1: { deviceKind: 'computer', approvedVia: 'local-install' }, p2: { deviceKind: 'phone', approvedVia: 'owner-phone' } },
      [acc('a1', 'c1', 'local-install'), acc('a2', 'p2', 'accept-device', 'x1')], [appr('x1', 'c1', 'a1', 'p2')]);
    expect(recreateApproverVerdict('p2', w)).toEqual({ ok: false, reason: 'recreate-approver-not-rooted-in-phone' });
  });
  it('refuses a chain with a local-override link', () => {
    const w = world({ p1: { deviceKind: 'phone', approvedVia: 'telegram-dm' }, p2: { deviceKind: 'phone', approvedVia: 'owner-phone' } },
      [acc('a1', 'p1', 'local-override'), acc('a2', 'p2', 'accept-device', 'x1')], [appr('x1', 'p1', 'a1', 'p2')]);
    expect(recreateApproverVerdict('p2', w)).toMatchObject({ ok: false, reason: 'recreate-approver-not-rooted-in-phone' });
  });
  it('refuses when a chain link is missing, or the approver device is unknown', () => {
    const missingApproval = world({ p2: { deviceKind: 'phone', approvedVia: 'owner-phone' } }, [acc('a2', 'p2', 'accept-device', 'gone')]);
    expect(recreateApproverVerdict('p2', missingApproval)).toMatchObject({ ok: false });
    const unknownApprover = world({ p2: { deviceKind: 'phone', approvedVia: 'owner-phone' } }, [acc('a1', 'removed', 'local-install'), acc('a2', 'p2', 'accept-device', 'x1')], [appr('x1', 'removed', 'a1', 'p2')]);
    expect(recreateApproverVerdict('p2', unknownApprover)).toMatchObject({ ok: false, reason: 'recreate-approver-not-rooted-in-phone' });
  });
  it('refuses with no current acceptance, or an inactive device', () => {
    expect(recreateApproverVerdict('p1', world({ p1: { deviceKind: 'phone', approvedVia: 'telegram-dm' } }, [acc('a1', 'p1', 'local-install', undefined, '2026-11-02T00:00:00Z')]))).toMatchObject({ ok: false, reason: 'recreate-approver-no-acceptance' });
    expect(recreateApproverVerdict('p1', world({ p1: { deviceKind: 'phone', approvedVia: 'telegram-dm', active: false } }, [acc('a1', 'p1', 'local-install')]))).toMatchObject({ ok: false, reason: 'recreate-approver-not-active' });
  });
});
