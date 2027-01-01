/**
 * A running Codex session at its usage limit is moved like a Claude one.
 *
 * The screen is a real one of Codex 0.180.0 (30 December 2026, an empty folder, an invented model
 * name). Before this, the wall detector knew Claude's banner only: Codex sessions stood at their
 * limit and refused every turn while another account had room.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectUsageWall } from '../../src/monitoring/rateLimitDetection.js';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';
import { UsageWallRescue, type UsageWallRescueDeps } from '../../src/core/UsageWallRescue.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const SCREEN = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'usage-wall', 'codex-usage-limit-2026-12-30.txt'), 'utf-8');
const LIMIT = SCREEN.split('\n').find((l) => l.startsWith('■'))!;
const BOX = '› Ask Codex to do anything';
const after = (...rows: string[]): string => SCREEN.replace(LIMIT, [LIMIT, '', ...rows].join('\n'));
const NOW = Date.parse('2026-12-30T21:20:00Z');

describe('Codex at its usage limit, on its real screen', () => {
  it('is seen', () => {
    expect(detectUsageWall(SCREEN)).toBe(true);
  });

  it('is seen when a narrow window wraps the line, and with a reset on another day', () => {
    expect(detectUsageWall(SCREEN.replace(LIMIT, LIMIT.replace(' to purchase', '\n  to purchase')))).toBe(true);
    expect(detectUsageWall(SCREEN.replace('1:16 PM.', 'Dec 9th, 2026 11:27 PM.'))).toBe(true);
  });

  it('is seen after a newer message that was refused too', () => {
    expect(detectUsageWall(after('› And the second word?', '', LIMIT))).toBe(true);
  });

  it.each([
    ['it answered since', '• Here is the word.'],
    ['it is working', '• Working (3s • esc to interrupt)'],
    ['a newer message has no answer yet', '› And the second word?'],
    ['a person stopped it', '■ Conversation interrupted - tell the model what to do differently.'],
  ])('is not a wall when %s', (_why, row) => {
    expect(detectUsageWall(after(row))).toBe(false);
  });

  it('is not a wall while text stands in the input box: a move would lose it', () => {
    expect(detectUsageWall(SCREEN.replace(BOX, '› half a sentence'))).toBe(false);
  });

  it('is not a wall when the line is only quoted', () => {
    const quoted = (...rows: string[]): string => SCREEN.replace(LIMIT, rows.join('\n'));
    expect(detectUsageWall(quoted(`  ${LIMIT}`))).toBe(false); // second row of a message or an answer
    expect(detectUsageWall(quoted(`› ${LIMIT}`))).toBe(false);
    expect(detectUsageWall(quoted(`• ${LIMIT}`))).toBe(false);
    expect(detectUsageWall(quoted('• Ran cat notes.txt', `  └ ${LIMIT}`))).toBe(false);
  });
});

describe('from the screen to the move', () => {
  let watchdog: SessionWatchdog | undefined;
  afterEach(() => { watchdog?.stop(); watchdog = undefined; });

  const account = (id: string, used: number, framework = 'codex-cli'): SubscriptionAccount => ({
    id, nickname: id, email: `${id}@example.com`, provider: 'openai', framework, configHome: `/h/.codex-${id}`, status: 'active',
    lastQuota: { sevenDay: { utilizationPct: used, resetsAt: '2027-01-02T00:00:00Z' }, measuredAt: new Date(NOW - 60_000).toISOString() },
  } as SubscriptionAccount);

  function setup(accounts: SubscriptionAccount[], swap: UsageWallRescueDeps['swap']) {
    let now = NOW;
    const notices: string[] = [];
    const moved = vi.fn(swap);
    const rescue = new UsageWallRescue({
      readConfig: () => ({}), now: () => now,
      listAccounts: () => accounts.map((a) => ({ ...a, lastQuota: { ...a.lastQuota!, measuredAt: new Date(now - 60_000).toISOString() } })),
      getSession: () => ({ subscriptionAccountId: 'full', framework: 'codex-cli', model: null }),
      configHomeForSession: () => undefined, resolveDefaultAccountId: async () => null,
      swap: moved, notifyUser: (_s, text) => { notices.push(text); return true; },
    });
    return { rescue, moved, notices, later: (ms: number) => { now += ms; } };
  }

  it('the watchdog reports the session, and it is moved to the account with room', async () => {
    const sm = { listRunningSessions: () => [], captureOutput: () => SCREEN, isSessionAlive: () => true, usageWallFromTranscript: () => null } as any;
    watchdog = new SessionWatchdog({
      stateDir: '/tmp/test-watchdog-usage-wall-codex', sessions: { tmuxPath: 'tmux' }, monitoring: { watchdog: { enabled: true, rateLimitSettleMs: 0 } },
    } as any, sm, {} as any);
    const { rescue, moved } = setup([account('full', 100), account('roomy', 60)], async () => ({ swapped: true, toAccountId: 'roomy', reason: 'swapped-and-resumed' }));
    const outcomes: Array<Promise<string>> = [];
    watchdog.on('usage-wall', (name: string) => { outcomes.push(rescue.onUsageWall(name)); });
    watchdog.checkRateLimited('codex-one');
    watchdog.checkRateLimited('codex-one');
    expect(await Promise.all(outcomes)).toEqual(['swapped']);
    expect(moved).toHaveBeenCalledWith(expect.objectContaining({ sessionName: 'codex-one', exhaustedAccountId: 'full', framework: 'codex-cli' }));
  });

  it('with no room on another Codex account it stays as it is, and nobody is told that it carries on by itself', async () => {
    const { rescue, moved, notices } = setup([account('full', 100), account('also-full', 97), account('claude', 10, 'claude-code')], async () => ({ swapped: false, toAccountId: null, reason: 'no-eligible-alternate' }));
    expect(await rescue.onUsageWall('codex-one')).toBe('disabled');
    expect(moved).not.toHaveBeenCalled();
    expect(notices).toEqual([]);
    expect(rescue.describeWall('codex-one')).toBeNull();
  });

  it('when the room is gone at the moment of the move, nobody is told so either', async () => {
    const { rescue, notices } = setup([account('full', 100), account('roomy', 60)], async () => ({ swapped: false, toAccountId: null, reason: 'no-eligible-alternate' }));
    expect(await rescue.onUsageWall('codex-one')).toBe('disabled');
    expect(notices).toEqual([]);
    expect(rescue.describeWall('codex-one')).toBeNull();
  });

  it('a session that cannot be moved is tried less and less often, without a notice', async () => {
    const { rescue, moved, notices, later } = setup([account('full', 100), account('roomy', 60)], async () => ({ swapped: false, toAccountId: 'roomy', reason: 'conversation-not-carried' }));
    for (let i = 0; i < 12 * 12; i++) { await rescue.onUsageWall('codex-one'); later(5 * 60_000); } // every five minutes for twelve hours
    expect(moved).toHaveBeenCalledTimes(5);
    expect(notices).toEqual([]);
  });
});
