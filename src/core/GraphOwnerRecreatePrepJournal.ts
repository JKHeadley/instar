/**
 * graph-owner-groups-recreate §2.5: the per-machine preparation journal, write-ahead, fenced, and reconcilable.
 *
 * Every mutation on a machine (a folder move, a secret export-and-remove, a config write) is recorded as an
 * intent BEFORE it runs and as complete after. Completion is defined per operation, never by "the backup verifies":
 *   - folder move: the backup verifies AND the source path is gone;
 *   - secret removal: the exported backup verifies AND the entry is absent from the store;
 *   - config write: the file reads back with the new values.
 * A verified backup is never removed during reconcile; a partly deleted source is finished forward.
 *
 * One owner per machine: preparation and recovery take an exclusive lease with a fencing token. Every
 * read-check-write of the journal AND every actual move runs inside one exclusive lock file, and the token is
 * checked inside that lock immediately before the move (perform()). So a worker paused after recording an intent
 * cannot move a folder or remove a secret once recovery took the lease: recovery takes the same lock, and a lock
 * held by a live process is never stolen (only one whose process is gone).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from './SafeFsExecutor.js';

export const PREP_JOURNAL_FILE = path.join('state', 'graph-owner-recreate', 'prep.json');

export type PrepOp =
  | { kind: 'move-folder'; source: string; backup: string }
  | { kind: 'remove-secret'; secretKey: string; backup: string }
  | { kind: 'write-config'; file: string; expected: Record<string, unknown> };

export interface PrepEntry { seq: number; op: PrepOp; state: 'intent' | 'complete' | 'reversed'; token: number; at: string }

export interface PrepJournal {
  v: 1;
  runId: string;
  /** configured: the new config is written, so the next start joins the fresh group; undo then needs an explicit rollback. */
  phase: 'proposed' | 'set-aside' | 'configured' | 'undone';
  /** The stopped-server recheck of the owner's events (required before any move on the machine that holds them). */
  recheck?: { sourceHash: string; at: string };
  /** Monotonic fencing token of the current owner (preparation worker or lifeline recovery). */
  token: number;
  owner: 'prep' | 'recovery';
  /** The restart decision, persisted before a server is started after a stay-down expiry. */
  restartDecision?: { decidedAt: string; outcome: 'consistent' | 'undo-required' };
  entries: PrepEntry[];
  /** Prior config values per file, for the undo. */
  priorConfig: Record<string, Record<string, unknown>>;
}

export class PrepFenced extends Error { constructor(readonly held: number, readonly offered: number) { super('graph-owner-recreate-prep-fenced'); } }

export interface PrepPorts {
  /** Is the exported backup present, readable and complete? (A sealed SecretStore-format file, or a moved folder.) */
  backupVerifies(op: PrepOp): boolean;
  /** Does the source still exist (folder present, or secret entry present in the store)? */
  sourcePresent(op: PrepOp): boolean;
  /** Does the config file read back with these values? */
  configReadsBack(file: string, expected: Record<string, unknown>): boolean;
  /** Finish an incomplete operation forward from its verified backup (remove the rest of the source). */
  finishForward(op: PrepOp): void;
  /** Reverse an incomplete or complete operation from its verified backup. Never deletes a verified backup. */
  reverse(op: PrepOp): void;
  /** Is the source's current content the content in the backup (so it was never really removed)? */
  sourceMatchesBackup(op: PrepOp): boolean;
  /** Rollback only: move the source's current (fresh) content aside next to the backup, never deleting it. */
  setAsideFresh(op: PrepOp, suffix: string): void;
}

const LOCK_FILE = path.join('state', 'graph-owner-recreate', 'prep.lock');
function pidAlive(pid: number): boolean { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } }

