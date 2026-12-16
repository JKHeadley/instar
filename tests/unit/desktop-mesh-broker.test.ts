import { describe, expect, it, vi } from 'vitest';
import { DesktopMeshBroker, REPLAY_SNIFF_MS } from '../../src/server/DesktopMeshBroker.js';
import { withinLimit } from '../helpers/elapsedBound.js';

/** The body a Response accepts (the DOM BodyInit name is not in this project's type libs). */
type ResponseBody = ConstructorParameters<typeof Response>[0];
import { generateSigningKeyPair, verify } from '../../src/core/MachineIdentity.js';
import { canonicalDesktopOperatorAssertion } from '../../src/core/DesktopOperatorAssertion.js';

const SELF = `m_${'a'.repeat(32)}`;
const TARGET = `m_${'b'.repeat(32)}`;
const OTHER = `m_${'c'.repeat(32)}`;

describe('DesktopMeshBroker', () => {
  it('reserves three remote slots during concurrent admission and quarantines a restarted front', async () => {
    const keys = generateSigningKeyPair();
    let now = 1_800_000_000_000;
    const pending: Array<(response: Response) => void> = [];
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }],
      verifyFrontSession: () => true, now: () => now,
      fetch: (() => new Promise<Response>(resolve => pending.push(resolve))) as typeof fetch,
    });
    const input = { machineId: TARGET, browserPublicKey: 'browser-key',
      browserEcdhPublicKey: 'ecdh-key', browserNonce: '0123456789abcdef' };
    await expect(broker.begin('front-pin', input)).rejects.toThrow('target unavailable');
    now += 25_000;
    const begins = [broker.begin('front-pin', input), broker.begin('front-pin', input),
      broker.begin('front-pin', input)];
    await vi.waitFor(() => expect(pending).toHaveLength(3));
    await expect(broker.begin('front-pin', input)).rejects.toThrow('target unavailable');
    pending.forEach((resolve, index) => resolve(Response.json({
      requestId: `12345678-1234-1234-1234-${String(index + 1).padStart(12, '0')}`,
      targetSessionToken: 'T'.repeat(43),
    })));
    await Promise.all(begins);
    await expect(broker.begin('front-pin', input)).rejects.toThrow('target unavailable');
    broker.close();
  });

  it('cannot resurrect a target grant or heartbeat after front shutdown during begin', async () => {
    const keys = generateSigningKeyPair();
    let answer!: (response: Response) => void;
    const beginReply = new Promise<Response>(resolve => { answer = resolve; });
    let signalFetch!: () => void;
    const fetchStarted = new Promise<void>(resolve => { signalFetch = resolve; });
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }],
      verifyFrontSession: () => true, startupQuarantineMs: 0,
      fetch: (() => { signalFetch(); return beginReply; }) as typeof fetch,
    });
    const started = broker.begin('front-pin', { machineId: TARGET, browserPublicKey: 'browser-key',
      browserEcdhPublicKey: 'ecdh-key', browserNonce: '0123456789abcdef' });
    await fetchStarted;
    broker.close();
    answer(Response.json({ requestId: '12345678-1234-1234-1234-123456789abc',
      targetSessionToken: 'T'.repeat(43) }));
    await expect(started).rejects.toThrow('desktop front closed');
    expect(broker.hasRequest('12345678-1234-1234-1234-123456789abc')).toBe(false);
    await expect(broker.begin('front-pin', { machineId: TARGET, browserPublicKey: 'browser-key',
      browserEcdhPublicKey: 'ecdh-key', browserNonce: '0123456789abcdef' }))
      .rejects.toThrow('target unavailable');
  });

  it('attests the exact target and browser only after a live front PIN session', async () => {
    const keys = generateSigningKeyPair();
    let pinValid = false;
    const requests: Array<Record<string, unknown>> = [];
    const send = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.redirect).toBe('manual');
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      requests.push(body);
      return Response.json({ requestId: '12345678-1234-1234-1234-123456789abc', targetSessionToken: 'T'.repeat(43) }, { status: 201 });
    });
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }],
      verifyFrontSession: token => pinValid && token === 'front-pin', fetch: send as typeof fetch,
      now: () => 1_800_000_000_000, startupQuarantineMs: 0 });
    const input = { machineId: TARGET, browserPublicKey: 'browser-key', browserEcdhPublicKey: 'ecdh-key',
      browserNonce: '0123456789abcdef' };
    await expect(broker.begin('front-pin', input)).rejects.toThrow('PIN');
    expect(send).not.toHaveBeenCalled();
    pinValid = true;
    await expect(broker.begin('front-pin', { ...input, machineId: OTHER })).rejects.toThrow('target unavailable');
    expect(send).not.toHaveBeenCalled();
    const begun = await broker.begin('front-pin', input);
    expect(begun.requestId).toBe('12345678-1234-1234-1234-123456789abc');
    const assertion = requests[0].assertion as Record<string, unknown>;
    expect(assertion.issuerMachineId).toBe(SELF);
    expect(assertion.targetMachineId).toBe(TARGET);
    const { signature, ...unsigned } = assertion;
    expect(verify(canonicalDesktopOperatorAssertion(unsigned as never), String(signature), keys.publicKey)).toBe(true);
    pinValid = false;
    await expect(broker.control('front-pin', begun.requestId, 'status')).rejects.toThrow('request unavailable');
    expect(send).toHaveBeenCalledTimes(1);
    await (broker as unknown as { refresh(id: string, token: string): Promise<void> })
      .refresh(begun.requestId, 'front-pin');
    expect(requests[1]).toEqual(expect.objectContaining({
      requestId: begun.requestId, operation: 'revoke', targetSessionToken: 'T'.repeat(43),
    }));
    expect(broker.hasRequest(begun.requestId)).toBe(false);
    broker.close();
  });

  it('routes only one short-lived ticket to its matching target', async () => {
    const keys = generateSigningKeyPair();
    const requestId = '12345678-1234-1234-1234-123456789abc';
    const ticket = 'K'.repeat(43);
    let now = 1_800_000_000_000;
    const send = vi.fn(async (url: string) => Response.json(url.endsWith('operator-begin')
      ? { requestId, targetSessionToken: 'T'.repeat(43) }
      : { machineId: TARGET, label: 'Mac Mini', ticket }));
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }],
      verifyFrontSession: () => true, fetch: send as typeof fetch, now: () => now,
      startupQuarantineMs: 0 });
    await broker.begin('front-pin', { machineId: TARGET, browserPublicKey: 'browser-key',
      browserEcdhPublicKey: 'ecdh-key', browserNonce: '0123456789abcdef' });
    await broker.control('front-pin', requestId, 'ticket', { connectionNonce: 'nonce', signature: 'proof' });
    expect(broker.consumeTicket(ticket)).toEqual({ requestId, machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', url: 'https://echo-mini.dawn-tunnel.dev' });
    expect(broker.consumeTicket(ticket)).toBeNull();
    now += 20_000;
    broker.close();
  });

  it('stops locally before peer lookup and refuses another session without disconnecting', async () => {
    const keys = generateSigningKeyPair();
    const requestId = '12345678-1234-1234-1234-123456789abc';
    let peerOnline = true;
    const forgotten: string[] = [];
    const send = vi.fn(async () => Response.json({ requestId, targetSessionToken: 'T'.repeat(43) }));
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => peerOnline ? [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }] : [],
      verifyFrontSession: () => true, fetch: send as typeof fetch,
      startupQuarantineMs: 0, onForget: id => forgotten.push(id) });
    await broker.begin('owner', { machineId: TARGET, browserPublicKey: 'key',
      browserEcdhPublicKey: 'ecdh', browserNonce: '0123456789abcdef' });
    await expect(broker.control('other', requestId, 'revoke')).rejects.toThrow('request unavailable');
    expect(broker.hasRequest(requestId)).toBe(true);
    expect(forgotten).toEqual([]);
    peerOnline = false;
    expect(await broker.control('owner', requestId, 'revoke')).toEqual({ revoked: true });
    expect(broker.hasRequest(requestId)).toBe(false);
    expect(forgotten).toEqual([requestId]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not issue a ticket when Stop overtakes an in-flight command', async () => {
    const keys = generateSigningKeyPair();
    const requestId = '12345678-1234-1234-1234-123456789abc';
    const ticket = 'K'.repeat(43);
    let answer!: (response: Response) => void;
    let ticketSignal: AbortSignal | undefined;
    let signalCommand!: () => void;
    const commandStarted = new Promise<void>(resolve => { signalCommand = resolve; });
    const send = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('operator-begin')) return Response.json({ requestId, targetSessionToken: 'T'.repeat(43) });
      if (url.endsWith('operator-command')) {
        if (JSON.parse(String(init?.body)).operation === 'revoke') return Response.json({ revoked: true });
        ticketSignal = init?.signal ?? undefined;
        signalCommand();
        return new Promise<Response>(resolve => { answer = resolve; });
      }
      return Response.json({});
    });
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }],
      verifyFrontSession: () => true, fetch: send as typeof fetch, startupQuarantineMs: 0 });
    await broker.begin('owner', { machineId: TARGET, browserPublicKey: 'key',
      browserEcdhPublicKey: 'ecdh', browserNonce: '0123456789abcdef' });
    const pending = broker.control('owner', requestId, 'ticket');
    await commandStarted;
    const stop = broker.control('owner', requestId, 'revoke');
    expect(ticketSignal?.aborted).toBe(true);
    answer(Response.json({ machineId: TARGET, ticket }));
    await expect(pending).rejects.toThrow('request unavailable');
    expect(broker.consumeTicket(ticket)).toBeNull();
    await stop;
  });

  it('relays the screen list read to the target', async () => {
    const keys = generateSigningKeyPair();
    const requestId = '12345678-1234-1234-1234-123456789abc';
    const bodies: Array<Record<string, unknown>> = [];
    const send = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('operator-begin')) return Response.json({ requestId, targetSessionToken: 'T'.repeat(43) });
      if (url.endsWith('operator-command')) {
        bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        return Response.json({ supported: true, platform: 'macos', displays: [], currentDisplayId: null, canShowAll: false });
      }
      return Response.json({});
    });
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }],
      verifyFrontSession: () => true, fetch: send as typeof fetch, startupQuarantineMs: 0 });
    await broker.begin('owner', { machineId: TARGET, browserPublicKey: 'key',
      browserEcdhPublicKey: 'ecdh', browserNonce: '0123456789abcdef' });
    expect(await broker.control('owner', requestId, 'displays')).toMatchObject({ supported: true, platform: 'macos' });
    expect(bodies.at(-1)).toMatchObject({ operation: 'displays', requestId });
    broker.close();
  });

  it('feeds the shared rope health authority only for transport failures', async () => {
    const keys = generateSigningKeyPair();
    const results: boolean[] = [];
    let transportFails = false;
    const broker = new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keys.privateKey,
      peers: () => [{ machineId: TARGET, url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' }],
      verifyFrontSession: () => true,
      startupQuarantineMs: 0,
      recordRopeResult: (_id, _kind, ok) => { results.push(ok); },
      fetch: (async () => {
        if (transportFails) throw new Error('offline');
        return Response.json({ error: 'desktop dark' }, { status: 503 });
      }) as typeof fetch,
    });
    const input = { machineId: TARGET, browserPublicKey: 'browser-key',
      browserEcdhPublicKey: 'ecdh-key', browserNonce: '0123456789abcdef' };
    await expect(broker.begin('front-pin', input)).rejects.toThrow('unavailable');
    transportFails = true;
    await expect(broker.begin('front-pin', input)).rejects.toThrow('offline');
    expect(results).toEqual([true, false]);
  });
});

