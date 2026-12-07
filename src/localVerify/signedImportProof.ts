/**
 * Signed-import provenance for Local Verify.
 *
 * A journal record that carries a peer `attempt` is NOT proof that a peer ran it under a verified
 * signature: a derived copy (the journal's record for another queued PR with the same head and
 * base) inherits the attempt, and rows written before this file existed carry one too. This module
 * keeps a separate, append-only proof line per signed peer import, written by the coordinator only
 * after every import check and the signature check passed AND the journal write kept the record
 * unchanged. A reader qualifies a journal record only against a proof whose every bound field,
 * including a digest of the whole record, matches.
 *
 * Signal, not authority: the proof says where a record came from. Whatever credit a caller gives a
 * qualified record is the caller's rule.
 *
 * The reader is pure. The store does file I/O only (append, read, compact).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalJson } from '../core/appMediaTypes.js';
import type { MachineSignature } from '../core/AppRecordSignatures.js';
import { ATTEMPT_ID_RE, isValidSha, type LocalVerifyRecord } from './record.js';

export const SIGNED_IMPORT_PROOF_KIND = 'signed-peer-import';

/** Proof lines kept at most (compaction also drops attempts no longer in the kept journal; the journal keeps 500). */
export const SIGNED_IMPORT_PROOF_CAP = 2000;
/** A proof file larger than this is not read: nothing qualifies until compaction brings it back under. */
export const SIGNED_IMPORT_PROOF_MAX_READ_BYTES = 4 * 1024 * 1024;
/** An append that leaves the file above this asks the caller to compact. */
export const SIGNED_IMPORT_PROOF_COMPACT_AT_BYTES = 3 * 1024 * 1024;
/** Compaction keeps at most this many bytes of the newest proofs, well under the compact trigger. */
export const SIGNED_IMPORT_PROOF_KEEP_BYTES = 2 * 1024 * 1024;
/** One proof line longer than this is unreadable. */
const MAX_LINE_CHARS = 8192;

export interface SignedImportProof {
  v: 1;
  kind: typeof SIGNED_IMPORT_PROOF_KIND;
  writtenAt: string;
  repo: string;
  pr: number;
  headSha: string;
  baseSha: string;
  baseRefName: string;
  attemptId: string;
  leaseEpoch: number | null;
  coordinatorMachineId: string;
  peerMachineId: string;
  signerKeyHash: string;
  sig: string;
  /** The request digest stored on the coordinator's marker when it dispatched the attempt. */
  requestDigest: string;
  /** sha256 of the canonical journal record as written. */
  recordDigest: string;
  /** sha256 of the canonical record exactly as received and signed by the peer. */
  signedRecordDigest: string;
  /** The exact tested tree. */
  mergeTree: string;
  verifierVersion: string;
  policyHash: string;
  nodeVersion: string;
  outcome: LocalVerifyRecord['outcome'];
}

export type SignedImportRefusal =
  | 'no-attempt'
  | 'not-this-coordinator'
  | 'no-proof'
  | 'proof-malformed'
  | 'proof-ambiguous'
  | 'proof-file-unreadable'
  | 'derived-copy'
  | `binding-mismatch:${string}`;

export type SignedImportVerdict =
  | { qualifies: true; proof: SignedImportProof }
  | { qualifies: false; reason: SignedImportRefusal };

const sha256 = (s: string): string => crypto.createHash('sha256').update(s).digest('hex');
const HEX64 = /^[0-9a-f]{64}$/;

