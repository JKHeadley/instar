import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { MachineSshIdentity, type MachineSshIdentityRecord } from './MachineSshIdentity.js';
import { MachineSshEndpoint } from './MachineSshEndpoint.js';
import { MutualSshVerifier, canonicalDirectionalSshProof, type DirectionalSshProof, type SshProbeTarget } from './MutualSshVerifier.js';
import {
  MutualSshHealthController,
  captureMutualSshFailure,
  classifyMutualSshFailure,
  type MutualSshFailureClass,
  type MutualSshPairHealth,
} from './MutualSshHealthController.js';
import { MutualSshProbeScheduler } from './MutualSshProbeScheduler.js';
import { SshPeerAdmissionStore } from './SshPeerAdmissionStore.js';
import { SshHostKeyLifecycle, canonicalHostKeyProposal } from './SshHostKeyLifecycle.js';
import { canonicalSshBootstrapAdvert, sharedPairingEpoch, validateSshBootstrapAdvert, type SshAdvertAnswer, type SshBootstrapAdvert } from './SshBootstrapAdvert.js';
import { PeerAuthorizedKeys, type PeerAuthorizedKey } from './PeerAuthorizedKeys.js';
import { StandingSshVerifier } from './StandingSshVerifier.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';

export interface MutualSshPeer {
  machineId: string;
  pairingEpoch: number;
  machineFingerprint: string;
  endpoints: string[];
}

/** The written list of machines SSH may connect, both ends included. Undefined when there is none or it is broken. */
export function sshMachineList(listed: unknown): readonly string[] | undefined {
  // One blank id or stray space makes the whole list broken: a slip must not read as an exclusion.
  return Array.isArray(listed) && listed.every(id => typeof id === 'string' && /^\S+$/.test(id)) ? listed : undefined;
}

export interface MutualSshRuntimeDeps {
  stateDir: string;
  agentId: string;
  selfMachineId: string;
  selfMachineFingerprint: string;
  observerBootId: string;
  bindHost: string;
  bindPort: number;
  dryRun: boolean;
  peerExecution?: { agentHome: string; dryRun: boolean; requiredForReadiness: boolean };
  localStandingSsh?: SshBootstrapAdvert['standingSsh'];
  requiredForReadiness?: boolean;
  freshnessMs?: number;
  cadenceMs?: number;
  concurrency?: number;
  /** From `sshMachineList`. This machine and the other one must both be on it; without a list no pair is formed. */
  machineIds: readonly string[] | undefined;
  /** Machines the registry names as revoked: the only unpairing that takes a login key away. */
  revokedMachineIds?(): string[];
  listPeers(): MutualSshPeer[];
  send(machineId: string, command: MutualSshWireCommand): Promise<unknown>;
  sign(payload: string): string;
  verify(machineId: string, payload: string, signature: string): boolean;
  emitJournalProof?(proof: DirectionalSshProof): void;
  audit?(event: Record<string, unknown>): void;
  notifySecurity?(event: Record<string, unknown>): void;
}

export type MutualSshWireCommand =
  | { type: 'ssh-bootstrap-advert'; advert: SshBootstrapAdvert }
  | { type: 'ssh-proof-publish'; proof: DirectionalSshProof };

interface StoredProofs { version: 1; proofs: DirectionalSshProof[] }

interface CapturedBootstrapFailure {
  reason: string;
  failureClass: MutualSshFailureClass;
  detail: string;
}

interface NamedBootstrapFailure {
  reason: string;
}

type BootstrapFailure = CapturedBootstrapFailure | NamedBootstrapFailure;

export type MutualSshBootstrapFailureStatus = BootstrapFailure & { machineId: string };

function capturedBootstrapFailure(error: unknown, prefix?: string): CapturedBootstrapFailure {
  const captured = captureMutualSshFailure(error);
  return {
    reason: prefix ? `${prefix}:${captured.failureClass}` : captured.failureClass,
    failureClass: captured.failureClass,
    detail: captured.detail,
  };
}

export interface MutualSshRuntimeStatus {
  enabled: true;
  dryRun: boolean;
  listener: boolean;
  readinessRequired: boolean;
  ready: boolean;
  enrollmentState: 'paired' | 'ssh-bootstrap' | 'ssh-bootstrap-blocked' | 'ssh-proving' | 'ready';
  blockedReasons: string[];
  directions: MutualSshPairHealth[];
  pairs: Array<{ machines: string[]; mutual: boolean; standingKeyInstalled: boolean; standingReachable: boolean }>;
  /** Machines off the list that still hold a login key from before; never counted as proof. */
  retainedAccess?: string[];
  /** Present only when caught bootstrap errors exist, preserving healthy/single-machine output. */
  bootstrapFailures?: MutualSshBootstrapFailureStatus[];
}

