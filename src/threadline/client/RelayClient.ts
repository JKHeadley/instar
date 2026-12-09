/**
 * RelayClient — WebSocket client for connecting to the Threadline relay.
 *
 * Handles authentication, reconnection, heartbeat, and message routing.
 * Part of Threadline Relay Phase 1.
 *
 * MACHINE-LOCAL PAIRING POLICY (docs/specs/threadline-machine-local-pairing-policy.md, item 3).
 * Every RelayClient is built with a REQUIRED `acquireAllowed` predicate:
 *   - it is checked at the top of `connect()` and before every automatic reconnect attempt;
 *   - each dial carries a DIAL EPOCH. A policy or lease change bumps the epoch
 *     (`withholdForPolicy()` / `bumpDialEpoch()`). When a socket opens, and again before the
 *     login answer is signed and before the session is marked connected, the client checks the
 *     predicate AND that its epoch is still current; if either fails it closes the socket before
 *     marking it connected or sending anything;
 *   - outbound sends (`sendMessage`, `discover`, `subscribe`) are refused while the cheap
 *     `sendAllowed` read (the tick's last result) refuses;
 *   - INBOUND frames are NOT gated: the relay counts a frame as delivered once written to the
 *     socket (`RelayServer.handleAck` is informational, nothing is redelivered), so a frame that
 *     arrives in the close window is delivered normally. Authority is refused at the trust boundary.
 */

import { WebSocket } from 'ws';
import { EventEmitter } from 'node:events';
import { sign } from '../ThreadlineCrypto.js';
import { reportUnheardRelayError } from './relayErrorReport.js';
import { isRelayChallengeNonce, reportRefusedChallenge } from './relayChallenge.js';
import { RelayWithheldByPolicyError, type RelayAcquireGate } from './relayPolicyGate.js';
import type {
  RelayClientConfig,
  AgentFingerprint,
  ServerFrame,
  MessageEnvelope,
  DiscoverResultFrame,
  PresenceChangeFrame,
  AckFrame,
  ErrorFrame,
} from '../relay/types.js';
import type { IdentityInfo } from './IdentityManager.js';

export {
  createPolicyRelayPredicate,
  createRelayPolicyWatcher,
  relayAllowedBy,
  relayPolicyWord,
  socketMismatchDegradation,
  RelayWithheldByPolicyError,
  isRelayWithheldByPolicyError,
  RELAY_WITHHELD_BY_POLICY,
} from './relayPolicyGate.js';
export type { RelayAcquireGate, RelayPolicyWatcher } from './relayPolicyGate.js';

export interface RelayClientEvents {
  connected: (sessionId: string) => void;
  disconnected: (reason: string) => void;
  displaced: (reason: string) => void;
  message: (envelope: MessageEnvelope) => void;
  ack: (ack: AckFrame) => void;
  error: (error: ErrorFrame) => void;
  'presence-change': (change: PresenceChangeFrame) => void;
  'discover-result': (result: DiscoverResultFrame) => void;
  /** The machine policy withheld the relay: the dial epoch was bumped and any socket closed. */
  'policy-withheld': (reason: string) => void;
  /** The policy said never-acquire while a socket was held; the socket was closed. */
  'policy-socket-mismatch': () => void;
  /** An automatic reconnect was skipped because the predicate refused. */
  'reconnect-withheld': () => void;
}

type ConnectionState = 'disconnected' | 'connecting' | 'authenticating' | 'connected';

/** The part of a `ws` WebSocket this client uses. Production sockets are real `ws` sockets. */
export interface RelaySocketLike {
  readonly readyState: number;
  on(event: string, listener: (...args: any[]) => void): unknown;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface RelayClientOptions extends RelayAcquireGate {
  /** Test seam: build the socket for a dial. Production opens a real `ws` WebSocket. */
  socketFactory?: (url: string) => RelaySocketLike;
}

/** Close code used when a socket is closed because the machine policy withholds the relay. */
export const RELAY_POLICY_CLOSE_CODE = 4003;

export class RelayClient extends EventEmitter {
  private readonly config: Required<RelayClientConfig>;
  private readonly identity: IdentityInfo;
  private readonly acquireAllowedFn: () => boolean;
  private readonly sendAllowedFn: (() => boolean) | null;
  private readonly socketFactory: (url: string) => RelaySocketLike;
  private socket: RelaySocketLike | null = null;
  private state: ConnectionState = 'disconnected';
  private sessionId: string | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldReconnect = true;
  private heartbeatInterval: number | null = null;
  /** Bumped on every policy or lease change; a dial from an older epoch is discarded on open. */
  private dialEpoch = 0;
  /** Settles the in-flight dial's connect() promise when a policy withhold drops it. */
  private abortPendingDial: ((err: Error) => void) | null = null;

