/**
 * Access evidence, slice 1 — the boot wiring (docs/specs/access-evidence-observe.md §2, §3, §4, §6).
 *
 * Kept out of server.ts so the production init path and the E2E test share one builder. It
 * builds, when `accessEvidence.enabled` resolves on (development-agent gate: live on a dev
 * agent, dark on the fleet; an explicit value wins):
 *  - the ActionEvidenceStore (the durable record, `state/action-evidence.json`), loaded;
 *  - the in-memory lookup adapter the observer reads (ActionEvidenceLookup);
 *  - the classifier's OWN LlmQueue (background lane, daily cap from config) and classifier;
 *  - the AccessEvidenceObserver writing to `logs/access-evidence-observations/`;
 *  - the reconcile pass (boot + every 10 minutes) and the replica feeder (every 60 s, each
 *    peer origin from its stored stream position), both unref'd.
 * When it resolves off, nothing is constructed and the routes answer 503 access-evidence-off.
 *
 * SIGNAL, NEVER AUTHORITY: nothing built here can block, hold or alter a send or a tool call.
 */
import path from 'node:path';
import { resolveDevAgentGate } from './devAgentGate.js';
import { serializeHlcKey } from './HybridLogicalClock.js';
import {
  ActionEvidenceStore,
  isActionEvidenceId,
  validateActionKey,
  type AccountRef,
  type ActionEvidenceAccountResolver,
  type ActionEvidenceClock,
  type ActionEvidenceView,
} from './ActionEvidenceStore.js';
import {
  ACTION_EVIDENCE_STORE_KEY,
  actionEvidenceEmitPort,
  applyActionEvidenceReplicaEntries,
  type ActionEvidenceEmitterLike,
  type ReplicaBatchResult,
} from './ActionEvidenceReplicatedStore.js';
import {
  AccessEvidenceObserver,
  accessObservationLogDir,
  type ActionEvidenceLookup,
  type ActionRefInput,
  type EvidenceRecordView,
  type ServiceEvidenceCounts,
} from './AccessEvidenceObserver.js';
import { AccessAskClassifier, ACCESS_ASK_DAILY_CAP_CENTS, createAccessAskLlmQueue } from './AccessAskClassifier.js';
import type { LlmQueue } from '../monitoring/LlmQueue.js';
import type { IntelligenceProvider } from './types.js';
import type { JournalEntry } from './CoherenceJournal.js';

/** The reconcile cadence (§2: at boot and every 10 minutes). */
export const ACCESS_EVIDENCE_RECONCILE_MS = 10 * 60_000;
/** The replica feeder cadence. */
export const ACCESS_EVIDENCE_REPLICA_FEED_MS = 60_000;
/**
 * The owner the checkpoints read for. Every record is `owner-private` to this agent's own
 * machines, and both registry owners (`agent`, `operator`) are accounts this agent acts in, so
 * a checkpoint shows every owner's records. The adapter treats this value as "no owner filter".
 */
export const ACCESS_EVIDENCE_ALL_OWNERS = '*';
/** The principal recorded for a subscription-pool account (the operator's subscription). */
export const POOL_ACCOUNT_OWNER = 'operator';

export interface AccessEvidenceGateConfig {
  developmentAgent?: boolean;
  accessEvidence?: { enabled?: boolean; classifierDailyCapCents?: number };
}

export function accessEvidenceEnabled(config: AccessEvidenceGateConfig | undefined): boolean {
  return resolveDevAgentGate(config?.accessEvidence?.enabled, config);
}

// ── The lookup adapter (store → the observer's ActionEvidenceLookup) ─────────

function ownerFilter(owner: string): string | undefined {
  return !owner || owner === ACCESS_EVIDENCE_ALL_OWNERS ? undefined : owner;
}

/** One stored view in the observer's shape. A tombstone carries no outcome; it reads `revoked`. */
export function toEvidenceRecordView(v: ActionEvidenceView): EvidenceRecordView {
  return {
    id: v.id,
    version: serializeHlcKey(v.version),
    service: v.service,
    operation: v.operation,
    resourceScope: v.resourceScope,
    evidenceKind: v.evidenceKind ?? 'capability-check',
    outcome: v.outcome ?? 'denied',
    limitation: v.limitation ?? null,
    freshness: v.deleted ? 'revoked' : v.freshness,
    verification: v.verification ?? 'unverified',
    origin: v.origin,
    authority: v.authority,
  };
}

/**
 * The observer's in-memory lookup over the store. `lookupByActionRef` answers the NEWEST
 * version for the key, tombstones included as `revoked` (the observer's rule 3), or null.
 */