/** Production coordinator for endpoint lifecycle, signed adverts, directional probes and rollback. */
export class MutualSshRuntime {
  private readonly identityManager: MachineSshIdentity;
  private readonly admissionStore: SshPeerAdmissionStore;
  private readonly verifier = new MutualSshVerifier();
  private readonly controller: MutualSshHealthController;
  private readonly scheduler: MutualSshProbeScheduler;
  private identity!: MachineSshIdentityRecord;
  private endpoint: MachineSshEndpoint | null = null;
  private listen: { host: string; port: number } | null = null;
  private readonly adverts = new Map<string, SshBootstrapAdvert>();
  /** What the other end signed last, in its own numbers. Kept when evidence is cleared: an older advert must stay older. */
  private readonly remotes = new Map<string, SshAdvertAnswer & { issuedAt: string }>();
  private readonly candidateAdverts = new Map<string, SshBootstrapAdvert>();
  private readonly hostKeys = new Map<string, SshHostKeyLifecycle>();
  private readonly proofs = new Map<string, DirectionalSshProof>();
  private readonly bootstrapFailures = new Map<string, BootstrapFailure>();
  private readonly knownPeers = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private hostOverlapTimer: NodeJS.Timeout | null = null;
  private servePreviousHost = true;
  private running = false;
  private stopped = false;
  private readonly startedAtWall = Date.now();
  private readonly proofFile: string;
  private readonly peerAuthorizedKeys: PeerAuthorizedKeys | null;
  private readonly standingVerifier = new StandingSshVerifier();
  private readonly standingEvidence = new Map<string, { deadline: number; targetDigest: string }>();

  private readonly d: MutualSshRuntimeDeps;
  private readonly pairedPeers: () => MutualSshPeer[];

  constructor(deps: MutualSshRuntimeDeps) {
    const listed = deps.machineIds ?? [];
    this.pairedPeers = () => deps.listPeers().filter(peer => peer.machineId !== deps.selfMachineId);
    const d = this.d = { ...deps, listPeers: () => listed.includes(deps.selfMachineId) ? deps.listPeers().filter(peer => listed.includes(peer.machineId)) : [] };
    const freshness = d.freshnessMs ?? 300_000;
    const concurrency = d.concurrency ?? 4;
    MutualSshHealthController.validateCapacity(d.listPeers().length + 1, concurrency, 8_000, freshness);
    this.identityManager = new MachineSshIdentity(d.stateDir, d.agentId, d.selfMachineId);
    this.admissionStore = new SshPeerAdmissionStore(d.stateDir);
    this.scheduler = new MutualSshProbeScheduler(concurrency, freshness, 8_000);
    this.controller = new MutualSshHealthController(this.verifier, {
      refreshAdvert: async target => { await this.exchangeAdvert(target.targetMachineId); },
      reconcileAdmission: async target => { const advert = this.adverts.get(target.targetMachineId); const remote = this.remotes.get(target.targetMachineId); if (advert && remote) this.installAdvert(advert, remote.pairingEpoch); },
      rotateSourceKey: async target => {
        this.identity = this.identityManager.ensure({ forceClientRotation: true });
        target.sourceClientKeyGeneration = this.identity.clientGeneration;
        target.clientPrivateKeyPath = this.identity.clientPrivateKeyPath;
        target.expectedSourceClientKeyFingerprint = MachineSshIdentity.fingerprint(this.identity.clientPublicKey);
        await this.exchangeAdvert(target.targetMachineId);
      },
      notifySecurity: async (target, _failure, detail) => this.d.notifySecurity?.({ type: 'host-key-change', target: target.targetMachineId, detail }),
      notifyExhausted: async (target, failure, detail) => this.audit({ type: 'repair-exhausted', target: target.targetMachineId, failure, detail }),
    }, concurrency);
    this.proofFile = path.join(d.stateDir, 'machine-ssh', 'directional-proofs.json');
    this.peerAuthorizedKeys = d.peerExecution ? new PeerAuthorizedKeys(d.peerExecution.agentHome, d.peerExecution.dryRun) : null;
    this.invalidatePersistedProofs();
  }

  async start(): Promise<void> {
    this.identity = this.identityManager.ensure();
    if (!this.d.dryRun) await this.ensureEndpoint();
    // The server's start must not wait here: a round asks the other machines one after the other, and a busy one
    // can take many seconds. Until the first round is through, status() shows the state as not proven yet.
    this.runRound();
    this.timer = setInterval(() => this.runRound(), this.d.cadenceMs ?? 60_000);
    this.timer.unref?.();
  }

  private runRound(): void {
    this.tick().catch(error => {
      // @silent-fallback-ok — the failed round is written down with its class, and the next one tries again in a minute.
      this.audit({ type: 'round-failed', reason: classifyMutualSshFailure(error) });
    });
  }

