/**
 * E2E lifecycle — the Antigravity quota reader is alive (antigravity parity, Helper 4).
 *
 * Mirrors the server.ts wiring: a machine-bound on-disk pool holding an
 * antigravity-cli account, the REAL Playwright profile registry resolving that
 * account's own browser profile by identity, the production normal-Chrome page port
 * (its scripts stubbed at the agent home, so no browser starts), and the reader
 * registered process-wide with setActiveAntigravityQuotaReader — the routes find it
 * the same way they do in production. The read route answers 200 (not 503), the
 * snapshot survives a fresh reload of the pool from disk, and GET reports it.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { PlaywrightProfileRegistry } from '../../src/core/PlaywrightProfileRegistry.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  AntigravityQuotaReader,
  NormalChromePagePort,
  resolveAntigravityProfile,
  setActiveAntigravityQuotaReader,
} from '../../src/providers/adapters/antigravity-cli/quotaReader.js';

const EMAIL = 'owner@example.com';
const PAGE =
  `Settings ${EMAIL} Models & Usage Your plan: Google AI Pro You can upgrade ` +
  'Gemini Models Weekly Limit Remaining it will fully refresh in 6 days, 23 hours. 97% ' +
  'Five Hour Limit Remaining it will fully refresh in 4 hours, 57 minutes. 88% ' +
  'Claude and GPT models Weekly Limit Remaining 100% Five Hour Limit Remaining 100%';

describe('antigravity quota reader — E2E alive', () => {
  let home: string;
  let srv: import('node:http').Server | undefined;
  afterEach(async () => {
    setActiveAntigravityQuotaReader(null);
    if (srv) await new Promise<void>((r) => srv!.close(() => r()));
    try { if (home) SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/e2e/antigravity-quota-reader-lifecycle.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('reads through the production wiring, persists, and is served 200', async () => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-reader-e2e-'));
    const stateDir = path.join(home, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    // The installed normal-Chrome scripts (stubs: the exec below answers for them).
    const scripts = path.join(stateDir, 'scripts', 'browser');
    fs.mkdirSync(scripts, { recursive: true });
    for (const f of ['chrome-launch.sh', 'chrome-js.sh', 'chrome-close.sh']) fs.writeFileSync(path.join(scripts, f), '#!/bin/sh\n');

    // The account's own browser profile, registered by identity in the real registry.
    const profiles = new PlaywrightProfileRegistry({ stateDir, projectDir: home, listVaultNames: () => [] });
    profiles.createProfile({ id: 'owner-google' });
    profiles.materializeProfileDirectory('owner-google');
    profiles.assignAccount('owner-google', { service: 'google', identity: EMAIL, owner: 'operator' });

    const pool = new SubscriptionPool({ stateDir, machineId: 'machine-e2e' });
    pool.addFixture({ id: 'antigravity-cli-1', nickname: 'Antigravity', email: EMAIL, provider: 'google', framework: 'antigravity-cli', configHome: path.join(home, 'agy-home') });

    const execCalls: string[][] = [];
    const reader = new AntigravityQuotaReader({
      listAccounts: () => pool.list(),
      writeSnapshot: (id, snap) => { pool.update(id, { lastQuota: snap }); },
      resolveProfile: (email) => resolveAntigravityProfile(profiles, email),
      pages: new NormalChromePagePort({
        agentHome: home, platform: 'darwin', sleep: async () => {},
        exec: async (file, args) => {
          execCalls.push([path.basename(file), ...args]);
          if (file.endsWith('chrome-js.sh')) return { code: 0, stdout: JSON.stringify({ text: PAGE, totalChars: PAGE.length }), stderr: '' };
          return { code: 0, stdout: 'launched', stderr: '' };
        },
      }),
    });
    setActiveAntigravityQuotaReader(reader);

    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: 't', stateDir, projectDir: home, port: 0 }, startTime: new Date(), subscriptionPool: pool } as any));
    await new Promise<void>((r) => { srv = app.listen(0, () => r()); });
    const url = `http://127.0.0.1:${(srv!.address() as AddressInfo).port}`;

    const read = await fetch(url + '/subscription-pool/antigravity/quota/read', { method: 'POST' });
    expect(read.status).toBe(200);
    expect((await read.json()).results).toEqual([expect.objectContaining({ accountId: 'antigravity-cli-1', ok: true })]);
    // It read the account's OWN profile.
    expect(execCalls[0]).toEqual(expect.arrayContaining(['chrome-launch.sh', 'owner-google']));

    // A fresh process-equivalent reload sees the persisted reading.
    const reloaded = new SubscriptionPool({ stateDir, machineId: 'machine-e2e' });
    expect(reloaded.get('antigravity-cli-1')?.lastQuota?.groups?.gemini?.fiveHour).toEqual(expect.objectContaining({ utilizationPct: 12 }));

    const get = await fetch(url + '/subscription-pool/antigravity/quota');
    expect(get.status).toBe(200);
    const body = await get.json();
    expect(body.readerRunning).toBe(true);
    expect(body.accounts[0].admission.job).toEqual({ admit: true, basis: 'reading' });
  });
});
