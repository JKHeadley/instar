/**
 * Sealed words (docs/specs/user-intent-alignment.md §2 "Words are sealed", §11 "Deleted words stay deleted").
 *
 * Every quote extracted from a message is encrypted (AES-256-GCM) under a per-source key that the accepting machine
 * creates. Keys live in their own folder, outside the replicated journal and outside backups; peers receive a key
 * sealed to their current machine key (SourceKeyExchange.ts). Deleting a source is a replicated revoke: every
 * machine destroys the key and never serves or accepts it again. A quote no reachable machine can unseal reads
 * "words unavailable".
 *
 * The keyed text hash uses the same per-source key, so once the key is destroyed the hash links to nothing.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SealedBlob } from './types.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

export const WORDS_UNAVAILABLE = 'words unavailable';

const b64u = (b: Buffer): string => b.toString('base64url');
const unb64u = (s: string): Buffer => Buffer.from(s, 'base64url');

export function newSourceKey(): Buffer { return crypto.randomBytes(32); }

export function seal(key: Buffer, value: unknown): SealedBlob {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(value), 'utf8')), c.final()]);
  return { iv: b64u(iv), ct: b64u(ct), tag: b64u(c.getAuthTag()) };
}

export function unseal<T = unknown>(key: Buffer, blob: SealedBlob): T | null {
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, unb64u(blob.iv));
    d.setAuthTag(unb64u(blob.tag));
    const pt = Buffer.concat([d.update(unb64u(blob.ct)), d.final()]);
    return JSON.parse(pt.toString('utf8')) as T;
  } catch {
    // @silent-fallback-ok — a wrong or corrupted key reads as "words unavailable", never as an error the reader acts on
    return null;
  }
}

/** HMAC of the text under the source's own key: unlinkable once the key is destroyed. */
export function keyedTextHash(key: Buffer, text: string): string {
  return crypto.createHmac('sha256', key).update(text, 'utf8').digest('hex');
}

/** A stable short id for a source key (file names, wire ids). */
export function sourceKeyId(sourceKey: string): string {
  return crypto.createHash('sha256').update(`intent-source\u0000${sourceKey}`).digest('hex').slice(0, 40);
}

/** What tells one state of a file from the next; null when it is not there. A quick rewrite can leave size and time equal. */
function stampOf(file: string): string | null {
  const s = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
  return s ? `${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}` : null;
}

const WIRE_ID = /^[0-9a-f]{40}$/;

/**
 * The per-source key store. One file per key (0600) in `<stateDir>/intent-alignment-keys/`, one empty `<id>.revoked`
 * per revoke, and a revoked list. The folder is excluded from backups (BackupManager never lists it) and is never
 * written to the journal.
 *
 * A revoke must count at once in every store and program, also while the list cannot be read. So each one has a file
 * of its own, which needs no reading before it is written; the list is kept beside it for older versions. While the
 * list is there and cannot be read, no key is used or accepted, and it is never written over. Before the first key
 * is used after a start, the revokes that never reached the disk are carried out from the ledger (`withdrawn`).
 */
export class SourceKeyStore {
  /**
   * Keys already read, by file, with the stamp of the file each came from. Every stored quote asks for its key, and
   * while the disk is busy hundreds of those tiny reads in a row held the whole server. The file is looked at every
   * time, so a key replaced or removed by another program counts at once.
   */
  private static readonly held = new Map<string, { stamp: string; key: Buffer }>();
  /** Revokes that could not be written yet, by real folder and id, for every store of the process. */
  private static readonly unsaved = new Set<string>();
  private readonly dir: string;
  private readonly revokedPath: string;
  /** Every id seen in the list: a revoke is never taken back. */
  private readonly listed = new Set<string>();
  /** What the list holds now. */
  private inFile = new Set<string>();
  private listStamp: string | null = null;
  private caughtUp = false;

  /** `withdrawn` names the sources the ledger knows as withdrawn; it throws while the ledger cannot be read. */
  constructor(
    stateDir: string,
    private readonly withdrawn: () => Iterable<string> = () => [],
    /** Called before a key is destroyed for the first time here: other copies of the words go too. */
    private readonly onRevoke: () => void = () => {},
  ) {
    this.dir = path.join(stateDir, 'intent-alignment-keys');
    this.revokedPath = path.join(this.dir, 'revoked.json');
  }

  static folderName(): string { return 'intent-alignment-keys'; }

  private file(id: string): string { return path.join(this.dir, `${id}.key`); }
  private mark(id: string): string { return path.join(this.dir, `${id}.revoked`); }

  /** One name for a revoke, the same through a linked folder. */
  private unsavedKey(id: string): string {
    let real = this.dir;
    try { real = fs.realpathSync(this.dir); } catch {
      try { real = path.join(fs.realpathSync(path.dirname(this.dir)), path.basename(this.dir)); } catch { /* @silent-fallback-ok — neither folder is there: its plain name */ }
    }
    return `${real}/${id}`;
  }