  async tick(): Promise<void> {
    if (this.running || this.stopped) return;
    this.running = true;
    try {
      this.withdrawKeys();
      if (!this.d.dryRun && !this.endpoint) await this.ensureEndpoint();
      const checkedIdentity = this.identityManager.ensure();
      if (checkedIdentity.clientGeneration !== this.identity.clientGeneration || checkedIdentity.hostGeneration !== this.identity.hostGeneration) {
        const hostChanged = checkedIdentity.hostGeneration !== this.identity.hostGeneration;
        this.audit({ type: 'local-key-rotation', clientGeneration: checkedIdentity.clientGeneration, hostGeneration: checkedIdentity.hostGeneration });
        this.identity = checkedIdentity;
        if (hostChanged && !this.d.dryRun) {
          this.servePreviousHost = true;
          await this.endpoint?.close();
          this.endpoint = null;
          this.listen = null;
          await this.ensureEndpoint();
        }
      }
      const peers = this.d.listPeers().filter(peer => peer.machineId !== this.d.selfMachineId);
      const livePeerIds = new Set(peers.map(peer => peer.machineId));
      for (const machineId of this.knownPeers) if (!livePeerIds.has(machineId)) this.revoke(machineId);
      for (const machineId of livePeerIds) this.knownPeers.add(machineId);
      for (const peer of peers) {
        // Paired anew on this side: the old evidence goes now, also while the other end is away. This is seen from the
        // advert in memory; after a restart it is seen when the other end's next bound advert arrives.
        const advert = this.adverts.get(peer.machineId);
        if (advert && advert.pairingEpoch !== this.pairEpoch(peer)) this.clearPeerEvidence(peer.machineId);
      }
      this.scheduler.validate(peers.length + 1);
      for (const peer of peers) {
        try { await this.exchangeAdvert(peer.machineId); this.bootstrapFailures.delete(peer.machineId); }
        catch (error) {
          // @silent-fallback-ok — an advert exchange failure is retained as a
          // named readiness blocker and retried on the next bounded sweep.
          this.bootstrapFailures.set(peer.machineId, capturedBootstrapFailure(error));
        }
      }
      if (this.d.dryRun) { this.audit({ type: 'dry-run', wouldProbe: peers.length }); return; }
      const targets = peers.flatMap(peer => { const target = this.targetFor(peer); return target ? [target] : []; });
      await this.scheduler.sweep(targets.map(target => ({ sourceMachineId: target.sourceMachineId, targetMachineId: target.targetMachineId, healthy: this.proofFresh(this.proofs.get(this.key(target.sourceMachineId, target.targetMachineId))) })), async direction => {
        const target = targets.find(row => row.sourceMachineId === direction.sourceMachineId && row.targetMachineId === direction.targetMachineId);
        if (!target) return;
        const proof = await this.controller.check(target);
        if (!proof) return;
        this.promoteProvenHostKey(target.targetMachineId, proof.targetHostKeyGeneration);
        this.acceptProof(proof, this.d.selfMachineId);
        this.d.emitJournalProof?.(proof);
        // The time since this program's start means nothing on another machine.
        const { monotonicDeadlineMs: _, ...shared } = proof;
        await this.d.send(target.targetMachineId, { type: 'ssh-proof-publish', proof: shared });
      });
      await Promise.all(peers.map(peer => this.probeStandingAccess(peer.machineId)));
    } finally { this.running = false; }
  }

  handleAdvert(raw: unknown, authenticatedSender: string): { advert: SshBootstrapAdvert; bound: boolean } {
    const advert = validateSshBootstrapAdvert(raw, authenticatedSender, this.d.agentId);
    const { machineSignature, ...unsigned } = advert;
    if (!this.d.verify(authenticatedSender, canonicalSshBootstrapAdvert(unsigned), machineSignature)) throw new Error('ssh-advert-machine-signature-invalid');
    const peer = this.d.listPeers().find(row => row.machineId === authenticatedSender);
    if (!peer) throw new Error('ssh-advert-machine-not-listed');
    // The two pairing times are each machine's own and never equal. What binds this advert to
    // the pairing and the start of today is that it signs back OUR current values. Without
    // that nothing is installed; the answer below tells the other end what to sign.
    const { answers } = advert;
    const bound = answers?.machineId === this.d.selfMachineId && answers.pairingEpoch === peer.pairingEpoch && answers.observerBootId === this.d.observerBootId;
    if (bound) {
      const seen = this.remotes.get(authenticatedSender);
      const age = seen ? Date.parse(advert.issuedAt) - Date.parse(seen.issuedAt) : 1;
      // The same instant decides nothing between two pairings or starts: the one installed stays, the next round settles it.
      if (age < 0 || (age === 0 && (advert.pairingEpoch !== seen!.pairingEpoch || advert.observerBootId !== seen!.observerBootId))) throw new Error('ssh-advert-older-than-installed');
      this.installAdvert({ ...advert, pairingEpoch: sharedPairingEpoch({ machineId: this.d.selfMachineId, pairingEpoch: peer.pairingEpoch }, advert) }, advert.pairingEpoch);
      this.remotes.set(authenticatedSender, { machineId: authenticatedSender, pairingEpoch: advert.pairingEpoch, observerBootId: advert.observerBootId, issuedAt: advert.issuedAt });
    }
    return { advert: this.localAdvert(peer.pairingEpoch, { machineId: authenticatedSender, pairingEpoch: advert.pairingEpoch, observerBootId: advert.observerBootId }), bound };
  }

  handleProof(raw: unknown, authenticatedSender: string): { accepted: true } {
    try {
      return this.handleProofInner(raw, authenticatedSender);
    } catch (error) {
      // A peer retries a refused proof on every sweep: one row per peer and code per hour.
      const code = error instanceof Error ? error.message.slice(0, 64) : 'invalid';
      if (this.d.peerExecution) featureEvidence.recordAtMostEvery('multiMachine.peerExecution', `proof-refused|${authenticatedSender}|${code}`, 60 * 60_000, { kind: 'error', reason: 'peer proof refused', context: { machineId: authenticatedSender, code, dryRun: this.d.peerExecution.dryRun } });
      throw error;
    }
  }

