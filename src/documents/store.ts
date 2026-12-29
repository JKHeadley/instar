/**
 * Instar Documents — the on-disk row store, ingest pipeline and export (spec §3.4, §5).
 *
 * Layout under `<stateDir>/documents/` (0700; files 0600):
 *   rows/<sha256(docId)>.jsonl   one document's rows, appended and fsynced before acknowledging
 *   blobs/<sha256(docId)>/…      salted content blobs (blobs.ts)
 *   origin-index.jsonl           (origin/incarnation, seq) → docKey, so "rows beyond a vector" is a seek
 *   pending.jsonl                rows whose standing can't be decided yet (waiting on team rows)
 *   purged.json / pruned.json    purged documents and pruned versions: their blobs are refused again
 *
 * Ingest order for every row, local or from a peer: structural validation → signature → chain
 * position → standing (from the immutable team rows its `access` names) → append. A row whose
 * standing can't be decided yet is held as pending and re-checked when the team log advances; a row
 * that fails is ignored and counted, never applied.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MachineKeyLookup, MachineSigner } from '../core/AppRecordSignatures.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { BlobStore, checkBlob, type Blob } from './blobs.js';
import { rowHash, signRow, verifyRowSignature } from './chain.js';
import { blobHashesOf, rowKeyOf, streamOf, validateRow, type DocRow, type RowBody, type RowKey, type UnsignedDocRow, type Vector } from './rows.js';

export const docKeyOf = (docId: string): string => crypto.createHash('sha256').update(docId, 'utf8').digest('hex');

/** The standing re-check against the team rows a row's `access` names (fold of the team log). */
export type StandingCheck = (row: DocRow) => 'ok' | 'denied' | 'pending';

export interface RefusedPlace { s: string; seq: number; hash: string; reason: string }

export interface StoreHealth {
  pending: number;
  oldestPendingAt: string | null;
  ignored: Record<string, number>;
  rows: number;
}

/**
 * A device-signed row's event id is derived from the device and its request id (§3.6), so the same
 * signed request names the same event on every machine; other rows get a fresh uuid.
 */
function requestKeyOf(r: DocRow): string | null {
  const a = r.actor;
  return (a.type === 'person' || a.type === 'owner-phone') && a.signedOrigin?.requestId ? `${a.signedOrigin.deviceId}|${a.signedOrigin.requestId}` : null;
}

function eventIdFor(actor: DocRow['actor']): string {
  if ((actor.type === 'person' || actor.type === 'owner-phone') && actor.signedOrigin?.requestId) {
    const h = crypto.createHash('sha256').update(`${actor.signedOrigin.deviceId}|${actor.signedOrigin.requestId}`).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  }
  return crypto.randomUUID();
}

/** Why a held row is left out of every read. `restored`: it came back from a backup and may not be read here (markRestored). */
type HiddenWhy = 'origin-pending' | 'origin-held' | 'origin-denied' | 'standing' | 'restored';

export type IngestResult = 'applied' | 'duplicate' | 'pending' | { ignored: string };

export class DocumentStore {
  readonly dir: string;
  readonly blobs: BlobStore;
  private readonly rowsDir: string;
  private readonly indexFile: string;
  private readonly pendingFile: string;
  private readonly purgedFile: string;
  private readonly prunedFile: string;
  /**
   * Rows whose chain position is proven but whose device origin is not verifiable here yet (the
   * device key or its binding has not arrived), or was found wrong later. Kept in the chain so later
   * rows of the same machine still apply, but left out of every read (`rowsOf`). Value: why.
   */
  private hidden = new Map<string, HiddenWhy>();
  private readonly hiddenFile: string;
  private readonly refusedFile: string;
  private readonly incarnationFile: string;
  /** Hash per held row key, to tell a duplicate from a fork. */
  private hashes = new Map<string, string>();
  /** In memory: row keys held, per-origin head (seq + hash), per-doc row lists (metadata only). */
  private held = new Set<string>();
  private heads = new Map<string, { seq: number; hash: string }>();
  private byDoc = new Map<string, DocRow[]>();
  private pending = new Map<string, DocRow>();
  /** Rows in the pending file. Between writes rows only leave `pending`, so an equal count means the file is current. */
  private pendingOnDisk = 0;
  private purged = new Set<string>();
  private pruned = new Map<string, Set<string>>();
  private ignored: Record<string, number> = {};
  private incarnation: string;

