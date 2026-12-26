import { EventEmitter } from 'node:events';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { CodexDeviceLimitTripwire } from '../../src/core/CodexDeviceLimitTripwire.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import { readLiveCodexRateLimitsDetailed } from '../../src/providers/adapters/openai-codex/observability/codexLiveRateLimitReader.js';

const NOT_SENT = 'failed to fetch codex rate limits: error sending request for url (https://provider.example/usage)';

/** The real reader against a made-up app-server that answers one step with an error. */
function read(error: Record<string, unknown>, step: 'initialize' | 'read' = 'read') {
  const child = Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(), stderr: new EventEmitter(), kill: () => true,
    stdin: Object.assign(new EventEmitter(), {
      write(raw: string) {
        const { id } = JSON.parse(raw) as { id?: number };
        if (!id) return true;
        const answer = (id === 1) === (step === 'initialize') ? { id, error } : { id, result: {} };
        setImmediate(() => child.stdout.emit('data', Buffer.from(`${JSON.stringify(answer)}\n`)));
        return true;
      },
    }),
  });
  return readLiveCodexRateLimitsDetailed({ spawnImpl: () => child as unknown as ChildProcessWithoutNullStreams });
}

describe('Codex rate check that never reached the provider', () => {
  it('is unavailable and carries no refusal', async () => {
    const result = await read({ code: -32603, message: NOT_SENT });
    expect(result.kind).toBe('unavailable');
    expect('refusal' in result).toBe(false);
  });

  it('asks no judge, while a real refusal still does', async () => {
    const account = { id: 'a', nickname: 'a', provider: 'openai', framework: 'codex-cli', status: 'active' } as SubscriptionAccount;
    const judged: string[] = [];
    const tripwire = new CodexDeviceLimitTripwire({
      pool: { list: () => [account], get: () => account, update: () => account },
      judge: { enqueue: job => { judged.push(job.text); } },
      machineId: 'm', config: () => ({ enabled: true, ignoreAccounts: [] }), requestRead: () => {},
      ledger: { benched: () => {}, released: () => {} }, settleRepairs: () => {}, moveSessions: () => {},
      notice: () => {}, log: () => {},
    });
    for (const message of [NOT_SENT, 'too many accounts on this device']) {
      tripwire.afterCodexRead(account, { ...await read({ message }), scheduled: true });
    }
    expect(judged).toEqual(['too many accounts on this device']);
  });

  it.each([
    ['an answer of the provider', { message: 'failed to fetch codex rate limits: GET https://provider.example/usage failed: 403 Forbidden' }],
    ['the same text with words after it', { message: `${NOT_SENT}: too many accounts on this device` }],
    ['the same text with details beside it', { message: NOT_SENT, data: 'too many accounts on this device' }],
  ])('keeps the refusal of %s', async (_name, error) => {
    const result = await read(error);
    expect(result.kind).toBe('unavailable');
    expect('refusal' in result && result.refusal?.text).toBe([error.message, 'data' in error ? error.data : ''].filter(Boolean).join('\n'));
  });

  it('still says auth-failed when a sign-in is required', async () => {
    const message = 'codex account authentication required to read rate limits';
    expect(await read({ message })).toEqual({ kind: 'auth-failed', refusal: { stage: 'read', text: message } });
  });

  it('leaves the first step as it was', async () => {
    expect(await read({ message: NOT_SENT }, 'initialize')).toEqual({ kind: 'unavailable', refusal: { stage: 'initialize', text: NOT_SENT } });
  });
});
