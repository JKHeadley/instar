/**
 * Project Momentum stopgap routes (docs/specs/project-momentum-registry-additions.md §5.3, §7). Bearer-only, and
 * mounted BEFORE the `/work/projects/:key` routes so `momentum` is never read as a project key.
 *
 * - GET  /work/projects/momentum/enrolled  → { enabled, keys }; Momentum off → { enabled: false, keys: [] }.
 * - GET  /work/projects/momentum/coverage  → { enabled, heartbeatAgeMs, projects: [{ key, nextAssessmentAt, overdueMs }] },
 *   all worked out on this server in milliseconds.
 * - POST /work/projects/:key/momentum/wake-request { idleStartMs, alreadyWoken? } → the server plans and mints the
 *   records itself (MomentumStopgapBridge.planWakeRequest); nothing the client sends is stored as a record.
 *   Momentum off → 503, so the stopgap wakes directly as it does today.
 *   With `staleIdle` (a fresh look at an idle session) and an assessment this server itself finds overdue, no wake pass
 *   would send, so this route delivers one wake and answers `{ action: 'wake-delivered', episodeKey, mode, delivery }`.
 *   `delivery`: 'typed' (S10, under the reservation) or 'router-accepted' (S7: the message router took it, no more).
 *
 * Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md §4.3, §6):
 * - the enrolled list keeps draining bindings listed (mode `draining`) until they settle, with the flag off as well, as
 *   `{ enabled, keys, bindings: [{ key, mode }] }`; with nothing draining and the flag off it is exactly `{ enabled: false, keys: [] }`;
 * - POST /work/projects/:key/momentum/stopgap-wake { action: 'wake' | 'enter' | 'tab', seq, idleStartMs?, subject?, body? }:
 *   every stopgap action, for every project, routed to the owning intake, which picks S7 or S10 behaviour when it executes
 *   (S10: the wake is reserved with source `stopgap`, a key press refused; draining: both refused; S7 or unenrolled: the
 *   script's own behaviour). The source is set by this route, never by marker text. Paused or parked projects are refused.
 * - an S10 binding's wake-request names the server's own open episode and opens none; `alreadyWoken` is honoured only
 *   when the owning machine's ledger holds a delivery row for that episode (R77b).
 */
import { projectWatch, type WatchSources } from './projectMomentumWatch.js';
import type { Router, Request, Response } from 'express';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import { enrolledKeys, coverage, overdueRunnable, planWakeRequest, type WakeRequestPlan } from '../core/MomentumStopgapBridge.js';
import { registerRows, type PriorityRecord } from '../core/MomentumPriorityRegister.js';
import type { PurposeReview } from '../core/MomentumPurposeReview.js';
import { openEpisode, wakeBrief } from '../core/MomentumCaptureService.js';
import { wakeIntentId } from '../core/MomentumStall.js';
import type { StopgapRequest } from './projectMomentumS10Runtime.js';

/** The S10 runtime's stopgap surface (projectMomentumS10Runtime). */
export interface StopgapS10Surface {
  active(): boolean;
  enrolled(enabled: boolean, enrolledKeys: string[]): { enabled: boolean; keys: string[]; bindings?: Array<{ key: string; mode: string }> };
  bindingView(key: string): { mode: string };
  stopgapRoute(key: string, req: StopgapRequest): Promise<{ status: number; body: Record<string, unknown> }>;
  alreadyWokenBacked(key: string, episodeKey: string): boolean;
  establishFor(key: string): boolean;
}

export interface StopgapRouteDeps {
  watch?: WatchSources;
  /** The feature flag. */
  enabled: () => boolean;
  /** This machine's Momentum runtime is running. Flag on but not ready answers 503 (unknown), never "off". */
  ready: () => boolean;
  bearerOk: (req: Request) => boolean;
  readUnion: () => MomentumUnionRead;
  intervalMs: number;
  /** The conversation's session work state; 'unknown' when it can't be read here (another machine, a failed probe). */
  turnState: (conversationKey: string) => Promise<'running' | 'idle' | 'unknown'>;
  /** The owner pause (§4.2). Throws when unreadable (read as paused). */
  isOwnerPaused?: (conversationKey: string) => boolean;
  /** Apply a plan: write the episode (open), close the open wake intent (already-woken), or leave it to the wake pass. */
  apply: (key: string, plan: WakeRequestPlan) => { outcome: string };
  /** The priority register (§2): bound projects and PR 3678's owner-confirmed priorities. Throws when unreadable. */
  priorities?: () => { available: boolean; priorities: Map<string, PriorityRecord>; projects: Array<{ conversationKey: string; title: string }> };
  /** The newest daily purpose review (§2a), or null. */
  purposeReview?: () => PurposeReview | null;
  /**
   * S11's use-time access filter (docs/specs/project-momentum-s11-purpose-review.md §7, F20): run on every request before
   * any rating, date or reason is rendered. A rating whose cited sources narrowed, or whose record is not held, is withheld.
   */
  purposeReviewAccess?: (review: PurposeReview | null) => PurposeReview | null;
  now?: () => number;
  /** When this server started. Default: the process start, so mounting the routes again never resets it. */
  startedAt?: () => number;
  /** s10: the S10 runtime's stopgap surface, or null when Momentum is not built on this server. */
  s10?: () => StopgapS10Surface | null;
  /** s10 §6: the legacy stopgap action on this machine, for when Momentum is not built here (S7 behaviour, local only). */
  legacyStopgap?: (key: string, req: StopgapRequest) => Promise<{ status: number; body: Record<string, unknown> }>;
}

