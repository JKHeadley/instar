// All candidate messages in this fixture are synthetic illustrations.
// safe-fs-allow: fixture teardown removes only its temporary agent home.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { MessagingToneGate, resolveToneGateOperatorConfig } from '../../src/core/MessagingToneGate.js';
import type { InstarConfig, IntelligenceProvider } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('historical scope advisory is alive in AgentServer', () => {
  let server: AgentServer;
  let home: string;
  const prompts: string[] = [];
  const sent: string[] = [];
  let pass = false;
  let rule = 'B27_HISTORY_SCOPE';
  beforeAll(async () => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'history-scope-agent-'));
    const stateDir = path.join(home, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    const config = {
      projectName: 'fixture', projectDir: home, stateDir, port: 0, authToken: 'fixture-history', version: '0.0.0',
      toneGate: { advisoryMigration: false, strongCheck: { enabled: true } },
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
    } as unknown as InstarConfig;
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'fixture', port: 0 }));
    const intelligence: IntelligenceProvider = { singleSubscription: true, evaluate: async (prompt, opts) => {
      opts?.provenance?.onCorrelationId?.('history-check-' + prompts.length);
      prompts.push(prompt);
      return JSON.stringify(pass ? { pass: true, rule: '', issue: '', suggestion: '' } : { pass: false, rule, issue: 'Unqualified historical absence.', suggestion: 'State the evidence limits.' });
    } };
    // Same gate construction and config resolver as commands/server.ts; only the model and Telegram wire are scripted.
    const gate = new MessagingToneGate(intelligence, () => resolveToneGateOperatorConfig(config));
    server = new AgentServer({ config, state: new StateManager(stateDir),
      sessionManager: { listRunningSessions: () => [], getSession: () => null, clearInjectionTracker: () => {}, on: () => {} } as any,
      messagingToneGate: gate,
      telegram: { sendToTopic: async (_topic: number, text: string) => { sent.push(text); return { messageId: sent.length, topicId: 42 }; } } as any,
    });
    await server.start();
  });
  afterAll(async () => {
    await server?.stop();
    if (home) SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'history-scope-e2e-fixture' });
  });
  it('reviews a real authenticated reply without the separate response reviewer enabled', async () => {
    const held = await request(server.getApp()).post('/telegram/reply/42').set('Authorization', 'Bearer fixture-history').send({ text: 'None of the earlier sandbox trials have ever been executed.' });
    expect(held.status).toBe(422);
    expect(held.body).toMatchObject({ error: 'tone-gate-advisory', rule: 'B27_HISTORY_SCOPE', notSent: true });
    expect(held.body.suggestion).toBe('Search 2-3 keywords first: GET /mobile/conversations/search?q=WORDS&scope=pool, then GET /work-board. If it says partial, failedMachines or unsearched, say what was not searched. State the evidence limits.');
    expect(prompts[0]).toContain('B27_HISTORY_SCOPE');
    expect(prompts[0]).not.toContain('Search 2-3 keywords');
    expect(sent).toEqual([]);
    pass = true;
    const text = 'Earlier VM tests are recorded. No combined policy run was found in the records I checked.';
    const delivered = await request(server.getApp()).post('/telegram/reply/42').set('Authorization', 'Bearer fixture-history').send({ text, metadata: { toneAdvisoryComplied: 'B27_HISTORY_SCOPE' } });
    expect(delivered.status).toBe(200);
    expect(sent).toEqual([text]);
  });
  it('checks the exact decision and changed text before crediting a correction once', async () => {
    pass = false;
    const rule = 'B27_HISTORY_SCOPE';
    const original = 'We never held a rehearsal.';
    const fixed = 'The rehearsal calendar I checked covers only July.';
    const send = (text: string, ref?: string) => request(server.getApp()).post('/telegram/reply/43')
      .set('Authorization', 'Bearer fixture-history').send({ text,
        metadata: ref ? { toneAdvisoryComplied: rule, toneAdvisoryDecisionRef: ref } : {} });
    const held = await send(original);
    expect(held.status).toBe(422);
    expect(held.body.decisionRef).toBeTruthy();
    const same = await send(original, held.body.decisionRef);
    expect(same.status).toBe(422);
    const unrelated = await send(fixed, 'unknown-decision');
    expect(unrelated.status).toBe(422);
    const before = prompts.length;
    expect((await send(fixed + ' August remains unchecked.', unrelated.body.decisionRef)).status).toBe(200);
    expect(prompts.length).toBe(before + 1);
    expect((await send(fixed, unrelated.body.decisionRef)).status).toBe(422);
  });
  it('hands a message that only corrects an earlier one back to the agent, with what to do instead', async () => {
    pass = false; rule = 'B29_CORRECTS_EARLIER';
    const before = sent.length;
    const held = await request(server.getApp()).post('/telegram/reply/42').set('Authorization', 'Bearer fixture-history').send({ text: 'Correction: I said the bakery opens at eight, it is nine.' });
    expect(held.status).toBe(422);
    expect(held.body).toMatchObject({ error: 'tone-gate-advisory', rule: 'B29_CORRECTS_EARLIER', notSent: true });
    expect(held.body.suggestion).toContain('repair the fact where it stands');
    expect(prompts.at(-1)).toContain('=== CORRECTIONS OF EARLIER MESSAGES ===');
    expect(sent).toHaveLength(before);
  });
});
