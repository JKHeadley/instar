/**
 * A session that is started again without a new user message is told to wait silently. The relay
 * instructions at the end of the same prompt must not ask it for an acknowledgment. Runs the real
 * spawnSessionForTopic with a made-up conversation; no session is started and nothing is sent.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSessionForTopic } from '../../src/commands/server.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildTelegramRelayBlock } from '../../src/messaging/shared/telegramRelayPrompt.js';

vi.mock('../../src/core/IdentityRenderer.js', async (original) => ({
  ...await original<typeof import('../../src/core/IdentityRenderer.js')>(),
  ensureFrameworkIdentityFile: vi.fn(() => null),
}));
const inbound = vi.hoisted(() => ({ dir: '' }));
vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async (original) => ({
  ...await original<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>(),
  getTelegramInboundDir: () => inbound.dir,
}));

const TOPIC = 7723;
const COMMAND = `cat <<'EOF' | .claude/scripts/telegram-reply.sh ${TOPIC}`;
const NOTHING_TO_ACKNOWLEDGE = 'Do not acknowledge the start';

beforeEach(() => {
  inbound.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idle-start-'));
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(inbound.dir, { recursive: true, force: true, operation: 'tests/unit/idle-start-asks-for-no-ack.test.ts' });
});

/** The relay instructions as the started session reads them. */
async function relayRules(history: boolean, message?: string, opts?: Record<string, unknown>): Promise<string> {
  let prompt = '';
  const sessions: any = {
    registerMemoryInboundFile: () => {}, listRunningSessions: () => [],
    spawnInteractiveSession: async (first: string, name: string) => { prompt = first; return name; },
  };
  const telegram: any = {
    getTopicHistory: () => (history ? [{ fromUser: true, text: 'a made-up question', timestamp: '2026-03-02T09:00:00Z' }] : []),
    getTopicName: () => 'made-up', sendToTopic: async () => ({}),
  };
  await spawnSessionForTopic(sessions, telegram, 'made-up', TOPIC, message, undefined, undefined, undefined, undefined, opts);
  const from = prompt.indexOf('--- Telegram Relay');
  expect(from).toBeGreaterThan(0);
  return prompt.slice(from);
}

describe('a start without a new user message', () => {
  it.each([
    ['a conversation that goes on', true, undefined],
    ['a conversation without history', false, undefined],
    ['a notice from the agent itself', true, { internalNotice: 'A made-up notice.' }],
    ['the first order carried over', true, { carriedBrief: 'A made-up order.' }],
  ])('asks for no acknowledgment: %s', async (_name, history, opts) => {
    const rules = await relayRules(history, undefined, opts);
    expect(rules).toContain(NOTHING_TO_ACKNOWLEDGE);
    expect(rules).not.toContain('- Send a short ACK first');
  });

  it('still says how to send, and what to do once a message arrives', async () => {
    const rules = await relayRules(true);
    expect(rules).toContain(COMMAND);
    expect(rules).toContain(`Strip the [telegram:${TOPIC}] prefix`);
    expect(rules).toContain('- When a user message arrives, send a short ACK first');
  });
});

describe('the conversation of a helper session', () => {
  const listed = (config: string) => {
    const real = fs.readFileSync;
    vi.spyOn(fs, 'readFileSync').mockImplementation(((file: fs.PathOrFileDescriptor, ...rest: unknown[]) =>
      (String(file).endsWith(path.join('.instar', 'config.json')) ? config : (real as (...a: unknown[]) => unknown)(file, ...rest))) as typeof fs.readFileSync);
  };
  const usual = () => buildTelegramRelayBlock({ topicId: TOPIC, framework: 'claude-code', noMessageYet: true });

  it('is written in only to answer a person; what is finished goes to the named session', async () => {
    listed(JSON.stringify({ monitoring: { autonomousHeartbeat: { helperTopics: { [TOPIC]: 'example-project' } } } }));
    for (const message of [undefined, 'a made-up new question']) {
      const rules = await relayRules(true, message);
      expect(rules).toContain('Write here ONLY to answer a message that a person wrote here');
      expect(rules).toContain('at once anything that blocks you or needs a person, goes to the session example-project');
      expect(rules).not.toContain('an answer or a result');
      expect(rules).toContain(COMMAND);
      expect(rules).toContain('When a person writes here, send a short ACK first');
    }
  });

  it.each([
    ['another conversation is listed', JSON.stringify({ monitoring: { autonomousHeartbeat: { helperTopics: { 1: 'example-project' } } } })],
    ['the list is empty', JSON.stringify({ monitoring: { autonomousHeartbeat: { helperTopics: {} } } })],
    ['the settings are broken', '{ broken'],
  ])('keeps the usual text word for word when %s', async (_name, config) => {
    listed(config);
    expect(await relayRules(true)).toBe(usual());
  });
});

it.each([true, false])('a real message is acknowledged as before (history: %s)', async (history) => {
  const rules = await relayRules(history, 'a made-up new question');
  expect(rules).toBe(buildTelegramRelayBlock({ topicId: TOPIC, framework: 'claude-code' }));
  expect(rules).toContain(COMMAND);
  expect(rules).toContain('- Send a short ACK first');
  expect(rules).not.toContain(NOTHING_TO_ACKNOWLEDGE);
});
