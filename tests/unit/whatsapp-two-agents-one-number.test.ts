/**
 * Two agents linked to one WhatsApp number. What one of them writes reaches the other like a message of the owner,
 * the automated notice about a silent session too. Real adapters and real stall detectors; the transport between them
 * is a stand-in, because a live try would write into somebody's chat every five minutes.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WhatsAppAdapter } from '../../src/messaging/WhatsAppAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CHAT = '12025550143@s.whatsapp.net', GROUP = '12025550143-1@g.us', STRANGER = '12025550199@s.whatsapp.net';
const MINUTE = 60_000;
const realNow = Date.now;
let folder: string, now: number, sent: string[], chat: WhatsAppAdapter[], heard: Map<WhatsAppAdapter, string[]>;

function agent(name: string): WhatsAppAdapter {
  const adapter = new WhatsAppAdapter({ backend: 'baileys', authorizedNumbers: ['+12025550143'], stallTimeoutMinutes: 5, promiseTimeoutMinutes: 10,
    requireConsent: false, prefixEnabled: false, groups: { enabled: true, defaultActivation: 'always' } }, path.join(folder, name));
  heard.set(adapter, []);
  adapter.onMessage(async (message) => { heard.get(adapter)!.push(message.content); });
  for (const id of [CHAT, GROUP]) adapter.registerSession(id, `${name}-session`);
  adapter.setBackendCapabilities({ sendText: async (jid: string, text: string) => {
    sent.push(text);
    for (const other of chat) if (other !== adapter) await arrive(other, text, jid);
  } } as unknown as Parameters<WhatsAppAdapter['setBackendCapabilities']>[0]);
  adapter.setConnectionState('connected');
  chat.push(adapter);
  return adapter;
}
const arrive = (adapter: WhatsAppAdapter, text: string, jid = CHAT) =>
  adapter.handleIncomingMessage(jid, `id-${now}`, text, 'Owner', undefined, undefined, jid === GROUP ? CHAT : undefined);
const everybody = async (text: string, jid = CHAT) => { for (const adapter of chat) await arrive(adapter, text, jid); };
/** Lets time pass, with the detectors looking once a minute. */
async function pass(minutes: number) {
  for (let i = 0; i < minutes; i++) {
    now += MINUTE;
    for (const adapter of chat) await (adapter as unknown as { stallDetector: { check(): Promise<void> } }).stallDetector.check();
  }
}
const notices = () => sent.filter((text) => /^No response after|^The agent promised/.test(text));

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'wa-two-agents-'));
  now = realNow(); sent = []; chat = []; heard = new Map();
  Date.now = () => now;
});
afterEach(() => {
  Date.now = realNow;
  SafeFsExecutor.safeRmSync(folder, { recursive: true, force: true, operation: 'tests/unit/whatsapp-two-agents-one-number.test.ts' });
});

describe('the notice of one agent does not start a clock at the other', () => {
  it('one agent answers, the other is silent: one notice in an hour', async () => {
    const first = agent('first');
    agent('second');
    await everybody('Is the door closed?');
    (first as unknown as { stallDetector: { clearStallForChannel(id: string): void } }).stallDetector.clearStallForChannel(CHAT);
    await pass(60);
    expect(notices()).toEqual(['No response after 5 minutes. Session "second-session" is running but not responding.\n\nUse /new to start a fresh session.']);
    expect(heard.get(first)).toEqual(['Is the door closed?']);
  });

  it('a promise that was not kept: one notice in an hour', async () => {
    const first = agent('first'), second = agent('second');
    await first.send({ content: 'Let me check the door.', userId: '', channel: { type: 'whatsapp', identifier: CHAT } } as Parameters<WhatsAppAdapter['send']>[0]);
    (second as unknown as { stallDetector: { clearStallForChannel(id: string): void } }).stallDetector.clearStallForChannel(CHAT);
    await pass(60);
    expect(notices()).toEqual(['The agent promised to follow up but hasn\'t responded in 10 minutes.\n\nSession "first-session" may need a reset. Use /new if needed.']);
    expect(heard.get(second)).toEqual(['Let me check the door.']);
  });

  it('the same in a group where every message counts', async () => {
    const first = agent('first');
    agent('second');
    await everybody('Is the door closed?', GROUP);
    (first as unknown as { stallDetector: { clearStallForChannel(id: string): void } }).stallDetector.clearStallForChannel(GROUP);
    await pass(60);
    expect(notices()).toHaveLength(1);
    expect(heard.get(first)).toEqual(['Is the door closed?']);
  });
});

describe('what stays', () => {
  it("the owner's own words count, also when they begin like a notice or quote one", async () => {
    const only = agent('only');
    const words = ['No response after 5 minutes. Where are you?',
      'It said: No response after 5 minutes. Session "x" is running but not responding.\n\nUse /new to start a fresh session.',
      'No response after 5 minutes. Session "x" is running but not responding.\n\nUse /new to start a fresh session. Why?'];
    for (const text of words) {
      await arrive(only, text);
      await pass(5);
    }
    expect(heard.get(only)).toEqual(words);
    expect(notices()).toHaveLength(3);
  });

  it('a command is carried out, and a stranger is not heard', async () => {
    const only = agent('only');
    await arrive(only, '/whoami');
    await arrive(only, 'Hello', STRANGER);
    await pass(10);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('Session: only-session');
    expect(heard.get(only)).toEqual([]);
  });
});