  constructor(stateDir: string, private readonly opts: {
    signer: MachineSigner | null;
    keyLookup: MachineKeyLookup;
    standing: StandingCheck;
    incarnation?: string;
    /** Re-checks the device signature behind a person or owner row (originCheck.ts). Production always sets it. */
    origin?: (row: DocRow, usedRequestIds: ReadonlySet<string>) => 'ok' | 'denied' | 'pending' | 'held';
    /** Told of each row once it is readable here (written here, synced in, or verified late). Never throws into the store. */
    onApplied?: (row: DocRow) => void;
  }) {
    this.dir = path.join(stateDir, 'documents');
    this.rowsDir = path.join(this.dir, 'rows');
    this.indexFile = path.join(this.dir, 'origin-index.jsonl');
    this.pendingFile = path.join(this.dir, 'pending.jsonl');
    this.purgedFile = path.join(this.dir, 'purged.json');
    this.prunedFile = path.join(this.dir, 'pruned.json');
    this.hiddenFile = path.join(this.dir, 'hidden.json');
    this.refusedFile = path.join(this.dir, 'refused.jsonl');
    fs.mkdirSync(this.rowsDir, { recursive: true, mode: 0o700 });
    this.blobs = new BlobStore(path.join(this.dir, 'blobs'));
    this.incarnationFile = path.join(this.dir, 'incarnation.json');
    this.incarnation = opts.incarnation ?? readJson<string>(this.incarnationFile) ?? 'i1';
    this.load();
  }

  // ── Boot ────────────────────────────────────────────────────────────────────────────

  private load(): void {
    this.purged = new Set(readJson<string[]>(this.purgedFile) ?? []);
    for (const [doc, ids] of Object.entries(readJson<Record<string, string[]>>(this.prunedFile) ?? {})) this.pruned.set(doc, new Set(ids));
    for (const file of safeReaddir(this.rowsDir)) {
      if (!file.endsWith('.jsonl')) continue;
      for (const row of readJsonl<DocRow>(path.join(this.rowsDir, file))) this.remember(row);
    }
    // Refused rows keep their place in their origin's chain (content discarded), so later rows apply.
    for (const m of readJsonl<{ s: string; seq: number; hash: string; reason: string }>(this.refusedFile)) {
      const key = `${m.s}#${m.seq}`;
      if (this.held.has(key)) continue;
      this.held.add(key);
      this.hashes.set(key, m.hash);
      const head = this.heads.get(m.s);
      if (!head || m.seq > head.seq) this.heads.set(m.s, { seq: m.seq, hash: m.hash });
    }
    const waiting = readJsonl<DocRow>(this.pendingFile);
    this.pendingOnDisk = waiting.length;
    for (const row of waiting) if (!this.held.has(rowKeyOf(row))) this.pending.set(rowKeyOf(row), row);
    for (const [k, why] of Object.entries(readJson<Record<string, HiddenWhy>>(this.hiddenFile) ?? {})) this.hidden.set(k, why);
  }

  private writeHidden(): void {
    SafeFsExecutor.atomicWriteJsonSync(this.hiddenFile, Object.fromEntries(this.hidden), { operation: 'documents.hidden', mode: 0o600 });
  }

  /** How many rows this store has taken in since it was opened. */
  taken = 0;

  private remember(row: DocRow): void {
    const k = rowKeyOf(row);
    if (this.held.has(k)) return;
    this.taken++;
    this.held.add(k);
    const h = rowHash(row);
    this.hashes.set(k, h);
    const s = streamOf(row);
    const head = this.heads.get(s);
    if (!head || row.seq > head.seq) this.heads.set(s, { seq: row.seq, hash: h });
    const list = this.byDoc.get(row.docId) ?? [];
    list.push(row);
    this.byDoc.set(row.docId, list);
  }

  // ── Reads ───────────────────────────────────────────────────────────────────────────