  /** Read the list when it changed. False while it is there and cannot be read. */
  private readList(): boolean {
    try {
      const stamp = stampOf(this.revokedPath);
      if (stamp === null) this.inFile = new Set();
      else if (stamp !== this.listStamp) {
        const ids: unknown = JSON.parse(fs.readFileSync(this.revokedPath, 'utf8'));
        if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && WIRE_ID.test(id))) { this.listStamp = null; return false; }
        this.inFile = new Set(ids as string[]);
        for (const id of this.inFile) this.listed.add(id);
      }
      this.listStamp = stamp;
      return true;
    } catch { this.listStamp = null; return false; /* @silent-fallback-ok — every key is refused until the list can be read again */ }
  }

  /** Carry out what the ledger knows and the disk does not. False while that cannot be told; asked again the next time. */
  private catchUp(): boolean {
    if (this.caughtUp) return true;
    try {
      for (const sourceKey of this.withdrawn()) if (!this.isRevokeSaved(sourceKey)) this.revoke(sourceKey);
      this.caughtUp = true;
      return true;
    } catch { return false; /* @silent-fallback-ok — every key is refused until the ledger can be read */ }
  }

  isRevoked(sourceKey: string): boolean { return this.isRevokedId(sourceKeyId(sourceKey)); }
  /** Also true while that cannot be told: a key that may be revoked is neither used nor accepted. */
  isRevokedId(id: string): boolean {
    if (!WIRE_ID.test(id) || !this.catchUp()) return true;
    if (SourceKeyStore.unsaved.size > 0 && SourceKeyStore.unsaved.has(this.unsavedKey(id))) return true;
    try { if (stampOf(this.mark(id)) !== null) return true; } catch { return true; /* @silent-fallback-ok — cannot be told: refused */ }
    return !this.readList() || this.listed.has(id);
  }

  /** Is the revoke in the list, where every version reads it? Unlike isRevoked, a doubt is a no: it is then carried out again. */
  isRevokeSaved(sourceKey: string): boolean { return this.readList() && this.inFile.has(sourceKeyId(sourceKey)); }

  /** By wire id (the key exchange never carries a source key, only its hash). */
  getById(id: string): Buffer | null {
    if (!WIRE_ID.test(id) || this.isRevokedId(id)) return null;
    const file = this.file(id);
    try {
      const stamp = stampOf(file);
      const known = SourceKeyStore.held.get(file);
      if (known && known.stamp === stamp) return known.key;
      SourceKeyStore.held.delete(file);
      if (stamp === null) return null;
      const key = fs.readFileSync(file);
      if (key.length !== 32) return null;
      SourceKeyStore.held.set(file, { stamp, key });
      return key;
    } catch { SourceKeyStore.held.delete(file); return null; /* @silent-fallback-ok — not held here; asked again the next time */ }
  }

  putById(id: string, key: Buffer): boolean {
    if (!WIRE_ID.test(id) || key.length !== 32 || this.isRevokedId(id)) return false;
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const f = this.file(id); const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, key, { mode: 0o600 });
    fs.renameSync(tmp, f);
    return true;
  }

  /** The key for a source, creating it when absent. Null once revoked: a revoked source never gets a new key. */
  keyFor(sourceKey: string): Buffer | null {
    if (this.isRevoked(sourceKey)) return null;
    const existing = this.get(sourceKey);
    if (existing) return existing;
    const k = newSourceKey();
    return this.put(sourceKey, k) ? k : null;
  }

  get(sourceKey: string): Buffer | null { return this.getById(sourceKeyId(sourceKey)); }

  /** Store a key (created here or received from a peer). Refused for a revoked source. */
  put(sourceKey: string, key: Buffer): boolean { return this.putById(sourceKeyId(sourceKey), key); }

  /**
   * Destroy a key and remember the revoke, so the key is never served or accepted again. When it cannot be written,
   * this process refuses the key all the same, and the runtime carries the revoke out again (isRevokeSaved).
   */
  revoke(sourceKey: string): void {
    const id = sourceKeyId(sourceKey);
    const unsaved = this.unsavedKey(id);
    if (!SourceKeyStore.unsaved.has(unsaved) && !fs.existsSync(this.mark(id))) this.onRevoke();
    SourceKeyStore.unsaved.add(unsaved);
    SourceKeyStore.held.delete(this.file(id));
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(this.mark(id), '', { mode: 0o600 });
      SourceKeyStore.unsaved.delete(unsaved);
      if (this.readList() && !this.inFile.has(id)) {
        const tmp = `${this.revokedPath}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify([...new Set([...this.listed, id])]), { mode: 0o600 });
        fs.renameSync(tmp, this.revokedPath);
      }
    } catch (e) { console.warn(`[intent] a revoke is not completely written yet: ${(e as NodeJS.ErrnoException).code ?? 'error'}`); }
    try { fs.writeFileSync(this.file(id), crypto.randomBytes(32)); SafeFsExecutor.safeUnlinkSync(this.file(id), { operation: 'src/intentAlignment/SealedQuotes.ts:revoke' }); } catch { /* @silent-fallback-ok — no key file held here */ }
  }
}
