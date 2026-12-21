import { verifyPeerResult } from '../../src/localVerify/peerResultSignature.js';
import { installedOrderedTrial } from '../../src/localVerify/orderedActivation.js';
import { PairCredit } from '../../src/localVerify/pairCredit.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { verifyLocalExit, verifyLocalReceipt } from '../../src/localVerify/orderedLocal.js';
import { bases, head, main, withLocalHelper, type LocalFixture } from '../helpers/orderedPeerHarness.js';
import { accepted, localStatus, offerFour, outcome, reservation } from '../helpers/orderedLocalHarness.js';
import { waitFor } from '../helpers/setup.js';

async function start(f: LocalFixture) {
  const { service } = f.coordinator;
  const { verifierVersion, policyHash } = service.peerStatus();
  const trust = JSON.parse(fs.readFileSync(path.join(f.journal, '..', 'peer-trust.json'), 'utf8'));
  expect(trust.holding).toMatchObject({ holder: 'studio', epoch: 8 });
  expect(trust.anchor).toMatchObject({ head: main, finishedAt: expect.any(String), fullEvidence: true,
    verifierVersion, policyHash, machineId: 'studio', nodeVersion: process.version });
  expect(trust.locallyVerified).toContain(main);
  expect(service.mainHealth()).toMatchObject({ currentMainHead: main, lastGreenHead: main,
    pendingMainHead: null, mainInFlight: null, localBaseline: { due: false } });
  const { peers } = await localStatus(f);
  expect(peers.configured.map((p: { machineId: string }) => p.machineId)).toEqual(['m5']);
  expect(peers.pairCredit).toMatchObject({ mode: 'ordered', spent: 0 });
  expect(f.target.slots).toBeUndefined();
  expect(f.worker.service.peerStatus().slots).toBeUndefined();
  expect(f.worker.service.peerStatus()).toMatchObject({ slotBusy: false, inFlight: null, suiteVacant: true });
  await offerFour(f);
  await waitFor(() => f.localRuns.length === 1);
  const { input, token, digest, armedAtSpawn } = f.localRuns[0];
  expect(armedAtSpawn).toBe(true);
  expect(input).toMatchObject({ pr: 4, machineId: 'studio', headSha: head(4), baseSha: head(1),
    attempt: { id: token, leaseEpoch: 8, coordinatorMachineId: 'studio' } });
  expect(input.train?.cars.map(c => c.pr)).toEqual([1, 2, 3, 4]);
  expect(f.receipts.map(r => r.body.pr)).toEqual([1]);
  const row = reservation(f);
  expect(row).toMatchObject({ opening: 1, orderedPeerId: 'studio', predecessors: 3,
    parent: { attemptId: f.receipts[0].body.attemptId, machineId: 'm5' },
    child: { kind: 'local', machineId: 'studio', attemptId: token, requestDigest: digest } });
  expect(row.child.slotId).toBeUndefined();
  expect(row.plan).toEqual(input.train);
}

async function finishFast(f: LocalFixture, pr: 1 | 2 | 3) {
  const { service } = f.coordinator;
  await waitFor(() => accepted(f, pr));
  expect(f.receipts.at(-1)).toMatchObject({ machineId: 'm5', body: { pr, headSha: head(pr), baseSha: bases[pr - 1] } });
  expect(f.receipts.at(-1)?.body.slotId).toBeUndefined();
  expect(f.worker.service.peerStatus().slotBusy).toBe(true);
  f.settle(pr, String(pr + 4).repeat(40));
  await waitFor(() => f.worker.service.peerStatus().inFlight === null);
  expect(f.worker.service.peerStatus()).toMatchObject({ slotBusy: false, suiteVacant: true });
  await service.tick();
  await waitFor(() => service.getRecord(pr, head(pr), 'main')?.outcome === 'success');
}