  /** Every held row of a document, readable or not (chain members): for export, restore and sync. */
  allRowsOf(docId: string): DocRow[] { return [...(this.byDoc.get(docId) ?? [])]; }

  rowsOf(docId: string): DocRow[] {
    const visible = (this.byDoc.get(docId) ?? []).filter((r) => !this.hidden.has(rowKeyOf(r)));
    // One row per signed device request: the lowest row key wins on every machine (§3.6 replay).
    const winner = new Map<string, string>();
    for (const r of visible) {
      const rq = requestKeyOf(r);
      if (!rq) continue;
      const k = rowKeyOf(r);
      const w = winner.get(rq);
      if (w === undefined || k < w) winner.set(rq, k);
    }
    return winner.size === 0 ? visible : visible.filter((r) => { const rq = requestKeyOf(r); return !rq || winner.get(rq) === rowKeyOf(r); });
  }

  /**
   * A document's decision rows held here because this machine can't verify them (SEC-088 interim:
   * only the machine holding the phone's own enrollment can). For the "waiting" state only; never read
   * as an answer.
   */
  heldDecisionsOf(docId: string): Array<Extract<DocRow, { eventKind: 'decision' }>> {
    return (this.byDoc.get(docId) ?? []).filter((r): r is Extract<DocRow, { eventKind: 'decision' }> => r.eventKind === 'decision' && ['origin-held', 'restored'].includes(this.hidden.get(rowKeyOf(r)) ?? ''));
  }

  /** Rows held but not readable here yet (origin not verifiable) or refused after the fact, with why. */
  hiddenRows(): Array<{ key: string; why: string }> { return [...this.hidden].map(([key, why]) => ({ key, why })); }
  /** The content hash of a held row, as it was taken in. */
  hashOf(row: DocRow): string { return this.hashes.get(rowKeyOf(row)) ?? rowHash(row); }
  docIds(): string[] { return [...this.byDoc.keys()]; }
  isPurged(docId: string): boolean { return this.purged.has(docId); }
  isPruned(docId: string, versionId: string): boolean { return this.pruned.get(docId)?.has(versionId) ?? false; }

