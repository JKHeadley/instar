/**
 * Governed by: Self-Heal Before Notify — The Operator Hears Only When Self-Healing Fails; Signal vs. Authority; Never Silently Cut the Data a Decision Depends On.
 *
 * The Line Steward, lead half (spec docs/specs/test-machine-version-self-heal.md Part A).
 *
 * Every 60 s the lease-holding lead reads each registered test machine's peer-status
 * (served whether or not that machine's Local Verify service was built), classifies the
 * machine as in line or out for an enumerated reason set, keeps the durable skew rows and
 * out-of-line episodes, and alarms the configured session: once a machine has been out for
 * more than 30 minutes (every reason on its own line, since when, what is being done), with
 * bounded reminders, and once when a repair has failed twice, is flapping, or the lead itself
 * is unstable. A standby does nothing. Everything here is a SIGNAL: admission of a peer stays
 * with the existing equality test in LocalVerifyService; nothing here blocks a verify.
 *
 * Runs outside LocalVerifyService (it must run on a machine whose service was not built), and
 * also serves this machine's own extended peer-status (`serviceBuilt`, `fences`, `verifier`,
 * `bootedAt`, `liftedAt`) so a lead can tell a disabled peer from an unreachable one.
 */

import crypto from 'node:crypto';
import type { MachineKeyLookup, MachineSigner } from '../../core/AppRecordSignatures.js';
import { verifyMachineSignature } from '../../core/AppRecordSignatures.js';
import type { ResolvedSelfHealConfig } from './config.js';
import type { FenceRecord, FenceStore } from './fenceStore.js';
import { LineStateStore, type LineEpisodesFile, type LineReasonCode, type LineReasonDetail, type SkewFile, type SkewAttempt } from './lineState.js';
import { compareVerifierComponents, componentsAdmit, parseVerifierComponents, type SkewCause, type VerifierComponents } from './verifierComponents.js';

export const SKEW_ATTEMPT_SIG_DOMAIN = 'instar-lv-skew-attempt-v1';
export const PEER_PROBE_SIG_DOMAIN = 'instar-lv-peer-probe-v1';

const LABEL_RE = /^[A-Za-z0-9._:-]{1,64}$/;
/** Who a tell-after acknowledgement is recorded as: the steward itself, never shown as a person. */
const AUTO_ACK_BY = 'line-steward-auto';
const MACHINE_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

/** What this machine serves about itself beyond the Local Verify service's own peer-status fields. */
export interface PeerStatusExtension {
  enabled: boolean;
  serviceBuilt: boolean;
  bootedAt: string;
  liftedAt: string | null;
  fences: Array<Pick<FenceRecord, 'id' | 'by' | 'reasonCode' | 'clearsWhen' | 'at'> & { note?: string }>;
  /** `peer.enabled=false` with no record set that hashes to the config. */
  unknownFence: boolean;
  verifier: VerifierComponents | null;
  quiesced?: boolean;
}

/** A fetched peer-status as the steward reads it (every field optional and shape-checked). */
export interface FetchedPeerStatus {
  http: number;
  enabled: boolean | undefined;
  serviceBuilt: boolean | undefined;
  bootedAt: string | null;
  liftedAt: string | null;
  fences: PeerStatusExtension['fences'];
  unknownFence: boolean;
  verifier: VerifierComponents | null;
  verifierVersion: string | null;
  policyHash: string | null;
}

export function parseFetchedPeerStatus(http: number, body: unknown): FetchedPeerStatus {
  const b = (body && typeof body === 'object' && !Array.isArray(body)) ? body as Record<string, unknown> : {};
  const fences: PeerStatusExtension['fences'] = [];
  if (Array.isArray(b.fences)) {
    for (const f of b.fences.slice(0, 64)) {
      if (!f || typeof f !== 'object') continue;
      const r = f as Record<string, unknown>;
      if (typeof r.id !== 'string' || typeof r.by !== 'string' || !LABEL_RE.test(r.by) || typeof r.reasonCode !== 'string' || !LABEL_RE.test(r.reasonCode)
        || typeof r.clearsWhen !== 'string' || r.clearsWhen.length > 80 || typeof r.at !== 'string') continue;
      fences.push({ id: r.id.slice(0, 32), by: r.by, reasonCode: r.reasonCode as FenceRecord['reasonCode'], clearsWhen: r.clearsWhen as FenceRecord['clearsWhen'], at: r.at.slice(0, 40),
        ...(typeof r.note === 'string' ? { note: r.note.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 200) } : {}) });
    }
  }
  const iso = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);
  return {
    http,
    enabled: typeof b.enabled === 'boolean' ? b.enabled : undefined,
    serviceBuilt: typeof b.serviceBuilt === 'boolean' ? b.serviceBuilt : undefined,
    bootedAt: iso(b.bootedAt),
    liftedAt: iso(b.liftedAt),
    fences,
    unknownFence: b.unknownFence === true,
    verifier: parseVerifierComponents(b.verifier),
    verifierVersion: typeof b.verifierVersion === 'string' ? b.verifierVersion.slice(0, 200) : null,
    policyHash: typeof b.policyHash === 'string' && /^[0-9a-f]{64}$/.test(b.policyHash) ? b.policyHash : null,
  };
}

