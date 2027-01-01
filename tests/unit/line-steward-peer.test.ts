/**
 * Unit tests — the Line Steward's peer half (spec docs/specs/test-machine-version-self-heal.md Part B):
 * trigger table and fences-first, three agreeing blocks before any action, the idle point (admission
 * closed, drain checked), reservation before any side effect, the install → committed-restart lift →
 * post-boot re-check sequence, the uncommitted boot rollback, superseded, budget and rungs from the
 * lead's row (local fallback budget one), and the standby no-op on the lease holder.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { PeerSteward, type PeerStewardDeps } from '../../src/localVerify/lineSteward/PeerSteward.js';
import { FenceStore, type FenceConfigPort } from '../../src/localVerify/lineSteward/fenceStore.js';
import { resolveSelfHealConfig } from '../../src/localVerify/lineSteward/config.js';
import { buildVerifierAdvert, verifyVerifierAdvert, type VerifierAdvertBlock } from '../../src/localVerify/lineSteward/verifierAdvert.js';
import type { VerifierComponents } from '../../src/core/verifierAdvertShape.js';
import type { SkewRow } from '../../src/localVerify/lineSteward/lineState.js';

const LEAD_V = '1.3.2140';
const LEAD: VerifierComponents = { instarVersion: LEAD_V, nodeVersion: 'v24.14.1', verifierVersion: 'vh3:' + 'a'.repeat(32), policyHash: '1'.repeat(64), protectedHash: '2'.repeat(64), verifierManifestHash: '3'.repeat(64) };
const PEER_OLD: VerifierComponents = { ...LEAD, instarVersion: '1.3.2133', verifierVersion: 'vh3:' + 'b'.repeat(32), verifierManifestHash: '4'.repeat(64) };

function makeSigner(machineId: string): { signer: MachineSigner; lookup: MachineKeyLookup } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pub = publicKey.export({ type: 'spki', format: 'pem' }) as string;
  const priv = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const hash = signerKeyHashOf(pub);
  return { signer: { machineId: () => machineId, signerKeyHash: () => hash, sign: (p) => ({ machineId, signerKeyHash: hash, sig: edSign(p, priv) }) }, lookup: (id, h) => (id === machineId && h === hash ? { status: 'ok', publicKeyPem: pub } : { status: 'unknown' }) };
}

class MemConfig implements FenceConfigPort {
  peerEnabled: boolean | undefined = true; fenceSetHash: string | undefined;
  read() { return { peerEnabled: this.peerEnabled, fenceSetHash: this.fenceSetHash }; }
  write(n: { peerEnabled: boolean; fenceSetHash: string | null }) { this.peerEnabled = n.peerEnabled; this.fenceSetHash = n.fenceSetHash ?? undefined; }
}

describe('PeerSteward (Part B)', () => {
  let tmp: string;
  let nowMs: number;
  let cfg: MemConfig;
  let fences: FenceStore;
  let self: VerifierComponents;
  let running: string;
  let leadBlock: VerifierAdvertBlock | null;
  let leadRow: { row: SkewRow | null; historyNotRecovered: boolean } | null;
  let drained: boolean;
  let holdsLease: boolean;
  const lead = makeSigner('m_lead');
  const me = makeSigner('m_peer');
  let applied: Array<{ version: string; episodeId: string }>;
  let sources: Array<string | undefined>;
  let restarts: Array<{ episodeId: string }>;
  let rollbacks: number;
  let posted: Array<Record<string, unknown>>;
  let pauses: boolean[];
  let committed: ((v: string) => void) | null;
  let audit: Array<Record<string, unknown>>;
  let beat = 0;
  let applyBehaviour: 'ok' | 'busy' | 'fail' | 'custody' = 'ok';
  let boots = 0;
  let restartBehaviour: 'commit' | 'defer' | 'refuse' = 'commit';

  /** The row the lead's own tick opens for this machine (its probe saw the skew); the peer's records name its episode. */
  function openRow(over: Partial<SkewRow> = {}): SkewRow {
    return { episodeId: 'ep-lead-1', machineId: 'm_peer', openedAt: new Date(nowMs).toISOString(), lastSeenAt: new Date(nowMs).toISOString(), leaseEpoch: 7, lead: LEAD, peer: PEER_OLD, causes: ['instar-version'], attempts: [], droppedCount: 0, failures: 0, ...over };
  }

  function block(version = LEAD_V, bootId = '1764300000000', epoch = 7): VerifierAdvertBlock {
    beat += 1;
    return buildVerifierAdvert({ components: { ...LEAD, instarVersion: version }, leaseEpoch: epoch, bootId, beatSeq: beat, issuedAt: new Date(nowMs).toISOString(), signer: lead.signer })!;
  }

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-peer-steward-'));
    nowMs = Date.parse('2026-11-29T20:00:00Z');
    cfg = new MemConfig();
    fences = new FenceStore({ stateDir: tmp, config: cfg, maxActiveFences: 16, noteMaxChars: 200, untilHorizonDays: 30 });
    self = { ...PEER_OLD }; running = PEER_OLD.instarVersion;
    leadBlock = null; leadRow = { row: openRow(), historyNotRecovered: false };
    drained = true; holdsLease = false;
    applied = []; sources = []; restarts = []; rollbacks = 0; posted = []; pauses = []; committed = null; audit = []; beat = 0;
    applyBehaviour = 'ok'; restartBehaviour = 'commit';
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'lv-peer-steward-test' }); });

  /** Each build() is a new process (its own boot id), the way a restart is. */
  function build(over: Partial<PeerStewardDeps> = {}, cfg: Record<string, unknown> = {}): PeerSteward {
    const c = resolveSelfHealConfig({ tickMs: 60_000, attemptSpacingMs: 600_000, ...cfg }, {});
    boots += 1;
    const myBoot = `boot-${boots}`;
    const s = new PeerSteward({
      stateDir: tmp, machineId: 'm_peer', config: () => c, now: () => nowMs, bootId: () => myBoot,
      lease: { holdsLease: () => holdsLease, holderMachineId: () => 'm_lead', leaseEpoch: () => 7 },
      leadBlock: () => (leadBlock && verifyVerifierAdvert(lead.lookup, leadBlock) === 'ok' ? leadBlock : null),
      selfComponents: () => self, installedVersion: () => running, runningVersion: () => running,
      fences, memoryHold: () => false, drained: () => drained,
      setPause: (on) => pauses.push(on),
      applyExact: async (version, opts) => {
        applied.push({ version, episodeId: opts.episodeId }); sources.push(opts.sourceSha);
        if (applyBehaviour === 'busy') return { ok: false, reason: 'applier-busy' };
        if (applyBehaviour === 'custody') return { ok: false, reason: 'custody-hold', detail: 'Install refused: the previous install is under custody' };
        if (applyBehaviour === 'fail') return { ok: false, reason: 'install-failed', detail: 'validate failed' };
        // The install lands on disk; the restart commits (the listener lifts), then "exit".
        running = version;
        if (restartBehaviour === 'commit') { committed?.(version); return { ok: true, restartRequested: true }; }
        return { ok: true, restartRequested: false };
      },
      requestRestart: async (opts) => { restarts.push({ episodeId: opts.episodeId }); if (restartBehaviour === 'commit') { committed?.(running); return { requested: true, deferred: false }; } return restartBehaviour === 'defer' ? { requested: false, deferred: true } : { requested: false, deferred: false }; },
      rollback: async () => { rollbacks += 1; running = PEER_OLD.instarVersion; self = { ...PEER_OLD }; return { ok: true }; },
      readLeadRow: async () => leadRow,
      postAttempt: async (body) => { posted.push(body); return { status: 200, body: { ok: true } }; },
      signer: me.signer,
      selfStatus: () => ({ bootedAt: new Date(nowMs - 3_600_000).toISOString(), liftedAt: null }),
      noteLifted: () => {}, setQuiesced: () => {},
      audit: (row) => audit.push(row), attention: () => {}, enabled: () => true,
      ...over,
    });
    committed = (v) => s.onRestartCommitted(v);
    return s;
  }

  /** Feed two agreeing blocks and stage the third (the next tick sees three agreeing beats, one minute apart). */
  async function stabilise(s: PeerSteward, version = LEAD_V): Promise<void> {
    for (let i = 0; i < 2; i++) { leadBlock = block(version); await s.tick(); nowMs += 60_000; }
    leadBlock = block(version);
  }

  it('the lease holder has no peer half', async () => {
    holdsLease = true;
    const s = build();
    expect(await s.tick()).toEqual({ acted: false, waiting: 'standby' });
  });

  it('without the lead block it waits for components; with equal components it has nothing to do and holds no pause', async () => {
    const s = build();
    expect(await s.tick()).toMatchObject({ waiting: 'components-unavailable' });
    self = { ...LEAD }; running = LEAD_V;
    leadBlock = block();
    expect(await s.tick()).toMatchObject({ waiting: 'nothing-to-do' });
    expect(pauses).toEqual([]);
    expect(posted).toEqual([]);
  });

  it.each([['with', 'c'.repeat(40)], ['without', undefined]])('%s a source commit from the lead: the installer gets exactly what the lead sent', async (_what, sourceSha) => {
    const s = build();
    await stabilise(s);
    if (sourceSha) leadBlock = { ...leadBlock!, sourceSha };
    await s.tick();
    expect(applied).toEqual([{ version: LEAD_V, episodeId: 'ep-lead-1' }]);
    expect(sources).toEqual([sourceSha]);
  });

  it('acts only after three agreeing blocks; a lead flapping between versions never drives an install', async () => {
    const s = build();
    leadBlock = block('1.3.2140'); expect(await s.tick()).toMatchObject({ waiting: 'lead-unstable-block' }); nowMs += 60_000;
    leadBlock = block('1.3.2141'); expect(await s.tick()).toMatchObject({ waiting: 'lead-unstable-block' }); nowMs += 60_000;
    leadBlock = block('1.3.2140'); expect(await s.tick()).toMatchObject({ waiting: 'lead-unstable-block' }); nowMs += 60_000;
    expect(applied).toEqual([]);
  });

  it('version skew: reserve → install → lift inside the committed restart → post-boot re-check reports ok', async () => {
    const r = fences.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'fingerprint-equals-lead' });
    expect(r.ok).toBe(true);
    const s = build();
    await stabilise(s);
    const res = await s.tick();
    expect(res).toMatchObject({ acted: true, action: 'installed-restart-requested' });
    expect(pauses[0]).toBe(true); // admission closed before the drain check
    expect(applied).toEqual([{ version: LEAD_V, episodeId: 'ep-lead-1' }]);
    // The reservation was posted BEFORE the install, signed by this machine.
    expect(posted[0]).toMatchObject({ kind: 'reservation', outcome: 'waiting', reason: 'install-staged', targetVersion: LEAD_V });
    expect(posted[0].sig).toMatchObject({ machineId: 'm_peer' });
    // The fence was lifted inside the committed restart: peer.enabled back to true, pending marked committed.
    expect(cfg.peerEnabled).toBe(true);
    expect(fences.active()).toHaveLength(0);
    const pending = s.view().pending!;
    expect(pending.committed).toBe(true);
    expect(pending.liftedIds).toHaveLength(1);
    // "Boot": a fresh steward on the same state dir with the new live components re-checks against the lead and reports ok.
    self = { ...LEAD };
    const s2 = build();
    await s2.tick();
    expect(s2.view().pending).toBeNull();
    const outcome = posted.find((p) => p.kind === 'outcome');
    expect(outcome).toMatchObject({ outcome: 'ok', reason: 'repaired-match', targetVersion: LEAD_V });
    expect(rollbacks).toBe(0);
  });

  it('fences first: a manual or unknown fence, memory or qualification blocks any repair', async () => {
    fences.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'manual-fence' });
    expect(applied).toEqual([]);
    expect(posted.filter((p) => p.kind === 'waiting')).toHaveLength(1); // one record per change, not per tick
    await s.tick();
    expect(posted.filter((p) => p.kind === 'waiting')).toHaveLength(1);
    // Unknown: config bit set, records gone.
    cfg.peerEnabled = false; cfg.fenceSetHash = 'deadbeef';
    expect(await s.tick()).toMatchObject({ waiting: 'unknown-fence' });
  });

  it('fences first: this machine\'s own memory hold blocks any repair', async () => {
    const s = build({ memoryHold: () => true });
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'memory' });
    expect(applied).toEqual([]);
    expect(pauses).toEqual([]);
  });

  it('while the lead itself has an update pending it waits, then heals to the lead\'s running version after the hold bound', async () => {
    const s = build();
    beat = 0;
    for (let i = 0; i < 3; i++) { beat += 1; leadBlock = buildVerifierAdvert({ components: LEAD, installedVersion: '1.3.2141', leaseEpoch: 7, bootId: 'b', beatSeq: beat, issuedAt: new Date(nowMs).toISOString(), signer: lead.signer })!; await s.tick(); nowMs += 60_000; }
    expect(s.view().lastWaiting).toBe('lead-update-pending');
    expect(applied).toEqual([]);
    nowMs += 2 * 3_600_000 + 60_000;
    let r: Awaited<ReturnType<PeerSteward['tick']>> = { acted: false };
    for (let i = 0; i < 3; i++) { beat += 1; leadBlock = buildVerifierAdvert({ components: LEAD, installedVersion: '1.3.2141', leaseEpoch: 7, bootId: 'b', beatSeq: beat, issuedAt: new Date(nowMs).toISOString(), signer: lead.signer })!; r = await s.tick(); if (r.acted) break; nowMs += 60_000; }
    expect(r.acted).toBe(true);
    expect(applied[0].version).toBe(LEAD_V); // the lead's RUNNING version, not its installed one
  });

  it('the idle point: admission is closed first and the install waits for the drain; a drain that never comes releases the pause after the hold bound', async () => {
    drained = false;
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'draining' });
    expect(pauses).toEqual([true]);
    expect(applied).toEqual([]);
    nowMs += 30 * 60_000;
    drained = true;
    expect(await s.tick()).toMatchObject({ acted: true });
    expect(applied).toHaveLength(1);
    // A fresh steward whose drain never comes: pause released after restartHoldMaxMs.
    const t2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-peer-steward2-'));
    try {
      drained = false; pauses.length = 0; applied.length = 0; running = PEER_OLD.instarVersion; self = { ...PEER_OLD };
      const s2 = build({ stateDir: t2 });
      await stabilise(s2);
      await s2.tick();
      nowMs += 2 * 3_600_000 + 1;
      expect(await s2.tick()).toMatchObject({ waiting: 'restart-held' });
      expect(pauses[pauses.length - 1]).toBe(false);
    } finally { SafeFsExecutor.safeRmSync(t2, { recursive: true, force: true, operation: 'lv-peer-steward-test' }); }
  });

  it('a failed install reports failed and releases the pause; applier-busy waits and retries without charging a failure', async () => {
    applyBehaviour = 'fail';
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ acted: true, action: 'install-failed' });
    expect(posted.filter((p) => p.kind === 'outcome')[0]).toMatchObject({ outcome: 'failed', reason: 'install-failed' });
    expect(pauses[pauses.length - 1]).toBe(false);
    expect(s.view().pending).toBeNull();
    applyBehaviour = 'busy'; posted.length = 0;
    nowMs += 11 * 60_000;
    await stabilise(s); // the lead's beats keep coming while the clock moves
    expect(await s.tick()).toMatchObject({ waiting: 'applier-busy' });
    expect(posted.filter((p) => p.kind === 'outcome')).toHaveLength(0);
  });

  it('waits for disk space before pausing the line or taking a reservation, then installs on the first check with room', async () => {
    let full = true;
    const s = build({ spaceHold: () => full });
    await stabilise(s);
    for (let i = 0; i < 12; i++) { expect(await s.tick()).toMatchObject({ waiting: 'low-disk-space' }); nowMs += 60_000; leadBlock = block(); }
    expect(applied).toEqual([]);
    expect(pauses).toEqual([]);
    expect(posted.filter((p) => p.kind === 'reservation')).toHaveLength(0);
    expect(posted.filter((p) => p.kind === 'waiting')).toHaveLength(1);
    full = false;
    expect(await s.tick()).toMatchObject({ action: 'installed-restart-requested' });
  });

  it('disk space lost after that check closes the reservation without charging a failure and keeps the ordinary spacing', async () => {
    const s = build({ applyExact: async () => ({ ok: false, reason: 'low-disk-space' }) });
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'low-disk-space' });
    expect(s.view()).toMatchObject({ pending: null, paused: false });
    expect(posted.filter(p => p.kind === 'outcome')).toEqual([expect.objectContaining({ outcome: 'superseded', reason: 'low-disk-space' })]);
    nowMs += 60_000;
    leadBlock = block();
    expect(await s.tick()).toMatchObject({ waiting: 'attempt-spacing' });
  });

  it('a custody hold waits before pausing the line or taking a reservation, across spacing windows', async () => {
    const s = build({ custodyHold: () => true });
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'custody-hold' });
    // Eleven minutes of a live lead beating every minute: past the attempt spacing, every block stable.
    for (let i = 0; i < 11; i++) { nowMs += 60_000; leadBlock = block(); expect(await s.tick()).toMatchObject({ waiting: 'custody-hold' }); }
    expect(applied).toEqual([]);
    expect(pauses).toEqual([]);
    expect(posted.filter((p) => p.kind === 'reservation')).toHaveLength(0);
    expect(posted.filter((p) => p.kind === 'waiting')).toHaveLength(1);
    expect(posted.filter((p) => p.kind === 'waiting')[0]).toMatchObject({ reason: 'waiting:custody-hold' });
  });

  it('a restart-only repair still proceeds under custody: it moves no install folder', async () => {
    self = { ...LEAD }; running = LEAD_V;
    const soon = new Date(nowMs - 1000).toISOString();
    fences.create({ by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: `until:${soon}` });
    const s = build({ custodyHold: () => true });
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ acted: true, action: 'restart-requested' });
    expect(applied).toEqual([]);
    expect(restarts).toHaveLength(1);
  });

  it('custody arriving after the precondition closes the reservation as superseded, never as a failure', async () => {
    applyBehaviour = 'custody';
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'custody-hold' });
    expect(posted.filter((p) => p.kind === 'outcome')).toEqual([expect.objectContaining({ outcome: 'superseded', reason: 'custody-hold' })]);
    expect(pauses[pauses.length - 1]).toBe(false);
    expect(s.view().pending).toBeNull();
  });

  it('budget: with two failures on the lead\'s row the next attempt waits for the 60-minute rung, then 4 h; a breaker stops it until acked; the local fallback budget is one', async () => {
    const episodeTick = async (s: PeerSteward) => { leadBlock = block(); return s.tick(); };
    const s = build();
    await stabilise(s);
    const failedAttempts = (n: number, lastAt: number) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, at: new Date(lastAt - (n - 1 - i) * 3_600_000).toISOString(), kind: 'outcome' as const, outcome: 'failed' as const, reason: 'install-failed', leaseEpoch: 7 }));
    leadRow = { row: openRow({ attempts: failedAttempts(2, nowMs - 30 * 60_000), failures: 2 }), historyNotRecovered: false };
    expect(await episodeTick(s)).toMatchObject({ waiting: 'budget-exhausted' });
    nowMs += 31 * 60_000; // 61 min since the last failure: the first rung
    await stabilise(s);
    applyBehaviour = 'fail'; // the rung attempt runs, and fails like the others
    expect(await episodeTick(s)).toMatchObject({ acted: true, action: 'install-failed' });
    // A breaker from the lead stops repairs until acknowledged.
    applied.length = 0;
    nowMs += 20 * 60_000;
    const s2 = build();
    await stabilise(s2);
    leadRow = { row: { ...leadRow.row!, breaker: 'flapping' }, historyNotRecovered: false };
    expect(await episodeTick(s2)).toMatchObject({ waiting: 'breaker' });
    leadRow = { row: { ...leadRow.row!, breaker: 'flapping', ack: { at: new Date(nowMs).toISOString(), by: 'person', expiresAt: new Date(nowMs + 3_600_000).toISOString() }, attempts: [], failures: 0 }, historyNotRecovered: false };
    const afterAck = await episodeTick(s2);
    expect(afterAck, JSON.stringify(s2.view().lastWaiting)).toMatchObject({ acted: true });
    // Unreadable lead: the local log with budget one.
    const t3 = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-peer-steward3-'));
    try {
      applyBehaviour = 'fail'; running = PEER_OLD.instarVersion; self = { ...PEER_OLD }; leadRow = null;
      const s3 = build({ stateDir: t3 });
      await stabilise(s3);
      expect((await episodeTick(s3)).acted).toBe(true); // one failure
      nowMs += 11 * 60_000;
      await stabilise(s3);
      expect(await episodeTick(s3)).toMatchObject({ waiting: 'budget-exhausted' });
    } finally { SafeFsExecutor.safeRmSync(t3, { recursive: true, force: true, operation: 'lv-peer-steward-test' }); }
  });

  it('a restart that never committed rolls the install back at the next boot and reports it', async () => {
    restartBehaviour = 'defer';
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ acted: true, action: 'installed-restart-deferred' });
    expect(s.view().pending!.committed).toBe(false);
    // The process came back (crash, or another restart) without the committed step.
    const s2 = build();
    await s2.tick();
    expect(rollbacks).toBe(1);
    expect(posted.find((p) => p.kind === 'outcome')).toMatchObject({ outcome: 'failed', reason: 'restart-not-committed' });
    expect(s2.view().pending).toBeNull();
    expect(running).toBe(PEER_OLD.instarVersion);
  });

  it('a lead that left the target before boot: the install is rolled back and the episode is superseded', async () => {
    const s = build();
    await stabilise(s);
    await s.tick();
    expect(s.view().pending!.committed).toBe(true);
    leadBlock = block('1.3.2142');
    self = { ...LEAD };
    const s2 = build();
    await s2.tick();
    expect(rollbacks).toBe(1);
    expect(posted.find((p) => p.kind === 'outcome')).toMatchObject({ outcome: 'superseded', reason: 'lead-left-target' });
  });

  it('lifted but unequal after boot: re-fences with by line-steward and reports the mismatch', async () => {
    fences.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'fingerprint-equals-lead' });
    const s = build();
    await stabilise(s);
    await s.tick();
    expect(fences.active()).toHaveLength(0);
    // The new process runs the target version, but a different Node.
    self = { ...LEAD, nodeVersion: 'v26.0.0', verifierVersion: 'vh3:' + 'c'.repeat(32) };
    const s2 = build();
    await s2.tick();
    expect(fences.active()).toHaveLength(1);
    expect(fences.active()[0]).toMatchObject({ by: 'line-steward', clearsWhen: 'fingerprint-equals-lead' });
    expect(posted.find((p) => p.kind === 'outcome')).toMatchObject({ outcome: 'failed', reason: expect.stringMatching(/^post-boot-mismatch-node/) });
    expect(rollbacks).toBe(0);
  });

  it('fence-only repair with equal versions: the checkable fence lifts inside a restart without an install', async () => {
    self = { ...LEAD }; running = LEAD_V;
    const soon = new Date(nowMs - 1000).toISOString();
    fences.create({ by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: `until:${soon}` });
    const s = build();
    await stabilise(s);
    const r = await s.tick();
    expect(r).toMatchObject({ acted: true, action: 'restart-requested' });
    expect(applied).toEqual([]);
    expect(restarts).toHaveLength(1);
    expect(fences.active()).toHaveLength(0);
    expect(cfg.peerEnabled).toBe(true);
    // No skew row exists on the lead for a fence-only repair: the reservation stays in the local log.
    expect(posted).toEqual([]);
    expect(s.view().attempts[0]).toMatchObject({ kind: 'reservation', reason: 'restart-staged', seq: 1 });
  });

  it('the lead answers but has no row yet: waits one spacing for its probe, then proceeds on the local log with budget one', async () => {
    leadRow = { row: null, historyNotRecovered: false };
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'lead-row-missing' });
    expect(applied).toEqual([]);
    nowMs += 11 * 60_000;
    await stabilise(s);
    expect((await s.tick()).acted).toBe(true);
    expect(applied[0].episodeId).toMatch(/^local-/);
    expect(posted).toEqual([]); // a local episode is never posted: the lead would refuse the id
    // Had the lead's row appeared in the meantime, the record would carry its id.
    const t2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-peer-steward4-'));
    try {
      running = PEER_OLD.instarVersion; self = { ...PEER_OLD }; applied.length = 0;
      const s2 = build({ stateDir: t2 });
      await stabilise(s2);
      expect(await s2.tick()).toMatchObject({ waiting: 'lead-row-missing' });
      leadRow = { row: openRow(), historyNotRecovered: false };
      nowMs += 60_000; leadBlock = block();
      expect((await s2.tick()).acted).toBe(true);
      expect(applied[0].episodeId).toBe('ep-lead-1');
    } finally { SafeFsExecutor.safeRmSync(t2, { recursive: true, force: true, operation: 'lv-peer-steward-test' }); }
  });

  it('sequence numbers continue across a restart within one episode (the lead replays nothing)', async () => {
    const s = build();
    await stabilise(s);
    await s.tick(); // reservation seq 1
    self = { ...LEAD };
    const s2 = build(); // "boot"
    await s2.tick(); // outcome seq 2
    expect(posted.map((p) => [p.kind, p.seq])).toEqual([['reservation', 1], ['outcome', 2]]);
  });

  it('post-boot: the lead\'s block arriving a few beats after boot still resolves the committed repair (re-checked every tick, not once)', async () => {
    const s = build();
    await stabilise(s);
    await s.tick();
    expect(s.view().pending!.committed).toBe(true);
    // The new process boots before the pool registry holds a fresh lead block.
    self = { ...LEAD }; leadBlock = null;
    const s2 = build();
    expect(await s2.tick()).toMatchObject({ waiting: 'restart-pending' });
    expect(await s2.tick()).toMatchObject({ waiting: 'restart-pending' });
    expect(s2.view().pending).not.toBeNull();
    nowMs += 60_000; leadBlock = block();
    await s2.tick();
    expect(s2.view().pending).toBeNull();
    expect(posted.find((p) => p.kind === 'outcome')).toMatchObject({ outcome: 'ok', reason: 'repaired-match' });
  });

  it('the same process that committed never re-checks itself (its components are still the old ones)', async () => {
    const s = build();
    await stabilise(s);
    await s.tick();
    expect(await s.tick()).toMatchObject({ waiting: 'restart-pending' });
    expect(s.view().pending!.committed).toBe(true);
    expect(fences.active()).toHaveLength(0);
    expect(posted.filter((p) => p.kind === 'outcome')).toEqual([]);
  });

  it('the pause is released on every wait that is not the repair itself: standby after a lease takeover, a fence, a breaker', async () => {
    drained = false;
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'draining' });
    expect(s.view().paused).toBe(true);
    holdsLease = true; // this machine took the lease while draining
    expect(await s.tick()).toMatchObject({ waiting: 'standby' });
    expect(s.view().paused).toBe(false);
    expect(pauses).toEqual([true, false]);
    holdsLease = false;
    await stabilise(s);
    await s.tick();
    expect(s.view().paused).toBe(true);
    fences.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    expect(await s.tick()).toMatchObject({ waiting: 'manual-fence' });
    expect(s.view().paused).toBe(false);
  });

  it('a staged install whose restart stays held past the bound gives the line back and keeps the pending record', async () => {
    restartBehaviour = 'defer';
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ acted: true, action: 'installed-restart-deferred' });
    expect(s.view().paused).toBe(true);
    nowMs += 60_000;
    expect(await s.tick()).toMatchObject({ waiting: 'restart-held' });
    expect(s.view().paused).toBe(true); // within the bound: admission stays closed
    nowMs += 2 * 3_600_000;
    expect(await s.tick()).toMatchObject({ waiting: 'restart-held' });
    expect(s.view().paused).toBe(false);
    expect(s.view().pending).not.toBeNull(); // the updater still owns the deferred restart
  });

  it('applier-busy reuses one reservation and backs off 1, 2, 4 minutes', async () => {
    applyBehaviour = 'busy';
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'applier-busy' });
    const reservations = () => posted.filter((p) => p.kind === 'reservation');
    expect(reservations()).toHaveLength(1);
    expect(s.view().busy).toMatchObject({ retries: 1, reservationId: reservations()[0].reservationId });
    nowMs += 30_000; leadBlock = block();
    await s.tick();
    expect(applied).toHaveLength(1); // inside the 1-minute backoff: no retry yet
    nowMs += 31_000; leadBlock = block();
    await s.tick();
    expect(applied).toHaveLength(2);
    expect(reservations()).toHaveLength(1); // the same reservation
    expect(s.view().busy!.retries).toBe(2);
    expect(Date.parse(s.view().busy!.nextAt) - nowMs).toBe(2 * 60_000);
    applyBehaviour = 'ok';
    nowMs += 2 * 60_000 + 1; leadBlock = block();
    expect(await s.tick()).toMatchObject({ acted: true, action: 'installed-restart-requested' });
    expect(s.view().busy).toBeNull();
    expect(s.view().pending!.reservationId).toBe(reservations()[0].reservationId);
  });

  it('a failure past the budget carries its rung; the third rung is daily', async () => {
    applyBehaviour = 'fail';
    const failedAttempts = (n: number, lastAt: number) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, at: new Date(lastAt - (n - 1 - i) * 25 * 3_600_000).toISOString(), kind: 'outcome' as const, outcome: 'failed' as const, reason: 'install-failed', leaseEpoch: 7 }));
    leadRow = { row: openRow({ attempts: failedAttempts(4, nowMs - 25 * 3_600_000), failures: 4 }), historyNotRecovered: false };
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ acted: true, action: 'install-failed' });
    const outcome = posted.find((p) => p.kind === 'outcome')!;
    expect(outcome).toMatchObject({ outcome: 'failed', rung: 'daily' });
    expect(posted.find((p) => p.kind === 'reservation')!.rung).toBeUndefined();
  });

  it('the agreeing-beats window scales with a slower tick (300 s): three beats five minutes apart still count as stable', async () => {
    const s = build({}, { tickMs: 300_000 });
    for (let i = 0; i < 2; i++) { leadBlock = block(); await s.tick(); nowMs += 300_000; }
    leadBlock = block();
    expect((await s.tick()).acted).toBe(true);
  });

  it('a non-repairable cause (Node differs) is alarm-only: no install', async () => {
    self = { ...LEAD, nodeVersion: 'v26.0.0', verifierVersion: 'vh3:' + 'c'.repeat(32) };
    running = LEAD_V;
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ waiting: 'nothing-to-do' });
    expect(audit.some((a) => a.event === 'steward-waiting' && Array.isArray(a.alarmOnly) && (a.alarmOnly as string[]).includes('node'))).toBe(true);
    expect(applied).toEqual([]);
  });

  it('pool roll: a development build ahead of the lead waits for the lead instead of reinstalling the lead\'s older version', async () => {
    const DEV = `${LEAD_V}-dev.1794096000.123456789abc`;
    self = { ...PEER_OLD, instarVersion: DEV }; running = DEV;
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ acted: false, waiting: 'lead-update-pending' });
    expect(applied).toEqual([]);
    expect(pauses).toEqual([]);
  });

  it('pool roll: a development build BEHIND the lead\'s release is still repaired to the lead\'s version', async () => {
    const DEV = '1.3.2133-dev.1794096000.123456789abc';
    self = { ...PEER_OLD, instarVersion: DEV }; running = DEV;
    const s = build();
    await stabilise(s);
    expect(await s.tick()).toMatchObject({ acted: true, action: 'installed-restart-requested' });
    expect(applied).toEqual([{ version: LEAD_V, episodeId: 'ep-lead-1' }]);
  });
});