async function finishLocal(f: LocalFixture) {
  const { token, pid, digest } = f.localRuns[0];
  f.settle(4, '8'.repeat(40));
  await waitFor(() => !!outcome(f).localExit);
  const o = outcome(f);
  expect(o.childProof).toBeUndefined();
  expect(o.child).toMatchObject({ machineId: 'studio', pr: 4, outcome: 'success', mergeTree: '8'.repeat(40) });
  expect(o.localExit).toMatchObject({ attemptId: token, requestDigest: digest, pgid: pid, status: 0,
    signal: null, groupEmpty: true, signature: { machineId: 'studio' } });
  const exit = o.localExit!;
  const r = reservation(f);
  expect(o.localReceipt).toMatchObject({ attemptId: token, slot: 'coordinator', requestDigest: digest,
    resultDigest: exit.resultDigest, signature: { machineId: 'studio' } });
  expect(verifyLocalReceipt(f.lookup, r, o.localReceipt!, exit.exitedAt, o.child!)).toBe(true);
  expect(verifyLocalReceipt(f.lookup, r, o.localReceipt!, exit.exitedAt,
    { ...o.child!, mergeTree: '0'.repeat(40) })).toBe(false);
  expect(verifyLocalExit(f.lookup, r, exit, exit.exitedAt, o.child)).toBe(true);
  expect(verifyLocalExit(f.lookup, r, { ...exit, pgid: pid + 1 }, exit.exitedAt, o.child)).toBe(false);
}

function reopenRevoked(f: LocalFixture) {
  const { verifierVersion, policyHash } = f.coordinator.service.peerStatus();
  fs.renameSync(path.join(f.journal, 'activation.json'), path.join(f.journal, 'archived-activation.json'));
  const limits = installedOrderedTrial(path.resolve(f.journal, '../../..'), 'studio', verifierVersion, policyHash);
  expect(limits?.recoveryOnly).toBe(true);
  const journal = new PairCredit(path.dirname(f.journal), () => {}, Date.now, limits);
  expect(journal.unreadable).toBe(false);
  expect(journal.latest?.opening).toBe(1);
  expect(journal.continuing(journal.latest!)).toBeFalsy();
  return journal;
}

