/**
 * The complete Project Momentum union (docs/specs/project-momentum-registry-additions.md §1, §10).
 *
 * It reads this machine's own journal for the kind in full (every archive and the current file),
 * plus every peer stream, the same way the Chief of Staff's complete read works. When either
 * read is incomplete it returns `complete: false`, and callers show couldn't-check rather than
 * empty or stalled (Multi-machine posture: unknown is never zero).
 *
 * Limit: "complete" means every peer stream present on disk was read in full. A peer whose stream
 * never arrived is not detected here; a later slice compares against the pool roster.
 */
import { PROJECT_MOMENTUM_RECORD_KIND, PROJECT_MOMENTUM_STORE_KEY } from './ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';

export interface MomentumJournalReader {
  flush(): void;
  readKindComplete(kind: string): { complete: boolean; entries: Array<{ data: unknown }> };
}

export interface MomentumPeerStreams {
  peerStreamsReadComplete(store: string): boolean;
  loadAllOriginRecords(store: string): Map<string, Array<{ origin: string; data: Record<string, unknown>; envelope: { recordKey: string; hlc: unknown; op: unknown } }>>;
}

export interface MomentumUnionRead {
  complete: boolean;
  entries: MomentumUnionEntry[];
  /** Why the read was incomplete, when it was. */
  reason?: 'own-journal-incomplete' | 'peer-stream-incomplete' | 'read-failed' | 'sync-off';
}

export function createMomentumUnionReader(deps: { journal: MomentumJournalReader; peers: MomentumPeerStreams; selfMachineId: string }): () => MomentumUnionRead {
  return () => {
    try {
      try { deps.journal.flush(); } catch { /* @silent-fallback-ok: an unflushed queue only makes the read older; completeness is still reported */ }
      const own = deps.journal.readKindComplete(PROJECT_MOMENTUM_RECORD_KIND);
      const entries: MomentumUnionEntry[] = own.entries.map((e) => {
        const d = e.data as Record<string, unknown>;
        return { data: d, origin: String(d.origin ?? deps.selfMachineId) };
      });
      for (const byOrigin of deps.peers.loadAllOriginRecords(PROJECT_MOMENTUM_STORE_KEY).values()) {
        for (const r of byOrigin) {
          entries.push({ data: { ...r.data, recordKey: r.envelope.recordKey, hlc: r.envelope.hlc, op: r.envelope.op, origin: r.origin }, origin: r.origin });
        }
      }
      // Certify completeness after the load, so a stream that changed mid-read is not vouched for by an earlier check.
      const peersWhole = deps.peers.peerStreamsReadComplete(PROJECT_MOMENTUM_STORE_KEY);
      if (!own.complete) return { complete: false, entries, reason: 'own-journal-incomplete' };
      if (!peersWhole) return { complete: false, entries, reason: 'peer-stream-incomplete' };
      return { complete: true, entries };
    } catch {
      // @silent-fallback-ok: a failed read is reported as incomplete with its reason, never as an empty project
      return { complete: false, entries: [], reason: 'read-failed' };
    }
  };
}