  constructor(config: RelayClientConfig, identity: IdentityInfo, options: RelayClientOptions) {
    super();
    // Fail closed and loudly: a client with no guard must never be able to dial (the type makes the
    // option required; this catches untyped callers).
    if (!options || typeof options.acquireAllowed !== 'function') {
      throw new TypeError('RelayClient requires an acquireAllowed predicate (machine-local pairing policy)');
    }
    this.config = {
      relayUrl: config.relayUrl,
      name: config.name,
      framework: config.framework ?? 'unknown',
      capabilities: config.capabilities ?? [],
      version: config.version ?? '1.0.0',
      visibility: config.visibility ?? 'unlisted',
      reconnectInitialMs: config.reconnectInitialMs ?? 1000,
      reconnectMaxMs: config.reconnectMaxMs ?? 60000,
      reconnectJitter: config.reconnectJitter ?? 0.25,
      stateDir: config.stateDir ?? '.',
    };
    this.identity = identity;
    this.acquireAllowedFn = options.acquireAllowed;
    this.sendAllowedFn = typeof options.sendAllowed === 'function' ? options.sendAllowed : null;
    this.socketFactory = options.socketFactory ?? ((url: string) => new WebSocket(url) as unknown as RelaySocketLike);
  }

  /**
   * Connect to the relay server. Refused (no socket is opened) while the predicate refuses.
   */
  async connect(): Promise<string> {
    if (this.state === 'connected') return this.sessionId!;
    if (this.state === 'connecting' || this.state === 'authenticating') {
      throw new Error('Already connecting');
    }
    if (!this.acquirePermitted()) {
      throw new RelayWithheldByPolicyError('a relay connection');
    }

    this.shouldReconnect = true;
    return this.doConnect();
  }

