/**
 * Tier-3 E2E (feature is alive): the bound board-policy approval on a started AgentServer
 * (docs/specs/bound-board-policy-approval.md). The route answers 200 with a server-built preview, not
 * 503; with no device that has turned on approvals the send floor holds (409 no-approver, nothing
 * sent); and server.ts wires the port to the live Work Board runtime, not to a stub.
 */
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { createTrustJourneyRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { createBoundPolicyPort } from '../../src/core/trustJourney/boundBoardPolicyPort.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';

const AUTH = 'bound-e2e-token';
const tmpDirs: string[] = [];
afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/bound-board-policy-alive.test.ts' }); });

function mkConfig() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-alive-e2e-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.0.0',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}

function board(): WorkBoardService {
  const journal: UnionEntry[] = [];
  let logical = 0;
  const settings = resolveWorkBoardSettings({});
  const s = new WorkBoardService({
    machineId: 'm1',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: Date.now(), logical: logical++, node: 'm1' };
      const data = build(hlc, 'm1');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm1' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => Date.now(), settings: () => settings, ownerPersonKey: () => 'owner',
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
  });
  s.rebuild();
  return s;
}

describe('Bound board-policy approval E2E (feature is alive)', () => {
  it('a started server previews the card from the live board and holds the send floor', async () => {
    const { config, stateDir } = mkConfig();
    const trust = new AdaptiveTrust({ stateDir });
    const svc = board();
    const sent: string[] = [];
    const runtime = createTrustJourneyRuntime({
      stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'bound-e2e',
      adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
      telegram: { getOwnerUserId: () => 4242, sendOwnerDirect: async (text: string) => { sent.push(text); return { messageId: sent.length }; } },
      slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
      boardPolicyBound: createBoundPolicyPort(() => svc),
    });
    expect(runtime.boundPolicy).toBeTruthy();
    const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null } as never,
      state: new StateManager(stateDir), adaptiveTrust: trust, trustAccountPath: runtime });
    await server.start();
    try {
      const r0 = svc.createCard({ kind: 'agent' }, { title: 'Tidy the notes', need: 'Plain words', doneWhen: [{ id: 'd1', text: 'Done', certify: 'agent-may-certify' }], outward: false });
      expect(r0.ok).toBe(true);
      const post = (body: Record<string, unknown>) => request(server.getApp()).post('/trust/board-policy-bound').set('Authorization', `Bearer ${AUTH}`).send(body);
      // Auth sits in the server, not the router: an unauthenticated call is refused end to end and sends nothing.
      const anon = await request(server.getApp()).post('/trust/board-policy-bound').send({ dryRun: true });
      expect(anon.status).toBe(401);
      const wrong = await request(server.getApp()).post('/trust/board-policy-bound').set('Authorization', 'Bearer not-the-token').send({});
      expect(wrong.status).toBe(403);
      expect(sent).toEqual([]);
      const preview = await post({ dryRun: true });
      expect(preview.status).toBe(200);
      expect(preview.body).toMatchObject({ preview: true, count: 1 });
      expect(typeof preview.body.cardText).toBe('string');
      const send = await post({});
      expect(send.status).toBe(409);
      expect(send.body.status).toBe('no-approver');
      expect(sent).toEqual([]);
    } finally { await server.stop(); }
  });

  it('server.ts wires the port to the live Work Board runtime', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
    expect(src).toMatch(/boardPolicyBound:[^\n]*createBoundPolicyPort\(\(\) => _workBoardRuntime\?\.svc \?\? null\)/);
  });
});
