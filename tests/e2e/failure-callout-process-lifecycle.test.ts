import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';
import { installBuiltinJobs } from '../../src/scheduler/InstallBuiltinJobs.js';

const AUTH = 'failure-default-lifecycle';
describe('default failure-callout production lifecycle', () => {
  it('is available without preference opt-in and refuses preference promotion', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'failure-default-e2e-'));
    const stateDir = path.join(root, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    const config = { projectName: 'failure-default', projectDir: root, stateDir, port: 0, authToken: AUTH } as InstarConfig;
    const server = new AgentServer({ config, state: new StateManager(stateDir), sessionManager: createMockSessionManager() as any });
    const auth = { Authorization: `Bearer ${AUTH}` };
    const app = server.getApp();
    try {
      expect((await request(app).get('/corrections?scope=pool&severity=failure-callout&unresolved=true').set(auth)).status).toBe(200);
      expect((await request(app).post('/corrections/analyze').set(auth)).status).toBe(503);
      for (const slug of ['telegram-group-handoff', 'locked-screen-false-blocker', 'false-review-wait-without-link']) {
        const fixture = JSON.parse(fs.readFileSync(new URL(`../fixtures/failure-callouts/${slug}.json`, import.meta.url), 'utf8'));
        const created = await request(app).post('/corrections').set(auth).set('X-Instar-Request', '1')
          .send({ kind: 'infra-gap', severity: 'failure-callout', learning: fixture.learning, topicId: fixture.topicId, failureContext: fixture.context });
        expect(created.status).toBe(201);
        const endpoint = `/corrections/${created.body.id}/failure-case`;
        const diagnosis = { classification: 'enforcement-gap', standardRefs: ['Operator approves, agent does work'], rootCause: fixture.context.decisions.join(' '), classFix: 'Repair the responsible decision boundary', fixRefs: [] };
        const claim = `/corrections/${created.body.id}/failure-investigation/claim`;
        const reservation = await request(app).post(claim).set(auth).set('X-Instar-Request', '1').send({ reserve: true });
        expect(reservation.body.admission.attempts).toBe(0);
        const held = await request(app).get(`/corrections/${created.body.id}`).set(auth);
        const save = (version: number) => request(app).patch(endpoint).set(auth).set('X-Instar-Request', '1')
          .send({ version, investigation: diagnosis });
        expect((await save(held.body.version)).status).toBe(409);
        const opened = await request(app).post(claim).set(auth).set('X-Instar-Request', '1').send({ begin: reservation.body.token });
        expect(opened.body.admission.attempts).toBe(1);
        const investigated = await save(opened.body.record.version);
        expect(investigated.status).toBe(200);
        const premature = await request(app).patch(endpoint).set(auth).set('X-Instar-Request', '1').send({ version: investigated.body.version, verification: { scenario: slug, baselineRef: 'source-message', replayRef: 'not-yet-run', allowedCaseRef: 'not-yet-run', replayPassed: true, allowedCasePassed: true } });
        expect(premature.status).toBe(400);
        const repeat = await request(app).post('/corrections').set(auth).set('X-Instar-Request', '1')
          .send({ kind: 'infra-gap', severity: 'failure-callout', learning: fixture.learning, topicId: fixture.topicId, failureContext: fixture.context });
        expect(repeat.body.failureCase.state).toBe('reopened');
        const stale = await request(app).patch(endpoint).set(auth).set('X-Instar-Request', '1').send({ version: investigated.body.version, investigation: diagnosis });
        expect(stale.status).toBe(409);
      }
      const queue = await request(app).get('/corrections?scope=pool&severity=failure-callout&unresolved=true').set(auth);
      expect(queue.body.records).toHaveLength(3);
      expect(queue.body.records.every((r: any) => r.failureCase === undefined)).toBe(true);
      expect(fs.existsSync(path.join(stateDir, 'preferences.json'))).toBe(false);
    } finally { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'failure-default-lifecycle' }); }
  });

  it('keeps the notice of an unrepaired case open past every expiry and closes it once the repair is proven', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'failure-notice-e2e-'));
    const stateDir = path.join(root, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    const telegram = new TelegramAdapter({ token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100, getAttentionHubTopicId: () => 777 }, stateDir);
    vi.spyOn(telegram as unknown as { apiCall: () => Promise<unknown> }, 'apiCall').mockImplementation(async () => ({ ok: true, message_id: 1, message_thread_id: 777 }));
    const config = { projectName: 'failure-notice', projectDir: root, stateDir, port: 0, authToken: AUTH } as InstarConfig;
    const server = new AgentServer({ config, state: new StateManager(stateDir), sessionManager: createMockSessionManager() as any, telegram });
    const app = server.getApp();
    const send = (method: 'post' | 'patch', url: string, body: object) => request(app)[method](url).set({ Authorization: `Bearer ${AUTH}`, 'X-Instar-Request': '1' }).send(body);
    const start = Date.now(); let now = start;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const fixture = JSON.parse(fs.readFileSync(new URL('../fixtures/failure-callouts/telegram-group-handoff.json', import.meta.url), 'utf8'));
      const created = await send('post', '/corrections', { kind: 'infra-gap', severity: 'failure-callout', learning: fixture.learning, topicId: fixture.topicId, failureContext: fixture.context });
      expect(created.status).toBe(201);
      for (const offset of [0, 30 * 60_000, 90 * 60_000]) {
        now = start + offset;
        expect((await send('post', `/corrections/${created.body.id}/failure-investigation/claim`, {})).status).toBe(200);
      }
      const notice = () => telegram.getAttentionItems().find((item) => item.sourceContext === created.body.id)!;
      expect(notice().summary).toContain('The criticism: ');
      // Beside it: the notice of an older occurrence, and one from before the text was added.
      const same = { title: 'Older', category: 'system', priority: 'HIGH' as const, sourceContext: 'older' };
      await telegram.createAttentionItem({ ...same, id: `failure-investigation:${created.body.id}:0:t`, conditionKey: 'older', summary: notice().summary });
      await telegram.createAttentionItem({ ...same, id: `failure-investigation:${created.body.id}:1:t`, conditionKey: 'textless', summary: 'The case stays open.' });
      now = start + 200 * 86_400_000;
      telegram.runAttentionLifecyclePass(); // the first pass only lists
      telegram.runAttentionLifecyclePass();
      expect(notice().status).toBe('OPEN');
      for (const id of ['0:t', '1:t']) expect(telegram.getAttentionItem(`failure-investigation:${created.body.id}:${id}`)).toMatchObject({ status: 'DONE', closedBy: 'expired' });

      const endpoint = `/corrections/${created.body.id}/failure-case`;
      const held = await request(app).get(`/corrections/${created.body.id}`).set({ Authorization: `Bearer ${AUTH}` });
      const repaired = await send('patch', endpoint, { version: held.body.version, context: { ...held.body.failureCase.context, missing: [] },
        investigation: { classification: 'enforcement-gap', standardRefs: ['Operator approves, agent does work'], rootCause: 'The boundary let it pass', classFix: 'Repair the boundary', fixRefs: ['commit:abc'] } });
      expect(repaired.status).toBe(200);
      const proven = await send('patch', endpoint, { version: repaired.body.version,
        verification: { scenario: 'handoff', baselineRef: 'before', replayRef: 'after', allowedCaseRef: 'allowed', replayPassed: true, allowedCasePassed: true } });
      expect(proven.body.failureCase.state).toBe('verified');
      telegram.runAttentionLifecyclePass();
      expect(notice()).toMatchObject({ status: 'DONE', closedBy: 'cause-cleared' });
    } finally {
      clock.mockRestore(); await telegram.stop(); vi.restoreAllMocks();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'failure-notice-lifecycle' });
    }
  });

  it('installs and refreshes the bounded investigator through the production job installer', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'failure-job-e2e-'));
    const packageRoot = path.resolve(new URL('../..', import.meta.url).pathname);
    try {
      const report = installBuiltinJobs({ agentStateDir: root, packageRoot, port: 4199 });
      expect(report.errors).toEqual([]);
      const job = path.join(root, 'jobs', 'instar', 'failure-callout-investigator.md');
      expect(fs.readFileSync(job, 'utf8')).toContain('scope=pool');
      expect(fs.readFileSync(job, 'utf8')).toContain('4199');
      const manifest = JSON.parse(fs.readFileSync(path.join(root, 'jobs', 'schedule', 'failure-callout-investigator.json'), 'utf8'));
      expect(manifest.enabled).toBe(true);
      const fork = path.join(root, 'jobs', 'user', path.basename(job));
      fs.mkdirSync(path.dirname(fork), { recursive: true });
      const custom = fs.readFileSync(job, 'utf8') + '\nMy own instructions.';
      fs.writeFileSync(fork, custom);
      fs.writeFileSync(job, 'stale built-in');
      installBuiltinJobs({ agentStateDir: root, packageRoot, port: 4199 });
      const refreshed = fs.readFileSync(job, 'utf8');
      expect(refreshed).toContain('constitution-gap');
      expect(refreshed).toContain('Record progress and results only in the case.');
      expect(refreshed.split('tell the person ONCE')).toHaveLength(2);
      expect(fs.readFileSync(fork, 'utf8')).toBe(custom);
    } finally { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'failure-job-install-lifecycle' }); }
  });
});
