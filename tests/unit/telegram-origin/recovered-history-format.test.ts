import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TelegramAdapter } from '../../../src/messaging/TelegramAdapter.js';
import { formatForTelegram } from '../../../src/messaging/TelegramMarkdownFormatter.js';
import { telegramFetch } from '../../../src/messaging/telegram-egress.js';
import { compileOriginWorker } from '../../helpers/telegramOriginStore.js';
import { lateCapacityHarness } from '../../helpers/telegramLateCapacity.js';
import { setTimeout as delay } from 'node:timers/promises';

let worker: URL;
const cleanup: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker(); });
afterEach(async () => {
  try { for (const close of cleanup.splice(0).reverse()) await close(); }
  finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});

/** Recovery is a repeated pass by contract: a pass that skips a due reply leaves it eligible for the
 * next pass. On a loaded Studio the full unit suite saw a single pass after the wait return
 * { processed: 0, recovered: 0 } (main verify runs, and #4126 on 2026-11-29 at 09:43 PT); that run's
 * log was not kept, so the exact skip is unknown. Candidates in TelegramOriginRuntime.recoverHeld:
 * the per-candidate catch logging "recovery retained operation" for a throw before the count, the
 * reservation finding the operation not yet eligible, or OriginStoreBackend.reserveRecoveryAttempt
 * answering false on a busy write lock (unlikely here: one worker connection, so mainly an old worker
 * still alive after a "worker failed" restart). A single pass is therefore not the contract to
 * assert. Run passes until one sends, bounded; on a miss, fail with what tells those apart: every
 * pass, the store's view of the operation, and the runtime's warnings. Every outcome check after it
 * is unchanged, so a double send is still caught. */
async function recoverUntilSent(h: Awaited<ReturnType<typeof lateCapacityHarness>>, boundMs = 15_000): Promise<number> {
  const passes: Array<{ processed: number; recovered: number }> = [];
  const warnings: string[] = [];
  const realWarn = console.warn;
  const warn = vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    warnings.push(args.map(String).join(' ').slice(0, 300)); realWarn(...args);
  });
  try {
    const end = performance.now() + boundMs;
    while (performance.now() < end) {
      const pass = await h.runtime.recoverHeld();
      passes.push(pass);
      if (pass.recovered > 0) {
        // Keep a chronic skip visible in the run log even when the loop rescues the case.
        if (passes.length > 1) realWarn(`[recovered-history-format] the held reply needed ${passes.length} recovery passes: ${JSON.stringify(passes)}; warnings ${JSON.stringify(warnings)}`);
        return pass.recovered;
      }
      await delay(250);
    }
  } finally { warn.mockRestore(); }
  const unreadable = (error: unknown) => `unreadable (${error instanceof Error ? error.message : String(error)})`;
  const recoverable = await h.runtime.store.recoverableAdmissions().then(rows => String(rows.length), unreadable);
  const row = await h.runtime.store.listOrigins().then(list => list.records[0], () => undefined);
  const attempts = row?.attempts.map(attempt => ({ outcome: attempt.outcome, reason: attempt.reason, nextAttemptAt: attempt.nextAttemptAt }));
  // The schedule row and the operation's state tell "reserved, then refused" apart from "never reserved".
  throw new Error(`no recovery pass sent the held reply within ${boundMs} ms: ${passes.length} passes ${JSON.stringify(passes)}; `
    + `recoverable now ${recoverable}; now ${Date.now()}; recovery schedule ${JSON.stringify(row?.recovery ?? null)}; `
    + `operation state ${row?.operation?.state ?? 'none'}, hold ${row?.operation?.holdReason ?? 'none'}; attempts ${JSON.stringify(attempts)}; `
    + `runtime warnings ${JSON.stringify(warnings)}`);
}

