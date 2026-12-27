/**
 * Regression tests: Full context injection (no truncation).
 *
 * These tests guard against the bug where session bootstrap messages
 * truncated conversation history, causing resumed sessions to see stale
 * context from early in the conversation instead of the most recent messages.
 *
 * Regression for: context truncation bug (2026-03-29)
 *   - Old code: contextContent.slice(0, 4000) — kept oldest, cut newest
 *   - Fix: no truncation, full history injected every time
 *
 * Runs the real spawnSessionForTopic with made-up conversations; no session is
 * started and nothing is sent. The prompt is what the started session would read:
 * the text itself, or the file the text points to.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSessionForTopic } from '../../src/commands/server.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { UserProfile } from '../../src/core/types.js';

vi.mock('../../src/core/IdentityRenderer.js', async (original) => ({
  ...await original<typeof import('../../src/core/IdentityRenderer.js')>(),
  ensureFrameworkIdentityFile: vi.fn(() => null),
}));
const inbound = vi.hoisted(() => ({ dir: '' }));
vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async (original) => ({
  ...await original<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>(),
  getTelegramInboundDir: () => inbound.dir,
}));

const TOPIC = 7731;
const LATEST = 'what should I do next?';

beforeEach(() => {
  inbound.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'context-whole-'));
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(inbound.dir, { recursive: true, force: true, operation: 'tests/unit/context-no-truncation.test.ts' });
});

interface HistoryMessage { fromUser: boolean; text: string; timestamp: string }

/** Everything the started session reads. */
async function promptFor(source: { context?: string; history?: HistoryMessage[]; userProfile?: UserProfile }): Promise<string> {
  let prompt = '';
  const sessions: any = {
    registerMemoryInboundFile: () => {}, listRunningSessions: () => [], memoryAudienceKind: () => 'open',
    spawnInteractiveSession: async (first: string, name: string) => { prompt = first; return name; },
  };
  const telegram: any = {
    getTopicHistory: () => source.history ?? [], getTopicName: () => 'made-up', sendToTopic: async () => ({}),
  };
  const topicMemory: any = source.context === undefined
    ? undefined
    : { isReady: () => true, formatContextForSession: () => source.context };
  await spawnSessionForTopic(sessions, telegram, 'made-up', TOPIC, LATEST, topicMemory, source.userProfile);
  const file = prompt.match(/^\[IMPORTANT: Read (\S+) — /)?.[1];
  return file ? fs.readFileSync(file, 'utf-8') : prompt;
}

function topicContext(count: number): string {
  const messages = Array.from({ length: count }, (_, i) =>
    `[${String(i).padStart(2, '0')}:00:00] ${i % 2 === 0 ? 'Agent' : 'User'}: Message ${i}: ${'a long made-up discussion about sessions '.repeat(10)}`);
  return [
    '--- TOPIC CONTEXT (200 total messages) ---',
    'CONVERSATION SUMMARY:',
    'Invented summary: the parser was rewritten.',
    `RECENT MESSAGES (last ${count}):`,
    ...messages,
    '--- END TOPIC CONTEXT ---',
  ].join('\n');
}

describe('Context injection: no truncation (regression)', () => {
  it('gives the whole context word for word, framed as a continuation, before the latest message', async () => {
    const context = topicContext(30);
    expect(context.length).toBeGreaterThan(10_000); // the old bug cut at 4000

    const prompt = await promptFor({ context });
    expect(prompt).toMatch(/^CONTINUATION/);
    const contextAt = prompt.indexOf(context);
    const instructionAt = prompt.indexOf('IMPORTANT: Your response MUST acknowledge');
    const latestAt = prompt.indexOf(`[telegram:${TOPIC}] ${LATEST}`);
    expect(contextAt).toBeGreaterThan(0);
    expect(instructionAt).toBeGreaterThan(contextAt);
    expect(latestAt).toBeGreaterThan(instructionAt);
  });

  it('keeps every message, in order, when the history comes from the message log', async () => {
    const history = Array.from({ length: 20 }, (_, i) => ({
      fromUser: i % 2 === 1,
      text: `Made-up message number ${i}. ${'More of the same detail. '.repeat(20)}end of ${i}`,
      timestamp: new Date(Date.UTC(2026, 2, 2, 9, i)).toISOString(),
    }));
    const prompt = await promptFor({ history });
    expect(prompt).toMatch(/^CONTINUATION/);
    const places = history.map((m) => prompt.indexOf(m.text));
    expect(places[0]).toBeGreaterThan(0);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(prompt.indexOf(`[telegram:${TOPIC}] ${LATEST}`)).toBeGreaterThan(places[19]);
  });

  it('says who is talking before the conversation history', async () => {
    const userProfile: UserProfile = {
      id: 'sam', name: 'Sam Sample', channels: [], permissions: ['user'], preferences: {}, bio: 'Grows invented plants',
    };
    const prompt = await promptFor({ context: topicContext(2), userProfile });
    const userAt = prompt.indexOf('[USER CONTEXT — Sam Sample (sam)]');
    expect(userAt).toBeGreaterThan(0);
    expect(prompt.indexOf('--- TOPIC CONTEXT')).toBeGreaterThan(userAt);
  });

  it('a new conversation carries no continuation framing', async () => {
    const prompt = await promptFor({});
    expect(prompt).not.toContain('CONTINUATION');
    expect(prompt).toContain(`[telegram:${TOPIC}] ${LATEST}`);
  });
});
