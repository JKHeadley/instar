/**
 * D-149: the session watchdog could be switched off with the agent's own token alone
 * (POST /watchdog/toggle {enabled:false}), while the same change through PATCH /config
 * (monitoring.watchdog.enabled=false) already needs the owner's approval card.
 *
 * Exercises the real route: a token-only switch-off is refused with the same
 * 'operator-approval-required' answer the settings API gives, the watchdog stays on,
 * and the refusal carries a change that the existing trust request accepts and that
 * the existing guard-off check counts as turning a guard off. Switching on applies at once.
 */
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRoutes, parseTrustChange, type RouteContext } from '../../src/server/routes.js';
import { guardOffRaises } from '../../src/core/TrustRaiseGuard.js';

function fakeWatchdog(initial: boolean) {
  let enabled = initial;
  const calls: boolean[] = [];
  return {
    calls,
    isEnabled: () => enabled,
    setEnabled: (v: boolean) => { calls.push(v); enabled = v; },
    getStatus: () => ({ enabled, sessions: [], interventionHistory: [] }),
  };
}

function appWith(watchdog: ReturnType<typeof fakeWatchdog>): express.Express {
  const ctx = {
    config: {
      projectName: 'test', projectDir: '/tmp', stateDir: '/tmp/.instar', port: 0,
      sessions: {} as any, scheduler: {} as any,
      monitoring: { watchdog: { enabled: true, pollIntervalMs: 30000 } },
    } as any,
    sessionManager: { listRunningSessions: () => [] } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null,
    tokenLedger: null, featureMetricsLedger: null,
    startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return app;
}

describe('POST /watchdog/toggle: switching off needs the owner (D-149)', () => {
  it('refuses a token-only switch-off and leaves the watchdog on', async () => {
    const wd = fakeWatchdog(true);
    const res = await request(appWith(wd)).post('/watchdog/toggle').send({ enabled: false });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('operator-approval-required');
    expect(wd.calls).toEqual([]);
    expect(wd.isEnabled()).toBe(true);
  });

  it('hands back the exact owner request, which the existing approval path accepts as a guard off', async () => {
    const wd = fakeWatchdog(true);
    const res = await request(appWith(wd)).post('/watchdog/toggle').send({ enabled: false });
    const change = parseTrustChange(res.body.change);
    expect(change?.kind).toBe('config-patch');
    const patch = (change as { patch: Record<string, unknown> }).patch;
    // The whole watchdog section is kept, so approving it changes only `enabled`.
    expect(patch).toEqual({ monitoring: { watchdog: { enabled: false, pollIntervalMs: 30000 } } });
    expect(guardOffRaises({ monitoring: { watchdog: { enabled: true, pollIntervalMs: 30000 } } }, patch).length).toBeGreaterThan(0);
  });

  it('switches the watchdog on at once, with no person', async () => {
    const wd = fakeWatchdog(false);
    const res = await request(appWith(wd)).post('/watchdog/toggle').send({ enabled: true });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: true });
    expect(wd.calls).toEqual([true]);
  });

  it('answers an off request for a watchdog that is already off without a refusal', async () => {
    const wd = fakeWatchdog(false);
    const res = await request(appWith(wd)).post('/watchdog/toggle').send({ enabled: false });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: false });
  });
});
