/**
 * A message for a session whose screen shows an open menu waits until the menu is closed. Typed into the menu it
 * would be lost, and its Enter would answer a question nobody meant to answer. A real SessionManager drives a tmux
 * that records every key; the menu is the pane's content.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const calls: string[][] = [];
let pane = '';
let tmuxId = '$1';
let framework = 'claude-code';
/** What tmux says on its error output when it does not answer a question about the session. */
let tmuxFails: string | null = null;
vi.mock('node:child_process', async () => {
  const actual = await vi.importActual<typeof import('node:child_process')>('node:child_process');
  return {
    ...actual,
    // A plain function: restoreAllMocks() after each case would empty a vi.fn().
    execFileSync: (_file: string, args: string[] = []): string => {
      calls.push(args);
      if (tmuxFails !== null && (args[0] === 'display-message' || args[0] === 'has-session')) throw Object.assign(new Error('tmux failed'), { stderr: tmuxFails });
      if (args[0] === 'capture-pane') return pane;
      if (args[0] === 'display-message') return tmuxId;
      if (args[0] === 'show-environment') return `INSTAR_FRAMEWORK=${framework}\n`;
      return '';
    },
  };
});

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import { createMessageDeliveryTmuxOps } from '../../src/messaging/messageDeliveryTmuxOps.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const RULE = '────────────────────';
const BOX = [RULE, '❯ ', RULE, '  bypass permissions on'].join('\n');
const MENU = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No\n esc to cancel';
const LIMIT = 'What do you want to do?\n❯ 1. Stop and wait for limit to reset\n  2. Upgrade your plan\n\nEnter to confirm · Esc to cancel';

/** What was typed or pressed, in order. */
function keys(): string[] {
  return calls.filter((a) => a[0] === 'send-keys').map((a) => a[a.length - 1]).filter((k) => !k.startsWith('\x1b[20'));
}