  /** The vector of what this machine holds: highest contiguous seq per stream. */
  have(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [s, h] of this.heads) out[s] = h.seq;
    return out;
  }

  /** Rows beyond a peer's vector, oldest first per stream, bounded by bytes (sync pages, §5.1). */
  rowsBeyond(peerHave: Vector, maxBytes: number): DocRow[] {
    const out: DocRow[] = [];
    let bytes = 0;
    const all = [...this.byDoc.values()].flat().filter((r) => r.seq > (peerHave[streamOf(r)] ?? 0));
    all.sort((a, b) => (streamOf(a) === streamOf(b) ? a.seq - b.seq : streamOf(a) < streamOf(b) ? -1 : 1));
    for (const r of all) {
      const n = Buffer.byteLength(JSON.stringify(r), 'utf8');
      if (out.length > 0 && bytes + n > maxBytes) break;
      out.push(r);
      bytes += n;
    }
    return out;
  }

  health(): StoreHealth {
    let oldest: string | null = null;
    for (const r of this.pending.values()) if (!oldest || r.receivedAt < oldest) oldest = r.receivedAt;
    return { pending: this.pending.size, oldestPendingAt: oldest, ignored: { ...this.ignored }, rows: this.held.size };
  }

  // ── Writes ──────────────────────────────────────────────────────────────────────────

  /**
   * Write a new row from this machine: stamps origin, seq, prev hash and docDeps (everything this
   * machine holds of the document), signs it, and ingests it. Throws when this machine has no
   * identity (a document needs signed rows) or the row fails validation.
   */
  append(docId: string, body: RowBody, header: Pick<UnsignedDocRow, 'actor' | 'access' | 'primaryRow'> & { sessionAccess?: Vector }): DocRow {
    const signer = this.opts.signer;
    if (!signer) throw new Error('documents need this machine to have an identity');
    const origin = signer.machineId();
    const s = `${origin}/${this.incarnation}`;
    const head = this.heads.get(s);
    const docDeps: Record<string, number> = {};
    // What this writer has seen: the readable rows (a hidden row is not part of any disclosure, §3.2).
    for (const r of this.rowsOf(docId)) docDeps[streamOf(r)] = Math.max(docDeps[streamOf(r)] ?? 0, r.seq);
    const unsigned = {
      formatVersion: 1, docId, origin, incarnation: this.incarnation, seq: (head?.seq ?? 0) + 1, prevHash: head?.hash ?? null,
      eventId: eventIdFor(header.actor), receivedAt: new Date().toISOString(),
      actor: header.actor, access: header.access, ...(header.sessionAccess ? { sessionAccess: header.sessionAccess } : {}),
      docDeps, primaryRow: header.primaryRow, ...body,
    } as UnsignedDocRow;
    const row = signRow(unsigned, signer);
    const res = this.ingest(row);
    if (res !== 'applied') throw new Error(`row not applied: ${typeof res === 'string' ? res : res.ignored}`);
    return row;
  }

  /** Ingest one row from anywhere. Never throws. */
  ingest(row: DocRow): IngestResult {
    const k = rowKeyOf(row);
    if (this.held.has(k)) {
      // Same position, different content: a fork. Counted, never applied (§3.4, chain.ts).
      return this.hashes.get(k) === safeRowHash(row) ? 'duplicate' : this.ignore('fork');
    }
    const check = validateRow(row);
    if (!check.ok) return this.ignore(check.reason);
    const sig = verifyRowSignature(row, this.opts.keyLookup);
    if (sig === 'bad') return this.ignore('bad-signature');
    if (sig === 'unknown') return this.hold(row);
    const head = this.heads.get(streamOf(row));
    if (head && row.seq <= head.seq) return this.ignore('seq-conflict');
    if (head && row.seq === head.seq + 1 && row.prevHash !== head.hash) return this.ignore('broken-chain');
    if (!head && row.seq !== 1) return this.hold(row); // earlier rows of this origin still arriving
    if (!head && row.prevHash !== null) return this.ignore('broken-chain');
    if (head && row.seq > head.seq + 1) return this.hold(row);
    // From here the row's chain position is proven: a refusal keeps its place (content discarded).
    if (this.purged.has(row.docId) && row.eventKind !== 'purge') return this.refuse(row, 'document-purged');
    if (row.eventKind === 'created' && (this.byDoc.get(row.docId) ?? []).some((r) => r.eventKind === 'created')) return this.refuse(row, 'second-created');
    if (this.opts.origin) {
      // A request id already used is not refused by arrival order: both rows are kept and every
      // machine reads only the lowest row key for that device request (rowsOf), so all agree.
      const o = this.opts.origin(row, new Set());
      if (o === 'denied') return this.refuse(row, 'origin');
      if (o === 'pending' || o === 'held') {
        // Keep its chain place so this machine's later rows still apply; hide it until it verifies.
        // Hidden first: a backup or a stop in between must not find a row that looks readable.
        this.hidden.set(k, o === 'held' ? 'origin-held' : 'origin-pending');
        this.writeHidden();
        this.persist(row);
        this.settle(k);
        return 'pending';
      }
    }
    const standing = this.opts.standing(row);
    if (standing === 'denied') return this.refuse(row, 'standing');
    if (standing === 'pending') return this.hold(row);
    this.persist(row);
    this.afterApply(row);
    this.settle(k);
    return 'applied';
  }


  /** Re-check every pending row (call when the team log advances or new rows arrive). */
  recheckPending(): number {
    const steps = this.recheckSteps();
    for (;;) { const s = steps.next(); if (s.done) return s.value; }
  }

  /** The same re-check, one row per step, so a caller can let the server do other work in between. */
  *recheckSteps(): Generator<void, number> {
    let applied = yield* this.recheckHidden();
    let again = true;
    while (again) {
      again = false;
      const rows = [...this.pending.values()].sort((a, b) => a.seq - b.seq);
      for (const r of rows) {
        if (this.pending.get(rowKeyOf(r)) !== r) continue; // taken in or replaced while the server did other work
        const res = this.ingest(r); // a row that still waits stays in place and writes nothing
        if (res !== 'pending') this.settle(rowKeyOf(r));
        if (res === 'applied') { applied++; again = true; }
        yield;
      }
    }
    if (this.pending.size !== this.pendingOnDisk) this.writePending();
    return applied;
  }

  /** Re-check rows hidden for an origin that was not verifiable yet. Returns how many became readable. */
  private *recheckHidden(): Generator<void, number> {
    if (!this.opts.origin) return 0;
    let shown = 0;
    let changed = false;
    for (const [k, why] of [...this.hidden]) {
      if (changed) { this.writeHidden(); changed = false; }
      yield;
      if (this.hidden.get(k) !== why) continue; // decided while the server did other work
      if (why !== 'origin-pending' && why !== 'origin-held') continue;
      const row = this.findRow(k);
      if (!row) continue;
      const o = this.opts.origin(row, new Set());
      if (o === 'pending' || o === 'held') {
        const now = o === 'held' ? 'origin-held' : 'origin-pending';
        if (now !== why) { this.hidden.set(k, now); changed = true; }
        continue;
      }
      changed = true;
      if (o === 'denied') { this.hidden.set(k, 'origin-denied'); this.ignore('origin'); continue; }
      const standing = this.opts.standing(row);
      if (standing === 'pending') continue;
      if (standing === 'denied') { this.hidden.set(k, 'standing'); this.ignore('standing'); continue; }
      this.hidden.delete(k);
      this.afterApply(row);
      shown++;
    }
    if (changed) this.writeHidden();
    return shown;
  }

  private findRow(key: string): DocRow | null {
    for (const rows of this.byDoc.values()) for (const r of rows) if (rowKeyOf(r) === key) return r;
    return null;
  }

  /** Store a blob for a document, refusing purged documents and pruned versions' chunks. */
  putBlob(docId: string, blob: Blob, opts: { forVersion?: string } = {}): string | null {
    if (this.purged.has(docId)) return null;
    if (opts.forVersion && this.isPruned(docId, opts.forVersion)) return null;
    if (!checkBlob(blob).ok) return null;
    return this.blobs.put(docKeyOf(docId), blob);
  }

  /** Whether a row names a text this machine should hold and does not. */
  lacksText(row: DocRow): boolean {
    if (this.purged.has(row.docId) || (row.eventKind === 'version-chunk' && this.isPruned(row.docId, row.versionId))) return false;
    return blobHashesOf(row).some((h) => !this.blobs.has(docKeyOf(row.docId), h));
  }

  /** Whether a held or a waiting row of this document names the text; a pruned version's pieces no longer do. */
  namesText(docId: string, hash: string): boolean {
    const names = (r: DocRow) => blobHashesOf(r).includes(hash) && !(r.eventKind === 'version-chunk' && this.isPruned(docId, r.versionId));
    if ((this.byDoc.get(docId) ?? []).some(names)) return true;
    for (const r of this.pending.values()) if (r.docId === docId && names(r)) return true;
    return false;
  }

  /** A row that waited is decided: taken in, refused or replaced by another copy. */
  private settle(key: string): void {
    const row = this.pending.get(key);
    this.pending.delete(key);
    if (row) this.releaseText(row);
  }

  /** Take back the texts of a row that was not taken in, except those another row names. */
  releaseText(row: DocRow): void {
    const mine = blobHashesOf(row).filter((h) => !this.namesText(row.docId, h));
    if (mine.length) this.blobs.delete(docKeyOf(row.docId), mine);
  }

  getBlob(docId: string, hash: string): Blob | null {
    if (this.purged.has(docId)) return null;
    return this.blobs.get(docKeyOf(docId), hash);
  }

  // ── Internals ───────────────────────────────────────────────────────────────────────

  private persist(row: DocRow): void {
    const file = path.join(this.rowsDir, `${docKeyOf(row.docId)}.jsonl`);
    appendLineSync(file, JSON.stringify(row));
    appendLineSync(this.indexFile, JSON.stringify({ s: streamOf(row), seq: row.seq, d: docKeyOf(row.docId) }));
    this.remember(row);
  }

  private afterApply(row: DocRow): void {
    if (this.opts.onApplied) { try { this.opts.onApplied(row); } catch { /* @silent-fallback-ok — a listener's failure never refuses a row */ } }
    this.takeEffect(row);
  }

  private takeEffect(row: DocRow): void {
    if (row.eventKind === 'purge') {
      this.purged.add(row.docId);
      SafeFsExecutor.atomicWriteJsonSync(this.purgedFile, [...this.purged], { operation: 'documents.purged', mode: 0o600 });
      this.blobs.delete(docKeyOf(row.docId));
    }
    if (row.eventKind === 'prune') {
      const set = this.pruned.get(row.docId) ?? new Set<string>();
      for (const id of row.versionIds) set.add(id);
      this.pruned.set(row.docId, set);
      const obj: Record<string, string[]> = {};
      for (const [d, ids] of this.pruned) obj[d] = [...ids];
      SafeFsExecutor.atomicWriteJsonSync(this.prunedFile, obj, { operation: 'documents.pruned', mode: 0o600 });
      this.deletePrunedBlobs(row.docId);
    }
  }

  /** Delete blobs used only by pruned versions (blobs shared with a kept version stay). */
  private deletePrunedBlobs(docId: string): void {
    const rows = this.byDoc.get(docId) ?? [];
    const prunedIds = this.pruned.get(docId) ?? new Set<string>();
    const keep = new Set<string>();
    const drop = new Set<string>();
    for (const r of rows) {
      if (r.eventKind !== 'version-chunk') continue;
      (prunedIds.has(r.versionId) ? drop : keep).add(r.payloadHash);
    }
    for (const r of this.pending.values()) if (r.docId === docId && r.eventKind === 'version-chunk' && !prunedIds.has(r.versionId)) keep.add(r.payloadHash);
    const victims = [...drop].filter((h) => !keep.has(h));
    if (victims.length) this.blobs.delete(docKeyOf(docId), victims);
  }

  /** Refuse a row whose chain position is proven: keep the position and hash, drop the content. */
  private refuse(row: DocRow, reason: string): IngestResult {
    const k = rowKeyOf(row);
    const h = rowHash(row);
    appendLineSync(this.refusedFile, JSON.stringify({ s: streamOf(row), seq: row.seq, hash: h, reason }));
    this.held.add(k);
    this.hashes.set(k, h);
    const head = this.heads.get(streamOf(row));
    if (!head || row.seq > head.seq) this.heads.set(streamOf(row), { seq: row.seq, hash: h });
    this.settle(k);
    return this.ignore(reason);
  }

  /** Start a new incarnation of this machine's chain (before a restore, §3.4): it must not reuse numbers its peers may hold. */
  newIncarnation(): string {
    this.incarnation = `i${Date.now().toString(36)}`;
    SafeFsExecutor.atomicWriteJsonSync(this.incarnationFile, this.incarnation, { operation: 'documents.incarnation', mode: 0o600 });
    return this.incarnation;
  }

  /** What this machine itself can say of a row that comes from a backup (backup.ts): `unknown` when it lacks the keys. */
  vouch(row: DocRow): 'ok' | 'denied' | 'unknown' {
    const sig = verifyRowSignature(row, this.opts.keyLookup);
    const origin = this.opts.origin?.(row, new Set()) ?? 'ok';
    const standing = this.opts.standing(row);
    if (sig === 'bad' || origin === 'denied' || standing === 'denied') return 'denied';
    return sig === 'ok' && origin === 'ok' && standing === 'ok' ? 'ok' : 'unknown';
  }

  /** Before `restoreRow`: which of these rows of a backup may be read here. The others are hidden first, so a stop in between shows nothing. */
  markRestored(rows: readonly DocRow[], shown: ReadonlySet<RowKey>): void {
    let changed = false;
    for (const row of rows) {
      const k = rowKeyOf(row);
      if (!shown.has(k) && !this.held.has(k)) { this.hidden.set(k, 'restored'); changed = true; }
      if (shown.has(k) && this.hidden.get(k) === 'restored' && this.hashes.get(k) === safeRowHash(row)) { this.hidden.delete(k); changed = true; }
    }
    if (changed) this.writeHidden();
  }

  /**
   * Take one row back from a backup, as history. Its place may lie before the head, because a lost file
   * leaves a hole. Nobody is told of it, however new it is, and what was purged, pruned, refused or hidden
   * here stays so.
   */
  restoreRow(row: DocRow): 'shown' | 'hidden' | 'refused' {
    const k = rowKeyOf(row);
    if (!this.held.has(k)) {
      const before = this.hashes.get(rowKeyOf({ ...row, seq: row.seq - 1 }));
      if (!validateRow(row).ok || (before !== undefined && row.prevHash !== before)) return 'refused';
      if ((this.purged.has(row.docId) && row.eventKind !== 'purge')
        || (row.eventKind === 'created' && (this.byDoc.get(row.docId) ?? []).some((r) => r.eventKind === 'created'))) {
        this.refuse(row, 'restore');
        return 'refused';
      }
      this.pending.delete(k);
      this.persist(row);
    } else if (this.hashes.get(k) !== safeRowHash(row)) return 'refused';
    if (this.hidden.has(k)) return 'hidden';
    this.takeEffect(row);
    return 'shown';
  }

  /** Keep a place whose row was refused before the backup, so that later rows of that machine find theirs. */
  restoreRefused(p: RefusedPlace): void {
    const key = `${p.s}#${p.seq}`;
    if (this.held.has(key)) return;
    appendLineSync(this.refusedFile, JSON.stringify(p));
    this.held.add(key);
    this.hashes.set(key, p.hash);
    const head = this.heads.get(p.s);
    if (!head || p.seq > head.seq) this.heads.set(p.s, { seq: p.seq, hash: p.hash });
  }

  private hold(row: DocRow): IngestResult {
    const known = this.pending.get(rowKeyOf(row));
    if (known && (known === row || JSON.stringify(known) === JSON.stringify(row))) return 'pending'; // already in the file
    // A row that is new here gets its own line; writing all of them again for each row stops the server on a first fetch.
    const oneMore = !known && this.pendingOnDisk === this.pending.size;
    this.pending.set(rowKeyOf(row), row);
    if (known) this.releaseText(known);
    if (oneMore) { appendLineSync(this.pendingFile, JSON.stringify(row)); this.pendingOnDisk++; } else this.writePending();
    return 'pending';
  }

  private ignore(reason: string): IngestResult {
    this.ignored[reason] = (this.ignored[reason] ?? 0) + 1;
    return { ignored: reason };
  }

  private writePending(): void {
    this.pendingOnDisk = -1; // unknown until the write succeeds, so a failed one is repeated at the next re-check
    SafeFsExecutor.atomicWriteFileSync(this.pendingFile, [...this.pending.values()].map((r) => JSON.stringify(r)).join('\n') + (this.pending.size ? '\n' : ''), { operation: 'documents.pending', mode: 0o600 });
    this.pendingOnDisk = this.pending.size;
  }
}

