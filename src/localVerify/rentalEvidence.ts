/** One Linux answer inside a peer run. Only the peer can publish the aggregate. */
import { createHash, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { lstatSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import type { MachineSignature } from '../core/machineSignatureVerify.js';
import { requestDigest, signPeerResult, verifyPeerResult } from './peerResultSignature.js';
import { validateRecord, type LocalVerifyRecord } from './record.js';
import { validOrdered } from './trainDispatch.js';
import type { TrainPlan } from './trainPrefix.js';
import type { SplitReport } from './splitEvidence.js';
import type { RentalReceipt as JoinedReceipt } from './rentalRunner.js';

export interface RentalAssignment {
  purpose: 'rental-result-v1';
  attemptId: string;
  host: 'linux';
  slotId: 0 | 1;
  leaseEpoch: number;
  /** Ordinary signed request including the predicted child. */
  childDigest: string;
  bookingDigest: string;
  /** Exact partition and retry policy. */
  planDigest: string;
  orderedPlanDigest: string;
  predictedTree: string;
  peerAttempt: string;
  coordinator: string;
  generation: number;
  untilMs: number;
  repo: string;
  pr: number;
  head: string;
  base: string;
  policy: string;
  verifier: string;
  node: string;
  lock: string;
}

export interface RentalRun {
  reports: SplitReport[];
  dirty: false;
  runnerErrors: 0;
}

export interface RentalReceipt {
  record: { attemptId: string; host: 'linux' };
  run: { reportsDigest: string; dirty: false; runnerErrors: 0 };
  requestDigest: string;
  slotId: 0 | 1;
  sig: MachineSignature;
}

export interface RentalPacket extends RentalReceipt {
  reports: SplitReport[];
}

function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error('Rental evidence refused: ' + reason);
}

function fingerprint(pem: string): string {
  check(typeof pem === 'string' && pem.length <= 256 && pem.startsWith('-----BEGIN PUBLIC KEY-----'), 'expected public key');
  const key = createPublicKey(pem);
  check(key.asymmetricKeyType === 'ed25519', 'expected Ed25519');
  check(key.export({ format: 'pem', type: 'spki' }).toString().trim() === pem.trim(), 'unexpected public key data');
  return createHash('sha256').update(key.export({ format: 'der', type: 'spki' })).digest('hex');
}

/** Guest only. The private key never leaves this closure or enters the state store. */
export function createRentalSigner(attemptId: string) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const publicKeyPem = publicKey.export({ format: 'pem', type: 'spki' }).toString();
  const signerKeyHash = fingerprint(publicKeyPem);
  return {
    publicKeyPem,
    answer(digest: string, slotId: 0 | 1, run: RentalRun): RentalPacket {
      const body = { record: { attemptId, host: 'linux' as const }, requestDigest: digest, slotId,
        run: { reportsDigest: requestDigest(run.reports), dirty: run.dirty, runnerErrors: run.runnerErrors } };
      const sig = signPeerResult({
        machineId: () => attemptId,
        signerKeyHash: () => signerKeyHash,
        sign: payload => ({
          machineId: attemptId, signerKeyHash,
          sig: sign(null, Buffer.from(payload), privateKey).toString('base64'),
        }),
      }, body);
      return { ...body, sig, reports: run.reports };
    },
  };
}

interface Pin {
  digest: string;
  pem: string;
  hash: string;
  packet: string | null;
  joined: string | null;
}

interface ClaimRow {
  generation: number;
  digest: string;
  assignment: string;
  settlement: string | null;
}

interface Loss {
  generation: number;
  requestDigest: string;
  manifestDigest: string;
  serverId: string;
  reason: 'provider-zero';
}

function positiveServer(id: unknown): boolean {
  return typeof id === 'string' && /^[1-9][0-9]*$/.test(id) && Number.isSafeInteger(Number(id));
}

function claimRow(db: Database.Database): ClaimRow | undefined {
  const row = db.prepare('SELECT generation,digest,assignment,settlement FROM rental_generation WHERE singleton=1')
    .get() as ClaimRow | undefined;
  if (row) {
    const a = JSON.parse(row.assignment) as RentalAssignment;
    check(Number.isSafeInteger(row.generation) && row.generation >= 0
      && a.generation === row.generation && requestDigest(a) === row.digest, 'invalid stored assignment');
  }
  return row;
}

