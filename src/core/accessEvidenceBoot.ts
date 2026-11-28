/**
 * Access evidence, slice 1 — the server.ts boot step (docs/specs/access-evidence-observe.md §2).
 *
 * server.ts calls these two functions with plain values and no branching of its own: its
 * startServer body sits at TypeScript's control-flow size limit (TS2563), so every gate, try
 * and fallback lives here instead. This module has no heavy static imports; the store,
 * observer and classifier load only when the feature resolves on.
 *
 * SIGNAL, NEVER AUTHORITY: nothing built here can block, hold or alter a send or a tool call.
 */
import type { AccessEvidenceGateConfig, AccessEvidenceRuntime } from './accessEvidenceWiring.js';
import type { AccessEvidenceRouteDeps } from '../server/accessEvidenceRoutes.js';
import type { ActionEvidenceClock } from './ActionEvidenceStore.js';
import type { ActionEvidenceEmitterLike } from './ActionEvidenceReplicatedStore.js';
import type { ActionEvidencePeerEntrySource } from './accessEvidenceWiring.js';
import type { ReplicatedKindRegistration } from './ReplicatedRecordEnvelope.js';
import type { IntelligenceProvider } from './types.js';
import { resolveDevAgentGate } from './devAgentGate.js';

export type AccessEvidenceBootConfig = AccessEvidenceGateConfig & { stateDir: string; projectDir: string };

/** Registers the `action-evidence` replicated kind only where the feature resolves on. */
export async function registerAccessEvidenceKind(
  registry: { register(reg: ReplicatedKindRegistration): void },
  config: AccessEvidenceBootConfig,
): Promise<void> {
  if (!resolveDevAgentGate(config.accessEvidence?.enabled, config)) return;
  const { ACTION_EVIDENCE_KIND_REGISTRATION } = await import('./ActionEvidenceReplicatedStore.js');
  registry.register(ACTION_EVIDENCE_KIND_REGISTRATION as ReplicatedKindRegistration);
}

export interface AccessEvidenceBootInput {
  config: AccessEvidenceBootConfig;
  /** Machine-id candidates in preference order; the first non-empty wins, else a host id. */
  machineIds: ReadonlyArray<string | null | undefined>;
  /** The mesh identity, tried after machineIds. */
  coordinatorIdentity?: { machineId?: string | null } | null;
  hostname: string;
  /** The replicated emitter's clock when the journal runs, so versions and envelopes share one order. */
  hlcClock?: ActionEvidenceClock | null;
  listPoolAccountIds: () => string[];
  intelligence?: IntelligenceProvider | null;
  emitter?: ActionEvidenceEmitterLike | null;
  journal?: { awaitDurableSeq(kind: 'action-evidence', seq: number, timeoutMs?: number): Promise<void> } | null;
  peerStreams?: ActionEvidencePeerEntrySource | null;
  log: (line: string) => void;
  warn: (line: string) => void;
}

/** Builds and starts the runtime; null when the feature resolves off or the build fails. */
export async function bootAccessEvidence(input: AccessEvidenceBootInput): Promise<AccessEvidenceRuntime | null> {
  const { config } = input;
  if (!resolveDevAgentGate(config.accessEvidence?.enabled, config)) return null;
  try {
    const wiring = await import('./accessEvidenceWiring.js');
    const { PlaywrightProfileRegistry } = await import('./PlaywrightProfileRegistry.js');
    const { HybridLogicalClock } = await import('./HybridLogicalClock.js');
    const machineId = [...input.machineIds, input.coordinatorIdentity?.machineId].find((m): m is string => typeof m === 'string' && m.length > 0) ?? `m_host_${input.hostname}`;
    const journal = input.journal ?? null;
    const runtime = wiring.wireAccessEvidence({
      config,
      stateDir: config.stateDir,
      machineId,
      clock: input.hlcClock ?? new HybridLogicalClock({ node: machineId, now: () => Date.now() }),
      accounts: {
        profileAccounts: () => new PlaywrightProfileRegistry({ stateDir: config.stateDir, projectDir: config.projectDir, listVaultNames: () => [] })
          .listProfiles().flatMap((p) => p.accounts.map((a) => ({ profileId: p.id, service: a.service, identity: a.identity, owner: a.owner }))),
        poolAccountIds: input.listPoolAccountIds,
      },
      intelligence: input.intelligence ?? null,
      emitter: input.emitter ?? null,
      awaitDurableSeq: journal ? ((seq: number) => journal.awaitDurableSeq('action-evidence', seq, 5_000)) : null,
      peerStreams: input.peerStreams ?? null,
      log: (event, detail) => input.log(`  [access-evidence] ${event} ${JSON.stringify(detail)}`),
    });
    runtime?.start();
    if (runtime) input.log('  Access evidence enabled (observe-only: store, routes, observer, ask classifier)');
    return runtime;
  } catch (err) {
    input.warn(`  [access-evidence] not started this boot: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/** The route deps for a runtime, or null (the routes then answer 503 access-evidence-off). */
export function accessEvidenceRouteDeps(runtime: AccessEvidenceRuntime | null): AccessEvidenceRouteDeps | null {
  return runtime ? { store: runtime.store, observer: runtime.observer, machineId: runtime.machineId, owner: () => '*' } : null;
}
