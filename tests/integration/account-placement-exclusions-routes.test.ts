/**
 * Account placement exclusions — integration tier.
 *
 * A real Express app with createRoutes(), a REAL SubscriptionPool over a temp stateDir,
 * a REAL QuotaAwareScheduler carrying the gate built exactly as server.ts builds it
 * (createPlacementExclusionGate over config.stateDir with the pool as the twin source),
 * and the operator's record written to <stateDir>/state/account-placement-exclusions.json.
 * Drives GET /subscription-pool over HTTP: each account says whether automatic choice
 * skips it, and an operator edit to the record shows on the next read.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import { QuotaManager } from '../../src/monitoring/QuotaManager.js';
import { SessionMigrator } from '../../src/monitoring/SessionMigrator.js';
import { AccountSwitcher } from '../../src/monitoring/AccountSwitcher.js';
import { ClaudeConfigCredentialProvider } from '../../src/monitoring/CredentialProvider.js';
import { QuotaNotifier } from '../../src/monitoring/QuotaNotifier.js';
import { QuotaTracker } from '../../src/monitoring/QuotaTracker.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { QuotaAwareScheduler } from '../../src/core/QuotaAwareScheduler.js';
import { createPlacementExclusionGate, placementExclusionsPath } from '../../src/core/accountPlacementExclusions.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

interface TestServer { url: string; close: () => Promise<void>; }
async function listen(app: express.Express): Promise<TestServer> {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

const SOURCE = { by: 'operator', messageId: 'm-1', quote: 'keep new work off this account' };

describe('placement exclusions over HTTP (GET /subscription-pool)', () => {
  let server: TestServer;
  let dir: string;
  let scheduler: QuotaAwareScheduler;
  let ctx: any;
  let gate: ReturnType<typeof createPlacementExclusionGate>;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'placement-excl-int-'));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    const pool = new SubscriptionPool({ stateDir: dir });
    for (const id of ['listed', 'twin', 'free']) {
      pool.addFixture({
        id, nickname: id, provider: 'anthropic', framework: 'claude-code',
        configHome: `/home/x/.claude-${id}`,
        email: id === 'twin' ? 'listed@example.com' : `${id}@example.com`,
      });
    }
    const placementExcluded = createPlacementExclusionGate(dir, { accounts: () => pool.list() });
    scheduler = new QuotaAwareScheduler({ listAccounts: () => pool.list(), refreshFn: async () => true, placementExcluded });
    const app = express();
    app.use(express.json());
    gate = placementExcluded;
    ctx = {
      config: { authToken: 'test', stateDir: dir, port: 0, dashboardPin: '123456' },
      startTime: new Date(),
      subscriptionPool: pool,
      quotaAwareScheduler: scheduler,
    };
    app.use(createRoutes(ctx));
    server = await listen(app);
  });

  afterEach(async () => {
    await server?.close();
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/account-placement-exclusions-routes.test.ts:cleanup' }); } catch { /* @silent-fallback-ok: best-effort temp-dir cleanup */ }
  });

  const flags = async (): Promise<Record<string, boolean>> => {
    const r = await fetch(server.url + '/subscription-pool');
    expect(r.status).toBe(200);
    const body = await r.json() as { accounts: Array<{ id: string; placementExcluded: boolean }> };
    return Object.fromEntries(body.accounts.map((a) => [a.id, a.placementExcluded]));
  };

  it('applies automatic exclusions even when the request supplies a target email', async () => {
    const email = 'listed@example.com';
    const registryPath = path.join(dir, 'registry.json');
    const quotaFile = path.join(dir, 'quota.json');
    fs.writeFileSync(registryPath, JSON.stringify({
      activeAccountEmail: 'active@example.com',
      accounts: { [email]: { email, cachedOAuth: { accessToken: 'fixture', expiresAt: Date.now() + 60000 } } },
    }));
    fs.writeFileSync(quotaFile, JSON.stringify({ usagePercent: 99, lastUpdated: new Date().toISOString() }));
    fs.writeFileSync(placementExclusionsPath(dir), JSON.stringify({
      entries: [{ accountId: 'listed', scope: 'session-placement', source: SOURCE, expires: null }],
    }));
    const provider = new ClaudeConfigCredentialProvider(dir);
    const switcher = new AccountSwitcher({ registryPath, provider });
    switcher.setPlacementExcluded(e => gate.excludesLogin('anthropic', e));
    const tracker = new QuotaTracker({ quotaFile, thresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } });
    const manager = new QuotaManager({ stateDir: dir }, {
      tracker, switcher, migrator: new SessionMigrator({ stateDir: dir }), notifier: new QuotaNotifier(dir),
    });
    manager.setSessionManager({ listRunningSessions: () => [] } as any);
    manager.setScheduler({ pause() {}, resume() {} } as any);
    ctx.quotaManager = manager;
    const response = await fetch(server.url + '/quota/migration/trigger', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAccount: email }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ triggered: false });
    expect(manager.migrator?.getMigrationStatus().lastMigration?.result).toBe('no_alternative');
    expect(await provider.readCredentials()).toBeNull();
  }, 10000);

  it('no record: nothing is marked excluded', async () => {
    expect(await flags()).toEqual({ listed: false, twin: false, free: false });
  });

  it('a listed account and its login twin are marked, and an edit shows on the next read', async () => {
    fs.writeFileSync(placementExclusionsPath(dir), JSON.stringify({
      entries: [{ accountId: 'listed', scope: 'agent-session-placement', source: SOURCE, expires: null }],
    }));
    expect(await flags()).toEqual({ listed: true, twin: true, free: false });
    fs.writeFileSync(placementExclusionsPath(dir), JSON.stringify({ entries: [] }));
    expect(await flags()).toEqual({ listed: false, twin: false, free: false });
  });

  it('a record that never read cleanly marks every account (automatic choice is held)', async () => {
    fs.writeFileSync(placementExclusionsPath(dir), '{ not json');
    expect(await flags()).toEqual({ listed: true, twin: true, free: true });
  });
});