/** The JSON a value carries on the wire (no undefined, no NaN): what is digested. */
function wireJson(value: unknown): unknown {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

/** sha256 over the canonical JSON of a record. */
export function recordDigest(record: unknown): string {
  return sha256(canonicalJson(wireJson(record)));
}

/**
 * Build the proof for one signed peer import. Returns null when the record cannot be bound
 * (no attempt, no tested tree, a signature from a machine other than the record's).
 */
export function buildSignedImportProof(
  record: LocalVerifyRecord,
  ctx: { requestDigest: string; sig: MachineSignature; signedRecord: unknown; coordinatorMachineId: string; writtenAt: string },
): SignedImportProof | null {
  const a = record.attempt;
  if (!a || !ATTEMPT_ID_RE.test(a.id) || a.coordinatorMachineId !== ctx.coordinatorMachineId) return null;
  if (!isValidSha(record.mergeTree) || !HEX64.test(ctx.requestDigest)) return null;
  if (ctx.sig.machineId !== record.machineId) return null;
  // The journal record must be exactly the record the peer signed.
  const digest = recordDigest(record);
  if (recordDigest(ctx.signedRecord) !== digest) return null;
  return {
    v: 1,
    kind: SIGNED_IMPORT_PROOF_KIND,
    writtenAt: ctx.writtenAt,
    repo: record.repo,
    pr: record.pr,
    headSha: record.headSha,
    baseSha: record.baseSha,
    baseRefName: record.baseRefName,
    attemptId: a.id,
    leaseEpoch: a.leaseEpoch,
    coordinatorMachineId: ctx.coordinatorMachineId,
    peerMachineId: record.machineId,
    signerKeyHash: ctx.sig.signerKeyHash,
    sig: ctx.sig.sig,
    requestDigest: ctx.requestDigest,
    recordDigest: digest,
    signedRecordDigest: digest,
    mergeTree: record.mergeTree,
    verifierVersion: record.verifierVersion,
    policyHash: record.policyHash,
    nodeVersion: record.nodeVersion,
    outcome: record.outcome,
  };
}

const str = (v: unknown, max = 512): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

/** Strict shape check for one parsed proof line. */
export function validateSignedImportProof(v: unknown): { ok: true; proof: SignedImportProof } | { ok: false; errors: string[] } {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, errors: ['not-object'] };
  const o = v as Record<string, unknown>;
  const errors: string[] = [];
  if (o.v !== 1) errors.push('v');
  if (o.kind !== SIGNED_IMPORT_PROOF_KIND) errors.push('kind');
  if (!str(o.writtenAt, 64) || Number.isNaN(Date.parse(o.writtenAt))) errors.push('writtenAt');
  if (!str(o.repo, 200)) errors.push('repo');
  if (!(typeof o.pr === 'number' && Number.isInteger(o.pr) && o.pr >= 0)) errors.push('pr');
  for (const k of ['headSha', 'baseSha', 'mergeTree'] as const) if (!isValidSha(o[k])) errors.push(k);
  if (!str(o.baseRefName, 255)) errors.push('baseRefName');
  if (!(typeof o.attemptId === 'string' && ATTEMPT_ID_RE.test(o.attemptId))) errors.push('attemptId');
  if (!(o.leaseEpoch === null || (typeof o.leaseEpoch === 'number' && Number.isInteger(o.leaseEpoch)))) errors.push('leaseEpoch');
  for (const k of ['coordinatorMachineId', 'peerMachineId', 'signerKeyHash', 'verifierVersion', 'policyHash', 'nodeVersion'] as const) if (!str(o[k], 200)) errors.push(k);
  if (!str(o.sig, 1024)) errors.push('sig');
  for (const k of ['requestDigest', 'recordDigest', 'signedRecordDigest'] as const) if (!(typeof o[k] === 'string' && HEX64.test(o[k] as string))) errors.push(k);
  if (!(o.outcome === 'success' || o.outcome === 'failure' || o.outcome === 'error')) errors.push('outcome');
  return errors.length ? { ok: false, errors } : { ok: true, proof: o as unknown as SignedImportProof };
}

export interface SignedImportProofSnapshot {
  proofs: SignedImportProof[];
  /** Attempt ids of lines that parsed far enough to name an attempt but failed validation. */
  malformedAttempts: string[];
  /** Lines that could not be read at all (torn, not JSON, too long, no attempt id). */
  unreadable: number;
  /** The whole file was over the read bound (or could not be read): nothing qualifies. */
  tooLarge?: boolean;
}

