import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { validateRecord, type LocalVerifyRecord } from '../../../src/localVerify/record.js';
import { buildSignedImportProof } from '../../../src/localVerify/signedImportProof.js';
import { requestDigest, signPeerResult, verifyPeerResult } from '../../../src/localVerify/peerResultSignature.js';
import {
  createRentalSigner, RentalEvidenceStore, verifyRentalReceipt, validateRentalAggregate, type RentalAssignment, type RentalRun,
} from '../../../src/localVerify/rentalEvidence.js';

const roots: string[] = [];
const stores: RentalEvidenceStore[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const store of stores.splice(0)) store.close();
  for (const root of roots.splice(0)) {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'rentalEvidence.test' });
  }
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'rental-evidence-'));
  roots.push(root);
  const a: RentalAssignment = {
    purpose: 'rental-result-v1', attemptId: 'guest-1', host: 'linux', slotId: 0, leaseEpoch: 4,
    childDigest: requestDigest('child'), bookingDigest: requestDigest('booking'), planDigest: requestDigest(['linux', 'mac']),
    orderedPlanDigest: requestDigest(['parent', 'child']), predictedTree: 'c'.repeat(40),
    peerAttempt: 'mini-1', coordinator: 'studio', generation: 2, untilMs: Date.now() + 60000,
    repo: 'example/public', pr: 43, head: 'a'.repeat(40), base: 'b'.repeat(40), policy: 'policy',
    verifier: 'verifier', node: '22', lock: 'lock',
  };
  const state: { current: RentalAssignment | null } = { current: a };
  function open() {
    const db = new RentalEvidenceStore(join(root, 'rental.sqlite'), () => state.current);
    stores.push(db);
    return db;
  }
  const guest = createRentalSigner(a.attemptId);
  const db = open();
  const digest = db.pin(a, guest.publicKeyPem);
  const run: RentalRun = {
    dirty: false, runnerErrors: 0,
    reports: [{ host: 'linux', lane: 'unit', rootDir: '/checkout', exitCode: 1, signal: null,
      unhandledErrors: 0, seconds: 10, json: '{"success":false}' }],
  };
  const packet = guest.answer(digest, 0, run);
  return { root, a, db, open, guest, digest, packet, run, state };
}

