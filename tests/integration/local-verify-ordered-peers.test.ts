import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { makePeerClient } from '../../src/localVerify/localVerifyWiring.js';
import { auth, withOrderedPeers } from '../helpers/orderedPeerHarness.js';
import { waitFor } from '../helpers/setup.js';

describe('ordered dispatch checks live eligibility over HTTP', () => {
  it('rejects a foreign landing at catch-up before the signed follower finishes', async () => {
    await withOrderedPeers('rental', async ({ coordinator, worker, journal, settle, landFirst }) => {
      const { service, seams } = coordinator;
      const accepted = (pr: number) => service.snapshot().peers.reserved.some(r => r.pr === pr && r.state === 'accepted');
      expect((await service.request(1)).ok).toBe(true);
      await waitFor(() => accepted(1));
      expect((await service.request(2)).ok).toBe(true);
      await service.tick();
      await waitFor(() => accepted(2));
      await settle(1, '5'.repeat(40));
      await waitFor(() => worker.service.peerStatus().inFlight === null);
      await service.tick();
      landFirst();
      const tip = '7'.repeat(40);
      seams.baseHead = async () => tip;
      service.noteMainHead(tip, false);
      seams.commitInfo = async () => ({ subject: 'ordinary change', parents: ['9'.repeat(40)], tree: '5'.repeat(40) });
      await service.tick();
      const outcome = JSON.parse(fs.readFileSync(path.join(journal, 'outcome-1.json'), 'utf8'));
      expect(outcome.disposition).toBe('fallback');
      expect(fs.readFileSync(service.auditPath, 'utf8')).toContain('catch-up-prefix-invalid');
    });
  });
  for (const mode of ['same-key', 'busy-at-start', 'busy-during-prediction'] as const) {
    it('leaves the first change ordinary when the second worker is ' + mode, async () => {
      await withOrderedPeers(mode, async ({ coordinator, second, target, secondTarget, receipts, journal }) => {
        const { service, seams } = coordinator;
        const client = makePeerClient(auth, 'echo');
        const a = await client.status(target);
        const b = await client.status(secondTarget);
        expect(target.url).not.toBe(secondTarget.url);
        expect(target.machineId).not.toBe(secondTarget.machineId);
        expect(a?.slots).toHaveLength(2);
        expect(b?.slots).toHaveLength(2);
        expect(a?.signerKeyHash).toBeTruthy();
        expect(b?.signerKeyHash).toBeTruthy();
        expect(a?.signerKeyHash === b?.signerKeyHash).toBe(mode === 'same-key');
        expect(b?.slotBusy).toBe(mode === 'busy-at-start');
        let predicted = false;
        if (mode === 'busy-during-prediction') {
          const predict = seams.predictTrain!;
          seams.predictTrain = async (snapshot, current) => {
            const plan = await predict(snapshot, current);
            predicted = true;
            second.seams.foreignSuiteHolders = () => [{ pid: 9002 }];
            return plan;
          };
        }
        expect((await service.request(1)).ok).toBe(true);
        await waitFor(() => service.snapshot().peers.reserved.some(r => r.pr === 1 && r.state === 'accepted'));
        expect((await service.request(2)).ok).toBe(true);
        await service.tick();
        await waitFor(() => fs.readFileSync(service.auditPath, 'utf8').trim().split('\n').some(line => {
          const row = JSON.parse(line);
          return row.event === 'ordered-credit-refused' && row.reason === 'ordered-peer-unavailable';
        }));
        if (mode === 'busy-during-prediction') expect(predicted).toBe(true);
        expect(receipts).toHaveLength(1);
        expect(receipts[0]).toMatchObject({ machineId: target.machineId, body: { pr: 1 } });
        expect(service.snapshot().peers.reserved).toEqual([expect.objectContaining({
          pr: 1, state: 'accepted', peer: target.machineId, attemptId: receipts[0].body.attemptId,
        })]);
        expect(fs.existsSync(path.join(journal, 'reservation-1.json'))).toBe(false);
        expect(service.snapshot().peers.pairCredit).toMatchObject({ mode: 'ordered', spent: 0 });
        expect((await client.status(secondTarget))?.inFlight).toBeNull();
      });
    });
  }
});
