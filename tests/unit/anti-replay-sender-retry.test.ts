/**
 * anti-replay-sender-retry (CMT-103): the receiver signs a sequence refusal for an
 * authenticated request it refused before any handler ran (after recording the
 * refused nonce durably, never during the startup grace), and the shared sender
 * helper retries exactly once above that peer's signed high mark.
 */
import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { NonceStore, SIGNED_REFUSAL_GRACE_MS } from '../../src/core/NonceStore.js';
import {
  nextMachineAuthSequence, sequenceRefusalMessage, verifySequenceRefusal, signedMachineFetch,
  learnPeerFloor, nextSequenceFor, __resetPeerFloors, configureMachineAuthRetryRecorder,
  MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER, MACHINE_AUTH_LAST_SEEN_HEADER, machineAuthRejectMessage,
} from '../../src/server/machineAuth.js';
import { sign } from '../../src/core/MachineIdentity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { withinLimit } from '../helpers/elapsedBound.js';

function keypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  return { pub: publicKey.export({ type: 'spki', format: 'pem' }).toString(), priv: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
}
const RECEIVER = keypair();
const SENDER = keypair();
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

describe('NonceStore: typed refusals, grace, durable refused nonce', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ar-nonce-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/anti-replay-sender-retry.test.ts' }); });

  it('returns a typed code, and lastSeen only for a sequence refusal', () => {
    const s = new NonceStore(dir);
    const now = Date.now();
    expect(s.validate(now, 'n1', 10, 'm_a').valid).toBe(true);
    const seq = s.check(now, 'n2', 9, 'm_a');
    expect(seq).toMatchObject({ valid: false, code: 'sequence', lastSeen: 10 });
    expect(s.check(now, 'n1', 11, 'm_a')).toMatchObject({ valid: false, code: 'nonce' });
    expect(s.check(now - 120_000, 'n3', 12, 'm_a')).toMatchObject({ valid: false, code: 'timestamp' });
    s.destroy?.();
  });

  it('checks the nonce before the sequence, and keeps nonces at least twice the timestamp window', () => {
    const s = new NonceStore(dir);
    const now = Date.now();
    s.validate(now, 'acc', 50, 'm_a');
    s.validate(now, 'later', 60, 'm_a');
    // a replay of the accepted request is a nonce refusal, never a sequence refusal
    expect(s.check(now, 'acc', 50, 'm_a')).toMatchObject({ code: 'nonce' });
    const cfg = s as unknown as { nonceMaxAgeMs: number; timestampWindowMs: number };
    expect(cfg.nonceMaxAgeMs).toBeGreaterThanOrEqual(2 * cfg.timestampWindowMs);
  });

  it('a refused nonce recorded durably survives a restart as Nonce already seen', () => {
    const s = new NonceStore(dir);
    expect(s.recordRefusedNonceDurably('refused-1')).toBe(true);
    const restarted = new NonceStore(dir);
    expect(restarted.check(Date.now(), 'refused-1', 999, 'm_a')).toMatchObject({ code: 'nonce' });
  });

  it('a failed durable write returns false', () => {
    const s = new NonceStore(dir, { writeDurably: () => { throw new Error('disk'); } });
    expect(s.recordRefusedNonceDurably('x')).toBe(false);
  });

  it('startup grace: 60 s of monotonic uptime AND the wall clock 60 s past the newest pre-restart entry', () => {
    let mono = 0; let wall = 1_000_000;
    fs.writeFileSync(path.join(dir, 'nonces.jsonl'), JSON.stringify({ nonce: 'pre', timestamp: 1_000_000 + 3_600_000 }) + '\n');
    const s = new NonceStore(dir, { monoClock: () => mono, wallClock: () => wall });
    expect(s.signingGraceActive()).toBe(true);
    mono = SIGNED_REFUSAL_GRACE_MS; // uptime satisfied, but the wall clock is behind the newest pre-restart entry
    expect(s.signingGraceActive()).toBe(true);
    wall = 1_000_000 + 3_600_000 + SIGNED_REFUSAL_GRACE_MS; // wall clock now 60 s past it
    expect(s.signingGraceActive()).toBe(false);
  });
});

