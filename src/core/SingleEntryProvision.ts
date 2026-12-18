/**
 * Single-entry provision — the SENDER-ONLY operation that delivers exactly ONE vault entry to
 * exactly ONE enrolled same-agent machine, once per explicit request
 * (docs/specs/single-entry-provision.md).
 *
 * Authority is one machine-local file on the SENDING machine, separate from the bulk push switch:
 *
 *   <stateDir>/machine/single-entry-provision-allow.json   (e.g. .instar/machine/...)
 *   [{ "entry": "authToken", "machineId": "m_..." }]
 *
 * Absent, unreadable, malformed or empty = off. It is a list of exact {entry, machineId} PAIRS (never
 * entries x machines); entries are further limited to PROVISION_ENTRY_ALLOWLIST (only `authToken`).
 * It sits beside the host-written Threadline pairing policy in `machine/`, the existing machine-local
 * boundary: no code writes it, the files API refuses that folder (IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS),
 * backups and restores skip it (BackupManager), FileClassifier never stages it for git-sync and the
 * gitignore migration lists it. Only a person editing the file on this machine sets it. It is read
 * from disk with readFileSync + JSON.parse at EVERY authority check (no cache), so removing a pair or
 * the file stops sending at once. `pushEnabled` is never read or changed here; there is no fallback
 * to bulk push, no automatic sender and no standalone signer.
 *
 * Spent request ids are never forgotten. The server-written journal lives in the machine-local state
 * folder (`state/machine-local/`), which backups, restores and git-sync also skip.
 *
 * Reused, unchanged: SecretSync's `filterSecretsForSync` (every local-only / metered / drop /
 * passkey exclusion), `buildSecretShareCommand` (X25519 seal to the recipient's registry key), the
 * signed mesh client (one attempt, no transport retry) and the receiver's existing `secret-share`
 * handler. Nothing on the receiving side changes.
 *
 * Known limit (receiver unchanged): the receiver applies the share with SecretStore.set, a
 * read-modify-write of the whole vault with no cross-process lock. It is synchronous inside the
 * receiving server, but another process writing that vault at the same moment can lose one of the
 * two writes. Deliver while nothing else writes the recipient's vault.
 *
 * Never in any log, error, journal, argv or response: the entry value, a digest of it, or a
 * decrypted payload. The source revision comes from vault-file metadata, never content.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Secrets } from './SecretStore.js';
import { buildSecretShareCommand, filterSecretsForSync, type SecretShareCommand } from './SecretSync.js';

/** The machine-local allow file, relative to the state dir (`.instar`). Written only by a person on this machine. */
export const SINGLE_ENTRY_PROVISION_ALLOW_FILE = path.join('machine', 'single-entry-provision-allow.json');
/** The ONLY entries this operation may ever send: top-level scalar names, never paths. */
export const PROVISION_ENTRY_ALLOWLIST: readonly string[] = Object.freeze(['authToken']);
const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/;
const MACHINE_ID = /^m_[0-9A-Za-z_-]{1,64}$/;
/** The server-written journal, in the existing machine-local state folder. */
export const PROVISION_JOURNAL_FILE = path.join('state', 'machine-local', 'single-entry-provision-journal.json');
/** Spent ids are never dropped; at this many records new requests are refused instead. */
export const PROVISION_JOURNAL_MAX_RECORDS = 5000;

/**
 * Read the allow file fresh from disk (no cache). Any error, a missing file or invalid JSON returns
 * undefined, which parseProvisionAllow turns into NO pairs.
 */
export function readProvisionAllowFile(stateDir: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(path.join(stateDir, SINGLE_ENTRY_PROVISION_ALLOW_FILE), 'utf8'));
  } catch {
    return undefined; // @silent-fallback-ok: missing or unreadable authority means no pairs (fail closed)
  }
}

export interface ProvisionAllowPair { entry: string; machineId: string }

/**
 * Parse the setting. Anything malformed yields NO pairs (fail closed): a non-array, a pair with any
 * extra field, an entry outside PROVISION_ENTRY_ALLOWLIST, a machine id that is not `m_...`, a pair
 * naming this machine, or a duplicate pair.
 */
