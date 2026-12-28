// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * CMT-2537: delivering a message into a session used to run `/bin/sleep`
 * synchronously on the server thread (0.5 s after a Claude paste, 1.5 s after a
 * Codex paste, 0.3 s between Codex's two Enters, 0.15 s in the last recovery
 * rung): ~516 s of frozen event loop a day. The waits are now awaited timers,
 * and a per-pane sequencer keeps the old guarantee the synchronous sleep gave
 * for free: a second inject into the same pane cannot paste before the first
 * one's Enter has landed.
 *
 * A real SessionManager drives a mocked node:child_process that records every
 * call in order, under fake timers.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const calls: string[][] = [];
const frameworks = new Map<string, string>();
const failPasteFor = new Set<string>();
const deadSessions = new Set<string>();
/** tmux session name → its tmux session id ($N), for the delayed-Enter targeting test. */
const sessionIds = new Map<string, string>();
/** What a pane shows; a function, so that a menu can open between two looks. Without an entry: our text left in the box. */
const panes = new Map<string, () => string>();
const DRAFT_LEFT = ['──────────', '❯ [telegram:1] 1. Yes, first message', '  2. No, not this one', '──────────', '  bypass permissions on'].join('\n');

vi.mock('node:child_process', async () => {
  const actual = await vi.importActual<typeof import('node:child_process')>('node:child_process');
  const handle = (file: string, args: string[] = []): string => {
    calls.push([file, ...args]);
    if (args[0] === 'show-environment') {
      const target = String(args[2] ?? '').replace(/^=/, '').replace(/:$/, '');
      const fw = frameworks.get(target);
      if (!fw) throw new Error('unknown variable: INSTAR_FRAMEWORK');
      return `INSTAR_FRAMEWORK=${fw}\n`;
    }
    if (args[0] === 'display-message' && args[4] === '#{session_id}') {
      const target = String(args[3] ?? '').replace(/^=/, '').replace(/:$/, '');
      return sessionIds.get(target) ?? '';
    }
    if (args[0] === 'capture-pane') {
      const pane = panes.get(String(args[2] ?? '').replace(/^=/, '').replace(/:$/, ''));
      return pane ? pane() : DRAFT_LEFT;
    }
    if (args[0] === 'has-session') {
      const target = String(args[2] ?? '').replace(/^=/, '');
      if (deadSessions.has(target)) throw new Error(`can't find session: ${target}`);
    }
    if (args[0] === 'send-keys') {
      const target = String(args[2] ?? '').replace(/^=/, '').replace(/:$/, '');
      if (failPasteFor.has(target)) throw new Error(`can't find session: ${target}`);
    }
    return '';
  };
  return {
    ...actual,
    execFileSync: vi.fn().mockImplementation((file: string, args?: string[]) => handle(file, args)),
    execFile: vi.fn().mockImplementation(
      (file: string, args: string[], opts: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
        if (typeof opts === 'function') cb = opts as typeof cb;
        try { const out = handle(file, args); cb?.(null, { stdout: out }); } catch (e) { cb?.(e as Error, { stdout: '' }); }
      },
    ),
  };
});

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import { buildLiteralSendArgs } from '../../src/core/tmuxLiteralSend.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { createMessageDeliveryTmuxOps } from '../../src/messaging/messageDeliveryTmuxOps.js';

const TMUX = '/usr/bin/tmux';
const FIRST = '[telegram:1] first message\nwith a second line';
const SECOND = '[telegram:1] second message\nalso two lines';

/** Keystrokes only, as compact labels: paste(<text>) / Enter / C-m. */
function keys(session?: string): string[] {
  const out: string[] = [];
  for (const c of calls) {
    if (c[0] !== TMUX || c[1] !== 'send-keys') continue;
    const target = c[3];
    if (session && target !== `=${session}:`) continue;
    const last = c[c.length - 1];
    if (last === '\x1b[200~' || last === '\x1b[201~') continue;
    if (c.includes('-l')) out.push(`${session ? '' : `${target} `}paste(${last.split('\n')[0]})`);
    else out.push(`${session ? '' : `${target} `}${last}`);
  }
  return out;
}

