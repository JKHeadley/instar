/**
 * Line Steward wiring (spec docs/specs/test-machine-version-self-heal.md). Built by the server
 * after Local Verify (whether or not that service was built), on every machine that has
 * `monitoring.localVerify.peer` configured at all or that may hold the lease. Everything
 * here is a thin binding of the steward to the server's real pieces: the live config, the lease
 * view, the bearer peer channel, the pool registry (the lead's verified advert, memory
 * pressure), the agent-message sender for alarms, the attention surface and the audit log.
 */

import { identityKeyLookup, loadMachineSigner, type MachineKeyLookup, type MachineSigner } from '../../core/AppRecordSignatures.js';
import type { MachineCapacity } from '../../core/types.js';
import type { MeshCommand } from '../../core/MeshRpc.js';
import type { MeshRpcClientResult } from '../../core/MeshRpcClient.js';
import { peerMemoryReason } from '../../core/machineResourceProfile.js';
import { PROTECTED_PATH_PREFIXES } from '../../monitoring/greenPrAutomergeWiring.js';
import { resolveDevAgentGate } from '../../core/devAgentGate.js';
import { parsePeers } from '../peer.js';
import { installedVerifierDir } from '../verifierVersion.js';
import { resolveSelfHealConfig, type ResolvedSelfHealConfig, type SelfHealConfigBlock } from './config.js';
import { FenceStore, type FenceConfigPort } from './fenceStore.js';
import { LineSteward } from './LineSteward.js';
import { PeerSteward } from './PeerSteward.js';
import type { LineStewardRouteDeps } from './lineStewardRoutes.js';
import { createLineEpisodesPullHandler, parseLineEpisodesPullAnswer } from './lineEpisodesPull.js';
import { buildVerifierAdvert, componentsOfAdvert, processBootId, readOwnPackage, verifyVerifierAdvert, type VerifierAdvertBlock } from './verifierAdvert.js';
import { computeVerifierComponents, type VerifierComponents } from './verifierComponents.js';

export interface LineStewardWiringOpts {
  stateDir: string;
  machineId: string;
  /** The whole agent config (for the dev-agent gate) and the live reader. */
  config: Record<string, unknown>;
  liveConfig: { get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void };
  authToken: string;
  agentId: string;
  lease: { holdsLease(): boolean; holderMachineId(): string | null; leaseEpoch(): number | null } | null;
  /** The running instar version (never the disk version) and the installed one. */
  runningVersion: () => string | null;
  installedVersion: () => string | null;
  /** The pool registry capacity for a machine (its advert, memory report); null when the pool is dark. */
  capacityOf: (machineId: string) => MachineCapacity | null;
  /** The Local Verify service when it was built (peers info for the breaker, its own peer-status, verifier hold). */
  service: () => {
    peersInfo(): { configured: Array<{ machineId: string; healthy: boolean; openUntil: string | null }> };
    peerStatus(): Record<string, unknown>;
    verifierHeld?: () => boolean;
    /** B2 drain: no run in flight or starting, no peer run, no foreign suite holder (read after the pause is set). */
    drained?: () => boolean;
    /** B2: the steward's admission close rides the updater's pause. */
    setStewardPause?: (fn: (() => boolean) | null) => void;
  } | null;
  /** Peer half (PR 2): the updater seams; absent ⇒ the peer half does not run (lead half still does). */
  updater?: {
    requestStewardRestart: (version: string, opts: { reason: string; episodeId: string }) => Promise<{ requested: boolean; deferred: boolean }>;
    setRestartCommittedListener: (fn: ((version: string) => void) | null) => void;
    rollback: () => Promise<{ ok: boolean; detail?: string }>;
  };
  /** This machine's own memory pressure (machine care); true ⇒ the peer half applies nothing. */
  selfMemoryHold?: () => boolean;
  /** The previous install here is under custody; true ⇒ the peer half installs nothing. */
  selfCustodyHold?: () => boolean;
  /** This machine has too little disk space for an install; true ⇒ the peer half installs nothing. */
  selfSpaceHold?: () => boolean;
  /** The URL this machine reaches another machine's server at (the pool's own addresses). */
  peerUrl?: (machineId: string) => string | null;
  /** The agent-message sender; `delivered`/`read` is sent. */
  send: (session: string, subject: string, body: string) => Promise<{ phase?: string } | null | undefined>;
  attention: (key: string, detail: Record<string, unknown>) => void;
  audit: (row: Record<string, unknown>) => void;
  /** The signed mesh read to a peer; null when the mesh is off. */
  meshSignedRead: ((machineId: string, command: MeshCommand, timeoutMs: number) => Promise<MeshRpcClientResult>) | null;
  poolMachines: () => string[];
  applyExact?: (version: string, opts: { reason: string; episodeId?: string; sourceSha?: string }) => Promise<unknown>;
  verifyOperatorSession?: (token: string | undefined) => boolean;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Test seam: the verifier directory to fingerprint. */
  verifierDir?: string;
}

