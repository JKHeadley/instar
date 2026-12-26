/**
 * Messages sent while Slack is cut off are found afterwards, also when the server restarts during the
 * outage. The resume heartbeat goes on saving once a minute while Slack is away, so the time of the
 * last save says nothing about the last message that arrived. Made-up channels, no network.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const socket = vi.hoisted(() => ({ firstDialFails: false, handlers: null as null | { onConnected(): void; onDisconnected(reason: string): void } }));
vi.mock('../../src/messaging/slack/SocketModeClient.js', () => ({
  SocketModeClient: class {
    constructor(_api: unknown, handlers: typeof socket.handlers) { socket.handlers = handlers; }
    async connect(): Promise<void> {
      if (socket.firstDialFails) socket.handlers!.onDisconnected('failed dial');
      socket.handlers!.onConnected();
    }
    async disconnect(): Promise<void> {}
  },
}));
const { SlackAdapter } = await import('../../src/messaging/slack/SlackAdapter.js');

const START = Date.parse('2026-03-02T09:00:00Z'), MINUTE = 60_000;
const CHANNEL = 'C_MADE_UP', THREAD = `${CHANNEL}:1700000000.000100`;
const ts = (atMs: number) => (atMs / 1000).toFixed(6);
let stateDir: string;
let history: Array<{ user?: string; bot_id?: string; text: string; ts: string }>;
let refuse: boolean;
const running: Array<{ stop(): Promise<void> }> = [];

/** A server start: a new adapter on the same files. Slack answers from `history`, newest first. */
async function boot(): Promise<{ adapter: any; got: string[] }> {
  const adapter: any = new SlackAdapter({ botToken: 'xoxb-made-up', appToken: 'xapp-made-up', authorizedUserIds: ['U_SAM'], workspaceMode: 'dedicated', autoJoinChannels: false } as any, stateDir);
  const got: string[] = [];
  adapter.onMessage(async (message: { content: string }) => { got.push(message.content); });
  adapter._selfVerify = async () => {};
  adapter._backfillChannelHistory = async () => {};
  adapter.addReaction = async () => {};
  adapter.apiClient = {
    call: async (method: string, params: Record<string, string>) => {
      if (method !== 'conversations.history') return { ok: true, user: { name: 'sam', profile: {} }, channel: { name: 'made-up' } };
      if (refuse) throw new Error('made-up refusal');
      return { messages: history.filter((m) => Number(m.ts) > Number(params.oldest)).sort((a, b) => Number(b.ts) - Number(a.ts)) };
    },
  };
  running.push(adapter);
  await adapter.start();
  await settle();
  return { adapter, got };
}
const settle = () => vi.advanceTimersByTimeAsync(5);
const at = (minutes: number) => vi.setSystemTime(START + minutes * MINUTE);
const save = (adapter: any, key = CHANNEL) => adapter.saveChannelResume(key, 'made-up-id', 'made-up-session');
const say = (minutes: number, text: string) => history.push({ user: 'U_SAM', text, ts: ts(START + minutes * MINUTE) });
const saved = () => JSON.parse(fs.readFileSync(path.join(stateDir, 'slack-channel-resume-map.json'), 'utf8'));

beforeEach(() => {
  vi.useFakeTimers();
  at(0);
  history = [];
  refuse = false;
  socket.firstDialFails = false;
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-outage-'));
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(async () => {
  for (const adapter of running.splice(0)) await adapter.stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
  SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/slack-missed-during-outage.test.ts' });
});

describe('a restart while Slack is cut off', () => {
  it('finds the message that came before the last save', async () => {
    const { adapter } = await boot();
    save(adapter);
    at(10); socket.handlers!.onDisconnected('made-up');
    say(12, 'are you there?');
    for (const minute of [11, 12, 13, 14]) { at(minute); save(adapter); }

    at(15);
    expect((await boot()).got).toEqual(['are you there?']);
  });

  it('hands it over once, not again at the next restart', async () => {
    const { adapter } = await boot();
    at(10); socket.handlers!.onDisconnected('made-up');
    say(12, 'are you there?');
    at(14); save(adapter);
    at(15);
    expect((await boot()).got).toEqual(['are you there?']);
    at(30);
    expect((await boot()).got).toEqual([]);
    expect(saved()[CHANNEL]).not.toHaveProperty('missedSince');
  });

  it('keeps the start of the outage while Slack refuses to answer, over two restarts', async () => {
    const { adapter } = await boot();
    at(10); socket.handlers!.onDisconnected('made-up');
    say(12, 'are you there?');
    at(14); save(adapter);
    refuse = true;
    at(15);
    const second = await boot();
    at(16); save(second.adapter);
    refuse = false;
    at(20);
    expect((await boot()).got).toEqual(['are you there?']);
  });

  it('does not hand over again what was answered before the restart', async () => {
    const { adapter } = await boot();
    at(10); socket.handlers!.onDisconnected('made-up');
    at(11); save(adapter); save(adapter, THREAD);
    say(12, 'missed');
    refuse = true;
    at(13); socket.handlers!.onConnected(); await settle();
    refuse = false;
    say(14, 'handled');
    at(14); await adapter._handleMessage({ type: 'message', channel: CHANNEL, ...history.at(-1) });
    at(15); save(adapter);
    at(16); save(adapter, THREAD);
    at(17);
    expect((await boot()).got).toEqual(['missed']);
  });
});

describe('an outage without a restart', () => {
  it('begins with the first disconnect, not with the last failed dial', async () => {
    const { adapter, got } = await boot();
    save(adapter);
    at(10); socket.handlers!.onDisconnected('made-up');
    say(12, 'are you there?');
    at(14); socket.handlers!.onDisconnected('failed dial');
    at(15); socket.handlers!.onConnected(); await settle();
    expect(got).toEqual(['are you there?']);
  });

  it('a second outage counts from its own start', async () => {
    const { adapter, got } = await boot();
    save(adapter);
    at(10); socket.handlers!.onDisconnected('made-up');
    at(11); socket.handlers!.onConnected(); await settle();
    at(20); socket.handlers!.onDisconnected('made-up');
    at(21); save(adapter);
    expect(saved()[CHANNEL].missedSince).toBe(new Date(START + 20 * MINUTE).toISOString());
    say(22, 'second');
    at(23); socket.handlers!.onConnected(); await settle();
    expect(got).toEqual(['second']);
  });
});

it('a first dial that failed before the start is not an outage afterwards', async () => {
  socket.firstDialFails = true;
  const { adapter } = await boot();
  at(5); save(adapter);
  expect(saved()[CHANNEL]).not.toHaveProperty('missedSince');
});

it('without an outage a restart looks back to the last save only', async () => {
  const { adapter } = await boot();
  say(1, 'long answered');
  at(5); save(adapter);
  say(6, 'while the server was down');
  at(7);
  expect((await boot()).got).toEqual(['while the server was down']);
  expect(saved()[CHANNEL]).not.toHaveProperty('missedSince');
});