describe('DesktopMeshBroker — a named replay refusal', () => {
  const input = { machineId: TARGET, browserPublicKey: 'browser-key',
    browserEcdhPublicKey: 'ecdh-key', browserNonce: '0123456789abcdef' };
  const TUNNEL = { url: 'https://echo-mini.dawn-tunnel.dev', kind: 'cloudflare' as const };

  const make = (keyPem: string, body: () => ResponseBody) => new DesktopMeshBroker({ selfMachineId: SELF, signingKeyPem: keyPem,
    peers: () => [{ machineId: TARGET, ...TUNNEL }], verifyFrontSession: () => true, startupQuarantineMs: 0,
    fetch: (async () => new Response(body(), { status: 403, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch,
  });
  const GENERIC = 'Remote desktop request was refused by the target.';

  it('the receiver\'s anti-replay answer is named as a replay', async () => {
    const { DESKTOP_REPLAY_REFUSED } = await import('../../src/server/DesktopMeshBroker.js');
    const keys = generateSigningKeyPair();
    const broker = make(keys.privateKey, () => JSON.stringify({ error: 'Anti-replay check failed: Sequence 5 <= last seen 7 from m_x' }));
    await expect(broker.begin('front-pin', input)).rejects.toThrow(DESKTOP_REPLAY_REFUSED);
    broker.close();
  });

  it.each([
    ['another 403 reason', () => JSON.stringify({ error: 'Machine not authorized' })],
    ['the phrase in a non-JSON body', () => '<html>Anti-replay check failed</html>'],
    ['the phrase outside the error field', () => JSON.stringify({ error: 'Machine not authorized', note: 'Anti-replay check failed' })],
    ['an oversized body', () => JSON.stringify({ error: 'Anti-replay check failed: ' + 'x'.repeat(200_000) })],
    ['a body that errors', () => new ReadableStream({ start(c) { c.error(new Error('boom')); } })],
    ['the answer padded past the cap with trailing text', () => JSON.stringify({ error: 'Anti-replay check failed: Sequence 1 <= last seen 2' }) + ' '.repeat(1_100) + 'junk'],
    ['a look-alike without the receiver\'s delimiter', () => JSON.stringify({ error: 'Anti-replay check failed to initialize' })],
    ['valid answer JSON filling exactly 1 KiB, then another chunk', () => {
      const head = JSON.stringify({ error: 'Anti-replay check failed: Sequence 1 <= last seen 2' });
      const full = head.slice(0, -1) + ' '.repeat(1_024 - head.length) + '}';
      const bytes = new TextEncoder().encode(full);
      return new ReadableStream({ start(c) { c.enqueue(bytes); c.enqueue(new TextEncoder().encode('x')); c.close(); } });
    }],
    ['the answer prefix followed by invalid UTF-8', () => {
      const enc = new TextEncoder();
      const parts = [enc.encode('{"error":"Anti-replay check failed: '), new Uint8Array([0xff, 0xfe]), enc.encode('"}')];
      return new ReadableStream({ start(c) { for (const p of parts) c.enqueue(p); c.close(); } });
    }],
    ['more than 64 empty chunks before a valid answer', () => {
      const answer = new TextEncoder().encode(JSON.stringify({ error: 'Anti-replay check failed: Sequence 1 <= last seen 2' }));
      return new ReadableStream({ start(c) { for (let i = 0; i < 70; i++) c.enqueue(new Uint8Array(0)); c.enqueue(answer); c.close(); } });
    }],
    ['the bare prefix with no reason', () => JSON.stringify({ error: 'Anti-replay check failed: ' })],
    ['the prefix with a whitespace-only reason', () => JSON.stringify({ error: 'Anti-replay check failed:   ' })],
  ])('keeps the generic text for %s', async (_name, body) => {
    const keys = generateSigningKeyPair();
    const broker = make(keys.privateKey, body as () => ResponseBody);
    await expect(broker.begin('front-pin', input)).rejects.toThrow(GENERIC);
    broker.close();
  });

  it('a stalled 403 body falls back to the generic text within the sniff limit', async () => {
    const keys = generateSigningKeyPair();
    const broker = make(keys.privateKey, () => new ReadableStream({ start() { /* never enqueues */ } }));
    const started = Date.now();
    await expect(broker.begin('front-pin', input)).rejects.toThrow(GENERIC);
    expect(Date.now() - started).toBeLessThan(withinLimit(REPLAY_SNIFF_MS));
    broker.close();
  });

  it('a cancel that never settles does not hold the refusal', async () => {
    const keys = generateSigningKeyPair();
    const cancel = vi.fn(() => new Promise<void>(() => { /* never settles */ }));
    const broker = make(keys.privateKey, () => new ReadableStream({ start() { /* never enqueues */ }, cancel }));
    const started = Date.now();
    await expect(broker.begin('front-pin', input)).rejects.toThrow(GENERIC);
    expect(Date.now() - started).toBeLessThan(withinLimit(REPLAY_SNIFF_MS));
    expect(cancel).toHaveBeenCalledTimes(1);
    broker.close();
  });
});
