/**
 * E2E: User Intent Alignment on the production path (docs/specs/user-intent-alignment.md §14).
 * Phase 1 ("is it alive"): the REAL AgentServer attaches the REAL runtime for an agent with an owner channel on a
 * development agent, and every /intent route answers 200, not 503. Wiring integrity: the runtime's parts are real
 * (store on disk, intake, review, catch-up), the model call goes to the server's own intelligence provider, and
 * stopping the server stops the runtime. An agent with no owner channel never starts it (routes answer 503).
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { EvolutionManager } from '../../src/core/EvolutionManager.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { StateManager } from '../../src/core/StateManager.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import type { InstarConfig } from '../../src/core/types.js';
import { getIntentAlignmentRuntime } from '../../src/intentAlignment/runtime.js';
import { fromTelegram, IntentCatchUp } from '../../src/intentAlignment/IntentCatchUp.js';
import { IntentIntake } from '../../src/intentAlignment/IntentIntake.js';
import { IntentReads } from '../../src/intentAlignment/IntentReads.js';
import { IntentStore } from '../../src/intentAlignment/IntentStore.js';
import { SourceKeyStore } from '../../src/intentAlignment/SealedQuotes.js';
import { JudgmentProvenanceLog } from '../../src/core/JudgmentProvenanceLog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const AUTH = 'test-e2e-intent';

function makeConfig(tmp: string, extra: Record<string, unknown>): InstarConfig {
  const stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'intent-e2e', agentName: 'E2E' }));
  return {
    projectName: 'intent-e2e', projectDir: tmp, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.10.3',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
    ...extra,
  } as unknown as InstarConfig;
}

async function waitFor<T>(fn: () => T | null, ms = 5000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)); }
}

describe('User Intent Alignment E2E', () => {
  let tmpOn: string; let tmpOff: string; let on: AgentServer; let off: AgentServer;
  const prompts: string[] = [];

  beforeAll(async () => {
    tmpOff = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-e2e-off-'));
    off = new AgentServer({ config: makeConfig(tmpOff, { developmentAgent: true }), sessionManager: createMockSessionManager() as never, state: new StateManager(path.join(tmpOff, '.instar')) });
    await off.start();
    // No owner channel: the runtime is never built.
    await new Promise((r) => setTimeout(r, 100));
    expect(getIntentAlignmentRuntime()).toBeNull();

    tmpOn = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-e2e-on-'));
    const intelligence = { evaluate: async (p: string) => { prompts.push(p); return '{"asks":[{"kind":"conversation","quotes":[]}]}'; } };
    on = new AgentServer({
      config: makeConfig(tmpOn, { developmentAgent: true, mobile: { native: { enabled: true } } }),
      sessionManager: createMockSessionManager() as never, state: new StateManager(path.join(tmpOn, '.instar')), intelligence: intelligence as never,
    });
    await on.start();
  });
  afterAll(async () => {
    await off.stop(); await on.stop();
    expect(getIntentAlignmentRuntime()).toBeNull();
    SafeFsExecutor.safeRmSync(tmpOn, { recursive: true, force: true, operation: 'tests/e2e/intent-alignment-alive.test.ts' }); SafeFsExecutor.safeRmSync(tmpOff, { recursive: true, force: true, operation: 'tests/e2e/intent-alignment-alive.test.ts' });
  });

  it('is alive: every route answers 200 with the bearer, 401 without', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    expect(rt.enabled()).toBe(true);
    for (const p of ['/intent/requests', '/intent/watchlist', '/intent/review/latest']) {
      expect((await request(on.getApp()).get(p).set({ Authorization: `Bearer ${AUTH}` })).status).toBe(200);
      expect((await request(on.getApp()).get(p)).status).toBe(401);
    }
    expect((await request(on.getApp()).get('/intent/requests/ir-none').set({ Authorization: `Bearer ${AUTH}` })).status).toBe(404);
  });

  it('wiring integrity: real store on disk, intake, review and catch-up; the model call reaches the server\'s provider', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    expect(rt.store).toBeTruthy(); expect(rt.intake).toBeTruthy(); expect(rt.review).toBeTruthy(); expect(rt.catchUp).toBeTruthy();
    // A row the server cannot prove (no owner identity bound on this bare agent) is receipted for coverage only.
    const row = fromTelegram({ messageId: 5, topicId: 42, text: 'hello', fromUser: true, timestamp: new Date().toISOString(), telegramUserId: 1, forwarded: false } as never)!;
    expect(rt.intake.receipt(row)).not.toBeNull();
    expect(fs.existsSync(path.join(tmpOn, '.instar', 'state', 'intent-alignment', 'ledger.jsonl'))).toBe(true);
    // A full review pass runs end to end on the real seams and is recorded.
    const pass = await rt.review.run('full');
    expect(pass.ok).toBe(true);
    const latest = await request(on.getApp()).get('/intent/review/latest').set({ Authorization: `Bearer ${AUTH}` });
    expect(latest.body.full.ok).toBe(true);
    const file = path.join(tmpOn, '.instar', 'logs', 'intent-alignment.jsonl');
    const samples = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(samples).toEqual([{ ts: expect.any(String), event: 'intent-review-pass', kind: 'full', ok: pass.ok }]);
    expect(Number.isFinite(Date.parse(samples[0].ts))).toBe(true);
    expect(latest.body.full.couldNotCheck).toEqual(['releases']); // this server makes no update check
    expect(latest.body.status.intake.receipted).toBe(1);
  });

  it('the pages the review reads still carry the list it counts', async () => {
    const reads = new IntentReads({
      getLocal: async (p, headers = {}) => { const r = await request(on.getApp()).get(p).set({ Authorization: `Bearer ${AUTH}`, ...headers }); return { status: r.status, body: r.body }; },
      repo: 'JKHeadley/instar', devicesOf: () => [], documentsIn: () => [], documentTitle: () => null,
    });
    // The third page, the Work Board, is off on this bare server; its own test reads it (work-board-alive).
    for (const id of ['needs', 'work-projects'] as const) expect((await reads.surface(id)).read).toMatchObject({ measured: true });
  });

  it('the capability index lists the routes', async () => {
    const caps = await request(on.getApp()).get('/capabilities').set({ Authorization: `Bearer ${AUTH}` });
    expect(JSON.stringify(caps.body)).toContain('/intent/requests');
  });

  it('the route that has a message judged again is alive and gives nothing away', async () => {
    const again = (h: Record<string, string>) => request(on.getApp()).post('/intent/messages/judge-again').set({ Authorization: `Bearer ${AUTH}`, ...h }).send({ conversationKey: 'telegram:42', messageId: 987 });
    expect((await again({})).status).toBe(403);
    expect(await again({ 'X-Instar-Request': '1' })).toMatchObject({ status: 404, body: { error: 'not-found' } });
  });

  it('the off agent answers 503 on every route', async () => {
    // The runtime holder is process-wide; the off agent's routes read the same holder, so check with it cleared.
    const rt = getIntentAlignmentRuntime()!;
    rt.stop();
    const r = await request(off.getApp()).get('/intent/requests').set({ Authorization: `Bearer ${AUTH}` });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('intent-alignment-off');
  });
});

describe('the owner without a team record, through the server start', () => {
  let tmp: string; let server: AgentServer; let logFile: string; let decisions: JudgmentProvenanceLog;
  /** The runtime's own ten-minute step: it reads the server's lists, then the review looks at what is new. */
  let tenMinutes: () => void;
  const sent: string[] = [];
  const repeatNotice = { enabled: false, dryRun: false };
  let repeatId: string | undefined;
  const telegram = { getOwnerUserId: () => 4242, getTopicHistory: () => [], getChatId: () => '-1001', getLogPath: () => logFile, onMessageLogged: null as ((e: unknown) => void) | null };
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  const row = (messageId: number, text: string, over: Record<string, unknown> = {}) => ({ messageId, topicId: 42, text, fromUser: true, timestamp: at(3), telegramUserId: 4242, forwarded: false, ...over });
  const read = async () => (await request(server.getApp()).get('/intent/requests').set({ Authorization: `Bearer ${AUTH}` })).body as { count: number; requests: Array<{ id: string; requesterRole: string; sources: Array<{ nativeId: string }> }> };

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-e2e-owner-'));
    const config = makeConfig(tmp, { developmentAgent: true, userIntentAlignment: { enabled: true, repeatNotice }, mobile: { native: { enabled: true } }, tunnel: { enabled: false, type: 'named', hostname: 'docs-e2e.example.dev' } });
    const stateDir = path.join(tmp, '.instar');
    logFile = path.join(stateDir, 'telegram-messages.jsonl');
    fs.writeFileSync(logFile, [row(1, 'Rename the Phones page to Devices'), row(2, 'hello', { telegramUserId: 999 }), row(3, 'an old forward', { forwarded: true }), row(4, 'I will do it', { fromUser: false })].map((r) => `${JSON.stringify(r)}\n`).join(''));
    // The ledger as an earlier version left it: receipts for which nobody could be recognised as the owner.
    const store = new IntentStore({ stateDir, machineId: 'local' });
    const nobody = { machineId: 'local', ownerPersonKey: () => null, deviceRecord: () => null, telegramOwnerId: () => 4242, teamPersonForTelegramId: () => null, slackOwnerId: () => null, teamPersonForSlackId: () => null };
    const before = new IntentIntake({ store, keys: new SourceKeyStore(stateDir), identify: nobody, scrub: (t) => t, timeZone: () => 'UTC', isConfined: () => false, ask: async () => '{}', enabled: () => true });
    new IntentCatchUp({ store, intake: before, machineId: 'local', telegramLogPath: () => logFile, slackLogPath: () => null }).step();
    expect(store.fold(false).receipts.map((r) => r.identity)).toEqual(['unproven', 'unproven', 'unproven']);

    const sessionManager = createMockSessionManager();
    sessionManager._sessions.push({ id: 's1', name: 'devices', status: 'running', tmuxSession: 'devices', startedAt: at(1), telegramTopicId: 42 } as never);
    // Every message is one new request, in its own words; every other question gets no usable answer.
    const intelligence = { singleSubscription: true, evaluate: async (p: string) => { const m = /<<<MESSAGE\n([\s\S]*?)\n>>>MESSAGE/.exec(p); return m ? JSON.stringify({ asks: [{ ...(repeatId ? { kind: 'check-in', id: repeatId } : { kind: 'new-request' }), quotes: [m[1]], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] })
      : /<<<REPLY\nIt is in PR 4321/.test(p) ? JSON.stringify({ items: [{ id: /(ir-[0-9a-f]+)[^\n]*Show the phone model/.exec(p)?.[1], quote: 'It is in PR 4321', claim: true, statedTime: null }] })
      : /<<<REQUEST\n[^\n]*tide table/.test(p) ? JSON.stringify({ state: 'open', cite: [], expectedHours: 24, reason: 'new', project: /^(\S+) \| Tide tables \| Every skipper/m.exec(p)?.[1] })
      : /release-pr4321 \[outcome\]/.test(p) ? '{"state":"done","cite":["release-pr4321"],"expectedHours":24,"reason":"live"}' : '{}'; } };
    const tracker = new InitiativeTracker(stateDir);
    await tracker.create({ id: 'tide-tables', title: 'Tide tables', description: 'Aim: Every skipper sees the tide in time.\nTarget: by spring', kind: 'project', phases: [{ id: 'p1', name: 'Build' }] });
    decisions = new JudgmentProvenanceLog({ dir: path.join(stateDir, 'state', 'judgment-provenance') });
    server = new AgentServer({
      judgmentProvenance: decisions, config, sessionManager: sessionManager as never, state: new StateManager(stateDir), intelligence: intelligence as never, telegram: telegram as never, initiativeTracker: tracker,
      messageRouter: { send: async (_from: unknown, to: { session: string }) => { sent.push(to.session); return { phase: 'delivered' }; } } as never,
      updateChecker: { getLastCheck: () => ({ latestVersion: '1.3.2216' }) } as never,
    });
    const timers = vi.spyOn(globalThis, 'setInterval');
    await server.start();
    config.port = server.boundPort!;
    await waitFor(() => getIntentAlignmentRuntime());
    tenMinutes = timers.mock.calls.find(([step, ms]) => ms === 600_000 && String(step).includes('review.tick'))![0] as () => void;
    timers.mockRestore();
  });
  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/intent-alignment-alive.test.ts' });
  });

  it('GET /intent/requests lists the owner\'s old message and nobody else\'s, without a letter; a new message is recorded too', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    expect((await read()).count).toBe(0);
    rt.catchUp.step();
    await rt.intake.queue.drain();
    const list = await read();
    expect(list.requests.map((r) => [r.requesterRole, r.sources.map((s) => s.nativeId)])).toEqual([['owner', ['1']]]);
    for (let i = 0; i < 3; i++) expect((await rt.review.run('full')).ok).toBe(true);
    expect(sent).toEqual([]);
    expect(rt.store.fold(false).episodes).toEqual([]);
    // Live: the same chat, the hook the server put on the adapter.
    telegram.onMessageLogged!(row(5, 'Show the battery level on the tile', { timestamp: at(0) }));
    await waitFor(() => rt.store.fold(false).receipts.find((r) => r.nativeId === '5') ?? null);
    await rt.intake.queue.drain();
    expect((await read()).count).toBe(2);
    expect(rt.store.fold(false).receipts.find((r) => r.nativeId === '5')).toMatchObject({ identity: 'verified', role: 'owner', backfill: false });
  });

  it('routes a live repeated question through the server handoff without changing the requests', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    repeatNotice.enabled = true;
    try {
      const previous = rt.store.fold().receipts.find(r => r.nativeId === '1')!;
      repeatId = previous.asks[0].requestId;
      const current = rt.intake.receipt(fromTelegram(row(81, 'Is the new label visible yet?', { timestamp: at(0) }) as never)!)!;
      await rt.intake.queue.drain();
      const saved = rt.store.fold().receipts.find(r => r.sourceKey === current.sourceKey)!;
      expect(saved.repeatCheck).toBe('live');
      expect(saved.asks[0]).toMatchObject({ kind: 'check-in', targetId: repeatId });
      const before = await read();
      const count = sent.length;
      await rt.repeats.tick();
      await rt.repeats.tick();
      expect(sent.slice(count)).toEqual(['devices']);
      expect((await read()).requests).toEqual(before.requests);
    } finally { repeatNotice.enabled = false; repeatId = undefined; }
  });

  it('a document filed under another conversation is found where a reply gave its link; a link to no document is not', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    // Documents need the identity of the machine; it is read at the first use.
    await new MachineIdentityManager(path.join(tmp, '.instar')).generateIdentity({ name: 'e2e machine' });
    const made = await request(server.getApp()).post('/docs').set({ Authorization: `Bearer ${AUTH}` }).send({ title: 'Tile sizes', markdown: '# Tiles\n', primary: 'telegram:7' });
    expect(made.status).toBe(201);
    telegram.onMessageLogged!(row(6, 'Write down the tile sizes', { timestamp: at(0) }));
    await waitFor(() => rt.store.fold(false).receipts.find((r) => r.nativeId === '6') ?? null);
    await rt.intake.queue.drain();
    const later = new Date(Date.now() + 1000).toISOString();
    telegram.onMessageLogged!(row(7, `Done: https://agent.example/docs/${made.body.id} and https://agent.example/docs/aaaaaaaa-1111-4111-8111-111111111111`, { fromUser: false, timestamp: later }));
    await waitFor(() => rt.store.fold(false).replies.find((r) => r.nativeId === '7') ?? null);
    await rt.intake.queue.drain();
    expect((await rt.review.run('full')).ok).toBe(true);
    const asked = [...rt.store.fold(false).requests.values()].find((r) => r.sources.some((s) => s.sourceKey.endsWith(':6')))!;
    expect(asked.evidence.find((e) => e.readId === 'delivery')?.summary).toBe('linked in a reply here since the request, may belong to other work: "Tile sizes"');
  });

  it('a request that names no project gets the one the judge chose from the server\'s own list', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    telegram.onMessageLogged!(row(10, 'Show the tide table beside the map', { timestamp: at(0), topicId: 43 })); // no session serves this conversation
    await waitFor(() => rt.store.fold(false).receipts.find((r) => r.nativeId === '10') ?? null);
    await rt.intake.queue.drain();
    tenMinutes();
    await waitFor(() => [...rt.store.fold(false).requests.values()].find((r) => r.checkedAt && r.sources.some((s) => s.sourceKey.endsWith(':10'))) ?? null);
    const listed = (await request(server.getApp()).get('/intent/requests?project=tide-tables').set({ Authorization: `Bearer ${AUTH}` })).body.requests as Array<{ sources: Array<{ nativeId: string }> }>;
    expect(listed.map((r) => r.sources.map((s) => s.nativeId))).toEqual([['10']]);
    // Its project has no session and nobody took it: after two daily reviews it stands in the list of those nobody has.
    await rt.review.run('full'); await rt.review.run('full');
    const nobody = (await request(server.getApp()).get('/intent/requests?waiting=1').set({ Authorization: `Bearer ${AUTH}` })).body.requests as Array<{ id: string; waitsLate: boolean; sources: Array<{ nativeId: string }> }>;
    const held = nobody.filter((r) => r.sources.some((s) => s.nativeId === '10'));
    expect(held).toMatchObject([{ waitsLate: false }]);
    // A session that runs here takes it, with a day: it is off that list, and the request says who has it.
    fs.writeFileSync(path.join(tmp, '.instar', 'state', 'intent-alignment', 'holders.json'), JSON.stringify({ on: true, requests: [{ request: held[0].id, session: 'devices', day: at(-2).slice(0, 10), at: at(0) }] }));
    await rt.review.run('full');
    const open = (await request(server.getApp()).get('/intent/requests').set({ Authorization: `Bearer ${AUTH}` })).body.requests as Array<{ id: string; ownerSession: string; waitsSince: string | null }>;
    expect(open.find((r) => r.id === held[0].id)).toMatchObject({ ownerSession: 'devices', waitsSince: null });
  });

  it('a request whose proof somebody opened closes in the review the server started, and the list says who checked it', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    telegram.onMessageLogged!(row(11, 'Tell me why the lamp blinks', { timestamp: at(0.001) }));
    await waitFor(() => rt.store.fold(false).receipts.find((r) => r.nativeId === '11') ?? null);
    await rt.intake.queue.drain();
    const id = [...rt.store.fold(false).requests.values()].find((r) => r.sources.some((s) => s.sourceKey.endsWith(':11')))!.id;
    const proofAt = new Date().toISOString();
    fs.writeFileSync(path.join(tmp, '.instar', 'state', 'intent-alignment', 'checked-proofs.json'), JSON.stringify({ on: true, requests: [
      { request: id, verdict: 'finished', reader: 'echo-harbour', worker: 'echo-lamps', day: '2026-12-29', rows: [{ finished: true, proof: '12', at: proofAt }] }] }));
    expect((await rt.review.run('full')).ok).toBe(true);
    const seen = (await request(server.getApp()).get(`/intent/requests/${id}`).set({ Authorization: `Bearer ${AUTH}` })).body as Record<string, unknown>;
    expect((seen.request ?? seen)).toMatchObject({ state: 'done', confirmedAt: null, rankReason: 'checked by echo-harbour on 2026-12-29, not yet confirmed by the person; proof: 12' });
  });

  // The review reads GitHub with the server's own reader, which runs the agent's own `gh`: here a small program in its place.
  it.skipIf(process.platform === 'win32')('the review the server started reads the pull request and the release, and closes the request', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    const program = path.join(tmp, '.instar', 'gh-program', path.basename(tmp), 'gh');
    fs.mkdirSync(path.dirname(program), { recursive: true });
    fs.writeFileSync(program, `#!/bin/sh
case "$*" in
  *graphql*) echo '{"data":{"repository":{"p4321":{"number":4321,"state":"MERGED","title":"Show the phone model","mergeCommit":{"oid":"abc123"}}}}}' ;;
  *abc123...v1.3.2216) echo '{"status":"ahead"}' ;;
  *) echo '{"status":"404"}'; exit 1 ;;
esac
`, { mode: 0o755 });
    const home = vi.spyOn(os, 'homedir').mockReturnValue(tmp);
    vi.stubEnv('GITHUB_TOKEN', 'a-token-for-this-case');
    try {
      telegram.onMessageLogged!(row(8, 'Show the phone model', { timestamp: at(0) }));
      await waitFor(() => rt.store.fold(false).receipts.find((r) => r.nativeId === '8') ?? null);
      await rt.intake.queue.drain();
      telegram.onMessageLogged!(row(9, 'It is in PR 4321', { fromUser: false, timestamp: new Date(Date.now() + 1000).toISOString() }));
      await waitFor(() => rt.store.fold(false).replies.find((r) => r.nativeId === '9') ?? null);
      await rt.intake.queue.drain();
      const phone = [...rt.store.fold(false).requests.values()].find((r) => r.sources.some((s) => s.sourceKey.endsWith(':8')))!;
      expect(rt.store.fold(false).replies.find((r) => r.nativeId === '9')).toMatchObject({ status: 'judged', promises: [{ requestId: phone.id }] });
      expect(await rt.review.run('full')).not.toHaveProperty('couldNotCheck');
      const asked = [...rt.store.fold(false).requests.values()].find((r) => r.sources.some((s) => s.sourceKey.endsWith(':8')))!;
      expect(asked.evidence.find((e) => e.readId === 'release-pr4321')).toMatchObject({ measured: true, summary: '[cited] PR 4321 is in published release 1.3.2216: Show the phone model' });
      expect(asked.state).toBe('done');
    } finally { home.mockRestore(); vi.unstubAllEnvs(); }
  });

  it('deleting a conversation takes its words out of the decision log the server writes', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    const day = async () => { await decisions.flush(); const dir = path.join(tmp, '.instar', 'state', 'judgment-provenance'); return fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join(''); };
    decisions.recordDecision({ component: 'TopicIntentExtractor', decisionPoint: 'topic-intent-extract', optionsPresented: [], decision: 'unclassified', reason: 'router-settlement', floor: 'none', fallbackRung: 'llm',
      context: { topicId: 42, _contentFull: { judged: { at: Date.now(), input: { message: 'Rename the Phones page to Devices' }, answer: 'a new request' } } } });
    expect(await day()).toContain('Rename the Phones page');
    expect(rt.forgetConversation('telegram:42')).toBeGreaterThan(0);
    const left = await day();
    expect(left).not.toMatch(/Phones page|a new request/);
    expect(left).toContain('"topicId":42');
  });
});

