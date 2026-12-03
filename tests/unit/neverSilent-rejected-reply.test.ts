import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';

describe('rejected replies remain unanswered', () => {
  it('reopens after an acknowledgment, survives restart, coalesces, and closes only on delivery', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-rejected-'));
    let now = 1000;
    const store = new NeverSilentStore(dir, () => now);
    store.accept({ platform: 'telegram', conversationKey: '42', inboundMessageId: '123', text: 'Please check', deadlineMs: 100 });
    store.recordReply('telegram', '42');
    now += 20;
    store.recordRejectedReply('telegram', '42', 100);
    expect(store.openFor('telegram', '42')).toHaveLength(1);
    expect(store.openFor('telegram', '42')[0]).toMatchObject({ inboundMessageId: '123', replyRejectedAt: now, deadlineAt: 1120, state: 'pending', text: null });
    now += 90;
    store.recordRejectedReply('telegram', '42', 100);
    const restored = new NeverSilentStore(dir, () => now);
    expect(restored.openFor('telegram', '42')).toHaveLength(1);
    expect(restored.openFor('telegram', '42')[0]!.deadlineAt).toBe(1120);
    expect(restored.openFor('telegram', '43')).toHaveLength(0);
    restored.recordReply('telegram', '43');
    expect(restored.openFor('telegram', '42')).toHaveLength(1);
    restored.recordReply('telegram', '42');
    expect(restored.openFor('telegram', '42')).toHaveLength(0);
  });
  it('does not invent a user request or reopen a deliberately released request', () => {
    const store = new NeverSilentStore(fs.mkdtempSync(path.join(os.tmpdir(), 'ns-rejected-none-')));
    expect(store.recordRejectedReply('telegram', '42', 100)).toBeNull();
    store.accept({ platform: 'telegram', conversationKey: '42', inboundMessageId: '123', text: 'check', deadlineMs: 100 });
    store.release('telegram', '42', 'operator-ended');
    expect(store.recordRejectedReply('telegram', '42', 100)).toBeNull();
    expect(store.openFor('telegram', '42')).toHaveLength(0);
  });
});