export function parseProvisionAllow(raw: unknown, selfMachineId?: string | null): ProvisionAllowPair[] {
  if (!Array.isArray(raw)) return [];
  const out: ProvisionAllowPair[] = [];
  const seen = new Set<string>();
  for (const p of raw) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return [];
    const keys = Object.keys(p).sort();
    if (keys.length !== 2 || keys[0] !== 'entry' || keys[1] !== 'machineId') return [];
    const { entry, machineId } = p as { entry: unknown; machineId: unknown };
    if (typeof entry !== 'string' || !PROVISION_ENTRY_ALLOWLIST.includes(entry)) return [];
    if (typeof machineId !== 'string' || !MACHINE_ID.test(machineId)) return [];
    if (selfMachineId && machineId === selfMachineId) return [];
    const k = `${entry}\n${machineId}`;
    if (seen.has(k)) return [];
    seen.add(k);
    out.push({ entry, machineId });
  }
  return out;
}

export type ProvisionState =
  | 'refused'          // refused before anything was consumed or sent
  | 'consumed'         // request consumed durably; dispatch in flight (a crash here reads back as unknown)
  | 'acknowledged'     // the peer answered 200 naming the entry as stored (an unsigned reply; not proof of use)
  | 'refused-by-peer'  // the peer's mesh layer (or the local fence) refused before its handler: nothing written
  | 'unknown';         // timeout / transport error / ambiguous answer / crash after consume — never replayed

export interface ProvisionBinding {
  agentId: string;
  sourceMachineId: string;
  targetMachineId: string;
  /** sha256 over the target's CURRENT registry signing + encryption public keys (public material). */
  targetKeyFingerprint: string;
  entry: string;
  /** The lead lease generation this machine held when the attempt was bound. */
  leadGeneration: string;
  /** Opaque vault revision from file metadata — never value-derived. */
  sourceRevision: string;
}

export interface ProvisionRecord {
  requestId: string;
  state: ProvisionState;
  /** What was asked (names only), so a reused request id with a different ask is refused. */
  request: { targetMachineId: string; entry: string };
  binding: ProvisionBinding | null;
  reason?: string;
  createdAt: string;
  updatedAt: string;
  /** Delivery facts only (status and the entry NAME when the peer named it). */
  delivery?: { status?: number; storedNames?: string[] };
}

const UNRESOLVED: ReadonlySet<ProvisionState> = new Set<ProvisionState>(['consumed', 'unknown']);

/** File operations the journal uses; injectable so tests can fail a write or an fsync. */
export interface JournalIo {
  writeSync: (fd: number, buf: Buffer) => number;
  /** `target` names what is being synced (the temp file, the journal folder, or a parent folder). */
  fsyncSync: (fd: number, target: string) => void;
}

/**
 * Durable journal, fail closed. A read failure throws (the route then stays 503). Every write checks
 * the full byte count, fsyncs the file, renames it into place, then fsyncs the journal folder AND its
 * parent folders up to the state directory (so a folder created on first use is itself durable). These
 * folder fsyncs run on EVERY write, never only when the folder was just created, so a retry after a
 * failed parent fsync redoes it. Any failure throws, and the in-memory view changes only after every
 * fsync succeeded. Records are never removed, so a spent request id can never be reused; at the cap
 * new requests are refused. A record left `consumed` by a crash is read back as `unknown`, never replayed.
 */
export class ProvisionJournal {
  readonly file: string;
  private readonly stateDir: string;
  private records: Record<string, ProvisionRecord>;
  private readonly io: JournalIo;
  readonly maxRecords: number;

  constructor(stateDir: string, opts: { io?: Partial<JournalIo>; maxRecords?: number } = {}) {
    this.file = path.join(stateDir, PROVISION_JOURNAL_FILE);
    this.stateDir = stateDir;
    this.io = { writeSync: (fd, buf) => fs.writeSync(fd, buf), fsyncSync: (fd) => fs.fsyncSync(fd), ...opts.io };
    this.maxRecords = opts.maxRecords ?? PROVISION_JOURNAL_MAX_RECORDS;
    this.records = this.load();
  }

