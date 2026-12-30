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

/**
 * The per-source key store. One file per key (0600) in `<stateDir>/intent-alignment-keys/`, plus a revoked list.
 * The folder is excluded from backups (BackupManager never lists it) and is never written to the journal.
 */
export class SourceKeyStore {
  /**
   * Keys already read, by file. Every stored quote asks for its key, and while the disk is busy hundreds of those
   * tiny reads in a row held the whole server. Shared by all stores of the process, so a revoke through one of them
   * takes the key from every one.
   */
  private static readonly held = new Map<string, Buffer>();
  private readonly dir: string;
  private readonly revokedPath: string;
  private revoked: Set<string> | null = null;

  constructor(stateDir: string) {
    this.dir = path.join(stateDir, 'intent-alignment-keys');
    this.revokedPath = path.join(this.dir, 'revoked.json');
  }

  static folderName(): string { return 'intent-alignment-keys'; }

  private file(id: string): string { return path.join(this.dir, `${id}.key`); }

  private loadRevoked(): Set<string> {
    if (this.revoked) return this.revoked;
    try { this.revoked = new Set(JSON.parse(fs.readFileSync(this.revokedPath, 'utf8')) as string[]); } catch { this.revoked = new Set(); /* @silent-fallback-ok — no revoke list yet */ }
    return this.revoked;
  }

  isRevoked(sourceKey: string): boolean { return this.loadRevoked().has(sourceKeyId(sourceKey)); }
  isRevokedId(id: string): boolean { return this.loadRevoked().has(id); }

  /** By wire id (the key exchange never carries a source key, only its hash). */
  getById(id: string): Buffer | null {
    if (!/^[0-9a-f]{40}$/.test(id) || this.isRevokedId(id)) return null;
    const file = this.file(id);
    const known = SourceKeyStore.held.get(file);
    if (known) return known;
    try {
      const b = fs.readFileSync(file);
      if (b.length !== 32) return null;
      SourceKeyStore.held.set(file, b);
      return b;
    } catch { return null; /* @silent-fallback-ok — not held here; asked again the next time */ }
  }

  putById(id: string, key: Buffer): boolean {
    if (!/^[0-9a-f]{40}$/.test(id) || key.length !== 32 || this.isRevokedId(id)) return false;
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const f = this.file(id); const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, key, { mode: 0o600 });
    fs.renameSync(tmp, f);
    SourceKeyStore.held.delete(f); // the next read takes the new key from the file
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
    const set = this.loadRevoked();
    set.add(id);
    SourceKeyStore.held.delete(this.file(id));
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.revokedPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...set]), { mode: 0o600 });
    fs.renameSync(tmp, this.revokedPath);
    try { fs.writeFileSync(this.file(id), crypto.randomBytes(32)); SafeFsExecutor.safeUnlinkSync(this.file(id), { operation: 'src/intentAlignment/SealedQuotes.ts:revoke' }); } catch { /* @silent-fallback-ok — no key file held here */ }
  }
}
