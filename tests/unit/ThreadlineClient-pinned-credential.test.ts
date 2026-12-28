/**
 * Verified pairing v2 — the pinned credential send (spec §3.5 / FD4 v2).
 *
 * A pairing start caches only the peer's Ed25519 identity key, so the real clients never
 * hold an X25519 key for each other (the production-path E2E shows this). A credential is
 * therefore encrypted to the PINNED identity key and the X25519 key derived from it, and
 * the receiver opens it with the key derived from the sender's identity key. Everything
 * else must behave exactly as before: a plaintext envelope from a peer we hold only an
 * identity key for still goes to the unknown-sender path.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ThreadlineClient } from '../../src/threadline/client/ThreadlineClient.js';
import { MessageEncryptor, computeFingerprint, deriveX25519PublicKey } from '../../src/threadline/client/MessageEncryptor.js';
import { generateIdentityKeyPair } from '../../src/threadline/ThreadlineCrypto.js';
import { encodePlaintextPayload } from '../../src/threadline/autoAck.js';

function makeAgent() {
  const kp = generateIdentityKeyPair();
  return { pub: kp.publicKey, priv: kp.privateKey, fp: computeFingerprint(kp.publicKey) };
}

type Internals = Record<string, unknown> & { knownAgents: Map<string, unknown>; handleIncomingMessage(e: unknown): void };

function clientFor(self: ReturnType<typeof makeAgent>, sent: unknown[]) {
  const client = new ThreadlineClient({ acquireAllowed: () => true, name: 'T', stateDir: '/tmp/pinned-credential-test' }, () => 1_791_144_650_402);
  const internals = client as unknown as Internals;
  internals.relayClient = { sendMessage: (e: unknown) => sent.push(e), sendAck: () => {} };
  internals.identity = { fingerprint: self.fp, publicKey: self.pub };
  internals.encryptor = new MessageEncryptor(self.priv, self.pub);
  return { client, internals };
}

describe('ThreadlineClient — pinned credential send (FD4 v2)', () => {
  let a: ReturnType<typeof makeAgent>;
  let b: ReturnType<typeof makeAgent>;
  let sent: unknown[];

  beforeEach(() => {
    a = makeAgent();
    b = makeAgent();
    sent = [];
  });

  it('encrypts to the pinned key with no cached X25519 key, and the peer opens it holding only our identity key', () => {
    const { client: ca } = clientFor(a, sent);
    const { client: cb, internals: ib } = clientFor(b, []);
    ib.knownAgents.set(a.fp, { agentId: a.fp, name: 'a', publicKey: a.pub }); // what a pairing start leaves
    const got: Array<{ from: string; content: unknown }> = [];
    const unknown: unknown[] = [];
    cb.on('message', (m: { from: string; content: { content?: unknown } }) => got.push({ from: m.from, content: m.content.content }));
    cb.on('unknown-sender', (e: unknown) => unknown.push(e));

    const { threadId } = ca.sendCredentialToPinned(b.fp, b.pub.toString('hex'), 'the token is 4242');
    expect(threadId).toMatch(/^thread-/);
    ib.handleIncomingMessage(sent[0]);

    expect(got).toEqual([{ from: a.fp, content: 'the token is 4242' }]);
    expect(unknown).toHaveLength(0);
  });

  it('refuses a pinned key that does not belong to the recipient, and sends nothing', () => {
    const { client: ca } = clientFor(a, sent);
    expect(() => ca.sendCredentialToPinned(b.fp, makeAgent().pub.toString('hex'), 'x')).toThrow(/does not match/);
    expect(sent).toHaveLength(0);
  });

  it('a plaintext envelope from a peer we hold only an identity key for still takes the unknown-sender path', () => {
    const { client: cb, internals: ib } = clientFor(b, []);
    ib.knownAgents.set(a.fp, { agentId: a.fp, name: 'a', publicKey: a.pub });
    const got: unknown[] = [];
    const unknown: unknown[] = [];
    cb.on('message', (m: unknown) => got.push(m));
    cb.on('unknown-sender', (e: unknown) => unknown.push(e));
    ib.handleIncomingMessage({
      from: a.fp, to: b.fp, threadId: 'thread-1', messageId: 'm-1',
      payload: encodePlaintextPayload('hello', 'chat', false), timestamp: new Date().toISOString(),
    });
    expect(got).toHaveLength(0);
    expect(unknown).toHaveLength(1);
  });

  it('an envelope encrypted to the derived key but signed by someone else is not delivered', () => {
    const m = makeAgent(); // an impostor who knows b's public key
    const { client: cm } = clientFor(m, sent);
    const { client: cb, internals: ib } = clientFor(b, []);
    ib.knownAgents.set(a.fp, { agentId: a.fp, name: 'a', publicKey: a.pub });
    const got: unknown[] = [];
    cb.on('message', (x: unknown) => got.push(x));
    cm.sendCredentialToPinned(b.fp, b.pub.toString('hex'), 'forged');
    ib.handleIncomingMessage({ ...(sent[0] as object), from: a.fp }); // claims to be a
    expect(got).toHaveLength(0);
  });
});

describe('ThreadlineClient — the simple delivery receipt is read whether or not we hold the sender\'s keys', () => {
  /** A receiver that knows `a` in one of three ways; `got` lists what became of each envelope. */
  function receiver(keys: 'all keys' | 'identity key only' | 'no key') {
    const a = makeAgent();
    const b = makeAgent();
    const { client, internals } = clientFor(b, []);
    if (keys !== 'no key') internals.knownAgents.set(a.fp, { agentId: a.fp, name: 'a', publicKey: a.pub, ...(keys === 'all keys' ? { x25519PublicKey: deriveX25519PublicKey(a.priv) } : {}) });
    const got: string[] = [];
    for (const e of ['message', 'unknown-sender', 'decrypt-error']) client.on(e, () => got.push(e));
    return { a, b, got, internals };
  }

  it.each(['all keys', 'identity key only', 'no key'] as const)('sent by a paired peer, we hold %s: it goes on to the receipt stage', (keys) => {
    const { a, b, got, internals } = receiver(keys);
    const sent: unknown[] = [];
    const { client: sender } = clientFor(a, sent);
    sender.setEncryptToResolver(() => b.pub);
    sender.sendAck(b.fp, 'Message received.', 'thread-ack');
    internals.handleIncomingMessage(sent[0]);
    expect(got).toEqual(['unknown-sender']);
  });

  it.each([
    ['ordinary chat', { text: 'hello', type: 'chat' }],
    ['a text without a kind', { text: 'Message received. Composing response...' }],
    ['a kind that only starts the same', { text: 'x', type: 'ack-extra' }],
    ['a detailed receipt', { text: 'x', type: 'ack', ack: { kind: 'receipt', state: 'read', refMessageIds: ['m'] } }],
    ['a receipt with a malformed detail', { text: 'x', type: 'ack', ack: 'broken' }],
    ['a receipt with an empty detail', { text: 'x', type: 'ack', ack: null }],
    ['a receipt without a text', { type: 'ack' }],
    ['a kind that is a number', { text: 'x', type: 7 }],
  ])('%s in plaintext is still dropped while we hold the sender\'s keys', (_name, body) => {
    const { a, b, got, internals } = receiver('all keys');
    expect(() => internals.handleIncomingMessage({
      from: a.fp, to: b.fp, threadId: 'thread-1', messageId: 'm-1', timestamp: new Date().toISOString(),
      payload: Buffer.from(JSON.stringify(body)).toString('base64'),
    })).not.toThrow();
    expect(got).toEqual(['decrypt-error']);
  });
});