describe('one signed Linux receipt per ordered child', () => {
  it('refuses recovery until interrupted ownership closes, then settles exactly once', () => {
    const { db, open, a, packet, digest } = fixture();
    db.claim(a);
    const recovery = open();
    const loss = { generation: a.generation, requestDigest: digest, reason: 'provider-zero' as const,
      serverId: '42', manifestDigest: requestDigest('manifest') };
    db.consume(a, packet, () => {
      expect(db.pendingClaim()).toBeNull();
      expect(db.settleLoss(loss)).toBe(false);
      expect(recovery.pendingClaim()).toBeNull();
      expect(recovery.settleLoss(loss)).toBe(false);
      expect(() => recovery.claim(a)).toThrow('busy rental owner');
    });
    expect(() => recovery.saveJoin(a, { delayed: true })).toThrow('retired rental claim');
    db.close();
    expect(recovery.pendingClaim()?.requestDigest).toBe(digest);
    expect(recovery.settleLoss(loss)).toBe(true);
    expect(open().settleLoss(loss)).toBe(false);
    expect(recovery.pendingClaim()).toBeNull();
    expect(() => recovery.finishClaim(a)).toThrow('missing rental owner');
  });

  it('stops advertising a spent generation across restarts even when the worker stopped before pinning', () => {
    const { root, a, db, open, state } = fixture();
    const available = (generation: number) => RentalEvidenceStore.available({ stateDir: root, generation });
    const assigned = { ...a, attemptId: 'before-pin' };
    state.current = assigned;
    expect(available(a.generation)).toBe(true);
    db.claim(assigned);
    db.close();
    const reopened = open();
    expect(reopened.pendingClaim()).toEqual({ generation: a.generation, requestDigest: requestDigest(assigned), assignment: assigned });
    expect(available(a.generation)).toBe(false);
    expect(available(a.generation - 1)).toBe(false);
    state.current = { ...a, attemptId: 'new-attempt' };
    expect(() => reopened.claim(state.current!)).toThrow(/spent/);
    state.current = { ...state.current, generation: a.generation + 1 };
    expect(available(state.current.generation)).toBe(false);
    expect(() => reopened.claim(state.current!)).toThrow(/spent/);
    const proof = { generation: a.generation, requestDigest: requestDigest(assigned),
      manifestDigest: requestDigest('manifest'), serverId: '1100941', reason: 'provider-zero' as const };
    expect(reopened.settleLoss({ ...proof, requestDigest: requestDigest(a) })).toBe(false);
    expect(reopened.settleLoss({ ...proof, generation: state.current.generation })).toBe(false);
    expect(reopened.settleLoss(proof)).toBe(true);
    const afterSettlement = open();
    expect(afterSettlement.pendingClaim()).toBeNull();
    expect(afterSettlement.settleLoss(proof)).toBe(false);
    expect(available(a.generation)).toBe(false);
    state.current = assigned;
    expect(() => afterSettlement.claim(assigned)).toThrow(/spent/);
    state.current = { ...a, attemptId: 'new-attempt', generation: a.generation + 1 };
    expect(available(state.current.generation)).toBe(true);
    afterSettlement.claim(state.current);
    expect(available(state.current.generation)).toBe(false);
  });

  it('binds a compact receipt to report bytes and the exact pinned public key', () => {
    const { a, db, guest, digest, packet, run } = fixture();
    const other = createRentalSigner(a.attemptId);
    expect(digest).toBe(requestDigest(a));
    expect(db.pin(a, guest.publicKeyPem)).toBe(digest);
    expect(() => db.pin(a, other.publicKeyPem)).toThrow(/key conflict/);
    const compact = verifyRentalReceipt(a, guest.publicKeyPem, { ...packet, extra: 1 });
    expect(compact).not.toHaveProperty('reports');
    expect(compact).not.toHaveProperty('extra');
    expect(verifyRentalReceipt(a, guest.publicKeyPem, compact)).toEqual(compact);
    for (const invalid of [
      compact, other.answer(digest, 0, run), guest.answer(digest, 1, run),
      guest.answer(requestDigest('elsewhere'), 0, run), { ...packet, sig: undefined },
      { ...packet, record: { ...packet.record, host: 'mac' } },
      { ...packet, reports: [{ ...packet.reports[0], exitCode: 0 }] },
      { ...packet, reports: [{ ...packet.reports[0], json: '{"success":true}' }] },
      guest.answer(digest, 0, { ...run, reports: [{ ...run.reports[0], signal: 'SIGKILL' }] }),
    ]) {
      expect(() => db.consume(a, invalid, vi.fn())).toThrow();
    }
    expect(db.load(a)?.run).toBeUndefined();
  });

  /** Another program inside the file: an open read, as a progress query holds it. */
  function readerInside(root: string) {
    const reader = new Database(join(root, 'rental.sqlite'), { readonly: true });
    reader.exec('BEGIN');
    reader.prepare('SELECT count(*) FROM rental_evidence').get();
    return reader;
  }
  const mode = (root: string) => {
    const db = new Database(join(root, 'rental.sqlite'), { readonly: true });
    try { return db.pragma('journal_mode', { simple: true }); } finally { db.close(); }
  };

  it('saves the answer, the join and the claim while another program is reading the file', () => {
    const { root, a, db, packet, run } = fixture();
    db.claim(a);
    const reader = readerInside(root);
    try {
      expect(db.consume(a, packet, () => true).reports).toEqual(run.reports);
      db.saveJoin(a, { lanes: ['unit'] });
      db.finishClaim(a, requestDigest({ lanes: ['unit'] }));
      // The booking check opens read-only and never waits; it must see the save at once.
      expect(RentalEvidenceStore.available({ stateDir: root, generation: a.generation + 1 })).toBe(true);
    } finally { reader.close(); }
    expect(db.load(a)?.joined).toEqual({ lanes: ['unit'] });
  });

  it('works on in the old mode when a reader is inside at the switch, and switches at the next opening', () => {
    const { root, a, db, open, packet } = fixture();
    db.close();
    const old = new Database(join(root, 'rental.sqlite'));
    old.pragma('journal_mode = DELETE');
    old.close();
    const reader = readerInside(root);
    let during: RentalEvidenceStore;
    try { during = open(); } finally { reader.close(); }
    expect(mode(root)).toBe('delete');
    during.claim(a);
    during.consume(a, packet, () => true);
    during.close();
    expect(open().load(a)?.run).toBeDefined();
    expect(mode(root)).toBe('wal');
  }, 20_000);

  it('persists a failing answer and join across reopen, refusing conflicting replacements', () => {
    const { a, db, guest, digest, packet, run, open } = fixture();
    expect(() => db.saveJoin(a, {})).toThrow(/missing packet/);
    expect(() => db.consume(a, packet, () => { throw new Error('wrong files'); })).toThrow(/wrong files/);
    const validate = vi.fn();
    expect(db.consume(a, packet, validate)).toEqual(run);
    stores.pop()!.close();
    const reopened = open();
    expect(reopened.load(a)?.run).toEqual(run);
    reopened.saveJoin(a, { success: false });
    stores.pop()!.close();
    const recovered = open();
    vi.spyOn(Date, 'now').mockReturnValue(a.untilMs + 1);
    expect(recovered.consume(a, { ...packet, extra: true }, validate)).toEqual(run);
    expect(validate).toHaveBeenCalledTimes(1);
    recovered.saveJoin(a, { success: false });
    expect(recovered.load(a)).toEqual({ run, joined: { success: false } });
    const altered = guest.answer(digest, 0, { ...run, reports: [{ ...run.reports[0], seconds: 11 }] });
    expect(() => recovered.consume(a, altered, validate)).toThrow(/packet conflict/);
    expect(() => recovered.saveJoin(a, { success: true })).toThrow(/join conflict/);
  });

  it('rejects a retired attempt, a changed parent or lease, and expiry during validation', () => {
    const { a, db, state, packet, guest } = fixture();
    for (const change of [
      { peerAttempt: 'replacement' }, { generation: 3 }, { leaseEpoch: 5 },
      { orderedPlanDigest: requestDigest(['other', 'child']) }, { predictedTree: 'd'.repeat(40) },
      { childDigest: 'other' }, { planDigest: 'reassigned' }, { lock: 'changed' },
    ]) {
      const changed = { ...a, ...change };
      expect(() => verifyRentalReceipt(changed, guest.publicKeyPem, packet)).toThrow(/request-mismatch/);
      state.current = changed;
      expect(() => db.consume(a, packet, vi.fn())).toThrow(/stale/);
      expect(() => db.consume(changed, packet, vi.fn())).toThrow(/conflict/);
    }
    state.current = a;
    expect(() => db.consume(a, packet, () => { state.current = null; })).toThrow(/stale/);
    state.current = a;
    expect(() => db.consume(a, packet, () => {
      vi.spyOn(Date, 'now').mockReturnValue(a.untilMs);
    })).toThrow(/expired/);
    expect(db.load(a)?.run).toBeUndefined();
  });

  it('does not reuse a pinned key for a replacement or reopen retired evidence', () => {
    const { a, db, guest, state, packet } = fixture();
    db.consume(a, packet, vi.fn());
    const next = { ...a, attemptId: 'guest-2', generation: 3 };
    state.current = next;
    expect(() => db.pin(next, guest.publicKeyPem)).toThrow(/UNIQUE/);
    db.pin(next, createRentalSigner(next.attemptId).publicKeyPem);
    expect(() => db.consume(a, packet, vi.fn())).toThrow(/stale/);
    expect(() => db.saveJoin(a, {})).toThrow(/stale/);
    expect(db.load(next)?.run).toBeUndefined();
  });
});

