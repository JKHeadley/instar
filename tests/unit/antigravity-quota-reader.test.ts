/**
 * The hourly Antigravity quota reader (antigravity parity, Helper 4).
 * - every antigravity-cli account is read in ITS OWN browser profile, resolved from the
 *   profile registry by exact identity (no account is hard-coded);
 * - a good page writes a snapshot with source antigravity-usage-page;
 * - any failure writes nothing (the last reading stays) and names its reason;
 * - the production page port drives a normal Chrome through the installed scripts and
 *   never a debugging port.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import {
  ANTIGRAVITY_ON_DEMAND_FRESH_MS,
  ANTIGRAVITY_READER_FAILOVER_STEP_MS,
  ANTIGRAVITY_REPLICATED_READING_FRESH_MS,
  FileBrowserProfileMutex,
  ANTIGRAVITY_QUOTA_ATTENTION_AFTER,
  ANTIGRAVITY_QUOTA_READ_INTERVAL_MS,
  ANTIGRAVITY_USAGE_ORIGIN,
  ANTIGRAVITY_USAGE_URL,
  antigravityQuotaAttentionKey,
  classifyAntigravityHost,
  AntigravityPageError,
  AntigravityQuotaReader,
  NormalChromePagePort,
  resolveAntigravityProfile,
  type ProfileRegistryLike,
} from '../../src/providers/adapters/antigravity-cli/quotaReader.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { AgyPeerAccountState } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const page = (email: string) =>
  `Settings ${email} Models & Usage Your plan: Google AI Pro You can upgrade ` +
  'Gemini Models Weekly Limit Remaining it will fully refresh in 6 days, 23 hours. 97% ' +
  'Five Hour Limit Remaining it will fully refresh in 4 hours, 57 minutes. 60% ' +
  'Claude and GPT models Weekly Limit Remaining 100% Five Hour Limit Remaining 100%';

const acct = (id: string, email: string, over: Partial<SubscriptionAccount> = {}): SubscriptionAccount => ({
  id, nickname: id, email, provider: 'google', framework: 'antigravity-cli', configHome: `/homes/${id}`,
  status: 'active', lastQuota: null, enrolledAt: '2026-12-01T00:00:00Z', version: 1, ...over,
}) as SubscriptionAccount;

const registry = (rows: Array<{ id: string; identity: string; dirExists?: boolean }>): ProfileRegistryLike => ({
  resolve(service, identity) {
    const exact = rows.find((r) => service === 'google' && r.identity === identity);
    if (exact) return { profile: { id: exact.id, accounts: [{ service: 'google', identity: exact.identity }] }, dirExists: exact.dirExists ?? true };
    // The real registry falls back to a service-only match; a single other Google profile comes back.
    if (rows.length === 1) return { profile: { id: rows[0].id, accounts: [{ service: 'google', identity: rows[0].identity }] }, dirExists: true };
    return rows.length > 1 ? { profile: null, ambiguous: true } : { profile: null };
  },
});

describe('resolveAntigravityProfile', () => {
  it('finds the profile that holds this exact identity (case-insensitive)', () => {
    const reg = registry([{ id: 'p-owner', identity: 'owner@example.com' }, { id: 'p-other', identity: 'other@example.com' }]);
    expect(resolveAntigravityProfile(reg, 'Owner@Example.com')).toEqual({ profileId: 'p-owner' });
  });
  it('refuses a service-only fallback that names another account', () => {
    expect(resolveAntigravityProfile(registry([{ id: 'p-other', identity: 'other@example.com' }]), 'owner@example.com'))
      .toEqual({ error: 'no-profile' });
  });
  it('reports a registered profile whose folder is gone', () => {
    expect(resolveAntigravityProfile(registry([{ id: 'p', identity: 'owner@example.com', dirExists: false }]), 'owner@example.com'))
      .toEqual({ error: 'profile-dir-missing' });
  });
});

function makeReader(accounts: SubscriptionAccount[], pages: Record<string, string | Error>) {
  const writes: Array<{ id: string; snap: AccountQuotaSnapshot }> = [];
  const reads: Array<{ profileId: string; url: string; origin: string }> = [];
  const reg = registry(accounts.filter((a) => a.email).map((a) => ({ id: `profile-${a.id}`, identity: a.email })));
  const reader = new AntigravityQuotaReader({
    listAccounts: () => accounts,
    writeSnapshot: (id, snap) => { writes.push({ id, snap }); },
    resolveProfile: (email) => resolveAntigravityProfile(reg, email),
    pages: {
      async readPageText(profileId, url, origin) {
        reads.push({ profileId, url, origin });
        const p = pages[profileId];
        if (p instanceof Error) throw p;
        return p ?? '';
      },
    },
    now: () => NOW,
  });
  return { reader, writes, reads };
}

describe('AntigravityQuotaReader', () => {
  it('reads every antigravity account in its own profile and writes its snapshot', async () => {
    const a1 = acct('agy-1', 'one@example.com');
    const a2 = acct('agy-2', 'two@example.com');
    const claude = { ...acct('claude-1', 'c@example.com'), framework: 'claude-code', provider: 'anthropic' } as SubscriptionAccount;
    const { reader, writes, reads } = makeReader([a1, claude, a2], {
      'profile-agy-1': page('one@example.com'),
      'profile-agy-2': page('two@example.com'),
    });
    const results = await reader.readAll();
    expect(results.map((r) => r.ok)).toEqual([true, true]);
    expect(reads.map((r) => r.profileId)).toEqual(['profile-agy-1', 'profile-agy-2']);
    expect(ANTIGRAVITY_USAGE_URL).toContain('settingsScreen=Usage');
    expect(reads[0]).toEqual(expect.objectContaining({ url: ANTIGRAVITY_USAGE_URL, origin: ANTIGRAVITY_USAGE_ORIGIN }));
    expect(writes.map((w) => w.id)).toEqual(['agy-1', 'agy-2']);
    expect(writes[0].snap.source).toBe('antigravity-usage-page');
    expect(writes[0].snap.groups?.gemini?.fiveHour).toEqual(expect.objectContaining({ utilizationPct: 40 }));
    expect(reader.lastResults()).toHaveLength(2);
  });

  it('a page naming another account writes nothing (wrong-identity)', async () => {
    const { reader, writes } = makeReader([acct('agy-1', 'one@example.com')], { 'profile-agy-1': page('someone-else@example.com') });
    const [r] = await reader.readAll();
    expect(r).toEqual(expect.objectContaining({ ok: false, reason: 'wrong-identity' }));
    expect(writes).toEqual([]);
  });

  it.each([
    ['a signed-out browser', new AntigravityPageError('signed-out', 'redirected'), 'signed-out'],
    ['a browser failure', new Error('boom'), 'browser-failed'],
    ['a page that is not the usage page', 'Welcome to Antigravity', 'not-usage-page'],
  ])('%s writes nothing and names the reason', async (_label, outcome, reason) => {
    const { reader, writes } = makeReader([acct('agy-1', 'one@example.com')], { 'profile-agy-1': outcome as string | Error });
    const [r] = await reader.readAll();
    expect(r).toEqual(expect.objectContaining({ ok: false, reason }));
    expect(writes).toEqual([]);
  });

  it('an account with no email is reported, never read in some other profile', async () => {
    const noEmail = acct('agy-1', '');
    const { reader, reads } = makeReader([noEmail], {});
    expect((await reader.readAll())[0]).toEqual(expect.objectContaining({ ok: false, reason: 'no-email' }));
    expect(reads).toEqual([]);
  });

  it('skips disabled accounts and coalesces overlapping passes', async () => {
    const { reader, reads } = makeReader([acct('agy-1', 'one@example.com'), acct('agy-2', 'two@example.com', { status: 'disabled' })], {
      'profile-agy-1': page('one@example.com'),
    });
    const [a, b] = await Promise.all([reader.readAll(), reader.readAll()]);
    expect(a).toBe(b);
    expect(reads).toHaveLength(1);
  });
});

describe('NormalChromePagePort', () => {
  function home(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ncp-'));
    const scripts = path.join(dir, '.instar', 'scripts', 'browser');
    fs.mkdirSync(scripts, { recursive: true });
    for (const f of ['chrome-launch.sh', 'chrome-js.sh', 'chrome-close.sh']) fs.writeFileSync(path.join(scripts, f), '#!/bin/sh\n');
    return dir;
  }
  const cleanup = (dir: string) => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/antigravity-quota-reader.test.ts:cleanup' });

  it('launches the profile normally, reads the origin-pinned page and marks the browser finished', async () => {
    const dir = home();
    try {
      const calls: Array<{ file: string; args: string[] }> = [];
      const port = new NormalChromePagePort({
        agentHome: dir, platform: 'darwin', sleep: async () => {},
        exec: async (file, args) => {
          calls.push({ file: path.basename(file), args });
          if (file.endsWith('chrome-launch.sh')) return { code: 0, stdout: 'launched', stderr: '' };
          if (file.endsWith('chrome-js.sh')) return { code: 0, stdout: JSON.stringify({ text: page('one@example.com'), totalChars: page('one@example.com').length, offset: 0 }), stderr: '' };
          return { code: 0, stdout: '', stderr: '' };
        },
      });
      const text = await port.readPageText('p-one', ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN);
      expect(text).toContain('Models & Usage');
      expect(calls[0]).toEqual({ file: 'chrome-launch.sh', args: ['--purpose', 'antigravity quota read', '--ttl-minutes', '10', 'p-one', ANTIGRAVITY_USAGE_URL] });
      expect(calls[1]).toEqual({ file: 'chrome-js.sh', args: ['p-one', '--read-page', ANTIGRAVITY_USAGE_ORIGIN, '0'] });
      expect(calls.at(-1)?.file).toBe('chrome-close.sh');
      // Never a debugging port or automation flag on any call.
      expect(calls.flatMap((c) => c.args).some((a) => /remote-debugging|--headless|cdp/i.test(a))).toBe(false);
    } finally { cleanup(dir); }
  });

  it('in an already-open browser opens a NEW tab, closes only that tab, and leaves the browser open', async () => {
    const dir = home();
    try {
      const calls: Array<{ file: string; args: string[] }> = [];
      const port = new NormalChromePagePort({
        agentHome: dir, platform: 'darwin', sleep: async () => {},
        exec: async (file, args) => {
          calls.push({ file: path.basename(file), args });
          if (file.endsWith('chrome-launch.sh')) return { code: 0, stdout: 'already running (url not opened: ...)', stderr: '' };
          if (args[1] === '--read-page') return { code: 0, stdout: JSON.stringify({ text: page('one@example.com'), totalChars: 10_000_000 }), stderr: '' };
          return { code: 0, stdout: 'ok', stderr: '' };
        },
      });
      await port.readPageText('p-one', ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN);
      expect(calls[1].file).toBe('open');
      expect(calls[1].args.slice(0, 4)).toEqual(['-g', '-na', 'Google Chrome', '--args']);
      expect(calls[1].args[4]).toBe(`--user-data-dir=${path.join(dir, '.instar', 'state', 'playwright-profiles', 'p-one')}`);
      const tagged = calls[1].args[5];
      expect(tagged.startsWith(`${ANTIGRAVITY_USAGE_URL}#instar-quota-`)).toBe(true);
      const tag = tagged.slice(tagged.indexOf('#') + 1);
      // The operator's own tab is never navigated.
      expect(calls.some((c) => c.args.some((a) => a.startsWith('location.href=')))).toBe(false);
      // The last call closes only the tab carrying this read's one-time tag.
      expect(calls.at(-1)?.file).toBe('chrome-js.sh');
      expect(calls.at(-1)?.args[1]).toContain(JSON.stringify(tag));
      expect(calls.at(-1)?.args[1]).toContain('window.close()');
      expect(calls.some((c) => c.file === 'chrome-close.sh')).toBe(false);
    } finally { cleanup(dir); }
  });

  it('a redirect to Google sign-in is reported as signed-out', async () => {
    const dir = home();
    try {
      const port = new NormalChromePagePort({
        agentHome: dir, platform: 'darwin', sleep: async () => {}, renderTimeoutMs: 50,
        exec: async (file) => file.endsWith('chrome-js.sh')
          ? { code: 3, stdout: 'ERR wrong-origin: active tab is on https://accounts.google.com, expected https://antigravity.google.com', stderr: '' }
          : { code: 0, stdout: 'launched', stderr: '' },
      });
      await expect(port.readPageText('p', ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN))
        .rejects.toEqual(expect.objectContaining({ name: 'AntigravityPageError', reason: 'signed-out' }));
    } finally { cleanup(dir); }
  });

  it('is unavailable off macOS', async () => {
    const port = new NormalChromePagePort({ agentHome: '/nowhere', platform: 'linux', exec: vi.fn() });
    await expect(port.readPageText('p', ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN))
      .rejects.toEqual(expect.objectContaining({ reason: 'browser-unavailable' }));
  });
});

describe('reader cadence, host check and Attention', () => {
  it('reads every 45 minutes, so a reading never passes the 60-minute staleness limit', () => {
    expect(ANTIGRAVITY_QUOTA_READ_INTERVAL_MS).toBe(45 * 60_000);
  });

  it('only antigravity.google.com and accounts.google.com are recognised hosts', () => {
    expect(classifyAntigravityHost('https://antigravity.google.com')).toBe('antigravity');
    expect(classifyAntigravityHost('https://accounts.google.com/v3/signin')).toBe('sign-in');
    expect(classifyAntigravityHost('https://antigravity.google.com.evil.example')).toBe('other');
    expect(classifyAntigravityHost('https://example.com')).toBe('other');
    expect(classifyAntigravityHost('not a url')).toBe('other');
  });

  it('a page that ends on any other host is wrong-site, never read or handed off', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ncp-site-'));
    try {
      const scripts = path.join(dir, '.instar', 'scripts', 'browser');
      fs.mkdirSync(scripts, { recursive: true });
      for (const f of ['chrome-launch.sh', 'chrome-js.sh', 'chrome-close.sh']) fs.writeFileSync(path.join(scripts, f), '#!/bin/sh\n');
      const port = new NormalChromePagePort({
        agentHome: dir, platform: 'darwin', sleep: async () => {},
        exec: async (file) => file.endsWith('chrome-js.sh')
          ? { code: 3, stdout: 'ERR wrong-origin: active tab is on https://phish.example, expected https://antigravity.google.com', stderr: '' }
          : { code: 0, stdout: 'launched', stderr: '' },
      });
      await expect(port.readPageText('p', ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN))
        .rejects.toEqual(expect.objectContaining({ reason: 'wrong-site' }));
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/antigravity-quota-reader.test.ts:site' });
    }
  });

  function failingReader(outcome: Error | string, opts: { handOff?: () => Promise<boolean>; profile?: boolean } = {}) {
    const raised: string[] = [];
    const resolved: string[] = [];
    const handOffs: string[] = [];
    let now = NOW;
    let page: Error | string = outcome;
    const reader = new AntigravityQuotaReader({
      listAccounts: () => [acct('agy-1', 'one@example.com')],
      writeSnapshot: () => {},
      resolveProfile: () => (opts.profile === false ? { error: 'no-profile' as const } : { profileId: 'p-one' }),
      pages: { async readPageText() { if (page instanceof Error) throw page; return page; } },
      now: () => now,
      raiseAttention: ({ key }) => { raised.push(key); },
      resolveAttention: (key) => { resolved.push(key); },
      ...(opts.handOff ? { handOffSignIn: async (i: { profileId: string }) => { handOffs.push(i.profileId); return opts.handOff!(); } } : {}),
    });
    return { reader, raised, resolved, handOffs, setPage: (p: Error | string) => { page = p; }, advance: (ms: number) => { now += ms; } };
  }

  it('raises ONE Attention item (key antigravity-quota:<accountId>) after 3 consecutive failures, and closes it on the next good read', async () => {
    const t = failingReader(new Error('boom'));
    for (let i = 0; i < ANTIGRAVITY_QUOTA_ATTENTION_AFTER - 1; i++) await t.reader.readAll();
    expect(t.raised).toEqual([]);
    await t.reader.readAll();
    await t.reader.readAll();
    expect(t.raised).toEqual([antigravityQuotaAttentionKey('agy-1')]);
    expect(antigravityQuotaAttentionKey('agy-1')).toBe('antigravity-quota:agy-1');
    t.setPage(page('one@example.com'));
    await t.reader.readAll();
    expect(t.resolved).toEqual(['antigravity-quota:agy-1']);
    expect(t.reader.consecutiveFailures('agy-1')).toBe(0);
  });

  it('the first good read after a restart closes an item raised before it, once; later good reads do not re-close', async () => {
    const t = failingReader(page('one@example.com'));
    await t.reader.readAll();
    await t.reader.readAll();
    expect(t.resolved).toEqual(['antigravity-quota:agy-1']);
  });

  it('an account whose browser profile is on another machine is not a fault here', async () => {
    const t = failingReader(new Error('unused'), { profile: false });
    for (let i = 0; i < 5; i++) await t.reader.readAll();
    expect(t.raised).toEqual([]);
    expect(t.reader.consecutiveFailures('agy-1')).toBe(0);
  });

  it('a signed-out page is handed to the sign-in procedure once, then backs off 1 h, 2 h ... after failures', async () => {
    const t = failingReader(new AntigravityPageError('signed-out', 'redirected'), { handOff: async () => false });
    const [first] = await t.reader.readAll();
    expect(first).toEqual(expect.objectContaining({ ok: false, reason: 'signed-out', detail: 'sign-in-handed-off' }));
    const [second] = await t.reader.readAll();
    expect(second).toEqual(expect.objectContaining({ detail: 'sign-in-pending' }));
    expect(t.handOffs).toEqual(['p-one']);
    t.advance(3_600_000 + 1);
    await t.reader.readAll();
    expect(t.handOffs).toHaveLength(2);
    t.advance(3_600_000 + 1); // the second failure waits 2 h
    await t.reader.readAll();
    expect(t.handOffs).toHaveLength(2);
  });
});

describe('round-6/7 brakes: mutex, budget, plan line', () => {
  function brakeReader(o: { mutexFree?: boolean; text?: () => Promise<string>; plan?: { v: string | null }; budgetMs?: number }) {
    const writes: AccountQuotaSnapshot[] = [];
    const plan = o.plan ?? { v: null };
    const reader = new AntigravityQuotaReader({
      listAccounts: () => [acct('agy-1', 'one@example.com')],
      writeSnapshot: (_id, snap) => { writes.push(snap); },
      resolveProfile: () => ({ profileId: 'p-one' }),
      pages: { readPageText: o.text ?? (async () => page('one@example.com')) },
      now: () => NOW,
      profileMutex: { tryAcquire: () => (o.mutexFree === false ? null : () => undefined) },
      planStore: { get: () => plan.v, set: (_id, v) => { plan.v = v; } },
      ...(o.budgetMs !== undefined ? { budgetMs: o.budgetMs } : {}),
    });
    return { reader, writes, plan };
  }

  it('a held profile mutex is a busy tick: nothing read, nothing written, not a fault', async () => {
    const t = brakeReader({ mutexFree: false });
    const [r] = await t.reader.readAll();
    expect(r).toEqual(expect.objectContaining({ ok: false, reason: 'busy' }));
    expect(t.writes).toEqual([]);
    expect(t.reader.consecutiveFailures('agy-1')).toBe(0);
    const free = brakeReader({ mutexFree: true });
    expect((await free.reader.readAll())[0].ok).toBe(true);
  });

  it('a page that never answers fails at the budget, writing nothing', async () => {
    const t = brakeReader({ text: () => new Promise(() => {}), budgetMs: 20 });
    const [r] = await t.reader.readAll();
    expect(r).toEqual(expect.objectContaining({ ok: false, reason: 'browser-failed' }));
    expect(t.writes).toEqual([]);
  });

  it('the first plan is recorded; a different plan makes the windows unknown until it is seen twice', async () => {
    const t = brakeReader({});
    expect((await t.reader.readAll())[0].ok).toBe(true);
    expect(t.plan.v).toBe('Google AI Pro');
    t.plan.v = 'Google AI Ultra';
    const [changed] = await t.reader.readAll();
    expect(changed).toEqual(expect.objectContaining({ ok: false, reason: 'plan-changed' }));
    expect(t.writes.at(-1)?.groups?.gemini?.fiveHour).toEqual({ unknown: true });
    expect(t.plan.v).toBe('Google AI Ultra');
    const [second] = await t.reader.readAll();
    expect(second).toEqual(expect.objectContaining({ ok: false, reason: 'plan-changed' }));
    expect(t.plan.v).toBe('Google AI Pro');
    expect((await t.reader.readAll())[0].ok).toBe(true);
  });
});

describe('D35: reader election and cadence', () => {
  const MIN = 60_000;
  function electionReader(o: { self: string; peers: AgyPeerAccountState[]; lastQuotaAtMs?: number | null; suspect?: boolean; live?: string[] }) {
    let now = NOW;
    const reads: string[] = [];
    const lastQuota = o.lastQuotaAtMs == null ? null : {
      source: 'antigravity-usage-page', measuredAt: new Date(o.lastQuotaAtMs).toISOString(),
      groups: { gemini: { fiveHour: { utilizationPct: 10, resetsAt: new Date(NOW + 3 * 3_600_000).toISOString() } } },
    } as AccountQuotaSnapshot;
    const reader = new AntigravityQuotaReader({
      listAccounts: () => [acct('agy-1', 'one@example.com', { lastQuota })],
      writeSnapshot: () => {},
      resolveProfile: () => ({ profileId: 'p-one' }),
      pages: { async readPageText() { reads.push('read'); return page('one@example.com'); } },
      now: () => now,
      selfMachineId: () => o.self,
      peerStates: () => o.peers,
      isSuspect: () => o.suspect === true,
      ...(o.live ? { liveMachineIds: () => o.live! } : {}),
    });
    return { reader, reads, advance: (ms: number) => { now += ms; } };
  }
  const holder = (machineId: string, fetchedAtMs = NOW, over: Partial<AgyPeerAccountState> = {}): AgyPeerAccountState =>
    ({ machineId, fetchedAtMs, snapshot: null, holdsProfile: true, readerEnabled: true, ...over });

  it('the lowest live holder running the reader is first in line; a peer without the reader or the profile does not count', () => {
    expect(electionReader({ self: 'm-b', peers: [holder('m-a')] }).reader.electionRank(acct('agy-1', 'one@example.com'))).toBe(1);
    expect(electionReader({ self: 'm-b', peers: [holder('m-a', NOW, { readerEnabled: false })] }).reader.electionRank(acct('agy-1', 'one@example.com'))).toBe(0);
    expect(electionReader({ self: 'm-b', peers: [holder('m-a', NOW, { holdsProfile: false })] }).reader.electionRank(acct('agy-1', 'one@example.com'))).toBe(0);
    expect(electionReader({ self: 'm-a', peers: [holder('m-b')] }).reader.electionRank(acct('agy-1', 'one@example.com'))).toBe(0);
  });

  it('round-8 P9: when /capability-registry names the readers, that list decides the line', () => {
    const r = (registry: string[] | null) => new AntigravityQuotaReader({
      listAccounts: () => [], writeSnapshot: () => {}, resolveProfile: () => ({ profileId: 'p' }),
      pages: { async readPageText() { return ''; } }, now: () => NOW,
      selfMachineId: 'm-b', peerStates: () => [holder('m-a')], registryReaders: () => registry,
    }).electionRank(acct('agy-1', 'one@example.com'));
    expect(r(['m-c'])).toBe(0);          // the registry does not list m-a: m-b leads
    expect(r(['m-a', 'm-c'])).toBe(1);
    expect(r(null)).toBe(1);             // no registry answer: the interim peer source
  });

  it('liveness comes from the pool view when given (a peer not in it is out of line)', () => {
    expect(electionReader({ self: 'm-b', peers: [holder('m-a')], live: ['m-b'] }).reader.electionRank(acct('agy-1', 'one@example.com'))).toBe(0);
    expect(electionReader({ self: 'm-b', peers: [holder('m-a', NOW - 3_600_000)], live: ['m-a', 'm-b'] }).reader.electionRank(acct('agy-1', 'one@example.com'))).toBe(1);
  });

  it('first in line reads once the newest good reading is 45 minutes old, not before', async () => {
    const fresh = electionReader({ self: 'm-a', peers: [], lastQuotaAtMs: NOW - 44 * MIN });
    expect(await fresh.reader.tick()).toEqual([]);
    const due = electionReader({ self: 'm-a', peers: [], lastQuotaAtMs: NOW - 45 * MIN });
    expect((await due.reader.tick()).map((r) => r.ok)).toEqual([true]);
  });

  it('second in line reads only past 60 minutes; third only 15 minutes after that (next in line, not all)', async () => {
    const at = (ageMin: number, self: string, peers: AgyPeerAccountState[]) => electionReader({ self, peers, lastQuotaAtMs: NOW - ageMin * MIN }).reader;
    expect(ANTIGRAVITY_REPLICATED_READING_FRESH_MS).toBe(60 * MIN);
    expect(await at(59, 'm-b', [holder('m-a')]).tick()).toEqual([]);
    expect((await at(60, 'm-b', [holder('m-a')]).tick()).length).toBe(1);
    const third = [holder('m-a'), holder('m-b')];
    expect(await at(60 + ANTIGRAVITY_READER_FAILOVER_STEP_MS / MIN - 1, 'm-c', third).tick()).toEqual([]);
    expect((await at(60 + ANTIGRAVITY_READER_FAILOVER_STEP_MS / MIN, 'm-c', third).tick()).length).toBe(1);
  });

  it('D63: the takeover check uses the newest successful attempt, suspect or not', async () => {
    // A fresh but suspect reading still proves the reader is alive: a non-reader skips.
    expect(await electionReader({ self: 'm-b', peers: [holder('m-a')], lastQuotaAtMs: NOW - 5 * MIN, suspect: true }).reader.tick()).toEqual([]);
    const peerSuspect = holder('m-a', NOW, { snapshot: { source: 'antigravity-usage-page', measuredAt: new Date(NOW - 5 * MIN).toISOString(), groups: { gemini: { fiveHour: { utilizationPct: 10, resetsAt: new Date(NOW + 3_600_000).toISOString() } } } } as AccountQuotaSnapshot, suspect: { gemini: true } });
    expect(await electionReader({ self: 'm-b', peers: [peerSuspect] }).reader.tick()).toEqual([]);
    // Past its waiting time (the reader went quiet) it takes over and reads, suspect or not.
    expect((await electionReader({ self: 'm-b', peers: [holder('m-a')], lastQuotaAtMs: NOW - 60 * MIN, suspect: true }).reader.tick()).length).toBe(1);
  });
});

describe('D36: on-demand reads', () => {
  it('returns a reading under 10 minutes old without reading; reads when older', async () => {
    const reads: string[] = [];
    let measuredAtMs = NOW - (ANTIGRAVITY_ON_DEMAND_FRESH_MS - 60_000);
    const reader = new AntigravityQuotaReader({
      listAccounts: () => [acct('agy-1', 'one@example.com', { lastQuota: { source: 'antigravity-usage-page', measuredAt: new Date(measuredAtMs).toISOString(), groups: { gemini: { fiveHour: { utilizationPct: 10, resetsAt: new Date(NOW + 3_600_000).toISOString() } } } } as AccountQuotaSnapshot })],
      writeSnapshot: () => {},
      resolveProfile: () => ({ profileId: 'p-one' }),
      pages: { async readPageText() { reads.push('read'); return page('one@example.com'); } },
      now: () => NOW,
    });
    expect((await reader.readOnDemand())[0]).toEqual(expect.objectContaining({ ok: true, measuredAt: new Date(measuredAtMs).toISOString() }));
    expect(reads).toEqual([]);
    measuredAtMs = NOW - ANTIGRAVITY_ON_DEMAND_FRESH_MS;
    await reader.readOnDemand();
    expect(reads).toEqual(['read']);
  });

  it('joins a read already in flight, and reads accounts one at a time', async () => {
    let active = 0;
    let maxActive = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const reader = new AntigravityQuotaReader({
      listAccounts: () => [acct('agy-1', 'one@example.com'), acct('agy-2', 'two@example.com')],
      writeSnapshot: () => {},
      resolveProfile: (email) => ({ profileId: `p-${email}` }),
      pages: {
        async readPageText(profileId) {
          calls += 1;
          active += 1; maxActive = Math.max(maxActive, active);
          if (calls === 1) await gate;
          active -= 1;
          return page(profileId.slice(2));
        },
      },
      now: () => NOW,
    });
    const all = reader.readAll();
    const onDemand = reader.readOnDemand('agy-2');
    const single = reader.readOne(acct('agy-2', 'two@example.com'));
    release();
    await Promise.all([all, onDemand, single]);
    expect(maxActive).toBe(1);
  });
});

describe('FileBrowserProfileMutex', () => {
  it('one holder at a time; released → free; a stale holder (old or dead pid) is taken over', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-mutex-'));
    try {
      let t = NOW;
      const m = new FileBrowserProfileMutex(dir, 10 * 60_000, () => t);
      const release = m.tryAcquire('p-one', 'quota read');
      expect(release).toBeTypeOf('function');
      expect(m.tryAcquire('p-one', 'sign-in')).toBeNull();
      release!();
      const again = m.tryAcquire('p-one', 'sign-in');
      expect(again).toBeTypeOf('function');
      t += 10 * 60_000 + 1;
      expect(m.tryAcquire('p-one', 'quota read')).toBeTypeOf('function');
      // A dead pid is stale at once.
      const lock = m.lockPath('p-two');
      fs.mkdirSync(lock, { recursive: true });
      fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: 2 ** 22 + 12345, atMs: t }));
      expect(m.tryAcquire('p-two', 'quota read')).toBeTypeOf('function');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/antigravity-quota-reader.test.ts:mutex' });
    }
  });
});

describe('D63: a suspect reading is refreshed by CLI /usage on the elected reader only', () => {
  const MIN = 60_000;
  function suspectReader(o: { self: string; peers?: AgyPeerAccountState[]; ageMin: number }) {
    let now = NOW;
    const reads: string[] = [];
    const checks: string[] = [];
    const reader = new AntigravityQuotaReader({
      listAccounts: () => [acct('agy-1', 'one@example.com', { lastQuota: { source: 'antigravity-usage-page', measuredAt: new Date(NOW - o.ageMin * MIN).toISOString(), groups: { gemini: { fiveHour: { utilizationPct: 10, resetsAt: new Date(NOW + 3 * 3_600_000).toISOString() } } } } as AccountQuotaSnapshot })],
      writeSnapshot: () => {},
      resolveProfile: () => ({ profileId: 'p-one' }),
      pages: { async readPageText() { reads.push('page'); return page('one@example.com'); } },
      now: () => now,
      selfMachineId: () => o.self,
      peerStates: () => o.peers ?? [],
      isSuspect: () => true,
      cliUsageCheck: (id) => { checks.push(id); },
    });
    return { reader, reads, checks, advance: (ms: number) => { now += ms; } };
  }
  const holder = (machineId: string): AgyPeerAccountState => ({ machineId, fetchedAtMs: NOW, snapshot: null, holdsProfile: true, readerEnabled: true });

  it('the reader asks CLI /usage instead of reading the page, once per cadence per account', async () => {
    const t = suspectReader({ self: 'm-a', ageMin: 45 });
    expect(await t.reader.tick()).toEqual([]);
    expect(t.reads).toEqual([]);
    expect(t.checks).toEqual(['agy-1']);
    expect(t.reader.requestSuspectCheck('agy-1')).toBe(false); // deduped
    t.advance(44 * MIN);
    expect(t.reader.requestSuspectCheck('agy-1')).toBe(false);
    t.advance(MIN);
    expect(t.reader.requestSuspectCheck('agy-1')).toBe(true);
    expect(t.checks).toEqual(['agy-1', 'agy-1']);
  });

  it('a machine that is not the reader never asks', () => {
    const t = suspectReader({ self: 'm-b', peers: [holder('m-a')], ageMin: 5 });
    expect(t.reader.requestSuspectCheck('agy-1')).toBe(false);
    expect(t.checks).toEqual([]);
  });
});
