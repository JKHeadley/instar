/**
 * The real reply routes record the first delivered result, only for a real reply a platform
 * accepted.
 */
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import crypto from 'node:crypto';
import type { MachineKeyLookup, MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { RecommendedServicesLedger } from '../../src/recommended/RecommendedServicesLedger.js';
import { markMigrationComplete, markNewAgent, offerPrerequisitesDir, readDeliveredFirstResult } from '../../src/recommended/offerPrerequisites.js';
import { FeedbackManager } from '../../src/core/FeedbackManager.js';
import { CANONICAL_FEEDBACK_URL } from '../../src/core/canonicalFeedback.js';
import { notificationContext } from '../../src/messaging/NotificationSelectivityGate.js';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';

let dir = '';
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'first-result-wiring test cleanup' });
  dir = '';
});

const { privateKey } = crypto.generateKeyPairSync('ed25519');
const signer: MachineSigner = {
  machineId: () => 'm_a', signerKeyHash: () => 'h',
  sign: (p: string) => ({ machineId: 'm_a', signerKeyHash: 'h', sig: crypto.sign(null, Buffer.from(p), privateKey).toString('base64') }) as ReturnType<MachineSigner['sign']>,
};

function fixture(telegramSend: (topicId: number, text: string) => Promise<{ messageId?: number }>, services?: { recommendedServices: unknown }, more: (dir: string) => Record<string, unknown> = () => ({})) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first-result-'));
  dirs.push(dir);
  const telegram = {
    sendToTopic: telegramSend,
    getOwnerUserId: () => 42,
    getTopicHistory: () => [],
    getLifelineTopicId: () => 7,
  };
  const slack = {
    sendToChannel: async () => '1700000001.000001',
    resolveRoutingKey: (channel: string) => channel,
    getSessionForChannel: () => null,
  };
  const ctx = {
    config: { projectName: 'test', projectDir: dir, stateDir: dir, port: 0, users: [], sessions: {}, scheduler: {}, messaging: [], ...services },
    recommendedServicesLedger: services && new RecommendedServicesLedger({
      stateDir: dir, signer, keyLookup: (() => ({ status: 'unknown' })) as unknown as MachineKeyLookup,
    }),
    sessionManager: { listRunningSessions: () => [], clearInjectionTracker: () => undefined },
    state: { getJobState: () => null, getSession: () => null },
    slack, telegram,
    scheduler: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null,
    tokenLedger: null, featureMetricsLedger: null, resourceLedger: null, messagingToneGate: null,
    startTime: new Date(),
    ...more(dir),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return app;
}

