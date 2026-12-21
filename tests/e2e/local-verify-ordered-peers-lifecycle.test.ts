import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auth, head, landed, main, withOrderedPeers } from '../helpers/orderedPeerHarness.js';
import { waitFor } from '../helpers/setup.js';

describe('ordered credit with two independent worker services', () => {
  it('ignores a permission file without the private coordinator injection', async () => {
    await withOrderedPeers('no-injection', async ({ coordinator, journal, receipts }) => {
      expect(fs.existsSync(path.join(journal, 'permission.json'))).toBe(true);
      const { body } = await request(coordinator.app).get('/local-verify')
        .set('X-Instar-AgentId', 'echo').set('Authorization', 'Bearer ' + auth).expect(200);
      expect(body.peers.pairCredit).toBeUndefined();
      expect((await coordinator.service.request(1)).ok).toBe(true);
      await waitFor(() => coordinator.service.snapshot().peers.reserved.some(r => r.pr === 1 && r.state === 'accepted'));
      expect(receipts).toHaveLength(1);
      expect(receipts[0].body.stackPin).toBeUndefined();
      expect(fs.existsSync(path.join(journal, 'reservation-1.json'))).toBe(false);
    });
  });

  for (const mode of ['two-predecessors', 'three-predecessors'] as const) {
    it('reserves only the final change on the second machine for ' + mode, async () => {
      await withOrderedPeers(mode, async ({ coordinator, worker, second, receipts, journal, settle, landFirst, landSecond }) => {
        const { service } = coordinator;
        const last = mode === 'two-predecessors' ? 3 : 4;
        const accepted = (pr: number) => service.snapshot().peers.reserved.some(r => r.pr === pr && r.state === 'accepted');
        expect((await service.request(1)).ok).toBe(true);
        await waitFor(() => accepted(1));
        for (let pr = 2; pr <= last; pr++) expect((await service.request(pr)).ok).toBe(true);
        await service.tick();
        await waitFor(() => accepted(last));
        expect(receipts.map(x => [x.machineId, x.body.pr])).toEqual([['m5', 1], ['m5b', last]]);
        const slow = receipts[1].body;
        expect(slow.stackPin).toMatchObject({ basePr: 1, baseHeadSha: head(1), observedMainSha: main });
        expect(slow.stackPin?.train?.cars).toEqual(Array.from({ length: last }, (_, i) => ({
          pr: i + 1, headSha: head(i + 1),
        })));
        expect(slow.stackPin?.train?.prefix).toHaveLength(last);
        expect(JSON.parse(fs.readFileSync(path.join(journal, 'reservation-1.json'), 'utf8'))).toMatchObject({
          predecessors: last - 1, child: { machineId: 'm5b', attemptId: slow.attemptId },
        });
        if (last === 4) return;

        // Finish the first predecessor through the real worker exit and signed
        // import. Its predicted commit is synthetic. The live commit has the
        // same tree and parent, but a different identity.
        settle(1, '5'.repeat(40));
        await waitFor(() => worker.service.peerStatus().inFlight === null);
        await service.tick();
        await waitFor(() => service.getRecord(1, head(1), 'main')?.outcome === 'success');
        expect(receipts).toHaveLength(2);
        landFirst();
        await service.tick();
        await waitFor(() => accepted(2));
        expect(receipts).toHaveLength(3);
        expect(receipts[2]).toMatchObject({ machineId: 'm5', body: { pr: 2, baseSha: landed, headSha: head(2) } });
        expect(receipts[2].body.stackPin).toBeUndefined();
        expect(second.service.peerStatus().inFlight?.attemptId).toBe(slow.attemptId);
        const outcome = () => JSON.parse(fs.readFileSync(path.join(journal, 'outcome-1.json'), 'utf8'));
        expect(outcome().fast[0].marker.attemptId).toBe(receipts[2].body.attemptId);
        settle(2, '6'.repeat(40));
        await waitFor(() => worker.service.peerStatus().inFlight === null);
        await service.tick();
        await waitFor(() => outcome().fast[0].proof?.state === 'done');
        expect(outcome().fast[0].proof.record).toMatchObject({ machineId: 'm5', pr: 2, baseSha: landed,
          attempt: { id: receipts[2].body.attemptId }, mergeTree: '6'.repeat(40) });
        settle(last, '7'.repeat(40));
        await waitFor(() => second.service.peerStatus().inFlight === null);
        await service.tick();
        await waitFor(() => outcome().childProof?.state === 'done');
        expect(service.getRecord(last, head(last), 'main')).toBeNull();
        landSecond();
        await service.tick();
        await waitFor(() => outcome().disposition === 'credited');
        expect(service.getRecord(last, head(last), 'main')?.attempt?.id).toBe(slow.attemptId);
        expect(receipts).toHaveLength(3);
      });
    });
  }

  it('sends the exact predicted successor to a different full peer after the first accepts', async () => {
    await withOrderedPeers('distinct', async ({ coordinator, worker, second, journal, receipts, armedBeforeSend }) => {
      const { service, app } = coordinator;
      const read = async () => {
        const { body } = await request(app).get('/local-verify')
          .set('X-Instar-AgentId', 'echo').set('Authorization', 'Bearer ' + auth).expect(200);
        return body.peers;
      };
      expect(fs.existsSync(path.join(journal, '..', 'pair-credit'))).toBe(false);
      expect((await read()).pairCredit).toMatchObject({ mode: 'ordered', spent: 0 });
      expect((await service.request(1)).ok).toBe(true);
      await waitFor(() => service.snapshot().peers.reserved.some(r => r.pr === 1 && r.state === 'accepted'));
      expect(receipts).toHaveLength(1);
      expect(receipts[0]).toMatchObject({ machineId: 'm5', body: { pr: 1, baseSha: main, headSha: head(1) } });
      expect((await service.request(2)).ok).toBe(true);
      await service.tick();
      await waitFor(() => service.snapshot().peers.reserved.some(r => r.pr === 2 && r.state === 'accepted'));
      expect(receipts).toHaveLength(2);
      expect(receipts[1]).toMatchObject({ machineId: 'm5b', body: {
        pr: 2, baseSha: head(1), headSha: head(2), stackPin: {
          basePr: 1, baseHeadSha: head(1), observedMainSha: main, train: { leaseHolder: 'studio', leaseEpoch: 8 },
        },
      } });
      const [{ body: a }, { body: b }] = receipts;
      expect(a.attemptId).not.toBe(b.attemptId);
      expect(b.stackPin?.train?.prefix[1].tree).toBe('6'.repeat(40));
      expect(armedBeforeSend).toEqual([b.attemptId]);
      expect(JSON.parse(fs.readFileSync(path.join(journal, 'reservation-1.json'), 'utf8'))).toMatchObject({
        opening: 1, orderedPeerId: 'm5b',
        parent: { machineId: 'm5', attemptId: a.attemptId, slotId: a.slotId },
        child: { machineId: 'm5b', attemptId: b.attemptId, slotId: b.slotId },
      });
      for (const { service: peer, run } of [{ service: worker.service, run: a }, { service: second.service, run: b }]) {
        const rows = peer.peerStatus().slots!;
        expect(rows).toHaveLength(2);
        expect(rows.filter(s => s.inFlight)).toEqual([expect.objectContaining({
          slotId: run.slotId, inFlight: { attemptId: run.attemptId, pr: run.pr },
        })]);
      }
      const peers = await read();
      expect(peers.reserved).toHaveLength(2);
      expect(peers.pairCredit).toMatchObject({ mode: 'ordered', spent: 1 });
      expect(service.getRecord(2, head(2), 'main')).toBeNull();
    });
  });
});
