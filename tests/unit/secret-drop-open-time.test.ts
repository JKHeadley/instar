/**
 * How long a private form stays open when nobody says so: one hour when the agent itself asks in a
 * conversation, fifteen minutes for every other form. A given time always wins.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SecretDrop, type CreateSecretRequestOptions } from '../../src/server/SecretDrop.js';

const MINUTE = 60_000;
const inConversation: CreateSecretRequestOptions = { label: 'Door code', topicId: 4242, mintAuth: 'master', askedBySession: true };

describe('how long a private form stays open', () => {
  let drop: SecretDrop;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    drop = new SecretDrop('test-agent');
  });
  afterEach(() => { drop.shutdown(); vi.useRealTimers(); });

  /** Minutes in the store and on the form. */
  const minutes = (options: CreateSecretRequestOptions) => {
    const { token } = drop.create(options);
    const stored = drop.getPending(token)!;
    const onForm = Number(/expires in (\d+) minute/.exec(drop.renderForm(stored))![1]);
    return [(stored.expiresAt - stored.createdAt) / MINUTE, onForm];
  };

  it('one hour when the agent asks in a conversation; answer, store and form agree', () => {
    expect(minutes(inConversation)).toEqual([60, 60]);
    expect(drop.create(inConversation).expiresIn).toBe(60 * MINUTE);
  });

  it.each([
    ['without a conversation', { topicId: undefined }],
    ['with a number but without the agent key', { mintAuth: 'none', askedBySession: undefined }],
    ['with a number and a wrong mark, but without the agent key', { mintAuth: 'none' }],
    ['from the owner phone', { mintAuth: 'owner-phone', askedBySession: undefined }],
    ['made by the server itself', { askedBySession: undefined }],
    ['for the sealed handoff of another agent', { senderVerification: { senderPubKeyHex: 'a'.repeat(64) } }],
  ] as Array<[string, Partial<CreateSecretRequestOptions>]>)('fifteen minutes %s', (_name, over) => {
    expect(minutes({ ...inConversation, ...over })).toEqual([15, 15]);
  });

  it('a given time wins, shorter or longer', () => {
    expect(minutes({ ...inConversation, ttlMs: 5 * MINUTE })).toEqual([5, 5]);
    expect(minutes({ ...inConversation, askedBySession: undefined, ttlMs: 40 * MINUTE })).toEqual([40, 40]);
  });

  it('it can still be filled in once after half an hour, and only once', () => {
    const { token } = drop.create(inConversation);
    vi.advanceTimersByTime(30 * MINUTE);
    const { csrfToken } = drop.getPending(token)!;
    expect(drop.submit(token, csrfToken, { secret: 'example' })).not.toBeNull();
    expect(drop.submit(token, csrfToken, { secret: 'example' })).toBeNull();
  });

  it('unused, the session that asked hears of it once, after the hour and not before', () => {
    const told = vi.fn();
    drop.onExpiredUnused(told);
    drop.create(inConversation);
    vi.advanceTimersByTime(60 * MINUTE);
    expect(told).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5 * MINUTE);
    expect(told).toHaveBeenCalledTimes(1);
  });
});
