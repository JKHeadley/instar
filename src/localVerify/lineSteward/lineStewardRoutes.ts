/**
 * Line Steward routes (spec docs/specs/test-machine-version-self-heal.md A5).
 *
 *   GET  /local-verify/peer-status                 extended: served whether or not the service was built
 *   POST /local-verify/peer/fence                  create a fence record; `{ action: 'lift', id }` lifts one
 *   POST /local-verify/peer/probe                  answer a lead's nonce with this machine's signature
 *   GET  /local-verify/skew[?scope=pool]           the lead's skew rows (pool: every machine's, signed read)
 *   GET  /local-verify/out-of-line[?scope=pool]    the lead's out-of-line episodes
 *   POST /local-verify/skew/:machineId/attempt     a peer appends a signed attempt record
 *   POST /local-verify/out-of-line/:machineId/ack  acknowledge (stops reminders, resets flapping)
 *   POST /updates/apply-exact                      install exactly one release (loopback only)
 *
 * One authorization matrix, applied here and nowhere else: create a fence: any bearer caller (a
 * person's principal is recorded as `person`); lift a checkable record whose predicate holds: any
 * caller; lift a `manual` record, or ack: the dashboard PIN session, the paired app, or a
 * machine-signed call naming the configured alarm session.
 */

import crypto from 'node:crypto';
import type { Router, Request, Response, NextFunction } from 'express';
import type { MachineKeyLookup } from '../../core/AppRecordSignatures.js';
import { verifyMachineSignature } from '../../core/AppRecordSignatures.js';
import { compareSemver } from '../../core/MigratorStepEngine.js';
import { mayBeLocalArrival } from '../../core/requestArrival.js';
import type { ResolvedSelfHealConfig } from './config.js';
import { FENCE_LABEL_RE, parseClearsWhen, type FenceClearsWhen, type FencePrincipal, type FenceStore } from './fenceStore.js';
import type { LineSteward } from './LineSteward.js';
import type { LineEpisodesFile, SkewFile } from './lineState.js';
import { compareVerifierComponents, type VerifierComponents } from './verifierComponents.js';

export const ALARM_SESSION_SIG_DOMAIN = 'instar-lv-alarm-session-v1';
const MACHINE_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
export const VERSION_RE = /^\d+\.\d+\.\d+$/;

export interface LineStewardRouteDeps {
  /** null ⇒ the feature is off: every route answers 503 and peer-status falls through to the service's own. */
  steward: () => LineSteward | null;
  fences: () => FenceStore | null;
  config: () => ResolvedSelfHealConfig;
  selfMachineId: string;
  /** The peer half's view (pending repair, last wait, local attempts); null on the lead or when the updater seams are absent. */
  peerView?: () => unknown;
  /** The Local Verify service's own peer-status fields, when the service was built. */
  servicePeerStatus: () => Record<string, unknown> | null;
  lease?: { holdsLease(): boolean; holderMachineId(): string | null; leaseEpoch(): number | null };
  /** The dashboard PIN session (`X-Instar-Operator-Session`). */
  verifyOperatorSession?: (token: string | undefined) => boolean;
  /** The page's sign-in: enough to say a machine out of the line was seen, never to take one out or put one back. */
  ownerSignedIn?: (req: Request) => boolean;
  /** The paired-app device principal, when the app authenticated the request. */
  devicePrincipal?: (req: Request) => { kind: string; deviceId?: string } | null;
  keyLookup: MachineKeyLookup | null;
  /** Registered machines that may sign an alarm-session call (the pool's members). */
  registeredMachines: () => string[];
  /** This machine's live components and the lead's verified advertised ones. */
  selfComponents: () => VerifierComponents | null;
  leadComponents: () => VerifierComponents | null;
  /** The lead's advertised running version (verified advert) and this machine's installed version. */
  leadRunningVersion: () => string | null;
  installedVersion: () => string | null;
  applyExact?: (version: string, opts: { reason: string; episodeId?: string; sourceSha?: string }) => Promise<unknown>;
  /** The signed pool read of another machine's lead state; null when unreadable. */
  poolRead?: (machineId: string) => Promise<{ skew: SkewFile; episodes: LineEpisodesFile } | null>;
  poolMachines: () => string[];
  audit: (row: Record<string, unknown>) => void;
}

