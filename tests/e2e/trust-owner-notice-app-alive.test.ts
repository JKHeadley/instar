/**
 * Tier-3 E2E (feature is alive), CMT-2662 / CMT-2923: a trust-journey owner notice reaches the paired
 * Instar app, on the production order of boot.
 *
 * server.ts builds the trust runtime (and runs its load check) BEFORE the AgentServer exists, then binds
 * the phone push once the server's pairing service is built. This test follows that order with the same
 * builders server.ts calls (`buildTrustOwnerNotify`, `createTrustNoticePush`, `isMobilePairingEnabled`)
 * and the real `initializeTrustJourneyRuntime`. The notice is the real "I restored one trust setting"
 * line the load check sends after a hand edit widened a stored trust level (the same hand edit
 * trust-account-path-alive drives).
 *
 * Proves:
 *  1. the notice is a row on GET /attention with category 'trust' (local list without Telegram; the
 *     Telegram store with it);
 *  2. exactly one push per raise through the real MobilePushService.onHubPost (spied, called through),
 *     including the boot-time notice raised before the server existed; the same notice raised twice
 *     is one row;
 *  3. with Telegram present, the owner's private chat gets the exact text (unchanged behaviour) and the
 *     record-only row is never posted to Telegram: not at raise, not on a re-raise, not by the hub
 *     re-post drain, not by the lifecycle pass, not when it is closed.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { initializeTrustJourneyRuntime, type TrustAccountPathRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { buildTrustOwnerNotify, createTrustNoticePush, ownerNoticeId } from '../../src/core/trustJourney/ownerNotices.js';
import { isMobilePairingEnabled } from '../../src/server/mobilePairingRoutes.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'trust-notice-e2e-token';
const OWNER = 515151;
const HOST = 'echo-trust-notice-e2e.example.dev';
const RESTORED = /^I restored one trust setting to the last level you approved/;
const cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => { for (const f of cleanup.splice(0).reverse()) await f(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mkConfig() {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'trust-notice-e2e-'));
  cleanup.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/trust-owner-notice-app-alive.test.ts' }));
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'trust-notice-e2e', agentName: 'E2E' }));
  // A development agent: phone pairing is on by its production default (isMobilePairingEnabled reads this).
  const config = {
    projectName: 'trust-notice-e2e', agentName: 'E2E', projectDir: dir, stateDir, port: 0, authToken: AUTH, developmentAgent: true,
    mobilePairing: { multiRoute: { enabled: false } },
    tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}

function runtimeDeps(config: InstarConfig, stateDir: string, trust: AdaptiveTrust, telegram: TelegramAdapter | null, notifyOwner?: (text: string) => Promise<void>) {
  return {
    stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as unknown as Record<string, unknown>, installationId: config.projectName,
    adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
    telegram: telegram ? { getOwnerUserId: () => telegram.getOwnerUserId(), sendOwnerDirect: (text: string, replyTo?: number) => telegram.sendOwnerApproval(text, replyTo) } : null,
    slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
    ...(notifyOwner ? { notifyOwner } : {}),
  };
}

/** A first boot records gmail.delete narrowed to blocked; then the stored profile is hand-edited back to autonomous. */
async function handEditBeforeRestart(config: InstarConfig, stateDir: string, telegram: TelegramAdapter | null) {
  const trust = new AdaptiveTrust({ stateDir });
  const first = await initializeTrustJourneyRuntime(runtimeDeps(config, stateDir, trust, telegram), () => {});
  expect(first.narrowed).toEqual([]);
  trust.grantTrust('gmail', 'delete', 'blocked', 'never delete');
  await new Promise((r) => setTimeout(r, 50)); // the change observer's record drains
  const profileFile = path.join(stateDir, 'state', 'trust-profile.json');
  const p = JSON.parse(fs.readFileSync(profileFile, 'utf8'));
  p.services.gmail.operations.delete.level = 'autonomous';
  fs.writeFileSync(profileFile, JSON.stringify(p));
}

/** The restart, in server.ts order: notice wiring, runtime + load check, then the AgentServer, then the push bind. */
async function restart(config: InstarConfig, stateDir: string, telegram: TelegramAdapter | null) {
  const trust = new AdaptiveTrust({ stateDir });
  const noticePush = createTrustNoticePush();
  const notifyOwner = buildTrustOwnerNotify({
    telegram, appEnabled: isMobilePairingEnabled(config), stateDir, push: (id) => noticePush.push(id),
  });
  expect(notifyOwner).toBeTypeOf('function');
  const { runtime, narrowed } = await initializeTrustJourneyRuntime(runtimeDeps(config, stateDir, trust, telegram, notifyOwner), (r) => {
    if (telegram) telegram.onTrustAccountPathReceipt = (receipt) => r.ingest(receipt);
  });
  expect(narrowed.map((n) => n.key)).toEqual(['gmail.delete']); // the load check restored it, and so raised the notice
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as any;
  const server = new AgentServer({
    config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), tunnel,
    adaptiveTrust: trust, trustAccountPath: runtime, ...(telegram ? { telegram } : {}),
  } as never);
  cleanup.push(() => server.stop());
  // Wiring integrity: the real push service AgentServer built, spied and called through.
  const push = server.mobilePairing?.push;
  expect(push).toBeTruthy();
  const onHubPost = vi.spyOn(push!, 'onHubPost');
  expect(onHubPost).not.toHaveBeenCalled(); // the boot-time notice's push is still waiting for the server
  noticePush.bind(server.mobilePairing); // server.ts: right after wireTeamChecks(server)
  return { server, runtime: runtime as TrustAccountPathRuntime, onHubPost };
}

