/**
 * E2E test — D92 Antigravity wall → held message → lift → the session answers it.
 *
 * Tests the complete PRODUCTION path, wired the way src/commands/server.ts wires it:
 *   1. The process-wide gate is configured with `configureAntigravityQuotaGate` (per-account
 *      quota-state file, this machine's CLI /usage readings as `peerReadings`, and
 *      `onWallLifted` → `sessionManager.onAgyWallLifted()`), exactly as server.ts:19400.
 *   2. The SessionManager's planner is the real `planAgyInteractiveSession` over the pool's
 *      rows and that gate (server.ts:18382, without the identity-confirm wrapper).
 *   3. A run of the stubbed agy (tests/helpers/fakeAgy.ts, mode `quota`) reports quota
 *      exhaustion; the real classifier reads it and the gate walls the account.
 *   4. An owner message arrives: no fallback engine is enabled, so it is HELD (one plain
 *      notice) and no tmux session starts.
 *   5. A fresh CLI /usage reading (identity-stamped) shows room; the next ordinary
 *      admission lifts the wall early, which fires `onWallLifted`, which replays the held
 *      conversation through the ordinary spawn path, with the kept message.
 *   6. The session answers (the stubbed agy run on that message); the reply is logged the
 *      way TelegramAdapter logs it, and the server's onMessageLogged hook (server.ts:22431)
 *      marks the conversation answered: only then is the held entry removed.
 *
 * WHY THIS TEST EXISTS:
 * tests/integration/agy-topic-resume-spawn.test.ts proves onAgyWallLifted replays when it
 * is CALLED with a hand-made planner. This proves the production chain is connected: the
 * gate's early lift reaches the replay, the real planner admits the replay, and a delivered
 * reply (not the replay itself) is what deletes the kept message.
 *
 * What is stubbed: tmux (no real panes on a test machine), the pane injection, and the agy
 * binary (the fake). The spawn gates are left unconfigured (they admit), as in every agy test.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMUX = '/usr/bin/tmux';
const sessions = new Set<string>();
const newSessions: string[][] = [];
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    execFileSync: vi.fn().mockImplementation((cmd: string, args?: string[], opts?: unknown) => {
      if (cmd !== TMUX) return (actual.execFileSync as (...a: unknown[]) => unknown)(cmd, args, opts);
      if (!args) return '';
      if (args[0] === 'has-session') {
        const t = (args[args.indexOf('-t') + 1] ?? '').replace(/^=/, '').replace(/:$/, '');
        if (!sessions.has(t)) throw new Error('no session');
        return '';
      }
      if (args[0] === 'new-session') {
        const s = args[args.indexOf('-s') + 1];
        if (s) sessions.add(s);
        newSessions.push(args);
      }
      return '';
    }),
    execFile: vi.fn().mockImplementation((cmd: string, args: string[], o: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
      if (cmd !== TMUX) return (actual.execFile as (...a: unknown[]) => unknown)(cmd, args, o, cb);
      const done = typeof o === 'function' ? (o as typeof cb) : cb;
      done?.(null, { stdout: '' });
      return undefined;
    }),
  };
});

import { spawnSync } from 'node:child_process';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import {
  configureAntigravityQuotaGate,
  placeAntigravityWork,
  quotaStatePathForHome,
} from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { planAgyInteractiveSession } from '../../src/providers/adapters/antigravity-cli/transport/agySessionPlacement.js';
import { finishAgyPlacement } from '../../src/providers/adapters/antigravity-cli/placement.js';
import { agyWallUntilMs, classifyAgyFailure } from '../../src/providers/adapters/antigravity-cli/errors.js';
import { resetAgyModelSnapshotForTests } from '../../src/providers/adapters/antigravity-cli/models.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from '../../src/core/frameworkFacts.js';
import { makeSignedInAgyHome, setFakeAgyControl, writeFakeAgy } from '../helpers/fakeAgy.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { createAppInboundDispatch, type AppInboundDispatchDeps } from '../../src/core/appInboundDispatch.js';
import { SessionChannelRegistry } from '../../src/messaging/shared/SessionChannelRegistry.js';
import { AgyNoticeOutbox, sendAgyAppNotice, type AgyAppNoticeSink } from '../../src/providers/adapters/antigravity-cli/agyServerWiring.js';
import { installEnginePretoolAdapter } from '../helpers/enginePretoolAdapterFixture.js';

const TOPIC = 152_001;
const EMAIL = 'owner@example.com';
const HOUR = 3_600_000;

/** One stubbed agy run, headless (stream-json in, stream-json out), as the runners call it. */
function runFakeAgy(bin: string, home: string, message: string): { exit: number | null; stderr: string; result: unknown } {
  const log = path.join(home, 'run.log');
  const r = spawnSync(bin, ['--output-format', 'stream-json', '--log-file', log], {
    input: `${JSON.stringify({ type: 'user', message: { role: 'user', content: message } })}\n`,
    env: { PATH: process.env.PATH ?? '', HOME: home },
    encoding: 'utf8',
  });
  const lines = String(r.stdout ?? '').split('\n').filter(Boolean);
  let result: unknown = null;
  for (const l of lines) { try { const j = JSON.parse(l) as { event?: string }; if (j.event === 'result') result = j; } catch { /* not json */ } }
  return { exit: r.status, stderr: String(r.stderr ?? ''), result };
}

