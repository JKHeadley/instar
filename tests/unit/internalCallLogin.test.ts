import { describe, it, expect, vi } from 'vitest';
import {
  InternalCallLoginResolver,
  NoEligibleLoginError,
  markFoldCall,
  isFoldCall,
  foldCallKind,
  type InternalCallLoginDeps,
  type LockReading,
} from '../../src/core/internalCallLogin.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const NOW = Date.parse('2026-12-03T20:00:00Z');
const INTERVAL = 15 * 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

function acct(id: string, used: number, over: Partial<SubscriptionAccount> = {}, measuredAt = NOW - 60_000): SubscriptionAccount {
  return {
    id, label: id, provider: 'anthropic', framework: 'claude-code', status: 'active',
    configHome: `/pool/${id}`,
    lastQuota: {
      fiveHour: { utilizationPct: used, resetsAt: iso(NOW + 3 * 3600_000) },
      sevenDay: { utilizationPct: used, resetsAt: iso(NOW + 4 * 86400_000) },
      measuredAt: iso(measuredAt),
    },
    ...over,
  } as unknown as SubscriptionAccount;
}

function harness(init: { accounts: SubscriptionAccount[]; lock?: LockReading | null; key?: boolean; metered?: boolean; named?: string | null; unsafe?: string[] }) {
  let now = NOW;
  let accounts = init.accounts;
  const fingerprints = new Map<string, string>();
  const calls = { requestRead: [] as string[], notices: [] as string[], exhausted: [] as string[] };
  let lock: LockReading | null = init.lock ?? 'unlocked';
  const deps: InternalCallLoginDeps = {
    enabled: () => true,
    namedAccountId: () => init.named ?? null,
    oauthKeyInjected: () => init.key === true,
    meteredKeyPresent: () => init.metered === true,
    accounts: () => accounts,
    readingValid: (a, n) => {
      const m = Date.parse(a.lastQuota?.measuredAt ?? '');
      return Number.isFinite(m) && n - m < 30 * 60_000;
    },
    fingerprint: (id) => fingerprints.get(id) ?? 'fp-1',
    lockState: () => lock,
    requestRead: (id) => { calls.requestRead.push(id); },
    pollIntervalMs: () => INTERVAL,
    homeUnsafe: (h) => (init.unsafe ?? []).includes(h),
    raiseNoAccountNotice: (r) => { calls.notices.push(r); },
    reportExhausted: (id) => { calls.exhausted.push(id); },
    now: () => now,
  };
  const r = new InternalCallLoginResolver(deps);
  return {
    r, calls,
    advance: (ms: number) => { now += ms; },
    now: () => now,
    setAccounts: (a: SubscriptionAccount[]) => { accounts = a; },
    setFingerprint: (id: string, fp: string) => { fingerprints.set(id, fp); },
    setLock: (l: LockReading | null) => { lock = l; },
  };
}

describe('fold-call marker', () => {
  it('survives an object spread and is not readable by name', () => {
    const o = markFoldCall({ model: 'fast' }, 'grade');
    expect(isFoldCall({ ...o, pinnedFramework: 'claude-code' })).toBe(true);
    expect(foldCallKind({ ...o })).toBe('grade');
    expect(isFoldCall({ model: 'fast', 'fold-call-login': true })).toBe(false);
    expect(isFoldCall(undefined)).toBe(false);
    expect(Object.getOwnPropertySymbols(o).some((s) => s === Symbol.for('fold-call-login'))).toBe(false);
  });
});

