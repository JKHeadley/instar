/**
 * The whole dashboard on a computer the owner has linked (docs/specs/instar-document-viewer.md §3.6b).
 *
 *   POST /docs/_dashboard/request   (page, signed by the computer's key) ask the owner's phone once
 *   POST /docs/_dashboard/status    (page, signed) waiting | approved | declined | ended
 *   POST /docs/_dashboard/session   (page, signed) a dashboard session, while the approval stands
 *
 * A linked computer opens documents. For the dashboard its owner approves once more, on the phone, with
 * the key that only Face ID unlocks (mobilePairingApproval.ts judges it). The approval is stored with
 * the computer; sessions live in memory only and never outlast the link. The agent's shared credential
 * is never part of an answer here, and a computer linked earlier keeps documents only.
 */
import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { deviceKeyHashOf } from '../core/AppRecordSignatures.js';
import { normalizeRequestHost } from '../core/MobileOwnNames.js';
import { DEVICE_TIME_WINDOW_MS, isStrictLowSDer, parseDevicePublicKey, type DashboardGrant, type DeviceRecord } from '../core/MobileDeviceKeys.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import type { DashboardSessionStore } from './DashboardSessionStore.js';
import { linkFingerprint } from './documentLinkRoutes.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';

export const DASHBOARD_DOMAIN = 'instar-dashboard-v1';
export const REQUEST_TTL_MS = 10 * 60_000;
/** How often one computer may ask in an hour: each asking sends the phone a push. */
export const REQUESTS_PER_HOUR = 6;

export type DashboardAct = 'request' | 'status' | 'session';

/** The exact text the computer signs for one act. `nonce` makes each signature single-use. */
export function dashboardActString(act: DashboardAct, deviceId: string, host: string, timeMs: string, nonce: string): string {
  return `${DASHBOARD_DOMAIN}\n${act}\n${deviceId}\n${host.toLowerCase()}\n${timeMs}\n${nonce}`;
}

/** `ok`, `ended` (really gone, over or taken away) or `unknown` (it cannot be read now: refuse, end nothing). */
export type GrantStanding = 'ok' | 'ended' | 'unknown';

export interface DashboardRequest {
  id: string;
  computerId: string;
  /** What the owner approves; none of it may change between the asking and the tap. */
  keyHash: string;
  host: string;
  until: string;
  pinMark: string;
  fingerprint: string;
  askedAt: number;
  expiresAt: number;
  state: 'waiting' | 'approved' | 'declined';
}

export interface LinkedDashboardDeps {
  pairing: () => MobilePairingService | null;
  sessions: DashboardSessionStore;
  /** Documents and linked computers are switched on here; asked at every use. */
  enabled: () => boolean;
  /** A keyed mark of the dashboard PIN in force (never the PIN or its plain digest); null = unreadable. */
  pinMark: () => string | null;
  now?: () => number;
}