describe('one local helper with the ordinary M5 worker', () => {
  it('retains the attempt after revocation and restart even when the worker appears absent', async () => {
    await withLocalHelper('ready', async f => {
      await start(f);
      // Replay the persisted crash image away from the running coordinator.
      const root = fs.mkdtempSync(path.join(path.dirname(f.journal), 'recovery-'));
      const dir = path.join(root, 'ordered-credit');
      fs.mkdirSync(dir, { mode: 0o700 });
      const copy = (name: string) => fs.copyFileSync(path.join(f.journal, name), path.join(dir, name));
      for (const name of ['activation.json', 'reservation-1.json', 'outcome-1.json']) copy(name);
      const events: Record<string, unknown>[] = [];
      const load = () => new PairCredit(root, e => events.push(e), Date.now, reservation(f).orderedLimits);
      const recovered = load();
      expect(recovered.unreadable).toBe(false);
      expect(recovered.outcome(recovered.latest!).disposition).toBe('fallback');
      copy('permission.json');
      for (const j of [recovered, load()]) {
        expect(j.continuing(j.latest!)).toBeNull();
        expect(j.uncertain(4)).toBe(true);
        expect(j.finish(j.latest!, 'credited', 'late-result')).toBe(false);
        expect(j.latest!.opening).toBe(1);
        expect(j.status().spent).toBe(1);
      }
      expect(events.filter(e => e.event === 'pair-credit-fallback')).toHaveLength(1);
      fs.writeFileSync(path.join(dir, 'outcome-1.json'), '{');
      expect(load().unreadable).toBe(true);
      const journal = reopenRevoked(f);
      expect(journal.outcome(journal.latest!).disposition).toBe('fallback');
      expect(journal.uncertain(4)).toBe(true);
      expect(journal.outcome(journal.latest!).localExit).toBeUndefined();
    });
  }, 20_000);

  it('starts the waiting main check on early exit while the fourth result remains provisional', async () => {
    await withLocalHelper('ready', async f => {
      await start(f);
      await finishFast(f, 1);
      f.advanceMain(1, true);
      await f.coordinator.service.tick();
      await waitFor(() => f.coordinator.service.mainHealth().pendingMainHead === bases[1]);
      expect(f.localRuns).toHaveLength(1);
      await finishLocal(f);
      await waitFor(() => f.localRuns.length === 2);
      expect(f.localRuns[1].input).toMatchObject({ kind: 'main', headSha: bases[1] });
      expect(f.coordinator.service.getRecord(4, head(4), 'main')).toBeNull();
      expect(f.coordinator.service.mainHealth().lastGreenHead).toBe(main);
    });
  }, 20_000);

  it('keeps the helper running through three landings and starts the latest main first on exit', async () => {
    await withLocalHelper('ready', async f => {
      await start(f);
      const { service } = f.coordinator;
      for (const pr of [1, 2, 3] as const) {
        await finishFast(f, pr);
        f.advanceMain(pr, true);
        await service.tick();
        await waitFor(() => service.mainHealth().pendingMainHead === bases[pr]);
        expect(f.localRuns).toHaveLength(1);
        expect(service.snapshot().inFlight).toMatchObject({ pr: 4 });
        expect(service.getRecord(4, head(4), 'main')).toBeNull();
      }
      expect(f.receipts.map(r => r.body.pr)).toEqual([1, 2, 3]);
      await service.tick();
      f.advanceClock(1250);
      await service.tick();
      const history = outcome(f);
      expect(history.idleMs).toBeGreaterThanOrEqual(1250);
      expect(history.fast).toHaveLength(2);
      const proofs = [history.parentProof, ...history.fast!.map(step => step.proof)];
      expect(proofs.map(p => p?.record.pr)).toEqual([1, 2, 3]);
      const markers = [reservation(f).parent, ...history.fast!.map(step => step.marker)];
      for (const [index, proof] of proofs.entries()) {
        expect(verifyPeerResult(proof!.raw!, {
          peerMachineId: 'm5', requestDigest: markers[index].requestDigest!,
        }, f.lookup, history.idleObservedAt!)).toBeNull();
        expect(proof?.slotId).toBeUndefined();
      }
      // Capture both disk images in the same synchronous publication turn.
      const original = service['complete'].bind(service);
      const source = path.dirname(f.journal);
      const image = (side: string) => path.join(path.resolve(source, '../../..'), 'restart-' + side);
      const snapshot = (side: string) => {
        const lv = path.join(image(side), '.instar', 'state', 'local-verify');
        fs.cpSync(source, lv, { recursive: true });
        const permission = path.join(lv, 'ordered-credit', 'permission.json');
        fs.renameSync(permission, permission + '.removed');
      };
      const publication = vi.spyOn(service as any, 'complete').mockImplementation((...args: any[]) => {
        const child = args[0].attempt?.id === f.localRuns[0].token;
        if (child) snapshot('before');
        const result = original(...(args as Parameters<typeof original>));
        if (child) snapshot('after');
        return result;
      });
      await finishLocal(f);
      await waitFor(() => f.localRuns.length === 2);
      expect(f.localRuns[1].input).toMatchObject({ kind: 'main', headSha: bases[3] });
      await service.tick();
      await waitFor(() => outcome(f).disposition === 'credited');
      expect(service.getRecord(4, head(4), 'main')?.attempt?.id).toBe(f.localRuns[0].token);
      expect((await localStatus(f)).peers.pairCredit.spent).toBe(1);
      publication.mockRestore();
      for (const side of ['after', 'before']) {
        for (let restart = 0; restart < 2; restart++) {
          const boot = await f.reboot(image(side));
          try {
            const j = boot.service['pairs'];
            expect(j.unreadable).toBe(false);
            expect(j.status().spent).toBe(1);
            expect(j.status().disposition).toBe(side === 'after' ? 'credited' : 'fallback');
            expect(j.continuing(j.latest!)).toBeNull();
            const records = fs.readFileSync(boot.service.journalPath, 'utf8').trim().split('\n')
              .map(line => JSON.parse(line).record).filter(r => r.attempt?.id === f.localRuns[0].token);
            expect(records).toHaveLength(side === 'after' ? 1 : 0);
            expect(f.localRuns.filter(run => run.input.pr === 4)).toHaveLength(1);
            expect(f.receipts.map(run => run.body.pr)).toEqual([1, 2, 3]);
          } finally { boot.service.shutdown(); }
        }
      }
      const journal = reopenRevoked(f);
      expect(journal.outcome(journal.latest!).disposition).toBe('credited');
      expect(journal.uncertain(4)).toBe(false);
    });
  }, 45_000);
});