export function actionEvidenceLookup(store: ActionEvidenceStore): ActionEvidenceLookup {
  const revokedFromHead = (id: string, key: { service?: string; operation?: string; resourceScope?: string }): EvidenceRecordView | null => {
    const head = store.head(id);
    if (!head?.deleted) return null;
    return {
      id,
      version: serializeHlcKey(head.version),
      service: typeof key.service === 'string' ? key.service : '',
      operation: typeof key.operation === 'string' ? key.operation : '',
      resourceScope: typeof key.resourceScope === 'string' ? key.resourceScope : '',
      evidenceKind: 'capability-check',
      outcome: 'denied',
      limitation: null,
      freshness: 'revoked',
      verification: 'unverified',
      origin: 'local',
    };
  };
  return {
    lookupByActionRef(ref: ActionRefInput): EvidenceRecordView | null {
      if (!ref || typeof ref !== 'object') return null;
      if ('id' in ref && typeof (ref as { id?: unknown }).id === 'string') {
        const id = (ref as { id: string }).id;
        if (!isActionEvidenceId(id)) return null;
        const v = store.get(id);
        return v ? toEvidenceRecordView(v) : revokedFromHead(id, {});
      }
      const k = validateActionKey(ref);
      if (!k.ok) return null;
      const v = store.get(k.id);
      return v ? toEvidenceRecordView(v) : revokedFromHead(k.id, k.key);
    },
    freshCountsByService(owner: string): ServiceEvidenceCounts[] {
      const o = ownerFilter(owner);
      return store.services(o).map((service) => {
        let claimed = 0;
        let unverified = 0;
        for (const v of store.freshForService(service, o)) {
          if (v.deleted || (v.outcome !== 'available' && v.outcome !== 'completed')) continue;
          if (v.verification === 'claimed') claimed++;
          else unverified++;
        }
        return { service, claimed, unverified };
      });
    },
    listFreshForService(service: string, owner: string): EvidenceRecordView[] {
      return store.freshForService(service, ownerFilter(owner)).filter((v) => !v.deleted).map(toEvidenceRecordView);
    },
  };
}

// ── The account resolver (§1: registry profile accounts or subscription-pool accounts) ──

export interface ActionEvidenceAccountSources {
  /** Every Playwright Profile Registry account, with its registry owner. */
  profileAccounts: () => Array<{ profileId: string; service: string; identity: string; owner: string }>;
  /** Every subscription-pool account id. */
  poolAccountIds: () => string[];
}

/** `unknown-account` (null) for anything that is not a registry or pool account. Never throws. */
export function createActionEvidenceAccountResolver(sources: ActionEvidenceAccountSources): ActionEvidenceAccountResolver {
  return (ref: AccountRef) => {
    try {
      if ('poolAccountId' in ref) {
        return sources.poolAccountIds().includes(ref.poolAccountId) ? { ownerPrincipal: POOL_ACCOUNT_OWNER } : null;
      }
      const svc = ref.service.toLowerCase();
      const ident = ref.identity.toLowerCase();
      const hit = sources.profileAccounts().find((a) => a.profileId === ref.profileId
        && a.service.toLowerCase() === svc && a.identity.toLowerCase() === ident);
      return hit && typeof hit.owner === 'string' && hit.owner ? { ownerPrincipal: hit.owner } : null;
    } catch {
      return null; // @silent-fallback-ok — an unreadable registry or pool refuses the write as unknown-account
    }
  };
}

// ── The replica feeder ───────────────────────────────────────────────────────

export interface ActionEvidencePeerEntrySource {
  loadPeerEntriesAfter(store: string, afterSeq: (origin: string) => number): Map<string, JournalEntry[]>;
}

/**
 * One feeder pass: for each peer origin, the `action-evidence` entries after the store's
 * stored position, applied in stream order (validation happens in applyActionEvidenceReplicaEntries).
 */
export async function feedActionEvidenceReplicas(
  store: ActionEvidenceStore,
  source: ActionEvidencePeerEntrySource,
): Promise<Map<string, ReplicaBatchResult>> {
  const out = new Map<string, ReplicaBatchResult>();
  const byOrigin = source.loadPeerEntriesAfter(ACTION_EVIDENCE_STORE_KEY, (origin) => store.streamPosition(origin));
  for (const [origin, entries] of byOrigin) {
    if (entries.length === 0) continue;
    out.set(origin, await applyActionEvidenceReplicaEntries(store, origin, entries));
  }
  return out;
}

