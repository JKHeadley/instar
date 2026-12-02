import {syncNativeLeaseFile} from './NativeLeaseDurability.js';
import path from 'node:path';
import {withCodexSingleHostTopologyMutation,type CodexSingleHostTopologyToken} from './codexSingleHostCustody.js';
/**
 * GitLeaseStore — the durable (git-backed) LeaseStore for LeaseCoordinator.
 *
 * Implements the lease CAS over git: git has no native compare-and-swap, so we
 * do optimistic concurrency — pull-rebase to minimize the reject window, re-read
 * the committed epoch, refuse to write unless our candidate strictly advances
 * it, then commit+push. A non-fast-forward push (a peer advanced first) returns
 * ok:false with the freshly-observed lease so LeaseCoordinator re-evaluates and
 * either yields or retries with a higher epoch. We NEVER force-push.
 *
 * The write also bumps the holder's own registry entry (syncSequence +
 * authoredUnderEpoch) so the lease commit passes peers' registryReplayGuard.
 */

import { classifyLeaseWireError, type LeaseWireErrorClass } from './leaseWireErrorClass.js';
import type { LeaseStore } from './LeaseCoordinator.js';
import type { LeaseRecord, MachineRegistry } from './types.js';

export interface GitLeaseStoreDeps {
  /** Canonical production root. Generic isolated non-agent substrates may omit. */
  stateDir?: string;
  /** This machine's id (the only entry we bump syncSequence on). */
  machineId: string;
  loadRegistry: () => MachineRegistry;
  saveRegistry: (r: MachineRegistry, topologyToken?:CodexSingleHostTopologyToken) => void;
  /** Absolute path of the registry file to stage. */
  registryAbsPath: string;
  /** Pull-rebase (best-effort) before reading/writing. */
  pullRebase: () => boolean;
  /** Commit + push the registry; false on non-ff/no-op. */
  commitAndPush: (message: string, paths: string[]) => boolean;
  /**
   * True when a local write is all the medium there is: no git remote, at least one peer,
   * and the switch that lets a survivor hold is on. Read only after a failed push, so the
   * healthy path pays nothing, and read each time, so adding a remote needs no restart.
   * Absent or false keeps a failed push a lost CAS (docs/specs/lease-takeover-no-shared-medium.md).
   */
  localCommitIsFinal?: () => boolean;
  /**
   * True when the repository has no git remote, so this store holds only this machine's copy
   * (as LocalLeaseStore does); false or null (unreadable) keeps today's behaviour.
   */
  hasNoRemote?: () => boolean | null;
  /** Clock for the remote-check cache (tests). */
  now?: () => number;
  logger?: (msg: string) => void;
}

const NO_REMOTE_CACHE_MS = 60_000;

export class GitLeaseStore implements LeaseStore {
  private readonly d: GitLeaseStoreDeps;
  private noRemoteCache: { at: number; value: boolean } | null = null;

  constructor(deps: GitLeaseStoreDeps) {
    this.d = deps;
  }
  private topologyMutation<T>(callback:(token?:CodexSingleHostTopologyToken)=>T):T{
    const parent=path.dirname(this.d.registryAbsPath);
    const root=this.d.stateDir??(path.basename(parent)==='machines'&&path.basename(this.d.registryAbsPath)==='registry.json'?path.dirname(parent):undefined);
    return root?withCodexSingleHostTopologyMutation(root,'lease',null,callback):callback();
  }

  private log(m: string): void {
    this.d.logger?.(`[git-lease] ${m}`);
  }

  /** Supplements the actual commit/push CAS with local crash durability. */
  syncDurably(expected:LeaseRecord|null=this.read().lease):void{syncNativeLeaseFile(this.d.registryAbsPath,expected,document=>(document as MachineRegistry).lease??null);}
  get durabilityPath():string{return this.d.registryAbsPath;}
  /**
   * No remote means no shared medium: a peer learns of this lease only over the lease wire, as
   * with LocalLeaseStore, so the coordinator applies the same rules (ask before claiming, fold a
   * live peer lease over an expired own copy, renew, confirm on a peer pull). Without this a
   * restarted machine on a git home with no remote claims without asking and ties with the live
   * holder (proof-2, 2026-11-08; fb-c51067c6-148 follow-up). Read often, so the answer is kept
   * for a minute: adding a remote takes effect within a minute, with no restart.
   */
  hasNoSharedMedium(): boolean {
    const now = (this.d.now ?? Date.now)();
    if (this.noRemoteCache && now - this.noRemoteCache.at < NO_REMOTE_CACHE_MS) return this.noRemoteCache.value;
    let value = false;
    try { value = this.d.hasNoRemote?.() === true; } catch { value = false; } // @silent-fallback-ok: unreadable keeps today's behaviour
    this.noRemoteCache = { at: now, value };
    return value;
  }

  read(): { lease: LeaseRecord | null; epoch: number } {
    const reg = this.d.loadRegistry();
    return { lease: reg.lease ?? null, epoch: reg.lease?.epoch ?? 0 };
  }

  /**
   * Pull the latest durable state into the local working tree WITHOUT writing,
   * so a subsequent loadRegistry() (incl. the presumedDeadHolders liveness
   * check) sees the holder's CURRENT heartbeat rather than a stale seed
   * timestamp. Used to prime a freshly-booted/joined machine before its first
   * failover decision (the fresh-join-grabs-lease bug, 2026-05-28).
   */
  syncDown(): void {
    this.topologyMutation(()=>this.syncDownUnderTopologyLock());
  }
  private syncDownUnderTopologyLock():void{
    try {
      this.d.pullRebase();
      this.gitHealth.lastOkAt = (this.d.now ?? Date.now)();
    } catch (err) {
      // @silent-fallback-ok — best-effort prime; the CAS in casWrite still pulls.
      this.gitHealth.lastErrorClass = classifyLeaseWireError(err instanceof Error ? err.message : String(err));
    }
  }