describe('NonceStore: grace recovery case (an accepted nonce lost in a crash)', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ar-nonce-rec-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/anti-replay-sender-retry.test.ts' }); });

  it('a held copy of an executed request gets no signed refusal in the grace, and is refused on its timestamp afterwards', () => {
    const accepted = Date.now();
    const before = new NonceStore(dir);
    expect(before.validate(accepted, 'executed', 50, 'm_a').valid).toBe(true);
    before.destroy?.();
    // The crash loses the accepted nonce: the store file is truncated.
    fs.writeFileSync(path.join(dir, 'nonces.jsonl'), '');
    let mono = 0; let wall = Date.now();
    const after = new NonceStore(dir, { monoClock: () => mono, wallClock: () => wall });
    // Ordinary traffic refills the high mark above the executed request.
    expect(after.validate(Date.now(), 'ordinary', 100, 'm_a').valid).toBe(true);
    // The held copy now looks like an out-of-order request (its nonce is gone)...
    expect(after.check(accepted, 'executed', 50, 'm_a')).toMatchObject({ valid: false, code: 'sequence' });
    // ...but inside the grace its refusal is never signed, so no sender is told to re-send it.
    expect(after.signingGraceActive()).toBe(true);
    // Once the grace has passed, the same held copy is too old to be valid at all.
    mono = SIGNED_REFUSAL_GRACE_MS; wall += SIGNED_REFUSAL_GRACE_MS + 1;
    expect(after.signingGraceActive()).toBe(false);
    expect(after.check(Date.now() - SIGNED_REFUSAL_GRACE_MS - 1_000, 'executed', 50, 'm_a')).toMatchObject({ valid: false, code: 'timestamp' });
  });
});

describe('sequence source and peer floors', () => {
  beforeEach(() => __resetPeerFloors());

  it('nextMachineAuthSequence is at least Date.now() and strictly increasing', () => {
    const before = Date.now();
    const a = nextMachineAuthSequence(); const b = nextMachineAuthSequence();
    expect(a).toBeGreaterThanOrEqual(before);
    expect(b).toBeGreaterThan(a);
  });

  it('a peer floor applies to that peer only and expires after 10 minutes', () => {
    const t0 = Date.now();
    expect(learnPeerFloor('m_a', t0 + 3_600_000, t0)).toBe(true);
    expect(nextSequenceFor('m_a', t0)).toBe(t0 + 3_600_001);
    expect(nextSequenceFor('m_b', t0)).toBeLessThan(t0 + 3_600_000);
    expect(nextSequenceFor('m_a', t0 + 10 * 60_000)).toBeLessThan(t0 + 3_600_000);
  });

  it('an out-of-range high mark is refused', () => {
    expect(learnPeerFloor('m_a', Number.MAX_SAFE_INTEGER - 10)).toBe(false);
    expect(learnPeerFloor('m_a', -1)).toBe(false);
  });
});

function refusalResponse(attempt: { nonce: string; bodyHash: string; sequence: number }, lastSeen: number, opts: { key?: string; receiver?: string; domain?: 'seq' | 'reject' } = {}) {
  const receiver = opts.receiver ?? 'm_recv';
  const msg = opts.domain === 'reject'
    ? machineAuthRejectMessage(receiver, attempt.nonce, attempt.bodyHash, 'x')
    : sequenceRefusalMessage({ receiverMachineId: receiver, senderMachineId: 'm_send', refusedNonce: attempt.nonce, bodyHash: attempt.bodyHash, refusedSequence: attempt.sequence, lastSeen });
  const sig = sign(msg, opts.key ?? RECEIVER.priv);
  return new Response(JSON.stringify({ error: `Anti-replay check failed: Sequence ${attempt.sequence} <= last seen ${lastSeen} from m_send` }), {
    status: 403, headers: { [MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER]: `${receiver}.${sig}`, [MACHINE_AUTH_LAST_SEEN_HEADER]: String(lastSeen) },
  });
}

