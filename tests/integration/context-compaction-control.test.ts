import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionRecovery, type SessionRecoveryDeps } from '../../src/monitoring/SessionRecovery.js';
import { createContextCompactionAttempt, classifyTurnScreen } from '../../src/monitoring/ContextCompactionControl.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('context exhaustion recovery → internal control composition', () => {
  let tmpDir = '';
  afterEach(() => {
    if (tmpDir) SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'context-compaction-control integration cleanup' });
  });

  it('carries the authoritative triggering topic into /compact and preserves the session', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'context-compaction-control-'));
    fs.mkdirSync(path.join(tmpDir, '.instar'), { recursive: true });
    const wall = 'Error: Conversation too long. Press esc twice to go up a few messages and try again.';
    let compacted = false;
    let now = 1_000;
    const injectInternalControlCommand = vi.fn((session: string, conversationId: string, command: '/compact') => {
      expect(session).toBe('shared-session-name');
      expect(conversationId).toBe('4412');
      expect(command).toBe('/compact');
      compacted = true;
      return true;
    });
    const sessionControl = {
      injectInternalControlCommand,
      captureOutput: vi.fn(() => compacted ? 'ready prompt' : wall),
    };
    const attemptCompaction = createContextCompactionAttempt(sessionControl, {
      now: () => now,
      sleep: async (ms) => { now += ms; },
      timeoutMs: 100,
      pollMs: 10,
    });
    const deps: SessionRecoveryDeps = {
      isSessionAlive: () => true,
      killSession: vi.fn(),
      respawnSession: vi.fn(async () => {}),
      respawnSessionFresh: vi.fn(async () => {}),
      getPanePid: () => null,
      captureSessionOutput: () => compacted ? 'ready prompt' : wall,
      hasActiveProcesses: () => false,
      attemptCompaction,
    };
    const recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await recovery.checkAndRecover(4412, 'shared-session-name');

    expect(result).toMatchObject({ recovered: true, failureType: 'context_exhaustion' });
    expect(result.message).toContain('/compact');
    expect(injectInternalControlCommand).toHaveBeenCalledOnce();
    expect(deps.killSession).not.toHaveBeenCalled();
    expect(deps.respawnSessionFresh).not.toHaveBeenCalled();
  });

  it('resolves Slack synthetic monitor IDs to the durable delivery conversation', async () => {
    let compacted = false;
    let now = 1_000;
    const injectInternalControlCommand = vi.fn(() => { compacted = true; return true; });
    const attempt = createContextCompactionAttempt({
      injectInternalControlCommand,
      captureOutput: () => compacted ? 'ready prompt' : 'Conversation too long',
    }, {
      now: () => now,
      sleep: async (ms) => { now += ms; },
      pollMs: 10,
      timeoutMs: 100,
      resolveConversationId: (sessionName, topicId) => {
        expect(sessionName).toBe('slack-thread-session');
        expect(topicId).toBe(-9981);
        return '730044';
      },
    });

    await expect(attempt('slack-thread-session', -9981)).resolves.toEqual({ cleared: true, sent: 'yes' });
    expect(injectInternalControlCommand).toHaveBeenCalledWith('slack-thread-session', '730044', '/compact');
  });

  it('refuses compaction when the platform cannot prove delivery conversation authority', async () => {
    const injectInternalControlCommand = vi.fn(() => true);
    const attempt = createContextCompactionAttempt({
      injectInternalControlCommand,
      captureOutput: () => 'Conversation too long',
    }, { resolveConversationId: () => null });

    await expect(attempt('unbound-slack-session', -9981)).resolves.toEqual({
      cleared: false,
      reason: 'conversation-authority-unavailable',
      sent: 'no',
    });
    expect(injectInternalControlCommand).not.toHaveBeenCalled();
  });

  it('never types /compact into a screen that shows a turn in progress (Claude or Codex)', async () => {
    for (const working of ['• Working (78m 12s • esc to interrupt)', '✻ Thinking… (12s · 3.1k tokens · esc to interrupt)']) {
      const injectInternalControlCommand = vi.fn(() => true);
      const attempt = createContextCompactionAttempt(
        { injectInternalControlCommand, captureOutput: vi.fn(() => working) },
        { now: () => 0, sleep: async () => {}, timeoutMs: 10, pollMs: 1 },
      );
      expect(await attempt('busy', 4412)).toEqual({ cleared: false, reason: 'withheld-working', sent: 'no' });
      expect(injectInternalControlCommand).not.toHaveBeenCalled();
    }
  });

  it("Codex's refusal of /compact during a task is never reported as cleared", async () => {
    let now = 0;
    let injected = false;
    const attempt = createContextCompactionAttempt(
      {
        injectInternalControlCommand: vi.fn(() => { injected = true; return true; }),
        captureOutput: vi.fn(() => injected ? "■ '/compact' is disabled while a task is in progress." : '› '),
      },
      { now: () => now, sleep: async (ms) => { now += ms; }, timeoutMs: 100, pollMs: 10 },
    );
    expect(await attempt('codex-session', 4412)).toEqual({ cleared: false, reason: 'session-working', sent: 'yes' });
  });

  function pollingAttempt(frames: Array<string | null>) {
    let now = 0;
    let i = -1;
    const injectInternalControlCommand = vi.fn(() => true);
    const attempt = createContextCompactionAttempt(
      { injectInternalControlCommand, captureOutput: vi.fn(() => { i += 1; return frames[Math.min(i, frames.length - 1)]; }) },
      { now: () => now, sleep: async (ms) => { now += ms; }, timeoutMs: 50, pollMs: 10 },
    );
    return { attempt, injectInternalControlCommand };
  }
  const WALL = 'Error: Conversation too long. Press esc twice to go up a few messages and try again.';
  const BUSY = 'Compacting conversation\n✻ Compacting… (4s · esc to interrupt)';

  it('a busy screen while polling is never success, and polling that ends busy is not a failed compaction', async () => {
    const { attempt, injectInternalControlCommand } = pollingAttempt(['› ', BUSY]);
    expect(await attempt('s', 1)).toEqual({ cleared: false, reason: 'session-working', sent: 'yes' });
    expect(injectInternalControlCommand).toHaveBeenCalledOnce();
  });

  it('busy while compacting, then an idle screen without the wall: cleared', async () => {
    const { attempt } = pollingAttempt(['› ', BUSY, BUSY, '› ready']);
    expect(await attempt('s', 1)).toEqual({ cleared: true, sent: 'yes' });
  });

  it('an unreadable screen is never success; polling that ends unreadable is not a failed compaction', async () => {
    const { attempt } = pollingAttempt(['› ', null, '  ']);
    expect(await attempt('s', 1)).toEqual({ cleared: false, reason: 'session-working', sent: 'yes' });
  });

  it('an old wall further up the history does not hide a cleared session; a recent wall still times out', async () => {
    const IDLE_BOX = ['─'.repeat(60), '› Ask Codex to do anything', '─'.repeat(60), '  GPT-6.3 default · ~/repo'];
    const stale = ['■ The context window is full.', ...Array.from({ length: 80 }, (_, n) => `  ordinary output line ${n}`), ...IDLE_BOX].join('\n');
    const cleared = pollingAttempt(['› ', stale]);
    expect(await cleared.attempt('s', 1)).toEqual({ cleared: true, sent: 'yes' });
    const recentWall = [...Array.from({ length: 80 }, (_, n) => `  ordinary output line ${n}`), '■ The context window is full.', ...IDLE_BOX].join('\n');
    const stuck = pollingAttempt(['› ', recentWall]);
    expect(await stuck.attempt('s', 1)).toEqual({ cleared: false, reason: 'timeout', sent: 'yes' });
  });

  it('an idle screen that still shows the wall at the deadline is a timeout (the caller may restart)', async () => {
    const { attempt } = pollingAttempt(['› ', WALL]);
    expect(await attempt('s', 1)).toEqual({ cleared: false, reason: 'timeout', sent: 'yes' });
  });

  // Screens shaped like real Codex and Claude panes (read from live sessions on 16 Dec 2026).
  const RULE_LINE = '─'.repeat(60);
  const codex = (above: string[], box: string[]) => [...above, RULE_LINE, ...box, RULE_LINE, '  GPT-6.3 default · ~/repo', '  ← for agents · ? for shortcuts'].join('\n');
  const claude = (above: string[], box: string[], status: string) => [...above, RULE_LINE, ...box, RULE_LINE, `  ${status}`].join('\n');
  const LONG_DRAFT = ['› [AGENT MESSAGE] from: echo/other | priority: high', ...Array.from({ length: 30 }, (_, n) => `  draft line ${n} of a long pasted message`)];

  it('reads busy and idle by position relative to the input box, never by a phrase anywhere', () => {
    // Codex working, with a 30-line draft in the box: busy (a bottom-lines rule missed this).
    expect(classifyTurnScreen(codex(['• Working (36m 37s • esc to interrupt)'], LONG_DRAFT))).toBe('busy');
    // Codex working with a background terminal noted after the bracket (a live Codex session, 16 Dec).
    expect(classifyTurnScreen(codex(['▸ Worked for 36m 54s • 1:58 AM', '', '• Working (4m 21s • esc to interrupt) · 1 background terminal running · /ps to view', ''], ['› versus known parent, then requires real suite contention']))).toBe('busy');
    // Codex working with a queued-input block between the busy line and the box.
    expect(classifyTurnScreen(codex(['• Working (2m 03s • esc to interrupt)', '', '• Queued follow-up inputs', '  ↳ [AGENT MESSAGE] from: x', '    …', '    ⇧← edit last queued message'], ['› Ask Codex to do anything']))).toBe('busy');
    // Codex 0.177.3 working with its steer list (a message typed mid-turn) between the busy line and the box:
    // busy. Taken from a real screen; before the fix this read idle and /compact was typed mid-task (16 Dec).
    expect(classifyTurnScreen(codex(['• step done', '• Working (23s • esc to interrupt) · Running hook', '• Messages to be submitted after next tool call (press esc to interrupt and send immediately)', '  ↳ Code word: LEMON. Reply with it now.'], ['› Ask Codex to do anything']))).toBe('busy');
    // Both pending-input blocks stacked (steer list above the queue): still busy.
    expect(classifyTurnScreen(codex(['• Working (1m 02s • esc to interrupt)', '• Messages to be submitted after next tool call (press esc to interrupt and send immediately)', '  ↳ steer one', '', '• Queued follow-up inputs', '  ↳ queued one', '    ⇧← edit last queued message'], ['› Ask Codex to do anything']))).toBe('busy');
    // A steer header wrapped on a narrow screen (its tail indented like the body): still busy (non-author review).
    expect(classifyTurnScreen(codex(['• Working (23s • esc to interrupt)', '• Messages to be submitted after next', '  tool call (press esc to interrupt and send immediately)', '  ↳ hi'], ['› Ask Codex to do anything']))).toBe('busy');
    // The at-end-of-turn variant of the steer list: busy.
    expect(classifyTurnScreen(codex(['• Working (40s • esc to interrupt)', '• Messages to be submitted at end of turn', '  ↳ later one'], ['› Ask Codex to do anything']))).toBe('busy');
    // A steer list header with no activity line above it (the turn ended): idle, as before.
    expect(classifyTurnScreen(codex(['• done', '', '• Messages to be submitted after next tool call (press esc to interrupt and send immediately)', '  ↳ steer one'], ['› Ask Codex to do anything']))).toBe('idle');
    // Codex idle, with a prose quote of the phrase right above the box: idle.
    expect(classifyTurnScreen(codex(['  The footer reads "esc to interrupt" while a turn runs.'], ['› Ask Codex to do anything']))).toBe('idle');
    // Codex idle, with a full footer line quoted inside a long draft in the box: idle.
    expect(classifyTurnScreen(codex(['  done.'], ['› quoting: • Working (3s • esc to interrupt)', ...LONG_DRAFT.slice(1)]))).toBe('idle');
    // Claude working: the hint is in the status bar under the box.
    expect(classifyTurnScreen(claude(['· Philosophizing… (17s · ↓ 1.5k tokens)'], ['❯ '], '⏵⏵ bypass permissions on · 1 shell · esc to interrupt · ↓ to manage'))).toBe('busy');
    // Claude idle, with a recent quote of the phrase in message text: idle.
    expect(classifyTurnScreen(claude(['⏺ Claude shows "esc to interrupt" while working.', '✻ Brewed for 29s · done 1:51 AM'], ['❯ '], '⏵⏵ bypass permissions on (shift+tab to cycle)'))).toBe('idle');
    // A draft taller than the capture: the box's bottom edge shows, its prompt line and any busy line do not.
    expect(classifyTurnScreen([...Array.from({ length: 40 }, (_, n) => `  draft line ${n}`), RULE_LINE].join('\n'))).toBe('unknown');
    // Unreadable: null, empty, whitespace.
    expect(classifyTurnScreen(null)).toBe('unknown');
    expect(classifyTurnScreen('')).toBe('unknown');
    expect(classifyTurnScreen('   \n  \n')).toBe('unknown');
  });

  it('never types /compact into an unreadable screen (null, whitespace, or a capture that throws)', async () => {
    for (const capture of [() => null, () => '  \n ', () => { throw new Error('tmux gone'); }]) {
      const injectInternalControlCommand = vi.fn(() => true);
      const attempt = createContextCompactionAttempt(
        { injectInternalControlCommand, captureOutput: vi.fn(capture) },
        { now: () => 0, sleep: async () => {}, timeoutMs: 10, pollMs: 1 },
      );
      expect(await attempt('s', 1)).toEqual({ cleared: false, reason: 'withheld-unreadable', sent: 'no' });
      expect(injectInternalControlCommand).not.toHaveBeenCalled();
    }
  });

  it('a refused or throwing send is reported as maybe-sent, never as withheld', async () => {
    for (const inject of [() => false, () => { throw new Error('pane write failed'); }]) {
      const attempt = createContextCompactionAttempt(
        { injectInternalControlCommand: vi.fn(inject), captureOutput: vi.fn(() => '› ') },
        { now: () => 0, sleep: async () => {}, timeoutMs: 10, pollMs: 1 },
      );
      expect(await attempt('s', 1)).toEqual({ cleared: false, reason: 'inject-failed', sent: 'maybe' });
    }
  });

  it('a quote of "esc to interrupt" in older text above an idle prompt is not a turn in flight', async () => {
    const quoted = ['agent: the footer reads "esc to interrupt" while a turn runs', ...Array.from({ length: 12 }, (_, n) => `line ${n}`), WALL].join('\n');
    expect(classifyTurnScreen(quoted)).toBe('idle');
    const { attempt, injectInternalControlCommand } = pollingAttempt([quoted, '› ready']);
    expect(await attempt('s', 1)).toEqual({ cleared: true, sent: 'yes' });
    expect(injectInternalControlCommand).toHaveBeenCalledOnce();
  });
});