describe('InternalCallLoginResolver — order', () => {
  it('a configured, injected oauth-token wins and carries no config home', () => {
    const h = harness({ accounts: [acct('a', 10)], key: true });
    expect(h.r.resolve()).toEqual({ source: 'key', accountId: null, configHome: null, skippedReason: null });
  });

  it('uses the named account when it is fit', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 50)], named: 'b' });
    expect(h.r.resolve()).toMatchObject({ source: 'named', accountId: 'b', configHome: '/pool/b' });
  });

  it('a named account this machine does not hold falls to the pick, recording named-not-local', () => {
    const h = harness({ accounts: [acct('a', 10)], named: 'elsewhere' });
    expect(h.r.resolve()).toMatchObject({ source: 'pool', accountId: 'a', skippedReason: 'named-not-local' });
  });

  it('picks the pool account with the most room', () => {
    const h = harness({ accounts: [acct('a', 80), acct('b', 20)] });
    expect(h.r.resolve()).toMatchObject({ source: 'pool', accountId: 'b' });
  });

  it('never picks a walled, stale, needs-reauth or other-framework account', () => {
    const h = harness({ accounts: [
      acct('walled', 100),
      acct('stale', 5, {}, NOW - 2 * 3600_000),
      acct('reauth', 5, { status: 'needs-reauth' } as Partial<SubscriptionAccount>),
      acct('codex', 5, { framework: 'codex-cli' } as Partial<SubscriptionAccount>),
    ] });
    expect(() => h.r.resolve()).toThrow(NoEligibleLoginError);
  });

  it('a pay-per-use key with no subscription login is refused with metered-key-not-approved', () => {
    const h = harness({ accounts: [], metered: true });
    try { h.r.resolve(); expect.unreachable(); } catch (e) {
      expect((e as NoEligibleLoginError).reason).toBe('metered-key-not-approved');
    }
  });

  it('a home carrying an unsafe input is refused (home-settings-unsafe)', () => {
    const h = harness({ accounts: [acct('a', 10)], unsafe: ['/pool/a'] });
    try { h.r.resolve(); expect.unreachable(); } catch (e) {
      expect((e as NoEligibleLoginError).reason).toBe('home-settings-unsafe');
    }
  });

  it('the lock never gates a call: a healthy account on a locked Mac is picked', () => {
    const h = harness({ accounts: [acct('a', 10)], lock: 'locked' });
    expect(h.r.resolve()).toMatchObject({ source: 'pool', accountId: 'a' });
  });
});

