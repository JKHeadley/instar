/**
 * anti-replay-sender-retry §3 "Every migrated sender": the senders that are not
 * standalone classes.
 *
 * - Pool pullers (AgentServer.signedPoolPeerCall, spec §2.5 rows 8 and 9): behaviour, against
 *   a real local HTTP peer that answers the first request with a signed sequence refusal.
 * - CLI handoff (rows 14 and 15), and the recovery-channel pull (server.ts):
 *   inline in a command that exits the process and in the 29k-line boot path, so they are
 *   pinned by wiring: each goes through signedMachineFetch with the peer's key and a `build`
 *   closure (a fresh signature per attempt). The no-bypass scan separately forbids any direct
 *   signRequest in these files.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { generateSigningKeyPair, sign } from '../../src/core/MachineIdentity.js';
import {
  sequenceRefusalMessage, MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER, MACHINE_AUTH_LAST_SEEN_HEADER, __resetPeerFloors,
} from '../../src/server/machineAuth.js';
import { AgentServer } from '../../src/server/AgentServer.js';

const SELF = `m_${'c'.repeat(32)}`;
const PEER = `m_${'d'.repeat(32)}`;
const self = generateSigningKeyPair();
const peer = generateSigningKeyPair();

type Mode = 'signed' | 'unsigned';

function startPeer(first: Mode) {
  const seen: Array<{ nonce: string; sequence: string }> = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const nonce = String(req.headers['x-nonce'] ?? '');
      const sequence = String(req.headers['x-sequence'] ?? '');
      seen.push({ nonce, sequence });
      if (seen.length > 1) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); return; }
      if (first === 'unsigned') { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end('{"error":"Anti-replay check failed"}'); return; }
      const lastSeen = Number(sequence) + 5_000;
      const msg = sequenceRefusalMessage({ receiverMachineId: PEER, senderMachineId: SELF, refusedNonce: nonce,
        bodyHash: crypto.createHash('sha256').update(raw).digest('hex'), refusedSequence: Number(sequence), lastSeen });
      res.writeHead(403, { 'Content-Type': 'application/json',
        [MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER]: `${PEER}.${sign(msg, peer.privateKey)}`, [MACHINE_AUTH_LAST_SEEN_HEADER]: String(lastSeen) });
      res.end('{}');
    });
  });
  return new Promise<{ url: string; seen: typeof seen; close: () => Promise<void> }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${port}`, seen, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

const options = {
  coordinator: { managers: { identityManager: {
    loadSigningKey: () => self.privateKey,
    getSigningPublicKeyPem: (id: string) => (id === PEER ? peer.publicKey : null),
  } } },
};

type PoolCall = (o: typeof options, s: string, p: { machineId: string; url: string; kind: 'lan' }, route: string, body: unknown) => Promise<Response>;
const signedPoolPeerCall = (AgentServer.prototype as unknown as { signedPoolPeerCall: PoolCall }).signedPoolPeerCall;

describe('pool pullers (AgentServer.signedPoolPeerCall) against a real local peer', () => {
  let peerServer: Awaited<ReturnType<typeof startPeer>> | null = null;
  beforeEach(() => { __resetPeerFloors(); });
  afterEach(async () => { await peerServer?.close(); peerServer = null; });

  it('a signed sequence refusal is retried once with a fresh nonce and a higher sequence, and succeeds', async () => {
    peerServer = await startPeer('signed');
    const res = await signedPoolPeerCall.call(null, options, SELF, { machineId: PEER, url: peerServer.url, kind: 'lan' }, '/api/documents/rows', { have: {} });
    expect(res.status).toBe(200);
    expect(peerServer.seen).toHaveLength(2);
    expect(peerServer.seen[1].nonce).not.toBe(peerServer.seen[0].nonce);
    expect(Number(peerServer.seen[1].sequence)).toBeGreaterThan(Number(peerServer.seen[0].sequence) + 5_000);
  });

  it('a plain (unsigned) 403 is returned to the caller after one attempt', async () => {
    peerServer = await startPeer('unsigned');
    const res = await signedPoolPeerCall.call(null, options, SELF, { machineId: PEER, url: peerServer.url, kind: 'lan' }, '/api/documents/rows', { have: {} });
    expect(res.status).toBe(403);
    expect(peerServer.seen).toHaveLength(1);
  });
});

describe('inline senders are wired through signedMachineFetch (wiring)', () => {
  const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf-8');

  /** Every signedMachineFetch({...}) call object in `src` that contains `marker`. */
  function callsWith(src: string, marker: string): string[] {
    const out: string[] = [];
    let i = 0;
    while ((i = src.indexOf('signedMachineFetch({', i)) !== -1) {
      const end = src.indexOf('});', i);
      const call = src.slice(i, end);
      if (call.includes(marker)) out.push(call);
      i = end;
    }
    return out;
  }

  it('CLI handoff: both steps (challenge, request) verify the awake machine and re-sign per attempt', () => {
    const src = read('src/commands/machine.ts');
    for (const route of ['/api/handoff/challenge', '/api/handoff/request']) {
      const calls = callsWith(src, route);
      expect(calls, route).toHaveLength(1);
      expect(calls[0]).toContain('expectedPeer: awakePeer');
      expect(calls[0]).toMatch(/build: \(\) => \(/);
    }
    expect(src).toMatch(/configureMachineAuthRetryRecorder\(/);
    expect(src).toContain('publicKeyPem: peerKeyOrEmpty(() => mgr.getSigningPublicKeyPem(awake.machineId))');
  });

  it('server.ts recovery-channel pull verifies the named peer and re-signs per attempt', () => {
    const src = read('src/commands/server.ts');
    const pull = callsWith(src, '/api/identity/recovery-channel/pull');
    expect(pull).toHaveLength(1);
    expect(pull[0]).toContain('expectedPeer: { machineId: channelRoot, publicKeyPem: machineAuthMod.peerKeyOrEmpty(() => meshIdMgr.getSigningPublicKeyPem(channelRoot))');
    expect(pull[0]).toMatch(/build: \(\) => \(/);
  });

  it('removes the inline observation dial and keeps signed peer checks in the lease transport', () => {
    expect(callsWith(read('src/commands/server.ts'), '/api/lease/pull')).toHaveLength(0);
    const calls = callsWith(read('src/core/HttpLeaseTransport.ts'), 'expectedPeer:');
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call).toContain('expectedPeer: { machineId: peer.machineId, publicKeyPem: peer.publicKeyPem');
      expect(call).toContain('build: () => ({ body })');
    }
  });
});

describe('peerKeyOrEmpty: an unreadable key means no retry, never a failed send', () => {
  it('returns the key, or an empty string on null or a throw', async () => {
    const { peerKeyOrEmpty } = await import('../../src/server/machineAuth.js');
    expect(peerKeyOrEmpty(() => 'PEM')).toBe('PEM');
    expect(peerKeyOrEmpty(() => null)).toBe('');
    expect(peerKeyOrEmpty(() => { throw new Error('identity file unreadable'); })).toBe('');
  });
});
