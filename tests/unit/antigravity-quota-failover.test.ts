/**
 * Quota-aware placement for Antigravity work, with failover to Claude/Codex
 * (antigravity parity, Helper 4). Both sides of each boundary: an Antigravity
 * account with room is used; one below 20 % five-hour or 15 % weekly remaining
 * fails the work over; N accounts are all candidates; the swap/placement never
 * crosses frameworks.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  ANTIGRAVITY_RELEASE_AFTER_FINISH_MS,
  ANTIGRAVITY_RESERVATION_CAP,
  AntigravityQuotaGate,
  freshestSnapshot,
  geminiReadingFromSnapshot,
  groupReadingFromSnapshot,
  placeAntigravityWork,
  pruneReservations,
  quotaStatePathForHome,
  type AntigravityReservation,
} from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { QuotaAwareScheduler, selectAccount } from '../../src/core/QuotaAwareScheduler.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const iso = (m: number) => new Date(NOW + m * 60_000).toISOString();

/**
 * A page reading: remaining percentages for the Gemini group (null = unknown). Each window
 * resets a full window length from now, so the D41 reserve scaling is 1 (full thresholds).
 */
function agyQuota(fiveRemaining: number | null, weekRemaining: number | null, measuredMin = -10): AccountQuotaSnapshot {
  const w = (rem: number | null, resetMin: number) => rem === null ? { unknown: true as const } : { utilizationPct: 100 - rem, resetsAt: iso(resetMin) };
  return {
    source: 'antigravity-usage-page',
    measuredAt: iso(measuredMin),
    groups: { gemini: { fiveHour: w(fiveRemaining, 300), sevenDay: w(weekRemaining, 7 * 24 * 60) } },
  };
}

