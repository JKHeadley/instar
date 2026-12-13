/**
 * RelayClient under the machine-local pairing policy
 * (docs/specs/threadline-machine-local-pairing-policy.md, enforcement item 3 and the RelayClient
 * acceptance tests).
 *
 * Contained: every socket is an in-process fake handed to the client through its socket factory. No
 * network, no real relay.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { RelayClient, RELAY_POLICY_CLOSE_CODE, type RelaySocketLike } from '../../src/threadline/client/RelayClient.js';
import { isRelayWithheldByPolicyError } from '../../src/threadline/client/relayPolicyGate.js';
import { generateIdentityKeyPair } from '../../src/threadline/ThreadlineCrypto.js';

class FakeSocket extends EventEmitter implements RelaySocketLike {
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  closed: { code?: number; reason?: string } | null = null;
  send(data: string): void { this.sent.push(JSON.parse(data)); }
  close(code?: number, reason?: string): void {
    if (this.closed) return;
    this.closed = { code, reason };
    this.readyState = 3;
    queueMicrotask(() => this.emit('close', code ?? 1005, Buffer.from(reason ?? '')));
  }
  open(): void { this.readyState = 1; this.emit('open'); }
  frame(obj: Record<string, unknown>): void { this.emit('message', Buffer.from(JSON.stringify(obj))); }
  /** The relay closes the socket from its side. */
  dropFromRelay(): void { this.readyState = 3; this.emit('close', 1006, Buffer.from('')); }
}

function identity() {
  const kp = generateIdentityKeyPair();
  return {
    fingerprint: crypto.createHash('sha256').update(kp.publicKey).digest('hex').slice(0, 32),
    publicKey: kp.publicKey, privateKey: kp.privateKey, x25519PublicKey: Buffer.alloc(32),
    createdAt: new Date().toISOString(),
  } as never;
}

const nonce = () => crypto.randomBytes(32).toString('base64');

function build(gate: { acquire: () => boolean; send?: () => boolean }) {
  const sockets: FakeSocket[] = [];
  const client = new RelayClient(
    { relayUrl: 'ws://fake.invalid/v1/connect', name: 't', reconnectInitialMs: 10, reconnectMaxMs: 20, reconnectJitter: 0 },
    identity(),
    {
      acquireAllowed: () => gate.acquire(),
      ...(gate.send ? { sendAllowed: () => gate.send!() } : {}),
      socketFactory: () => { const s = new FakeSocket(); sockets.push(s); return s; },
    },
  );
  client.on('error', () => { /* frames are not under test here */ });
  return { client, sockets };
}

/** Drive one full login on the newest socket. */
async function login(client: RelayClient, sockets: FakeSocket[]): Promise<FakeSocket> {
  const p = client.connect();
  const s = sockets[sockets.length - 1];
  s.open();
  s.frame({ type: 'challenge', nonce: nonce() });
  s.frame({ type: 'auth_ok', sessionId: 'sess-1', heartbeatInterval: 30_000 });
  await expect(p).resolves.toBe('sess-1');
  return s;
}

afterEach(() => { vi.useRealTimers(); });

