/**
 * Unit — interactive agy sessions are placed through the shared quota gate
 * (lane 'session'): HOME = the placed account's configHome, failover to
 * Claude/Codex when every account is refused, and a quota wall seen in a live
 * pane walls the account for every lane. Account swap IS offered for agy
 * sessions: the conversation's .db is copied into the new HOME, then resumed
 * (verified 2026-12-01; src/core/AgyTopicSessions.ts).
 */
import { describe, it, expect } from 'vitest';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';
import { AntigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { AGY_DEFAULT_HOME_GATE_ID } from '../../src/providers/adapters/antigravity-cli/placement.js';
import { resolveAgyHome } from '../../src/providers/adapters/antigravity-cli/config.js';
import {
  AGY_SESSION_SWAP_SUPPORTED,
  noteAgySessionLog,
  noteAgySessionPane,
  planAgyInteractiveSession,
  releaseAgySessionPlacement,
} from '../../src/providers/adapters/antigravity-cli/transport/agySessionPlacement.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const iso = (m: number) => new Date(NOW + m * 60_000).toISOString();

function agyQuota(fiveRemaining: number, weekRemaining: number): AccountQuotaSnapshot {
  const w = (rem: number, resetMin: number) => ({ utilizationPct: 100 - rem, resetsAt: iso(resetMin) });
  return {
    source: 'antigravity-usage-page',
    measuredAt: iso(-10),
    groups: { gemini: { fiveHour: w(fiveRemaining, 200), sevenDay: w(weekRemaining, 5000) } },
  };
}

function acct(id: string, framework: SubscriptionAccount['framework'], lastQuota: AccountQuotaSnapshot | null): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`,
    provider: framework === 'antigravity-cli' ? 'google' : framework === 'codex-cli' ? 'openai' : 'anthropic',
    framework, configHome: `/homes/${id}`, status: 'active', lastQuota, enrolledAt: iso(-100000), version: 1,
  } as SubscriptionAccount;
}

/** Every test home counts as signed in unless a test says otherwise (D1 work-home check). */
const signedIn = { isWorkHomeSignedIn: () => true };

const launch = {
  bin: '/opt/homebrew/bin/agy',
  cwd: '/tmp/topic',
  realpath: (p: string) => p,
  conversationExists: () => false,
};

describe('planAgyInteractiveSession', () => {
  it('runs on the admitted account with HOME = its configHome', () => {
    const plan = planAgyInteractiveSession({
      accounts: [acct('agy-1', 'antigravity-cli', agyQuota(80, 90)), acct('claude-1', 'claude-code', null)],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate: new AntigravityQuotaGate(),
    });
    expect(plan.kind).toBe('antigravity');
    if (plan.kind !== 'antigravity') return;
    expect(plan.accountId).toBe('agy-1');
    expect(plan.home).toBe('/homes/agy-1');
    expect(plan.launch.env['HOME']).toBe('/homes/agy-1');
  });

  it('picks the account with the most room among N', () => {
    const plan = planAgyInteractiveSession({
      accounts: [acct('agy-a', 'antigravity-cli', agyQuota(30, 90)), acct('agy-b', 'antigravity-cli', agyQuota(95, 95))],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate: new AntigravityQuotaGate(),
    });
    expect(plan.kind === 'antigravity' && plan.accountId).toBe('agy-b');
  });

  it('fails over to Claude when the only account is below the five-hour reserve', () => {
    const plan = planAgyInteractiveSession({
      accounts: [acct('agy-1', 'antigravity-cli', agyQuota(10, 90))],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate: new AntigravityQuotaGate(),
      enabledFrameworks: ['claude-code', 'codex-cli', 'antigravity-cli'],
    });
    expect(plan).toMatchObject({ kind: 'fallback', framework: 'claude-code' });
  });

  it('falls over to Codex when Claude is not enabled', () => {
    const plan = planAgyInteractiveSession({
      accounts: [acct('agy-1', 'antigravity-cli', agyQuota(10, 90))],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate: new AntigravityQuotaGate(),
      enabledFrameworks: ['codex-cli', 'antigravity-cli'],
    });
    expect(plan).toMatchObject({ kind: 'fallback', framework: 'codex-cli' });
  });

  it('no pool row → the default signed-in home (slot 1)', () => {
    const plan = planAgyInteractiveSession({
      accounts: [acct('claude-1', 'claude-code', null)],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate: new AntigravityQuotaGate(),
    });
    expect(plan.kind).toBe('antigravity');
    if (plan.kind !== 'antigravity') return;
    expect(plan.accountId).toBeNull();
    expect(plan.home).toBe(resolveAgyHome('echo', 1));
  });
});

describe('D43: a live session\'s quota wall is read from its own run log, never the pane', () => {
  const wallLog = 'W1202 05:00:01.000000 12345 server.go:88] request failed: status=RESOURCE_EXHAUSTED model out of quota\n';
  const wallPane = [
    '> do the thing',
    '  You have exhausted your quota on this model.',
    '? for shortcuts                       auto · Gemini 4 Neon · high',
  ].join('\n');

  it('a wall line in the run log walls the account, and the next placement fails over', () => {
    const gate = new AntigravityQuotaGate();
    const accounts = [acct('agy-1', 'antigravity-cli', agyQuota(80, 90))];
    expect(noteAgySessionLog({ logText: wallLog, accountId: 'agy-1', nowMs: NOW, gate })).toBe(true);
    expect(gate.wallUntil('agy-1', NOW)).toBe(NOW + 5 * 3_600_000);
    const plan = planAgyInteractiveSession({ accounts, agentId: 'echo', nowMs: NOW + 60_000, launch, isWorkHomeSignedIn: () => true, gate });
    expect(plan.kind).toBe('fallback');
  });

  it('the model ECHOING the wall string (in the pane, or as raw text) sets no wall', () => {
    const gate = new AntigravityQuotaGate();
    expect(noteAgySessionPane({ paneText: wallPane, accountId: 'agy-1', nowMs: NOW, gate })).toBe(false);
    // Raw text (no agy diagnostic prefix) in the log is not agy's own wall either.
    const echoed = 'You have exhausted your quota on this model.\n  RESOURCE_EXHAUSTED\n';
    expect(noteAgySessionLog({ logText: echoed, accountId: 'agy-1', nowMs: NOW, gate })).toBe(false);
    expect(gate.wallUntil('agy-1', NOW)).toBeNull();
  });

  it('walls the default-home key when there was no pool row', () => {
    const gate = new AntigravityQuotaGate();
    noteAgySessionLog({ logText: wallLog, accountId: null, nowMs: NOW, gate });
    expect(gate.wallUntil(AGY_DEFAULT_HOME_GATE_ID, NOW)).not.toBeNull();
  });

  it('a wall under a Claude/GPT model walls that group, not Gemini', () => {
    const gate = new AntigravityQuotaGate();
    expect(noteAgySessionLog({ logText: wallLog, accountId: 'agy-1', nowMs: NOW, gate, model: 'claude-opus-4-6' })).toBe(true);
    expect(gate.wallUntil('agy-1', NOW, 'claude-gpt')).not.toBeNull();
    expect(gate.wallUntil('agy-1', NOW, 'gemini')).toBeNull();
  });
});

describe('swap', () => {
  it('is offered for agy sessions (the conversation .db is copied, then resumed)', () => {
    expect(AGY_SESSION_SWAP_SUPPORTED).toBe(true);
  });
});

describe('quota reservations (Helper 4 gate contract)', () => {
  it('a placed session writes a reservation on the model\'s group and returns its id', () => {
    const gate = new AntigravityQuotaGate();
    const plan = planAgyInteractiveSession({
      accounts: [acct('agy-1', 'antigravity-cli', agyQuota(80, 90))],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate, model: 'claude-sonnet-4-6',
    });
    expect(plan.kind).toBe('antigravity');
    if (plan.kind !== 'antigravity') return;
    expect(plan.reservationId).toBeTruthy();
    const r = gate.load('agy-1').reservations.find((x) => x.id === plan.reservationId);
    expect(r?.group).toBe('claude-gpt');
    // D47: without the owner-inbound confirmation the lane is 'job' (no reserve).
    expect(r?.lane).toBe('job');
  });

  it('D47: lane session only when the caller confirms an owner topic message', () => {
    const gate = new AntigravityQuotaGate();
    const plan = planAgyInteractiveSession({
      accounts: [acct('agy-1', 'antigravity-cli', agyQuota(80, 90))],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate, lane: 'session',
    });
    if (plan.kind !== 'antigravity') throw new Error('expected placement');
    expect(gate.load('agy-1').reservations.find((x) => x.id === plan.reservationId)?.lane).toBe('session');
  });

  it('a session that never started gives the reservation back', () => {
    const gate = new AntigravityQuotaGate();
    const plan = planAgyInteractiveSession({
      accounts: [acct('agy-1', 'antigravity-cli', agyQuota(80, 90))],
      agentId: 'echo', nowMs: NOW, launch, ...signedIn, gate,
    });
    if (plan.kind !== 'antigravity') throw new Error('expected placement');
    releaseAgySessionPlacement(gate, plan.accountId, plan.reservationId, NOW + 1000);
    expect(gate.load('agy-1').reservations.find((x) => x.id === plan.reservationId)?.releasedAtMs).toBe(NOW + 1000);
    // No pool row / no reservation: a no-op, never a throw.
    expect(() => releaseAgySessionPlacement(gate, null, null, NOW)).not.toThrow();
  });


});
