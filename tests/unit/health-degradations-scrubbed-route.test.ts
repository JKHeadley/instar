/**
 * HTTP-level check for GET /health/degradations carrying the choke point's
 * `scrubbed` block (CMT-2507). Mirrors the buildApp pattern of
 * tests/unit/routes-degradations-mark-reported.test.ts: an express app with the
 * same one-line handler routes.ts mounts (routes.ts serves
 * `DegradationReporter.getInstance().degradationsResponse()`; the source
 * assertion in tests/unit/report-choke-point.test.ts pins that).
 *
 * NOTE: supertest binds an ephemeral local HTTP listener, so this file starts a
 * server. No agent server, no CLI, no network beyond loopback.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express, { Router } from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PROMPT = 'PROMPT_MARKER_7f3a';

function buildApp(): express.Express {
  const app = express();
  const router = Router();
  router.get('/health/degradations', (_req, res) => {
    res.json(DegradationReporter.getInstance().degradationsResponse());
  });
  app.use(router);
  return app;
}

describe('GET /health/degradations — scrubbed block', () => {
  let tmpDir: string;

  beforeEach(() => {
    DegradationReporter.resetForTesting();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'health-degradations-scrubbed-'));
    DegradationReporter.getInstance().configure({ stateDir: tmpDir, agentName: 't', instarVersion: '0' });
  });

  afterEach(() => {
    DegradationReporter.resetForTesting();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/health-degradations-scrubbed-route.test.ts' });
  });

  it('serves per-feature scrub counts and cleaned reasons, never the removed text', async () => {
    const reporter = DegradationReporter.getInstance();
    const warn = console.warn;
    console.warn = () => {};
    try {
      reporter.report({ feature: 'Gate.Leaky', primary: 'p', fallback: 'f', reason: `judge failed: Command failed: claude -p "${PROMPT}"\nENOENT`, impact: 'i' });
      reporter.report({ feature: 'Gate.Leaky', primary: 'p', fallback: 'f', reason: `judge failed: Command failed: claude -p "${PROMPT}"`, impact: 'i' });
      reporter.report({ feature: 'Gate.Clean', primary: 'p', fallback: 'f', reason: 'timeout', impact: 'i' });
    } finally {
      console.warn = warn;
    }

    const res = await request(buildApp()).get('/health/degradations');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.scrubbed).toEqual({
      total: 2,
      byFeature: [
        expect.objectContaining({ feature: 'Gate.Leaky', total: 2, command: 2, stack: 0, credential: 0, capped: 0 }),
      ],
    });
    expect(res.body.events[0].reason).toContain('Command failed: [command text removed; kept: ENOENT]');
    expect(JSON.stringify(res.body)).not.toContain(PROMPT);
  });

  it('serves an empty scrubbed block when nothing needed cleaning', async () => {
    const res = await request(buildApp()).get('/health/degradations');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 0, unreported: 0, events: [], scrubbed: { total: 0, byFeature: [] } });
  });
});
