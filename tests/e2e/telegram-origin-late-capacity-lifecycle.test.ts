import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setTimeout as delay } from 'node:timers/promises';
import request from 'supertest';
import { compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { lateCapacityHttpHarness } from '../helpers/telegramLateCapacityHttp.js';

import { createTempProject } from '../helpers/setup.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { ReapGuard } from '../../src/core/ReapGuard.js';

let worker: URL;
const closes: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker(); });
// Real Boot teardown awaits native watcher closure on macOS.
afterEach(async () => {
  try {
    for (const close of closes.splice(0).reverse()) await close();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}, 30_000);

describe('late ordinary capacity is alive across production Boot restart', () => {
  it('releases the move guard only for the question whose held reply reached Telegram', async () => {
    const project = createTempProject();
    closes.push(async () => project.cleanup());
    const manager = new SessionManager({
      projectDir: project.dir, tmuxPath: 'tmux', claudePath: 'claude',
      maxSessions: 3, protectedSessions: [], completionPatterns: [],
    }, project.state);
    vi.spyOn(manager, 'injectMessage').mockReturnValue(true);
    const tmuxSession = 'fixture-report';
    const h = await lateCapacityHttpHarness(worker, false, { manager, tmuxSession });
    closes.push(h.close);
    const guard = new ReapGuard({
      protectedSessions: () => [], isRecoveryActive: () => false, isRelayLeaseActive: () => false,
      hasPendingInjection: name => !!manager.getPendingInjection(name), topicBinding: () => 42,
      activeCommitmentForTopic: () => false, recentUserMessage: () => false, activeSubagentCount: () => 0,
      buildOrAutonomousActive: () => false, hasActiveProcesses: () => false,
    });
    const blocked = () => guard.blockedReason({ id: 'fixture', tmuxSession } as Parameters<ReapGuard['blockedReason']>[0]);
    manager.injectTelegramMessage(tmuxSession, 42, 'Is the map ready?');
    manager.injectTelegramMessage('fixture-other', 42, 'Where is the key?');
    const hold = async (text: string) => {
      const capacity = vi.spyOn(h.runtime.service.options.capacity!, 'reserveExplained')
        .mockResolvedValueOnce({ grant: null, refusal: { cause: 'rate-window-full', leaseFreshness: null } });
      const held = await request(h.app).post('/telegram/reply/42')
        .set('Authorization', 'Bearer agent-test').set('X-Instar-Origin-Session', h.sessionToken)
        .send({ text });
      capacity.mockRestore();
      expect(held.status).toBe(409);
      expect(held.body.reason).toBe('credential-capacity-unavailable');
      expect(held.body.operationId).toBeTruthy();
      expect(blocked()?.reason).toBe('pending-injection');
      return held.body.operationId as string;
    };
    const recover = async (id: string, outcome: string) => {
      const row = await h.runtime.store.getOperation(id);
      const next = row?.attempts.find(attempt => attempt.nextAttemptAt)?.nextAttemptAt;
      if (next) await delay(Math.max(0, next - Date.now() + 10));
      await vi.waitFor(async () => {
        await h.runtime.recoverHeld();
        expect((await h.runtime.store.getOperation(id))?.operation?.state).toBe(outcome);
      }, { timeout: 20_000, interval: 250 });
    };
    h.network.mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error_code: 400 }), { status: 400 }));
    await recover(await hold('The map is in the draft folder.'), 'known-failed');
    expect(blocked()?.reason).toBe('pending-injection');
    const delivered = await hold('The map is ready in the sample folder.');
    await recover(delivered, 'accepted');
    await vi.waitFor(() => expect(blocked()).toBeNull());
    expect(manager.getPendingInjection('fixture-other')).toBeDefined();
    manager.injectTelegramMessage(tmuxSession, 42, 'Is the legend ready too?');
    h.runtime.onRecoveredReply?.(delivered);
    expect(blocked()?.reason).toBe('pending-injection');
    expect(h.network).toHaveBeenCalledTimes(2);

    // After five minutes the reply goes out as a marked copy under a new number. The copy has to wait for its turn.
    // This fresh machine's key cannot sign for a time before it existed, so only the recorded first draft is older.
    const read = h.runtime.store.getOperation.bind(h.runtime.store);
    vi.spyOn(h.runtime.store, 'getOperation').mockImplementation(async id => {
      const row = await read(id);
      if (row?.operation && !row.operation.firstPreparedAt) row.operation.firstPreparedAt = row.operation.preparedAt - 7 * 60_000;
      return row;
    });
    const reserve = h.runtime.store.reserveRecoveryAttempt.bind(h.runtime.store);
    let turn = false; // the server's own retry runs beside this case, so the wait does not count calls
    vi.spyOn(h.runtime.store, 'reserveRecoveryAttempt').mockImplementation(async input => turn && await reserve(input));
    const late = await hold('The legend is ready in the sample folder.');
    await vi.waitFor(async () => {
      await h.runtime.recoverHeld();
      expect((await h.runtime.store.getOperation(late))?.operation?.state).toBe('superseded');
    }, { timeout: 20_000, interval: 250 });
    expect(h.network).toHaveBeenCalledTimes(2);
    expect(blocked()?.reason).toBe('pending-injection');
    turn = true;
    await vi.waitFor(async () => {
      await h.runtime.recoverHeld();
      expect(h.network).toHaveBeenCalledTimes(3);
    }, { timeout: 20_000, interval: 250 });
    await vi.waitFor(() => expect(blocked()).toBeNull());
  }, 90_000);

  it('preserves an uncharged local refusal and its pacing across production restart', async () => {
    const h = await lateCapacityHttpHarness(worker, true); closes.push(h.close);
    vi.spyOn(h.runtime.service.options.capacity!, 'reserve').mockResolvedValue(null);
    const response = await request(h.app).post('/telegram/reply/42')
      .set('Authorization', 'Bearer agent-test').set('X-Instar-Origin-Session', h.sessionToken)
      .send({ text: 'The requested report remains queued during local capacity refusal.' });
    expect(response.status).toBe(409);
    expect(h.network).not.toHaveBeenCalled();
    const original = (await h.runtime.store.listOrigins()).records[0];
    expect(original.children[0]).toMatchObject({ attempts: 0, state: 'queued' });
    expect(original.attempts[0]).toMatchObject({ phase: 'dispatched', outcome: 'known-failed' });
    await h.restart();
    const restored = await h.runtime.store.getOrigin(original.record.originId);
    expect(restored?.children[0]).toMatchObject({ attempts: 0, state: 'queued' });
    expect(restored?.operation?.deadlineAt).toBe(original.operation?.deadlineAt);
    expect(restored?.attempts).toEqual(original.attempts);
    expect(await h.runtime.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
    expect(h.network).not.toHaveBeenCalled();
  });
  it('records concrete receipts after slow durable dispatch before and after restart', async () => {
    const h = await lateCapacityHttpHarness(worker, false); closes.push(h.close);
    let firstOperation: string | undefined;
    for (const phase of ['before', 'after']) {
      if (phase === 'after') await h.restart();
      const mark = h.runtime.store.markDispatched.bind(h.runtime.store);
      vi.spyOn(h.runtime.store, 'markDispatched').mockImplementation(async input => {
        const result = await mark(input); await delay(300); return result;
      });
      const response = await request(h.app).post('/telegram/reply/42')
        .set('Authorization', 'Bearer agent-test').set('X-Instar-Origin-Session', h.sessionToken)
        .send({ text: `The requested report ${phase} the server restart is ready.` });
      expect(response.status).toBe(200);
      const rows = (await h.runtime.store.listOrigins()).records;
      expect(rows.every(row => row.operation?.state === 'accepted')).toBe(true);
      expect(rows.every(row => row.attempts.length === 1 && row.attempts[0].outcome === 'accepted')).toBe(true);
      if (phase === 'before') { expect(rows).toHaveLength(1); firstOperation = rows[0].operation?.operationId; }
      else {
        expect(rows).toHaveLength(2);
        expect(rows.some(row => row.operation?.operationId === firstOperation)).toBe(true);
      }
    }
    expect(h.network).toHaveBeenCalledTimes(2);
  });
});