  private handleProofInner(raw: unknown, authenticatedSender: string): { accepted: true } {
    if (!raw || typeof raw !== 'object') throw new Error('ssh-proof-invalid');
    // An older sender still adds the time since its own start: unsigned, and not comparable with ours.
    const { monotonicDeadlineMs: _, ...proof } = raw as DirectionalSshProof;
    if (proof.sourceMachineId !== authenticatedSender || proof.targetMachineId !== this.d.selfMachineId || typeof proof.machineSignature !== 'string') throw new Error('ssh-proof-principal-mismatch');
    for (const value of [proof.observerBootId, proof.endpointId, proof.targetHostKeyFingerprint, proof.challengeDigest, proof.machineSignature]) if (typeof value !== 'string' || value.length < 1 || value.length > 512) throw new Error('ssh-proof-invalid');
    if (!Number.isSafeInteger(proof.pairingEpoch) || !Number.isSafeInteger(proof.sourceClientKeyGeneration) || !Number.isSafeInteger(proof.targetHostKeyGeneration)) throw new Error('ssh-proof-invalid');
    if (!Number.isFinite(Date.parse(proof.verifiedAt)) || !Number.isFinite(Date.parse(proof.expiresAt))) throw new Error('ssh-proof-invalid');
    const peer = this.d.listPeers().find(row => row.machineId === authenticatedSender);
    if (!peer || this.pairEpoch(peer) !== proof.pairingEpoch) throw new Error('ssh-proof-epoch-mismatch');
    const advert = this.adverts.get(authenticatedSender);
    if (!advert || advert.observerBootId !== proof.observerBootId || advert.clientKeyGeneration !== proof.sourceClientKeyGeneration) throw new Error('ssh-proof-source-generation-mismatch');
    if (proof.targetHostKeyGeneration !== this.identity.hostGeneration) throw new Error('ssh-proof-target-generation-mismatch');
    if (Date.parse(proof.verifiedAt) < this.startedAtWall) throw new Error('ssh-proof-precedes-runtime-boot');
    if (!this.d.verify(authenticatedSender, canonicalDirectionalSshProof(proof), proof.machineSignature)) throw new Error('ssh-proof-signature-invalid');
    if (!this.proofFresh(proof)) throw new Error('ssh-proof-expired');
    const wallRemaining = Date.parse(proof.expiresAt) - Date.now();
    this.acceptProof({ ...proof, monotonicDeadlineMs: performance.now() + Math.max(0, Math.min(wallRemaining, this.d.freshnessMs ?? 300_000)) }, authenticatedSender);
    this.maybeRetirePreviousHost();
    return { accepted: true };
  }

  /** Delayed journal delivery is observational only and fails closed when stale. */
  handleJournalProof(raw: unknown, authenticatedSender: string): boolean {
    try { this.handleProof(raw, authenticatedSender); return true; }
    catch (error) {
      // @silent-fallback-ok — journal replication is an observational backup;
      // invalid/stale evidence is audited and must never enter readiness state.
      this.audit({ type: 'journal-proof-rejected', sourceMachineId: authenticatedSender, reason: error instanceof Error ? error.message : 'invalid' });
      return false;
    }
  }

  status(): MutualSshRuntimeStatus {
    const targets = this.d.listPeers().flatMap(peer => { const target = this.targetFor(peer); return target ? [target] : []; });
    const directions = this.controller.health(targets).map(row => ({ ...row, proof: this.proofs.get(this.key(row.sourceMachineId, row.targetMachineId)) ?? row.proof }));
    const pairs = this.d.listPeers().map(peer => {
      const local = this.proofs.get(this.key(this.d.selfMachineId, peer.machineId));
      const remote = this.proofs.get(this.key(peer.machineId, this.d.selfMachineId));
      const advert = this.adverts.get(peer.machineId);
      const mutual = Boolean(advert && MutualSshVerifier.mutual(local, remote, Date.now(), {
        monotonicNow: performance.now(),
        liveBootIds: new Set([this.d.observerBootId, advert.observerBootId]),
        sourceClientGenerations: new Map([[this.d.selfMachineId, this.identity.clientGeneration], [peer.machineId, advert.clientKeyGeneration]]),
        targetHostGenerations: new Map([[this.d.selfMachineId, this.identity.hostGeneration], [peer.machineId, advert.hostKeyGeneration]]),
      }));
      let standingKeyInstalled = false;
      try { standingKeyInstalled = Boolean(advert && this.peerAuthorizedKeys?.has(this.authorizedKey(advert))); }
      catch (error) { this.bootstrapFailures.set(peer.machineId, capturedBootstrapFailure(error, 'standing-key-store')); }
      return {
        machines: [this.d.selfMachineId, peer.machineId],
        mutual,
        standingKeyInstalled,
        standingReachable: Boolean(advert && this.standingEvidence.get(peer.machineId)?.deadline! > performance.now()
          && this.standingEvidence.get(peer.machineId)?.targetDigest === this.standingTargetDigest(advert)),
      };
    });
    const peerCount = this.d.listPeers().filter(peer => peer.machineId !== this.d.selfMachineId).length;
    const noneListed = peerCount === 0 && this.pairedPeers().length > 0;
    const proofReady = peerCount === 0 || (pairs.length === peerCount && pairs.every(pair => pair.mutual));
    const readinessRequired = this.d.requiredForReadiness === true && !this.stopped;
    const standingRequired = this.d.peerExecution?.requiredForReadiness === true && !this.d.peerExecution.dryRun;
    const standingReady = !standingRequired || pairs.every(pair => pair.mutual && pair.standingKeyInstalled && pair.standingReachable);
    const combinedReadinessRequired = readinessRequired || standingRequired;
    const ready = !noneListed && (!combinedReadinessRequired || (proofReady && standingReady));
    const blockedReasons = [...this.bootstrapFailures.values()].map(failure => failure.reason);
    if (noneListed) blockedReasons.push('no-machines-listed');
    const listedIds = new Set(this.d.listPeers().map(peer => peer.machineId));
    let retainedAccess: string[] = [];
    try { retainedAccess = this.peerAuthorizedKeys?.machines(this.d.agentId).filter(id => !listedIds.has(id)) ?? []; }
    catch { blockedReasons.push('standing-key-store-unreadable'); /* @silent-fallback-ok — shown as a named blocked reason */ }
    if (standingRequired) for (const pair of pairs) if (!pair.mutual || !pair.standingKeyInstalled || !pair.standingReachable) blockedReasons.push(`standing-key-unreachable:${pair.machines[1]}`);
    const enrollmentState = noneListed ? 'ssh-bootstrap-blocked' : this.stopped || peerCount === 0 ? 'ready' : this.bootstrapFailures.size > 0 || (combinedReadinessRequired && !standingReady) ? 'ssh-bootstrap-blocked' : this.d.dryRun || this.adverts.size < peerCount || !this.endpoint ? 'ssh-bootstrap' : proofReady ? 'ready' : 'ssh-proving';
    const capturedFailures = [...this.bootstrapFailures.entries()]
      .flatMap(([machineId, failure]) => 'detail' in failure ? [{ machineId, ...failure }] : [])
      .sort((a, b) => a.machineId.localeCompare(b.machineId) || a.reason.localeCompare(b.reason));
    return {
      enabled: true,
      dryRun: this.d.dryRun,
      listener: this.listen !== null, // open, not only being tried
      readinessRequired: combinedReadinessRequired,
      ready,
      enrollmentState,
      blockedReasons: [...new Set(blockedReasons)].sort(),
      directions,
      pairs,
      ...(retainedAccess.length > 0 ? { retainedAccess } : {}),
      ...(capturedFailures.length > 0 ? { bootstrapFailures: capturedFailures } : {}),
    };
  }

