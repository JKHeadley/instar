/**
 * graph-owner-groups-recreate §2.3 over a real AgentServer: the re-creation approval is a device-only trust
 * request; a paired phone approves it with a real presence signature; the stored approval re-verifies; a
 * computer is refused and nothing is stored; the kind is listed through the real route.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { proofSubject } from '../../src/core/trustJourney/AccountPathService.js';
import { proposalHashOf } from '../../src/core/TrustRaiseGuard.js';
import { checkRecreateApproval } from '../../src/server/GraphOwnerRecreateApprovalCheck.js';
import { deviceSnapshot } from '../../src/server/mobileTrustApproval.js';
import type { RecreateManifest } from '../../src/core/GraphOwnerRecreateManifest.js';
import { bootTrustAppServer, cleanupTrustAppServers, DISCLOSURE, DHASH } from '../helpers/trustAppServer.js';

afterAll(async () => { await cleanupTrustAppServers('tests/integration/graph-owner-recreate-approval.test.ts'); });

const CREATOR = 'm_' + 'c'.repeat(32);
const manifest: RecreateManifest = {
  purpose: 'graph-owner-recreate', agentId: 'trust-app', sourceHash: 'b'.repeat(64), creatorMachineId: CREATOR,
  members: [{ machineId: CREATOR, name: 'Studio' }, { machineId: 'm_' + 'd'.repeat(32), name: 'MacBook' }],
  entries: [{ oldGroupId: 'g1', title: 'Group one', conversation: { platform: 'telegram', chatId: '-1003742343280', topicId: 101, name: 'Topic one' } }],
};
const change = { kind: 'graph-owner-recreate' as const, manifest };
const hash = proposalHashOf(proofSubject(change as never));

/**
 * As mobilePairingApproval records a phone the owner's Mac app lets in: approvedVia 'owner-phone', approvedBy the Mac.
 * That makes it a first pairing, so it accepts itself as the root of the acceptance chain (AccountPathService).
 */
function markApprovedByMac(stateDir: string, phoneId: string, macId: string, via = 'owner-phone') {
  const file = path.join(stateDir, 'state', 'mobile-devices.json');
  const reg = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const d of reg.devices) if (d.id === phoneId) { d.approvedVia = via; d.approvedBy = macId; }
  fs.writeFileSync(file, JSON.stringify(reg));
}

/** The switch is on for this development agent (maturation plan); the fleet default is off. */
function switchOn(s: Awaited<ReturnType<typeof bootTrustAppServer>>) {
  (s.config as unknown as { multiMachine?: unknown }).multiMachine = { conversationGraph: { ownerRecreateEnabled: true } };
}

async function bootWithAcceptedPhone(prefix: string, via = 'owner-phone') {
  const s = await bootTrustAppServer(prefix);
  switchOn(s);
  const mac = await s.pair({ local: true, name: 'Owner Mac' });
  const phone = await s.pair({ local: false, name: 'Owner iPhone' });
  markApprovedByMac(s.stateDir, phone.id, mac.id, via);
  const accepted = await phone.act({ action: 'accept-device', target: phone.id, keyFingerprint: phone.fp, disclosureHash: DHASH }, '/mobile/trust/device-acceptance',
    { keyFingerprint: phone.fp, disclosureHash: DHASH, disclosure: DISCLOSURE, keyPolicy: 'biometryCurrentSet' }, `accept-device ${phone.id} ${phone.fp} ${DHASH}`);
  expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
  return { s, phone };
}

function approvalDeps(s: Awaited<ReturnType<typeof bootTrustAppServer>>) {
  const store = s.runtime.store, pairing = s.server.mobilePairing!;
  return {
    record: (h: string) => store.recreateApproval(h), now: () => new Date(),
    device: (id: string) => deviceSnapshot(pairing, id), currentAcceptance: (id: string) => store.deviceAcceptance(id),
    acceptanceHistory: () => store.deviceAcceptanceHistory(), deviceApproval: (id: string) => store.deviceApproval(id),
  };
}

