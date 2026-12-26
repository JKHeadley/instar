/**
 * A person without access who writes to an agent under the invite-only policy.
 * Real updates go through the real adapter; only the sending is held back.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';

const chat = { id: -100123, type: 'supergroup' };
let dir = '';
let adapter: TelegramAdapter;

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invite-only-')); });
afterEach(async () => {
  vi.restoreAllMocks();
  await adapter?.stop();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/telegram-invite-only-answer.test.ts' });
});

/** Two messages of the same stranger, a minute apart, and everything that was answered. */
async function answers(contactHint: string | undefined, check?: TelegramAdapter['onValidateInviteCode']) {
  adapter = new TelegramAdapter({ token: '', chatId: String(chat.id), authorizedUserIds: [11] }, dir, { suppressLifelineAutoCreate: true });
  const send = vi.spyOn(adapter, 'sendToTopic').mockResolvedValue(undefined as never);
  const taken = vi.fn();
  adapter.onTopicMessage = taken;
  adapter.onGetRegistrationPolicy = () => ({ policy: 'invite-only', contactHint, agentName: 'Garden Helper' });
  const request = adapter.onNotifyAdminJoinRequest = vi.fn(async () => {});
  const start = adapter.onStartMiniOnboarding = vi.fn(async () => {});
  if (check) adapter.onValidateInviteCode = check;
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
  const post = (id: number, text: string) => (adapter as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({
    update_id: id, message: { message_id: id, chat, message_thread_id: 77, date: 1, from: { id: 42, first_name: 'Robin' }, text },
  });
  await post(1, 'Hello');
  await post(2, 'Hello again');
  clock.mockReturnValue(1_060_000);
  await post(3, 'SAMPLE-CODE');
  expect(taken).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  return { sent: send.mock.calls.map(call => call[1]), start };
}

describe('Telegram, invite-only', () => {
  it('asks for no code when nothing can check one, also on the next message', async () => {
    const { sent, start } = await answers('Ask the front desk.');
    const answer = 'Hi Robin! Garden Helper is open by invitation only. Its owner decides who is added.\n\nAsk the front desk.';
    expect(sent).toEqual([answer, answer]);
    expect(start).not.toHaveBeenCalled();
  });

  it('keeps every answer as it was when codes are checked', async () => {
    const check = vi.fn(async (code: string) => (code === 'SAMPLE-CODE' ? { valid: true } : { valid: false }));
    const { sent, start } = await answers(undefined, check);
    expect(sent).toEqual([
      'Hi Robin! Garden Helper requires an invite code to join. Please reply with your invite code.',
      'Welcome, Robin! Your invite code has been accepted. Setting up your account...',
    ]);
    expect(start).toHaveBeenCalledWith(42, 'Robin', undefined);
  });

  it('passes on the reason when a checked code is refused', async () => {
    const { sent } = await answers(undefined, async () => ({ valid: false, error: 'This code has been used.' }));
    expect(sent).toEqual(['This code has been used.', 'This code has been used.']);
  });
});