  private load(): Record<string, ProvisionRecord> {
    if (!fs.existsSync(this.file)) return {};
    const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as { v?: number; records?: Record<string, ProvisionRecord> };
    if (raw?.v !== 1 || !raw.records || typeof raw.records !== 'object') throw new Error('provision journal unreadable');
    for (const r of Object.values(raw.records)) if (r.state === 'consumed') { r.state = 'unknown'; r.reason = 'restart-after-consume'; }
    return raw.records;
  }

  get(requestId: string): ProvisionRecord | null { return this.records[requestId] ?? null; }
  list(): ProvisionRecord[] { return Object.values(this.records).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)); }
  size(): number { return Object.keys(this.records).length; }
  /** True when a NEW request id can no longer be recorded (spent ids are never dropped to make room). */
  full(): boolean { return this.size() >= this.maxRecords; }

  /** An unresolved record for this target + entry, if any: it blocks every new request for that pair. */
  unresolvedFor(targetMachineId: string, entry: string): ProvisionRecord | null {
    return this.list().find((r) => r.binding && UNRESOLVED.has(r.state) && r.binding.targetMachineId === targetMachineId && r.binding.entry === entry) ?? null;
  }

  /**
   * Persist one record durably. Throws on a short write, a failed file fsync, a failed rename, or a
   * failed fsync of the journal folder or any parent folder up to the state directory. The in-memory
   * view changes ONLY after all of that succeeded: a failure leaves it exactly as it was.
   */
  put(rec: ProvisionRecord): void {
    if (!this.records[rec.requestId] && this.full()) throw new Error('provision journal full');
    const next = { ...this.records, [rec.requestId]: rec };
    const dir = path.dirname(this.file);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const buf = Buffer.from(JSON.stringify({ v: 1, records: next }), 'utf8');
    const fd = fs.openSync(tmp, 'w', 0o600);
    try {
      // One write that must report the full byte count; anything less is a failure, never a retry.
      const n = this.io.writeSync(fd, buf);
      if (n !== buf.length) throw new Error('provision journal short write');
      this.io.fsyncSync(fd, tmp);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, this.file);
    // The journal folder (holds the renamed entry), then every parent up to and including the state
    // directory (holds the folder entries, which mkdir may have just created). Always, on every write.
    for (const d of this.durableDirs(dir)) {
      const dfd = fs.openSync(d, 'r');
      try { this.io.fsyncSync(dfd, d); } finally { fs.closeSync(dfd); }
    }
    this.records = next;
  }

  /** The journal folder and its parents up to and including the state directory, innermost first. */
  private durableDirs(dir: string): string[] {
    const out: string[] = [];
    const root = path.resolve(this.stateDir);
    let d = path.resolve(dir);
    for (;;) {
      out.push(d);
      if (d === root) break;
      const up = path.dirname(d);
      if (up === d || !(d + path.sep).startsWith(root + path.sep)) break;
      d = up;
    }
    return out;
  }

  /**
   * Hold a record in memory after a failed durable write, then write it to disk best-effort. Used to
   * spend a request id that was never sent (`refused`), and to keep a dispatched request whose
   * settlement could not be made durable as `unknown`, which blocks its target + entry. If the disk
   * write also fails, the in-memory hold still applies for the life of this process; on disk the
   * record reads as whatever last became durable (a crash-left `consumed` reads back as `unknown`).
   */
  burn(rec: ProvisionRecord): void {
    this.records = { ...this.records, [rec.requestId]: rec };
    try { this.put(rec); } catch { /* @silent-fallback-ok: the in-memory hold already refuses the id (and, for unknown, blocks the pair); never resent */ }
  }
}

export interface ProvisionTarget {
  machineId: string;
  url: string;
  signingPublicKeyPem: string;
  /** base64 SPKI DER of the recipient's X25519 key (what buildSecretShareCommand seals to). */
  encryptionPublicKeyB64: string;
}

