/**
 * SessionManager.terminateSession — the single-writer kill path
 * (SESSION-REAPER-SPEC §3.6). Verifies compare-and-set idempotency,
 * exactly-once event emission, protected-session refusal, the reaping lease,
 * and the relay-lease accessor.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const mockTmuxSessions = new Set<string>();
const mockChildProcessControl = vi.hoisted(() => ({
  table: null as string | null,
  killError: null as Error | null,
  lastKillOptions: null as Record<string, unknown> | null,
}));

vi.mock('node:child_process', () => {
  const handle = (args?: string[]) => {
    if (!args) return '';
    if (mockChildProcessControl.table !== null) {
      if (args[0] === 'list-panes') return '41';
      if (args[0] === '-eo') return mockChildProcessControl.table;
    }
    if (args[0] === 'new-session') {
      const sIdx = args.indexOf('-s');
      if (sIdx >= 0 && args[sIdx + 1]) mockTmuxSessions.add(args[sIdx + 1]);
      return '';
    }
    if (args[0] === 'kill-session') {
      if (mockChildProcessControl.killError) throw mockChildProcessControl.killError;
      const target = args[2]?.replace(/^=/, '');
      if (target) mockTmuxSessions.delete(target);
      return '';
    }
    if (args[0] === 'has-session') {
      const target = args[2]?.replace(/^=/, '');
      if (target && !mockTmuxSessions.has(target)) throw new Error('no session');
      return '';
    }
    return '';
  };
  return {
    execFileSync: vi.fn().mockImplementation((_cmd: string, args?: string[], opts?: Record<string, unknown>) => {
      if (args?.[0] === 'kill-session') mockChildProcessControl.lastKillOptions = opts ?? null;
      return handle(args);
    }),
    execFile: vi.fn().mockImplementation(
      (_cmd: string, args: string[], _opts: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
        if (typeof _opts === 'function') cb = _opts as typeof cb;
        try { const out = handle(args); if (cb) cb(null, { stdout: String(out) }); }
        catch (e) { if (cb) cb(e as Error, { stdout: '' }); }
      },
    ),
  };
});

import { SessionDrainRunner, DEFAULT_DRAIN_RUNNER_CONFIG } from '../../src/core/SessionDrainRunner.js';
import { SessionManager, type SessionTerminateAuthority } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { ReapGuard, type ReapGuardDeps } from '../../src/core/ReapGuard.js';
import { WriteAdmission } from '../../src/core/WriteAdmission.js';
import { buildWriteDomainRegistry } from '../../src/core/WriteDomainRegistry.js';
import type { SessionManagerConfig } from '../../src/core/types.js';

describe('SessionManager.terminateSession (single-writer CAS)', () => {
  let tmpDir: string;
  let state: StateManager;
  let manager: SessionManager;
  let terminateAuthority: SessionTerminateAuthority;
  let maintenanceTick: () => Promise<void>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-terminate-'));
    const stateDir = path.join(tmpDir, 'state');
    fs.mkdirSync(stateDir, { recursive: true });
    state = new StateManager(stateDir);
    const config: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir,
      maxSessions: 5,
      protectedSessions: ['my-project-server'],
      completionPatterns: ['Session complete'],
    };
    manager = new SessionManager(config, state, {
      bindTerminateAuthority: (authority) => { terminateAuthority = authority; },
      bindMaintenanceTickForTesting: (tick) => { maintenanceTick = tick; },
    });
    mockTmuxSessions.clear();
    mockChildProcessControl.table = null;
    mockChildProcessControl.killError = null;
    mockChildProcessControl.lastKillOptions = null;
  });

  afterEach(() => {
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/session-manager-terminate.test.ts' });
  });

  const spawn = (name: string) => manager.spawnSession({ name, prompt: 'p' });

  it('only a deliberate stop and operator close require immediate handoff', async () => {
    const ends: boolean[] = [];
    manager.on('conversationEnded', (_s, immediate) => ends.push(immediate));
    const stopped = await spawn('paused');
    expect(manager.killSession(stopped.id, { endCommands: true })).toBe(true);
    const closed = await spawn('closed');
    await terminateAuthority(closed.id, 'operator-kill', { origin: 'operator', finalStatus: 'killed' });
    const idle = await spawn('quiet');
    await manager.terminateSession(idle.id, 'reaped-idle', { workEvidence: [] });
    expect(manager.killSession((await spawn('switch')).id)).toBe(true);
    await manager.terminateSession((await spawn('restart')).id, 'session-recovery', { disposition: 'recovery-bounce' });
    await manager.terminateSession((await spawn('transfer')).id, 'topic moved');
    await manager.terminateSession((await spawn('busy')).id, 'reaped-idle', { workEvidence: ['uncommitted-worktree-work'] });
    expect(ends).toEqual([true, true, false, false, false, false, false]);
  });

  it('a dead conversation found before listeners attach is handed on once after startup', async () => {
    const s = await spawn('before-boot');
    await terminateAuthority(s.id, 'boot-purge-dead', { knownDead: true });
    const ends = vi.fn();
    manager.on('conversationEnded', ends);
    manager.replayBootEnds?.();
    manager.replayBootEnds?.();
    expect(ends).toHaveBeenCalledTimes(1);
    expect(ends).toHaveBeenCalledWith(expect.objectContaining({ id: s.id }), false);
  });

  it('terminates a running session exactly once, sets endedReason, emits sessionComplete once', async () => {
    const s = await spawn('job-a');
    let completeCount = 0;
    let beforeCount = 0;
    manager.on('sessionComplete', () => { completeCount++; });
    manager.on('beforeSessionKill', () => { beforeCount++; });

    const r1 = await manager.terminateSession(s.id, 'reaped-idle');
    expect(r1.terminated).toBe(true);
    expect(completeCount).toBe(1);
    expect(beforeCount).toBe(1);

    const saved = state.getSession(s.id)!;
    expect(saved.status).toBe('completed');
    expect(saved.endedReason).toBe('reaped-idle');
    expect(saved.endedAt).toBeTruthy();
  });

  it('is idempotent — a second terminate is a no-op (CAS on already-terminal)', async () => {
    const s = await spawn('job-b');
    let completeCount = 0;
    manager.on('sessionComplete', () => { completeCount++; });

    const r1 = await manager.terminateSession(s.id, 'reaped-idle');
    const r2 = await manager.terminateSession(s.id, 'reaped-idle');
    expect(r1.terminated).toBe(true);
    expect(r2.terminated).toBe(false);
    expect(r2.skipped).toBe('already-completed');
    expect(completeCount).toBe(1); // exactly once across both calls
  });

  it('refuses to terminate a protected session', async () => {
    // Manually persist a protected session record.
    const protectedSession = {
      id: 'prot-1', name: 'server', status: 'running' as const,
      tmuxSession: 'my-project-server', startedAt: new Date().toISOString(), prompt: 'p',
    };
    state.saveSession(protectedSession);
    const r = await manager.terminateSession('prot-1', 'reaped-idle');
    expect(r.terminated).toBe(false);
    expect(r.skipped).toBe('protected');
    expect(state.getSession('prot-1')!.status).toBe('running');
  });

  it('returns not-found for an unknown session', async () => {
    const r = await manager.terminateSession('does-not-exist', 'reaped-idle');
    expect(r).toEqual({ terminated: false, skipped: 'not-found' });
  });

  it('concurrent terminate calls kill once (in-flight guard / no double-emit)', async () => {
    const s = await spawn('job-c');
    let completeCount = 0;
    manager.on('sessionComplete', () => { completeCount++; });
    const [a, b] = await Promise.all([
      manager.terminateSession(s.id, 'reaped-idle'),
      manager.terminateSession(s.id, 'idle-zombie'),
    ]);
    const terminatedCount = [a, b].filter(r => r.terminated).length;
    expect(terminatedCount).toBe(1);
    expect(completeCount).toBe(1);
  });

  it('reaping lease: markReaping/isReaping/clearReaping', async () => {
    const s = await spawn('job-d');
    expect(manager.isReaping(s.id)).toBe(false);
    manager.markReaping(s.id);
    expect(manager.isReaping(s.id)).toBe(true);
    manager.clearReaping(s.id);
    expect(manager.isReaping(s.id)).toBe(false);
  });

  it('terminate clears any reaping lease', async () => {
    const s = await spawn('job-e');
    manager.markReaping(s.id);
    await manager.terminateSession(s.id, 'reaped-idle');
    expect(manager.isReaping(s.id)).toBe(false);
  });

  it('isRelayLeaseActive reflects grant/expiry/clear', async () => {
    const s = await spawn('job-f');
    expect(manager.isRelayLeaseActive(s.id)).toBe(false);
    manager.grantRelayLease(s.id, 60_000);
    expect(manager.isRelayLeaseActive(s.id)).toBe(true);
    manager.clearRelayLease(s.id);
    expect(manager.isRelayLeaseActive(s.id)).toBe(false);
    // expired lease reads inactive
    manager.grantRelayLease(s.id, -1);
    expect(manager.isRelayLeaseActive(s.id)).toBe(false);
  });

  it('killSession sets endedReason and preserves its unconditional-kill contract', async () => {
    const s = await spawn('job-g');
    expect(manager.killSession(s.id)).toBe(true);
    expect(state.getSession(s.id)!.status).toBe('killed');
    expect(state.getSession(s.id)!.endedReason).toBe('manual-kill');
    // Contract preserved: killSession destroys the pane regardless of status
    // (it does NOT early-return on terminal status — only the in-flight guard
    // protects against racing terminateSession).
    expect(manager.killSession(s.id)).toBe(true);
  });

  // ── bypassActiveProcessKeep (active-process relaxation parity) ──────────────
  // The reaper relaxes the active-process veto in evaluate(), then carries that
  // decision here via the flag; the authority must lift ONLY that veto and keep
  // enforcing every other guard. Spec: reaper-active-process-relaxation-parity.
  const guardWith = (over: Partial<ReapGuardDeps> = {}): ReapGuard =>
    new ReapGuard(
      {
        protectedSessions: () => [],
        isRecoveryActive: () => false,
        hasPendingInjection: () => false,
        isRelayLeaseActive: () => false,
        topicBinding: () => null,
        recentUserMessage: () => false,
        activeCommitmentForTopic: () => false,
        activeSubagentCount: () => 0,
        buildOrAutonomousActive: () => false,
        hasActiveProcesses: () => true, // the active-process veto is armed by default
        ...over,
      },
      { minAgeMs: 0 }, // no spawn-grace so the active-process guard is what fires
    );

  type MonitorSeam = {
    isSessionAliveAsync(): Promise<boolean>;
    recordBuildContextMaybeAsync(): Promise<void>;
    detectCompletionMaybeAsync(): Promise<boolean>;
    captureMeaningfulTailMaybeAsync(): Promise<string | null>;
    hasActiveProcessesMaybeAsync(): Promise<boolean>;
    isTranscriptRecentlyActive(): boolean;
    captureOutputMaybeAsync(): Promise<string>;
    ageGateLastWorkingAt: Map<string, number>;
    ageGateConfirmedWorkPastLimit: Set<string>;
  };

  const runLocalExpiredMonitorTick = async (
    name: string,
    beforeTick?: () => void,
  ): Promise<{ id: string; blocked: string[]; authorityScopes: string[] }> => {
    const s = await spawn(name);
    state.saveSession({
      ...s,
      startedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      maxDurationMinutes: 1,
    });

    const seam = manager as unknown as MonitorSeam;
    seam.isSessionAliveAsync = async () => true;
    seam.recordBuildContextMaybeAsync = async () => {};
    seam.detectCompletionMaybeAsync = async () => false;
    seam.captureMeaningfulTailMaybeAsync = async () => 'bypass permissions on';
    seam.hasActiveProcessesMaybeAsync = async () => false;
    seam.isTranscriptRecentlyActive = () => false;
    seam.captureOutputMaybeAsync = async () => '';

    const blocked: string[] = [];
    const authorityScopes: string[] = [];
    manager.on('reapBlocked', (event: { skipped?: string }) => {
      if (event.skipped) blocked.push(event.skipped);
    });
    manager.on('sessionReaped', (event: { authorityScope?: string }) => {
      if (event.authorityScope) authorityScopes.push(event.authorityScope);
    });
    beforeTick?.();
    await maintenanceTick();
    return { id: s.id, blocked, authorityScopes };
  };

  it('without the flag, an active-process keep vetoes the reap (skipped:active-process)', async () => {
    manager.setReapGuard(guardWith());
    const s = await spawn('ap-1');
    const r = await manager.terminateSession(s.id, 'reaped-idle');
    expect(r).toEqual({ terminated: false, skipped: 'active-process' });
    expect(state.getSession(s.id)!.status).toBe('running'); // still alive
  });

  it('bypassActiveProcessKeep:true lifts the active-process veto ⇒ terminates', async () => {
    manager.setReapGuard(guardWith());
    const s = await spawn('ap-2');
    const r = await terminateAuthority(s.id, 'reaped-idle', { bypassActiveProcessKeep: true });
    expect(r.terminated).toBe(true);
    expect(state.getSession(s.id)!.status).toBe('completed');
  });

  it('bypassActiveProcessKeep does NOT lift a DIFFERENT keep-reason (recent-user-message still vetoes)', async () => {
    // No active process here; a recent user message is the live veto. The flag is
    // scoped to active-process, so this session must still be KEPT.
    manager.setReapGuard(guardWith({
      hasActiveProcesses: () => false,
      topicBinding: () => 1,
      recentUserMessage: () => true,
    }));
    const s = await spawn('ap-3');
    const r = await terminateAuthority(s.id, 'reaped-idle', { bypassActiveProcessKeep: true });
    expect(r).toEqual({ terminated: false, skipped: 'recent-user-message' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  // ── bypassRecentUserMessageForConfirmedMove (post-transfer closeout, Part E) ──
  // The narrow keep-reason bypass the SessionReaper sets ONLY on a liveness-
  // confirmed genuine move whose freshest LOCAL user message predates the snapshot.
  // Lifts ONLY `recent-user-message`; every other guard is re-checked and vetoes.
  // Spec: docs/specs/post-transfer-closeout-correctness.md.
  it('without the bypass, a recent-user-message keep vetoes the closeout terminate', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false, topicBinding: () => 1, recentUserMessage: () => true }));
    const s = await spawn('move-1');
    const r = await manager.terminateSession(s.id, 'topic moved');
    expect(r).toEqual({ terminated: false, skipped: 'recent-user-message' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  it('bypassRecentUserMessageForConfirmedMove:true lifts ONLY recent-user-message ⇒ terminates', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false, topicBinding: () => 1, recentUserMessage: () => true }));
    const s = await spawn('move-2');
    const r = await terminateAuthority(s.id, 'topic moved', { bypassRecentUserMessageForConfirmedMove: true });
    expect(r.terminated).toBe(true);
    expect(state.getSession(s.id)!.status).toBe('completed');
  });

  it('bypassRecentUserMessageForConfirmedMove does NOT lift active-process (still vetoes)', async () => {
    // active-process is armed; the move bypass is scoped to recent-user-message
    // only, so this session must still be KEPT.
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => true }));
    const s = await spawn('move-3');
    const r = await terminateAuthority(s.id, 'topic moved', { bypassRecentUserMessageForConfirmedMove: true });
    expect(r).toEqual({ terminated: false, skipped: 'active-process' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  it('bypassRecentUserMessageForConfirmedMove does NOT lift active-subagent (still vetoes)', async () => {
    manager.setReapGuard(guardWith({
      hasActiveProcesses: () => false,
      activeSubagentCount: () => 2, // a live subagent — must still veto
    }));
    const s = await spawn('move-4');
    const r = await terminateAuthority(s.id, 'topic moved', { bypassRecentUserMessageForConfirmedMove: true });
    expect(r.terminated).toBe(false);
    expect(r.skipped).toBe('active-subagent');
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  // ── Co-occurrence masking regression (the Part E defect) ─────────────────────
  // The bug: `recent-user-message` (#6) co-occurring with a LOWER-priority guard.
  // blockedReason returns the highest-priority reason FIRST; the old impl matched
  // that ONE reason against the bypass, lifted it, and NEVER re-checked the lower
  // guard → a live-working session was terminated. The fix re-checks ALL other
  // guards: the bypass skips recent-user-message and the cascade falls through to
  // the live lower-priority guard, which still vetoes. These FAIL on the old code.
  it('recent-user-message + active-subagent + bypass ⇒ withheld with active-subagent (not terminated)', async () => {
    // recent-user-message (#6) is the highest-priority hit and is bypassed; an
    // active subagent (#8) is live and MUST still veto the kill.
    manager.setReapGuard(guardWith({
      hasActiveProcesses: () => false,
      topicBinding: () => 1,
      recentUserMessage: () => true, // #6 — bypassed
      activeSubagentCount: () => 2,  // #8 — live, must win
    }));
    const s = await spawn('move-cooc-1');
    const r = await terminateAuthority(s.id, 'topic moved', { bypassRecentUserMessageForConfirmedMove: true });
    expect(r).toEqual({ terminated: false, skipped: 'active-subagent' });
    expect(state.getSession(s.id)!.status).toBe('running'); // live session preserved
  });

  it('recent-user-message + open-commitment + bypass ⇒ withheld with open-commitment (not terminated)', async () => {
    // recent-user-message (#6) bypassed; an open commitment (#7) on the bound
    // topic — still recently active within the stale window — MUST still veto.
    manager.setReapGuard(guardWith({
      hasActiveProcesses: () => false,
      topicBinding: () => 1,
      recentUserMessage: () => true,        // #6 — bypassed (and satisfies the
                                            // stale-commitment recency window too)
      activeCommitmentForTopic: () => true, // #7 — open commitment, must win
    }));
    const s = await spawn('move-cooc-2');
    const r = await terminateAuthority(s.id, 'topic moved', { bypassRecentUserMessageForConfirmedMove: true });
    expect(r).toEqual({ terminated: false, skipped: 'open-commitment' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  it('recent-user-message ALONE + bypass ⇒ DOES terminate (positive case stays green)', async () => {
    // No lower-priority guard is live, so once recent-user-message is bypassed the
    // whole cascade clears and the genuine-move leftover sheds.
    manager.setReapGuard(guardWith({
      hasActiveProcesses: () => false,
      topicBinding: () => 1,
      recentUserMessage: () => true, // the ONLY live guard, and it is bypassed
    }));
    const s = await spawn('move-cooc-3');
    const r = await terminateAuthority(s.id, 'topic moved', { bypassRecentUserMessageForConfirmedMove: true });
    expect(r.terminated).toBe(true);
    expect(state.getSession(s.id)!.status).toBe('completed');
  });

  // ── Analogous masking case for bypassActiveProcessKeep + main-process-active ──
  // active-process (#10) co-occurring with main-process-active (#11). The old impl
  // masked #11 (blockedReason returned #10, bypass lifted it, #11 never re-checked).
  // The fix re-checks #11, which still vetoes. FAILS on the old code.
  it('active-process + main-process-active + bypassActiveProcessKeep ⇒ withheld with main-process-active', async () => {
    manager.setReapGuard(guardWith({
      hasActiveProcesses: () => true,        // #10 — bypassed
      mainProcessActive: () => true,         // #11 — live, must win
    }));
    const s = await spawn('ap-cooc-1');
    const r = await terminateAuthority(s.id, 'reaped-idle', { bypassActiveProcessKeep: true });
    expect(r).toEqual({ terminated: false, skipped: 'main-process-active' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  describe('moving a Codex conversation', () => {
    const idle = 'PID PPID TIME COMMAND\n41 1 00:00:01 codex\n42 41 00:00:01 /bin/codex-code-mode-host --listen /tmp/test.sock';
    const child = '\n43 42 00:00:01 node build.js';

    async function setup() {
      const s = await spawn('move-example');
      state.saveSession({ ...s, framework: 'codex-cli' });
      mockChildProcessControl.table = idle;
      const footer = '  gpt-5.6-sol default · /tmp/project · Main';
      vi.spyOn(manager, 'captureCodexComposerFrame').mockReturnValue({
        ansiViewport: ['history', '', '\x1b[1m›\x1b[0m \x1b[2mAsk Codex to do anything\x1b[0m', '', footer, '', ''].join('\n'),
        joinedViewport: ['history', '', '› Ask Codex to do anything', '', footer, '', ''].join('\n'),
        cursorX: 2, cursorY: 2, width: 80, height: 6, alternateOn: false, paneInMode: false, stableMetadata: true,
      });
      manager.setReapGuard(guardWith({ hasActiveProcesses: name => manager.hasActiveProcesses(name) }),
        name => manager.hasActiveProcesses(name, true));
      const quiet = () => !manager.isSessionActivelyWorking(s.tmuxSession, 'topic-transfer');
      const close = (force: boolean) => terminateAuthority(s.id, 'moving conversation', {
        via: 'ws12-drain', topicTransferClose: true, bypassActiveProcessKeep: force,
      });
      let elapsed = 0;
      const notify = vi.fn();
      const runner = new SessionDrainRunner({
        selfMachineId: 'source',
        readOwnership: () => ({ sessionKey: '7', ownerMachineId: 'source', status: 'active', ownershipEpoch: 1,
          nonce: 'n', timestamp: 1, updatedAt: new Date(1).toISOString() }),
        cas: () => ({ ok: true }), suspendAutonomousRun: () => ({ suspended: false }),
        sessionQuiet: quiet, emergencyStopActive: () => false,
        terminateSession: (_key, _reason, opts) => close(opts.force),
        markInterrupted: vi.fn(), notifyInterrupted: notify,
        now: () => elapsed, sleep: async ms => { elapsed += ms; }, nonce: () => 'n',
      });
      return { s, quiet, close, notify, elapsed: () => elapsed,
        run: () => runner.run({ sessionKey: '7', target: 'destination', senderObservedEpoch: 1 }) };
    }

    it('moves an idle Codex listener on the first poll without an interruption notice', async () => {
      const h = await setup();
      const ended = vi.fn();
      manager.on('sessionComplete', ended);
      expect(manager.hasActiveProcesses(h.s.tmuxSession)).toBe(true);
      expect(await h.run()).toMatchObject({ status: 'drained', drainedInMs: 0, claimLanded: true });
      expect(ended).toHaveBeenCalledTimes(1);
      expect(h.notify).not.toHaveBeenCalled();
      expect(state.getSession(h.s.id)?.endedWorkEvidence ?? []).not.toContain('active-process');
    });

    it('waits thirty seconds for a command under the listener and moves with one notice', async () => {
      const h = await setup();
      mockChildProcessControl.table = idle + child;
      const result = await h.run();
      expect(h.elapsed()).toBe(DEFAULT_DRAIN_RUNNER_CONFIG.drainBoundMs);
      expect(result).toMatchObject({ status: 'drained-interrupted', drainedInMs: 30_000, claimLanded: true });
      expect(state.getSession(h.s.id)?.status).toBe('completed');
      expect(h.notify).toHaveBeenCalledTimes(1);
    });

    it('reads the tree again when a command starts after a quiet move poll', async () => {
      const h = await setup();
      expect(h.quiet()).toBe(true);
      mockChildProcessControl.table = idle + '\n44 41 00:00:01 /bin/zsh -lc build';
      expect(await h.close(false)).toEqual({ terminated: false, skipped: 'active-process' });
      expect(state.getSession(h.s.id)?.status).toBe('running');
    });

    it('keeps Codex alive when the move cannot inspect its processes or composer', async () => {
      const h = await setup();
      mockChildProcessControl.table = '';
      expect(h.quiet()).toBe(false);
      expect(await h.close(false)).toEqual({ terminated: false, skipped: 'active-process' });
      mockChildProcessControl.table = idle;
      vi.mocked(manager.captureCodexComposerFrame).mockReturnValue(null);
      expect(h.quiet()).toBe(false);
      expect(await h.close(false)).toEqual({ terminated: false, skipped: 'active-process' });
      expect(state.getSession(h.s.id)?.status).toBe('running');
    });
  });

  it('keeps an idle Claude pane quiet when its session record is missing', () => {
    mockTmuxSessions.add('claude-without-record');
    expect(manager.isSessionActivelyWorking('claude-without-record', 'topic-transfer')).toBe(false);
  });

  // ── topic-transfer drain close (topicTransferClose, 2026-10-23 incident) ────
  // The old owner closes its own copy on a fenced drain order. It is usually
  // not the lease holder, and the user has usually just written, so the lease
  // gate and recent-user-message used to refuse every remote drain close.
  it('drain close on a NON-lease-holder with a recent user message ⇒ terminates', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false, topicBinding: () => 1, recentUserMessage: () => true }));
    manager.setAwakeChecker(() => false);
    const s = await spawn('drain-close-1');
    const r = await terminateAuthority(s.id, 'topic 1 transferring to m_studio — turn boundary reached, clean close', {
      via: 'ws12-drain',
      topicTransferClose: true,
    });
    expect(r.terminated).toBe(true);
    expect(state.getSession(s.id)!.status).toBe('completed');
  });

  it('without topicTransferClose the same close is lease-refused (public path unchanged)', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const s = await spawn('drain-close-2');
    const r = await manager.terminateSession(s.id, 'topic 1 transferring to m_studio');
    expect(r).toEqual({ terminated: false, skipped: 'not-lease-holder' });
  });

  it('drain close still refuses a session with a live subagent (other keep-guards re-checked)', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false, activeSubagentCount: () => 1 }));
    manager.setAwakeChecker(() => false);
    const s = await spawn('drain-close-3');
    const r = await terminateAuthority(s.id, 'topic 1 transferring', { topicTransferClose: true });
    expect(r).toEqual({ terminated: false, skipped: 'active-subagent' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  // ── runtime-private topic-moved closeout authority (F8) ─────────────────────
  // The machine a topic moves AWAY from is by definition usually NOT the
  // serving-lease holder, so the lease gate structurally vetoed the exact
  // closeout the transfer requires (`skipped:'not-lease-holder'` ×5 → breaker
  // give-up → leftover session survived; test-as-self matrix 2026-07-02, F8).
  // The flag lifts ONLY the lease gate — protected, CAS, and every KEEP-guard
  // are re-checked and still veto. Both sides of every boundary:

  it('REPRO: a non-lease-holder reaps its own over-age idle session through the maintenance path', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const { id, blocked, authorityScopes } = await runLocalExpiredMonitorTick('local-expired-on-standby', () => {
      // Production standby posture: the coordinator makes the state tree
      // read-only, while pool participation allows only per-session writes.
      state.setSessionPoolActive(true);
      state.setReadOnly(true);
    });

    // Before the fix this remains `running` and records `not-lease-holder`:
    // the local monitor proves age + idleness, then the global lease gate
    // vetoes the machine's cleanup of its own tmux process.
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(blocked).not.toContain('not-lease-holder');
    expect(authorityScopes).toEqual(['local-age-limit']);
  });

  it('a public autonomous age-limit request on a non-holder remains lease-refused', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const s = await spawn('public-age-limit-standby');
    const r = await manager.terminateSession(s.id, 'age-limit');
    expect(r).toEqual({ terminated: false, skipped: 'not-lease-holder' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  it('the local age capability minter is runtime-private, not a callable prototype method', () => {
    const runtimeManager = manager as unknown as Record<string, unknown>;
    expect(runtimeManager.terminateLocalAgeExpiredSession).toBeUndefined();
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(manager))).not.toContain(
      'terminateLocalAgeExpiredSession',
    );
    expect(runtimeManager.terminateSessionInternal).toBeUndefined();
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(manager))).not.toContain(
      'terminateSessionInternal',
    );
  });

  it('a startup tick before ReapGuard installation cannot mint local age authority', async () => {
    manager.setAwakeChecker(() => false);
    const { id, blocked } = await runLocalExpiredMonitorTick('local-age-before-guard', () => {
      state.setSessionPoolActive(true);
      state.setReadOnly(true);
    });
    expect(state.getSession(id)!.status).toBe('running');
    expect(blocked).toContain('not-lease-holder');
    expect(mockTmuxSessions.has(state.getSession(id)!.tmuxSession)).toBe(true);
  });

  it('a pure read-only standby refuses before touching tmux or durable state', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    let beforeKill = 0;
    manager.on('beforeSessionKill', () => { beforeKill++; });
    const { id, blocked } = await runLocalExpiredMonitorTick('local-age-pure-standby', () => {
      state.setReadOnly(true); // pool-active intentionally remains false
    });
    const saved = state.getSession(id)!;
    expect(saved.status).toBe('running');
    expect(blocked).toContain('not-lease-holder');
    expect(beforeKill).toBe(0);
    expect(mockTmuxSessions.has(saved.tmuxSession)).toBe(true);
  });

  it('a pure standby with the dry-run write admission attached refuses the age check and the process survives', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    state.attachWriteAdmission(new WriteAdmission({
      thisMachineId: 'm_self', isReadOnly: () => state.readOnly, isPoolActive: () => state.sessionPoolActive,
      registry: buildWriteDomainRegistry({ machineId: 'm_self' }), dryRun: true,
      resolveTopicForSession: () => 7, disableTimers: true,
    }, { all: () => [{
      sessionKey: '7', ownerMachineId: 'm_peer', ownershipEpoch: 1, status: 'active',
      nonce: 'n-7', timestamp: 1, updatedAt: new Date(1).toISOString(),
    }] }));
    const { id, blocked } = await runLocalExpiredMonitorTick('local-age-dry-run-standby', () => {
      state.setReadOnly(true); // pool-active intentionally remains false
    });
    const saved = state.getSession(id)!;
    expect(saved.status).toBe('running');
    expect(blocked).toContain('not-lease-holder');
    expect(mockTmuxSessions.has(saved.tmuxSession)).toBe(true);
  });

  it('an ownership change between preflight and commit refuses before touching tmux', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    let beforeKill = 0;
    manager.on('beforeSessionKill', () => { beforeKill++; });
    let saveSpy: ReturnType<typeof vi.spyOn> | undefined;
    const { id, blocked } = await runLocalExpiredMonitorTick('local-age-ownership-race', () => {
      state.setSessionPoolActive(true);
      state.setReadOnly(true);
      // Preflight was admitted; model the ownership CAS changing immediately
      // before the durable transition. The write-first protocol must not kill.
      saveSpy = vi.spyOn(state, 'saveSession').mockImplementation(() => {
        throw new Error('StateManager is read-only [write-refused:not-owner]');
      });
    });
    saveSpy?.mockRestore();
    const saved = state.getSession(id)!;
    expect(saved.status).toBe('running');
    expect(blocked).toContain('local-write-refused');
    expect(beforeKill).toBe(1);
    expect(mockTmuxSessions.has(saved.tmuxSession)).toBe(true);
  });

  it('a throwing before-kill listener cannot strand a committed local cleanup', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    manager.on('beforeSessionKill', () => { throw new Error('listener exploded'); });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { id, blocked, authorityScopes } = await runLocalExpiredMonitorTick(
      'local-age-listener-throws',
      () => {
        state.setSessionPoolActive(true);
        state.setReadOnly(true);
      },
    );

    consoleSpy.mockRestore();
    const saved = state.getSession(id)!;
    expect(saved).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(mockTmuxSessions.has(saved.tmuxSession)).toBe(false);
    expect(blocked).toEqual([]);
    expect(authorityScopes).toEqual(['local-age-limit']);
  });

  it('a local tmux kill failure compensates state and emits no false reap', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    mockChildProcessControl.killError = new Error('tmux transport failure');
    const { id, blocked, authorityScopes } = await runLocalExpiredMonitorTick(
      'local-age-kill-fails',
      () => {
        state.setSessionPoolActive(true);
        state.setReadOnly(true);
      },
    );

    const saved = state.getSession(id)!;
    expect(saved.status).toBe('running');
    expect(saved.endedAt).toBeUndefined();
    expect(saved.endedReason).toBeUndefined();
    expect(mockTmuxSessions.has(saved.tmuxSession)).toBe(true);
    expect(blocked).toContain('tmux-kill-failed');
    expect(authorityScopes).toEqual([]);
  });

  // ── Age gate: one blind sample must not kill a working session ─────────────
  // 2026-09-29 02:32 PDT: the Instar 2.0 coordinator (920m old, topic 52075) was
  // age-killed as `terminal` two seconds after its last transcript write. It was
  // mid-turn right after a background watch ended: no child process, the status
  // bar matched IDLE_PROMPT_PATTERNS, and the transcript probe read a stale
  // Claude session id. Earlier ticks had seen the watch running.
  const standby = () => {
    state.setSessionPoolActive(true);
    state.setReadOnly(true);
  };
  const monitorSeam = () => manager as unknown as MonitorSeam;

  const advanceMinutes = async (minutes: number) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(Date.now() + minutes * 60_000);
      await maintenanceTick();
    } finally {
      vi.useRealTimers();
    }
  };

  it('age gate: quoted "esc to interrupt" left on an idle pane does not keep it alive ⇒ age-killed', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const quoted = 'Earlier source output: "esc to interrupt"\n> \nbypass permissions on';
    // Tick 1: real work (a live child process) while the quote sits on screen.
    const { id, authorityScopes } = await runLocalExpiredMonitorTick('age-quoted-footer', () => {
      standby();
      monitorSeam().captureMeaningfulTailMaybeAsync = async () => quoted;
      monitorSeam().captureOutputMaybeAsync = async () => quoted;
      monitorSeam().hasActiveProcessesMaybeAsync = async () => true;
    });
    expect(state.getSession(id)!.status).toBe('running');
    // The work ends; the unchanged quote stays. Inside the grace it is kept...
    monitorSeam().hasActiveProcessesMaybeAsync = async () => false;
    await advanceMinutes(5);
    expect(state.getSession(id)!.status).toBe('running');
    // ...and the quote never renews it, so past the grace it is age-killed.
    await advanceMinutes(11);
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(authorityScopes).toEqual(['local-age-limit']);
    expect(monitorSeam().ageGateLastWorkingAt.has(id)).toBe(false);
  });

  it('age gate: work memory is dropped for an ended session and kept for a running one', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const { id: ended } = await runLocalExpiredMonitorTick('age-mem-ended', () => {
      standby();
      monitorSeam().hasActiveProcessesMaybeAsync = async () => true;
    });
    const running = await spawn('age-mem-running');
    state.saveSession({
      ...state.getSession(running.id)!,
      startedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      maxDurationMinutes: 1,
    });
    await maintenanceTick();
    expect(monitorSeam().ageGateLastWorkingAt.has(ended)).toBe(true);
    expect(monitorSeam().ageGateLastWorkingAt.has(running.id)).toBe(true);

    // One session ends by a route other than the age gate.
    expect(manager.killSession(ended)).toBe(true);
    monitorSeam().hasActiveProcessesMaybeAsync = async () => false;
    await maintenanceTick();
    expect(monitorSeam().ageGateLastWorkingAt.has(ended)).toBe(false);
    // The running one keeps its grace: every probe now reads idle, still kept.
    expect(monitorSeam().ageGateLastWorkingAt.has(running.id)).toBe(true);
    expect(state.getSession(running.id)!.status).toBe('running');
  });

  it('age gate REPRO: seen working (background shell) then one quiet sample ⇒ kept; quiet past the grace ⇒ age-killed', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    // Tick 1: the coordinator's background watch is running (live child process).
    const { id, authorityScopes } = await runLocalExpiredMonitorTick('age-coordinator', () => {
      standby();
      monitorSeam().hasActiveProcessesMaybeAsync = async () => true;
    });
    expect(state.getSession(id)!.status).toBe('running');

    // Tick 2: the watch just ended — every probe reads idle for this one sample.
    monitorSeam().hasActiveProcessesMaybeAsync = async () => false;
    await maintenanceTick();
    expect(state.getSession(id)!.status).toBe('running');
    expect(authorityScopes).toEqual([]);

    // Genuinely stale: nothing seen working for longer than the grace window.
    await advanceMinutes(11);
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(authorityScopes).toEqual(['local-age-limit']);
  });

  // ── Age gate round 2 (2026-09-30 01:28 → 01:52Z, topic 52075) ─────────────
  // 01:28 the coordinator was deferred (procs=true: a backgrounded command ran
  // until 01:38). 01:52 it was idle with nothing running and age-killed with
  // `midWork:false`, so the resume queue skipped it (`insufficient-evidence`)
  // although its worktree held uncommitted work the idle reaper would have
  // recorded. The age kill now collects that evidence too.
  const reapedEvents = () => {
    type Reaped = { midWork?: boolean; workEvidence?: string[]; disposition?: string; seenWorkingPastAgeLimit?: boolean };
    const events: Reaped[] = [];
    manager.on('sessionReaped', (e: Reaped) => { events.push(e); });
    return events;
  };
  // Topic sessions record the agent home as their cwd; the probe reads it.
  const withCwd = (name: string) => {
    const s = state.listSessions({ status: 'running' }).find((x) => x.name === name)!;
    state.saveSession({ ...s, cwd: tmpDir });
  };
  const topicBoundGuard = (over: Partial<ReapGuardDeps> = {}) =>
    guardWith({ hasActiveProcesses: () => false, topicBinding: () => 52075, ...over });

  it('age gate R2 REPRO: live shell classifies as working on every sample; later idle kill carries the dirty worktree ⇒ resume-eligible', async () => {
    manager.setReapGuard(topicBoundGuard());
    manager.setAwakeChecker(() => false);
    manager.setWorktreeDirtyCheck(() => true);
    const events = reapedEvents();
    // 01:28 — a live tool shell under the session.
    const { id } = await runLocalExpiredMonitorTick('age-r2-coordinator', () => {
      withCwd('age-r2-coordinator');
      standby();
      monitorSeam().hasActiveProcessesMaybeAsync = async () => true;
    });
    expect(state.getSession(id)!.status).toBe('running');
    // The same signals classify the same way on a later sample (no flip).
    await advanceMinutes(20);
    expect(state.getSession(id)!.status).toBe('running');
    // 01:52 — the shell has ended and nothing has run for over ten minutes
    // (advanceMinutes is measured from real time, so 34 = 14 after the last sample).
    monitorSeam().hasActiveProcessesMaybeAsync = async () => false;
    await advanceMinutes(34);
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(events).toHaveLength(1);
    expect(events[0].midWork).toBe(true);
    expect(events[0].workEvidence).toContain('uncommitted-worktree-work');
    // A live child process defers the kill but is not confirmed work (it may be
    // an idle MCP server), so it does not reset the resume queue's loop brake.
    expect(events[0].seenWorkingPastAgeLimit).toBeUndefined();
    const { classifyEligibility } = await import('../../src/monitoring/ResumeQueue.js');
    expect(classifyEligibility({
      sessionName: 'age-r2-coordinator', tmuxSession: 'x', topicId: 52075, cwd: tmpDir,
      reason: 'age-limit', disposition: 'terminal', origin: 'autonomous',
      workEvidence: events[0].workEvidence ?? [],
    }, { includeOperatorKills: false })).toEqual({ eligible: true });
  });

  it('age gate R2: a stale topic-bound session (clean worktree, no work) is still reaped and not revived', async () => {
    manager.setReapGuard(topicBoundGuard());
    manager.setAwakeChecker(() => false);
    manager.setWorktreeDirtyCheck(() => false);
    const events = reapedEvents();
    const { id } = await runLocalExpiredMonitorTick('age-r2-stale', () => { withCwd('age-r2-stale'); standby(); });
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(events[0].midWork).toBe(false);
    expect(events[0].seenWorkingPastAgeLimit).toBeUndefined();
    const { classifyEligibility } = await import('../../src/monitoring/ResumeQueue.js');
    expect(classifyEligibility({
      sessionName: 'age-r2-stale', tmuxSession: 'x', topicId: 52075, cwd: tmpDir,
      reason: 'age-limit', disposition: 'terminal', origin: 'autonomous',
      workEvidence: events[0].workEvidence ?? [],
    }, { includeOperatorKills: false })).toEqual({ eligible: false, why: 'insufficient-evidence' });
  });

  // ── Age gate round 3 (2026-09-30 18:14Z, topic 52075) ────────────────────
  // Two idle-reap revivals, then the revived coordinator worked for five hours
  // (transcript writes past its age limit), went quiet, and was age-killed with
  // uncommitted work. The resume queue refused it with resurrection-cap. Only a
  // transcript write past the limit is confirmed work and restarts the ledger;
  // uncertain samples (Astra round 1) defer the kill but never earn the reset.
  const replayCapAfterTwoRevivals = async (reaped: { seenWorkingPastAgeLimit?: boolean }) => {
    const { ResumeQueue } = await import('../../src/monitoring/ResumeQueue.js');
    const q = new ResumeQueue({ stateDir: tmpDir }, { dryRun: false, maxResurrections: 2 });
    q.start();
    try {
      const candidate = {
        sessionName: 'coord', tmuxSession: 'tmux-coord', topicId: 52075, cwd: tmpDir,
        reason: 'age-limit', disposition: 'terminal' as const, origin: 'autonomous' as const,
        workEvidence: ['uncommitted-worktree-work'],
      };
      for (let i = 0; i < 2; i++) {
        const enqueued = q.considerEnqueue(candidate);
        expect(enqueued.enqueued).toBe(true);
        q.transition(enqueued.entry!.id, 'respawned');
        q.recordResumeSuccess('topic:52075');
      }
      const result = q.considerEnqueue({ ...candidate, ...reaped });
      return { flag: reaped.seenWorkingPastAgeLimit, enqueued: result.enqueued, why: result.why };
    } finally { q.stop(); }
  };

  it('age gate R3 REPRO: a transcript written past the age limit flags the kill ⇒ revived despite two earlier revivals', async () => {
    manager.setReapGuard(topicBoundGuard());
    manager.setAwakeChecker(() => false);
    manager.setWorktreeDirtyCheck(() => true);
    const events = reapedEvents();
    const { id } = await runLocalExpiredMonitorTick('age-r3-coordinator', () => {
      withCwd('age-r3-coordinator');
      standby();
      monitorSeam().isTranscriptRecentlyActive = () => true;
    });
    expect(state.getSession(id)!.status).toBe('running');
    monitorSeam().isTranscriptRecentlyActive = () => false;
    await advanceMinutes(11);
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(events).toHaveLength(1);
    expect(events[0].seenWorkingPastAgeLimit).toBe(true);
    expect(monitorSeam().ageGateConfirmedWorkPastLimit.has(id)).toBe(false);
    expect(await replayCapAfterTwoRevivals(events[0])).toEqual({ flag: true, enqueued: true, why: undefined });
  });

  it.each([null, '', 'process-probe-error', 'idle-child-process'])('age gate R3: an uncertain sample (%j) defers the kill but does not clear the cap', async (sample) => {
    manager.setReapGuard(topicBoundGuard());
    manager.setAwakeChecker(() => false);
    manager.setWorktreeDirtyCheck(() => true);
    const events = reapedEvents();
    const { id } = await runLocalExpiredMonitorTick('age-r3-uncertain', () => {
      withCwd('age-r3-uncertain');
      standby();
      if (sample === 'process-probe-error') {
        monitorSeam().hasActiveProcessesMaybeAsync = async () => {
          const cp = await import('node:child_process');
          vi.mocked(cp.execFileSync).mockImplementationOnce(() => { throw new Error('injected process-probe timeout'); });
          return manager.hasActiveProcesses('age-r3-uncertain');
        };
      } else if (sample === 'idle-child-process') {
        monitorSeam().hasActiveProcessesMaybeAsync = async () => true;
      } else {
        monitorSeam().captureMeaningfulTailMaybeAsync = async () => sample;
      }
    });
    expect(state.getSession(id)!.status).toBe('running');
    monitorSeam().captureMeaningfulTailMaybeAsync = async () => 'bypass permissions on';
    monitorSeam().hasActiveProcessesMaybeAsync = async () => false;
    await advanceMinutes(11);
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(events).toHaveLength(1);
    expect(await replayCapAfterTwoRevivals(events[0])).toEqual({ flag: undefined, enqueued: false, why: 'resurrection-cap' });
  });

  it('age gate R2: a failing dirty-worktree probe omits the signal and never blocks the kill', async () => {
    manager.setReapGuard(topicBoundGuard());
    manager.setAwakeChecker(() => false);
    manager.setWorktreeDirtyCheck(() => { throw new Error('git timed out'); });
    const events = reapedEvents();
    const { id } = await runLocalExpiredMonitorTick('age-r2-probe-fails', () => { withCwd('age-r2-probe-fails'); standby(); });
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
    expect(events[0].workEvidence ?? []).not.toContain('uncommitted-worktree-work');
  });

  // The REAL production dependency (structuralLongWorkActive, wired as
  // buildOrAutonomousActive in server.ts) over run files whose mtime is 31
  // minutes old — past the old freshness cut-off that killed an active run.
  const writeRunFile = (topic: number, fields: { active: boolean; startedMinutesAgo: number; durationSeconds: number }) => {
    const dir = path.join(tmpDir, 'autonomous');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${topic}.local.md`);
    fs.writeFileSync(file, `---\nactive: ${fields.active}\nreport_topic: ${topic}\nstarted_at: "${new Date(Date.now() - fields.startedMinutesAgo * 60_000).toISOString()}"\nduration_seconds: ${fields.durationSeconds}\ngoal_mode: "native"\ngoal: "Finish the work"\n---\n`);
    const old = new Date(Date.now() - 31 * 60_000);
    fs.utimesSync(file, old, old);
  };
  const productionRunGuard = async (topic: number) => {
    const { structuralLongWorkActive } = await import('../../src/core/AutonomousSessions.js');
    return topicBoundGuard({
      topicBinding: () => topic,
      buildOrAutonomousActive: (t) => structuralLongWorkActive(tmpDir, t),
    });
  };

  it('age gate R2: an active run with time left keeps an over-age idle session although its file is 31 minutes old', async () => {
    writeRunFile(52075, { active: true, startedMinutesAgo: 60, durationSeconds: 4 * 3600 });
    manager.setReapGuard(await productionRunGuard(52075));
    manager.setAwakeChecker(() => false);
    manager.setPressureTierProvider(() => 'normal');
    const { id, authorityScopes } = await runLocalExpiredMonitorTick('age-r2-goal', standby);
    expect(state.getSession(id)!.status).toBe('running');
    expect(authorityScopes).toEqual([]);
  });

  it('age gate R2: an inactive run on a neighbouring topic does not keep the session ⇒ age-killed', async () => {
    writeRunFile(52075, { active: true, startedMinutesAgo: 60, durationSeconds: 4 * 3600 });
    writeRunFile(52076, { active: false, startedMinutesAgo: 60, durationSeconds: 4 * 3600 });
    manager.setReapGuard(await productionRunGuard(52076));
    manager.setAwakeChecker(() => false);
    manager.setPressureTierProvider(() => 'normal');
    const { id } = await runLocalExpiredMonitorTick('age-r2-goal-inactive', standby);
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
  });

  it('age gate R2: an expired run on a neighbouring topic does not keep the session ⇒ age-killed', async () => {
    writeRunFile(52075, { active: true, startedMinutesAgo: 60, durationSeconds: 4 * 3600 });
    writeRunFile(52077, { active: true, startedMinutesAgo: 5 * 60, durationSeconds: 4 * 3600 });
    manager.setReapGuard(await productionRunGuard(52077));
    manager.setAwakeChecker(() => false);
    manager.setPressureTierProvider(() => 'normal');
    const { id } = await runLocalExpiredMonitorTick('age-r2-goal-expired', standby);
    expect(state.getSession(id)).toMatchObject({ status: 'killed', endedReason: 'age-limit' });
  });

  it('age gate R2: server.ts wires the real run reader as the KEEP guard dependency', () => {
    const server = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
    expect(server).toMatch(/buildOrAutonomousActive: \(topicId\) => structuralLongWorkActive\(config\.stateDir, topicId\)/);
  });

  it('an arbitrary public origin label is normalized to autonomous authority', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const s = await spawn('forged-origin-on-standby');
    const r = await manager.terminateSession(s.id, 'age-limit', {
      origin: 'anything',
    } as Parameters<SessionManager['terminateSession']>[2] & { origin: string });

    expect(r).toEqual({ terminated: false, skipped: 'not-lease-holder' });
    expect(state.getSession(s.id)!.status).toBe('running');
    expect(mockTmuxSessions.has(s.tmuxSession)).toBe(true);
  });

  it.each([
    { option: 'knownDead', expected: 'recent-user-message', deps: { topicBinding: () => 1, recentUserMessage: () => true, hasActiveProcesses: () => false } },
    { option: 'bypassRecoveryFlag', expected: 'recovery-in-flight', deps: { isRecoveryActive: () => true, hasActiveProcesses: () => false } },
    { option: 'bypassActiveProcessKeep', expected: 'active-process', deps: {} },
    { option: 'bypassRecentUserMessageForConfirmedMove', expected: 'recent-user-message', deps: { topicBinding: () => 1, recentUserMessage: () => true, hasActiveProcesses: () => false } },
  ])('public callers cannot forge the $option guard bypass', async ({ option, expected, deps }) => {
    manager.setReapGuard(guardWith(deps));
    const s = await spawn(`forged-${option}`);
    const r = await manager.terminateSession(s.id, 'forged-public-bypass', {
      [option]: true,
    } as Parameters<SessionManager['terminateSession']>[2] & Record<string, boolean>);
    expect(r).toEqual({ terminated: false, skipped: expected });
    expect(state.getSession(s.id)!.status).toBe('running');
    expect(mockTmuxSessions.has(s.tmuxSession)).toBe(true);
  });

  it('a trusted operator kill reports tmux failure without changing state or emitting success', async () => {
    const s = await spawn('operator-kill-fails');
    mockChildProcessControl.killError = new Error('tmux transport failure');
    let reaped = 0;
    manager.on('sessionReaped', () => { reaped++; });
    const r = await terminateAuthority(s.id, 'operator-kill', {
      origin: 'operator',
      finalStatus: 'killed',
    });
    expect(r).toEqual({ terminated: false, skipped: 'tmux-kill-failed' });
    expect(state.getSession(s.id)!.status).toBe('running');
    expect(mockTmuxSessions.has(s.tmuxSession)).toBe(true);
    expect(reaped).toBe(0);
  });

  it.each([
    ['no current target', { terminated: true }, 'killed'],
    ['error connecting to /tmp/fixture/default (No such file or directory)', { terminated: true }, 'killed'],
    ['error connecting to /tmp/fixture/default (Permission denied)', { terminated: false, skipped: 'tmux-kill-failed' }, 'running'],
  ])('a kill that tmux answers with %j leaves the session as tmux says it is', async (stderr, expected, status) => {
    const s = await spawn('operator-kill-already-gone');
    mockChildProcessControl.killError = Object.assign(new Error(`Command failed: tmux kill-session\n${stderr}\n`), { status: 1, stderr: `${stderr}\n` });
    const r = await terminateAuthority(s.id, 'operator-kill', { origin: 'operator', finalStatus: 'killed' });
    expect(r).toEqual(expected);
    expect(state.getSession(s.id)!.status).toBe(status);
  });

  it('the synchronous tmux kill timeout is enforced with SIGKILL', async () => {
    const s = await spawn('bounded-sync-kill');
    const r = await terminateAuthority(s.id, 'operator-kill', {
      origin: 'operator',
      finalStatus: 'killed',
    });
    expect(r).toEqual({ terminated: true });
    expect(mockChildProcessControl.lastKillOptions).toMatchObject({
      timeout: 9000,
      killSignal: 'SIGKILL',
    });
  });

  it('a trusted operator kill fails closed when a listener revokes write admission before commit', async () => {
    const s = await spawn('operator-write-race');
    manager.on('beforeSessionKill', () => { state.setReadOnly(true); });
    const r = await terminateAuthority(s.id, 'operator-kill', {
      origin: 'operator',
      finalStatus: 'killed',
    });
    expect(r).toEqual({ terminated: false, skipped: 'local-write-refused' });
    expect(state.getSession(s.id)).toMatchObject({ status: 'running' });
    expect(mockTmuxSessions.has(s.tmuxSession)).toBe(true);
  });

  it('listener-side admission loss wins before a simultaneous tmux transport failure', async () => {
    const s = await spawn('operator-write-and-kill-race');
    mockChildProcessControl.killError = new Error('tmux transport failure');
    manager.on('beforeSessionKill', () => { state.setReadOnly(true); });
    const r = await terminateAuthority(s.id, 'operator-kill', {
      origin: 'operator',
      finalStatus: 'killed',
    });
    expect(r).toEqual({ terminated: false, skipped: 'local-write-refused' });
    expect(state.getSession(s.id)).toMatchObject({ status: 'running' });
    expect(mockTmuxSessions.has(s.tmuxSession)).toBe(true);
  });

  it('post-kill listener failures cannot suppress success or the reap audit event', async () => {
    const s = await spawn('operator-post-kill-listener-throws');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const observed: string[] = [];
    manager.on('sessionComplete', () => { throw new Error('first completion listener exploded'); });
    manager.on('sessionComplete', () => { observed.push('completion'); });
    manager.on('sessionReaped', () => { throw new Error('first reap listener exploded'); });
    manager.on('sessionReaped', () => { observed.push('reap'); });

    const r = await terminateAuthority(s.id, 'operator-kill', {
      origin: 'operator',
      finalStatus: 'killed',
    });

    consoleSpy.mockRestore();
    expect(r).toEqual({ terminated: true });
    expect(state.getSession(s.id)).toMatchObject({ status: 'killed', endedReason: 'operator-kill' });
    expect(mockTmuxSessions.has(s.tmuxSession)).toBe(false);
    expect(observed).toEqual(['completion', 'reap']);
  });

  it.each([
    {
      label: 'recent user message',
      expected: 'recent-user-message',
      deps: { topicBinding: () => 1, recentUserMessage: () => true },
    },
    {
      label: 'open commitment',
      expected: 'open-commitment',
      deps: {
        topicBinding: () => 1,
        recentUserMessage: (_topicId: number, withinMs: number) => withinMs > 30 * 60_000,
        activeCommitmentForTopic: () => true,
      },
    },
    {
      label: 'in-flight structural work',
      expected: 'structural-long-work',
      deps: { topicBinding: () => 1, buildOrAutonomousActive: () => true },
    },
    {
      label: 'recovery in flight',
      expected: 'recovery-in-flight',
      deps: { isRecoveryActive: () => true },
    },
  ])('the local age capability does not bypass $label', async ({ expected, deps }) => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false, ...deps }));
    manager.setAwakeChecker(() => false);
    const { id, blocked } = await runLocalExpiredMonitorTick(`local-age-kept-${expected}`);
    expect(state.getSession(id)!.status).toBe('running');
    expect(blocked).toContain(expected);
  });

  it('the protected-session floor still vetoes local standby age cleanup', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const protectedSession = {
      id: 'protected-local-age', name: 'protected-local-age', status: 'running' as const,
      tmuxSession: 'my-project-server',
      startedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      maxDurationMinutes: 1,
      prompt: 'p',
    };
    state.saveSession(protectedSession);
    const seam = manager as unknown as MonitorSeam;
    seam.isSessionAliveAsync = async () => true;
    seam.recordBuildContextMaybeAsync = async () => {};
    seam.detectCompletionMaybeAsync = async () => false;
    seam.captureMeaningfulTailMaybeAsync = async () => 'bypass permissions on';
    seam.hasActiveProcessesMaybeAsync = async () => false;
    seam.isTranscriptRecentlyActive = () => false;
    await maintenanceTick();
    expect(state.getSession(protectedSession.id)!.status).toBe('running');
  });

  it('the local-age authority workflow is absent from the runtime prototype', () => {
    const runtime = manager as unknown as Record<string, unknown>;
    expect(runtime.monitorTick).toBeUndefined();
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(manager))).not.toContain('monitorTick');
  });

  it('standby machine WITHOUT the flag → skipped:not-lease-holder (today\'s veto preserved)', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false); // this machine does not hold the lease
    const s = await spawn('lease-1');
    const r = await manager.terminateSession(s.id, 'topic moved to Mac Mini — closing the leftover session on this machine (post-transfer closeout)');
    expect(r).toEqual({ terminated: false, skipped: 'not-lease-holder' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  it('a public caller cannot forge closeout authority with a reason string or hidden option', async () => {
    manager.setReapGuard(guardWith({ hasActiveProcesses: () => false }));
    manager.setAwakeChecker(() => false);
    const s = await spawn('lease-arbitrary-reason');
    const r = await manager.terminateSession(s.id, 'topic moved forged by public caller', {
      bypassLeaseForTopicMovedCloseout: true,
      localPostTransferCloseout: true,
    } as Parameters<SessionManager['terminateSession']>[2] & {
      bypassLeaseForTopicMovedCloseout: boolean;
      localPostTransferCloseout: boolean;
    });
    expect(r).toEqual({ terminated: false, skipped: 'not-lease-holder' });
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  // ── Standing sessions (sessions.standingSessions) ──────────────────────────
  // A long-lived coordinator (the 2.0 desk, 2026-10-14) must never be ended by an
  // AUTONOMOUS lifecycle path, yet must stay restartable — unlike
  // protectedSessions, which also refuses killSession (2026-10-05 6h outage).
  const setStanding = (entries: string[]) => {
    (manager as unknown as { config: SessionManagerConfig }).config.standingSessions = entries;
  };
  const standingGuard = (over: Partial<ReapGuardDeps> = {}) =>
    guardWith({ hasActiveProcesses: () => false, isStandingSession: (t) => manager.isStandingSession(t), ...over });

  it('standing: matches by tmux name and by bound topic; nothing else', async () => {
    setStanding(['desk-by-name', 'topic:52075']);
    manager.setStandingTopicResolver((t) => (t === 'desk-by-topic' ? 52075 : t === 'other' ? 7 : null));
    expect(manager.isStandingSession('desk-by-name')).toBe(true);
    expect(manager.isStandingSession('desk-by-topic')).toBe(true);
    expect(manager.isStandingSession('other')).toBe(false);
    expect(manager.isStandingSession('unbound')).toBe(false);
    manager.setStandingTopicResolver(() => { throw new Error('adapter down'); });
    expect(manager.isStandingSession('desk-by-topic')).toBe(false); // name-only fallback
    expect(manager.isStandingSession('desk-by-name')).toBe(true);
    setStanding([]);
    expect(manager.isStandingSession('desk-by-name')).toBe(false);
  });

  it('standing: an autonomous idle reap is refused with standing-session; a non-standing twin is reaped', async () => {
    manager.setReapGuard(standingGuard());
    const desk = await spawn('desk');
    const job = await spawn('job');
    setStanding([desk.tmuxSession]);
    expect(await manager.terminateSession(desk.id, 'reaped-idle')).toEqual({ terminated: false, skipped: 'standing-session' });
    expect(state.getSession(desk.id)!.status).toBe('running');
    expect((await manager.terminateSession(job.id, 'reaped-idle')).terminated).toBe(true);
  });

  it('standing: sentinel-complete is refused too (never treated as job-complete)', async () => {
    manager.setReapGuard(standingGuard());
    const desk = await spawn('desk-sc');
    setStanding([desk.tmuxSession]);
    expect(await manager.terminateSession(desk.id, 'sentinel-complete')).toEqual({ terminated: false, skipped: 'standing-session' });
  });

  it('standing: stays restartable — killSession and an operator close still end it', async () => {
    manager.setReapGuard(standingGuard());
    const a = await spawn('desk-kill');
    const b = await spawn('desk-op');
    setStanding([a.tmuxSession, b.tmuxSession]);
    expect(manager.killSession(a.id)).toBe(true);
    expect(state.getSession(a.id)!.status).not.toBe('running');
    const r = await terminateAuthority(b.id, 'operator close', { origin: 'operator' });
    expect(r.terminated).toBe(true);
  });

  it('standing: trusted duplicate-removing closes lift ONLY standing-session; a public "topic moved" reason does not', async () => {
    manager.setReapGuard(standingGuard());
    const pub = await spawn('desk-moved-public');
    const reaper = await spawn('desk-moved-reaper');
    const drain = await spawn('desk-moved-drain');
    setStanding([pub.tmuxSession, reaper.tmuxSession, drain.tmuxSession]);
    // A reason string is not authority: the public method cannot lift the keep.
    expect(await manager.terminateSession(pub.id, 'topic moved to mini — closing the leftover')).toEqual({ terminated: false, skipped: 'standing-session' });
    expect((await terminateAuthority(reaper.id, 'topic moved to mini — closing the leftover session on this machine (post-transfer closeout)', { localPostTransferCloseout: true })).terminated).toBe(true);
    // The topic-transfer drain's real reason string.
    expect((await terminateAuthority(drain.id, 'topic 52075 transferring to mini — turn boundary reached, clean close', { topicTransferClose: true, via: 'ws12-drain' })).terminated).toBe(true);
    manager.setReapGuard(standingGuard({ hasActiveProcesses: () => true }));
    const busy = await spawn('desk-moved-busy');
    setStanding([busy.tmuxSession]);
    expect(await terminateAuthority(busy.id, 'topic 52075 transferring to mini — turn boundary reached, clean close', { topicTransferClose: true })).toEqual({ terminated: false, skipped: 'active-process' });
  });

  it('standing: the recovery engine kill-to-respawn is allowed (restartable); a public recovery-bounce claim is not', async () => {
    manager.setReapGuard(standingGuard());
    const a = await spawn('desk-recovery');
    const b = await spawn('desk-recovery-public');
    setStanding([a.tmuxSession, b.tmuxSession]);
    expect((await terminateAuthority(a.id, 'session-recovery', { disposition: 'recovery-bounce', finalStatus: 'killed', bypassRecoveryFlag: true })).terminated).toBe(true);
    expect(await manager.terminateSession(b.id, 'session-recovery', { disposition: 'recovery-bounce' })).toEqual({ terminated: false, skipped: 'standing-session' });
  });

  it('standing: the age-limit monitor path leaves an over-age idle standing session running', async () => {
    manager.setReapGuard(standingGuard());
    setStanding(['topic:99']);
    manager.setStandingTopicResolver(() => 99); // every session here is bound to the standing topic
    const { id, blocked } = await runLocalExpiredMonitorTick('standing-over-age');
    expect(state.getSession(id)!.status).toBe('running');
    expect(blocked).toEqual([]); // skipped before any terminate attempt, so no reap-log churn
  });

  it('standing: a completion pattern does not close a live standing session', async () => {
    const s = await spawn('desk-complete');
    setStanding([s.tmuxSession]);
    const seam = manager as unknown as MonitorSeam;
    seam.isSessionAliveAsync = async () => true;
    seam.recordBuildContextMaybeAsync = async () => {};
    seam.detectCompletionMaybeAsync = async () => true; // pane shows a completion pattern
    seam.captureMeaningfulTailMaybeAsync = async () => 'working';
    seam.hasActiveProcessesMaybeAsync = async () => true;
    seam.isTranscriptRecentlyActive = () => true;
    seam.captureOutputMaybeAsync = async () => '';
    await maintenanceTick();
    expect(state.getSession(s.id)!.status).toBe('running');
  });

  // ── The session of a project that is still going (S1879) ───────────────────
  const projectGuard = () => guardWith({
    hasActiveProcesses: () => false,
    isStandingSession: (t) => manager.isListedStandingSession(t),
    isActiveProjectSession: (t) => manager.isActiveProjectSession(t),
  });

  it('project: kept by every ordinary end; only the reaper short of memory lifts it, never for a listed session', async () => {
    let going = new Set([73]);
    manager.setReapGuard(projectGuard());
    manager.setStandingTopicResolver((t) => (t.includes('proj') ? 73 : t.includes('elsewhere') ? 74 : null));
    manager.setActiveProjectTopics((topic) => going.has(topic));
    const a = await spawn('proj-a');
    const other = await spawn('elsewhere');
    expect(manager.isStandingSession(a.tmuxSession)).toBe(true);
    expect(await manager.terminateSession(a.id, 'age-limit')).toEqual({ terminated: false, skipped: 'active-project' });
    expect((await manager.terminateSession(other.id, 'reaped-idle')).terminated).toBe(true); // no project: no new protection
    setStanding([a.tmuxSession]);
    expect(await terminateAuthority(a.id, 'reaped-idle', { bypassActiveProjectKeep: true })).toEqual({ terminated: false, skipped: 'standing-session' });
    setStanding([]);
    expect((await terminateAuthority(a.id, 'reaped-idle', { bypassActiveProjectKeep: true })).terminated).toBe(true);
    // The pause between the judgment and the end wins: the authority asks again.
    const b = await spawn('proj-b');
    expect(await manager.terminateSession(b.id, 'reaped-idle')).toEqual({ terminated: false, skipped: 'active-project' });
    going = new Set();
    expect((await manager.terminateSession(b.id, 'reaped-idle')).terminated).toBe(true);
  });

  it('project: a topic that moved to another machine still closes the leftover copy here', async () => {
    manager.setReapGuard(projectGuard());
    manager.setStandingTopicResolver(() => 73);
    manager.setActiveProjectTopics(() => true);
    const s = await spawn('proj-moved');
    expect((await terminateAuthority(s.id, 'topic moved', { localPostTransferCloseout: true })).terminated).toBe(true);
  });
});