/**
 * The reader. A record qualifies only when it carries a peer attempt dispatched by THIS
 * coordinator and a valid proof for that attempt matches every bound field.
 */
export function qualifySignedImport(
  record: LocalVerifyRecord,
  snapshot: SignedImportProofSnapshot,
  ctx: { selfMachineId: string; repo: string },
): SignedImportVerdict {
  const a = record.attempt;
  if (!a) return { qualifies: false, reason: 'no-attempt' };
  if (a.coordinatorMachineId !== ctx.selfMachineId || record.repo !== ctx.repo) return { qualifies: false, reason: 'not-this-coordinator' };
  if (snapshot.tooLarge) return { qualifies: false, reason: 'proof-file-unreadable' };
  if (snapshot.malformedAttempts.includes(a.id)) return { qualifies: false, reason: 'proof-malformed' };
  const mine = snapshot.proofs.filter((p) => p.attemptId === a.id);
  if (mine.length === 0) return { qualifies: false, reason: 'no-proof' };
  // One attempt is imported once. Two proofs for it that bind different content are ambiguous,
  // whichever one this record matches. Byte-identical duplicates (identity fields equal) are one proof.
  if (new Set(mine.map(proofIdentity)).size > 1) return { qualifies: false, reason: 'proof-ambiguous' };
  const p = mine[0];
  const why = bindingMismatch(record, recordDigest(record), p, ctx.selfMachineId);
  return why ? { qualifies: false, reason: why } : { qualifies: true, proof: p };
}

function proofIdentity(proof: SignedImportProof): string {
  return canonicalJson({ ...proof, writtenAt: null });
}

function bindingMismatch(r: LocalVerifyRecord, digest: string, p: SignedImportProof, self: string): SignedImportRefusal | null {
  if (p.coordinatorMachineId !== self) return 'binding-mismatch:coordinatorMachineId';
  if (p.repo !== r.repo) return 'binding-mismatch:repo';
  // Same attempt, same head and base, another PR or target: the journal's copy for another queued entry.
  if ((p.pr !== r.pr || p.baseRefName !== r.baseRefName) && p.headSha === r.headSha && p.baseSha === r.baseSha) return 'derived-copy';
  const pairs: Array<[keyof SignedImportProof, unknown]> = [
    ['pr', r.pr], ['baseRefName', r.baseRefName], ['headSha', r.headSha], ['baseSha', r.baseSha],
    ['leaseEpoch', r.attempt?.leaseEpoch ?? null], ['peerMachineId', r.machineId], ['mergeTree', r.mergeTree],
    ['verifierVersion', r.verifierVersion], ['policyHash', r.policyHash], ['nodeVersion', r.nodeVersion], ['outcome', r.outcome],
  ];
  for (const [k, v] of pairs) if (p[k] !== v) return `binding-mismatch:${k}`;
  if (p.recordDigest !== digest) return 'binding-mismatch:recordDigest';
  return null;
}

/** The append-only proof file. */
export class SignedImportProofStore {
  constructor(readonly path: string, private readonly cap: number = SIGNED_IMPORT_PROOF_CAP) {}