export interface SingleEntryProvisionDeps {
  agentId: string;
  /** The allow list, read FRESH from disk on every call (readProvisionAllowFile); never a cached value. */
  allowSetting: () => unknown;
  selfMachineId: () => string | null;
  /** The lead lease: whether THIS machine holds it, and its generation. null = unknown (refused). */
  lead: () => { holder: boolean; generation: string } | null;
  /** Registry-only resolution of an ACTIVE, distinct, same-agent machine by id (never by nickname). */
  resolveTarget: (machineId: string) => { ok: true; target: ProvisionTarget } | { ok: false; reason: string };
  /** Read ONE top-level vault entry inside the service. Throws when the vault is unreadable. */
  readEntry: (name: string) => unknown;
  /** Opaque vault revision (file metadata). null = vault unavailable. */
  sourceRevision: () => string | null;
  /** One signed `secret-share` to one peer; throws on transport error/timeout. No retry. */
  send: (target: ProvisionTarget, command: SecretShareCommand) => Promise<{ status: number; ok: boolean; result?: unknown; reason?: string }>;
  journal: ProvisionJournal;
  now?: () => number;
  log?: (msg: string) => void;
}

export interface ProvisionRequest { [k: string]: unknown }
export interface ProvisionOutcome { httpStatus: number; record: ProvisionRecord | null; error?: string }

function keyFingerprint(t: ProvisionTarget): string {
  return crypto.createHash('sha256').update(`${t.signingPublicKeyPem}\n${t.encryptionPublicKeyB64}`).digest('hex').slice(0, 32);
}

export class SingleEntryProvision {
  /** Serializes by target + entry across callers inside this process. */
  private readonly inFlight = new Set<string>();
  constructor(private readonly d: SingleEntryProvisionDeps) {}

  private iso(): string { return new Date((this.d.now ?? Date.now)()).toISOString(); }

  /** True when the setting allows at least one pair (the route answers 503 otherwise). */
  enabled(): boolean { return this.allow().length > 0; }
  private allow(): ProvisionAllowPair[] {
    let self: string | null = null;
    try { self = this.d.selfMachineId(); } catch { /* @silent-fallback-ok: an unknown self id only skips the self-pair check here; bind() refuses without an identity */ self = null; }
    return parseProvisionAllow(this.d.allowSetting(), self);
  }
  get(requestId: string): ProvisionRecord | null { return this.d.journal.get(requestId); }
  list(): ProvisionRecord[] { return this.d.journal.list(); }

  async provision(req: ProvisionRequest): Promise<ProvisionOutcome> {
    const allow = this.allow();
    if (allow.length === 0) return { httpStatus: 503, record: null, error: 'single-entry-provision-off' };
    const extra = Object.keys(req).filter((k) => !['requestId', 'targetMachineId', 'entry'].includes(k));
    if (extra.length > 0) return { httpStatus: 400, record: null, error: `unsupported-fields:${extra.sort().join(',')}` };
    const requestId = typeof req.requestId === 'string' && REQUEST_ID.test(req.requestId) ? req.requestId : null;
    if (!requestId) return { httpStatus: 400, record: null, error: 'requestId must be 8-80 characters of [A-Za-z0-9_-]' };
    const targetMachineId = typeof req.targetMachineId === 'string' && MACHINE_ID.test(req.targetMachineId) ? req.targetMachineId : null;
    if (!targetMachineId) return { httpStatus: 400, record: null, error: 'targetMachineId must be a machine id (m_...)' };
    const entry = req.entry === undefined ? 'authToken' : req.entry;
    if (typeof entry !== 'string' || !PROVISION_ENTRY_ALLOWLIST.includes(entry)) return { httpStatus: 400, record: null, error: 'entry-not-allowed' };

    // A request id is single-use: a repeat returns its recorded state and never sends again.
    const prior = this.d.journal.get(requestId);
    if (prior) {
      if (prior.request?.targetMachineId !== targetMachineId || prior.request?.entry !== entry) {
        return { httpStatus: 409, record: null, error: 'request-id-reused-for-a-different-request' };
      }
      return { httpStatus: 200, record: prior };
    }
    // Spent ids are never dropped to make room: a full journal refuses new requests instead.
    if (this.d.journal.full()) return { httpStatus: 503, record: null, error: 'journal-full' };

    const lockKey = `${targetMachineId}\n${entry}`;
    if (this.inFlight.has(lockKey)) return { httpStatus: 409, record: null, error: 'target-busy' };
    this.inFlight.add(lockKey);
    try {
      return await this.run(requestId, { targetMachineId, entry }, allow);
    } finally {
      this.inFlight.delete(lockKey);
    }
  }