export interface LineStewardRuntime {
  steward: LineSteward;
  /** The peer half; null when the updater seams were not passed. */
  peer: PeerSteward | null;
  /** The lead's accepted block as this machine sees it (null on the lead itself). */
  leadBlock: () => VerifierAdvertBlock | null;
  fences: FenceStore;
  routeDeps: LineStewardRouteDeps;
  /** The lead's signed block for this machine's heartbeat, or null when no components/signer yet. */
  advertBlock: (beatSeq: number) => VerifierAdvertBlock | null;
  /** The MeshRpc handler for `line-episodes-pull`. */
  pullHandler: ReturnType<typeof createLineEpisodesPullHandler>;
  /** Resolves when the components are computed (the heartbeat and peer-status carry them from then on). */
  componentsReady: Promise<VerifierComponents | null>;
  config: () => ResolvedSelfHealConfig;
  enabled: () => boolean;
  start(): void;
  stop(): void;
}

/** Whether the steward runs here at all: the gate, plus a peer config or a lease to hold. */
export function lineStewardApplies(config: Record<string, unknown>, lv: { peer?: unknown; selfHeal?: SelfHealConfigBlock } | undefined, hasLease: boolean): boolean {
  if (!lv) return false;
  if (lv.peer === undefined && !hasLease) return false;
  return resolveDevAgentGate(lv.selfHeal?.enabled, config as never);
}

