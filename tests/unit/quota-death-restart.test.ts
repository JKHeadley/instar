/**
 * A message to a conversation whose session ended at a usage limit.
 *
 * Before: the message got one notice and nothing was started, and neither did the
 * next message. Now it starts the conversation again on another account. When every
 * account reads full it starts nothing and says so. When nothing is known, it says so
 * once, and the next message starts it. Drives the real inbound handler of server.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { RESPAWN_COLLISION_NOTICE } from '../../src/messaging/ColdStartFallbackReply.js';
import { LIMIT_MAY_STILL_HOLD_NOTICE, SESSION_RESTARTING_NOTICE, allAccountsFullNotice } from '../../src/messaging/userNotices.js';
import { wireTelegramRouting } from '../../src/commands/server.js';
import type { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import type { Message } from '../../src/core/types.js';

const fixture = vi.hoisted(() => ({ inboundDir: '' }));
vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>()),
  getTelegramInboundDir: () => {
    if (!fixture.inboundDir) throw new Error('test inbound fixture is not active');
    return fixture.inboundDir;
  },
}));
// A real start would render identity files into the checkout the tests run in.
vi.mock('../../src/core/IdentityRenderer.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/core/IdentityRenderer.js')>(),
  ensureFrameworkIdentityFile: vi.fn(() => null),
}));
beforeEach(() => { fixture.inboundDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-quota-restart-')); });
afterEach(async () => {
  await new Promise<void>((resolve) => setImmediate(resolve));
  vi.restoreAllMocks();
  const directory = fixture.inboundDir; fixture.inboundDir = '';
  SafeFsExecutor.safeRmSync(directory, { recursive: true, force: true, operation: 'tests/unit/quota-death-restart.test.ts:cleanup' });
});

/** The server gives an unanswered message in again by itself. */
const repeated = (id: string, content: string): Message => {
  const again = message(`replay-${id}`, content);
  return { ...again, metadata: { ...again.metadata, viaLifeline: true, replay: true } };
};
const QUOTA_TAIL = 'Usage limit reached, resets at 8am';
const message = (id: string, content: string): Message => ({
  id, userId: '1001', content,
  channel: { type: 'telegram', identifier: '458' },
  receivedAt: '2026-07-11T00:00:00Z',
  metadata: { messageThreadId: 458, telegramUserId: 1001, firstName: 'Sam' },
} as Message);