function aggregate() {
  const { a, run } = fixture();
  const childDigest = a.childDigest;
  const booking = { generation: a.generation, bookingDigest: a.bookingDigest, untilMs: a.untilMs };
  const cars = [{ pr: 41, headSha: a.base }, { pr: 42, headSha: 'd'.repeat(40) }, { pr: 43, headSha: a.head }];
  const mainSha = 'e'.repeat(40);
  const train = {
    cars, mainSha, leaseHolder: a.coordinator, leaseEpoch: a.leaseEpoch,
    policyHash: requestDigest('policy'), verifierVersion: a.verifier,
    prefix: cars.map((car, i) => ({ ...car, baseSha: i ? String(i).repeat(40) : mainSha,
      tree: String(i + 5).repeat(40), commit: String(i + 1).repeat(40) })),
  };
  const peerAttempt = 'f'.repeat(32);
  const assignment = { ...a, peerAttempt, policy: train.policyHash, lock: requestDigest('lock'),
    attemptId: requestDigest([childDigest, peerAttempt, booking.generation]),
    predictedTree: train.prefix.at(-1)!.tree, orderedPlanDigest: requestDigest(train) };
  const guest = createRentalSigner(assignment.attemptId);
  const raw = guest.answer(requestDigest(assignment), 0, run);
  const packet = verifyRentalReceipt(assignment, guest.publicKeyPem, raw);
  const rental = { assignment, packet, publicKeyPem: guest.publicKeyPem, packetDigest: requestDigest(packet),
    joinDigest: requestDigest({ reports: raw.reports, mac: ['fixture'] }) };
  const record: LocalVerifyRecord = {
    repo: a.repo, pr: a.pr, machineId: 'mini', baseRefName: 'main', baseSha: a.base, headSha: a.head,
    attempt: { id: peerAttempt, coordinatorMachineId: a.coordinator, leaseEpoch: a.leaseEpoch },
    mergeTree: assignment.predictedTree, verifierVersion: train.verifierVersion, policyHash: train.policyHash,
    nodeVersion: a.node, startedAt: new Date(a.untilMs - 50000).toISOString(), finishedAt: new Date(a.untilMs - 5000).toISOString(),
    harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false, outcome: 'failure',
    lanes: (['unit', 'integration', 'e2e'] as const).map((name, i) => ({
      name, gating: true, files: 1, tests: 1, failed: i ? 0 : 1, passed: i ? 1 : 0, skipped: 0, todo: 0, seconds: 2,
    })), rental,
  };
  return { record, rental, packet, raw, train, booking, childDigest };
}

