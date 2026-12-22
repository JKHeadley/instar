import request from 'supertest';
import { expect, it } from 'vitest';
import { makePeerClient } from '../../src/localVerify/localVerifyWiring.js';
import { auth, head, main, withOrderedPeers } from '../helpers/orderedPeerHarness.js';

it('reports the loaded rental activation through the authenticated coordinator status', async () => {
  await withOrderedPeers('rental', async ({ coordinator }) => {
    const response = await request(coordinator.app).get('/local-verify').set('Authorization', 'Bearer ' + auth).expect(200);
    expect(response.body.peers.pairCredit).toMatchObject({ activationId: 'trial', spent: 0 });
  });
});

it('exposes only the public booking over authenticated peer HTTP while the Mac is vacant', async () => {
  await withOrderedPeers('rental', async ({ second, target, secondTarget }) => {
    const client = makePeerClient(auth, 'echo');
    expect((await client.status(target))?.rentalBooking).toBeUndefined();
    const info = await client.status(secondTarget);
    expect(info?.rentalBooking).toEqual({
      generation: 1, untilMs: expect.any(Number), bookingDigest: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    second.seams.foreignSuiteHolders = () => [{ pid: 9002 }];
    expect((await client.status(secondTarget))?.rentalBooking).toBeUndefined();
  });
});

it('refuses a missing or mismatched booking without consuming the advertised opening', async () => {
  await withOrderedPeers('rental', async ({ secondTarget }) => {
    const client = makePeerClient(auth, 'echo');
    const status = await client.status(secondTarget);
    if (!status?.rentalBooking) throw new Error('Missing fixture booking');
    const { rentalBooking, policyHash, verifierVersion } = status;
    const cars = [1, 2].map(pr => ({ pr, headSha: head(pr) }));
    const train = {
      mainSha: main, cars, leaseHolder: 'studio', leaseEpoch: 8, policyHash, verifierVersion,
      prefix: cars.map((car, i) => ({ ...car, baseSha: i === 0 ? main : '1'.repeat(40),
        commit: String(i + 1).repeat(40), tree: String(i + 5).repeat(40) })),
    };
    const request = {
      attemptId: 'd'.repeat(32), coordinatorMachineId: 'studio', leaseEpoch: 8, policyHash, verifierVersion,
      pr: 2, headSha: head(2), baseSha: head(1), baseRefName: 'main',
      stackPin: { basePr: 1, baseHeadSha: head(1), headSha: head(2), observedMainSha: main, train },
    };
    for (const offered of [undefined, { ...rentalBooking, generation: 2 }, { ...rentalBooking, bookingDigest: '0'.repeat(64) },
      { ...rentalBooking, untilMs: rentalBooking.untilMs + 1 }]) {
      expect(await client.run(secondTarget, { ...request, rentalBooking: offered })).toEqual({ ok: false, reason: 'peer-busy' });
    }
    expect(await client.result(secondTarget, request.attemptId)).toEqual({ state: 'unknown' });
    expect((await client.status(secondTarget))?.rentalBooking).toEqual(rentalBooking);
  });
});