// Only display complete, known verifier fingerprints. Recheck on rendering persisted episodes.
function isVerifierFingerprint(value: unknown): value is string {
  return typeof value === 'string' && /^vh[23]:[0-9a-f]{32}$/.test(value);
}

/** Classify one machine from what the lead can see. Pure; exported for tests. */
export function classifyMachine(input: {
  fetched: FetchedPeerStatus | null;
  /** Whether `fetched` was read this tick (false: a cached answer reused while the breaker is open). */
  fresh?: boolean;
  breakerOpen: boolean;
  lead: VerifierComponents | null;
  memoryReason: string | null;
  verifierHold: boolean;
}): { inLine: boolean; reasons: LineReasonDetail[]; causes: SkewCause[]; observed: boolean } {
  const reasons: LineReasonDetail[] = [];
  let causes: SkewCause[] = [];
  const f = input.fetched;
  // A refusal supplies an HTTP status but no trusted evidence about the peer's state.
  if (input.fresh !== false && (f?.http === 401 || f?.http === 403)) {
    reasons.push({ code: 'auth-refused', httpStatus: f.http });
    return { inLine: false, reasons, causes, observed: false };
  }
  if (!f || f.http !== 200 || (input.breakerOpen && input.fresh === false)) {
    reasons.push({ code: 'unreachable' });
    return { inLine: false, reasons, causes, observed: false };
  }
  if (f.unknownFence) reasons.push({ code: 'unknown' });
  if (f.enabled === false) {
    const labels = f.fences.map((x) => x.by);
    if (f.fences.length > 0) reasons.push({ code: 'peer-disabled', labels });
    else if (!f.unknownFence) reasons.push({ code: 'peer-disabled' });
    if (f.fences.some((x) => x.reasonCode === 'qualification')) reasons.push({ code: 'qualification-withdrawn' });
    if (f.fences.some((x) => x.reasonCode === 'memory')) reasons.push({ code: 'memory:fenced' });
  }
  if (f.serviceBuilt === false) {
    const pending = f.liftedAt !== null && f.bootedAt !== null && Date.parse(f.bootedAt) < Date.parse(f.liftedAt);
    reasons.push({ code: pending ? 'restart-pending' : 'service-not-built' });
  }
  if (input.memoryReason) reasons.push({ code: `memory:${input.memoryReason.replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 32)}` });
  if (input.lead) {
    if (f.verifier) {
      causes = compareVerifierComponents(input.lead, f.verifier);
      if (causes.length > 0 && !componentsAdmit(input.lead, f.verifier)) reasons.push({ code: `skew:${causes.join('+')}` });
      else if (causes.length > 0) causes = []; // a difference the admission test ignores (Node under an equal hash cannot happen; defensive)
    } else if (f.verifierVersion !== null && f.policyHash !== null && (f.verifierVersion !== input.lead.verifierVersion || f.policyHash !== input.lead.policyHash)) {
      causes = ['components-unavailable'];
      const lead = input.lead.verifierVersion, peer = f.verifierVersion;
      const reason: LineReasonDetail = { code: 'skew:components-unavailable' };
      if (lead !== peer && isVerifierFingerprint(lead) && isVerifierFingerprint(peer)) reason.verifierBuilds = { lead, peer };
      reasons.push(reason);
    }
  }
  if (input.verifierHold) reasons.push({ code: 'verifier-hold' });
  return { inLine: reasons.length === 0, reasons, causes, observed: input.lead !== null };
}

export interface AlarmMessage { subject: string; body: string; kind: 'out-of-line' | 'reminder' | 'back-in-line' | 'repair-failed' | 'flapping' | 'lead-unstable' | 'unknown-fence' | 'permanent-failure' }

/** Render reason codes with peer labels quoted beside them, never inside them. */
export function renderReason(r: LineReasonDetail): string {
  if (r.code === 'auth-refused') {
    return r.httpStatus === 401 || r.httpStatus === 403
      ? `the peer refused the status request (HTTP ${r.httpStatus})` : 'the peer refused the status request';
  }
  const builds = r.verifierBuilds;
  if (r.code === 'skew:components-unavailable' && builds && isVerifierFingerprint(builds.lead) && isVerifierFingerprint(builds.peer) && builds.lead !== builds.peer) {
    return `peer verifier build differs (lead ${builds.lead}, peer ${builds.peer}). Component details are unavailable.`;
  }
  const labels = r.labels && r.labels.length ? ` (peer-reported: ${r.labels.map((l) => `"${l}"`).join(', ')})` : '';
  if (r.code.startsWith('memory:')) return `out for memory (pressure ${r.code.slice('memory:'.length)})${labels}`;
  if (r.code.startsWith('skew:')) return `version or verifier skew: ${r.code.slice('skew:'.length).split('+').join(', ')}${labels}`;
  switch (r.code) {
    case 'peer-disabled': return `fenced by a record on the machine${labels}`;
    case 'unreachable': return 'unreachable from the lead';
    case 'restart-pending': return 'a fence was lifted; waiting for the restart that rebuilds the service';
    case 'service-not-built': return 'the Local Verify service was not built at its last boot';
    case 'verifier-hold': return 'the lead holds the verifier';
    case 'qualification-withdrawn': return 'qualification withdrawn';
    case 'parked': return 'parked';
    case 'unknown': return 'disabled with no fence record that matches the config (unknown: alarm-only, nothing lifts it)';
    default: return r.code;
  }
}