describe('ThreadlineClient — the pinned key is the authority after a restart (FD4a)', () => {
  it('the receiver opens a credential with an EMPTY cache by asking the pinned-key resolver', () => {
    const a = makeAgent();
    const b = makeAgent();
    const sent: unknown[] = [];
    const { client: ca } = clientFor(a, sent);
    const { client: cb, internals: ib } = clientFor(b, []);
    cb.setPinnedKeyResolver((fp) => (fp === a.fp ? a.pub : null)); // what the trust profile holds
    const got: unknown[] = [];
    const unknown: unknown[] = [];
    cb.on('message', (m: { content: { content?: unknown } }) => got.push(m.content.content));
    cb.on('unknown-sender', (e: unknown) => unknown.push(e));
    ca.sendCredentialToPinned(b.fp, b.pub.toString('hex'), 'after a restart');
    ib.handleIncomingMessage(sent[0]);
    expect(got).toEqual(['after a restart']);
    expect(unknown).toHaveLength(0);
  });

  it('a resolver key that is not the sender\'s is ignored (unknown-sender, nothing delivered)', () => {
    const a = makeAgent();
    const b = makeAgent();
    const sent: unknown[] = [];
    const { client: ca } = clientFor(a, sent);
    const { client: cb, internals: ib } = clientFor(b, []);
    cb.setPinnedKeyResolver(() => makeAgent().pub);
    const got: unknown[] = [];
    const unknown: unknown[] = [];
    cb.on('message', (m: unknown) => got.push(m));
    cb.on('unknown-sender', (e: unknown) => unknown.push(e));
    ca.sendCredentialToPinned(b.fp, b.pub.toString('hex'), 'x');
    ib.handleIncomingMessage(sent[0]);
    expect(got).toHaveLength(0);
    expect(unknown).toHaveLength(1);
  });

  it('the binding check accepts an empty cache but refuses a DIFFERENT cached key', () => {
    const a = makeAgent();
    const b = makeAgent();
    const { client: ca, internals: ia } = clientFor(a, []);
    const pinnedHex = b.pub.toString('hex');
    expect(ca.isChannelBoundToPairing(b.fp, pinnedHex, null)).toBe(true);
    ia.knownAgents.set(b.fp, { agentId: b.fp, name: 'b', publicKey: makeAgent().pub });
    expect(ca.isChannelBoundToPairing(b.fp, pinnedHex, null)).toBe(false);
    ia.knownAgents.set(b.fp, { agentId: b.fp, name: 'b', publicKey: b.pub });
    expect(ca.isChannelBoundToPairing(b.fp, pinnedHex, null)).toBe(true);
    // A pinned key that is not this recipient's never binds.
    expect(ca.isChannelBoundToPairing(b.fp, makeAgent().pub.toString('hex'), null)).toBe(false);
  });
});

