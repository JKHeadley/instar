/** Operator-initiated, single-machine remote desktop authority.
 * All requests, grants and tickets are memory-only: a restart revokes access.
 * A PIN session may authorize access directly; the legacy Telegram challenge
 * remains available only when explicitly selected by the caller. */
import { topicRef } from '../messaging/shared/topicRef.js';
import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { validDisplayId, type DesktopDisplay, type DesktopHost, type DesktopInput, type DesktopPlatform, type DesktopProbe, type DesktopSealedSecret } from './DesktopHost.js';
import { isLockedClass, type DesktopLockState } from './DesktopLockState.js';
import { RESPAWNS_PER_CHANGE, decideLockedRespawn, type DesktopLockedController } from './DesktopLockedController.js';
import type { RemoteStepUpLockoutPort } from './RemoteStepUpLockouts.js';
import type { DesktopStreamSession } from '../server/DesktopStreamManager.js';
import { DesktopAead, deriveDesktopKey } from './DesktopAead.js';
import { desktopVideoContract } from './DesktopVideo.js';
import { encodeDesktopH264 } from './DesktopVideo.js';
import { auditReason, type DesktopAccessAudit } from './DesktopAccessAudit.js';
import { isLoopbackPeer } from './desktopTransport.js';

const CHALLENGE_MS = 2 * 60_000;
const GRANT_MS = 10 * 60_000;
const TICKET_MS = 30_000;
const IDLE_MS = 2 * 60_000;
const UNLOCK_CAUSE_WINDOW_MS = 15_000;
const ATTEMPT_REFUND_WINDOW_MS = 10_000;
const RESPAWN_BACKOFF_MS = [1_000, 2_000, 4_000];
const LOCK_SAMPLE_WHILE_INTERRUPTED_MS = 1_000;
/** After a display wake, how long admission rereads readiness, and how often. */
const DISPLAY_WAKE_WAIT_MS = 3_000;
const DISPLAY_WAKE_POLL_MS = 500;

interface DirectRequest {
  id: string;
  operatorUid: string;
  topicId: number;
  machineId: string;
  machineLabel: string;
  browserPublicKey: string;
  browserEcdhPublicKey: string;
  browserNonce: string;
  videoCodec: 'jpeg' | 'h264';
  /** The shown screen. Belongs to the logical session, so it survives a resume. */
  displayId?: string | null;
  operatorSessionHash: string;
  operatorSessionToken?: string;
  codeHash: Buffer;
  createdAt: number;
  status: 'pending' | 'approved' | 'interrupted' | 'revoked';
  interruptedAt?: number;
  resumeCount?: number;
  resumeAttemptId?: string;
  resumePayloadHash?: string;
  admitPending?: Promise<void>;
  grantId?: string;
  grantSignature?: Buffer;
  targetSignature?: Buffer;
  approvedAt?: number;
  connectionNonce?: string;
  targetEcdhPublicKey?: string;
  salt?: string;
  desktopKey?: Buffer;
  aead?: DesktopAead;
  ticketHash?: string;
  ticketPlaintext?: string;
  ticketProofHash?: string;
  ticketExpiresAt?: number;
  ticketUsed?: boolean;
  connected?: boolean;
  lastActivity?: number;
  inputCount?: number;
  /** Everything below is locked-screen state, keyed to this logical request:
   * a resume changes grantId but never these. */
  client?: 'app' | 'browser';
  controlRecords?: boolean;
  lockedActive?: boolean;
  lockedBegan?: boolean;
  lastPositive?: DesktopLockState;
  lastState?: DesktopLockState;
  /** The first reason this session left H.264 for JPEG, for status reads. Never cleared. */
  videoDowngrade?: string;
  /** The last state record sent to this viewer, so an unchanged one is not re-sent. */
  lastStateRecord?: string;
  outsideUnlockSeen?: boolean;
  lastEnterAt?: number;
  respawnsThisChange?: number;
  respawnsTotal?: number;
  nextRespawnAt?: number;
  probeFailures?: number;
  secretInFlight?: boolean;
  interruptSampler?: ReturnType<typeof setInterval>;
  interruptExpiry?: ReturnType<typeof setTimeout>;
  emitControl?: (value: Record<string, unknown>) => void;
}

export interface DirectDesktopRequestInput {
  machineId: string;
  topicId: number;
  operatorUid: string;
  operatorSessionToken: string;
  browserPublicKey: string;
  browserEcdhPublicKey: string;
  browserNonce: string;
  videoCodec?: 'jpeg' | 'h264';
  previousVideoCodec?: 'jpeg' | 'h264';
  scopeConfirmed: boolean;
  /** Unauthenticated declarations, so they bind honest viewers only. */
  client?: 'app' | 'browser';
  controlRecords?: boolean;
}

export interface DesktopDisplaysReply {
  /** false: this host cannot switch screens, and selectDisplay must not be sent. */
  supported: boolean;
  /** Which shortcuts apply. null: unknown, so the viewer sends none. */
  platform: DesktopPlatform | null;
  displays: DesktopDisplay[];
  currentDisplayId: string | null;
  canShowAll: boolean;
}

export interface DesktopTargetIdentity {
  /** DER SPKI Ed25519 public key pinned to this physical machine. */
  publicKey: Buffer;
  sign(payload: Buffer): Buffer;
}

export class DirectDesktopAccess {
  private readonly requests = new Map<string, DirectRequest>();
  private readonly lastRequestAt = new Map<string, number>();
  private readonly keyPair = crypto.generateKeyPairSync('ed25519');
  private activeGrantId: string | null = null;
  private disabled = false;
  private sealKey: string | null = null;
  /** The newest host probe, for the password readiness a viewer and status read. */
  private lastHostProbe: DesktopProbe | null = null;
  private lastHostProbeAt = -Infinity;
  private readinessProbeInFlight: Promise<DesktopProbe | null> | null = null;

  constructor(
    private readonly machineId: string,
    private readonly machineLabel: string,
    private readonly host: DesktopHost,
    private readonly lockouts: RemoteStepUpLockoutPort,
    private readonly targetIdentity: DesktopTargetIdentity,
    private readonly isVerifiedOperator: (topicId: number, uid: string) => boolean,
    private readonly isDashboardOperatorSession: (token: string, browserPublicKey: string) => boolean,
    private readonly sendChallenge: (topicId: number, text: string) => Promise<void>,
    private readonly closeGrant: (grantId: string) => void,
    private readonly now: () => number = Date.now,
    private readonly audit?: DesktopAccessAudit,
    private readonly approvalMode: 'telegram' | 'pin' = 'telegram',
    private readonly isRelayIssuer?: (operatorSessionToken: string, machineId: string) => boolean,
    private readonly locked: DesktopLockedController | null = null,
  ) {
    this.host.setInputFailureHandler?.(() => {
      const row = [...this.requests.values()].find(item => item.grantId === this.activeGrantId);
      if (!row) return;
      // A lock ends the helper. Under the flag that is a respawn, bounded.
      if (row.lockedActive && this.spendRespawn(row)) {
        const respawn = setTimeout(() => { if (row.status === 'approved') this.host.ensureInputStream?.(); },
          Math.max(0, (row.nextRespawnAt ?? 0) - this.now()));
        respawn.unref?.();
        return;
      }
      this.revokeRow(row);
    });
    this.host.setSealKeyHandler?.(key => {
      this.sealKey = key;
      const row = [...this.requests.values()].find(item => item.grantId === this.activeGrantId);
      row?.emitControl?.({ type: 'seal', key });
    });
  }

