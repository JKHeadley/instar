// How long the coordinator waits for a peer: an offered run up to 45 s, every other question 10 s.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePeerClient } from '../../../src/localVerify/localVerifyWiring.js';

const peer = { machineId: 'm_peer', url: 'http://peer.test' };
const offer = { attemptId: 'attempt-1' } as never;

/** A peer that answers every request after `ms`, and gives up when the caller does. */
const answersAfter = (ms: number) => ((_url: string, init: RequestInit) => new Promise<Response>((resolve, reject) => {
  const timer = setTimeout(() => resolve(Response.json({ ok: true, attemptId: 'attempt-1', inFlight: null, verifierVersion: 'v', policyHash: 'p', slotBusy: false })), ms);
  init.signal!.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('aborted')); });
})) as unknown as typeof fetch;

describe('how long the coordinator waits for a peer', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it.each([11_000, 44_000])('an offer the peer accepts after %i ms counts as accepted', async (ms) => {
    const answer = makePeerClient('t', 'echo', answersAfter(ms)).run(peer, offer);
    await vi.advanceTimersByTimeAsync(ms);
    expect(await answer).toMatchObject({ ok: true, attemptId: 'attempt-1' });
  });

  it('an offer without an answer is given up after 45 s', async () => {
    const answer = makePeerClient('t', 'echo', answersAfter(60_000)).run(peer, offer);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(await answer).toBeNull();
  });

  it('a status question is still given up after 10 s', async () => {
    const answer = makePeerClient('t', 'echo', answersAfter(11_000)).status(peer);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await answer).toBeNull();
  });
});
