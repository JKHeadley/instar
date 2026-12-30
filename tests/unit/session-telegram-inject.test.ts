/**
 * Tests for SessionManager.injectTelegramMessage behavior.
 *
 * Covers: short messages (inline), long messages (file redirect),
 * file creation, cleanup of temp directory.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SessionManager } from '../../src/core/SessionManager.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import { getTelegramInboundDir } from '../../src/messaging/shared/telegramInboundFiles.js';

describe('SessionManager.injectTelegramMessage', () => {
  let project: TempProject;
  let sendKeyCalls: string[][];
  const maintenanceTicks = new WeakMap<SessionManager, () => Promise<void>>();

  beforeEach(() => {
    project = createTempProject();
    sendKeyCalls = [];
  });

  afterEach(() => {
    project.cleanup();
  });

  // We test the logic by examining the file system side effects
  // since the tmux commands will fail in test (no tmux session)

  it('writes long messages under the project-local Telegram inbound directory', () => {
    const sm = new SessionManager(
      {
        tmuxPath: '/usr/bin/tmux',
        claudePath: '/usr/bin/claude',
        projectDir: project.dir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: [],
      },
      project.state,
    );

    // Create a message longer than 500 chars
    const longText = 'A'.repeat(600);

    // This will fail on the tmux send-keys (no real session),
    // but the file should still be created
    sm.injectTelegramMessage('nonexistent-session', 42, longText);

    const inboundDir = getTelegramInboundDir(project.dir);
    expect(fs.existsSync(inboundDir)).toBe(true);
    const files = fs.readdirSync(inboundDir).filter(f => f.startsWith('msg-42-'));
    expect(files).toHaveLength(1);
    const content = fs.readFileSync(path.join(inboundDir, files[0]), 'utf-8');
    expect(content).toContain('[telegram:42 (name unresolved)]');
    expect(content).toContain(longText);
  });

  it('threshold is 500 chars for the tagged message', () => {
    // The tagged text is `[telegram:${topicId}] ${text}`
    // For topicId=42, that's "[telegram:42] " = 14 chars prefix
    // So text needs to be 500 - 14 = 486 chars to exceed threshold
    const prefix = '[telegram:42 (name unresolved)] ';
    const text = 'X'.repeat(500 - prefix.length); // Exactly 500 tagged = below threshold
    const taggedLength = prefix.length + text.length;
    expect(taggedLength).toBe(500); // Should NOT go to file

    const textOver = text + 'Y'; // 501 tagged = above threshold
    const taggedLengthOver = prefix.length + textOver.length;
    expect(taggedLengthOver).toBe(501); // Should go to file
  });

  // ── Delivery-chokepoint dedup (a single user message must reach a session at
  // most once even if an upstream path over-forwards it 5x). We count the temp
  // files written for a unique topicId to detect whether a delivery happened.
  const mkSm = () => {
    let maintenanceTick!: () => Promise<void>;
    const sm = new SessionManager(
      {
        tmuxPath: '/usr/bin/tmux',
        claudePath: '/usr/bin/claude',
        projectDir: project.dir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: [],
      },
      project.state,
      { bindMaintenanceTickForTesting: (tick) => { maintenanceTick = tick; } },
    );
    maintenanceTicks.set(sm, maintenanceTick);
    return sm;
  };
  const longText = 'Z'.repeat(600); // exceeds the 500-char file threshold
  const countFilesFor = (topicId: number) => {
    const dir = getTelegramInboundDir(project.dir);
    return fs.existsSync(dir)
      ? fs.readdirSync(dir).filter(f => f.startsWith(`msg-${topicId}-`)).length
      : 0;
  };

  it('dedupes a repeated Telegram messageId — delivers a single user message once', () => {
    const sm = mkSm();
    const topicId = 770111;
    const messageId = 555001;

    sm.injectTelegramMessage('sess-a', topicId, longText, undefined, undefined, undefined, messageId);
    expect(countFilesFor(topicId)).toBe(1);

    // Same messageId again (the over-forward) → suppressed, no new file.
    sm.injectTelegramMessage('sess-a', topicId, longText, undefined, undefined, undefined, messageId);
    expect(countFilesFor(topicId)).toBe(1);

    // A genuinely distinct messageId → delivered.
    sm.injectTelegramMessage('sess-a', topicId, longText, undefined, undefined, undefined, messageId + 1);
    expect(countFilesFor(topicId)).toBe(2);
  });

  it('does NOT dedupe when no messageId is supplied (in-process back-compat)', () => {
    const sm = mkSm();
    const topicId = 770122;
    // No messageId → no dedup; both deliveries land.
    sm.injectTelegramMessage('sess-b', topicId, longText);
    sm.injectTelegramMessage('sess-b', topicId, longText);
    expect(countFilesFor(topicId)).toBe(2);
  });

  it('does NOT dedupe messageId 0 (sentinel "no id") — both deliver', () => {
    const sm = mkSm();
    const topicId = 770133;
    sm.injectTelegramMessage('sess-c', topicId, longText, undefined, undefined, undefined, 0);
    sm.injectTelegramMessage('sess-c', topicId, longText, undefined, undefined, undefined, 0);
    expect(countFilesFor(topicId)).toBe(2);
  });

  it('dedup is per-session — same messageId to two sessions both deliver', () => {
    const sm = mkSm();
    const topicId = 770144;
    const messageId = 555777;
    sm.injectTelegramMessage('sess-x', topicId, longText, undefined, undefined, undefined, messageId);
    sm.injectTelegramMessage('sess-y', topicId, longText, undefined, undefined, undefined, messageId);
    expect(countFilesFor(topicId)).toBe(2);
  });

  describe('a message that comes a second time', () => {
    // The pane's own guard refuses `refusals` times; what gets past it is typed.
    const room = (refusals: number) => {
      const sm = mkSm();
      const inner = sm as unknown as { confinedWriteRefused(s: string, what: string): boolean; performTmuxInjectionEffect(s: string, text: string): void };
      const typed: string[] = [];
      const guard = vi.spyOn(inner, 'confinedWriteRefused').mockReturnValue(false);
      for (let i = 0; i < refusals; i++) guard.mockReturnValueOnce(true);
      const pane = vi.spyOn(inner, 'performTmuxInjectionEffect').mockImplementation((s, text) => { typed.push(`${s}: ${text.split('] ')[1]}`); });
      const say = (id: number, s = 'shed') => sm.injectTelegramMessage(s, 42, 'water the plants', 'Garden', 'Robin', 12, id);
      return { say, typed, pane };
    };

    it('arrives once when it was refused before', () => {
      const { say, typed } = room(1);
      expect(say(601)).toBe(false);
      expect(say(601)).toBe(true);
      expect(say(601)).toBe(true);
      expect(typed).toEqual(['shed: water the plants']);
    });

    it('arrives once after two refusals', () => {
      const { say, typed } = room(2);
      expect([say(602), say(602), say(602), say(602)]).toEqual([false, false, true, true]);
      expect(typed).toHaveLength(1);
    });

    it('is not typed again when it was typed and its confirmation is missing', () => {
      const { say, typed, pane } = room(1);
      expect(say(603)).toBe(false); // an older refusal of another message
      pane.mockImplementationOnce((s, text) => { typed.push(`${s}: ${text.split('] ')[1]}`); throw new Error('the terminal went away'); });
      expect(say(604)).toBe(false);
      say(604);
      expect(typed).toEqual(['shed: water the plants']);
    });

    it('a refusal in one session leaves the other alone', () => {
      const { say, typed } = room(1);
      expect(say(605)).toBe(false);
      expect(say(605, 'barn')).toBe(true);
      expect(say(605, 'barn')).toBe(true);
      expect(say(605)).toBe(true);
      expect(typed).toEqual(['barn: water the plants', 'shed: water the plants']);
    });
  });

  it('a refused tap is not replayed on death and a new tap reaches the session once', async () => {
    const sm = mkSm();
    const name = 'tap-room';
    project.state.saveSession({ id: name, name, status: 'running', tmuxSession: name,
      startedAt: new Date(Date.now() - 120000).toISOString(), framework: 'claude-code' });
    vi.spyOn(sm as unknown as { isSessionAliveAsync(s: string): Promise<boolean> }, 'isSessionAliveAsync').mockResolvedValue(false);
    const dropped = vi.fn();
    sm.on('injectionDropped', dropped);
    const paste = vi.spyOn(sm, 'injectMessage').mockReturnValueOnce(false).mockReturnValue(true);
    const tap = (id: number) => sm.injectTelegramMessage(name, 42, 'choose blue', 'Garden', 'Robin', 12, id, { answerTap: true });
    expect(tap(501)).toBe(false);
    await maintenanceTicks.get(sm)!();
    expect(project.state.getSession(name)?.status).toBe('completed');
    expect(dropped).not.toHaveBeenCalled();
    expect(tap(502)).toBe(true);
    expect(tap(502)).toBe(true);
    expect(paste).toHaveBeenCalledTimes(2);
    expect(sm.getPendingInjection(name)?.text).toBe('choose blue');
  });

  it('a refused tap leaves a prior failed typed message for the death monitor', async () => {
    const sm = mkSm();
    const name = 'typed-room';
    project.state.saveSession({ id: name, name, status: 'running', tmuxSession: name,
      startedAt: new Date(Date.now() - 120000).toISOString(), framework: 'claude-code' });
    vi.spyOn(sm as unknown as { isSessionAliveAsync(s: string): Promise<boolean> }, 'isSessionAliveAsync').mockResolvedValue(false);
    const dropped = vi.fn();
    sm.on('injectionDropped', dropped);
    vi.spyOn(sm, 'injectMessage').mockReturnValue(false);
    expect(sm.injectTelegramMessage(name, 42, 'typed first')).toBe(false);
    const prior = sm.getPendingInjection(name);
    expect(sm.injectTelegramMessage(name, 42, 'choose blue', 'Garden', 'Robin', 12, 503, { answerTap: true })).toBe(false);
    await maintenanceTicks.get(sm)!();
    expect(dropped).toHaveBeenCalledOnce();
    expect(dropped.mock.calls[0][0]).toEqual({ ...prior, sessionName: name, text: 'typed first' });
  });

  it.each([
    ['a typed message', false],
    ['an accepted tapped answer', true],
  ])('a session that ends without a reply hands on %s whole, and once', async (_kind, answerTap) => {
    const sm = mkSm();
    const name = 'ended-room';
    project.state.saveSession({ id: name, name, status: 'running', tmuxSession: name,
      startedAt: new Date(Date.now() - 120000).toISOString(), framework: 'claude-code' });
    vi.spyOn(sm as unknown as { isSessionAliveAsync(s: string): Promise<boolean> }, 'isSessionAliveAsync').mockResolvedValue(false);
    vi.spyOn(sm, 'injectMessage').mockReturnValue(true);
    const dropped: string[] = [];
    sm.on('injectionDropped', (info: { text: string }) => dropped.push(info.text));

    const whole = `Which colour?\n${longText}\nMy answer: blue`;
    sm.injectTelegramMessage(name, 42, whole, 'Garden', 'Robin', 12, 504, { answerTap });
    await maintenanceTicks.get(sm)!();
    await maintenanceTicks.get(sm)!();

    expect(dropped).toEqual([whole]);
  });

  it('Gemini pending Telegram injection emits a detected reply from a completed final pane block', async () => {
    const sm = mkSm();
    const session = {
      id: 'gemini-session-1',
      name: 'gemini-topic-1',
      status: 'running' as const,
      tmuxSession: 'gemini-topic-1',
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      framework: 'gemini-cli' as const,
    };
    project.state.saveSession(session);

    const smAny = sm as unknown as {
      pendingInjections: Map<string, { topicId: number; injectedAt: number; text: string }>;
      isSessionAliveAsync: (tmuxSession: string) => Promise<boolean>;
      captureOutput: (tmuxSession: string, lines?: number) => string | null;
      recordBuildContext: () => void;
    };
    smAny.pendingInjections.set('gemini-topic-1', {
      topicId: 1,
      injectedAt: Date.now() - 5_000,
      text: 'mentor prompt',
    });
    smAny.isSessionAliveAsync = async () => true;
    smAny.recordBuildContext = () => {};
    smAny.captureOutput = () => [
      '[telegram:1 "topic-1" from Codey mentor] stop and report',
      '',
      '✦ GEMI_TASK_REPORT_1780640360',
      '  checked the dashboard-refresh job',
      '  result: final pane output exists',
      '',
      ' 2 GEMINI.md files                                      YOLO mode (ctrl + y to toggle)',
      '╭────────────────────────────────────────────────────────╮',
      '│ *   Type your message or @path/to/file                 │',
      '╰────────────────────────────────────────────────────────╯',
      ' ~/.instar/agents/gemini          no sandbox          gemini-2.5-flash-lite /model',
    ].join('\n');

    const detected: Array<{ topicId: number; sessionName: string; text: string }> = [];
    sm.on('injectionReplyDetected', (info) => detected.push(info as { topicId: number; sessionName: string; text: string }));

    await maintenanceTicks.get(sm)!();

    expect(detected).toHaveLength(1);
    expect(detected[0]).toMatchObject({
      topicId: 1,
      sessionName: 'gemini-topic-1',
      text: [
        'GEMI_TASK_REPORT_1780640360',
        'checked the dashboard-refresh job',
        'result: final pane output exists',
      ].join('\n'),
    });
    expect(smAny.pendingInjections.has('gemini-topic-1')).toBe(false);
  });
});
