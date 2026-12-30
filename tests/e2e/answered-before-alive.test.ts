// The whole AgentServer: a request the owner has settled comes back with his words, everything else is sent. The server's own
// index of meanings is used; the two models are scripted. All sentences are invented.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { resolveFrameworkTranscriptPath } from '../../src/core/FrameworkSessionStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig, IntelligenceProvider } from '../../src/core/types.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { TopicOperatorStore } from '../../src/users/TopicOperatorStore.js';
import { FakeEmbedder } from '../helpers/fakeEmbedder.js';

describe('the look for an earlier answer is alive in AgentServer', () => {
  let server: AgentServer; let home: string; let memory: TopicMemory; const sent: string[] = [];
  beforeAll(async () => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'answered-alive-')); const stateDir = path.join(home, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true }); fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'fixture', port: 0 }));
    const config = {
      projectName: 'fixture', projectDir: home, stateDir, port: 0, authToken: 'fixture-answered', version: '0.0.0', developmentAgent: true, mobilePairing: { multiRoute: { enabled: false } },
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
    } as unknown as InstarConfig;
    new TopicOperatorStore(path.join(stateDir, 'state')).setAuthenticatedOperator(42, { platform: 'telegram', uid: '7001', displayName: 'Robin' }, { kind: 'authenticated-inbound', ingress: 'telegram-polling', authorization: 'telegram-is-authorized-sender', senderUid: '7001', messageId: '1' });
    memory = new TopicMemory(stateDir); await memory.open(); const at = (m: number) => new Date(Date.now() - 6 * 86_400_000 + m * 60_000).toISOString();
    memory.insertMessage({ messageId: 501, topicId: 42, text: 'Should the garden lights switch off at midnight every evening?', fromUser: false, timestamp: at(0), sessionName: null });
    memory.insertMessage({ messageId: 502, topicId: 42, text: 'Yes, off at midnight.', fromUser: true, timestamp: at(3), sessionName: null, telegramUserId: 7001, forwarded: false });
    const intelligence = { evaluate: async (_p: string, o?: { attribution?: { component?: string } }) => {
      if (o?.attribution?.component === 'StandingDecisionJudge') {
        return JSON.stringify({ kind: 'covered', line: 'Use the timer.', messageId: 502 });
      }
      if (_p.includes('porch timer')) {
        if (o?.attribution?.component === 'AnsweredBeforeJudge') return '{}';
      }
      return (o?.attribution?.component === 'AnsweredBeforeJudge' ? '{"same": 1, "difference": "", "kind": "other", "words": "off at midnight"}' : '{"pass": true, "rule": "", "issue": "", "suggestion": ""}'); } } as unknown as IntelligenceProvider;
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'fixture machine' });
    server = new AgentServer({
      conversationEmbedder: new FakeEmbedder(),
      config, state: new StateManager(stateDir), intelligence, topicMemory: memory, messagingToneGate: new MessagingToneGate(intelligence),
      sessionManager: { memoryAudienceKind: () => 'owner', listRunningSessions: () => [], getSession: () => null, clearInjectionTracker: () => {}, on: () => {} } as never,
      telegram: { sendToTopic: async (topicId: number, text: string) => { sent.push(text); return { messageId: 900 + sent.length, topicId }; } } as never,
    });
    await server.start();
  }, 30_000);
  afterAll(async () => { await server?.stop(); memory?.close(); if (home) SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'answered-alive-fixture' }); });

  const reply = (text: string) => request(server.getApp()).post('/telegram/reply/42').set('Authorization', 'Bearer fixture-answered').send({ text });
  it('hands an address back that the session was never given, and sends it once a tool result has named it', async () => {
    const text = 'The seed list is at https://seeds.example.org/spring-list now.';
    const id = '11111111-2222-4333-8444-555555555555'; vi.stubEnv('HOME', home);
    const record = resolveFrameworkTranscriptPath({ framework: 'claude-code', sessionId: id, projectDir: home, homeDir: home });
    fs.mkdirSync(path.dirname(record), { recursive: true }); fs.writeFileSync(record, `${JSON.stringify({ type: 'assistant', message: { content: text } })}\n`);
    const { sessionManager } = server as unknown as { sessionManager: { listRunningSessions: () => unknown[] } };
    const running = vi.spyOn(sessionManager, 'listRunningSessions').mockReturnValue([{ id: 's1', tmuxSession: 'garden', telegramTopicId: 42, claudeSessionId: id, startedAt: new Date().toISOString() }]);
    try {
      const before = sent.length; const held = await reply(text);
      expect(held.status).toBe(422); expect(held.body).toMatchObject({ notSent: true, rule: 'B31_UNSEEN_LINK' }); expect(sent).toHaveLength(before);
      fs.appendFileSync(record, `${JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: text }] } })}\n`);
      expect((await reply(text)).status).toBe(200); expect(sent).toHaveLength(before + 1);
    } finally { sent.length = 0; running.mockRestore(); vi.unstubAllEnvs(); }
  });
  it('hands the repeated question back with the number of his answer, and sends a report', async () => {
    expect(server.conversationEmbeddings).not.toBeNull();
    const warn = vi.spyOn(console, 'warn'); const asked = 'Should the garden lights switch off at midnight, or stay on?';
    const held = await reply(asked);
    // The server's log keeps console lines: the decision stands there, the message does not.
    const lines = warn.mock.calls.map((c) => c.join(' ')).filter((l) => l.startsWith('[tone-gate] ')); warn.mockRestore();
    expect(lines).toHaveLength(2); // the verdict on the wording, then the answer given before
    expect(JSON.parse(lines[0].slice('[tone-gate] '.length))).toMatchObject({ rule: null, pass: true, topicId: 42 });
    expect(JSON.parse(lines[1].slice('[tone-gate] '.length))).toMatchObject({ rule: 'B28_ANSWERED_BEFORE', pass: false, advisory: true, topicId: 42, textLen: asked.length, textSha: createHash('sha256').update(asked).digest('hex').slice(0, 12) });
    expect(lines.join()).not.toContain('garden');
    expect(held.status).toBe(422); expect(held.body).toMatchObject({ notSent: true, rule: 'B28_ANSWERED_BEFORE' }); expect(held.body.issue).toContain('message 502');
    expect(sent).toEqual([]);
    expect((await reply('The garden lights are repaired.')).status).toBe(200); expect(sent).toEqual(['The garden lights are repaired.']);
  });

  it('shows the stored date of a standing decision without logging the quote', async () => {
    fs.writeFileSync(path.join(home, '.instar', 'state', 'owner-standing-decisions.md'), '<!-- card:start -->Use the timer. (502)<!-- card:end -->');
    const warn = vi.spyOn(console, 'warn');
    try {
      const held = await reply('Should I use the porch timer?');
      expect(held.status).toBe(422);
      expect(held.body.issue).toMatch(/standing word \(message 502 on \d{4}-\d\d-\d\d\)/);
      const lines = warn.mock.calls.map(c => c.join(' ')).filter(l => l.startsWith('[tone-gate] '));
      expect(lines.some(l => l.includes('standing-word'))).toBe(true);
      expect(lines.join()).not.toContain('Use the timer.');
    } finally { warn.mockRestore(); }
  });
});