function setup(opts: {
  output?: string;
  full?: { nextResetMs: number | null } | null;
  endedOn?: string;
  another?: boolean;
  spawn?: () => Promise<string>;
  alive?: boolean;
} = {}) {
  const sent: string[] = [];
  const spawnInteractiveSession = vi.fn(opts.spawn ?? (async () => 'replacement-session'));
  const allAccountsFull = vi.fn((): { nextResetMs: number | null } | null => opts.full ?? null);
  const startsOnAnotherAccount = vi.fn(() => opts.another ?? true);
  const adapter = {
    onTopicMessage: null as null | ((m: Message) => Promise<void>),
    isAuthorizedSender: () => true,
    handleCommand: async () => false,
    getTopicName: () => 'garden-plan',
    getSessionForTopic: () => 'ended-session',
    getTopicHistory: () => [],
    getLifelineTopicId: () => null,
    resolveTopicName: async () => 'garden-plan',
    registerTopicSession: vi.fn(),
    trackMessageInjection: () => {},
    sendToTopic: async (_topicId: number, text: string) => { sent.push(text); },
    isPolling: false,
  };
  const sessionManager = {
    isSessionAlive: () => opts.alive ?? false,
    requiresCodexGenerationRespawn: () => false,
    captureOutput: () => opts.output ?? QUOTA_TAIL,
    clearSessionFrameworkCache: vi.fn(),
    latestTopicSession: () => (opts.endedOn ? { subscriptionAccountId: opts.endedOn } : undefined),
    allAccountsFull,
    startsOnAnotherAccount,
    spawnInteractiveSession,
    injectTelegramMessage: vi.fn(),
  } as unknown as SessionManager;
  wireTelegramRouting(adapter as unknown as TelegramAdapter, sessionManager);
  return { sent, spawnInteractiveSession, allAccountsFull, startsOnAnotherAccount, adapter };
}
/** What the new session is given: the text itself, or the file its first line points to. */
const handedOver = (spawn: ReturnType<typeof vi.fn>): string => {
  const prompt = String(spawn.mock.calls[0][0]);
  const pointer = prompt.match(/\[IMPORTANT: Read (.+?) —/);
  return pointer ? fs.readFileSync(pointer[1], 'utf8') : prompt;
};
const startOptions = (spawn: ReturnType<typeof vi.fn>) => spawn.mock.calls[0][2] as { avoidAccountId?: string };

describe('a message to a conversation that ended at a usage limit', () => {
  it('starts it again with that message and asks for another account than the ended one', async () => {
    const t = setup({ endedOn: 'ended-account' });
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.adapter.registerTopicSession).toHaveBeenCalled());

    expect(t.spawnInteractiveSession).toHaveBeenCalledTimes(1);
    expect(handedOver(t.spawnInteractiveSession)).toContain('Please water the roses');
    expect(startOptions(t.spawnInteractiveSession).avoidAccountId).toBe('ended-account');
    expect(t.sent).toEqual([SESSION_RESTARTING_NOTICE]);
  });

  it('starts an ordinary session when the ended one had no account on record', async () => {
    const t = setup();
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.adapter.registerTopicSession).toHaveBeenCalled());
    expect(t.spawnInteractiveSession).toHaveBeenCalledTimes(1);
    expect(startOptions(t.spawnInteractiveSession).avoidAccountId).toBeUndefined();
  });

  it('starts once for two quick messages, and the second waits for the new session', async () => {
    let release!: (name: string) => void;
    const held = new Promise<string>((resolve) => { release = resolve; });
    const t = setup({ endedOn: 'ended-account', spawn: () => held });
    await t.adapter.onTopicMessage!(message('tg-1', 'first message'));
    await vi.waitFor(() => expect(t.spawnInteractiveSession).toHaveBeenCalledTimes(1));
    await t.adapter.onTopicMessage!(message('tg-2', 'second message'));
    expect(t.spawnInteractiveSession).toHaveBeenCalledTimes(1);
    expect(t.sent.filter((text) => text.startsWith('Session is still starting up'))).toHaveLength(1);
    expect(t.sent).not.toContain(RESPAWN_COLLISION_NOTICE);
    release('replacement-session');
    await vi.waitFor(() => expect(t.adapter.registerTopicSession).toHaveBeenCalled());
  });

  it('starts nothing when every account reads full, and asks for the message again after the reset', async () => {
    const reset = Date.now() + 3 * 60 * 60_000;
    const t = setup({ endedOn: 'ended-account', full: { nextResetMs: reset } });
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.sent).toHaveLength(1));
    expect(t.spawnInteractiveSession).not.toHaveBeenCalled();
    // The clock time with its zone, because the reader may sit elsewhere.
    const clock = new Date(reset).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    expect(t.sent[0]).toContain(clock);
    expect(t.sent[0]).toContain('please send it again after that');
    // Nothing is left behind that would block the next message.
    await t.adapter.onTopicMessage!(message('tg-2', 'And the tulips'));
    await vi.waitFor(() => expect(t.sent).toHaveLength(2));
    expect(t.sent).not.toContain(RESPAWN_COLLISION_NOTICE);
  });

  it.each(['the start would land on the same login', 'the accounts cannot be read'])('says once that the limit may still hold when %s, and starts with the next message', async (why) => {
    const t = setup({ another: false });
    if (why === 'the accounts cannot be read') t.allAccountsFull.mockImplementation(() => { throw new Error('unreadable'); });
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.sent).toEqual([LIMIT_MAY_STILL_HOLD_NOTICE]));
    expect(t.spawnInteractiveSession).not.toHaveBeenCalled();

    await t.adapter.onTopicMessage!(message('tg-2', 'And the tulips'));
    await vi.waitFor(() => expect(t.adapter.registerTopicSession).toHaveBeenCalledTimes(1));
    expect(handedOver(t.spawnInteractiveSession)).toContain('And the tulips');
    expect(t.sent).toEqual([LIMIT_MAY_STILL_HOLD_NOTICE, SESSION_RESTARTING_NOTICE]);

    // That one ended at the limit as well: no second promise in a row without saying so first.
    let n = 3;
    await vi.waitFor(async () => {
      await t.adapter.onTopicMessage!(message(`tg-${n++}`, 'And the lawn'));
      expect(t.sent.at(-1)).toBe(LIMIT_MAY_STILL_HOLD_NOTICE);
    });
    expect(t.spawnInteractiveSession).toHaveBeenCalledTimes(1);
  });

  it("does not take the server's own repeat for the person's next message", async () => {
    const t = setup({ endedOn: 'ended-account', another: false });
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.sent).toEqual([LIMIT_MAY_STILL_HOLD_NOTICE]));
    await t.adapter.onTopicMessage!(repeated('tg-1', 'Please water the roses'));
    // Another account has room meanwhile: still the person's turn, as the notice says.
    t.startsOnAnotherAccount.mockReturnValue(true);
    await t.adapter.onTopicMessage!(repeated('tg-1', 'Please water the roses'));
    expect(t.spawnInteractiveSession).not.toHaveBeenCalled();
    expect(t.sent).toEqual([LIMIT_MAY_STILL_HOLD_NOTICE]);

    await t.adapter.onTopicMessage!(message('tg-2', 'And the tulips'));
    await vi.waitFor(() => expect(t.adapter.registerTopicSession).toHaveBeenCalledTimes(1));
    expect(handedOver(t.spawnInteractiveSession)).toContain('And the tulips');
    expect(t.sent).toEqual([LIMIT_MAY_STILL_HOLD_NOTICE, SESSION_RESTARTING_NOTICE]);
  });

  it('tells the person on a repeat when nobody has told them yet, and only once', async () => {
    const t = setup({ endedOn: 'ended-account', full: { nextResetMs: null } });
    await t.adapter.onTopicMessage!(repeated('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.sent).toEqual([allAccountsFullNotice(null)]));
    await t.adapter.onTopicMessage!(repeated('tg-1', 'Please water the roses'));
    expect(t.sent).toEqual([allAccountsFullNotice(null)]);
    expect(t.spawnInteractiveSession).not.toHaveBeenCalled();
  });

  it('forgets what it said once the conversation runs again', async () => {
    const opts = { another: false, alive: false };
    const t = setup(opts);
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.sent).toEqual([LIMIT_MAY_STILL_HOLD_NOTICE]));
    opts.alive = true;
    await t.adapter.onTopicMessage!(message('tg-2', 'And the tulips'));
    opts.alive = false;
    await t.adapter.onTopicMessage!(message('tg-3', 'And the lawn'));
    await vi.waitFor(() => expect(t.sent).toEqual([LIMIT_MAY_STILL_HOLD_NOTICE, LIMIT_MAY_STILL_HOLD_NOTICE]));
    expect(t.spawnInteractiveSession).not.toHaveBeenCalled();
  });

  it('starts at once with the message sent after the reset, also on the same login', async () => {
    const t = setup({ endedOn: 'ended-account', another: false });
    t.allAccountsFull.mockReturnValueOnce({ nextResetMs: null });
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.sent).toEqual([allAccountsFullNotice(null)]));
    await t.adapter.onTopicMessage!(message('tg-2', 'And the tulips'));
    await vi.waitFor(() => expect(t.adapter.registerTopicSession).toHaveBeenCalled());
    expect(t.sent).toEqual([allAccountsFullNotice(null), SESSION_RESTARTING_NOTICE]);
  });

  it('names no time when the next reset is not known', async () => {
    const t = setup({ full: { nextResetMs: null } });
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.sent).toEqual([allAccountsFullNotice(null)]));
    expect(t.spawnInteractiveSession).not.toHaveBeenCalled();
  });

  it('leaves a session that ended for another reason as it was', async () => {
    const t = setup({ output: 'plain shell prompt', endedOn: 'ended-account', full: { nextResetMs: null } });
    await t.adapter.onTopicMessage!(message('tg-1', 'Please water the roses'));
    await vi.waitFor(() => expect(t.adapter.registerTopicSession).toHaveBeenCalled());
    expect(t.allAccountsFull).not.toHaveBeenCalled();
    expect(startOptions(t.spawnInteractiveSession).avoidAccountId).toBeUndefined();
  });
});