  /** 3 per state change and 8 per request, with backoff. */
  private spendRespawn(row: DirectRequest): boolean {
    if (!decideLockedRespawn(row.respawnsThisChange ?? 0, row.respawnsTotal ?? 0)) return false;
    row.nextRespawnAt = this.now() + (RESPAWN_BACKOFF_MS[row.respawnsThisChange ?? 0] ?? 4_000);
    row.respawnsThisChange = (row.respawnsThisChange ?? 0) + 1;
    row.respawnsTotal = (row.respawnsTotal ?? 0) + 1;
    return true;
  }

  /** Ends a grant that reached a state it may not continue into. */
  private async trackLock(row: DirectRequest, state: DesktopLockState): Promise<boolean> {
    const previous = row.lastState;
    row.lastState = state;
    if (previous !== state && state !== 'unknown') row.respawnsThisChange = 0;
    // Sent when the state or the box's readiness changed (a helper grant can
    // change readiness while the lock state stays the same).
    this.emitState(row, state, false);
    if (state === 'login-window-switched' || state === 'other-user-on-console') return false;
    if (state === 'unknown') { row.lastPositive ??= 'locked-in-session'; return true; }
    if (state === 'unlocked' && previous !== 'unlocked') await this.locked?.noteUnlocked().catch(() => {}); // @silent-fallback-ok — a stale dirty flag only blocks Enter at a later shield.
    if (state === 'unlocked' && row.lastPositive && isLockedClass(row.lastPositive)) {
      const enter = await this.locked?.enterPostedAt(row.id).catch(() => null) ?? row.lastEnterAt ?? null; // @silent-fallback-ok — no reading means no credit, which ends the grant.
      const at = row.lastEnterAt = enter ?? undefined;
      if (at === undefined || this.now() - at > UNLOCK_CAUSE_WINDOW_MS) return false;
      if (this.now() - at <= ATTEMPT_REFUND_WINDOW_MS) await this.locked?.refundAttempt(row.id).catch(() => {}); // @silent-fallback-ok — a lost refund only spends one attempt.
    }
    row.lastPositive = state;
    return true;
  }

  /**
   * The viewer's lock-state record. `box` keeps its meaning (a browser may draw
   * the box); `boxRefusal` names why a password cannot be typed from this
   * client even once locked, so the page can say so instead of hiding the box.
   */
  private stateMessage(row: DirectRequest, state: DesktopLockState): Record<string, unknown> {
    const client = row.client ?? 'browser';
    const readiness = this.locked?.passwordReadiness(this.lastHostProbe);
    return { type: 'state', state, box: client !== 'browser' || !!this.locked?.browserBoxShown(),
      boxRefusal: readiness ? readiness[client] : null };
  }

  /** Sends the state record when it differs from the last one sent, or always when forced. */
  private emitState(row: DirectRequest, state: DesktopLockState, force: boolean): void {
    if (!row.emitControl) return;
    const record = this.stateMessage(row, state);
    const key = JSON.stringify(record);
    if (!force && key === row.lastStateRecord) return;
    row.lastStateRecord = key;
    row.emitControl(record);
  }

  /**
   * Re-sends the lock state to every open viewer whose record changed. Called
   * when something the box depends on changes outside a probe, such as the
   * tunnel coming up, so an open viewer gets the box without reconnecting.
   */
  refreshLockedState(): void {
    for (const row of this.requests.values()) {
      if (row.lastState) this.emitState(row, row.lastState, false);
    }
  }

  /**
   * The host probe for readiness reads: the newest one when under maxAgeMs
   * old, else one fresh probe shared by concurrent callers. A status read
   * therefore never starts more than one helper at a time. Null when the
   * probe fails, which readiness reports as helper-unprobed.
   */
  async readinessProbe(maxAgeMs = 30_000): Promise<DesktopProbe | null> {
    if (this.disabled) return null;
    if (this.lastHostProbe && performance.now() - this.lastHostProbeAt < maxAgeMs) return this.lastHostProbe;
    // The host's own probe: a status read must not apply modes or end grants.
    this.readinessProbeInFlight ??= this.host.probe().then(probe => {
      this.lastHostProbe = probe;
      this.lastHostProbeAt = performance.now();
      return probe;
    }, () => null).finally(() => { this.readinessProbeInFlight = null; });
    return this.readinessProbeInFlight;
  }

  requiresTelegramStepUp(): boolean { return this.approvalMode === 'telegram'; }

  targetInfo(): { machineId: string; label: string } {
    return { machineId: this.machineId, label: this.machineLabel };
  }

  targetSigningPublicKey(): string { return this.targetIdentity.publicKey.toString('base64'); }

