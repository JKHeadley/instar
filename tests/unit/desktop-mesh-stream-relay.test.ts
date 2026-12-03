import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import { WebSocket, WebSocketServer } from 'ws';
import { DesktopMeshStreamRelay } from '../../src/server/DesktopMeshStreamRelay.js';
import { generateSigningKeyPair, sign } from '../../src/core/MachineIdentity.js';
import crypto from 'node:crypto';
import {
  sequenceRefusalMessage, MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER, MACHINE_AUTH_LAST_SEEN_HEADER,
  __resetPeerFloors, configureMachineAuthRetryRecorder,
} from '../../src/server/machineAuth.js';

describe('DesktopMeshStreamRelay', () => {
  const servers: Server[] = [];
  const relays: DesktopMeshStreamRelay[] = [];
  afterEach(async () => {
    for (const relay of relays) relay.close();
    relays.length = 0;
    await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
  });

  it('forwards opaque frame/input bytes and closes both legs on Stop', async () => {
    const targetHttp = createServer(); servers.push(targetHttp);
    const targetWss = new WebSocketServer({ noServer: true });
    let targetSocket: WebSocket | undefined;
    let authenticatedHeader = '';
    targetHttp.on('upgrade', (request, socket, head) => {
      authenticatedHeader = String(request.headers['x-machine-id']);
      expect(request.headers.origin).toBe(`http://127.0.0.1:${(targetHttp.address() as { port: number }).port}`);
      targetWss.handleUpgrade(request, socket, head, ws => {
        targetSocket = ws;
        ws.on('message', data => ws.send(data));
        ws.send(Buffer.from([0, 1, 2, 3]));
      });
    });
    targetHttp.listen(0, '127.0.0.1'); await once(targetHttp, 'listening');
    const targetPort = (targetHttp.address() as { port: number }).port;

    const frontHttp = createServer(); servers.push(frontHttp);
    const keys = generateSigningKeyPair();
    const selfId = `m_${'a'.repeat(32)}`;
    const relay = new DesktopMeshStreamRelay(selfId, keys.privateKey); relays.push(relay);
    const requestId = '12345678-1234-1234-1234-123456789abc';
    const ticket = 'K'.repeat(43);
    frontHttp.on('upgrade', (request, socket, head) => {
      relay.handleUpgrade(request, socket, head, requestId, ticket, `http://127.0.0.1:${targetPort}`);
    });
    frontHttp.listen(0, '127.0.0.1'); await once(frontHttp, 'listening');
    const frontPort = (frontHttp.address() as { port: number }).port;
    const browser = new WebSocket(`ws://127.0.0.1:${frontPort}/desktop-stream`,
      ['instar-desktop-v1', `ticket.${ticket}`]);
    const firstFrame = once(browser, 'message');
    await once(browser, 'open');
    const [frame] = await firstFrame as [Buffer];
    expect(Buffer.from(frame)).toEqual(Buffer.from([0, 1, 2, 3]));
    expect(authenticatedHeader).toBe(selfId);
    browser.send(Buffer.from([7, 8, 9]));
    const [echo] = await once(browser, 'message') as [Buffer];
    expect(Buffer.from(echo)).toEqual(Buffer.from([7, 8, 9]));
    const browserClosed = new Promise<void>(resolve => browser.once('close', () => resolve()));
    const targetClosed = once(targetSocket!, 'close');
    relay.closeRequest(requestId);
    await Promise.all([browserClosed, targetClosed]);
    targetWss.close();
  });

  it('cancels an upstream handshake that is still pending when Stop arrives', async () => {
    const targetHttp = createServer(); servers.push(targetHttp);
    let heldTargetSocket: import('node:stream').Duplex | undefined;
    let signalHandshake!: () => void;
    const handshake = new Promise<void>(resolve => { signalHandshake = resolve; });
    targetHttp.on('upgrade', (_request, socket) => {
      // Hold the target's HTTP upgrade open as a real slow peer would.
      heldTargetSocket = socket;
      signalHandshake();
    });
    targetHttp.listen(0, '127.0.0.1'); await once(targetHttp, 'listening');
    const targetPort = (targetHttp.address() as { port: number }).port;
    const frontHttp = createServer(); servers.push(frontHttp);
    const keys = generateSigningKeyPair();
    const relay = new DesktopMeshStreamRelay(`m_${'a'.repeat(32)}`, keys.privateKey); relays.push(relay);
    const requestId = '12345678-1234-1234-1234-123456789abc';
    frontHttp.on('upgrade', (request, socket, head) => {
      relay.handleUpgrade(request, socket, head, requestId, 'K'.repeat(43), `http://127.0.0.1:${targetPort}`);
    });
    frontHttp.listen(0, '127.0.0.1'); await once(frontHttp, 'listening');
    const browser = new WebSocket(`ws://127.0.0.1:${(frontHttp.address() as { port: number }).port}/desktop-stream`);
    const opened = vi.fn();
    browser.on('open', opened);
    browser.on('error', () => {});
    const browserClosed = new Promise<void>(resolve => browser.once('close', () => resolve()));
    await handshake;
    relay.closeRequest(requestId);
    await browserClosed;
    expect(opened).not.toHaveBeenCalled();
    heldTargetSocket?.destroy();
  });
  // anti-replay-sender-retry §2.5 row 13: a refused upgrade never reaches the ticket check,
  // so a verified signed refusal is redialed once with fresh headers above the target's floor.
  async function refusingTarget(targetKeys: { privateKey: string }, targetId: string, signed: boolean, holdSecond = false) {
    const http = createServer(); servers.push(http);
    const wss = new WebSocketServer({ noServer: true });
    const seen: Array<{ nonce: string; sequence: number }> = [];
    const held: import('node:stream').Duplex[] = [];
    let onHeld: (() => void) | undefined;
    const secondArrived = new Promise<void>((r) => { onHeld = r; });
    http.on('upgrade', (request, socket, head) => {
      const nonce = String(request.headers['x-nonce']); const sequence = Number(request.headers['x-sequence']);
      seen.push({ nonce, sequence });
      if (seen.length === 1) {
        const lastSeen = sequence + 50_000;
        const headers = [`HTTP/1.1 403 Forbidden`, 'Connection: close', 'Content-Length: 0'];
        if (signed) {
          const msg = sequenceRefusalMessage({ receiverMachineId: targetId, senderMachineId: String(request.headers['x-machine-id']), refusedNonce: nonce,
            bodyHash: crypto.createHash('sha256').update('{}').digest('hex'), refusedSequence: sequence, lastSeen });
          headers.push(`${MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER}: ${targetId}.${sign(msg, targetKeys.privateKey)}`, `${MACHINE_AUTH_LAST_SEEN_HEADER}: ${lastSeen}`);
        }
        socket.end(headers.join('\r\n') + '\r\n\r\n');
        return;
      }
      if (holdSecond) { held.push(socket); onHeld?.(); return; }
      wss.handleUpgrade(request, socket, head, ws => { ws.send(Buffer.from([4, 2])); });
    });
    http.listen(0, '127.0.0.1'); await once(http, 'listening');
    return { port: (http.address() as { port: number }).port, seen, wss, held, secondArrived };
  }

  async function front(relay: DesktopMeshStreamRelay, targetPort: number, targetId: string) {
    const http = createServer(); servers.push(http);
    http.on('upgrade', (request, socket, head) => {
      relay.handleUpgrade(request, socket, head, '12345678-1234-1234-1234-123456789abc', 'K'.repeat(43), `http://127.0.0.1:${targetPort}`, targetId);
    });
    http.listen(0, '127.0.0.1'); await once(http, 'listening');
    return (http.address() as { port: number }).port;
  }

  it('redials once on a verified signed refusal and the browser gets the stream', async () => {
    __resetPeerFloors();
    const records: Array<Record<string, unknown>> = []; configureMachineAuthRetryRecorder(r => records.push(r));
    const targetKeys = generateSigningKeyPair(); const targetId = `m_${'b'.repeat(32)}`;
    const target = await refusingTarget(targetKeys, targetId, true);
    const relay = new DesktopMeshStreamRelay(`m_${'a'.repeat(32)}`, generateSigningKeyPair().privateKey,
      id => (id === targetId ? targetKeys.publicKey : null)); relays.push(relay);
    const browser = new WebSocket(`ws://127.0.0.1:${await front(relay, target.port, targetId)}/desktop-stream`);
    const [frame] = await once(browser, 'message') as [Buffer];
    expect(Buffer.from(frame)).toEqual(Buffer.from([4, 2]));
    expect(target.seen).toHaveLength(2);
    expect(target.seen[1].nonce).not.toBe(target.seen[0].nonce);
    expect(target.seen[1].sequence).toBeGreaterThan(target.seen[0].sequence + 50_000);
    expect(records.map(r => r.event)).toEqual(['refusal-verified', 'retried', 'retry-accepted']);
    browser.terminate(); target.wss.close();
    configureMachineAuthRetryRecorder(() => {});
  });

  it('an unsigned 403 is not redialed and the browser is refused', async () => {
    __resetPeerFloors();
    const targetKeys = generateSigningKeyPair(); const targetId = `m_${'b'.repeat(32)}`;
    const target = await refusingTarget(targetKeys, targetId, false);
    const relay = new DesktopMeshStreamRelay(`m_${'a'.repeat(32)}`, generateSigningKeyPair().privateKey,
      id => (id === targetId ? targetKeys.publicKey : null)); relays.push(relay);
    const browser = new WebSocket(`ws://127.0.0.1:${await front(relay, target.port, targetId)}/desktop-stream`);
    const opened = vi.fn(); browser.on('open', opened);
    const [error] = await once(browser, 'error') as [Error];
    expect(String(error.message)).toMatch(/502/);
    expect(opened).not.toHaveBeenCalled();
    expect(target.seen).toHaveLength(1);
    target.wss.close();
  });
  it('closing the request while the redial is in flight cancels it; the browser never opens', async () => {
    __resetPeerFloors();
    const targetKeys = generateSigningKeyPair(); const targetId = `m_${'b'.repeat(32)}`;
    const target = await refusingTarget(targetKeys, targetId, true, true);
    const relay = new DesktopMeshStreamRelay(`m_${'a'.repeat(32)}`, generateSigningKeyPair().privateKey,
      id => (id === targetId ? targetKeys.publicKey : null)); relays.push(relay);
    const browser = new WebSocket(`ws://127.0.0.1:${await front(relay, target.port, targetId)}/desktop-stream`);
    const opened = vi.fn(); browser.on('open', opened); browser.on('error', () => {});
    const browserClosed = new Promise<void>(resolve => browser.once('close', () => resolve()));
    await target.secondArrived;
    expect(target.seen).toHaveLength(2);
    relay.closeRequest('12345678-1234-1234-1234-123456789abc');
    await browserClosed;
    expect(opened).not.toHaveBeenCalled();
    for (const s of target.held) s.destroy();
    target.wss.close();
  });
});
