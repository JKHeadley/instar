// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Signed-import provenance: the pure reader and the proof file (src/localVerify/signedImportProof.ts).
 * The service paths (original import, restart, closed PR after restart) are in peerVerifier.test.ts.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import {
  SIGNED_IMPORT_PROOF_KEEP_BYTES, SIGNED_IMPORT_PROOF_MAX_READ_BYTES, SignedImportProofStore, buildSignedImportProof, qualifySignedImport, recordDigest, validateSignedImportProof,
  type SignedImportProof, type SignedImportProofSnapshot,
} from '../../../src/localVerify/signedImportProof.js';

const sha = (c: string) => c.repeat(40);
const ATT = 'a'.repeat(32);
const CTX = { selfMachineId: 'coord', repo: 'JKHeadley/instar' };
const SIG = { machineId: 'peer1', signerKeyHash: 'k'.repeat(64), sig: 's'.repeat(88) };
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'signedImportProof.test.ts' }); });

function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: 'JKHeadley/instar', pr: 2, headSha: sha('c'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
    lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
    nodeVersion: 'v24', machineId: 'peer1', startedAt: '2026-10-21T12:01:00.000Z', finishedAt: '2026-10-21T12:20:00.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: 'p'.repeat(64), attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 }, ...over,
  };
}

function proofFor(r: LocalVerifyRecord): SignedImportProof {
  const p = buildSignedImportProof(r, { requestDigest: 'f'.repeat(64), sig: SIG, signedRecord: r, coordinatorMachineId: 'coord', writtenAt: '2026-10-21T12:20:01.000Z' });
  if (!p) throw new Error('unbindable');
  return p;
}
const snap = (proofs: SignedImportProof[], over: Partial<SignedImportProofSnapshot> = {}): SignedImportProofSnapshot => ({ proofs, malformedAttempts: [], unreadable: 0, ...over });