  revoke(machineId: string): void {
    this.clearPeerEvidence(machineId, false);
    this.knownPeers.delete(machineId);
    this.withdrawKeys();
  }

  /**
   * A proven key outlives a stop: the login is needed most when a server is down. Each round
   * compares the keys held now with the written list and the revoked machines, and only those
   * two take one away. A missing list or machine registry names nobody; practice writes nothing.
   */
  private withdrawKeys(): void {
    const keys = this.peerAuthorizedKeys;
    if (!keys || this.d.peerExecution!.dryRun) return;
    try {
      const listed = this.d.machineIds;
      const revoked = this.d.revokedMachineIds?.() ?? [];
      const gone = keys.machines(this.d.agentId).filter(id =>
        revoked.includes(id) || (listed !== undefined && !(listed.includes(this.d.selfMachineId) && listed.includes(id))));
      if (keys.withdraw(this.d.agentId, gone).changed) this.audit({ type: 'peer-authorized-key-withdrawn', machines: gone });
    } catch (error) {
      // @silent-fallback-ok — tried again next round; status() names an unreadable key store.
      this.audit({ type: 'peer-authorized-key-withdraw-failed', error: String(error) });
    }
  }

  async rollback(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    if (this.hostOverlapTimer) clearTimeout(this.hostOverlapTimer);
    this.timer = null;
    this.hostOverlapTimer = null;
    await Promise.race([this.endpoint?.close() ?? Promise.resolve(), new Promise<void>(resolve => setTimeout(resolve, 10_000))]);
    this.endpoint = null;
    this.listen = null;
    for (const peer of this.d.listPeers()) this.admissionStore.revoke(peer.machineId);
  }

  private async startEndpoint(): Promise<void> {
    this.endpoint = new MachineSshEndpoint({
      hostPrivateKeyPath: this.identity.hostPrivateKeyPath, admissionStore: this.admissionStore,
      hostPrivateKeyPaths: [this.identity.hostPrivateKeyPath, ...(this.servePreviousHost && this.identity.previousHostPrivateKeyPath ? [this.identity.previousHostPrivateKeyPath] : [])],
      machineId: this.d.selfMachineId, machineFingerprint: this.d.selfMachineFingerprint,
      hostGeneration: this.identity.hostGeneration,
      respond: (challenge, admission) => {
        const unsigned = { ...challenge, machineId: this.d.selfMachineId, machineFingerprint: this.d.selfMachineFingerprint, sourceClientKeyFingerprint: MachineSshIdentity.fingerprint(admission.publicKey) };
        return { ...unsigned, signature: this.d.sign(JSON.stringify({ nonce: unsigned.nonce, pairingEpoch: unsigned.pairingEpoch, observerBootId: unsigned.observerBootId, clientGeneration: unsigned.clientGeneration, hostGeneration: unsigned.hostGeneration, machineId: unsigned.machineId, sourceClientKeyFingerprint: unsigned.sourceClientKeyFingerprint, machineFingerprint: unsigned.machineFingerprint })) };
      },
    });
    this.listen = await this.endpoint.listen(this.d.bindHost, this.d.bindPort);
    if (this.servePreviousHost && this.identity.previousHostPrivateKeyPath && !this.hostOverlapTimer) {
      this.hostOverlapTimer = setTimeout(() => { void this.retirePreviousHost(); }, 600_000);
      this.hostOverlapTimer.unref?.();
    }
  }

  private async ensureEndpoint(): Promise<void> {
    try {
      await this.startEndpoint();
      this.bootstrapFailures.delete(this.d.selfMachineId);
    } catch (error) {
      // @silent-fallback-ok — endpoint bootstrap failure is retained as a
      // stable blocked reason and retried by the bounded repair controller.
      await this.endpoint?.close().catch(() => {
        // @silent-fallback-ok — best-effort cleanup of an endpoint that already
        // failed to bind; the original bootstrap failure remains authoritative.
      });
      this.endpoint = null;
      this.listen = null;
      this.bootstrapFailures.set(this.d.selfMachineId, capturedBootstrapFailure(error));
    }
  }

  /** The number both ends of a pair share now; null until the other end has signed back our values. */
  private pairEpoch(peer: MutualSshPeer): number | null {
    const remote = this.remotes.get(peer.machineId);
    return remote ? sharedPairingEpoch({ machineId: this.d.selfMachineId, pairingEpoch: peer.pairingEpoch }, remote) : null;
  }