describe('RelayClient: the acquireAllowed predicate', () => {
  it('relayActive: false when refused at boot, true while connected or while a reconnect is scheduled', async () => {
    let allow = false;
    const { client, sockets } = build({ acquire: () => allow });
    await client.connect().catch(() => undefined);
    expect(client.relayActive).toBe(false); // refused before any socket: a resume may connect
    allow = true;
    const s = await login(client, sockets);
    expect(client.relayActive).toBe(true);
    vi.useFakeTimers();
    s.dropFromRelay();
    await Promise.resolve();
    expect(client.relayHeld).toBe(false);   // no socket during backoff ...
    expect(client.relayActive).toBe(true);  // ... but a reconnect is scheduled: a resume must not dial
    client.disconnect();
    expect(client.relayActive).toBe(false);
  });

  it('is required: a client built without it cannot exist', () => {
    expect(() => new RelayClient({ relayUrl: 'ws://x.invalid', name: 't' }, identity(), undefined as never)).toThrow(TypeError);
    expect(() => new RelayClient({ relayUrl: 'ws://x.invalid', name: 't' }, identity(), {} as never)).toThrow(/acquireAllowed/);
  });

  it('given () => false, connect() opens nothing and rejects with the typed refusal', async () => {
    const { client, sockets } = build({ acquire: () => false });
    const err = await client.connect().catch((e: unknown) => e);
    expect(isRelayWithheldByPolicyError(err)).toBe(true);
    expect(sockets).toHaveLength(0);
    expect(client.connectionState).toBe('disconnected');
    expect(client.relayHeld).toBe(false);
  });

  it('a predicate that throws refuses (fail closed)', async () => {
    const { client, sockets } = build({ acquire: () => { throw new Error('unreadable'); } });
    await expect(client.connect()).rejects.toSatisfy(isRelayWithheldByPolicyError);
    expect(sockets).toHaveLength(0);
  });

  it('given false after a drop, no automatic reconnect is scheduled or dialled', async () => {
    let allow = true;
    const { client, sockets } = build({ acquire: () => allow });
    const s = await login(client, sockets);
    const withheld = vi.fn();
    client.on('reconnect-withheld', withheld);
    allow = false;
    s.dropFromRelay();
    await new Promise((r) => setTimeout(r, 60)); // fixed-wait-ok: observe that policy refusal never dials a reconnect during this period
    expect(sockets).toHaveLength(1);
    expect(withheld).toHaveBeenCalled();
  });

  it('checks again when the reconnect timer fires: allowed when scheduled, refused when due', async () => {
    let allow = true;
    const { client, sockets } = build({ acquire: () => allow });
    const s = await login(client, sockets);
    vi.useFakeTimers();
    s.dropFromRelay();            // scheduled under allow
    allow = false;                // refused before it fires
    const withheld = vi.fn();
    client.on('reconnect-withheld', withheld);
    vi.advanceTimersByTime(1_000);
    expect(sockets).toHaveLength(1);
    expect(withheld).toHaveBeenCalledTimes(1);
  });
});

