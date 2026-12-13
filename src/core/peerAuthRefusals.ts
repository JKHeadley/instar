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
 * Bounded: at most MAX_PEERS rows (oldest dropped), nothing persisted. A restart
 * forgets a refusal; the next refused call records it again.
 */

import { DegradationReporter } from '../monitoring/DegradationReporter.js';

export interface PeerAuthRefusal {
  status: number;
  atMs: number;
}

export interface PeerAuthAlertSink {
  raise(machineId: string, nickname: string | null): void;
  clear(machineId: string): void;
}

export const PEER_AUTH_FEATURE_PREFIX = 'Pool.peerAuthRefused.';

function placeName(machineId: string, nickname: string | null): string {
  return nickname ? nickname : `another machine in the pool (${machineId})`;
}

export const degradationAlertSink: PeerAuthAlertSink = {
  raise(machineId, nickname) {
    const name = placeName(machineId, nickname);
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
  private readonly refused = new Map<string, PeerAuthRefusal>();
  private readonly nicknames = new Map<string, string>();

  constructor(private sink: PeerAuthAlertSink = degradationAlertSink) {}

  /** An authenticated call to `machineId` was refused. Alerts only on the first refusal. */
  recordRefused(machineId: string, status: number, nowMs: number = Date.now()): void {
    if (!machineId) return;
    const wasRefused = this.refused.has(machineId);
    this.refused.delete(machineId);
    this.refused.set(machineId, { status, atMs: nowMs });
    while (this.refused.size > PeerAuthRefusalRegistry.MAX_PEERS) {
      const oldest = this.refused.keys().next().value as string;
      this.refused.delete(oldest);
    }
    if (!wasRefused) {
      try { this.sink.raise(machineId, this.nicknames.get(machineId) ?? null); } catch { /* @silent-fallback-ok — the refusal is still recorded and placement still skips the peer */ }
    }
  }

  /** An authenticated call to `machineId` succeeded: clear the refusal and re-arm the alert. */
  recordAccepted(machineId: string): void {
    if (!this.refused.delete(machineId)) return;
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
    this.sink = degradationAlertSink;
  }
}

/** The process-wide registry poolPeerFetch writes and placement reads. */
export const peerAuthRefusals = new PeerAuthRefusalRegistry();

/** The plain preview reason for a refused peer. */
export function refusedWhy(r: PeerAuthRefusal): string {
  return `refuses this machine's calls: its last authenticated call was refused (${r.status}) at ${new Date(r.atMs).toISOString()}`;
}
