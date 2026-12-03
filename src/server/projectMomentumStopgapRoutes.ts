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
 */
import type { Router, Request, Response } from 'express';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import { enrolledKeys, coverage, planWakeRequest, type WakeRequestPlan } from '../core/MomentumStopgapBridge.js';
import { registerRows, type PriorityRecord } from '../core/MomentumPriorityRegister.js';
import type { PurposeReview } from '../core/MomentumPurposeReview.js';

export interface StopgapRouteDeps {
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
}

export function mountProjectMomentumStopgapRoutes(router: Router, d: StopgapRouteDeps): void {
  const now = () => (d.now ? d.now() : Date.now());
  const gate = (req: Request, res: Response): MomentumUnionRead | null => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return null; }
    if (!d.ready()) { res.status(503).json({ error: 'momentum-not-running-here' }); return null; }
    const read = d.readUnion();
    if (!read.complete) { res.status(503).json({ error: 'momentum-union-incomplete', reason: read.reason ?? null }); return null; }
    return read;
  };
  router.get('/work/projects/momentum/enrolled', (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!d.enabled()) { res.json({ enabled: false, keys: [] }); return; }
    const read = gate(req, res); if (!read) return;
    res.json({ enabled: true, keys: enrolledKeys(read.entries, now()) });
  });
  router.get('/work/projects/momentum/coverage', (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!d.enabled()) { res.json({ enabled: false, heartbeatAgeMs: null, projects: [] }); return; }
    const read = gate(req, res); if (!read) return;
    res.json({ enabled: true, ...coverage(read.entries, now()) });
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
    const body = (req.body ?? {}) as { idleStartMs?: unknown; alreadyWoken?: unknown };
    let turnState: 'running' | 'idle' | 'unknown' = 'unknown';
    try { turnState = await d.turnState(key); } catch { turnState = 'unknown'; } // unreadable: never open an episode on it
    const fresh = d.readUnion(); // re-read after the async probe
    if (!fresh.complete) { res.status(409).json({ error: 'momentum-evidence-unknown' }); return; }
    const plan = planWakeRequest(fresh.entries, key, { idleStartMs: body.idleStartMs, alreadyWoken: body.alreadyWoken }, { now: now(), intervalMs: d.intervalMs, turnState });
    if (plan.action === 'refused') { res.status(plan.reason === 'bad-request' ? 400 : 409).json({ error: plan.reason }); return; }
    const out = d.apply(key, plan);
    // Momentum has sent this episode's wake, or is sending it now: the stopgap must not wake it directly too.
    if (out.outcome === 'already-sent') { res.status(409).json({ error: 'already-sent', episodeKey: plan.episode.episodeKey }); return; }
    // Paused by the owner: nobody wakes it, the stopgap included.
    if (out.outcome === 'unknown' || out.outcome === 'union-incomplete') { res.status(409).json({ error: 'momentum-evidence-unknown' }); return; }
    if (out.outcome === 'owner-paused') { res.status(409).json({ error: 'owner-paused' }); return; }
    if (out.outcome === 'attempts-spent') { res.status(409).json({ error: 'attempts-spent', episodeKey: plan.episode.episodeKey }); return; }
    if (out.outcome !== 'emitted' && out.outcome !== 'noop') { res.status(503).json({ error: 'not-recorded', outcome: out.outcome }); return; }
    res.json({ action: plan.action, episodeKey: plan.episode.episodeKey });
  });
}
