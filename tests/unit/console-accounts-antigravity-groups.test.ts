/**
 * Accounts page — Antigravity model groups (antigravity parity, Helper 4).
 * An Antigravity account meters "Gemini models" and "Claude and GPT models"
 * separately. The page shows both groups, each with its 5-hour and weekly window,
 * and a window the page could not read shows "unknown" — never 0% or 100%.
 */
import { describe, it, expect } from 'vitest';
import {
  accountNotices,
  agyAccountDetails,
  buildAccountsPage,
  frameworkName,
  quotaGroups,
  quotaGroupsText,
  tightest,
} from '../../dashboard/console/accounts-model.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const iso = (m: number) => new Date(NOW + m * 60_000).toISOString();
const ok = (data: unknown) => ({ ok: true, data });

const agyQuota = (measuredMin: number, gemFive: unknown) => ({
  source: 'antigravity-usage-page',
  measuredAt: iso(measuredMin),
  sevenDay: { utilizationPct: 3, resetsAt: iso(9000) },
  groups: {
    gemini: { fiveHour: gemFive, sevenDay: { utilizationPct: 3, resetsAt: iso(9000) } },
    'claude-gpt': { fiveHour: { utilizationPct: 0 }, sevenDay: { unknown: true } },
  },
});
const row = (over: Record<string, unknown>) => ({
  id: 'antigravity-cli-1', nickname: 'Antigravity', email: 'owner@example.com', framework: 'antigravity-cli',
  status: 'active', loginCheck: 'ok', machineId: 'm1', machineNickname: 'Mac Studio',
  lastQuota: agyQuota(-10, { unknown: true }), ...over,
});

describe('quotaGroups', () => {
  it('shows both groups with both windows; an unknown window reads "unknown", not a number', () => {
    const groups = quotaGroups(agyQuota(-10, { unknown: true }), NOW);
    expect(groups.map((g: { name: string }) => g.name)).toEqual(['Gemini models', 'Claude and GPT models']);
    const gemFive = groups[0].windows[0];
    expect(gemFive).toEqual(expect.objectContaining({ label: '5-hour', unknown: true, pct: null, pctText: 'unknown', tone: null }));
    const gemWeek = groups[0].windows[1];
    expect(gemWeek).toEqual(expect.objectContaining({ label: 'weekly', unknown: false, pct: 3, pctText: '3%' }));
    expect(groups[1].windows[1].pctText).toBe('unknown');
    expect(groups[1].windows[0].pctText).toBe('0%');
  });

  it('a known window keeps its usage tone; a missing window object is unknown', () => {
    const groups = quotaGroups({ groups: { gemini: { fiveHour: { utilizationPct: 92, resetsAt: iso(60) } } } }, NOW);
    expect(groups[0].windows[0].tone).toBe('bad');
    expect(groups[0].windows[1].unknown).toBe(true);
  });

  it('returns nothing for a reading without groups (Claude/Codex rows are unchanged)', () => {
    expect(quotaGroups({ fiveHour: { utilizationPct: 5, resetsAt: iso(30) } }, NOW)).toEqual([]);
    expect(quotaGroups(null, NOW)).toEqual([]);
  });

  it('writes one plain sentence per group', () => {
    const text = quotaGroupsText(quotaGroups(agyQuota(-10, { unknown: true }), NOW));
    expect(text[0]).toMatch(/^Gemini models: 5-hour unknown; weekly 3% used/);
    expect(text[1]).toBe('Claude and GPT models: 5-hour 0% used; weekly unknown');
  });
});

describe('buildAccountsPage with an Antigravity account', () => {
  it('names the kind, carries the groups, and uses the group sentences for Usage', () => {
    const p = buildAccountsPage(ok({ accounts: [row({})] }), NOW);
    expect(p.ok).not.toBe(false);
    const a = p.accounts[0];
    expect(frameworkName(a.framework)).toBe('Antigravity');
    expect(a.groups).toHaveLength(2);
    expect(a.windowsText[0]).toMatch(/^Gemini models/);
    expect(a.readingAge).not.toBeNull();
  });

  it('keeps the NEWEST machine reading of the groups whole', () => {
    const p = buildAccountsPage(ok({ accounts: [
      row({}),
      row({ machineId: 'm2', machineNickname: 'Mac Mini', lastQuota: agyQuota(-2, { utilizationPct: 40, resetsAt: iso(120) }) }),
    ] }), NOW);
    const gemFive = p.accounts[0].groups[0].windows[0];
    expect(gemFive.unknown).toBe(false);
    expect(gemFive.pct).toBe(40);
  });

  it('an account whose windows are all full and unknown still says something, not "No reading yet"', () => {
    const p = buildAccountsPage(ok({ accounts: [row({ lastQuota: {
      source: 'antigravity-usage-page', measuredAt: iso(-5),
      groups: { gemini: { fiveHour: { utilizationPct: 0 }, sevenDay: { unknown: true } } },
    } })] }), NOW);
    // The headline now counts group windows (tightest across groups), so the known
    // Gemini 5-hour window names the line; the unknown weekly window never does.
    expect(p.accounts[0].line).not.toMatch(/No reading yet/);
    expect(p.accounts[0].line).toBe('0% of Gemini 5-hour');
  });
});

