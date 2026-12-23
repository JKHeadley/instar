import { expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { requestDigest } from '../../src/localVerify/peerResultSignature.js';
import { validateRentalAggregate } from '../../src/localVerify/rentalEvidence.js';
import { makePeerClient } from '../../src/localVerify/localVerifyWiring.js';
import { auth, head, withOrderedPeers } from '../helpers/orderedPeerHarness.js';
import { waitFor } from '../helpers/setup.js';

for (const mode of ['rental', 'rental-error', 'unbooked', 'rental-main'] as const) {
  it('keeps the first worker busy and reserves only the predicted child with a booking in mode ' + mode, async () => {
    await withOrderedPeers(mode, async ({ coordinator, receipts, armedBeforeSend, worker, second, secondTarget, journal, settle, landFirst, reboot }) => {
      const { service } = coordinator;
      // A small helper with room can take the split, but still needs its live booking.
      if (mode === 'rental-main' || mode === 'unbooked') {
        service.setPeerWiring({ peerFit: id => id === secondTarget.machineId
          ? { eligible: false, reason: 'machine-too-small', smallPeerHeadroom: true, score: 0.2 }
          : { eligible: true, reason: 'fits', score: 0.1 } });
      }
      expect(service.snapshot().peers.pairCredit?.activationId).toBe('trial');
      const accepted = (pr: number) => service.snapshot().peers.reserved.some(r => r.pr === pr && r.state === 'accepted');
      expect((await service.request(1)).ok).toBe(true);
      await waitFor(() => accepted(1));
      expect((await service.request(2)).ok).toBe(true);
      await service.tick();
      if (mode === 'unbooked') {
        expect(receipts.map(r => r.body.pr)).toEqual([1]);
        return;
      }
      await waitFor(() => accepted(2));
      expect(receipts.map(r => [r.machineId, r.body.pr])).toEqual([['m5', 1], ['m5b', 2]]);
      expect(receipts[1].body.rentalBooking?.generation).toBe(1);
      expect(receipts[1].body.stackPin?.train?.cars).toHaveLength(2);
      expect(armedBeforeSend).toHaveLength(1);
      expect(accepted(1)).toBe(true);
      if (mode === 'rental-main') expect(service.mainHealth().mainInFlight).toBeTruthy();
      const outcome = () => JSON.parse(fs.readFileSync(path.join(journal, 'outcome-1.json'), 'utf8'));
      await settle(2, '6'.repeat(40));
      await waitFor(() => second.service.peerStatus().inFlight === null);
      await service.tick();
      await waitFor(() => outcome().childProof?.state === 'done');
      expect(service.getRecord(2, head(2), 'main')).toBeNull();
      const client = makePeerClient(auth, 'echo');
      const original = receipts[1].body;
      const answer = await client.result(secondTarget, original.attemptId);
      if (answer?.state !== 'done' || !original.rentalBooking || !original.stackPin?.train) {
        throw new Error('Expected an ordered rental result');
      }
      expect(answer.raw?.requestDigest).toBe(requestDigest(original));
      expect(answer.raw?.record).toEqual(answer.record);
      if (mode === 'rental-error') {
        expect(answer.record).toMatchObject({ outcome: 'error', errorStep: 'rental-incomplete', lanes: [] });
        expect(answer.record.rental).toBeUndefined();
        expect(outcome().childProof.raw).toEqual(answer.raw);
        await waitFor(() => !service.snapshot().peers.reserved.some(r => r.pr === 2));
        expect(outcome().disposition).toBe('fallback');
        expect(accepted(1)).toBe(true);
        expect(service.getRecord(2, head(2), 'main')).toBeNull();
        return;
      }
      expect(validateRentalAggregate(answer.record, requestDigest(original), original.stackPin.train, original.rentalBooking)).toBe(true);
      expect(answer.record.rental!.packet).not.toHaveProperty('reports');
      expect(outcome().childProof.raw).toEqual(answer.raw);
      expect((await client.status(secondTarget))?.rentalBooking).toBeUndefined();
      expect((await client.run(secondTarget, original))?.ok).toBe(true);
      for (const rentalBooking of [undefined, { ...original.rentalBooking, generation: 2 }]) {
        expect(await client.run(secondTarget, { ...original, rentalBooking })).toEqual({ ok: false, reason: 'invalid-request' });
      }
      expect((await client.run(secondTarget, { ...original, attemptId: 'a'.repeat(32) }))?.ok).toBe(false);
      expect(await client.result(secondTarget, original.attemptId)).toEqual(answer);
      await settle(1, '5'.repeat(40));
      await waitFor(() => worker.service.peerStatus().inFlight === null);
      await service.tick();
      await waitFor(() => service.getRecord(1, head(1), 'main')?.outcome === 'success');
      // Capture the durable state after the successful journal append, before the proof append.
      const source = path.dirname(journal);
      const image = path.join(path.resolve(source, '../../..'), 'restart-before-proof');
      const beforeJournal = path.join(path.resolve(source, '../../..'), 'restart-before-journal');
      const pairs = service['pairs'];
      const claim = pairs.claimOrdered.bind(pairs);
      const claimSpy = vi.spyOn(pairs, 'claimOrdered').mockImplementation(row => {
        const owned = claim(row);
        if (owned && mode === 'rental') {
          fs.cpSync(source, path.join(beforeJournal, '.instar', 'state', 'local-verify'), { recursive: true });
        }
        return owned;
      });
      const originalProof = service['recordSignedImportProof'].bind(service);
      const spy = vi.spyOn(service as any, 'recordSignedImportProof').mockImplementation((...args: any[]) => {
        if (args[0].attempt?.id === original.attemptId && mode === 'rental') {
          fs.cpSync(source, path.join(image, '.instar', 'state', 'local-verify'), { recursive: true });
        }
        return originalProof(...args as Parameters<typeof originalProof>);
      });
      landFirst();
      await service.tick();
      await waitFor(() => outcome().disposition === 'credited');
      await service.tick();
      const published = service.getRecord(2, head(2), 'main')!;
      expect(published.attempt?.id).toBe(original.attemptId);
      expect(service.signedImportProvenance(published).qualifies).toBe(true);
      const entries = fs.readFileSync(service.journalPath, 'utf8').trim().split('\n').map(x => JSON.parse(x));
      expect(entries.filter(x => x.record?.attempt?.id === original.attemptId)).toHaveLength(1);
      spy.mockRestore();
      claimSpy.mockRestore();
      if (mode === 'rental') {
        // An orphaned claim consumes this prediction. It must never replay the journal append.
        const orphan = (await reboot(beforeJournal)).service;
        expect(orphan['pairs'].status().disposition).toBe('fallback');
        orphan['reconcileLocalPublication']();
        expect(orphan['pairs'].status().disposition).toBe('fallback');
        expect(fs.readFileSync(orphan.journalPath, 'utf8').trim().split('\n')
          .filter(x => JSON.parse(x).record?.attempt?.id === original.attemptId)).toHaveLength(0);
        const boot = await reboot(image);
        const restored = boot.service;
        expect(restored['pairs'].unreadable).toBe(false);
        expect(restored['pairs'].status().disposition).toBe('credited');
        expect(restored.signedImportProvenance(published).qualifies).toBe(true);
        const recovered = JSON.parse(fs.readFileSync(path.join(path.dirname(restored.journalPath),
          'ordered-credit', 'outcome-1.json'), 'utf8'));
        expect(recovered.childProof.raw).toEqual(answer.raw);
        const matches = () => fs.readFileSync(restored.journalPath, 'utf8').trim().split('\n')
          .filter(x => JSON.parse(x).record?.attempt?.id === original.attemptId);
        expect(matches()).toHaveLength(1);
        restored['reconcileLocalPublication']();
        expect(matches()).toHaveLength(1);
      }
      if (mode === 'rental-main') await settle(0, '1'.repeat(40));
    });
  });
}
