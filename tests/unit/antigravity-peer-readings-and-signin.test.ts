/**
 * The three "built but not connected" Antigravity pieces (Helper 4):
 *  - cross-machine readings reach placement (AntigravityPeerReadings → gate.peerReadings);
 *  - a signed-out usage page is handed to the standard sign-in procedure (one helper per profile);
 *  - the server's attention resolve closes only an item that is still open.
 * Both sides of each boundary.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import {
  AntigravityPeerReadings,
  agyMachineReadiness,
  agyReadingsFromPoolBody,
  agyStatesFromQuotaBody,
  agyCanaryRecordsFromQuotaBody,
  judgeAgyCreditChange,
  ANTIGRAVITY_PEER_READING_MAX_AGE_MS,
  ANTIGRAVITY_PEER_WALL_CAP_MS,
} from '../../src/providers/adapters/antigravity-cli/peerReadings.js';
import { decideAgentSessionPlacement } from '../../src/core/agentSessionPlacement.js';
import { AntigravityQuotaGate, placeAntigravityWork } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import {
  agySignInHelperName,
  buildAgySignInPrompt,
  makeAgySignInHandOff,
  AGY_SIGNIN_HELPER_MAX_MINUTES,
} from '../../src/providers/adapters/antigravity-cli/signInHandOff.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const key = (id: string) => `antigravity-cli\u0000${id}@example.com`;
const iso = (m: number) => new Date(NOW + m * 60_000).toISOString();

function reading(fiveRemaining: number, measuredMin: number, source = 'antigravity-usage-page'): AccountQuotaSnapshot {
  return {
    source,
    measuredAt: iso(measuredMin),
    groups: { gemini: { fiveHour: { utilizationPct: 100 - fiveRemaining, resetsAt: iso(200) }, sevenDay: { utilizationPct: 10, resetsAt: iso(5000) } } },
  } as AccountQuotaSnapshot;
}

function poolBody(rows: Array<{ id: string; framework: string; lastQuota?: unknown; email?: string }>) {
  return { enabled: true, accounts: rows.map((r) => ({ email: `${r.id}@example.com`, ...r })) };
}

function agyAccount(id: string, lastQuota: AccountQuotaSnapshot | null): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`, provider: 'google', framework: 'antigravity-cli',
    configHome: `/homes/${id}`, status: 'active', lastQuota, enrolledAt: iso(-100000), version: 1,
  } as SubscriptionAccount;
}

describe('agyReadingsFromPoolBody', () => {
  it('keeps an Antigravity account reading and nothing else', () => {
    const m = agyReadingsFromPoolBody(poolBody([
      { id: 'agy-1', framework: 'antigravity-cli', lastQuota: reading(50, -5) },
      { id: 'claude-1', framework: 'claude-code', lastQuota: reading(50, -5) },
      { id: 'agy-2', framework: 'antigravity-cli', lastQuota: { source: 'claude-code-usage-screen', measuredAt: iso(-1) } },
      { id: 'agy-3', framework: 'antigravity-cli' },
    ]), NOW);
    expect([...m.keys()]).toEqual([key('agy-1')]);
  });

  it('accepts the CLI /usage source too', () => {
    const m = agyReadingsFromPoolBody(poolBody([{ id: 'agy-1', framework: 'antigravity-cli', lastQuota: reading(50, -5, 'antigravity-cli-usage') }]), NOW);
    expect(m.has(key('agy-1'))).toBe(true);
  });

  it('D46: drops a reading more than 2 minutes in the future, clamps a smaller skew to the receive time, drops one older than a day', () => {
    const m = agyReadingsFromPoolBody(poolBody([
      { id: 'future', framework: 'antigravity-cli', lastQuota: reading(50, 3) },
      { id: 'skew-ok', framework: 'antigravity-cli', lastQuota: reading(50, 1) },
      { id: 'old', framework: 'antigravity-cli', lastQuota: reading(50, -(ANTIGRAVITY_PEER_READING_MAX_AGE_MS / 60_000) - 1) },
    ]), NOW);
    expect([...m.keys()]).toEqual([key('skew-ok')]);
    expect(m.get(key('skew-ok'))?.measuredAt).toBe(iso(0));
  });

  it('tolerates a malformed body', () => {
    expect(agyReadingsFromPoolBody(null, NOW).size).toBe(0);
    expect(agyReadingsFromPoolBody({ accounts: 'x' }, NOW).size).toBe(0);
  });
});

describe('AntigravityPeerReadings', () => {
  type Reply = { ok: boolean; status?: number; body?: unknown; throws?: boolean };
  function fetchFrom(byUrl: (url: string) => Reply | undefined) {
    const calls: Array<{ url: string; auth?: string }> = [];
    const fetchImpl = async (url: string, init?: { headers?: Record<string, string> }) => {
      calls.push({ url, auth: init?.headers?.Authorization });
      const r = byUrl(url);
      if (!r || r.throws) throw new Error('unreachable');
      return { ok: r.ok, status: r.status ?? (r.ok ? 200 : 503), json: async () => r.body };
    };
    return { calls, fetchImpl };
  }
  const quotaBody = (over: Record<string, unknown> = {}) => ({
    machineId: 'm-mini', readerRunning: true, thresholds: { minFiveHourPct: 25, minWeeklyPct: 15 },
    accounts: [{ accountId: 'row-on-mini', email: 'One@Example.com', framework: 'antigravity-cli', snapshot: reading(5, -2), holdsProfile: true,
      homes: { work: { state: 'verified' } },
      groups: { gemini: { wall: { untilMs: NOW + 3_600_000, setAtMs: NOW - 60_000, setBy: 'm-mini' }, outstanding: { fiveHourPct: 6, weeklyPct: 1.5 }, suspect: true } }, ...over }],
  });

  it("asks each peer's quota route with the bearer token and keeps its state by email (never row id)", async () => {
    const f = fetchFrom(() => ({ ok: true, body: quotaBody() }));
    const pr = new AntigravityPeerReadings({ peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042/' }], fetchImpl: f.fetchImpl, authToken: 'tok', now: () => NOW });
    await pr.refresh();
    expect(f.calls).toEqual([{ url: 'http://mini:4042/subscription-pool/antigravity/quota', auth: 'Bearer tok' }]);
    const [st] = pr.states('one@example.com');
    expect(st).toEqual(expect.objectContaining({ machineId: 'm-mini', holdsProfile: true, readerEnabled: true, workSignedIn: true, reserve: { minFiveHourPct: 25, minWeeklyPct: 15 } }));
    expect(st.walls?.gemini).toEqual({ untilMs: NOW + 3_600_000, setAtMs: NOW - 60_000, setBy: 'm-mini' });
    expect(st.outstanding?.gemini).toEqual({ fiveHourPct: 6, weeklyPct: 1.5 });
    expect(st.suspect).toEqual({ gemini: true });
    expect(pr.readings('one@example.com')).toHaveLength(1);
    expect(pr.states('row-on-mini')).toEqual([]);
  });

  it('a peer without the route (404) is read for readings only, from its plain pool view', async () => {
    const f = fetchFrom((url) => (url.endsWith('/antigravity/quota') ? { ok: false, status: 404 } : { ok: true, body: poolBody([{ id: 'agy-1', framework: 'antigravity-cli', lastQuota: reading(5, -2) }]) }));
    const pr = new AntigravityPeerReadings({ peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042' }], fetchImpl: f.fetchImpl, authToken: 't', now: () => NOW });
    await pr.refresh();
    expect(f.calls.map((c) => c.url)).toEqual(['http://mini:4042/subscription-pool/antigravity/quota', 'http://mini:4042/subscription-pool']);
    expect(pr.readings('agy-1@example.com')).toHaveLength(1);
    expect(pr.states('agy-1@example.com')[0].walls).toBeUndefined();
  });

  it('a dark peer keeps its last good state; a peer that left the pool is forgotten', async () => {
    let reply: Reply = { ok: true, body: quotaBody() };
    let peers = [{ machineId: 'm-mini', url: 'http://mini:4042' }];
    const pr = new AntigravityPeerReadings({ peers: () => peers, fetchImpl: (url, init) => fetchFrom(() => reply).fetchImpl(url, init), authToken: 't', now: () => NOW });
    await pr.refresh();
    reply = { ok: false, status: 503 };
    await pr.refresh();
    expect(pr.states('one@example.com')).toHaveLength(1);
    reply = { ok: true, throws: true };
    await pr.refresh();
    expect(pr.states('one@example.com')).toHaveLength(1);
    peers = [];
    await pr.refresh();
    expect(pr.states('one@example.com')).toEqual([]);
  });

  it('a throwing peer list means local state only (no throw)', async () => {
    const pr = new AntigravityPeerReadings({ peers: () => { throw new Error('no mesh'); }, fetchImpl: async () => { throw new Error('unused'); }, authToken: 't', now: () => NOW });
    await expect(pr.refresh()).resolves.toBeUndefined();
    expect(pr.states('one@example.com')).toEqual([]);
  });

  it("wired as the gate's peerStates, a newer peer reading below threshold fails the work over; an older one does not override the local reading", async () => {
    const f = fetchFrom(() => ({ ok: true, body: quotaBody({ groups: {} }) }));
    const pr = new AntigravityPeerReadings({ peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042' }], fetchImpl: f.fetchImpl, authToken: 't', now: () => NOW });
    await pr.refresh();
    const gate = new AntigravityQuotaGate({ peerStates: (a) => pr.states(a.email) });
    const local = (q: AccountQuotaSnapshot) => ({ ...agyAccount('agy-1', q), email: 'one@example.com' }) as SubscriptionAccount;
    expect(placeAntigravityWork([local(reading(90, -60))], { lane: 'job', nowMs: NOW, gate }).kind).toBe('fallback');
    expect(placeAntigravityWork([local(reading(90, -1))], { lane: 'job', nowMs: NOW, gate }).kind).toBe('antigravity');
  });

  it("D46: a peer wall's until is capped at receive + 5 h, or the weekly reset when later", () => {
    const far = NOW + 48 * 3_600_000;
    const body = (weeklyReset: number) => quotaBody({
      snapshot: { ...reading(5, -2), groups: { gemini: { fiveHour: { utilizationPct: 95, resetsAt: iso(60) }, sevenDay: { utilizationPct: 100, resetsAt: new Date(weeklyReset).toISOString() } } } },
      groups: { gemini: { wall: { untilMs: far, setAtMs: NOW + 10 * 60_000 } } },
    });
    const capped = agyStatesFromQuotaBody(body(NOW + 3_600_000), 'm', NOW).get(key('one'))!;
    expect(capped.walls?.gemini).toEqual({ untilMs: NOW + ANTIGRAVITY_PEER_WALL_CAP_MS, setAtMs: NOW });
    const weekly = agyStatesFromQuotaBody(body(NOW + 30 * 3_600_000), 'm', NOW).get(key('one'))!;
    expect(weekly.walls?.gemini?.untilMs).toBe(NOW + 30 * 3_600_000);
  });

  it('D37: a wall push reaches every peer with only framework and email; a notice pulls only for an account held here', async () => {
    const posts: Array<{ url: string; body: string }> = [];
    const f = fetchFrom(() => ({ ok: true, body: quotaBody() }));
    const pr = new AntigravityPeerReadings({
      peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042/' }, { machineId: 'm-lap', url: 'http://lap:4042' }],
      fetchImpl: f.fetchImpl, authToken: 't', now: () => NOW,
      postImpl: async (url, init) => { posts.push({ url, body: init.body }); if (url.includes('lap')) throw new Error('dark'); return {}; },
    });
    await pr.pushWall('One@Example.com');
    expect(posts.map((p) => p.url)).toEqual(['http://mini:4042/subscription-pool/antigravity/quota/wall-notice', 'http://lap:4042/subscription-pool/antigravity/quota/wall-notice']);
    expect(JSON.parse(posts[0].body)).toEqual({ framework: 'antigravity-cli', email: 'one@example.com' });
    expect(pr.onWallNotice('antigravity-cli', 'one@example.com', (e) => e === 'one@example.com')).toBe(true);
    expect(pr.onWallNotice('antigravity-cli', 'other@example.com', (e) => e === 'one@example.com')).toBe(false);
    expect(pr.onWallNotice('claude-code', 'one@example.com', () => true)).toBe(false);
  });

  it('D59: a machine is ready for pinned Antigravity work when it runs the reader and a work home is signed in', async () => {
    const f = fetchFrom((url) => (url.includes('mini') ? { ok: true, body: quotaBody() } : { ok: true, body: { ...quotaBody(), readerRunning: false } }));
    const pr = new AntigravityPeerReadings({ peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042' }, { machineId: 'm-lap', url: 'http://lap:4042' }], fetchImpl: f.fetchImpl, authToken: 't', now: () => NOW });
    await pr.refresh();
    const ready = agyMachineReadiness({ selfMachineId: 'm-self', selfEnabled: false, peers: pr });
    expect(ready('m-mini')).toBe(true);
    expect(ready('m-lap')).toBe(false);
    expect(ready('m-unknown')).toBeNull();
    expect(ready('m-self')).toBe(false);
  });
});

describe('round 8: the pull carries the agent-wide reserve, canary records and runs', () => {
  const canary = (over: Record<string, unknown> = {}) => ({
    key: { cdHash: 'cd1', macosBuild: '25G', argvHash: 'av1' }, outcome: 'pass', coreOutcome: 'pass', externalFetch: 'denied',
    expiresAt: iso(60 * 24), ranAt: iso(-60), agyVersion: '1.2.3', ...over,
  });

  it("D66/D67: hands the peer's reserve record and unexpired, well-formed canary records to their owners", async () => {
    const reserves: unknown[] = [];
    const canaries: Array<{ n: number; m: string }> = [];
    const body = { machineId: 'm-mini', accounts: [], agentReserve: { generation: 2 }, canaryRecords: [canary(), canary({ expiresAt: iso(-1) }), canary({ key: 'flat-string' }), canary({ outcome: 'maybe' })] };
    const pr = new AntigravityPeerReadings({
      peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042' }],
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => body }),
      authToken: 't', now: () => NOW,
      onPeerReserve: (raw) => { reserves.push(raw); },
      onPeerCanaryRecords: async (records, machineId) => { canaries.push({ n: records.length, m: machineId }); },
    });
    await pr.firstPull(1000);
    expect(reserves).toEqual([{ generation: 2 }]);
    expect(canaries).toEqual([{ n: 1, m: 'm-mini' }]);
    expect(pr.canaryRecords()).toEqual([expect.objectContaining({ machineId: 'm-mini', outcome: 'pass', externalFetch: 'denied' })]);
  });

  it('agyCanaryRecordsFromQuotaBody keeps the route shape helper C publishes', () => {
    expect(agyCanaryRecordsFromQuotaBody({ canaryRecords: [canary({ externalFetch: null })] }, NOW)).toEqual([
      { key: { cdHash: 'cd1', macosBuild: '25G', argvHash: 'av1' }, outcome: 'pass', coreOutcome: 'pass', externalFetch: null, expiresAt: iso(60 * 24), ranAt: iso(-60), agyVersion: '1.2.3' },
    ]);
    expect(agyCanaryRecordsFromQuotaBody({}, NOW)).toEqual([]);
  });

  it('firstPull resolves within its bound even when a peer never answers', async () => {
    const pr = new AntigravityPeerReadings({
      peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042' }],
      fetchImpl: () => new Promise(() => {}), authToken: 't', now: () => NOW, timeoutMs: 50,
    });
    const t0 = Date.now();
    await pr.firstPull(30);
    expect(Date.now() - t0).toBeLessThan(5_000);
  });

  it("D64: a peer's runs are parsed, bounded, and a future time is clamped to the receive time", () => {
    const body = { accounts: [{ email: 'one@example.com', framework: 'antigravity-cli', runs: [{ fromMs: NOW - 60_000, toMs: null }, { fromMs: NOW + 10_000, toMs: NOW + 20_000 }, { junk: 1 }] }] };
    const st = agyStatesFromQuotaBody(body, 'm', NOW).get(key('one'))!;
    // D110: clamped to the receive time, then padded by the peer's skew (at least 2 min).
    const pad = 2 * 60_000;
    expect(st.runs).toEqual([{ fromMs: NOW - 60_000 - pad, toMs: null }, { fromMs: NOW - pad, toMs: NOW + pad }]);
  });

  it('D64: judgeAgyCreditChange pulls the peers once before judging a drop, and not for a rise', async () => {
    let pulls = 0;
    const pr = new AntigravityPeerReadings({
      peers: () => [{ machineId: 'm-mini', url: 'http://mini:4042' }],
      fetchImpl: async () => { pulls += 1; return { ok: true, status: 200, json: async () => ({ accounts: [{ email: 'agy-1@example.com', framework: 'antigravity-cli', runs: [] }] }) }; },
      authToken: 't', now: () => NOW,
    });
    const gate = new AntigravityQuotaGate({ peerStates: (a) => pr.states(a.email) });
    const a = agyAccount('agy-1', null);
    const drop = await judgeAgyCreditChange(a, { fromMs: NOW - 600_000, toMs: NOW - 60_000, before: 100, after: 90 }, { gate, peers: pr, now: () => NOW });
    expect(pulls).toBe(1);
    expect(drop.verdict).toBe('unattributed-account-activity');
    const rise = await judgeAgyCreditChange(a, { fromMs: NOW - 600_000, toMs: NOW - 60_000, before: 90, after: 100 }, { gate, peers: pr, now: () => NOW });
    expect(pulls).toBe(1);
    expect(rise.verdict).toBe('new-baseline');
  });
});

describe('D59: cross-machine placement prefers machines ready for the pinned framework', () => {
  const cap = (machineId: string) => ({ machineId, nickname: machineId, online: true, loadPerCore: 0.1, capturedAt: new Date().toISOString() }) as never;
  it('a peer known not ready never receives the work; with no readiness check nothing changes', () => {
    const d = decideAgentSessionPlacement({ capacities: [cap('self'), cap('peer')], selfMachineId: 'self', workWeight: 'standard', frameworkReady: (id) => (id === 'peer' ? false : true) });
    expect(d.peers.find((p) => p.machineId === 'peer')).toEqual(expect.objectContaining({ eligible: false, reason: 'framework-not-ready' }));
    const plain = decideAgentSessionPlacement({ capacities: [cap('self'), cap('peer')], selfMachineId: 'self', workWeight: 'standard' });
    expect(plain.peers.find((p) => p.machineId === 'peer')?.reason).not.toBe('framework-not-ready');
  });
});

describe('signed-out usage page → the sign-in procedure', () => {
  const input = { accountId: 'agy-1', email: 'one@example.com', profileId: 'justin-gmail-google' };

  it('starts one helper session for the profile with the /subscription-signin brief', async () => {
    const spawned: Array<{ name: string; prompt: string; maxDurationMinutes: number }> = [];
    const running: string[] = [];
    const handOff = makeAgySignInHandOff({
      spawn: async (s) => { spawned.push(s); running.push(s.name); return `tmux-${s.name}`; },
      runningSessionNames: () => running,
      serverPort: 4042,
      usageUrl: 'https://antigravity.google.com/remote',
    });
    expect(await handOff(input)).toBe(true);
    expect(await handOff(input)).toBe(true); // already running: no second helper
    expect(spawned).toHaveLength(1);
    expect(spawned[0].name).toBe(agySignInHelperName('justin-gmail-google'));
    expect(spawned[0].maxDurationMinutes).toBe(AGY_SIGNIN_HELPER_MAX_MINUTES);
    expect(spawned[0].prompt).toContain('/subscription-signin');
    expect(spawned[0].prompt).toContain('one@example.com');
    expect(spawned[0].prompt).toContain('/subscription-pool/antigravity/quota/read');
  });

  it('a refused spawn (capacity) resolves false so the reader backs off', async () => {
    const handOff = makeAgySignInHandOff({
      spawn: async () => { throw new Error('capacity'); },
      runningSessionNames: () => [],
      serverPort: 4042,
      usageUrl: 'https://antigravity.google.com/remote',
    });
    expect(await handOff(input)).toBe(false);
  });

  it("the brief keeps agy's own sign-in out of scope and uses a normal browser", () => {
    const p = buildAgySignInPrompt(input, 'https://antigravity.google.com/remote', 4042);
    expect(p).toMatch(/Do NOT read, copy or open anything in the account's Antigravity CLI folder/);
    expect(p).toMatch(/NORMAL Chrome/);
    expect(p).toMatch(/stop and report it once/);
  });

  it('helper names are stable and safe', () => {
    expect(agySignInHelperName('Justin Gmail/Google')).toBe('agy-signin-justin-gmail-google');
    expect(agySignInHelperName('***')).toBe('agy-signin-profile');
  });
});

describe('server wiring (static)', () => {
  // The Antigravity boot phases live in antigravityWiring.ts (server.ts is at the TS2563 limit).
  const agyMod = fs.readFileSync(path.join(__dirname, '../../src/commands/antigravityWiring.ts'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8') + agyMod;
  it('passes peer states, the attention resolve, the sign-in hand-off and the wall push to the Antigravity reader and gate', () => {
    expect(server).toMatch(/peerStates: \(account\) => agyPeerReadings\.states\(account\.email\)/);
    expect(server).toMatch(/peerStates: \(email\) => agyPeerReadings\.states\(email\)/);
    expect(server).toMatch(/agyPeerReadings\.start\(\)/);
    expect(server).toMatch(/agyPeerReadings\.pushWall\(/);
    expect(server).toMatch(/setActiveAntigravityPeerReadings\(agyPeerReadings\)/);
    expect(server).toMatch(/resolveAttention: \(key\) => L\.meshAttentionResolve\(\)\?\.\(key,/);
    expect(server).toMatch(/handOffSignIn: _antigravitySignInHandOff/);
    expect(server).toMatch(/profileMutex: new FileBrowserProfileMutex\(config\.stateDir\)/);
    expect(server).toMatch(/fallbackReady: agyFallbackReady/);
    expect(server).toMatch(/updateChecker\.addBeforeDowngrade\(/);
    expect(server).toMatch(/updateChecker\.addDowngradeGuard\(makeAgyDowngradeGuard\(/);
    // The chain (threadline-machine-local-pairing-policy item 6): no set* call may replace other guards.
    expect(agyMod).not.toMatch(/updateChecker\.set(BeforeDowngrade|DowngradeGuard)\(/);
  });
  it('F4: the reader starts only when enabledFrameworks includes antigravity-cli (pool rows alone never start it)', () => {
    const block = agyMod.slice(agyMod.indexOf('Antigravity quota gate + reader'), agyMod.indexOf('Rollback move-aside (antigravity-ai-pro-lane'));
    expect(block).toMatch(/const agyEnabled = \(config\.enabledFrameworks \?\? \[\]\)\.includes\(AGY_POOL_FRAMEWORK/);
    expect(block).not.toMatch(/agyEnabled = [^;]*subscriptionPool/);
    expect(block).toMatch(/if \(agyEnabled\) \{\s*agyPeerReadings\.start\(\)/);
  });
  it('the resolve closes only an item that is still open, as cause-cleared', () => {
    const block = server.slice(server.indexOf('_meshAttentionResolve = (id, resolution) =>'), server.indexOf('_meshAttentionResolve = (id, resolution) =>') + 600);
    expect(block).toMatch(/row\.status !== 'DONE' && row\.status !== 'WONT_DO'/);
    expect(block).toMatch(/closedBy: 'cause-cleared'/);
  });
});