  private sessionHash(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private assertViewer(row: DirectRequest, token: string): void {
    if (!this.isDashboardOperatorSession(token, row.browserPublicKey)
      || !crypto.timingSafeEqual(Buffer.from(this.sessionHash(token)), Buffer.from(row.operatorSessionHash))) {
      throw new Error('dashboard operator session unavailable');
    }
  }

  private signedPayload(row: DirectRequest): Buffer {
    return Buffer.from(JSON.stringify(['direct-desktop-grant-v1', row.grantId, row.id,
      row.operatorUid, row.topicId, row.machineId, row.browserPublicKey,
      row.browserEcdhPublicKey, row.targetEcdhPublicKey, row.salt,
      row.browserNonce, row.videoCodec, desktopVideoContract(row.videoCodec),
      row.connectionNonce, row.approvedAt, (row.approvedAt ?? 0) + GRANT_MS]));
  }

  private targetPayload(row: DirectRequest): Buffer {
    return Buffer.from(JSON.stringify(['desktop-target-key-v1', row.id, row.machineId,
      row.browserPublicKey, row.browserEcdhPublicKey,
      row.targetEcdhPublicKey, row.salt, row.videoCodec, desktopVideoContract(row.videoCodec),
      row.connectionNonce, (row.approvedAt ?? 0) + GRANT_MS]));
  }

  private validGrant(row: DirectRequest): boolean {
    return !this.disabled && row.status === 'approved' && !!row.grantId
      && this.activeGrantId === row.grantId && !!row.grantSignature
      && !!row.approvedAt && this.now() >= row.approvedAt && this.now() < row.approvedAt + GRANT_MS
      && !!row.lastActivity && this.now() - row.lastActivity < IDLE_MS
      && (this.approvalMode === 'pin'
        ? !!row.operatorSessionToken && this.isDashboardOperatorSession(row.operatorSessionToken, row.browserPublicKey)
        : this.isVerifiedOperator(row.topicId, row.operatorUid))
      && crypto.verify(null, this.signedPayload(row), this.keyPair.publicKey, row.grantSignature)
      && !!row.targetSignature
      && crypto.verify(null, this.targetPayload(row), crypto.createPublicKey({
        key: this.targetIdentity.publicKey, format: 'der', type: 'spki',
      }), row.targetSignature);
  }

  async probe(): Promise<DesktopProbe & { ready: boolean }> {
    if (this.disabled) return { ready: false, screenPermission: false, inputPermission: false, displayCount: 0, sessionActive: false };
    const state = await this.host.probe();
    this.lastHostProbe = state;
    this.lastHostProbeAt = performance.now();
    const ready = state.screenPermission && state.inputPermission && state.displayCount > 0 && state.sessionActive;
    if (!this.locked) return { ...state, ready };
    this.locked.applyMode(state.osMajor);
    if (!this.locked.active(state.osMajor)) return { ...state, ready };
    const lockState = await this.locked.readState(state);
    if (await this.locked.isDisabled()) {
      this.endLockedGrants();
      return { ...state, lockState, ready };
    }
    // A sleeping display likely reads 0 active displays, which is the commonest
    // locked Mac, so these states count online displays. The probe wakes nothing.
    const shieldReady = this.locked.active(state.osMajor)
      && (isLockedClass(lockState) || lockState === 'screensaver-or-sleep')
      && state.screenPermission && state.inputPermission && (state.lockInputs?.onlineDisplays ?? 0) > 0;
    return { ...state, lockState, ready: ready || shieldReady };
  }

  /**
   * Readiness at admission. A Mac whose display is only asleep reads not ready,
   * because the helper's session flag is set, while macOS's own console lock
   * says it is not locked. Only here, never in a background probe, the host may
   * wake that display once, as a person moving the mouse would, and readiness is
   * read again for up to 3 s. A locked or unreadable console is refused as before.
   */
  private async admissionProbe(audit: { grantId: string; operatorUid: string; requestId?: string }): Promise<DesktopProbe & { ready: boolean }> {
    const first = await this.probe();
    if (first.ready || first.sessionActive || !first.screenPermission || !first.inputPermission
      || !this.host.wakeDisplay) return first;
    const woke = await this.host.wakeDisplay().catch(() => 'unknown' as const); // @silent-fallback-ok — `unknown` refuses as before and is audited below.
    let result: DesktopProbe & { ready: boolean } = first;
    if (woke === 'woke') {
      for (let waited = 0; waited < DISPLAY_WAKE_WAIT_MS && !result.ready; waited += DISPLAY_WAKE_POLL_MS) {
        await new Promise(resolve => setTimeout(resolve, DISPLAY_WAKE_POLL_MS));
        result = await this.probe();
      }
    }
    const reason = woke === 'woke' ? (result.ready ? 'woke-ready' : 'woke-not-ready') : woke;
    try { this.audit?.record({ kind: 'display-wake', grantId: audit.grantId, machineId: this.machineId, operatorUid: audit.operatorUid, reason }); }
    catch { /* @silent-fallback-ok — an audit write failure must not change an admission decision */ }
    // The wake and rereads take seconds: the locked-screen refusal is read again after them.
    if (woke === 'woke') {
      const refusal = await this.locked?.admissionRefusal(audit.requestId);
      if (refusal) throw new Error(refusal);
    }
    return result;
  }

  /** Status for the viewer and the card; decides nothing. */
  lockedStatus(): Promise<Record<string, unknown>> | null {
    return this.locked ? this.locked.status(undefined, this.lastHostProbe) : null;
  }

  /** Asks macOS to show its own permission prompts on this Mac. */
  async requestPermission(): Promise<{ screenPermission: boolean; inputPermission: boolean }> {
    if (this.disabled || !this.host.requestPermission) throw new Error('desktop permission request unavailable');
    return this.host.requestPermission();
  }

  async begin(input: DirectDesktopRequestInput): Promise<{ requestId: string }> {
    if (this.disabled || input.machineId !== this.machineId
      || !this.isDashboardOperatorSession(input.operatorSessionToken, input.browserPublicKey)
      || (this.requiresTelegramStepUp() && (input.scopeConfirmed !== true
        || !Number.isSafeInteger(input.topicId) || input.topicId <= 0
        || !/^\d{1,30}$/.test(input.operatorUid)
        || !this.isVerifiedOperator(input.topicId, input.operatorUid)))
      || !/^[A-Za-z0-9_-]{16,128}$/.test(input.browserNonce)
      || (input.videoCodec !== undefined && input.videoCodec !== 'jpeg' && input.videoCodec !== 'h264')) {
      throw new Error(this.requiresTelegramStepUp()
        ? 'verified operator and full desktop confirmation required'
        : 'recent dashboard PIN session required');
    }
    let browserKey: crypto.KeyObject;
    try {
      browserKey = crypto.createPublicKey({ key: Buffer.from(input.browserPublicKey, 'base64'), format: 'der', type: 'spki' });
    } catch { throw new Error('browser key invalid'); }
    if (browserKey.asymmetricKeyType !== 'ed25519') throw new Error('browser key invalid');
    const browserEcdh = Buffer.from(input.browserEcdhPublicKey, 'base64');
    if (browserEcdh.length !== 65 || browserEcdh[0] !== 4) throw new Error('browser ECDH key invalid');
    try {
      const check = crypto.createECDH('prime256v1');
      check.generateKeys();
      check.computeSecret(browserEcdh);
    } catch { throw new Error('browser ECDH key invalid'); }
    // Lockout and rate limit come before the readiness probe, which may wake the display.
    const lockoutKey = this.requiresTelegramStepUp()
      ? `${input.operatorUid}:${input.machineId}`
      : `${this.sessionHash(input.operatorSessionToken)}:${input.machineId}`;
    if (this.requiresTelegramStepUp() && this.lockouts.get(lockoutKey) > this.now()) throw new Error('desktop approval is locked');
    if (this.now() - (this.lastRequestAt.get(lockoutKey) ?? 0) < 10_000) throw new Error('wait before requesting another desktop session');
    const refusal = await this.locked?.admissionRefusal();
    if (refusal) throw new Error(refusal);
    // Audit identity matches what the request row will store.
    const auditOperator = this.requiresTelegramStepUp() ? input.operatorUid
      : `dashboard-pin:${this.sessionHash(input.operatorSessionToken).slice(0, 16)}`;
    if (!(await this.admissionProbe({ grantId: 'admission', operatorUid: auditOperator })).ready) throw new Error('desktop host is not ready');
    for (const [id, row] of this.requests) {
      if (this.now() - row.createdAt > 60 * 60_000) this.requests.delete(id);
    }
    for (const [key, at] of this.lastRequestAt) {
      if (this.now() - at > 60 * 60_000) this.lastRequestAt.delete(key);
    }
    if (this.requests.size >= 100) throw new Error('desktop request capacity reached');
    const previousRequest = this.lastRequestAt.get(lockoutKey) ?? 0;
    if (this.now() - previousRequest < 10_000) throw new Error('wait before requesting another desktop session');
    for (const [id, row] of this.requests) {
      if (row.operatorSessionHash === this.sessionHash(input.operatorSessionToken)
        && row.machineId === input.machineId && row.status === 'pending') {
        this.requests.delete(id);
      }
    }
    const id = crypto.randomUUID();
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const salt = crypto.randomBytes(32);
    const digest = crypto.createHash('sha256').update(salt).update(code).digest();
    const row: DirectRequest = {
      id, operatorUid: this.requiresTelegramStepUp() ? input.operatorUid
        : `dashboard-pin:${this.sessionHash(input.operatorSessionToken).slice(0, 16)}`,
      topicId: this.requiresTelegramStepUp() ? input.topicId : 0, machineId: input.machineId,
      machineLabel: this.machineLabel, browserPublicKey: input.browserPublicKey,
      browserEcdhPublicKey: input.browserEcdhPublicKey,
      browserNonce: input.browserNonce, videoCodec: input.videoCodec ?? 'jpeg',
      operatorSessionHash: this.sessionHash(input.operatorSessionToken),
      operatorSessionToken: this.requiresTelegramStepUp() ? undefined : input.operatorSessionToken,
      codeHash: Buffer.concat([salt, digest]), createdAt: this.now(), status: 'pending',
      client: input.client === 'app' ? 'app' : 'browser', controlRecords: input.controlRecords === true,
    };
    this.requests.set(id, row);
    this.lastRequestAt.set(lockoutKey, this.now());
    if (!this.requiresTelegramStepUp()) {
      if (!this.approveRow(row)) { this.requests.delete(id); throw new Error('desktop grant unavailable'); }
      return { requestId: id };
    }
    try {
      // The code is delivered to the already verified operator's private DM.
      // The caller must use an unlogged send path; the reply is intercepted
      // before normal Telegram message history.
      if (!this.isVerifiedOperator(input.topicId, input.operatorUid)) throw new Error('operator binding changed');
      await this.sendChallenge(input.topicId,
        `Remote desktop request for ${this.machineLabel}. This grants full human control of the logged-in desktop for up to 10 minutes. Target key fingerprint: ${crypto.createHash('sha256').update(this.targetIdentity.publicKey).digest('hex').slice(0, 32)}. In your verified Instar Telegram ${topicRef(input.topicId)}, reply exactly:\n/desktop ${id} ${code}\nExpires in 2 minutes. Do not share this code.`);
    } catch (error) { this.requests.delete(id); throw error; }
    return { requestId: id };
  }

  /** Must be called only from TelegramAdapter after its authenticated sender check. */
  acceptAuthenticatedTelegramReply(input: { requestId: string; code: string; topicId: number; senderUid: string }): boolean {
    const row = this.requests.get(input.requestId);
    if (!row || row.status !== 'pending' || this.disabled) return false;
    if (row.topicId !== input.topicId || row.operatorUid !== input.senderUid
      || !this.isVerifiedOperator(row.topicId, row.operatorUid)) return false;
    const lockoutKey = `${row.operatorUid}:${row.machineId}`;
    if (this.lockouts.get(lockoutKey) > this.now()) return false;
    if (this.now() < row.createdAt || this.now() - row.createdAt > CHALLENGE_MS) {
      row.status = 'revoked'; return false;
    }
    const candidate = crypto.createHash('sha256').update(row.codeHash.subarray(0, 32)).update(input.code).digest();
    if (!/^\d{6}$/.test(input.code) || !crypto.timingSafeEqual(candidate, row.codeHash.subarray(32))) {
      try {
        const failure = this.lockouts.recordFailure(lockoutKey, this.now());
        if (failure.attempts >= 3) row.status = 'revoked';
      } catch { this.disabled = true; /* @silent-fallback-ok — lockout storage failed; disable all desktop admission. */ }
      return false;
    }
    return this.approveRow(row);
  }

  private approveRow(row: DirectRequest, preserveDeadline = false): boolean {
    if (this.activeGrantId) {
      const active = [...this.requests.values()].find(other => other.grantId === this.activeGrantId);
      if (active && this.validGrant(active)) return false;
      if (active) this.revokeRow(active);
    }
    // A Telegram code is consumed by changing the row state before signing.
    try {
      row.status = 'approved';
      row.grantId = crypto.randomUUID();
      row.approvedAt = preserveDeadline ? row.approvedAt : this.now();
      row.lastActivity = preserveDeadline ? row.lastActivity : row.approvedAt;
      row.connectionNonce = crypto.randomBytes(24).toString('base64url');
      row.ticketHash = undefined;
      row.ticketPlaintext = undefined;
      row.ticketProofHash = undefined;
      row.ticketExpiresAt = undefined;
      row.ticketUsed = false;
      row.connected = false;
      const ecdh = deriveDesktopKey(Buffer.from(row.browserEcdhPublicKey, 'base64'), row.id, row.machineId);
      row.desktopKey = ecdh.key;
      row.targetEcdhPublicKey = ecdh.targetPublicKey.toString('base64');
      row.salt = ecdh.salt.toString('base64');
      row.aead = new DesktopAead(ecdh.key, row.id);
      row.grantSignature = crypto.sign(null, this.signedPayload(row), this.keyPair.privateKey);
      row.targetSignature = this.targetIdentity.sign(this.targetPayload(row));
      this.activeGrantId = row.grantId;
      return true;
    } catch {
      this.revokeRow(row);
      return false;
    }
  }

  status(requestId: string, operatorSessionToken: string): {
    status: string; connectionNonce?: string; targetEcdhPublicKey?: string; salt?: string;
    targetSigningPublicKey?: string; targetSignature?: string; machineId?: string; expiresAt?: number;
    videoCodec?: 'jpeg' | 'h264'; videoDowngrade?: string;
  } {
    const row = this.requests.get(requestId);
    if (!row) throw new Error('desktop request unavailable');
    this.assertViewer(row, operatorSessionToken);
    if (row.status === 'pending' && this.now() - row.createdAt >= CHALLENGE_MS) row.status = 'revoked';
    if (row.status === 'approved' && !this.validGrant(row)) this.revokeRow(row);
    if (row.status === 'interrupted' && !this.validInterrupted(row)) this.revokeRow(row);
    return row.status === 'approved'
      ? { status: 'approved', connectionNonce: row.connectionNonce,
        targetEcdhPublicKey: row.targetEcdhPublicKey, salt: row.salt,
        targetSigningPublicKey: this.targetIdentity.publicKey.toString('base64'),
        targetSignature: row.targetSignature?.toString('base64'), machineId: row.machineId,
        videoCodec: row.videoCodec, expiresAt: (row.approvedAt ?? 0) + GRANT_MS,
        ...(row.videoDowngrade ? { videoDowngrade: row.videoDowngrade } : {}) }
      : { status: row.status };
  }

  private validInterrupted(row: DirectRequest): boolean {
    return !this.disabled && row.status === 'interrupted' && !!row.approvedAt
      && this.now() >= row.approvedAt && this.now() < row.approvedAt + GRANT_MS
      && !!row.lastActivity && this.now() - row.lastActivity < IDLE_MS
      && !!row.interruptedAt && this.now() - row.interruptedAt < 30_000
      && (row.resumeCount ?? 0) < 3 && !!row.operatorSessionToken
      && this.isDashboardOperatorSession(row.operatorSessionToken, row.browserPublicKey);
  }

  /** Same logical session and original deadlines; one idempotent replacement per attempt. */
  async resume(requestId: string, token: string, input: Pick<DirectDesktopRequestInput,
    'browserPublicKey' | 'browserEcdhPublicKey' | 'browserNonce' | 'videoCodec' | 'previousVideoCodec'>, attemptId: string,
    previousConnectionNonce: string, previousSignature: string): Promise<ReturnType<DirectDesktopAccess['status']>> {
    const row = this.requests.get(requestId);
    if (!row) throw new Error('desktop request unavailable');
    this.assertViewer(row, token);
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(attemptId)) throw new Error('resume attempt invalid');
    const previousVideoCodec = input.previousVideoCodec ?? row.videoCodec;
    const nextVideoCodec = input.videoCodec ?? row.videoCodec;
    if ((previousVideoCodec !== 'jpeg' && previousVideoCodec !== 'h264')
      || (nextVideoCodec !== 'jpeg' && nextVideoCodec !== 'h264')
      || (previousVideoCodec === 'jpeg' && nextVideoCodec === 'h264')) throw new Error('desktop video codec invalid');
    const resumePayload = Buffer.from(JSON.stringify(['desktop-resume-v1', requestId,
      previousConnectionNonce, attemptId, input.browserPublicKey, input.browserEcdhPublicKey,
      input.browserNonce, previousVideoCodec, nextVideoCodec]));
    const payloadHash = crypto.createHash('sha256').update(resumePayload).digest('hex');
    if (row.status === 'approved' && row.resumeAttemptId === attemptId) {
      if (row.resumePayloadHash !== payloadHash) throw new Error('desktop resume attempt changed');
      return this.status(requestId, token);
    }
    if (this.approvalMode !== 'pin' || (row.resumeCount ?? 0) >= 3 || !(this.validInterrupted(row)
      || (row.connected && this.validGrant(row)))) throw new Error('desktop resume unavailable');
    if (previousVideoCodec !== row.videoCodec) throw new Error('desktop video generation changed');
    if (previousConnectionNonce !== row.connectionNonce) throw new Error('desktop resume generation changed');
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(input.browserNonce)) throw new Error('browser nonce invalid');
    let browserKey: crypto.KeyObject;
    try { browserKey = crypto.createPublicKey({ key: Buffer.from(input.browserPublicKey, 'base64'), format: 'der', type: 'spki' }); }
    catch { throw new Error('browser key invalid'); }
    if (browserKey.asymmetricKeyType !== 'ed25519') throw new Error('browser key invalid');
    const browserEcdh = Buffer.from(input.browserEcdhPublicKey, 'base64');
    if (browserEcdh.length !== 65 || browserEcdh[0] !== 4) throw new Error('browser ECDH key invalid');
    try { const check = crypto.createECDH('prime256v1'); check.generateKeys(); check.computeSecret(browserEcdh); }
    catch { throw new Error('browser ECDH key invalid'); }
    const previousBrowserKey = row.browserPublicKey;
    let previousProofValid = false;
    try {
      const key = crypto.createPublicKey({ key: Buffer.from(previousBrowserKey, 'base64'), format: 'der', type: 'spki' });
      previousProofValid = key.asymmetricKeyType === 'ed25519'
        && crypto.verify(null, resumePayload, key, Buffer.from(previousSignature, 'base64'));
    } catch { previousProofValid = false; }
    if (!previousProofValid) throw new Error('previous browser proof invalid');
    // A ticket may have been consumed while the local indicator is still
    // starting. Do not replace that generation until admission settles.
    if (row.admitPending) await row.admitPending.catch(() => {});
    const refusal = await this.locked?.admissionRefusal(requestId);
    if (refusal) throw new Error(refusal);
    if (row.lockedActive && row.outsideUnlockSeen) {
      this.revokeRow(row);
      throw new Error('desktop resume unavailable');
    }
    const resumed = await this.admissionProbe({ grantId: row.grantId ?? 'admission', operatorUid: row.operatorUid, requestId });
    if (!resumed.ready) throw new Error('desktop host is not ready');
    if (row.lockedActive && (row.outsideUnlockSeen
      || (resumed.lockState && !await this.trackLock(row, resumed.lockState as DesktopLockState)))) {
      this.revokeRow(row);
      throw new Error('desktop resume unavailable');
    }
    // The probe yields. Recheck both authority and the revocation state before activation.
    this.assertViewer(row, token);
    if (row.status === 'approved' && row.resumeAttemptId === attemptId) {
      if (row.resumePayloadHash !== payloadHash) throw new Error('desktop resume attempt changed');
      return this.status(requestId, token);
    }
    if ((row.resumeCount ?? 0) >= 3 || row.browserPublicKey !== previousBrowserKey
      || row.connectionNonce !== previousConnectionNonce) throw new Error('desktop resume unavailable');
    if (row.connected && this.validGrant(row)) this.interruptRow(row);
    if (!this.validInterrupted(row)) throw new Error('desktop resume unavailable');
    row.browserPublicKey = input.browserPublicKey;
    row.browserEcdhPublicKey = input.browserEcdhPublicKey;
    row.browserNonce = input.browserNonce;
    row.videoCodec = nextVideoCodec;
    row.resumeAttemptId = attemptId;
    row.resumePayloadHash = payloadHash;
    row.resumeCount = (row.resumeCount ?? 0) + 1;
    row.interruptedAt = undefined;
    this.stopInterruptWatch(row);
    if (!this.approveRow(row, true)) throw new Error('desktop resume unavailable');
    return this.status(requestId, token);
  }

  async cursor(requestId: string, operatorSessionToken: string): Promise<{ x: number; y: number }> {
    const row = this.requests.get(requestId);
    if (!row) throw new Error('desktop request unavailable');
    this.assertViewer(row, operatorSessionToken);
    if (!this.validGrant(row) || !this.host.cursor) throw new Error('desktop cursor unavailable');
    const point = await this.host.cursor();
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)
      || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1
      || !this.validGrant(row)) throw new Error('desktop cursor unavailable');
    return point;
  }

  async displays(requestId: string, operatorSessionToken: string): Promise<DesktopDisplaysReply> {
    const row = this.requests.get(requestId);
    if (!row) throw new Error('desktop request unavailable');
    this.assertViewer(row, operatorSessionToken);
    if (!this.validGrant(row)) throw new Error('desktop displays unavailable');
    const platform = this.host.platform ?? null;
    const unsupported = { supported: false, platform, displays: [], currentDisplayId: null, canShowAll: false };
    if (!this.host.listDisplays) return unsupported;
    const list = await this.host.listDisplays().catch(() => null); // @silent-fallback-ok — an older helper answers as unsupported, which the viewer states plainly.
    if (!this.validGrant(row)) throw new Error('desktop displays unavailable');
    return list ? { supported: true, platform, ...list } : unsupported;
  }

  ticket(requestId: string, operatorSessionToken: string, nonce: string, signature: string): string {
    const row = this.requests.get(requestId);
    if (!row) throw new Error('desktop request unavailable');
    this.assertViewer(row, operatorSessionToken);
    if (!this.validGrant(row) || row.connected || nonce !== row.connectionNonce) {
      throw new Error('desktop grant or browser challenge unavailable');
    }
    let browserProofValid = false;
    try {
      const browserKey = crypto.createPublicKey({ key: Buffer.from(row.browserPublicKey, 'base64'), format: 'der', type: 'spki' });
      const payload = Buffer.from(JSON.stringify(['desktop-browser-possession-v1', row.id, nonce]));
      browserProofValid = browserKey.asymmetricKeyType === 'ed25519'
        && crypto.verify(null, payload, browserKey, Buffer.from(signature, 'base64'));
    } catch { browserProofValid = false; }
    if (!browserProofValid) throw new Error('browser possession proof invalid');
    const proofHash = this.sessionHash(signature);
    if (row.ticketHash) {
      if (!row.ticketUsed && row.ticketExpiresAt && this.now() < row.ticketExpiresAt
        && row.ticketProofHash === proofHash && row.ticketPlaintext
        && this.sessionHash(row.ticketPlaintext) === row.ticketHash) return row.ticketPlaintext;
      throw new Error('desktop ticket unavailable');
    }
    const ticket = crypto.randomBytes(32).toString('base64url');
    row.ticketHash = this.sessionHash(ticket);
    row.ticketPlaintext = ticket;
    row.ticketProofHash = proofHash;
    row.ticketExpiresAt = this.now() + TICKET_MS;
    return ticket;
  }

  async admit(request: IncomingMessage): Promise<DesktopStreamSession> {
    const origin = request.headers.origin;
    const host = request.headers.host;
    const forwarded = request.headers['x-forwarded-proto'];
    const tlsSocket = !!request.socket && 'encrypted' in request.socket
      && request.socket.encrypted === true;
    const loopback = isLoopbackPeer(request.socket?.remoteAddress);
    const relayMachineId = (request as IncomingMessage & { desktopRelayMachineId?: string }).desktopRelayMachineId;
    if (!tlsSocket && !loopback && !relayMachineId) throw new Error('desktop transport must use the local tunnel');
    const expectedScheme = tlsSocket || (loopback && forwarded === 'https') ? 'https' : 'http';
    if (!origin || !host || origin !== `${expectedScheme}://${host}`) {
      throw new Error('desktop origin invalid');
    }
    const protocols = request.headers['sec-websocket-protocol'];
    const offered = typeof protocols === 'string' ? protocols.split(',').map(value => value.trim()) : [];
    if (offered[0] !== 'instar-desktop-v1' || offered.length !== 2) {
      throw new Error('desktop protocol invalid');
    }
    const ticket = offered[1].startsWith('ticket.') ? offered[1].slice(7) : '';
    if (!ticket || !/^[A-Za-z0-9_-]{40,60}$/.test(ticket)) throw new Error('desktop ticket missing');
    const hash = this.sessionHash(ticket);
    const row = [...this.requests.values()].find(item => item.ticketHash === hash);
    if (!row || !row.ticketExpiresAt || this.now() >= row.ticketExpiresAt
      || row.ticketUsed || row.connected || !this.validGrant(row)) throw new Error('desktop ticket invalid');
    if (relayMachineId && (!row.operatorSessionToken
      || !this.isRelayIssuer?.(row.operatorSessionToken, relayMachineId))) {
      throw new Error('desktop relay issuer invalid');
    }
    row.ticketUsed = true;
    row.ticketPlaintext = undefined;
    row.ticketProofHash = undefined;
    row.connected = true;
    const admittedGrantId = row.grantId!;
    const admittedAead = row.aead!;
    const indicatorPending = this.host.startIndicator(() => {
      if (row.grantId === admittedGrantId) this.revokeRow(row);
    });
    row.admitPending = indicatorPending;
    try {
      await indicatorPending;
      if (row.grantId !== admittedGrantId || !this.validGrant(row)) throw new Error('desktop grant unavailable');
      this.audit?.record({ kind: 'start', grantId: admittedGrantId, machineId: row.machineId,
        operatorUid: row.operatorUid, authMethod: this.approvalMode });
    }
    catch {
      if (row.grantId === admittedGrantId) this.revokeRow(row);
      throw new Error('desktop local indicator unavailable');
    }
    finally { if (row.admitPending === indicatorPending) row.admitPending = undefined; }
    /** Decided per probe, not once: the feature can turn on mid-grant, and an
     * untracked grant at the shield would break the outside-unlock rule. */
    const startTracking = (probe: DesktopProbe) => {
      if (row.lockedActive || !this.locked?.active(probe.osMajor)) return;
      row.lockedActive = true;
      const state = probe.lockState ?? 'unknown';
      if (isLockedClass(state)) row.lockedBegan = true;
      row.lastState = state;
      row.lastPositive ??= state === 'unknown' ? 'locked-in-session' : state;
      this.locked.noteGrant(row.id);
      this.host.ensureInputStream?.();
    };
    if (this.locked?.wanted()) {
      const opening = await this.probe().catch(() => null); // @silent-fallback-ok — the next 500 ms probe starts tracking.
      if (opening) startTracking(opening);
    }
    if (this.host.selectDisplay) {
      // A new grant starts on the default screen; a resumed one keeps its choice.
      const select = (id: string | null) => this.host.selectDisplay!(id).catch(() => null); // @silent-fallback-ok — a screen that cannot be restored leaves the default showing.
      // Only a machine that says the screen is gone ends the choice; a failed read changes nothing.
      if (row.displayId && (await select(row.displayId)) === false) {
        row.displayId = null;
        await select(null);
      } else if (!row.displayId) await select(null);
      if (row.grantId !== admittedGrantId || !this.validGrant(row)) {
        if (row.grantId === admittedGrantId) this.revokeRow(row);
        throw new Error('desktop grant unavailable');
      }
    }
    let lastHostProbeAt = -Infinity;
    let hostProbe: Promise<boolean> | null = null;
    const assertActive = async () => {
      if (row.grantId !== admittedGrantId || !this.validGrant(row)) {
        if (row.grantId === admittedGrantId) this.revokeRow(row);
        throw new Error('desktop grant unavailable');
      }
      // The native capture and input helpers check the OS session at each
      // operation. Share the slower process-level readiness probe briefly so
      // a 15 fps stream does not spawn three probes per frame.
      if (performance.now() - lastHostProbeAt < 500) return;
      if (!hostProbe) {
        hostProbe = this.probe().then(async result => {
          row.probeFailures = 0;
          startTracking(result);
          if (!row.lockedActive) return result.ready;
          const state = (result as { lockState?: DesktopLockState }).lockState ?? 'unknown';
          return await this.trackLock(row, state) && result.ready;
        }, async () => {
          if (!row.lockedActive) return false;
          // One helper timeout must not relock a Mac the owner just unlocked.
          row.probeFailures = (row.probeFailures ?? 0) + 1;
          if (row.probeFailures > RESPAWNS_PER_CHANGE) return false;
          return this.trackLock(row, 'unknown');
        }).finally(() => { hostProbe = null; });
      }
      const ready = await hostProbe;
      if (!ready || row.grantId !== admittedGrantId || !this.validGrant(row)) {
        if (row.grantId === admittedGrantId) this.revokeRow(row);
        throw new Error('desktop grant unavailable');
      }
      lastHostProbeAt = performance.now();
    };
    let lastQueuedFrameDigest: Buffer | null = null;
    let candidateFrameDigest: Buffer | null = null;
    let activeCodec = row.videoCodec;
    let forceKeyframe = true;
    let candidateVideoKeyframe = false;
    let lastQueuedGeometry = '';
    let candidateGeometry = '';
    return {
      grantId: admittedGrantId, assertActive,
      hostCaptureTiming: () => this.host.captureTiming?.() ?? null,
      captureEncrypted: async () => {
        await assertActive();
        if (activeCodec === 'h264' && this.host.captureH264) {
          try {
            const frame = await this.host.captureH264(forceKeyframe);
            if (!frame) return null;
            candidateGeometry = `${frame.width}x${frame.height}`;
            if ((forceKeyframe || (lastQueuedGeometry && candidateGeometry !== lastQueuedGeometry))
              && !frame.keyframe) { forceKeyframe = true; return null; }
            candidateVideoKeyframe = frame.keyframe;
            return admittedAead.encryptFrame(encodeDesktopH264(frame));
          } catch (error) {
            // A Stop/takeover can cancel the native read while it is awaited.
            // Never turn that cancellation into a new JPEG helper launch.
            if (row.grantId !== admittedGrantId || !this.validGrant(row)
              || (error as Error).message === 'mac-desktop-host-capture-cancelled') throw error;
            // A lock ends the capture helper. That is a respawn, not a codec fault.
            if (row.lockedActive) {
              if (this.now() < (row.nextRespawnAt ?? 0) || this.spendRespawn(row)) return null;
              throw error;
            }
            // Hardware encoding is optional. Downgrade this logical session
            // without changing its controller lock or input authority, and keep
            // the reason (a fixed word, never free text) for status reads.
            row.videoDowngrade ??= `capture-${auditReason(String((error as Error)?.message ?? ''))}`;
            activeCodec = 'jpeg';
            candidateVideoKeyframe = false;
            lastQueuedGeometry = '';
          }
        } else if (activeCodec === 'h264') {
          row.videoDowngrade ??= 'host-no-h264';
          activeCodec = 'jpeg';
        }
        if (row.grantId !== admittedGrantId || !this.validGrant(row)) {
          throw new Error('desktop grant unavailable');
        }
        let image: Buffer;
        try { image = await this.host.capture(); }
        catch (error) {
          if (!row.lockedActive || (error as Error).message === 'mac-desktop-host-capture-cancelled') throw error;
          if (this.now() < (row.nextRespawnAt ?? 0) || this.spendRespawn(row)) return null;
          throw error;
        }
        const digest = crypto.createHash('sha256').update(image).digest();
        if (lastQueuedFrameDigest?.equals(digest)) return null;
        candidateFrameDigest = digest;
        return admittedAead.encryptFrame(image);
      },
      frameQueued: () => {
        if (activeCodec === 'h264') {
          if (candidateVideoKeyframe) forceKeyframe = false;
          if (candidateGeometry) lastQueuedGeometry = candidateGeometry;
          candidateVideoKeyframe = false;
          candidateGeometry = '';
          return;
        }
        if (candidateFrameDigest) lastQueuedFrameDigest = candidateFrameDigest;
        candidateFrameDigest = null;
      },
      frameDropped: () => {
        if (activeCodec === 'h264') forceKeyframe = true;
        candidateVideoKeyframe = false;
        candidateGeometry = '';
        candidateFrameDigest = null;
      },
      requestKeyframe: () => { if (activeCodec === 'h264') forceKeyframe = true; },
      // Only a live video session may go faster; pictures keep the default pace.
      frameIntervalMs: () => activeCodec === 'h264' && this.host.captureH264 ? this.host.videoFrameIntervalMs : undefined,
      // A ping from the admitted, still-valid connection keeps a watched
      // session alive; it never revives a grant that has already lapsed.
      touch: () => {
        if (row.grantId === admittedGrantId && this.validGrant(row)) row.lastActivity = this.now();
      },
      fallbackVideo: () => { row.videoDowngrade ??= 'viewer-fallback'; activeCodec = 'jpeg'; candidateFrameDigest = null; },
      decryptCommand: (record: Buffer) => {
        if (row.grantId !== admittedGrantId) throw new Error('desktop grant unavailable');
        const value = admittedAead.decryptInput(record);
        if (!value || typeof value !== 'object'
          || !['stop', 'ping', 'input', 'keyframe', 'video-fallback', 'secret', 'leave-unlocked'].includes((value as { type?: string }).type ?? '')) {
          throw new Error('desktop command invalid');
        }
        return value as { type: 'stop' | 'ping' | 'input' | 'keyframe' | 'video-fallback' | 'secret' | 'leave-unlocked'; action?: DesktopInput; secret?: DesktopSealedSecret };
      },
      attachControl: (send: (record: Buffer) => void) => {
        if (!row.controlRecords) return;
        row.emitControl = value => { if (row.grantId === admittedGrantId) send(admittedAead.encryptControl(value)); };
        if (row.lastState) this.emitState(row, row.lastState, true);
        if (this.sealKey && row.lockedActive) row.emitControl({ type: 'seal', key: this.sealKey });
      },
      secret: async (secret: DesktopSealedSecret) => {
        const refused = (reason: string) => {
          // The reason was only ever shown to the viewer; keep it here too, so a
          // refused password can be explained from the logs (a word, never the secret).
          console.warn(`[desktop] password refused on ${row.machineId}: ${auditReason(reason)}`);
          try {
            this.audit?.record({ kind: 'secret-refused', grantId: admittedGrantId, machineId: row.machineId,
              operatorUid: row.operatorUid, authMethod: this.approvalMode, reason });
          } catch { /* @silent-fallback-ok — the viewer is still told; an audit write failure must not hide the refusal */ }
          row.emitControl?.({ type: 'secret-result', refused: reason });
        };
        if (!row.lockedActive) throw new Error('desktop command invalid');
        await assertActive();
        if (row.grantId !== admittedGrantId || !this.validGrant(row) || !this.locked || !this.host.secretType) { refused('not-available'); return; }
        const probe = await this.probe();
        const state = (probe as { lockState?: DesktopLockState }).lockState ?? 'unknown';
        const refusal = this.locked.passwordRefusal(probe, row.client ?? 'browser', state);
        if (refusal) { refused(refusal); return; }
        const prepared = await this.locked.prepareSecret(row.id, (row.approvedAt ?? 0) + GRANT_MS);
        if ('refused' in prepared) { refused(prepared.refused); return; }
        if (row.grantId !== admittedGrantId || !this.validGrant(row)) { refused('grant-ended'); return; }
        row.secretInFlight = true;
        let reply: void | { refused: string };
        try { reply = await this.host.secretType({ requestId: row.id, key: prepared.key, secret }); }
        finally { row.secretInFlight = false; }
        row.lastActivity = this.now();
        if (reply) refused(reply.refused);
        else {
          row.lastEnterAt = this.now();
          row.emitControl?.({ type: 'secret-result', sent: true });
        }
      },
      leaveUnlocked: async () => {
        if (row.grantId !== admittedGrantId || !this.locked) return;
        const ok = await this.locked.leaveUnlocked(row.id);
        try {
          this.audit?.record({ kind: 'leave-unlocked', grantId: admittedGrantId, machineId: row.machineId,
            operatorUid: row.operatorUid, authMethod: this.approvalMode, acknowledged: ok });
        } catch { /* @silent-fallback-ok — the operator's choice already landed; an audit write failure must not undo it */ }
        row.emitControl?.({ type: 'relock', phase: ok ? 'left-unlocked' : 'relocking' });
      },
      input: async (action: DesktopInput) => {
        await assertActive();
        // The OS probe above yields. Recheck synchronously at the native spawn
        // boundary so a revoke during that probe cannot launch late input.
        if (row.grantId !== admittedGrantId || !this.validGrant(row)) throw new Error('desktop grant unavailable');
        if (action.kind === 'selectDisplay') {
          if (!this.host.selectDisplay || (action.displayId !== null && !validDisplayId(action.displayId))) {
            throw new Error('desktop display invalid');
          }
          // An unknown screen changes nothing. The viewer reads the list again.
          if (await this.host.selectDisplay(action.displayId)) {
            row.displayId = action.displayId;
            forceKeyframe = true;
            lastQueuedFrameDigest = null;
          }
          row.lastActivity = this.now();
          return;
        }
        if (row.lockedActive && row.lastState === 'unknown' && action.kind !== 'keyUp' && action.kind !== 'buttonUp') {
          return { refused: 'state-unknown' };
        }
        if (row.secretInFlight) return { refused: 'busy' };
        const reply = await this.host.input(action);
        if (reply) return reply;
        row.inputCount = (row.inputCount ?? 0) + 1;
        row.lastActivity = this.now();
      },
      revoke: async () => { if (row.grantId === admittedGrantId) this.revokeRow(row); },
      release: reason => {
        if (row.grantId !== admittedGrantId) return;
        if (reason === 'transport-lost' && this.validGrant(row)) this.interruptRow(row);
        else this.revokeRow(row);
      },
    };
  }

  revoke(requestId: string, operatorSessionToken: string): void {
    const row = this.requests.get(requestId);
    if (!row) throw new Error('desktop request unavailable');
    this.assertViewer(row, operatorSessionToken);
    this.revokeRow(row);
  }

  /** Disable reaches every request that began locked or owes a relock,
   * including one since unlocked. Ordinary unlocked grants are left alone. */
  endLockedGrants(): void {
    for (const row of this.requests.values()) {
      if (row.status !== 'revoked' && (row.lockedBegan || row.lastEnterAt !== undefined)) this.revokeRow(row);
    }
  }

  private stopInterruptWatch(row: DirectRequest): void {
    if (row.interruptSampler) clearInterval(row.interruptSampler);
    if (row.interruptExpiry) clearTimeout(row.interruptExpiry);
    row.interruptSampler = undefined;
    row.interruptExpiry = undefined;
  }

  /** The stream is gone, so nothing else would see an unlock, and a resume
   * must apply the same rule. A timer ends the request at its window. */
  private startInterruptWatch(row: DirectRequest): void {
    this.stopInterruptWatch(row);
    row.interruptSampler = setInterval(() => {
      void this.probe().then(async result => {
        const state = (result as { lockState?: DesktopLockState }).lockState;
        if (state && row.status === 'interrupted' && !await this.trackLock(row, state)) row.outsideUnlockSeen = true;
      }, () => {}); // @silent-fallback-ok — an unreadable sample records nothing; the expiry timer still ends the request.
    }, LOCK_SAMPLE_WHILE_INTERRUPTED_MS);
    row.interruptSampler.unref?.();
    row.interruptExpiry = setTimeout(() => {
      if (row.status === 'interrupted') this.revokeRow(row);
    }, 30_000);
    row.interruptExpiry.unref?.();
  }

  killSwitch(): void {
    this.disabled = true;
    for (const row of this.requests.values()) this.revokeRow(row);
    this.host.cancelInput();
    this.host.stopIndicator();
  }

  private revokeRow(row: DirectRequest): void {
    if (row.status === 'revoked') return;
    row.status = 'revoked';
    this.stopInterruptWatch(row);
    row.emitControl = undefined;
    if (row.lockedActive) void this.locked?.endRequest(row.id, 'stop').catch(() => {}); // @silent-fallback-ok — the guard's deadline and lease still relock with no help from here.
    row.operatorSessionToken = undefined;
    row.ticketHash = undefined;
    row.ticketPlaintext = undefined;
    row.ticketProofHash = undefined;
    const ownsActiveHost = !!row.grantId && this.activeGrantId === row.grantId;
    if (ownsActiveHost) {
      this.host.abortInput?.();
      this.host.cancelInput();
      this.host.stopIndicator();
    }
    row.desktopKey?.fill(0);
    if (row.connected && row.grantId) {
      const count = row.inputCount ?? 0;
      const inputBucket = count === 0 ? 'none' : count < 10 ? '1-9' : count < 100 ? '10-99' : '100+';
      try { this.audit?.record({ kind: 'stop', grantId: row.grantId, machineId: row.machineId,
        operatorUid: row.operatorUid, authMethod: this.approvalMode, inputBucket }); } catch { /* @silent-fallback-ok — containment takes priority over audit failure */ }
    }
    if (row.grantId) {
      if (ownsActiveHost) this.activeGrantId = null;
      this.closeGrant(row.grantId);
    }
  }

  private interruptRow(row: DirectRequest): void {
    if (!this.validGrant(row) || !row.grantId) { this.revokeRow(row); return; }
    const oldGrantId = row.grantId;
    const count = row.inputCount ?? 0;
    const inputBucket = count === 0 ? 'none' : count < 10 ? '1-9' : count < 100 ? '10-99' : '100+';
    row.status = 'interrupted';
    row.interruptedAt = this.now();
    row.connected = false;
    row.emitControl = undefined;
    if (row.lockedActive) this.startInterruptWatch(row);
    row.ticketHash = undefined;
    row.ticketPlaintext = undefined;
    row.ticketProofHash = undefined;
    row.ticketUsed = true;
    this.host.cancelInput();
    this.host.stopIndicator();
    row.desktopKey?.fill(0);
    row.desktopKey = undefined;
    row.aead = undefined;
    row.grantSignature = undefined;
    row.targetSignature = undefined;
    row.grantId = undefined;
    this.activeGrantId = null;
    try { this.audit?.record({ kind: 'stop', grantId: oldGrantId, machineId: row.machineId,
      operatorUid: row.operatorUid, authMethod: this.approvalMode, inputBucket }); }
    catch { /* @silent-fallback-ok — containment takes priority over audit failure */ }
    this.closeGrant(oldGrantId);
  }
}