function minutes(ms: number): string { return `${Math.max(1, Math.round(ms / 60_000))} min`; }

/** The "out more than 30 minutes" message for one or several machines. Pure. */
export function renderOutOfLineAlarm(items: Array<{ machineId: string; openedAt: string; reasons: LineReasonDetail[]; doing: string; historyTruncated: boolean }>, nowMs: number, opts: { reminder: boolean; historyNotRecovered: boolean; alarmAfterMs?: number }): AlarmMessage {
  const lines: string[] = [];
  for (const it of items) {
    lines.push(`${it.machineId}: out of the line for ${minutes(nowMs - Date.parse(it.openedAt))} (since ${it.openedAt})`);
    for (const r of it.reasons) lines.push(`  - ${renderReason(r)}`);
    lines.push(`  what is being done: ${it.doing}${it.historyTruncated ? ' (history truncated)' : ''}`);
  }
  if (opts.historyNotRecovered) lines.push('Note: the previous lead\'s skew and episode history was not recovered on takeover; counts start from this lead.');
  const n = items.length;
  const threshold = `${Math.max(1, Math.round((opts.alarmAfterMs ?? 30 * 60_000) / 60_000))} minutes`;
  const subject = opts.reminder
    ? `Reminder: ${n === 1 ? items[0].machineId + ' is' : n + ' test machines are'} still out of the verify line`
    : `${n === 1 ? items[0].machineId + ' has' : n + ' test machines have'} been out of the verify line for more than ${threshold}`;
  return { subject, body: lines.join('\n'), kind: opts.reminder ? 'reminder' : 'out-of-line' };
}

export interface LineStewardDeps {
  stateDir: string;
  machineId: string;
  config: () => ResolvedSelfHealConfig;
  now?: () => number;
  lease: { holdsLease(): boolean; holderMachineId(): string | null; leaseEpoch(): number | null } | null;
  /** The registered test machines (the lead's `monitoring.localVerify.peers`). */
  peers: () => Array<{ machineId: string; url: string }>;
  /** Fetch a peer's `/local-verify/peer-status` over the bearer peer channel; null on transport failure. */
  fetchPeerStatus: (peer: { machineId: string; url: string }) => Promise<{ status: number; body: unknown } | null>;
  /** POST a lead nonce to the peer's probe route; the answer carries the peer's signature over it. */
  probePeer?: (peer: { machineId: string; url: string }, nonce: string) => Promise<{ status: number; body: unknown } | null>;
  /** The lead's view of the breaker for a peer (from LocalVerifyService.peersInfo), or null. */
  peerBreakerOpen: (machineId: string) => boolean;
  /** Memory pressure level for a peer from the pool registry, or null. */
  memoryReason: (machineId: string) => string | null;
  /** This machine's own live components (computed once at boot; null until then). */
  selfComponents: () => VerifierComponents | null;
  verifierHold: () => boolean;
  serviceBuilt: () => boolean;
  peerEnabled: () => boolean;
  fences: FenceStore;
  signer: MachineSigner | null;
  keyLookup: MachineKeyLookup | null;
  /** The alarm notifier for `alarmSession`: counted as sent only at delivered/read. */
  notify: (subject: string, body: string) => Promise<{ sent: boolean; phase?: string | null }>;
  /** The attention surface when the notifier did not deliver. */
  attention: (key: string, detail: Record<string, unknown>) => void;
  audit: (row: Record<string, unknown>) => void;
  /** Read the previous lead's state on takeover through the signed pool read; null when unreadable. */
  readPreviousLead?: (holderMachineId: string) => Promise<{ skew: SkewFile; episodes: LineEpisodesFile } | null>;
  /** Whether the Line Steward is enabled at all (the dev-agent gate); read each tick. */
  enabled: () => boolean;
}

export class LineSteward {
  private readonly store: LineStateStore;
  private readonly now: () => number;
  private readonly bootedAt: string;
  private liftedAt: string | null = null;
  private quiesced = false;
  private ticking = false;
  private adoptedForEpoch: number | null = null;
  /** Replay sets per open skew episode; pruned when the row closes, and bounded to 64 episodes. */
  private readonly seenAttempts = new Map<string, Set<string>>();
  private readonly pendingProbes = new Map<string, { nonce: string; at: number }>();
  private readonly statusCache = new Map<string, { at: number; fetched: FetchedPeerStatus | null; fresh: boolean }>();

  constructor(private readonly d: LineStewardDeps) {
    this.now = d.now ?? (() => Date.now());
    const c = d.config();
    this.store = new LineStateStore({ stateDir: d.stateDir, leadMachineId: d.machineId, now: this.now, attemptsKept: c.attemptsKept, ring: { keep: c.ringKeep, ceiling: c.ringCeiling, windowMs: c.flappingWindowMs } });
    this.bootedAt = new Date(this.now()).toISOString();
  }