describe('RelayClient: dial epochs', () => {
  it('a dial started under allow whose epoch is bumped before the socket opens is closed before anything is sent', async () => {
    const { client, sockets } = build({ acquire: () => true });
    const connected = vi.fn();
    client.on('connected', connected);
    const p = client.connect();
    const s = sockets[0];
    client.bumpDialEpoch();       // a policy or lease change while the dial is in flight
    s.open();
    await expect(p).rejects.toSatisfy(isRelayWithheldByPolicyError);
    expect(s.closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
    expect(s.sent).toEqual([]);
    expect(connected).not.toHaveBeenCalled();
    expect(client.connectionState).toBe('disconnected');
    expect(client.relayHeld).toBe(false);
    await new Promise((r) => setTimeout(r, 30));
    expect(sockets).toHaveLength(1); // a discarded dial never reconnects
  });

  it('a bump after open but before the challenge: the login answer is never signed or sent', async () => {
    const { client, sockets } = build({ acquire: () => true });
    const p = client.connect();
    const s = sockets[0];
    s.open();
    client.bumpDialEpoch();
    s.frame({ type: 'challenge', nonce: nonce() });
    await expect(p).rejects.toSatisfy(isRelayWithheldByPolicyError);
    expect(s.sent).toEqual([]);
    expect(s.closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
  });

  it('a refusal between the login answer and auth_ok: never marked connected', async () => {
    let allow = true;
    const { client, sockets } = build({ acquire: () => allow });
    const connected = vi.fn();
    client.on('connected', connected);
    const p = client.connect();
    const s = sockets[0];
    s.open();
    s.frame({ type: 'challenge', nonce: nonce() });
    expect(s.sent.map((f) => f.type)).toEqual(['auth']);
    allow = false;
    s.frame({ type: 'auth_ok', sessionId: 'late', heartbeatInterval: 30_000 });
    await expect(p).rejects.toSatisfy(isRelayWithheldByPolicyError);
    expect(connected).not.toHaveBeenCalled();
    expect(client.connectionState).toBe('disconnected');
    expect(client.relaySessionId).toBeNull();
  });

  it('a stale socket closing later does not disturb a newer dial', async () => {
    const { client, sockets } = build({ acquire: () => true });
    const old = await login(client, sockets);
    client.withholdForPolicy();
    const fresh = await login(client, sockets);
    old.dropFromRelay(); // the old socket's close arrives after the new login
    expect(client.connectionState).toBe('connected');
    expect(fresh.closed).toBeNull();
  });
});

describe('RelayClient: an established socket under a refuse change', () => {
  it('withholdForPolicy closes the socket at once, bumps the epoch and does not reconnect', async () => {
    const { client, sockets } = build({ acquire: () => true });
    const s = await login(client, sockets);
    const events: string[] = [];
    client.on('disconnected', (r: string) => events.push(`disconnected:${r}`));
    client.on('policy-withheld', () => events.push('policy-withheld'));
    const epoch = client.currentDialEpoch;
    client.withholdForPolicy();
    expect(s.closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
    expect(client.currentDialEpoch).toBe(epoch + 1);
    expect(client.connectionState).toBe('disconnected');
    expect(client.relayHeld).toBe(false);
    expect(events).toEqual(['disconnected:withheld-by-policy', 'policy-withheld']);
    await new Promise((r) => setTimeout(r, 60)); // fixed-wait-ok: observe that policy refusal never dials a reconnect during this period
    expect(sockets).toHaveLength(1);
  });

  it('outbound sends are refused while the send-side read refuses; acks (inbound handling) are not', async () => {
    let send = true;
    const { client, sockets } = build({ acquire: () => true, send: () => send });
    const s = await login(client, sockets);
    send = false;
    const env = { messageId: 'm1', from: 'a', to: 'b' } as never;
    expect(() => client.sendMessage(env)).toThrow(/withholds the agent relay/);
    expect(() => client.discover()).toThrow(/withholds the agent relay/);
    expect(() => client.subscribe()).toThrow(/withholds the agent relay/);
    expect(client.relayWithheldByPolicy).toBe(true);
    client.sendAck('m0');
    expect(s.sent.map((f) => f.type)).toEqual(['auth', 'ack']);
    send = true;
    client.sendMessage(env);
    expect(s.sent.map((f) => f.type)).toEqual(['auth', 'ack', 'message']);
  });

  it('without a sendAllowed read, sends fall back to the acquire predicate', async () => {
    let allow = true;
    const { client, sockets } = build({ acquire: () => allow });
    await login(client, sockets);
    allow = false;
    expect(() => client.sendMessage({ messageId: 'm' } as never)).toThrow(/withholds/);
  });

  it('inbound frames are still delivered while sends are refused and in the close window', async () => {
    let send = true;
    const { client, sockets } = build({ acquire: () => true, send: () => send });
    const s = await login(client, sockets);
    const got: unknown[] = [];
    client.on('message', (e: unknown) => got.push(e));
    send = false;
    s.frame({ type: 'message', envelope: { messageId: 'in-1' } });
    client.withholdForPolicy();
    // A frame already on the wire when the socket is being closed is delivered normally.
    s.frame({ type: 'message', envelope: { messageId: 'in-2' } });
    expect(got).toEqual([{ messageId: 'in-1' }, { messageId: 'in-2' }]);
  });
});

describe('RelayClient: the socket-mismatch check', () => {
  it('policy never-acquire with a socket held: emits, closes, and reports true once', async () => {
    const { client, sockets } = build({ acquire: () => true });
    const s = await login(client, sockets);
    const mismatch = vi.fn();
    client.on('policy-socket-mismatch', mismatch);
    expect(client.relayHeld).toBe(true);
    expect(client.checkPolicySocketMismatch(false)).toBe(true);
    expect(mismatch).toHaveBeenCalledTimes(1);
    expect(s.closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
    expect(client.relayHeld).toBe(false);
    expect(client.checkPolicySocketMismatch(false)).toBe(false);
  });

  it('a connecting socket counts as held, and its connect() settles instead of hanging', async () => {
    const { client, sockets } = build({ acquire: () => true });
    const p = client.connect();
    expect(client.relayHeld).toBe(true);
    expect(client.checkPolicySocketMismatch(false)).toBe(true);
    expect(sockets[0].closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
    await expect(p).rejects.toSatisfy(isRelayWithheldByPolicyError);
  });

  it('policy allow, or no socket: no mismatch', async () => {
    const { client, sockets } = build({ acquire: () => true });
    expect(client.checkPolicySocketMismatch(false)).toBe(false);
    const s = await login(client, sockets);
    expect(client.checkPolicySocketMismatch(true)).toBe(false);
    expect(s.closed).toBeNull();
  });
});