it.each([true, false])('hands the list only to the running coordinator with review enabled=%s', async (enabled) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-work-'));
  const config = makeConfig(tmp, { developmentAgent: false, userIntentAlignment: { enabled }, mobile: { native: { enabled: true } } });
  const state = new StateManager(config.stateDir);
  state.set('chief-of-staff-topic', 77);
  const sessionManager = createMockSessionManager();
  sessionManager._sessions.push({ id: 'co', name: 'co', status: 'running', tmuxSession: 'co', startedAt: new Date().toISOString(), telegramTopicId: 77 } as never);
  const evolution = new EvolutionManager({ stateDir: config.stateDir });
  const action = evolution.addAction({ title: 'Sensitive title', description: 'Sensitive text', dueBy: '2020-05-01' });
  const send = vi.fn(async (..._args: unknown[]) => ({ phase: 'delivered' }));
  const server = new AgentServer({ config, sessionManager: sessionManager as never, state, evolution, messageRouter: { send } as never });
  try {
    await server.start();
    config.port = server.boundPort!;
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    expect(rt.enabled()).toBe(enabled);
    const url = '/evolution/actions/work-list';
    const client = request(server.getApp());
    const auth = { Authorization: 'Bearer ' + AUTH, 'X-Instar-AgentId': config.projectName };
    expect((await client.post(url)).status).toBe(401);
    expect((await client.post(url).set(auth)).body).toEqual({ count: 1 });
    expect((await client.get(url).set(auth)).body.actions[0].id).toBe(action.id);
    expect((await client.post(url).set(auth)).status).toBe(200);
    if (enabled) {
      expect(send).not.toHaveBeenCalled();
      expect((await rt.review.run('full')).ok).toBe(true);
    }
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1]).toMatchObject({ session: 'co' });
    expect(send.mock.calls[0][4]).toBe('Actions awaiting an answer');
    expect(send.mock.calls[0][5]).toContain(action.id);
    expect(send.mock.calls[0][5]).not.toContain('Sensitive');
    expect(evolution.listActions()[0].status).toBe('pending');
  } finally {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/intent-alignment-alive.test.ts' });
  }
}, 30000);