describe('graph-owner-groups-recreate approval through the real routes', () => {
  it('a paired phone approves with Face ID; the stored approval re-verifies; the kind is listed', async () => {
    const { s, phone } = await bootWithAcceptedPhone('recreate-approve-int-');
    const proposed = await s.bearer(request(s.app).post('/trust/requests')).send({ change });
    expect(proposed.status, JSON.stringify(proposed.body)).toBe(202);
    const requestId = proposed.body.requestId as string;
    expect(s.runtime.store.request(requestId)).toMatchObject({ adapter: 'device', proposalHash: hash });

    const listed = await phone.signed('GET', '/mobile/trust/requests');
    const row = listed.body.requests.find((r: { requestId: string }) => r.requestId === requestId);
    expect(row.summary[0]).toBe('Start a fresh Conversations group and re-create your 1 conversation group');

    const approved = await phone.act({ action: 'approve-widening', target: requestId, proposalHash: hash }, `/mobile/trust/requests/${requestId}/approve`,
      { proposalHash: hash }, `approve-widening ${requestId} ${hash}`);
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    const record = s.runtime.store.recreateApproval(hash);
    expect(record).toMatchObject({ requestId, manifestHash: hash, deviceId: phone.id });
    expect(checkRecreateApproval(manifest, hash, approvalDeps(s))).toMatchObject({ ok: true, approval: { manifestHash: hash, creatorMachineId: CREATOR, verified: true } });
  });

  it.each([['dashboard-pin', 'a PIN-approved phone'], ['owner-agent', 'an owner-agent-approved phone']])('%s: %s cannot approve it', async (via) => {
    const { s, phone } = await bootWithAcceptedPhone(`recreate-approve-${via}-int-`, via);
    const proposed = await s.bearer(request(s.app).post('/trust/requests')).send({ change });
    expect(proposed.status, JSON.stringify(proposed.body)).toBe(202);
    const requestId = proposed.body.requestId as string;
    const refused = await phone.act({ action: 'approve-widening', target: requestId, proposalHash: hash }, `/mobile/trust/requests/${requestId}/approve`,
      { proposalHash: hash }, `approve-widening ${requestId} ${hash}`);
    expect(refused.status, JSON.stringify(refused.body)).toBe(403);
    expect(refused.body).toMatchObject({ error: 'recreate-approver-paired-by-disallowed-path', status: 'refused' });
    expect(s.runtime.store.recreateApproval(hash)).toBeNull();
    expect(s.runtime.store.consumptionOf(requestId)).toBeNull();
  });

  it('with the switch off (the fleet default) the kind is refused and no request is made', async () => {
    const s = await bootTrustAppServer('recreate-approve-off-int-');
    const proposed = await s.bearer(request(s.app).post('/trust/requests')).send({ change });
    expect(proposed.status, JSON.stringify(proposed.body)).toBe(409);
    expect(proposed.body).toMatchObject({ error: 'graph-owner-recreate-off' });
    expect(s.runtime.store.openRequests()).toHaveLength(0);
  });

  it('a computer cannot approve it: refused, nothing stored', async () => {
    const s = await bootTrustAppServer('recreate-approve-mac-int-');
    switchOn(s);
    const mac = await s.pair({ local: true, name: 'Owner Mac' });
    const accepted = await mac.act({ action: 'accept-device', target: mac.id, keyFingerprint: mac.fp, disclosureHash: DHASH }, '/mobile/trust/device-acceptance',
      { keyFingerprint: mac.fp, disclosureHash: DHASH, disclosure: DISCLOSURE, keyPolicy: 'biometryCurrentSet' }, `accept-device ${mac.id} ${mac.fp} ${DHASH}`);
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    const proposed = await s.bearer(request(s.app).post('/trust/requests')).send({ change });
    expect(proposed.status, JSON.stringify(proposed.body)).toBe(202);
    const requestId = proposed.body.requestId as string;
    const refused = await mac.act({ action: 'approve-widening', target: requestId, proposalHash: hash }, `/mobile/trust/requests/${requestId}/approve`,
      { proposalHash: hash }, `approve-widening ${requestId} ${hash}`);
    expect(refused.status, JSON.stringify(refused.body)).toBe(403);
    expect(refused.body).toMatchObject({ error: 'recreate-approver-not-phone', status: 'refused' });
    expect(s.runtime.store.consumptionOf(requestId)).toBeNull();
    expect(s.runtime.store.recreateApproval(hash)).toBeNull();
  });
});
