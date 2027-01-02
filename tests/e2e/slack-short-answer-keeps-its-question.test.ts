/**
 * A short answer in a Slack thread reaches the session together with the question it answers.
 * The way in is the real one: Slack's event, the real adapter with its history, and the server's own
 * dispatch, cut from commands/server.ts. Slack and the sessions are stand-ins: nothing is sent or started.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import * as sessionText from '../../src/core/platformMediaForSession.js';
import * as answerPeople from '../../src/messaging/shared/answerPeople.js';
import * as behalf from '../../src/messaging/shared/onBehalfMarker.js';
import * as inboundFiles from '../../src/messaging/shared/telegramInboundFiles.js';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import { slackHistoryLabel } from '../../src/messaging/slack/threadHistoryLabel.js';
import type { Message } from '../../src/core/types.js';

const CHANNEL = 'C0GARDEN', BOT = 'U0BOT', PERSON = 'U0READER', ASKED = '100.000001';
const dirs: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/slack-short-answer-keeps-its-question.test.ts' });
});

/** The server's own dispatch over the real adapter. `running`: a session already serves the channel. */
function server(running: boolean) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-question-'));
  dirs.push(dir);
  const slackAdapter = new SlackAdapter({ botToken: 'xoxb-test', appToken: 'xapp-test', authorizedUserIds: [PERSON] } as never, dir);
  const inner = slackAdapter as unknown as { botUserId: string; apiClient: { call: unknown }; _handleMessage(event: object): Promise<void> };
  inner.botUserId = BOT;
  inner.apiClient.call = async (method: string) => {
    if (method === 'conversations.replies') throw new Error('the question is in the history already');
    return { ok: true, user: { id: PERSON, name: 'Reader' } };
  };
  if (running) slackAdapter.registerChannelSession(CHANNEL, 'garden');
  const heard: string[] = [];
  const names: Record<string, unknown> = {
    ...sessionText, ...answerPeople, ...behalf, ...inboundFiles, slackHistoryLabel, slackAdapter,
    sessionManager: {
      listRunningSessions: () => (running ? [{ tmuxSession: 'garden' }] : []), registerMemoryInboundFile: () => undefined,
      waitForClaudeReady: async () => true, injectMessage: (_session: string, text: string) => { heard.push(text); },
      spawnInteractiveSession: async (text: string) => { heard.push(text); return 'garden'; },
    },
    conversationRegistry: { mintForInbound: () => ({ id: -7 }) }, repairedSlackRelayReadiness: () => ({ ready: true }),
    conversationSpawnProfile: () => ({ options: {} }), recordConversationSpawn: () => undefined, sessionLaunchedOn: () => undefined,
    config: {}, _projectDir: dir, _memoryInbound: null, _spawnAdmission: null, _contextExhaustionFreshRequired: null,
    _slackSpawningChannels: new Map(), _slackPickups: new Map(), _slackRetryableRefusals: new WeakMap(), SLACK_MENTIONS_SESSION_LINE: '',
  };
  const source = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
  const from = source.indexOf('const slackInboundDispatch = async ('), to = source.indexOf('_slackInboundDispatch = slackInboundDispatch;', from);
  expect(from).toBeGreaterThan(0);
  expect(to).toBeGreaterThan(from);
  const lines = ts.transpileModule(source.slice(from, to), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const dispatch = new Function(...Object.keys(names), `${lines}\nreturn slackInboundDispatch;`)(...Object.values(names)) as (m: Message) => Promise<string>;
  slackAdapter.onMessage(async (message) => { await dispatch(message); });
  return { heard, slackSays: (event: object) => inner._handleMessage({ type: 'message', channel: CHANNEL, ...event }) };
}

describe('a short answer in a Slack thread', () => {
  it.each([['a running session', true], ['a session that starts for it', false]] as const)('reaches %s with the question it answers', async (_name, running) => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const { heard, slackSays } = server(running);
    await slackSays({ user: BOT, bot_id: 'B0BOT', ts: ASKED, text: 'Which orchard should we water?' });
    for (let i = 0; i < 31; i++) await slackSays({ user: BOT, bot_id: 'B0BOT', ts: `${101 + i}.000001`, text: `Another row ${i}` });
    await slackSays({ user: PERSON, ts: '200.000001', thread_ts: ASKED, text: 'South.' });
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatch(/^\[slack:C0GARDEN from Reader \(uid:U0READER\)\] \[replying to your earlier message: "Which orchard should we water\?"\]\nSouth\. /);
  });
});