  private refuse(requestId: string, request: ProvisionRecord['request'], reason: string, httpStatus: number, binding: ProvisionBinding | null = null): ProvisionOutcome {
    // Recorded, so the same request id answers the same way. A failed write still refuses.
    const t = this.iso();
    const rec: ProvisionRecord = { requestId, state: 'refused', request, binding, reason, createdAt: t, updatedAt: t };
    try { this.d.journal.put(rec); } catch { this.d.journal.burn(rec); return { httpStatus: 503, record: rec, error: 'journal-write-failed' }; }
    return { httpStatus, record: rec, error: reason };
  }

  /** Every binding fact, from trusted local state only (never the request body). */
  private bind(request: ProvisionRecord['request']): { ok: true; binding: ProvisionBinding; target: ProvisionTarget } | { ok: false; reason: string; status: number } {
    const { targetMachineId, entry } = request;
    if (!this.allow().some((p) => p.entry === entry && p.machineId === targetMachineId)) return { ok: false, reason: 'pair-not-allowed', status: 403 };
    const self = this.d.selfMachineId();
    if (!self) return { ok: false, reason: 'no-machine-identity', status: 409 };
    if (self === targetMachineId) return { ok: false, reason: 'target-is-self', status: 400 };
    const lead = this.d.lead();
    if (!lead) return { ok: false, reason: 'lead-unknown', status: 409 };
    if (!lead.holder) return { ok: false, reason: 'not-lead', status: 409 };
    const r = this.d.resolveTarget(targetMachineId);
    if (!r.ok) return { ok: false, reason: `target-${r.reason}`, status: 409 };
    if (r.target.machineId !== targetMachineId) return { ok: false, reason: 'target-identity-mismatch', status: 409 };
    const sourceRevision = this.d.sourceRevision();
    if (!sourceRevision) return { ok: false, reason: 'vault-unavailable', status: 503 };
    return {
      ok: true,
      target: r.target,
      binding: { agentId: this.d.agentId, sourceMachineId: self, targetMachineId, targetKeyFingerprint: keyFingerprint(r.target), entry, leadGeneration: lead.generation, sourceRevision },
    };
  }

