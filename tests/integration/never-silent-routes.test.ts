/**
 * Integration (docs/specs/never-silent-conversation.md §6): GET /never-silent/incidents over the
 * real HTTP pipeline, and "exactly one notice" when the judge throws, never returns, or cannot
 * tell — the action never blocks the notice.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildNeverSilent, neverSilentConfig, type NeverSilentWiringInput } from '../../src/monitoring/neverSilent/neverSilentWiring.js';
import { setNeverSilentInstance } from '../../src/server/neverSilentRoutes.js';
import type { IntelligenceProvider, InstarConfig } from '../../src/core/types.js';

const dirs: string[] = [];
const servers: AgentServer[] = [];
afterAll(async () => {
  setNeverSilentInstance(null);
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/never-silent-routes.test.ts' });
});

function setup(referee: IntelligenceProvider | null, over: Partial<NeverSilentWiringInput> = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'ns-int-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs', 'server-data']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  const config = {
    projectName: 'ns-int', projectDir: dir, stateDir, port: 0, developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, monitoring: {},
  } as unknown as InstarConfig;
  const sm = createMockSessionManager() as never as { on?: unknown };
  sm.on = () => undefined;
  const server = new AgentServer({ config, sessionManager: sm as never, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), commitmentTracker: new CommitmentTracker({ stateDir }) } as never);
  servers.push(server);
  let t = 5_000_000;
  const sent: string[] = [];
  const ns = buildNeverSilent({
    stateDir, logsDir: path.join(dir, 'logs'),
    config: () => ({ enabled: true, judge: true, actions: true, frameworkFallback: true, confidenceFloor: 0.8, noticeAfterMs: 60_000 }),
    sessionForTelegramTopic: () => 'agent-topic', sessionForSlackChannel: () => null,
    sessionFacts: () => ({ framework: 'claude-code', accountId: 'a', configHome: null, alive: true, startedAt: 1 }),
    isProtected: () => false,
    capturePane: () => '> ',
    poolAccounts: () => [{ id: 'c', framework: 'codex-cli', configHome: '/h/c', status: 'active' }],
    loginCheck: () => 'ok',
    observeLoginExpired: async () => {}, repairStarted: () => false, swap: async () => ({ swapped: false }),
    profileFor: () => null, writeFramework: async () => true, respawnTopic: async () => true,
    readJevKey: () => null, refereeFor: () => referee,
    sendTelegramNotice: async (_topic, text) => { sent.push(text); return String(sent.length); },
    sendSlackNotice: async () => null,
    now: () => t,
    ...over,
  });
  setNeverSilentInstance({ store: ns.store, enabled: () => true });
  return { server, ns, sent, advance: (ms: number) => { t += ms; } };
}

const cases: Array<[string, IntelligenceProvider | null]> = [
  ['throws', { evaluate: async () => { throw new Error('down'); } } as unknown as IntelligenceProvider],
  ['returns undetermined (unparseable)', { evaluate: async () => 'no idea' } as unknown as IntelligenceProvider],
];

describe('never-silent HTTP pipeline', () => {
  for (const [name, referee] of cases) {
    it(`an unanswered message yields exactly one notice when the judge ${name}`, async () => {
      const h = setup(referee);
      h.ns.observeLogged('telegram', '42', { messageId: '1', text: 'hi', fromUser: true });
      h.advance(61_000);
      await h.ns.watcher.tick();
      await h.ns.watcher.tick();
      expect(h.sent).toHaveLength(1);
      const res = await request(h.server.getApp()).get('/never-silent/incidents?open=1');
      expect(res.status).toBe(200);
      expect(res.body.counts.openObligations).toBe(1);
      expect(res.body.obligations[0]).toMatchObject({ state: 'told-pending', text: null });
      expect(res.body.incidents[0].notices).toHaveLength(1);
    });
  }

  it('questions that went down with another machine: one sentence without a promise, once, no judge and no move; an open message here keeps its own handling', async () => {
    const asked: string[] = [], moved: string[] = [];
    const h = setup({ evaluate: async () => { asked.push('judge'); return '{"class":"usage-or-subscription-wall","confidence":0.99,"actions":"none"}'; } } as unknown as IntelligenceProvider,
      { swap: async () => { moved.push('account'); return { swapped: true }; }, writeFramework: async () => { moved.push('engine'); return true; } });
    const lost = [{ id: '5', at: 4_000_000 }, { id: '6', at: 4_100_000 }];
    await h.ns.tellLost('telegram', '42', lost);
    await h.ns.tellLost('telegram', '42', lost);
    for (let i = 0; i < 8; i++) { h.advance(61_000); await h.ns.watcher.tick(); }
    expect(h.sent).toEqual(["The computer that had your last 2 messages stopped working before they were answered, and I can't read them from here. Please send them again."]);
    expect([asked, moved]).toEqual([[], []]);
    h.ns.observeLogged('telegram', '42', { messageId: '7', text: 'hi', fromUser: true });
    h.advance(61_000);
    await h.ns.watcher.tick();
    expect(asked.length).toBeGreaterThan(0);
    expect(h.ns.store.openFor('telegram', '42').map((o) => o.inboundMessageId)).toEqual(['7']);
  });

  describe('an agent with one account, no Jev key and no settings', () => {
    const usual = (over: Partial<NeverSilentWiringInput> = {}) => {
      const asked: string[] = [];
      const moved: string[] = [];
      let alive = true;
      const h = setup(null, {
        config: () => neverSilentConfig(undefined),
        sessionFacts: () => ({ framework: 'claude-code', accountId: null, configHome: null, alive, startedAt: 1 }),
        poolAccounts: () => [{ id: 'only', framework: 'claude-code', configHome: '/h/only', status: 'active' }],
        refereeFor: (fw) => ({ evaluate: async () => { asked.push(fw); return '{"class":"engine-login","confidence":0.99,"actions":"none"}'; } }) as unknown as IntelligenceProvider,
        swap: async () => { moved.push('account'); return { swapped: true }; },
        writeFramework: async () => { moved.push('engine'); return true; },
        ...over,
      });
      const until = async (minutes: number) => { for (let i = 0; i < minutes * 4; i++) { h.advance(15_000); await h.ns.watcher.tick(); } };
      h.ns.observeLogged('telegram', '46', { messageId: '1', text: 'hi', fromUser: true });
      return { ...h, asked, moved, until, end: () => { alive = false; } };
    };

    it('is told once per message, after ten minutes, what is known: the session is running', async () => {
      const h = usual();
      await h.until(9.75);
      expect(h.sent).toEqual([]);
      await h.until(35);
      expect(h.sent).toEqual(["I haven't answered your last message yet. The session is still running."]);
      expect(h.asked).toEqual([]); // its only account is never asked about itself
      const res = await request(h.server.getApp()).get('/never-silent/incidents?open=1');
      expect(res.body.incidents[0]).toMatchObject({ judgeRoute: 'nobody-asked', notices: [{ kind: 'waiting', revision: 'waiting|nobody-asked' }] });
    });

    it.each([0, 5, 9])('is told that the session stopped after minute %s, never that it is running', async (minute) => {
      const h = usual();
      await h.until(minute);
      h.end();
      await h.until(minute === 0 ? 3.5 : 1.5);
      expect(h.sent).toEqual([expect.stringMatching(/the session stopped running/)]);
      await h.until(20);
      expect(h.sent).toHaveLength(1);
    });

    it('hears about a judged sign-in failure, and nothing is moved', async () => {
      const h = usual({ poolAccounts: () => [{ id: 'other', framework: 'codex-cli', configHome: '/h/other', status: 'active' }] });
      await h.until(3);
      expect(h.asked).toEqual(['codex-cli']);
      expect(h.sent).toEqual([expect.stringMatching(/sign-in this conversation uses ran out/)]);
      expect(h.moved).toEqual([]);
    });

    it('has a second account at its limit: that one is not asked', async () => {
      const h = usual({ poolAccounts: () => [{ id: 'other', framework: 'codex-cli', configHome: '/h/other', status: 'rate-limited' }] });
      await h.until(9.75);
      expect(h.asked).toEqual([]);
      expect(h.sent).toEqual([]);
    });
  });

  it('asks another engine before another account of the one that just gave no answer', async () => {
    const asked: string[] = [];
    const h = setup(null, {
      poolAccounts: () => [
        { id: 'c1', framework: 'codex-cli', configHome: '/h/c1', status: 'active' }, { id: 'c2', framework: 'codex-cli', configHome: '/h/c2', status: 'active' },
        { id: 'b', framework: 'claude-code', configHome: '/h/b', status: 'active' }],
      refereeFor: () => ({ evaluate: async (_p: string, o?: { accountOverride?: { accountId: string } }) => { asked.push(o!.accountOverride!.accountId); throw new Error('down'); } }) as unknown as IntelligenceProvider,
    });
    h.ns.observeLogged('telegram', '47', { messageId: '1', text: 'hi', fromUser: true });
    h.advance(61_000);
    await h.ns.watcher.tick();
    expect(asked).toEqual(['c1', 'b']);
    expect(h.sent).toHaveLength(1);
  });

  it('a judge that never returns does not hold back the notice past its own bounded call', async () => {
    const hang = { evaluate: () => new Promise<string>(() => {}) } as unknown as IntelligenceProvider;
    const h = setup(hang);
    // The judge's own deadline is the bound; this proves the sweep finishes and tells.
    (h.ns.watcher as unknown as { d: { judge: { deps: { refereeTimeoutMs: number } } } }).d.judge.deps.refereeTimeoutMs = 20;
    h.ns.observeLogged('telegram', '43', { messageId: '1', text: 'hi', fromUser: true });
    h.advance(61_000);
    await h.ns.watcher.tick();
    expect(h.sent).toHaveLength(1);
  });

  it('the read surface never carries the waiting text and honours ?open=1', async () => {
    const h = setup(null);
    h.ns.observeLogged('telegram', '44', { messageId: '1', text: 'private words', fromUser: true });
    h.ns.observeLogged('telegram', '44', { messageId: '2', text: 'Here you go.', fromUser: false, provenance: 'agent' });
    const all = await request(h.server.getApp()).get('/never-silent/incidents');
    const open = await request(h.server.getApp()).get('/never-silent/incidents?open=1');
    expect(JSON.stringify(all.body)).not.toContain('private words');
    expect(all.body.obligations[0]).toMatchObject({ state: 'answered' });
    expect(open.body.obligations).toHaveLength(0);
  });

  it('serves the delivery summary and never the ask nonce (never-silent-notice-delivery §2.4)', async () => {
    const h = setup(null);
    h.ns.observeLogged('telegram', '45', { messageId: '1', text: 'hi', fromUser: true });
    h.advance(600_000);
    await h.ns.watcher.tick();
    const inc = h.ns.store.snapshot().incidents[0]!;
    h.ns.store.updateIncident(inc.id, { ask: { nonce: 'f'.repeat(24), state: 'open', sentAt: 1, target: 'codex-cli' } });
    const res = await request(h.server.getApp()).get('/never-silent/incidents');
    expect(res.status).toBe(200);
    expect(res.body.delivery).toMatchObject({ counters: { firstAttemptFailures: 0 }, unfinishedBatches: 0 });
    expect(res.body.delivery.outcomes14d['notice-sent']).toBe(1);
    expect(JSON.stringify(res.body)).not.toContain('f'.repeat(24));
  });
});