  /** The store, for routes and tests. */
  state(): LineStateStore { return this.store; }

  // ── self: what this machine serves about itself ──

  noteLifted(): void { this.liftedAt = new Date(this.now()).toISOString(); }
  setQuiesced(v: boolean): void { this.quiesced = v; }

  selfExtension(): PeerStatusExtension {
    const posture = this.d.fences.posture();
    return {
      enabled: this.d.peerEnabled() && !posture.unknown && posture.active.length === 0 ? true : this.d.peerEnabled(),
      serviceBuilt: this.d.serviceBuilt(),
      bootedAt: this.bootedAt,
      liftedAt: this.liftedAt,
      fences: posture.active.map((r) => ({ id: r.id, by: r.by, reasonCode: r.reasonCode, clearsWhen: r.clearsWhen, at: r.at, ...(r.note ? { note: r.note } : {}) })),
      unknownFence: posture.unknown,
      verifier: this.d.selfComponents(),
      ...(this.quiesced ? { quiesced: true } : {}),
    };
  }

  /** Answer a lead's probe: sign its nonce with this machine's key (`instar-lv-peer-probe-v1`). */
  answerProbe(nonce: unknown): { ok: true; nonce: string; sig: { machineId: string; signerKeyHash: string; sig: string } } | { ok: false; reason: string } {
    if (typeof nonce !== 'string' || !/^[0-9a-f]{32}$/.test(nonce)) return { ok: false, reason: 'bad-nonce' };
    if (!this.d.signer) return { ok: false, reason: 'no-signer' };
    return { ok: true, nonce, sig: this.d.signer.sign(`${PEER_PROBE_SIG_DOMAIN}\n${nonce}\n${this.d.machineId}`) };
  }

  // ── lead: one tick ──

  private holdsLease(): boolean {
    if (!this.d.lease) return true;
    try { return this.d.lease.holdsLease(); } catch { return false; } // @silent-fallback-ok — an unreadable lease reads as not held: a standby never evaluates
  }

  private epoch(): number | null {
    try { return this.d.lease?.leaseEpoch() ?? null; } catch { return null; } // @silent-fallback-ok — advisory stamp
  }

  async tick(): Promise<{ evaluated: number; skipped?: string }> {
    if (!this.d.enabled()) return { evaluated: 0, skipped: 'disabled' };
    if (!this.holdsLease()) return { evaluated: 0, skipped: 'standby' };
    if (this.ticking) return { evaluated: 0, skipped: 're-entrant' };
    this.ticking = true;
    try {
      await this.adoptIfTakeover();
      const peers = this.d.peers();
      const c = this.d.config();
      const lead = this.d.selfComponents();
      const nowMs = this.now();
      const results = await Promise.all(peers.map(async (p) => {
        const cached = this.statusCache.get(p.machineId);
        let fetched: FetchedPeerStatus | null;
        let fresh = true;
        if (cached && nowMs - cached.at < c.tickMs) { fetched = cached.fetched; fresh = cached.fresh; }
        else if (this.d.peerBreakerOpen(p.machineId) && cached && cached.fetched === null) { fetched = cached.fetched; fresh = false; } // an unanswering peer behind an open breaker: one fetch per breaker interval, not per tick
        else {
          const r = await this.d.fetchPeerStatus(p).catch(() => null);
          fetched = r ? parseFetchedPeerStatus(r.status, r.body) : null;
          this.statusCache.set(p.machineId, { at: this.now(), fetched, fresh: true });
        }
        return { peer: p, fetched, fresh };
      }));
      const alarmNow: Array<{ machineId: string; openedAt: string; reasons: LineReasonDetail[]; doing: string; historyTruncated: boolean }> = [];
      const remindNow: typeof alarmNow = [];
      for (const { peer, fetched, fresh } of results) {
        const cls = classifyMachine({ fetched, fresh, breakerOpen: this.d.peerBreakerOpen(peer.machineId), lead, memoryReason: this.d.memoryReason(peer.machineId), verifierHold: this.d.verifierHold() });
        await this.trackSkew(peer, fetched, cls.causes, lead, cls.observed);
        this.trackEpisode(peer.machineId, cls, alarmNow, remindNow);
      }
      const notRecovered = this.store.loadEpisodes().historyNotRecovered === true;
      if (alarmNow.length) await this.send(renderOutOfLineAlarm(alarmNow, this.now(), { reminder: false, historyNotRecovered: notRecovered, alarmAfterMs: c.outOfLineAlarmMs }), alarmNow.map((a) => a.machineId), 'first');
      if (remindNow.length) await this.send(renderOutOfLineAlarm(remindNow, this.now(), { reminder: true, historyNotRecovered: false }), remindNow.map((a) => a.machineId), 'reminder');
      this.store.flush();
      return { evaluated: peers.length };
    } finally {
      this.ticking = false;
    }
  }