describe('the owner is told once that reports are no longer sent', () => {
  const TEXT = 'Until now I sent fault reports without asking you. That has stopped.';
  /** The real sender over an invented list. */
  const sender = (forwarded: boolean) => (stateDir: string) => {
    const feedbackFile = path.join(stateDir, 'feedback.json');
    fs.writeFileSync(feedbackFile, JSON.stringify([{ id: 'fb-0a1b2c3d-4e5', type: 'bug', title: 'A made-up fault', description: 'Made up.', agentName: 'sample', instarVersion: '1.0.0', nodeVersion: 'v22', os: 'test', submittedAt: '2026-01-02T03:04:05.000Z', forwarded }]));
    return { feedback: new FeedbackManager({ enabled: true, webhookUrl: CANONICAL_FEEDBACK_URL, feedbackFile } as never, stateDir) };
  };
  const marks = () => (fs.existsSync(path.join(dir, 'state')) ? fs.readdirSync(path.join(dir, 'state')).filter((f) => f.startsWith('reports-stopped')) : []);
  const agent = (more: (dir: string) => Record<string, unknown>, refusal?: Error) => {
    const said: Array<{ topicId: number; text: string; category?: string }> = [];
    let tries = 0;
    let id = 500;
    const app = fixture(async (topicId, text) => {
      if (text === TEXT) { tries++; if (refusal) throw refusal; }
      said.push({ topicId, text, category: notificationContext.getStore()?.category });
      return { messageId: id++ };
    }, undefined, more);
    const answers = async (text: string, metadata?: Record<string, unknown>) => {
      expect((await request(app).post('/telegram/reply/77').send({ text, ...(metadata ? { metadata } : {}) })).status).toBe(200);
      await new Promise((r) => setImmediate(r)); // the line goes out before the answer's response; its mark settles in the same turn
    };
    return { answers, tries: () => tries, lines: () => said.filter((m) => m.text === TEXT) };
  };

  it('in the owner conversation, after a real answer, and not after a standby note or the report of a job', async () => {
    const { answers, lines } = agent(sender(true));
    await answers('A standby note.', { isProxy: true });
    await answers('The nightly check is done.', { messageKind: 'automated' });
    await answers('The hourly check is done.', { jobSlug: 'hourly-check' });
    expect(lines()).toEqual([]);
    await answers('Here is your morning briefing.');
    // As an owner matter: an ordinary notice would only be kept in the quiet list.
    expect(lines()).toEqual([{ topicId: 7, text: TEXT, category: 'owner-decision' }]);
    await answers('And a second, different message.');
    expect(lines()).toHaveLength(1);
    expect(fs.existsSync(path.join(dir, 'state', 'feedback-consent.json'))).toBe(false);
  });

  it.each([
    ['is taken back when Telegram refused it for good', 'telegram-403', []],
    ['stays when it may still arrive', 'telegram-429', ['reports-stopped-told.json']],
  ] as Array<[string, string, string[]]>)('the mark %s', async (_name, reason, left) => {
    const { answers, tries } = agent(sender(true), new TelegramOriginHoldError(reason, null, 'known-failed'));
    await answers('Here is your morning briefing.');
    expect(tries()).toBe(1);
    expect(marks()).toEqual(left);
  });

  it('is not said where no report ever left', async () => {
    const never = agent(sender(false));
    await never.answers('Here is your morning briefing.');
    expect(never.lines()).toEqual([]);
  });

  it.each([
    ['yes', JSON.stringify({ version: 1, decision: 'yes', decidedAt: '2026-01-02T03:04:05.000Z' })],
    ['yes that was taken back', JSON.stringify({ version: 1, decision: 'no', decidedAt: '2026-01-02T03:04:05.000Z' })],
    ['file that cannot be read', 'not a record'],
  ])('is not said where the owner was asked before: a %s', async (_name, stored) => {
    const asked = agent((stateDir) => {
      fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'state', 'feedback-consent.json'), stored);
      return sender(true)(stateDir);
    });
    await asked.answers('Here is your morning briefing.');
    expect(asked.lines()).toEqual([]);
  });

  it('waits until every running machine has the version that stopped it', async () => {
    let there = '1.0.0';
    const { answers, lines } = agent((stateDir) => ({
      ...sender(true)(stateDir), config: { projectName: 'test', projectDir: stateDir, stateDir, port: 0, users: [], sessions: {}, scheduler: {}, messaging: [], version: '1.1.0' },
      meshSelfId: 'm_a', listPoolMachines: () => [{ machineId: 'm_a' }, { machineId: 'm_b' }],
      machinePoolRegistry: { getCapacity: (id: string) => ({ online: true, hardware: { instarVersion: id === 'm_b' ? there : '1.1.0' } }) },
    }));
    await answers('Here is your morning briefing.');
    expect(lines()).toEqual([]);
    there = '1.1.0';
    await answers('And your evening briefing.');
    expect(lines()).toHaveLength(1);
  });
});

