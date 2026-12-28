/**
 * "Send this report" in Slack on the production server with the real Slack adapter: the question goes into the owner's
 * private chat, and only the owner's one press on exactly that message lets the words leave. Slack's API and the relay
 * are lists, so nothing can reach anybody; the report and every id are invented.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { FeedbackManager } from '../../src/core/FeedbackManager.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'report-slack-e2e', OWNER = 'U0WNER', OTHER = 'U0THER', TEAM = 'T0NE', DM = 'D0WNER', ROOM = 'C0ROOM', ID = 'fb-0a1b2c3d-4e5', COLLECTOR = 'ab'.repeat(32);

describe('asking in Slack before a report’s words leave — production wiring', () => {
  let dir: string; let server: AgentServer; let slack: any; let outbox: any; let config: any; let people: number; let n: number; let feedback: FeedbackManager; let during: ((m: string) => void) | null;
  let calls: Array<{ m: string; p: Record<string, any> }>; let left: Array<Record<string, any>>;
  const ask = (slackChannel = ROOM) => request(server.getApp()).post(`/feedback/${ID}/ask-to-send`).set('Authorization', `Bearer ${AUTH}`).send({ slackChannel });
  const written = (user = OWNER, ageMs = 1_000, channel = ROOM) => slack._testInjectMessage({ type: 'message', user, channel, ts: ((Date.now() - ageMs) / 1000 + n++ / 1e6).toFixed(6), text: 'an invented wish' });
  const posts = () => calls.filter((c) => c.m === 'chat.postMessage' && c.p.channel === DM).map((c) => c.p);
  const shown = () => posts().map((p) => p.blocks[0].text.text as string);
  const question = () => { const i = posts().length - 1; expect(i, 'no question was shown').toBeGreaterThanOrEqual(0); return { ts: `100.${i}`, yes: posts()[i].blocks[1].elements[0].value as string, no: posts()[i].blocks[1].elements[1].value as string }; };
  const press = (data: string, ts: string, over: object = {}) => slack._testInjectInteraction({ type: 'block_actions', user: { id: OWNER, name: 'o' }, team: { id: TEAM }, channel: { id: DM, name: 'd' }, message: { ts, text: '' }, actions: [{ action_id: 'report-text::0', type: 'button', value: data }], ...over });
  const answer = () => calls.filter((c) => c.m === 'chat.update').at(-1)?.p.blocks;

  beforeEach(async () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'report-slack-e2e-'))); const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    calls = []; left = []; n = 0; people = 1; during = null;
    slack = new SlackAdapter({ botToken: 'invented', appToken: 'invented', authorizedUserIds: [OWNER, OTHER], workspaceMode: 'dedicated' } as never, stateDir);
    Object.assign(slack, { connectedTeamId: TEAM, botUserId: 'U0BOT' });
    slack.apiClient.call = async (m: string, p: Record<string, any>) => {
      calls.push({ m, p });
      during?.(m);
      if (m === 'conversations.open') return { ok: true, channel: { id: p.users === OWNER ? DM : 'D0THER' } };
      if (m === 'chat.postMessage') return { ok: true, ts: `100.${calls.filter((c) => c.m === m && c.p.channel === p.channel).length - 1}` };
      return { ok: true };
    };
    const { ReportTextOutbox } = await import('../../src/threadline/ReportTextOutbox.js');
    const feedbackFile = path.join(stateDir, 'feedback.json');
    fs.writeFileSync(feedbackFile, JSON.stringify([{ id: ID, type: 'feature', title: 'An invented title', description: 'Invented words for the collector.', agentName: 'e2e', instarVersion: '9.8.7', nodeVersion: 'v24.0.0', os: 'test', submittedAt: '2026-12-01T00:00:00Z', forwarded: false }]));
    const feedbackConfig = { enabled: true, webhookUrl: '', feedbackFile }, manager = new FeedbackManager(feedbackConfig);
    outbox = new ReportTextOutbox({ stateDir, version: '9.9.9', receiver: () => COLLECTOR, maySend: () => true, report: (id) => manager.get(id) });
    outbox.connect((_key: string, op: string, body: Record<string, unknown>) => { left.push({ op, ...body }); });
    feedback = manager;
    config = {
      projectName: 'report-slack', projectDir: dir, stateDir, port: 0, authToken: AUTH, developmentAgent: true, version: '9.9.9', mobilePairing: { slackOwnerUserId: OWNER },
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, monitoring: {}, feedback: feedbackConfig,
    } as unknown as InstarConfig;
    server = boot();
  });
  function boot(): AgentServer {
    return new AgentServer({
      config, sessionManager: Object.assign(createMockSessionManager() as any, { on: () => undefined }), state: new StateManager(config.stateDir), feedback, slack, reportTextOutbox: outbox,
      threadlineRelayClient: { connectionState: 'connected', publicKey: Buffer.from('cd'.repeat(32), 'hex'), on: () => {} } as never, reachablePeople: { count: () => people } as never,
    } as never);
  }
  afterEach(async () => { await server.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/report-text-ask-in-slack-alive.test.ts' }); });

  it('asks in the owner’s private chat, sends after one press, and says there how it ended', async () => {
    await written();
    const r = await ask();
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(shown()[0]).toContain('Invented words for the collector.');
    expect(posts()[0]).toMatchObject({ unfurl_links: false, unfurl_media: false, blocks: [{ text: { type: 'plain_text' } }] });
    expect(left).toEqual([]);
    const q = question();
    await press(q.yes, q.ts);
    expect(left).toMatchObject([{ op: 'report-text', reportId: ID, text: 'Invented words for the collector.' }]);
    // The answer stands in place of the question; no button is left.
    expect(answer()).toEqual([{ type: 'section', text: { type: 'plain_text', text: expect.stringContaining('I have sent it'), emoji: false } }]);
    // A double press sends once and reads the same answer. The same press in another chat learns nothing about the report.
    const said = answer();
    await press(q.yes, q.ts);
    expect([left.length, answer()]).toEqual([1, said]);
    await press(q.yes, q.ts, { channel: { id: ROOM, name: 'r' } });
    expect(answer()[0].text.text).toBe('This button is no longer active.');
    outbox.receipt(COLLECTOR, { reportId: ID, digest: left[0].digest, state: 'kept' });
    await vi.waitFor(() => expect(shown().at(-1)).toBe(`Report ${ID}: The words have arrived.`));
  });

  it('a press counts only from the owner, in that chat, on that message, from that workspace', async () => {
    await written(); await ask();
    const q = question();
    await press(q.yes, q.ts, { user: { id: OTHER, name: 'x' } });
    expect(answer()).toBeUndefined();
    for (const [ts, over] of [['100.77', {}], [q.ts, { channel: { id: ROOM, name: 'r' } }]] as const) await press(q.yes, ts, over);
    expect(answer()[0].text.text).toBe('This button is no longer active.');
    expect(left).toEqual([]);
    await press(q.yes, q.ts, { team: { id: 'T0THER' } });
    await press(q.yes, q.ts); // That question has ended with the press before.
    expect([left, outbox.list()]).toEqual([[], []]);
  });

  it('a second press, a changed owner or a changed workspace sends nothing', async () => {
    await written(); await ask(); let q = question();
    await press(q.no, q.ts); await press(q.yes, q.ts);
    await written(); await ask(); q = question();
    config.mobilePairing.slackOwnerUserId = OTHER;
    await press(q.yes, q.ts); await press(q.yes, q.ts, { user: { id: OTHER, name: 'x' } });
    config.mobilePairing.slackOwnerUserId = OWNER;
    await written(); await ask(); q = question();
    slack.connectedTeamId = 'T0THER';
    await press(q.yes, q.ts);
    expect([left, outbox.list()]).toEqual([[], []]);
  });

  it('stops showing the text when the owner or the workspace changes on the way', async () => {
    const change: Record<string, () => void> = {
      'conversations.open': () => { config.mobilePairing.slackOwnerUserId = OTHER; },
      'chat.postMessage': () => { slack.connectedTeamId = 'T0THER'; },
    };
    for (const [m, shownBefore] of [['conversations.open', 0], ['chat.postMessage', 1]] as const) {
      await written();
      during = (now) => { if (now === m) change[m](); };
      expect((await ask()).body).toEqual({ asked: false, message: expect.stringContaining('so nothing was sent') });
      expect([m, posts().length]).toEqual([m, shownBefore]); // the first page at most, never the question
      during = null; config.mobilePairing.slackOwnerUserId = OWNER; slack.connectedTeamId = TEAM;
    }
    expect(calls.filter((c) => c.m === 'chat.postMessage' && c.p.channel !== DM)).toEqual([]);
  });

  it('tells the end only to the owner who said yes, in that chat, also after a restart', async () => {
    await written(); await ask(); const q = question();
    await press(q.yes, q.ts);
    expect(left).toHaveLength(1);
    const before = posts().length;
    config.mobilePairing.slackOwnerUserId = OTHER;
    await server.stop(); server = boot();
    // The old button is over, for either of them, and says nothing about the report.
    await press(q.yes, q.ts);
    expect(answer()[0].text.text).toContain('I have sent it'); // the former owner’s press changes nothing
    await press(q.yes, q.ts, { user: { id: OTHER, name: 'x' } });
    expect(answer()[0].text.text).toBe('This button is no longer active.');
    outbox.receipt(COLLECTOR, { reportId: ID, digest: left[0].digest, state: 'kept' });
    outbox.tick();
    await new Promise((r) => setImmediate(r));
    expect([posts().length, calls.filter((c) => c.p.channel === 'D0THER' || c.p.users === OTHER)]).toEqual([before, []]);
    config.mobilePairing.slackOwnerUserId = OWNER;
    await vi.waitFor(() => { outbox.tick(); expect(shown().at(-1)).toBe(`Report ${ID}: The words have arrived.`); });
  });

  it('says how to go on when it cannot leave at that moment, because the buttons are gone', async () => {
    await written(); await ask(); const q = question();
    config.feedback.enabled = false;
    await press(q.yes, q.ts);
    expect(answer()[0].text.text).toBe('Sending reports is switched off on this agent. Ask me again later.');
    expect(left).toEqual([]);
  });

  it('the instructions of an agent without Telegram say that the question exists', () => {
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: config.stateDir, port: 4042, hasTelegram: false, projectName: 'fixture-agent' });
    expect(migrator.buildCanonicalClaudeMd()).toContain('/ask-to-send -d ');
  });

  it('starts only on the owner’s own fresh message, each once', async () => {
    expect((await ask()).body.error).toBe('owner-message-required');
    await written(OTHER); expect((await ask()).body.error).toBe('owner-message-required');
    await written(OWNER, 16 * 60_000); expect((await ask()).body.error).toBe('owner-message-required');
    expect(posts()).toEqual([]);
    await written(); expect((await ask()).status).toBe(200);
    expect((await ask()).body.error).toBe('owner-message-required');
  });

  it('asks nobody while the owner is not named, may not write here, or is not the only one who can', async () => {
    await written(); people = 2;
    expect((await ask()).body).toEqual({ asked: false, message: expect.stringContaining('More people than you') });
    people = 1; config.mobilePairing.slackOwnerUserId = 'U0UTSIDE';
    expect((await ask()).status).toBe(400);
    delete config.mobilePairing.slackOwnerUserId;
    expect((await ask()).status).toBe(400);
    expect(posts()).toEqual([]);
  });
});
