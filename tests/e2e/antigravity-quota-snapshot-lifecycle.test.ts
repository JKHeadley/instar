/**
 * E2E lifecycle — antigravity-ai-pro-lane §6.3 slice 1. Boots the real routes
 * over a real on-disk pool: a snapshot carrying `groups` survives a write, a
 * fresh process-equivalent reload of the pool from disk, and is served 200 (not
 * 503) by the quota route. Nothing about the feature runs: slice 1 only adds the
 * data shape, so the assertion is that the shape is alive end to end.
 */
import { describe, it, expect, afterEach } from 'vitest';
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
  'Gemini Models Weekly Limit Remaining it will fully refresh in 6 days, 23 hours. 99% ' +
  'Five Hour Limit Remaining it will fully refresh in 4 hours, 57 minutes. 98% ' +
  'Claude and GPT models Weekly Limit Remaining 100% Five Hour Limit Remaining 100%';

describe('antigravity quota snapshot — E2E alive', () => {
  let dir: string;
  let srv: import('node:http').Server | undefined;
  afterEach(async () => {
    if (srv) await new Promise<void>((r) => srv!.close(() => r()));
    try { if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/antigravity-quota-snapshot-lifecycle.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('a groups snapshot persists, reloads from disk and is served 200', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-snap-e2e-'));
    const first = new SubscriptionPool({ stateDir: dir });
    first.addFixture({ id: 'acct-1', nickname: 'one', email: 'one@example.test', provider: 'anthropic', framework: 'claude-code', configHome: path.join(dir, '.c1') });
    const r = parseAntigravityUsagePage(PAGE, 'owner@example.com', Date.now());
    if (!r.ok) throw new Error('fixture did not parse');
    first.update('acct-1', { lastQuota: antigravityReadingToSnapshot(r, new Date().toISOString()) });

    // A fresh pool instance reads the file the first one wrote.
    const reloaded = new SubscriptionPool({ stateDir: dir });
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: 't', stateDir: dir, port: 0 }, startTime: new Date(), subscriptionPool: reloaded } as any));
    await new Promise<void>((res) => { srv = app.listen(0, () => res()); });
    const url = `http://127.0.0.1:${(srv!.address() as AddressInfo).port}`;

    const res = await fetch(url + '/subscription-pool/acct-1/quota');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.snapshot.source).toBe('antigravity-usage-page');
    expect(body.snapshot.groups.gemini.fiveHour.utilizationPct).toBe(2);
    expect(body.snapshot.groups['claude-gpt'].fiveHour).toEqual({ utilizationPct: 0 });
  });
});