/** "26 Jan": the phone shows one line, so the label stays short. */
export function phoneLabel(untilIso: string): string {
  return `Open full dashboard to ${new Date(untilIso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

export class LinkedDashboard {
  private readonly now: () => number;
  /** One waiting request per computer. */
  private readonly requests = new Map<string, DashboardRequest>();
  private readonly asked = new Map<string, number[]>();
  /** Signatures already used, until their time window is over. */
  private readonly spent = new Map<string, number>();

  constructor(private readonly deps: LinkedDashboardDeps) { this.now = deps.now ?? Date.now; }

  /** The link itself, judged from one checked read of the device list. */
  private linkIn(devices: DeviceRecord[], computerId: string): { standing: GrantStanding; computer?: DeviceRecord; never?: boolean; removed?: boolean } {
    const svc = this.deps.pairing();
    if (!svc) return { standing: 'unknown' };
    const active = (id: string | undefined): DeviceRecord | null => devices.find((d) => d.id === id && d.status === 'active') ?? null;
    const keyGone = (publicKey: string | undefined, id: string): boolean => !publicKey || !!svc.keyLedger?.isRevoked(deviceKeyHashOf(publicKey), id);
    // Never seen here: another machine of this agent may know it. Removed ones stay in the list as removed.
    const listed = devices.find((d) => d.id === computerId);
    if (!listed) return { standing: 'ended', never: true };
    // Removed, and not merely run out: only then may its open pages say so.
    if (listed.status === 'revoked' && Date.parse(listed.linkExpiresAt ?? '') > this.now()) return { standing: 'ended', removed: true };
    const computer = active(computerId);
    if (!computer || computer.role !== 'owner' || computer.scope !== 'documents' || computer.joinedVia) return { standing: 'ended' };
    if (!computer.linkExpiresAt || Date.parse(computer.linkExpiresAt) <= this.now() || keyGone(computer.browserPublicKey, computer.id)) return { standing: 'ended' };
    const phone = active(computer.linkedByDeviceId);
    if (!phone || !isOwnersPhone(svc, phone) || keyGone(phone.publicKey, phone.id)) return { standing: 'ended' };
    if (computer.linkedByKeyHash && svc.keyLedger?.isRevoked(computer.linkedByKeyHash, phone.id)) return { standing: 'ended' };
    return { standing: 'ok', computer };
  }

  /** The PIN mark in force; null when it cannot be read. */
  mark(): string | null { return this.deps.pinMark(); }
  /** Approvals of all three rights that a stop left half done (computerConsent.ts), settled before anything is ended. */
  settleApprovals: (() => void) | null = null;

  private ending = false;
  private sweptAt = 0;

  /** Once a minute from the pairing's own tick, whether or not a document was ever opened. */
  sweep(): void {
    if (this.now() - this.sweptAt < 60_000) return;
    this.sweptAt = this.now();
    try { this.settleApprovals?.(); } finally { this.endLostBrowsers(); }
  }

  private read(): DeviceRecord[] | null {
    try { return this.deps.pairing()?.devices.listChecked() ?? null; } catch (err) { // @silent-fallback-ok — not silent: recorded, and every caller refuses while the list is unreadable
      featureEvidence.recordAtMostEvery('mobilePairing.dashboard', 'list-unreadable', 60_000, { kind: 'error', reason: `device list unreadable: ${err instanceof Error ? err.name : 'error'}` });
      return null;
    }
  }

  /** The link of this computer, now. */
  link(computerId: string): { standing: GrantStanding; computer?: DeviceRecord; never?: boolean; removed?: boolean } {
    const devices = this.read();
    return devices ? this.linkIn(devices, computerId) : { standing: 'unknown' };
  }

  /** Does exactly this approval still stand? Asked for every request on a session it opened. */
  grantStanding(computerId: string, grantId: string): GrantStanding {
    if (!this.deps.enabled()) return 'ended';
    const devices = this.read();
    if (!devices) return 'unknown';
    const svc = this.deps.pairing();
    const { standing, computer } = this.linkIn(devices, computerId);
    if (standing !== 'ok' || !computer || !svc) return standing;
    const grant = computer.dashboardGrant;
    if (!grant || grant.id !== grantId || Date.parse(grant.until) <= this.now()) return 'ended';
    if (grant.keyHash !== deviceKeyHashOf(computer.browserPublicKey!) || grant.host !== computer.host || grant.machineId !== svc.machineId()) return 'ended';
    // The phone that approved may be another one than the phone that linked: losing either ends it.
    const approver = devices.find((d) => d.id === grant.approvedBy && d.status === 'active');
    if (!approver || !isOwnersPhone(svc, approver) || !approver.publicKey) return 'ended';
    if (svc.keyLedger?.isRevoked(deviceKeyHashOf(approver.publicKey), approver.id)) return 'ended';
    const mark = this.deps.pinMark();
    if (!mark) return 'unknown';
    return grant.pinMark === mark ? 'ok' : 'ended';
  }

  /** Every request still waiting for the phone. A changed PIN ends the questions asked before it. */
  waiting(): DashboardRequest[] {
    const t = this.now();
    const open = [...this.requests.values()].filter((r) => r.state === 'waiting' && r.expiresAt > t);
    const mark = open.length ? this.deps.pinMark() : null;
    return open.filter((r) => mark === null || r.pinMark === mark);
  }
  /** Is this the id of a question asked here, waiting or over? */
  asksFor(id: string): boolean { return [...this.requests.values()].some((r) => r.id === id); }
  waitingById(id: string): DashboardRequest | null { return this.waiting().find((r) => r.id === id) ?? null; }

  /** The owner's yes, already proven with the phone's Face ID key. Everything asked for is checked again. */
  approve(id: string, approverId: string): 'approved' | 'ended' | 'failed' {
    const r = this.waitingById(id);
    if (!r || !this.deps.enabled()) return 'ended';
    const { standing, computer } = this.link(r.computerId);
    if (standing === 'unknown') return 'failed';
    const mark = this.deps.pinMark();
    if (!mark) return 'failed';
    if (standing !== 'ok' || !computer || deviceKeyHashOf(computer.browserPublicKey!) !== r.keyHash || computer.host !== r.host
      || computer.linkExpiresAt !== r.until || mark !== r.pinMark) { this.requests.delete(r.computerId); return 'ended'; }
    const grant: DashboardGrant = { id: crypto.randomUUID(), approvedAt: new Date(this.now()).toISOString(), approvedBy: approverId, until: r.until,
      keyHash: r.keyHash, host: r.host, machineId: this.deps.pairing()!.machineId(), pinMark: mark };
    try { if (!this.deps.pairing()!.devices.setDashboardGrant(r.computerId, grant)) return 'ended'; } catch (err) { // @silent-fallback-ok — not silent: reported, and the phone is told that nothing changed
      this.deps.pairing()?.deps.reportDegradation?.('MobilePairing.registryWrite', err);
      return 'failed';
    }
    r.state = 'approved';
    featureEvidence.record('mobilePairing.dashboard', { kind: 'fired', reason: 'owner approved the dashboard for a linked computer', context: { approver: approverId, deviceId: r.computerId } });
    return 'approved';
  }

  decline(id: string): boolean {
    const r = this.waitingById(id);
    if (!r) return false;
    r.state = 'declined';
    return true;
  }

  /** One asking. The same waiting one is given again, so a reload never fills the phone. */
  ask(computer: DeviceRecord): DashboardRequest | 'too-many' | 'unavailable' {
    const t = this.now();
    const mark = this.deps.pinMark();
    if (!mark) return 'unavailable';
    const old = this.requests.get(computer.id);
    if (old && old.state === 'waiting' && old.expiresAt > t && old.until === computer.linkExpiresAt && old.pinMark === mark) return old;
    const times = (this.asked.get(computer.id) ?? []).filter((x) => t - x < 60 * 60_000);
    if (times.length >= REQUESTS_PER_HOUR) return 'too-many';
    this.asked.set(computer.id, [...times, t]);
    const r: DashboardRequest = {
      id: crypto.randomUUID(), computerId: computer.id, keyHash: deviceKeyHashOf(computer.browserPublicKey!), host: computer.host!,
      until: computer.linkExpiresAt!, pinMark: mark, fingerprint: linkFingerprint(computer.browserPublicKey!), askedAt: t, expiresAt: t + REQUEST_TTL_MS, state: 'waiting',
    };
    this.requests.set(computer.id, r);
    this.deps.pairing()?.push?.notifyHere({ kind: 'notice', subject: 'browser-approval', dedupeKey: `dashboard-request:${r.id}` });
    return r;
  }

  requestOf(computerId: string): DashboardRequest | null { return this.requests.get(computerId) ?? null; }

  /** The computer behind one signed act, or the answer that refuses it. */
  signer(req: Request, act: DashboardAct): { computer: DeviceRecord } | { status: number; body: Record<string, unknown> } {
    if (req.headers['x-instar-request'] !== '1') return { status: 403, body: { error: 'missing-request-header' } };
    const b = (req.body ?? {}) as { deviceId?: unknown; timeMs?: unknown; nonce?: unknown; sig?: unknown };
    if (typeof b.deviceId !== 'string' || typeof b.timeMs !== 'string' || typeof b.nonce !== 'string' || typeof b.sig !== 'string'
      || !/^\d{13}$/.test(b.timeMs) || !/^[A-Za-z0-9_-]{16,64}$/.test(b.nonce) || b.sig.length > 200) return { status: 400, body: { error: 'bad-request' } };
    const { standing, computer, never, removed } = this.link(b.deviceId);
    if (never) return { status: 404, body: { error: 'unknown-computer' } };
    if (standing === 'unknown') return { status: 503, body: { error: 'try-again', detail: 'Your agent cannot check this computer right now. Try again in a minute.' } };
    const host = normalizeRequestHost(req.headers.host) ?? '';
    if (standing !== 'ok' || !computer || computer.host !== host) return { status: 401, body: { error: 'link-ended', ...(removed ? { removed: true } : {}) } };
    const t = this.now();
    const window = Math.max(DEVICE_TIME_WINDOW_MS, 5 * 60_000);
    if (Math.abs(t - Number(b.timeMs)) > window) return { status: 400, body: { error: 'clock-skew', detail: 'Your computer\'s clock looks wrong. Set it to the right time, then try again.' } };
    if (!signedBy(computer.browserPublicKey!, dashboardActString(act, computer.id, host, b.timeMs, b.nonce), b.sig)) return { status: 401, body: { error: 'bad-signature' } };
    for (const [k, end] of this.spent) if (end <= t) this.spent.delete(k);
    const used = `${computer.id}\n${act}\n${b.nonce}`;
    if (this.spent.has(used)) return { status: 409, body: { error: 'already-used' } };
    this.spent.set(used, t + 2 * window);
    return { computer };
  }

  /** A session for a computer whose approval stands. */
  openSession(computer: DeviceRecord): ReturnType<DashboardSessionStore['issue']> | GrantStanding {
    const grant = computer.dashboardGrant;
    if (!grant) return 'ended';
    const standing = this.grantStanding(computer.id, grant.id);
    if (standing !== 'ok') return standing;
    return this.deps.sessions.issue({ computerId: computer.id, grantId: grant.id, endsAtMs: Date.parse(grant.until), standing: () => this.grantStanding(computer.id, grant.id) });
  }

  /** The linked computer and approval a browser is being set up under; see DashboardSessionStore.openerOf. */
  openerOf(token: string | undefined): ReturnType<DashboardSessionStore['openerOf']> { return this.deps.sessions.openerOf(token); }

  /**
   * May a browser that was set up for conversations be used now? `ok` for every browser set up another
   * way. While linked computers are switched off the answer is `unknown`: refused, and nothing is ended.
   */
  setUpStanding(d: Pick<DeviceRecord, 'setUpUnder'>): GrantStanding {
    if (!d.setUpUnder) return 'ok';
    return this.deps.enabled() ? this.grantStanding(d.setUpUnder.computerId, d.setUpUnder.grantId) : 'unknown';
  }

  /**
   * End every browser that was set up for conversations under an approval that is over: Forget takes the
   * whole computer along. The key ledger is written first, so the other machines refuse the key too. A
   * browser set up any other way names no computer and is never touched; while linked computers are
   * switched off, or the approval cannot be read, nothing is ended here (each use is refused meanwhile).
   */
  endLostBrowsers(): number {
    const svc = this.deps.pairing();
    if (!svc || this.ending) return 0;
    this.ending = true; // ending one browser reports a removal, which asks here again
    let n = 0;
    try {
      for (const d of this.read() ?? []) {
        if (!d.setUpUnder || (d.status !== 'revoked' && this.setUpStanding(d) !== 'ended')) continue;
        const at = d.revokedAt ?? new Date(this.now()).toISOString();
        // Also for one that is ended here already: a ledger that could not be written then is written now (nothing when it stands there).
        try { svc.keyLedger?.recordRevocation(d, at); } catch (err) { svc.deps.reportDegradation?.('MobilePairing.keyLedger', err); } // @silent-fallback-ok — reported; the device list below still ends it here, and the next sweep tries again
        if (d.status === 'revoked') continue;
        try { svc.devices.revoke(d.id, at); n++; } catch (err) { svc.deps.reportDegradation?.('MobilePairing.registryWrite', err); } // @silent-fallback-ok — reported; refused at every use, and the next sweep tries again
      }
    } finally { this.ending = false; }
    if (n) featureEvidence.record('mobilePairing.dashboard', { kind: 'fired', reason: 'conversation keys ended with their linked computer', context: { ended: n } });
    return n;
  }

  routes(): Router {
    const router = Router();
    const act = (name: DashboardAct, answer: (computer: DeviceRecord, req: Request, res: Response) => void): void => {
      router.post(`/docs/_dashboard/${name}`, (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!this.deps.enabled()) { res.status(503).json({ error: 'dashboard-link-off' }); return; }
        const s = this.signer(req, name);
        if (!('computer' in s)) { res.status(s.status).json(s.body); return; }
        answer(s.computer, req, res);
      });
    };
    act('request', (computer, _req, res) => {
      const r = this.ask(computer);
      if (r === 'too-many') { res.status(429).json({ error: 'too-many-requests', detail: 'This computer asked too often. Try again in an hour, or enter your PIN.' }); return; }
      if (r === 'unavailable') { res.status(503).json({ error: 'try-again', detail: 'Your agent cannot ask your phone right now. Try again in a minute, or enter your PIN.' }); return; }
      res.status(201).json({ state: r.state, requestId: r.id, fingerprint: r.fingerprint, until: r.until, expiresAt: new Date(r.expiresAt).toISOString() });
    });
    act('status', (computer, req, res) => {
      const r = this.requestOf(computer.id);
      if (!r || r.id !== (req.body as { requestId?: unknown }).requestId) { res.json({ state: 'ended' }); return; }
      res.json({ state: r.state === 'waiting' && !this.waitingById(r.id) ? 'ended' : r.state });
    });
    act('session', (computer, _req, res) => {
      const s = this.openSession(computer);
      if (s === 'unknown') { res.status(503).json({ error: 'try-again', detail: 'Your agent cannot check this computer right now. Try again in a minute.' }); return; }
      if (typeof s === 'string') { res.status(403).json({ error: 'dashboard-not-approved' }); return; }
      res.json({ token: s.token, sessionExpiresAt: s.expiresAt, sessionFamilyExpiresAt: s.familyExpiresAt });
    });
    return router;
  }
}

/** A phone of the owner that may stand behind a link or an approval. */
function isOwnersPhone(svc: MobilePairingService, d: DeviceRecord): boolean {
  const person = svc.personOfDevice(d);
  return person.ok && person.role === 'owner' && d.client !== 'browser' && !d.scope && (d.role === undefined || d.role === 'owner');
}

function signedBy(publicKey: string, message: string, sigB64: string): boolean {
  const key = parseDevicePublicKey(publicKey);
  if (!key) return false;
  try {
    const sig = Buffer.from(sigB64, 'base64url');
    return isStrictLowSDer(sig) && crypto.verify('sha256', Buffer.from(message), { key, dsaEncoding: 'der' }, sig);
  } catch { return false; } // @silent-fallback-ok — malformed is invalid
}
