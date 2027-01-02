/**
 * WriteDomainRegistry — the single source of truth mapping every classified
 * mutating surface (StateManager op names, exact kv keys, HTTP route prefixes)
 * to its write DOMAIN + convergence story.
 *
 * Spec: docs/specs/standby-write-reconciliation.md §3.1 (taxonomy), §3.5
 * (registry + conformance ratchet), invariants I8/I9.
 *
 * Design rules enforced HERE (not by review vigilance):
 *  - I8 Registry-or-legacy, never neither: an unclassified StateManager op or
 *    kv key resolves to `cluster-shared` — exactly today's blanket guard. An
 *    unwired route resolves to null (no admission wiring, today's behavior).
 *  - I9 No machine-local without a convergence story — on BOTH axes: a
 *    machine-local entry with no logical story, or one sitting on a git-synced
 *    shared path with no file-level arm (`per-machine-path` |
 *    `git-sync-excluded`), is REFUSED the classification and downgraded to
 *    `cluster-shared` (recorded in `refusedClassifications` so the Tier-1 test
 *    and the observability surface can see it).
 *  - kv classification is EXACT-KEY (§9.12) — no prefix matching in wave 1. A
 *    key whose contents mix domains is refused classification until the store
 *    is split or re-keyed (first instance: `session-build-context` re-keyed
 *    per machine; the LEGACY key stays cluster-shared).
 *  - Topic-scoped absent-window opt-in (§3.2 table exception, §9.18) is
 *    audited under the SAME story schema (I9).
 */

export type WriteDomain = 'machine-local' | 'session-scoped' | 'topic-scoped' | 'cluster-shared';

export type LogicalConvergenceStory =
  | 'ws2x-replicated'
  | 'pool-scope-read-merge'
  | 'per-machine-path'
  | 'git-sync-excluded'
  | 'ephemeral-rebuildable';

export type FileLevelArm = 'per-machine-path' | 'git-sync-excluded';

/** The two-axis convergence story a machine-local entry must carry (§3.1). */
export interface ConvergenceStory {
  /** How the LOGICAL state converges across machines. */
  logical: LogicalConvergenceStory;
  /** Whether the backing store sits on a git-synced shared path (the round-2
   *  S1 axis: a logical story says nothing about the FILE). */
  onSharedGitSyncedPath: boolean;
  /** REQUIRED when onSharedGitSyncedPath — the file-level arm. */
  fileLevel?: FileLevelArm;
  /** Honesty note (e.g. "WS2.5 replication covers action-queue.json only and
   *  is dark on the fleet"). Human-facing, never consulted by admission. */
  note?: string;
}

export interface OpEntry {
  kind: 'op';
  /** StateManager operation name (e.g. 'saveSession'). */
  op: string;
  domain: WriteDomain;
  story?: ConvergenceStory;
}

export interface KvEntry {
  kind: 'kv';
  /** EXACT kv key (post-validateKey charset) — never a prefix (§9.12). */
  key: string;
  domain: WriteDomain;
  story?: ConvergenceStory;
  /** §3.2 table exception (§9.18): a topic-scoped entry may opt into
   *  admit-on-absent ONLY by declaring an explicit absent-window story,
   *  I9-audited on both axes. */
  absentWindowStory?: ConvergenceStory;
}

export type MutatingMethod = 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface RouteEntry {
  kind: 'route';
  method: MutatingMethod;
  /** Route path prefix (matched against the request path). */
  pathPrefix: string;
  domain: WriteDomain;
  story?: ConvergenceStory;
  absentWindowStory?: ConvergenceStory;
}

export type WriteDomainEntry = OpEntry | KvEntry | RouteEntry;

export interface RefusedClassification {
  entry: WriteDomainEntry;
  reason: string;
}

/**
 * Wave-2 inventory gate (§3.5 ladder gate (a), §9.14): `dryRun:false` is
 * REFUSED until the complete write-surface inventory is present in the
 * registry (TODO-classify rows permitted; absent rows are not). This constant
 * is the structural latch: WriteAdmission treats live mode as unreachable
 * while it is false, no matter what config says. Flipped by the wave-2 PR
 * that lands the reviewed inventory — never by config.
 *
 * Dry-run reporting omits saveSession refusal disagreements, so an empty log
 * proves nothing about them. The ownership rule for saveSession was found wrong
 * and must be replaced before live refusals are enabled. Verify stale and
 * unresolved ownership first.
 */
export const WRITE_SURFACE_INVENTORY_COMPLETE = false;

function storyValid(story: ConvergenceStory | undefined): { ok: boolean; reason?: string } {
  if (!story) return { ok: false, reason: 'no convergence story declared (I9 first axis)' };
  if (story.onSharedGitSyncedPath && !story.fileLevel) {
    return {
      ok: false,
      reason: 'store sits on a git-synced shared path but declares no file-level arm (I9 second axis: per-machine-path | git-sync-excluded)',
    };
  }
  return { ok: true };
}

/**
 * Charset-jail a machine id for embedding in a kv key (mirrors the
 * sessionFileName jail in LocalSessionOwnershipStore, tightened to the
 * StateManager validateKey charset [A-Za-z0-9_-]).
 */
export function jailMachineIdForKey(machineId: string): string {
  return machineId.replace(/[^A-Za-z0-9_-]/g, '_');
}

/**
 * The per-machine kv key for SessionBuildContextStore (§3.3 / §9.12).
 * `machineId` comes from the coordinator/mesh identity; installs with no mesh
 * identity use the literal 'local' (no peers ⇒ no second writer ⇒ no fork).
 */
export function sessionBuildContextKeyFor(machineId: string | null | undefined): string {
  const id = machineId && machineId.trim() ? jailMachineIdForKey(machineId) : 'local';
  return `session-build-context-${id}`;
}

export function waitingRestartKey(machineId: string): string {
  return `waiting-restarts-${jailMachineIdForKey(machineId)}`;
}

/**
 * Machine-local stores written DIRECTLY (atomic temp + rename), outside
 * `StateManager.guardWrite` and outside any mutating HTTP route — so they have
 * no op/kv/route entry to carry their classification. They are registered here
 * instead, under the SAME two-axis story schema (I9), and each path must also
 * appear in FileClassifier's git-sync exclusions (asserted by test).
 *
 * Shape mirrors the external-hog arm marker: the logical story IS the
 * file-level story — each machine's copy stands alone.
 */
export interface DirectWriteFileEntry {
  /** Agent-root-relative path. */
  path: string;
  domain: 'machine-local';
  /** machine-local-justification taxonomy key (spec §13). */
  justification: 'hardware-bound-resource';
  story: ConvergenceStory;
}

export const MACHINE_LOCAL_DIRECT_WRITE_FILES: ReadonlyArray<DirectWriteFileEntry> = [
  // disk-steward §3.1: samples, level/cadence state, prune run records and child
  // results describe THIS machine's disk and processes; a copy elsewhere would
  // watch the wrong disk or recover the wrong process group. Pool-wide view is a
  // live read (GET /disk-steward?scope=pool).
  {
    path: '.instar/state/disk-steward/',
    domain: 'machine-local',
    justification: 'hardware-bound-resource',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'per-machine disk samples, cadence and prune runs; read live pool-wide by GET /disk-steward?scope=pool; file-level arm in FileClassifier sync exclusions',
    },
  },
  // job-cost-reduction §5.4/§13: an episode is a live observation of THIS
  // machine's disk, sessions and server; a copy elsewhere describes the wrong
  // hardware. Visible pool-wide through GET /jobs?scope=pool.
  {
    path: '.instar/state/job-anomaly-episodes.json',
    domain: 'machine-local',
    justification: 'hardware-bound-resource',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'episodes describe this machine\'s own disk/sessions/server; merged on read by GET /jobs?scope=pool; file-level arm in FileClassifier sync exclusions',
    },
  },
  // job-cost-reduction §13: the triage caps bound sessions spawned into THIS
  // host's process slots; the backup cursor points into this machine's own run
  // history. Merged on read by GET /jobs/triage?scope=pool.
  {
    path: '.instar/state/job-triage-state.json',
    domain: 'machine-local',
    justification: 'hardware-bound-resource',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'caps/cooldown bound this host\'s own spawned sessions; merged on read by GET /jobs/triage?scope=pool; file-level arm in FileClassifier sync exclusions',
    },
  },
];

