import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/**
 * Regression tests for server-down notification rate limiting.
 *
 * The "server down" Telegram notification should:
 * 1. Send at most one notification per outage (existing behavior)
 * 2. Enforce a cross-outage cooldown (30 min) so flap cycles
 *    (down→up→down) during overnight Power Nap don't spam the user
 *
 * Drives the real TelegramLifeline through its supervisor's serverDown/serverUp events;
 * only the Telegram send and the two server calls made on serverUp are replaced.
 */

const START = Date.parse('2026-03-30T01:00:00Z');
const MINUTE = 60_000;

describe('server-down notification rate limiting', () => {
  let dir: string;
  let savedHome: string | undefined;
  let sent: string[];

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'server-down-limit-'));
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({
      agentName: 'test', port: 4999, authToken: 'tok',
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:test-token', chatId: '-100123' } }],
    }));
    const cliDir = path.join(dir, 'home', '.claude', 'local');
    fs.mkdirSync(cliDir, { recursive: true });
    fs.writeFileSync(path.join(cliDir, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    savedHome = process.env['HOME'];
    process.env['HOME'] = path.join(dir, 'home');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    sent = [];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (savedHome === undefined) delete process.env['HOME']; else process.env['HOME'] = savedHome;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/server-down-notification-rate-limit' });
  });

  /** A lifeline process on this agent's state directory; a second call is a restart. */
  async function startLifeline() {
    const { _resetFrameworkBinaryCache } = await import('../../src/core/Config.js');
    _resetFrameworkBinaryCache();
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const lifeline = new TelegramLifeline(dir) as unknown as { supervisor: EventEmitter };
    Object.assign(lifeline, {
      sendToTopic: async (_topicId: number, text: string) => { sent.push(text); },
      proveIngressSecret: async () => {},
      replayQueue: async () => {},
    });
    return {
      down: (minutes: number) => {
        vi.setSystemTime(START + minutes * MINUTE);
        lifeline.supervisor.emit('serverDown', 'Health check failed');
      },
      up: () => { lifeline.supervisor.emit('serverUp'); },
    };
  }

  it('sends the first notification and suppresses a duplicate within the same outage', async () => {
    const lifeline = await startLifeline();
    lifeline.down(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('Server went down: Health check failed');

    // Past the cooldown but still the same outage: only the per-outage rule can hold it back.
    lifeline.down(31);
    expect(sent).toHaveLength(1);
  });

  it('suppresses notification after flap within cooldown window', async () => {
    const lifeline = await startLifeline();
    lifeline.down(0);
    lifeline.up();
    lifeline.down(15);
    expect(sent).toHaveLength(1);
  });

  it('allows notification after cooldown window expires', async () => {
    const lifeline = await startLifeline();
    lifeline.down(0);
    lifeline.up();
    lifeline.down(31);
    expect(sent).toHaveLength(2);
  });

  it('handles rapid flap cycles (Power Nap pattern)', async () => {
    const lifeline = await startLifeline();
    // Overnight: the server goes down and up every 15 minutes for 3 hours.
    for (let cycle = 0; cycle < 12; cycle++) {
      lifeline.down(cycle * 15);
      lifeline.up();
    }
    // t=0 (send), t=15 (suppress), t=30 (send), ... = 6, not 12.
    expect(sent).toHaveLength(6);
  });

  it('persists and restores cooldown state across restarts', async () => {
    (await startLifeline()).down(0);

    const restarted = await startLifeline();
    restarted.up();
    restarted.down(10);
    expect(sent).toHaveLength(1);
    restarted.up();
    restarted.down(31);
    expect(sent).toHaveLength(2);
  });
});
