// Split from telegram-origin-routes.test.ts so this case's real 30-second retry backoff
// runs beside, not after, that file's cases. Cases moved unchanged.
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { appHarness, registerOriginRoutesHooks } from '../helpers/telegramOriginRoutesHarness.js';
import { listenOriginNotices, originCapacityClient } from '../../src/messaging/telegram-origin/OriginNoticeIpc.js';
import { unixSocketPath } from '../../src/core/unixSocketPath.js';

registerOriginRoutesHooks();
describe('Telegram origin through the complete reply HTTP pipeline (held recovery)', () => {
  it('paces an uncharged local refusal, then recovers the same operation within its original bounds', async () => {
    const h = await appHarness();
    const socketPath = unixSocketPath(h.runtime.options.storage.stateDir, 'test-capacity.sock'); // deep state dir must not exceed the socket limit
    const close = await listenOriginNotices(socketPath, h.runtime.notifier, () => [], h.runtime.capacity);
    h.runtime.service.options.capacity = originCapacityClient(socketPath);
    try {
    for (let i = 0; i < 10; i++) expect(await h.runtime.capacity.reserve('bot-1')).not.toBeNull();
    const response = await request(h.app).post('/telegram/reply/42').set('Authorization', 'Bearer agent-test')
      .set('X-Instar-Origin-Session', h.sessionToken).send({ text: 'Here is the result you requested.' });
    expect(response.status).toBe(409); expect(h.network).not.toHaveBeenCalled();
    const rows = (await h.runtime.store.listOrigins()).records;
    expect(rows).toHaveLength(1); expect(rows[0].attempts).toHaveLength(1);
    expect(rows[0].attempts[0]).toMatchObject({ phase: 'dispatched', outcome: 'known-failed', reason: 'credential-capacity-unavailable' });
    expect(rows[0].children[0].state).toBe('queued');
    expect(rows[0].operation?.operationId).toEqual(expect.any(String));
    expect(rows[0].operation?.operationId).not.toBe('');
    expect(rows[0].operation?.maxAttempts).toBe(9);
    expect(rows[0].children[0].attempts).toBe(0);
    const retryAt = rows[0].attempts[0].nextAttemptAt!;
    expect(retryAt).toEqual(expect.any(Number));
    expect(retryAt).toBeGreaterThan(rows[0].attempts[0].resolvedAt!);
    await new Promise(resolve => setTimeout(resolve, 1251));
    // Free capacity does not erase the local refusal's retry backoff.
    expect(await h.runtime.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
    expect(h.network).not.toHaveBeenCalled();
    expect(await h.runtime.store.reserveRecoveryAttempt({ operationId: rows[0].operation!.operationId, now: retryAt - 1 })).toBe(false);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, retryAt - Date.now()) + 10));
    // A busy SQLite writer can legitimately defer one recovery pass. Wait for
    // recovery without relaxing the original deadline or transport budget.
    const recoveryUntil = Math.min(Date.now() + 5_000, rows[0].operation!.deadlineAt);
    let recoveredCount = 0;
    while (recoveredCount === 0 && Date.now() < recoveryUntil) {
      recoveredCount = (await h.runtime.recoverHeld()).recovered;
      if (recoveredCount === 0) await new Promise(resolve => setTimeout(resolve, 25));
    }
    expect(recoveredCount).toBe(1); expect(h.network).toHaveBeenCalledOnce();
    const recovered = (await h.runtime.store.listOrigins()).records;
    expect(recovered).toHaveLength(1);
    expect(recovered[0].operation?.operationId).toBe(rows[0].operation!.operationId);
    expect(recovered[0].record.originId).toBe(rows[0].record.originId);
    expect(recovered[0].operation?.deadlineAt).toBe(rows[0].operation!.deadlineAt);
    expect(recovered[0].operation?.maxAttempts).toBe(rows[0].operation!.maxAttempts);
    expect(recovered[0].attempts).toHaveLength(2);
    expect(recovered[0].children[0].attempts).toBe(1);
    expect(recovered[0].attempts[0]).toEqual(rows[0].attempts[0]);
    expect(recovered[0].attempts[1]).toMatchObject({ phase: 'dispatched', outcome: 'accepted' });
    expect(recovered[0].children[0].state).toBe('accepted');
    } finally { await close(); }
  // This exercises the real 30-second retry backoff; test:push defaults to 10 seconds.
  }, 45_000);
  it('refuses missing or spoofed session identity before the Telegram adapter runs', async () => {
    const h = await appHarness();
    const result = await request(h.app).post('/telegram/reply/78').set('Authorization', 'Bearer agent-test')
      .send({ text: 'Spoofed attribution.', metadata: { sessionId: 'source-session', machine: 'studio', model: 'gpt-6-astra' } });
    expect(result.status).toBe(409); expect(result.body.retryable).toBe(false);
    expect(h.network).not.toHaveBeenCalled();
  });
  it('keeps an uncertain accepted send terminal for generic HTTP callers', async () => {
    const h = await appHarness(); h.network.mockRejectedValueOnce(new Error('socket closed after upload'));
    const result = await request(h.app).post('/telegram/reply/79').set('Authorization', 'Bearer agent-test')
      .set('X-Instar-Origin-Session', h.sessionToken).send({ text: 'Do not resend this uncertain operation.' });
    expect(result.status).toBe(409); expect(result.body).toMatchObject({ outcome: 'outcome-unknown', retryable: false });
    expect(h.network).toHaveBeenCalledOnce();
  });
});
