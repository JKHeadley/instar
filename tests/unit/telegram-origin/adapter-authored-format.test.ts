import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setTimeout as delay } from 'node:timers/promises';
import { TelegramAdapter } from '../../../src/messaging/TelegramAdapter.js';
import { OriginEgressCapacity } from '../../../src/messaging/telegram-origin/OriginEgressCapacity.js';
import { compileOriginWorker } from '../../helpers/telegramOriginStore.js';
import { lateCapacityHarness } from '../../helpers/telegramLateCapacity.js';

let worker: URL;
const cleanup: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker('retry-clock'); });
afterEach(async () => {
  try { for (const close of cleanup.splice(0).reverse()) await close(); }
  finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});

describe('direct adapter authored representation', () => {
  it.each(['scoped-automation', 'unbound-automation'] as const)('retains Markdown on held %s sends outside HTTP', async mode => {
    const buffer = new SharedArrayBuffer(BigInt64Array.BYTES_PER_ELEMENT);
    const clock = new BigInt64Array(buffer);
    const h = await lateCapacityHarness(worker, buffer); cleanup.push(h.close);
    const adapter = new TelegramAdapter({ token: h.token, chatId: '-100123' }, h.stateDir, { suppressLifelineAutoCreate: true });
    cleanup.push(() => adapter.stop());
    h.runtime.options.onRecoveredMessage = entry => adapter.logRecoveredOriginMessage(entry);
    const text = 'The *read* action needs **approval**. Keep `<b>literal</b>`.';
    const authority = h.runtime.service.options.capacity;
    if (!(authority instanceof OriginEgressCapacity)) throw new Error('Expected the local capacity owner');
    const capacity = vi.spyOn(authority, 'reserveExplained')
      .mockResolvedValue({ grant: null, refusal: { cause: 'account-unknown', leaseFreshness: null } });
    const send = () => adapter.sendToTopic(42, text);
    const startedAt = Date.now();
    await expect(mode === 'scoped-automation' ? h.runtime.service.runAsAutomation('telegram-server', send) : send())
      .rejects.toMatchObject({ reason: 'credential-capacity-unavailable' });
    expect(h.network).not.toHaveBeenCalled();
    capacity.mockRestore();
    const row = (await h.runtime.store.listOrigins()).records[0];
    const nextAt = row.attempts.find(attempt => attempt.reason === 'credential-capacity-unavailable')?.nextAttemptAt;
    expect(Number.isSafeInteger(nextAt)).toBe(true);
    expect(nextAt).toBeGreaterThanOrEqual(startedAt + 30_000);
    const waitMs = Math.max(0, nextAt! - Date.now() + 10);
    expect(waitMs).toBeLessThanOrEqual(31_000);
    // Keep the persisted due time intact. Exercise the real worker separately
    // because the runtime also merges in-memory holds into the recovery pass.
    Atomics.store(clock, 0, BigInt(nextAt! - 1));
    vi.spyOn(Date, 'now').mockImplementation(() => Number(Atomics.load(clock, 0)));
    expect(await h.runtime.store.recoverableAdmissions()).toHaveLength(0);
    expect(await h.runtime.recoverHeld()).toMatchObject({ processed: 0, recovered: 0 });
    expect(h.network).not.toHaveBeenCalled();
    expect(adapter.getTopicHistory(42, 10)).toEqual([]);

    Atomics.store(clock, 0, BigInt(nextAt!));
    expect(await h.runtime.store.recoverableAdmissions()).toHaveLength(1);
    // One recovery pass may skip the held reply without touching it (processed 0): a reservation refused while
    // the store's write lock is busy, or a pass already running, leaves the reply for the next pass, exactly as in
    // production. Repeat only that skip, polling for about 10 s; a pass that processed the reply and failed to
    // send still fails below, and the assertions still require exactly one network send.
    let pass = await h.runtime.recoverHeld();
    for (const until = performance.now() + 10_000; pass.processed === 0 && pass.recovered === 0 && performance.now() < until; pass = await h.runtime.recoverHeld()) await delay(100);
    expect(pass).toMatchObject({ recovered: 1 });
    expect(h.network).toHaveBeenCalledOnce();
    expect(await h.runtime.recoverHeld()).toMatchObject({ recovered: 0 });
    expect(h.network).toHaveBeenCalledOnce();
    const wire = JSON.parse(h.network.mock.calls[0][1].body as string);
    expect(wire.parse_mode).toBe('HTML');
    expect(wire.text).toContain('<i>read</i>');
    expect(wire.text).toContain('<b>approval</b>');
    expect(adapter.getTopicHistory(42, 10)).toEqual([expect.objectContaining({ text, fromUser: false })]);
  }, 60_000);
});