describe('a message waits while a menu is open', () => {
  let dir: string;
  let manager: SessionManager;
  let report: ReturnType<typeof vi.spyOn>;
  const file = (): string => path.join(dir, 'state', 'state', 'menu-held-messages.json');
  const boot = (): SessionManager => {
    vi.clearAllTimers(); // the timers of the last process are gone with it
    const config: SessionManagerConfig = { projectName: 'desk', tmuxPath: 'tmux', claudePath: 'claude', projectDir: dir, maxSessions: 3, protectedSessions: [], completionPatterns: [] };
    return new SessionManager(config, new StateManager(path.join(dir, 'state')));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0; pane = BOX; tmuxId = '$1'; framework = 'claude-code'; tmuxFails = null;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'menu-held-'));
    report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    manager = boot();
  });
  afterEach(() => {
    vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'messages-wait-for-menus.test' });
  });

  it('every way in waits, a person can still answer, and a restart loses nothing', async () => {
    const letters = createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: 'tmux', exec: () => { throw new Error('typed past the menu'); } });
    // Also a menu the stuck-input watch may answer takes no message.
    for (const menu of [MENU, LIMIT]) {
      pane = menu;
      expect(letters.sendKeys('desk', `letter ${menu.length}`)).toBe(true);
      expect(letters.consumeQueuedNotTyped?.('desk')).toBe(true);
    }
    expect(manager.injectTelegramMessage('desk', 7, 'from the chat')).not.toBe(false);
    expect(manager.sendInput('desk', 'from a helper')).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(keys()).toEqual([]);
    expect(fs.statSync(file()).mode & 0o777).toBe(0o600);

    expect(manager.sendInput('desk', '2', undefined, true)).toBe(true);
    expect(manager.sendKey('desk', 'Escape')).toBe(true);
    expect(keys()).toEqual(['2', 'Enter', 'Escape']);

    calls.length = 0;
    manager = boot();
    await manager.recoverPendingInjects();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(keys()).toEqual([]);
    pane = BOX;
    // A new message does not overtake the waiting ones.
    expect(manager.sendInput('desk', 'the newest')).toBe(true);
    await vi.advanceTimersByTimeAsync(30_000);
    const typed = keys().filter((k) => k !== 'Enter');
    expect(typed).toEqual([`letter ${MENU.length}`, `letter ${LIMIT.length}`, expect.stringContaining('from the chat'), 'from a helper', 'the newest']);
    expect(keys().filter((k) => k === 'Enter')).toHaveLength(5);
    expect(fs.existsSync(file())).toBe(false);
    expect(report).not.toHaveBeenCalled();
  });

  it('says whether a text still waits: behind the menu yes, after a restart too, typed or replaced no', async () => {
    expect(manager.holdsTextFor('desk')).toBe(false);
    pane = MENU;
    expect(manager.sendInput('desk', 'from a helper')).toBe(true);
    expect([manager.holdsTextFor('desk'), manager.holdsTextFor('shelf')]).toEqual([true, false]);
    manager = boot();
    await manager.recoverPendingInjects();
    expect(manager.holdsTextFor('desk')).toBe(true);
    pane = BOX;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(keys()).toContain('from a helper');
    expect(manager.holdsTextFor('desk')).toBe(false);
    pane = MENU;
    expect(manager.sendInput('desk', 'for the old session')).toBe(true);
    tmuxId = '$2';
    await vi.advanceTimersByTimeAsync(10_000);
    expect(manager.holdsTextFor('desk')).toBe(false);
    expect(keys()).not.toContain('for the old session');
  });

  it('a message queued behind another one looks again when its turn comes, and a menu gets no late Enter', async () => {
    expect(manager.sendInput('desk', 'first\nin two lines')).toBe(true);
    expect(manager.sendInput('desk', 'second')).toBe(true);
    pane = MENU;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(keys()).toEqual(['first\nin two lines']);
    pane = BOX;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(keys()).toContain('second');
  });

  /** Sends as the app's way does: the answer follows this one message. */
  const follow = (text: string): { end?: string } => {
    let submitted = false; const out: { end?: string } = {};
    const onSubmitted = (): void => { submitted = true; };
    expect(manager.injectTelegramMessage('desk', 7, text, undefined, undefined, undefined, undefined, { onSubmitted })).toBe(true);
    void manager.followAcceptedMessage('desk', onSubmitted, () => submitted).then((end) => { out.end = end; });
    return out;
  };

  it('a message that fails is not credited with a newer one that waits in the ledger and arrives', async () => {
    expect(manager.sendInput('desk', 'first\nin two lines')).toBe(true);
    const a = follow('feed the cat');
    const inner = manager as unknown as { queuedNotTyped: Map<string, unknown>; paneStillCurrent(): boolean };
    inner.queuedNotTyped.set('desk', { conversationId: '7', deliveryId: 'newer' });
    vi.spyOn(manager, 'inboundDeliveryTransportState').mockReturnValue('consumed');
    vi.spyOn(inner, 'paneStillCurrent').mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(2_000); // long before the newer one is looked at
    expect(a.end).toBe('unknown');
  });

  it('two messages a menu holds back each follow their own ticket', async () => {
    expect(manager.sendInput('desk', 'first\nin two lines')).toBe(true);
    const a = follow('feed the cat');
    const b = follow('close the gate');
    pane = MENU;
    await vi.advanceTimersByTimeAsync(20_000);
    expect([a.end, b.end]).toEqual([undefined, undefined]);
    pane = BOX;
    await vi.advanceTimersByTimeAsync(40_000);
    expect([a.end, b.end]).toEqual(['submitted', 'submitted']);
    expect(keys().filter((k) => k.includes('feed the cat'))).toHaveLength(1);
  });

  it('what cannot wait is refused, so its sender keeps it', async () => {
    pane = MENU;
    vi.spyOn(manager, 'isSessionAlive').mockReturnValue(true);
    expect(manager.sendInput('desk', '')).toBe(false); // a bare Enter
    expect(manager.injectInternalControlCommand('desk', 'desk', '/clear')).toBe(false);
    expect(await manager.submitMomentumWake('desk', 7, '[telegram:7] wake up')).toBe(false);
    fs.mkdirSync(file(), { recursive: true }); // the list cannot be written
    expect(manager.sendInput('desk', 'no room for this')).toBe(false);
    expect(manager.consumeRefusedBeforeTyping('desk')).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(keys()).toEqual([]);
  });

  it('a menu nobody answers is told once and without a word of it; a replaced session never gets the message', async () => {
    pane = MENU;
    manager.sendInput('desk', 'private words');
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(report).not.toHaveBeenCalled(); // Claude Code closes its own question by then
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'SessionManager.openMenu' }));
    tmuxId = '$2';
    pane = BOX;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(keys()).toEqual([]);
    expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ feature: 'SessionManager.paneWrite' }));
    expect(JSON.stringify(report.mock.calls)).not.toMatch(/private words|proceed/);
  });

  it('a look without an answer from tmux, or a refusal before typing, loses no message', async () => {
    pane = MENU;
    manager.sendInput('desk', 'it waited');
    tmuxFails = ''; // no answer within the time
    pane = BOX;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(keys()).toEqual([]);
    const refuses = vi.spyOn(manager as unknown as { confinedWriteRefused(): boolean }, 'confinedWriteRefused').mockReturnValue(true);
    tmuxFails = null;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(refuses).toHaveBeenCalledTimes(1); // tried once, then a longer pause
    refuses.mockRestore();
    // Its sender must hear that the pane refuses: that is what starts the repair of a broken session.
    expect(manager.sendInput('desk', 'a newer one')).toBe(false);
    expect(manager.consumeRefusedBeforeTyping('desk')).toBe(true);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(keys()).toEqual(['it waited', 'Enter']);
    expect(manager.sendInput('desk', 'the next one')).toBe(true);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(keys()).toEqual(['it waited', 'Enter', 'the next one', 'Enter']);
    expect(report).not.toHaveBeenCalled();

    pane = MENU;
    manager.sendInput('desk', 'for a session that ends');
    tmuxFails = "can't find session: desk";
    await vi.advanceTimersByTimeAsync(5_000);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'SessionManager.paneWrite' }));
    expect(fs.existsSync(file())).toBe(false);
  });

  it('a message whose menu just closed does not land in what a person is typing', async () => {
    pane = MENU;
    manager.sendInput('desk', 'it waited');
    await vi.advanceTimersByTimeAsync(1_500);
    pane = BOX;
    manager.sendInput('desk', 'typed by\na person', undefined, true);
    await vi.advanceTimersByTimeAsync(600); // the list looks while the person's paste still waits for its Enter
    expect(keys()).toEqual(['typed by\na person']);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(keys()).toEqual(['typed by\na person', 'Enter', 'it waited', 'Enter']);
  });
});