export function mountProjectMomentumStopgapRoutes(router: Router, d: StopgapRouteDeps): void {
  const now = () => (d.now ? d.now() : Date.now());
  const startedAt = () => (d.startedAt ? d.startedAt() : Date.now() - process.uptime() * 1000);
  const gate = (req: Request, res: Response): MomentumUnionRead | null => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return null; }
    if (!d.ready()) { res.status(503).json({ error: 'momentum-not-running-here' }); return null; }
    const read = d.readUnion();
    if (!read.complete) { res.status(503).json({ error: 'momentum-union-incomplete', reason: read.reason ?? null }); return null; }
    return read;
  };
  const s10Of = (): StopgapS10Surface | null => { try { return d.s10?.() ?? null; } catch { return null; } }; // @silent-fallback-ok: an unreadable S10 surface answers as before S10
  /** Hand one stopgap action to the owning intake (§6), or to the legacy executor when Momentum is not built here. */
  const act = async (key: string, sreq: StopgapRequest): Promise<{ status: number; body: Record<string, unknown> }> => {
    const s10 = s10Of();
    try {
      if (s10) return await s10.stopgapRoute(key, sreq);
      if (d.legacyStopgap) return await d.legacyStopgap(key, sreq);
      return { status: 503, body: { error: 'stopgap-intake-unavailable' } };
    } catch (err) { return { status: 503, body: { error: 'stopgap-intake-failed', detail: String((err as Error)?.message ?? err).slice(0, 120) } }; } // @silent-fallback-ok: a failed intake answers 503; the script takes no action
  };
  /** Answers that prove nothing went out. Any other failure (a lost reply, a throw) may hide a delivery. */
  const notSent = (r: { status: number; body: Record<string, unknown> }): boolean => r.status === 409 || ['send-failed', 'no-send-path', 'stopgap-intake-unavailable'].includes(String(r.body.error));
  /** Projects whose overdue wake is being delivered right now: a second request meanwhile sends nothing. */
  const delivering = new Set<string>();
  router.get('/work/projects/momentum/enrolled', (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    const s10 = s10Of();
    // §4.3: draining bindings stay listed until they settle, with the flag off as well.
    if (!d.enabled()) { res.json(s10 ? s10.enrolled(false, []) : { enabled: false, keys: [] }); return; }
    const read = gate(req, res); if (!read) return;
    const keys = enrolledKeys(read.entries, now());
    const listing = s10 ? s10.enrolled(true, keys) : null;
    res.json(listing && (s10!.active() || listing.bindings?.some((b) => b.mode === 'draining')) ? listing : { enabled: true, keys });
  });
  // §6: every stopgap action goes to the owning intake. The script never acts on a mode or an enrollment it read earlier.
  router.post('/work/projects/:key/momentum/stopgap-wake', async (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    const key = String(req.params.key ?? '');
    if (!/^(telegram:\d{1,20}|app:[0-9a-f-]{36})$/.test(key)) { res.status(400).json({ error: 'bad-key' }); return; }
    const b = (req.body ?? {}) as Record<string, unknown>;
    const action = b.action === 'wake' || b.action === 'enter' || b.action === 'tab' ? b.action : null;
    const seq = typeof b.seq === 'number' && Number.isSafeInteger(b.seq) && b.seq >= 0 ? b.seq : null;
    if (!action || seq === null) { res.status(400).json({ error: 'bad-request' }); return; }
    const sreq: StopgapRequest = {
      action, seq,
      ...(typeof b.idleStartMs === 'number' && Number.isFinite(b.idleStartMs) ? { idleStartMs: b.idleStartMs } : {}),
      ...(typeof b.subject === 'string' ? { subject: b.subject.slice(0, 200) } : {}),
      ...(typeof b.body === 'string' ? { body: b.body.slice(0, 8000) } : {}),
      ...(typeof b.toSession === 'string' && /^[\w.-]{1,120}$/.test(b.toSession) ? { toSession: b.toSession } : {}),
      ...(typeof b.toMachine === 'string' && /^[\w.-]{1,128}$/.test(b.toMachine) ? { toMachine: b.toMachine } : {}),
    };
    if (d.isOwnerPaused) { let paused = true; try { paused = d.isOwnerPaused(key); } catch { paused = true; } if (paused) { res.status(409).json({ error: 'paused' }); return; } } // @silent-fallback-ok: unreadable is paused, the safe side
    const out = await act(key, sreq);
    res.status(out.status).json(out.body);
  });
  // The detail route mounted next owns authorization. Give it the watch inputs
  // for this request only, without running a coverage read or its bearer gate.
  router.get('/work/projects/:key/momentum', (req, res, next) => {
    if (req.query.review === '1') res.locals.projectReviewSources = { watch: d.watch, paused: d.isOwnerPaused };
    next();
  });
  router.get('/work/projects/momentum/coverage', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!d.enabled()) { res.json({ enabled: false, heartbeatAgeMs: null, projects: [] }); return; }
    const read = gate(req, res); if (!read) return;
    const at = now();
    const native = coverage(read.entries, at);
    const watch = d.watch ? await projectWatch(d.watch, req, d.isOwnerPaused, read.entries, new Set(native.projects.map(p => p.key)), at) : undefined;
    res.json({ enabled: true, ...native, watch });
  });
  // The priority register (§2, §2a): each bound project's owner-set priority and its latest purpose-review rating.
  router.get('/work/projects/momentum/priorities', (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!d.enabled()) { res.status(503).json({ error: 'momentum-off' }); return; }
    if (!d.priorities) { res.status(503).json({ error: 'chief-of-staff-unavailable' }); return; }
    let reg: ReturnType<NonNullable<StopgapRouteDeps['priorities']>>;
    try { reg = d.priorities(); } catch { res.status(503).json({ error: 'priorities-unreadable' }); return; } // @silent-fallback-ok: answered as couldn't-read, never as "not set"
    let review: PurposeReview | null = null;
    try { review = d.purposeReview ? d.purposeReview() : null; } catch { review = null; } // @silent-fallback-ok: no purpose review shows as none
    if (d.purposeReviewAccess) { try { review = d.purposeReviewAccess(review); } catch { review = null; /* @silent-fallback-ok: a filter that throws withholds every rating, never serves one */ } }
    const rows = registerRows(reg.projects, reg.priorities, reg.available).map((r) => {
      const pr = review?.results.get(r.conversationKey) ?? null;
      return { ...r, purposeReview: pr ? { rating: pr.rating, verdict: pr.verdict, source: pr.source, reviewedAt: new Date(pr.reviewedAt).toISOString() } : null };
    });
    res.json({ available: reg.available, purposeReview: review ? { folder: review.folder, reviewedAt: new Date(review.reviewedAt).toISOString() } : null, rows });
  });
  router.post('/work/projects/:key/momentum/wake-request', async (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!d.enabled()) { res.status(503).json({ error: 'momentum-off' }); return; }
    const key = String(req.params.key ?? '');
    if (!/^(telegram:\d{1,20}|app:[0-9a-f-]{36})$/.test(key)) { res.status(400).json({ error: 'bad-key' }); return; }
    // §4.2, before the readiness and union gate: the stopgap wakes directly on a 503, so a paused project must be
    // answered owner-paused even while the union is incomplete or Momentum isn't running here. Unreadable = paused.
    if (d.isOwnerPaused) { let paused = true; try { paused = d.isOwnerPaused(key); } catch { paused = true; } if (paused) { res.status(409).json({ error: 'owner-paused' }); return; } }
    if (!d.ready()) { res.status(409).json({ error: 'momentum-evidence-unknown' }); return; }
    const body = (req.body ?? {}) as { idleStartMs?: unknown; alreadyWoken?: unknown; staleIdle?: unknown };
    // s10 §2, §6: the wake-request route tries to establish a Codex binding's cursor (R74), and an S10 binding's request
    // names the server's own open episode (its key is the triggering turn's, never the idle minute), opening none.
    const s10 = s10Of();
    if (s10 && s10.active()) {
      try { s10.establishFor(key); } catch { /* @silent-fallback-ok: an unestablished cursor leaves the binding in S7 mode */ }
      if (s10.bindingView(key).mode !== 's7') {
        const read = d.readUnion();
        if (!read.complete) { res.status(409).json({ error: 'momentum-evidence-unknown' }); return; }
        const ep = openEpisode(read.entries, key);
        if (body.alreadyWoken === true && !(ep && s10.alreadyWokenBacked(key, ep.episodeKey))) { res.json({ action: 'ignored', reason: 'already-woken-unbacked', episodeKey: ep?.episodeKey ?? null }); return; }
        // An open episode is named and nothing is opened. With none yet (the binding just switched, R74), the stall rule
        // below opens one, and the wake pass reserves its wake like any other.
        // An overdue look has no pass behind it: that request goes on to the plan below, which delivers.
        const overdue = body.staleIdle === true && body.alreadyWoken !== true && overdueRunnable(read.entries, key, now(), d.intervalMs, startedAt()).length > 0;
        if (ep && !overdue) { res.json({ action: 'use-episode', episodeKey: ep.episodeKey, mode: s10.bindingView(key).mode }); return; }
      }
    }
    let turnState: 'running' | 'idle' | 'unknown' = 'unknown';
    try { turnState = await d.turnState(key); } catch { turnState = 'unknown'; } // unreadable: never open an episode on it
    const fresh = d.readUnion(); // re-read after the async probe
    if (!fresh.complete) { res.status(409).json({ error: 'momentum-evidence-unknown' }); return; }
    const plan = planWakeRequest(fresh.entries, key, { idleStartMs: body.idleStartMs, alreadyWoken: body.alreadyWoken, staleIdle: body.staleIdle }, { now: now(), intervalMs: d.intervalMs, turnState, startedAt: startedAt() });
    if (plan.action === 'refused') { res.status(plan.reason === 'bad-request' ? 400 : 409).json({ error: plan.reason }); return; }
    const deliver = plan.action === 'deliver' ? plan : null;
    // One delivery per episode in S10: its ledger already holds this one, and naming it again is no new wake.
    if (deliver && (delivering.has(key) || (s10 && s10.bindingView(key).mode !== 's7' && s10.alreadyWokenBacked(key, deliver.episode.episodeKey)))) { res.status(409).json({ error: 'already-sent', episodeKey: deliver.episode.episodeKey }); return; }
    const out = d.apply(key, deliver ? { action: deliver.isOpen ? 'use-episode' : 'open-episode', episode: deliver.episode } : plan);
    // Momentum has sent this episode's wake, or is sending it now: the stopgap must not wake it directly too.
    if (out.outcome === 'already-sent') { res.status(409).json({ error: 'already-sent', episodeKey: plan.episode.episodeKey }); return; }
    // Paused by the owner: nobody wakes it, the stopgap included.
    if (out.outcome === 'unknown' || out.outcome === 'union-incomplete') { res.status(409).json({ error: 'momentum-evidence-unknown' }); return; }
    if (out.outcome === 'owner-paused') { res.status(409).json({ error: 'owner-paused' }); return; }
    if (out.outcome === 'attempts-spent') { res.status(409).json({ error: 'attempts-spent', episodeKey: plan.episode.episodeKey }); return; }
    if (out.outcome !== 'emitted' && out.outcome !== 'noop') { res.status(503).json({ error: 'not-recorded', outcome: out.outcome }); return; }
    if (!deliver) { res.json({ action: plan.action, episodeKey: plan.episode.episodeKey }); return; }
    const { episode, attempt } = deliver;
    delivering.add(key);
    try {
      const inS7 = !s10 || s10.bindingView(key).mode === 's7';
      // S7: the attempt is held in the records first, so nothing can send it twice. S10's reservation does that itself.
      if (inS7 && d.apply(key, deliver).outcome !== 'emitted') { res.status(503).json({ error: 'not-recorded', episodeKey: episode.episodeKey }); return; }
      // S7 sends exactly this text; the S10 intake writes its own and adds the marks itself.
      const sent = await act(key, { action: 'wake', seq: attempt, ...(inS7 ? { body: wakeBrief(episode, wakeIntentId(episode.episodeKey, attempt)) } : {}) });
      if (sent.status !== 200) {
        // Parked, no session, an explicit failure: no attempt is spent. An unclear outcome stays held until its check-back.
        if (inS7 && notSent(sent)) d.apply(key, { ...deliver, phase: 'not-sent' });
        res.status(sent.status).json({ ...sent.body, episodeKey: episode.episodeKey }); return;
      }
      const mode = sent.body.mode === 's10' ? 's10' : 's7';
      const recorded = !inS7 || d.apply(key, { ...deliver, phase: 'sent' }).outcome === 'emitted';
      res.json({ action: 'wake-delivered', episodeKey: episode.episodeKey, mode, delivery: mode === 's10' ? 'typed' : 'router-accepted', recorded });
    } finally { delivering.delete(key); }
  });
}
