/**
 * Held in-service copy route (docs/specs/held-in-service-copy.md). Bearer-authenticated like every
 * route (the router's auth middleware runs first). Read-only: it never starts a pass.
 *
 *   GET /updates/held-copy   whether this machine holds a verified copy of the build in service
 */
import type { Router } from 'express';
import type { HeldInServiceCopy } from '../core/HeldInServiceCopy.js';

export interface HeldCopyRouteDeps {
  heldCopy: HeldInServiceCopy;
}

export function mountHeldCopyRoutes(router: Router, get: () => HeldCopyRouteDeps | null): void {
  router.get('/updates/held-copy', (_req, res) => {
    const d = get();
    if (!d) { res.status(503).json({ error: 'Keeping a copy of the running build is turned off on this machine' }); return; }
    res.set('Cache-Control', 'no-store').json(d.heldCopy.status());
  });
}
