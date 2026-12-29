/**
 * Real elapsed time, the production enrollment decision: a non-development agent with NO
 * Telegram and native app conversations on resolves its lease renewal dependencies exactly as
 * server boot does (`leaseRenewalDependencies(config)` → `enrollLeaseRenewalDependency`), and
 * after the 60-second lease window the real coordinator still holds the lease at epoch 1 — so
 * the app conversation service's ownership check (`holdsLease`) admits a message.
 * The third case does the same with Telegram: a real HTTP reply still goes out after the window.
 */
import { beforeAll, describe, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { bootTelegramOrigin } from '../../src/messaging/telegram-origin/TelegramOriginBoot.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { createRoutes } from '../../src/server/routes.js';
import { originLeaseDependencyFixture } from '../helpers/originLeaseDependency.js';
import { compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { leaseRenewalDependencies } from '../../src/server/leaseRenewalDependencies.js';
import type { InstarConfig } from '../../src/core/types.js';

// The three cases each wait out the real 65-second lease window. They share no state (each fixture has
// its own temp root, identity, store and coordinator; only the Telegram case replaces `fetch`, which
// the other two never call), so they run side by side: each still waits the full real window, the file
// just waits for it once. They must stay in ONE describe: two would run one after the other. Each case
// closes its own lease when it finishes, so one case's cleanup can never close another's mid-wait.

const leaseWindow = () => new Promise((resolve) => setTimeout(resolve, 65_000));
let worker: URL;
beforeAll(async () => { worker = await compileOriginWorker(); });

describe('a normal agent keeps its serving lease past the lease window (real timers)', () => {
  it.concurrent('without Telegram holds the lease past the lease window at an unchanged epoch', async ({ expect, onTestFinished }) => {
    const config = { messaging: [], mobilePairing: { enabled: true, native: { enabled: true } } } as unknown as InstarConfig;
    const deps = leaseRenewalDependencies(config);
    expect(deps).toEqual(['app-conversations']);
    const lease = await originLeaseDependencyFixture({ dependency: deps[0] });
    onTestFinished(() => lease.close(), 30_000);
    expect(lease.config.developmentAgent).toBeUndefined();
    expect(lease.config.multiMachine.leaseSelfHeal.resilientRenew.enabled).toBeUndefined();
    await leaseWindow();
    expect(lease.coordinator.holdsLease()).toBe(true);
    expect(lease.lc.currentEpoch()).toBe(1);
  }, 90_000);

  it.concurrent('a standby built with no surface, takeover switch on, keeps what it took at an unchanged epoch', async ({ expect, onTestFinished }) => {
    const config = { messaging: [], multiMachine: { leaseSelfHeal: { soloCaptainHold: { enabled: true } } } } as unknown as InstarConfig;
    const deps = leaseRenewalDependencies(config);
    expect(deps).toEqual(['takeover-survivor']);
    const lease = await originLeaseDependencyFixture({ dependency: deps[0] });
    onTestFinished(() => lease.close(), 30_000);
    expect(lease.config.developmentAgent).toBeUndefined();
    expect(lease.config.multiMachine.leaseSelfHeal.resilientRenew.enabled).toBeUndefined();
    await leaseWindow();
    expect(lease.coordinator.holdsLease()).toBe(true);
    expect(lease.lc.currentEpoch()).toBe(1);
  }, 90_000);

  it.concurrent('records a real HTTP reply after the default 60-second lease window with real timers and unchanged epoch', async ({ expect, onTestFinished }) => {
    const cleanup: Array<() => Promise<void>> = [];
    // Real Boot teardown awaits native watcher closure on macOS.
    onTestFinished(async () => {
      try { for (const close of cleanup.splice(0).reverse()) await close(); } finally { vi.unstubAllGlobals(); }
    }, 30_000);
    const lease = await originLeaseDependencyFixture(); cleanup.push(lease.close);
    expect(lease.config.developmentAgent).toBeUndefined();
    expect(lease.config.multiMachine.leaseSelfHeal.resilientRenew.enabled).toBeUndefined();
    const telegramConfig = { token: '123:lease-lifecycle-fixture', chatId: '-100123', messageOrigin: { display: { enabled: false } } };
    const config = { projectDir: lease.root, stateDir: lease.stateDir, projectName: 'echo', port: 0, authToken: 'fixture-auth',
      messaging: [{ type: 'telegram', enabled: true, config: telegramConfig }] };
    await writeFile(path.join(lease.stateDir, 'config.json'), JSON.stringify(config));
    let lifecycle: OriginSessionLifecycle | undefined;
    const boot = await bootTelegramOrigin({ config: config as never, token: telegramConfig.token, workerUrl: worker,
      noticeOwner: true, holdsLease: () => lease.coordinator.holdsLease(), isSessionLive: () => true,
      attachSessionLifecycle: value => { lifecycle = value; }, listLiveSessions: () => [{ sessionId: 'session', harnessId: 'codex-cli' }],
      diagnoseUnknown: async () => undefined, onNoticeState: () => undefined });
    cleanup.push(() => boot.close());
    const token = await lifecycle!.issue({ sessionId: 'session', harnessId: 'codex-cli', projectDir: lease.root, configuredModel: 'fixture-model' });
    const telegram = new TelegramAdapter(telegramConfig, lease.stateDir, { suppressLifelineAutoCreate: true });
    const app = express(); app.use(express.json());
    app.use((req, res, next) => { if (req.get('Authorization') !== 'Bearer fixture-auth') { res.sendStatus(401); return; } next(); });
    app.use(createRoutes({ state: { getSession: () => undefined }, config, telegramOrigin: boot.runtime, telegram, sessionManager: { clearInjectionTracker: () => undefined } } as never));
    const wire = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 71, chat: { id: -100123 }, message_thread_id: 42 } })));
    vi.stubGlobal('fetch', wire);
    const renew = vi.spyOn(lease.lc, 'renew');
    // This is intentionally real elapsed time: no development flag, synthetic
    // lease, holdsLease stub, short TTL, or manually invoked renewal callback.
    await leaseWindow();
    expect(renew.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(lease.coordinator.holdsLease()).toBe(true); expect(lease.lc.currentEpoch()).toBe(1);
    await request(app).post('/telegram/reply/42').set('Authorization', 'Bearer fixture-auth')
      .set('X-Instar-Origin-Session', token).send({ text: 'The normal startup can still deliver after the initial lease window.' }).expect(200);
    expect(wire).toHaveBeenCalledOnce();
    const rows = (await boot.runtime.store.listOrigins()).records;
    expect(rows).toHaveLength(1); expect(rows[0].operation?.state).toBe('accepted');
  }, 90_000);
});
