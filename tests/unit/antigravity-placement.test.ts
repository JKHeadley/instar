/**
 * Unit — decideAgyPlacement / wallAgyAccount / finishAgyPlacement: the glue
 * between Helper 4's quota-aware placement and the job runner + reviewer door.
 */

import { describe, it, expect } from 'vitest';
import {
  AGY_DEFAULT_HOME_GATE_ID,
  decideAgyPlacement,
  finishAgyPlacement,
  makeAgyFallbackReady,
  renewAgyPlacement,
  resolveAgyFallback,
  wallAgyAccount,
} from '../../src/providers/adapters/antigravity-cli/placement.js';
import { AntigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const NOW = 1_800_000_000_000;
const agy = (id: string, home = `/slots/${id}/toolless`): SubscriptionAccount => ({
  id, nickname: id, email: `${id}@example.com`, provider: 'google', framework: 'antigravity-cli',
  configHome: home, status: 'active', enrolledAt: '2026-12-01T00:00:00Z',
} as unknown as SubscriptionAccount);
const claude = { ...agy('c1'), framework: 'claude-code' } as SubscriptionAccount;
const ready = () => true;

describe('decideAgyPlacement', () => {
  it('an admitted pool account: HOME = its configHome, with its reservation', () => {
    const gate = new AntigravityQuotaGate();
    const d = decideAgyPlacement({ accounts: [claude, agy('a1')], lane: 'job', nowMs: NOW, gate, model: 'gemini-4-neon-high', deadlineMs: 600_000 });
    expect(d).toMatchObject({ kind: 'antigravity', configHome: '/slots/a1/toolless', accountId: 'a1', basis: 'unmeasured' });
    if (d.kind !== 'antigravity') return;
    expect(d.reservationId).toBeTruthy();
    expect(gate.load('a1').reservations).toHaveLength(1);
  });

  it('every account walled → fallback to the first ENABLED fallback framework', () => {
    const gate = new AntigravityQuotaGate();
    wallAgyAccount(gate, 'a1', NOW, NOW + 3_600_000);
    expect(decideAgyPlacement({ accounts: [agy('a1')], lane: 'job', nowMs: NOW, gate, enabledFrameworks: ['antigravity-cli', 'codex-cli'], fallbackReady: ready }))
      .toMatchObject({ kind: 'fallback', framework: 'codex-cli', earliestRoomAtMs: NOW + 3_600_000 });
    expect(decideAgyPlacement({ accounts: [agy('a1')], lane: 'job', nowMs: NOW, gate, enabledFrameworks: ['antigravity-cli', 'claude-code', 'codex-cli'], fallbackReady: ready }))
      .toMatchObject({ kind: 'fallback', framework: 'claude-code' });
  });

  it('no enabled fallback → fallback with framework null (the runner refuses by name)', () => {
    const gate = new AntigravityQuotaGate();
    wallAgyAccount(gate, 'a1', NOW, NOW + 3_600_000);
    expect(decideAgyPlacement({ accounts: [agy('a1')], lane: 'job', nowMs: NOW, gate, enabledFrameworks: ['antigravity-cli'] }))
      .toMatchObject({ kind: 'fallback', framework: null });
  });

  it('no antigravity pool row → the default signed-in home, walled through the synthetic id', () => {
    const gate = new AntigravityQuotaGate();
    expect(decideAgyPlacement({ accounts: [claude], lane: 'job', nowMs: NOW, gate }))
      .toMatchObject({ kind: 'antigravity', configHome: null, accountId: null, reservationId: null });
    wallAgyAccount(gate, null, NOW, NOW + 60_000);
    expect(gate.wallUntil(AGY_DEFAULT_HOME_GATE_ID, NOW)).toBe(NOW + 60_000);
    expect(decideAgyPlacement({ accounts: [claude], lane: 'job', nowMs: NOW, gate, enabledFrameworks: ['claude-code'], fallbackReady: ready }))
      .toMatchObject({ kind: 'fallback', framework: 'claude-code', earliestRoomAtMs: NOW + 60_000 });
  });

  it('a wall without a reset defaults to five hours; a Claude/GPT wall lands in its own group', () => {
    const gate = new AntigravityQuotaGate();
    wallAgyAccount(gate, 'a1', NOW);
    expect(gate.wallUntil('a1', NOW)).toBe(NOW + 5 * 3_600_000);
    wallAgyAccount(gate, 'a2', NOW, NOW + 1000, 'claude-gpt');
    expect(gate.wallUntil('a2', NOW)).toBeNull();
    expect(gate.wallUntil('a2', NOW, 'claude-gpt')).toBe(NOW + 1000);
  });
});

describe('finishAgyPlacement', () => {
  it('marks the reservation finished; a missing id is a no-op', () => {
    const gate = new AntigravityQuotaGate();
    const d = decideAgyPlacement({ accounts: [agy('a1')], lane: 'reviewer', nowMs: NOW, gate });
    if (d.kind !== 'antigravity') throw new Error('expected placement');
    finishAgyPlacement(gate, d.accountId, d.reservationId, NOW + 5000);
    expect(gate.load('a1').reservations[0]!.finishedAtMs).toBe(NOW + 5000);
    expect(() => finishAgyPlacement(gate, null, null, NOW)).not.toThrow();
  });
});

describe('D8: a fallback is only an EXPLICITLY enabled framework that is installed and signed in', () => {
  it('absent or empty enabledFrameworks → no fallback, never an implied Claude', () => {
    expect(resolveAgyFallback({ fallbackReady: ready })).toBeNull();
    expect(resolveAgyFallback({ enabledFrameworks: [], fallbackReady: ready })).toBeNull();
  });
  it('listed but not ready (or no readiness check) → no fallback; listed and ready → it', () => {
    expect(resolveAgyFallback({ enabledFrameworks: ['antigravity-cli', 'claude-code'] })).toBeNull();
    expect(resolveAgyFallback({ enabledFrameworks: ['antigravity-cli', 'claude-code'], fallbackReady: () => false })).toBeNull();
    expect(resolveAgyFallback({ enabledFrameworks: ['antigravity-cli', 'claude-code', 'codex-cli'], fallbackReady: (f) => f === 'codex-cli' })).toBe('codex-cli');
    expect(resolveAgyFallback({ enabledFrameworks: ['claude-code'], fallbackReady: () => { throw new Error('x'); } })).toBeNull();
  });
  it('with no fallback a job is admitted below the reserve, down to the wall (untilWall)', () => {
    const low = { ...agy('a1'), lastQuota: {
      source: 'antigravity-usage-page', measuredAt: new Date(NOW - 600_000).toISOString(),
      groups: { gemini: { fiveHour: { utilizationPct: 90, resetsAt: new Date(NOW + 5 * 3_600_000).toISOString() }, sevenDay: { utilizationPct: 10, resetsAt: new Date(NOW + 7 * 86_400_000).toISOString() } } },
    } } as SubscriptionAccount;
    expect(decideAgyPlacement({ accounts: [low], lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate(), enabledFrameworks: ['antigravity-cli'] }))
      .toMatchObject({ kind: 'antigravity', accountId: 'a1', untilWall: true });
    expect(decideAgyPlacement({ accounts: [low], lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate(), enabledFrameworks: ['antigravity-cli', 'codex-cli'], fallbackReady: ready }))
      .toMatchObject({ kind: 'fallback', framework: 'codex-cli' });
  });
});

describe('makeAgyFallbackReady', () => {
  const codexRow = { ...agy('x1'), framework: 'codex-cli' } as SubscriptionAccount;
  it('installed AND (a usable pool account OR the default login); cached', () => {
    let t = 0;
    let login = false;
    const r = makeAgyFallbackReady({ binaryPath: (f) => (f === 'codex-cli' ? '/bin/codex' : null), accounts: () => [], defaultLoginPresent: () => login, now: () => t, cacheMs: 1000 });
    expect(r('claude-code')).toBe(false);
    expect(r('codex-cli')).toBe(false);
    login = true;
    expect(r('codex-cli')).toBe(false); // cached
    t = 2000;
    expect(r('codex-cli')).toBe(true);
    const viaPool = makeAgyFallbackReady({ binaryPath: () => '/bin/codex', accounts: () => [codexRow], defaultLoginPresent: () => false });
    expect(viaPool('codex-cli')).toBe(true);
  });
});

describe('renewAgyPlacement', () => {
  it('renews a live session reservation; missing ids are false', () => {
    const gate = new AntigravityQuotaGate();
    const d = decideAgyPlacement({ accounts: [agy('a1')], lane: 'session', nowMs: NOW, gate });
    if (d.kind !== 'antigravity') throw new Error('expected placement');
    expect(renewAgyPlacement(gate, d.accountId, d.reservationId, NOW + 3_600_000)).toBe(true);
    expect(renewAgyPlacement(gate, null, d.reservationId, NOW)).toBe(false);
  });
});
