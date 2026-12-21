/** Local accounting only. A recovered balance is never proof of a green
 * commit, a landing, retry history, or permission to publish. */
import Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MAIN_VERIFY_LIMITS } from './mainHealth.js';
import type { LeaseRead } from './peerTrust.js';

export interface MainCreditRuntime {
  repo: string;
  machineId: string;
  policyHash: string;
  verifierVersion: string;
  nodeVersion: string;
  lease: LeaseRead;
  now: number;
}

export interface MainCreditBalance { baselineAt: number; credits: number }
interface Stored {
  v: 1;
  runtime: string;
  epoch: number | null;
  writtenAt: number;
  balance: MainCreditBalance | null;
}

const validTime = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fresh = (at: number, now: number) => validTime(at) && at <= now && now - at < MAIN_VERIFY_LIMITS.independentBaselineMs;

function identity(c: MainCreditRuntime): string {
  const fields = [c.repo, c.machineId, c.policyHash, c.verifierVersion, c.nodeVersion];
  if (!fields.every(s => typeof s === 'string' && s.trim()) || !validTime(c.now)
    || c.lease.holds !== true || c.lease.unreadable || c.lease.holder !== c.machineId
    || !(c.lease.epoch === null || validTime(c.lease.epoch))) throw new Error('No current budget owner');
  return digest(fields);
}

function epochAllowed(saved: number | null, now: number | null): boolean {
  return saved === null ? now === null : now !== null && saved <= now;
}

// The lease holder is the only eligible writer. The process lock below also
// prevents a retiring holder and its successor from sharing a pending file.
export class MainCreditBudget {
  private readonly file: string;
  private readonly pending: string;

  constructor(private readonly dir: string, private readonly current: () => MainCreditRuntime) {
    this.file = path.join(dir, 'main-credit-budget.json');
    this.pending = this.file + '.pending';
  }