// ── File helpers ────────────────────────────────────────────────────────────────────────

export function safeRowHash(row: DocRow): string {
  try { return rowHash(row); } catch { return ''; } // @silent-fallback-ok — an unhashable row is never equal to a held one
}

function appendLineSync(file: string, line: string): void {
  const fd = fs.openSync(file, 'a+', 0o600);
  try {
    // A last line that was cut off keeps to itself, or it would take the new line with it.
    const size = fs.fstatSync(fd).size;
    const last = Buffer.alloc(1);
    const cut = size > 0 && fs.readSync(fd, last, 0, 1, size - 1) === 1 && last[0] !== 0x0a;
    fs.writeSync(fd, `${cut ? '\n' : ''}${line}\n`);
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
}

export function readJsonl<T>(file: string): T[] {
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return []; } // @silent-fallback-ok — a missing file is an empty stream
  const out: T[] = [];
  const lines = text.split('\n');
  // A torn final line was never acknowledged (append fsyncs before returning): skip it.
  for (const line of lines) { if (!line.trim()) continue; try { out.push(JSON.parse(line) as T); } catch { /* @silent-fallback-ok — torn tail */ } }
  return out;
}

export function readJson<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return null; } // @silent-fallback-ok — absent state file is empty state
}

export function safeReaddir(dir: string): string[] {
  try { return fs.readdirSync(dir); } catch { return []; } // @silent-fallback-ok — absent dir has no entries
}