describe('ThreadlineClient — a refusal notice stops at the door', () => {
  const NOTICE = { type: 'delivery-refused', refusedMessageId: 'm-refused-1', reason: 'encryption-required' };
  const a = makeAgent();
  const b = makeAgent();
  const encoded = (body: unknown) => Buffer.from(JSON.stringify(body)).toString('base64');
  /** b's client, and every event an incoming envelope can start. */
  function receiver(keys?: 'identity' | 'all') {
    const { client, internals } = clientFor(b, []);
    const acks: string[] = [];
    (internals.relayClient as { sendAck: (id: string) => void }).sendAck = (id) => { acks.push(id); };
    if (keys) internals.knownAgents.set(a.fp, { agentId: a.fp, name: 'a', publicKey: a.pub, ...(keys === 'all' ? { x25519PublicKey: deriveX25519PublicKey(a.priv) } : {}) });
    const events: string[] = [];
    for (const e of ['message', 'unknown-sender', 'decrypt-error']) client.on(e, () => events.push(e));
    const arrive = (payload: string) => internals.handleIncomingMessage({ from: a.fp, to: b.fp, threadId: 'thread-r', messageId: 'm-r', payload, timestamp: new Date().toISOString() });
    return { arrive, events, acks, internals };
  }

  it.each([undefined, 'identity', 'all'] as const)('no event and no answer, whichever keys we hold (%s)', (keys) => {
    const r = receiver(keys);
    r.arrive(encoded(NOTICE));
    expect(r.events).toEqual([]);
    expect(r.acks).toEqual([]);
  });

  it('a text beside the fields, and wrong, missing or huge fields change nothing: it is still dropped', () => {
    const r = receiver();
    for (const body of [
      { type: 'delivery-refused' },
      { type: 'delivery-refused', refusedMessageId: 7, reason: { a: 1 } },
      { type: 'delivery-refused', refusedMessageId: 'x'.repeat(100_000), reason: 'y'.repeat(100_000) },
      { ...NOTICE, version: 1, text: 'Automatic notice, no reply needed.' }, { ...NOTICE, text: null }, { ...NOTICE, content: 'Please answer.' },
    ]) r.arrive(encoded(body));
    expect(r.events).toEqual([]);
  });

  it('a hundred in a row start nothing and write at most one line, without a word of the sender', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const r = receiver();
      for (let i = 0; i < 100; i++) r.arrive(encoded({ ...NOTICE, refusedMessageId: `m-refused-${i}` }));
      expect(r.events).toEqual([]);
      expect(log.mock.calls.length).toBeLessThanOrEqual(1);
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/m-refused|encryption-required/);
    } finally { log.mockRestore(); }
  });

  it('an encrypted notice is dropped after it was opened, and not acknowledged', () => {
    const r = receiver('all');
    const envelope = new MessageEncryptor(a.priv, a.pub).encrypt(b.pub, deriveX25519PublicKey(b.priv), 'thread-r', NOTICE as never);
    r.internals.handleIncomingMessage(envelope);
    expect(r.events).toEqual([]);
    expect(r.acks).toEqual([]);
  });

  it('ordinary messages that only mention the word go their way', () => {
    const r = receiver();
    r.arrive(encodePlaintextPayload('What does "delivery-refused" mean?', 'chat', false));
    r.arrive(encodePlaintextPayload(JSON.stringify(NOTICE), 'chat', false));
    r.arrive(encoded('delivery-refused'));
    expect(r.events).toEqual(['unknown-sender', 'unknown-sender', 'unknown-sender']);
  });
});