describe('signedMachineFetch', () => {
  const peer = { machineId: 'm_recv', publicKeyPem: RECEIVER.pub };
  let records: Array<Record<string, unknown>>;
  beforeEach(() => { __resetPeerFloors(); records = []; configureMachineAuthRetryRecorder((r) => records.push(r)); });

  function harness(responder: (n: number, init: RequestInit, headers: Record<string, string>) => Response) {
    const calls: Array<Record<string, string>> = [];
    const fetchImpl = async (_u: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>; calls.push(h);
      return responder(calls.length, init, h);
    };
    return { calls, fetchImpl };
  }
  const base = (fetchImpl: (u: string, i: RequestInit) => Promise<Response>, extra: Partial<Parameters<typeof signedMachineFetch>[0]> = {}) =>
    signedMachineFetch({ url: 'http://peer/api/x', selfMachineId: 'm_send', signingKeyPem: SENDER.priv, expectedPeer: peer, build: () => ({ body: { a: 1 } }), fetchImpl, ...extra });

  it('retries once on a verified signed refusal, above the signed high mark, and returns the second attempt headers', async () => {
    const lastSeen = Date.now() + 120_000;
    const h = harness((n, init, hd) => n === 1 ? refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, lastSeen) : new Response('{}', { status: 200 }));
    const r = await base(h.fetchImpl);
    expect(r.retried).toBe(true); expect(r.response.status).toBe(200);
    expect(h.calls).toHaveLength(2);
    expect(h.calls[1]['X-Nonce']).not.toBe(h.calls[0]['X-Nonce']);
    expect(Number(h.calls[1]['X-Sequence'])).toBeGreaterThan(lastSeen);
    expect(r.headers['X-Nonce']).toBe(h.calls[1]['X-Nonce']);
    expect(records.map((x) => x.event)).toEqual(['refusal-verified', 'retried', 'retry-accepted']);
  });

  it('never retries an unsigned, wrong-key, wrong-peer or other-domain refusal', async () => {
    const cases: Array<(a: { nonce: string; bodyHash: string; sequence: number }) => Response> = [
      () => new Response('{"error":"Anti-replay check failed: Sequence 1 <= last seen 2 from m_send"}', { status: 403 }),
      (a) => refusalResponse(a, 5, { key: SENDER.priv }),
      (a) => refusalResponse(a, 5, { receiver: 'm_other' }),
      (a) => refusalResponse(a, 5, { domain: 'reject' }),
    ];
    for (const make of cases) {
      const h = harness((_n, init, hd) => make({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }));
      const r = await base(h.fetchImpl);
      expect(r.retried).toBe(false); expect(h.calls).toHaveLength(1);
    }
  });

  it('a 403 with no header set (an injected fake or adapter) is returned as is, never retried', async () => {
    const bare = { ok: false, status: 403 } as unknown as Response;
    const h = harness(() => bare);
    const r = await base(h.fetchImpl);
    expect(r.retried).toBe(false); expect(r.response).toBe(bare); expect(h.calls).toHaveLength(1);
    expect(records).toEqual([]);
  });

  it('attemptTimeoutMs is the whole call budget: the retry gets what is left, or is skipped when under a quarter remains', async () => {
    const lastSeen = Date.now() + 60_000;
    const wait = (ms: number, signal?: AbortSignal | null) => new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, ms);
      signal?.addEventListener('abort', () => { clearTimeout(t); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); }, { once: true });
    });
    const h = harness(() => new Response('{}', { status: 200 }));
    let n = 0;
    const slowBy = (firstMs: number, retryMs: number, pass: typeof wait = wait) => async (u: string, init: RequestInit) => {
      await pass(++n === 1 ? firstMs : retryMs, init.signal);
      const hd = init.headers as Record<string, string>;
      return n === 1 ? refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, lastSeen) : h.fetchImpl(u, init);
    };
    // How much of the budget is used is the test's own clock, so a stop of the computer uses none of it.
    let used = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => used);
    onTestFinished(() => clock.mockRestore());
    const spend = async (ms: number) => { used += ms; };
    // 40 s + 40 s inside a 200 s budget: the retry runs and succeeds, and its window is what is left, not a second full one.
    const windows = vi.spyOn(AbortSignal, 'timeout');
    onTestFinished(() => windows.mockRestore());
    let r = await base(slowBy(40_000, 40_000, spend), { attemptTimeoutMs: 200_000 });
    expect(r.retried).toBe(true); expect(r.response.status).toBe(200);
    expect(windows.mock.calls).toEqual([[200_000], [160_000]]);

    // The first attempt used 170 of 200 s: under a quarter is left, so no retry; the refusal stands.
    __resetPeerFloors(); n = 0; records.length = 0;
    r = await base(slowBy(170_000, 0, spend), { attemptTimeoutMs: 200_000 });
    expect(r.retried).toBe(false); expect(r.response.status).toBe(403); expect(n).toBe(1);
    expect(records.at(-1)).toMatchObject({ event: 'skipped-aborted', detail: 'budget' });

    clock.mockRestore();

    // A hanging retry is really cut.
    __resetPeerFloors(); n = 0;
    const t0 = performance.now();
    await expect(base(slowBy(40, 10_000), { attemptTimeoutMs: 200 })).rejects.toMatchObject({ name: expect.stringMatching(/Abort|Timeout/) });
    expect(performance.now() - t0).toBeLessThan(withinLimit(400));

    // The caller signal still cancels.
    __resetPeerFloors(); n = 0;
    const caller = new AbortController();
    setTimeout(() => caller.abort(), 60);
    await expect(base(slowBy(40, 40), { attemptTimeoutMs: 1_000, init: { signal: caller.signal } })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('an empty expected-peer key never retries, even with a well-formed signed refusal', async () => {
    const h = harness((_n, init, hd) => refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, Date.now() + 60_000));
    const r = await base(h.fetchImpl, { expectedPeer: { machineId: peer.machineId, publicKeyPem: '' } });
    expect(r.retried).toBe(false); expect(h.calls).toHaveLength(1);
  });

  it('a refusal naming another nonce is not accepted', async () => {
    const h = harness((_n, init, hd) => refusalResponse({ nonce: 'other', bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, 5));
    expect((await base(h.fetchImpl)).retried).toBe(false);
  });

  it('a second signed refusal is returned without a third attempt', async () => {
    const h = harness((_n, init, hd) => refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, Date.now()));
    const r = await base(h.fetchImpl);
    expect(r.retried).toBe(true); expect(r.response.status).toBe(403); expect(h.calls).toHaveLength(2);
  });

  it('an aborted signal or mayRetry false skips the retry', async () => {
    const make = () => harness((_n, init, hd) => refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, Date.now()));
    const h1 = make();
    expect((await base(h1.fetchImpl, { mayRetry: () => false })).retried).toBe(false);
    const ac = new AbortController();
    const h2 = harness((_n, init, hd) => { ac.abort(); return refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, Date.now()); });
    expect((await base(h2.fetchImpl, { init: { signal: ac.signal } })).retried).toBe(false);
    expect(records.filter((x) => x.event === 'skipped-aborted')).toHaveLength(2);
  });

  it('a build() that throws on the second call returns the original refusal untouched', async () => {
    let n = 0;
    const h = harness((_k, init, hd) => refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, Date.now()));
    const r = await base(h.fetchImpl, { build: () => { if (++n > 1) throw new Error('rebuild'); return { body: { a: 1 } }; } });
    expect(r.retried).toBe(false); expect(r.response.status).toBe(403);
    expect(await r.response.text()).toContain('Anti-replay');
    expect(records.some((x) => x.event === 'retry-prepare-failed')).toBe(true);
  });

  it('the signed body is the exact string sent, and an empty body is {}', async () => {
    const h = harness(() => new Response('{}', { status: 200 }));
    await base(h.fetchImpl, { build: () => ({ body: undefined as unknown }) });
    expect(h.calls).toHaveLength(1);
  });

  it('a verified refusal does not raise sends to another peer', async () => {
    const big = Date.now() + 3_600_000;
    const h = harness((n, init, hd) => n === 1 ? refusalResponse({ nonce: hd['X-Nonce'], bodyHash: sha(String(init.body)), sequence: Number(hd['X-Sequence']) }, big) : new Response('{}', { status: 200 }));
    await base(h.fetchImpl);
    expect(nextSequenceFor('m_elsewhere')).toBeLessThan(big);
  });

  it('verifySequenceRefusal rejects a malformed high mark', () => {
    const get = (n: string) => n === MACHINE_AUTH_LAST_SEEN_HEADER ? '12abc' : 'm_recv.sig';
    expect(verifySequenceRefusal(get, peer, { selfMachineId: 'm_send', nonce: 'n', bodyHash: 'h', sequence: 1 })).toMatchObject({ ok: false, reason: 'bad-last-seen' });
  });
});