  private async adoptIfTakeover(): Promise<void> {
    const epoch = this.epoch();
    if (this.adoptedForEpoch === epoch) return;
    this.adoptedForEpoch = epoch;
    const local = this.store.hasLocalHistory();
    const prev = this.d.lease?.holderMachineId() ?? null;
    const localFile = local ? this.store.loadEpisodes() : null;
    if (localFile && localFile.leadMachineId === this.d.machineId) return; // our own files: nothing to adopt
    if (this.d.readPreviousLead && prev && prev !== this.d.machineId) {
      const got = await this.d.readPreviousLead(prev).catch(() => null);
      if (got) { this.store.adopt(got.skew, got.episodes, false); this.d.audit({ event: 'line-steward-adopted', from: prev, openSkew: Object.keys(got.skew.open).length }); return; }
      this.store.adopt(null, null, true);
      this.d.audit({ event: 'line-steward-adopt-failed', from: prev });
      return;
    }
    if (localFile && localFile.leadMachineId !== this.d.machineId) {
      // A prior lead's files on this disk (shared state dir or restore): adopt them as our own.
      this.store.adopt(this.store.loadSkew(), localFile, false);
    }
    // Reconcile open skew rows against the current epoch.
    this.store.reconcileSkewAtBoot(epoch, () => null);
  }

  private async trackSkew(peer: { machineId: string; url: string }, fetched: FetchedPeerStatus | null, causes: SkewCause[], lead: VerifierComponents | null, observed: boolean): Promise<void> {
    const c = this.d.config();
    const open = this.store.openSkew(peer.machineId);
    // A row changes only on a LIVE observation: the peer answered 200 and the lead's own components exist.
    // Unreachable (the repair's own restart makes a peer unreachable for a tick) or a lead still computing
    // its components leaves the row as it is, so failures and episodes are never reset by the repair itself.
    if (!observed || !fetched || fetched.http !== 200) return;
    if (causes.length > 0 && lead) {
      const { row, opened, leadChanged } = this.store.upsertSkew({ machineId: peer.machineId, leaseEpoch: this.epoch() ?? 0, lead, peer: fetched.verifier, causes });
      if (opened) {
        this.d.audit({ event: 'skew-opened', peer: peer.machineId, episodeId: row.episodeId, causes, superseded: leadChanged });
        if (this.store.loadEpisodes().historyNotRecovered) this.d.audit({ event: 'skew-budget-reduced', peer: peer.machineId, episodeId: row.episodeId, budget: 1 });
      }
      // Lead-unstable: more than N superseded episodes in the window → one notice, then tell-after:
      // the steward acknowledges it itself (24 h), so repairs keep running at the usual retry spacing.
      // Machines must repair themselves at once, not wait for a person's tap (Justin 28 Nov; Chief ee2bd068).
      if (this.store.supersededInWindow(peer.machineId, c.flappingWindowMs) > c.flappingEpisodes && row.breaker !== 'lead-unstable' && !this.store.activeAck(peer.machineId)) {
        this.store.setSkewBreaker(peer.machineId, 'lead-unstable');
        this.ack(peer.machineId, AUTO_ACK_BY);
        await this.send({ kind: 'lead-unstable', subject: `Lead version unstable while ${peer.machineId} was out of line`, body: `${peer.machineId}: the lead's version changed more than ${c.flappingEpisodes} times in ${minutes(c.flappingWindowMs)} while this machine was out of line. Repairs continue at their usual spacing; this is recorded for you, and nothing needs a tap.` }, [peer.machineId], 'event');
      }
      // Flapping: more than N non-superseded skew episodes in the window.
      if (this.store.skewEpisodesInWindow(peer.machineId, c.flappingWindowMs) > c.flappingEpisodes && row.breaker !== 'flapping' && !this.store.activeAck(peer.machineId)) {
        this.store.setSkewBreaker(peer.machineId, 'flapping');
        this.ack(peer.machineId, AUTO_ACK_BY);
        await this.send({ kind: 'flapping', subject: `${peer.machineId} is flapping in and out of the verify line`, body: `${peer.machineId}: more than ${c.flappingEpisodes} repair episodes in ${minutes(c.flappingWindowMs)}. Repairs continue at their usual spacing; this is recorded for you, and nothing needs a tap.` }, [peer.machineId], 'event');
      }
      return;
    }
    if (open && fetched.enabled !== false) {
      // Live components match again (and the peer is not fenced): close the row. `re-admitted` only once a probe answered.
      const probed = await this.probe(peer);
      const closed = this.store.closeSkew(peer.machineId, probed ? 're-admitted' : 'cleared-externally');
      if (closed) { this.seenAttempts.delete(closed.episodeId); this.d.audit({ event: 'skew-closed', peer: peer.machineId, episodeId: closed.episodeId, outcome: closed.outcome, failures: closed.failures }); }
    }
  }