describe('ordered rental aggregate', () => {
  it('checks the actual predecessor pins, booking and recorded deadline, including a failing result', () => {
    const { record, train, booking, childDigest } = aggregate();
    const valid = validateRentalAggregate;
    expect(validateRecord(record).ok).toBe(true);
    expect(valid(record, childDigest, train, booking)).toBe(true);
    const changed = structuredClone(train);
    changed.cars[1].headSha = changed.prefix[1].headSha = '9'.repeat(40);
    expect(valid(record, childDigest, changed, booking)).toBe(false);
    expect(valid(record, requestDigest('replacement'), train, booking)).toBe(false);
    for (const b of [{ generation: 3 }, { untilMs: booking.untilMs + 1 }, { bookingDigest: requestDigest('other') }]) {
      expect(valid(record, childDigest, train, { ...booking, ...b })).toBe(false);
    }
    for (const change of [
      { repo: 'other/repo' }, { baseSha: train.prefix[1].commit }, { mergeTree: '8'.repeat(40) },
      { verifierVersion: 'changed' }, { nodeVersion: 'invalid' }, { policyHash: requestDigest('changed') },
      { attempt: { ...record.attempt!, leaseEpoch: 5 } }, { attempt: { ...record.attempt!, id: '1'.repeat(32) } },
      { finishedAt: new Date(booking.untilMs).toISOString() }, { rental: undefined },
    ]) expect(valid({ ...record, ...change }, childDigest, train, booking)).toBe(false);
    vi.spyOn(Date, 'now').mockReturnValue(booking.untilMs + 1000);
    expect(valid(record, childDigest, train, booking)).toBe(true);
  });

  it('accepts a result that names its second tries, and never one whose second try was cut off', () => {
    const { record, train, booking, childDigest } = aggregate();
    const file = 'tests/unit/a.test.ts';
    const retried = { ...record, outcome: 'success' as const, lanes: record.lanes.map(l => ({ ...l, failed: 0, passed: 1 })),
      flakyRetried: [{ file, lane: 'unit', firstMessage: 'Error: Hook timed out in 10000ms.' }] };
    expect(validateRecord(retried).ok).toBe(true);
    expect(validateRentalAggregate(retried, childDigest, train, booking)).toBe(true);
    const cut = { ...record, failedFiles: [file], rerunCutOff: [file] };
    expect(validateRecord(cut).ok).toBe(true);
    expect(validateRentalAggregate(cut, childDigest, train, booking)).toBe(false);
  });

  it('rejects raw reports, a different signing key, malformed digests and a changed signed report commitment', () => {
    const { record, rental, packet, raw, train, booking, childDigest } = aggregate();
    const altered = { ...packet, run: { ...packet.run, reportsDigest: requestDigest('wrong') } };
    for (const change of [
      { packet: raw, packetDigest: requestDigest(raw) }, { packetDigest: requestDigest('wrong') },
      { joinDigest: 'unbound' }, { publicKeyPem: createRentalSigner('other').publicKeyPem },
      { packet: altered, packetDigest: requestDigest(altered) },
      { assignment: { ...rental.assignment, planDigest: requestDigest('changed') } },
    ]) expect(validateRentalAggregate({ ...record, rental: { ...rental, ...change } }, childDigest, train, booking)).toBe(false);
    expect(validateRecord({ ...record, rental: null }).ok).toBe(false);
    expect(validateRecord({ ...record, attempt: undefined }).ok).toBe(false);
    expect(validateRecord({ ...record, rental: undefined, attempt: undefined }).ok).toBe(true);
  });

  it('retains the exact signed peer record including the compact receipt and join digest', () => {
    const { record, rental, packet, childDigest } = aggregate();
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const keyHash = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex');
    const body = { record, requestDigest: childDigest };
    const sig = signPeerResult({
      machineId: () => record.machineId, signerKeyHash: () => keyHash,
      sign: payload => ({ machineId: record.machineId, signerKeyHash: keyHash,
        sig: sign(null, Buffer.from(payload), privateKey).toString('base64') }),
    }, body);
    const verify = (candidate: LocalVerifyRecord) => verifyPeerResult({ ...body, record: candidate, sig },
      { peerMachineId: record.machineId, requestDigest: childDigest },
      () => ({ status: 'ok', publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString() }), Date.now());
    const ctx = { signedRecord: record, requestDigest: childDigest, sig, coordinatorMachineId: 'studio', writtenAt: record.finishedAt };
    expect(verify(record)).toBeNull();
    expect(buildSignedImportProof(record, ctx)).not.toBeNull();
    expect(buildSignedImportProof(record, { ...ctx, sig: packet.sig })).toBeNull();
    for (const candidate of [{ ...record, rental: undefined }, { ...record, rental: { ...rental, joinDigest: requestDigest('other') } }]) {
      expect(verify(candidate)).toBe('signature-bad');
      expect(buildSignedImportProof(candidate, ctx)).toBeNull();
    }
  });
});
