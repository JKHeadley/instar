import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { reportSessionDelivery, recordRecoveredSessionDelivery } from '../../src/messaging/telegram-origin/SessionDeliveryReporter.js';

const roots: string[] = [];
const adapters: TelegramAdapter[] = [];
const gates: NotificationSelectivityGate[] = [];
afterEach(async () => {
  await Promise.all(adapters.splice(0).map(adapter => adapter.stop()));
  await Promise.all(gates.splice(0).map(gate => gate.close()));
  roots.splice(0).forEach(root => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'delivery reporter test cleanup' }));
  vi.restoreAllMocks();
});
function fixture(root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-delivery-reporter-')),
  settings?: { enabled: boolean; dryRun: boolean }) {
  if (!roots.includes(root)) roots.push(root);
  const telegram = new TelegramAdapter({ token: 'fixture-token', chatId: '-100123',
    getAttentionHubTopicId: () => 7848 }, root);
  adapters.push(telegram);
  let gate: NotificationSelectivityGate | undefined;
  if (settings) {
    gate = new NotificationSelectivityGate(root, 'fixture-machine', () => settings);
    gates.push(gate); telegram.selectivity = gate;
  }
  const send = vi.spyOn(telegram, 'sendToTopic').mockRejectedValue(new Error('Unexpected Telegram post'));
  const sendNotice = vi.fn(async () => new Response('{}', { status: 200 }));
  return { root, telegram, send, sendNotice, gate };
}
const held = (n: number) => ({ source: 'scan' as const, operationId: `original-${n}`, reason: 'delivery-held',
  chatId: '-100123', threadId: n % 48 + 1, state: 'held', preparedAt: Date.now() - 86400000 });

