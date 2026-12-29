// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * `POST /messages/send` types an agent-to-agent message into a session through
 * MessageDelivery's tmux operations (`createMessageDeliveryTmuxOps`). Those used
 * to type the text and press Enter once for every framework, and Codex's TUI
 * discards an Enter that arrives before it has committed the typed text, so the
 * message stayed unsent in the Codex composer.
 *
 * These tests drive the real operations against a real SessionManager with tmux
 * mocked at node:child_process, and record every tmux call in order:
 *   - codex-cli: handed to SessionManager's framework-aware inject, so a pasted
 *     message waits 1.5 s (not 0.5 s) before Enter, Enter is pressed twice, and
 *     the stranded-draft marker StuckInputSentinel rescues is recorded;
 *   - claude-code (and an unknown framework): exactly the keystrokes the old
 *     server.ts block sent, with one Enter and no inject side effects.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** Every child-process call: [file, ...args]. */
const calls: string[][] = [];
/** tmux session name → value of INSTAR_FRAMEWORK in its environment. */
const frameworks = new Map<string, string>();

vi.mock('node:child_process', () => {
  const handle = (file: string, args: string[] = []): string => {
    calls.push([file, ...args]);
    if (args[0] === 'show-environment') {
      const target = String(args[2] ?? '').replace(/^=/, '').replace(/:$/, '');
      const fw = frameworks.get(target);
      if (!fw) throw new Error('unknown variable: INSTAR_FRAMEWORK');
      return `INSTAR_FRAMEWORK=${fw}\n`;
    }
    return '';
  };
  return {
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
import { createMessageDeliveryTmuxOps } from '../../src/messaging/messageDeliveryTmuxOps.js';
import { buildLiteralSendArgs } from '../../src/core/tmuxLiteralSend.js';

const TMUX = '/usr/bin/tmux';
const MULTI_LINE = '[From echo/instar-server]\nPlease pick up the review of the delivery change.';
const SINGLE_LINE = 'Please pick up the review of the delivery change now.';

/** The tmux mutations only (the framework read, the session-id read and the look for an open menu are queries). */
const QUERIES = ['show-environment', 'display-message', 'capture-pane'];
const keystrokes = () => calls.filter((c) => !(c[0] === TMUX && QUERIES.includes(c[1])));

describe('MessageDelivery tmux send — framework-aware submit', () => {
  let tmpDir: string;
  let manager: SessionManager;

  beforeEach(() => {
    vi.useFakeTimers(); // SessionManager's verify-injection ladder runs on timers; keep it from firing here
    calls.length = 0;
    frameworks.clear();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-md-codex-submit-'));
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
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/message-delivery-codex-submit.test.ts' });
  });

  it('codex-cli multi-line message: bracketed paste, awaited 1.5 s wait, two Enters 0.3 s apart, stranded-draft marker', async () => {
    frameworks.set('codex-a', 'codex-cli');
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    expect(ops.sendKeys('codex-a', MULTI_LINE)).toBe(true);

    const t = '=codex-a:';
    const paste = [
      [TMUX, 'send-keys', '-t', t, '\x1b[200~'],
      [TMUX, ...buildLiteralSendArgs(t, MULTI_LINE)],
      [TMUX, 'send-keys', '-t', t, '\x1b[201~'],
    ];
    // The paste is synchronous; the submit waits on a timer, not on the thread (CMT-2537).
    expect(keystrokes()).toEqual(paste);
    await vi.advanceTimersByTimeAsync(1499);
    expect(keystrokes()).toEqual(paste);
    await vi.advanceTimersByTimeAsync(1);
    expect(keystrokes()).toEqual([...paste, [TMUX, 'send-keys', '-t', t, 'Enter']]);
    await vi.advanceTimersByTimeAsync(299);
    expect(keystrokes()).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(keystrokes()).toEqual([
      ...paste,
      [TMUX, 'send-keys', '-t', t, 'Enter'],
      [TMUX, 'send-keys', '-t', t, 'Enter'],
    ]);
    expect(calls.some((c) => c[0] === '/bin/sleep')).toBe(false);
    const marker = manager.getStrandedDraftMarker('codex-a');
    expect(marker?.framework).toBe('codex-cli');
    expect(marker?.marker).toBe(SessionManager.extractInjectionMarker(MULTI_LINE));
  });

  it('codex-cli single-line message: pasted too, so that Codex completes no word of it', async () => {
    frameworks.set('codex-b', 'codex-cli');
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    const text = 'count: for i in $(seq 1 3); do echo $i; done';
    expect(ops.sendKeys('codex-b', text)).toBe(true);
    expect(keystrokes().map((c) => c[c.length - 1])).toEqual(['\x1b[200~', text, '\x1b[201~']);
    const enters = () => keystrokes().filter((c) => c[c.length - 1] === 'Enter');
    await vi.advanceTimersByTimeAsync(1_499);
    expect(enters()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(enters()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(enters()).toHaveLength(2);
    expect(manager.getStrandedDraftMarker('codex-b')?.framework).toBe('codex-cli');
  });

  it("codex-cli: one of Codex's own commands is typed", () => {
    frameworks.set('codex-b', 'codex-cli');
    expect(manager.sendInput('codex-b', '/goal clear')).toBe(true);
    expect(keystrokes().map((c) => c[c.length - 1])).toEqual(['/goal clear', 'Enter']);
  });

  it.each([['2'], ['n']])('codex-cli: what a person types may answer a menu, so %s is typed', (answer) => {
    frameworks.set('codex-b', 'codex-cli');
    expect(manager.sendInput('codex-b', answer, undefined, true)).toBe(true);
    expect(keystrokes().map((c) => c[c.length - 1])).toEqual([answer, 'Enter']);
  });

  it('codex-cli: the empty text is only a Return, at once and without an empty paste', () => {
    frameworks.set('codex-b', 'codex-cli');
    expect(manager.sendInput('codex-b', '')).toBe(true);
    expect(keystrokes().map((c) => c[c.length - 1]).filter((key) => key !== '')).toEqual(['Enter']);
  });

  it('codex-cli: SEC-137 cleaning still applies before the inject', () => {
    frameworks.set('codex-c', 'codex-cli');
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    expect(ops.sendKeys('codex-c', 'tagged part\x15forged tag\r second line here')).toBe(true);
    const literal = keystrokes().find((c) => c.includes('-l'));
    expect(literal?.[literal.length - 1]).toBe('tagged partforged tag\n second line here');
  });

  it('claude-code: exactly the old sequence — literal send then ONE Enter, no wait, no marker', () => {
    frameworks.set('claude-a', 'claude-code');
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    const sendInput = vi.spyOn(manager, 'sendInput');
    expect(ops.sendKeys('claude-a', MULTI_LINE)).toBe(true);

    const t = '=claude-a:';
    expect(keystrokes()).toEqual([
      [TMUX, ...buildLiteralSendArgs(t, MULTI_LINE)],
      [TMUX, 'send-keys', '-t', t, 'Enter'],
    ]);
    expect(sendInput).not.toHaveBeenCalled();
    expect(manager.getStrandedDraftMarker('claude-a')).toBeUndefined();
  });

  it('sends cleaned terminal text once on the literal path', () => {
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    expect(ops.sendKeys('plain', 'café\u{e0061} 🏴')).toBe(true);
    expect(keystrokes()).toEqual([
      [TMUX, ...buildLiteralSendArgs('=plain:', 'café 🏴')],
      [TMUX, 'send-keys', '-t', '=plain:', 'Enter'],
    ]);
  });

  it('unknown framework keeps the Claude Code sequence', () => {
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    expect(ops.sendKeys('plain', SINGLE_LINE)).toBe(true);
    expect(keystrokes()).toEqual([
      [TMUX, ...buildLiteralSendArgs('=plain:', SINGLE_LINE)],
      [TMUX, 'send-keys', '-t', '=plain:', 'Enter'],
    ]);
  });

  it('a confined session is refused before any framework read or keystroke', () => {
    frameworks.set('codex-d', 'codex-cli');
    vi.spyOn(manager, 'isConfinedWriteRefused').mockReturnValue(true);
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    expect(ops.sendKeys('codex-d', MULTI_LINE)).toBe(false);
    expect(calls).toEqual([]);
  });

  it('keeps the boolean contract when the codex inject fails', () => {
    frameworks.set('codex-e', 'codex-cli');
    vi.spyOn(manager, 'sendInput').mockReturnValue(false);
    const ops = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: TMUX });
    expect(ops.sendKeys('codex-e', MULTI_LINE)).toBe(false);
  });
});
