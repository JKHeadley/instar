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
  /** Apply a plan: write the episode (open), close the open wake intent (already-woken), or leave it to the wake pass. */
  apply: (key: string, plan: WakeRequestPlan) => { outcome: string };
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
  router.post('/work/projects/:key/momentum/wake-request', async (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!d.enabled()) { res.status(503).json({ error: 'momentum-off' }); return; }
    const read = gate(req, res); if (!read) return;
    const key = String(req.params.key ?? '');
    if (!/^(telegram:\d{1,20}|app:[0-9a-f-]{36})$/.test(key)) { res.status(400).json({ error: 'bad-key' }); return; }
    const body = (req.body ?? {}) as { idleStartMs?: unknown; alreadyWoken?: unknown };
    let turnState: 'running' | 'idle' | 'unknown' = 'unknown';
    try { turnState = await d.turnState(key); } catch { turnState = 'unknown'; } // unreadable: never open an episode on it
    const fresh = d.readUnion(); // re-read after the async probe
    if (!fresh.complete) { res.status(503).json({ error: 'momentum-union-incomplete' }); return; }
    const plan = planWakeRequest(fresh.entries, key, { idleStartMs: body.idleStartMs, alreadyWoken: body.alreadyWoken }, { now: now(), intervalMs: d.intervalMs, turnState });
    if (plan.action === 'refused') { res.status(plan.reason === 'bad-request' ? 400 : 409).json({ error: plan.reason }); return; }
    const out = d.apply(key, plan);
    // Momentum has sent this episode's wake, or is sending it now: the stopgap must not wake it directly too.
    if (out.outcome === 'already-sent') { res.status(409).json({ error: 'already-sent', episodeKey: plan.episode.episodeKey }); return; }
    if (out.outcome === 'attempts-spent') { res.status(409).json({ error: 'attempts-spent', episodeKey: plan.episode.episodeKey }); return; }
    if (out.outcome !== 'emitted' && out.outcome !== 'noop') { res.status(503).json({ error: 'not-recorded', outcome: out.outcome }); return; }
    res.json({ action: plan.action, episodeKey: plan.episode.episodeKey });
  });
}
