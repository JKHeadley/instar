/**
 * The inject path must not type into a selection MENU — including on the
 * readiness-TIMEOUT branch.
 *
 * 2026-08-22 incident. Codex 0.147 opened every interactive session on a
 * blocking menu whose focused option runs `npm install -g @openai/codex` and
 * EXITS codex. The readiness probe misclassified that menu as `ready`, the
 * spawn path typed the first message plus Enter into it, and the pane died
 * ~18s after spawn.
 *
 * Fixing the probe alone would have been HALF a fix. `handleReadyAndInject`'s
 * not-ready branch blind-injects whenever the pane is merely alive, so a
 * refusal at the ready check just relocates the same Enter to the timeout
 * branch: the update menu would still have killed the session (~90s in rather
 * than ~18s), and codex's trust-directory prompt would still have been
 * auto-answered `Yes, continue`. A delayed identical outcome is not a fix.
 *
 * So the timeout branch consults `classifyPaneState` — which exists precisely
 * for callers whose not-ready branch is destructive — and refuses. The message
 * is retained as a durable pending inject rather than dropped.
 *
 * 2026-12-14: the timeout branch now types only on a fresh POSITIVE ready reading,
 * and the ready path reads the pane again after its settle wait and refuses a menu
 * or a dialog-shaped screen (see the cases below).
 */

import { describe, it, expect, beforeEach, afterEach, vi, onTestFinished } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { tailHasPromptEvidence, tailShowsComposerWithText } from '../../src/core/claudeReadinessProbe.js';

const mockTmuxSessions = new Set<string>();
/** What capture-pane returns for a live session — set per test. */
let paneContent = '';
/** When non-empty, capture-pane returns these frames in order (the last one repeats). */
let paneFrames: string[] = [];
/** Every send-keys invocation, so "did we type into the menu?" is observable. */
const sendKeysInvocations: string[][] = [];

vi.mock('node:child_process', () => {
  const handle = (args?: string[]) => {
    if (!args) return '';
    if (args[0] === 'has-session') {
      const target = args[2]?.replace(/^=/, '').replace(/:$/, '');
      if (!mockTmuxSessions.has(target!)) throw new Error(`no session: ${target}`);
      return '';
    }
    if (args[0] === 'capture-pane') {
      const target = args[args.indexOf('-t') + 1]?.replace(/^=/, '').replace(/:$/, '');
      if (!mockTmuxSessions.has(target!)) return '';
      if (paneFrames.length > 1) return paneFrames.shift()!;
      if (paneFrames.length === 1) return paneFrames[0];
      return paneContent;
    }
    if (args[0] === 'send-keys') {
      sendKeysInvocations.push([...args]);
      return '';
    }
    if (args[0] === 'display-message') return 'codex||codex';
    return '';
  };
  return {
    execFileSync: vi.fn().mockImplementation((_cmd: string, args?: string[]) => handle(args)),
    execFile: vi.fn().mockImplementation(
      (_cmd: string, args: string[], _opts: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
        if (typeof _opts === 'function') cb = _opts as never;
        try {
          const out = handle(args);
          cb?.(null, { stdout: String(out) });
        } catch (err) {
          cb?.(err as Error, { stdout: '' });
        }
      },
    ),
  };
});

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig } from '../../src/core/types.js';

/** Verbatim codex 0.147 startup menu — the pane that killed sessions. */
const CODEX_UPDATE_MENU = [
  '  ✨ Update available! 0.147.0 -> 0.149.0',
  '› 1. Update now (runs `npm install -g @openai/codex`)',
  '  2. Skip',
  '  3. Skip until next version',
  '  Press enter to continue',
].join('\n');

/** A choice screen no recogniser knows: unnumbered rows, the prompt glyph on the focused row. */
const UNKNOWN_DIALOG = [
  '  Something new needs an answer',
  '  ❯ Quit',
  '    Keep going',
  '  Enter to confirm · Esc to cancel',
].join('\n');

/** The same choice screen with NO footer: only the glyph on the focused row (Identity 41ee1012). */
const FOOTERLESS_DIALOG = [
  '  Something new needs an answer',
  '  ❯ Quit',
  '    Keep going',
].join('\n');