describe('where the groups reading came from, and each home / last refusal', () => {
  it('names the machine that measured the newest reading, in plain words', () => {
    const p = buildAccountsPage(ok({ accounts: [
      row({}),
      row({ machineId: 'm2', machineNickname: 'Mac Mini', lastQuota: agyQuota(-2, { utilizationPct: 40, resetsAt: iso(120) }) }),
    ] }), NOW);
    expect(p.accounts[0].groupsMeasuredOn).toBe('Mac Mini');
    expect(p.accounts[0].groupsSource).toMatch(/^Read on Mac Mini, /);
  });

  it('a reading with no machine name says "another machine"; no reading, no sentence', () => {
    const p = buildAccountsPage(ok({ accounts: [row({ machineNickname: '' })] }), NOW);
    expect(p.accounts[0].groupsSource).toMatch(/^Read on another machine, /);
    const none = buildAccountsPage(ok({ accounts: [row({ lastQuota: null })] }), NOW);
    expect(none.accounts[0].groupsSource).toBeNull();
  });

  it('carries each home state and the last refusal from the quota route; other frameworks get none', () => {
    const agyQuotaBody = { accounts: [{
      accountId: 'antigravity-cli-1',
      homes: { review: { state: 'verified' }, work: { state: 'not-signed-in' } },
      lastRefusal: { at: iso(-5), lane: 'job', reason: 'quota-reserve' },
    }] };
    const p = buildAccountsPage(ok({ accounts: [row({})] }), NOW, { agyQuota: agyQuotaBody });
    expect(p.accounts[0].agy.homesText).toBe('Review home: signed in and checked. Work home: not signed in.');
    expect(p.accounts[0].agy.refusalText).toMatch(/^Last turned away \(a job\): kept the reserve for your own use, /);
    const without = buildAccountsPage(ok({ accounts: [row({})] }), NOW);
    expect(without.accounts[0].agy).toBeNull();
  });

  it('agyAccountDetails: unknown states read "unknown"; a gate reason is put in words', () => {
    const d = agyAccountDetails({ homes: {}, lastRefusal: { at: 'x', lane: 'session', reason: 'antigravity-identity-unverified' } }, NOW);
    expect(d.homesText).toBe('Review home: unknown. Work home: unknown.');
    expect(d.refusalText).toBe('Last turned away (a conversation): its sign-in had not been checked yet.');
    expect(d.refusalDetail).toBe('A conversation: its sign-in had not been checked yet');
    expect(agyAccountDetails(null, NOW)).toBeNull();
  });

  it('an unrecognised reason is never shown as its raw code', () => {
    const d = agyAccountDetails({ homes: { review: { state: 'verified' } }, lastRefusal: { at: iso(-1), lane: 'reviewer', reason: 'antigravity-some-new-gate' } }, NOW);
    expect(d.refusalText).toMatch(/^Last turned away \(a review\): a safety check stopped it, /);
    expect(d.refusalText).not.toMatch(/antigravity|-gate|some new/);
    expect(agyAccountDetails({ homes: {} }, NOW).refusalDetail).toBeNull();
  });

  // The spec (§6.3) removed the enrolment guard (D4), so the page has no "waiting" note to carry.
  it('the page no longer carries an enrolment wait', () => {
    const p = buildAccountsPage(ok({ accounts: [row({})], antigravityEnrolment: { allowed: false, reason: 'x' } }), NOW);
    expect('waiting' in p).toBe(false);
  });
});

