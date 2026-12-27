/**
 * The listener daemon under the machine-local pairing policy
 * (docs/specs/threadline-machine-local-pairing-policy.md, item 4 and the listener-daemon tests).
 *
 * Contained: a temp state dir, an injected identity and HMAC key, and in-process fake relay sockets
 * through the socket factory. No network, no launchd, no real relay. Signal handlers are not
 * installed and process.exit is spied so a stray exit fails the test instead of ending it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { ListenerDaemon } from '../../src/threadline/listener-daemon.js';
import { RELAY_POLICY_CLOSE_CODE, type RelaySocketLike } from '../../src/threadline/client/RelayClient.js';
import { generateIdentityKeyPair } from '../../src/threadline/ThreadlineCrypto.js';
import type { PairingPolicyResult } from '../../src/threadline/MachineLocalPairingPolicy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { unixSocketPath } from '../../src/core/unixSocketPath.js';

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
}

function identity() {
  const kp = generateIdentityKeyPair();
  return {
    fingerprint: crypto.createHash('sha256').update(kp.publicKey).digest('hex').slice(0, 32),
    publicKey: kp.publicKey, privateKey: kp.privateKey, x25519PublicKey: Buffer.alloc(32),
    createdAt: new Date().toISOString(),
  } as never;
}

function result(relay: 'allow' | 'never-acquire'): PairingPolicyResult {
  return {
    pairing: relay === 'allow' ? 'allow' : 'refuse', relay, source: relay === 'allow' ? 'none' : 'file', problem: null,
    requiredMode: relay !== 'allow', generation: null, pendingTransition: null, fastPath: relay === 'allow',
    policy: null, marker: null, observation: null, lastUnenrollment: null,
    catchUp: { replicationCatchUpRequired: false, replicationMainCursor: null, replicationRevocationCursor: null, replicationMissingRange: null },
    relayWithheldByCatchUp: false, conditions: [], degradations: [], cleared: [], readAt: new Date().toISOString(),
  };
}

let tmpRoot: string;
let stateDir: string;
let sockets: FakeSocket[];
let daemons: ListenerDaemon[];
let exitSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-daemon-policy-'));
  stateDir = path.join(tmpRoot, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  sockets = [];
  daemons = [];
  exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => { throw new Error(`process.exit(${code}) must not be called`); }) as never);
});

afterEach(() => {
  for (const d of daemons) { try { d.shutdown(); } catch { /* best effort */ } }
  exitSpy.mockRestore();
  SafeFsExecutor.safeRmSync(tmpRoot, { recursive: true, force: true, operation: 'tests/unit/listener-daemon-policy.test.ts' });
});

function makeDaemon(readPolicy?: (dir: string) => PairingPolicyResult): ListenerDaemon {
  const d = new ListenerDaemon(
    {
      stateDir,
      relayUrl: 'ws://fake.invalid/v1/connect',
      agentName: 'test-agent',
      healthIntervalMs: 60 * 60_000,
      logPath: path.join(stateDir, 'logs', 'listener-daemon.log'),
      logMaxBytes: 1024 * 1024,
      socketPath: unixSocketPath(tmpRoot, 'no-such.sock'),
      policyPeekMs: 60 * 60_000, // the test drives peeks by hand
    },
    {
      ...(readPolicy ? { readPolicy } : {}),
      identity: identity(),
      signingKey: Buffer.alloc(32, 7),
      installSignalHandlers: false,
      socketFactory: () => { const s = new FakeSocket(); sockets.push(s); return s; },
    },
  );
  daemons.push(d);
  return d;
}

function health(): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(stateDir, 'listener-health.json'), 'utf-8'));
}

/** Complete the relay login on the newest fake socket. */
function login(): FakeSocket {
  const s = sockets[sockets.length - 1];
  s.open();
  s.frame({ type: 'challenge', nonce: crypto.randomBytes(32).toString('base64') });
  s.frame({ type: 'auth_ok', sessionId: 'sess-d', heartbeatInterval: 30_000 });
  return s;
}

const HEARTBEAT_FIELDS = ['pid', 'uptime', 'state', 'disconnects10m', 'msgsIn', 'msgsOut', 'reconnectDelay', 'lastMessage', 'snapshotAge'];