// Admission must stay cheap on the heartbeat path. Check presence here and
// reverify the signed reports and exact join at the final publication boundary.
function canAdvance(db: Database.Database, row: ClaimRow | undefined, generation: number): boolean {
  if (!row) return true;
  if (!row.settlement || row.generation >= generation) return false;
  if (/^[0-9a-f]{64}$/.test(row.settlement)) {
    return !!db.prepare('SELECT 1 FROM rental_evidence WHERE digest=? AND packet IS NOT NULL AND joined IS NOT NULL')
      .get(row.digest);
  }
  const loss = JSON.parse(row.settlement);
  return loss.reason === 'provider-zero' && positiveServer(loss.serverId)
    && typeof loss.manifestDigest === 'string' && /^[0-9a-f]{64}$/.test(loss.manifestDigest);
}

/** The Studio checks the compact receipt against the key attested by the signed peer.
 * Mini additionally checks the actual report bytes before saving them. */
export function verifyRentalReceipt(a: RentalAssignment, publicKeyPem: string, raw: unknown): RentalReceipt {
  return receipt(a, { digest: requestDigest(a), pem: publicKeyPem, hash: fingerprint(publicKeyPem) }, raw);
}

/**
 * Call on the original record after authenticating the Mini's exact signed answer.
 * The Mini attests the pin, partition, lock and durable join. The guest signs only
 * its own reports. Never substitute a projected landing record for that answer.
 * Check the recorded finish here so a preserved proof can be replayed later.
 * The caller also checks the current reservation and wall clock at settlement.
 */
export function validateRentalAggregate(
  record: LocalVerifyRecord, childDigest: string, train: TrainPlan,
  booking: { generation: number; untilMs: number; bookingDigest: string },
): boolean {
  try {
    const r = record.rental;
    const peer = record.attempt;
    if (!r || !peer || !validateRecord(record).ok || !Number.isSafeInteger(booking.generation) || booking.generation < 0
      || !Number.isSafeInteger(booking.untilMs) || Date.parse(record.finishedAt) >= booking.untilMs
      || record.machineId === train.leaseHolder || record.machineId === r.assignment.attemptId
      || record.rerunCutOff?.length
      || !validOrdered(train, train.cars[0].pr, record.baseSha, record.pr, record.headSha, train.mainSha)
      || train.prefix.at(-1)?.tree !== record.mergeTree
      || train.policyHash !== record.policyHash || train.verifierVersion !== record.verifierVersion
      || train.leaseHolder !== peer.coordinatorMachineId || train.leaseEpoch !== peer.leaseEpoch) return false;

    // Reconstruct the expected message rather than trusting any guest-selected identity.
    const expected: RentalAssignment = {
      purpose: 'rental-result-v1', host: 'linux', slotId: 0,
      attemptId: requestDigest([childDigest, peer.id, booking.generation]),
      childDigest, bookingDigest: booking.bookingDigest, peerAttempt: peer.id,
      coordinator: train.leaseHolder, leaseEpoch: train.leaseEpoch,
      generation: booking.generation, untilMs: booking.untilMs,
      orderedPlanDigest: requestDigest(train), predictedTree: record.mergeTree,
      repo: record.repo, pr: record.pr, head: record.headSha, base: record.baseSha,
      policy: record.policyHash, verifier: record.verifierVersion, node: record.nodeVersion,
      lock: r.assignment.lock, planDigest: r.assignment.planDigest,
    };
    if (requestDigest(expected) !== requestDigest(r.assignment)) return false;
    const compact = verifyRentalReceipt(expected, r.publicKeyPem, r.packet);
    return Object.keys(compact.record).length === 2 && Object.keys(compact.run).length === 3
      && requestDigest(compact) === r.packetDigest && requestDigest(r.packet) === r.packetDigest;
  } catch {
    return false; // @silent-fallback-ok: an unreadable guest receipt cannot qualify the aggregate
  }
}

function receipt(a: RentalAssignment, pin: Pick<Pin, 'digest' | 'hash' | 'pem'>, raw: unknown): RentalReceipt {
  check(raw && typeof raw === 'object', 'missing packet');
  const body = raw as RentalPacket;
  const refusal = verifyPeerResult(body, {
    peerMachineId: a.attemptId, requestDigest: pin.digest, slotId: a.slotId,
  }, (id, hash) => id === a.attemptId && hash === pin.hash
    ? { status: 'ok', publicKeyPem: pin.pem } : { status: 'unknown' }, Date.now());
  if (refusal) throw new Error('Rental evidence refused: ' + refusal);
  const { record, run, slotId, sig, reports } = body;
  check(record?.attemptId === a.attemptId && record.host === a.host, 'assignment');
  check(run?.dirty === false && run.runnerErrors === 0 && typeof run.reportsDigest === 'string'
    && /^[a-f0-9]{64}$/.test(run.reportsDigest), 'runner');
  if (reports !== undefined) {
    check(Array.isArray(reports) && reports.length && requestDigest(reports) === run.reportsDigest, 'reports digest');
    for (const r of reports) {
      check(r?.host === a.host && (r.exitCode === 0 || r.exitCode === 1)
        && r.signal === null && r.unhandledErrors === 0 && typeof r.json === 'string' && !('grantId' in r)
        && typeof r.rootDir === 'string' && Number.isFinite(r.seconds) && r.seconds >= 0, 'report');
    }
  }
  return { record, run, requestDigest: pin.digest, slotId,
    sig: { machineId: sig.machineId, signerKeyHash: sig.signerKeyHash, sig: sig.sig } };
}