  private localAdvert(pairingEpoch: number, answers?: SshAdvertAnswer): SshBootstrapAdvert {
    const now = Date.now();
    const issuedAt = new Date(now).toISOString();
    const transition = this.identity.hostGeneration > 1 ? {
      agentId: this.d.agentId, machineId: this.d.selfMachineId, pairingEpoch,
      generation: this.identity.hostGeneration, previousGeneration: this.identity.hostGeneration - 1,
      publicKey: this.identity.hostPublicKey, issuedAt,
    } : null;
    const unsigned: Omit<SshBootstrapAdvert, 'machineSignature'> = {
      machineId: this.d.selfMachineId, agentId: this.d.agentId, pairingEpoch,
      observerBootId: this.d.observerBootId, clientKeyGeneration: this.identity.clientGeneration,
      hostKeyGeneration: this.identity.hostGeneration, clientPublicKey: this.identity.clientPublicKey,
      sshHostPublicKeys: [this.identity.hostPublicKey], endpoints: this.listen && !isLoopback(this.listen.host) ? [{ ...this.listen, source: 'configured' }] : [],
      issuedAt, expiresAt: new Date(now + Math.min(300_000, this.d.freshnessMs ?? 300_000)).toISOString(),
      ...(transition ? { hostKeyTransitionSignature: this.d.sign(canonicalHostKeyProposal(transition)) } : {}),
      ...(this.d.localStandingSsh ? { standingSsh: this.d.localStandingSsh } : {}),
      ...(answers ? { answers: { machineId: answers.machineId, pairingEpoch: answers.pairingEpoch, observerBootId: answers.observerBootId } } : {}),
    };
    return { ...unsigned, machineSignature: this.d.sign(canonicalSshBootstrapAdvert(unsigned)) };
  }