describe('first delivered result', () => {
  it.each([
    ['a new agent, nothing set', undefined, true, true],
    ['a new agent with the switch set to false', { offers: { enabled: false } }, true, false],
    ['an agent created before the offer, nothing set', undefined, false, false],
    ['an agent created before the offer with the switch set to true', { offers: { enabled: true } }, false, false],
    ['an older agent admitted for one owner only', undefined, 'owner', false],
  ] as const)('the list of services after the first result: %s', async (_what, recommendedServices, marker, live) => {
    const app = fixture(async () => ({ messageId: 501 }), { recommendedServices });
    if (marker === true) markNewAgent(dir);
    if (marker === 'owner') markMigrationComplete(dir, '42');
    expect((await request(app).get('/recommended-services').expect(200)).body.offersLive).toBe(false);
    await request(app).post('/telegram/reply/77').send({ text: 'Here is your morning briefing.' }).expect(200);
    expect((await request(app).get('/recommended-services').expect(200)).body.offersLive).toBe(live);
  });


  it('a Telegram reply the platform accepted is recorded, and the earliest stays', async () => {
    let id = 501;
    const app = fixture(async () => ({ messageId: id++ }));
    const res = await request(app).post('/telegram/reply/77').send({ text: 'Here is your morning briefing.' });
    expect(res.status).toBe(200);
    expect(readDeliveredFirstResult(dir)).toMatchObject({ carrier: 'telegram', messageId: '501' });
    await request(app).post('/telegram/reply/77').send({ text: 'And a second, different message.' });
    expect(readDeliveredFirstResult(dir)?.messageId).toBe('501');
  });

  it('a send with no message id proves nothing', async () => {
    const app = fixture(async () => ({}));
    await request(app).post('/telegram/reply/77').send({ text: 'This one has no id back.' });
    expect(readDeliveredFirstResult(dir)).toBeNull();
  });

  it('a failed send records nothing', async () => {
    const app = fixture(async () => { throw new Error('telegram down'); });
    const res = await request(app).post('/telegram/reply/77').send({ text: 'This send fails.' });
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(readDeliveredFirstResult(dir)).toBeNull();
  });

  it('a standby note does not count', async () => {
    const app = fixture(async () => ({ messageId: 9 }));
    await request(app).post('/telegram/reply/77').send({ text: 'A standby note.', metadata: { isProxy: true } });
    expect(readDeliveredFirstResult(dir)).toBeNull();
  });

  it('a relay placeholder id proves nothing', async () => {
    const app = fixture(async () => ({ messageId: 0 }));
    await request(app).post('/telegram/reply/77').send({ text: 'A relay answered with no real id.' });
    expect(readDeliveredFirstResult(dir)).toBeNull();
  });

  it('a Slack standby note does not count', async () => {
    const app = fixture(async () => ({ messageId: 9 }));
    await request(app).post('/slack/reply/C123').send({ text: 'A standby note.', metadata: { isProxy: true } });
    expect(readDeliveredFirstResult(dir)).toBeNull();
  });

  it('a Slack reply the platform accepted is recorded', async () => {
    const app = fixture(async () => ({ messageId: 9 }));
    const res = await request(app).post('/slack/reply/C123').send({ text: 'Here is your morning briefing.' });
    expect(res.status).toBe(200);
    expect(readDeliveredFirstResult(dir)).toMatchObject({ carrier: 'slack', messageId: '1700000001.000001' });
  });

  it('a recording failure never touches the reply, and the next reply tries again', async () => {
    const app = fixture(async () => ({ messageId: 12 }));
    const blocked = offerPrerequisitesDir(dir);
    fs.mkdirSync(path.dirname(blocked), { recursive: true });
    fs.writeFileSync(blocked, 'a file where the folder belongs');
    const failed = await request(app).post('/telegram/reply/77').send({ text: 'Recording fails for this one.' });
    expect(failed.status).toBe(200);
    expect(failed.body.messageId).toBe(12);
    expect(readDeliveredFirstResult(dir)).toBeNull();
    SafeFsExecutor.safeRmSync(blocked, { force: true, operation: 'first-result-wiring test unblock' });
    await request(app).post('/telegram/reply/77').send({ text: 'The folder is back now.' });
    expect(readDeliveredFirstResult(dir)?.messageId).toBe('12');
  });
});