export function buildLineSteward(o: LineStewardWiringOpts): LineStewardRuntime {
  const now = o.now ?? (() => Date.now());
  const lvBlock = () => (o.liveConfig.get<unknown>('monitoring.localVerify', null) ?? {}) as { selfHeal?: SelfHealConfigBlock; operatorSession?: string; peer?: { enabled?: boolean; fenceSetHash?: string }; peers?: unknown };
  const config = () => resolveSelfHealConfig(lvBlock().selfHeal, { operatorSession: lvBlock().operatorSession ?? null });
  const enabled = () => lineStewardApplies(o.config, lvBlock(), !!o.lease);
  let warned = '';
  const warnOnce = () => { const w = config().warnings.join('; '); if (w && w !== warned) { warned = w; o.audit({ event: 'line-steward-config-warnings', warnings: config().warnings }); } };

  const signer: MachineSigner | null = loadMachineSigner(o.stateDir);
  const keyLookup: MachineKeyLookup | null = identityKeyLookup(o.stateDir);

  // One config write for peer.enabled + fenceSetHash: the whole `peer` object through LiveConfig.
  const fenceConfig: FenceConfigPort = {
    read: () => {
      const peer = lvBlock().peer;
      return { peerEnabled: typeof peer?.enabled === 'boolean' ? peer.enabled : undefined, fenceSetHash: typeof peer?.fenceSetHash === 'string' ? peer.fenceSetHash : undefined };
    },
    write: (next) => {
      const peer = { ...(lvBlock().peer ?? {}), enabled: next.peerEnabled, ...(next.fenceSetHash ? { fenceSetHash: next.fenceSetHash } : {}) } as Record<string, unknown>;
      if (!next.fenceSetHash) delete peer.fenceSetHash;
      o.liveConfig.set('monitoring.localVerify.peer', peer);
    },
  };
  const fences = new FenceStore({
    stateDir: o.stateDir, config: fenceConfig, signer, now,
    maxActiveFences: config().maxActiveFences, noteMaxChars: config().noteMaxChars, untilHorizonDays: config().untilHorizonDays,
    audit: o.audit,
    onUnknown: (detail) => o.attention('local-verify:line-steward:unknown-fence:self', { note: `This machine's verifier is disabled (peer.enabled=false) with no fence record that matches the config (${detail.activeIds.length} active record(s), hash ${detail.fenceSetHash ?? 'none'}). Alarm-only: nothing lifts it until a person records or lifts the fence.`, ...detail }),
  });

  let components: VerifierComponents | null = null;
  const componentsReady = (async () => {
    try {
      const running = o.runningVersion();
      if (!running) return null;
      components = await computeVerifierComponents({ instarVersion: running, protectedList: PROTECTED_PATH_PREFIXES, verifierDir: o.verifierDir ?? installedVerifierDir() });
      o.audit({ event: 'line-steward-components', ...components });
      return components;
    } catch (err) {
      o.audit({ event: 'line-steward-components-failed', error: err instanceof Error ? err.constructor.name : 'Error' });
      return null;
    }
  })();

  const fetchImpl = o.fetchImpl ?? fetch;
  const call = async (url: string, init: RequestInit, timeoutMs = 10_000): Promise<{ status: number; body: unknown } | null> => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const r = await fetchImpl(url, { ...init, signal: ac.signal, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${o.authToken}`, 'X-Instar-AgentId': o.agentId, 'Content-Type': 'application/json' } });
      // A status refusal is complete at the headers, even if its body never arrives.
      if (url.endsWith('/local-verify/peer-status') && (r.status === 401 || r.status === 403)) {
        void r.body?.cancel().catch(() => undefined); // @silent-fallback-ok: disposal cannot change the received status
        return { status: r.status, body: null };
      }
      const text = await r.text();
      let body: unknown = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = null; } // @silent-fallback-ok — an unparseable body reads as no answer
      return { status: r.status, body };
    } catch {
      return null; // @silent-fallback-ok — unreachable / timed out: the classifier names it `unreachable`
    } finally {
      clearTimeout(t);
    }
  };

  const peers = () => parsePeers(lvBlock().peers, o.machineId);
  /** The last block accepted per holder: a replayed older block (issuedAt not strictly later) is rejected. */
  const lastAccepted = new Map<string, string>();
  /**
   * The lead's block, accepted only when (spec "Shared"): it verifies against the holder's registered key,
   * `holderMachineId` equals this machine's OWN lease read, `leaseEpoch` equals the current epoch, it was
   * received within the freshness window (advertFreshnessBeats full beats of about one minute), and its
   * `issuedAt` is not older than the last block accepted from that holder. Anything else is `null`:
   * components-unavailable, never a skew and never a lift.
   */
  const leadBlock = (): VerifierAdvertBlock | null => {
    const holder = o.lease?.holderMachineId() ?? null;
    if (!holder || holder === o.machineId) return null;
    const cap = o.capacityOf(holder);
    const block = cap?.coherenceAdvert?.verifier;
    if (!block || !keyLookup) return null;
    if (block.holderMachineId !== holder) return null;
    const epoch = o.lease?.leaseEpoch() ?? null;
    if (epoch !== null && block.leaseEpoch !== String(epoch)) return null;
    const receivedAt = cap?.coherenceAdvertReceivedAt ? Date.parse(cap.coherenceAdvertReceivedAt) : NaN;
    const freshnessMs = config().advertFreshnessBeats * 60_000;
    if (Number.isFinite(receivedAt) && now() - receivedAt > freshnessMs) return null;
    const issued = Date.parse(block.issuedAt);
    if (!Number.isFinite(issued) || now() - issued > freshnessMs) return null;
    const last = lastAccepted.get(holder);
    if (last && Date.parse(last) > issued) return null;
    if (verifyVerifierAdvert(keyLookup, block) !== 'ok') return null;
    lastAccepted.set(holder, block.issuedAt);
    return block;
  };
  const leadComponents = (): VerifierComponents | null => {
    if (o.lease ? o.lease.holdsLease() : true) return components;
    const b = leadBlock();
    return b ? componentsOfAdvert(b) : null;
  };

  const steward = new LineSteward({
    stateDir: o.stateDir, machineId: o.machineId, config, now, lease: o.lease, peers,
    fetchPeerStatus: (p) => call(`${p.url}/local-verify/peer-status`, { method: 'GET' }),
    probePeer: (p, nonce) => call(`${p.url}/local-verify/peer/probe`, { method: 'POST', body: JSON.stringify({ nonce }) }),
    peerBreakerOpen: (machineId) => {
      const info = o.service()?.peersInfo().configured.find((p) => p.machineId === machineId);
      return !!info && !info.healthy;
    },
    memoryReason: (machineId) => { const cap = o.capacityOf(machineId); return cap ? peerMemoryReason(cap) : null; },
    selfComponents: () => components,
    verifierHold: () => o.service()?.verifierHeld?.() === true,
    serviceBuilt: () => o.service() !== null,
    peerEnabled: () => fenceConfig.read().peerEnabled === true,
    fences, signer, keyLookup,
    notify: async (subject, body) => {
      warnOnce();
      const session = config().alarmSession;
      if (!session) return { sent: false, phase: 'no-alarm-session' };
      const r = await o.send(session, subject, body);
      const phase = r && typeof r.phase === 'string' ? r.phase : null;
      return { sent: phase === 'delivered' || phase === 'read', phase };
    },
    attention: o.attention,
    audit: o.audit,
    readPreviousLead: o.meshSignedRead ? async (holder) => {
      const res = await o.meshSignedRead!(holder, { type: 'line-episodes-pull', pick: 'both' }, 8_000);
      return parseLineEpisodesPullAnswer(res.ok ? res.result : null);
    } : undefined,
    enabled,
  });

  const peerRef: { peer: PeerSteward | null } = { peer: null };
  const routeDeps: LineStewardRouteDeps = {
    steward: () => (enabled() ? steward : null),
    fences: () => fences,
    config,
    selfMachineId: o.machineId,
    peerView: () => peerRef.peer?.view() ?? null,
    servicePeerStatus: () => o.service()?.peerStatus() ?? null,
    ...(o.lease ? { lease: o.lease } : {}),
    ...(o.verifyOperatorSession ? { verifyOperatorSession: o.verifyOperatorSession } : {}),
    devicePrincipal: (req) => ((req as unknown as { instarPrincipal?: { kind: string; deviceId?: string } }).instarPrincipal ?? null),
    keyLookup,
    registeredMachines: () => o.poolMachines(),
    selfComponents: () => components,
    leadComponents,
    leadRunningVersion: () => (o.lease ? o.lease.holdsLease() : true) ? o.runningVersion() : (leadBlock()?.instarVersion ?? null),
    installedVersion: o.installedVersion,
    ...(o.applyExact ? { applyExact: o.applyExact } : {}),
    ...(o.meshSignedRead ? {
      poolRead: async (machineId) => {
        const res = await o.meshSignedRead!(machineId, { type: 'line-episodes-pull', pick: 'both' }, 8_000);
        return parseLineEpisodesPullAnswer(res.ok ? res.result : null);
      },
    } : {}),
    poolMachines: o.poolMachines,
    audit: o.audit,
  };

  const pullHandler = createLineEpisodesPullHandler({ selfMachineId: o.machineId, view: () => (enabled() ? steward.view() : null) });

  // ── Peer half (spec Part B) ──
  const leadUrl = (): string | null => { const h = o.lease?.holderMachineId() ?? null; return h && h !== o.machineId && o.peerUrl ? o.peerUrl(h) : null; };
  const peer: PeerSteward | null = o.updater && o.lease ? new PeerSteward({
    stateDir: o.stateDir, machineId: o.machineId, config, now, lease: o.lease,
    leadBlock, selfComponents: () => components, installedVersion: o.installedVersion, runningVersion: o.runningVersion,
    fences, memoryHold: () => o.selfMemoryHold?.() === true, custodyHold: () => o.selfCustodyHold?.() === true,
    spaceHold: () => o.selfSpaceHold?.() === true,
    drained: () => {
      const svc = o.service();
      if (!svc) return true; // no service: nothing can be running here
      if (svc.drained) return svc.drained();
      const st = svc.peerStatus() as { inFlight?: unknown };
      return !st.inFlight;
    },
    setPause: (on) => { o.service()?.setStewardPause?.(on ? () => true : null); },
    applyExact: async (version, opts) => {
      if (!o.applyExact) return { ok: false, reason: 'updater-unavailable' };
      const r = await o.applyExact(version, opts) as { ok?: boolean; reason?: string; detail?: string; restartRequested?: boolean } | null;
      return { ok: r?.ok === true, ...(r?.reason ? { reason: r.reason } : {}), ...(r?.detail ? { detail: r.detail } : {}), ...(r?.restartRequested !== undefined ? { restartRequested: r.restartRequested } : {}) };
    },
    requestRestart: (opts) => o.updater!.requestStewardRestart(o.runningVersion() ?? '0.0.0', opts),
    rollback: () => o.updater!.rollback(),
    readLeadRow: async () => {
      const url = leadUrl();
      if (!url) return null;
      const r = await call(`${url}/local-verify/skew`, { method: 'GET' });
      if (!r || r.status !== 200 || !r.body || typeof r.body !== 'object') return null;
      const b = r.body as { skew?: { open?: Record<string, import('./lineState.js').SkewRow> }; episodes?: { historyNotRecovered?: boolean } };
      return { row: b.skew?.open?.[o.machineId] ?? null, historyNotRecovered: b.episodes?.historyNotRecovered === true };
    },
    postAttempt: (body) => { const url = leadUrl(); return url ? call(`${url}/local-verify/skew/${encodeURIComponent(o.machineId)}/attempt`, { method: 'POST', body: JSON.stringify(body) }) : Promise.resolve(null); },
    signer,
    selfStatus: () => { const e = steward.selfExtension(); return { bootedAt: e.bootedAt, liftedAt: e.liftedAt }; },
    noteLifted: () => steward.noteLifted(),
    setQuiesced: (v) => steward.setQuiesced(v),
    audit: o.audit, attention: o.attention, enabled,
  }) : null;
  peerRef.peer = peer;
  if (peer && o.updater) o.updater.setRestartCommittedListener((version) => peer.onRestartCommitted(version));

  const advertBlock = (beatSeq: number): VerifierAdvertBlock | null => {
    if (!components || !signer) return null;
    if (!(o.lease ? o.lease.holdsLease() : true)) return null; // only the lead advertises a verifier block
    try {
      return buildVerifierAdvert({ components, installedVersion: o.installedVersion(), leaseEpoch: o.lease?.leaseEpoch() ?? 0, bootId: processBootId(), beatSeq, issuedAt: new Date(now()).toISOString(), signer, ownPackage: readOwnPackage() });
    } catch {
      return null; // @silent-fallback-ok — a builder fault degrades to advert-less (components-unavailable on the peer), never a dead heartbeat
    }
  };

  let timer: ReturnType<typeof setInterval> | null = null;
  let peerTimer: ReturnType<typeof setInterval> | null = null;
  return {
    steward, peer, leadBlock, fences, routeDeps, advertBlock, pullHandler, componentsReady, config, enabled,
    start() {
      if (timer) return;
      const rec = fences.recoverAtBoot();
      if (rec.completed.length || rec.rolledBack.length) o.audit({ event: 'peer-fence-boot-recovery', ...rec });
      fences.posture();
      const tickMs = config().tickMs;
      timer = setInterval(() => { void steward.tick().catch((err) => o.audit({ event: 'line-steward-tick-error', error: err instanceof Error ? err.constructor.name : 'Error' })); }, tickMs);
      timer.unref();
      if (peer) {
        // The peer half starts once the components exist (its first tick runs the post-boot re-check).
        void componentsReady.then(() => { void peer.tick().catch((err) => o.audit({ event: 'peer-steward-tick-error', error: err instanceof Error ? err.constructor.name : 'Error' })); });
        peerTimer = setInterval(() => { void peer.tick().catch((err) => o.audit({ event: 'peer-steward-tick-error', error: err instanceof Error ? err.constructor.name : 'Error' })); }, tickMs);
        peerTimer.unref();
      }
    },
    stop() { if (timer) { clearInterval(timer); timer = null; } if (peerTimer) { clearInterval(peerTimer); peerTimer = null; } },
  };
}
