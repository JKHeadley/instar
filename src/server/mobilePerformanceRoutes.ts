import type { Router } from 'express';
import { parsePerformance, type MobilePerformance } from '../monitoring/MobilePerformance.js';
import { principalOf, devicePersonOf } from './mobilePairingRoutes.js';

export function mountMobilePerformanceRoutes(router: Router, reports: MobilePerformance) {
  // @write-domain:machine-local — hourly diagnostics from this server's paired devices.
  router.post('/mobile/performance', async (req, res) => {
    const caller = principalOf(req);
    if (caller.kind !== 'device') { res.status(403).json({ error: 'signed-device-required' }); return; }
    const report = parsePerformance(req.body);
    if (!report) { res.status(400).json({ error: 'invalid-performance-report' }); return; }
    try { res.json({ kept: await reports.save(caller.deviceId, report) }); }
    catch { res.status(503).json({ error: 'performance-storage-unavailable' }); }
  });

  router.get('/mobile/performance', async (req, res) => {
    if (res.locals.fullAgentKey !== true && devicePersonOf(req)?.role !== 'owner') {
      res.status(403).json({ error: 'owner-required' }); return;
    }
    const hours = Number(req.query.hours ?? 48);
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) { res.status(400).json({ error: 'invalid-hours' }); return; }
    try {
      res.set('Cache-Control', 'no-store').json({ scope: 'this machine', hours,
        percentiles: 'Count-weighted means of reported percentiles.',
        editFrame: 'Time until the next frame callback estimates when the edit became visible.',
        ...await reports.read(hours) });
    } catch { res.status(503).json({ error: 'performance-storage-unavailable' }); }
  });
}