describe('qualifySignedImport', () => {
  it('a record with its own proof qualifies, bound to repo, PR, head, base, attempt, request digest, tree, verifier, policy and Node', () => {
    const r = record();
    const p = proofFor(r);
    expect(validateSignedImportProof(p).ok).toBe(true);
    expect(p).toMatchObject({ repo: r.repo, pr: 2, headSha: r.headSha, baseSha: r.baseSha, baseRefName: 'main', attemptId: ATT, requestDigest: 'f'.repeat(64),
      mergeTree: r.mergeTree, verifierVersion: '1.0.0', policyHash: r.policyHash, nodeVersion: 'v24', peerMachineId: 'peer1', coordinatorMachineId: 'coord', recordDigest: recordDigest(r) });
    expect(qualifySignedImport(r, snap([p]), CTX)).toEqual({ qualifies: true, proof: p });
  });

  it('a coordinator-local record (no peer attempt) never qualifies', () => {
    expect(qualifySignedImport(record({ attempt: undefined, machineId: 'coord' }), snap([]), CTX)).toEqual({ qualifies: false, reason: 'no-attempt' });
  });

  it('a legacy row that carries an attempt but has no proof does not qualify', () => {
    expect(qualifySignedImport(record(), snap([]), CTX)).toEqual({ qualifies: false, reason: 'no-proof' });
  });

  it('a derived copy (same attempt, head and base; another PR or target) is rejected as a derived copy', () => {
    const r = record();
    const p = proofFor(r);
    expect(qualifySignedImport({ ...r, pr: 3 }, snap([p]), CTX)).toEqual({ qualifies: false, reason: 'derived-copy' });
    expect(qualifySignedImport({ ...r, baseRefName: 'release' }, snap([p]), CTX)).toEqual({ qualifies: false, reason: 'derived-copy' });
  });

  it('any edit to a bound field or to the record body disqualifies it', () => {
    const r = record();
    const p = proofFor(r);
    expect(qualifySignedImport({ ...r, mergeTree: sha('e') }, snap([p]), CTX)).toEqual({ qualifies: false, reason: 'binding-mismatch:mergeTree' });
    expect(qualifySignedImport({ ...r, nodeVersion: 'v22' }, snap([p]), CTX)).toEqual({ qualifies: false, reason: 'binding-mismatch:nodeVersion' });
    expect(qualifySignedImport({ ...r, outcome: 'failure' }, snap([p]), CTX)).toEqual({ qualifies: false, reason: 'binding-mismatch:outcome' });
    expect(qualifySignedImport({ ...r, skipsAdded: true }, snap([p]), CTX)).toEqual({ qualifies: false, reason: 'binding-mismatch:recordDigest' });
  });

  it('adding a coordinator observation time to a signed record breaks proof equality, so imports are never stamped', () => {
    const r = record();
    const p = proofFor(r);
    expect(qualifySignedImport({ ...r }, snap([p]), CTX)).toEqual({ qualifies: true, proof: p });
    const stamped = { ...r, firstObservedAt: Date.parse('2026-10-21T12:00:00.000Z') };
    expect(recordDigest(stamped)).not.toBe(recordDigest(r));
    expect(qualifySignedImport(stamped, snap([p]), CTX)).toEqual({ qualifies: false, reason: 'binding-mismatch:recordDigest' });
  });

  it('a record whose attempt names another coordinator, or another repo, is not this coordinator\'s', () => {
    const r = record({ attempt: { id: ATT, coordinatorMachineId: 'm_studio', leaseEpoch: 7 } });
    expect(qualifySignedImport(r, snap([proofFor(record())]), CTX)).toEqual({ qualifies: false, reason: 'not-this-coordinator' });
    expect(qualifySignedImport(record({ repo: 'other/repo' }), snap([]), CTX)).toEqual({ qualifies: false, reason: 'not-this-coordinator' });
  });

  it('two proofs for one attempt that bind different content are ambiguous; exact duplicates are one proof', () => {
    const r = record();
    const p = proofFor(r);
    expect(qualifySignedImport(r, snap([p, { ...p, writtenAt: '2026-10-21T13:00:00.000Z' }]), CTX).qualifies).toBe(true);
    expect(qualifySignedImport(r, snap([p, { ...p, recordDigest: 'e'.repeat(64) }]), CTX)).toEqual({ qualifies: false, reason: 'proof-ambiguous' });
  });

  it('a malformed proof line for the attempt, or an unreadable proof file, qualifies nothing', () => {
    const r = record();
    const p = proofFor(r);
    expect(qualifySignedImport(r, snap([p], { malformedAttempts: [ATT] }), CTX)).toEqual({ qualifies: false, reason: 'proof-malformed' });
    expect(qualifySignedImport(r, snap([], { tooLarge: true }), CTX)).toEqual({ qualifies: false, reason: 'proof-file-unreadable' });
  });

  it('a record with no attempt, no tested tree, or a signature from another machine cannot be bound', () => {
    const base = { requestDigest: 'f'.repeat(64), sig: SIG, coordinatorMachineId: 'coord', writtenAt: '2026-10-21T12:20:01.000Z' };
    expect(buildSignedImportProof(record({ attempt: undefined }), { ...base, signedRecord: null })).toBeNull();
    expect(buildSignedImportProof(record({ mergeTree: '' }), { ...base, signedRecord: null })).toBeNull();
    expect(buildSignedImportProof(record(), { ...base, sig: { ...SIG, machineId: 'm_other' }, signedRecord: null })).toBeNull();
    expect(buildSignedImportProof(record(), { ...base, coordinatorMachineId: 'm_other', signedRecord: null })).toBeNull();
  });

  it('a journal record that differs from the record the peer signed cannot be bound', () => {
    const base = { requestDigest: 'f'.repeat(64), sig: SIG, coordinatorMachineId: 'coord', writtenAt: '2026-10-21T12:20:01.000Z' };
    expect(buildSignedImportProof(record(), { ...base, signedRecord: record({ outcome: 'failure' }) })).toBeNull();
    expect(buildSignedImportProof(record(), { ...base, signedRecord: record() })?.signedRecordDigest).toBe(recordDigest(record()));
  });
});