  private async run(requestId: string, request: ProvisionRecord['request'], allow: ProvisionAllowPair[]): Promise<ProvisionOutcome> {
    const { targetMachineId, entry } = request;
    if (!allow.some((p) => p.entry === entry && p.machineId === targetMachineId)) return this.refuse(requestId, request, 'pair-not-allowed', 403);
    const blocking = this.d.journal.unresolvedFor(targetMachineId, entry);
    if (blocking) return { httpStatus: 409, record: blocking, error: 'target-has-unresolved-result' };
    const b = this.bind(request);
    if (!b.ok) return this.refuse(requestId, request, b.reason, b.status);
    const { binding, target } = b;

    let value: unknown;
    try { value = this.d.readEntry(entry); } catch { return this.refuse(requestId, request, 'vault-unreadable', 503, binding); }
    // @silent-fallback-ok: an unreadable vault is a named 503 refusal recorded in the journal, not a fallback; the later `value = undefined` clears the secret
    if (typeof value !== 'string' || value.length === 0) return this.refuse(requestId, request, 'entry-absent-or-not-scalar', 409, binding);
    // Every existing exclusion still applies; the result must be exactly the one entry.
    const one = filterSecretsForSync({ [entry]: value } as Secrets, '', { recipientMachineId: targetMachineId, designation: null });
    value = undefined;
    if (Object.keys(one).length !== 1 || !(entry in one)) return this.refuse(requestId, request, 'entry-excluded-by-sync-policy', 409, binding);

    let command: SecretShareCommand;
    try { command = buildSecretShareCommand(one, { machineId: target.machineId, encryptionPublicKey: target.encryptionPublicKeyB64 }); }
    catch { return this.refuse(requestId, request, 'seal-failed', 409, binding); }

    // Recheck local authority, lead, recipient key and vault revision immediately before dispatch.
    const re = this.bind(request);
    if (!re.ok) return this.refuse(requestId, request, `stale:${re.reason}`, re.status, binding);
    if ((Object.keys(binding) as (keyof ProvisionBinding)[]).some((k) => binding[k] !== re.binding[k])) {
      return this.refuse(requestId, request, 'stale:binding-changed', 409, binding);
    }

    // Durably consume the request BEFORE sending. A failed write sends nothing.
    const t = this.iso();
    const rec: ProvisionRecord = { requestId, state: 'consumed', request, binding, createdAt: t, updatedAt: t };
    try { this.d.journal.put(rec); } catch {
      // Not provably durable (short write, file or folder fsync failed): send nothing, and spend the id
      // for good so it is never retried or reused.
      const spent: ProvisionRecord = { ...rec, state: 'refused', reason: 'journal-not-durable', updatedAt: this.iso() };
      this.d.journal.burn(spent);
      return { httpStatus: 503, record: spent, error: 'journal-write-failed' };
    }

    let res: { status: number; ok: boolean; result?: unknown; reason?: string };
    try { res = await this.d.send(target, command); }
    catch { return this.settle(rec, 'unknown', 'transport-error-or-timeout', undefined); }

    if (res.ok) {
      const stored = (res.result as { stored?: unknown } | undefined)?.stored;
      const named = Array.isArray(stored) && stored.includes(entry);
      return this.settle(rec, named ? 'acknowledged' : 'unknown', named ? undefined : 'peer-reply-did-not-name-entry', { status: res.status, storedNames: named ? [entry] : [] });
    }
    // 401/403/404/409 come from the peer's mesh acceptance layer (or the local build fence) before any handler.
    const preHandler = [401, 403, 404, 409].includes(res.status);
    return this.settle(rec, preHandler ? 'refused-by-peer' : 'unknown', preHandler ? `peer-refused-${res.status}` : `peer-status-${res.status}`, { status: res.status });
  }

  private settle(rec: ProvisionRecord, state: ProvisionState, reason: string | undefined, delivery: ProvisionRecord['delivery']): ProvisionOutcome {
    const done: ProvisionRecord = { ...rec, state, reason, delivery, updatedAt: this.iso() };
    try { this.d.journal.put(done); } catch {
      // The outcome is not durable. Hold the request as `unknown` in memory (GET answers unknown, and
      // the target + entry stay blocked for every other request id) until manual reconciliation.
      // Never resend.
      const held: ProvisionRecord = { ...rec, state: 'unknown', reason: 'journal-write-failed-after-dispatch', delivery, updatedAt: this.iso() };
      this.d.journal.burn(held);
      return { httpStatus: 503, record: held, error: 'journal-write-failed' };
    }
    this.d.log?.(`[single-entry-provision] request ${done.requestId}: ${state} (target ${done.binding?.targetMachineId ?? '?'})`);
    return { httpStatus: state === 'acknowledged' ? 200 : state === 'unknown' ? 202 : 409, record: done };
  }
}

/** Opaque vault revision from file metadata only (never content). null when the vault file is absent/unreadable. */
export function vaultMetadataRevision(stateDir: string): string | null {
  try {
    const st = fs.statSync(path.join(stateDir, 'secrets', 'config.secrets.enc'), { bigint: true });
    return crypto.createHash('sha256').update(`${st.ino}:${st.mtimeNs}:${st.ctimeNs}`).digest('hex').slice(0, 24);
  } catch {
    return null; // @silent-fallback-ok: no readable vault means the caller refuses with vault-unavailable
  }
}