  private async exchangeAdvert(machineId: string): Promise<void> {
    const peer = this.d.listPeers().find(row => row.machineId === machineId);
    if (!peer) return;
    let known = this.remotes.get(machineId);
    // At most twice: the first answer tells us what the other end wants signed back, the second carries it.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await this.d.send(machineId, { type: 'ssh-bootstrap-advert', advert: this.localAdvert(peer.pairingEpoch, known) }) as { advert?: unknown; ok?: boolean; reason?: unknown };
      if (response?.ok === false) throw new Error(typeof response.reason === 'string' ? response.reason : 'ssh-advert-refused');
      if (!response?.advert) return;
      if (!this.handleAdvert(response.advert, machineId).bound) throw new Error('ssh-advert-not-for-this-pairing');
      const now = this.remotes.get(machineId);
      if (known && now?.pairingEpoch === known.pairingEpoch && now.observerBootId === known.observerBootId) return;
      known = now;
    }
  }

  /** `advert.pairingEpoch` is the shared number here; `remoteEpoch` is the one the other end signed. */
  private installAdvert(advert: SshBootstrapAdvert, remoteEpoch: number): void {
    let prior = this.adverts.get(advert.machineId);
    if (prior && advert.pairingEpoch === prior.pairingEpoch && (advert.clientKeyGeneration < prior.clientKeyGeneration || advert.hostKeyGeneration < prior.hostKeyGeneration)) throw new Error('ssh-advert-rollback-rejected');
    if (prior && advert.pairingEpoch !== prior.pairingEpoch) {
      this.clearPeerEvidence(advert.machineId);
      prior = undefined;
    }
    // A key outlives a restart, the memory of its advert does not: compare the key itself.
    if (!prior && this.peerAuthorizedKeys?.grants(advert.agentId).some(held => held.machineId === advert.machineId
      && (held.pairingEpoch !== advert.pairingEpoch || held.clientKeyGeneration !== advert.clientKeyGeneration || held.publicKey !== advert.clientPublicKey.trim().split(/\s+/, 2).join(' ')))) this.clearPeerEvidence(advert.machineId);
    if (prior && (advert.clientKeyGeneration !== prior.clientKeyGeneration || advert.clientPublicKey !== prior.clientPublicKey)) {
      const revoked = this.peerAuthorizedKeys?.revoke(this.d.agentId, advert.machineId);
      this.standingEvidence.delete(advert.machineId);
      if (revoked?.changed) this.audit({ type: 'peer-authorized-key-rotation-revoked', machineId: advert.machineId, dryRun: revoked.dryRun });
    }
    if (prior && advert.hostKeyGeneration === prior.hostKeyGeneration && advert.sshHostPublicKeys[0] !== prior.sshHostPublicKeys[0]) { this.d.notifySecurity?.({ type: 'host-key-substitution', machineId: advert.machineId }); throw new Error('ssh-host-key-substitution'); }
    if (prior && advert.hostKeyGeneration > prior.hostKeyGeneration) {
      if (!advert.hostKeyTransitionSignature) throw new Error('ssh-host-key-transition-signature-missing');
      const lifecycle = this.hostKeys.get(advert.machineId) ?? new SshHostKeyLifecycle({ generation: prior.hostKeyGeneration, publicKey: prior.sshHostPublicKeys[0] });
      this.hostKeys.set(advert.machineId, lifecycle);
      const proposal = {
        agentId: advert.agentId, machineId: advert.machineId, pairingEpoch: remoteEpoch,
        generation: advert.hostKeyGeneration, previousGeneration: prior.hostKeyGeneration,
        publicKey: advert.sshHostPublicKeys[0], issuedAt: advert.issuedAt, machineSignature: advert.hostKeyTransitionSignature,
      };
      lifecycle.propose(proposal, {
        verifyMachine: row => this.d.verify(advert.machineId, canonicalHostKeyProposal(row), row.machineSignature),
        verifyPreviousHost: () => false,
      });
      this.candidateAdverts.set(advert.machineId, advert);
      this.d.notifySecurity?.({ type: 'host-key-quarantined', machineId: advert.machineId, generation: advert.hostKeyGeneration });
      return;
    }
    this.adverts.set(advert.machineId, advert);
    if (!this.hostKeys.has(advert.machineId)) this.hostKeys.set(advert.machineId, new SshHostKeyLifecycle({ generation: advert.hostKeyGeneration, publicKey: advert.sshHostPublicKeys[0] }));
    if (!this.d.dryRun) this.admissionStore.reconcile([...this.adverts.values()].map(row => ({ agentId: row.agentId, machineId: row.machineId, pairingEpoch: row.pairingEpoch, clientGeneration: row.clientKeyGeneration, observerBootId: row.observerBootId, publicKey: row.clientPublicKey, expiresAt: row.expiresAt })));
  }

  private targetFor(peer: MutualSshPeer): SshProbeTarget | null {
    const advert = this.candidateAdverts.get(peer.machineId) ?? this.adverts.get(peer.machineId);
    const endpoint = advert?.endpoints[0];
    if (!advert || !endpoint || advert.pairingEpoch !== this.pairEpoch(peer)) return null;
    return {
      sourceMachineId: this.d.selfMachineId, targetMachineId: peer.machineId,
      host: endpoint.host, port: endpoint.port, endpointId: `${endpoint.source}:${createHash('sha256').update(`${endpoint.host}:${endpoint.port}`).digest('hex').slice(0, 12)}`,
      pairingEpoch: advert.pairingEpoch, observerBootId: this.d.observerBootId,
      sourceClientKeyGeneration: this.identity.clientGeneration, targetHostKeyGeneration: advert.hostKeyGeneration,
      targetHostPublicKey: advert.sshHostPublicKeys[0], clientPrivateKeyPath: this.identity.clientPrivateKeyPath,
      expectedMachineFingerprint: peer.machineFingerprint,
      expectedSourceClientKeyFingerprint: MachineSshIdentity.fingerprint(this.identity.clientPublicKey),
      verifyMachineResponse: (payload, signature) => this.d.verify(peer.machineId, payload, signature),
      signProof: payload => this.d.sign(payload),
    };
  }

  private acceptProof(proof: DirectionalSshProof, origin: string): void {
    if (proof.sourceMachineId !== origin) throw new Error('ssh-proof-origin-mismatch');
    this.proofs.set(this.key(proof.sourceMachineId, proof.targetMachineId), proof);
    this.persistProofs();
    this.reconcilePeerExecution(proof.sourceMachineId === this.d.selfMachineId ? proof.targetMachineId : proof.sourceMachineId);
  }

  private promoteProvenHostKey(machineId: string, generation: number): void {
    const candidate = this.candidateAdverts.get(machineId);
    const lifecycle = this.hostKeys.get(machineId);
    if (!candidate || !lifecycle || candidate.hostKeyGeneration !== generation) return;
    lifecycle.proveCandidate(generation);
    lifecycle.promote(generation, true);
    this.candidateAdverts.delete(machineId);
    this.adverts.set(machineId, candidate);
    this.admissionStore.reconcile([...this.adverts.values()].map(row => ({ agentId: row.agentId, machineId: row.machineId, pairingEpoch: row.pairingEpoch, clientGeneration: row.clientKeyGeneration, observerBootId: row.observerBootId, publicKey: row.clientPublicKey, expiresAt: row.expiresAt })));
    this.audit({ type: 'host-key-promoted', machineId, generation });
  }

  private clearPeerEvidence(machineId: string, takeKey = true): void {
    const revoked = takeKey ? this.peerAuthorizedKeys?.revoke(this.d.agentId, machineId) : undefined;
    this.standingEvidence.delete(machineId);
    if (revoked?.changed) this.audit({ type: 'peer-authorized-key-revoked', machineId, dryRun: revoked.dryRun });
    this.admissionStore.revoke(machineId);
    this.endpoint?.revoke(machineId);
    this.adverts.delete(machineId);
    this.candidateAdverts.delete(machineId);
    this.hostKeys.delete(machineId);
    for (const key of [...this.proofs.keys()]) if (key.startsWith(`${machineId}->`) || key.endsWith(`->${machineId}`)) this.proofs.delete(key);
    this.persistProofs();
  }

  private reconcilePeerExecution(machineId: string): void {
    if (!this.peerAuthorizedKeys) return;
    const peer = this.d.listPeers().find(row => row.machineId === machineId);
    const advert = this.adverts.get(machineId);
    if (!peer || !advert || this.pairEpoch(peer) !== advert.pairingEpoch) return;
    const local = this.proofs.get(this.key(this.d.selfMachineId, machineId));
    const remote = this.proofs.get(this.key(machineId, this.d.selfMachineId));
    if (!MutualSshVerifier.mutual(local, remote, Date.now(), {
      monotonicNow: performance.now(),
      liveBootIds: new Set([this.d.observerBootId, advert.observerBootId]),
      sourceClientGenerations: new Map([[this.d.selfMachineId, this.identity.clientGeneration], [machineId, advert.clientKeyGeneration]]),
      targetHostGenerations: new Map([[this.d.selfMachineId, this.identity.hostGeneration], [machineId, advert.hostKeyGeneration]]),
    })) return;
    try {
      const result = this.peerAuthorizedKeys.reconcile(this.authorizedKey(advert));
      if (result.changed) {
        this.audit({ type: 'peer-authorized-key-reconciled', machineId, pairingEpoch: advert.pairingEpoch, clientKeyGeneration: advert.clientKeyGeneration, dryRun: result.dryRun });
        featureEvidence.record('multiMachine.peerExecution', { kind: 'fired', reason: result.dryRun ? 'would install a verified peer key' : 'installed a verified peer key', context: { machineId, pairingEpoch: advert.pairingEpoch, clientKeyGeneration: advert.clientKeyGeneration, dryRun: result.dryRun } });
      }
      this.bootstrapFailures.delete(machineId);
    } catch (error) {
      this.bootstrapFailures.set(machineId, capturedBootstrapFailure(error, 'standing-key-store'));
      featureEvidence.record('multiMachine.peerExecution', { kind: 'error', reason: 'could not write the peer key to the standing key store', context: { machineId, pairingEpoch: advert.pairingEpoch, dryRun: this.d.peerExecution?.dryRun ?? null } });
    }
  }

  private async probeStandingAccess(machineId: string): Promise<void> {
    if (!this.peerAuthorizedKeys || this.d.peerExecution?.dryRun) return;
    const advert = this.adverts.get(machineId);
    if (!advert?.standingSsh) {
      this.standingEvidence.delete(machineId);
      this.bootstrapFailures.set(machineId, { reason: 'standing-ssh-endpoint-missing' });
      return;
    }
    try {
      await this.standingVerifier.probe({ ...advert.standingSsh, clientPrivateKeyPath: this.identity.clientPrivateKeyPath });
      this.standingEvidence.set(machineId, {
        deadline: performance.now() + (this.d.freshnessMs ?? 300_000),
        targetDigest: this.standingTargetDigest(advert),
      });
      this.bootstrapFailures.delete(machineId);
    } catch (error) {
      this.standingEvidence.delete(machineId);
      this.bootstrapFailures.set(machineId, capturedBootstrapFailure(error, 'standing-ssh'));
    }
  }

  private authorizedKey(advert: SshBootstrapAdvert): PeerAuthorizedKey {
    return {
      agentId: advert.agentId,
      machineId: advert.machineId,
      pairingEpoch: advert.pairingEpoch,
      clientKeyGeneration: advert.clientKeyGeneration,
      publicKey: advert.clientPublicKey,
    };
  }

  private standingTargetDigest(advert: SshBootstrapAdvert): string {
    return createHash('sha256').update(JSON.stringify({
      machineId: advert.machineId,
      pairingEpoch: advert.pairingEpoch,
      observerBootId: advert.observerBootId,
      clientKeyGeneration: advert.clientKeyGeneration,
      standingSsh: advert.standingSsh ?? null,
    })).digest('hex');
  }

  private maybeRetirePreviousHost(): void {
    if (!this.servePreviousHost || !this.identity.previousHostPrivateKeyPath) return;
    const peers = this.d.listPeers().filter(peer => peer.machineId !== this.d.selfMachineId);
    const allProven = peers.length > 0 && peers.every(peer => {
      const proof = this.proofs.get(this.key(peer.machineId, this.d.selfMachineId));
      return this.proofFresh(proof) && proof?.targetHostKeyGeneration === this.identity.hostGeneration && proof.pairingEpoch === this.pairEpoch(peer);
    });
    if (allProven) void this.retirePreviousHost();
  }

  private async retirePreviousHost(): Promise<void> {
    if (!this.servePreviousHost || this.stopped) return;
    this.servePreviousHost = false;
    if (this.hostOverlapTimer) clearTimeout(this.hostOverlapTimer);
    this.hostOverlapTimer = null;
    await this.endpoint?.close();
    this.endpoint = null;
    this.listen = null;
    await this.ensureEndpoint();
    this.audit({ type: 'local-host-key-overlap-retired', generation: this.identity.hostGeneration });
  }

  private proofFresh(proof: DirectionalSshProof | undefined): boolean {
    return Boolean(proof && Date.parse(proof.expiresAt) > Date.now() && (proof.monotonicDeadlineMs === undefined || proof.monotonicDeadlineMs > performance.now()));
  }
  private key(source: string, target: string): string { return `${source}->${target}`; }
  private audit(event: Record<string, unknown>): void { this.d.audit?.({ ...event, at: new Date().toISOString() }); }

  private invalidatePersistedProofs(): void {
    try {
      if (fs.lstatSync(this.proofFile).isSymbolicLink()) throw new Error('ssh-proof-store-symlink-refused');
      JSON.parse(fs.readFileSync(this.proofFile, 'utf8')) as StoredProofs;
      // Proof authority is process-local. A restart gets a new observer boot id and
      // must actively re-observe both directions instead of reviving wall-clock data.
      this.persistProofs();
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }

  private persistProofs(): void {
    fs.mkdirSync(path.dirname(this.proofFile), { recursive: true, mode: 0o700 });
    if (fs.existsSync(this.proofFile) && fs.lstatSync(this.proofFile).isSymbolicLink()) throw new Error('ssh-proof-store-symlink-refused');
    const tmp = `${this.proofFile}.${process.pid}.${randomUUID()}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify({ version: 1, proofs: [...this.proofs.values()].map(({ monotonicDeadlineMs: _, ...proof }) => proof) }, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(tmp, this.proofFile);
  }
}

function isLoopback(host: string): boolean { return host === 'localhost' || host === '::1' || host.startsWith('127.'); }
