import type { ClientRequest, IncomingMessage } from 'node:http';
import crypto from 'node:crypto';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { learnPeerFloor, peerKeyOrEmpty, recordMachineAuthRetry, signRequestFor, verifySequenceRefusal, type SignedHeaders } from './machineAuth.js';

const MAX_FRAME_BYTES = 1_400_000;
const MAX_BUFFERED_BYTES = 1_600_000;
const HANDSHAKE_MS = 5_000;
const EMPTY_BODY = '{}';

/** Byte-only relay. The browser and target share the AEAD key; the front never
 * decrypts display frames or input commands. */
export class DesktopMeshStreamRelay {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 4_096, perMessageDeflate: false });
  private readonly active = new Map<string, { browser: WebSocket; target: WebSocket }>();
  private readonly pending = new Map<string, Set<{ socket: Duplex; target: WebSocket; cancel: () => void }>>();
  private closed = false;

  constructor(private readonly selfMachineId: string, private readonly signingKeyPem: string,
    /** A target's signing public key (PEM); verifies a signed sequence refusal on the upgrade. */
    private readonly peerSigningKey?: (machineId: string) => string | null) {}

  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer,
    requestId: string, ticket: string, peerUrl: string, targetMachineId?: string): void {
    if (this.closed) { socket.destroy(); return; }
    let parsed: URL;
    try { parsed = new URL(peerUrl); }
    catch { socket.destroy(); return; }
    const upstreamUrl = new URL('/desktop-stream', parsed);
    upstreamUrl.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    // The peer floor is keyed by the target; without its id the sends share a key nobody else uses.
    const floorKey = targetMachineId ?? `desktop-stream:${parsed.host}`;
    const startedAt = Date.now();
    const dial = (handshakeTimeout: number): { ws: WebSocket; headers: SignedHeaders } => {
      const headers = signRequestFor(this.selfMachineId, this.signingKeyPem, floorKey, EMPTY_BODY);
      const ws = new WebSocket(upstreamUrl, ['instar-desktop-v1', `ticket.${ticket}`], {
        origin: parsed.origin, headers: { ...headers },
        perMessageDeflate: false, maxPayload: MAX_FRAME_BYTES, handshakeTimeout,
      });
      return { ws, headers };
    };
    const first = dial(HANDSHAKE_MS);
    let redialed = false;
    let settled = false;
    let cancelled = false;
    const pendingEntry = { socket, target: first.ws, cancel: () => {
      cancelled = true;
      socket.destroy();
      pendingEntry.target.terminate();
    } };
    const entries = this.pending.get(requestId) ?? new Set<typeof pendingEntry>();
    entries.add(pendingEntry);
    this.pending.set(requestId, entries);
    const clearPending = () => {
      entries.delete(pendingEntry);
      if (entries.size === 0 && this.pending.get(requestId) === entries) this.pending.delete(requestId);
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      clearPending();
      if (!socket.destroyed) {
        socket.write('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
        socket.destroy();
      }
      pendingEntry.target.terminate();
    };
    // Spec §2.5 row 13: the target checks the ticket only after a successful upgrade, so a
    // refused upgrade leaves it unspent. On a 403 that carries a verified signed refusal, redial
    // once with fresh headers above that target's floor while the browser socket waits.
    const onUnexpected = (attempt: { ws: WebSocket; headers: SignedHeaders }) => (req: ClientRequest, res: IncomingMessage) => {
      const key = targetMachineId ? (peerKeyOrEmpty(() => this.peerSigningKey?.(targetMachineId)) || null) : null;
      const remaining = HANDSHAKE_MS - (Date.now() - startedAt);
      const get = (n: string): string | null => { const v = res.headers[n.toLowerCase()]; return Array.isArray(v) ? v[0] ?? null : v ?? null; };
      const correlation = { peer: floorKey, url: upstreamUrl.toString() };
      let retry = false;
      if (res.statusCode === 403 && !redialed && key && targetMachineId) {
        const verdict = verifySequenceRefusal(get, { machineId: targetMachineId, publicKeyPem: key }, {
          selfMachineId: this.selfMachineId, nonce: attempt.headers['X-Nonce'],
          bodyHash: crypto.createHash('sha256').update(EMPTY_BODY).digest('hex'), sequence: Number(attempt.headers['X-Sequence']),
        });
        if (verdict.ok) {
          recordMachineAuthRetry('refusal-verified', correlation);
          if (!learnPeerFloor(floorKey, verdict.lastSeen)) recordMachineAuthRetry('lastseen-out-of-range', correlation);
          else if (cancelled || settled || this.closed || socket.destroyed || remaining <= 0) recordMachineAuthRetry('skipped-aborted', correlation);
          else retry = true;
        } else if (verdict.reason !== 'missing') recordMachineAuthRetry('unsigned-refusal', { ...correlation, detail: verdict.reason });
      }
      if (redialed) recordMachineAuthRetry('retry-refused', { ...correlation, status: res.statusCode ?? 0 });
      if (!retry) { req.destroy(); res.resume(); fail(); return; }
      redialed = true;
      recordMachineAuthRetry('retried', correlation);
      // Detach the first dial before anything else, so its close/error cannot answer the browser 502.
      attempt.ws.removeAllListeners('error'); attempt.ws.removeAllListeners('close'); attempt.ws.removeAllListeners('open');
      attempt.ws.on('error', () => undefined);
      req.destroy(); res.resume();
      const next = dial(remaining);
      pendingEntry.target = next.ws;
      // A redial that fails before opening (timeout, network) still closes its `retried` row.
      let redialEnded = false;
      const endRedial = () => { if (!redialEnded && !settled) { redialEnded = true; recordMachineAuthRetry('retry-error', correlation); } };
      next.ws.once('error', endRedial); next.ws.once('close', endRedial);
      next.ws.once('open', () => { redialEnded = true; });
      wire(next);
    };
    const wire = (attempt: { ws: WebSocket; headers: SignedHeaders }) => {
      attempt.ws.once('error', fail);
      attempt.ws.once('close', fail);
      attempt.ws.once('unexpected-response', onUnexpected(attempt));
      attempt.ws.once('open', () => onOpen(attempt.ws));
    };
    const onOpen = (target: WebSocket) => {
      if (settled || cancelled || this.closed || socket.destroyed) {
        if (redialed) recordMachineAuthRetry('skipped-aborted', { peer: floorKey, url: upstreamUrl.toString() });
        clearPending(); target.terminate(); return;
      }
      if (redialed) recordMachineAuthRetry('retry-accepted', { peer: floorKey, url: upstreamUrl.toString() });
      settled = true;
      try {
        this.wss.handleUpgrade(request, socket, head, browser => {
          clearPending();
          if (cancelled || this.closed) { browser.terminate(); target.terminate(); return; }
          const prior = this.active.get(requestId);
          if (prior) { prior.browser.terminate(); prior.target.terminate(); }
          this.active.set(requestId, { browser, target });
          let closed = false;
          const close = () => {
            if (closed) return;
            closed = true;
            if (this.active.get(requestId)?.browser === browser) this.active.delete(requestId);
            browser.terminate(); target.terminate();
          };
          browser.on('message', (data, binary) => {
            const bytes = Array.isArray(data) ? data.reduce((total, part) => total + part.byteLength, 0) : data.byteLength;
            if (!binary || bytes > 4_096 || target.readyState !== WebSocket.OPEN
              || target.bufferedAmount > MAX_BUFFERED_BYTES) { close(); return; }
            target.send(data, { binary: true }, error => { if (error) close(); });
          });
          target.on('message', (data, binary) => {
            const bytes = Array.isArray(data) ? data.reduce((total, part) => total + part.byteLength, 0) : data.byteLength;
            if (!binary || bytes > MAX_FRAME_BYTES || browser.readyState !== WebSocket.OPEN) { close(); return; }
            // H.264 reference frames cannot be dropped invisibly: the target
            // would keep encoding against a frame the browser never saw.
            // Closing forces the target's resume path to start with a keyframe.
            if (browser.bufferedAmount + bytes > MAX_BUFFERED_BYTES) { close(); return; }
            browser.send(data, { binary: true }, error => { if (error) close(); });
          });
          browser.on('close', close); browser.on('error', close);
          target.on('close', close); target.on('error', close);
        });
      } catch { clearPending(); target.terminate(); socket.destroy(); }
    };
    wire(first);
  }

  closeRequest(requestId: string): void {
    const pending = this.pending.get(requestId);
    this.pending.delete(requestId);
    if (pending) for (const entry of pending) entry.cancel();
    const pair = this.active.get(requestId);
    this.active.delete(requestId);
    if (pair) { pair.browser.terminate(); pair.target.terminate(); }
  }

  close(): void {
    this.closed = true;
    for (const requestId of new Set([...this.active.keys(), ...this.pending.keys()])) this.closeRequest(requestId);
    this.wss.close();
  }
}