function bodySha(req: Request): string {
  const raw = req.body === undefined ? '' : JSON.stringify(req.body);
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/** Resolve the caller's principal class. */
export function principalFor(req: Request, d: LineStewardRouteDeps): FencePrincipal {
  const token = req.headers['x-instar-operator-session'];
  if (typeof token === 'string' && d.verifyOperatorSession) {
    let ok = false;
    try { ok = d.verifyOperatorSession(token); } catch { ok = false; } // @silent-fallback-ok — an unverifiable session is a plain bearer caller
    if (ok) return { kind: 'person', via: 'dashboard-pin' };
  }
  const dev = d.devicePrincipal?.(req);
  if (dev && dev.kind === 'device') return { kind: 'person', via: 'paired-app' };
  const mid = req.headers['x-instar-machine-id'];
  const sig = req.headers['x-instar-machine-sig'];
  const keyHash = req.headers['x-instar-signer-key-hash'];
  const signedAt = req.headers['x-instar-signed-at'];
  if (typeof mid === 'string' && typeof sig === 'string' && typeof keyHash === 'string' && typeof signedAt === 'string' && d.keyLookup && MACHINE_ID_RE.test(mid)) {
    const at = Date.parse(signedAt);
    const alarm = d.config().alarmSession ?? '';
    if (Number.isFinite(at) && Math.abs(Date.now() - at) <= 5 * 60_000 && alarm && d.registeredMachines().includes(mid)) {
      const payload = `${ALARM_SESSION_SIG_DOMAIN}\n${mid}\n${alarm}\n${req.method.toUpperCase()}\n${req.path}\n${signedAt}\n${bodySha(req)}`;
      if (verifyMachineSignature(d.keyLookup, { machineId: mid, signerKeyHash: keyHash, sig }, payload, at) === 'ok') return { kind: 'alarm-session', machineId: mid };
    }
  }
  return { kind: 'bearer' };
}

function principalLabel(p: FencePrincipal): string {
  switch (p.kind) {
    case 'person': return 'person';
    case 'alarm-session': return `machine:${p.machineId}`;
    case 'steward': return 'line-steward';
    default: return 'bearer';
  }
}

/** Does a checkable `clearsWhen` hold now? null when it cannot be evaluated (no lead view). */
export function clearsWhenHolds(clearsWhen: FenceClearsWhen, d: Pick<LineStewardRouteDeps, 'selfComponents' | 'leadComponents' | 'leadRunningVersion'>, nowMs: number): boolean | null {
  if (clearsWhen === 'manual') return false;
  if (clearsWhen.startsWith('until:')) { const t = Date.parse(clearsWhen.slice(6)); return Number.isFinite(t) ? nowMs >= t : null; }
  const self = d.selfComponents();
  if (clearsWhen === 'lead-version-equals') { const lead = d.leadRunningVersion(); return self && lead ? self.instarVersion === lead : null; }
  const lead = d.leadComponents();
  if (!self || !lead) return null;
  return compareVerifierComponents(lead, self).length === 0;
}

/** A request made on this machine itself: not the same-network listener, not the tunnel, not a forwarder. */
export function sentFromThisMachine(req: Request): boolean {
  const remote = req.socket.remoteAddress;
  const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  return mayBeLocalArrival(req) && loopback && req.headers['cf-connecting-ip'] === undefined && req.headers['x-forwarded-for'] === undefined;
}

export function registerLineStewardRoutes(router: Router, d: LineStewardRouteDeps): void {
  const off = (res: Response): boolean => {
    if (d.steward()) return false;
    res.status(503).json({ error: 'line-steward-off', detail: 'monitoring.localVerify.selfHeal is not enabled on this machine' });
    return true;
  };

  // Extended peer-status: answers even when the service was not built. Falls through when the steward is off.
  router.get('/local-verify/peer-status', (_req: Request, res: Response, next: NextFunction) => {
    const steward = d.steward();
    if (!steward) { next(); return; }
    const ext = steward.selfExtension();
    const base = d.servicePeerStatus();
    res.json({ ...(base ?? {}), ...ext, enabled: base ? (base.enabled as boolean) : ext.enabled, serviceBuilt: base !== null, steward: d.peerView?.() ?? null });
  });

  router.post('/local-verify/peer/probe', (req: Request, res: Response) => {
    if (off(res)) return;
    const r = d.steward()!.answerProbe((req.body as { nonce?: unknown } | undefined)?.nonce);
    res.status(r.ok ? 200 : 400).json(r);
  });

  router.post('/local-verify/peer/fence', (req: Request, res: Response) => {
    if (off(res)) return;
    const fences = d.fences();
    if (!fences) { res.status(503).json({ error: 'fences-unavailable' }); return; }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const principal = principalFor(req, d);
    const c = d.config();
    if (body.action === 'lift') {
      const id = typeof body.id === 'string' ? body.id : '';
      const rec = fences.active().find((r) => r.id === id);
      if (!rec) { res.status(404).json({ ok: false, reason: 'not-found' }); return; }
      const holds = clearsWhenHolds(rec.clearsWhen, d, Date.now());
      const r = fences.lift(id, principal, holds === true, principalLabel(principal));
      if (r.ok && d.steward()) d.steward()!.noteLifted();
      d.audit({ event: 'fence-lift-route', id, principal: principal.kind, predicateHolds: holds, ok: r.ok, reason: r.ok ? null : r.reason });
      res.status(r.ok ? 200 : r.reason === 'forbidden' || r.reason === 'predicate-not-met' ? 403 : r.reason === 'not-found' ? 404 : 409).json(r.ok ? { ok: true, lifted: r.record.id, peerEnabled: r.peerEnabled, remainingActive: r.remainingActive } : r);
      return;
    }
    if (body.by !== undefined && (typeof body.by !== 'string' || !FENCE_LABEL_RE.test(body.by))) { res.status(400).json({ ok: false, reason: 'bad-by', detail: 'by must match [A-Za-z0-9._:-]{1,64}' }); return; }
    const by = typeof body.by === 'string' ? body.by : principalLabel(principal);
    const cw = parseClearsWhen(body.clearsWhen ?? (principal.kind === 'person' ? 'manual' : undefined), { now: Date.now(), untilHorizonDays: c.untilHorizonDays });
    if (!cw.ok) { res.status(400).json({ ok: false, reason: cw.reason }); return; }
    const r = fences.create({ by, reasonCode: typeof body.reasonCode === 'string' ? body.reasonCode : '', clearsWhen: cw.value, note: body.note, principal });
    d.audit({ event: 'fence-create-route', principal: principal.kind, by, ok: r.ok, reason: r.ok ? null : r.reason });
    res.status(r.ok ? (r.alreadyActive ? 200 : 201) : r.reason === 'too-many-active' || r.reason === 'cas-failed' ? 409 : r.reason === 'unknown-posture' ? 403 : 400).json(r);
  });

  /** Acks in force per machine ({ by, expiresAt }), from a lead file's episodes: read-only, for the dashboard's breaker card. */
  const acksIn = (episodes: LineEpisodesFile | null | undefined): Record<string, { by: string; expiresAt: string }> => {
    const out: Record<string, { by: string; expiresAt: string }> = {};
    const now = Date.now();
    for (const [id, m] of Object.entries(episodes?.machines ?? {})) {
      const a = m?.ack;
      if (a && typeof a.expiresAt === 'string' && Date.parse(a.expiresAt) > now) out[id] = { by: a.by, expiresAt: a.expiresAt };
    }
    return out;
  };

  const poolView = async (res: Response, pick: 'skew' | 'episodes', scope: string | undefined): Promise<void> => {
    const steward = d.steward()!;
    const own = steward.view();
    // Which machine holds the lease now, so a reader can tell the lead's file from a stale copy on a former lead.
    let leaseHolder: string | null = null;
    try { leaseHolder = d.lease?.holderMachineId() ?? null; } catch { leaseHolder = null; } // @silent-fallback-ok — an unreadable lease is reported as unknown (null), never guessed
    // The skew read also carries, read-only, the flapping window and episode limit, how long an ack lasts, and each file's acks in force (the breaker card needs both).
    const extra = pick === 'skew' ? { flappingWindowMs: d.config().flappingWindowMs, flappingEpisodes: d.config().flappingEpisodes, ackExpiryMs: d.config().ackExpiryMs, acks: acksIn(own.episodes) } : {};
    if (scope !== 'pool' || !d.poolRead) { res.json({ machineId: d.selfMachineId, leadMachineId: own.leadMachineId, holdsLease: own.holdsLease, leaseHolder, ...extra, [pick]: own[pick] }); return; }
    const others = d.poolMachines().filter((m) => m !== d.selfMachineId);
    const results = await Promise.all(others.map(async (m) => {
      try { const r = await d.poolRead!(m); return { machineId: m, ok: !!r, [pick]: r ? r[pick] : null, ...(pick === 'skew' && r ? { acks: acksIn(r.episodes) } : {}) }; } catch { return { machineId: m, ok: false, [pick]: null }; } // @silent-fallback-ok — a peer that cannot be read is reported as unread, never dropped silently
    }));
    res.json({ scope: 'pool', machineId: d.selfMachineId, leadMachineId: own.leadMachineId, holdsLease: own.holdsLease, leaseHolder, ...extra, [pick]: own[pick], machines: results });
  };

  router.get('/local-verify/skew', async (req: Request, res: Response) => {
    if (off(res)) return;
    await poolView(res, 'skew', typeof req.query.scope === 'string' ? req.query.scope : undefined);
  });

  router.get('/local-verify/out-of-line', async (req: Request, res: Response) => {
    if (off(res)) return;
    await poolView(res, 'episodes', typeof req.query.scope === 'string' ? req.query.scope : undefined);
  });

  router.post('/local-verify/skew/:machineId/attempt', (req: Request, res: Response) => {
    if (off(res)) return;
    const machineId = String(req.params.machineId ?? '');
    if (!MACHINE_ID_RE.test(machineId)) { res.status(400).json({ ok: false, reason: 'bad-machine-id' }); return; }
    const raw = Buffer.byteLength(JSON.stringify(req.body ?? null), 'utf8');
    const r = d.steward()!.recordAttempt(machineId, req.body, raw);
    const status = r.ok ? 200 : r.reason === 'body-too-large' ? 413 : r.reason === 'bad-signature' || r.reason === 'unknown-signer' ? 401 : r.reason === 'replay' ? 409 : r.reason === 'unknown-machine' || r.reason === 'no-open-skew' || r.reason === 'episode-mismatch' ? 404 : 400;
    res.status(status).json(r);
  });

  router.post('/local-verify/out-of-line/:machineId/ack', (req: Request, res: Response) => {
    if (off(res)) return;
    const machineId = String(req.params.machineId ?? '');
    if (!MACHINE_ID_RE.test(machineId)) { res.status(400).json({ ok: false, reason: 'bad-machine-id' }); return; }
    const principal = principalFor(req, d);
    const signedIn = principal.kind === 'bearer' && d.ownerSignedIn?.(req) === true;
    if (!signedIn && principal.kind !== 'person' && principal.kind !== 'alarm-session') { res.status(403).json({ ok: false, reason: 'forbidden', detail: 'ack needs the sign-in of the dashboard, the paired app, or a machine-signed call from the alarm session' }); return; }
    const by = signedIn ? 'person' : principalLabel(principal);
    const r = d.steward()!.ack(machineId, by, (req.body as { sessionClaim?: unknown } | undefined)?.sessionClaim);
    res.status(r.ok ? 200 : 400).json(r.ok ? { ...r, ackedBy: by } : r);
  });

  // apply-exact: loopback only (the dashboard step-up list carries it; nothing through the tunnel or a forwarder).
  router.post('/updates/apply-exact', async (req: Request, res: Response) => {
    if (!sentFromThisMachine(req)) {
      res.status(403).json({ ok: false, reason: 'loopback-only' });
      return;
    }
    if (!d.applyExact) { res.status(503).json({ ok: false, reason: 'updater-unavailable' }); return; }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const version = typeof body.version === 'string' ? body.version : '';
    if (!VERSION_RE.test(version)) { res.status(400).json({ ok: false, reason: 'bad-version' }); return; }
    // The landing this release was built from. With it, this machine takes the package with its signed proof and need not wait for npm.
    const sourceSha = body.sourceSha;
    if (sourceSha !== undefined && (typeof sourceSha !== 'string' || !/^[0-9a-f]{40}$/.test(sourceSha))) { res.status(400).json({ ok: false, reason: 'bad-source-sha' }); return; }
    const reason = typeof body.reason === 'string' && FENCE_LABEL_RE.test(body.reason) ? body.reason : 'apply-exact';
    const episodeId = typeof body.episodeId === 'string' && FENCE_LABEL_RE.test(body.episodeId) ? body.episodeId : undefined;
    let holds = true;
    try { holds = d.lease ? d.lease.holdsLease() : true; } catch { holds = false; } // @silent-fallback-ok — an unreadable lease reads as a peer: the stricter rule applies
    if (!holds) {
      // On a peer the target must equal the lead's verified advertised running version, or the version already installed.
      const lead = d.leadRunningVersion();
      const installed = d.installedVersion();
      // `aheadOfLead: true` = the installer has stopped the lead to start it on this version and installs both at the
      // same time. Upwards only: newer than what is installed here and than what the lead last said it runs.
      const ahead = body.aheadOfLead === true && !!installed && [lead, installed].every((v) => !v || compareSemver(version, v) > 0);
      if (version !== lead && version !== installed && !ahead) {
        res.status(409).json({ ok: false, reason: 'target-not-lead-version', leadRunningVersion: lead, installedVersion: installed });
        return;
      }
    }
    d.audit({ event: 'apply-exact-route', version, reason, episodeId: episodeId ?? null, holdsLease: holds });
    try {
      const r = await d.applyExact(version, { reason, ...(episodeId ? { episodeId } : {}), ...(sourceSha ? { sourceSha } : {}) });
      const ok = !!(r && typeof r === 'object' && (r as { ok?: unknown }).ok === true);
      const why = r && typeof r === 'object' ? (r as { reason?: unknown }).reason : undefined;
      res.status(ok ? 200 : why === 'applier-busy' || why === 'custody-hold' || why === 'low-disk-space' ? 409 : why === 'bad-version' ? 400 : why === 'released-package-invalid' ? 422 : 500).json(r);
    } catch (err) {
      res.status(500).json({ ok: false, reason: 'install-failed', detail: err instanceof Error ? err.constructor.name : 'Error' });
    }
  });
}
