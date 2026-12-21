import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auth, head, main, withPairFixture } from '../helpers/pairCreditHarness.js';
import { waitFor } from '../helpers/setup.js';

describe('pair credit through the production coordinator and worker', () => {
  for (const mode of ['off', 'paused', 'on'] as const) {
    it('boots with pair permission ' + mode + ' and reserves only eligible worker starts', async () => {
      await withPairFixture(mode, async ({ coordinator, worker, offers, armedBeforeSend, inputs, journal, permit }) => {
        const { app, service } = coordinator;
        const status = async () => {
          const { body } = await request(app).get('/local-verify')
            .set('X-Instar-AgentId', 'echo').set('Authorization', 'Bearer ' + auth).expect(200);
          return body.peers ?? body.localVerify?.peers;
        };
        const initial = await status();
        expect(initial.configured).toEqual([expect.objectContaining({ machineId: 'm5' })]);
        if (mode === 'off') {
          expect(initial.pairCredit).toBeUndefined();
          // An installation after startup cannot activate this running coordinator.
          permit([]);
        } else expect(initial.pairCredit).toMatchObject({ spent: 0 });
        expect((await service.request(1)).ok).toBe(true);
        await waitFor(() => service.snapshot().peers.reserved.some(r => r.pr === 1 && r.state === 'accepted'));
        expect((await service.request(2)).ok).toBe(true);
        await service.tick();
        const file = path.join(journal, 'reservation-1.json');
        if (mode === 'on') {
          await waitFor(() => service.snapshot().peers.reserved.some(r => r.pr === 2 && r.state === 'accepted'));
          expect(offers).toHaveLength(2);
          expect(armedBeforeSend).toEqual([offers[1].attemptId]);
          expect(offers[1]).toMatchObject({ slotId: 1, pr: 2, baseSha: head(1), headSha: head(2),
            stackPin: { basePr: 1, observedMainSha: main, train: { leaseHolder: 'studio', leaseEpoch: 8 } } });
          expect(offers[1].stackPin?.train?.prefix[1].tree).toBe('7'.repeat(40));
          expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({
            opening: 1, parent: { attemptId: offers[0].attemptId }, child: { attemptId: offers[1].attemptId },
          });
          expect((await status()).pairCredit).toMatchObject({ spent: 1 });
          expect(worker.service.peerStatus().slots?.map(s => s.inFlight?.attemptId)).toEqual(offers.map(o => o.attemptId));
          expect(service.getRecord(2, head(2), 'main')).toBeNull();
        } else {
          expect((await status()).reserved).toHaveLength(1);
          expect(offers).toHaveLength(1);
          expect(fs.existsSync(file)).toBe(false);
          if (mode === 'paused') expect((await status()).pairCredit).toMatchObject({ blocked: 'permission-or-repair', spent: 0 });
        }
        expect(offers[0]).toMatchObject({ pr: 1, slotId: 0, headSha: head(1), baseSha: main });
        expect(inputs.map(i => i.attemptId)).toEqual(offers.map(o => o.attemptId));
      });
    });
  }
});