/** The input box holding a pasted multi-line message, with no footer drawn. */
const COMPOSER_WITH_PASTE = [
  '╭──────────────────────────────────╮',
  '│ ❯ [Pasted text #1 +1 lines]      │',
  '╰──────────────────────────────────╯',
].join('\n');

/** The ready prompt. */
const READY_PROMPT = [
  '╭───────────────────╮',
  '│ ❯                 │',
  '╰───────────────────╯',
  '  ? for shortcuts',
].join('\n');

/** A pane that is genuinely just still painting — no menu, no prompt. */
const STILL_BOOTING = [
  '  Loading configuration…',
  '  Starting up, please wait',
].join('\n');

describe('handleReadyAndInject: the timeout branch refuses a MENU pane', () => {
  let tmpDir: string;
  let manager: SessionManager;
  const TMUX = 'test-codex-session';

  async function injectAfterReadinessWait(): Promise<void> {
    const injection = (manager as unknown as {
      handleReadyAndInject: (t: string, n: string | undefined, m: string, ms: number, o?: unknown) => Promise<void>;
    }).handleReadyAndInject(TMUX, undefined, 'the user first message', 100, {});
    await Promise.all([injection, vi.runAllTimersAsync()]);
  }

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-inject-menu-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    const state = new StateManager(path.join(tmpDir, 'state'));
    const config: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: path.basename(tmpDir),
      projectName: 'inject-refuses-test',
      maxSessions: 3,
      protectedSessions: [],
      completionPatterns: [],
      framework: 'codex-cli',
    };
    manager = new SessionManager(config, state);
    mockTmuxSessions.clear();
    mockTmuxSessions.add(TMUX);
    sendKeysInvocations.length = 0;
    paneFrames = [];
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/inject-refuses-menu-pane.test.ts' });
  });

  it('does NOT type into codex\'s update menu after the readiness timeout', async () => {
    paneContent = CODEX_UPDATE_MENU;
    // Advance the real primary and extended readiness loops in virtual time.
    await expect(injectAfterReadinessWait())
      .rejects.toThrow('Initial message injection refused for menu-bound session');

    // The property that keeps the session alive: nothing was typed. Any
    // send-keys here would land on `1. Update now`, which exits codex.
    expect(sendKeysInvocations).toHaveLength(0);
  });

  // 2026-12-14 (safeguard: never press Enter on an unexpected screen). This branch used
  // to type into any live pane that was not a recognised menu, to cover prompt-detection
  // false negatives. On a resumed session under another login that Enter landed on the
  // account-owner dialog's focused "Exit Claude Code" and the session quit, over and
  // over. Now the first message is typed after a timeout only on a fresh positive ready
  // reading; the named cost is that a prompt the probe fails to recognise waits for
  // re-delivery instead of a blind type.
  it('does NOT type into a merely-unrecognised pane after the readiness timeout', async () => {
    paneContent = STILL_BOOTING;
    await expect(injectAfterReadinessWait())
      .rejects.toThrow('the pane is not the ready prompt after the readiness timeout');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('does NOT type into an unreadable pane after the readiness timeout', async () => {
    paneContent = '';
    await expect(injectAfterReadinessWait())
      .rejects.toThrow('the pane is not the ready prompt after the readiness timeout');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('does NOT type into an unrecognised dialog with a confirm footer, even when its row carries the prompt glyph', async () => {
    paneContent = UNKNOWN_DIALOG;
    await expect(injectAfterReadinessWait())
      .rejects.toThrow('Initial message injection refused for menu-bound session');
    expect(sendKeysInvocations).toHaveLength(0);
  });
});

describe('handleReadyAndInject: the pane is read again after the settle wait', () => {
  let tmpDir: string;
  let manager: SessionManager;
  const TMUX = 'test-claude-session';

  async function injectAfterPositiveReady(): Promise<void> {
    // Readiness is positive (the prompt painted); what the pane shows by the
    // time of the write is set per test through paneContent.
    vi.spyOn(manager as unknown as { waitForClaudeReadyWithRetry(s: string, t: number): Promise<boolean> }, 'waitForClaudeReadyWithRetry')
      .mockResolvedValue(true);
    const injection = (manager as unknown as {
      handleReadyAndInject: (t: string, n: string | undefined, m: string, ms: number, o?: unknown) => Promise<void>;
    }).handleReadyAndInject(TMUX, undefined, 'the user first message', 100, { resumeSessionId: '56f6396f-85ff-4e3a-8003-9ed6c3bf5ca2' });
    await Promise.all([injection, vi.runAllTimersAsync()]);
  }

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-inject-settle-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    const state = new StateManager(path.join(tmpDir, 'state'));
    const config: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: path.basename(tmpDir),
      projectName: 'inject-refuses-test',
      maxSessions: 3,
      protectedSessions: [],
      completionPatterns: [],
    };
    manager = new SessionManager(config, state);
    mockTmuxSessions.clear();
    mockTmuxSessions.add(TMUX);
    sendKeysInvocations.length = 0;
    paneFrames = [];
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    // Not vi.restoreAllMocks(): it would also reset the module-level tmux mock above.
    // Spies here are on a fresh manager per test; the reporter spy is restored by its test.
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/inject-refuses-menu-pane.test.ts' });
  });

  it('a dialog that opened during the settle wait is not typed into', async () => {
    paneContent = UNKNOWN_DIALOG;
    await expect(injectAfterPositiveReady())
      .rejects.toThrow('Initial message injection refused for menu-bound session');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('a numbered menu that opened during the settle wait is not typed into', async () => {
    paneContent = CODEX_UPDATE_MENU;
    await expect(injectAfterPositiveReady())
      .rejects.toThrow('Initial message injection refused for menu-bound session');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('the ready prompt is still typed into after the settle wait', async () => {
    const inject = vi.spyOn(manager as unknown as { injectMessage(s: string, m: string): boolean }, 'injectMessage')
      .mockReturnValue(true);
    paneContent = READY_PROMPT;
    await injectAfterPositiveReady();
    expect(inject).toHaveBeenCalled();
  });

  it('a repaint that returns to the prompt within the bounded wait still gets the message', async () => {
    const inject = vi.spyOn(manager as unknown as { injectMessage(s: string, m: string): boolean }, 'injectMessage')
      .mockReturnValue(true);
    paneFrames = [STILL_BOOTING, STILL_BOOTING, READY_PROMPT];
    await injectAfterPositiveReady();
    expect(inject).toHaveBeenCalled();
  });

  it('a one-time question that closes by itself delays the first message, it does not lose it', async () => {
    // Mama PC, 2026-12-24: the question was open at the check and gone a second later.
    const inject = vi.spyOn(manager as unknown as { injectMessage(s: string, m: string): boolean }, 'injectMessage')
      .mockReturnValue(true);
    paneFrames = [...Array(20).fill(UNKNOWN_DIALOG), STILL_BOOTING, READY_PROMPT];
    await injectAfterPositiveReady();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('a question that stays open is refused after a minute, with nothing typed', async () => {
    const start = Date.now();
    paneContent = UNKNOWN_DIALOG;
    await expect(injectAfterPositiveReady())
      .rejects.toThrow('Initial message injection refused for menu-bound session');
    expect(Date.now() - start).toBeGreaterThanOrEqual(60_000);
    expect(Date.now() - start).toBeLessThan(75_000);
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('a session replaced under the same name while the question was open does not get the old message', async () => {
    const inject = vi.spyOn(manager as unknown as { injectMessage(s: string, m: string): boolean }, 'injectMessage')
      .mockReturnValue(true);
    vi.spyOn((manager as unknown as { state: StateManager }).state, 'findSessionByTmux')
      .mockImplementation(() => ({ id: paneFrames.length > 5 ? 'old-session' : 'new-session' }) as never);
    paneFrames = [...Array(10).fill(UNKNOWN_DIALOG), READY_PROMPT];
    await expect(injectAfterPositiveReady()).rejects.toThrow('the session was replaced during the wait');
    expect(inject).not.toHaveBeenCalled();
  });

  it('a prompt that becomes an unreadable pane and stays so is not typed into', async () => {
    // Identity 8bb68587: ready at first, then nothing readable through the settle and the wait.
    paneContent = '';
    await expect(injectAfterPositiveReady())
      .rejects.toThrow('the pane is not the ready prompt after the settle wait');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('a screen that never returns to the prompt is not typed into', async () => {
    paneContent = STILL_BOOTING;
    await expect(injectAfterPositiveReady())
      .rejects.toThrow('the pane is not the ready prompt after the settle wait');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('a dialog that appears between the check and the write is caught at the write', async () => {
    // First capture (the check before queueing) reads the prompt; the capture taken at
    // the moment of the write shows a dialog. Nothing may be typed.
    paneFrames = [READY_PROMPT, UNKNOWN_DIALOG];
    await expect(injectAfterPositiveReady())
      .rejects.toThrow('Initial message injection refused for');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('a footerless dialog whose focused row carries the prompt glyph is not typed into', async () => {
    paneContent = FOOTERLESS_DIALOG;
    await expect(injectAfterPositiveReady())
      .rejects.toThrow('the pane is not the ready prompt after the settle wait');
    expect(sendKeysInvocations).toHaveLength(0);
  });

  it('a refusal at the write of a QUEUED first message is reported once', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    onTestFinished(() => report.mockRestore());
    const priv = manager as unknown as {
      injectMessage(s: string, m: string, o: unknown): boolean;
      injectBootstrap(s: string, m: string, c: number | undefined, o: unknown): Promise<void>;
    };
    paneContent = READY_PROMPT;
    // An earlier multi-line write holds the pane (its Enter is still pending), so the
    // first message queues behind it.
    expect(priv.injectMessage(TMUX, 'earlier\nwrite', { firstParty: { source: 'test' } })).toBe(true);
    await priv.injectBootstrap(TMUX, 'first\nmessage', undefined, { wait: false, promptGate: true });
    paneContent = UNKNOWN_DIALOG; // a dialog opens before the queued write's turn
    report.mockClear();
    await vi.runAllTimersAsync();
    const typedFirst = sendKeysInvocations.some(args => args.some(a => a.includes('first')));
    expect(typedFirst).toBe(false);
    const features = report.mock.calls.map(c => (c[0] as { feature: string }).feature);
    expect(features.filter(f => f === 'SessionManager.handleReadyAndInject')).toHaveLength(1);
    expect(features.filter(f => f === 'SessionManager.injectMessage')).toHaveLength(0);
  });

  // Identity 7f87e21e: the delayed Enter needs POSITIVE evidence that the box holds the
  // message; a footerless "Quit" dialog and an unreadable pane must stop it too.
  it.each([
    ['a dialog with a confirm footer', () => UNKNOWN_DIALOG],
    ['a footerless dialog with the glyph on its focused row', () => FOOTERLESS_DIALOG],
    ['an unreadable pane', () => ''],
  ])('%s after the paste stops the delayed Enter, once, and the message is not replayed', async (_name, frame) => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    onTestFinished(() => report.mockRestore());
    const priv = manager as unknown as {
      pendingInjects: { record(e: { tmuxSession: string; initialMessage: string }): void; list(): { records: Array<{ tmuxSession: string; doNotReplay?: boolean }> } };
      injectBootstrap(s: string, m: string, c: number | undefined, o: unknown): Promise<void>;
    };
    priv.pendingInjects.record({ tmuxSession: TMUX, initialMessage: 'first\nmessage' });
    paneContent = READY_PROMPT;
    await priv.injectBootstrap(TMUX, 'first\nmessage', undefined, { wait: false, promptGate: true });
    // The paste is in (synchronous); the Enter waits. The screen changes now.
    expect(sendKeysInvocations.some(args => args.some(a => a.includes('first')))).toBe(true);
    paneContent = frame();
    report.mockClear();
    await vi.runAllTimersAsync();
    expect(sendKeysInvocations.some(args => args.includes('Enter'))).toBe(false);
    const features = report.mock.calls.map(c => (c[0] as { feature: string }).feature);
    expect(features.filter(f => f === 'SessionManager.handleReadyAndInject')).toHaveLength(1);
    expect(features.filter(f => f === 'SessionManager.injectMessage')).toHaveLength(0);
    const kept = priv.pendingInjects.list().records.find(r => r.tmuxSession === TMUX);
    expect(kept?.doNotReplay).toBe(true);
  });

  it('the delayed Enter is pressed when the box shows the pasted message, even with no footer', async () => {
    const priv = manager as unknown as {
      injectBootstrap(s: string, m: string, c: number | undefined, o: unknown): Promise<void>;
    };
    paneContent = READY_PROMPT;
    await priv.injectBootstrap(TMUX, 'first\nmessage', undefined, { wait: false, promptGate: true });
    paneContent = COMPOSER_WITH_PASTE;
    await vi.runAllTimersAsync();
    expect(sendKeysInvocations.some(args => args.includes('Enter'))).toBe(true);
  });

  // Codex shows a paste of up to about 1,000 characters in full. A restart message is about
  // 900 characters on 15 lines, so its first line is above the last eight lines of the pane.
  const LONG_MESSAGE = ['[IMPORTANT: Read the saved context first]', ...Array.from({ length: 14 }, (_, i) => `line ${i + 2} of the message`)].join('\n');
  const composer = (text: string) => ['• Earlier output', '', `› ${text.split('\n').join('\n  ')}`].join('\n');
  const LONG_COMPOSER = composer(LONG_MESSAGE);
  const STATUS_BAR = '\n\n  gpt-5.6-sol high · ~/work';

  it.each([
    ['the box shows a long message in full', LONG_COMPOSER, true],
    ['the same with the status bar below', LONG_COMPOSER + STATUS_BAR, true],
    ['another long text is in the box', composer(LONG_MESSAGE.replace('IMPORTANT', 'SOMETHING ELSE')) + STATUS_BAR, false],
    ['an old empty prompt is above other output', `› \n${LONG_MESSAGE}`, false],
    ['a footerless dialog opened below a long message', `${LONG_COMPOSER}\n${FOOTERLESS_DIALOG}`, false],
    ['a dialog with a footer opened below a long message', `${LONG_COMPOSER}\n${UNKNOWN_DIALOG}`, false],
    ['a numbered menu opened below a long message', `${LONG_COMPOSER}\n${CODEX_UPDATE_MENU}`, false],
    ['a long screen has no prompt glyph at all', LONG_COMPOSER.replace('› ', '  '), false],
  ])('delayed Enter: %s', async (_name, frame, pressed) => {
    const priv = manager as unknown as {
      injectBootstrap(s: string, m: string, c: number | undefined, o: unknown): Promise<void>;
    };
    paneContent = READY_PROMPT;
    await priv.injectBootstrap(TMUX, LONG_MESSAGE, undefined, { wait: false, promptGate: true });
    paneContent = frame;
    await vi.runAllTimersAsync();
    expect(sendKeysInvocations.some(args => args.includes('Enter'))).toBe(pressed);
  });

  it.each([
    ['at the bottom of the screen', '› 1. Resume session\n  2. Cancel'],
    ['with other lines below it', `› 1. Resume session\n  2. Cancel${'\n  more text'.repeat(9)}`],
    ['its last option selected, other lines below it', `  1. Cancel\n› 2. Resume session${'\n  more text'.repeat(9)}`],
  ])('delayed Enter: a footerless menu whose option reads like the message is refused, %s', async (_name, frame) => {
    const priv = manager as unknown as {
      injectBootstrap(s: string, m: string, c: number | undefined, o: unknown): Promise<void>;
    };
    paneContent = READY_PROMPT;
    await priv.injectBootstrap(TMUX, 'Resume session\nand continue', undefined, { wait: false, promptGate: true });
    paneContent = frame;
    await vi.runAllTimersAsync();
    expect(sendKeysInvocations.some(args => args.includes('Enter'))).toBe(false);
  });

  type FirstMessageSeams = {
    state: StateManager;
    pendingInjects: { record(e: { tmuxSession: string; initialMessage: string }): void; list(): { records: Array<{ tmuxSession: string; doNotReplay?: boolean }> } };
    injectBootstrap(s: string, m: string, c: number | undefined, o: unknown): Promise<void>;
    captureOutput(s: string, n?: number): string | null;
    tmuxSessionIdOf(s: string): string | null;
  };
  const enters = () => sendKeysInvocations.filter(args => args.includes('Enter')).length;
  /** Paste a first message into the ready prompt; its Enter waits. */
  async function pasteFirst(message = 'first\nmessage'): Promise<FirstMessageSeams> {
    const priv = manager as unknown as FirstMessageSeams;
    priv.pendingInjects.record({ tmuxSession: TMUX, initialMessage: message });
    paneContent = READY_PROMPT;
    await priv.injectBootstrap(TMUX, message, undefined, { wait: false, promptGate: true });
    return priv;
  }
  const kept = (priv: FirstMessageSeams) => priv.pendingInjects.list().records.find(r => r.tmuxSession === TMUX);
  function watchReports() {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    onTestFinished(() => report.mockRestore());
    return () => report.mock.calls.map(c => c[0] as { feature: string; fallback: string; reason: string });
  }

  it('the ordinary start presses Enter on the first look, at the same moment after the paste as before', async () => {
    await pasteFirst();
    paneContent = COMPOSER_WITH_PASTE;
    await vi.advanceTimersByTimeAsync(499);
    expect(enters()).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(enters()).toBe(1);
  });

  it.each([
    ['the pasted text', 'first\nmessage', COMPOSER_WITH_PASTE],
    ['a long message whose start stands above', LONG_MESSAGE, LONG_COMPOSER],
  ])('an empty screen is looked at again: Enter once when %s shows', async (_name, message, frame) => {
    const reports = watchReports();
    await pasteFirst(message);
    paneContent = '';
    await vi.advanceTimersByTimeAsync(1_700);
    expect(enters()).toBe(0);
    paneContent = frame;
    await vi.advanceTimersByTimeAsync(400);
    expect(enters()).toBe(1);
    paneContent = READY_PROMPT; // submitted: the box is empty again, so nothing presses a second time
    await vi.runAllTimersAsync();
    expect(enters()).toBe(1);
    expect(reports()).toHaveLength(0);
  });

  it('two unreadable looks and then a dialog: no key, and the report names the dialog', async () => {
    const reports = watchReports();
    const priv = await pasteFirst();
    const capture = vi.spyOn(priv, 'captureOutput').mockReturnValue(null);
    await vi.advanceTimersByTimeAsync(1_600);
    capture.mockRestore();
    paneContent = UNKNOWN_DIALOG;
    await vi.runAllTimersAsync();
    expect(enters()).toBe(0);
    expect(reports()).toHaveLength(1);
    expect(reports()[0].fallback).toContain('a menu or dialog');
    expect(kept(priv)?.doNotReplay).toBe(true);
  });

  it.each([
    ['an empty screen', () => ''],
    ['a text that is not the message', () => STILL_BOOTING],
    ['nothing, because it could not be read', () => null],
  ])('a screen that never proves anything ends after ten seconds with one report that says %s', async (words, frame) => {
    const reports = watchReports();
    const priv = await pasteFirst();
    vi.spyOn(priv, 'captureOutput').mockImplementation(frame);
    await vi.advanceTimersByTimeAsync(10_400);
    expect(reports()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(600);
    expect(enters()).toBe(0);
    expect(reports()).toHaveLength(1);
    expect(reports()[0].fallback).toContain(words);
    expect(reports()[0].reason).not.toContain('menu');
    expect(kept(priv)?.doNotReplay).toBe(true);
  });

  it('a menu that opens while the first message is looked for gets no Enter although the message is proven, and a letter for it waits until the menu is closed', async () => {
    vi.useRealTimers(); // a second useFakeTimers does nothing while the first is active
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); // the list of held letters looks by interval
    vi.spyOn(manager as unknown as FirstMessageSeams, 'tmuxSessionIdOf').mockReturnValue('$7');
    const priv = await pasteFirst();
    let look: string | null = ''; // what the look for the first message reads (20 lines)
    let screen = READY_PROMPT; // what the look for an open menu reads (40 lines)
    vi.spyOn(priv, 'captureOutput').mockImplementation((_s, lines) => (lines === 20 ? look : screen));
    await vi.advanceTimersByTimeAsync(1_700);
    look = COMPOSER_WITH_PASTE;
    screen = CODEX_UPDATE_MENU;
    expect(manager.sendInput(TMUX, 'a waiting letter')).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(enters()).toBe(0);
    const letters = () => sendKeysInvocations.filter(args => args.some(a => a.includes('a waiting letter'))).length;
    expect(letters()).toBe(0);
    look = screen = READY_PROMPT;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(letters()).toBe(1);
  });

  it('a session that ends between two looks gets no key and its record is not marked', async () => {
    const priv = await pasteFirst();
    paneContent = '';
    await vi.advanceTimersByTimeAsync(1_200);
    mockTmuxSessions.delete(TMUX);
    vi.spyOn(priv, 'captureOutput').mockReturnValue(null);
    await vi.runAllTimersAsync();
    expect(enters()).toBe(0);
    expect(kept(priv)?.doNotReplay).toBeUndefined();
  });

  it.each(['session record', 'tmux id'])('another session under the same name gets no key and keeps its own waiting message (told by its %s)', async (by) => {
    const reports = watchReports();
    const priv = manager as unknown as FirstMessageSeams;
    let replaced = false;
    if (by === 'tmux id') vi.spyOn(priv, 'tmuxSessionIdOf').mockImplementation(() => (replaced ? '$8' : '$7'));
    else vi.spyOn(priv.state, 'findSessionByTmux').mockImplementation(() => ({ id: replaced ? 'new-session' : 'old-session' }) as never);
    await pasteFirst();
    replaced = true;
    priv.pendingInjects.record({ tmuxSession: TMUX, initialMessage: 'the message of the new session' });
    paneContent = COMPOSER_WITH_PASTE; // the new session's own box
    await vi.runAllTimersAsync();
    expect(enters()).toBe(0);
    expect(kept(priv)).toMatchObject({ initialMessage: 'the message of the new session' });
    expect(kept(priv)?.doNotReplay).toBeUndefined();
    expect(reports()).toHaveLength(1);
  });

  it('classification and footer come from one capture, so a ready frame never vouches for a later one', () => {
    const read = (manager as unknown as { firstMessagePaneState(s: string): string | null }).firstMessagePaneState.bind(manager);
    paneFrames = [READY_PROMPT, ''];
    expect(read(TMUX)).toBe('ready');
    expect(read(TMUX)).toBe(null);
    paneFrames = [];
    paneContent = UNKNOWN_DIALOG;
    expect(read(TMUX)).toBe('menu');
  });

  const agyPane = (name: string) => fs.readFileSync(path.join(__dirname, '../fixtures/antigravity-cli/tui', name), 'utf8');
  it.each([
    ['pasted-in-full.txt', true],
    ['pasted-placeholder.txt', true],
    ['trust-prompt.txt', false],
    ['permission-run-command.txt', false],
  ])('delayed Enter on a recorded Antigravity screen: %s', async (file, pressed) => {
    const priv = manager as unknown as {
      injectBootstrap(s: string, m: string, c: number | undefined, o: unknown): Promise<void>;
    };
    paneContent = agyPane('ready-fresh.txt');
    await priv.injectBootstrap(TMUX, '[IMPORTANT: Read /example/telegram-inbound/bootstrap-1.txt first.]\n\nmore', undefined, { wait: false, promptGate: true });
    paneContent = agyPane(file);
    await vi.runAllTimersAsync();
    expect(sendKeysInvocations.some(args => args.includes('Enter'))).toBe(pressed);
  });
});

describe('tailHasPromptEvidence: a glyph alone is not the prompt', () => {
  it('accepts the Claude box, the bare prompt and a Claude footer', () => {
    expect(tailHasPromptEvidence(READY_PROMPT)).toBe(true);
    expect(tailHasPromptEvidence('  › ')).toBe(true);
    expect(tailHasPromptEvidence('❯ Try something\n  ⏵⏵ bypass permissions on')).toBe(true);
  });

  it('accepts the live Codex ready pane (placeholder text, then its status line)', () => {
    expect(tailHasPromptEvidence('› Ask Codex to do anything\n  gpt-5.6-sol high · ~/work')).toBe(true);
  });

  it('refuses a focused dialog row with no other evidence', () => {
    expect(tailHasPromptEvidence(FOOTERLESS_DIALOG)).toBe(false);
  });

  it('after a paste: the paste placeholder or the message start is composer evidence; a dialog row is not', () => {
    expect(tailShowsComposerWithText(COMPOSER_WITH_PASTE, 'first\nmessage')).toBe(true);
    expect(tailShowsComposerWithText('❯ CONTINUATION of the conversation', 'CONTINUATION of the conversation\nmore')).toBe(true);
    expect(tailShowsComposerWithText(FOOTERLESS_DIALOG, 'first\nmessage')).toBe(false);
    expect(tailShowsComposerWithText('', 'first\nmessage')).toBe(false);
  });
});