  /** lease-lapse-deferred-role-restart §2.3 — git medium health for the lapse attribution record (enumerated, no raw text). */
  private readonly gitHealth: { lastOkAt: number | null; lastErrorClass: LeaseWireErrorClass | null } = { lastOkAt: null, lastErrorClass: null };

  mediumHealth(): { medium: 'git'; lastOkAt: number | null; lastErrorClass: LeaseWireErrorClass | null } {
    return { medium: 'git', ...this.gitHealth };
  }

  casWrite(candidate: LeaseRecord): { ok: boolean; observed: { lease: LeaseRecord | null; epoch: number } } {
    return this.topologyMutation(token=>this.casWriteUnderTopologyLock(candidate,token));
  }
  private casWriteUnderTopologyLock(candidate: LeaseRecord,token?:CodexSingleHostTopologyToken): { ok: boolean; observed: { lease: LeaseRecord | null; epoch: number } } {
    // 1. Pull-rebase to shrink the reject window, then re-read the committed epoch.
    this.d.pullRebase();
    let reg = this.d.loadRegistry();
    const committedEpoch = reg.lease?.epoch ?? 0;

    // 2. CAS pre-check: only a strict +1 advance over the committed epoch is valid.
    if (candidate.epoch <= committedEpoch) {
      this.log(`CAS pre-check failed: candidate epoch ${candidate.epoch} <= committed ${committedEpoch}`);
      return { ok: false, observed: { lease: reg.lease ?? null, epoch: committedEpoch } };
    }

    // 3. Write the lease + bump the holder's own freshness fields so peers'
    //    replay guard accepts it.
    reg.lease = candidate;
    const entry = reg.machines[this.d.machineId];
    if (entry) {
      entry.syncSequence = (entry.syncSequence ?? 0) + 1;
      entry.authoredUnderEpoch = candidate.epoch;
    }
    this.d.saveRegistry(reg,token);

    // 4. Commit + push. On success the CAS landed.
    const pushed = this.d.commitAndPush(
      `chore(mesh): lease epoch ${candidate.epoch} → ${candidate.holder}`,
      [this.d.registryAbsPath],
    );
    if (pushed) {
      this.gitHealth.lastOkAt = (this.d.now ?? Date.now)();
      this.log(`lease epoch ${candidate.epoch} committed + pushed`);
      return { ok: true, observed: { lease: candidate, epoch: candidate.epoch } };
    }

    // 4b. Nowhere to push: the commit is the write. Only this exact candidate counts, so a
    //     registry someone else changed is never read as our success.
    if (this.d.localCommitIsFinal?.()) {
      const written = this.d.loadRegistry().lease;
      if (written && written.holder === candidate.holder && written.epoch === candidate.epoch && written.nonce === candidate.nonce) {
        this.log(`lease epoch ${candidate.epoch} written locally: this pair has no git remote`);
        return { ok: true, observed: { lease: candidate, epoch: candidate.epoch } };
      }
    }

    // 5. Push rejected (a peer advanced) or no-op. Re-read after a pull and
    //    report the observed state so the caller re-evaluates / retries.
    this.d.pullRebase();
    reg = this.d.loadRegistry();
    const observedEpoch = reg.lease?.epoch ?? 0;
    this.log(`push rejected/no-op; observed epoch now ${observedEpoch}`);
    return { ok: false, observed: { lease: reg.lease ?? null, epoch: observedEpoch } };
  }

  /**
   * Same-epoch tie loser on a pair with no remote: read as expired from now on, keeping the
   * epoch as the floor. A store with a remote settles ties by CAS, so this stays a no-op
   * there, and nothing here is committed: the winner's higher epoch replaces it.
   */
  forceLocalExpiry(): void {
    this.topologyMutation(token=>this.forceLocalExpiryUnderTopologyLock(token));
  }
  private forceLocalExpiryUnderTopologyLock(token?:CodexSingleHostTopologyToken):void{
    if (!this.d.localCommitIsFinal?.()) return;
    const reg = this.d.loadRegistry();
    if (!reg.lease || reg.lease.holder !== this.d.machineId) return;
    reg.lease = { ...reg.lease, expiresAt: new Date(0).toISOString() };
    this.d.saveRegistry(reg,token);
    this.log(`local self-lease forced expired (epoch ${reg.lease.epoch} kept as floor)`);
  }

  refresh(lease: LeaseRecord): boolean {
    return this.topologyMutation(token=>this.refreshUnderTopologyLock(lease,token));
  }
  private refreshUnderTopologyLock(lease:LeaseRecord,token?:CodexSingleHostTopologyToken):boolean{
    // Pull first; if a peer has advanced past our epoch we've been superseded —
    // do NOT overwrite a higher epoch with a same-epoch refresh.
    this.d.pullRebase();
    const reg = this.d.loadRegistry();
    const committedEpoch = reg.lease?.epoch ?? 0;
    if (committedEpoch > lease.epoch) {
      this.log(`refresh declined: superseded (committed ${committedEpoch} > ${lease.epoch})`);
      return false;
    }
    reg.lease = lease; // same epoch, fresh expiry + nonce
    const entry = reg.machines[this.d.machineId];
    if (entry) {
      entry.syncSequence = (entry.syncSequence ?? 0) + 1;
      entry.authoredUnderEpoch = lease.epoch;
    }
    this.d.saveRegistry(reg,token);
    return this.d.commitAndPush(`chore(mesh): lease renew epoch ${lease.epoch}`, [this.d.registryAbsPath]);
  }
}
