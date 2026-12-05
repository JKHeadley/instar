/**
 * S11 slot finality (docs/specs/project-momentum-s11-purpose-review.md §7, F5), over an in-memory lease repository.
 */
import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  acceptedCandidate, writeFinal, manifestValid, signCandidate, serializeCandidate, candidatePath, localCopyPath,
  LocalFinalsStore, finalMarkerBody, copyLocalFinalsToShared, acceptLocalCopy, growthGate, slotFinalized,
  leaseClaimBody, createGitFinalsRepo, type FinalsRepo, type PushOutcome, type FinalMarker,
} from '../../src/core/PurposeSlotFinality.js';
import { poolPosture, sha256Hex } from '../../src/core/PurposeReviewRecords.js';

// ── machines with real Ed25519 keys ──
const keys = new Map<string, crypto.KeyObject>();
const pubs = new Map<string, crypto.KeyObject>();
for (const m of ['m-a', 'm-b', 'm-c']) { const k = crypto.generateKeyPairSync('ed25519'); keys.set(m, k.privateKey); pubs.set(m, k.publicKey); }
const signer = (m: string) => (canonical: string) => crypto.sign(null, Buffer.from(canonical), keys.get(m)!).toString('base64');
const verify = (canonical: string, sig: string, m: string) => { const p = pubs.get(m); return !!p && crypto.verify(null, Buffer.from(canonical), p, Buffer.from(sig, 'base64')); };
const H = (s: string) => sha256Hex(s);
const SLOT = 'daily-20261129';
const SEVERAL = poolPosture(2, { hasNoSharedMedium: false, pushesOn: true });
const ONE = poolPosture(1, { hasNoSharedMedium: true, pushesOn: false });

/** An in-memory shared branch: each commit adds files and carries the lease in its tree. */
class FakeRepo implements FinalsRepo {
  commits: Array<{ commit: string; added: Map<string, string>; lease: { holder: string; epoch: number } }> = [];
  lease: { holder: string; epoch: number } = { holder: 'm-a', epoch: 7 };
  shallow = false;
  pushResult: PushOutcome = 'pushed';
  private n = 0;
  files(): Map<string, string> { const m = new Map<string, string>(); for (const c of this.commits) for (const [p, v] of c.added) m.set(p, v); return m; }
  land(added: Record<string, string>, lease = this.lease) { this.commits.push({ commit: (++this.n).toString(16).padStart(40, '0'), added: new Map(Object.entries(added)), lease: { ...lease } }); }
  pull() { return true; }
  historyComplete() { return !this.shallow; }
  deepen() { this.shallow = false; return true; }
  candidateCommits(slotId: string) {
    return this.commits.map((c) => ({ commit: c.commit, addedPaths: [...c.added.keys()].filter((p) => p.startsWith(`purpose-finals/${slotId}/`)) })).filter((c) => c.addedPaths.length);
  }
  leaseAt(commit: string) { return this.commits.find((c) => c.commit === commit)?.lease ?? null; }
  currentLease() { return this.lease; }
  read(p: string) { return this.files().get(p) ?? null; }
  exists(p: string) { return this.files().has(p); }
  commitPushOne(p: string, content: string): PushOutcome { if (this.pushResult !== 'pushed') return this.pushResult; this.land({ [p]: content }); return 'pushed'; }
  commitPushMany(fs: Array<{ relPath: string; content: string }>): PushOutcome { if (this.pushResult !== 'pushed') return this.pushResult; this.land(Object.fromEntries(fs.map((f) => [f.relPath, f.content]))); return 'pushed'; }
}

const cand = (m: string, epoch: number, manifest = 'a', slot = SLOT) => signCandidate({ slotId: slot, manifestHash: H(manifest), completedAt: 1_700_000_000_000, epoch, machineId: m }, signer(m));

