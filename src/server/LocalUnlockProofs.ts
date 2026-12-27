import fs from 'node:fs';
import path from 'node:path';
import { createHmac } from 'node:crypto';
import { assertGraphLocalPath } from '../core/GraphLocalFiles.js';
import { atomicWriteFileSync } from '../core/hostSemaphoreCore.js';

export type UnlockLocation = { stateDir: string; machine: string; pinMark: () => string | null };
type StoredUnlock = { digest: string; expiresAtMs: number; deviceId?: string; signIn?: string };
const HASH = /^[a-f0-9]{64}$/;
const TTL = 15 * 60_000;

/** Two separate, machine-local snapshots. The PIN mark keys the authentication tag and is never written out. */
export class LocalUnlockProofs {
  private readonly file: string;
  private mark: string | null;
  constructor(private readonly location: UnlockLocation, private readonly purpose: 'dashboard-operator' | 'everyday-phone') {
    this.mark = location.pinMark();
    this.file = path.join(location.stateDir, 'state', 'machine-local', 'unlock-proofs', purpose + '.json');
  }

  /** Each in-memory set belongs to one generation, including the memory-only state.
   * A save must never sign older rows with a freshly read mark. */
  changedGeneration(): boolean {
    const next = this.location.pinMark();
    if (next === this.mark) return false;
    this.mark = next;
    this.clear();
    return true;
  }

  private tag(mark: string, rows: StoredUnlock[]): string {
    return createHmac('sha256', mark).update(JSON.stringify([1, this.location.machine, this.purpose, rows])).digest('hex');
  }

  private valid(row: StoredUnlock, now: number, ttl: number): boolean {
    return !!row && typeof row.digest === 'string' && HASH.test(row.digest) && Number.isSafeInteger(row.expiresAtMs)
      && row.expiresAtMs > now && row.expiresAtMs <= now + Math.min(TTL, ttl)
      && (this.purpose === 'dashboard-operator'
        ? row.deviceId === undefined && row.signIn === undefined
        : typeof row.deviceId === 'string' && !!row.deviceId && typeof row.signIn === 'string' && HASH.test(row.signIn));
  }

  load(now: number, ttl: number, max: number): StoredUnlock[] {
    try {
      assertGraphLocalPath(this.location.stateDir, this.file);
      if (!fs.existsSync(this.file)) return [];
      const info = fs.lstatSync(this.file);
      if (!info.isFile() || info.nlink !== 1 || info.size > 512 * 1024 || (info.mode & 0o077) !== 0) return [];
      const { rows, tag } = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      const mark = this.mark;
      if (!mark || !Array.isArray(rows) || tag !== this.tag(mark, rows)) {
        this.clear();
        return [];
      }
      const live = rows.filter(row => this.valid(row, now, ttl)).slice(-max);
      if (live.length !== rows.length) this.save(live);
      return live;
    } catch { return []; } // @silent-fallback-ok — absent or damaged local proofs require a fresh unlock
  }

  save(rows: StoredUnlock[]): void {
    try {
      const mark = this.mark;
      if (!mark || !rows.length) { this.clear(); return; }
      assertGraphLocalPath(this.location.stateDir, this.file);
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
      atomicWriteFileSync(this.file, JSON.stringify({ rows, tag: this.tag(mark, rows) }), {
        mode: 0o600, operation: 'LocalUnlockProofs.save',
      });
    } catch { this.clear(); } // @silent-fallback-ok — the current process can still honor its in-memory proof
  }

  clear(): void {
    try {
      assertGraphLocalPath(this.location.stateDir, this.file);
      if (fs.existsSync(this.file)) atomicWriteFileSync(this.file, '{}', { mode: 0o600, operation: 'LocalUnlockProofs.clear' });
    } catch { /* @silent-fallback-ok — a changed PIN mark also invalidates unwritable prior snapshots */ }
  }
}
