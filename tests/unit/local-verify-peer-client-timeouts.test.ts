/**
 * CMT-2082 — the peer client's run request waits the accepted-offer round trip, not the status read's bound.
 *
 * `peer-dispatch-unanswered` was firing at 10 s on offers the peer ACCEPTED: the coordinator's one
 * client timeout covered the run request too, and a peer that checks its slot and writes its marker
 * before answering can take longer than that. The status read keeps its 10 s; the run request waits
 * PEER_RUN_TIMEOUT_MS (45 s). Beyond that it is still unanswered, never a hang.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { makePeerClient, PEER_RUN_TIMEOUT_MS } from '../../src/localVerify/localVerifyWiring.js';

afterEach(() => vi.useRealTimers());

/** A fetch that answers `/peer-run` after `runDelayMs` and `/peer-status` after `statusDelayMs`, honouring abort. */
function delayedFetch(runDelayMs: number, statusDelayMs: number): typeof fetch {
  return ((url: string, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    const isRun = String(url).endsWith('/local-verify/peer-run');
    const body = isRun
      ? { ok: true, attemptId: JSON.parse(String(init?.body ?? '{}')).attemptId }
      : { enabled: true, serviceBuilt: true, verifierVersion: '1.3.2155', policyHash: 'p', slotBusy: false, inFlight: null };
    const t = setTimeout(() => resolve(new Response(JSON.stringify(body), { status: 200 })), isRun ? runDelayMs : statusDelayMs);
    init?.signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Error('aborted')); });
  })) as unknown as typeof fetch;
}

const peer = { machineId: 'm_peer', url: 'http://peer.test' } as never;
const req = { attemptId: 'att-1', pr: 4138, headSha: 'a'.repeat(40), baseSha: 'b'.repeat(40) } as never;

describe('makePeerClient — two bounds (CMT-2082)', () => {
  it('an offer the peer accepts after 15 s is answered (run waits the round trip)', async () => {
    vi.useFakeTimers();
    const client = makePeerClient('t', 'echo', delayedFetch(15_000, 100));
    const p = client.run(peer, req);
    await vi.advanceTimersByTimeAsync(16_000);
    await expect(p).resolves.toMatchObject({ ok: true, attemptId: 'att-1' });
  });

  it('the status read keeps its 10 s bound: a peer answering status in 15 s reads as no answer', async () => {
    vi.useFakeTimers();
    const client = makePeerClient('t', 'echo', delayedFetch(100, 15_000));
    const p = client.status(peer);
    await vi.advanceTimersByTimeAsync(16_000);
    await expect(p).resolves.toBeNull();
  });

  it('a run with no answer inside PEER_RUN_TIMEOUT_MS is still unanswered (never a hang)', async () => {
    vi.useFakeTimers();
    const client = makePeerClient('t', 'echo', delayedFetch(PEER_RUN_TIMEOUT_MS + 5_000, 100));
    const p = client.run(peer, req);
    await vi.advanceTimersByTimeAsync(PEER_RUN_TIMEOUT_MS + 1_000);
    await expect(p).resolves.toBeNull();
  });

  it('the bounds are injectable and the defaults are 10 s and 45 s', async () => {
    expect(PEER_RUN_TIMEOUT_MS).toBe(45_000);
    vi.useFakeTimers();
    const client = makePeerClient('t', 'echo', delayedFetch(2_000, 100), 500, 1_000);
    const p = client.run(peer, req);
    await vi.advanceTimersByTimeAsync(3_000);
    await expect(p).resolves.toBeNull(); // the injected 1 s run bound
  });
});