describe('S11 slot finality', () => {
  it('S11 case 14: competing completions — the first valid candidate in shared-branch order wins everywhere', () => {
    const repo = new FakeRepo();
    repo.lease = { holder: 'm-a', epoch: 7 };
    const w7 = writeFinal(repo, { slotId: SLOT, manifestHash: H('m7'), completedAt: 1, epoch: 7, machineId: 'm-a', posture: SEVERAL }, signer('m-a'), verify);
    expect(w7.outcome).toBe('written');
    repo.lease = { holder: 'm-b', epoch: 8 };
    const w8 = writeFinal(repo, { slotId: SLOT, manifestHash: H('m8'), completedAt: 2, epoch: 8, machineId: 'm-b', posture: SEVERAL }, signer('m-b'), verify);
    expect(w8.outcome).toBe('already-final');
    const third = acceptedCandidate(repo, SLOT, verify);
    expect(third.status === 'accepted' && third.candidate.epoch).toBe(7);
    // a manifest whose origin does not match the lease-claim for its epoch is refused (before finality)
    expect(manifestValid({ origin: 'm-c', leaseEpoch: 7, manifestHash: H('m7') }, [{ machineId: 'm-a', epoch: 7 }], null)).toBe(false);
    expect(manifestValid({ origin: 'm-a', leaseEpoch: 7, manifestHash: H('m7') }, [{ machineId: 'm-a', epoch: 7 }], null)).toBe(true);
    // a candidate whose signature does not verify against the named holder is rejected
    const forged = { ...cand('m-a', 9), signature: cand('m-b', 9).signature };
    const r2 = new FakeRepo(); r2.land({ [candidatePath(SLOT, 9, 'm-a')]: serializeCandidate(forged) }, { holder: 'm-a', epoch: 9 });
    const a2 = acceptedCandidate(r2, SLOT, verify);
    expect(a2.status).toBe('none');
    expect(a2.status === 'none' && a2.rejected[0].reason).toBe('bad-signature');
  });

  it('S11 case 15: finality survives a late manifest', () => {
    const repo = new FakeRepo();
    repo.land({ [candidatePath(SLOT, 7, 'm-a')]: serializeCandidate(cand('m-a', 7, 'm7')) }, { holder: 'm-a', epoch: 7 });
    const acc = acceptedCandidate(repo, SLOT, verify);
    expect(acc.status).toBe('accepted');
    const accepted = acc.status === 'accepted' ? acc.candidate : null;
    expect(manifestValid({ origin: 'm-b', leaseEpoch: 8, manifestHash: H('m8') }, [{ machineId: 'm-a', epoch: 7 }, { machineId: 'm-b', epoch: 8 }], accepted)).toBe(false);
    expect(manifestValid({ origin: 'm-a', leaseEpoch: 7, manifestHash: H('m7') }, [], accepted)).toBe(true);
  });

  it('S11 case 16: a same-epoch tie never touches finality; ordinary manifests under it do not count', () => {
    const claims = [{ machineId: 'm-a', epoch: 9 }, { machineId: 'm-b', epoch: 9 }];
    expect(manifestValid({ origin: 'm-a', leaseEpoch: 9, manifestHash: H('x') }, claims, null)).toBe(false);
    const repo = new FakeRepo();
    repo.land({ [candidatePath(SLOT, 9, 'm-a')]: serializeCandidate(cand('m-a', 9, 'x')) }, { holder: 'm-a', epoch: 9 });
    const acc = acceptedCandidate(repo, SLOT, verify);
    expect(acc.status).toBe('accepted');
    expect(manifestValid({ origin: 'm-a', leaseEpoch: 9, manifestHash: H('x') }, claims, acc.status === 'accepted' ? acc.candidate : null)).toBe(true);
  });

  it('S11 case 91: a late conflicting claim after the final voids nothing', () => {
    const repo = new FakeRepo();
    repo.land({ [candidatePath(SLOT, 7, 'm-a')]: serializeCandidate(cand('m-a', 7, 'm7')) }, { holder: 'm-a', epoch: 7 });
    const acc = acceptedCandidate(repo, SLOT, verify);
    const late = [{ machineId: 'm-a', epoch: 7 }, { machineId: 'm-c', epoch: 7 }];
    expect(manifestValid({ origin: 'm-a', leaseEpoch: 7, manifestHash: H('m7') }, late, acc.status === 'accepted' ? acc.candidate : null)).toBe(true);
    expect(acceptedCandidate(repo, SLOT, verify)).toEqual(acc);
  });

  it('S11 case 103 (finality half): pool size from the registry; no shared medium writes no final', () => {
    expect(poolPosture(3, { hasNoSharedMedium: true, pushesOn: false }).mayFinalize).toBe(false);
    expect(poolPosture(3, { hasNoSharedMedium: false, pushesOn: false }).mayFinalize).toBe(false);
    expect(poolPosture(1, { hasNoSharedMedium: true, pushesOn: false }).mayFinalize).toBe(true);
    // two paired machines, one unreachable: still several (the reachable count is never used)
    expect(poolPosture(2, { hasNoSharedMedium: true, pushesOn: false }).size).toBe('several');
    const repo = new FakeRepo();
    const w = writeFinal(repo, { slotId: SLOT, manifestHash: H('x'), completedAt: 1, epoch: 7, machineId: 'm-a', posture: poolPosture(3, { hasNoSharedMedium: true, pushesOn: false }) }, signer('m-a'), verify);
    expect(w.outcome).toBe('no-shared-medium');
    expect(repo.commits).toHaveLength(0);
  });

  it('S11 case 104: a refused final leaves nothing, a late-landing one is rejected and does not block the slot', () => {
    const repo = new FakeRepo();
    repo.lease = { holder: 'm-a', epoch: 7 };
    repo.pushResult = 'refused';
    const w7 = writeFinal(repo, { slotId: SLOT, manifestHash: H('m7'), completedAt: 1, epoch: 7, machineId: 'm-a', posture: SEVERAL }, signer('m-a'), verify);
    expect(w7.outcome).toBe('refused');
    expect(repo.exists(candidatePath(SLOT, 7, 'm-a'))).toBe(false);
    // second run: the dropped candidate is replayed onto the epoch-8 tree by a later sync
    repo.pushResult = 'pushed';
    repo.lease = { holder: 'm-b', epoch: 8 };
    repo.land({ [candidatePath(SLOT, 7, 'm-a')]: serializeCandidate(cand('m-a', 7, 'm7')) }, { holder: 'm-b', epoch: 8 });
    const before = acceptedCandidate(repo, SLOT, verify);
    expect(before.status).toBe('none');
    expect(before.status === 'none' && before.rejected[0].reason).toBe('epoch-mismatch');
    const w8 = writeFinal(repo, { slotId: SLOT, manifestHash: H('m8'), completedAt: 2, epoch: 8, machineId: 'm-b', posture: SEVERAL }, signer('m-b'), verify);
    expect(w8.outcome).toBe('written');
    const after = acceptedCandidate(repo, SLOT, verify);
    expect(after.status === 'accepted' && after.candidate.epoch).toBe(8);
    expect(repo.exists(candidatePath(SLOT, 7, 'm-a'))).toBe(true); // the rejected file stays
  });

  it('S11 case 118: recovery with a rejected candidate present — every reader accepts epoch 8; epoch 9 writes nothing', () => {
    const repo = new FakeRepo();
    repo.land({ [candidatePath(SLOT, 7, 'm-a')]: serializeCandidate(cand('m-a', 7)) }, { holder: 'm-b', epoch: 8 });
    repo.land({ [candidatePath(SLOT, 8, 'm-b')]: serializeCandidate(cand('m-b', 8)) }, { holder: 'm-b', epoch: 8 });
    const reads = [0, 1, 2].map(() => acceptedCandidate(repo, SLOT, verify));
    for (const r of reads) expect(r.status === 'accepted' && r.path).toBe(candidatePath(SLOT, 8, 'm-b'));
    repo.lease = { holder: 'm-c', epoch: 9 };
    const before = repo.commits.length;
    const w9 = writeFinal(repo, { slotId: SLOT, manifestHash: H('m9'), completedAt: 3, epoch: 9, machineId: 'm-c', posture: SEVERAL }, signer('m-c'), verify);
    expect(w9.outcome).toBe('already-final');
    expect(repo.commits.length).toBe(before);
  });

  it('S11 case 119: one commit adding two candidates rejects both; the next valid one is accepted', () => {
    const repo = new FakeRepo();
    repo.land({ [candidatePath(SLOT, 7, 'm-a')]: serializeCandidate(cand('m-a', 7)), [candidatePath(SLOT, 7, 'm-b')]: serializeCandidate(cand('m-b', 7)) }, { holder: 'm-a', epoch: 7 });
    repo.land({ [candidatePath(SLOT, 8, 'm-b')]: serializeCandidate(cand('m-b', 8)) }, { holder: 'm-b', epoch: 8 });
    const acc = acceptedCandidate(repo, SLOT, verify);
    expect(acc.status === 'accepted' && acc.candidate.epoch).toBe(8);
    expect(acc.status === 'accepted' && acc.rejected.map((r) => r.reason)).toEqual(['two-in-one-commit', 'two-in-one-commit']);
  });

  it('S11 case 120: a shallow history fails closed, then accepts the same candidate after deepening', () => {
    const repo = new FakeRepo();
    repo.land({ [candidatePath(SLOT, 7, 'm-a')]: serializeCandidate(cand('m-a', 7)) }, { holder: 'm-a', epoch: 7 });
    repo.shallow = true;
    expect(acceptedCandidate(repo, SLOT, verify).status).toBe('history-incomplete');
    repo.deepen();
    const acc = acceptedCandidate(repo, SLOT, verify);
    expect(acc.status === 'accepted' && acc.candidate.epoch).toBe(7);
  });

  it('S11 case 127: one machine grows to two — local finals copied in one pushed commit, accepted through markers', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-finals-'));
    const local = new LocalFinalsStore(dir);
    const markers: FinalMarker[] = [];
    for (const slot of ['daily-20261127', 'daily-20261128']) {
      const c = cand('m-a', 3, slot, slot);
      expect(local.write(c)).toBe('written');
      const acc = local.accepted(slot, 'm-a', verify)!;
      const body = finalMarkerBody({ machineId: 'm-a', slotId: slot, candidatePath: acc.path, candidateContent: acc.content, epoch: 3, at: 1 });
      markers.push({ ...(body as unknown as Omit<FinalMarker, 'origin'>), origin: 'm-a' });
    }
    const repo = new FakeRepo();
    const effectiveFrom = Date.parse('2026-11-29T00:00:00Z');
    // before the copy lands: no slot runs anywhere
    const gate0 = growthGate({ pairedMachineCount: 2, selfMachineId: 'm-a', formerSingleMachineId: 'm-a', poolEntry: { size: 'several', effectiveFrom }, copyLanded: false, formerAway: false, stuckPushReason: null, unmarkedFormerSlots: [] });
    expect(gate0.mayRunSlots).toBe(false);
    const copy = copyLocalFinalsToShared({ repo, local, machineId: 'm-a', verify });
    expect(copy.outcome).toBe('pushed');
    expect(repo.commits).toHaveLength(1);
    expect([...repo.commits[0].added.keys()].sort()).toEqual([localCopyPath('daily-20261127', 'm-a'), localCopyPath('daily-20261128', 'm-a')]);
    expect(growthGate({ pairedMachineCount: 2, selfMachineId: 'm-b', formerSingleMachineId: 'm-a', poolEntry: { size: 'several', effectiveFrom }, copyLanded: true, formerAway: false, stuckPushReason: null, unmarkedFormerSlots: [] }).mayRunSlots).toBe(true);
    for (const slot of ['daily-20261127', 'daily-20261128']) {
      const rel = localCopyPath(slot, 'm-a');
      const ok = acceptLocalCopy({ relPath: rel, content: repo.read(rel), slotScheduledAt: Date.parse('2026-11-28T05:00:00Z'), poolEffectiveFrom: effectiveFrom, markers, verify });
      expect(ok.ok).toBe(true);
      expect(slotFinalized(slot, acceptedCandidate(repo, slot, verify), markers, ok.ok)).toBe(true);
    }
    const rel = localCopyPath('daily-20261128', 'm-a');
    expect(acceptLocalCopy({ relPath: rel, content: repo.read(rel), slotScheduledAt: effectiveFrom + 1, poolEffectiveFrom: effectiveFrom, markers, verify })).toEqual({ ok: false, reason: 'after-growth' });
    expect(acceptLocalCopy({ relPath: rel, content: repo.read(rel), slotScheduledAt: 0, poolEffectiveFrom: effectiveFrom, markers: [], verify })).toEqual({ ok: false, reason: 'no-marker' });
  });

  it('S11 case 128: two machines shrink to one — earlier finals stay final, the next final is a candidate in the same tree', () => {
    const repo = new FakeRepo();
    for (const [i, slot] of ['daily-20261125', 'daily-20261126', 'daily-20261127'].entries()) {
      repo.land({ [candidatePath(slot, 5 + i, 'm-a')]: serializeCandidate(cand('m-a', 5 + i, slot, slot)) }, { holder: 'm-a', epoch: 5 + i });
    }
    for (const slot of ['daily-20261125', 'daily-20261126', 'daily-20261127']) {
      const acc = acceptedCandidate(repo, slot, verify);
      expect(slotFinalized(slot, acc, [], false)).toBe(true);
    }
    repo.lease = { holder: 'm-a', epoch: 8 };
    const w = writeFinal(repo, { slotId: 'daily-20261128', manifestHash: H('n'), completedAt: 1, epoch: 8, machineId: 'm-a', posture: ONE }, signer('m-a'), verify);
    expect(w.outcome).toBe('written');
    expect(repo.exists(candidatePath('daily-20261128', 8, 'm-a'))).toBe(true);
  });

  it('S11 case 131: the new machine takes the lease before the copy lands', () => {
    const effectiveFrom = 1000;
    const base = { pairedMachineCount: 2, selfMachineId: 'm-b', formerSingleMachineId: 'm-a', poolEntry: null, copyLanded: false, formerAway: false, stuckPushReason: null, unmarkedFormerSlots: ['daily-20261128'] };
    expect(growthGate(base).mayRunSlots).toBe(false);
    expect(growthGate({ ...base, poolEntry: { size: 'several', effectiveFrom }, copyLanded: true }).mayRunSlots).toBe(true);
    const away = growthGate({ ...base, formerAway: true });
    expect(away).toMatchObject({ mayRunSlots: true, unknownSlots: ['daily-20261128'], cosNote: true });
    expect(away.coverageNote).toBeTruthy();
    const stuck = growthGate({ ...base, poolEntry: { size: 'several', effectiveFrom }, stuckPushReason: 'push refused: remote rejected' });
    expect(stuck).toMatchObject({ mayRunSlots: false, reason: 'copy-push-stuck', cosNote: true });
    expect(stuck.coverageNote).toContain('push refused');
  });

  it('the pool of one local store accepts the lowest epoch first', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-finals-'));
    const local = new LocalFinalsStore(dir);
    expect(local.write(cand('m-a', 5))).toBe('written');
    expect(local.write(cand('m-a', 4))).toBe('written');
    expect(local.write(cand('m-a', 4))).toBe('own-path-exists');
    expect(local.accepted(SLOT, 'm-a', verify)?.candidate.epoch).toBe(4);
  });

  it('a lease-claim is written only for an epoch the own coordinator committed', () => {
    expect(leaseClaimBody('m-a', 12, false, 1)).toBeNull();
    expect(leaseClaimBody('m-a', 12, true, 1)).toMatchObject({ machineId: 'm-a', epoch: 12 });
  });

  it('the git adapter parses first-parent added paths and the lease in a commit tree', () => {
    const calls: string[][] = [];
    const c1 = 'a'.repeat(40);
    const repo = createGitFinalsRepo({ repoDir: '/nonexistent', leaseFileRelPath: '.instar/machines/registry.json', git: (args) => {
      calls.push(args);
      if (args[0] === 'log') return { code: 0, stdout: `${c1}\n\npurpose-finals/${SLOT}/7-m-a.json\n` };
      if (args[0] === 'show') return { code: 0, stdout: JSON.stringify({ lease: { holder: 'm-a', epoch: 7 } }) };
      if (args[0] === 'rev-parse') return { code: 0, stdout: 'false\n' };
      return { code: 1, stdout: '' };
    } });
    expect(repo.candidateCommits(SLOT)).toEqual([{ commit: c1, addedPaths: [`purpose-finals/${SLOT}/7-m-a.json`] }]);
    expect(repo.leaseAt(c1)).toEqual({ holder: 'm-a', epoch: 7 });
    expect(repo.historyComplete()).toBe(true);
    expect(calls.find((c) => c[0] === 'log')).toContain('--first-parent');
  });
});