/** A CLI /usage reading as the reader stores it (identity-stamped, D45/D63/P10). */
function cliReading(fiveRemaining: number, measuredAtMs: number): AccountQuotaSnapshot {
  const w = (rem: number, reset: number) => ({ utilizationPct: 100 - rem, resetsAt: new Date(reset).toISOString() });
  return {
    source: 'antigravity-cli-usage',
    identity: EMAIL,
    measuredAt: new Date(measuredAtMs).toISOString(),
    groups: { gemini: { fiveHour: w(fiveRemaining, measuredAtMs + 4 * HOUR), sevenDay: w(80, measuredAtMs + 5 * 24 * HOUR) } },
  } as unknown as AccountQuotaSnapshot;
}

/** Wait (bounded, load-scaled) for an async effect the production chain fires without awaiting. */
async function until(cond: () => boolean, ms = 5_000): Promise<void> {
  const end = Date.now() + waitDeadlineMs(ms);
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out waiting for the production chain');
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe('D92 e2e: wall → held message → lift → the session answers that message', () => {
  let root: string;
  let projectDir: string;
  let binDir: string;
  let bin: string;
  let workHome: string;
  let account: SubscriptionAccount;
  let manager: SessionManager;
  let d92Gate: ReturnType<typeof configureAntigravityQuotaGate>;
  const cliSnapshots = new Map<string, AccountQuotaSnapshot>();
  const notices: Array<{ target: unknown; text: string }> = [];
  const injected: string[] = [];
  /** The Telegram adapter's logging hook, chained exactly as server.ts chains it. */
  const telegram: { onMessageLogged: ((e: { fromUser: boolean; provenance?: string; topicId?: number; text: string }) => void) | null } = { onMessageLogged: null };

  beforeAll(() => {
    resetAgyModelSnapshotForTests();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-d92-e2e-'));
    projectDir = path.join(root, 'project');
    fs.mkdirSync(path.join(projectDir, '.instar', 'state'), { recursive: true });
    installEnginePretoolAdapter(projectDir); // as init and the update path do; agy spawns refuse without it
    binDir = path.join(root, 'bin');
    fs.mkdirSync(binDir);
    bin = writeFakeAgy(binDir);
    workHome = makeSignedInAgyHome(path.join(root, 'homes'), 'work');
    account = {
      id: 'agy-1', nickname: 'agy-1', email: EMAIL, provider: 'google', framework: ANTIGRAVITY_CLI_FRAMEWORK,
      configHome: workHome, status: 'active', lastQuota: null, enrolledAt: new Date(Date.now() - 1e9).toISOString(), version: 1,
    } as unknown as SubscriptionAccount;
    const pool = [account];
    const config = { enabledFrameworks: [ANTIGRAVITY_CLI_FRAMEWORK], projectName: 'agy-d92-e2e' };

    // ── server.ts boot, in its order ──────────────────────────────────────────
    manager = new SessionManager({
      tmuxPath: TMUX, claudePath: '/usr/local/bin/claude',
      projectDir, projectName: config.projectName, maxSessions: 5, protectedSessions: [], completionPatterns: ['done'],
      framework: ANTIGRAVITY_CLI_FRAMEWORK, frameworkBinaryPaths: { [ANTIGRAVITY_CLI_FRAMEWORK]: bin },
    } as SessionManagerConfig, new StateManager(path.join(projectDir, '.instar', 'state')));
    // The pane injection (tmux send-keys) is the stubbed edge; record what would be typed.
    vi.spyOn(manager as unknown as { handleReadyAndInject(): Promise<void> }, 'handleReadyAndInject').mockResolvedValue();
    const pending = (manager as unknown as { pendingInjects: { record(e: { initialMessage: string }): void } }).pendingInjects;
    vi.spyOn(pending, 'record').mockImplementation((e) => { injected.push(e.initialMessage); });

    let onWallLifted: (() => void) | null = null;
    const gate = configureAntigravityQuotaGate({
      stateFileFor: (id) => { const a = pool.find((x) => x.id === id); return a?.configHome ? quotaStatePathForHome(a.configHome) : null; },
      peerStates: () => [],
      peerReadings: (id) => { const s = cliSnapshots.get(id); return s ? [s] : []; },
      onWallLifted: () => { onWallLifted?.(); },
      selfMachineId: () => null,
    });
    manager.setAntigravitySessionPlanner(({ bin: b, cwd, model, lane, work }) => planAgyInteractiveSession({
      accounts: pool, agentId: config.projectName, nowMs: Date.now(),
      launch: { bin: b, cwd, ...(model ? { model } : {}) },
      enabledFrameworks: config.enabledFrameworks, gate,
      ...(model ? { model } : {}), ...(lane ? { lane } : {}), ...(work ? { work } : {}),
    }));
    manager.setAgyUserNotifier((target, text) => { notices.push({ target, text }); });
    manager.setAgyConversationLeaseCheck(() => true); // one machine: no mesh id ⇒ the lease is here
    onWallLifted = () => { void manager.onAgyWallLifted().catch(() => { /* logged in production */ }); };
    manager.setAgyReplayStaggerMs(0);
    // D106 (server.ts:22431): a delivered agent reply answers the conversation.
    const prior = telegram.onMessageLogged;
    telegram.onMessageLogged = (entry) => {
      if (prior) prior(entry);
      if (!entry.fromUser && entry.provenance === 'agent' && typeof entry.topicId === 'number') {
        try { manager.noteAgyConversationAnswered({ telegramTopicId: entry.topicId }); } catch { /* kept */ }
      }
    };
    d92Gate = gate;
  });

  afterAll(() => {
    manager.stopMonitoring();
    configureAntigravityQuotaGate({}); // leave a clean in-memory process gate for other files
    resetAgyModelSnapshotForTests();
    try { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('runs the whole chain', async () => {
    const gate = d92Gate;
    const t0 = Date.now();

    // 1. A run reports quota exhaustion: the real classifier reads it and the gate walls the account.
    setFakeAgyControl(binDir, { mode: 'quota' });
    const failed = runFakeAgy(bin, workHome, 'a job prompt');
    expect(classifyAgyFailure(failed.exit, failed.stderr, failed.result)).toBe('quota-exhausted');
    const wallAt = t0 - 60_000; // the run ended a minute ago
    gate.markWalled(account.id, agyWallUntilMs(failed.stderr, failed.result, wallAt), wallAt, 'gemini', null, undefined, { source: 'run-error' });
    expect(gate.wallUntil(account.id, t0)).not.toBeNull();
    expect(fs.existsSync(quotaStatePathForHome(workHome))).toBe(true); // the wall is on disk, not only in memory

    // 2. The owner writes: held, one plain notice, no session.
    await expect(manager.spawnInteractiveSession('are you there?', 'agy-d92', { telegramTopicId: TOPIC, agyOwnerInbound: true }))
      .rejects.toThrow();
    expect(newSessions).toHaveLength(0);
    expect(manager.agyHeldConversations().map((r) => r.messages)).toEqual([['are you there?']]);
    expect(notices).toHaveLength(1);
    expect(notices[0].target).toEqual({ telegramTopicId: TOPIC });

    // 3. A fresh CLI /usage reading shows room; the next ordinary admission lifts the wall
    //    early, and the gate's onWallLifted replays the held conversation.
    // One clock value for the reading, the placement and the finish.
    const t3 = Date.now();
    cliSnapshots.set(account.id, cliReading(80, t3));
    const job = placeAntigravityWork([account], { lane: 'job', nowMs: t3, gate });
    expect(job.kind).toBe('antigravity');
    if (job.kind === 'antigravity') finishAgyPlacement(gate, job.account.id, job.reservationId, t3);
    expect(gate.wallUntil(account.id, t3)).toBeNull();
    await until(() => !!manager.agyHeldConversations()[0]?.replaySession);
    expect(newSessions).toHaveLength(1);
    expect(newSessions[0]).toContain(`HOME=${workHome}`);
    expect(injected.at(-1)).toBe('are you there?');
    // Replayed, not yet answered: still kept.
    expect(manager.agyHeldConversations()).toHaveLength(1);

    // 4. The session answers that message (the stubbed agy, on the replayed text); the reply
    //    is logged as the adapter logs a delivered agent message ⇒ the held entry is removed.
    setFakeAgyControl(binDir, { mode: 'ok' });
    const answer = runFakeAgy(bin, workHome, injected.at(-1)!);
    expect(answer.exit).toBe(0);
    const text = String((answer.result as { result?: { response?: string } }).result?.response ?? '');
    expect(text.length).toBeGreaterThan(0);
    // A capacity notice row (automation) is never an answer.
    telegram.onMessageLogged!({ fromUser: false, provenance: 'automation', topicId: TOPIC, text: notices[0].text });
    expect(manager.agyHeldConversations()).toHaveLength(1);
    telegram.onMessageLogged!({ fromUser: false, provenance: 'agent', topicId: TOPIC, text });
    expect(manager.agyHeldConversations()).toHaveLength(0);
    // A second lift finds nothing to replay: the conversation is not started twice.
    expect(await manager.onAgyWallLifted()).toBe(0);
    expect(newSessions).toHaveLength(1);
  });

  it('wave 3: an APP conversation goes the same way (held, told in the app, replayed and bound, deleted by the app reply)', async () => {
    const gate = d92Gate;
    const KEY = 'c-e2e';
    const ALIAS = 7001;
    // The app's own store, as AppConversationService keeps it (agent messages + push).
    const appEvents: Array<{ eventId: string; role: string; text: string }> = [];
    const sink: AgyAppNoticeSink = {
      liveConversation: (k) => (k === KEY ? { title: 'Plans' } : null),
      store: { hasEvent: (_k, id) => appEvents.some((e) => e.eventId === id), append: (ev) => { appEvents.push(ev); } },
      deps: { machineId: () => 'm-e2e' },
      onAgentReplyAppended: () => undefined,
    };
    // server.ts:18428 — the notice outbox, with the app branch; the notifier enqueues into it.
    const outbox = new AgyNoticeOutbox({
      file: null,
      send: async (target, text, key) => {
        if (target.appConversationKey) { sendAgyAppNotice(sink, target.appConversationKey, text, key); return; }
        notices.push({ target, text });
      },
    });
    manager.setAgyUserNotifier((target, text, key) => { void outbox.enqueue(target, text, key); });
    // server.ts:11576 — the app dispatch over the real SessionManager.
    const channels = new SessionChannelRegistry({ registryPath: path.join(root, 'app-channels.json') } as never);
    const dispatch = createAppInboundDispatch({
      sessions: manager, channels, store: { browseMessages: () => ({ messages: [], nextBefore: null }) }, stateDir: path.join(projectDir, '.instar'),
    } as unknown as AppInboundDispatchDeps);
    // server.ts — the replay binder.
    manager.setAgyAppReplayBinder((key, tmux) => { if (key === KEY) channels.register(String(ALIAS), tmux, 'Plans'); });

    // 1. The account walls again (a fresh run reports quota exhaustion).
    setFakeAgyControl(binDir, { mode: 'quota' });
    const failed = runFakeAgy(bin, workHome, 'a job prompt');
    const t1 = Date.now();
    cliSnapshots.set(account.id, cliReading(0, t1 - 2_000));
    // The gate judges the empty reading before the wall, as the next admission would. Without
    // this the last reading it judged is wave 1's 80% one; once a loaded machine takes over a
    // second between that reading and this wall, D6 marks that reading suspect (room shown just
    // before an exhaustion), and a CLI-only reading can never clear it before the reset, so the
    // lift below fell back. With the empty reading judged last, D6 cannot apply at any speed.
    expect(gate.readingFor(account, 'gemini', t1 - 1_500).reading?.fiveHourRemainingPct).toBe(0);
    gate.markWalled(account.id, agyWallUntilMs(failed.stderr, failed.result, t1 - 1_000), t1 - 1_000, 'gemini', null, undefined, { source: 'run-error' });
    expect(gate.wallUntil(account.id, Date.now())).not.toBeNull();

    // 2. The owner writes in the app: held, one notice in the app conversation, no session.
    const before = newSessions.length;
    const r = await dispatch.detailed!({ conversationKey: KEY, alias: ALIAS, title: 'Plans', text: 'can you check the booking?', messageId: 'm-1', ownerName: 'Owner', memoryPersonId: null, originVerdict: 'verified' } as never);
    expect(r).toMatchObject({ outcome: 'held' });
    expect(newSessions.length).toBe(before);
    const held = manager.agyHeldConversations().find((h) => h.key === `app:${KEY}`)!;
    expect(held.messages).toHaveLength(1);
    expect(held.messages[0]).toContain('can you check the booking?');
    await until(() => appEvents.length === 1);
    expect(appEvents[0]).toMatchObject({ role: 'agent' });

    // 3. A fresh reading with room; the next ordinary admission lifts the wall; the replay starts and is bound.
    // One clock value, never before t1, for the reading, the placement and the finish.
    const t3 = Math.max(Date.now(), t1);
    cliSnapshots.set(account.id, cliReading(80, t3));
    const job = placeAntigravityWork([account], { lane: 'job', nowMs: t3, gate });
    expect(job.kind).toBe('antigravity');
    if (job.kind === 'antigravity') finishAgyPlacement(gate, job.account.id, job.reservationId, t3);
    await until(() => !!manager.agyHeldConversations().find((h) => h.key === `app:${KEY}`)?.replaySession);
    expect(newSessions.length).toBe(before + 1);
    expect(injected.at(-1)).toContain('can you check the booking?');
    const replay = manager.agyHeldConversations().find((h) => h.key === `app:${KEY}`)!.replaySession!;
    expect(channels.getSessionForChannel(String(ALIAS))).toBe(replay);

    // 4. The session answers through the app reply route (routes.ts: the reply append then
    //    noteAgyConversationAnswered({ appConversationKey })) — only then is the held entry gone.
    setFakeAgyControl(binDir, { mode: 'ok' });
    expect(runFakeAgy(bin, workHome, injected.at(-1)!).exit).toBe(0);
    expect(manager.noteAgyConversationAnswered({ appConversationKey: KEY })).toBe(true);
    expect(manager.agyHeldConversations().find((h) => h.key === `app:${KEY}`)).toBeUndefined();
  });
});