  private exists(file: string): boolean {
    try { fs.lstatSync(file); return true; }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw e;
    }
  }

  private read(): Stored | null {
    let fd: number;
    try { fd = fs.openSync(this.file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK); }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 4096) return null;
      const text = fs.readFileSync(fd, 'utf8');
      let parsed;
      try { parsed = JSON.parse(text); }
      catch { return null; } // @silent-fallback-ok: damaged state has no balance
      const row: Stored = parsed?.row;
      if (!row || row.v !== 1 || typeof row.runtime !== 'string' || !/^[a-f0-9]{64}$/.test(row.runtime)
        || !(row.epoch === null || validTime(row.epoch)) || !validTime(row.writtenAt)
        || parsed.checksum !== digest(row)) return null;
      const b = row.balance;
      if (b !== null && (!b || !fresh(b.baselineAt, row.writtenAt) || !Number.isSafeInteger(b.credits)
        || b.credits < 0 || b.credits > MAIN_VERIFY_LIMITS.maxEqualTreeCredits)) return null;
      return row;
    } finally { fs.closeSync(fd); }
  }

  private balance(c: MainCreditRuntime, row: Stored | null): MainCreditBalance | null {
    if (!row?.balance || row.runtime !== identity(c) || row.writtenAt > c.now
      || !epochAllowed(row.epoch, c.lease.epoch) || !fresh(row.balance.baselineAt, c.now)) return null;
    return { baselineAt: row.balance.baselineAt, credits: row.balance.credits };
  }

  /** SQLite holds an OS lock for the entire read/compare/replace operation,
   * including replacement of an abandoned pending write. Process exit releases
   * it without stealing a live writer's lock on a timeout. The header records
   * whether this installation has seen a budget. All accounting stays in JSON. */
  private serialized<T>(fallback: T, action: (legacy: boolean) => T): T {
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      const lock = new Database(path.join(this.dir, 'main-credit-budget.lock.sqlite'), { timeout: 0 }); /* state-registry: local-verify-main-credit-budget */
      try {
        return lock.transaction(() => {
          const version = lock.pragma('user_version', { simple: true });
          if (version !== 0 && version !== 1) return fallback;
          const legacy = version === 0 && !this.exists(this.file) && !this.exists(this.pending);
          const result = action(legacy);
          if (version === 0 && (!legacy || this.exists(this.file) || this.exists(this.pending))) {
            lock.pragma('user_version = 1');
          }
          return result;
        }).immediate();
      } finally { lock.close(); }
    } catch {
      // @silent-fallback-ok: a contended lock or failed read/write cannot grant credit
      return fallback;
    }
  }

  recover(): MainCreditBalance | null {
    return this.serialized<MainCreditBalance | null>(null, () =>
      this.exists(this.pending) ? null : this.balance(this.current(), this.read()));
  }

  /** An independently proven receipt may predate this store. Once initialized,
   * missing or unreadable evidence cannot stand in for an exact balance match. */
  compatible(baselineAt: number, credits: number): boolean {
    return this.serialized(false, legacy => {
      const c = this.current();
      identity(c);
      if (!fresh(baselineAt, c.now) || !validTime(credits) || credits > MAIN_VERIFY_LIMITS.maxEqualTreeCredits
        || this.exists(this.pending)) return false;
      if (legacy) return true;
      const b = this.balance(c, this.read());
      return b !== null && b.baselineAt === baselineAt && b.credits === credits;
    });
  }

  /** Only call for a newly admitted independent full run, never on receipt
   * replay. Even an exact duplicate completion cannot refund a spent credit. */
  establish(baselineAt: number): boolean {
    return this.serialized(false, () => {
      const c = this.current();
      const runtime = identity(c);
      if (!fresh(baselineAt, c.now)) return false;
      const old = this.read();
      if (old && old.runtime === runtime) {
        if (!epochAllowed(old.epoch, c.lease.epoch) || old.writtenAt > c.now) return false;
        if (old.balance && baselineAt === old.balance.baselineAt) {
          return !this.exists(this.pending) && old.balance.credits === 0;
        }
        // An exact local result may be older than an unspent baseline.
        // Moving the deadline earlier cannot refund a debit or extend it.
        if (baselineAt <= (old.balance?.baselineAt ?? old.writtenAt)
            && (!old.balance || old.balance.credits !== 0)) return false;
      }
      return this.write(c, { baselineAt, credits: 0 }, old, true);
    });
  }

  /** Call last in the synchronous health commit guard and charge memory on
   * success. Both arguments must already have been established independently
   * by this live verifier or a re-proved legacy receipt. Only a genuinely absent
   * file permits first-use migration. A higher live count carries forward.
   * No release operation exists, even if a later health write fails. */
  reserve(baselineAt: number | null, expectedCredits: number): boolean {
    return this.serialized(false, legacy => {
      if (this.exists(this.pending)) return false;
      const c = this.current();
      if (baselineAt === null || !fresh(baselineAt, c.now) || !validTime(expectedCredits)
        || expectedCredits >= MAIN_VERIFY_LIMITS.maxEqualTreeCredits) return false;
      const old = this.read();
      const b = this.balance(c, old);
      if (b) {
        if (b.baselineAt !== baselineAt || b.credits > expectedCredits) return false;
      } else if (!legacy) return false;
      return this.write(c, { baselineAt, credits: expectedCredits + 1 }, old, false);
    });
  }

  invalidate(): boolean {
    return this.serialized(false, () => {
      const c = this.current();
      const old = this.read();
      if (old && old.runtime === identity(c) && !epochAllowed(old.epoch, c.lease.epoch)) return false;
      return this.write(c, null, old, true);
    });
  }

  private write(c: MainCreditRuntime, balance: MainCreditBalance | null, old: Stored | null, replaceInterrupted: boolean): boolean {
    const runtime = identity(c);
    const directory = fs.openSync(this.dir, 'r');
    try {
      // A torn write stays visible as pending, so no reader silently falls
      // back to a cheaper count. Only a new full baseline or invalidation can
      // supersede one. Neither needs to reuse any pending bytes.
      const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_NOFOLLOW
        | fs.constants.O_NONBLOCK | (replaceInterrupted ? 0 : fs.constants.O_EXCL);
      const fd = fs.openSync(this.pending, flags, 0o600);
      try {
        const stat = fs.fstatSync(fd);
        if (!stat.isFile() || stat.nlink !== 1) return false;
        fs.fsyncSync(directory);
        if ((!replaceInterrupted && !old && this.exists(this.file)) || digest(this.read()) !== digest(old)) return false;
        const live = this.current();
        if (identity(live) !== runtime || live.lease.epoch !== c.lease.epoch || live.now < c.now
          || (balance && !fresh(balance.baselineAt, live.now))) return false;
        const row: Stored = { v: 1, runtime, epoch: live.lease.epoch, writtenAt: live.now, balance };
        if (stat.size) fs.ftruncateSync(fd, 0);
        fs.writeFileSync(fd, JSON.stringify({ row, checksum: digest(row) })); /* state-registry: local-verify-main-credit-budget */
        fs.fsyncSync(fd);
      } finally { fs.closeSync(fd); }
      fs.renameSync(this.pending, this.file);
      fs.fsyncSync(directory);
      const committed = this.current();
      return identity(committed) === runtime && committed.lease.epoch === c.lease.epoch
        && committed.now >= c.now && (!balance || fresh(balance.baselineAt, committed.now));
    } finally { fs.closeSync(directory); }
  }
}