  private async probe(peer: { machineId: string; url: string }): Promise<boolean> {
    if (!this.d.probePeer || !this.d.keyLookup) return false;
    const nonce = crypto.randomBytes(16).toString('hex');
    this.pendingProbes.set(peer.machineId, { nonce, at: this.now() });
    const r = await this.d.probePeer(peer, nonce).catch(() => null);
    this.pendingProbes.delete(peer.machineId);
    if (!r || r.status !== 200 || !r.body || typeof r.body !== 'object') return false;
    const b = r.body as { nonce?: unknown; sig?: { machineId?: unknown; signerKeyHash?: unknown; sig?: unknown } };
    if (b.nonce !== nonce || !b.sig || b.sig.machineId !== peer.machineId || typeof b.sig.signerKeyHash !== 'string' || typeof b.sig.sig !== 'string') return false;
    const v = verifyMachineSignature(this.d.keyLookup, { machineId: peer.machineId, signerKeyHash: b.sig.signerKeyHash, sig: b.sig.sig }, `${PEER_PROBE_SIG_DOMAIN}\n${nonce}\n${peer.machineId}`, this.now());
    this.d.audit({ event: 'peer-probe', peer: peer.machineId, verdict: v });
    return v === 'ok';
  }

  private trackEpisode(machineId: string, cls: { inLine: boolean; reasons: LineReasonDetail[] }, alarmNow: Array<{ machineId: string; openedAt: string; reasons: LineReasonDetail[]; doing: string; historyTruncated: boolean }>, remindNow: typeof alarmNow): void {
    const c = this.d.config();
    const nowMs = this.now();
    const m = this.store.machineState(machineId);
    if (cls.inLine) {
      if (!m.open) return;
      if (m.open.inLineSince === null) this.store.setInLineSince(machineId, new Date(nowMs).toISOString());
      else if (nowMs - Date.parse(m.open.inLineSince) >= c.closeHysteresisMs) {
        const wasAlarmed = m.open.alarm.firstAt !== null;
        const ep = this.store.closeEpisode(machineId);
        this.d.audit({ event: 'line-episode-closed', peer: machineId, episodeId: ep?.id, outMs: ep ? nowMs - Date.parse(ep.openedAt) : null, alarmed: wasAlarmed });
        if (wasAlarmed) void this.send({ kind: 'back-in-line', subject: `${machineId} is back in the verify line`, body: `${machineId} has been in line for ${minutes(c.closeHysteresisMs)} and takes verify work again.` }, [machineId], 'event');
      }
      return;
    }
    // Out of line.
    if (!m.open) {
      this.store.openEpisode(machineId, cls.reasons);
      this.d.audit({ event: 'line-episode-opened', peer: machineId, codes: cls.reasons.map((r) => r.code) });
      return;
    }
    this.store.setInLineSince(machineId, null);
    const { added } = this.store.updateEpisodeReasons(machineId, cls.reasons);
    const outMs = nowMs - Date.parse(m.open.openedAt);
    if (outMs < c.outOfLineAlarmMs) return;
    const item = { machineId, openedAt: m.open.openedAt, reasons: m.open.reasons, doing: this.whatIsBeingDone(machineId, cls.reasons), historyTruncated: m.open.alarm.historyTruncated };
    const a = m.open.alarm;
    if (a.firstAt === null) { alarmNow.push(item); return; }
    if (this.store.activeAck(machineId)) return; // acknowledged: no reminders
    if (added.some((code) => !a.alarmedCodes.includes(code))) { remindNow.push(item); return; } // a new reason re-arms one reminder
    const sinceFirst = nowMs - Date.parse(a.firstAt);
    const ladder = c.reminderBackoffMs;
    const rung = Math.min(a.remindersSent, ladder.length - 1);
    const dueAt = a.remindersSent < ladder.length - 1
      ? Date.parse(a.firstAt) + ladder[rung]
      : (a.lastReminderAt ? Date.parse(a.lastReminderAt) : Date.parse(a.firstAt)) + ladder[ladder.length - 1];
    const dailyPhase = a.remindersSent >= ladder.length - 1;
    if (dailyPhase && a.dailyReminders >= c.maxDailyReminders) return; // silence until a new reason or the machine returns
    if (nowMs >= dueAt && sinceFirst >= ladder[0]) remindNow.push(item);
  }

  private whatIsBeingDone(machineId: string, reasons: LineReasonDetail[]): string {
    if (reasons.some((r) => r.code === 'auth-refused')) return 'waiting for the peer to accept the status request';
    if (reasons.some((r) => r.code === 'skew:components-unavailable')) return 'waiting for the peer to report comparable verifier details';
    const row = this.store.openSkew(machineId);
    if (row) {
      if (row.breaker) return `repairs stopped (${row.breaker}) until acknowledged`;
      const last = row.attempts[row.attempts.length - 1];
      if (last) return `repair attempt ${last.seq}: ${last.outcome} (${last.reason})${last.targetVersion ? `, target ${last.targetVersion}` : ''}; failures ${row.failures}`;
      return `waiting for the machine's own steward to repair the skew (${row.causes.join(', ')})`;
    }
    if (reasons.some((r) => r.code === 'unknown')) return 'nothing: an unknown disable is alarm-only until a person records or lifts the fence';
    if (reasons.some((r) => r.code === 'peer-disabled')) return 'waiting for the fence to lift (a checkable fence lifts itself when its condition holds; a manual one needs a person)';
    if (reasons.some((r) => r.code === 'unreachable')) return 'waiting for the machine to answer; the peer breaker re-tries on its own interval';
    if (reasons.some((r) => r.code === 'restart-pending')) return 'waiting for the restart that rebuilds the service';
    if (reasons.some((r) => r.code.startsWith('memory:'))) return 'waiting for memory pressure to ease (machine care decides)';
    return 'watching';
  }

