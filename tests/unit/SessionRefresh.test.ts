/**
 * Tests for SessionRefresh — the agent-initiated session respawn orchestrator.
 *
 * Mocks the SessionManager, StateManager, TelegramAdapter, and respawner
 * callback. Asserts the kill+respawn ORDER and call shape directly — these
 * are the contract points that were missed in the first cut (kill was
 * silently absent because respawnSessionForTopic doesn't kill, only spawns).
 */

import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionRefresh } from '../../src/core/SessionRefresh.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import { OwnershipApplier } from '../../src/core/OwnershipApplier.js';
import { SessionOwnershipRegistry, InMemorySessionOwnershipStore } from '../../src/core/SessionOwnershipRegistry.js';
import { SessionReaper } from '../../src/monitoring/SessionReaper.js';
import type { StateManager } from '../../src/core/StateManager.js';
import type { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import type { TopicResumeMap } from '../../src/core/TopicResumeMap.js';

function makeDeps(overrides: {
  placement?: import('../../src/core/SessionRefresh.js').SessionRefreshDeps['deadTopicPlacement'];
  topicId?: number | null;
  uuid?: string | null;
  stateSession?: { id: string; tmuxSession: string } | null;
  respawnerImpl?: (sessionName: string, topicId: number, followUpPrompt: string | undefined) => Promise<string>;
  rateLimit?: { maxPerWindow: number; windowMs: number };
  clock?: () => number;
  noTelegram?: boolean;
  /** Topic the disk-backed reverse lookup resolves to. Omit to leave the
   *  method off the mock entirely (simulates an adapter build without it). */
  diskTopicId?: number | null;
  /** Full session list (any status) — takes precedence over `stateSession`.
   *  Records without a status count as running, like the legacy fixture. */
  stateSessions?: Array<{ id: string; tmuxSession: string; name?: string; status?: string }>;
  /** Per-name topic lookup — takes precedence over `topicId`. */
  topicForSession?: (sessionName: string) => number | null;
  /** What getSessionForTopic answers (the topic's CURRENT binding). */
  sessionForTopic?: string | null;
  /** Wire the unbound (no conversation) respawner; `true` = a recording default. */
  unboundRespawner?: true | ((prior: { name?: string; tmuxSession: string }, resumeSessionId: string) => Promise<string>);
} = {}) {
  const topicId = overrides.topicId === undefined ? 9235 : overrides.topicId;
  const stateSession = overrides.stateSession === undefined
    ? { id: 'state-id-1', tmuxSession: 'echo-qalatra' }
    : overrides.stateSession;
  const sessions: Array<{ id: string; tmuxSession: string; name?: string; status?: string }> =
    overrides.stateSessions ?? (stateSession ? [stateSession] : []);
  const uuid = overrides.uuid === undefined ? 'uuid-abc-123' : overrides.uuid;

  const callOrder: string[] = [];

  const telegram: Partial<TelegramAdapter> = {
    getTopicForSession: overrides.topicForSession
      ? vi.fn(overrides.topicForSession) as unknown as TelegramAdapter['getTopicForSession']
      : vi.fn().mockReturnValue(topicId),
  };
  if (overrides.sessionForTopic !== undefined) {
    telegram.getSessionForTopic = vi.fn().mockReturnValue(overrides.sessionForTopic);
  }
  if (overrides.diskTopicId !== undefined) {
    telegram.resolveTopicForSessionFromDisk = vi.fn().mockReturnValue(overrides.diskTopicId);
  }
  const topicResumeMap: Partial<TopicResumeMap> = {
    findUuidForSession: vi.fn().mockReturnValue(uuid),
    save: vi.fn(),
    remove: vi.fn((_topic: number) => {
      callOrder.push('removeResume');
    }) as unknown as TopicResumeMap['remove'],
  };
  const sessionManager: Partial<SessionManager> = {
    killSession: vi.fn((_id: string) => {
      callOrder.push('killSession');
      return true;
    }) as unknown as SessionManager['killSession'],
    // Nothing in these fixtures is a live tmux session (deadBoundTopic consults it).
    isSessionAlive: vi.fn(() => false) as unknown as SessionManager['isSessionAlive'],
  };
  const state: Partial<StateManager> = {
    // Honors the status filter the way StateManager does; a record with no
    // status is treated as running (the legacy fixture shape).
    listSessions: vi.fn((filter?: { status?: string }) =>
      sessions.filter(s => !filter?.status || (s.status ?? 'running') === filter.status),
    ) as unknown as StateManager['listSessions'],
  };

  const respawner = overrides.respawnerImpl
    ? vi.fn(overrides.respawnerImpl)
    : vi.fn(async (_name: string, _topic: number, _prompt: string | undefined) => {
        callOrder.push('respawner');
        return 'new-tmux-session';
      });

  const unboundRespawner = overrides.unboundRespawner === undefined
    ? undefined
    : vi.fn(async (prior: { name?: string; tmuxSession: string }, resumeSessionId: string, _prompt: string | undefined, _swap: { configHome?: string; accountId?: string }) => {
        callOrder.push('unboundRespawner');
        return overrides.unboundRespawner === true ? prior.tmuxSession : overrides.unboundRespawner!(prior, resumeSessionId);
      });

  const refresh = new SessionRefresh({
    deadTopicPlacement: overrides.placement,
    sessionManager: sessionManager as SessionManager,
    state: state as StateManager,
    telegram: overrides.noTelegram ? null : (telegram as TelegramAdapter),
    topicResumeMap: topicResumeMap as TopicResumeMap,
    respawner,
    ...(unboundRespawner ? { unboundRespawner: unboundRespawner as never } : {}),
    rateLimit: overrides.rateLimit,
    clock: overrides.clock,
  });

  return { refresh, telegram, topicResumeMap, sessionManager, state, respawner, unboundRespawner, callOrder };
}

describe('SessionRefresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('precheckRefusal (EVO-025 — refusals answered before the 202)', () => {
    it('returns null for a bound, running, idle session', () => {
      const { refresh } = makeDeps();
      expect(refresh.precheckRefusal('echo-qalatra')).toBeNull();
    });

    it('refuses an unbound name with not_telegram_bound', () => {
      const { refresh } = makeDeps({ topicId: null });
      expect(refresh.precheckRefusal('echo-qalatra')).toMatchObject({ ok: false, code: 'not_telegram_bound' });
    });

    it('names the tmux session when given a display name, without remapping it', async () => {
      const { refresh, sessionManager } = makeDeps({
        topicId: null,
        stateSession: { id: 'state-id-1', tmuxSession: 'echo-jev', name: 'Jev' } as { id: string; tmuxSession: string },
      });
      const refusal = refresh.precheckRefusal('Jev');
      expect(refusal?.code).toBe('not_telegram_bound');
      expect(refusal?.message).toContain('"echo-jev"');
      expect(refusal?.message).toMatch(/display name/);
      // The authoritative path gives the same answer and kills nothing.
      const result = await refresh.refreshSession({ sessionName: 'Jev' });
      expect(result).toMatchObject({ ok: false, code: 'not_telegram_bound' });
      expect(sessionManager.killSession).not.toHaveBeenCalled();
    });

    it('adds no hint when the name matches no running session', () => {
      const { refresh } = makeDeps({ topicId: null });
      expect(refresh.precheckRefusal('nobody')?.message).not.toMatch(/display name/);
    });

    // 2026-10-22 Mama PC: a DEAD topic session refreshed by its display name
    // came back not_telegram_bound with no hint, and the "checked in-memory +
    // disk registry" wording was read as a lost binding. The binding was
    // intact; the dead-bound respawn would have worked under the tmux name.
    it('names a dead-but-still-bound tmux session when given its display name', async () => {
      const { refresh, sessionManager } = makeDeps({
        stateSessions: [
          { id: 's-1', tmuxSession: 'echo-topic-127831', name: 'topic-127831', status: 'completed' },
          { id: 's-2', tmuxSession: 'echo-topic-127831', name: 'topic-127831', status: 'completed' },
        ],
        topicForSession: (name) => (name === 'echo-topic-127831' ? 127831 : null),
        sessionForTopic: 'echo-topic-127831',
      });
      const refusal = refresh.precheckRefusal('topic-127831');
      expect(refusal?.code).toBe('not_telegram_bound');
      expect(refusal?.message).toMatch(/display name/);
      expect(refusal?.message).toContain('"echo-topic-127831"');
      expect(refusal?.message).toMatch(/respawns from the saved conversation/);
      // Named once, although two terminal records carry the name.
      expect(refusal?.message.split('"echo-topic-127831"').length).toBe(2);
      // Still a hint, never a remap: the authoritative path refuses the same way.
      const result = await refresh.refreshSession({ sessionName: 'topic-127831' });
      expect(result).toMatchObject({ ok: false, code: 'not_telegram_bound' });
      expect(sessionManager.killSession).not.toHaveBeenCalled();
      // And the hinted name is the one the dead-bound respawn accepts.
      expect(refresh.deadBoundTopic('echo-topic-127831')).toBe(127831);
    });

    it('does not hint a dead tmux name whose topic is now bound to a different session', () => {
      const { refresh } = makeDeps({
        stateSessions: [
          { id: 's-1', tmuxSession: 'echo-topic-127831', name: 'topic-127831', status: 'completed' },
        ],
        topicForSession: (name) => (name === 'echo-topic-127831' ? 127831 : null),
        sessionForTopic: 'echo-topic-127831-run',
      });
      const refusal = refresh.precheckRefusal('topic-127831');
      expect(refusal?.code).toBe('not_telegram_bound');
      expect(refusal?.message).not.toMatch(/display name/);
    });

    it('lists a live match and a dead-bound match under one display name', () => {
      const { refresh } = makeDeps({
        stateSessions: [
          { id: 's-1', tmuxSession: 'echo-topic-127831', name: 'topic-127831', status: 'completed' },
          { id: 's-2', tmuxSession: 'echo-topic-127831-run', name: 'topic-127831', status: 'running' },
        ],
        topicForSession: (name) => (name === 'echo-topic-127831' ? 127831 : null),
        sessionForTopic: 'echo-topic-127831',
      });
      const msg = refresh.precheckRefusal('topic-127831')?.message ?? '';
      expect(msg).toMatch(/running: "echo-topic-127831-run"/);
      expect(msg).toMatch(/saved conversation: "echo-topic-127831"/);
    });

    it('refuses a bound name with no running session as session_not_found', () => {
      const { refresh } = makeDeps({ stateSession: null });
      expect(refresh.precheckRefusal('echo-qalatra')?.code).toBe('session_not_found');
    });

    it('reports rate_limited without consuming rate budget', async () => {
      const { refresh } = makeDeps({ rateLimit: { maxPerWindow: 1, windowMs: 60_000 } });
      // Repeated prechecks record nothing: the one allowed refresh still runs.
      expect(refresh.precheckRefusal('echo-qalatra')).toBeNull();
      expect(refresh.precheckRefusal('echo-qalatra')).toBeNull();
      expect((await refresh.refreshSession({ sessionName: 'echo-qalatra' })).ok).toBe(true);
      expect(refresh.precheckRefusal('echo-qalatra')?.code).toBe('rate_limited');
    });
  });

  describe('fresh mode (ContextWedgeSentinel re-wedge defense)', () => {
    it('clears the topic resume UUID AFTER kill and BEFORE respawn', async () => {
      const { refresh, topicResumeMap, callOrder } = makeDeps();
      const result = await refresh.refreshSession({ sessionName: 'echo-qalatra', fresh: true });
      expect(result.ok).toBe(true);
      expect(topicResumeMap.remove).toHaveBeenCalledWith(9235);
      // Order is load-bearing: beforeSessionKill saves the UUID during
      // killSession, so the clear MUST come after the kill; and the respawner
      // reads the (now-cleared) map, so the clear MUST come before respawn.
      expect(callOrder).toEqual(['killSession', 'removeResume', 'respawner']);
    });

    it('default (no fresh) preserves resume — never clears the UUID', async () => {
      const { refresh, topicResumeMap, callOrder } = makeDeps();
      await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect(topicResumeMap.remove).not.toHaveBeenCalled();
      expect(callOrder).toEqual(['killSession', 'respawner']);
    });
  });

  describe('happy path', () => {
    it('returns ok with new session name and topicId', async () => {
      const { refresh, respawner } = makeDeps();

      const result = await refresh.refreshSession({ sessionName: 'echo-qalatra', followUpPrompt: 'continue' });

      expect(result).toEqual({ ok: true, newSessionName: 'new-tmux-session', topicId: 9235 });
      expect(respawner).toHaveBeenCalledWith('echo-qalatra', 9235, 'continue', undefined);
    });

    it('kills the old session via sessionManager BEFORE invoking the respawner', async () => {
      const { refresh, sessionManager, callOrder } = makeDeps();

      await refresh.refreshSession({ sessionName: 'echo-qalatra' });

      expect(sessionManager.killSession).toHaveBeenCalledWith('state-id-1');
      // Order matters: kill must precede respawn or the new tmux can collide
      // with the old one on the same topic mapping.
      expect(callOrder).toEqual(['killSession', 'respawner']);
    });

    it('forwards undefined followUpPrompt when omitted', async () => {
      const { refresh, respawner } = makeDeps();
      await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect(respawner).toHaveBeenCalledWith('echo-qalatra', 9235, undefined, undefined);
    });

    it('does NOT call findUuidForSession on the SessionRefresh side', async () => {
      // The UUID is persisted by the beforeSessionKill listener (which runs
      // synchronously during killSession). SessionRefresh must not call
      // findUuidForSession directly without a claudeSessionId — the prior
      // version did and silently no-op'd because the method requires that
      // second arg to return non-null.
      const { refresh, topicResumeMap } = makeDeps();
      await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect(topicResumeMap.findUuidForSession).not.toHaveBeenCalled();
      expect(topicResumeMap.save).not.toHaveBeenCalled();
    });
  });

  describe('rate guard', () => {
    it('allows up to maxPerWindow refreshes', async () => {
      const { refresh } = makeDeps({ rateLimit: { maxPerWindow: 3, windowMs: 60_000 } });

      for (let i = 0; i < 3; i++) {
        const r = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
        expect(r.ok).toBe(true);
      }
    });

    it('rejects the (maxPerWindow + 1)th refresh with rate_limited', async () => {
      const { refresh, respawner, sessionManager } = makeDeps({ rateLimit: { maxPerWindow: 3, windowMs: 60_000 } });

      for (let i = 0; i < 3; i++) {
        await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      }
      const blocked = await refresh.refreshSession({ sessionName: 'echo-qalatra' });

      expect(blocked).toEqual({
        ok: false,
        code: 'rate_limited',
        message: expect.stringContaining('Refresh rate limit exceeded'),
      });
      expect(respawner).toHaveBeenCalledTimes(3);
      expect(sessionManager.killSession).toHaveBeenCalledTimes(3);
    });

    it('prunes stale timestamps — the rolling window actually slides', async () => {
      // Walk the clock across the window boundary. After the boundary,
      // earlier timestamps must be pruned (otherwise the cap would never
      // un-stick once exceeded). We assert pruning behaviorally: do enough
      // refreshes at t=0 to consume the budget, jump past the window, and
      // verify we can do the FULL maxPerWindow again — not just one more.
      let now = 1_000_000;
      const { refresh, respawner } = makeDeps({
        rateLimit: { maxPerWindow: 2, windowMs: 10_000 },
        clock: () => now,
      });

      await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect((await refresh.refreshSession({ sessionName: 'echo-qalatra' })).ok).toBe(false);

      now += 11_000; // past window

      // After pruning, the entire budget should be available again.
      const r1 = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      const r2 = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      const r3 = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      expect(r3.ok).toBe(false); // budget consumed again — confirms pruning didn't drop ALL state
      expect(respawner).toHaveBeenCalledTimes(4);
    });

    it('tracks rate limit per session — distinct sessions have independent counters', async () => {
      const { refresh, state } = makeDeps({ rateLimit: { maxPerWindow: 1, windowMs: 60_000 } });
      // Override listSessions to resolve either name.
      (state.listSessions as ReturnType<typeof vi.fn>).mockImplementation(() => [
        { id: 'state-a', tmuxSession: 'session-a' },
        { id: 'state-b', tmuxSession: 'session-b' },
      ]);

      const a = await refresh.refreshSession({ sessionName: 'session-a' });
      const b = await refresh.refreshSession({ sessionName: 'session-b' });

      expect(a.ok).toBe(true);
      expect(b.ok).toBe(true);
    });

    it('does not call the respawner or killSession when rate-limited', async () => {
      const { refresh, respawner, sessionManager } = makeDeps({ rateLimit: { maxPerWindow: 1, windowMs: 60_000 } });

      await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      await refresh.refreshSession({ sessionName: 'echo-qalatra' });

      expect(respawner).toHaveBeenCalledTimes(1);
      expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
    });
  });

  describe('in-flight guard', () => {
    it('refuses a second concurrent call for the same session with refresh_in_progress', async () => {
      // Hold the respawner so the first call is in-flight while the
      // second fires.
      let releaseFirst!: (value: string) => void;
      const firstSettled = new Promise<string>(r => { releaseFirst = r; });

      const { refresh, sessionManager } = makeDeps({
        respawnerImpl: async () => firstSettled,
      });

      const p1 = refresh.refreshSession({ sessionName: 'echo-qalatra' });
      // Yield to let p1 start (await its lookups + killSession).
      await Promise.resolve();
      await Promise.resolve();
      const second = await refresh.refreshSession({ sessionName: 'echo-qalatra' });

      expect(second).toEqual({
        ok: false,
        code: 'refresh_in_progress',
        message: expect.stringContaining('already in progress'),
      });
      // Only one killSession should have fired.
      expect(sessionManager.killSession).toHaveBeenCalledTimes(1);

      releaseFirst('new-name');
      const first = await p1;
      expect(first.ok).toBe(true);
    });

    it('clears the in-flight flag after success, allowing a follow-up refresh', async () => {
      const { refresh, sessionManager } = makeDeps();
      const r1 = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      const r2 = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      expect(sessionManager.killSession).toHaveBeenCalledTimes(2);
    });

    it('clears the in-flight flag after respawner throws', async () => {
      const { refresh, sessionManager } = makeDeps({
        respawnerImpl: async () => { throw new Error('boom'); },
      });
      await expect(refresh.refreshSession({ sessionName: 'echo-qalatra' })).rejects.toThrow('boom');
      // Second call must not get blocked by a stuck in-flight flag — it
      // must reach killSession again (and then throw "boom" for the same
      // underlying reason). The point of THIS test is that the second
      // failure is the respawner's, NOT a refresh_in_progress refusal.
      await expect(refresh.refreshSession({ sessionName: 'echo-qalatra' })).rejects.toThrow('boom');
      expect(sessionManager.killSession).toHaveBeenCalledTimes(2);
    });
  });

  describe('disk-backed topic fallback (in-memory registry miss)', () => {
    it('resolves the topic from disk when the in-memory map misses, then respawns', async () => {
      // The real-world gap: a --no-telegram server's in-memory sessionToTopic
      // reflects only its boot snapshot, so a session bound after boot (e.g. the
      // Codey collaboration dev session) returns null from getTopicForSession.
      // The disk registry still has the binding — recovery must use it.
      const { refresh, telegram, respawner, sessionManager } = makeDeps({
        topicId: null,
        diskTopicId: 13435,
        stateSession: { id: 'state-codey', tmuxSession: 'echo-codey-collaboration' },
      });
      const result = await refresh.refreshSession({ sessionName: 'echo-codey-collaboration', fresh: true });
      expect(result).toEqual({ ok: true, newSessionName: 'new-tmux-session', topicId: 13435 });
      expect(telegram.resolveTopicForSessionFromDisk).toHaveBeenCalledWith('echo-codey-collaboration');
      // The respawn used the disk-resolved topic end-to-end.
      expect(sessionManager.killSession).toHaveBeenCalledWith('state-codey');
      expect(respawner).toHaveBeenCalledWith('echo-codey-collaboration', 13435, undefined, undefined);
    });

    it('does NOT consult the disk fallback when the in-memory lookup hits', async () => {
      const { refresh, telegram } = makeDeps({ topicId: 9235, diskTopicId: 13435 });
      const result = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect(result).toEqual({ ok: true, newSessionName: 'new-tmux-session', topicId: 9235 });
      // In-memory hit short-circuits — the disk read is a fallback, not a default.
      expect(telegram.resolveTopicForSessionFromDisk).not.toHaveBeenCalled();
    });

    it('returns not_telegram_bound when BOTH in-memory and disk miss', async () => {
      const { refresh, telegram, respawner, sessionManager } = makeDeps({
        topicId: null,
        diskTopicId: null,
      });
      const result = await refresh.refreshSession({ sessionName: 'orphan-session' });
      expect(result.ok).toBe(false);
      expect((result as { code: string }).code).toBe('not_telegram_bound');
      expect(telegram.resolveTopicForSessionFromDisk).toHaveBeenCalledWith('orphan-session');
      expect(respawner).not.toHaveBeenCalled();
      expect(sessionManager.killSession).not.toHaveBeenCalled();
    });
  });

  describe('failure modes', () => {
    it.each([false, true])('an ordinary conversation whose old session could not be stopped is not reported as restarted (fresh: %s)', async (fresh) => {
      const { refresh, respawner, sessionManager, topicResumeMap } = makeDeps();
      (sessionManager.killSession as ReturnType<typeof vi.fn>).mockReturnValue(false);
      expect(await refresh.refreshSession({ sessionName: 'echo-qalatra', fresh })).toMatchObject({ ok: false, code: 'refresh_in_progress' });
      expect(respawner).not.toHaveBeenCalled();
      expect(topicResumeMap.remove).not.toHaveBeenCalled();
      // The next try, once the old session can be stopped, goes through.
      (sessionManager.killSession as ReturnType<typeof vi.fn>).mockReturnValue(true);
      expect(await refresh.refreshSession({ sessionName: 'echo-qalatra', fresh })).toMatchObject({ ok: true });
      expect(respawner).toHaveBeenCalledTimes(1);
    });

    it('returns not_telegram_bound when session has no topic binding (no disk fallback available)', async () => {
      const { refresh, respawner, sessionManager } = makeDeps({ topicId: null });
      const result = await refresh.refreshSession({ sessionName: 'orphan-session' });
      expect(result).toEqual({
        ok: false,
        code: 'not_telegram_bound',
        message: expect.stringContaining('not bound to a Telegram topic'),
      });
      expect(respawner).not.toHaveBeenCalled();
      expect(sessionManager.killSession).not.toHaveBeenCalled();
    });

    it('returns no_telegram_adapter when no Telegram adapter is wired', async () => {
      const { refresh, respawner, sessionManager } = makeDeps({ noTelegram: true });
      const result = await refresh.refreshSession({ sessionName: 'whoever' });
      expect(result).toEqual({
        ok: false,
        code: 'no_telegram_adapter',
        message: expect.stringContaining('No Telegram adapter wired'),
      });
      expect(respawner).not.toHaveBeenCalled();
      expect(sessionManager.killSession).not.toHaveBeenCalled();
    });

    it('returns session_not_found when no running state session matches the tmux name', async () => {
      const { refresh, respawner, sessionManager } = makeDeps({ stateSession: null });
      const result = await refresh.refreshSession({ sessionName: 'ghost-session' });
      expect(result).toEqual({
        ok: false,
        code: 'session_not_found',
        message: expect.stringContaining('No running session'),
      });
      expect(respawner).not.toHaveBeenCalled();
      expect(sessionManager.killSession).not.toHaveBeenCalled();
    });
  });

  describe('account-swap onboarding readiness (2026-06-09 incident)', () => {
    // A quota swap relaunches the session INTERACTIVELY under the target
    // account's config home. A headless-enrolled home (tokens, no onboarding
    // flags) wedges that relaunch on the first-launch screens — so the
    // refresh must seed the flags BEFORE the respawner runs.
    let tmpHome: string;
    beforeEach(() => {
      tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-swap-home-'));
    });
    afterEach(() => {
      try { SafeFsExecutor.safeRmSync(tmpHome, { recursive: true, force: true, operation: 'tests/unit/SessionRefresh.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
    });

    function flagsOnDisk(): Record<string, unknown> | null {
      try {
        return JSON.parse(fs.readFileSync(path.join(tmpHome, '.claude.json'), 'utf-8'));
      } catch {
        return null;
      }
    }

    it('seeds the onboarding flags in the target config home BEFORE the respawn', async () => {
      // headless-enrolled home: tokens present, flags absent
      fs.writeFileSync(path.join(tmpHome, '.claude.json'), JSON.stringify({ oauthAccount: { accountUuid: 'u-1' } }));
      let flagsAtRespawnTime: Record<string, unknown> | null = null;
      const { refresh } = makeDeps({
        respawnerImpl: async () => {
          flagsAtRespawnTime = flagsOnDisk();
          return 'new-tmux-session';
        },
      });
      const result = await refresh.refreshSession({
        sessionName: 'echo-qalatra',
        configHome: tmpHome,
        accountId: 'acct-2',
      });
      expect(result.ok).toBe(true);
      // Order is load-bearing: the new session launches into this home, so
      // the flags must already be on disk when the respawner fires.
      expect(flagsAtRespawnTime).toMatchObject({
        hasCompletedOnboarding: true,
        bypassPermissionsModeAccepted: true,
        hasTrustDialogAccepted: true,
        oauthAccount: { accountUuid: 'u-1' }, // never touched
      });
    });

    it('seeds the flags on a FRESH swap too (the relaunch is interactive either way)', async () => {
      const { refresh } = makeDeps();
      const result = await refresh.refreshSession({
        sessionName: 'echo-qalatra',
        fresh: true,
        configHome: tmpHome,
        accountId: 'acct-2',
      });
      expect(result.ok).toBe(true);
      expect(flagsOnDisk()).toMatchObject({ hasCompletedOnboarding: true });
    });

    it('a refresh with NO account swap touches no config home', async () => {
      const { refresh } = makeDeps();
      const result = await refresh.refreshSession({ sessionName: 'echo-qalatra' });
      expect(result.ok).toBe(true);
      expect(flagsOnDisk()).toBeNull();
    });

    it('an antigravity-cli account swap writes NO Claude files into the agy home', async () => {
      // agy homes are not Claude homes: the Claude onboarding flags and the Claude
      // transcript copy must be skipped (agy copies its conversation in the spawn path).
      const { refresh, respawner } = makeDeps({
        stateSession: { id: 'state-id-1', tmuxSession: 'echo-qalatra', framework: 'antigravity-cli' } as { id: string; tmuxSession: string },
      });
      const result = await refresh.refreshSession({
        sessionName: 'echo-qalatra',
        configHome: tmpHome,
        accountId: 'agy-acct-2',
      });
      expect(result.ok).toBe(true);
      expect(respawner).toHaveBeenCalled();
      expect(flagsOnDisk()).toBeNull();
      expect(fs.existsSync(path.join(tmpHome, 'settings.json'))).toBe(false);
      expect(fs.existsSync(path.join(tmpHome, 'projects'))).toBe(false);
    });

    it('a claude-code account swap still seeds the flags (the agy guard is framework-specific)', async () => {
      const { refresh } = makeDeps({
        stateSession: { id: 'state-id-1', tmuxSession: 'echo-qalatra', framework: 'claude-code' } as { id: string; tmuxSession: string },
      });
      const result = await refresh.refreshSession({
        sessionName: 'echo-qalatra',
        configHome: tmpHome,
        accountId: 'acct-2',
      });
      expect(result.ok).toBe(true);
      expect(flagsOnDisk()).toMatchObject({ hasCompletedOnboarding: true });
    });

    it('a seeding failure never aborts the refresh (fail-safe)', async () => {
      // Make the config home unwritable-as-a-home: a FILE in its place.
      const fileAsHome = path.join(tmpHome, 'not-a-dir');
      fs.writeFileSync(fileAsHome, 'x');
      const { refresh, respawner } = makeDeps();
      const result = await refresh.refreshSession({
        sessionName: 'echo-qalatra',
        configHome: fileAsHome,
        accountId: 'acct-2',
      });
      expect(result.ok).toBe(true);
      expect(respawner).toHaveBeenCalled();
    });
  });
  // 8 Dec 2026: working sessions started with no topic stopped at their account's
  // usage limit and could not be moved (not_telegram_bound) until a person
  // restarted them by hand. An account move now carries them across.
  describe('unbound account move — a session bound to no conversation', () => {
    const UUID = '11111111-2222-4333-8444-555555555555';
    let targetHome: string;
    beforeEach(() => {
      targetHome = fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-unbound-home-'));
    });
    afterEach(() => {
      try { SafeFsExecutor.safeRmSync(targetHome, { recursive: true, force: true, operation: 'tests/unit/SessionRefresh.test.ts:cleanup-unbound' }); } catch { /* @silent-fallback-ok */ }
    });

    /** The conversation as Claude stores it, already readable in the target login. */
    function transcriptPath(): string {
      return path.join(targetHome, 'projects', '-agent-home', `${UUID}.jsonl`);
    }
    function writeTranscript(): void {
      fs.mkdirSync(path.dirname(transcriptPath()), { recursive: true });
      fs.writeFileSync(transcriptPath(), `${JSON.stringify({ cwd: '/agent/home', entrypoint: 'cli', timestamp: '2026-12-08T06:00:00.000Z' })}\n`);
    }
    function unboundSession(extra: Record<string, unknown> = {}) {
      return {
        id: 'state-unbound-1',
        tmuxSession: 'echo-burn-ladder-observer',
        name: 'Burn Ladder Observer',
        framework: 'claude-code',
        claudeSessionId: UUID,
        ...extra,
      } as unknown as { id: string; tmuxSession: string };
    }

    it('moves it: kills first, then restarts under the same name on the same conversation, and sends nothing to a topic', async () => {
      writeTranscript();
      const { refresh, unboundRespawner, respawner, sessionManager, callOrder } = makeDeps({
        topicId: null,
        stateSession: unboundSession(),
        unboundRespawner: true,
      });
      const result = await refresh.refreshSession({
        sessionName: 'echo-burn-ladder-observer',
        configHome: targetHome,
        accountId: 'acct-2',
        reason: 'quota-swap: acct-1 → acct-2',
      });
      expect(result).toEqual({ ok: true, newSessionName: 'echo-burn-ladder-observer', topicId: 0, unbound: true });
      expect(sessionManager.killSession).toHaveBeenCalledWith('state-unbound-1');
      expect(callOrder).toEqual(['killSession', 'unboundRespawner']);
      // The record it was started from, its conversation id, and the target login.
      expect(unboundRespawner).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Burn Ladder Observer', tmuxSession: 'echo-burn-ladder-observer' }),
        UUID,
        undefined,
        { configHome: targetHome, accountId: 'acct-2' },
      );
      // The conversation is in the login the session restarts under.
      expect(fs.existsSync(transcriptPath())).toBe(true);
      // The topic respawner (the only path that posts to a conversation) is never used.
      expect(respawner).not.toHaveBeenCalled();
    });

    it('refuses, and stops nothing, when no conversation id is recorded (nothing to resume)', async () => {
      const { refresh, unboundRespawner, sessionManager } = makeDeps({
        topicId: null,
        stateSession: unboundSession({ claudeSessionId: undefined }),
        unboundRespawner: true,
      });
      const result = await refresh.refreshSession({ sessionName: 'echo-burn-ladder-observer', configHome: targetHome, accountId: 'acct-2' });
      expect(result).toMatchObject({ ok: false, code: 'not_telegram_bound' });
      expect((result as { message: string }).message).toMatch(/nothing to resume/);
      expect((result as { message: string }).message).toMatch(/Nothing was stopped/);
      expect(sessionManager.killSession).not.toHaveBeenCalled();
      expect(unboundRespawner).not.toHaveBeenCalled();
    });

    it('refuses, and stops nothing, when the conversation cannot be placed in the target login', async () => {
      // No transcript anywhere for this id: a restart would come back empty.
      const { refresh, unboundRespawner, sessionManager } = makeDeps({
        topicId: null,
        stateSession: unboundSession(),
        unboundRespawner: true,
      });
      const result = await refresh.refreshSession({ sessionName: 'echo-burn-ladder-observer', configHome: targetHome, accountId: 'acct-2' });
      expect(result).toMatchObject({ ok: false, code: 'not_telegram_bound' });
      expect((result as { message: string }).message).toMatch(/could not be placed in the target login \(not-found\)/);
      expect(sessionManager.killSession).not.toHaveBeenCalled();
      expect(unboundRespawner).not.toHaveBeenCalled();
    });

    it('refuses a job run, a confined session, a non-Claude session and a WhatsApp, iMessage or app conversation, each with its reason', async () => {
      writeTranscript();
      const cases: Array<[Record<string, unknown>, RegExp]> = [
        [{ jobSlug: 'nightly' }, /job or one-shot run/],
        [{ launchLane: 'headless' }, /job or one-shot run/],
        [{ confinedTools: ['Read'] }, /confined tool list/],
        [{ memoryScopeDir: '/scopes/x' }, /memory boundary/],
        [{ framework: 'codex-cli' }, /only Claude Code sessions/],
        [{ memoryPlaceInput: { memoryPlaceKey: 'whatsapp:+15550100' } }, /conversation with a person/],
      ];
      for (const [extra, why] of cases) {
        const { refresh, unboundRespawner, sessionManager } = makeDeps({
          topicId: null,
          stateSession: unboundSession(extra),
          unboundRespawner: true,
        });
        const result = await refresh.refreshSession({ sessionName: 'echo-burn-ladder-observer', configHome: targetHome, accountId: 'acct-2' });
        expect(result).toMatchObject({ ok: false, code: 'not_telegram_bound' });
        expect((result as { message: string }).message).toMatch(why);
        expect(sessionManager.killSession).not.toHaveBeenCalled();
        expect(unboundRespawner).not.toHaveBeenCalled();
      }
    });

    it('a plain refresh, a fresh restart and the precheck still refuse an unbound session (only an account move is carried)', async () => {
      writeTranscript();
      const { refresh, unboundRespawner, sessionManager } = makeDeps({
        topicId: null,
        stateSession: unboundSession(),
        unboundRespawner: true,
      });
      expect(await refresh.refreshSession({ sessionName: 'echo-burn-ladder-observer' })).toMatchObject({ ok: false, code: 'not_telegram_bound' });
      // `fresh` would restart it with no conversation: an empty session.
      expect(await refresh.refreshSession({ sessionName: 'echo-burn-ladder-observer', fresh: true, configHome: targetHome, accountId: 'acct-2' }))
        .toMatchObject({ ok: false, code: 'not_telegram_bound' });
      expect(refresh.precheckRefusal('echo-burn-ladder-observer')).toMatchObject({ ok: false, code: 'not_telegram_bound' });
      expect(refresh.canRefreshSession('echo-burn-ladder-observer')).toBe(false);
      expect(sessionManager.killSession).not.toHaveBeenCalled();
      expect(unboundRespawner).not.toHaveBeenCalled();
    });

    it('without the unbound respawner wired an account move is refused as before', async () => {
      writeTranscript();
      const { refresh, sessionManager } = makeDeps({ topicId: null, stateSession: unboundSession() });
      const result = await refresh.refreshSession({ sessionName: 'echo-burn-ladder-observer', configHome: targetHome, accountId: 'acct-2' });
      expect(result).toMatchObject({ ok: false, code: 'not_telegram_bound' });
      expect(sessionManager.killSession).not.toHaveBeenCalled();
    });

    it('does not report a move when the old session could not be stopped', async () => {
      writeTranscript();
      const { refresh, unboundRespawner, sessionManager } = makeDeps({
        topicId: null,
        stateSession: unboundSession(),
        unboundRespawner: true,
      });
      (sessionManager.killSession as ReturnType<typeof vi.fn>).mockReturnValue(false);
      const result = await refresh.refreshSession({ sessionName: 'echo-burn-ladder-observer', configHome: targetHome, accountId: 'acct-2' });
      expect(result).toMatchObject({ ok: false, code: 'refresh_in_progress' });
      expect(unboundRespawner).not.toHaveBeenCalled();
    });

    it('shares the rate guard under the unchanged name, so a second wall cannot restart it in a loop', async () => {
      writeTranscript();
      const { refresh, unboundRespawner } = makeDeps({
        topicId: null,
        stateSession: unboundSession(),
        unboundRespawner: true,
        rateLimit: { maxPerWindow: 1, windowMs: 60_000 },
      });
      const move = { sessionName: 'echo-burn-ladder-observer', configHome: targetHome, accountId: 'acct-2' };
      expect((await refresh.refreshSession(move)).ok).toBe(true);
      expect(await refresh.refreshSession(move)).toMatchObject({ ok: false, code: 'rate_limited' });
      expect(unboundRespawner).toHaveBeenCalledTimes(1);
    });
  });

  describe('restart with incomplete placement', () => {
    function machine(shared = true) {
      const store = new InMemorySessionOwnershipStore();
      const seen = new Set<string>();
      const registry = new SessionOwnershipRegistry({
        store, seenNonce: key => seen.has(key), recordNonce: key => { seen.add(key); },
      });
      return { registry, store, shared, emit: vi.fn() };
    }
    const placement = (local = machine()) => ({
      ownership: () => local,
      self: () => 'oak', activeOwner: (): string | null => null, hardPin: () => null,
      displayName: () => 'Pine', peers: () => ['pine', 'fir'],
    });
    const request = { sessionName: 'orchard-chat', followUpPrompt: 'Finish the drawing', fresh: true };
    const missing = { stateSession: null, sessionForTopic: request.sessionName, topicId: 42 };

    function acquire(local: ReturnType<typeof machine>, sender: string) {
      const ctx = { sessionKey: '42', sender, nonce: 'assign' };
      expect(local.registry.cas({ type: 'place', machineId: sender }, ctx).ok).toBe(true);
      expect(local.registry.cas({ type: 'claim', machineId: sender }, { ...ctx, nonce: 'take' }).ok).toBe(true);
    }

    const apply = (local: ReturnType<typeof machine>, selfMachineId: string, remote: NonNullable<ReturnType<SessionOwnershipRegistry['read']>>) =>
      new OwnershipApplier({ store: local.store, selfMachineId, reader: { query: () => ({ entries: [{
        topic: 42, machine: remote.ownerMachineId,
        data: { owner: remote.ownerMachineId, epoch: remote.ownershipEpoch, status: remote.status },
      }] }) } }).tick();

    type Reply = { ok: boolean; result?: unknown; reason?: string; status?: number; kind?: string };
    function running() {
      const oak = machine();
      const session = { id: 'leaf', tmuxSession: request.sessionName, status: 'running', telegramTopicId: 42 };
      const sessions = [session];
      let now = 0;
      const absent = { ok: true, result: { restartStatus: { topic: 42, recordId: null } } };
      const send = vi.fn(async (_id: string): Promise<Reply> => absent);
      const pool = { ...placement(oak), send, hardPin: (): string | null => null, isStandingDown: () => false };
      const d = makeDeps({ topicId: 42, stateSessions: sessions, placement: pool, clock: () => now });
      d.telegram.restartBinding = () => session.tmuxSession;
      vi.mocked(d.sessionManager.isSessionAlive!).mockReturnValue(true);
      const beat = (elapsed = 0) => {
        now += elapsed;
        return d.refresh.resumeWaiting({ ownership: true });
      };
      return { ...d, oak, pool, send, absent, session, sessions, beat };
    }

    it('restores a released owner without restarting the live session', async () => {
      const d = running();
      acquire(d.oak, 'pine');
      const released = d.oak.registry.cas({ type: 'release', machineId: 'pine' },
        { sender: 'pine', sessionKey: '42', nonce: 'leave' });
      expect(released.ok).toBe(true);
      const before = d.refresh.restartStatus(42);
      await d.beat();
      expect(d.oak.registry.read('42')).toMatchObject({ status: 'active', ownerMachineId: 'oak', ownershipEpoch: 5 });
      expect(d.oak.emit).toHaveBeenCalledWith('42', { ok: true, record: d.oak.registry.read('42') }, 'reconcile', 'pine');
      const replica = machine();
      expect(apply(replica, 'pine', d.oak.emit.mock.calls[0]![1].record).materialized).toBe(1);
      expect(replica.registry.ownerOf('42')).toBe('oak');
      expect(d.refresh.restartStatus(42)).toEqual(before);
      expect(d.callOrder).toEqual([]);
      await d.beat(300_000);
      expect(d.send.mock.calls.map(args => args[0])).toEqual(['pine', 'fir']);
      expect(d.oak.emit).toHaveBeenCalledTimes(1);
    });

    it('waits five minutes after silence and requires explicit absence on every peer', async () => {
      const d = running();
      d.send.mockResolvedValueOnce(d.absent).mockRejectedValueOnce(new Error('offline'));
      await d.beat();
      await d.beat(299_999);
      expect(d.send).toHaveBeenCalledTimes(2);
      expect(d.oak.registry.read('42')).toBeNull();
      for (const reply of [{ topic: 42, recordId: 'live' }, { topic: 42 }, { topic: 43, recordId: null }]) {
        d.send.mockResolvedValueOnce({ ok: true, result: { restartStatus: reply } });
        await d.beat(300_000);
        expect(d.oak.registry.read('42')).toBeNull();
      }
      await d.beat(300_000);
      expect(d.oak.registry.ownerOf('42')).toBe('oak');
      expect(d.send).toHaveBeenCalledTimes(10);
    });

    it('keeps an observed competing owner and a newer release during the peer read', async () => {
      for (const release of [false, true]) {
        const d = running();
        const leave = () => d.oak.registry.cas({ type: 'release', machineId: 'pine' },
          { sender: 'pine', sessionKey: '42', nonce: 'leave' });
        acquire(d.oak, 'pine');
        expect(leave().ok).toBe(true);
        d.send.mockImplementationOnce(async () => {
          acquire(d.oak, 'pine');
          if (release) expect(leave().ok).toBe(true);
          return d.absent;
        });
        await d.beat();
        expect(d.oak.registry.read('42')).toMatchObject({
          ownerMachineId: 'pine', status: release ? 'released' : 'active', ownershipEpoch: release ? 6 : 5,
        });
        expect(d.oak.emit).not.toHaveBeenCalled();
      }
    });

    it('rejects a changed session, pin, stand-down or new peer while replies arrive', async () => {
      for (const change of ['ended', 'replaced', 'duplicate', 'pin', 'stand-down', 'peer']) {
        const d = running();
        d.send.mockImplementationOnce(async () => {
          if (change === 'ended') d.session.status = 'completed';
          if (change === 'replaced') d.sessions[0] = { ...d.session, id: 'bud' };
          if (change === 'duplicate') d.sessions.push({ ...d.session, id: 'bud' });
          if (change === 'pin') d.pool.hardPin = () => 'pine';
          if (change === 'stand-down') d.pool.isStandingDown = () => true;
          if (change === 'peer') d.pool.peers = () => ['pine', 'fir', 'elm'];
          return d.absent;
        });
        await d.beat();
        expect(d.send).toHaveBeenCalledTimes(2);
        expect(d.oak.registry.read('42')).toBeNull();
      }
    });

    it('skips isolated, unshared, pinned, standing down and unrelated placing sessions', async () => {
      for (const reason of ['alone', 'unshared', 'pin', 'stand-down', 'placing', 'duplicate']) {
        const d = running();
        if (reason === 'alone') d.pool.peers = () => [];
        if (reason === 'unshared') d.oak.shared = false;
        if (reason === 'pin') d.pool.hardPin = () => 'fir';
        if (reason === 'stand-down') d.pool.isStandingDown = () => true;
        if (reason === 'duplicate') d.sessions.push({ ...d.session, id: 'bud', tmuxSession: 'seed' });
        if (reason === 'placing') d.oak.registry.cas({ type: 'place', machineId: 'oak' },
          { sessionKey: '42', sender: 'oak', nonce: 'router' });
        const before = d.oak.registry.read('42');
        await d.beat();
        expect(d.send).not.toHaveBeenCalled();
        expect(d.oak.registry.read('42')).toEqual(before);
      }
    });

    it('finishes only its own interrupted placement after fresh proof for the same session', async () => {
      const d = running();
      const write = d.oak.store.casWrite.bind(d.oak.store);
      vi.spyOn(d.oak.store, 'casWrite').mockImplementationOnce(write)
        .mockImplementationOnce(() => ({ ok: false, observed: d.oak.store.read('42') }));
      await d.beat();
      const placed = d.oak.registry.read('42');
      expect(placed?.status).toBe('placing');
      expect(d.oak.emit).not.toHaveBeenCalled();
      d.sessions[0] = { ...d.session, id: 'bud' };
      await d.beat(300_000);
      expect(d.send).toHaveBeenCalledTimes(2);
      d.sessions[0] = d.session;
      d.send.mockResolvedValueOnce({ ok: false });
      await d.beat();
      expect(d.oak.registry.read('42')).toEqual(placed);
      await d.beat(300_000);
      expect(d.send).toHaveBeenCalledTimes(6);
      expect(d.oak.registry.read('42')).toMatchObject({ status: 'active', ownerMachineId: 'oak', ownershipEpoch: 2 });
      expect(d.oak.emit).toHaveBeenCalledTimes(1);
    });

    it('takes its own released conversation back past a silent computer, never past an unclear one', async () => {
      const ownRelease = (last = 'oak') => {
        const d = running();
        acquire(d.oak, last);
        expect(d.oak.registry.cas({ type: 'release', machineId: last },
          { sender: last, sessionKey: '42', nonce: 'leave' }).ok).toBe(true);
        return d;
      };
      const status = (restartStatus: unknown) => ({ ok: true, status: 200, result: { machineId: 'fir', restartStatus } });
      // The real sender decides what counts as no reply.
      const over = (fetchFn: () => Promise<{ status: number; json: () => Promise<unknown> }>, sign = () => 'seal') => () =>
        new MeshRpcClient({ selfMachineId: 'oak', sign, nonce: () => 'once', fetchFn })
          .send({ machineId: 'fir', url: 'https://fir.test' }, { type: 'session-status', restartTopic: 42 }, 0);
      const silent: Array<[string, Reply | (() => Promise<Reply>)]> = [
        ['offline', over(async () => { throw new TypeError('fetch failed'); })],
        ['no address', { ok: false, reason: 'no-url' }],
        ['tunnel without its computer', { ok: false, status: 530, kind: 'cloudflare' }],
        ['older program', { ok: true, status: 200, result: { machineId: 'fir' } }],
      ];
      const unclear: Array<[string, Reply | (() => Promise<Reply>)]> = [
        ['empty 503 body', over(async () => ({ status: 503, json: async () => null }))],
        ['empty 200 body', over(async () => ({ status: 200, json: async () => null }))],
        ['own seal fails', over(async () => ({ status: 200, json: async () => ({}) }), () => { throw new Error('no key'); })],
        ['another computer says absent', { ok: true, status: 200, result: { machineId: 'elm', restartStatus: { topic: 42, recordId: null } } }],
        ['runs there', status({ topic: 42, recordId: 'live' })],
        ['cannot decide', { ok: true, status: 200, result: {} }],
        ['empty reply', { ok: true, status: 200 }],
        ['another computer answers', { ok: true, status: 200, result: { machineId: 'elm' } }],
        ['wrong topic', status({ topic: 43, recordId: null })],
        ['no record named', status({ topic: 42 })],
        ['broken answer', status(undefined)],
        ['not asked yet', { ok: false }],
        ['its own 503', { ok: false, status: 503, kind: 'cloudflare' }],
        ['530 without a tunnel', { ok: false, status: 530, kind: 'tailscale' }],
        ['refused through the tunnel', { ok: false, status: 530, kind: 'cloudflare', reason: 'wrong-recipient' }],
        ['no handler', { ok: false, status: 501, reason: 'no-handler' }],
        ['held back here', { ok: false, status: 409, reason: 'below-minimum-build' }],
      ];
      const answer = (d: ReturnType<typeof running>, reply: Reply | (() => Promise<Reply>)) => typeof reply === 'function'
        ? d.send.mockImplementationOnce(reply) : d.send.mockResolvedValueOnce(reply);
      for (const [name, reply] of [...silent, ...unclear]) {
        const claimed = silent.some(([n]) => n === name);
        const d = ownRelease();
        answer(d.send.mockResolvedValueOnce(d.absent) && d, reply);
        await d.beat();
        expect(d.oak.registry.ownerOf('42'), name).toBe(claimed ? 'oak' : null);
        expect(d.oak.emit, name).toHaveBeenCalledTimes(claimed ? 1 : 0);
        expect(d.callOrder, name).toEqual([]);
      }

      // Released by another computer: every one must say that it is not there.
      for (const [name, reply] of [...silent, ...unclear]) {
        const d = ownRelease('pine');
        answer(d.send.mockResolvedValueOnce(d.absent) && d, reply);
        await d.beat();
        expect(d.oak.registry.ownerOf('42'), name).toBeNull();
      }

      // A claim refused once is finished later past the same silence, but not past an unclear answer.
      const d = ownRelease();
      const write = d.oak.store.casWrite.bind(d.oak.store);
      vi.spyOn(d.oak.store, 'casWrite').mockImplementationOnce(write)
        .mockImplementationOnce(() => ({ ok: false, observed: d.oak.store.read('42') }));
      answer(d.send.mockResolvedValueOnce(d.absent) && d, silent[0]![1]);
      await d.beat();
      expect(d.oak.registry.read('42')?.status).toBe('placing');
      for (const [name, reply] of unclear) {
        answer(d.send.mockResolvedValueOnce(d.absent) && d, reply);
        await d.beat(300_000);
        expect(d.oak.registry.read('42')?.status, name).toBe('placing');
      }
      answer(d.send.mockResolvedValueOnce(d.absent) && d, silent[0]![1]);
      await d.beat(300_000);
      expect(d.oak.registry.ownerOf('42')).toBe('oak');
    });

    it('exposes an unresolved equal epoch when a competing claim arrives late', async () => {
      const d = running();
      const pine = machine();
      d.send.mockResolvedValueOnce(d.absent).mockImplementationOnce(async () => {
        // Pine already answered. Its write is still invisible to Oak.
        acquire(pine, 'pine');
        return d.absent;
      });
      await d.beat();
      const oakRow = d.oak.registry.read('42');
      const pineRow = pine.registry.read('42');
      expect(oakRow?.ownershipEpoch).toBe(2);
      expect(pineRow?.ownershipEpoch).toBe(2);
      expect(apply(d.oak, 'oak', pineRow!)).toMatchObject({ examined: 1, materialized: 0 });
      expect(apply(pine, 'pine', oakRow!)).toMatchObject({ examined: 1, materialized: 0 });
      expect(d.oak.registry.ownerOf('42')).toBe('oak');
      expect(pine.registry.ownerOf('42')).toBe('pine');
    });

    it('waits for both negative answers before clearing the saved conversation', async () => {
      const send = vi.fn(async () => ({ ok: true, result: { restartStatus: { topic: 42, recordId: null } } }));
      const d = makeDeps({ ...missing, placement: { ...placement(), send } });
      const result = d.refresh.respawnDeadBound(request);
      expect(send).toHaveBeenCalledTimes(2);
      expect(d.callOrder).toEqual([]);
      expect(await result).toMatchObject({ ok: true });
      expect(d.callOrder).toEqual(['removeResume', 'respawner']);
    });

    it('publishes before starting and retires the idle copy when its machine returns', async () => {
      const pine = machine();
      const oak = machine();
      const ctx = { sender: 'pine', sessionKey: '42', nonce: 'reserve' };
      pine.registry.cas({ type: 'place', machineId: 'pine' }, ctx);
      pine.registry.cas({ type: 'claim', machineId: 'pine' }, { ...ctx, nonce: 'accept' });
      const old = pine.registry.read('42')!;
      expect(old.ownershipEpoch).toBe(2);
      const d = makeDeps({ ...missing,
        placement: { ...placement(oak), peers: () => ['pine'], send: async () => ({ ok: false }) },
        respawnerImpl: async () => {
          expect(oak.emit).toHaveBeenCalledWith('42', expect.objectContaining({ ok: true }), 'failover', undefined);
          expect(oak.registry.ownerOf('42')).toBe('oak');
          return 'new-chat';
        },
      });
      let message = 1;
      Object.assign(d.state, { set: vi.fn() });
      d.telegram.ownerRestartMessage = () => ({ topic: 42, chat: 3, message, receivedAt: Date.now() });
      expect(await d.refresh.restartCommand?.(request.sessionName, 42)).toMatchObject({ code: 'restart_waiting' });
      expect(oak.registry.read('42')).toBeNull();
      message++;
      expect(await d.refresh.restartCommand(request.sessionName, 42)).toMatchObject({ ok: true });
      expect(d.respawner).toHaveBeenCalledTimes(1);
      const winner = oak.registry.read('42')!;
      expect(winner.status).toBe('active');
      expect(winner.ownershipEpoch).toBeGreaterThan(old.ownershipEpoch);
      expect(pine.store.casWrite({ ...winner, nonce: 'applier' }).ok).toBe(true);
      expect(oak.store.casWrite({ ...old, nonce: 'applier' }).ok).toBe(false);
      expect(pine.registry.ownerOf('42')).toBe('oak');
      expect(oak.registry.ownerOf('42')).toBe('oak');
      const terminate = vi.fn(async () => ({ terminated: true }));
      const reaper = new SessionReaper({
        pressure: () => ({ tier: 'normal' }),
        listRunningSessions: () => [{ id: 'old', tmuxSession: 'old-chat' }],
        topicBinding: () => 42,
        topicOwnerElsewhereInfo: (topic: number) => {
          const id = pine.registry.ownerOf(String(topic));
          return id && id !== 'pine' ? { machineId: id, displayName: id } : null;
        },
        remoteOwnerHasLiveSession: (_topic: number, id: string) => ({ state: id === 'oak', reachableAt: Date.now() }),
        terminate, clearReaping: vi.fn(),
      } as never, { enabled: true, dryRun: false, topicMovedCloseout: true, closeoutLivenessGate: true, topicMovedConfirmTicks: 1 });
      await reaper.tick();
      expect(terminate).toHaveBeenCalledWith('old', expect.any(String), expect.objectContaining({ localPostTransferCloseout: true }));
    });

    it('keeps the saved conversation when either ownership write loses', async () => {
      for (const lose of [1, 2]) {
        const oak = machine();
        const write = oak.store.casWrite.bind(oak.store);
        let attempt = 0;
        vi.spyOn(oak.store, 'casWrite').mockImplementation(row =>
          ++attempt === lose ? { ok: false, observed: oak.store.read('42') } : write(row));
        const d = makeDeps({ ...missing, placement: { ...placement(oak),
          send: async () => ({ ok: true, result: { restartStatus: { topic: 42, recordId: null } } }),
        } });
        expect(await d.refresh.respawnDeadBound(request)).toMatchObject({ code: 'restart_unconfirmed' });
        expect(attempt).toBe(lose);
        expect(oak.emit).not.toHaveBeenCalled();
        expect(d.callOrder).toEqual([]);
      }
    });

    it('claims an unfinished placement that an earlier attempt left behind', async () => {
      const oak = machine();
      oak.registry.cas({ type: 'place', machineId: 'oak' }, { sender: 'oak', sessionKey: '42', nonce: 'left-over' });
      expect(oak.registry.read('42')?.status).toBe('placing');
      const d = makeDeps({ ...missing, placement: { ...placement(oak),
        send: async () => ({ ok: true, result: { restartStatus: { topic: 42, recordId: null } } }),
      } });
      expect(await d.refresh.respawnDeadBound(request)).toMatchObject({ ok: true });
      expect(d.respawner).toHaveBeenCalledOnce();
      expect(oak.registry.read('42')).toMatchObject({ status: 'active', ownerMachineId: 'oak' });
    });

    it('expires a program restart at fifteen minutes even on peer return', async () => {
      let now = 1;
      const send = vi.fn(async () => ({ ok: false }));
      const d = makeDeps({ ...missing, clock: () => now, placement: { ...placement(machine(false)), send } });
      expect(await d.refresh.respawnDeadBound(request)).toMatchObject({ code: 'restart_waiting', message: expect.stringContaining('Pin it') });
      now += 15 * 60_000;
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        await d.refresh.resumeWaiting({ online: 'pine' });
        expect(warn).toHaveBeenCalledWith(expect.any(String), 42, expect.stringContaining('Pine does not answer'));
        await d.refresh.resumeWaiting({ claimed: 42 });
        expect(send).toHaveBeenCalledTimes(2);
        expect(d.callOrder).toEqual([]);
      } finally { warn.mockRestore(); }
    });

    it('resumes the original request once after the existing engine claims it', async () => {
      let owner: string | null = null;
      const p = { ...placement(), activeOwner: () => owner, send: async () => ({ ok: false }) };
      const d = makeDeps({ ...missing, placement: p });
      expect(await d.refresh.respawnDeadBound(request)).toMatchObject({ code: 'restart_waiting' });
      owner = 'oak';
      await d.refresh.resumeWaiting({ claimed: 42 });
      await d.refresh.resumeWaiting({ online: 'pine' });
      expect(d.callOrder).toEqual(['removeResume', 'respawner']);
      expect(d.respawner).toHaveBeenCalledWith(request.sessionName, 42, request.followUpPrompt);
    });

    it('follows a takeover on another computer without asking it on every heartbeat', async () => {
      let owner: string | null = null;
      const send = vi.fn(async (id: string, cmd: { type: string }) => {
        if (!owner) return { ok: false };
        if (cmd.type === 'session-status') return { ok: true, result: { restartStatus: { topic: 42, recordId: id } } };
        return { ok: true, result: { ok: true, topicId: 42, newSessionName: 'new-chat' } };
      });
      const d = makeDeps({ ...missing, placement: { ...placement(), activeOwner: () => owner, send } });
      expect(await d.refresh.respawnDeadBound(request)).toMatchObject({ code: 'restart_waiting' });
      owner = 'fir';
      await d.refresh.resumeWaiting({ ownership: true });
      await d.refresh.resumeWaiting({ ownership: true });
      expect(send).toHaveBeenCalledTimes(4);
      expect(send).toHaveBeenLastCalledWith('fir', expect.objectContaining({ type: 'refresh-live-topic', fresh: true }), expect.any(Number));
      expect(d.callOrder).toEqual([]);
    });

    it('drops a waiting request when a stop precedes the peer return', async () => {
      let stopped = false;
      const p = { ...placement(), stopped: () => stopped, send: async () => ({ ok: false }) };
      const d = makeDeps({ ...missing, placement: p });
      await d.refresh.respawnDeadBound(request);
      expect(d.callOrder).toEqual([]);
      stopped = true;
      await d.refresh.resumeWaiting({ online: 'pine' });
      stopped = false;
      await d.refresh.resumeWaiting({ claimed: 42 });
      expect(d.callOrder).toEqual([]);
    });

    it('never starts locally after the live holder loses the restart reply', async () => {
      const send = async (id: string, cmd: { type: string }) => {
        if (cmd.type !== 'session-status') throw new Error('lost reply');
        return { ok: true, result: { restartStatus: { topic: 42, recordId: id === 'pine' ? 'live' : null } } };
      };
      const d = makeDeps({ ...missing, placement: { ...placement(), send } });
      expect(await d.refresh.respawnDeadBound(request)).toMatchObject({ code: 'restart_unconfirmed' });
      await d.refresh.resumeWaiting({ online: 'pine' });
      expect(d.callOrder).toEqual([]);
    });

    it('checks the observed record and waits for the model settings before killing it', async () => {
      const profileAt = '2025-02-01T10:00:00Z';
      let applied: string | undefined;
      const pullProfile = vi.fn(async () => { applied = profileAt; });
      const d = makeDeps({ topicId: 42, stateSession: { id: 'live', tmuxSession: request.sessionName },
        placement: { ...placement(), profileAt: () => applied, pullProfile } });
      d.telegram.restartBinding = () => request.sessionName;
      vi.mocked(d.sessionManager.isSessionAlive!).mockReturnValue(true);
      const cmd = { type: 'refresh-live-topic' as const, topicId: 42, profileAt, recordId: 'old', fresh: true };
      expect(await d.refresh.restartObserved?.(cmd, 'fir')).toMatchObject({ ok: false });
      expect(pullProfile).not.toHaveBeenCalled();
      expect(d.callOrder).toEqual([]);
      expect(await d.refresh.restartObserved({ ...cmd, recordId: 'live' }, 'fir')).toMatchObject({ ok: true });
      expect(pullProfile).toHaveBeenCalledWith(42, 'fir');
      expect(d.callOrder[0]).toBe('killSession');
    });
  });

  describe('respawnDeadBound — a mapped topic session whose process is gone', () => {
    function deadDeps(opts: { mappedTo?: string | null; alive?: boolean; topicId?: number | null } = {}) {
      const d = makeDeps({ stateSession: null, topicId: opts.topicId === undefined ? 52075 : opts.topicId });
      (d.telegram as { getSessionForTopic?: unknown }).getSessionForTopic =
        vi.fn().mockReturnValue(opts.mappedTo === undefined ? 'echo-desk' : opts.mappedTo);
      (d.sessionManager as { isSessionAlive?: unknown }).isSessionAlive = vi.fn().mockReturnValue(opts.alive ?? false);
      return d;
    }

    it('REPRO: refreshSession refuses a dead mapped session (session_not_found) — nothing to kill', async () => {
      const { refresh, respawner } = deadDeps();
      expect(await refresh.refreshSession({ sessionName: 'echo-desk' })).toMatchObject({ ok: false, code: 'session_not_found' });
      expect(respawner).not.toHaveBeenCalled();
    });

    it('respawns it through the respawner without a kill, carrying the follow-up prompt', async () => {
      const { refresh, respawner, sessionManager, callOrder } = deadDeps();
      expect(refresh.deadBoundTopic('echo-desk')).toBe(52075);
      const r = await refresh.respawnDeadBound({ sessionName: 'echo-desk', followUpPrompt: 'rebuild context' });
      expect(r).toEqual({ ok: true, newSessionName: 'new-tmux-session', topicId: 52075 });
      expect(respawner).toHaveBeenCalledWith('echo-desk', 52075, 'rebuild context');
      expect(sessionManager.killSession).not.toHaveBeenCalled();
      expect(callOrder).toEqual(['respawner']);
    });

    it('fresh clears the topic resume entry before the respawn', async () => {
      const { refresh, callOrder } = deadDeps();
      await refresh.respawnDeadBound({ sessionName: 'echo-desk', fresh: true });
      expect(callOrder).toEqual(['removeResume', 'respawner']);
    });

    it('refuses when the tmux session is still alive, when the topic now maps elsewhere, or when unbound', async () => {
      for (const d of [deadDeps({ alive: true }), deadDeps({ mappedTo: 'echo-newer-desk' }), deadDeps({ topicId: null })]) {
        expect(d.refresh.deadBoundTopic('echo-desk')).toBeNull();
        expect(await d.refresh.respawnDeadBound({ sessionName: 'echo-desk' })).toMatchObject({ ok: false, code: 'session_not_found' });
        expect(d.respawner).not.toHaveBeenCalled();
      }
    });

    it('refuses while a running state record carries the name (the normal refresh owns that case)', () => {
      const d = makeDeps({ stateSession: { id: 's1', tmuxSession: 'echo-desk' }, topicId: 52075 });
      (d.telegram as { getSessionForTopic?: unknown }).getSessionForTopic = vi.fn().mockReturnValue('echo-desk');
      (d.sessionManager as { isSessionAlive?: unknown }).isSessionAlive = vi.fn().mockReturnValue(false);
      expect(d.refresh.deadBoundTopic('echo-desk')).toBeNull();
    });

    it('does not respawn (and so never force-kills) a session that came back up after the eligibility check', async () => {
      const { refresh, respawner, sessionManager } = deadDeps();
      const alive = vi.fn().mockReturnValueOnce(false).mockReturnValue(true); // inbound respawned it meanwhile
      (sessionManager as { isSessionAlive?: unknown }).isSessionAlive = alive;
      expect(await refresh.respawnDeadBound({ sessionName: 'echo-desk' })).toMatchObject({ ok: false, code: 'session_not_found' });
      expect(respawner).not.toHaveBeenCalled();
    });

    it('shares the refresh rate guard', async () => {
      const d = makeDeps({ stateSession: null, topicId: 52075, rateLimit: { maxPerWindow: 1, windowMs: 60_000 } });
      (d.telegram as { getSessionForTopic?: unknown }).getSessionForTopic = vi.fn().mockReturnValue('echo-desk');
      (d.sessionManager as { isSessionAlive?: unknown }).isSessionAlive = vi.fn().mockReturnValue(false);
      expect((await d.refresh.respawnDeadBound({ sessionName: 'echo-desk' })).ok).toBe(true);
      expect(await d.refresh.respawnDeadBound({ sessionName: 'echo-desk' })).toMatchObject({ ok: false, code: 'rate_limited' });
    });
  });
});
