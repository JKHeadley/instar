// safe-fs-allow: fixture teardown removes only its temporary agent home.
/** Tier-3 "feature is alive": a booted AgentServer tells the owner once, also over a restart, that reports are no longer sent. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { FeedbackManager } from '../../src/core/FeedbackManager.js';
import { CANONICAL_FEEDBACK_URL } from '../../src/core/canonicalFeedback.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const TEXT = 'Until now I sent fault reports without asking you. That has stopped.';

describe('the owner is told once that reports are no longer sent', () => {
  let server: AgentServer | null = null;
  let home = '';
  afterEach(async () => {
    await server?.stop();
    if (home) SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/e2e/reports-stopped-notice-alive.test.ts' });
  });

  it('is alive behind the reply route, and a restart does not repeat it', async () => {
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reports-stopped-e2e-')));
    const stateDir = path.join(home, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'fixture', port: 0 }));
    const feedbackFile = path.join(stateDir, 'feedback.json');
    // An invented report from before the stop.
    fs.writeFileSync(feedbackFile, JSON.stringify([{ id: 'fb-0a1b2c3d-4e5', type: 'bug', title: 'A made-up fault', description: 'Made up.', agentName: 'sample', instarVersion: '1.0.0', nodeVersion: 'v22', os: 'test', submittedAt: '2026-01-02T03:04:05.000Z', forwarded: true }]));
    const feedback = { enabled: true, webhookUrl: CANONICAL_FEEDBACK_URL, feedbackFile };
    const sent: Array<{ topicId: number; text: string }> = [];
    const boot = async () => {
      server = new AgentServer({
        config: {
          projectName: 'fixture', projectDir: home, stateDir, port: 0, authToken: 'fixture-reports', version: '0.0.0',
          sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
          scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {}, feedback,
        } as unknown as InstarConfig,
        state: new StateManager(stateDir),
        sessionManager: { listRunningSessions: () => [], getSession: () => null, clearInjectionTracker: () => {}, on: () => {} } as never,
        feedback: new FeedbackManager(feedback, stateDir),
        telegram: { getLifelineTopicId: () => 7, sendToTopic: async (topicId: number, text: string) => { sent.push({ topicId, text }); return { messageId: sent.length, topicId }; } } as never,
      });
      await server.start();
    };
    const answer = async (text: string) => {
      const res = await request(server!.getApp()).post('/telegram/reply/42').set('Authorization', 'Bearer fixture-reports').send({ text });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      await new Promise((r) => setImmediate(r)); // the line goes out before the response, so one turn settles it
    };
    await boot();
    await answer('Here is your morning briefing.');
    await vi.waitFor(() => expect(sent.filter((m) => m.text === TEXT)).toEqual([{ topicId: 7, text: TEXT }]));
    await server!.stop();
    await boot();
    await answer('Here is your evening briefing.');
    expect(sent.map((m) => m.topicId)).toEqual([42, 7, 42]);
  });
});