/** I9 check over the direct-write file list: entries whose story fails validation. */
export function invalidDirectWriteFiles(
  files: ReadonlyArray<DirectWriteFileEntry> = MACHINE_LOCAL_DIRECT_WRITE_FILES,
): Array<{ path: string; reason: string }> {
  return files
    .map(f => ({ path: f.path, v: storyValid(f.story) }))
    .filter(x => !x.v.ok)
    .map(x => ({ path: x.path, reason: x.v.reason ?? 'invalid story' }));
}

export class WriteDomainRegistry {
  private readonly ops = new Map<string, OpEntry>();
  private readonly kv = new Map<string, KvEntry>();
  private readonly routes: RouteEntry[] = [];
  /** Entries that failed I9 validation and were downgraded to cluster-shared. */
  readonly refusedClassifications: RefusedClassification[] = [];

  /** Add an entry, enforcing I9. A machine-local entry failing the story
   *  validation is DOWNGRADED to cluster-shared (refused classification) —
   *  fail toward today, never silently machine-local. */
  add(entry: WriteDomainEntry): void {
    let effective = entry;
    if (entry.domain === 'machine-local') {
      const v = storyValid(entry.story);
      if (!v.ok) {
        this.refusedClassifications.push({ entry, reason: v.reason! });
        effective = { ...entry, domain: 'cluster-shared' } as WriteDomainEntry;
      }
    }
    // An absent-window opt-in on a scoped entry is audited under the same schema.
    if ((entry.kind === 'kv' || entry.kind === 'route') && entry.absentWindowStory) {
      const v = storyValid(entry.absentWindowStory);
      if (!v.ok) {
        this.refusedClassifications.push({ entry, reason: `absent-window story invalid: ${v.reason}` });
        effective = { ...effective, absentWindowStory: undefined } as WriteDomainEntry;
      }
    }
    if (effective.kind === 'op') this.ops.set(effective.op, effective);
    else if (effective.kind === 'kv') this.kv.set(effective.key, effective);
    else this.routes.push(effective);
  }

  /**
   * Resolve the domain for a StateManager op (I8: unclassified ⇒
   * cluster-shared, today's exact guard). kv ops ('set'/'delete') resolve by
   * EXACT key when one is supplied.
   */
  entryForOp(op: string, key?: string): OpEntry | KvEntry | null {
    if ((op === 'set' || op === 'delete') && key !== undefined) {
      return this.kv.get(key) ?? null;
    }
    return this.ops.get(op) ?? null;
  }

  domainForOp(op: string, key?: string): { domain: WriteDomain; entry: OpEntry | KvEntry | null } {
    const entry = this.entryForOp(op, key);
    return { domain: entry?.domain ?? 'cluster-shared', entry };
  }

  /** Resolve a mutating HTTP route. null ⇒ unwired (today's exact behavior,
   *  lint-visible — I8). */
  entryForRoute(method: string, routePath: string): RouteEntry | null {
    const m = method.toUpperCase();
    for (const r of this.routes) {
      if (r.method === m && routePath.startsWith(r.pathPrefix)) return r;
    }
    return null;
  }

  /** All route entries (conformance-ratchet + observability reads). */
  routeEntries(): readonly RouteEntry[] {
    return this.routes;
  }

  kvKeys(): string[] {
    return [...this.kv.keys()];
  }

  opNames(): string[] {
    return [...this.ops.keys()];
  }
}

/**
 * Build the WAVE-1 registry (§3.1 initial classification + §3.5 wave-1 route
 * wiring). ONE builder — the server wires THIS map and the tests assert
 * against THIS map (the PR-#334 dead-code lesson: registry↔wiring identity).
 */