const attention = (server: AgentServer) => request(server.getApp()).get('/attention').set('Authorization', `Bearer ${AUTH}`);
const trustRows = (body: { items: Array<Record<string, unknown>> }) => body.items.filter((i) => i.sourceContext === 'trust-journey');

describe('Trust-journey owner notices reach the Instar app (feature is alive)', () => {
  it('app-only owner (no Telegram): the boot-time notice is one trust row on GET /attention and one push; a re-raise stays one row', async () => {
    const { config, stateDir } = mkConfig();
    expect(isMobilePairingEnabled(config)).toBe(true);
    await handEditBeforeRestart(config, stateDir, null);
    const { server, runtime, onHubPost } = await restart(config, stateDir, null);

    const first = await attention(server);
    expect(first.status).toBe(200); // alive: not 503
    expect(first.body.surface).toBe('local');
    const rows = trustRows(first.body);
    expect(rows).toHaveLength(1);
    const text = String(rows[0]!.summary);
    expect(text).toMatch(RESTORED);
    expect(text).toContain('gmail.delete');
    expect(rows[0]).toMatchObject({ id: ownerNoticeId(text), category: 'trust', status: 'OPEN', title: 'Trust settings notice' });

    // Exactly one push for it, carrying the row's id (the boot-time push went out at bind).
    expect(onHubPost).toHaveBeenCalledTimes(1);
    expect(onHubPost.mock.calls[0]![0]).toMatchObject({ kind: 'item', itemId: ownerNoticeId(text), priority: 'NORMAL' });

    // The same notice again, through the runtime's own notifyOwner: one row (refreshed), one more push.
    await runtime.notifyOwner!(text);
    const again = trustRows((await attention(server)).body);
    expect(again).toHaveLength(1);
    expect(again[0]!.raisedCount).toBe(2);
    expect(onHubPost).toHaveBeenCalledTimes(2);
  });

  it('with Telegram: private chat gets the exact text, the row is record-only and is never posted to Telegram later', async () => {
    const { config, stateDir } = mkConfig();
    const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
    let mid = 900;
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL, options?: RequestInit) => {
      const u = String(url);
      if (u.includes('api.telegram.org')) {
        let body: Record<string, unknown> = {};
        try { body = JSON.parse(String(options?.body ?? '{}')); } catch { /* non-JSON body: recorded empty */ }
        calls.push({ method: u.split('/').pop() ?? '', body });
        return new Response(JSON.stringify({ ok: true, result: { message_id: mid++, message_thread_id: 777 } }));
      }
      return new Response(JSON.stringify({ ok: true }));
    }));
    const telegram = new TelegramAdapter({ token: '123:fixture', chatId: '-1001', ownerUserId: OWNER, getAttentionHubTopicId: () => 777 } as never, stateDir, { suppressLifelineAutoCreate: true });
    cleanup.push(() => telegram.stop());

    await handEditBeforeRestart(config, stateDir, telegram);
    const { server, runtime, onHubPost } = await restart(config, stateDir, telegram);

    const notices = () => calls.filter((c) => typeof c.body.text === 'string' && RESTORED.test(c.body.text as string));
    const hubWork = () => calls.filter((c) => c.method === 'createForumTopic' || c.body.message_thread_id !== undefined);

    // Telegram leg unchanged: one send, to the owner's private chat, with the exact text.
    expect(notices()).toHaveLength(1);
    expect(notices()[0]).toMatchObject({ method: 'sendMessage', body: { chat_id: OWNER } });
    expect(notices()[0]!.body.message_thread_id).toBeUndefined();
    const text = String(notices()[0]!.body.text);

    // App leg: the row is in the Telegram attention store, held from the hub, with no topic of its own.
    const first = await attention(server);
    expect(first.status).toBe(200);
    const rows = trustRows(first.body);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: ownerNoticeId(text), category: 'trust', status: 'OPEN', hubHeld: true, coalesced: true });
    expect(rows[0]!.topicId).toBeUndefined();
    expect(onHubPost).toHaveBeenCalledTimes(1); // ours only: the adapter's hub-post bridge did not fire
    expect(hubWork()).toEqual([]);

    // Re-raise: one row, one DM more (the private chat gets every raise, as before), one push more, still no hub post.
    await runtime.notifyOwner!(text);
    expect(trustRows((await attention(server)).body)).toHaveLength(1);
    expect(notices()).toHaveLength(2);
    expect(onHubPost).toHaveBeenCalledTimes(2);
    expect(hubWork()).toEqual([]);

    // Every later path that can post an attention row to Telegram leaves it alone.
    const before = calls.length;
    expect(await telegram.repostPendingHubPosts()).toBe(0); // the re-post drain: record-only rows never queue
    telegram.runAttentionLifecyclePass();
    const closed = await request(server.getApp()).patch(`/attention/${encodeURIComponent(ownerNoticeId(text))}`)
      .set('Authorization', `Bearer ${AUTH}`).send({ status: 'DONE' });
    expect(closed.status, JSON.stringify(closed.body)).toBe(200); // no per-item topic, so no "Status → Done" post
    expect(calls.slice(before)).toEqual([]);
    expect(onHubPost).toHaveBeenCalledTimes(2);
  });
});