describe('historical delivery reconciliation stays off Telegram', () => {
  it.each([undefined, { enabled: false, dryRun: false }, { enabled: true, dryRun: true }, { enabled: true, dryRun: false }])(
    'records 151 replies across 48 inactive topics without egress, including restart (%j)', async settings => {
      const h = fixture(undefined, settings);
      for (let n = 0; n < 151; n++) await reportSessionDelivery(held(n), held(n).threadId, h);
      expect(h.send).not.toHaveBeenCalled();
      expect(h.sendNotice).not.toHaveBeenCalled();
      expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-150')).toMatchObject({ status: 'OPEN', hubHeld: true });
      await h.telegram.stop(); await h.gate?.close();
      const restarted = fixture(h.root, settings);
      for (let n = 0; n < 151; n++) await reportSessionDelivery({ ...held(n), state: 'expired' }, held(n).threadId, restarted);
      expect(restarted.send).not.toHaveBeenCalled();
      expect(restarted.sendNotice).not.toHaveBeenCalled();
      expect(restarted.telegram.getAttentionItem('telegram-origin-held-reply:original-0')?.summary).toBe("It didn't arrive. If you still need it, write there again.");
    });
  it('keeps legacy callback entries quiet when explicit live eligibility is absent', async () => {
    const h = fixture();
    // An older runtime can remain loaded while a newer reporter is imported.
    const legacy = { ...held(1) } as Partial<Parameters<typeof reportSessionDelivery>[0]>;
    delete legacy.source;
    await reportSessionDelivery(legacy as Parameters<typeof reportSessionDelivery>[0], 2, h);
    expect(h.sendNotice).not.toHaveBeenCalled(); expect(h.send).not.toHaveBeenCalled();
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')).toMatchObject({ status: 'OPEN', hubHeld: true });
  });
  it('silently closes a late accepted original without claiming a notice was delivered', async () => {
    const h = fixture();
    await reportSessionDelivery(held(1), 2, h);
    await reportSessionDelivery({ ...held(1), state: 'accepted', acceptedAt: Date.now(), outOfOrder: true }, 2, h);
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')).toMatchObject({
      status: 'DONE', resolution: 'Telegram accepted the original reply.' });
    expect(h.send).not.toHaveBeenCalled(); expect(h.sendNotice).not.toHaveBeenCalled();
    await reportSessionDelivery({ ...held(1), state: 'accepted', acceptedAt: Date.now() }, 2, h);
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')?.status).toBe('DONE');
  });
  it.each([true, false])('accepted legacy records stay local with automatic lifecycle enabled=%s', async enabled => {
    const h = fixture();
    // Exercise the real adapter's legacy reverse routing, which silent status
    // updates would otherwise use to send a line and close a forum topic.
    await reportSessionDelivery(held(1), 2, h);
    const item = h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')!;
    const legacy = h.telegram as unknown as { attentionItemToTopic: Map<string, number>; config: { attentionLifecycle?: { enabled: boolean } }; apiCall: () => Promise<unknown> };
    legacy.attentionItemToTopic.set(item.id, 99);
    legacy.config.attentionLifecycle = { enabled };
    const api = vi.spyOn(legacy, 'apiCall').mockRejectedValue(new Error('Unexpected legacy egress'));
    await reportSessionDelivery({ ...held(1), state: 'accepted' }, 2, h);
    expect(item.status).toBe('DONE');
    expect(item.closedBy).toBe('cause-cleared');
    expect(h.send).not.toHaveBeenCalled(); expect(api).not.toHaveBeenCalled();
    expect(h.sendNotice).not.toHaveBeenCalled();
  });
  it.each([120_000, 360_000])('records a recovered receipt after %sms with no legacy status egress', async delay => {
    const h = fixture();
    await reportSessionDelivery(held(1), 2, h);
    const item = h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')!;
    const legacy = h.telegram as unknown as { attentionItemToTopic: Map<string, number>; config: { attentionLifecycle?: { enabled: boolean } }; apiCall: () => Promise<unknown> };
    legacy.attentionItemToTopic.set(item.id, 99);
    legacy.config.attentionLifecycle = { enabled: false };
    const api = vi.spyOn(legacy, 'apiCall').mockRejectedValue(new Error('Unexpected recovered-status egress'));
    const now = Date.now();
    recordRecoveredSessionDelivery({ operationId: 'original-1', chatId: '-100123', threadId: 2,
      messageId: 7, text: 'The recovered original answer', preparedAt: now - delay, acceptedAt: now, producerKind: 'session' }, h.telegram);
    expect(item).toMatchObject({ status: 'DONE', closedBy: 'cause-cleared', resolution: 'Telegram accepted recovered message 7.' });
    expect(h.telegram.getTopicHistory(2, 10)).toEqual(expect.arrayContaining([expect.objectContaining({ text: 'The recovered original answer' })]));
    expect(h.send).not.toHaveBeenCalled(); expect(api).not.toHaveBeenCalled(); expect(h.sendNotice).not.toHaveBeenCalled();
  });
  it('preserves sticky attention records when reconciling an accepted original', async () => {
    const h = fixture();
    await reportSessionDelivery(held(1), 2, h);
    const item = h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')!;
    item.sticky = true;
    await reportSessionDelivery({ ...held(1), state: 'accepted' }, 2, h);
    expect(item.status).toBe('OPEN'); expect(h.sendNotice).not.toHaveBeenCalled();
  });
  it('records a finding of the scan once, and again only when it changes', async () => {
    const h = fixture();
    const id = 'telegram-origin-held-reply:original-1';
    const upsert = vi.spyOn(h.telegram, 'upsertAttentionItem');
    const unknown = { ...held(1), state: 'expired', uncertain: true };
    for (let n = 0; n < 3; n++) await reportSessionDelivery(unknown, 2, h);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(h.telegram.getAttentionItem(id)).toMatchObject({ status: 'OPEN', occurrences: 1 });
    // Another state behind the same words is no news for the person; other words are.
    await reportSessionDelivery({ ...unknown, state: 'known-failed' }, 2, h);
    await reportSessionDelivery({ ...unknown, state: 'known-failed', uncertain: false }, 2, h);
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(h.telegram.getAttentionItem(id)).toMatchObject({ status: 'OPEN',
      title: 'An answer in one of our conversations was lost', summary: expect.stringContaining("didn't arrive") });
    expect(h.telegram.getAttentionItem(id)?.description ?? '').not.toContain('known-failed');
    expect(h.send).not.toHaveBeenCalled(); expect(h.sendNotice).not.toHaveBeenCalled();
  });
  it('leaves an item closed that was closed by hand, until the finding changes', async () => {
    const h = fixture();
    await reportSessionDelivery(held(1), 2, h);
    const item = h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')!;
    item.status = 'DONE';
    await reportSessionDelivery(held(1), 2, h);
    expect(item.status).toBe('DONE');
    await reportSessionDelivery({ ...held(1), state: 'expired' }, 2, h);
    expect(item.status).toBe('OPEN');
  });
  it('retains the existing live failure path and stable notice identity', async () => {
    const h = fixture(); h.send.mockResolvedValue({ messageId: 1, topicId: 7848 });
    await reportSessionDelivery({ ...held(1), source: 'live' }, 2, h);
    expect(h.sendNotice).toHaveBeenCalledWith(2, expect.stringContaining('delayed'), 'reply-delivery-notice:original-1:delayed');
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')).toBeUndefined();
    // A lost reply is told in its own conversation; once that line is there, the entry has done its work.
    await reportSessionDelivery({ ...held(1), source: 'live', state: 'known-failed' }, 2, h);
    expect(h.sendNotice).toHaveBeenLastCalledWith(2, "One of my earlier answers here didn't reach you.", 'reply-delivery-notice:original-1:failed');
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')?.status).toBe('DONE');
  });
  it('surfaces a live notice failure while retaining the durable record', async () => {
    const h = fixture(); h.send.mockResolvedValue({ messageId: 1, topicId: 7848 });
    h.sendNotice.mockResolvedValue(new Response('{}', { status: 503 }));
    await expect(reportSessionDelivery({ ...held(1), source: 'live', state: 'known-failed' }, 2, h)).rejects.toThrow('HTTP 503');
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')?.status).toBe('OPEN');
  });
  it('a newer answer in the same conversation leaves no entry, and closes an open one', async () => {
    const h = fixture(); const id = 'telegram-origin-held-reply:original-1'; let newer = false;
    const deps = { ...h, newerReplyArrived: vi.fn(async (_operationId: string) => newer) };
    await reportSessionDelivery({ ...held(1), state: 'expired' }, 2, deps);
    expect(deps.newerReplyArrived).toHaveBeenCalledWith('original-1');
    expect(h.telegram.getAttentionItem(id)?.status).toBe('OPEN');
    newer = true;
    await reportSessionDelivery({ ...held(1), state: 'expired' }, 2, deps);
    expect(h.telegram.getAttentionItem(id)).toMatchObject({ status: 'DONE', closedBy: 'cause-cleared' });
    await reportSessionDelivery({ ...held(2), state: 'expired' }, 3, deps);
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-2')).toBeUndefined();
    expect(h.send).not.toHaveBeenCalled(); expect(h.sendNotice).not.toHaveBeenCalled();
  });
  it('a reply that is still on its way is no entry for the first half hour', async () => {
    const h = fixture(); const id = 'telegram-origin-held-reply:original-1';
    await reportSessionDelivery({ ...held(1), preparedAt: Date.now() - 20 * 60_000 }, 2, h);
    expect(h.telegram.getAttentionItem(id)).toBeUndefined();
    await reportSessionDelivery({ ...held(1), preparedAt: Date.now() - 31 * 60_000 }, 2, h);
    expect(h.telegram.getAttentionItem(id)).toMatchObject({ title: 'An answer in one of our conversations is late', summary: "It hasn't arrived yet. We're still trying." });
  });
  it.each([
    [{ state: 'expired', told: true }, "It didn't arrive. The session that wrote it knows and sends it again if it's still needed."],
    [{ state: 'expired', told: false }, "It didn't arrive. If you still need it, write there again."],
    [{ state: 'expired', uncertain: true, told: true }, "We can't tell whether it arrived, so we didn't send it twice. If something is missing there, just write."],
  ])('says who does what next: %j', async (ending, words) => {
    const h = fixture();
    await reportSessionDelivery({ ...held(1), ...ending }, 2, h);
    expect(h.telegram.getAttentionItem('telegram-origin-held-reply:original-1')?.summary).toBe(words);
  });
  it('a restart opens no entry again that was told in the older words', async () => {
    const h = fixture(); const id = 'telegram-origin-held-reply:original-1';
    await h.telegram.upsertAttentionItem({ id, title: 'A reply needs delivery attention', summary: 'A reply did not reach the conversation. The original delivery attempt has ended.',
      category: 'telegram-origin', priority: 'HIGH' }, { recordOnly: true });
    h.telegram.getAttentionItem(id)!.status = 'DONE';
    await reportSessionDelivery({ ...held(1), state: 'expired' }, 2, h);
    expect(h.telegram.getAttentionItem(id)).toMatchObject({ status: 'DONE', title: 'A reply needs delivery attention' });
  });
});
