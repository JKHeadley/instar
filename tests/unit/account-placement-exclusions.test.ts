/**
 * Account placement exclusions — unit tier.
 *
 * The operator's record (<stateDir>/state/account-placement-exclusions.json) lists accounts this
 * agent must not place sessions on. One reader (accountPlacementExclusions.ts) feeds every
 * automatic chooser. Covers the reader (absent, unreadable, expired, malformed, unsourced, other
 * scopes) and, per chooser, that an excluded account is never chosen while an eligible one still
 * is: selectAccount (plain + window-aware), QuotaAwareScheduler (new placement, reactive swap,
 * proactive revalidation), UsageWallRescue (spawnAccount, codexSpawnAccount),
 * ProactiveSwapMonitor (legacy, braked, default-slot repoint), the pool-aware throttle, manual
 * balance, the failed-resume restore (never an exclusion check: it returns the session to its own
 * account), and source checks on the server, Antigravity and manual-balance wiring.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  readPlacementExclusions,
  createPlacementExclusionGate,
  placementExclusionsPath,
  parsePlacementExpiry,
} from '../../src/core/accountPlacementExclusions.js';
import { selectAccount, selectAccountKeeping, poolHeadroom, QuotaAwareScheduler, RESUME_FAILED_RESTORED_OLD_ACCOUNT } from '../../src/core/QuotaAwareScheduler.js';
import { UsageWallRescue, type WallRescueConfigView } from '../../src/core/UsageWallRescue.js';
import { ProactiveSwapMonitor, type ProactiveSwapSession } from '../../src/core/ProactiveSwapMonitor.js';
import { SwapAntiThrashEngine, resolveAntiThrashKnobs, retentionBoundMs } from '../../src/core/SwapAntiThrash.js';
import { SwapLedger, MANUAL_SWAP_REFUSAL_REASONS } from '../../src/core/SwapLedger.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { decidePass, type AccountState, type SlotState } from '../../src/core/CredentialRebalancerPolicy.js';
import { QuotaTracker } from '../../src/monitoring/QuotaTracker.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const SOURCE = { by: 'Chief of Staff', messageId: 'm-1', quote: 'keep it out of new placements' };

function acct(id: string, util: number, framework: 'claude-code' | 'codex-cli' = 'claude-code', resetsAt = '2026-12-22T00:00:00Z'): SubscriptionAccount {
  return {
    id,
    nickname: id,
    email: `${id}@example.com`,
    provider: framework === 'codex-cli' ? 'openai' : 'anthropic',
    framework,
    configHome: framework === 'codex-cli' ? `/h/.codex-${id}` : `/h/.claude-${id}`,
    status: 'active',
    lastQuota: { measuredAt: new Date(NOW - 60_000).toISOString(), windowsListed: ['sevenDay'], sevenDay: { utilizationPct: util, resetsAt }, source: 'oauth-usage-endpoint-fallback' } as SubscriptionAccount['lastQuota'],
    enrolledAt: '2026-12-01T00:00:00Z',
    version: 1,
  } as SubscriptionAccount;
}

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'placement-excl-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/account-placement-exclusions.test.ts:cleanup' });
});

function writeRecord(content: unknown): void {
  fs.writeFileSync(placementExclusionsPath(dir), typeof content === 'string' ? content : JSON.stringify(content));
}
const entry = (accountId: string, over: Record<string, unknown> = {}) => ({
  accountId, scope: 'echo-session-placement', source: SOURCE, expires: '2026-12-21T23:38:04Z', ...over,
});
const gate = () => createPlacementExclusionGate(dir, { now: () => NOW });

describe('the shared reader', () => {
  it('absent file: no exclusions, state absent', () => {
    const r = readPlacementExclusions(dir, NOW);
    expect(r.state).toBe('absent');
    expect(r.excluded.size).toBe(0);
    expect(gate()('anything')).toBe(false);
  });

  it('honours a sourced, unexpired placement entry; a standing entry (expires null) too', () => {
    writeRecord({ entries: [entry('codex-amrch'), entry('standing', { expires: null })] });
    const r = readPlacementExclusions(dir, NOW);
    expect(r.state).toBe('ok');
    expect([...r.excluded].sort()).toEqual(['codex-amrch', 'standing']);
  });

  it('ignores an expired entry', () => {
    writeRecord({ entries: [entry('old', { expires: '2026-12-16T02:00:00Z' })] });
    expect(readPlacementExclusions(dir, NOW).excluded.has('old')).toBe(false);
    expect(gate()('old')).toBe(false);
  });

  it('counts and ignores malformed entries (not an object, blank id)', () => {
    writeRecord({ entries: [null, 'x', entry(''), entry('good')] });
    const r = readPlacementExclusions(dir, NOW);
    expect(r.state).toBe('ok');
    expect(r.malformed).toBe(3);
    expect([...r.excluded]).toEqual(['good']);
  });

  it('an unparseable expiry is honoured as standing (a typo never reopens the account)', () => {
    writeRecord({ entries: [entry('bad-date', { expires: '2026-12-21 23:38 PT' }), entry('num', { expires: 5 })] });
    const r = readPlacementExclusions(dir, NOW);
    expect(r.badExpiry).toBe(2);
    expect([...r.excluded].sort()).toEqual(['bad-date', 'num']);
    expect(gate()('bad-date')).toBe(true);
  });

  it('does not honour an entry without a complete source (counted as unsourced)', () => {
    writeRecord({ entries: [entry('nosrc', { source: { by: 'x', messageId: 'm' } }), entry('nosrc2', { source: null })] });
    const r = readPlacementExclusions(dir, NOW);
    expect(r.unsourced).toBe(2);
    expect(r.excluded.size).toBe(0);
  });

  it('skips other scopes (they belong to other tools)', () => {
    writeRecord({ entries: [entry('helper', { scope: 'new-helper-lanes' }), entry('generic', { scope: 'session-placement' })] });
    expect([...readPlacementExclusions(dir, NOW).excluded]).toEqual(['generic']);
  });

  it('unreadable with no good read yet (not JSON, or no entries array): the gate excludes every account', () => {
    writeRecord('{ not json');
    expect(readPlacementExclusions(dir, NOW).state).toBe('unreadable');
    expect(gate()('any-account')).toBe(true);
    writeRecord({ purpose: 'x' });
    expect(readPlacementExclusions(dir, NOW).state).toBe('unreadable');
    expect(gate()('any-account')).toBe(true);
  });

  it('unreadable after a good read: the last good read keeps applying (a torn write never reopens or funnels)', () => {
    const states: Array<{ state: string; usingLastGood: boolean }> = [];
    const g = createPlacementExclusionGate(dir, { now: () => NOW, onState: (r) => states.push({ state: r.state, usingLastGood: r.usingLastGood }) });
    writeRecord({ entries: [entry('a')] });
    expect(g('a')).toBe(true);
    writeRecord('{ "entries": [ {"accountId": "a"'); // a write caught half-way
    expect(g('a')).toBe(true);
    expect(g('b')).toBe(false);
    expect(g.current().usingLastGood).toBe(true);
    expect(states).toEqual([{ state: 'ok', usingLastGood: false }, { state: 'unreadable', usingLastGood: true }]);
    // The operator removing the file clears the memory: nothing excluded.
    SafeFsExecutor.safeUnlinkSync(placementExclusionsPath(dir), { operation: 'tests/unit/account-placement-exclusions.test.ts:remove-record' });
    expect(g('a')).toBe(false);
    writeRecord('garbage');
    expect(g('b')).toBe(true);
  });

  it('a login twin (same email, another pool id) of a listed account is excluded too', () => {
    writeRecord({ entries: [entry('slot-a')] });
    const twin = { ...acct('slot-b', 10), email: 'SLOT-A@example.com ' } as SubscriptionAccount;
    const g = createPlacementExclusionGate(dir, { now: () => NOW, accounts: () => [acct('slot-a', 10), twin, acct('other', 10)] });
    expect(g('slot-b')).toBe(true);
    expect(g('other')).toBe(false);
  });

  it('the same email on another provider is a different login, not a twin; a throwing account list fails closed', () => {
    writeRecord({ entries: [entry('claude-a')] });
    const codexSameEmail = { ...acct('codex-a', 10, 'codex-cli'), email: 'claude-a@example.com' } as SubscriptionAccount;
    const g = createPlacementExclusionGate(dir, { now: () => NOW, accounts: () => [acct('claude-a', 10), codexSameEmail] });
    expect(g('codex-a')).toBe(false);
    expect(g('claude-a')).toBe(true);
    const broken = createPlacementExclusionGate(dir, { now: () => NOW, accounts: () => { throw new Error('pool unreadable'); } });
    expect(broken('codex-a')).toBe(true);
  });

  it('an operator edit takes effect on the next call; onState hears each change once', () => {
    const states: string[] = [];
    const g = createPlacementExclusionGate(dir, { now: () => NOW, onState: (r) => states.push(r.state) });
    expect(g('a')).toBe(false);
    expect(g('a')).toBe(false);
    writeRecord({ entries: [entry('a')] });
    expect(g('a')).toBe(true);
    expect(states).toEqual(['absent', 'ok']);
  });

  it('expiry: only a full ISO-8601 timestamp with a real calendar date is read; anything else stays standing', () => {
    // Date.parse alone reads "12-21" as 21 Dec 2001 and rolls 30 Feb to 2 March: both would LIFT the entry.
    for (const bad of ['12-21', '2026-02-30T23:00:00Z']) {
      writeRecord({ entries: [entry('typo', { expires: bad })] });
      const r = readPlacementExclusions(dir, NOW);
      expect(r.badExpiry, bad).toBe(1);
      expect(r.excluded.has('typo'), bad).toBe(true);
      expect(gate()('typo'), bad).toBe(true);
    }
    expect(parsePlacementExpiry('2026-12-21T15:38:04-08:00')).toBe(Date.parse('2026-12-21T23:38:04Z'));
    expect(parsePlacementExpiry('2026-12-21T23:38:04.250Z')).toBe(Date.parse('2026-12-21T23:38:04.250Z'));
    expect(parsePlacementExpiry('2028-02-29T00:00:00Z')).toBe(Date.parse('2028-02-29T00:00:00Z'));
    for (const bad of ['2027-02-29T00:00:00Z', '2026-12-21', '2026-12-21T23:38Z', '2026-12-21T23:38:04', '2026-13-01T00:00:00Z', '2026-12-21T24:00:00Z', '2026-12-21T23:38:04+25:00'])
      expect(parsePlacementExpiry(bad), bad).toBeNaN();
  });

  it('expiry relative to now: exactly now is lifted, a future time is standing, a past valid time is lifted', () => {
    const at = (iso: string) => { writeRecord({ entries: [entry('x', { expires: iso })] }); return readPlacementExclusions(dir, NOW); };
    const exactlyNow = at(new Date(NOW).toISOString());
    expect(exactlyNow.excluded.has('x')).toBe(false); // the rule is end <= now: lifted
    expect(exactlyNow.badExpiry).toBe(0);
    const offsetFuture = at('2026-12-20T04:00:01-08:00'); // 12:00:01Z, one second after now
    expect(offsetFuture.excluded.has('x')).toBe(true);
    expect(offsetFuture.badExpiry).toBe(0);
    const past = at('2026-12-20T03:59:59-08:00'); // 11:59:59Z
    expect(past.excluded.has('x')).toBe(false);
    expect(past.badExpiry).toBe(0);
  });

  it('a record whose text looks like a parser position still reports only the fixed reason (Ops case)', () => {
    const tricky = '{"x":position 12345}';
    expect(() => JSON.parse(tricky)).toThrow('12345'); // precondition: the parser echoes the digits
    for (const withLastGood of [false, true]) {
      const states: string[] = [];
      const g = createPlacementExclusionGate(dir, { now: () => NOW, onState: (r) => states.push(JSON.stringify({ ...r, excluded: [...r.excluded] })) });
      if (withLastGood) { writeRecord({ entries: [entry('a')] }); expect(g('a')).toBe(true); }
      writeRecord(tricky);
      g('a');
      const s = g.current();
      expect(s.state).toBe('unreadable');
      expect(s.usingLastGood).toBe(withLastGood);
      expect(s.error).toBe('parse-error');
      expect(readPlacementExclusions(dir, NOW).error).toBe('parse-error');
      for (const st of states) expect(st).not.toContain('12345');
    }
  });

  it('a parse failure reports a fixed reason: record text never reaches onState, a log line or the degradation report', () => {
    const MARKER = 'QX7K9'; // short: the parser echoes about 10 characters each side of the error
    const broken = `{ "entries": [ ${MARKER} ] }`;
    // Precondition: the parser's own message echoes the record text next to the error.
    expect(() => JSON.parse(broken)).toThrow(MARKER);
    const logged: string[] = [];
    const spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((k) =>
      vi.spyOn(console, k).mockImplementation((...args: unknown[]) => { logged.push(args.map(String).join(' ')); }));
    try {
      for (const withLastGood of [false, true]) {
        const states: string[] = [];
        const g = createPlacementExclusionGate(dir, { now: () => NOW, onState: (r) => states.push(JSON.stringify({ ...r, excluded: [...r.excluded] })) });
        if (withLastGood) { writeRecord({ entries: [entry('a')] }); expect(g('a')).toBe(true); }
        writeRecord(broken); // both the first read and the one re-read see it
        expect(g('a')).toBe(true);
        const s = g.current();
        expect(s.state).toBe('unreadable');
        expect(s.usingLastGood).toBe(withLastGood);
        expect(s.error).toBe('parse-error');
        expect(readPlacementExclusions(dir, NOW).error).toBe('parse-error');
        expect(states.length).toBeGreaterThan(0);
        for (const st of states) expect(st).not.toContain(MARKER);
      }
      expect(logged.join('\n')).not.toContain(MARKER);
    } finally {
      for (const sp of spies) sp.mockRestore();
    }
    // The production onState (server.ts) builds its log line and degradation report only from these fields,
    // so the fixed reason above is all of the record that can reach them.
    const src = fs.readFileSync('src/commands/server.ts', 'utf8');
    const start = src.indexOf('const placementExcluded = createPlacementExclusionGate(config.stateDir, {');
    const block = src.slice(start, src.indexOf('const accountSwitcher = new AccountSwitcher()', start));
    expect(start).toBeGreaterThan(0);
    const fields = new Set([...block.matchAll(/\br\.([A-Za-z]+)/g)].map((m) => m[1]));
    expect([...fields].sort()).toEqual(['badExpiry', 'error', 'excluded', 'handsOff', 'malformed', 'state', 'unsourced', 'usingLastGood']);
  });

  it('maps email-only choices by provider, keeping the last good expiry during a bad edit', () => {
    let now = NOW;
    const g = createPlacementExclusionGate(dir, { now: () => now, accounts: () => [
      { id: 'a', provider: 'anthropic', email: ' Held@Example.test ' },
      { id: 'b', provider: 'openai', email: 'held@example.test' },
    ] });
    const held = () => g.excludesLogin('anthropic', 'held@example.test');
    expect(held()).toBe(false);
    writeRecord('{');
    expect(held()).toBe(true);
    writeRecord({ entries: [entry('a', { expires: new Date(now + 1).toISOString() })] });
    expect(held()).toBe(true);
    expect(g.excludesLogin('openai', 'held@example.test')).toBe(false);
    expect(g.excludesLogin('anthropic', 'other@example.test')).toBe(false);
    writeRecord('{');
    expect(held()).toBe(true);
    now++;
    expect(held()).toBe(false);
  });

  it('warns once per unknown id until mapping or expiry releases other logins', () => {
    let now = NOW;
    const rows = [{ id: 'a', provider: 'anthropic', email: 'a@example.test' }];
    const gate = createPlacementExclusionGate(dir, { accounts: () => rows, now: () => now });
    const held = () => gate.excludesLogin('anthropic', 'a@example.test');
    writeRecord({ entries: [entry('missing', { expires: new Date(now + 1).toISOString() })] });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(held()).toBe(true);
      expect(gate('a')).toBe(false);
      expect(held()).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/missing.*maps to a login.*exclusion ends/));
      rows.push({ id: 'missing', provider: 'anthropic', email: 'held@example.test' });
      expect(held()).toBe(false);
      expect(gate.excludesLogin('anthropic', 'held@example.test')).toBe(true);
      rows.pop();
      expect(held()).toBe(true);
      expect(warn).toHaveBeenCalledTimes(2);
      now++;
      expect(held()).toBe(false);
    } finally { warn.mockRestore(); }
  });

  it('holds email choices until listed ids can be mapped, including during startup', () => {
    let ready = false;
    const g = createPlacementExclusionGate(dir, { accounts: () => {
      if (!ready) throw new Error('starting');
      return [{ id: 'a', provider: 'anthropic', email: 'a@example.test' }];
    } });
    const held = () => g.excludesLogin('anthropic', 'other@example.test');
    expect(held()).toBe(false);
    writeRecord({ entries: [entry('a', { expires: null })] });
    expect(held()).toBe(true);
    ready = true;
    expect(held()).toBe(false);
    writeRecord({ entries: [entry('unknown', { expires: null })] });
    expect(held()).toBe(true);
    expect(g('a')).toBe(false);
    writeRecord({ entries: [] });
    expect(held()).toBe(false);
  });

  it('no stateDir: a gate that excludes nothing', () => {
    expect(createPlacementExclusionGate(undefined)('a')).toBe(false);
  });
});

describe('selectAccount', () => {
  const accounts = () => [acct('excluded', 10), acct('other', 40)];
  for (const windowAware of [false, true]) {
    it(`never picks an excluded account (windowAware=${windowAware})`, () => {
      writeRecord({ entries: [entry('excluded')] });
      const opts = { nowMs: NOW, framework: 'claude-code' as const, windowAware, placementExcluded: gate() };
      expect(selectAccount(accounts(), opts)?.id).toBe('other');
      expect(selectAccount([acct('excluded', 10)], opts)).toBeNull();
    });
  }
  it('the pool-aware throttle agrees with placement: an excluded account\'s room is not headroom', () => {
    writeRecord({ entries: [entry('excluded')] });
    const accounts = [acct('hot', 97), acct('excluded', 5)];
    for (const windowAware of [false, true]) {
      const opts = { nowMs: NOW, framework: 'claude-code' as const, windowAware, placementExcluded: gate() };
      expect(selectAccount(accounts, opts)).toBeNull();
      expect(poolHeadroom(accounts, opts)).toMatchObject({ placeable: false, excludedOnly: true });
      expect(poolHeadroom(accounts, { nowMs: NOW, framework: 'claude-code' as const, windowAware }).placeable).toBe(true);
    }
  });
  it('the throttle refuses non-critical work naming the record, and admits critical work', () => {
    writeRecord({ entries: [entry('excluded')] });
    const accounts = [acct('hot', 97), acct('excluded', 5)];
    const tracker = new QuotaTracker({ quotaFile: path.join(dir, 'quota.json'), thresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } });
    tracker.setPoolQuotaProvider(() => poolHeadroom(accounts, { nowMs: NOW, framework: 'claude-code', placementExcluded: gate() }));
    const low = tracker.shouldSpawnSession('low');
    expect(low.allowed).toBe(false);
    expect(low.reason).toContain('placement exclusion record');
    expect(tracker.shouldSpawnSession('critical').allowed).toBe(true);
  });
  it('absent record and expired entry change nothing', () => {
    expect(selectAccount(accounts(), { nowMs: NOW, placementExcluded: gate() })?.id).toBe('excluded');
    writeRecord({ entries: [entry('excluded', { expires: '2026-12-01T00:00:00Z' })] });
    expect(selectAccount(accounts(), { nowMs: NOW, placementExcluded: gate() })?.id).toBe('excluded');
  });
});

describe('QuotaAwareScheduler', () => {
  it('placeNewSession and the reactive swap skip an excluded account', async () => {
    writeRecord({ entries: [entry('excluded')] });
    const accounts = [acct('hot', 96), acct('excluded', 5), acct('other', 50)];
    const refreshed: Array<{ accountId?: string }> = [];
    const sched = new QuotaAwareScheduler({
      listAccounts: () => accounts,
      refreshFn: async (o) => { refreshed.push(o); return true; },
      placementExcluded: gate(),
    });
    expect(sched.placeNewSession(NOW, 'claude-code')?.id).toBe('other');
    const r = await sched.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'hot', nowMs: NOW });
    expect(r).toMatchObject({ swapped: true, toAccountId: 'other' });
    expect(refreshed[0].accountId).toBe('other');
  });

  it('the reactive swap leaves the session when the only alternate is excluded', async () => {
    writeRecord({ entries: [entry('excluded')] });
    const sched = new QuotaAwareScheduler({
      listAccounts: () => [acct('hot', 96), acct('excluded', 5)],
      refreshFn: async () => true,
      placementExcluded: gate(),
    });
    expect(await sched.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'hot', nowMs: NOW }))
      .toEqual({ swapped: false, toAccountId: null, reason: 'no-eligible-alternate' });
  });

  it('an unreadable record: no automatic move at all', async () => {
    writeRecord('garbage');
    const refreshFn = vi.fn(async () => true);
    const sched = new QuotaAwareScheduler({ listAccounts: () => [acct('hot', 96), acct('cool', 5)], refreshFn, placementExcluded: gate() });
    expect((await sched.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'hot', nowMs: NOW })).swapped).toBe(false);
    expect(refreshFn).not.toHaveBeenCalled();
  });

  it('a proactive target that is excluded is refused at execute time', async () => {
    writeRecord({ entries: [entry('excluded')] });
    const refreshFn = vi.fn(async () => true);
    const sched = new QuotaAwareScheduler({ listAccounts: () => [acct('hot', 85), acct('excluded', 5)], refreshFn, placementExcluded: gate() });
    expect(await sched.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'hot', nowMs: NOW, targetAccountId: 'excluded' }))
      .toEqual({ swapped: false, toAccountId: 'excluded', reason: 'target-placement-excluded' });
    expect(refreshFn).not.toHaveBeenCalled();
  });
});

describe('QuotaAwareScheduler: manual balance and the failed-resume restore', () => {
  it('a manual balance target the record excludes is refused', async () => {
    writeRecord({ entries: [entry('codex-x')] });
    const refreshFn = vi.fn(async () => true);
    const sched = new QuotaAwareScheduler({ listAccounts: () => [acct('codex-src', 80, 'codex-cli'), acct('codex-x', 5, 'codex-cli')], refreshFn, placementExcluded: gate() });
    expect(await sched.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'codex-src', manualBalanceTarget: 'codex-x', manualBalanceSourceCurrent: () => true, nowMs: NOW }))
      .toEqual({ swapped: false, toAccountId: 'codex-x', reason: 'target-placement-excluded' });
    expect(refreshFn).not.toHaveBeenCalled();
    // A refusal, not a failure: the manual swap ledger must not record a possible kill.
    expect(MANUAL_SWAP_REFUSAL_REASONS.has('target-placement-excluded')).toBe(true);
  });

  for (const recordKind of ['source excluded', 'record unreadable, never read'] as const) {
    it(`a failed resume goes back to its own account with --resume (${recordKind})`, async () => {
      const calls: Array<{ accountId?: string; fresh?: boolean; restore?: true }> = [];
      const checks = [{ ok: false as const, detail: 'exited' }, { ok: true as const, evidence: 'ready-prompt' }];
      const g = gate();
      writeRecord(recordKind === 'source excluded' ? { entries: [entry('a')] } : '{ torn');
      expect(g('a')).toBe(true);
      const sched = new QuotaAwareScheduler({
        listAccounts: () => [acct('a', 30), acct('b', 20)],
        refreshFn: async (o) => { calls.push(o as { accountId?: string }); return true; },
        checkResumed: async () => checks.shift()!,
        placementExcluded: g,
      });
      const r = await sched.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'a', nowMs: NOW, repairTargetAccountId: 'b' });
      expect(r).toMatchObject({ swapped: false, toAccountId: 'a', reason: RESUME_FAILED_RESTORED_OLD_ACCOUNT });
      expect(calls[1]).toMatchObject({ accountId: 'a', restore: true });
      expect(calls[1].fresh).toBeUndefined();
    });
  }
});

describe('a resumed conversation keeping its last account', () => {
  // The normal pick (soonest reset) sits at the proactive swap's line, so the previous account would be kept.
  const accounts = () => [acct('top', 85, 'claude-code', '2026-12-21T00:00:00Z'), acct('previous', 10, 'claude-code', '2026-12-25T00:00:00Z')];
  const LINE = 80;

  it('selectAccountKeeping keeps the previous account, but never an excluded one', () => {
    const pick = () => selectAccountKeeping(accounts(), { nowMs: NOW, framework: 'claude-code', softThresholdPct: 90, placementExcluded: gate() }, 'previous', LINE)?.id;
    expect(pick()).toBe('previous');
    writeRecord({ entries: [entry('previous')] });
    expect(pick()).toBe('top');
  });

  it('UsageWallRescue.spawnAccount keeps the previous account, but never an excluded one', () => {
    const pick = () => new UsageWallRescue({
      readConfig: () => ({ wallRescue: { enabled: true } }),
      listAccounts: accounts,
      getSession: () => undefined,
      configHomeForSession: () => undefined,
      resolveDefaultAccountId: async () => null,
      swap: async () => ({ swapped: false, toAccountId: null, reason: 'unused' }),
      now: () => NOW,
      placementExcluded: gate(),
      proactiveSwapLinePct: () => LINE,
    }).spawnAccount({ preferAccountId: 'previous' })?.accountId;
    expect(pick()).toBe('previous');
    writeRecord({ entries: [entry('previous')] });
    expect(pick()).toBe('top');
  });
});

describe('UsageWallRescue', () => {
  function rescue(accounts: SubscriptionAccount[], cfg: WallRescueConfigView = { wallRescue: { enabled: true } }, defaultId: string | null = null) {
    return new UsageWallRescue({
      readConfig: () => cfg,
      listAccounts: () => accounts,
      getSession: () => undefined,
      configHomeForSession: () => undefined,
      resolveDefaultAccountId: async () => defaultId,
      swap: async () => ({ swapped: false, toAccountId: null, reason: 'unused' }),
      now: () => NOW,
      placementExcluded: gate(),
    });
  }

  it('spawnAccount never tags a new session onto an excluded account', () => {
    writeRecord({ entries: [entry('excluded')] });
    expect(rescue([acct('excluded', 5), acct('other', 40)]).spawnAccount()?.accountId).toBe('other');
    expect(rescue([acct('excluded', 5), acct('excluded2', 40)]).spawnAccount()?.accountId).toBe('excluded2');
  });

  it('spawnAccount with an absent record is unchanged', () => {
    expect(rescue([acct('excluded', 5), acct('other', 40)]).spawnAccount()?.accountId).toBe('excluded');
  });

  it('spawnAccount with pinning off steers away from an excluded default login', async () => {
    writeRecord({ entries: [entry('def')] });
    const r = rescue([acct('def', 5), acct('other', 40)], { wallRescue: { enabled: true }, pinSessionsToPool: false }, 'def');
    expect(r.spawnAccount()).toBeNull(); // default not resolved yet: no action, as before
    await r.refreshDefaultAccount();
    expect(r.spawnAccount()?.accountId).toBe('other');
    // A healthy, non-excluded default login is still used as before.
    const healthy = rescue([acct('def', 5), acct('other', 40)], { wallRescue: { enabled: true }, pinSessionsToPool: false }, 'other');
    await healthy.refreshDefaultAccount();
    expect(healthy.spawnAccount()).toBeNull();
  });

  it('spawnAccount steers off an excluded default login even when it is the only other usable account', async () => {
    writeRecord({ entries: [entry('def')] });
    // The default login's pool row is not usable, so exactly one usable account remains.
    const r = rescue([{ ...acct('def', 5), status: 'disabled' } as SubscriptionAccount, acct('other', 40)], { wallRescue: { enabled: true } }, 'def');
    await r.refreshDefaultAccount();
    expect(r.spawnAccount()?.accountId).toBe('other');
    // autoSwapOnRateLimit:false turns off moves, not the steer off a listed default login.
    const noSwap = rescue([acct('def', 5), acct('other', 40)], { wallRescue: { enabled: true }, autoSwapOnRateLimit: false }, 'def');
    await noSwap.refreshDefaultAccount();
    expect(noSwap.spawnAccount()?.accountId).toBe('other');
    // One usable account and the default login is not listed: the two-account rule still holds (no tag).
    const single = rescue([{ ...acct('def', 5), status: 'disabled' } as SubscriptionAccount, acct('other', 40)], { wallRescue: { enabled: true } }, 'other');
    await single.refreshDefaultAccount();
    expect(single.spawnAccount()).toBeNull();
  });

  it('codexSpawnAccount never picks an excluded Codex account', () => {
    writeRecord({ entries: [entry('codex-amrch')] });
    const accounts = [acct('codex-amrch', 5, 'codex-cli'), acct('codex-b', 30, 'codex-cli')];
    expect(rescue(accounts, { pinSessionsToPool: true }).codexSpawnAccount()).toEqual({ accountId: 'codex-b', configHome: '/h/.codex-codex-b' });
  });

  it('codexSpawnAccount with every roomy account excluded does not pick it', () => {
    writeRecord({ entries: [entry('codex-amrch'), entry('codex-b')] });
    const accounts = [acct('codex-amrch', 5, 'codex-cli'), acct('codex-b', 30, 'codex-cli')];
    const r = rescue(accounts, { pinSessionsToPool: true }).codexSpawnAccount();
    expect(r && 'accountId' in r ? r.accountId : null).toBeNull();
  });
});

describe('ProactiveSwapMonitor', () => {
  const sess = (sessionName: string, accountId: string | null): ProactiveSwapSession => ({ sessionName, accountId, startedAt: '2026-12-20T11:00:00Z' });

  it('legacy path: no swap when the only sub-threshold alternate is excluded', async () => {
    writeRecord({ entries: [entry('excluded')] });
    const swap = vi.fn(async () => ({ swapped: true, toAccountId: 'x' }));
    const monitor = new ProactiveSwapMonitor({
      listAccounts: () => [acct('hot', 85), acct('excluded', 10)],
      listRunningSessions: () => [sess('s', 'hot')],
      resolveDefaultAccountId: async () => null,
      swap,
      now: () => NOW,
      placementExcluded: gate(),
    });
    expect((await monitor.evaluate()).swapped).toEqual([]);
    expect(swap).not.toHaveBeenCalled();
  });

  it('braked path: the engine targets the eligible account, never the excluded one', async () => {
    writeRecord({ entries: [entry('excluded')] });
    const knobs = () => resolveAntiThrashKnobs({ enabled: true, dryRun: false }, { thresholdPct: 80, tickMs: 180_000 });
    const ledger = new SwapLedger({ filePath: path.join(dir, 'state', 'swap-ledger.jsonl'), windowMs: () => retentionBoundMs(knobs()), now: () => NOW });
    const engine = new SwapAntiThrashEngine({ ledger, getKnobs: knobs, now: () => NOW, raiseAttention: () => {} });
    engine.hydrate();
    const targets: Array<string | undefined> = [];
    const swap = vi.fn(async (a: { targetAccountId?: string }) => { targets.push(a.targetAccountId); return { swapped: true, toAccountId: a.targetAccountId ?? null }; });
    const monitor = new ProactiveSwapMonitor({
      listAccounts: () => [acct('hot', 85), acct('excluded', 5), acct('other', 30)],
      listRunningSessions: () => [sess('s', 'hot')],
      resolveDefaultAccountId: async () => null,
      swap,
      now: () => NOW,
      antiThrash: { engine, getKnobs: knobs },
      placementExcluded: gate(),
    });
    await monitor.evaluate();
    expect(targets).toEqual(['other']);
  });

  it('default-slot repoint never chooses an excluded account', async () => {
    writeRecord({ entries: [entry('excluded')] });
    const setDefaultAccount = vi.fn(async () => ({ ok: true }));
    const monitor = new ProactiveSwapMonitor({
      listAccounts: () => [acct('def', 85), acct('excluded', 5), acct('other', 30)],
      listRunningSessions: () => [sess('u', null)],
      resolveDefaultAccountId: async () => 'def',
      swap: vi.fn(async () => ({ swapped: false, toAccountId: null })),
      now: () => NOW,
      defaultSlotRepoint: { enabled: true, dryRun: false, setDefaultAccount },
      placementExcluded: gate(),
    });
    await monitor.evaluate();
    expect(setDefaultAccount).toHaveBeenCalledWith('other');
  });

  it('default-slot repoint moves off a default login the record lists, even below the threshold', async () => {
    writeRecord({ entries: [entry('def')] });
    const setDefaultAccount = vi.fn(async () => ({ ok: true }));
    const monitor = new ProactiveSwapMonitor({
      listAccounts: () => [acct('def', 20), acct('other', 30)],
      listRunningSessions: () => [sess('u', null)],
      resolveDefaultAccountId: async () => 'def',
      swap: vi.fn(async () => ({ swapped: false, toAccountId: null })),
      now: () => NOW,
      defaultSlotRepoint: { enabled: true, dryRun: false, setDefaultAccount },
      placementExcluded: gate(),
    });
    await monitor.evaluate();
    expect(setDefaultAccount).toHaveBeenCalledWith('other');
  });
});

describe('credential rebalancer: a listed account is never dealt into a slot', () => {
  const HOUR = 3600_000;
  const T = 1_000_000_000_000;
  const cfg = { highWaterPct: 85, criticalPct: 95, drainHorizonHours: 24, drainHeadroomMinPct: 30, minScoreDelta: 10, maxForcedSwapsPerPass: 1, perPairCooldownMs: 900_000, perTenantCooldownMs: 1_800_000, staleQuotaMs: 1_800_000, urgencyClampHours: 4 };
  const a = (p: Partial<AccountState> & { accountId: string }): AccountState => ({ status: 'ok', fiveHrPct: 10, weeklyPct: 10, weeklyResetsInHours: 100, measuredAt: T, ...p });
  const sl = (p: Partial<SlotState> & { slot: string; tenantAccountId: string }): SlotState => ({ isDefault: false, quarantined: false, lastVerifiedAt: T, lastAuditDivergent: false, drainInProgress: false, busyness: 1, ...p });
  const pass = (slots: SlotState[], accounts: AccountState[], extra: { desiredDefaultAccountId?: string } = {}) => decidePass({ ...extra, now: T, slots, accounts, cooldowns: { lastActuationByPair: {}, lastActuationByTenant: {}, forcedOverridesInWindow: 0, maxForcedOverridesPerWindow: 5 }, config: cfg, auditCadenceMs: 6 * HOUR });

  it('wall rescue skips a listed account with more headroom', () => {
    const slots = [sl({ slot: 's1', tenantAccountId: 'A' }), sl({ slot: 's2', tenantAccountId: 'B' }), sl({ slot: 's3', tenantAccountId: 'C' })];
    const r = pass(slots, [a({ accountId: 'A', fiveHrPct: 90 }), a({ accountId: 'B', fiveHrPct: 40 }), a({ accountId: 'C', fiveHrPct: 5, placementExcluded: true })]);
    expect(r.decisions).toHaveLength(1);
    expect(r.decisions[0].sourceSlot).toBe('s2');
  });

  it('default eviction: a live listed default tenant (slot quarantined) is not exchanged out; a signed-out one is', () => {
    const slots = [sl({ slot: 'def', tenantAccountId: 'L', isDefault: true, quarantined: true }), sl({ slot: 's2', tenantAccountId: 'B' })];
    const want = { desiredDefaultAccountId: 'B' };
    expect(pass(slots, [a({ accountId: 'L', placementExcluded: true }), a({ accountId: 'B' })], want).decisions).toEqual([]);
    const r = pass(slots, [a({ accountId: 'L', status: 'needs-reauth', placementExcluded: true }), a({ accountId: 'B' })], want);
    expect(r.decisions[0]?.sourceSlot).toBe('s2');
  });

  it('a listed walling tenant is not rescued (the exchange would move it into the donor slot)', () => {
    const slots = [sl({ slot: 's1', tenantAccountId: 'A' }), sl({ slot: 's2', tenantAccountId: 'B' })];
    expect(pass(slots, [a({ accountId: 'A', fiveHrPct: 90, placementExcluded: true }), a({ accountId: 'B', fiveHrPct: 5 })]).decisions).toEqual([]);
  });

  it('a slot whose tenant is listed is not a drain destination', () => {
    const slots = [sl({ slot: 's1', tenantAccountId: 'A', busyness: 1 }), sl({ slot: 's2', tenantAccountId: 'B', busyness: 9 }), sl({ slot: 's3', tenantAccountId: 'C', busyness: 5 })];
    const r = pass(slots, [a({ accountId: 'A', weeklyPct: 20, weeklyResetsInHours: 10 }), a({ accountId: 'B', weeklyPct: 50, placementExcluded: true }), a({ accountId: 'C', weeklyPct: 50 })]);
    expect(r.decisions[0]?.targetSlot).toBe('s3');
  });

  it('a listed account is not drained into the busiest slot', () => {
    const slots = [sl({ slot: 's1', tenantAccountId: 'A', busyness: 1 }), sl({ slot: 's2', tenantAccountId: 'B', busyness: 9 })];
    const accounts = [a({ accountId: 'A', weeklyPct: 20, weeklyResetsInHours: 10 }), a({ accountId: 'B', weeklyPct: 50 })];
    expect(pass(slots, accounts).decisions[0]?.objective).toBe('drain');
    expect(pass(slots, [{ ...accounts[0], placementExcluded: true }, accounts[1]]).decisions).toEqual([]);
  });
});

describe('production wiring (server.ts)', () => {
  const server = fs.readFileSync('src/commands/server.ts', 'utf8');
  const near = (anchor: string, needle: string, span = 400) => {
    const at = server.indexOf(anchor);
    expect(at, `anchor not found: ${anchor}`).toBeGreaterThan(-1);
    return server.slice(at, at + span).includes(needle);
  };

  it('builds ONE gate from the agent state folder', () => {
    expect(server.match(/createPlacementExclusionGate\(/g)?.length).toBe(1);
    expect(server).toContain('createPlacementExclusionGate(config.stateDir');
  });

  it('connects the shared login check before quota polling starts', () => {
    const hook = server.indexOf("accountSwitcher.setPlacementExcluded(email => placementExcluded.excludesLogin('anthropic', email))");
    expect(hook).toBeGreaterThan(server.indexOf('const placementExcluded = createPlacementExclusionGate('));
    expect(hook).toBeLessThan(server.indexOf('quotaManager.start();'));
    expect(server).toContain('accounts: () => placementAccounts()');
    expect(server).toContain('placementAccounts = () => subscriptionPool.list()');
    expect(server).toContain('accountSwitcher.switchAccount(target)');
  });

  it('passes the gate to the scheduler, the wall rescue and the proactive monitor', () => {
    expect(near('new QuotaAwareScheduler({', 'placementExcluded,')).toBe(true);
    expect(near('new UsageWallRescue({', 'placementExcluded,')).toBe(true);
    expect(near('new ProactiveSwapMonitor({', 'placementExcluded,')).toBe(true);
  });

  it('the throttle, the internal-call pickers, Antigravity placement and manual balance read the gate', () => {
    expect(near('quotaTracker.setPoolQuotaProvider(() => poolHeadroom(subscriptionPool.list(), {', "if (s.state === 'unreadable' && !s.usingLastGood) return false;", 1200)).toBe(true);
    expect(server).toContain("usableAccounts(subscriptionPool.list(), 'claude-code').some((a) => !rescue.isKnownWalled(a.id) && !placementExcluded(a.id))");
    expect(server).toContain('accounts: () => subscriptionPool.list().filter((a) => a.id === namedAccountId() || !placementExcluded(a.id)),');
    expect(server).toContain('credMapAccounts(subscriptionPool.list(), Date.now()).map((a) => ({ ...a, placementExcluded: placementExcluded(a.accountId) }))');
    expect(near('poolAccounts: () => subscriptionPool.list().map((a) => ({ id: a.id, framework: a.framework, configHome: a.configHome, status: a.status, statusCause: a.statusCause ?? null })),', 'placementExcluded,', 300)).toBe(true);
    expect(server).toContain('}).filter((sib) => !placementExcluded(sib.accountId)).slice(0, 1)');
    expect(server).toContain('.filter((sib) => !placementExcluded(sib.accountId)');
    expect(server).toContain('!isLoginCircuitOpen(a.id) && !placementExcluded(a.id)), CODEX_CLI_FRAMEWORK)');
    expect(server).toContain('L: agyServerLate, placementExcluded });');
    const agy = fs.readFileSync('src/commands/antigravityWiring.ts', 'utf8');
    expect(agy.match(/!placementExcluded\(a\.id\)/g)?.length).toBe(4);
    expect(agy.match(/=placement-excluded`/g)?.length).toBe(2);
    for (const f of ['src/server/AgentServer.ts', 'src/feedback-factory/triage/buildFeedbackTriage.ts']) {
      expect(fs.readFileSync(f, 'utf8'), f).toMatch(/new FeedbackTriageAccountSelector\([\s\S]{0,200}createPlacementExclusionGate\(/);
    }
    const routes = fs.readFileSync('src/server/routes.ts', 'utf8');
    expect(routes).toContain('placementExcluded: (id) => ctx.quotaAwareScheduler!.isPlacementExcluded(id),');
    const manual = fs.readFileSync('src/core/ManualQuotaBalance.ts', 'utf8');
    expect(manual).toContain('selectManualBalanceTarget(this.deps.accounts().filter(a => a.id === sourceId || !this.deps.placementExcluded?.(a.id)), summaries,');
  });

  it('the pinned spawn resolver filters through the gate on both rules', () => {
    expect(server).toContain('selectAccount(accounts, { nowMs, framework, softThresholdPct, placementExcluded })');
    expect(near("caller: 'spawn-pinned',", 'filter: (a) => !placementExcluded(a.id),', 120)).toBe(true);
    expect(server).toContain('selectAccountKeeping(accounts, { nowMs, framework, softThresholdPct, placementExcluded }, ctx?.preferAccountId, proactivePct)');
  });
});
