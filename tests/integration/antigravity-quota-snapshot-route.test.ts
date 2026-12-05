/**
 * Integration (HTTP) — antigravity-ai-pro-lane §6.3 slice 1. A snapshot built by
 * the Antigravity reading mapping, including an `unknown` window and the
 * per-group readings, travels through the real routes unchanged: the quota route
 * returns `groups`, the source and the age, and an unknown window stays unknown
 * (never rendered as 0 or 100 by the read path).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  parseAntigravityUsagePage,
  antigravityReadingToSnapshot,
} from '../../src/providers/adapters/antigravity-cli/usagePage.js';

const PAGE =
  'Settings owner@example.com Models & Usage Your plan: Google AI Pro You can upgrade ' +
  'Gemini Models Weekly Limit Remaining it will fully refresh in 6 days, 23 hours. 97% ' +
  'Claude and GPT models Weekly Limit Remaining 100% Five Hour Limit Remaining 100%';

describe('antigravity quota snapshot over HTTP (integration)', () => {
  let dir: string;
  let srv: import('node:http').Server;
  let url: string;
  let pool: SubscriptionPool;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-snap-int-'));
    pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture({ id: 'acct-1', nickname: 'one', email: 'one@example.test', provider: 'anthropic', framework: 'claude-code', configHome: path.join(dir, '.c1') });
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: 't', stateDir: dir, port: 0 }, startTime: new Date(), subscriptionPool: pool } as any));
    await new Promise<void>((r) => { srv = app.listen(0, () => r()); });
    url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  });
  afterEach(async () => {
    await new Promise<void>((r) => srv.close(() => r()));
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/antigravity-quota-snapshot-route.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('returns groups, source and age, with an unknown window still unknown', async () => {
    const r = parseAntigravityUsagePage(PAGE, 'owner@example.com', Date.now());
    if (!r.ok) throw new Error('fixture did not parse');
    pool.update('acct-1', { lastQuota: antigravityReadingToSnapshot(r, new Date().toISOString()) });

    const res = await fetch(url + '/subscription-pool/acct-1/quota');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.snapshot.source).toBe('antigravity-usage-page');
    expect(body.staleSnapshot).toBe(false);
    expect(body.snapshot.groups.gemini.fiveHour).toEqual({ unknown: true });
    expect(body.snapshot.groups.gemini.sevenDay.utilizationPct).toBe(3);
    expect(body.snapshot.fiveHour).toBeUndefined();
    expect(body.snapshot.sevenDay.utilizationPct).toBe(3);
    expect(body.snapshot.groups['claude-gpt'].sevenDay).toEqual({ utilizationPct: 0 });
  });
});