// ── The runtime ──────────────────────────────────────────────────────────────

export interface AccessEvidenceWiringInput {
  config: AccessEvidenceGateConfig;
  /** The agent's `.instar` directory (config.stateDir). */
  stateDir: string;
  machineId: string;
  clock: ActionEvidenceClock;
  accounts: ActionEvidenceAccountSources;
  intelligence: IntelligenceProvider | null;
  /** The generic ReplicatedRecordEmitter; absent ⇒ every record stays local-only. */
  emitter?: ActionEvidenceEmitterLike | null;
  /** CoherenceJournal.awaitDurableSeq bound to the action-evidence kind. */
  awaitDurableSeq?: ((seq: number) => Promise<void>) | null;
  /** The peer stream reader; absent ⇒ no replica feeder. */
  peerStreams?: ActionEvidencePeerEntrySource | null;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

export interface AccessEvidenceRuntime {
  store: ActionEvidenceStore;
  lookup: ActionEvidenceLookup;
  queue: LlmQueue;
  classifier: AccessAskClassifier;
  observer: AccessEvidenceObserver;
  machineId: string;
  reconcileNow: (opts?: { includeLocalOnly?: boolean }) => Promise<{ reemitted: number }>;
  feedReplicasNow: () => Promise<Map<string, ReplicaBatchResult> | null>;
  /** Boot reconcile + feeder, then the unref'd timers. Idempotent. */
  start: () => void;
  stop: () => void;
}

/** Null when the feature resolves off: nothing is constructed. */
export function wireAccessEvidence(input: AccessEvidenceWiringInput): AccessEvidenceRuntime | null {
  if (!accessEvidenceEnabled(input.config)) return null;
  const now = input.now ?? (() => Date.now());
  const log = input.log ?? (() => undefined);
  const store = new ActionEvidenceStore({
    stateDir: path.join(input.stateDir, 'state'),
    machineId: input.machineId,
    now,
    clock: input.clock,
    resolveAccount: createActionEvidenceAccountResolver(input.accounts),
    emitter: input.emitter ? actionEvidenceEmitPort(input.emitter) : null,
    awaitDurableSeq: input.awaitDurableSeq ?? null,
    log,
  });
  store.load();
  const lookup = actionEvidenceLookup(store);
  const capRaw = input.config.accessEvidence?.classifierDailyCapCents;
  const queue = createAccessAskLlmQueue({
    maxDailyCents: typeof capRaw === 'number' && Number.isFinite(capRaw) && capRaw >= 0 ? capRaw : ACCESS_ASK_DAILY_CAP_CENTS,
  });
  const classifier = new AccessAskClassifier({ intelligence: input.intelligence, queue });
  const observer = new AccessEvidenceObserver({
    logDir: accessObservationLogDir(input.stateDir),
    evidence: lookup,
    classifier,
    machineId: input.machineId,
    now,
  });

  const timers: Array<ReturnType<typeof setInterval>> = [];
  let started = false;
  let feeding = false;
  const reconcileNow = (opts: { includeLocalOnly?: boolean } = {}) => store.reconcile(opts);
  const feedReplicasNow = async (): Promise<Map<string, ReplicaBatchResult> | null> => {
    if (!input.peerStreams || feeding) return null;
    feeding = true;
    try {
      return await feedActionEvidenceReplicas(store, input.peerStreams);
    } finally {
      feeding = false;
    }
  };
  const safe = (what: string, p: Promise<unknown>) => {
    p.catch((err) => log(`${what}-failed`, { error: err instanceof Error ? err.message : String(err) })); // @silent-fallback-ok — a failed pass is logged and retried on the next tick
  };
  return {
    store, lookup, queue, classifier, observer, machineId: input.machineId,
    reconcileNow, feedReplicasNow,
    start: () => {
      if (started) return;
      started = true;
      // At boot the setting or the peer set may have changed: re-check local-only records too.
      safe('reconcile', reconcileNow({ includeLocalOnly: true }));
      safe('replica-feed', feedReplicasNow());
      const r = setInterval(() => safe('reconcile', reconcileNow()), ACCESS_EVIDENCE_RECONCILE_MS);
      r.unref?.();
      timers.push(r);
      if (input.peerStreams) {
        const f = setInterval(() => safe('replica-feed', feedReplicasNow()), ACCESS_EVIDENCE_REPLICA_FEED_MS);
        f.unref?.();
        timers.push(f);
      }
    },
    stop: () => {
      for (const t of timers.splice(0)) clearInterval(t);
      started = false;
    },
  };
}
