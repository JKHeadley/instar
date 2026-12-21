import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { makePeerClient } from '../../src/localVerify/localVerifyWiring.js';
import type { PeerRunRequest, PeerStatus, RemoteMarker } from '../../src/localVerify/peer.js';
import { requestDigest } from '../../src/localVerify/peerResultSignature.js';
import { pairTerminalExited } from '../../src/localVerify/peerSlots.js';
import { auth, head, main, withPairFixture } from '../helpers/pairCreditHarness.js';

function offer(status: PeerStatus): PeerRunRequest {
  return {
    attemptId: '1'.repeat(32), slotId: 1, pr: 2, headSha: head(2), baseSha: main, baseRefName: 'main',
    verifierVersion: status.verifierVersion, policyHash: status.policyHash, coordinatorMachineId: 'studio', leaseEpoch: 8,
  };
}

describe('peer slot cancellation and delayed dispatch over authenticated HTTP', () => {
  it('refuses an overtaken request and keeps the coordinator blocked on unknown evidence', async () => {
    await withPairFixture('on', async ({ worker, inputs, target }) => {
      const client = makePeerClient(auth, 'echo');
      const body = offer(worker.service.peerStatus());
      const { attemptId, slotId, leaseEpoch, ...dispatched } = body;
      const marker: RemoteMarker = { attemptId, slotId, leaseEpoch, dispatched, sentAt: Date.now(), state: 'sending',
        machineId: target.machineId, requestDigest: requestDigest(body) };
      await request(worker.app).post('/local-verify/peer-cancel').send({ attemptId, slotId }).expect(401);
      await client.cancel(target, attemptId, slotId);
      const result = await client.result(target, attemptId, slotId);
      const status = await client.status(target);
      expect(result).toMatchObject({ state: 'unknown' });
      expect(status?.slots?.find(s => s.slotId === slotId)?.vacant).toBe(true);
      expect(pairTerminalExited(status, marker, result, false)).toBe(false);
      expect(await client.run(target, body)).toEqual({ ok: false, reason: 'attempt-cancelled' });
      expect(inputs).toHaveLength(0);
      const next = { ...body, attemptId: '2'.repeat(32) };
      expect(await client.run(target, next)).toMatchObject({ ok: true, slotId });
      expect(await client.run(target, next)).toMatchObject({ ok: true, slotId });
      expect(await client.result(target, next.attemptId, slotId)).toMatchObject({ state: 'running', slotId });
      expect(inputs).toHaveLength(1);
    });
  });

  it('withholds vacancy after the peer fails to persist a cancellation', async () => {
    await withPairFixture('on', async ({ worker, inputs, target }) => {
      const client = makePeerClient(auth, 'echo');
      const body = offer(worker.service.peerStatus());
      const write = vi.spyOn(worker.service as unknown as { persistPeerState(): boolean }, 'persistPeerState')
        .mockReturnValueOnce(false);
      try {
        await client.cancel(target, body.attemptId, body.slotId);
        expect(write).toHaveBeenCalled();
        const status = await client.status(target);
        expect(status?.slots).toHaveLength(2);
        for (const slot of status!.slots!) {
          expect(slot.busy).toBe(true);
          expect(slot.vacant).toBeUndefined();
        }
        expect(await client.run(target, { ...body, attemptId: '2'.repeat(32) })).toEqual({ ok: false, reason: 'peer-busy' });
        expect(inputs).toHaveLength(0);
      } finally { write.mockRestore(); }
    });
  });
});
