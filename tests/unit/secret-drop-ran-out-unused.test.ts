/**
 * A private form that ran out unused is reported once, to whoever listens for the session that asked.
 * Two ways lead out: somebody opens the form too late, or the regular cleanup finds it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SecretDrop, type CreateSecretRequestOptions, type ExpiredUnusedEvent } from '../../src/server/SecretDrop.js';

const TOPIC = 4242;
const TTL = 5 * 60_000;

describe('a private form that ran out unused', () => {
  let drop: SecretDrop;
  let told: ExpiredUnusedEvent[];
  const ask = (over: Partial<CreateSecretRequestOptions> = {}) => drop.create({
    label: 'Door code', description: 'for the garden door', fields: [{ name: 'door_code', label: 'Code' }],
    topicId: TOPIC, mintAuth: 'master', askedBySession: true, ttlMs: TTL, ...over,
  }).token;
  /** Moves the clock without letting the regular cleanup run. */
  const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    drop = new SecretDrop('test-agent');
    told = [];
    drop.onExpiredUnused((e) => { told.push(e); });
  });
  afterEach(() => { drop.shutdown(); vi.useRealTimers(); });

  it('opened too late and then cleaned up: one report, without token, field name or description', () => {
    const createdAt = Date.now();
    const token = ask();
    later(TTL + 1);
    expect(drop.getPending(token)).toBeNull();
    expect(drop.getPending(token)).toBeNull();
    vi.advanceTimersByTime(3 * 60_000);
    expect(told).toEqual([{ label: 'Door code', topicId: TOPIC, createdAt }]);
  });

  it('never opened: the regular cleanup reports it once, and not before its time is over', () => {
    ask();
    vi.advanceTimersByTime(TTL);
    expect(told).toHaveLength(0);
    vi.advanceTimersByTime(3 * 60_000);
    expect(told).toHaveLength(1);
    expect(drop.listPending()).toHaveLength(0);
  });

  it('the cleanup at the limit of waiting forms reports each one once', () => {
    for (let i = 0; i < 20; i++) ask({ label: `Form ${i}` });
    expect(() => ask()).toThrow(/Too many pending/);
    later(TTL + 1);
    ask({ label: 'the next one' });
    vi.advanceTimersByTime(60_000);
    expect(told.map((e) => e.label)).toEqual(Array.from({ length: 20 }, (_, i) => `Form ${i}`));
  });

  it('a used and a cancelled form are not reported', () => {
    const used = ask();
    const csrf = drop.getPending(used)!.csrfToken;
    expect(drop.submit(used, csrf, { door_code: 'example' })).not.toBeNull();
    expect(drop.cancel(ask())).toBe(true);
    vi.advanceTimersByTime(TTL + 3 * 60_000);
    expect(told).toEqual([]);
  });

  it('a form no session asked for, one without a conversation and one made without the agent key are not reported', () => {
    ask({ askedBySession: undefined });
    ask({ topicId: undefined });
    ask({ mintAuth: 'none' });
    vi.advanceTimersByTime(TTL + 3 * 60_000);
    expect(told).toEqual([]);
    expect(drop.listPending()).toHaveLength(0);
  });

  it('a listener that fails does not keep the other forms from being removed', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const listener = vi.fn(() => { throw new Error('no way in'); });
      drop.onExpiredUnused(listener);
      ask({ label: 'one' });
      ask({ label: 'two' });
      vi.advanceTimersByTime(TTL + 3 * 60_000);
      expect(listener).toHaveBeenCalledTimes(2);
      expect(drop.listPending()).toHaveLength(0);
    } finally { errors.mockRestore(); }
  });
});