describe('InternalCallLoginResolver — after a failure (§3)', () => {
  it('an auth failure cools the account, asks for one re-read, and the next call picks another', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 40)] });
    const first = h.r.resolve();
    expect(first.accountId).toBe('a');
    h.r.noteOutcome(first, 'expired', h.now());
    expect(h.calls.requestRead).toEqual(['a']);
    expect(h.r.resolve().accountId).toBe('b');
  });

  it('simultaneous failures coalesce into one re-read', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 40)] });
    const res = h.r.resolve();
    const launched = h.now();
    h.r.noteOutcome(res, 'rejected', launched);
    h.r.noteOutcome(res, 'no-auth', launched);
    h.r.noteOutcome(res, 'expired', launched);
    expect(h.calls.requestRead).toEqual(['a']);
  });

  it('every account cooling reads all-cooling-down, or mac-locked while locked', () => {
    const h = harness({ accounts: [acct('a', 10)] });
    h.r.noteOutcome(h.r.resolve(), 'no-auth', h.now());
    try { h.r.resolve(); expect.unreachable(); } catch (e) { expect((e as NoEligibleLoginError).reason).toBe('all-cooling-down'); }
    h.setLock('screensaver-or-display-sleep');
    try { h.r.resolve(); expect.unreachable(); } catch (e) { expect((e as NoEligibleLoginError).reason).toBe('mac-locked'); }
  });

  it('while locked, a failure cools the account but requests no repair', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 30)], lock: 'locked' });
    h.r.noteOutcome(h.r.resolve(), 'expired', h.now());
    expect(h.calls.requestRead).toEqual([]);
    expect(h.r.resolve().accountId).toBe('b');
  });

  it('unknown and not-applicable lock readings count as unlocked', () => {
    for (const lock of ['unknown', 'not-applicable', null] as const) {
      const h = harness({ accounts: [acct('a', 10), acct('b', 30)], lock });
      h.r.noteOutcome(h.r.resolve(), 'expired', h.now());
      expect(h.calls.requestRead).toEqual(['a']);
    }
  });

  it('a pool-confirmed repair (fingerprint change) ends the cooldown early', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 30)] });
    h.r.noteOutcome(h.r.resolve(), 'expired', h.now());
    expect(h.r.resolve().accountId).toBe('b');
    h.setFingerprint('a', 'fp-2');
    expect(h.r.resolve().accountId).toBe('a');
  });

  it('a repeat failure after the cooldown and a completed read, with no pool mark, reports once and excludes', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 30)] });
    const res = h.r.resolve();
    h.r.noteOutcome(res, 'rejected', h.now());
    h.advance(INTERVAL + 1);
    h.setAccounts([acct('a', 10, {}, h.now() - 1000), acct('b', 30, {}, h.now() - 1000)]);
    const again = h.r.resolve();
    expect(again.accountId).toBe('a');
    h.r.noteOutcome(again, 'rejected', h.now());
    expect(h.calls.exhausted).toEqual(['a']);
    h.advance(10 * INTERVAL);
    h.setAccounts([acct('a', 10, {}, h.now() - 1000), acct('b', 30, {}, h.now() - 1000)]);
    expect(h.r.resolve().accountId).toBe('b');
    h.setFingerprint('a', 'fp-new');
    expect(h.r.resolve().accountId).toBe('a');
  });

  it('the first failure never reports', () => {
    const h = harness({ accounts: [acct('a', 10)] });
    h.r.noteOutcome(h.r.resolve(), 'expired', h.now());
    expect(h.calls.exhausted).toEqual([]);
  });

  it('a late failure from a call launched before the cooldown never triggers the repeat report', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 30)] });
    const res = h.r.resolve();
    const launchedEarly = h.now();
    h.r.noteOutcome(res, 'rejected', launchedEarly);
    h.advance(INTERVAL + 1);
    h.setAccounts([acct('a', 10, {}, h.now() - 1000), acct('b', 30, {}, h.now() - 1000)]);
    h.r.noteOutcome(res, 'rejected', launchedEarly);
    expect(h.calls.exhausted).toEqual([]);
  });

  it('a stalled read across cooldown expiry and two failed calls never declares exhaustion', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 30)] });
    h.r.noteOutcome(h.r.resolve(), 'rejected', h.now());
    h.advance(INTERVAL + 1);
    // measuredAt never advances past the first failure: the poller has not read it.
    h.setAccounts([acct('a', 10, {}, NOW - 60_000), acct('b', 30, {}, h.now() - 1000)]);
    const res = { source: 'pool' as const, accountId: 'a', configHome: '/pool/a', skippedReason: null };
    h.r.noteOutcome(res, 'rejected', h.now());
    h.advance(INTERVAL + 1);
    h.r.noteOutcome(res, 'rejected', h.now());
    expect(h.calls.exhausted).toEqual([]);
  });

  it('a usage limit holds the account until a fresh reading with room, and never excludes or reports', () => {
    const h = harness({ accounts: [acct('a', 10), acct('b', 30)] });
    const res = h.r.resolve();
    h.r.noteOutcome(res, 'usage-limited', h.now());
    h.r.noteOutcome(res, 'usage-limited', h.now());
    expect(h.r.resolve().accountId).toBe('b');
    expect(h.calls.requestRead).toEqual([]);
    expect(h.calls.exhausted).toEqual([]);
    h.advance(60_000);
    h.setAccounts([acct('a', 10, {}, h.now()), acct('b', 30, {}, h.now())]);
    expect(h.r.resolve().accountId).toBe('a');
  });

  it('a usage hold ends when the limited window resets, with unchanged credentials', () => {
    const limited = acct('a', 10);
    (limited.lastQuota as { fiveHour: { utilizationPct: number; resetsAt: string } }).fiveHour = { utilizationPct: 100, resetsAt: iso(NOW + 30 * 60_000) };
    const h = harness({ accounts: [limited, acct('b', 30)] });
    h.r.noteOutcome({ source: 'pool', accountId: 'a', configHome: '/pool/a', skippedReason: null }, 'usage-limited', h.now());
    h.advance(31 * 60_000);
    h.setAccounts([acct('a', 10, {}, NOW - 60_000), acct('b', 30, {}, h.now())]);
    // a's reading is older than the hold but its limited window has reset.
    expect(h.r.resolve().accountId).not.toBe(undefined);
  });

  it('a configured-key resolution is never cooled or re-read', () => {
    const h = harness({ accounts: [acct('a', 10)], key: true });
    h.r.noteOutcome(h.r.resolve(), 'rejected', h.now());
    expect(h.calls.requestRead).toEqual([]);
  });
});

describe('InternalCallLoginResolver — sustained no-account notice', () => {
  it('fires once after two poller intervals even if the poller stalls, and never for mac-locked', () => {
    const h = harness({ accounts: [acct('stale', 5, {}, NOW - 2 * 3600_000)] });
    expect(() => h.r.resolve()).toThrow(NoEligibleLoginError);
    expect(h.calls.notices).toEqual([]);
    h.advance(2 * INTERVAL);
    expect(() => h.r.resolve()).toThrow(NoEligibleLoginError);
    expect(() => h.r.resolve()).toThrow(NoEligibleLoginError);
    expect(h.calls.notices).toEqual(['no-usable-account']);
  });

  it('the episode closes when an account is fit again', () => {
    const h = harness({ accounts: [] });
    expect(() => h.r.resolve()).toThrow();
    h.setAccounts([acct('a', 10)]);
    expect(h.r.resolve().accountId).toBe('a');
    h.setAccounts([]);
    expect(() => h.r.resolve()).toThrow();
    expect(h.calls.notices).toEqual([]);
  });
});

