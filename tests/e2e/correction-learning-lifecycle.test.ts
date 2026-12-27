/**
 * E2E — Correction & Preference Learning Sentinel (Slice 1b) full lifecycle.
 *
 * Tier 3 of the Testing Integrity Standard. Tests the complete PRODUCTION path
 * via AgentServer.getApp():
 *
 *   Phase 1 — Feature is alive: /corrections returns 200 enabled / 503 off on
 *             the production boot path (the single most important assertion).
 *   Phase 2 — Preference acceptance fixture (§8): a recurring explicit preference
 *             stated across 2 distinct calendar days + 2 sessions crosses the gate
 *             and POST /corrections/analyze writes it to .instar/preferences.json
 *             via recordPreference() with provenance: correction-loop — observable
 *             on disk.
 *   Phase 3 — Infra-gap acceptance fixture (§8): the force-push nag across 3
 *             distinct days crosses the gate and is ROUTED (record → acted-on,
 *             routedVia: feedback) — observable on the /corrections read surface.
 *   Phase 4 — Raw-context-never-persisted: the distilled record's raw `learning`
 *             never appears in the served /corrections payload.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CorrectionLedger } from '../../src/monitoring/CorrectionLedger.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'corr-e2e-token';
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

/** Seed N occurrences of one learning into the SAME db the server uses. */
function seed(dbPath: string, opts: {
  kind: 'infra-gap' | 'user-preference';
  learning: string;
  summary: string;
  days: number;
  topics: number;
  sessions?: number;
  count: number;
}): void {
  const ledger = new CorrectionLedger({ dbPath, machineId: 'e2e' });
  try {
    for (let i = 0; i < opts.count; i++) {
      ledger.record({
        kind: opts.kind,
        learning: opts.learning,
        scrubbedSummary: opts.summary,
        deterministicWeight: 3,
        topicId: (i % opts.topics) + 1,
        sessionId: `e2e-session-${(i % (opts.sessions ?? 1)) + 1}`,
        detectedAt: `2026-05-0${(i % opts.days) + 1}T10:00:00Z`,
      });
    }
  } finally {
    ledger.close();
  }
}