describe('session injection submits on awaited timers, one writer per pane (CMT-2537)', () => {
  let tmpDir: string;
  let manager: SessionManager;

  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    frameworks.clear();
    failPasteFor.clear();
    deadSessions.clear();
    sessionIds.clear();
    panes.clear();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-async-submit-'));
    const state = new StateManager(path.join(tmpDir, 'state'));
    const config: SessionManagerConfig = {
      tmuxPath: TMUX,
      claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir,
      maxSessions: 3,
      protectedSessions: [],
      completionPatterns: [],
    };
    manager = new SessionManager(config, state);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/session-inject-async-submit.test.ts' });
  });

  it('two concurrent injects into one Claude pane stay ordered: paste, Enter, paste, Enter', async () => {
    frameworks.set('claude-a', 'claude-code');
    expect(manager.sendInput('claude-a', FIRST)).toBe(true);
    expect(manager.sendInput('claude-a', SECOND)).toBe(true);

    // The second paste must not reach the pane before the first message's Enter.
    expect(keys('claude-a')).toEqual(['paste([telegram:1] first message)']);
    // Claude Code gets 1000 ms after paste-end before its single Enter (#3903).
    await vi.advanceTimersByTimeAsync(999);
    expect(keys('claude-a')).toEqual(['paste([telegram:1] first message)']);
    await vi.advanceTimersByTimeAsync(1);
    expect(keys('claude-a')).toEqual([
      'paste([telegram:1] first message)', 'Enter',
      'paste([telegram:1] second message)',
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys('claude-a')).toEqual([
      'paste([telegram:1] first message)', 'Enter',
      'paste([telegram:1] second message)', 'Enter',
    ]);
  });

  it('two concurrent injects into one Codex pane stay ordered through both double Enters', async () => {
    frameworks.set('codex-a', 'codex-cli');
    expect(manager.sendInput('codex-a', FIRST)).toBe(true);
    expect(manager.sendInput('codex-a', SECOND)).toBe(true);
    await vi.advanceTimersByTimeAsync(1500);
    expect(keys('codex-a')).toEqual(['paste([telegram:1] first message)', 'Enter']);
    await vi.advanceTimersByTimeAsync(300);
    expect(keys('codex-a')).toEqual([
      'paste([telegram:1] first message)', 'Enter', 'Enter',
      'paste([telegram:1] second message)',
    ]);
    await vi.advanceTimersByTimeAsync(1800);
    expect(keys('codex-a')).toEqual([
      'paste([telegram:1] first message)', 'Enter', 'Enter',
      'paste([telegram:1] second message)', 'Enter', 'Enter',
    ]);
  });

  it('different panes do not wait on each other', () => {
    frameworks.set('claude-a', 'claude-code');
    frameworks.set('claude-b', 'claude-code');
    manager.sendInput('claude-a', FIRST);
    manager.sendInput('claude-b', SECOND);
    expect(keys()).toEqual([
      '=claude-a: paste([telegram:1] first message)',
      '=claude-b: paste([telegram:1] second message)',
    ]);
  });

  it('the thread is free during the wait: other timers run before the Enter', async () => {
    frameworks.set('codex-a', 'codex-cli');
    const seen: string[] = [];
    manager.sendInput('codex-a', FIRST);
    setTimeout(() => seen.push(`timer saw ${keys('codex-a').length} keystrokes`), 10);
    await vi.advanceTimersByTimeAsync(10);
    expect(seen).toEqual(['timer saw 1 keystrokes']);
  });

  it('no injection path runs a synchronous /bin/sleep', async () => {
    frameworks.set('claude-a', 'claude-code');
    frameworks.set('codex-a', 'codex-cli');
    manager.sendInput('claude-a', FIRST);
    manager.sendInput('claude-a', 'single line message for claude');
    manager.sendInput('codex-a', FIRST);
    manager.sendInput('codex-a', 'single line message for codex');
    await vi.advanceTimersByTimeAsync(10_000);
    vi.spyOn(manager, 'isSessionAlive').mockReturnValue(true);
    expect(manager.injectInternalControlCommand('codex-a', 'codex-a', '/compact')).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    // The last recovery rung: Enter, an awaited 150 ms gap, Enter.
    expect(manager.fireStuckInputRecovery('claude-a', 3)).toEqual({ status: 'attempted' });
    await vi.advanceTimersByTimeAsync(150);
    expect(keys('claude-a').slice(-2)).toEqual(['Enter', 'Enter']);
    expect(calls.filter((c) => c[0] === '/bin/sleep')).toEqual([]);

    const src = fs.readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src/core/SessionManager.ts'), 'utf8');
    expect(src).not.toContain("'/bin/sleep'");
  });

  it('a recovery keypress waits out an in-flight submit instead of splitting it', async () => {
    frameworks.set('claude-a', 'claude-code');
    manager.sendInput('claude-a', FIRST);
    expect(manager.fireStuckInputRecovery('claude-a', 0)).toEqual({ status: 'refused', reason: 'injection-in-flight' });
    expect(keys('claude-a')).toEqual(['paste([telegram:1] first message)']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(manager.fireStuckInputRecovery('claude-a', 0)).toEqual({ status: 'attempted' });
  });

  it('no rung of the recovery ladder presses a key on an open menu or on a screen nobody can read', async () => {
    frameworks.set('claude-a', 'claude-code');
    panes.set('claude-a', () => ' Do you want to proceed?\n ❯ 1. Yes\n   2. No\n esc to cancel');
    for (const rung of [0, 1, 2, 3]) {
      expect(manager.fireStuckInputRecovery('claude-a', rung)).toEqual({ status: 'refused', reason: 'menu-open' });
    }
    panes.set('claude-a', () => '');
    expect(manager.fireStuckInputRecovery('claude-a', 0)).toEqual({ status: 'refused', reason: 'pane-unreadable' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys('claude-a')).toEqual([]);
    // The menu closed and the draft is still there: the same rung goes out.
    panes.delete('claude-a');
    expect(manager.fireStuckInputRecovery('claude-a', 0)).toEqual({ status: 'attempted' });
    expect(keys('claude-a')).toEqual(['Enter']);
  });

  it('a menu that opens after the first Enter does not get the second one', async () => {
    frameworks.set('claude-a', 'claude-code');
    // The first Enter answers a menu it knows; what opens after it is another question.
    panes.set('claude-a', () => ' Resume this session?\n ❯ 1. Resume from summary (instant, recommended)\n   2. Resume full session as-is\n esc to cancel');
    expect(manager.fireStuckInputRecovery('claude-a', 3)).toEqual({ status: 'attempted' });
    panes.set('claude-a', () => ' Do you want to proceed?\n ❯ 1. Yes\n   2. No\n esc to cancel');
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys('claude-a')).toEqual(['Enter']);
  });

  it('a paste that fails still returns false synchronously, and frees the pane', () => {
    frameworks.set('gone', 'claude-code');
    failPasteFor.add('gone');
    expect(manager.sendInput('gone', FIRST)).toBe(false);
    failPasteFor.clear();
    expect(manager.sendInput('gone', 'single line after the failure')).toBe(true);
    expect(keys('gone')).toEqual([
      `paste(single line after the failure)`, 'Enter',
    ]);
  });

  it('keeps the exact Claude single-line sequence with no wait', () => {
    frameworks.set('claude-a', 'claude-code');
    manager.sendInput('claude-a', 'single line message for claude');
    expect(calls.filter((c) => c[0] === TMUX && c[1] === 'send-keys')).toEqual([
      [TMUX, ...buildLiteralSendArgs('=claude-a:', 'single line message for claude')],
      [TMUX, 'send-keys', '-t', '=claude-a:', 'Enter'],
    ]);
  });

  it('a queued inject that fails when its turn comes is reported, not dropped', async () => {
    frameworks.set('claude-q', 'claude-code');
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    expect(manager.sendInput('claude-q', FIRST)).toBe(true);
    // Accepted into the pane's queue: true means accepted, not yet typed.
    expect(manager.sendInput('claude-q', SECOND)).toBe(true);
    failPasteFor.add('claude-q'); // the session dies before the second message's turn
    await vi.advanceTimersByTimeAsync(1000);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'SessionManager.injectMessage' }));
    report.mockRestore();
  });

  it('a key press during the wait (Escape, dashboard key, auto-approve) waits for the Enter', async () => {
    frameworks.set('claude-a', 'claude-code');
    manager.sendInput('claude-a', FIRST);
    expect(manager.sendKey('claude-a', 'Escape')).toBe(true);
    expect(keys('claude-a')).toEqual(['paste([telegram:1] first message)']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys('claude-a')).toEqual(['paste([telegram:1] first message)', 'Enter', 'Escape']);
  });

  it('a peer message for a Claude pane mid-submit waits instead of joining the pasted draft', async () => {
    frameworks.set('claude-a', 'claude-code');
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    manager.sendInput('claude-a', FIRST);
    expect(ops.sendKeys('claude-a', 'peer note from another agent')).toBe(true);
    expect(keys('claude-a')).toEqual(['paste([telegram:1] first message)']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys('claude-a')).toEqual([
      'paste([telegram:1] first message)', 'Enter',
      'paste(peer note from another agent)', 'Enter',
    ]);
  });

  it('a queued message for a session killed during the wait is dropped and reported, not typed', async () => {
    frameworks.set('claude-k', 'claude-code');
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    manager.sendInput('claude-k', FIRST);
    expect(manager.sendInput('claude-k', SECOND)).toBe(true);
    deadSessions.add('claude-k');
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys('claude-k')).toEqual(['paste([telegram:1] first message)', 'Enter']);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({
      feature: 'SessionManager.injectMessage',
      reason: expect.stringContaining('ended or was respawned'),
    }));
    report.mockRestore();
  });

  it('the paste-retry monitor never fires an early Enter into a pane mid-submit', () => {
    frameworks.set('claude-a', 'claude-code');
    manager.sendInput('claude-a', FIRST);
    expect((manager as unknown as { injectionSequencer(): { isBusy(k: string): boolean } })
      .injectionSequencer().isBusy('claude-a')).toBe(true);
    const src = fs.readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src/core/SessionManager.ts'), 'utf8');
    const retry = src.slice(src.indexOf('Pasted text stuck'), src.indexOf('Pasted text stuck') + 1500);
    expect(retry).toContain('injectionSequencer().isBusy(session.tmuxSession)');
  });

  it('a delayed Enter goes to the session that got the paste, never a same-name replacement', async () => {
    frameworks.set('codex-r', 'codex-cli');
    sessionIds.set('codex-r', '$7');
    manager.sendInput('codex-r', FIRST);
    sessionIds.set('codex-r', '$8'); // the session is replaced under the same name during the wait
    await vi.advanceTimersByTimeAsync(1800);
    const enterTargets = calls
      .filter((c) => c[0] === TMUX && c[1] === 'send-keys' && c[c.length - 1] === 'Enter')
      .map((c) => c[3]);
    expect(enterTargets).toEqual(['$7:', '$7:']);
  });

  it('a queued peer write that cannot land is reported on the degradation feed', async () => {
    frameworks.set('claude-p', 'claude-code');
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    manager.sendInput('claude-p', FIRST);
    expect(ops.sendKeys('claude-p', 'peer note that will not land')).toBe(true);
    deadSessions.add('claude-p');
    await vi.advanceTimersByTimeAsync(1000);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'SessionManager.paneWrite' }));
    report.mockRestore();
  });

  it('during shutdown no new message is pasted (its Enter timer would die with the process)', async () => {
    frameworks.set('claude-s', 'claude-code');
    manager.sendInput('claude-s', FIRST);
    const draining = manager.drainPaneWrites(3000);
    expect(manager.sendInput('claude-s', SECOND)).toBe(false);
    expect(manager.sendInput('claude-other', SECOND)).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await draining;
    expect(keys('claude-s')).toEqual(['paste([telegram:1] first message)', 'Enter']);
    expect(keys('claude-other')).toEqual([]);
  });

  it('after shutdown starts, recovery keys and the paste-retry send nothing', async () => {
    frameworks.set('claude-z', 'claude-code');
    await manager.drainPaneWrites(10);
    const before = calls.length;
    expect(manager.fireStuckInputRecovery('claude-z', 0)).toEqual({ status: 'refused', reason: 'shutting-down' });
    expect(manager.sendKey('claude-z', 'Escape')).toBe(false);
    expect(calls.slice(before).filter((c) => c[1] === 'send-keys')).toEqual([]);
  });
});