export function buildWriteDomainRegistry(opts: { machineId: string | null }): WriteDomainRegistry {
  const reg = new WriteDomainRegistry();

  // ── Store seam: StateManager ops (§3.1 table) ──────────────────────────
  // Today's `sessionScoped` carve-out generalizes into the session-scoped rule.
  reg.add({ kind: 'op', op: 'saveSession', domain: 'session-scoped' });
  reg.add({ kind: 'op', op: 'removeSession', domain: 'session-scoped' });
  // Genuinely cluster-shared, single-writer = lease holder (byte-identical to today).
  reg.add({ kind: 'op', op: 'saveJobState', domain: 'cluster-shared' });
  reg.add({ kind: 'op', op: 'appendEvent', domain: 'cluster-shared' });
  // Conversations v3 §7.2: shared graph/header/erasure writes require the
  // admitted writer at the store seam as well as the HTTP boundary.
  for (const op of ['conversationGraph.append', 'conversationGraph.certify', 'conversationGraph.header', 'conversationGraph.erase']) {
    reg.add({ kind: 'op', op, domain: 'cluster-shared' });
  }
  for (const pathPrefix of ['/conversation-graph/changes', '/conversation-graph/forget', '/conversation-graph/decisions', '/mobile/conversation-graph/changes', '/mobile/conversation-graph/forget', '/mobile/conversation-graph/decisions']) {
    reg.add({ kind: 'route', method: 'POST', pathPrefix, domain: 'cluster-shared' });
  }
  // kv `set`/`delete` default cluster-shared for unclassified keys (I8) — no
  // op-level entry needed; exact-key entries below override per key.

  // ── First kv entry: SessionBuildContextStore re-keyed per machine (§3.3) ──
  // Convergence: per-machine key ⇒ single writer per file by construction;
  // git-sync carries peers' copies inertly. The LEGACY shared key
  // `session-build-context` is deliberately NOT classified — it stays
  // cluster-shared (I8) and self-drains (6h max age) + one-time lease-holder
  // cleanup.
  reg.add({
    kind: 'kv',
    key: sessionBuildContextKeyFor(opts.machineId),
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'per-machine-path',
      note: 'machine id embedded in the kv key — single writer per file; peers’ copies ride git-sync inertly',
    },
  });
  if (opts.machineId) reg.add({
    kind: 'kv',
    key: waitingRestartKey(opts.machineId),
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'per-machine-path',
      note: 'Only the machine that received the direct restart reads or writes its pending requests.',
    },
  });
  // ── Route seam, wave 1: the P2-6 family (§3.5) ─────────────────────────
  // Both families are machine-local ⇒ admit everywhere — the user-visible
  // P2-6 fix. Stories per §3.1 + frontloaded decision §9.3.
  const evolutionStory: ConvergenceStory = {
    logical: 'ws2x-replicated',
    onSharedGitSyncedPath: true,
    fileLevel: 'git-sync-excluded',
    note: 'WS2.5 replication covers state/evolution/action-queue.json ONLY and is dark on the fleet (the fleet’s logical story today is honestly “none yet”); file-level arm shipped in FileClassifier sync exclusions (wave-1 build item)',
  };
  const attentionStory: ConvergenceStory = {
    logical: 'pool-scope-read-merge',
    onSharedGitSyncedPath: true,
    fileLevel: 'git-sync-excluded',
    note: 'pool-scope GET merge + WS4.1 durable remote-ack; file-level arm shipped in FileClassifier sync exclusions (wave-1 build item)',
  };
  // ── Duplicate-session stand-down routes (duplicate-session-standdown.md) ──
  // The registry an entry lives in muzzles a PROCESS on this machine's disk
  // (machine-local-justification: hardware-bound-resource, spec §Multi-machine
  // posture). Both axes of the convergence story: LOGICALLY the entries mirror
  // the replicated ownership records with the cadence re-verify as the declared
  // agreement invariant (one-tick bounded staleness + hysteresis) and the pool
  // question is answered by the proxied-on-read GET /standdown?scope=pool;
  // FILE-LEVEL, state/standdown.json + the marker live under state/ which
  // git-sync excludes, so no shared-path collision exists by construction.
  const standDownStory: ConvergenceStory = {
    logical: 'pool-scope-read-merge',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'entries muzzle a local PROCESS (hardware-bound); authority lives in the replicated ownership records, mirrored with bounded staleness by the cadence re-verify; pool view is GET /standdown?scope=pool',
  };
  // POST /standdown/evaluate — the hook's authoritative verdict + audit row for
  // a session running ON THIS machine (a peer's session can never be listed here).
  // "Bring it back here" (app-conversations-in-the-pool §2.2): the lease holder's CAS, journaled to every
  // machine. Shared, as /pool/transfer is by default.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/pool/bring-back', domain: 'cluster-shared' });
  // Renaming a Telegram topic: the name row is replicated (TelegramTopicNameReplication) and Telegram takes it only
  // from the leading machine; the route itself answers 409 with that machine elsewhere.
  reg.add({ kind: 'route', method: 'PATCH', pathPrefix: '/telegram/topics/', domain: 'cluster-shared' });
  // Instar Documents (instar-document-viewer §5.1): machine-signed rows replicated by version-vector pull.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/docs', domain: 'cluster-shared' });
  // The trust journey's account path (docs/specs/trust-journey.md decision 5): requests, acceptances and
  // withdrawals are TrustJourneyStore records replicated through the coherence journal to every machine.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/trust/requests', domain: 'cluster-shared' });
  // agent-work-cards-default §5: the agent withdraws an unanswered request it raised (the same replicated trust store).
  reg.add({ kind: 'route', method: 'DELETE', pathPrefix: '/trust/requests/', domain: 'cluster-shared' });
  // One approved task step: the lease holder records the assignment and the result in the same replicated store.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/trust/task-step', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/trust/acceptance/', domain: 'cluster-shared' });
  // bound-board-policy-approval: the server-built card asking the owner to start exactly the waiting agent cards is a
  // request in the same replicated TrustJourneyStore, so it is shared like /trust/requests.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/trust/board-policy-bound', domain: 'cluster-shared' });
  // Description route: closing a description readback result writes a closure record into the same replicated
  // TrustJourneyStore on the lease holder (another machine forwards it there once), so it is shared too.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/github/pr-description/readback/', domain: 'cluster-shared' });
  // The description route spec, section 6: a raw-edit report and a canary outcome are records in the same replicated TrustJourneyStore,
  // written on the lease holder (a raw-edit report from another machine is forwarded there once), so they are shared.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/github/pr-description/raw-edit-record', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/github/pr-description/canary/', domain: 'cluster-shared' });
  // Section 3, a server-carried split: the parts and each part's card are records in the same replicated TrustJourneyStore,
  // written only on the lease holder (a non-holder answers 409), so the split is shared too.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/github/pr-description/split', domain: 'cluster-shared' });
  // Approving from the Instar app (docs/specs/app-trust-approval.md): device acceptances, device approvals,
  // consumptions and outcomes are the same TrustJourneyStore records, decided only on the serving-lease holder.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/mobile/trust/', domain: 'cluster-shared' });

  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/standdown/', domain: 'machine-local', story: standDownStory });

  // Desktop grants exist only in the target process. A restart destroys every
  // grant and its keys; the redacted audit is written to this machine's logs.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/desktop/requests', domain: 'machine-local', story: {
    logical: 'ephemeral-rebuildable',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'requests, tickets and grants are process-local and never restored; only a redacted local audit survives',
  } });
  // Linux browser install: sets this machine's own flag and installs on this machine.
  // Machine self-maintenance enrolment offer (CMT-1200): the offer and the enrolment record
  // live in ~/.instar/host-maintenance on THIS machine; a peer offers for its own machine.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/machine-maintenance/enrol/offer', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'writes ~/.instar/host-maintenance/enrol-offers.json for this physical machine; outside the agent home, never git-synced',
  } });
  // Restart now offer (CMT-1199): the card's nonce lives in ~/.instar/host-maintenance on THIS machine.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/machine-maintenance/restart-now/offer', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'writes ~/.instar/host-maintenance/restart-now.<agent>.json for this physical machine; outside the agent home, never git-synced',
  } });
  // The owner's yes to restarts by itself, and taking it back: records in ~/.instar/host-maintenance on THIS machine.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/machine-maintenance/by-itself/', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'writes ~/.instar/host-maintenance/restart-grant.json or restart-withdrawn.json for this physical machine; outside the agent home, never git-synced',
  } });
  // Off (Part F, CMT-1203): removes this machine's enrolment record and its reboot rule.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/machine-maintenance/remove', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'moves ~/.instar/host-maintenance/enrolment.json aside and removes /etc/sudoers.d/instar-reboot on this physical machine; outside the agent home, never git-synced',
  } });
  // Machine care from the owner's phone (Part F, CMT-1203): Skip, Undo, window for THIS machine; restart only sends a card.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/mobile/machine-care/', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'writes ~/.instar/host-maintenance/controls.json for this physical machine (refuses any other machine id); outside the agent home, never git-synced',
  } });
  // Operator controls (Part F, CMT-1203): Skip once and Change window for THIS machine.
  for (const control of ['/machine-maintenance/remote-control', '/machine-maintenance/skip', '/machine-maintenance/unskip', '/machine-maintenance/window']) {
    reg.add({ kind: 'route', method: 'POST', pathPrefix: control, domain: 'machine-local', story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      fileLevel: 'git-sync-excluded',
      note: 'writes ~/.instar/host-maintenance/controls.json for this physical machine; outside the agent home, never git-synced',
    } });
  }
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/browser/linux/install', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'writes state/xdrive/ for the packages on this machine; a peer answers for its own machine',
  } });
  // Console composer attachments: the file must sit on the disk of the machine
  // running the session, which reads it by path. Never converges across machines.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/sessions/:name/attachments', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'saved under the gitignored per-agent <stateDir>/state/dashboard-uploads/ for a session running on this machine; 30-day retention; another machine\'s session is refused',
  } });
  // Locked-screen setting and Disable: each Mac owns its own setting and helper
  // marker; the front relays the change to the target over the mesh, never replicates it.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/desktop/locked/', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'writes this Mac\'s own locked-screen settings and helper marker; a peer\'s setting is changed by relaying to that Mac, never by syncing files',
  } });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/desktop/activate-config', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'activation requests a supervised restart on this host; no grant or shared state is written',
  } });
  // Memory-privacy owner fix link: spends a process-local token and points THIS
  // machine's sessions.claudePath at a Claude binary measured on this machine.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/memory-privacy/fix/', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'the link token lives only in this process; the repair writes sessions.claudePath in .instar/config.json (sync-excluded in FileClassifier), a path to a binary on this machine\'s disk',
  } });

  // a2a-required-acknowledgment D4: closes a watch on the machine whose session has the
  // message. A standby forwards the receipt to the relay holder over the mesh, so this
  // must admit on every machine; the sender's health read merges across the pool.
  // Topic history import (docs/specs/topic-history-import.md): restores a recovery file
  // into THIS machine's topic-memory store; each machine imports its own copy, and boot
  // re-applies the sealed batches. Batches live under the gitignored <stateDir>/state/.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/topic/import', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'rows land in this machine\'s topic-memory.db and sealed batches under the gitignored <stateDir>/state/topic-history-imports/; each machine runs its own import; boot and /topic/rebuild re-apply the batches',
  } });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/threadline/ack', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'watch and pending rows live in this machine\'s delivery-tracker database; visible pool-wide through the merged ?scope=pool peer-health read',
  } });

  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/threadline/report-texts/read', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'reads this machine\'s <stateDir>/state/machine-local/report-texts/ after the PIN and changes nothing; POST only because the PIN travels in the body',
  } });

  // memory-privacy-agent-places §5: a session in another agent's place replies on the machine
  // that runs it (the one holding its mps_ token). It binds the thread to that live session and
  // hands the text to relay-send, which keeps its own write-domain story.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/threadline/session-reply', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'the session token map and the thread-to-session binding are this machine\'s; the send itself goes through relay-send',
  } });

  // owner-approved-action-stdio-transport (SEC-018c): the internal apply-once route the stdio
  // delete funnels through after the device-signed owner approval. It deletes a thread from THIS
  // machine's ConversationStore + ThreadResumeMap; the deletion executes on the machine holding
  // the thread and is not relay-hosted or git-synced.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/threadline/approved-delete', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'deletes a thread from this machine\'s ConversationStore ({stateDir}/threadline/conversations.json — git-sync-excluded per FileClassifier, not relay-hosted) and its ThreadResumeMap binding; the owner-approval gate is device-signed and the mutation is apply-once on the machine holding the thread',
  } });

  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/evolution/', domain: 'machine-local', story: evolutionStory });

  // POST /hooks/native-events (docs/specs/native-hook-events.md): a Claude Code
  // process reports to the server on the SAME host over loopback
  // (machine-local-justification: hardware-bound-resource). The stored events
  // are per-session telemetry, rebuildable and git-ignored; nothing replicates.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/hooks/native-events',
    domain: 'machine-local',
    story: {
      logical: 'ephemeral-rebuildable',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'per-session hook telemetry under .instar/hook-events/ + subagent-tracking/, git-ignored by the native-hook-events migration; loopback-only route',
    },
  });

  // POST /hooks/post-compact (context-budget-layered-summaries §9.1, §14): the
  // PostCompact hook reports from the session's own machine over loopback; the
  // scrubbed summary lands under that machine's .instar/state/context-layers/,
  // which is git-ignored. Observability only in Phase 0; nothing replicates.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/hooks/post-compact',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'per-topic PostCompact records under .instar/state/context-layers/<topic>/post-compact/, git-ignored; written by the machine hosting the session',
    },
  });

  // POST /context-budget/codex-seed and /ack (context-budget-layered-summaries §9.6,
  // Phase 1 S17): the Codex next-prompt seed. The per-prompt hook calls its own
  // machine's server over loopback; the offer restages the topic's standing packet
  // and the ack writes the seeded marker, both under that machine's git-ignored
  // .instar/state/context-layers/. The session and its rollout live on that machine.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/context-budget/codex-seed',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'staged standing packets under .instar/state/context-layers/_standing/ and seeded markers under _seeded/, git-ignored; written by the machine hosting the Codex session',
    },
  });

  // POST /agent-identity/reload — the a2a-single-agent-identity §1.2 reload lever: re-reads
  // THIS machine's own identity file, rebuilds THIS process's relay client, appends one row
  // to this machine's key-free audit log. Local effect only; carries no key; installs
  // nothing. The identity itself is `unified` (one keypair, replicated by the sealed
  // handover + adoption and verified equal by the §2 detector every 5 min); the pool read of
  // the audit is GET /agent-identity/audit?scope=pool.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/agent-identity/',
    domain: 'machine-local',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: false,
      fileLevel: 'git-sync-excluded',
      note: 'the lever acts on the key COPY on this disk and this process\'s relay connection (physical-credential-locality); the identity is unified by adoption + the every-5-min coherence detector; audit rows merge at GET /agent-identity/audit?scope=pool',
    },
  });

  // POST /memory-picker/session-context — the Jev memory picker
  // (jev-memory-picker spec). Writes ONLY this machine's research rows
  // (logs/jev-memory-picker.jsonl); each machine ranks its own Claude Code
  // memory index for its own sessions by design.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/memory-picker/',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      fileLevel: 'git-sync-excluded',
      note: 'signal-only research rows about THIS machine\'s session starts; nothing consumes them on any decision path, so no cross-machine convergence is needed',
    },
  });
  reg.add({ kind: 'route', method: 'PATCH', pathPrefix: '/evolution/', domain: 'machine-local', story: evolutionStory });

  // PUT /projects/:id/alignment-anchor updates the shared project registry on the coordinator.
  reg.add({ kind: 'route', method: 'PUT', pathPrefix: '/projects/', domain: 'cluster-shared' });

  // POST /chief-of-staff/* — the Chief of Staff owner routes (docs/specs/chief-of-staff-topic.md §4/§5):
  // check-in, project bind, Unpark/Confirm-done taps, the one-shot triage view. Each writes a record to
  // THIS machine's own chief-of-staff journal stream (origin = this machine, single writer), which
  // journal sync replicates to every peer; every reader folds the union. The triage view id is holder
  // bookkeeping (a standby that answers mints its own view; harmless, see the PR 5 artifact).
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/chief-of-staff/',
    domain: 'machine-local',
    story: {
      logical: 'ws2x-replicated',
      onSharedGitSyncedPath: false,
      note: 'per-origin coherence-journal stream (chief-of-staff-record kind), replicated by journal sync and folded from the union on every machine; dev-gated, dark on the fleet',
    },
  });

  // POST /work-board/* and POST /mobile/work-board/* — the Work Board (docs/specs/work-board-asks.md §4/§7):
  // card create, records (edit / waiting-on / evidence / claimed-done), the owner's taps and settings.
  // Each writes an immutable record to THIS machine's own work-card journal stream, which journal sync
  // replicates to every peer; every reader folds the union.
  for (const pathPrefix of ['/work-board/', '/mobile/work-board/']) {
    reg.add({
      kind: 'route',
      method: 'POST',
      pathPrefix,
      domain: 'machine-local',
      story: {
        logical: 'ws2x-replicated',
        onSharedGitSyncedPath: false,
        note: 'per-origin coherence-journal stream (work-card-record kind), replicated by journal sync and folded from the union on every machine; dev-gated, dark on the fleet',
      },
    });
  }

  // Project apps (docs/specs/project-apps.md §5): offers, owner answers and pin acts are journal
  // records of the `project-app-record` kind, replicated to every peer and folded from the union.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/work/projects/',
    domain: 'machine-local',
    story: {
      logical: 'ws2x-replicated',
      onSharedGitSyncedPath: false,
      note: 'per-origin coherence-journal streams (project-app-record kind for the project apps; chief-of-staff-record kind for POST /work/projects/check, docs/specs/work-door-project-rows.md §3.2; project-momentum-record kind for POST /work/projects/:key/momentum/{nodes,waits}, docs/specs/project-momentum-registry-additions.md §7), replicated by journal sync and folded from the union on every machine; dev-gated, dark on the fleet',
    },
  });

  // The owner's project actions from the phone (docs/specs/work-door-project-rows.md §3.2–3.5): check requests, pauses,
  // item checks and Finish are chief-of-staff-record journal records, replicated to every peer and folded from the union.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/mobile/work/projects/',
    domain: 'machine-local',
    story: {
      logical: 'ws2x-replicated',
      onSharedGitSyncedPath: false,
      note: 'per-origin coherence-journal stream (chief-of-staff-record kind), replicated by journal sync and folded from the union on every machine; follows the Chief of Staff gate',
    },
  });

  // Project apps part 2 (docs/specs/project-apps-sandbox.md §3.2, §5): creating a custom app, its source
  // revisions, its data and summary writes are journal records (`project-app-record` and the encrypted
  // `project-app-blob` kind), written on the lease holder only and folded from the union on every machine.
  // The per-machine key file and the ciphertext disk store under state/ are caches of what the kinds hold
  // (keys are fetched from the holder, never synced); the frame ticket is in-memory physical-credential-locality.
  for (const method of ['POST', 'PUT'] as const) {
    reg.add({
      kind: 'route',
      method,
      pathPrefix: '/project-apps',
      domain: 'machine-local',
      story: {
        logical: 'ws2x-replicated',
        onSharedGitSyncedPath: false,
        note: 'per-origin coherence-journal streams (project-app-record + project-app-blob kinds), lease-holder-only writes, replicated by journal sync; dev-gated, dark on the fleet',
      },
    });
  }

  // POST /topic-profile/new-topic-default — the "default for new
  // topics" record (docs/specs/dashboard-door-model-controls.md §3.2/§7).
  // Machine-local in v1 by declared posture: migrating-to-unified, tracked in
  // issue #2085 (expires 2027-03-25); the surface reports replication:"local-only".
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/topic-profile/new-topic-default',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      fileLevel: 'git-sync-excluded',
      note: 'state/new-topic-default-profile.json is read only by THIS machine, for sessions made in the dashboard or app and topics a person makes in Telegram; each machine keeps its own default until the replicated record (#2085) lands',
    },
  });

  // ── Jobs-as-agent.md mutation surface (dashboard Phase 4) ────────────────
  // A job DEFINITION is a markdown file under `.instar/jobs/`, which GitSync
  // treats as content that should sync between machines (GitSync.ts: "should
  // sync (jobs, identity docs, durable registries)"). The same file is therefore
  // visible on every machine and two machines editing one job would collide —
  // cluster-shared, single-writer = lease holder, matching the existing
  // `saveJobState` op classification.
  //
  // NOTE the distinction that makes this non-obvious: `isJobLocal()` /
  // `runsOnThisMachine` describe which machine EXECUTES a job. That is execution
  // locality, not definition locality. The definition is shared even when
  // execution is not, so per-machine execution does NOT make these writes
  // machine-local.
  // A remote switch updates the same shared job definition as a local PATCH. Runs still go to the selected scheduler.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/:slug/remote-action', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/:slug/save', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/:slug/disable', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/:slug/enable', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/:slug/override', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/:slug/unfork', domain: 'cluster-shared' });
  // CMT-1610: releasing a script-route supervision hold writes the scheduler's
  // supervision ledger. Only the serving scheduler answers (a read-only standby
  // gets 409), so the lease holder is its single writer.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/:slug/supervision-hold/release', domain: 'cluster-shared' });
  // Reset only this host's verification generation. Job definitions and overrides are unchanged.
  reg.add({
    kind: 'route', method: 'DELETE', pathPrefix: '/jobs/:slug/job-mode-check',
    domain: 'machine-local',
    story: {
      logical: 'ephemeral-rebuildable', onSharedGitSyncedPath: true, fileLevel: 'git-sync-excluded',
      note: 'The next launch checks this machine’s binary and login again. FileClassifier excludes .instar/state/job-mode-checks/.',
    },
  });
  // Portable export consent and bundle replay accounting belong to the source
  // machine, which may be a standby. Their state is excluded from git-sync.
  const portableSourceStory: ConvergenceStory = {
    logical: 'per-machine-path', onSharedGitSyncedPath: true, fileLevel: 'git-sync-excluded',
    note: 'exact-root export approval and nonce ledger stay on the source machine',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/portable-bundle', domain: 'machine-local', story: portableSourceStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/portable/export/', domain: 'machine-local', story: portableSourceStory });
  // Import approval, rollback and rearm may change the runnable job manifest.
  // The serving lease holder is their single writer.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/portable/import/', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/portable/rollback', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/jobs/portable/rearm', domain: 'cluster-shared' });
  // Secure A2A verified pairing (docs/specs/secure-a2a-verified-pairing.md §3.2): starting a
  // pairing writes the trust profile and the pending-words store. It only does anything on
  // the machine that holds the Threadline relay identity (it answers 503 elsewhere), and the
  // verified result replicates separately (ThreadlinePairingReplicatedStore). Classified
  // cluster-shared (single writer = the lease holder): the conservative default, with no
  // machine-local convergence claim to defend.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/threadline/pairing/:peerFp/start', domain: 'cluster-shared' });
  // Pairing by invite (docs/specs/a2a-pairing-invite-link.md): the invite routes write the
  // invite store and the trust profile, only on the machine holding the relay identity (503
  // elsewhere); the verified result replicates through the same pairing replication. Same
  // conservative classification as /start.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/threadline/pairing/invites', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'DELETE', pathPrefix: '/threadline/pairing/invites', domain: 'cluster-shared' });
  // Dismissing a restart notice writes the invite-marker store on the relay-holding machine; same
  // conservative classification as the invite routes.
  reg.add({ kind: 'route', method: 'DELETE', pathPrefix: '/threadline/pairing/restart-notices', domain: 'cluster-shared' });
  // Switching pairing on (docs/specs/threadline-enable-without-restart.md): writes
  // threadline.relayEnabled + threadline.verifiedPairing.enabled into this machine's
  // config and raises its own supervised-restart flag. Both targets are per-machine
  // paths, so machine-local is arguable — but the route already carries an
  // `unavailable-here` state for the machine that does not hold the relay identity,
  // exactly like /start and the invite routes above, and the documented flow routes
  // the operation to the relay holder rather than enabling a standby in place. So it
  // takes the same conservative cluster-shared classification as its siblings, with
  // no machine-local convergence claim to defend. If the owner of this feature
  // intends a standby to be able to switch itself on, this becomes machine-local
  // with a per-machine-path story on both axes (I9) — a deliberate change, not this
  // ratchet repair.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/threadline/pairing/enable', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/attention', domain: 'machine-local', story: attentionStory });
  reg.add({ kind: 'route', method: 'PATCH', pathPrefix: '/attention', domain: 'machine-local', story: attentionStory });
  const subscriptionReloginStory: ConvergenceStory = {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'repair authority is bound to a physical config home, browser profile, tmux pane, and host browser seat; durable rows live only under the machine-local state exclusion and never replicate',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/subscription-relogin/', domain: 'machine-local', story: subscriptionReloginStory });
  const identityRecoveryStory: ConvergenceStory = {
    logical: 'pool-scope-read-merge',
    onSharedGitSyncedPath: true,
    fileLevel: 'git-sync-excluded',
    note: 'identity recovery mutates this machine\'s protected projection/quarantine/rotation journals under the git-sync-excluded .instar state jail; signed propagation receipts and the pool read surface expose peer convergence without granting a second local writer',
  };
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/identity-recovery/',
    domain: 'machine-local',
    story: identityRecoveryStory,
  });
  const windowLifecycleStory: ConvergenceStory = {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'Window-28 lifecycle authority is deliberately local to the Echo build-lane executor; its ledger, enforcement state, evidence registries, and signed audit artifacts live below the machine-local stateDir and are never a shared git write surface',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/window-lifecycle', domain: 'machine-local', story: windowLifecycleStory });
  const windowRunLivenessStory: ConvergenceStory = {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'W32 liveness, cadence, work receipts, recovery authority, and preparation continuation bind to one executor on this machine; their durable stores live below the machine-local stateDir and never replicate or accept a second writer',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/window-run-liveness', domain: 'machine-local', story: windowRunLivenessStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/autonomous/preparation/', domain: 'machine-local', story: windowRunLivenessStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/autonomous/:topic/condition', domain: 'machine-local', story: {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    fileLevel: 'git-sync-excluded',
    note: 'the goal of a run belongs to the run record and the run file of the machine that runs it; both live below the machine-local stateDir and have no second writer',
  } });
  const classReviewStory: ConvergenceStory = {
    logical: 'ws2x-replicated',
    onSharedGitSyncedPath: true,
    fileLevel: 'git-sync-excluded',
    note: 'class-review rows live in a machine-local SQLite/WAL store under the .instar sync exclusion; own-origin shells/outcomes converge through the class-review-record replicated store and remote terminal state remains advisory',
  };
  reg.add({ kind: 'route', method: 'DELETE', pathPrefix: '/preferences/', domain: 'machine-local', story: {
    logical: 'ws2x-replicated', onSharedGitSyncedPath: true, fileLevel: 'git-sync-excluded',
    note: 'The local preference file retains the withdrawal. The preference journal carries the delete where enabled. Matching local actions close through the evolution manager.',
  } });
  const failureCalloutStory: ConvergenceStory = {
    logical: 'ws2x-replicated', onSharedGitSyncedPath: true, fileLevel: 'git-sync-excluded',
    note: 'Correction analysis also writes the local ledger and journal-backed learned preferences; it retains its existing writer. Failure-case context and immutable episodes extend correction-ledger.db; failure-callout-chunk journal snapshots replicate through the existing peer streams. Pool summaries omit forensic detail; complete replica detail is marked stale and read-only. CAS mutations remain on the origin writer.',
  };
  for (const method of ['PATCH', 'POST'] as const) {
    reg.add({ kind: 'route', method, pathPrefix: '/corrections/', domain: 'machine-local', story: failureCalloutStory });
  }
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/class-reviews/', domain: 'machine-local', story: classReviewStory });
  reg.add({ kind: 'route', method: 'PATCH', pathPrefix: '/class-reviews/', domain: 'machine-local', story: classReviewStory });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/completion-claim/observe',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'completion evidence belongs to the executing machine/session; the route writes bounded audit/counter state under the .instar sync exclusion and pool reads proxy scrubbed observations without merging write authority',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/internal/stop-gate/reset-breaker',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'the breaker describes this host physical provider route and lives in the machine-local StopGateDb under the git-sync-excluded .instar state jail',
    },
  });
  // POST /internal/lifeline-proof — this machine's lifeline proving to this
  // machine's server that it sends the ingress secret
  // (docs/specs/telegram-internal-route-lifeline-secret.md). A standby's
  // lifeline must be able to prove itself to its own server, so the write is
  // admitted on every machine.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/internal/lifeline-proof',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'the guard evidence (armed / graduated / counters) describes this disk\'s lifeline-to-server loopback hop and its own secret; it lives under the key-material prefix state/lifeline-ingress-secret*, which is gitignored, backup-excluded and never served',
    },
  });
  // Legacy repair settles only the inbound row held on THIS machine. Normal
  // replies carry a replicated marker; this route audits an exact historical
  // reply and closes the local row without replaying the inbound.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/telegram/reconcile-stuck-ledger',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'the ingress ledger and reconciliation audit live below this machine\'s git-sync-excluded stateDir; an owner reply is checked through pooled history before the local row is settled',
    },
  });
  // POST /mcp/threadline — this machine's own sessions calling this machine's
  // Threadline MCP tools over loopback (docs/specs/threadline-mcp-local-http.md).
  // A standby's sessions are served by their own server, so it is admitted on
  // every machine; its credential is this disk's local secret
  // (state/local-mcp-secret, key material: gitignored, backup-excluded, never served).
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/mcp/threadline',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'a loopback call from a session to the server on the same host; the route writes no state of its own (tool calls go through the same loopback routes and admission as the stdio helper), and its secret lives under the key-material prefix state/local-mcp-secret',
    },
  });
  // Promotion writes the coherence-critical, git-synced session-pool stage.
  // Keep it behind the cluster lease holder; a standby must never create a
  // competing rollout history even when its local signed evidence is green.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/session-pool/promote',
    domain: 'cluster-shared',
  });
  // Each machine earns its own rebalance proof, so a standby must be able to run it.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/session-pool/rebalance-proof',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'the proof result is this machine\'s own signed store; the one conversation it moves goes through the fenced ownership CAS, which is the shared write',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/ecosystem-ideas/',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'the routes answer 409 naming the holder on any machine not holding the serving lease, and ledger writes are epoch-fenced; events then replicate as the ecosystemIdeas store (docs/specs/ecosystem-idea-pipeline.md)',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/app/session-reply',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'the route accepts only a conversation THIS machine owns and holds a bind-app binding for (409 not-owner otherwise), then appends the agent reply to the machine-local app conversation store, which replicates through the appConversations kind; no git-synced store is mutated',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/mobile/team/',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'step 2a of team-roles-and-access: one machine only, a second machine is refused at the join, so the signed access log is this machine\'s; replication is step 2b.',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/team/proposals',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'a request waits on the machine the owner reads it on; it grants nothing, and step 2 keeps team access to one machine for now.',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/team/people/',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'the agent lowering a person writes a machine-signed row to this machine\'s access log; same one-machine story as /mobile/team/.',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/mobile/media/',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'a phone uploads to the machine holding its device record (mobile-device-keys §4); staged chunks and blobs live under this machine\'s state dir, and only the resulting events replicate, through the appConversations kind; no git-synced store is mutated',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/slack/session-reply',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'the route accepts only a ConversationRegistry row whose origin is this machine, then emits through this machine\'s physical Slack adapter credentials; replicated or foreign-origin rows are refused and no git-synced store is mutated',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/continuation/',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'continuation ledgers bind to one local Codex session and Stop hook under the project stateDir; .instar/continuation is explicitly excluded from git sync so another machine never adopts or actuates them',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/playwright-profiles/seat/acquire',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'the lease protects browser cookies/user-data physically resident on this host; ~/.instar/state is outside every agent project and git sync',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/playwright-profiles/seat/release',
    domain: 'machine-local',
    story: {
      logical: 'per-machine-path',
      onSharedGitSyncedPath: false,
      note: 'ownership-checked release mutates the same host-wide browser-seat lease outside project git sync',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/playwright-profiles/provision',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'the PIN-scoped operation materializes browser cookies/user-data and the profile registry under this agent home; both are physical machine-local identity state excluded from project git sync, and peers may observe but never replay the provisioning write',
    },
  });
  // PATCH /playwright-profiles/:id (spec windows-signin-repair: one profile's Windows Chrome folder)
  // and PATCH /playwright-profiles/:id/accounts both rewrite this machine's profile registry.
  reg.add({
    kind: 'route',
    method: 'PATCH',
    pathPrefix: '/playwright-profiles/',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'edits one row of this machine\'s profile registry (a Windows folder, or an account entry) (state/playwright-profiles.json, excluded from project git sync); a Windows Chrome folder exists on one machine only, so peers never replay the write',
    },
  });

  // Agent-held Google passkeys (spec agent-held-google-passkey §3.4): the revert
  // lever rewrites ONE account row in this machine's Playwright profile registry
  // (loginMethod back to priorLoginMethod, passkey binding dropped). A passkey cell
  // is (account × machine), so the write is machine-local by design (§12, FD2) and
  // a peer reverts its own cell through its own route or a passkey-cell mandate.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/revert-method',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'the PIN-gated revert rewrites this machine\'s profile registry (state/playwright-profiles.json, excluded from project git sync); a passkey cell is per machine, so peers never replay the write — they revert their own cell',
    },
  });

  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/grant',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'writes a grant row into this machine\'s state/passkey-grants.json (or signs a mandate for a PEER, which writes on the peer); a passkey cell is per machine, so peers never replay the write',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/revoke',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'flips this machine\'s grant rows to revoked, raises the local revoke high-water mark under secrets/passkeys/, and drops the local binding/credential; per-machine authority, never replayed by peers',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/issuer-add',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'adds a machine id to this machine\'s state/passkey-issuers.json (the receiver\'s own expected-issuer set); each machine confirms its own issuers with a locally entered PIN',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/issuer-remove',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'removes a machine id from this machine\'s state/passkey-issuers.json; per-machine authority',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/outbox/tick',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'one re-delivery pass over this machine\'s own state/passkey-revoke-outbox.json (attempt counters, next-attempt times); each issuing machine owns its outbox, peers never replay it',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/cell-action',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'the mandate receiver applies a VERIFIED op to this machine\'s own grant/issuer/nonce files; the signature binds the op to THIS targetMachineId, so no other machine can replay it',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/pool-state/tick',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'one pool read pass: this machine queries its peers and rewrites its own state/passkey-pool-lastknown.json memo cache; peer rows are read, never written back',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/exclude-peer',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'adds a peer to THIS machine\'s own state/passkey-peer-exclusions.json (its pool checks treat that peer like peer-offline); per-machine authority, the dashboard sends the op to each machine',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/include-peer',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'removes a peer from THIS machine\'s own state/passkey-peer-exclusions.json; per-machine authority',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/health/outcome',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'records one proof outcome into THIS machine\'s own state/passkey-health.json (a LOCAL cell only) and appends the transition to logs/passkey-health.jsonl; health is per machine, peers only READ it through the pool state',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/health/digest/refresh',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'one digest pass: advances this machine\'s own health clocks and writes its own state/passkey-health-digest.json ledger; the attention item is keyed pool-wide and coalesced by key, and only the lease holder narrates peers',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/attest-google-removed',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'sets the Google-side state of THIS machine\'s own cell record to operator-attested (state/passkey-health.json); the signed mandate form is bound to the target machine like every passkey-cell op',
    },
  });
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/passkeys/prove',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'runs the cold proof of THIS machine\'s own cell in its own proof-only browser profile (secrets/passkeys/profiles/<key>-proof) and writes only local files: the attempt row + any risk/throttle pause (state/passkey-attempts.json) and the outcome (state/passkey-health.json); peers read those through the pool state. A peer target answers 501 on this build (it travels as a signed passkey-cell op later)',
    },
  });

  // Apprenticeship instance transitions mutate durable program state. Keep
  // those writes on the cluster-shared/single-writer side so two machines can
  // never fork rung or lifecycle history. Read-only POST previews currently
  // share this path family; admission remains dry-run until the wave-2 latch.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/apprenticeship/instances/',
    domain: 'cluster-shared',
  });

  // Pending enrollment records + raw login panes belong to the machine driving
  // the login. Pool-scope pending-logins merges the logical view across peers;
  // the backing stateDir file remains inside the git-sync-excluded .instar jail.
  const enrollmentStory: ConvergenceStory = {
    logical: 'pool-scope-read-merge',
    onSharedGitSyncedPath: true,
    fileLevel: 'git-sync-excluded',
    note: 'GET /subscription-pool/pending-logins?scope=pool merges owning-machine records; pending-logins.json and its raw tmux pane remain target-local under the .instar git-sync exclusion',
  };
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/subscription-pool/enroll/',
    domain: 'machine-local', story: enrollmentStory,
  });
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/subscription-pool/:id/repair-email',
    domain: 'machine-local', story: enrollmentStory,
  });

  // ── Antigravity (agy) subscription surfaces (antigravity-subscription spec §10) ──
  // Every one of these must stay admissible on a STANDBY: the elected quota
  // reader can be any machine (another takes over when the newest read is over
  // 60 minutes old), and a credit-verification run places a hold on EVERY
  // machine that holds a copy of the account, standby included.
  // The wall-notice route is registered too: the peer pull it starts persists
  // (peer readings and the reserve merge). Per-session gate reservations are
  // not an HTTP route.
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/subscription-pool/antigravity/quota/read',
    domain: 'machine-local',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'writes lastQuota onto THIS machine’s own agy account rows in its subscription-pool authority store (.instar/state, git-sync excluded); peers converge by the 10-minute peer-readings pull, newest reading per account wins',
    },
  });
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/subscription-pool/antigravity/quota/wall-notice',
    domain: 'machine-local',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'starts the same peer pull the 10-minute timer runs on every machine; that pull persists peer readings onto THIS machine’s own agy rows and merges peer reserve records through agyReserveStore.mergePeer (newest generation wins, a tie keeps the stricter reserve); state under .instar/state, git-sync excluded',
    },
  });
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/subscription-pool/antigravity/reserve',
    domain: 'machine-local',
    story: {
      logical: 'ws2x-replicated',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'D66/D114: the agent-wide reserve is a generation-stamped record emitted on the antigravity-settings-record replicated store; state/antigravity-reserve.json is only this machine’s materialized view (git-sync excluded). Newest generation wins; a same-generation conflict keeps the stricter reserve, so any machine may set it',
    },
  });
  const agyCreditHoldStory: ConvergenceStory = {
    logical: 'per-machine-path',
    onSharedGitSyncedPath: false,
    note: 'D122: the hold is written into THIS machine’s own copy of the account (credit-verification-hold.json in its login home under ~/.instar/accounts, outside the agent repo) under the requesting run’s hold id; it never converges — it expires within 30 minutes and release by the same id is idempotent',
  };
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/subscription-pool/antigravity/credit-verification/hold',
    domain: 'machine-local', story: agyCreditHoldStory,
  });
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/subscription-pool/antigravity/credit-verification/release',
    domain: 'machine-local', story: agyCreditHoldStory,
  });
  // A9/P11: the internal Gemini key's tier verification is ONE agent-wide record
  // that replicates with the key; the daily read runs only on the lease holder
  // and every other machine takes the replicated record. The on-demand repair
  // re-check writes that same record, so it keeps the single writer.
  reg.add({
    kind: 'route', method: 'POST', pathPrefix: '/internal-gemini/verify-tier',
    domain: 'cluster-shared',
  });

  // Credential identity repair executes staged swaps only among login homes on
  // this machine. Claude credentials cannot be relocated across machines; the
  // ledger/audit state is likewise agent-home-local and outside git sync.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/credentials/repair-plan/execute',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: false,
      note: 'executes identity-verified staged swaps between this machine’s credential homes; credential files and the location ledger/audit live under agent-home-local state and never converge across machines',
    },
  });

  // ── Routing Control Room MONEY surfaces (Increment B, §Surface 2) ────────
  // Single-writer BY DESIGN (FD-20): the whole cap lives on ONE PIN-designated
  // metered-lease machine until Increment D — the caps store + booking ledger are
  // that machine's local state files (git-sync-excluded under .instar/state/), and
  // every OTHER machine's gate fails closed by construction (`no-cap-slice` /
  // `lease-liveness-unconfirmed`), so machine-local admission IS the convergence
  // story: there is nothing to converge, one machine may ever write.
  const moneyStory: ConvergenceStory = {
    logical: 'git-sync-excluded',
    onSharedGitSyncedPath: false,
    note: 'FD-20: Increment B money is single-writer (one PIN-designated metered-lease machine); state/routing-spend-caps.json + the booking ledger are its local files; every other machine’s gate fails closed by construction. Increment D replicates cap SLICES, never these files.',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/plan', domain: 'machine-local', story: moneyStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/caps/adjust', domain: 'machine-local', story: moneyStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/go-live', domain: 'machine-local', story: moneyStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/unfreeze', domain: 'machine-local', story: moneyStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/freeze', domain: 'machine-local', story: moneyStory });

  // The money-layer OPERATOR ENABLE surface
  // (docs/specs/money-layer-operator-enable-surface.md). Same machine-local
  // domain and the same convergence story as the money layer it governs, and
  // for a stronger reason than convenience: the dashboard PIN that commits
  // these actions is a per-machine credential that cannot cross the mesh, and
  // the single-instance lock they depend on is per-machine. There is
  // deliberately no fleet-wide enable — each machine is enabled on its own, by
  // its own PIN — so replicating this state would let a stale machine arm
  // spending on another.
  const moneyEnableStory: ConvergenceStory = {
    logical: 'git-sync-excluded',
    onSharedGitSyncedPath: false,
    note:
      'money-layer-operator-enable-surface §Multi-machine posture: the operator-enabled flag, the failure record and the two audit channels live in state/money-layer-enable.json + state/money-layer-audit.jsonl, both machine-local BY DESIGN. Plans carry machineId in their signed material and are refused (409) if committed on another machine.',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/plan-money-layer', domain: 'machine-local', story: moneyEnableStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/money-layer/commit', domain: 'machine-local', story: moneyEnableStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/money-layer/restart-nonce', domain: 'machine-local', story: moneyEnableStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/money-layer/restart', domain: 'machine-local', story: moneyEnableStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/routing-spend/config-inspect', domain: 'machine-local', story: moneyEnableStory });

  // ── Interactive working-set artifact recorder (intelligent-working-set-lazy-sync §F8) ──
  // Machine-local: POST /coherence/working-set/record writes THIS machine's OWN-ORIGIN interactive
  // artifact rows to .instar/working-set/artifacts.json. Logical state converges via the WS2
  // 'working-set-artifact' replicated store (dark by default: stateSync.workingSetArtifact omitted
  // ⇒ no emit); the backing file sits under the git-sync-excluded .instar/ jail.
  const workingSetArtifactStory: ConvergenceStory = {
    logical: 'ws2x-replicated',
    onSharedGitSyncedPath: true,
    fileLevel: 'git-sync-excluded',
    note: 'WS2 working-set-artifact replication covers .instar/working-set/artifacts.json (own-origin per-topic rows) and is dark on the fleet (stateSync.workingSetArtifact omitted ⇒ no emit); file-level arm via the .instar/ git-sync exclusion',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/coherence/working-set/record', domain: 'machine-local', story: workingSetArtifactStory });

  // ── Seamless orchestrator manual soak tick (llm-seamlessness-orchestrator.md §Component3) ──
  // Machine-local by construction: POST /intelligence/seamless-orchestrator/tick drives THIS
  // machine's lease-gated orchestrator pass once. In dryRun (the shipped default) it actuates
  // NOTHING; its only durable writes are the append-only audit trail (logs/orchestrator-actions.jsonl)
  // + placement-signal log — per-machine soak EVIDENCE, never converged across machines, fully
  // rebuildable (the next tick regenerates them). The in-process oscillation-blacklist is machine-
  // local memory; its WS2 cross-machine replication is a tracked P4-live follow-up. The audit logs
  // live under the agent-home `logs/` dir (a sibling of .instar/), outside any git repo — never a
  // git-synced/shared mesh path.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/intelligence/seamless-orchestrator/tick',
    domain: 'machine-local',
    story: {
      logical: 'ephemeral-rebuildable',
      onSharedGitSyncedPath: false,
      note: 'the orchestrator audit + placement-signal logs are per-machine soak evidence under agent-home logs/ (outside git); the oscillation-blacklist is in-process memory (WS2 replication is a tracked P4-live follow-up); dryRun actuates nothing',
    },
  });

  // ── Review canary battery trigger (context-aware-outbound-review §D9.4b) ──
  // Machine-local by construction: the Bearer-gated soak trigger runs THIS
  // machine's review pipeline against booby-trapped fixtures. Its only writes
  // are (a) transient fixture rows in the per-machine topic-memory SQLite,
  // scoped to reserved NEGATIVE topic ids and removed in a finally (plus the
  // next run's pre-clean, R4-m4), and (b) append-only batterySummary /
  // decision rows in logs/response-review-decisions.jsonl — per-machine soak
  // EVIDENCE, never authority, never converged across machines. Re-running
  // the battery regenerates everything the route ever writes.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/review/canary-battery/run',
    domain: 'machine-local',
    story: {
      logical: 'ephemeral-rebuildable',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'canary fixtures are finally-cleaned rows in the per-machine topic-memory SQLite (reserved negative topic ids); the D8 decision log is per-machine soak evidence; file-level arm shipped in FileClassifier sync exclusions (.instar/topic-memory.db + logs/response-review-decisions.jsonl)',
    },
  });

  // ── Test-runner concurrency-bound recovery lever (test-runner-concurrency-bound §2.6/§2.7) ──
  // Machine-local by construction: the semaphore bounds THIS machine's CPU
  // cores, so its holders file is an OS-level rendezvous at ~/.instar/
  // host-test-runner-holders.json — outside any git repo (a lock-file peer),
  // never git-synced. POST /prune only removes dead/TTL-expired holder rows to
  // restore capacity — fully ephemeral and rebuildable (a re-run regenerates
  // everything it touches). Machine-locality is doubly enforced in the design:
  // df-local determination gates all reclaim, and a foreign-hostname holder on a
  // (mis)synced ~/.instar is DROPPED, so the count never converges across
  // machines even if the path is userspace-synced (Dropbox/iCloud). The GET
  // status route is a pure read (non-mutating) and needs no classification.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/test-runner-limiter/prune',
    domain: 'machine-local',
    story: {
      logical: 'ephemeral-rebuildable',
      onSharedGitSyncedPath: false,
      note: 'holders file is a machine-local OS rendezvous at ~/.instar/host-test-runner-holders.json (outside any git tree); prune reclaims only dead/expired rows (capacity bookkeeping, fully rebuildable); df-local gate + foreign-hostname-holder drop prevent cross-machine convergence even on a userspace-synced home',
    },
  });

  // Restart census and review markers describe this machine's own boots.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/sessions/boot-census/reviewed',
    domain: 'machine-local',
    story: {
      logical: 'git-sync-excluded',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'The census and its reviewed marker belong to the machine where the OS boot occurred. FileClassifier excludes the census directory from Git sync.',
    },
  });

  // ── Retained Claude executable prune (CMT-798) ──
  // <agent>/.instar/state/claude-bin/<version>/claude is a per-machine copy of
  // THIS machine's installed Claude Code (its version, its architecture);
  // .instar/state/ is gitignored so it never git-syncs. POST /prune only removes
  // version directories that are not current, idle past the grace window, and
  // mapped by no live process on THIS machine — fully rebuildable (the next
  // claude-code spawn re-copies whatever the machine has installed). Must never
  // converge across machines: a peer's "unmapped" verdict says nothing about
  // the processes on this one. The GET status route is a pure read.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/sessions/claude-binary/prune',
    domain: 'machine-local',
    story: {
      logical: 'ephemeral-rebuildable',
      onSharedGitSyncedPath: false,
      note: 'retained claude copies live under the gitignored per-agent .instar/state/claude-bin (never git-synced); prune reclaims only non-current, idle, unmapped version dirs on this machine (live-mapper check is host-local by construction); the next spawn re-copies from the local install',
    },
  });

  // ── External-hog arm/disarm (external-hog-sentinel spec, arm gate) ──
  // Machine-local BY SAFETY DESIGN, not convenience: the PIN-gated arm marker
  // (state/external-hog-arm.json) is this machine's operator consent to LIVE
  // kills of THIS machine's processes. It must NEVER converge across machines —
  // a synced marker would silently arm a peer's sentinel the operator never
  // consented to (the exact silent-re-arm class the armEpoch/disarmEpoch design
  // exists to prevent). So the logical story IS the file-level story: the
  // marker is git-sync-excluded and each machine's arm state stands alone.
  const externalHogArmStory: ConvergenceStory = {
    logical: 'git-sync-excluded',
    onSharedGitSyncedPath: true,
    fileLevel: 'git-sync-excluded',
    note: 'arm marker is per-machine PIN consent — cross-machine convergence would BE the vulnerability (silent remote arm); file-level arm shipped in FileClassifier sync exclusions (.instar/state/external-hog-arm.json)',
  };
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/external-hog/arm', domain: 'machine-local', story: externalHogArmStory });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/external-hog/disarm', domain: 'machine-local', story: externalHogArmStory });

  // Feedback Factory operating drain: all mutations target the canonical
  // holder's durable queue/authority/promotion state. Non-holders must proxy
  // or be refused by write admission; they never run a competing local drain.
  // ACT-724 check-in reminder pass: mutates the COMMITMENT store (the
  // delivery stamp + attempt counter), which is shared agent state, and the
  // spec requires the pass to run on the serving-lease holder ONLY — the same
  // single-writer shape as the feedback-factory entries below. Belt-and-braces
  // even if that rule were violated: the CAS stamp makes a second writer a
  // no-op, so a duplicate reminder is impossible, only duplicated work.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/commitments/check-in-reminder/pass', domain: 'cluster-shared' });
  // The dashboard's Approve / Decline on a promise waiting on the operator: the same
  // owner-routed commitment mutation as /transition and /withdraw (a replica forwards
  // to the machine that holds the promise).
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/commitments/:id/decide', domain: 'cluster-shared' });
  // promise-review-and-priority: the review's bounded apply and its undo both
  // mutate the commitment store, the same shared agent state as the routes above.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/commitments/review/apply', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/commitments/:id/reopen', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/process', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/drain/tick', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/drain/runs/', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/drain/failover/finalize', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/readiness-authorities', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/readiness/hold', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/readiness/release', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/consumer/promote', domain: 'cluster-shared' });
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/consumer/revoke', domain: 'cluster-shared' });
  // Feedback triage (tick, action-list, authority, PIN plan/commit) writes the same
  // owner-fenced feedback-drain.db as the drain; a non-owner answers 409 naming the owner.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/triage/', domain: 'cluster-shared' });
  // Feedback executor (tick, operator stop/release): the same owner-fenced feedback-drain.db
  // (execution table); a non-owner answers 409 naming the owner.
  reg.add({ kind: 'route', method: 'POST', pathPrefix: '/feedback-factory/execute/', domain: 'cluster-shared' });

  // ── Decision-Quality deterministic grading pass (llm-decision-quality-meter §5.5, §Multi-machine) ──
  // Machine-local by construction: POST /decision-quality/grade-pass upserts grade
  // rows for THIS machine's decision points into the per-machine feature-metrics
  // SQLite (state/server-data/feature-metrics.db — decision_quality/decision_outcomes/
  // rollup/cursor tables). It inherits the RATIFIED machine-local feature_metrics
  // posture (spec §Multi-machine: "machine-local SQLite observability; per-machine
  // spend/activity is the semantic unit"); the grading job runs per machine over its
  // OWN local rows. Logical convergence is proxied-on-read — GET /decision-quality?scope=pool
  // merges MACHINE-TAGGED rows across peers, summed nowhere silently. The backing store
  // is a binary SQLite .db under the generated .instar/ server-data dir — git-sync-excluded
  // on both counts (FileClassifier BINARY_EXTENSIONS + the .instar/server-data generated
  // pattern), mirroring the topic-memory.db precedent above.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/decision-quality/grade-pass',
    domain: 'machine-local',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'grades upsert into the per-machine feature-metrics SQLite (decision_quality/decision_outcomes tables); GET /decision-quality?scope=pool merges machine-tagged rows across peers (summed nowhere silently); the .db is git-sync-excluded via FileClassifier BINARY_EXTENSIONS + the .instar/server-data generated pattern',
    },
  });

  // POST /decision-quality/judged (S1874) inserts verdicts of a judged sample about THIS machine's decisions into
  // the same per-machine feature-metrics SQLite (decision_judged_samples), so it converges exactly like the grade pass.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/decision-quality/judged',
    domain: 'machine-local',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'inserts into decision_judged_samples of the per-machine feature-metrics SQLite, only for decisions of this machine; GET /decision-quality?scope=pool carries judgedSample per machine-tagged row; the .db never git-syncs',
    },
  });

  // ── Benchmark-Divergence analyze pass (benchmark-divergence-detector §FD8, §Multi-machine) ──
  // Machine-local by construction, inheriting the SAME ratified feature_metrics posture as
  // the decision-quality grade-pass above: POST /benchmark-divergence/analyze runs on the
  // SERVING-LEASE HOLDER only and upserts finding + watermark rows into the per-machine
  // feature-metrics SQLite (state/server-data/feature-metrics.db — benchmark_analysis_finding
  // /_watermark/_history + decision_quality_rollup_by_model). Findings are holder-local durable
  // state (never replicated) that idempotently rebuild from raw on the next pass; logical
  // convergence is proxied-on-read — GET /benchmark-divergence?scope=pool merges machine-tagged
  // findings across peers through the FD9 clamps (free-text never crosses), summed nowhere
  // silently. The .db is git-sync-excluded on both counts (FileClassifier BINARY_EXTENSIONS +
  // the .instar/server-data generated pattern), exactly like the grade-pass precedent.
  reg.add({
    kind: 'route',
    method: 'POST',
    pathPrefix: '/benchmark-divergence/analyze',
    domain: 'machine-local',
    story: {
      logical: 'pool-scope-read-merge',
      onSharedGitSyncedPath: true,
      fileLevel: 'git-sync-excluded',
      note: 'lease-holder-only analyze pass upserts holder-local findings/watermark/by_model-rollup rows into the per-machine feature-metrics SQLite; GET /benchmark-divergence?scope=pool merges machine-tagged findings across peers through the FD9 clamps (free-text never crosses); the .db is git-sync-excluded via FileClassifier BINARY_EXTENSIONS + the .instar/server-data generated pattern',
    },
  });

  return reg;
}
