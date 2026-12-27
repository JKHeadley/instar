/**
 * Tests for Slack workspace mode behavior:
 * - dedicated vs shared mode defaults
 * - mention-only response filtering
 * - auto-join channel behavior
 * - @mention stripping from message text
 *
 * Drives the real SlackAdapter; only its calls to Slack are replaced.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const BOT_ID = 'U0BOT123';
const USER_ID = 'U0USER45';

interface ModeConfig {
  workspaceMode?: 'dedicated' | 'shared';
  autoJoinChannels?: boolean;
  respondMode?: 'all' | 'mention-only';
}

let stateDir: string;

beforeEach(() => {
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-mode-'));
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/SlackWorkspaceMode.test.ts' });
});

function makeAdapter(config: ModeConfig): SlackAdapter {
  return new SlackAdapter({ botToken: 'xoxb-test', appToken: 'xapp-test', authorizedUserIds: [USER_ID], ...config }, stateDir);
}

/** What the session gets when a person writes `text`; undefined when the adapter does not take the message. */
async function received(text: string, opts: ModeConfig & { channelId?: string; botUserId?: string | null }): Promise<string | undefined> {
  const { channelId = 'C123', botUserId = BOT_ID, ...config } = opts;
  const adapter = makeAdapter(config);
  const contents: string[] = [];
  adapter.onMessage(async (message) => { contents.push(message.content); });
  Object.assign(adapter, {
    botUserId,
    apiClient: { call: async () => ({ ok: true }) },
    getUserInfo: async () => ({ id: USER_ID, name: 'Sam Sample' }),
  });
  await (adapter as unknown as { _handleMessage(event: Record<string, unknown>): Promise<void> })
    ._handleMessage({ user: USER_ID, text, channel: channelId, ts: '1774829441.000001' });
  expect(contents.length).toBeLessThanOrEqual(1);
  return contents[0];
}

describe('Workspace Mode Defaults', () => {
  it.each<[string, ModeConfig, { mode: string; autoJoinChannels: boolean; respondMode: string }]>([
    ['dedicated mode: auto-join on, respond to all', { workspaceMode: 'dedicated' }, { mode: 'dedicated', autoJoinChannels: true, respondMode: 'all' }],
    ['shared mode: no auto-join, mention-only', { workspaceMode: 'shared' }, { mode: 'shared', autoJoinChannels: false, respondMode: 'mention-only' }],
    ['defaults to dedicated when not specified', {}, { mode: 'dedicated', autoJoinChannels: true, respondMode: 'all' }],
    ['explicit overrides beat shared mode defaults', { workspaceMode: 'shared', autoJoinChannels: true, respondMode: 'all' }, { mode: 'shared', autoJoinChannels: true, respondMode: 'all' }],
    ['dedicated mode with mention-only override', { workspaceMode: 'dedicated', respondMode: 'mention-only' }, { mode: 'dedicated', autoJoinChannels: true, respondMode: 'mention-only' }],
  ])('%s', (_name, config, expected) => {
    expect(makeAdapter(config).getWorkspaceConfig()).toEqual(expected);
  });
});

describe('Bot mention stripping', () => {
  it.each([
    ['start of message', `<@${BOT_ID}> do something`, 'do something'],
    ['middle of message', `hey <@${BOT_ID}> do something`, 'hey do something'],
    ['every place it stands', `<@${BOT_ID}> and <@${BOT_ID}> again`, 'and again'],
  ])('strips the @mention from the %s', async (_name, text, expected) => {
    expect(await received(text, { respondMode: 'all' })).toBe(expected);
  });

  it('preserves the text when nothing in it mentions the bot', async () => {
    expect(await received('<@U0OTHER99> just a message', { respondMode: 'all' })).toBe('<@U0OTHER99> just a message');
  });

  it('preserves the text while the bot id is unknown', async () => {
    expect(await received(`<@${BOT_ID}> hello`, { respondMode: 'all', botUserId: null })).toBe(`<@${BOT_ID}> hello`);
  });
});

describe('Mention-Only Mode Message Routing', () => {
  it('skips channel messages that do not mention the bot', async () => {
    expect(await received('hello everyone', { respondMode: 'mention-only' })).toBeUndefined();
    expect(await received('<@U0OTHER99> hello', { respondMode: 'mention-only' })).toBeUndefined();
  });

  it('processes channel messages that mention the bot, also in the middle', async () => {
    expect(await received(`please <@${BOT_ID}> help me`, { respondMode: 'mention-only' })).toBe('please help me');
  });

  it('takes no channel message while the bot id is unknown', async () => {
    expect(await received(`<@${BOT_ID}> hello`, { respondMode: 'mention-only', botUserId: null })).toBeUndefined();
  });

  it('always processes DMs, even without a bot id', async () => {
    expect(await received('hello', { respondMode: 'mention-only', channelId: 'D123' })).toBe('hello');
    expect(await received('hello', { respondMode: 'mention-only', channelId: 'D123', botUserId: null })).toBe('hello');
  });
});