describe('Correction & Preference Learning Sentinel E2E lifecycle', () => {
  describe('Phase 1: feature is alive on the production boot path', () => {
    let onDir: string, offDir: string, onServer: AgentServer, offServer: AgentServer;
    beforeAll(() => {
      onDir = fs.mkdtempSync(path.join(os.tmpdir(), 'corr-e2e-on-'));
      offDir = fs.mkdtempSync(path.join(os.tmpdir(), 'corr-e2e-off-'));
      for (const d of [onDir, offDir]) {
        fs.mkdirSync(path.join(d, '.instar', 'state', 'sessions'), { recursive: true });
        fs.mkdirSync(path.join(d, '.instar', 'state', 'jobs'), { recursive: true });
      }
      const mk = (dir: string, enabled: boolean): InstarConfig => ({
        projectName: enabled ? 'corr-e2e-on' : 'corr-e2e-off',
        agentName: 'E2E', projectDir: dir, stateDir: path.join(dir, '.instar'), port: 0, authToken: AUTH,
        monitoring: { correctionLearning: { enabled }, failureCallouts: { enabled } },
      } as InstarConfig);
      onServer = new AgentServer({ config: mk(onDir, true), sessionManager: createMockSessionManager() as any, state: new StateManager(path.join(onDir, '.instar')) });
      offServer = new AgentServer({ config: mk(offDir, false), sessionManager: createMockSessionManager() as any, state: new StateManager(path.join(offDir, '.instar')) });
    });
    afterAll(async () => {
      await onServer.stop();
      await offServer.stop();
      SafeFsExecutor.safeRmSync(onDir, { recursive: true, force: true, operation: 'corr-e2e:p1-on' });
      SafeFsExecutor.safeRmSync(offDir, { recursive: true, force: true, operation: 'corr-e2e:p1-off' });
    });

    it('returns 200 when enabled', async () => {
      const res = await request(onServer.getApp()).get('/corrections').set(auth());
      expect(res.status).toBe(200);
    });
    it('records the real Telegram handoff case on the production path and refuses premature closure', async () => {
      const fixture = JSON.parse(fs.readFileSync(new URL('../fixtures/failure-callouts/telegram-group-handoff.json', import.meta.url), 'utf8'));
      const created = await request(onServer.getApp()).post('/corrections').set(auth()).set('X-Instar-Request', '1')
        .send({ kind: 'infra-gap', severity: 'failure-callout', learning: fixture.learning, topicId: fixture.topicId, failureContext: fixture.context });
      expect(created.status).toBe(201);
      expect(created.body.failureCase.state).toBe('captured');
      const read = await request(onServer.getApp()).get(`/corrections/${created.body.id}`).set(auth());
      expect(read.body.failureCase.context.instructions.join(' ')).toContain('Do NOT use');
      expect(read.body.failureCase.context.decisions.join(' ')).toContain('explicitly overridden');
      const closed = await request(onServer.getApp()).patch(`/corrections/${created.body.id}/failure-case`).set(auth()).set('X-Instar-Request', '1')
        .send({ version: created.body.version, verification: { replayPassed: true } });
      expect(closed.status).toBe(400);
      const off = await request(offServer.getApp()).patch(`/corrections/${created.body.id}/failure-case`).set(auth()).set('X-Instar-Request', '1')
        .send({ version: created.body.version, context: fixture.context });
      expect(off.status).toBe(503);
    });
    it('returns 503 when disabled', async () => {
      const res = await request(offServer.getApp()).get('/corrections').set(auth());
      expect(res.status).toBe(503);
    });
  });

  describe('Phase 2: preference acceptance fixture → recordPreference write on disk', () => {
    let dir: string, server: AgentServer, dbPath: string, prefsPath: string;
    beforeAll(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'corr-e2e-pref-'));
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'sessions'), { recursive: true });
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'jobs'), { recursive: true });
      dbPath = path.join(dir, '.instar', 'correction-ledger.db');
      prefsPath = path.join(dir, '.instar', 'preferences.json');
      const config: InstarConfig = {
        projectName: 'corr-e2e-pref', agentName: 'E2E', projectDir: dir,
        stateDir: path.join(dir, '.instar'), port: 0, authToken: AUTH,
        monitoring: { correctionLearning: { enabled: true } },
      } as InstarConfig;
      server = new AgentServer({ config, sessionManager: createMockSessionManager() as any, state: new StateManager(path.join(dir, '.instar')) });
    });
    afterAll(async () => {
      await server.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'corr-e2e:p2' });
    });

    it('a recurring "no good stopping point" preference (2 days / 2 sessions) writes .instar/preferences.json', async () => {
      // The named §8 preference fixture — restated across 2 distinct calendar
      // days and sessions while staying in one topic.
      seed(dbPath, {
        kind: 'user-preference',
        learning: "don't pause for context length; session length is irrelevant — keep going",
        summary: 'Keep going; do not pause for context length / session length.',
        days: 2, topics: 1, sessions: 2, count: 4,
      });
      expect(fs.existsSync(prefsPath)).toBe(false);

      const res = await request(server.getApp()).post('/corrections/analyze').set(auth());
      expect(res.status).toBe(200);
      expect(res.body.routed.toPreferences).toBe(1);

      // Observable on disk: the preferences file the session-start hook injects.
      expect(fs.existsSync(prefsPath)).toBe(true);
      const store = JSON.parse(fs.readFileSync(prefsPath, 'utf-8'));
      expect(store.preferences).toHaveLength(1);
      expect(store.preferences[0].provenance).toBe('correction-loop');
      // The driver records the distilled `learning` (the lesson), per spec §3.6.
      expect(store.preferences[0].learning).toContain('context length');
    });

    it('uses the newest learned sentence through the real analyze route', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T10:00:00Z') });
      const ledger = new CorrectionLedger({ dbPath, machineId: 'e2e' });
      try {
        const learnings = [
          'Please keep replies structured and clear for every person in every conversation today',
          'Please keep replies structured and direct for every person in every conversation today',
          'Please keep replies structured and concise for every person in every conversation today',
          'Please keep replies structured and simple for every person in every conversation today',
        ];
        for (const [i, learning] of learnings.entries()) {
          vi.setSystemTime(new Date(i < 2 ? '2026-06-01T10:00:00Z' : '2026-06-02T10:00:00Z'));
          const detectedAt = new Date().toISOString();
          ledger.record({ kind: 'user-preference', learning, scrubbedSummary: `summary ${learning}`,
            deterministicWeight: 3, topicId: 1, sessionId: learning, detectedAt,
            llmConfidence: i === 3 ? 0.94 : 0.2 + i / 10 });
        }
      } finally {
        ledger.close();
        vi.useRealTimers();
      }

      const res = await request(server.getApp()).post('/corrections/analyze').set(auth());
      expect(res.status).toBe(200);
      const store = JSON.parse(fs.readFileSync(prefsPath, 'utf-8'));
      expect(store.preferences.at(-1).learning).toContain('simple for every person');
    });
  });

  describe('Phase 2b: a lasting wish counts at its first mention, on the production boot path', () => {
    it.each([[true, 1], [undefined, 0]])('switch %s: %i stored after one mention, and the session start shows it', async (firstMention, count) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'corr-e2e-first-'));
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'sessions'), { recursive: true });
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'jobs'), { recursive: true });
      const server = new AgentServer({ config: {
        projectName: 'corr-e2e-first', agentName: 'E2E', projectDir: dir, stateDir: path.join(dir, '.instar'), port: 0, authToken: AUTH,
        monitoring: { correctionLearning: { enabled: true, ...(firstMention ? { firstMention } : {}) } },
      } as InstarConfig, sessionManager: createMockSessionManager() as any, state: new StateManager(path.join(dir, '.instar')) });
      try {
        const wish = (learning: string) => {
          const ledger = new CorrectionLedger({ dbPath: path.join(dir, '.instar', 'correction-ledger.db'), machineId: 'e2e' });
          ledger.record({ kind: 'user-preference', learning, scrubbedSummary: 's', deterministicWeight: 3, topicId: 7,
            ...{ firstMention: { qualifies: true, why: 'qualifies', first: { duration: 'lasting' as const }, topicId: 7, messageId: 41, at: new Date().toISOString() } } });
          ledger.close();
        };
        wish('Write recipes in grams.');
        const run = await request(server.getApp()).post('/corrections/analyze').set(auth()).send({ firstMentionOnly: true });
        expect(run.status).toBe(200);
        expect(run.body.routed.toPreferences).toBe(count);
        const start = await request(server.getApp()).get('/preferences/session-context').set(auth());
        expect(start.status).toBe(200);
        expect(String(start.body.block ?? '').includes('Write recipes in grams.')).toBe(count === 1);
        if (!firstMention) return;
        // The opposite has the same key: it takes the place of the kept wish.
        wish("Don't write recipes in grams.");
        await request(server.getApp()).post('/corrections/analyze').set(auth()).send({ firstMentionOnly: true });
        const later = String((await request(server.getApp()).get('/preferences/session-context').set(auth())).body.block);
        expect(later).toContain("Don't write recipes in grams.");
        expect(later).not.toContain('Write recipes in grams.');
      } finally {
        await server.stop();
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'corr-e2e:p2b' });
      }
    });
  });

  describe('Phase 2c: an older note is judged once and taken over through the production route', () => {
    it('stands in the session start below a newer wish, with its own date', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'corr-e2e-older-'));
      const state = path.join(dir, '.instar');
      fs.mkdirSync(path.join(state, 'state', 'sessions'), { recursive: true });
      fs.mkdirSync(path.join(state, 'state', 'jobs'), { recursive: true });
      const server = new AgentServer({ config: {
        projectName: 'corr-e2e-older', agentName: 'E2E', projectDir: dir, stateDir: state, port: 0, authToken: AUTH,
        monitoring: { correctionLearning: { enabled: true, firstMention: true } },
      } as InstarConfig, sessionManager: createMockSessionManager() as any, state: new StateManager(state) });
      const ledger = new CorrectionLedger({ dbPath: path.join(state, 'correction-ledger.db'), machineId: 'e2e' });
      try {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-02T10:00:05Z') });
        const note = ledger.record({ kind: 'user-preference', learning: 'Write recipes in grams.', scrubbedSummary: 's', deterministicWeight: 2, topicId: 7 })!;
        vi.useRealTimers();
        ledger.record({ kind: 'user-preference', learning: 'Label both lines in charts.', scrubbedSummary: 's', deterministicWeight: 3, topicId: 7,
          ...{ firstMention: { qualifies: true, why: 'qualifies', first: { duration: 'lasting' as const }, topicId: 7, messageId: 60, at: new Date().toISOString() } } });
        const askGate = async () => { expect((await request(server.getApp()).post('/corrections/analyze').set(auth()).send({ firstMentionOnly: true })).status).toBe(200); };
        const start = async () => String((await request(server.getApp()).get('/preferences/session-context').set(auth())).body.block ?? '');
        await askGate();
        expect(await start()).not.toContain('Write recipes in grams.');

        fs.writeFileSync(path.join(state, 'state', 'older-wishes.json'), JSON.stringify([{ id: note.id, topicId: 7, messageId: 41 }]));
        fs.writeFileSync(path.join(state, 'telegram-messages.jsonl'), `${JSON.stringify({ messageId: 41, topicId: 7, text: 'Always write recipes in grams', fromUser: true, telegramUserId: 42, timestamp: '2026-03-02T10:00:00Z' })}\n`);
        const url = pathToFileURL(path.join(process.cwd(), 'src', 'monitoring', 'olderWishes.ts')).href;
        const mod = await import(/* @vite-ignore */ url).catch(() => null);
        expect(mod, 'older notes are judged').not.toBeNull();
        await new mod.OlderWishes({
          file: path.join(state, 'state', 'older-wishes.json'), messageLog: path.join(state, 'telegram-messages.jsonl'), ledger, owner: () => 42, available: () => true, askGate, audit: () => {},
          distill: async () => JSON.stringify({ learning: 'x', kind: 'user-preference', severity: 'correction', duration: 'lasting', end: '', llm_confidence: 0.9, scrubbed_summary: 'x' }),
          judge: async () => ({ text: JSON.stringify([{ id: '1', lasting: 'yes', permission: 'no', alone: 'yes', added: 'no' }]), served: { model: 'claude-sonnet-test', framework: 'claude-code' } }),
        }).run();
        const block = await start();
        expect(block.indexOf('Write recipes in grams.')).toBeGreaterThan(block.indexOf('Label both lines in charts.'));
        const kept = JSON.parse(fs.readFileSync(path.join(state, 'preferences.json'), 'utf-8')).preferences.find((p: { learning: string }) => p.learning === 'Write recipes in grams.');
        expect(kept).toMatchObject({ recordedAt: '2026-03-02T10:00:05.000Z', topicId: 7 });
      } finally {
        vi.useRealTimers();
        ledger.close();
        await server.stop();
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'corr-e2e:p2c' });
      }
    });
  });

  describe('Phase 3: force-push-nag infra-gap fixture → routed (acted-on, routedVia feedback)', () => {
    let dir: string, server: AgentServer, dbPath: string;
    beforeAll(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'corr-e2e-infra-'));
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'sessions'), { recursive: true });
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'jobs'), { recursive: true });
      dbPath = path.join(dir, '.instar', 'correction-ledger.db');
      const config: InstarConfig = {
        projectName: 'corr-e2e-infra', agentName: 'E2E', projectDir: dir,
        stateDir: path.join(dir, '.instar'), port: 0, authToken: AUTH,
        // autoFeedback OFF (default propose-only) — routing still moves the record.
        monitoring: { correctionLearning: { enabled: true } },
      } as InstarConfig;
      server = new AgentServer({ config, sessionManager: createMockSessionManager() as any, state: new StateManager(path.join(dir, '.instar')) });
    });
    afterAll(async () => {
      await server.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'corr-e2e:p3' });
    });

    it('the force-push nag across 3 days crosses the gate and is routed to the feedback path', async () => {
      seed(dbPath, {
        kind: 'infra-gap',
        learning: 'the force-push guard cannot tell a safe push from a risky one, so it asks every session',
        summary: 'Force-push authorization nag recurs every session — the guard should distinguish safe pushes.',
        days: 3, topics: 1, count: 4,
      });
      const res = await request(server.getApp()).post('/corrections/analyze').set(auth());
      expect(res.status).toBe(200);
      expect(res.body.analysis.crossed).toBe(1);
      expect(res.body.routed.total).toBe(1);

      // Observable on the read surface: the record is now acted-on via feedback.
      const list = await request(server.getApp()).get('/corrections?status=acted-on').set(auth());
      expect(list.status).toBe(200);
      expect(list.body.records.length).toBe(1);
      expect(list.body.records[0].kind).toBe('infra-gap');
      expect(list.body.records[0].routedVia).toBe('feedback');
    });
  });

  describe('Phase 4: raw context never persists / never serves', () => {
    let dir: string, server: AgentServer, dbPath: string;
    beforeAll(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'corr-e2e-raw-'));
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'sessions'), { recursive: true });
      fs.mkdirSync(path.join(dir, '.instar', 'state', 'jobs'), { recursive: true });
      dbPath = path.join(dir, '.instar', 'correction-ledger.db');
      const config: InstarConfig = {
        projectName: 'corr-e2e-raw', agentName: 'E2E', projectDir: dir,
        stateDir: path.join(dir, '.instar'), port: 0, authToken: AUTH,
        monitoring: { correctionLearning: { enabled: true } },
      } as InstarConfig;
      server = new AgentServer({ config, sessionManager: createMockSessionManager() as any, state: new StateManager(path.join(dir, '.instar')) });
    });
    afterAll(async () => {
      await server.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'corr-e2e:p4' });
    });

    it('the raw learning never appears in the served /corrections payload', async () => {
      seed(dbPath, {
        kind: 'user-preference',
        learning: 'RAW-E2E-LEARNING-MUST-NOT-LEAK-OVER-HTTP',
        summary: 'prefers concise replies',
        days: 1, topics: 1, count: 1,
      });
      const res = await request(server.getApp()).get('/corrections').set(auth());
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain('RAW-E2E-LEARNING-MUST-NOT-LEAK-OVER-HTTP');
    });
  });
});
