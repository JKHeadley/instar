/**
 * peerAuthRefusals — the last authenticated-call outcome per pool peer, in memory.
 *
 * Why this exists. A peer whose server refuses this machine's credentials (403
 * "Invalid auth token", 401, or an agent-id mismatch) still heartbeats and still
 * looks live and idle in GET /pool, so placement kept choosing it and every start
 * sent there failed, with nobody told (2026-12-11: Mama PC refused the pool
 * accounts read and a placed spawn; the preview kept picking it).
 *
 * `poolPeerFetch` (the one place pool calls dial a peer) records each
 * authenticated reply here: an auth refusal marks the peer refused, a 2xx reply
 * clears it. Placement reads `get()` and skips a refused peer with a plain reason.
 * The first refusal raises ONE alert per peer through the alert sink (the
 * DegradationReporter by default); later refusals do not repeat it, and a
 * successful call resolves it and re-arms it.
 *
 * The alert says only what really does not work. A signed read carries no token, so
 * its success says nothing about calls by token and never clears the refusal; but until
 * a signed read is refused, and for SIGNED_READ_FRESH_MS at most, it shows that reading
 * that machine works. While it does, the alert names only the calls by token.
 *
 * Bounded: at most MAX_PEERS rows (oldest dropped), nothing persisted. A restart
 * forgets a refusal; the next refused call records it again.
 */

import { DegradationReporter } from '../monitoring/DegradationReporter.js';

export interface PeerAuthRefusal {
  status: number;
  atMs: number;
}

/** What a refusal stops: every call, or (reads get through signed) only what still goes by token. */
export type PeerRefusalScope = 'calls' | 'actions';

export interface PeerAuthAlertSink {
  raise(machineId: string, nickname: string | null, scope: PeerRefusalScope): void;
  clear(machineId: string): void;
}

export const PEER_AUTH_FEATURE_PREFIX = 'Pool.peerAuthRefused.';

function placeName(machineId: string, nickname: string | null): string {
  return nickname ? nickname : `another machine in the pool (${machineId})`;
}

export const degradationAlertSink: PeerAuthAlertSink = {
  raise(machineId, nickname, scope) {
    const name = placeName(machineId, nickname);
    if (scope === 'actions') {
      DegradationReporter.getInstance().report({
        feature: `${PEER_AUTH_FEATURE_PREFIX}${machineId}`,
        primary: `calls from this machine to ${name} by the older sign-in method`,
        fallback: 'signed calls, where they exist; actions that rely on the older sign-in method may fail',
        reason: `${name} turned down a call by the older sign-in method; its signed reads get through`,
        impact: `${name} refused a call from this machine by the older sign-in method, so actions that rely on it may fail there; reading its state by signed call works`,
      });
      return;
    }
    DegradationReporter.getInstance().report({
      feature: `${PEER_AUTH_FEATURE_PREFIX}${machineId}`,
      primary: `calls from this machine to ${name}`,
      fallback: `work placement skips ${name} until it accepts this machine's calls again`,
      reason: `${name} turned down this machine's sign-in on its last call, so the two machines no longer trust each other's credentials`,
      impact: `work cannot be started on ${name} and pool reads leave it out; it still looks online, so this needs its credentials repaired`,
    });
  },
  clear(machineId) {
    DegradationReporter.getInstance().resolveFeature(`${PEER_AUTH_FEATURE_PREFIX}${machineId}`);
  },
};

/**
 * Whether a reply is an AUTH refusal (the auth middleware's answers), not an
 * ordinary route refusal. Any 401 is one. A 403 is one only for a bad token or an
 * agent-id mismatch; a missing intent header, a step-up or a device rule is a
 * route decision and says nothing about the credentials.
 */
export function isAuthRefusal(status: number, body: unknown): boolean {
  if (status === 401) return true;
  if (status !== 403) return false;
  const err = (body as { error?: unknown } | null)?.error;
  return err === 'Invalid auth token' || err === 'agent_id_mismatch';
}

