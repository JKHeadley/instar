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

/**
 * The per-source key store. One file per key (0600) in `<stateDir>/intent-alignment-keys/`, plus a revoked list.
 * The folder is excluded from backups (BackupManager never lists it) and is never written to the journal.
 */
export class SourceKeyStore {
  /**
   * Keys already read, by file, with the stamp of the file each came from. Every stored quote asks for its key, and
   * while the disk is busy hundreds of those tiny reads in a row held the whole server. The file is looked at every
   * time, so a key replaced or removed by another program counts at once. Shared by all stores of the process.
   */
  private static readonly held = new Map<string, { stamp: string; key: Buffer }>();
  private readonly dir: string;
  private readonly revokedPath: string;
  /** Every revoke known here. Only added to: a revoke is never taken back. */
  private readonly revoked = new Set<string>();
  private listStamp: string | null = null;
  /** A revoke made here that is not in the file yet. */
  private unwritten = false;

  constructor(stateDir: string) {
    this.dir = path.join(stateDir, 'intent-alignment-keys');
    this.revokedPath = path.join(this.dir, 'revoked.json');
  }

  static folderName(): string { return 'intent-alignment-keys'; }

  private file(id: string): string { return path.join(this.dir, `${id}.key`); }

  /** Take in what the list says now. False while it is there and cannot be read; it is then never written over. */
  private readRevoked(): boolean {
    try {
      const stamp = stampOf(this.revokedPath);
      if (stamp !== null && stamp !== this.listStamp) {
        for (const id of JSON.parse(fs.readFileSync(this.revokedPath, 'utf8')) as string[]) this.revoked.add(id);
        this.listStamp = stamp;
      }
    } catch { return false; /* @silent-fallback-ok — every key is refused until the list can be read again */ }
    if (this.unwritten) {
      try {
        fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
        const tmp = `${this.revokedPath}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify([...this.revoked]), { mode: 0o600 });
        fs.renameSync(tmp, this.revokedPath);
        this.unwritten = false;
      } catch { /* @silent-fallback-ok — known here already; written at the next look */ }
    }
    return true;
  }

  isRevoked(sourceKey: string): boolean { return this.isRevokedId(sourceKeyId(sourceKey)); }
  /** Also true while the list cannot be read: a key that may be revoked is neither used nor accepted. */
  isRevokedId(id: string): boolean { return !this.readRevoked() || this.revoked.has(id); }

  /** By wire id (the key exchange never carries a source key, only its hash). */
  getById(id: string): Buffer | null {
    if (!/^[0-9a-f]{40}$/.test(id) || this.isRevokedId(id)) return null;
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
    if (!/^[0-9a-f]{40}$/.test(id) || key.length !== 32 || this.isRevokedId(id)) return false;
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
    this.put(sourceKey, k);
    return k;
  }

  get(sourceKey: string): Buffer | null { return this.getById(sourceKeyId(sourceKey)); }

  /** Store a key (created here or received from a peer). Refused for a revoked source. */
  put(sourceKey: string, key: Buffer): boolean { return this.putById(sourceKeyId(sourceKey), key); }

  /** Destroy a key and remember the revoke, so the key is never served or accepted again. */
  revoke(sourceKey: string): void {
    const id = sourceKeyId(sourceKey);
    this.revoked.add(id);
    this.unwritten = true;
    SourceKeyStore.held.delete(this.file(id));
    this.readRevoked();
    try { fs.writeFileSync(this.file(id), crypto.randomBytes(32)); SafeFsExecutor.safeUnlinkSync(this.file(id), { operation: 'src/intentAlignment/SealedQuotes.ts:revoke' }); } catch { /* @silent-fallback-ok — no key file held here */ }
  }
}