describe('origin recovery history representation', () => {
  it.each(['Markdown', 'plain'])('retains original %s queue text before import formatting', async format => {
    const h = await lateCapacityHarness(worker);
    cleanup.push(h.close);
    const text = 'The *read* action needs **approval**. Keep `<b>literal code</b>` unchanged.';
    const operation = h.runtime.service.prepareImportedLegacy({ deliveryId: 'legacy-format-fixture', topicId: 42,
      text, format, preparedAt: Date.now(), attempts: 0, nextAttemptAt: null, state: 'queued',
      snapshotDigest: 'd'.repeat(64), replaySafe: true, originSessionDigest: null }, '123', '-100123');
    const sealed = JSON.parse(operation.admission.children[0].materializations[0].requestJson);
    expect(sealed.policy.text).toBe(text);
    expect(JSON.parse(sealed.body).parse_mode).toBe('HTML');
    expect(h.network).not.toHaveBeenCalled();
  });

  it('records authored Markdown after a capacity hold while replaying sealed HTML once', async () => {
    const buffer = new SharedArrayBuffer(BigInt64Array.BYTES_PER_ELEMENT);
    const clock = new BigInt64Array(buffer);
    const h = await lateCapacityHarness(await compileOriginWorker('retry-clock'), buffer);
    cleanup.push(h.close);
    const adapter = new TelegramAdapter({ token: h.token, chatId: '-100123' }, h.stateDir, { suppressLifelineAutoCreate: true });
    cleanup.push(() => adapter.stop());
    h.runtime.options.onRecoveredMessage = entry => adapter.logRecoveredOriginMessage(entry);
    const text = 'The *read* action needs **approval**. Keep `<b>literal code</b>` unchanged.';
    const formatted = formatForTelegram(text, 'markdown');
    const capacity = vi.spyOn(h.runtime.service.options.capacity!, 'reserveExplained')
      .mockResolvedValue({ grant: null, refusal: { cause: 'account-unknown', leaseFreshness: null } });
    const startedAt = Date.now();
    await expect(h.runtime.service.runWithSessionToken(h.sessionToken, async () =>
      h.runtime.service.runWithSendPolicyInput(text, undefined, () => telegramFetch(
        `https://api.telegram.org/bot${h.token}/sendMessage`, { method: 'POST',
          body: JSON.stringify({ chat_id: '-100123', message_thread_id: 42,
            text: formatted.text, parse_mode: formatted.parseMode }) }))))
      .rejects.toMatchObject({ reason: 'credential-capacity-unavailable' });
    expect(h.network).not.toHaveBeenCalled();
    expect(adapter.getTopicHistory(42, 10)).toEqual([]);
    capacity.mockRestore();
    const row = (await h.runtime.store.listOrigins()).records[0];
    const nextAt = row.attempts.find(attempt => attempt.reason === 'credential-capacity-unavailable')?.nextAttemptAt;
    expect(Number.isSafeInteger(nextAt)).toBe(true);
    expect(nextAt).toBeGreaterThanOrEqual(startedAt + 30_000);
    const waitMs = Math.max(0, nextAt! - Date.now() + 10);
    expect(waitMs).toBeLessThanOrEqual(31_000);
    // Read the real worker's selection as well as the runtime's in-memory holds.
    Atomics.store(clock, 0, BigInt(nextAt! - 1));
    vi.spyOn(Date, 'now').mockImplementation(() => Number(Atomics.load(clock, 0)));
    expect(await h.runtime.store.recoverableAdmissions()).toHaveLength(0);
    expect(await h.runtime.recoverHeld()).toMatchObject({ processed: 0, recovered: 0 });
    expect(h.network).not.toHaveBeenCalled();
    expect(adapter.getTopicHistory(42, 10)).toEqual([]);

    Atomics.store(clock, 0, BigInt(nextAt!));
    expect(await h.runtime.store.recoverableAdmissions()).toHaveLength(1);
    expect(await recoverUntilSent(h)).toBe(1);
    expect(h.network).toHaveBeenCalledOnce();
    const wire = JSON.parse(h.network.mock.calls[0][1].body as string);
    expect(wire.parse_mode).toBe('HTML');
    expect(wire.text).toContain('<i>read</i>');
    expect(wire.text).toContain('<b>approval</b>');
    expect(adapter.getTopicHistory(42, 10)).toEqual([expect.objectContaining({ text, fromUser: false })]);
    expect(await h.runtime.recoverHeld()).toMatchObject({ recovered: 0 });
    expect(h.network).toHaveBeenCalledOnce();
    expect(adapter.getTopicHistory(42, 10)).toHaveLength(1);
    // Keep the outer timeout above the real 15 s poll budget so failures retain diagnostics.
  }, 90_000);
});
