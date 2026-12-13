import { describe, expect, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { originNoticeHarness } from '../helpers/originNoticeBoot.js';

// Split from telegram-origin-notice-policy.test.ts so the local test line can run the halves in parallel parts.
const boot = originNoticeHarness();
describe('production bootstrap outage authority separation (suppression and concrete outcomes)', () => {
  it.each(['opt-out', 'unreadable', 'ownership'] as const)('the production observer suppresses after %s without consulting the failed workers', async reason => {
    const h = await boot(false);
    if (reason === 'ownership') h.loseOwnership();
    else {
      const updated = structuredClone(h.config) as any;
      updated.messaging[0].config.messageOrigin = { outageNotice: { enabled: false } };
      await writeFile(path.join(h.stateDir, 'config.json'), reason === 'unreadable' ? '{' : JSON.stringify(updated));
      await vi.waitFor(() => {
        const current = h.runtime.options.getAlertPolicy('operator-attention-hub');
        expect(reason === 'unreadable' ? current === null : current?.optedOut).toBe(true);
      }, { timeout: reason === 'unreadable' ? 7000 : 20_000 });
    }
    const mark = h.noticeMark();
    h.runtime.notifier.requestHoldNotice('operator-attention-hub');
    await vi.waitFor(() => expect(h.suppressedSince(mark), h.diagnostics()).toMatchObject({ suppressed: true, attempted: false }));
    // Where the state rests afterwards: `suppressed` when the policy is unreadable; `suppressed`
    // or, after the next maintenance pass, `unavailable` / `destination-policy` when the
    // destination is opted out or no longer owned. Never an attempt, never a send.
    const resting = h.runtime.notifier.getState('operator-attention-hub');
    if (reason === 'unreadable') expect(resting.notificationOutcome, h.diagnostics()).toBe('suppressed');
    else expect([['suppressed', 'destination-policy'], ['unavailable', 'destination-policy']], h.diagnostics())
      .toContainEqual([resting.notificationOutcome, resting.reason]);
    expect(resting.notificationAttempted).toBe(false);
    expect(h.wire).not.toHaveBeenCalled();
  }, 35_000);
  it.each(['missing-topic', 'unknown'] as const)('never retries a notice after a concrete %s network outcome', async outcome => {
    const h = await boot(false);
    if (outcome === 'missing-topic') h.wire.mockImplementation(async () => new Response(JSON.stringify({ ok: false,
      description: 'Bad Request: message thread not found' }), { status: 400 }));
    else h.wire.mockRejectedValue(new Error('response lost'));
    await h.failRecording();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub')).toMatchObject({
      notificationOutcome: outcome === 'missing-topic' ? 'known-failed' : 'outcome-unknown', notificationAttempted: true,
      reason: outcome === 'missing-topic' ? 'telegram-topic-unavailable' : 'network-or-receipt-unavailable' }));
    h.runtime.notifier.requestHoldNotice('operator-attention-hub');
    await new Promise(resolve => setTimeout(resolve, 150)); expect(h.wire).toHaveBeenCalledOnce();
  });
  it('can consume a pre-recorded notice with the origin workers failed and independent policy still healthy', async () => {
    const h = await boot(true);
    expect(h.runtime.notifier.getState('operator-attention-hub').notificationOutcome).toBe('reserved');
    await h.failRecording();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub').notificationOutcome).toBe('accepted'));
    expect(h.wire).toHaveBeenCalledOnce();
  });
  it.each(['revoked', 'optedOut'] as const)('suppresses the reserved notice immediately when independent policy becomes %s', async kind => {
    const h = await boot(true);
    expect(h.runtime.notifier.getState('operator-attention-hub').notificationOutcome).toBe('reserved');
    if (kind === 'revoked') h.revoke(); else h.optOut();
    await h.failRecording();
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-attention-hub')).toMatchObject({
      notificationOutcome: 'suppressed', reason: kind === 'revoked' ? 'state-unavailable' : 'destination-policy' }));
    expect(h.wire).not.toHaveBeenCalled();
  });
});