describe('listener daemon: machine-local pairing policy', () => {
  it('started under refuse: idles with no socket, policy never-acquire in its health file, heartbeat otherwise unchanged', async () => {
    const d = makeDaemon(() => result('never-acquire'));
    await d.start();
    expect(sockets).toHaveLength(0);
    expect(d.policyState).toBe('never-acquire');
    const h = health();
    expect(h.policy).toBe('never-acquire');
    expect(h.state).toBe('disconnected');
    for (const k of HEARTBEAT_FIELDS) expect(h).toHaveProperty(k);
    // Still refusing on later peeks: still no socket, and the daemon keeps running.
    d.peekPolicyNow();
    d.peekPolicyNow();
    expect(sockets).toHaveLength(0);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('an already-connected daemon closes its socket on the first peek that refuses, and does not exit', async () => {
    let relay: 'allow' | 'never-acquire' = 'allow';
    const d = makeDaemon(() => result(relay));
    const started = d.start();
    const s = login();
    await started;
    expect(health().state).toBe('connected');
    relay = 'never-acquire';
    expect(d.peekPolicyNow()).toBe('never-acquire');
    expect(s.closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
    expect(health()).toMatchObject({ policy: 'never-acquire', state: 'disconnected' });
    await new Promise((r) => setTimeout(r, 30));
    expect(sockets).toHaveLength(1); // no reconnect while withheld
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('on allow it re-runs its start-up in process and connects as today, under no supervisor', async () => {
    let relay: 'allow' | 'never-acquire' = 'never-acquire';
    const d = makeDaemon(() => result(relay));
    await d.start();
    expect(d.startupRunCount).toBe(1);
    expect(sockets).toHaveLength(0);
    relay = 'allow';
    expect(d.peekPolicyNow()).toBe('allow');
    expect(d.startupRunCount).toBe(2);
    expect(sockets).toHaveLength(1);
    login();
    await new Promise((r) => setTimeout(r, 10));
    expect(health()).toMatchObject({ policy: 'allow', state: 'connected' });
    // A further allow peek is not a transition: start-up is not re-run again.
    d.peekPolicyNow();
    expect(d.startupRunCount).toBe(2);
    expect(sockets).toHaveLength(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('a policy read that throws is never-acquire (fail closed)', async () => {
    const d = makeDaemon(() => { throw new Error('unreadable'); });
    await d.start();
    expect(sockets).toHaveLength(0);
    expect(health().policy).toBe('never-acquire');
  });

  it('a socket held under never-acquire (opened around the guard) is closed on the next peek', async () => {
    let relay: 'allow' | 'never-acquire' = 'allow';
    const d = makeDaemon(() => result(relay));
    const started = d.start();
    login();
    await started;
    relay = 'never-acquire';
    d.peekPolicyNow(); // withholds and closes
    // Simulate a socket opened around the guard while still refused: the next refusing peek (not a
    // transition, so no withhold runs) still finds it through the live-socket check and closes it.
    relay = 'allow';
    (d as unknown as { lastPolicy: PairingPolicyResult }).lastPolicy = result('allow');
    const relayClient = (d as unknown as { relay: { connect(): Promise<string> } }).relay;
    const p = relayClient.connect().catch(() => undefined);
    expect(sockets).toHaveLength(2);
    relay = 'never-acquire';
    d.peekPolicyNow();
    expect(sockets[1].closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
    await p;
  });

  it('on a never-enrolled host the real peek writes nothing; enrolling later closes a connected daemon within one peek', async () => {
    const d = makeDaemon(); // the real, pure peekPairingPolicy
    const started = d.start();
    login();
    await started;
    expect(fs.existsSync(path.join(stateDir, 'machine'))).toBe(false);
    expect(fs.existsSync(path.join(stateDir, 'state', 'machine-local'))).toBe(false);
    d.peekPolicyNow();
    expect(fs.existsSync(path.join(stateDir, 'machine'))).toBe(false);
    expect(fs.existsSync(path.join(stateDir, 'state', 'machine-local'))).toBe(false);
    // A host shell enrolls the machine (policy-only refuse).
    fs.mkdirSync(path.join(stateDir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'machine', 'threadline-pairing-policy.json'),
      JSON.stringify({ schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 'test', setAt: '2026-12-08T00:00:00Z' }));
    expect(d.peekPolicyNow()).toBe('never-acquire');
    expect(sockets[0].closed?.code).toBe(RELAY_POLICY_CLOSE_CODE);
    // The daemon never writes the server-only folder.
    expect(fs.existsSync(path.join(stateDir, 'state', 'machine-local'))).toBe(false);
  });
});

describe('listener daemon: a refusal notice is not put into the inbox', () => {
  it('writes the ordinary message and not the notice', async () => {
    const d = makeDaemon(() => result('allow'));
    const started = d.start();
    const socket = login();
    await started;
    const arrive = (messageId: string, body: unknown) => socket.frame({ type: 'message', envelope: {
      from: 'a'.repeat(32), to: 'b'.repeat(32), threadId: 'thread-r', messageId, timestamp: new Date().toISOString(),
      payload: Buffer.from(JSON.stringify(body)).toString('base64'),
    } });
    arrive('m-notice', { type: 'delivery-refused', refusedMessageId: 'm-refused-1', reason: 'encryption-required' });
    arrive('m-chat', { type: 'chat', text: 'What does "delivery-refused" mean?' });
    const rows = fs.readFileSync(path.join(stateDir, 'threadline', 'inbox.jsonl.active'), 'utf-8').trim().split('\n').map((l) => JSON.parse(l).id);
    expect(rows).toEqual(['m-chat']);
  });
});
