/**
 * Integration — antigravity-cli topic continuity through the real
 * SessionManager.spawnInteractiveSession path: session placement (lane
 * 'session') → per-spawn agy log → the topic's conversation id read back from
 * that log on the RESPAWN → `--conversation=<id>` on the launch line; and the
 * account move: the conversation's .db copied into the new account's home
 * (never the token) before resuming there. tmux is mocked; the filesystem is
 * real (temp homes; the token files are empty fixtures, not credentials).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const sessions = new Set<string>();
vi.mock('node:child_process', () => ({
  execFileSync: vi.fn().mockImplementation((_cmd: string, args?: string[]) => {
    if (!args) return '';
    if (args[0] === 'has-session') {
      const t = (args[args.indexOf('-t') + 1] ?? '').replace(/^=/, '').replace(/:$/, '');
      if (!sessions.has(t)) throw new Error('no session');
      return '';
    }
    if (args[0] === 'new-session') {
      const s = args[args.indexOf('-s') + 1];
      if (s) sessions.add(s);
      return '';
    }
    return '';
  }),
  execFile: vi.fn().mockImplementation((_c: string, _a: string[], _o: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
    const done = typeof _o === 'function' ? (_o as typeof cb) : cb;
    done?.(null, { stdout: '' });
  }),
}));

import { execFileSync } from 'node:child_process';
import { SessionManager, RESUME_REOPEN_FAILED_NOTE } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import type { AgyInteractivePlan } from '../../src/providers/adapters/antigravity-cli/transport/agySessionPlacement.js';
import { agySwapTargetRow, AGY_SWAP_TARGET_NOT_IN_POOL } from '../../src/providers/adapters/antigravity-cli/transport/agySessionPlacement.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import { buildAgyInteractiveCommand } from '../../src/providers/adapters/antigravity-cli/transport/agyInteractive.js';
import { antigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { recordAgyModelSnapshot, resetAgyModelSnapshotForTests } from '../../src/providers/adapters/antigravity-cli/models.js';
import { AGY_GATES_NOT_READY, AgyJobWalledError } from '../../src/core/agyCapacityWait.js';
import { installEnginePretoolAdapter } from '../helpers/enginePretoolAdapterFixture.js';

const CONV = '94dcc551-6701-48f8-8dc9-64bbc1e30f8b';
const TOPIC = 145_625;

describe('agy topic resume through spawnInteractiveSession (integration)', () => {
  let root: string;
  let projectDir: string;
  let homeA: string;
  let homeB: string;
  let manager: SessionManager;
  let recorded: Array<{ initialMessage: string }>;
  let plan: AgyInteractivePlan;

  const signedInHome = (name: string): string => {
    const h = path.join(root, name);
    fs.mkdirSync(path.join(h, '.gemini', 'antigravity-cli', 'conversations'), { recursive: true });
    fs.writeFileSync(path.join(h, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), 'fixture-not-a-token');
    return h;
  };
  const dbIn = (home: string) => path.join(home, '.gemini', 'antigravity-cli', 'conversations', `${CONV}.db`);
  const lastNewSession = (): string[] => {
    const calls = vi.mocked(execFileSync).mock.calls.filter((c) => Array.isArray(c[1]) && (c[1] as string[])[0] === 'new-session');
    return ((calls[calls.length - 1]?.[1]) as string[]) ?? [];
  };
  const launchLine = () => lastNewSession().join(' ');

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-topic-resume-'));
    projectDir = path.join(root, 'project');
    fs.mkdirSync(path.join(projectDir, '.instar', 'state'), { recursive: true });
    installEnginePretoolAdapter(projectDir); // as init and the update path do; agy spawns refuse without it
    homeA = signedInHome('home-a');
    homeB = signedInHome('home-b');
    sessions.clear();
    vi.mocked(execFileSync).mockClear();
    const config: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude',
      projectDir, projectName: 'agy-it', maxSessions: 5, protectedSessions: [], completionPatterns: ['done'],
      framework: 'antigravity-cli',
      frameworkBinaryPaths: { 'antigravity-cli': '/opt/homebrew/bin/agy' },
    } as SessionManagerConfig;
    manager = new SessionManager(config, new StateManager(path.join(projectDir, '.instar', 'state')));
    plan = { kind: 'antigravity', accountId: 'agy-1', reservationId: 'res-1', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) };
    manager.setAntigravitySessionPlanner(() => plan);
    manager.setAgyReplayStaggerMs(0); // P23 has its own test below
    vi.spyOn(manager as unknown as { handleReadyAndInject(): Promise<void> }, 'handleReadyAndInject').mockResolvedValue();
    recorded = [];
    const pending = (manager as unknown as { pendingInjects: { record(e: { initialMessage: string }): void } }).pendingInjects;
    vi.spyOn(pending, 'record').mockImplementation((e) => { recorded.push(e); });
  });
  afterEach(() => {
    manager.stopMonitoring();
    try { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/agy-topic-resume-spawn.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  /** What agy does during the first session: logs the conversation id and writes its .db. */
  const agyRanFirstTurn = (home: string) => {
    const rec = manager.agyTopicRecord({ telegramTopicId: TOPIC })!;
    fs.mkdirSync(path.dirname(rec.logFile), { recursive: true });
    fs.writeFileSync(rec.logFile, `I1201 21:00:00.000001     831 server.go:1255] Created conversation ${CONV} (backend=BACKEND_TYPE_UNSPECIFIED)\n`);
    fs.writeFileSync(dbIn(home), 'sqlite-fixture');
  };

  it('first spawn: placed home, per-spawn log file, no resume', async () => {
    await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    const line = launchLine();
    expect(lastNewSession()).toContain(`HOME=${homeA}`);
    const rec = manager.agyTopicRecord({ telegramTopicId: TOPIC })!;
    expect(rec.home).toBe(homeA);
    expect(rec.accountId).toBe('agy-1');
    expect(line).toContain(`--log-file`);
    expect(line).toContain(rec.logFile);
    expect(line).not.toContain('--conversation');
    expect(line).toContain('trustedWorkspaces');
  });

  it('a respawn passes the stored conversation id', async () => {
    await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    agyRanFirstTurn(homeA);
    const firstLog = manager.agyTopicRecord({ telegramTopicId: TOPIC })!.logFile;
    sessions.clear();

    await manager.spawnInteractiveSession('again', 'agy-topic-b', { telegramTopicId: TOPIC });
    expect(launchLine()).toContain(`--conversation=${CONV}`);
    const rec = manager.agyTopicRecord({ telegramTopicId: TOPIC })!;
    expect(rec.conversationId).toBe(CONV);
    expect(rec.logFile).not.toBe(firstLog);
    expect(fs.existsSync(firstLog)).toBe(false); // prior log swept
    expect(recorded[recorded.length - 1]?.initialMessage).toBe('again');
  });

  it('an account move copies the conversation .db into the new home (never the token) and resumes there', async () => {
    await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    agyRanFirstTurn(homeA);
    fs.writeFileSync(path.join(homeB, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), 'home-b-own-fixture');
    sessions.clear();
    // Round 2: the swap is planned on its target row; agy-2 (home-b) is an admitted pool row, so
    // the planner (like the server's) places it there with a reservation.
    const swapTargets: unknown[] = [];
    manager.setAntigravitySessionPlanner(({ swapTarget }) => {
      if (!swapTarget) return plan;
      swapTargets.push(swapTarget);
      return { kind: 'antigravity', accountId: 'agy-2', reservationId: 'res-2', home: homeB, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeB, cwd: projectDir }) };
    });

    // The SessionRefresh account-swap path passes an explicit home + account.
    await manager.spawnInteractiveSession('moved', 'agy-topic-b', { telegramTopicId: TOPIC, configHome: homeB, subscriptionAccountId: 'agy-2' });
    expect(fs.readFileSync(dbIn(homeB), 'utf-8')).toBe('sqlite-fixture');
    expect(fs.readFileSync(path.join(homeB, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), 'utf-8')).toBe('home-b-own-fixture');
    expect(lastNewSession()).toContain(`HOME=${homeB}`);
    expect(launchLine()).toContain(`--conversation=${CONV}`);
    expect(manager.agyTopicRecord({ telegramTopicId: TOPIC })!.home).toBe(homeB);
    expect(swapTargets).toEqual([{ configHome: homeB, accountId: 'agy-2' }]);
  });

  it('a conversation found nowhere launches fresh with the in-band note', async () => {
    await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    agyRanFirstTurn(homeA);
    SafeFsExecutor.safeUnlinkSync(dbIn(homeA), { operation: 'tests/integration/agy-topic-resume-spawn.test.ts' });
    sessions.clear();

    await manager.spawnInteractiveSession('again', 'agy-topic-b', { telegramTopicId: TOPIC });
    expect(launchLine()).not.toContain('--conversation');
    expect(recorded[recorded.length - 1]?.initialMessage).toBe(`${RESUME_REOPEN_FAILED_NOTE}\n\nagain`);
  });

  it('a forgotten topic (context wall / fresh refresh) starts fresh', async () => {
    // spawnInteractiveSession returns the real tmux name (project-prefixed).
    const tmuxA = await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    agyRanFirstTurn(homeA);
    expect(manager.forgetAgyConversationForSession(tmuxA)).toBe(true);
    sessions.clear();

    await manager.spawnInteractiveSession('fresh', 'agy-topic-b', { telegramTopicId: TOPIC });
    expect(launchLine()).not.toContain('--conversation');
    expect(recorded[recorded.length - 1]?.initialMessage).toBe('fresh');
  });

  it('every Antigravity account walled: the conversation fails over to the enabled fallback', async () => {
    plan = { kind: 'fallback', framework: 'claude-code', reasons: 'agy-1: walled' };
    await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    const line = launchLine();
    // The impersonation fence (resolveFrameworkBinaryPath) launches a fallback claude-code
    // from PATH on an agent configured for another framework, never from claudePath.
    expect(line).toMatch(/ claude --dangerously-skip-permissions/);
    expect(line).toContain('INSTAR_FRAMEWORK=claude-code');
    expect(line).not.toContain('/opt/homebrew/bin/agy');
    expect(line).not.toContain('--log-file');
    expect(manager.agyTopicRecord({ telegramTopicId: TOPIC })).toBeNull();
  });

  it('D69: the MCP writer runs right before every work-lane spawn — a changed .mcp.json reaches the next spawn', async () => {
    const mcpFile = path.join(projectDir, '.mcp.json');
    const agyMcp = () => JSON.parse(fs.readFileSync(path.join(homeA, '.gemini', 'config', 'mcp_config.json'), 'utf8')).mcpServers;
    fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { threadline: { command: 'node', args: ['/v1/mcp-stdio-entry.js'] } } }));
    await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    expect(agyMcp().threadline).toEqual({ command: 'node', args: ['/v1/mcp-stdio-entry.js'] });

    fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: {
      threadline: { command: 'node', args: ['/v2/mcp-stdio-entry.js'] },
      playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
    } }));
    sessions.clear();
    await manager.spawnInteractiveSession('again', 'agy-topic-b', { telegramTopicId: TOPIC });
    expect(agyMcp()).toEqual({
      threadline: { command: 'node', args: ['/v2/mcp-stdio-entry.js'] },
      playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
    });
    // The per-home mutex is released after each write.
    expect(fs.existsSync(path.join(homeA, '.gemini', 'config', '.instar-mcp.lock'))).toBe(false);
  });

  it('requests-C §5: the spawn gates get the work origin — owner inbound, resolver-attributed, or agent work', async () => {
    const seen: unknown[] = [];
    manager.setAntigravitySessionPlanner((launch) => { seen.push(launch.work); return plan; });
    await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC, agyOwnerInbound: true });
    expect(seen.at(-1)).toEqual({ kind: 'conversation', principal: 'owner', sessionConfirmedLive: true });
    sessions.clear();
    await manager.spawnInteractiveSession('hi', 'agy-topic-b', { telegramTopicId: TOPIC });
    expect(seen.at(-1)).toEqual({ kind: 'conversation', principal: 'unknown', sessionConfirmedLive: true }); // unwired ⇒ gate refuses
    manager.setAgyConversationPrincipalResolver(() => 'member');
    sessions.clear();
    await manager.spawnInteractiveSession('hi', 'agy-topic-c', { telegramTopicId: TOPIC });
    expect(seen.at(-1)).toEqual({ kind: 'conversation', principal: 'member', sessionConfirmedLive: true });
    sessions.clear();
    await manager.spawnInteractiveSession('hi', 'agy-no-topic');
    expect(seen.at(-1)).toEqual({ kind: 'job' });
  });

  it('requests-C §5: a run whose own log names another account is discarded — its conversation is not resumed', async () => {
    const internals = manager as unknown as {
      captureAgyConversationAtEnd(s: { framework: string; tmuxSession: string }): void;
      checkAgySessionRunLogAtEnd(s: { framework: string; tmuxSession: string }): void;
    };
    manager.setAgyAccountLookup((id) => (id === 'agy-1' ? { id: 'agy-1', email: 'owner@example.com' } as never : null));
    const tmux = await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
    const rec = manager.agyTopicRecord({ telegramTopicId: TOPIC })!;
    fs.mkdirSync(path.dirname(rec.logFile), { recursive: true });
    const head = 'I1201 21:00:00.000001     831 ';
    // Matching identity: kept.
    fs.writeFileSync(rec.logFile, `${head}server_oauth.go:221] applyAuthResult: email=owner@example.com, authMethod=consumer, quotaProject=\n${head}server.go:1255] Created conversation ${CONV} (backend=X)\n`);
    internals.captureAgyConversationAtEnd({ framework: 'antigravity-cli', tmuxSession: tmux });
    internals.checkAgySessionRunLogAtEnd({ framework: 'antigravity-cli', tmuxSession: tmux });
    expect(manager.agyTopicRecord({ telegramTopicId: TOPIC })!.conversationId).toBe(CONV);
    // Another account in agy's own first identity record: discarded.
    fs.writeFileSync(rec.logFile, `${head}server_oauth.go:221] applyAuthResult: email=someone-else@example.com, authMethod=consumer, quotaProject=\n${head}server.go:1255] Created conversation ${CONV} (backend=X)\n`);
    internals.checkAgySessionRunLogAtEnd({ framework: 'antigravity-cli', tmuxSession: tmux });
    expect(manager.agyTopicRecord({ telegramTopicId: TOPIC })!.conversationId).toBeNull();
  });

  it('D90: an unpinned session walled on its group is re-admitted on the other group\'s default model, one notice; a pinned one waits', async () => {
    recordAgyModelSnapshot([{ id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' }, { id: 'claude-opus-4-6', label: 'Claude Opus 4.6' }]);
    const notices: string[] = [];
    manager.setAgyUserNotifier((_t, text) => { notices.push(text); });
    const models: Array<string | null | undefined> = [];
    manager.setAntigravitySessionPlanner(({ model }) => {
      models.push(model);
      return /^claude/.test(String(model ?? '')) ? plan : { kind: 'fallback', framework: null, reasons: 'agy-1: walled' };
    });
    try {
      await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
      expect(models.at(-1)).toBe('claude-opus-4-6');
      expect(notices).toHaveLength(1);
      expect(notices[0]).toContain('Claude Opus 4.6');
      expect(lastNewSession().length).toBeGreaterThan(0);
      // A topic pin is never overridden: the pinned session goes to the capacity wait, with the D83 offer line.
      sessions.clear();
      await expect(manager.spawnInteractiveSession('hi', 'agy-topic-b', { telegramTopicId: TOPIC + 1, defaultModel: 'gemini-4-neon-high' }))
        .rejects.toThrow(/antigravity-accounts-walled/);
      expect(notices.at(-1)).toMatch(/set up a second AI engine/);
    } finally {
      resetAgyModelSnapshotForTests();
    }
  });

  it('D109: the other model group on the same engine is tried BEFORE a cross-engine fallback (Codex enabled)', async () => {
    recordAgyModelSnapshot([{ id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' }, { id: 'claude-opus-4-6', label: 'Claude Opus 4.6' }]);
    manager.setAntigravitySessionPlanner(({ model }) => (/^claude/.test(String(model ?? ''))
      ? plan
      : { kind: 'fallback', framework: 'codex-cli', reasons: 'agy-1: gemini walled' } as AgyInteractivePlan));
    try {
      await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC });
      expect(lastNewSession()).toContain(`HOME=${homeA}`);
      expect(launchLine()).not.toContain('INSTAR_FRAMEWORK=codex-cli');
    } finally {
      resetAgyModelSnapshotForTests();
    }
  });

  it('D92: wall → message → lift → the session starts with that kept message (held 7 days, survives a new manager)', async () => {
    plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled', earliestResetMs: Date.now() + 3_600_000 } as AgyInteractivePlan;
    await expect(manager.spawnInteractiveSession('are you there?', 'agy-topic-a', { telegramTopicId: TOPIC, agyOwnerInbound: true }))
      .rejects.toThrow(/antigravity-accounts-walled/);
    await expect(manager.spawnInteractiveSession('second message', 'agy-topic-a', { telegramTopicId: TOPIC, agyOwnerInbound: true }))
      .rejects.toThrow(/antigravity-accounts-walled/);
    expect(lastNewSession()).toEqual([]);
    expect(manager.agyHeldConversations()).toHaveLength(1);
    expect(manager.agyHeldConversations()[0].messages).toEqual(['are you there?', 'second message']);

    // The wall lifts: the held conversation starts with its kept messages, on the owner lane.
    const lanes: Array<string | undefined> = [];
    manager.setAntigravitySessionPlanner(({ lane }) => { lanes.push(lane); return { kind: 'antigravity', accountId: 'agy-1', reservationId: 'res-2', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) }; });
    expect(await manager.onAgyWallLifted()).toBe(1);
    expect(lastNewSession()).toContain(`HOME=${homeA}`);
    expect(recorded.at(-1)?.initialMessage).toBe('are you there?\n\nsecond message');
    expect(lanes.at(-1)).toBe('session');
    // D106: kept until the conversation is ANSWERED, never deleted on replay.
    expect(manager.agyHeldConversations()).toHaveLength(1);
    expect(manager.agyHeldConversations()[0].replaySession).toBeTruthy();
    expect(manager.noteAgyConversationAnswered({ telegramTopicId: TOPIC })).toBe(true);
    expect(manager.agyHeldConversations()).toHaveLength(0);
  });

  it('wave 3: an app conversation at a full wall is held under app:<key>, told once, replayed with its place, bound, and kept until answered', async () => {
    const notices: Array<{ target: unknown; key: string }> = [];
    manager.setAgyUserNotifier((target, _text, key) => { notices.push({ target, key }); });
    const bound: Array<[string, string]> = [];
    manager.setAgyAppReplayBinder((key, tmux) => { bound.push([key, tmux]); });
    plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled', earliestResetMs: Date.now() + 3_600_000 } as AgyInteractivePlan;
    // The app dispatch's spawn: no topic, its memory place and bind-token conversation id.
    const appSpawn = (text: string) => manager.spawnInteractiveSession(text, undefined, { memoryPlaceKey: 'app:c-77', bootstrapConversationIds: [77] });
    await expect(appSpawn('[app:77 "Plans" from Owner] hi')).rejects.toThrow(/antigravity-accounts-walled/);
    await expect(appSpawn('[app:77 "Plans" from Owner] still there?')).rejects.toThrow(/antigravity-accounts-walled/);
    expect(lastNewSession()).toEqual([]);
    const held = manager.agyHeldConversations();
    expect(held).toHaveLength(1);
    expect(held[0]).toMatchObject({ key: 'app:c-77', target: { appConversationKey: 'c-77' }, memoryPlaceKey: 'app:c-77', bootstrapConversationIds: [77] });
    expect(held[0].messages).toHaveLength(2);
    expect(notices).toHaveLength(1); // one notice per wall episode, to the app conversation
    expect(notices[0].target).toEqual({ appConversationKey: 'c-77' });

    // A system brief (Work Board) for the same conversation is not held (its controller retries it).
    await expect(manager.spawnInteractiveSession('brief', undefined, { memoryPlaceKey: 'app:c-77', bootstrapConversationIds: [77], triggeredBy: 'system:work-board' }))
      .rejects.toThrow(/antigravity-accounts-walled/);
    expect(manager.agyHeldConversations()[0].messages).toHaveLength(2);

    plan = { kind: 'antigravity', accountId: 'agy-1', reservationId: 'res-app', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) };
    expect(await manager.onAgyWallLifted()).toBe(1);
    expect(lastNewSession()).toContain(`HOME=${homeA}`);
    expect(recorded.at(-1)?.initialMessage).toBe('[app:77 "Plans" from Owner] hi\n\n[app:77 "Plans" from Owner] still there?');
    const replay = manager.agyHeldConversations()[0].replaySession!;
    expect(replay).toBeTruthy();
    expect(bound).toEqual([['c-77', replay]]);
    // The app conversation's agy topic record exists (its conversation resumes like a topic's).
    expect(manager.agyTopicRecord({ appConversationKey: 'c-77' })).toBeTruthy();
    // Kept until the app delivers an agent reply.
    expect(manager.noteAgyConversationAnswered({ telegramTopicId: TOPIC })).toBe(false);
    expect(manager.noteAgyConversationAnswered({ appConversationKey: 'c-77' })).toBe(true);
    expect(manager.agyHeldConversations()).toHaveLength(0);
  });

  it('wave 3: an owner-confirmed app message takes the owner session lane; any other app message the job lane; an unnamed replay gets one project prefix', async () => {
    const lanes: Array<{ lane?: string; work?: unknown }> = [];
    let walledNow = true;
    manager.setAntigravitySessionPlanner(({ lane, work }) => {
      lanes.push({ lane, work });
      return walledNow
        ? { kind: 'fallback', framework: null, reasons: 'agy-1: walled', earliestResetMs: null } as AgyInteractivePlan
        : { kind: 'antigravity', accountId: 'agy-1', reservationId: 'r', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) };
    });
    await expect(manager.spawnInteractiveSession('owner says hi', undefined, { memoryPlaceKey: 'app:c-own', bootstrapConversationIds: [81], agyOwnerInbound: true })).rejects.toThrow(/antigravity-accounts-walled/);
    expect(lanes.at(-1)).toEqual({ lane: 'session', work: { kind: 'conversation', principal: 'owner', sessionConfirmedLive: true } });
    await expect(manager.spawnInteractiveSession('member says hi', undefined, { memoryPlaceKey: 'app:c-team', bootstrapConversationIds: [82] })).rejects.toThrow(/antigravity-accounts-walled/);
    expect(lanes.at(-1)).toEqual({ lane: 'job', work: { kind: 'job' } });
    const rows = manager.agyHeldConversations();
    expect(rows.find((r) => r.key === 'app:c-own')).toMatchObject({ ownerInbound: true, name: '' });
    expect(rows.find((r) => r.key === 'app:c-team')?.ownerInbound).toBeUndefined();

    // The replay keeps the owner lane, and an unnamed spawn's replay gets a fresh, singly prefixed name.
    walledNow = false;
    manager.setAgyReplayStaggerMs(5); // two unnamed spawns never share a millisecond-stamped name
    expect(await manager.onAgyWallLifted()).toBe(2);
    const replays = manager.agyHeldConversations().map((r) => r.replaySession!);
    expect(lanes.filter((l) => l.lane === 'session').length).toBeGreaterThanOrEqual(2); // owner held + owner replay
    for (const name of replays) {
      expect(name).toMatch(/^project-interactive-\d+$/);
      expect(name.startsWith('project-project-')).toBe(false);
    }
  });

  describe('B3: agy never launches ungated before the placement wiring lands', () => {
    const unwiredManager = (): SessionManager => {
      const pd = path.join(root, 'unwired');
      fs.mkdirSync(path.join(pd, '.instar', 'state'), { recursive: true });
      installEnginePretoolAdapter(pd); // its own agent home needs the adapter too, as init and the update path do
      const m = new SessionManager({
        tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude',
        projectDir: pd, projectName: 'agy-it', maxSessions: 5, protectedSessions: [], completionPatterns: ['done'],
        framework: 'antigravity-cli', frameworkBinaryPaths: { 'antigravity-cli': '/opt/homebrew/bin/agy' },
      } as SessionManagerConfig, new StateManager(path.join(pd, '.instar', 'state')));
      vi.spyOn(m as unknown as { handleReadyAndInject(): Promise<void> }, 'handleReadyAndInject').mockResolvedValue();
      const pend = (m as unknown as { pendingInjects: { record(e: { initialMessage: string }): void } }).pendingInjects;
      vi.spyOn(pend, 'record').mockImplementation((e) => { recorded.push(e); });
      return m;
    };

    it('no planner: the session is held (one notice, reason antigravity-gates-not-ready), no tmux session; wiring the planner replays it', async () => {
      const m = unwiredManager();
      const notices: string[] = [];
      m.setAgyUserNotifier((_t, _x, key) => { notices.push(key); });
      await expect(m.spawnInteractiveSession('hello', 'agy-unwired', { telegramTopicId: TOPIC, agyOwnerInbound: true }))
        .rejects.toThrow(new RegExp(AGY_GATES_NOT_READY));
      expect(lastNewSession()).toEqual([]);
      expect(m.agyHeldConversations().map((r) => r.messages)).toEqual([['hello']]);
      expect(notices).toHaveLength(1);
      // The wiring lands: the held conversation replays through the (now gated) planner.
      const planned: string[] = [];
      m.setAntigravitySessionPlanner(({ lane }) => { planned.push(String(lane)); return { kind: 'antigravity', accountId: 'agy-1', reservationId: 'r-b3', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) }; });
      await vi.waitFor(() => expect(m.agyHeldConversations()[0]?.replaySession).toBeTruthy());
      expect(planned).toEqual(['session']);
      expect(lastNewSession()).toContain(`HOME=${homeA}`);
      expect(recorded.at(-1)?.initialMessage).toBe('hello');
      m.stopMonitoring();
    });

    it('planner set: the session is placed and launches as before', async () => {
      const tmux = await manager.spawnInteractiveSession('hi', 'agy-wired', { telegramTopicId: TOPIC });
      expect(tmux).toBeTruthy();
      expect(lastNewSession()).toContain(`HOME=${homeA}`);
      expect(manager.agyHeldConversations()).toEqual([]);
    });

    it('no placement resolver: an agy job is deferred (booked missed), never launched on the default home', async () => {
      const m = unwiredManager();
      const err = await m.spawnSession({ name: 'agy-job', prompt: 'do the thing', framework: 'antigravity-cli' } as never).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AgyJobWalledError);
      expect((err as AgyJobWalledError).reasons).toBe(AGY_GATES_NOT_READY);
      expect(lastNewSession()).toEqual([]);
      m.stopMonitoring();
    });

    it('placement resolver set: the job goes through placement (its decision, not the not-ready deferral)', async () => {
      const m = unwiredManager();
      const calls: unknown[] = [];
      m.setAntigravityPlacementResolver((lane, run) => { calls.push({ lane, work: run?.work }); return { kind: 'fallback', framework: null, reasons: 'agy-1: walled' } as never; });
      const err = await m.spawnSession({ name: 'agy-job', prompt: 'do the thing', framework: 'antigravity-cli' } as never).catch((e: unknown) => e);
      expect(calls).toEqual([{ lane: 'job', work: { kind: 'job' } }]);
      expect((err as AgyJobWalledError).reasons).toBe('agy-1: walled');
      m.stopMonitoring();
    });
  });

  describe('round 2: an account swap onto an explicit Antigravity home is gated, never launched bare', () => {
    // Mirrors the server planner (antigravityWiring.ts): a swapTarget plans on THAT pool row
    // only (here: admitted iff the row is in `admitted`); no swapTarget = normal placement.
    const rows = () => [
      { id: 'agy-never-read', framework: 'antigravity-cli', configHome: path.join(root, 'never-read') },
      { id: 'agy-closed', framework: 'antigravity-cli', configHome: path.join(root, 'closed') },
      { id: 'agy-2', framework: 'antigravity-cli', configHome: homeB },
    ] as never as SubscriptionAccount[];
    const wirePlanner = (admitted: Set<string>, normal: AgyInteractivePlan) => {
      const calls: Array<{ swapTarget?: { configHome: string; accountId?: string }; lane?: string }> = [];
      manager.setAntigravitySessionPlanner(({ swapTarget, lane }) => {
        calls.push({ ...(swapTarget ? { swapTarget } : {}), ...(lane ? { lane } : {}) });
        if (!swapTarget) return normal;
        const row = agySwapTargetRow(rows(), swapTarget);
        if (!row) return { kind: 'fallback', framework: null, reasons: AGY_SWAP_TARGET_NOT_IN_POOL, earliestResetMs: null } as AgyInteractivePlan;
        if (!admitted.has(row.id)) return { kind: 'fallback', framework: null, reasons: `${row.id}=never-read:interactive`, earliestResetMs: null } as AgyInteractivePlan;
        const home = row.configHome as string;
        return { kind: 'antigravity', accountId: row.id, reservationId: `res-${row.id}`, home, launch: buildAgyInteractiveCommand({ bin: 'agy', home, cwd: projectDir }) };
      });
      return calls;
    };
    const walled = { kind: 'fallback', framework: null, reasons: 'agy-1=walled', earliestResetMs: null } as AgyInteractivePlan;

    it('a swap onto a never-read account is held (capacity wait), and nothing launches', async () => {
      const calls = wirePlanner(new Set(), walled);
      await expect(manager.spawnInteractiveSession('carry on', 'agy-swap-1', {
        telegramTopicId: TOPIC, agyOwnerInbound: true, configHome: path.join(root, 'never-read'), subscriptionAccountId: 'agy-never-read',
      })).rejects.toThrow(/walled/);
      expect(lastNewSession()).toEqual([]);
      expect(calls[0]).toEqual({ swapTarget: { configHome: path.join(root, 'never-read'), accountId: 'agy-never-read' }, lane: 'session' });
      expect(calls.slice(1).every((c) => c.swapTarget === undefined)).toBe(true);
      expect(manager.agyHeldConversations().map((r) => r.messages)).toEqual([['carry on']]);
    });

    it('a swap onto a closed account is refused the same way (no launch on its home)', async () => {
      wirePlanner(new Set(), walled);
      await expect(manager.spawnInteractiveSession('carry on', 'agy-swap-2', {
        telegramTopicId: TOPIC, configHome: path.join(root, 'closed'),
      })).rejects.toThrow();
      expect(lastNewSession()).toEqual([]);
      expect(launchLine()).not.toContain(path.join(root, 'closed'));
    });

    it('a swap onto a home with no pool row is never launched', async () => {
      const calls = wirePlanner(new Set(['agy-2']), walled);
      await expect(manager.spawnInteractiveSession('carry on', 'agy-swap-3', {
        telegramTopicId: TOPIC, configHome: path.join(root, 'stray-home'),
      })).rejects.toThrow();
      expect(lastNewSession()).toEqual([]);
      expect(calls[0]?.swapTarget?.configHome).toBe(path.join(root, 'stray-home'));
    });

    it('a refused swap target with another admitted account is placed there (gated), not on the requested home', async () => {
      wirePlanner(new Set(), plan); // normal placement admits agy-1 on homeA
      const tmux = await manager.spawnInteractiveSession('carry on', 'agy-swap-4', {
        telegramTopicId: TOPIC, configHome: path.join(root, 'never-read'), subscriptionAccountId: 'agy-never-read',
      });
      expect(tmux).toBeTruthy();
      expect(lastNewSession()).toContain(`HOME=${homeA}`);
    });

    it('a swap onto an admitted account launches on that account, with its reservation', async () => {
      const calls = wirePlanner(new Set(['agy-2']), walled);
      const tmux = await manager.spawnInteractiveSession('carry on', 'agy-swap-5', {
        telegramTopicId: TOPIC, configHome: homeB, subscriptionAccountId: 'agy-2',
      });
      expect(tmux).toBeTruthy();
      expect(calls).toHaveLength(1);
      expect(lastNewSession()).toContain(`HOME=${homeB}`);
      expect(manager.agyHeldConversations()).toEqual([]);
    });
  });

  it('D106: two machines holding the same conversation, one lift ⇒ one session (only the lease holder replays)', async () => {
    const makeManager = (dirName: string): SessionManager => {
      const pd = path.join(root, dirName);
      fs.mkdirSync(path.join(pd, '.instar', 'state'), { recursive: true });
      const m = new SessionManager({
        tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude',
        projectDir: pd, projectName: 'agy-it', maxSessions: 5, protectedSessions: [], completionPatterns: ['done'],
        framework: 'antigravity-cli', frameworkBinaryPaths: { 'antigravity-cli': '/opt/homebrew/bin/agy' },
      } as SessionManagerConfig, new StateManager(path.join(pd, '.instar', 'state')));
      vi.spyOn(m as unknown as { handleReadyAndInject(): Promise<void> }, 'handleReadyAndInject').mockResolvedValue();
      const pend = (m as unknown as { pendingInjects: { record(e: { initialMessage: string }): void } }).pendingInjects;
      vi.spyOn(pend, 'record').mockImplementation(() => {});
      return m;
    };
    const machineB = makeManager('machine-b');
    const walled = { kind: 'fallback', framework: null, reasons: 'agy-1: walled' } as AgyInteractivePlan;
    const open = { kind: 'antigravity', accountId: 'agy-1', reservationId: 'r', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) } as AgyInteractivePlan;
    let current = walled;
    const spawnsA: string[] = [];
    const spawnsB: string[] = [];
    manager.setAntigravitySessionPlanner(() => { if (current === open) spawnsA.push('a'); return current; });
    machineB.setAntigravitySessionPlanner(() => { if (current === open) spawnsB.push('b'); return current; });
    manager.setAgyConversationLeaseCheck(() => true);   // this machine holds the conversation's lease
    machineB.setAgyConversationLeaseCheck(() => false); // the other machine does not
    await expect(manager.spawnInteractiveSession('hello', 'agy-topic-a', { telegramTopicId: TOPIC })).rejects.toThrow();
    await expect(machineB.spawnInteractiveSession('hello', 'agy-topic-a', { telegramTopicId: TOPIC })).rejects.toThrow();
    current = open;
    const started = (await manager.onAgyWallLifted()) + (await machineB.onAgyWallLifted());
    expect(started).toBe(1);
    expect(spawnsA).toHaveLength(1);
    expect(spawnsB).toHaveLength(0);
    expect(machineB.agyHeldConversations()).toHaveLength(1); // kept on the non-holder; never answered from there
    machineB.stopMonitoring();
  });

  it('D106: lifeline and owner conversations replay first, then the rest oldest first', async () => {
    plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled' } as AgyInteractivePlan;
    await expect(manager.spawnInteractiveSession('member first', 'agy-m', { telegramTopicId: 11 })).rejects.toThrow();
    await expect(manager.spawnInteractiveSession('owner later', 'agy-o', { telegramTopicId: 12, agyOwnerInbound: true })).rejects.toThrow();
    const order: Array<number | undefined> = [];
    manager.setAntigravitySessionPlanner(() => ({ kind: 'antigravity', accountId: 'agy-1', reservationId: 'r', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) }));
    const spy = vi.spyOn(manager, 'spawnInteractiveSession');
    await manager.onAgyWallLifted();
    for (const c of spy.mock.calls) order.push((c[2] as { telegramTopicId?: number } | undefined)?.telegramTopicId);
    expect(order).toEqual([12, 11]);
  });

  it('P23: replays on one lease holder start a few seconds apart, never in one burst', async () => {
    plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled' } as AgyInteractivePlan;
    await expect(manager.spawnInteractiveSession('one', 'agy-p1', { telegramTopicId: 21 })).rejects.toThrow();
    await expect(manager.spawnInteractiveSession('two', 'agy-p2', { telegramTopicId: 22 })).rejects.toThrow();
    await expect(manager.spawnInteractiveSession('three', 'agy-p3', { telegramTopicId: 23 })).rejects.toThrow();
    const at: number[] = [];
    manager.setAntigravitySessionPlanner(() => { at.push(Date.now()); return { kind: 'antigravity', accountId: 'agy-1', reservationId: 'r', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) }; });
    manager.setAgyReplayStaggerMs(120);
    expect(await manager.onAgyWallLifted()).toBe(3);
    expect(at).toHaveLength(3);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(100);
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(100);
  });

  describe('held-replay persist-then-spawn (self-action brake)', () => {
    const holdOne = async (topic: number, name: string) => {
      plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled' } as AgyInteractivePlan;
      await expect(manager.spawnInteractiveSession('kept', name, { telegramTopicId: topic })).rejects.toThrow();
      plan = { kind: 'antigravity', accountId: 'agy-1', reservationId: 'r', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) };
    };

    it('a failed write of the try spawns nothing and raises ONE degradation per conversation', async () => {
      await holdOne(31, 'agy-w1');
      const { AgyHeldMessageStore } = await import('../../src/core/agyCapacityWait.js');
      const { DegradationReporter } = await import('../../src/monitoring/DegradationReporter.js');
      const note = vi.spyOn(AgyHeldMessageStore.prototype, 'noteReplayAttempt').mockImplementation(() => { throw new Error('EACCES: permission denied'); });
      const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
      const spawn = vi.spyOn(manager, 'spawnInteractiveSession');
      try {
        expect(await manager.onAgyWallLifted()).toBe(0);
        expect(await manager.onAgyWallLifted()).toBe(0);
        expect(spawn).not.toHaveBeenCalled();
        const ours = report.mock.calls.filter((c) => (c[0] as { feature?: string }).feature === 'antigravity.held-replay-unrecorded');
        expect(ours).toHaveLength(1);
        expect((ours[0]![0] as { impact: string }).impact).toContain('state folder is writable');
        expect(manager.agyHeldConversations()[0]?.messages).toEqual(['kept']); // kept, not lost
      } finally { note.mockRestore(); report.mockRestore(); spawn.mockRestore(); }
    });

    it('a missing row spawns nothing', async () => {
      await holdOne(32, 'agy-w2');
      const { AgyHeldMessageStore } = await import('../../src/core/agyCapacityWait.js');
      const note = vi.spyOn(AgyHeldMessageStore.prototype, 'noteReplayAttempt').mockReturnValue(false);
      const spawn = vi.spyOn(manager, 'spawnInteractiveSession');
      try {
        expect(await manager.onAgyWallLifted()).toBe(0);
        expect(spawn).not.toHaveBeenCalled();
      } finally { note.mockRestore(); spawn.mockRestore(); }
    });

    for (const resetMs of [null, 'future'] as const) {
      it(`blocker 3: a lift inside the backoff window (reset ${resetMs ?? 'unknown'}) is kept and replayed once the backoff allows`, async () => {
        const walled = { kind: 'fallback', framework: null, reasons: 'agy-1: walled', earliestResetMs: resetMs === null ? null : Date.now() + 3_600_000 } as AgyInteractivePlan;
        plan = walled;
        await expect(manager.spawnInteractiveSession('kept', 'agy-l1', { telegramTopicId: 41 })).rejects.toThrow();
        // Lift 1: the replay re-walls (try 1 recorded).
        expect(await manager.onAgyWallLifted()).toBe(0);
        expect(manager.agyHeldConversations()[0]).toMatchObject({ replayAttempts: 1 });
        // Lift 2, inside the 1-minute backoff: no replay now, but the lift is recorded.
        plan = { kind: 'antigravity', accountId: 'agy-1', reservationId: 'r', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) };
        expect(await manager.onAgyWallLifted()).toBe(0);
        const row = manager.agyHeldConversations()[0]!;
        expect(row.replayAttempts).toBe(1);
        // Ordered by the row's sequence: the lift came after the try even within one millisecond.
        expect(row.lastLiftSeq!).toBeGreaterThan(row.lastAttemptSeq!);
        // The minute tick after the backoff replays it (not dropped until the next lift or the TTL).
        const real = Date.now();
        const clock = vi.spyOn(Date, 'now').mockReturnValue(real + 2 * 60_000);
        try {
          (manager as unknown as { maybeReplayAgyHeld(n: number): void }).maybeReplayAgyHeld(real + 2 * 60_000);
          for (let i = 0; i < 50 && !manager.agyHeldConversations()[0]?.replaySession; i++) await new Promise((r) => setTimeout(r, 10));
        } finally { clock.mockRestore(); }
        expect(manager.agyHeldConversations()[0]).toMatchObject({ replayAttempts: 2 });
        expect(manager.agyHeldConversations()[0]?.replaySession).toBeTruthy();
      });
    }

    it('round 7: a replay whose session dies unanswered (no reset time) is replayed by the tick after the backoff', async () => {
      plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled', earliestResetMs: null } as AgyInteractivePlan;
      await expect(manager.spawnInteractiveSession('kept', 'agy-d1', { telegramTopicId: 51 })).rejects.toThrow();
      plan = { kind: 'antigravity', accountId: 'agy-1', reservationId: 'r', home: homeA, launch: buildAgyInteractiveCommand({ bin: 'agy', home: homeA, cwd: projectDir }) };
      expect(await manager.onAgyWallLifted()).toBe(1);
      const first = manager.agyHeldConversations()[0]!;
      expect(first.replaySession).toBeTruthy();
      expect(first.retryAtMs).toBeNull();
      // The replay session dies without answering; no further lift comes.
      const alive = vi.spyOn(manager as unknown as { isSessionAlive(n: string): boolean }, 'isSessionAlive').mockImplementation((n) => n !== first.replaySession);
      const real = Date.now();
      const clock = vi.spyOn(Date, 'now').mockReturnValue(real + 2 * 60_000);
      try {
        (manager as unknown as { maybeReplayAgyHeld(n: number): void }).maybeReplayAgyHeld(real + 2 * 60_000);
        for (let i = 0; i < 50 && (manager.agyHeldConversations()[0]?.replayAttempts ?? 0) < 2; i++) await new Promise((r) => setTimeout(r, 10));
      } finally { clock.mockRestore(); alive.mockRestore(); }
      expect(manager.agyHeldConversations()[0]).toMatchObject({ replayAttempts: 2 });
    });

    it('round 7: a live replay session is not pending (no second replay while it runs)', async () => {
      const { agyHeldReplayPending } = await import('../../src/core/agyCapacityWait.js');
      expect(agyHeldReplayPending({ retryAtMs: null, lastLiftSeq: 1, lastAttemptSeq: 2 }, Date.now(), { replaySessionDead: false })).toBe(false);
      expect(agyHeldReplayPending({ retryAtMs: null, lastLiftSeq: 1, lastAttemptSeq: 2 }, Date.now(), { replaySessionDead: true })).toBe(true);
    });

    it('a recorded try spawns as before, and the try is on disk', async () => {
      await holdOne(33, 'agy-w3');
      expect(await manager.onAgyWallLifted()).toBe(1);
      expect(manager.agyHeldConversations()[0]).toMatchObject({ replayAttempts: 1 });
      expect(manager.agyHeldConversations()[0]?.replaySession).toBeTruthy();
    });
  });

  it('D92: a replay that hits the wall again is held again, not lost', async () => {
    plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled' } as AgyInteractivePlan;
    await expect(manager.spawnInteractiveSession('kept', 'agy-topic-a', { telegramTopicId: TOPIC })).rejects.toThrow();
    expect(await manager.onAgyWallLifted()).toBe(0);
    expect(manager.agyHeldConversations()[0]?.messages).toEqual(['kept']);
  });

  it('no fallback enabled: refused by name before any tmux session exists', async () => {
    plan = { kind: 'fallback', framework: null, reasons: 'agy-1: walled' };
    await expect(manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC }))
      .rejects.toThrow(/antigravity-accounts-walled/);
    expect(lastNewSession()).toEqual([]);
  });

  it('the session reservation is finished when the session ends, released when it never started', async () => {
    const gate = antigravityQuotaGate();
    const finish = vi.spyOn(gate, 'finish').mockImplementation(() => {});
    const release = vi.spyOn(gate, 'release').mockImplementation(() => {});
    let seenModel: string | null | undefined;
    manager.setAntigravitySessionPlanner(({ model }) => { seenModel = model; return plan; });

    const tmuxA = await manager.spawnInteractiveSession('hi', 'agy-topic-a', { telegramTopicId: TOPIC, defaultModel: 'claude-sonnet-4-6' });
    expect(seenModel).toBe('claude-sonnet-4-6');
    const live = (manager as unknown as { state: { listSessions(q: { status: string }): Array<{ id: string; tmuxSession: string }> } })
      .state.listSessions({ status: 'running' }).find((x) => x.tmuxSession === tmuxA)!;
    expect(live).toBeDefined();
    expect(finish).not.toHaveBeenCalled();
    manager.emit('sessionKilled', live);
    expect(finish).toHaveBeenCalledWith('agy-1', 'res-1', expect.any(Number));
    manager.emit('sessionComplete', live);
    expect(finish).toHaveBeenCalledTimes(1); // once per session

    // Not signed in: refused before tmux, and the reservation goes back.
    SafeFsExecutor.safeUnlinkSync(path.join(homeA, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), { operation: 'tests/integration/agy-topic-resume-spawn.test.ts' });
    sessions.clear();
    await expect(manager.spawnInteractiveSession('hi', 'agy-topic-b', { telegramTopicId: TOPIC })).rejects.toThrow(/agy-not-signed-in/);
    expect(release).toHaveBeenCalledWith('agy-1', 'res-1', expect.any(Number));
    finish.mockRestore();
    release.mockRestore();
  });
});