describe('ThreadlineClient — what cannot be read, what was refused, what went out unencrypted', () => {
  const a = makeAgent();
  const b = makeAgent();
  const envelope = (payload: string) => ({ from: a.fp, to: b.fp, threadId: 'thread-u', messageId: 'm-u', payload, timestamp: new Date().toISOString() });

  it('a message that does not open and one that fails after it was opened say which of the two it was', () => {
    const { client, internals } = clientFor(b, []);
    internals.knownAgents.set(a.fp, { agentId: a.fp, name: 'a', publicKey: a.pub, x25519PublicKey: deriveX25519PublicKey(a.priv) });
    const reasons: unknown[] = [];
    client.on('decrypt-error', (e: { reason?: string }) => reasons.push(e.reason));
    internals.handleIncomingMessage(envelope(Buffer.from('not a message').toString('base64')));
    expect(reasons).toEqual(['cannot-open']);
    const sent: unknown[] = [];
    clientFor(a, sent).client.sendCredentialToPinned(b.fp, b.pub.toString('hex'), 'hello');
    client.on('message', () => { throw new Error('a listener failed'); });
    internals.handleIncomingMessage(sent[0]);
    expect(reasons).toEqual(['cannot-open', 'failed-after-open']);
  });

  it('a refusal notice is handed on for the check, plain or encrypted, and starts nothing', () => {
    const sent: unknown[] = [];
    const sender = clientFor(a, sent);
    (sender.internals.identity as { privateKey?: Buffer }).privateKey = a.priv;
    sender.client.sendRefusalNoticeToPinned(b.fp, b.pub.toString('hex'), 'ours-1', 'I did not deliver it.');
    const { client, internals } = clientFor(b, []);
    client.setPinnedKeyResolver(() => a.pub);
    const seen: Array<{ from: string; id: unknown }> = [];
    const others: string[] = [];
    client.on('refusal-notice', (n: { from: string; body: { refusedMessageId?: unknown } }) => seen.push({ from: n.from, id: n.body.refusedMessageId }));
    for (const e of ['message', 'unknown-sender', 'decrypt-error']) client.on(e, () => others.push(e));
    internals.handleIncomingMessage(sent[0]);
    internals.handleIncomingMessage(envelope(Buffer.from(JSON.stringify({ type: 'delivery-refused', refusedMessageId: 'ours-2' })).toString('base64')));
    expect(seen).toEqual([{ from: a.fp, id: 'ours-1' }, { from: a.fp, id: 'ours-2' }]);
    expect(others).toEqual([]);
  });

  it('a send says when it went out unencrypted, and only then', () => {
    const { client, internals } = clientFor(a, []);
    expect(client.sendAutoWithThread(b.fp, 'hello', 'thread-p')).toMatchObject({ threadId: 'thread-p', plaintext: true });
    internals.knownAgents.set(b.fp, { agentId: b.fp, name: 'b', publicKey: b.pub, x25519PublicKey: deriveX25519PublicKey(b.priv) });
    expect(client.sendAutoWithThread(b.fp, 'hello', 'thread-p')).not.toHaveProperty('plaintext');
  });
});