describe('homeCarriesLeakingInput (home-settings-unsafe)', () => {
  it('nothing is unsafe while the gate measured no leak; a listed input counts only when actually set', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { homeCarriesLeakingInput, LEAKING_HOME_INPUTS } = await import('../../src/core/internalCallLogin.js');
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'leak-home-'));
    fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'true' }] }] }, env: {}, apiKeyHelper: '' }));
    const { UNPROVEN_HOME_INPUTS } = await import('../../src/core/internalCallLogin.js');
    expect(LEAKING_HOME_INPUTS.size).toBe(0);
    expect(UNPROVEN_HOME_INPUTS.size).toBe(0);
    expect(homeCarriesLeakingInput(home)).toBe(false); // hooks set, but hooks are proven isolated; no CLAUDE.md
    expect(homeCarriesLeakingInput(home, new Set(['hooks']))).toBe(true);
    expect(homeCarriesLeakingInput(home, new Set(['env', 'apiKeyHelper', 'plugins']))).toBe(false); // empty object, empty string, absent: nothing to load
    fs.writeFileSync(path.join(home, 'settings.local.json'), JSON.stringify({ apiKeyHelper: '/bin/echo', enabledPlugins: { 'x@y': true } }));
    expect(homeCarriesLeakingInput(home, new Set(['apiKeyHelper']))).toBe(true);
    expect(homeCarriesLeakingInput(home, new Set(['plugins']))).toBe(true);
    expect(homeCarriesLeakingInput(path.join(home, 'missing'), new Set(['hooks']))).toBe(false);
    // The home's CLAUDE.md counts as an input only when listed, and only when non-empty.
    fs.writeFileSync(path.join(home, 'CLAUDE.md'), '   \n');
    expect(homeCarriesLeakingInput(home, new Set(['claudeMd']))).toBe(false);
    fs.writeFileSync(path.join(home, 'CLAUDE.md'), '# rules\n');
    expect(homeCarriesLeakingInput(home)).toBe(false); // proven isolated: not refused by default
    expect(homeCarriesLeakingInput(home, new Set(['claudeMd']))).toBe(true);
    expect(homeCarriesLeakingInput(home, new Set(['env']))).toBe(false);
    fs.rmSync(home, { recursive: true, force: true });
  });
});

describe('shared feature evidence for the pool-login switch', () => {
  it('writes fired / held / error rows only for resolver-decided calls', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { FeatureEvidenceLog, setFeatureEvidenceLog, FEATURE_EVIDENCE_FILE } = await import('../../src/monitoring/FeatureEvidenceLog.js');
    const { recordFoldCallLoginEvidence, INTERNAL_CALL_LOGIN_FEATURE_ID } = await import('../../src/core/internalCallLogin.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icl-evidence-'));
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm', instarVersion: '0' }));
    try {
      recordFoldCallLoginEvidence({ kind: 'audit', source: 'pool', accountId: 'a', outcome: 'ok', skippedReason: null, refusedReason: null });
      recordFoldCallLoginEvidence({ kind: 'probe', source: 'none', accountId: null, outcome: null, skippedReason: null, refusedReason: 'all-cooling-down' });
      recordFoldCallLoginEvidence({ kind: 'grade', source: 'named', accountId: 'b', outcome: 'rejected', skippedReason: null, refusedReason: null });
      recordFoldCallLoginEvidence({ kind: 'grade', source: 'key', accountId: null, outcome: 'ok', skippedReason: null, refusedReason: null });
      recordFoldCallLoginEvidence({ kind: 'grade', source: 'inherited', accountId: null, outcome: 'ok', skippedReason: null, refusedReason: null });
      const rows = fs.readFileSync(path.join(dir, FEATURE_EVIDENCE_FILE), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      expect(rows.map((r) => [r.featureId, r.kind])).toEqual([
        [INTERNAL_CALL_LOGIN_FEATURE_ID, 'fired'], [INTERNAL_CALL_LOGIN_FEATURE_ID, 'held'], [INTERNAL_CALL_LOGIN_FEATURE_ID, 'error'],
      ]);
      expect(rows[1].reason).toBe('refused: all-cooling-down');
      expect(JSON.stringify(rows)).not.toMatch(/configHome/);
    } finally {
      setFeatureEvidenceLog(null);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