  /** Durable append: the line is fsynced before this returns. Throws on any I/O failure. */
  append(proof: SignedImportProof): void {
    const ok = validateSignedImportProof(proof);
    if (!ok.ok) throw new Error(`invalid signed-import proof: ${ok.errors.join(',')}`);
    fs.mkdirSync(path.dirname(this.path), { recursive: true });
    // A torn last line (a crash mid-append) must not swallow this proof: start it on its own line.
    const size = this.sizeBytes();
    let lead = '';
    if (size > 0) {
      const rfd = fs.openSync(this.path, 'r');
      try { const b = Buffer.alloc(1); fs.readSync(rfd, b, 0, 1, size - 1); if (b[0] !== 0x0a) lead = '\n'; } finally { fs.closeSync(rfd); }
    }
    const fd = fs.openSync(this.path, 'a');
    try {
      fs.writeSync(fd, lead + JSON.stringify(proof) + '\n'); /* state-registry: local-verify-journal */
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  }

  /** Read every line. An absent file is an empty snapshot. */
  load(): SignedImportProofSnapshot {
    let text = '';
    try {
      if (fs.statSync(this.path).size > SIGNED_IMPORT_PROOF_MAX_READ_BYTES) return { proofs: [], malformedAttempts: [], unreadable: 0, tooLarge: true };
      text = fs.readFileSync(this.path, 'utf-8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code === 'ENOENT') return { proofs: [], malformedAttempts: [], unreadable: 0 };
      return { proofs: [], malformedAttempts: [], unreadable: 0, tooLarge: true }; // @silent-fallback-ok: an unreadable file qualifies nothing (the safe direction); the reason says so
    }
    const proofs: SignedImportProof[] = [];
    const malformed = new Set<string>();
    let unreadable = 0;
    for (const raw of text.split('\n')) {
      if (!raw.trim()) continue;
      if (raw.length > MAX_LINE_CHARS) { unreadable++; continue; }
      let parsed: unknown;
      try { parsed = JSON.parse(raw); } catch { unreadable++; continue; } // @silent-fallback-ok: a torn line qualifies nothing; counted
      const v = validateSignedImportProof(parsed);
      if (v.ok) { proofs.push(v.proof); continue; }
      const id = (parsed as { attemptId?: unknown } | null)?.attemptId;
      if (typeof id === 'string' && ATTEMPT_ID_RE.test(id)) malformed.add(id); else unreadable++;
    }
    return { proofs, malformedAttempts: [...malformed], unreadable };
  }

  /** Current file size in bytes (0 when absent). */
  sizeBytes(): number {
    try { return fs.statSync(this.path).size; } catch { return 0; } // @silent-fallback-ok: absent file
  }

  /** Keep only valid proofs for the given attempts, newest last, at most `cap`. Atomic rewrite. */
  compact(keepAttemptIds: ReadonlySet<string>): { kept: number; dropped: number } {
    const snap = this.load();
    if (snap.tooLarge) {
      // Over the read bound: start over rather than read an unbounded file. Records lose their proof
      // (the safe direction: they stop qualifying), never gain one.
      fs.writeFileSync(this.path, ''); /* state-registry: local-verify-journal */
      return { kept: 0, dropped: -1 };
    }
    // Establish which attempts are refused before caps can remove conflicting rows.
    const refused = new Set(snap.malformedAttempts);
    const identities = new Map<string, string>();
    for (const proof of snap.proofs) {
      const identity = proofIdentity(proof);
      const previous = identities.get(proof.attemptId);
      if (previous !== undefined && previous !== identity) refused.add(proof.attemptId);
      identities.set(proof.attemptId, identity);
    }
    const wanted = snap.proofs
      .filter((p) => keepAttemptIds.has(p.attemptId) && !refused.has(p.attemptId))
      .slice(-this.cap);
    // Newest first under a byte budget, so a compacted file never sits near the read bound.
    const kept: SignedImportProof[] = [];
    let bytes = 0;
    for (let i = wanted.length - 1; i >= 0; i--) {
      bytes += Buffer.byteLength(JSON.stringify(wanted[i])) + 1;
      if (bytes > SIGNED_IMPORT_PROOF_KEEP_BYTES) break;
      kept.unshift(wanted[i]);
    }
    const dropped = snap.proofs.length - kept.length + snap.malformedAttempts.length + snap.unreadable;
    if (dropped === 0) return { kept: kept.length, dropped: 0 };
    fs.mkdirSync(path.dirname(this.path), { recursive: true });
    const tmp = this.path + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeSync(fd, kept.map((p) => JSON.stringify(p)).join('\n') + (kept.length ? '\n' : '')); /* state-registry: local-verify-journal */
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, this.path);
    return { kept: kept.length, dropped };
  }
}
