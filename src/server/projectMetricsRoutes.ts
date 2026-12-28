/**
 * GET /work/projects/metrics (every project) and GET /work/projects/:key/metrics (one). Read only: no route takes a
 * reading. Only the owner's screens and the agent read them; the key is resolved against the agent's own projects.
 */
import type { Request, Response, Router } from 'express';
import type { ProjectMetricsService } from './ProjectMetricsService.js';

export interface ProjectMetricsRouteDeps {
  service: () => ProjectMetricsService | null;
  ownerOk: (req: Request, res: Response) => boolean;
}

export function mountProjectMetricsRoutes(router: Router, d: ProjectMetricsRouteDeps): void {
  const open = (req: Request, res: Response): ProjectMetricsService | null => {
    res.set('Cache-Control', 'no-store');
    if (!d.ownerOk(req, res)) { res.status(403).json({ error: 'owner-required' }); return null; }
    const s = d.service();
    if (!s) { res.status(503).json({ error: 'project-metrics-off' }); return null; }
    if (!s.here()) { res.status(503).json({ error: 'measured-on-another-machine', detail: 'Another machine of this agent measures these numbers.' }); return null; }
    return s;
  };
  // Before the `:key` route, which would take "metrics" for a key.
  router.get('/work/projects/metrics', (req, res) => { const s = open(req, res); if (s) res.json({ projects: s.overview() }); });
  router.get('/work/projects/:key/metrics', (req, res) => {
    const s = open(req, res); if (!s) return;
    const v = s.project(req.params.key);
    if (v) res.json(v); else res.status(404).json({ error: 'unknown-project' });
  });
}
