/**
 * A Telegram message for a conversation without a live session starts one, and that session must be
 * given the conversation so far. Run through the real route (POST /internal/telegram-forward): the
 * start message names a context file, and that file holds the history.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret } from '../../src/core/LifelineIngressSecret.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { formatLocalTimestamp } from '../../src/utils/localTime.js';

const TOKEN = 'test-token';
const TOPIC = 42;

interface HistoryRow { text: string; fromUser: boolean; timestamp: string; senderName?: string }

describe('Auto-spawn thread history (routes.ts HTTP forward)', () => {
  let dir: string;
  let claimed: number[];

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-autospawn-test-'));
    claimed = [];
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize('1.2.36', null); // without a version the route answers that the server is still starting
  });

  afterEach(() => {
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/telegram-autospawn-history.test.ts' });
  });

  /** Forwards one message and returns the start message and the context file it names. */
  async function spawnFor(history: HistoryRow[]): Promise<{ bootstrap: string; context: string }> {
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    const spawnInteractiveSession = vi.fn(async (_message: string, _name: string, _opts: unknown) => 'demo-garden-plan');
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectName: 'demo', projectDir: dir, stateDir, port: 0, authToken: TOKEN, sessions: {}, scheduler: {} },
      sessionManager: { listRunningSessions: () => [], isSessionAlive: () => false, spawnInteractiveSession },
      state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
      // No onTopicMessage: the route itself delivers the message.
      telegram: {
        logInboundMessage: () => undefined, dispatchAgentMessageHook: async () => false, isAuthorizedSender: () => true,
        getOwnerUserId: () => undefined, sendToTopic: async () => ({}), registerTopicSession: () => undefined,
        getTopicName: () => 'Garden plan', getTopicHistory: () => history,
      },
      scheduler: null, startTime: new Date(), claimTopicOwnershipOnSpawn: (topicId: number) => { claimed.push(topicId); return 'claimed'; },
    } as unknown as RouteContext));

    const answer = await request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${TOKEN}`)
      .set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir))
      .send({ topicId: TOPIC, text: 'please go on', fromUserId: 1, fromFirstName: 'Person One', messageId: 9, timestamp: new Date().toISOString() });
    expect(answer.body).toMatchObject({ ok: true, method: 'spawn', topicName: 'Garden plan' });

    expect(spawnInteractiveSession).toHaveBeenCalledTimes(1);
    const [bootstrap, name, opts] = spawnInteractiveSession.mock.calls[0];
    expect(name).toBe('Garden plan');
    expect(opts).toMatchObject({ telegramTopicId: TOPIC });
    const file = /\(Thread history at (.+?) — read it before responding\.\)/.exec(bootstrap)?.[1];
    expect(file).toBeDefined();
    return { bootstrap, context: fs.readFileSync(file as string, 'utf-8') };
  }

  it('gives the new session the history in order, with sender and time, and the relay command', async () => {
    const at = '2026-03-01T14:30:45Z';
    const longest = 'L'.repeat(4096); // the longest message Telegram delivers stays whole
    const { bootstrap, context } = await spawnFor([
      { text: 'Which beds come first?', fromUser: true, timestamp: at, senderName: 'Person One' },
      { text: 'The two by the fence.', fromUser: false, timestamp: at },
      { text: longest, fromUser: true, timestamp: '' },
      { text: 'M'.repeat(20_000), fromUser: true, timestamp: at, senderName: 'Person Two' },
    ]);

    const ts = formatLocalTimestamp(at);
    expect(context).toContain([
      '--- Thread History (last 4 messages) ---',
      'IMPORTANT: Read this history carefully before taking any action.',
      'Your task is to continue THIS conversation, not start something new.',
      'Topic: Garden plan',
      '',
      `[${ts}] Person One: Which beds come first?`,
      `[${ts}] Agent: The two by the fence.`,
      `[??:??] User: ${longest}`,
      `[${ts}] Person Two: MMMM`,
    ].join('\n'));
    expect(context).not.toContain('M'.repeat(5000));
    expect(context).toContain('--- End Thread History ---');
    expect(bootstrap).toContain(`[telegram:${TOPIC}] please go on`);
    expect(bootstrap).toContain(`telegram-reply.sh ${TOPIC}`);
  });

  it('starts the session without a history block when there is none, and claims the conversation', async () => {
    const { bootstrap, context } = await spawnFor([]);
    expect(context).not.toContain('Thread History');
    expect(context).toContain('This session was auto-created for');
    await vi.waitFor(() => expect(claimed).toEqual([TOPIC]), { timeout: 10_000 });
    expect(bootstrap).toContain(`telegram-reply.sh ${TOPIC}`);
  });
});