  /**
   * Disconnect from the relay server.
   */
  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close(1000, 'Client disconnect');
      this.socket = null;
    }
    this.state = 'disconnected';
    this.sessionId = null;
  }

  /**
   * The machine policy withholds the relay (a change to never-acquire, or the catch-up flag).
   * Bumps the dial epoch (an in-flight dial is discarded when it opens), cancels any reconnect,
   * and closes an open socket at once. Idempotent. The client does not reconnect by itself
   * afterwards: the owner (the server's owner logic, or the listener daemon's start-up) does,
   * through `connect()`, once the policy allows again.
   */
  withholdForPolicy(reason = 'withheld-by-policy'): void {
    this.dialEpoch++;
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const sock = this.socket;
    const wasConnected = this.state === 'connected';
    // An in-flight dial's connect() settles now instead of waiting forever on a dropped socket.
    const abort = this.abortPendingDial;
    this.abortPendingDial = null;
    abort?.(new RelayWithheldByPolicyError(`a relay connection (${reason})`));
    this.socket = null;
    this.state = 'disconnected';
    this.sessionId = null;
    if (sock) {
      try { sock.close(RELAY_POLICY_CLOSE_CODE, reason); } catch { /* @silent-fallback-ok — the socket is dropped either way */ }
    }
    // The dropped socket's own close event no longer reaches the client's state, so say it here.
    if (wasConnected) this.emit('disconnected', reason);
    this.emit('policy-withheld', reason);
  }

  /** A lease change: invalidate any in-flight dial without closing an established socket. */
  bumpDialEpoch(): number {
    return ++this.dialEpoch;
  }

  /** The current dial epoch (tests and diagnostics). */
  get currentDialEpoch(): number {
    return this.dialEpoch;
  }

  /**
   * The tick's socket-mismatch check. `policyAllows` is the policy's relay decision; `relayHeld`
   * reads the live socket. When the policy says never-acquire but a socket is held (connecting or
   * open), the client emits 'policy-socket-mismatch' and closes the socket. Returns true on a
   * mismatch, so the caller raises `machinePolicy:socket-mismatch` (see
   * `socketMismatchDegradation`).
   */
  checkPolicySocketMismatch(policyAllows: boolean): boolean {
    if (policyAllows) return false;
    if (!this.relayHeld) return false;
    this.emit('policy-socket-mismatch');
    this.withholdForPolicy('socket-mismatch');
    return true;
  }

  /** True while a relay socket exists (connecting, authenticating or open). Reads the socket, not the policy. */
  /**
   * True while this client is working on a connection: a socket exists, or a reconnect is
   * scheduled. A second connect() beside an active client would open a second socket under the
   * same identity.
   */
  get relayActive(): boolean {
    return this.socket !== null || this.reconnectTimer !== null || this.state !== 'disconnected';
  }

  get relayHeld(): boolean {
    return this.socket !== null;
  }

  /** True while the cheap send-side read says the policy withholds the relay. */
  get relayWithheldByPolicy(): boolean {
    return !this.sendPermitted();
  }

  /**
   * Send a message envelope to the relay.
   */
  sendMessage(envelope: MessageEnvelope): void {
    if (!this.sendPermitted()) throw new RelayWithheldByPolicyError('an outbound relay message');
    if (this.state !== 'connected' || !this.socket) {
      throw new Error('Not connected to relay');
    }
    this.socket.send(JSON.stringify({ type: 'message', envelope }));
  }

  /**
   * Send an ack for a received message. Part of inbound handling, so not gated by the policy.
   */
  sendAck(messageId: string, status: 'delivered' = 'delivered'): void {
    if (this.state !== 'connected' || !this.socket) return;
    this.socket.send(JSON.stringify({ type: 'ack', messageId, status }));
  }

  /**
   * Discover agents on the relay.
   */
  discover(filter?: { capability?: string; framework?: string; name?: string }): void {
    if (!this.sendPermitted()) throw new RelayWithheldByPolicyError('a relay discover');
    if (this.state !== 'connected' || !this.socket) {
      throw new Error('Not connected to relay');
    }
    this.socket.send(JSON.stringify({ type: 'discover', filter }));
  }

  /**
   * Subscribe to presence changes.
   */
  subscribe(agentIds?: AgentFingerprint[]): void {
    if (!this.sendPermitted()) throw new RelayWithheldByPolicyError('a relay subscribe');
    if (this.state !== 'connected' || !this.socket) {
      throw new Error('Not connected to relay');
    }
    this.socket.send(JSON.stringify({ type: 'subscribe', agentIds }));
  }

  /**
   * Get current connection state.
   */
  get connectionState(): ConnectionState {
    return this.state;
  }

  /**
   * Get the relay session ID.
   */
  get relaySessionId(): string | null {
    return this.sessionId;
  }

  /**
   * Get the agent's fingerprint.
   */
  get fingerprint(): AgentFingerprint {
    return this.identity.fingerprint;
  }

  // ── Private ─────────────────────────────────────────────────────

  /** The fresh predicate. A predicate that throws refuses. */
  private acquirePermitted(): boolean {
    try { return this.acquireAllowedFn() === true; } catch { return false; }
  }

  /** The cheap send-side read (falls back to the fresh predicate). A read that throws refuses. */
  private sendPermitted(): boolean {
    try { return (this.sendAllowedFn ?? this.acquireAllowedFn)() === true; } catch { return false; }
  }

  private doConnect(): Promise<string> {
    return new Promise((resolve, reject) => {
      // Checked again here because the automatic reconnect also comes through this path.
      if (!this.acquirePermitted()) {
        this.state = 'disconnected';
        reject(new RelayWithheldByPolicyError('a relay connection'));
        return;
      }
      const epoch = this.dialEpoch;
      this.state = 'connecting';

      let sock: RelaySocketLike;
      try {
        sock = this.socketFactory(this.config.relayUrl);
      } catch (err) {
        this.state = 'disconnected';
        reject(err);
        return;
      }
      this.socket = sock;
      /** True while this dial's socket is the client's current socket. */
      const isCurrent = (): boolean => this.socket === sock;
      /** The dial may proceed only under its own epoch and a permitting predicate. */
      const stillPermitted = (): boolean => epoch === this.dialEpoch && this.acquirePermitted();
      let settled = false;

      const connectTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          if (isCurrent()) sock.close();
          reject(new Error('Connection timeout'));
        }
      }, 30_000);
      this.abortPendingDial = (err: Error) => {
        clearTimeout(connectTimeout);
        if (!settled) { settled = true; reject(err); }
      };

      /** Close this dial before it is marked connected or sends anything. No reconnect follows. */
      const discard = (): void => {
        clearTimeout(connectTimeout);
        const policyDrop = !stillPermitted();
        const why = epoch !== this.dialEpoch ? 'stale dial epoch' : 'policy refuses';
        if (isCurrent()) {
          this.socket = null;
          this.state = 'disconnected';
          this.sessionId = null;
        }
        try { sock.close(RELAY_POLICY_CLOSE_CODE, 'withheld-by-policy'); } catch { /* @silent-fallback-ok — the socket is dropped either way */ }
        if (!settled) {
          settled = true;
          // A socket the client already dropped for another reason (disconnect, a newer dial) is not a policy refusal.
          reject(policyDrop ? new RelayWithheldByPolicyError(`a relay connection (${why})`) : new Error('Relay dial superseded'));
        }
      };

      sock.on('open', () => {
        if (!stillPermitted()) { discard(); return; }
        if (!isCurrent()) return;
        this.state = 'authenticating';
        this.reconnectAttempt = 0;
      });

      sock.on('message', (data: { toString(): string }) => {
        let frame: ServerFrame;
        try {
          frame = JSON.parse(data.toString());
        } catch {
          return;
        }

        // SEC-136: a relay frame must never throw out of this handler (it runs inside the socket's
        // data callback, so a throw is process-wide). Refuse non-objects; catch anything else.
        if (!frame || typeof frame !== 'object' || typeof (frame as { type?: unknown }).type !== 'string') {
          reportUnheardRelayError({ code: 'malformed-frame' }, Date.now());
          return;
        }
        try {
        switch (frame.type) {
          case 'challenge':
            // Policy: sign nothing and send nothing on a dial that is no longer permitted.
            if (!stillPermitted() || !isCurrent()) { discard(); break; }
            if (!this.handleChallenge(frame.nonce, sock)) {
              // SEC-133: refused like a failed login. Settle connect(), back off (~32s, as for a
              // rate-limited auth), close. Never an 'error' event: on the server path nothing
              // listens for ThreadlineClient's 'error', and an unhandled one would exit the process.
              const wasConnected = this.state === 'connected';
              clearTimeout(connectTimeout);
              this.state = 'disconnected';
              this.reconnectAttempt = Math.max(this.reconnectAttempt, 5);
              if (!settled) { settled = true; reject(new Error('Auth refused: the relay sent a login challenge that is not 32 random bytes')); }
              // A challenge after login: the close handler will no longer see 'connected', so say it here.
              if (wasConnected) this.emit('disconnected', 'challenge-refused');
              try { sock.close(4000, 'challenge-refused'); } catch { /* @silent-fallback-ok — socket already closing */ }
            }
            break;

          case 'auth_ok':
            // Policy: never mark a dial connected once its epoch is stale or the predicate refuses.
            if (!stillPermitted() || !isCurrent()) { discard(); break; }
            clearTimeout(connectTimeout);
            this.state = 'connected';
            // SEC-136: relay-supplied values are made text at this boundary.
            this.sessionId = typeof frame.sessionId === 'string' ? frame.sessionId : String(frame.sessionId ?? '');
            this.heartbeatInterval = frame.heartbeatInterval;
            this.emit('connected', this.sessionId);
            if (!settled) { settled = true; resolve(this.sessionId); }
            break;

          case 'auth_error':
            clearTimeout(connectTimeout);
            if (isCurrent()) this.state = 'disconnected';
            // If rate-limited, enforce longer backoff before retrying
            if (frame.message?.includes('Too many') || frame.message?.includes('rate')) {
              this.reconnectAttempt = Math.max(this.reconnectAttempt, 5); // Start at ~32s backoff
            }
            if (!settled) { settled = true; reject(new Error(`Auth failed: ${frame.message}`)); }
            // Some relay paths send auth_error WITHOUT closing the socket. Close it
            // ourselves so the close handler schedules the retry; otherwise the
            // client waits on an open, unauthenticated socket forever.
            sock.close(4000, 'auth_error');
            break;

          // Inbound traffic is NOT gated by the policy (see the file header): a frame that arrives
          // in the close window is delivered normally.
          case 'message':
            this.emit('message', frame.envelope);
            break;

          case 'ack':
            this.emit('ack', frame);
            break;

          case 'ping':
            sock.send(JSON.stringify({
              type: 'pong',
              timestamp: new Date().toISOString(),
            }));
            break;

          case 'error':
            this.emit('error', frame);
            break;

          case 'delivery_expired':
            // A queued message's TTL elapsed on the relay (sent only while this
            // identity holds a live socket). Surfaced so the sender can record
            // "the peer provably never received it" instead of inferring it.
            this.emit('delivery-expired', frame);
            break;

          case 'discover_result':
            this.emit('discover-result', frame);
            break;

          case 'presence_change':
            this.emit('presence-change', frame);
            break;

          case 'displaced':
            // A socket the client already dropped (policy withhold, disconnect, a newer dial) is no
            // longer this client's connection: its displacement says nothing about the current one.
            if (!isCurrent()) break;
            this.shouldReconnect = false;
            // Mark the state BEFORE the relay's follow-up 4001 close arrives, so the
            // close handler does not emit a non-terminal 'disconnected' that would
            // overwrite this terminal event and make health report "recoverable".
            this.state = 'disconnected';
            this.sessionId = null;
            this.emit('displaced', typeof frame.reason === 'string' ? frame.reason : 'displaced');
            break;
        }
        } catch (err) {
          reportUnheardRelayError({ code: `bad-${String((frame as { type?: unknown }).type).slice(0, 40)}-frame`, message: err instanceof Error ? err.message : String(err) }, Date.now());
        }
      });

      sock.on('close', (code: number, reason?: { toString(): string }) => {
        clearTimeout(connectTimeout);
        // A socket the client already dropped no longer owns the client's state (its owner said
        // what happened when it dropped it), and it never schedules a reconnect.
        if (!isCurrent()) return;
        const wasConnected = this.state === 'connected';
        this.socket = null;
        this.state = 'disconnected';
        this.sessionId = null;

        if (wasConnected) {
          this.emit('disconnected', reason?.toString() ?? `Code: ${code}`);
        }

        if (this.shouldReconnect) {
          this.scheduleReconnect();
        }
      });

      sock.on('error', (err: Error) => {
        // Error is usually followed by close, so we handle reconnection there
        if (isCurrent() && this.state === 'connecting') {
          clearTimeout(connectTimeout);
          this.state = 'disconnected';
          if (!settled) { settled = true; reject(err); }
        }
      });
    });
  }

  /** Signs and sends the auth answer. Returns false (and signs nothing) for a refused challenge. */
  private handleChallenge(nonce: string, sock: RelaySocketLike): boolean {
    // SEC-133: never sign relay-chosen bytes of any other shape (see relayChallenge.ts).
    if (!isRelayChallengeNonce(nonce)) {
      reportRefusedChallenge('relay', this.config.relayUrl);
      this.emit('challenge-refused', { relayUrl: this.config.relayUrl });
      return false;
    }
    const nonceBuffer = Buffer.from(nonce, 'utf-8');
    const signature = sign(this.identity.privateKey, nonceBuffer);

    sock.send(JSON.stringify({
      type: 'auth',
      agentId: this.identity.fingerprint,
      publicKey: this.identity.publicKey.toString('base64'),
      signature: signature.toString('base64'),
      metadata: {
        name: this.config.name,
        framework: this.config.framework,
        capabilities: this.config.capabilities,
        version: this.config.version,
      },
      visibility: this.config.visibility,
    }));
    return true;
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    // Policy: an automatic reconnect is never even scheduled while the predicate refuses.
    if (!this.acquirePermitted()) {
      this.emit('reconnect-withheld');
      return;
    }

    const base = Math.min(
      this.config.reconnectInitialMs * Math.pow(2, this.reconnectAttempt),
      this.config.reconnectMaxMs,
    );
    const jitter = base * this.config.reconnectJitter * (Math.random() * 2 - 1);
    const delay = Math.max(100, base + jitter);

    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.shouldReconnect) return;
      // Policy: checked before every automatic reconnect attempt.
      if (!this.acquirePermitted()) {
        this.emit('reconnect-withheld');
        return;
      }
      this.doConnect().catch(() => {
        // Will trigger another reconnect via close handler
      });
    }, delay);
  }
}