export function atomicWrite(file: string, value: unknown, pretty = false): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try { fs.writeFileSync(fd, pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

export class GraphOwnerRecreatePrepJournalStore {
  constructor(private readonly stateDir: string, private readonly now: () => Date = () => new Date()) {}
  private get file() { return path.join(this.stateDir, PREP_JOURNAL_FILE); }

  /** Exclusive lock around every read-check-act. A lock held by a live process is never taken over. */
  withLock<T>(fn: () => T): T {
    const lock = path.join(this.stateDir, LOCK_FILE);
    fs.mkdirSync(path.dirname(lock), { recursive: true, mode: 0o700 });
    for (let attempt = 0; attempt < 2; attempt++) {
      let fd: number;
      try { fd = fs.openSync(lock, 'wx', 0o600); }
      catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        let holder: { pid?: unknown } = {};
        try { holder = JSON.parse(fs.readFileSync(lock, 'utf8')); } catch { /* @silent-fallback-ok: an unreadable lock is treated as held; only a lock naming a dead pid is cleared */ }
        if (typeof holder.pid === 'number' && holder.pid !== process.pid && !pidAlive(holder.pid) && attempt === 0) {
          // Move the dead holder's lock aside, then confirm what was moved is that dead lock: two processes can both
          // see the dead pid, and the second rename could otherwise move the first one's fresh live lock away.
          const aside = `${lock}.dead-${holder.pid}-${process.pid}`;
          try { fs.renameSync(lock, aside); } catch { throw new Error('graph-owner-recreate-prep-busy'); }
          let moved: { pid?: unknown } = {};
          try { moved = JSON.parse(fs.readFileSync(aside, 'utf8')); } catch { /* @silent-fallback-ok: unreadable moved file is treated as not the dead lock */ }
          if (moved.pid !== holder.pid) { try { fs.renameSync(aside, lock); } catch { /* @silent-fallback-ok: the live lock is gone; the next caller sees no lock */ } throw new Error('graph-owner-recreate-prep-busy'); }
          continue;
        }
        throw new Error('graph-owner-recreate-prep-busy');
      }
      try { fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: this.now().toISOString() })); } finally { fs.closeSync(fd); }
      try { return fn(); } finally { try { SafeFsExecutor.safeUnlinkSync(lock, { operation: 'src/core/GraphOwnerRecreatePrepJournal.ts:release-lock' }); } catch { /* @silent-fallback-ok: lock already gone */ } }
    }
    throw new Error('graph-owner-recreate-prep-busy');
  }

  read(): PrepJournal | null {
    try {
      const j = JSON.parse(fs.readFileSync(this.file, 'utf8')) as PrepJournal;
      return j && j.v === 1 && typeof j.runId === 'string' && Number.isSafeInteger(j.token) && Array.isArray(j.entries) ? j : null;
    } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; }
  }

  create(runId: string): PrepJournal {
    if (this.read()) throw new Error('graph-owner-recreate-prep-exists');
    const j: PrepJournal = { v: 1, runId, phase: 'proposed', token: 1, owner: 'prep', entries: [], priorConfig: {} };
    atomicWrite(this.file, j);
    return j;
  }

  /** Take the exclusive lease: raises the token, so any holder of an older token is fenced off. */
  takeLease(owner: 'prep' | 'recovery'): number {
    return this.withLock(() => {
      const j = this.read();
      if (!j) throw new Error('graph-owner-recreate-prep-missing');
      j.token += 1; j.owner = owner;
      atomicWrite(this.file, j);
      return j.token;
    });
  }

  private mutateLocked(token: number, change: (j: PrepJournal) => void): PrepJournal {
    const j = this.read();
    if (!j) throw new Error('graph-owner-recreate-prep-missing');
    if (j.token !== token) throw new PrepFenced(j.token, token);
    change(j);
    atomicWrite(this.file, j);
    return j;
  }
  private mutate(token: number, change: (j: PrepJournal) => void): PrepJournal { return this.withLock(() => this.mutateLocked(token, change)); }

  recordRecheck(token: number, sourceHash: string): void { this.mutate(token, j => { j.recheck = { sourceHash, at: this.now().toISOString() }; }); }

  /**
   * Record the intent, check the token, run the mutation and mark it complete, all under one lock. A fenced
   * worker is refused before `run` touches anything. If `run` throws, the intent stays for reconcile or undo.
   */
  perform(token: number, op: PrepOp, ports: PrepPorts, run: () => void): number {
    return this.withLock(() => {
      let seq = 0;
      this.mutateLocked(token, j => { seq = j.entries.length + 1; j.entries.push({ seq, op, state: 'intent', token, at: this.now().toISOString() }); });
      run();
      this.mutateLocked(token, j => {
        const e = j.entries.find(x => x.seq === seq)!;
        if (!isComplete(e.op, ports)) throw new Error('graph-owner-recreate-prep-incomplete');
        e.state = 'complete';
      });
      return seq;
    });
  }

  /**
   * Undo every journaled step, newest first, under the lease and the lock: folders and secrets come back from
   * their verified backups (whatever state the entry is in, so a step a fenced worker finished is restored too),
   * and config values return to their recorded prior values (temp file, fsync, rename). Verifies each restore.
   */
  undoAll(token: number, ports: PrepPorts, opts: { rollback?: boolean } = {}): void {
    this.withLock(() => {
      const j = this.read();
      if (!j) throw new Error('graph-owner-recreate-prep-missing');
      if (j.token !== token) throw new PrepFenced(j.token, token);
      // First, before changing anything: does any step's source hold new data (the machine started on the new
      // config)? Then a plain undo refuses as a whole, so it never restores some steps and then stops.
      const startedSince = j.entries.some(e => e.op.kind !== 'write-config' && ports.sourcePresent(e.op) && ports.backupVerifies(e.op) && !ports.sourceMatchesBackup(e.op));
      if (startedSince && !opts.rollback) throw new Error('graph-owner-recreate-undo-after-start');
      for (const e of [...j.entries].reverse()) {
        if (e.op.kind === 'write-config') {
          const prior = j.priorConfig[e.op.file]; if (!prior) continue;
          const config = JSON.parse(fs.readFileSync(e.op.file, 'utf8')) as Record<string, unknown>;
          const mm = (config.multiMachine ?? {}) as Record<string, unknown>, cg = { ...((mm.conversationGraph ?? {}) as Record<string, unknown>) };
          for (const [k, v] of Object.entries(prior)) { if (v === null) delete cg[k]; else cg[k] = v; }
          atomicWrite(e.op.file, { ...config, multiMachine: { ...mm, conversationGraph: cg } }, true);
        } else {
          // Source present beside a backup with different content: this machine has new data since the step
          // (it started on the new config). Undo refuses; only an explicit rollback sets that data aside first.
          if (ports.sourcePresent(e.op) && ports.backupVerifies(e.op) && !ports.sourceMatchesBackup(e.op)) ports.setAsideFresh(e.op, `fresh-${this.now().getTime()}`);
          ports.reverse(e.op);
          if (ports.backupVerifies(e.op) && !ports.sourcePresent(e.op)) throw new Error('graph-owner-recreate-undo-incomplete');
        }
        e.state = 'reversed';
      }
      j.phase = 'undone';
      atomicWrite(this.file, j);
    });
  }

  /** After a finished undo, clear the journal so a fresh run can start on this machine. */
  clearAfterUndo(): void {
    this.withLock(() => { const j = this.read(); if (j && j.phase !== 'undone') throw new Error('graph-owner-recreate-prep-not-undone'); if (j) fs.renameSync(this.file, `${this.file}.undone-${j.runId}`); });
  }

  setPhase(token: number, phase: PrepJournal['phase']): void { this.mutate(token, j => { j.phase = phase; }); }
  recordPriorConfig(token: number, file: string, values: Record<string, unknown>): void { this.mutate(token, j => { if (!j.priorConfig[file]) j.priorConfig[file] = values; }); }

  /** Record the intent BEFORE the mutation runs. */
  intent(token: number, op: PrepOp): number {
    let seq = 0;
    this.mutate(token, j => { seq = j.entries.length + 1; j.entries.push({ seq, op, state: 'intent', token, at: this.now().toISOString() }); });
    return seq;
  }
  /** Mark complete only when the per-operation completion rule holds. */
  complete(token: number, seq: number, ports: PrepPorts): void {
    this.mutate(token, j => {
      const e = j.entries.find(x => x.seq === seq);
      if (!e || e.state !== 'intent') throw new Error('graph-owner-recreate-prep-entry-invalid');
      if (!isComplete(e.op, ports)) throw new Error('graph-owner-recreate-prep-incomplete');
      e.state = 'complete';
    });
  }

  /**
   * Reconcile after an interruption (a crash, or a stay-down expiry handled by the lifeline). Takes the lease as
   * `recovery` first (fencing any paused worker), finishes every incomplete operation forward from its verified
   * backup, and persists the restart decision BEFORE any server start.
   */
  reconcile(ports: PrepPorts): PrepJournal['restartDecision'] {
    const token = this.takeLease('recovery');
    let decision: NonNullable<PrepJournal['restartDecision']> = { decidedAt: this.now().toISOString(), outcome: 'consistent' };
    this.mutate(token, j => {
      for (const e of j.entries) {
        if (e.state !== 'intent') continue;
        if (isComplete(e.op, ports)) { e.state = 'complete'; continue; }
        // A folder whose source is present while its backup exists holds NEW data (a rename is all or nothing):
        // never finish it forward by deleting; leave it for the operator and stay down.
        if (e.op.kind === 'move-folder' && ports.sourcePresent(e.op) && ports.backupVerifies(e.op)) { decision = { decidedAt: decision.decidedAt, outcome: 'undo-required' }; continue; }
        if (e.op.kind !== 'write-config' && ports.backupVerifies(e.op)) { ports.finishForward(e.op); if (isComplete(e.op, ports)) { e.state = 'complete'; continue; } }
        // Not completable forward (no verified backup yet): reverse it, which never touches a verified backup.
        ports.reverse(e.op); e.state = 'reversed';
        decision = { decidedAt: decision.decidedAt, outcome: 'undo-required' };
      }
      j.restartDecision = decision;
    });
    return decision;
  }
}

export function isComplete(op: PrepOp, ports: PrepPorts): boolean {
  if (op.kind === 'write-config') return ports.configReadsBack(op.file, op.expected);
  return ports.backupVerifies(op) && !ports.sourcePresent(op);
}
