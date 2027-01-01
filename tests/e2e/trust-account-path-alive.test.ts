/**
 * Tier-3 E2E (feature is alive): trust-journey stage 0 part B on the production paths. A real
 * AgentServer serves the routes; the store rides a real CoherenceJournal through the replicated
 * emitter (the sink server.ts uses wherever the journal runs). The card flow raises a setting, the
 * record is durable in the journal, and a rebuilt runtime (a restart) runs the load check: the proven
 * raise stays, a hand-edited one is restored.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import { createTrustJourneyRuntime, journalSink } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { TRUST_GRANT_KIND_REGISTRATION, TRUST_JOURNEY_STORE_KEY } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';
import { trustJourneyBackupFiles } from '../../src/core/BackupManager.js';
import { HookEventReceiver } from '../../src/monitoring/HookEventReceiver.js';

// The invented files here carry no real signature: every machine answers as one that cannot read signatures.
vi.mock('../../src/core/trustJourney/taskStep.js', async (original) => ({ ...(await original() as object), signerOf: async () => null }));

const AUTH = 'tj-e2e-token';
const OWNER = 424242;
const tmpDirs: string[] = [];
afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/trust-account-path-alive.test.ts' }); });

function mkConfig() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-alive-e2e-')); tmpDirs.push(tmpDir);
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

function journalRig(stateDir: string) {
  const reg = new ReplicatedKindRegistry(); reg.register(TRUST_GRANT_KIND_REGISTRATION);
  const journal = new CoherenceJournal({ stateDir, machineId: 'm1', flushIntervalMs: 1_000_000 } as never);
  journal.open(); journal.setReplicatedKindRegistry(reg);
  let t = Date.parse('2026-11-16T08:00:00Z');
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [TRUST_JOURNEY_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const streams = new ReplicatedPeerStreamReader({ stateDir, registry: reg, selfMachineId: 'm1', autoRebuild: false });
  const sink = journalSink({
    emit: (k, b) => { const r = emitter.emit(TRUST_JOURNEY_STORE_KEY, k, b as never); journal.flush(); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}) }; },
    awaitDurable: async () => { journal.flush(); },
    loadUnion: () => {
      journal.flush();
      const out: Array<{ recordKey: string; data: Record<string, unknown> }> = [];
      for (const byOrigin of streams.loadAllOriginRecords(TRUST_JOURNEY_STORE_KEY).values()) for (const r of byOrigin) out.push({ recordKey: r.envelope.recordKey, data: { ...r.data } });
      return out;
    },
  });
  return { journal, sink };
}

describe('Trust account path E2E (feature is alive)', () => {
  it('a started production server admits connector reads without granting writes, including after runtime reload', async () => {
    const { config, stateDir } = mkConfig();
    const rig = journalRig(stateDir);
    const trust = new AdaptiveTrust({ stateDir });
    const makeRuntime = () => createTrustJourneyRuntime({
      stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never,
      installationId: 'connector-e2e', sink: rig.sink, adaptiveTrust: trust,
      autonomyManager: null, trustRecovery: null, telegram: null, slack: null,
      slackOwnerUserId: () => null, holdsLease: () => true,
    });
    try {
      for (let boot = 0; boot < 2; boot++) {
        const runtime = makeRuntime();
        const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null } as never,
          state: new StateManager(stateDir), adaptiveTrust: trust, trustAccountPath: runtime,
          operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative }),
        });
        await server.start();
        try {
          const evaluate = (tool_name: string) => request(server.getApp()).post('/operations/evaluate')
            .set('Authorization', `Bearer ${AUTH}`).send({ service: tool_name.split('__')[1], mutability: 'modify',
              reversibility: 'reversible', description: 'connector lifecycle fixture', tool_name, tool_input: {} });
          const schedule = await evaluate('mcp__codex_apps__automations_create');
          expect(schedule.body).toMatchObject({ action: 'proceed', trust: { why: 'session-schedule' } });
          for (const name of ['mcp__codex_apps__github__fetch_pr', 'mcp__codex_apps__github_get_pr_info', 'mcp__other_engine__github__list_pull_requests',
            'mcp__threadline__threadline_discover', 'mcp__threadline__threadline_agents', 'mcp__codex_apps__automations__peek']) {
            const response = await evaluate(name);
            expect(response.status).toBe(200);
            expect(response.body).toMatchObject({ action: 'proceed', trust: { verdict: 'not-gated', why: 'read' } });
          }
          expect(runtime.store.openRequests()).toHaveLength(0);
          for (const name of ['mcp__codex_apps__github__push_files', 'mcp__other_engine__github_read_then_merge', 'mcp__bridge__inspect_read', 'mcp__bridge__opaque',
            'mcp__threadline__threadline_send', 'mcp__threadline__threadline_delete']) {
            const response = await evaluate(name);
            expect(response.status).toBe(200);
            // Governed write, no grant: the trust verdict is an ask. This fixture has no Telegram, no Slack and no accepted
            // device, so no card can reach the owner and the server refuses plainly instead of claiming a wait
            // (approval-request-delivery). The write is never admitted either way.
            expect(response.body).toMatchObject({ action: 'block', approval: { version: 1, surface: 'none' }, trust: { verdict: 'ask', why: 'no-grant' } });
            expect(['unconfirmed', 'not-opened']).toContain(response.body.approval.status);
            expect(String(response.body.reason)).not.toMatch(/waiting for|card was delivered/i);
          }
        } finally { await server.stop(); }
      }
    } finally { rig.journal.close(); }
  });

  it('ends the sharing of a file without a request, records it on the lead machine, and asks for every other change of access', async () => {
    const { config, stateDir } = mkConfig();
    const rig = journalRig(stateDir);
    const trust = new AdaptiveTrust({ stateDir });
    let lead = true;
    const runtime = createTrustJourneyRuntime({
      stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'access-e2e', sink: rig.sink, adaptiveTrust: trust,
      autonomyManager: null, trustRecovery: null, telegram: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => lead,
    });
    const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null } as never,
      state: new StateManager(stateDir), adaptiveTrust: trust, trustAccountPath: runtime,
      operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative }) });
    await server.start();
    try {
      const call = async (tool: string, tool_input: object) => (await request(server.getApp()).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`)
        .send({ service: 'google-workspace', mutability: 'modify', reversibility: 'reversible', description: 'access fixture',
          tool_name: `mcp__google-workspace__${tool}`, tool_input: { user_google_email: 'mia@example.test', file_id: 'file-1', ...tool_input } }).expect(200)).body;
      const evaluate = (more: object) => call('manage_drive_access', { permission_id: 'anyoneWithLink', ...more });
      const linkOff = () => call('set_drive_file_permissions', { link_sharing: 'off' });
      const outcomes = path.join(stateDir, 'state', 'trust-journey-outcomes.jsonl');
      const recorded = () => (fs.existsSync(outcomes) ? fs.readFileSync(outcomes, 'utf-8').trim().split('\n').map((l) => JSON.parse(l)) : []);

      const goes = { action: 'proceed', trust: { verdict: 'not-gated', why: 'only-takes-access-away' } };
      expect(await evaluate({ action: 'revoke' })).toMatchObject(goes);
      trust.grantTrust('google-workspace', 'modify', 'approve-always', 'Ask me first');
      expect(await evaluate({ action: 'revoke' })).toMatchObject(goes);
      expect(await linkOff()).toMatchObject(goes);
      expect(runtime.store.openRequests()).toHaveLength(0);
      expect(recorded()).toHaveLength(3);
      // Only the go-ahead is recorded: whether the call worked is not known here.
      for (const row of recorded()) expect(row).toMatchObject({ kind: 'google-workspace.modify', sourceType: 'only-takes-access-away', outcome: 'not-yet-checked' });

      for (const more of [{ action: 'update', role: 'writer' }, { action: 'revoke', share_with: 'tom@example.test' }]) {
        expect(await evaluate(more)).toMatchObject({ action: 'block', trust: { verdict: 'ask' } });
      }
      lead = false; // another machine does not decide alone: the lead machine does
      expect(await evaluate({ action: 'revoke' })).toMatchObject({ action: 'ask', trust: { verdict: 'ask', why: 'holder-unreachable' } });
      lead = true;
      trust.grantTrust('google-workspace', 'modify', 'blocked', 'Never do this');
      for (const answer of [await evaluate({ action: 'revoke' }), await linkOff()]) expect(answer).toMatchObject({ action: 'block', trust: { verdict: 'refused', why: 'blocked' } });
      expect(recorded()).toHaveLength(3);
    } finally { await server.stop(); rig.journal.close(); }
  });

  it('a conversation may pause the reminder it made, also after a restart, and nothing else', async () => {
    const { config, stateDir } = mkConfig();
    const rig = journalRig(stateDir);
    const trust = new AdaptiveTrust({ stateDir });
    const update = 'mcp__codex_apps__automations__update';
    const session = (id: string, tmuxSession: string, subscriptionAccountId: string) => ({ id, name: tmuxSession, tmuxSession, status: 'running', subscriptionAccountId });
    const notes = path.join(stateDir, 'state', 'own-reminders.json');
    try {
      for (const boot of [1, 2]) {
        // The second start gives the same conversation a new session id, as a real restart does.
        const sessions = [session(`garden-${boot}`, 'garden', 'account-a'), session(`kitchen-${boot}`, 'kitchen', 'account-a'), session(`moved-${boot}`, 'moved', 'account-b')];
        const runtime = createTrustJourneyRuntime({
          stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'reminder-e2e', sink: rig.sink, adaptiveTrust: trust,
          autonomyManager: null, trustRecovery: null, telegram: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
        });
        const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => sessions, getSession: () => null, getSessionById: (id: string) => sessions.find((s) => s.id === id), setClaudeSessionId: () => {} } as never,
          state: new StateManager(stateDir), adaptiveTrust: trust, trustAccountPath: runtime, hookEventReceiver: new HookEventReceiver({ stateDir }),
          operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative }) });
        await server.start();
        try {
          const post = (route: string, body: object) => request(server.getApp()).post(route).set('Authorization', `Bearer ${AUTH}`).send(body);
          const make = (who: string, thread: string) => post(`/hooks/events?instar_sid=${who}-${boot}`, { event: 'PostToolUse', session_id: thread, tool_name: 'mcp__codex_apps__automations__create', created_reminder_id: 'reminder-1' });
          const ask = async (tool_input: object, o: { who?: string; thread?: string; tool?: string; more?: object } = {}) => (await post('/operations/evaluate', { service: 'codex_apps', mutability: 'modify', reversibility: 'reversible',
            description: 'reminder fixture', tool_name: o.tool ?? update, tool_input, sessionId: `${o.who ?? 'garden'}-${boot}`, sessionName: o.who ?? 'garden', nativeSessionId: o.thread ?? 'conversation-1', ...o.more })).body as { action: string; trust?: { why?: string } };
          const pause = { jawbone_id: 'reminder-1', is_enabled: false };
          if (boot === 1) {
            expect((await ask(pause)).action).toBe('block'); // nobody noted it yet
            expect((await make('garden', 'conversation-1')).status).toBe(200);
          }
          expect((await make('kitchen', 'conversation-2')).status).toBe(200); // a later claim to the same id changes nothing
          expect(await ask(pause)).toMatchObject({ action: 'proceed', trust: { why: 'own-schedule-pause' } });
          const refused: Array<[string, Promise<{ action: string }>]> = [
            ['a new text beside the pause', ask({ ...pause, prompt: 'Something else' })],
            ['switching it on', ask({ ...pause, is_enabled: true })],
            ['off as a word', ask({ ...pause, is_enabled: 'false' })],
            ['an unknown reminder', ask({ ...pause, jawbone_id: 'reminder-2' })],
            ['another conversation', ask(pause, { who: 'kitchen', thread: 'conversation-2' })],
            ['the same conversation under another account', ask(pause, { who: 'moved' })],
            ['deleting it', ask(pause, { tool: 'mcp__codex_apps__automations__delete' })],
            ['only saying that it is its own', ask(pause, { thread: 'conversation-3', more: { ownReminderPause: true } })],
          ];
          for (const [name, answer] of refused) expect((await answer).action, name).toBe('block');
        } finally { await server.stop(); }
      }
      const kept = fs.readFileSync(notes, 'utf-8');
      expect(JSON.parse(kept)).toHaveLength(1);
      fs.writeFileSync(notes, kept.slice(1));
      const { isOwnReminder } = await import('../../src/core/trustJourney/ownReminders.js');
      expect(isOwnReminder(stateDir, 'reminder-1', { thread: 'conversation-1', account: 'account-a' })).toBe(false); // an unreadable note asks as before
    } finally { rig.journal.close(); }
  });

  it('routes answer, the card flow raises through the journal, and a restart keeps the proven raise and restores a hand edit', async () => {
    const { config, stateDir } = mkConfig();
    const rig = journalRig(stateDir);
    const trust = new AdaptiveTrust({ stateDir });
    const sent: Array<{ text: string; replyTo?: number; messageId: number }> = [];
    let id = 100;
    const mk = (sink = rig.sink) => createTrustJourneyRuntime({
      stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'e2e', sink,
      adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
      telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: async (text, replyTo) => { const messageId = id++; sent.push({ text, replyTo, messageId }); return { messageId }; } },
      slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
    });
    const runtime = mk();
    const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null } as never, state: new StateManager(stateDir), adaptiveTrust: trust, trustAccountPath: runtime });
    await server.start();
    try {
      const app = server.getApp();
      const auth = { Authorization: `Bearer ${AUTH}` };
      // Alive: the routes answer (not 503) with the runtime wired through AgentServer.
      expect((await request(app).get('/trust/requests').set(auth)).status).toBe(200);
      // The token alone cannot raise.
      expect((await request(app).post('/trust/grant').set(auth).send({ service: 'gmail', operation: 'write', level: 'autonomous', statement: 'self' })).status).toBe(403);
      // The agent opens the request; the server asks for acceptance first.
      const open = await request(app).post('/trust/requests').set(auth).send({ change: { kind: 'trust-grant', service: 'gmail', operation: 'write', level: 'autonomous' } });
      expect(open.status).toBe(202);
      const stmt = acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'e2e' });
      const receipt = (text: string, n: number, replyTo?: string) => ({
        receiptId: `tg-${n}`, adapter: 'telegram' as const, senderId: String(OWNER), chatId: String(OWNER), chatType: 'private',
        messageId: String(9000 + n), ...(replyTo ? { replyToMessageId: replyTo } : {}), text, senderIsBot: false, forwarded: false,
        uniqueKey: `tg-update:${n}`, receivedAt: new Date().toISOString(), receivedBy: 'self',
      });
      expect(await runtime.ingest(receipt(stmt, 1))).toBe('acceptance-recorded');
      const card = sent.find((m) => m.text.includes('reply to this message with: approve'))!;
      // The code is on the person's card only; the agent's response never carries it.
      expect(open.body.code).toBeUndefined();
      const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
      expect(await runtime.ingest(receipt(`approve ${code}`, 2, String(card.messageId)))).toBe('approved');
      expect(trust.getTrustLevel('gmail', 'write').level).toBe('autonomous');
      // Durable in the journal and in the backup set.
      rig.journal.flush();
      expect(trustJourneyBackupFiles(stateDir).some((f) => f.endsWith('.trust-grant-record.jsonl'))).toBe(true);

      // Restart: a new runtime over the same journal keeps the proven raise.
      const restarted = mk();
      expect(await restarted.checkAtLoad()).toEqual([]);
      expect(trust.getTrustLevel('gmail', 'write').level).toBe('autonomous');
      expect(restarted.store.openRequests()).toHaveLength(0);

      // A hand edit of another operation, wider than its committed narrowing, is restored at load.
      trust.grantTrust('gmail', 'delete', 'blocked', 'never delete');
      await new Promise((r) => setTimeout(r, 50));
      const profileFile = path.join(stateDir, 'state', 'trust-profile.json');
      const p = JSON.parse(fs.readFileSync(profileFile, 'utf8'));
      p.services.gmail.operations.delete.level = 'autonomous';
      fs.writeFileSync(profileFile, JSON.stringify(p));
      const trust2 = new AdaptiveTrust({ stateDir });
      const again = createTrustJourneyRuntime({
        stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'e2e', sink: rig.sink,
        adaptiveTrust: trust2, autonomyManager: null, trustRecovery: null, telegram: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
      });
      const narrowed = await again.checkAtLoad();
      expect(narrowed.map((n) => n.key)).toEqual(['gmail.delete']);
      expect(trust2.getTrustLevel('gmail', 'delete').level).toBe('blocked');
      expect(trust2.getTrustLevel('gmail', 'write').level).toBe('autonomous');
    } finally { await server.stop(); rig.journal.close(); }
  });

  it('the Approve button is alive on a started server: the card carries it, the tap approves through the journal, and it survives a restart', async () => {
    const { config, stateDir } = mkConfig();
    const rig = journalRig(stateDir);
    const cards: Array<{ data: string; no: string; messageId: number }> = [];
    const edits: string[] = [];
    const session = { id: 'asker', name: 'worker', tmuxSession: 'worker', status: 'running' };
    let id = 100;
    const mk = () => createTrustJourneyRuntime({
      stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'e2e', sink: rig.sink,
      adaptiveTrust: new AdaptiveTrust({ stateDir }), autonomyManager: null, trustRecovery: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
      telegram: {
        getOwnerUserId: () => OWNER, sendOwnerDirect: async () => ({ messageId: id++ }),
        topicForCaller: (by) => (by === 'sid:asker' ? 42 : null),
        cards: {
          send: async (topicId, _text, rows) => { const messageId = id++; cards.push({ data: rows.at(-1)![0]!.data!, no: rows.at(-1)![1]!.data!, messageId }); return { chatId: '-100555', messageId, topicId: topicId ?? 1 }; },
          edit: async (_chat, _id, text) => { edits.push(text); return true; }, ownerAlone: async () => true, groupChatOf: () => '-100555', privateLink: async () => null,
        },
      },
    });
    const runtime = mk();
    const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [session], getSession: () => null, liveSessionHasId: async (_t: string, live: string) => live === session.id } as never, state: new StateManager(stateDir), adaptiveTrust: new AdaptiveTrust({ stateDir }), trustAccountPath: runtime,
      operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative }) });
    await server.start();
    try {
      const post = (url: string, body: object) => request(server.getApp()).post(url).set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Session-Id', 'asker').set('X-Session-Name', 'worker').send(body);
      const evaluate = (n = 12) => post('/operations/evaluate', { service: 'codex_apps', mutability: 'modify',
        reversibility: 'reversible', description: 'tap lifecycle fixture', tool_name: 'mcp__codex_apps__github__merge_pull_request', tool_input: { repository_full_name: 'JKHeadley/instar', pr_number: n }, sessionId: 'asker', sessionName: 'worker' });
      // The call is refused with an ask for the reason; the reason brings the card.
      const asked = async (n?: number) => post('/trust/requests/reason', { ask: /"ask":\s*"([^"]+)"/.exec((await evaluate(n)).body.reason)![1], reason: 'It is tested and two people waited.' });
      const base = { adapter: 'telegram' as const, senderId: String(OWNER), senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'self' };
      expect(await runtime.ingest({ ...base, receiptId: 'tg-1', uniqueKey: 'tg-update:1', chatId: String(OWNER), chatType: 'private', messageId: '9001',
        text: acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'e2e' }) })).toBe('acceptance-recorded');
      expect((await asked()).status).toBe(202);
      expect(cards).toHaveLength(1);
      const tap = { ...base, kind: 'tap' as const, receiptId: 'tg-callback:q1', uniqueKey: 'tg-callback:q1', chatId: '-100555', chatType: 'supergroup', topicId: '42', messageId: String(cards[0].messageId), text: cards[0].data };
      expect(await runtime.tap(tap, true)).toBe('Approved.');
      rig.journal.flush();
      const restarted = mk();
      expect(restarted.store.openRequests()).toHaveLength(0);
      expect(restarted.store.receipt('tg-callback:q1')).toMatchObject({ kind: 'tap', topicId: '42', messageId: String(cards[0].messageId) });
      expect(await restarted.tap({ ...tap, uniqueKey: 'tg-callback:q2', receiptId: 'tg-callback:q2' }, true)).toContain('already approved');
      expect((await evaluate()).body.action).toBe('proceed');
      // The other button is as alive, and its no outlives a restart.
      await asked(13);
      expect(await runtime.tap({ ...tap, uniqueKey: 'tg-callback:q3', receiptId: 'tg-callback:q3', messageId: String(cards[1].messageId), text: cards[1].no }, true)).toBe('Not approved. Nothing was changed.');
      expect(edits.at(-1)).toMatch(/^\S.* would like to .+\.\n\nNot approved\. Nothing was changed\.$/);
      rig.journal.flush();
      expect(mk().store.allRequests().map((r) => r.status).sort()).toEqual(['consumed', 'declined']);
      expect((await evaluate(13)).body.action).toBe('block');
      expect(cards).toHaveLength(2);
    } finally { await server.stop(); rig.journal.close(); }
  });

  it('one approved step: the server that did not receive the yes signs once, and nobody is asked again', async () => {
    const lead = mkConfig(); const other = mkConfig();
    const rig = journalRig(lead.stateDir);
    const cards: string[] = [];
    const mk = (c: typeof lead, machineId: string, leads: boolean) => createTrustJourneyRuntime({
      stateDir: c.stateDir, configPath: path.join(c.stateDir, 'config.json'), runtimeConfig: c.config as never, installationId: 'e2e', ...(leads ? { sink: rig.sink } : {}), machineId,
      adaptiveTrust: new AdaptiveTrust({ stateDir: c.stateDir }), autonomyManager: null, trustRecovery: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => leads,
      // A reply to the owner's own message is no card.
      telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: async (text, replyTo) => { if (replyTo !== undefined) return { messageId: 1 }; cards.push(text); return { messageId: 100 + cards.length }; } },
    });
    const leader = mk(lead, 'm1', true); const helper = mk(other, 'm2', false);
    expect(helper.bindTaskStepForward).toBeTypeOf('function');
    // What the signed command carries: plain JSON; the sender is the proven machine.
    helper.bindTaskStepForward(async (r, conversation) => leader.taskStepFor(JSON.parse(JSON.stringify(r)), { machine: 'm2', conversation }));
    const session = { id: 'session-0001', name: 'worker', tmuxSession: 'worker', status: 'running' };
    const serve = (c: typeof lead, runtime: typeof leader) => new AgentServer({ config: c.config, state: new StateManager(c.stateDir), adaptiveTrust: new AdaptiveTrust({ stateDir: c.stateDir }), trustAccountPath: runtime,
      sessionManager: { listRunningSessions: () => [session], getSession: () => null, liveSessionHasId: async (_t: string, id: string) => id === session.id } as never,
      telegram: { getTopicForSession: () => 42, getSessionForTopic: () => 'worker', getTopicHistory: () => [], sendToTopic: async () => ({ messageId: 1, topicId: 42 }), createAttentionItem: async () => ({}) } as never });
    const one = serve(lead, leader); const two = serve(other, helper);
    await one.start(); await two.start();
    try {
      const post = (server: AgentServer, url: string, body: object, bound = true) => {
        const r = request(server.getApp()).post(url).set('Authorization', `Bearer ${AUTH}`);
        return (bound ? r.set('X-Instar-Session-Id', session.id).set('X-Session-Name', session.tmuxSession) : r).send(body);
      };
      const input = path.join(other.stateDir, 'example.bin'); fs.writeFileSync(input, 'an invented file');
      const step = { operation: 'sign-artifact', target: 'Example 2.0', inputDigest: crypto.createHash('sha256').update('an invented file').digest('hex'), signer: 'Example Signer', account: 'example-account', destination: 'the release folder',
        taskId: 'task-1', stepId: 'sign', notAfter: new Date(Date.now() + 3_600_000).toISOString() };
      const typed = (n: number, text: string, replyToMessageId?: string) => ({ adapter: 'telegram' as const, senderId: String(OWNER), senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'self',
        receiptId: `tg-${n}`, uniqueKey: `tg-update:${n}`, chatId: String(OWNER), chatType: 'private', messageId: String(9000 + n), text, ...(replyToMessageId ? { replyToMessageId } : {}) });
      expect(await leader.ingest(typed(1, acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'e2e' })))).toBe('acceptance-recorded');
      const before = cards.length;

      expect((await post(one, '/trust/task-step', { step }, false)).status).toBe(400);
      const asked = await post(one, '/trust/task-step', { step });
      expect(asked.status).toBe(202);
      expect(JSON.stringify(asked.body)).not.toContain('"code"');
      await leader.ingest(typed(2, `approve ${/approve ([0-9A-Z]{6})/.exec(cards.at(-1)!)![1]}`, String(100 + cards.length)));

      // The other machine, under its own names for the task, is told to go; the asking machine hears who has it.
      const go = await post(two, '/trust/task-step', { step: { ...step, taskId: 'mine', stepId: 'here' } });
      expect(go.body).toMatchObject({ answer: 'go', step: { taskId: 'task-1' } });
      expect((await post(one, '/trust/task-step', { step })).body).toMatchObject({ answer: 'taken', worker: { machine: 'm2' } });

      // Two attempts of the assigned worker: other bytes each time, one published file.
      const sign = (n: number) => { const f = path.join(other.stateDir, `signed-${n}`); fs.writeFileSync(f, `an invented file, signature ${n}`); return f; };
      const report = (signedFile: string, inputFile = input) => post(two, '/trust/task-step/done', { approvalId: go.body.approvalId, inputFile, signedFile, signer: 'Example Signer' });
      expect((await report(sign(0), sign(9))).body.answer).toBe('refused');
      const untouched = path.join(other.stateDir, 'copy.bin'); fs.copyFileSync(input, untouched);
      expect((await report(untouched)).body).toEqual({ answer: 'refused', reason: 'the signed file is the same as the input; keep a copy from before signing' });
      const first = await report(sign(1)); const second = await report(sign(2));
      expect(first.body).toMatchObject({ answer: 'done' });
      expect(second.body).toMatchObject({ answer: 'done', outputDigest: first.body.outputDigest, file: first.body.file });
      expect(fs.readFileSync(first.body.file, 'utf8')).toBe('an invented file, signature 1');
      expect((await post(one, '/trust/task-step', { step })).body).toMatchObject({ answer: 'done', outputDigest: first.body.outputDigest, machine: 'm2' });
      expect(cards).toHaveLength(before + 1);
    } finally { await one.stop(); await two.stop(); rig.journal.close(); }
  });
});