describe('the tightest window includes the model groups', () => {
  const groupsOnly = (claudeFive: unknown, gemWeek: unknown = { utilizationPct: 10, resetsAt: iso(9000) }) => ({
    source: 'antigravity-usage-page', measuredAt: iso(-5),
    sevenDay: { utilizationPct: 22, resetsAt: iso(9000) },
    groups: {
      gemini: { fiveHour: { utilizationPct: 18, resetsAt: iso(95) }, sevenDay: gemWeek },
      'claude-gpt': { fiveHour: claudeFive, sevenDay: { unknown: true } },
    },
  });

  it('a group window above the account-wide one sets the row number and its label', () => {
    const p = buildAccountsPage(ok({ accounts: [row({ lastQuota: groupsOnly({ utilizationPct: 64, resetsAt: iso(170) }) })] }), NOW);
    const a = p.accounts[0];
    expect(a.tight.pct).toBe(64);
    expect(a.tight.label).toBe('Claude & GPT 5-hour');
    expect(a.accountTight.pct).toBe(22);
    expect(a.line).toMatch(/^64% of Claude & GPT 5-hour/);
  });

  it('the account-wide window still wins when it is the tightest', () => {
    const p = buildAccountsPage(ok({ accounts: [row({ lastQuota: groupsOnly({ utilizationPct: 5, resetsAt: iso(170) }) })] }), NOW);
    expect(p.accounts[0].tight).toEqual(expect.objectContaining({ pct: 22, label: 'weekly' }));
  });

  it('an unknown or rolled-over group window never counts as tightest', () => {
    const groups = quotaGroups(groupsOnly({ unknown: true }, { utilizationPct: 100, resetsAt: iso(-1) }), NOW);
    const t = tightest({ sevenDay: { utilizationPct: 22, resetsAt: iso(9000) } }, NOW, groups);
    expect(t.pct).toBe(22);
    // With only unknown windows there is no number at all, never 0% or 100%.
    const unknownOnly = quotaGroups({ groups: { gemini: { fiveHour: { unknown: true }, sevenDay: { unknown: true } } } }, NOW);
    expect(tightest(null, NOW, unknownOnly)).toBeNull();
  });

  it('the "most used" chip counts a group window, and a groups-only account counts as having usage', () => {
    const claude = { id: 'claude-1', nickname: 'Claude Max', email: 'c@example.com', framework: 'claude-code', status: 'active', loginCheck: 'ok',
      machineId: 'm1', machineNickname: 'Mac Studio', lastQuota: { measuredAt: iso(-3), sevenDay: { utilizationPct: 61, resetsAt: iso(3000) } } };
    const agyOnlyGroups = { source: 'antigravity-usage-page', measuredAt: iso(-5), groups: { 'claude-gpt': { fiveHour: { utilizationPct: 64, resetsAt: iso(170) }, sevenDay: { unknown: true } } } };
    const p = buildAccountsPage(ok({ accounts: [claude, row({ lastQuota: agyOnlyGroups })] }), NOW);
    expect(p.usageAccounts).toHaveLength(2);
    expect(p.facts[1]).toEqual({ n: '64%', label: 'most used · Antigravity' });
    const lower = buildAccountsPage(ok({ accounts: [claude, row({ lastQuota: groupsOnly({ utilizationPct: 30, resetsAt: iso(170) }) })] }), NOW);
    expect(lower.facts[1]).toEqual({ n: '61%', label: 'most used · Claude Max' });
  });

  it('one full model group does not raise an "out of room" notice; a full account-wide window does', () => {
    const fullGroup = buildAccountsPage(ok({ accounts: [row({ lastQuota: groupsOnly({ utilizationPct: 100, resetsAt: iso(170) }) })] }), NOW);
    expect(fullGroup.accounts[0].tight.pct).toBe(100);
    expect(fullGroup.notices).toEqual([]);
    const fullAccount = buildAccountsPage(ok({ accounts: [row({ lastQuota: { ...groupsOnly({ utilizationPct: 10 }), sevenDay: { utilizationPct: 100, resetsAt: iso(9000) } } })] }), NOW);
    expect(accountNotices(fullAccount.accounts, { now: NOW })[0].title).toMatch(/used up/);
  });

  it('each group has a short row name', () => {
    const groups = quotaGroups(groupsOnly({ utilizationPct: 1 }), NOW);
    expect(groups.map((g: { short: string }) => g.short)).toEqual(['Gemini', 'Claude & GPT']);
  });
});

describe('the row attention line (spec §6.3), only when something is not fine', () => {
  const at = (m: number) => ({ at: iso(m), lane: 'job', reason: 'quota-reserve' });
  const line = (homes: unknown, lastRefusal: unknown = null) => agyAccountDetails({ homes, lastRefusal }, NOW).attention;
  const ok = { state: 'verified' };

  it('is null when both homes are signed in and nothing was turned away in the last day', () => {
    expect(line({ review: ok, work: ok })).toBeNull();
    expect(line({ review: ok, work: { state: 'unverified' } })).toBeNull();
    expect(line({ review: ok, work: ok }, at(-60 * 25))).toBeNull();
    expect(line({}, null)).toBeNull(); // unknown states are not an alarm
  });

  it('names a home that is not signed in, not set up, signing in or drifting', () => {
    expect(line({ review: ok, work: { state: 'not-signed-in' } })).toBe('Work home not signed in yet; the agent is signing it in.');
    expect(line({ review: { state: 'no-home' }, work: ok })).toBe('Review home not set up yet; the agent is setting it up.');
    expect(line({ review: ok, work: { state: 'signing-in' } })).toBe('Work home signing in.');
    expect(line({ review: ok, work: { state: 'drift' } })).toBe('Work home signed in to a different account; the agent is fixing it.');
    expect(line({ review: { state: 'not-signed-in' }, work: { state: 'not-signed-in' } })).toBe('Both homes not signed in yet; the agent is signing them in.');
  });

  it('a home problem outranks a refusal, so there is only ever one line', () => {
    expect(line({ review: ok, work: { state: 'not-signed-in' } }, at(-5))).toBe('Work home not signed in yet; the agent is signing it in.');
  });

  it('a refusal in the last 24 h reads plainly, without the panel\'s parenthetical', () => {
    expect(line({ review: ok, work: ok }, at(-5))).toMatch(/^Last turned away .*: kept the reserve for your own use\.$/);
    expect(line({ review: ok, work: ok }, { at: iso(-5), lane: 'job', reason: 'reservation-cap' })).toMatch(/: too many open bookings\.$/);
  });
});