function verified(a: RentalAssignment, pin: Pin, raw: unknown): RentalPacket {
  check(raw && typeof raw === 'object', 'missing packet');
  const packet: RentalPacket = JSON.parse(JSON.stringify(raw));
  const compact = receipt(a, pin, packet);
  check(packet.reports, 'missing reports');
  return { ...compact, reports: packet.reports };
}

function evidence(packet: RentalPacket): RentalRun {
  return { reports: packet.reports, dirty: false, runnerErrors: 0 };
}

/**
 * One persistent database per controller across attempts. The callback must read
 * the current reservation, including the ordered plan, independent of the guest.
 * A pin with no packet is incomplete, never permission to provision another guest.
 */
export class RentalEvidenceStore {
  private readonly db: Database.Database;
  private readonly owner: Database.Database;

  constructor(path: string, private readonly current: () => RentalAssignment | null) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new Database(path);
    try {
      // A reader must never stop the save of a finished half. The switch needs one moment without
      // another connection; until then the file works on in its old mode.
      try { this.db.pragma('journal_mode = WAL'); }
      catch (error) { if ((error as { code?: string }).code !== 'SQLITE_BUSY') throw error; }
      this.db.pragma('synchronous = FULL');
      this.db.exec('CREATE TABLE IF NOT EXISTS rental_generation (singleton INTEGER PRIMARY KEY CHECK(singleton=1), generation INTEGER NOT NULL, digest TEXT NOT NULL, assignment TEXT NOT NULL, settlement TEXT)');
      this.db.exec(`CREATE TABLE IF NOT EXISTS rental_history (
        generation INTEGER PRIMARY KEY, digest TEXT UNIQUE NOT NULL, assignment TEXT NOT NULL, settlement TEXT NOT NULL
      )`);
      this.db.exec(`CREATE TABLE IF NOT EXISTS rental_evidence (
        id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, assignment TEXT NOT NULL,
        hash TEXT UNIQUE NOT NULL, pem TEXT NOT NULL, until_ms INTEGER NOT NULL,
        packet TEXT, joined TEXT
      )`);
      // Keep the long-lived write reservation off the evidence database.
      // SQLite releases it on connection close or process death.
      this.owner = new Database(join(dirname(path), 'rental-owner.sqlite'), { timeout: 0 });
    } catch (error) { this.db.close(); throw error; }
  }

  /** Admission is advisory. Only the immediate transaction below spends a generation. */
  static available(booking: { stateDir: string; generation: number }): boolean {
    const file = join(booking.stateDir, 'rental.sqlite');
    try {
      if (!lstatSync(file).isFile()) return false;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === 'ENOENT';
    }
    try {
      const db = new Database(file, { readonly: true, fileMustExist: true, timeout: 0 });
      try {
        return canAdvance(db, claimRow(db), booking.generation);
      } finally { db.close(); }
    } catch { return false; } // @silent-fallback-ok: unreadable spent generations cannot admit a new run
  }

  /** Never create an empty database to verify a missing proof. */
  static proofIntact(file: string, proof: JoinedReceipt): boolean {
    try {
      if (!lstatSync(file).isFile()) return false;
      const db = new Database(file, { readonly: true, fileMustExist: true, timeout: 0 });
      try {
        const a = proof.assignment;
        const claim = claimRow(db);
        if (!claim || claim.digest !== requestDigest(a) || claim.settlement !== proof.joinDigest) return false;
        const row = db.prepare('SELECT digest,pem,hash,packet,joined FROM rental_evidence WHERE id=?')
          .get(a.attemptId) as Pin | undefined;
        if (!row?.packet || !row.joined || row.digest !== claim.digest || row.pem !== proof.publicKeyPem
          || row.hash !== fingerprint(row.pem) || requestDigest(JSON.parse(row.joined)) !== proof.joinDigest) return false;
        const packet = JSON.parse(row.packet);
        if (!Array.isArray(packet?.reports)) return false;
        const compact = receipt(a, row, packet);
        return requestDigest(compact) === proof.packetDigest && requestDigest(proof.packet) === proof.packetDigest
          && claimRow(db)?.digest === claim.digest;
      } finally { db.close(); }
    } catch { return false; } // @silent-fallback-ok: missing or damaged state cannot authorize publication
  }

  private acquireOwner(): boolean {
    if (this.owner.inTransaction) return false;
    try {
      this.owner.exec('BEGIN IMMEDIATE');
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === 'SQLITE_BUSY') return false;
      throw error;
    }
  }

  /** Recovery must acquire ownership again after fetching the signed response.
   * Never keep the ownership transaction open across a recovery network call. */
  private recover<T>(busy: T, action: () => T): T {
    if (!this.acquireOwner()) return busy;
    try { return action(); }
    finally { this.owner.exec('ROLLBACK'); }
  }

  /** Claim keeps ownership until finishClaim or close, including while the
   * provider has already reached zero and Mac lanes are still running. */
  claim(a: RentalAssignment): void {
    check(this.acquireOwner(), 'busy rental owner');
    try { this.spend(a); }
    catch (error) {
      this.owner.exec('ROLLBACK');
      throw error;
    }
  }

  private spend(a: RentalAssignment): void {
    this.db.transaction(() => {
      this.assertCurrent(requestDigest(a));
      check(Number.isSafeInteger(a.generation) && a.generation >= 0 && Date.now() < a.untilMs, 'expired claim');
      const previous = claimRow(this.db);
      check(canAdvance(this.db, previous, a.generation), 'spent booking');
      if (previous) this.db.prepare('INSERT INTO rental_history VALUES(?,?,?,?)')
        .run(previous.generation, previous.digest, previous.assignment, previous.settlement);
      const result = this.db.prepare(`INSERT INTO rental_generation VALUES(1, ?, ?, ?, NULL)
        ON CONFLICT(singleton) DO UPDATE SET generation=excluded.generation, digest=excluded.digest, assignment=excluded.assignment, settlement=NULL
        WHERE excluded.generation > rental_generation.generation AND rental_generation.settlement IS NOT NULL`)
        .run(a.generation, requestDigest(a), JSON.stringify(a));
      check(result.changes === 1, 'spent booking');
    }).immediate();
  }

  /** Available after restart even before the controller received its first request.
   * This is evidence for settlement only. Never reissue prepare or run. */
  pendingClaim(): { generation: number; requestDigest: string; assignment: RentalAssignment } | null {
    return this.recover(null, () => {
      const row = claimRow(this.db);
      if (!row || row.settlement !== null) return null;
      const a = JSON.parse(row.assignment) as RentalAssignment;
      return { generation: row.generation, requestDigest: row.digest, assignment: a };
    });
  }

  /** The installed Mini proxy calls this only after verifying the Studio's provider-zero statement. */
  settleLoss(statement: Loss): boolean {
    if (statement?.reason !== 'provider-zero' || !Number.isSafeInteger(statement.generation)
      || typeof statement.requestDigest !== 'string' || !/^[0-9a-f]{64}$/.test(statement.requestDigest)
      || typeof statement.manifestDigest !== 'string' || !/^[0-9a-f]{64}$/.test(statement.manifestDigest)
      || !positiveServer(statement.serverId)) return false;
    const { generation, requestDigest: digest, manifestDigest, serverId, reason } = statement;
    return this.recover(false, () => this.db.transaction(() => {
      const claim = claimRow(this.db);
      if (!claim || claim.digest !== digest || claim.generation !== generation || claim.settlement !== null) return false;
      return this.db.prepare(`UPDATE rental_generation SET settlement=?
        WHERE singleton=1 AND generation=? AND digest=? AND settlement IS NULL`)
        .run(JSON.stringify({ manifestDigest, serverId, reason }), generation, digest).changes === 1;
    }).immediate());
  }

  finishClaim(a: RentalAssignment, expectedJoin?: string): void {
    check(this.owner.inTransaction, 'missing rental owner');
    this.db.transaction(() => {
      const row = this.find(a);
      check(row?.joined && row.packet, 'missing joined proof');
      const digest = requestDigest(JSON.parse(row.joined));
      check(!expectedJoin || expectedJoin === digest, 'join conflict');
      this.assertCurrent(row.digest);
      check(Date.now() < a.untilMs, 'expired');
      check(this.db.prepare(`UPDATE rental_generation SET settlement=?
        WHERE singleton=1 AND generation=? AND digest=? AND settlement IS NULL`)
        .run(digest, a.generation, row.digest).changes === 1, 'claim mismatch');
    }).immediate();
    this.owner.exec('ROLLBACK');
  }

  close(): void {
    try { this.db.close(); }
    finally { this.owner.close(); }
  }

  private assertCurrent(digest: string): void {
    check(requestDigest(this.current()) === digest, 'stale reservation');
  }

  private assertWritable(digest: string): void {
    const claim = claimRow(this.db);
    check(!claim || (this.owner.inTransaction && claim.digest === digest && claim.settlement === null), 'retired rental claim');
  }

  private find(a: RentalAssignment): Pin | undefined {
    const digest = requestDigest(a);
    this.assertCurrent(digest);
    const row = this.db.prepare('SELECT digest,pem,hash,packet,joined FROM rental_evidence WHERE id=?')
      .get(a.attemptId) as Pin | undefined;
    check(!row || row.digest === digest, 'assignment conflict');
    return row;
  }

  pin(a: RentalAssignment, publicKeyPem: string): string {
    check(a.purpose === 'rental-result-v1' && a.host === 'linux' && (a.slotId === 0 || a.slotId === 1)
      && [a.attemptId, a.childDigest, a.bookingDigest, a.planDigest, a.orderedPlanDigest, a.predictedTree, a.peerAttempt,
        a.coordinator, a.repo, a.head, a.base, a.policy, a.verifier, a.node, a.lock]
        .every(s => typeof s === 'string' && s.trim())
      && [a.leaseEpoch, a.generation, a.pr, a.untilMs].every(n => Number.isSafeInteger(n) && n >= 0)
      && a.pr > 0, 'invalid assignment');
    const hash = fingerprint(publicKeyPem);
    const pem = createPublicKey(publicKeyPem).export({ format: 'pem', type: 'spki' }).toString();
    const digest = requestDigest(a);
    return this.db.transaction(() => {
      const row = this.find(a);
      this.assertWritable(digest);
      check(Date.now() < a.untilMs, 'expired');
      check(!row || row.hash === hash, 'key conflict');
      if (!row) this.db.prepare(`INSERT INTO rental_evidence(id,digest,assignment,hash,pem,until_ms)
        VALUES(?,?,?,?,?,?)`).run(a.attemptId, digest, JSON.stringify(a), hash, pem, a.untilMs);
      return digest;
    }).immediate();
  }

  /** validate must synchronously check exact files, report schema and retry grants against the trusted partition. */
  consume(a: RentalAssignment, raw: unknown, validate: (run: RentalRun) => void): RentalRun {
    const pin = this.find(a);
    check(pin, 'missing pin');
    const packet = verified(a, pin, raw);
    const json = JSON.stringify(packet);
    if (!pin.packet) {
      const result: unknown = validate(structuredClone(evidence(packet)));
      check(!(result instanceof Promise) && result !== false, 'validation');
    }
    return this.db.transaction(() => {
      this.assertCurrent(pin.digest);
      const row = this.find(a);
      check(row && row.hash === pin.hash, 'changed pin');
      if (row.packet) {
        const saved = verified(a, row, JSON.parse(row.packet));
        check(requestDigest(saved) === requestDigest(packet), 'packet conflict');
        return evidence(saved);
      }
      this.assertWritable(pin.digest);
      check(this.db.prepare(`UPDATE rental_evidence SET packet=?
        WHERE digest=? AND packet IS NULL AND until_ms>?`).run(json, pin.digest, Date.now()).changes === 1, 'expired');
      return evidence(packet);
    }).immediate();
  }

  saveJoin(a: RentalAssignment, joined: unknown): void {
    const json = JSON.stringify(joined);
    check(json && json !== 'null', 'missing join');
    this.db.transaction(() => {
      const row = this.find(a);
      check(row?.packet, 'missing packet');
      if (row.joined) {
        check(requestDigest(JSON.parse(row.joined)) === requestDigest(joined), 'join conflict');
        return;
      }
      this.assertCurrent(row.digest);
      this.assertWritable(row.digest);
      check(this.db.prepare(`UPDATE rental_evidence SET joined=?
        WHERE digest=? AND packet IS NOT NULL AND joined IS NULL AND until_ms>?`)
        .run(json, row.digest, Date.now()).changes === 1, 'expired');
    }).immediate();
  }

  load(a: RentalAssignment): { run?: RentalRun; joined?: unknown } | null {
    const row = this.find(a);
    if (!row) return null;
    const run = row.packet ? evidence(verified(a, row, JSON.parse(row.packet))) : undefined;
    this.assertCurrent(row.digest);
    return { run, joined: row.joined ? JSON.parse(row.joined) : undefined };
  }
}