function acct(id: string, framework: SubscriptionAccount['framework'], lastQuota: AccountQuotaSnapshot | null, over: Partial<SubscriptionAccount> = {}): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`, provider: framework === 'antigravity-cli' ? 'google' : framework === 'codex-cli' ? 'openai' : 'anthropic',
    framework, configHome: `/homes/${id}`, status: 'active', lastQuota, enrolledAt: iso(-100000), version: 1, ...over,
  } as SubscriptionAccount;
}

describe('geminiReadingFromSnapshot', () => {
  it('reads remaining percentages from the Gemini group, unknown as null', () => {
    expect(geminiReadingFromSnapshot(agyQuota(80, null), NOW)).toEqual({ fiveHourRemainingPct: 80, weeklyRemainingPct: null, measuredAtMs: NOW - 600_000 });
  });
  it('a window whose reset has passed is full again', () => {
    const snap = agyQuota(5, 90);
    (snap.groups!.gemini!.fiveHour as { resetsAt: string }).resetsAt = iso(-1);
    expect(geminiReadingFromSnapshot(snap, NOW)?.fiveHourRemainingPct).toBe(100);
  });
  it('never reads a Claude/Codex shaped snapshot as an Antigravity reading', () => {
    expect(geminiReadingFromSnapshot({ source: 'claude-code-usage-screen', measuredAt: iso(-1), fiveHour: { utilizationPct: 1, resetsAt: iso(10) } }, NOW)).toBeNull();
  });
});

describe('placeAntigravityWork', () => {
  it('uses an Antigravity account with room', () => {
    const r = placeAntigravityWork([acct('agy-1', 'antigravity-cli', agyQuota(80, 90))], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate() });
    expect(r.kind).toBe('antigravity');
  });

  it('fails over below 20 % five-hour or 15 % weekly AFTER the run\'s own estimate (job seed 3 % / 0.75 %)', () => {
    expect(placeAntigravityWork([acct('a', 'antigravity-cli', agyQuota(19, 90))], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate() }))
      .toEqual({ kind: 'fallback', reasons: [{ accountId: 'a', reason: 'quota-reserve' }], earliestRoomAtMs: NOW + 300 * 60_000 });
    expect(placeAntigravityWork([acct('a', 'antigravity-cli', agyQuota(90, 14))], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate() }).kind).toBe('fallback');
    // 22 % − 3 % = 19 % < 20 %: refused; 23 % − 3 % = 20 % and 15.75 % − 0.75 % = 15 %: admitted.
    expect(placeAntigravityWork([acct('a', 'antigravity-cli', agyQuota(22, 90))], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate() }).kind).toBe('fallback');
    expect(placeAntigravityWork([acct('a', 'antigravity-cli', agyQuota(23, 15.75))], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate() }).kind).toBe('antigravity');
  });

  it('considers every Antigravity account (N accounts) and picks the one with most room', () => {
    const r = placeAntigravityWork([
      acct('agy-low', 'antigravity-cli', agyQuota(10, 90)),
      acct('agy-mid', 'antigravity-cli', agyQuota(40, 90)),
      acct('agy-high', 'antigravity-cli', agyQuota(95, 95)),
    ], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate() });
    expect(r.kind === 'antigravity' && r.account.id).toBe('agy-high');
  });

  it('prefers a reading-backed account over an unread one for a session', () => {
    const r = placeAntigravityWork([
      acct('agy-unread', 'antigravity-cli', null),
      acct('agy-read', 'antigravity-cli', agyQuota(50, 50)),
    ], { lane: 'session', nowMs: NOW, gate: new AntigravityQuotaGate() });
    expect(r.kind === 'antigravity' && r.account.id).toBe('agy-read');
  });

  it('never offers a Claude or Codex account as Antigravity, and skips unusable accounts', () => {
    const r = placeAntigravityWork([
      acct('claude-1', 'claude-code', null),
      acct('agy-off', 'antigravity-cli', agyQuota(90, 90), { status: 'needs-reauth' }),
    ], { lane: 'session', nowMs: NOW, gate: new AntigravityQuotaGate() });
    expect(r).toEqual(expect.objectContaining({ kind: 'fallback', reasons: [{ accountId: 'agy-off', reason: 'not-usable:needs-reauth' }] }));
  });

  it('a wall holds; a later PAGE reading with room alone does not lift it (D45); a CLI reading that agrees does', () => {
    let cli: AccountQuotaSnapshot | null = null;
    const gate = new AntigravityQuotaGate({ peerReadings: () => (cli ? [cli] : []) });
    const a = acct('agy-1', 'antigravity-cli', agyQuota(80, 90, -10));
    gate.markWalled('agy-1', NOW + 3_600_000, NOW - 60_000);
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate }).kind).toBe('fallback');
    const later = acct('agy-1', 'antigravity-cli', agyQuota(80, 90, 0));
    expect(placeAntigravityWork([later], { lane: 'job', nowMs: NOW + 1, gate }).kind).toBe('fallback');
    // A CLI reading more than one point away does not clear it ...
    cli = { ...agyQuota(70, 90, 1), source: 'antigravity-cli-usage' };
    expect(placeAntigravityWork([later], { lane: 'job', nowMs: NOW + 90_000, gate }).kind).toBe('fallback');
    // ... one that agrees within a point but carries no identity check does not lift the wall (P10) ...
    cli = { ...agyQuota(80.5, 89.6, 2), source: 'antigravity-cli-usage' };
    expect(placeAntigravityWork([later], { lane: 'job', nowMs: NOW + 180_000, gate }).kind).toBe('fallback');
    // ... one that agrees and passed its identity check does, and the wall lifts early.
    cli = { ...agyQuota(80.5, 89.6, 2), source: 'antigravity-cli-usage', identity: 'agy-1@example.com' } as AccountQuotaSnapshot;
    expect(placeAntigravityWork([later], { lane: 'job', nowMs: NOW + 240_000, gate }).kind).toBe('antigravity');
  });

  it.each(['reviewer', 'job', 'session'] as const)('%s: with no reading every run is admitted as unmeasured (no blind floor)', (lane) => {
    const gate = new AntigravityQuotaGate();
    const a = acct('agy-1', 'antigravity-cli', null);
    for (let i = 0; i < 4; i++) {
      const r = placeAntigravityWork([a], { lane, nowMs: NOW + i * 60_000, gate });
      expect(r.kind === 'antigravity' && r.admission).toEqual({ admit: true, basis: 'unmeasured' });
    }
  });
});

describe('QuotaAwareScheduler.placeAntigravityOrFallback', () => {
  const scheduler = (accounts: SubscriptionAccount[]) => new QuotaAwareScheduler({
    listAccounts: () => accounts,
    refreshFn: async () => true,
  });

  it('places on Antigravity when admitted', () => {
    const agy = acct('agy-1', 'antigravity-cli', agyQuota(80, 90));
    const r = scheduler([agy, acct('claude-1', 'claude-code', null)])
      .placeAntigravityOrFallback({ nowMs: NOW, lane: 'job', gate: new AntigravityQuotaGate() });
    expect(r).toEqual({ framework: 'antigravity-cli', account: agy, failedOver: false, reasons: [], reservationId: expect.any(String) });
  });

  it('fails over to a Claude pool account when the Gemini group is low', () => {
    const claude = acct('claude-1', 'claude-code', null);
    const r = scheduler([acct('agy-1', 'antigravity-cli', agyQuota(10, 90)), claude])
      .placeAntigravityOrFallback({ nowMs: NOW, lane: 'job', gate: new AntigravityQuotaGate() });
    expect(r.framework).toBe('claude-code');
    expect(r.account?.id).toBe('claude-1');
    expect(r.failedOver).toBe(true);
    expect(r.reasons).toEqual([{ accountId: 'agy-1', reason: 'quota-reserve' }]);
  });

  it('honours the fallback order, then the default login when no pool account fits', () => {
    const codex = acct('codex-1', 'codex-cli', null);
    const low = acct('agy-1', 'antigravity-cli', agyQuota(10, 90));
    const viaCodex = scheduler([low, codex]).placeAntigravityOrFallback({
      nowMs: NOW, lane: 'job', gate: new AntigravityQuotaGate(), fallbackOrder: ['codex-cli', 'claude-code'],
    });
    expect(viaCodex.framework).toBe('codex-cli');
    expect(viaCodex.account?.id).toBe('codex-1');
    const viaDefault = scheduler([low]).placeAntigravityOrFallback({ nowMs: NOW, lane: 'job', gate: new AntigravityQuotaGate() });
    expect(viaDefault).toEqual(expect.objectContaining({ framework: 'claude-code', account: null, failedOver: true }));
  });

  it('a fallback order naming antigravity-cli never loops back onto it', () => {
    const r = scheduler([acct('agy-1', 'antigravity-cli', agyQuota(10, 90))]).placeAntigravityOrFallback({
      nowMs: NOW, lane: 'job', gate: new AntigravityQuotaGate(), fallbackOrder: ['antigravity-cli', 'codex-cli'],
    });
    expect(r.framework).toBe('codex-cli');
  });
});

describe('framework-safe selection with Antigravity accounts in the pool', () => {
  it('a Claude placement never returns an Antigravity account, however much room it has', () => {
    const picked = selectAccount([
      acct('agy-1', 'antigravity-cli', agyQuota(100, 100)),
      acct('claude-1', 'claude-code', { measuredAt: iso(-1), fiveHour: { utilizationPct: 80, resetsAt: iso(60) } }),
    ], { nowMs: NOW, framework: 'claude-code' });
    expect(picked?.id).toBe('claude-1');
  });

  it('a swap of an Antigravity session only ever lands on another Antigravity account', async () => {
    const calls: string[] = [];
    const s = new QuotaAwareScheduler({
      listAccounts: () => [
        acct('agy-1', 'antigravity-cli', agyQuota(5, 90)),
        acct('claude-1', 'claude-code', null),
        acct('agy-2', 'antigravity-cli', agyQuota(90, 90)),
      ],
      refreshFn: async (o) => { calls.push(o.accountId); return true; },
      agyTargetAdmitted: () => true, // round 2: the gates admit every target here
    });
    const r = await s.onQuotaPressure({ sessionName: 'agy-session', exhaustedAccountId: 'agy-1', nowMs: NOW });
    expect(r.swapped).toBe(true);
    expect(calls).toEqual(['agy-2']);
  });

  it('with no other Antigravity account the swap refuses rather than crossing frameworks', async () => {
    const calls: string[] = [];
    const s = new QuotaAwareScheduler({
      listAccounts: () => [acct('agy-1', 'antigravity-cli', agyQuota(5, 90)), acct('claude-1', 'claude-code', null)],
      refreshFn: async (o) => { calls.push(o.accountId); return true; },
      agyTargetAdmitted: () => true,
    });
    const r = await s.onQuotaPressure({ sessionName: 'agy-session', exhaustedAccountId: 'agy-1', nowMs: NOW });
    expect(r).toEqual({ swapped: false, toAccountId: null, reason: 'no-eligible-alternate' });
    expect(calls).toEqual([]);
  });
});

describe('reservations (reserve, then admit)', () => {
  it('each admitted run reserves its estimate, so callers on one snapshot stop at the threshold', () => {
    const gate = new AntigravityQuotaGate();
    const a = acct('agy-1', 'antigravity-cli', agyQuota(30, 90)); // 30 − 20 = 10 points of room = 3 jobs at 3 %
    const kinds = Array.from({ length: 5 }, (_, i) => placeAntigravityWork([a], { lane: 'job', nowMs: NOW + i, gate }).kind);
    expect(kinds).toEqual(['antigravity', 'antigravity', 'antigravity', 'fallback', 'fallback']);
    expect(gate.outstanding('agy-1', 'gemini', NOW + 10, null)).toEqual({ fiveHourPct: 9, weeklyPct: 2.25 });
  });

  it('a reading measured after a run finished releases its reservation; one before it does not', () => {
    const gate = new AntigravityQuotaGate();
    const a = acct('agy-1', 'antigravity-cli', agyQuota(30, 90, -10));
    const placed = placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate });
    if (placed.kind !== 'antigravity') throw new Error('expected placement');
    gate.finish('agy-1', placed.reservationId, NOW + 60_000);
    expect(gate.outstanding('agy-1', 'gemini', NOW + 120_000, NOW).fiveHourPct).toBe(3); // reading older than the finish
    // D10: a reading only shortly after the finish may not yet show the run's use: still held.
    expect(gate.outstanding('agy-1', 'gemini', NOW + 120_000, NOW + 90_000).fiveHourPct).toBe(3);
    // A reading measured the D10 lag after the finish releases it.
    const t = NOW + 60_000 + ANTIGRAVITY_RELEASE_AFTER_FINISH_MS;
    expect(gate.outstanding('agy-1', 'gemini', t + 1, t).fiveHourPct).toBe(0);
  });

  it('a reservation expires at admission + deadline (five hours for a session), so a crash cannot hold quota', () => {
    const gate = new AntigravityQuotaGate();
    gate.reserve('agy-1', { lane: 'session' }, NOW);
    gate.reserve('agy-1', { lane: 'job', deadlineMs: 30 * 60_000 }, NOW);
    expect(gate.outstanding('agy-1', 'gemini', NOW + 31 * 60_000, null).fiveHourPct).toBe(2);
    expect(gate.outstanding('agy-1', 'gemini', NOW + 5 * 3_600_000 + 1, null).fiveHourPct).toBe(0);
  });

  it('an explicit release frees the reservation at once', () => {
    const gate = new AntigravityQuotaGate();
    const id = gate.reserve('agy-1', { lane: 'job' }, NOW);
    gate.release('agy-1', id, NOW + 1);
    expect(gate.outstanding('agy-1', 'gemini', NOW + 2, null).fiveHourPct).toBe(0);
  });

  it('pruning drops only released/expired entries (oldest first) and never an outstanding one', () => {
    const mk = (id: string, over: Partial<AntigravityReservation> = {}): AntigravityReservation => ({
      id, lane: 'job', group: 'gemini', fiveHourPct: 1, weeklyPct: 1, admittedAtMs: NOW, expiresAtMs: NOW + 3_600_000, ...over,
    });
    const list = [
      mk('released-old', { releasedAtMs: NOW - 100 }),
      mk('expired', { expiresAtMs: NOW - 50 }),
      mk('released-new', { releasedAtMs: NOW - 10 }),
      mk('live-1'), mk('live-2'),
    ];
    expect(pruneReservations(list, NOW, 3).map((r) => r.id)).toEqual(['released-new', 'live-1', 'live-2']);
    // Over the cap with nothing removable: outstanding ones are all kept.
    expect(pruneReservations([mk('a'), mk('b'), mk('c')], NOW, 2)).toHaveLength(3);
    expect(ANTIGRAVITY_RESERVATION_CAP).toBe(500);
  });

  it('walls and reservations persist in <slot>/quota-state.json (0600) and survive a new gate', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-qstate-'));
    try {
      const home = path.join(dir, 'antigravity-cli-1', 'toolless');
      const file = quotaStatePathForHome(home);
      expect(file).toBe(path.join(dir, 'antigravity-cli-1', 'quota-state.json'));
      const g1 = new AntigravityQuotaGate({ stateFileFor: () => file });
      g1.reserve('agy-1', { lane: 'job' }, NOW);
      g1.markWalled('agy-1', NOW + 3_600_000, NOW, 'claude-gpt');
      expect(fs.statSync(file).mode & 0o777).toBe(0o600);
      const g2 = new AntigravityQuotaGate({ stateFileFor: () => file });
      expect(g2.outstanding('agy-1', 'gemini', NOW + 1, null).fiveHourPct).toBe(3);
      expect(g2.wallUntil('agy-1', NOW + 1, 'claude-gpt')).toBe(NOW + 3_600_000);
      expect(g2.wallUntil('agy-1', NOW + 1, 'gemini')).toBeNull();
      // A lost/corrupt file starts empty (the next reading rebuilds it).
      fs.writeFileSync(file, '{not json');
      expect(new AntigravityQuotaGate({ stateFileFor: () => file }).load('agy-1').reservations).toEqual([]);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/antigravity-quota-failover.test.ts:qstate' });
    }
  });
});

describe('group by model, and readings from any machine', () => {
  const twoGroups = (gemFive: number, cgFive: number): AccountQuotaSnapshot => ({
    source: 'antigravity-usage-page',
    measuredAt: iso(-10),
    groups: {
      gemini: { fiveHour: { utilizationPct: 100 - gemFive, resetsAt: iso(200) }, sevenDay: { utilizationPct: 10, resetsAt: iso(5000) } },
      'claude-gpt': { fiveHour: { utilizationPct: 100 - cgFive, resetsAt: iso(200) }, sevenDay: { utilizationPct: 10, resetsAt: iso(5000) } },
    },
  });

  it('a Claude model run reads the claude-gpt group; a Gemini run the gemini group', () => {
    const a = acct('agy-1', 'antigravity-cli', twoGroups(90, 5));
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate(), model: 'gemini-3-pro' }).kind).toBe('antigravity');
    // The fallback also carries when room is expected (earliestRoomAtMs, D8 notice).
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate(), model: 'claude-sonnet-4-6' }))
      .toMatchObject({ kind: 'fallback', reasons: [{ accountId: 'agy-1', reason: 'quota-reserve' }] });
  });

  it('a wall on one group does not hold the other', () => {
    const gate = new AntigravityQuotaGate();
    gate.markWalled('agy-1', NOW + 3_600_000, NOW, 'claude-gpt');
    const a = acct('agy-1', 'antigravity-cli', null);
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate, model: 'claude-sonnet-4-6' }).kind).toBe('fallback');
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate, model: 'gemini-3-pro' }).kind).toBe('antigravity');
  });

  it('the freshest reading wins, whichever machine measured it', () => {
    const localOld = { ...agyQuota(90, 90, -80) };
    const peerNew = agyQuota(5, 90, -2);
    const gate = new AntigravityQuotaGate({ peerReadings: () => [peerNew] });
    const a = acct('agy-1', 'antigravity-cli', localOld);
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate }).kind).toBe('fallback');
    expect(freshestSnapshot([localOld, peerNew, null])).toBe(peerNew);
  });

  it('a CLI /usage reading counts as a reading', () => {
    const cli: AccountQuotaSnapshot = { ...agyQuota(5, 90), source: 'antigravity-cli-usage' };
    expect(groupReadingFromSnapshot(cli, NOW)?.fiveHourRemainingPct).toBe(5);
    expect(placeAntigravityWork([acct('agy-1', 'antigravity-cli', cli)], { lane: 'job', nowMs: NOW, gate: new AntigravityQuotaGate() }).kind).toBe('fallback');
  });
});
