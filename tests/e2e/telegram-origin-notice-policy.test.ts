import { describe, expect, it, vi } from 'vitest';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import type { OriginBotTransport } from '../../src/messaging/telegram-origin/TelegramOriginService.js';
import { originNoticeHarness } from '../helpers/originNoticeBoot.js';

// The outage-suppression and concrete-outcome cases live in telegram-origin-notice-suppression.test.ts.
const boot = originNoticeHarness();
describe('production bootstrap outage authority separation', () => {
  it('rechecks notice permission after a capacity grant without consuming a revoked notice', async () => {
    const h = await boot(true);
    const consume = h.runtime.capacity.consume.bind(h.runtime.capacity);
    vi.spyOn(h.runtime.capacity, 'consume').mockImplementation(async grant => {
      const result = await consume(grant); h.optOut(); return result;
    });
    await h.failRecording();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub')).toMatchObject({
      notificationOutcome: 'suppressed', notificationAttempted: false, reason: 'destination-policy' }));
    expect(h.wire).not.toHaveBeenCalled();
  });
  it.each(['before-consume', 'after-consume'] as const)('never invokes a late wire closure when capacity expires %s', async phase => {
    const h = await boot(true, true);
    let prepared: Awaited<ReturnType<NonNullable<OriginBotTransport['prepare']>>> | undefined;
    const execute = h.runtime.service.executePreparedBot.bind(h.runtime.service);
    vi.spyOn(h.runtime.service, 'executePreparedBot').mockImplementation(async (operation, transport) => {
      const prepare = transport.prepare!;
      transport.prepare = async request => { prepared = await prepare(request); return prepared; };
      return execute(operation, transport);
    });
    const actualNow = Date.now.bind(Date); let offset = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => actualNow() + offset);
    const capacity = h.runtime.service.options.capacity!;
    // Local boot supplies the explained authority; instrument the same request-bound
    // reservation OriginBotEgress invokes, not its compatibility reserve wrapper.
    const reserve = capacity.reserveExplained!.bind(capacity), consume = capacity.consume.bind(capacity);
    const reserveSpy = vi.spyOn(capacity, 'reserveExplained').mockImplementation(async accountId => {
      const decision = await reserve(accountId);
      if (phase === 'before-consume') offset += 500; // every permit, the fresh one included, expires
      return decision;
    });
    const consumeSpy = vi.spyOn(capacity, 'consume').mockImplementation(async grant => {
      const result = await consume(grant);
      if (phase === 'after-consume') offset += 500;
      return result;
    });
    try {
      await expect(telegramFetch('https://api.telegram.org/bot123:notice-fixture/sendMessage', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: 42, text: 'Expires before network' }) }))
        .rejects.toMatchObject({ reason: 'credential-capacity-unavailable' });
      expect(prepared).toBeDefined(); await expect(prepared!.send()).rejects.toThrow('credential-capacity-unavailable');
      expect(h.wire).not.toHaveBeenCalled();
      const row = (await h.runtime.store.listOrigins()).records.find(row => row.attempts.length > 0)!;
      expect(row.attempts[0]).toMatchObject({ phase: 'dispatched', outcome: 'known-failed' });
      expect(row.attempts).toHaveLength(1);
      // One fresh permit after the first expires (ORIGIN_PERMIT_ATTEMPTS = 2), and it expires too: still held, no wire call.
      expect(reserveSpy).toHaveBeenCalledTimes(2);
      expect(consumeSpy).toHaveBeenCalledTimes(phase === 'before-consume' ? 0 : 2);
    } finally { clock.mockRestore(); reserveSpy.mockRestore(); consumeSpy.mockRestore(); }
  });
  it('retains one notice while ordinary sends spend shared capacity, then drains without either recording worker', async () => {
    const h = await boot(true, true);
    await telegramFetch('https://api.telegram.org/bot123:notice-fixture/sendMessage', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: 42, text: 'Ordinary accepted answer' }) });
    for (let i = 0; i < 9; i++) expect(await h.runtime.capacity.reserve('123')).not.toBeNull();
    await h.failRecording();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub')).toMatchObject({
      notificationAttempted: false, notificationOutcome: 'queued', reason: 'credential-capacity-unavailable' }));
    expect(h.wire).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub').notificationOutcome,
      h.diagnostics()).toBe('accepted'), { timeout: 3000 });
    expect(h.wire).toHaveBeenCalledTimes(2);
    h.runtime.notifier.requestHoldNotice('operator-attention-hub');
    await new Promise(resolve => setTimeout(resolve, 150)); expect(h.wire).toHaveBeenCalledTimes(2);
  });
  it('resolves encrypted vault placeholders for ordinary egress and the independent outage notice', async () => {
    const h = await boot(false, true, true);
    expect(h.runtime.options.getAlertPolicy('operator-attention-hub')).toMatchObject({ authorized: true, optedOut: false });
    await telegramFetch('https://api.telegram.org/bot123:notice-fixture/sendMessage', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: 42, text: 'Ordinary answer from resolved vault configuration' }) });
    expect(h.wire).toHaveBeenCalledOnce();
    await h.failRecording();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub').notificationOutcome).toBe('accepted'));
    expect(h.wire).toHaveBeenCalledTimes(2);
  });
  it.each(['123:rotated-fixture', '456:rotated-fixture'])('revokes the old runtime after a vault token rotation', async nextToken => {
    const h = await boot(false, true, true);
    new SecretStore({ stateDir: h.stateDir, forceFileKey: true }).set('messaging.0.config.token', nextToken);
    // File-watch delivery is asynchronous; allow the production five-second
    // refresh plus its bounded two-second source read to observe the rotation.
    await vi.waitFor(() => expect(h.runtime.options.getAlertPolicy('operator-attention-hub')).toBeNull(), { timeout: 7500 });
    const mark = h.noticeMark();
    h.runtime.notifier.requestHoldNotice('operator-attention-hub');
    await vi.waitFor(() => expect(h.suppressedSince(mark), h.diagnostics()).toMatchObject({ suppressed: true, attempted: false }));
    await expect(telegramFetch('https://api.telegram.org/bot123:notice-fixture/sendMessage', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: 42, text: 'Must not use revoked credential authority' }) })).rejects.toThrow();
    expect(h.wire).not.toHaveBeenCalled();
  });
  it('boots the real bot-only authority and sends a pre-recorded notice after both workers fail', async () => {
    const h = await boot(false);
    const policy = h.runtime.options.getAlertPolicy('operator-attention-hub');
    expect(policy).toMatchObject({ optedOut: false, ownershipValid: true, clientPreferences: 'telegram-managed' });
    expect(policy).not.toHaveProperty('muted');
    expect(h.runtime.notifier.getState('operator-attention-hub').notificationOutcome).toBe('reserved');
    await h.failRecording();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub').notificationOutcome).toBe('accepted'));
    expect(h.wire).toHaveBeenCalledOnce();
  });
});