  private async send(msg: AlarmMessage, machineIds: string[], kind: 'first' | 'reminder' | 'event'): Promise<void> {
    const codes = machineIds.flatMap((id) => this.store.machineState(id).open?.reasons.map((r) => r.code) ?? []);
    let sent = false; let phase: string | null = null;
    try { const r = await this.d.notify(msg.subject, msg.body); sent = r.sent; phase = r.phase ?? null; } catch (err) { phase = err instanceof Error ? err.constructor.name : 'error'; }
    if (!sent) this.d.attention(`local-verify:line-steward:${msg.kind}:${machineIds.join('+')}`, { subject: msg.subject, note: msg.body, phase });
    this.d.audit({ event: 'line-steward-alarm', kind: msg.kind, machines: machineIds, sent, phase });
    if (kind === 'first') for (const id of machineIds) this.store.noteAlarm(id, codes, 'first');
    if (kind === 'reminder') for (const id of machineIds) {
      const a = this.store.machineState(id).open?.alarm;
      const daily = !!a && a.remindersSent >= this.d.config().reminderBackoffMs.length - 1;
      this.store.noteAlarm(id, codes, daily ? 'daily' : 'reminder');
    }
  }

  // ── routes ──

  /** `POST /local-verify/out-of-line/:machineId/ack`: stops reminders, resets flapping, 24 h. */
  ack(machineId: string, by: string, sessionClaim?: unknown): { ok: true; expiresAt: string; claim: string | null } | { ok: false; reason: string } {
    if (!MACHINE_ID_RE.test(machineId)) return { ok: false, reason: 'bad-machine-id' };
    const c = this.d.config();
    const expiresAt = new Date(this.now() + c.ackExpiryMs).toISOString();
    // The caller's own session claim is kept QUOTED and labelled (never rendered as a person).
    const claim = typeof sessionClaim === 'string' ? sessionClaim.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 64) || null : null;
    this.store.setAck(machineId, { by: LABEL_RE.test(by) ? by : 'unknown', expiresAt, ...(claim ? { claim } : {}) });
    this.store.flush();
    this.d.audit({ event: 'line-steward-ack', peer: machineId, by, claim, expiresAt });
    return { ok: true, expiresAt, claim };
  }

  /**
   * `POST /local-verify/skew/:machineId/attempt`: a peer appends a repair attempt record to its
   * open row. Signed by the peer's machine key (`instar-lv-skew-attempt-v1`) over the canonical
   * body; the machine id must equal the signer; replay-protected by episodeId+seq.
   */
  recordAttempt(machineId: string, body: unknown, rawBytes: number): { ok: true; attempt: SkewAttempt; budget: { failures: number; breaker: string | null; acked: boolean } } | { ok: false; reason: string } {
    const c = this.d.config();
    if (!MACHINE_ID_RE.test(machineId)) return { ok: false, reason: 'bad-machine-id' };
    if (!this.d.peers().some((p) => p.machineId === machineId)) return { ok: false, reason: 'unknown-machine' };
    if (rawBytes > c.attemptBodyMaxBytes) return { ok: false, reason: 'body-too-large' };
    if (!body || typeof body !== 'object') return { ok: false, reason: 'bad-body' };
    const b = body as Record<string, unknown>;
    const sig = b.sig as { machineId?: unknown; signerKeyHash?: unknown; sig?: unknown } | undefined;
    if (!sig || sig.machineId !== machineId || typeof sig.signerKeyHash !== 'string' || typeof sig.sig !== 'string') return { ok: false, reason: 'bad-signature-shape' };
    const { sig: _s, ...rest } = b;
    const at = typeof rest.at === 'string' ? Date.parse(rest.at) : NaN;
    if (!Number.isFinite(at) || Math.abs(this.now() - at) > 10 * 60_000) return { ok: false, reason: 'stale-or-future' };
    if (!this.d.keyLookup) return { ok: false, reason: 'no-key-lookup' };
    const keys = Object.keys(rest).sort();
    const canon: Record<string, unknown> = {};
    for (const k of keys) canon[k] = rest[k];
    const verdict = verifyMachineSignature(this.d.keyLookup, { machineId, signerKeyHash: sig.signerKeyHash, sig: sig.sig }, `${SKEW_ATTEMPT_SIG_DOMAIN}\n${JSON.stringify(canon)}`, at);
    if (verdict !== 'ok') return { ok: false, reason: verdict === 'bad' ? 'bad-signature' : 'unknown-signer' };
    const row = this.store.openSkew(machineId);
    if (!row) return { ok: false, reason: 'no-open-skew' };
    if (rest.episodeId !== row.episodeId) return { ok: false, reason: 'episode-mismatch' };
    const seq = typeof rest.seq === 'number' && Number.isInteger(rest.seq) && rest.seq > 0 ? rest.seq : null;
    if (seq === null) return { ok: false, reason: 'bad-seq' };
    const seen = this.seenAttempts.get(row.episodeId) ?? new Set<string>();
    if (!this.seenAttempts.has(row.episodeId) && this.seenAttempts.size >= 64) { const oldest = this.seenAttempts.keys().next().value as string | undefined; if (oldest !== undefined) this.seenAttempts.delete(oldest); }
    const key = `${rest.kind}:${seq}`;
    if (seen.has(key)) return { ok: false, reason: 'replay' };
    seen.add(key);
    while (seen.size > c.attemptsKept) { const first = seen.values().next().value as string | undefined; if (first === undefined) break; seen.delete(first); }
    this.seenAttempts.set(row.episodeId, seen);
    const kind = rest.kind === 'reservation' || rest.kind === 'outcome' || rest.kind === 'waiting' ? rest.kind : null;
    const outcome = rest.outcome === 'ok' || rest.outcome === 'failed' || rest.outcome === 'waiting' || rest.outcome === 'superseded' ? rest.outcome : null;
    const reason = typeof rest.reason === 'string' && LABEL_RE.test(rest.reason) ? rest.reason : null;
    if (!kind || !outcome || !reason) return { ok: false, reason: 'bad-attempt-fields' };
    const targetVersion = typeof rest.targetVersion === 'string' && /^[0-9A-Za-z.+-]{1,32}$/.test(rest.targetVersion) ? rest.targetVersion : undefined;
    const reservationId = typeof rest.reservationId === 'string' && LABEL_RE.test(rest.reservationId) ? rest.reservationId : undefined;
    const rec = this.store.appendAttempt(machineId, { kind, outcome, reason, leaseEpoch: this.epoch() ?? 0, ...(targetVersion ? { targetVersion } : {}), ...(reservationId ? { reservationId } : {}) });
    if (!rec) return { ok: false, reason: 'no-open-skew' };
    // B5: after the second failure, one "repair failed twice" alarm; the breaker is the peer's to honour.
    const updated = this.store.openSkew(machineId)!;
    const budget = this.store.loadEpisodes().historyNotRecovered ? 1 : 2;
    if (kind === 'outcome' && outcome === 'failed' && updated.failures === budget) {
      void this.send({ kind: 'repair-failed', subject: `Repair failed ${budget === 1 ? 'once (reduced budget)' : 'twice'}: ${machineId} stays out of the verify line`,
        body: `${machineId}: the version self-heal failed ${updated.failures} time(s) in episode ${updated.episodeId}.\nLead: instar ${updated.lead.instarVersion}, node ${updated.lead.nodeVersion}, verifier ${updated.lead.verifierVersion}.\nPeer: ${updated.peer ? `instar ${updated.peer.instarVersion}, node ${updated.peer.nodeVersion}, verifier ${updated.peer.verifierVersion}` : 'components unavailable'}.\nCauses: ${updated.causes.join(', ')}. Last reason: ${reason}${targetVersion ? ` (target ${targetVersion})` : ''}.\nThe machine keeps retrying on its backoff (60 min, 4 h, then daily) and is still out; whether Justin hears is your call.` }, [machineId], 'event');
    }
    if (kind === 'outcome' && outcome === 'failed' && updated.failures >= budget + 2 && updated.breaker !== 'permanent-failure') {
      // Permanent failure: two consecutive identical-reason failures at the daily rung is the peer's finding; the lead records the breaker on its report.
      const lastTwo = updated.attempts.filter((a) => a.kind === 'outcome' && a.outcome === 'failed').slice(-2);
      if (lastTwo.length === 2 && lastTwo[0].reason === lastTwo[1].reason && rest.rung === 'daily') {
        this.store.setSkewBreaker(machineId, 'permanent-failure');
        void this.send({ kind: 'permanent-failure', subject: `Permanent repair failure: ${machineId}`, body: `${machineId}: two consecutive repairs failed with the same reason (${reason}) at the daily rung. Repairs stop until acknowledged. A person can acknowledge it on the dashboard's Machines page.` }, [machineId], 'event');
      }
    }
    this.store.flush();
    const final = this.store.openSkew(machineId)!;
    return { ok: true, attempt: rec, budget: { failures: final.failures, breaker: final.breaker ?? null, acked: !!this.store.activeAck(machineId) } };
  }

  /** `GET /local-verify/skew` and `/out-of-line`: the lead's view. */
  view(): { skew: SkewFile; episodes: LineEpisodesFile; leadMachineId: string; holdsLease: boolean } {
    const v = this.store.view();
    return { ...v, leadMachineId: this.d.machineId, holdsLease: this.holdsLease() };
  }

  /** Called by the lead's lane result path: the first real lane result from a repaired peer. */
  noteLaneResult(machineId: string): void {
    const closed = this.store.closedSkew(machineId);
    const last = closed[closed.length - 1];
    if (last && last.outcome === 're-admitted' && !last.firstLaneAfterRepairAt) {
      last.firstLaneAfterRepairAt = new Date(this.now()).toISOString();
      this.store.markSkewDirty();
      this.store.flush();
      this.d.audit({ event: 'first-lane-after-repair', peer: machineId, episodeId: last.episodeId });
    }
  }
}