export class PeerAuthRefusalRegistry {
  static readonly MAX_PEERS = 64;
  /** How long one successful signed read counts as proof that reading that machine works. */
  static readonly SIGNED_READ_FRESH_MS = 10 * 60_000;
  private readonly refused = new Map<string, PeerAuthRefusal>();
  private readonly nicknames = new Map<string, string>();
  private readonly signedReadAt = new Map<string, number>();
  private readonly alerted = new Map<string, PeerRefusalScope>();

  constructor(private sink: PeerAuthAlertSink = degradationAlertSink) {}

  /** An authenticated call to `machineId` was refused. Alerts once per scope, not on every refusal. */
  recordRefused(machineId: string, status: number, nowMs: number = Date.now()): void {
    if (!machineId) return;
    this.refused.delete(machineId);
    this.refused.set(machineId, { status, atMs: nowMs });
    while (this.refused.size > PeerAuthRefusalRegistry.MAX_PEERS) {
      const oldest = this.refused.keys().next().value as string;
      this.refused.delete(oldest);
      this.signedReadAt.delete(oldest);
      this.alerted.delete(oldest);
    }
    this.alert(machineId, nowMs);
  }

  /** A signed read of `machineId` succeeded. The refusal stays; the alert stops claiming that reads fail. */
  recordSignedRead(machineId: string, nowMs: number = Date.now()): void {
    if (!machineId) return;
    if (this.signedReadAt.size >= PeerAuthRefusalRegistry.MAX_PEERS && !this.signedReadAt.has(machineId)) return;
    this.signedReadAt.set(machineId, nowMs);
    if (this.refused.has(machineId)) this.alert(machineId, nowMs);
  }

  /** `machineId` refused a signed read: an earlier success no longer says that reading it works. */
  recordSignedReadRefused(machineId: string, nowMs: number = Date.now()): void {
    if (this.signedReadAt.delete(machineId) && this.refused.has(machineId)) this.alert(machineId, nowMs);
  }

  /** Bring the one alert for a refused peer in line with what does not work now. */
  private alert(machineId: string, nowMs: number): void {
    const readAt = this.signedReadAt.get(machineId);
    const readsWork = readAt !== undefined && nowMs - readAt <= PeerAuthRefusalRegistry.SIGNED_READ_FRESH_MS;
    const now: PeerRefusalScope = readsWork ? 'actions' : 'calls';
    const before = this.alerted.get(machineId);
    if (now === before) return;
    this.alerted.set(machineId, now);
    try {
      if (before) this.sink.clear(machineId);
      this.sink.raise(machineId, this.nicknames.get(machineId) ?? null, now);
    } catch { /* @silent-fallback-ok — the refusal is still recorded and placement still skips the peer */ }
  }

  /** An authenticated call to `machineId` succeeded: clear the refusal and re-arm the alert. */
  recordAccepted(machineId: string): void {
    if (!this.refused.delete(machineId)) return;
    this.alerted.delete(machineId);
    try { this.sink.clear(machineId); } catch { /* @silent-fallback-ok — the record is cleared; a stale alert is resolved on the next report */ }
  }

  get(machineId: string): PeerAuthRefusal | null {
    return this.refused.get(machineId) ?? null;
  }

  /** Placement sees nicknames; remembering them lets the alert name the machine. */
  noteNickname(machineId: string, nickname: string | null | undefined): void {
    if (!machineId || !nickname) return;
    if (this.nicknames.size >= PeerAuthRefusalRegistry.MAX_PEERS && !this.nicknames.has(machineId)) return;
    this.nicknames.set(machineId, nickname);
  }

  setSinkForTesting(sink: PeerAuthAlertSink): void { this.sink = sink; }

  resetForTesting(): void {
    this.refused.clear();
    this.nicknames.clear();
    this.signedReadAt.clear();
    this.alerted.clear();
    this.sink = degradationAlertSink;
  }
}

/** The process-wide registry poolPeerFetch writes and placement reads. */
export const peerAuthRefusals = new PeerAuthRefusalRegistry();

/** The plain preview reason for a refused peer. */
export function refusedWhy(r: PeerAuthRefusal): string {
  return `refuses this machine's calls: its last authenticated call was refused (${r.status}) at ${new Date(r.atMs).toISOString()}`;
}