describe('SignedImportProofStore', () => {
  const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lvproof-')); dirs.push(d); return path.join(d, 'local-verify', 'signed-import-proofs.jsonl'); };

  it('appends durably and reads back after a new store opens the same file (restart)', () => {
    const file = tmp();
    const r = record();
    new SignedImportProofStore(file).append(proofFor(r));
    const reopened = new SignedImportProofStore(file).load();
    expect(reopened.proofs).toHaveLength(1);
    expect(qualifySignedImport(r, reopened, CTX).qualifies).toBe(true);
  });

  it('an absent file is an empty snapshot; an invalid proof is never appended', () => {
    const file = tmp();
    const s = new SignedImportProofStore(file);
    expect(s.load()).toEqual({ proofs: [], malformedAttempts: [], unreadable: 0 });
    expect(() => s.append({ ...proofFor(record()), mergeTree: 'nope' })).toThrow(/invalid signed-import proof/);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('a torn line, an over-long line and a malformed line are not proofs; the malformed one names its attempt', () => {
    const file = tmp();
    const s = new SignedImportProofStore(file);
    const good = proofFor(record({ attempt: { id: 'b'.repeat(32), coordinatorMachineId: 'coord', leaseEpoch: 7 } }));
    s.append(good);
    fs.appendFileSync(file, '{"v":1,"kind":"signed-peer-import","attemptId":"' + ATT + '","mergeTree":"x"}\n');
    fs.appendFileSync(file, 'x'.repeat(9000) + '\n');
    fs.appendFileSync(file, '{"torn":');
    const l = s.load();
    expect(l.proofs).toEqual([good]);
    expect(l.malformedAttempts).toEqual([ATT]);
    expect(l.unreadable).toBe(2);
    expect(qualifySignedImport(record(), l, CTX)).toEqual({ qualifies: false, reason: 'proof-malformed' });
  });

  it('an append after a torn last line starts on its own line, so the new proof is still read', () => {
    const file = tmp();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{"torn":');
    const s = new SignedImportProofStore(file);
    s.append(proofFor(record()));
    const l = s.load();
    expect(l.proofs).toHaveLength(1);
    expect(l.unreadable).toBe(1);
  });

  it.each(['proof-malformed', 'proof-ambiguous'] as const)(
    'compaction cannot restore verification credit after %s',
    (reason) => {
      const file = tmp();
      const r = record();
      const proof = proofFor(r);
      const store = new SignedImportProofStore(file, 1);
      if (reason === 'proof-ambiguous') {
        store.append({ ...proof, recordDigest: 'e'.repeat(64) });
      }
      store.append(proof);
      if (reason === 'proof-malformed') {
        fs.appendFileSync(file, JSON.stringify({ ...proof, mergeTree: 'invalid' }) + '\n');
      }
      expect(qualifySignedImport(r, store.load(), CTX)).toEqual({ qualifies: false, reason });

      store.compact(new Set([ATT]));

      const reopened = new SignedImportProofStore(file);
      expect(qualifySignedImport(r, reopened.load(), CTX)).toEqual({ qualifies: false, reason: 'no-proof' });
    },
  );

  it('compaction keeps the newest proofs under its byte budget', () => {
    const file = tmp();
    const s = new SignedImportProofStore(file, 1_000_000); // line cap out of the way: the byte budget decides
    const one = Buffer.byteLength(JSON.stringify(proofFor(record()))) + 1;
    const n = Math.ceil(SIGNED_IMPORT_PROOF_KEEP_BYTES / one) + 5;
    const ids: string[] = [];
    const lines: string[] = [];
    for (let i = 0; i < n; i++) {
      const id = i.toString(16).padStart(32, '0');
      ids.push(id);
      lines.push(JSON.stringify(proofFor(record({ attempt: { id, coordinatorMachineId: 'coord', leaseEpoch: 7 } }))));
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, lines.join('\n') + '\n');
    s.compact(new Set(ids));
    expect(s.sizeBytes()).toBeLessThanOrEqual(SIGNED_IMPORT_PROOF_KEEP_BYTES);
    const kept = s.load().proofs.map((p) => p.attemptId);
    expect(kept[kept.length - 1]).toBe(ids[n - 1]);
    expect(kept).not.toContain(ids[0]);
  });

  it('a file over the read bound is not read, and compaction starts it over', () => {
    const file = tmp();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'x'.repeat(SIGNED_IMPORT_PROOF_MAX_READ_BYTES + 1));
    const s = new SignedImportProofStore(file);
    expect(s.load().tooLarge).toBe(true);
    s.compact(new Set([ATT]));
    expect(s.sizeBytes()).toBe(0);
  });

  it('compaction keeps only the attempts still in the retained journal, at most the cap, and drops bad lines', () => {
    const file = tmp();
    const s = new SignedImportProofStore(file, 2);
    const ids = ['1', '2', '3', '4'].map((c) => c.repeat(32));
    for (const id of ids) s.append(proofFor(record({ attempt: { id, coordinatorMachineId: 'coord', leaseEpoch: 7 } })));
    fs.appendFileSync(file, '{"torn":\n');
    expect(s.compact(new Set([ids[0], ids[2], ids[3]]))).toEqual({ kept: 2, dropped: 3 });
    expect(s.load().proofs.map((p) => p.attemptId)).toEqual([ids[2], ids[3]]);
  });
});
