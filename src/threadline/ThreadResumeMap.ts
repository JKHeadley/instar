/**
 * ThreadResumeMap — persistent mapping from thread IDs to Claude/Codex session
 * UUIDs, for `--resume`.
 *
 * Phase 2a (THREADLINE-SINGLE-STORE-SPEC.md / CMT-497): this is now a **view over
 * `ConversationStore`** — the single source of truth. Every method maps the legacy
 * `ThreadResumeEntry` shape onto a `Conversation` record via the field bridge
 * below. `save` MERGES (it never clobbers the loop gate's `turnCount`/
 * `lastInboundHash`/`lastOutboundHash`). The on-disk `thread-resume-map.json` is no
 * longer written; a one-release dual-read window falls back to it on a miss and
 * writes through, so threads written by a pre-2a version are not lost.
 *
 * Field bridge (ThreadResumeEntry ↔ Conversation):
 *   uuid↔sessionUuid · sessionName↔boundSessionName · lastAccessedAt↔lastActivityAt
 *   originTopicId↔boundTopicId · originSessionName↔originSessionName · the rest 1:1.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { findClaudeThreadFile } from '../core/claudeResumeTranscript.js';
import { spawnSync } from 'node:child_process';
import { findRolloutFileSync } from '../providers/adapters/openai-codex/observability/sessionPaths.js';
import { findGeminiSessionFileSync } from '../providers/adapters/gemini-cli/observability/sessionPaths.js';
import { ConversationStore, type Conversation, type ConversationState } from './ConversationStore.js';

// ── Types ───────────────────────────────────────────────────────

/** Thread lifecycle state (legacy subset of ConversationState). */
export type ThreadState = 'active' | 'idle' | 'resolved' | 'failed' | 'archived';

/** A single thread resume mapping entry. */
export interface ThreadResumeEntry {
  uuid: string;
  sessionName: string;
  createdAt: string;
  savedAt: string;
  lastAccessedAt: string;
  remoteAgent: string;
  subject: string;
  state: ThreadState;
  resolvedAt?: string;
  pinned: boolean;
  messageCount: number;
  machineOrigin?: string;
  migratedTo?: string;
  spawnMode?: 'interactive' | 'pipe';
  originTopicId?: number;
  originSessionName?: string;
  /** Memory privacy: the authenticated peer this thread is with (write-once). */
  peerFingerprint?: string;
  /** Memory privacy: when `peerFingerprint` was claimed. */
  ownerClaimedAt?: string;
  /** Memory privacy: the audience key the transcript was written under. */
  audienceKey?: string;
  /** Memory privacy: the owner was adopted from a pre-version record; it carries the id only. */
  ownerAdopted?: boolean;
}

/** The outcome of claiming a thread for an authenticated sender (memory-privacy-agent-places §2). */
export interface ThreadOwnerClaim {
  /** The thread's owner after the claim, or null when the thread is unowned and cannot be claimed. */
  owner: string | null;
  /** True when this call wrote the owner (a new thread, or a legacy entry adopted). */
  claimed: boolean;
}

/** What a thread's record said when a start on it began. */
export interface ThreadStartingPoint {
  signer: string | null;
  peer: string;
  session: string;
}

export interface ThreadResumeSessionMatch {
  threadId: string;
  entry: ThreadResumeEntry;
  conversationState: ConversationState;
}

// ── Field bridge ────────────────────────────────────────────────

/** Map a Conversation lifecycle state onto the legacy ThreadState subset. */
function toThreadState(s: Conversation['state']): ThreadState {
  if (s === 'open' || s === 'awaiting-reply') return 'active';
  return s;
}

/** Conversation → ThreadResumeEntry (read direction). */
function conversationToEntry(c: Conversation): ThreadResumeEntry {
  return {
    uuid: c.sessionUuid ?? '',
    sessionName: c.boundSessionName ?? '',
    createdAt: c.createdAt,
    savedAt: c.savedAt,
    lastAccessedAt: c.lastActivityAt,
    remoteAgent: c.remoteAgent ?? c.participants.peers[0] ?? '',
    subject: c.subject ?? '',
    state: toThreadState(c.state),
    resolvedAt: c.resolvedAt,
    pinned: c.pinned,
    messageCount: c.messageCount,
    machineOrigin: c.machineOrigin,
    migratedTo: c.migratedTo,
    spawnMode: c.spawnMode,
    originTopicId: c.boundTopicId,
    originSessionName: c.originSessionName,
    ...(c.peerFingerprint ? { peerFingerprint: c.peerFingerprint } : {}),
    ...(c.ownerClaimedAt ? { ownerClaimedAt: c.ownerClaimedAt } : {}),
    ...(c.audienceKey ? { audienceKey: c.audienceKey } : {}),
    ...(c.ownerAdopted ? { ownerAdopted: true } : {}),
  };
}

/**
 * Apply a ThreadResumeEntry onto a Conversation draft (write direction) —
 * MERGING: resume fields are set from the entry, but the loop gate's
 * `turnCount`/`lastInboundHash`/`lastOutboundHash` are LEFT INTACT (convergence
 * finding — a legacy save must not wipe turn state).
 */
export function applyEntryToConversation(entry: ThreadResumeEntry, draft: Conversation, startedBy?: string | null): Conversation {
  // Writing the kept signer's own key in place of its name is no change of peer.
  const handedOn = !!entry.remoteAgent && entry.remoteAgent !== draft.remoteAgent
    && entry.remoteAgent !== draft.localSignerFingerprint;
  if (entry.uuid) draft.sessionUuid = entry.uuid;
  if (entry.sessionName) draft.boundSessionName = entry.sessionName;
  if (entry.remoteAgent) {
    draft.remoteAgent = entry.remoteAgent;
    if (!draft.participants.peers.includes(entry.remoteAgent)) draft.participants.peers.push(entry.remoteAgent);
  }
  if (entry.subject) draft.subject = entry.subject;
  draft.state = entry.state; // legacy state is authoritative on an explicit save
  if (entry.resolvedAt !== undefined) draft.resolvedAt = entry.resolvedAt;
  draft.pinned = entry.pinned;
  // messageCount is shared with the gate — never go backwards.
  draft.messageCount = Math.max(draft.messageCount ?? 0, entry.messageCount ?? 0);
  if (entry.machineOrigin !== undefined) draft.machineOrigin = entry.machineOrigin;
  if (entry.migratedTo !== undefined) draft.migratedTo = entry.migratedTo;
  if (entry.spawnMode !== undefined) draft.spawnMode = entry.spawnMode;
  if (entry.originTopicId !== undefined) {
    // The write stays — other resume paths read `boundTopicId` — but it is now TAGGED as
    // inherited, which is what makes the 2026-10-21 misdelivery fixable. Routing can prefer
    // a peer's homebase over an `origin-inherited` binding while leaving an `operator` one
    // (and an untagged legacy one) alone. Deleting the write instead would have changed a
    // shared merge path for every conversation kind to fix one of them.
    // An existing deliberate tag is never downgraded by a later merge.
    if (draft.boundTopicSource !== 'operator' && draft.boundTopicSource !== 'peer-homebase') {
      draft.boundTopicSource = 'origin-inherited';
    }
    draft.boundTopicId = entry.originTopicId;
  }
  if (entry.originSessionName !== undefined) draft.originSessionName = entry.originSessionName;
  // Memory privacy: the owner is write-once, so a later save can never re-own a thread.
  if (entry.peerFingerprint && !draft.peerFingerprint) {
    draft.peerFingerprint = entry.peerFingerprint;
    draft.ownerClaimedAt = entry.ownerClaimedAt ?? new Date().toISOString();
  }
  if (entry.audienceKey !== undefined) draft.audienceKey = entry.audienceKey;
  // One signer at most, ever, and only from a start (`startedBy`): an entry never carries one.
  // A thread started afresh by anybody else, or handed on to another peer, loses it for good
  // (`null`), so the first signer is not let into what is no longer theirs.
  if (draft.localSignerFingerprint === undefined) {
    if (startedBy) draft.localSignerFingerprint = startedBy;
  } else if (startedBy === undefined ? handedOn : startedBy !== draft.localSignerFingerprint) {
    draft.localSignerFingerprint = null;
  }
  if (entry.createdAt && draft.version === 0) draft.createdAt = entry.createdAt;
  draft.lastActivityAt = entry.lastAccessedAt || new Date().toISOString();
  // turnCount / lastInboundHash / lastOutboundHash: intentionally untouched.
  return draft;
}

const startingPoint = (c: Conversation | null): ThreadStartingPoint => ({
  signer: c?.localSignerFingerprint ?? null,
  peer: c?.remoteAgent ?? '',
  session: JSON.stringify([c?.sessionUuid ?? '', c?.boundSessionName ?? '']),
});

/** Did the thread go to somebody else while this signer's session was starting? */
function wentToSomebodyElse(now: Conversation, began: ThreadStartingPoint, startedBy: string, name: string): boolean {
  const at = startingPoint(now);
  // The verified signer decides before any name: two agents may carry the same one.
  if (at.signer !== began.signer && at.signer !== startedBy) return true;
  const another = !!at.peer && at.peer !== startedBy && at.peer !== name;
  return another && (at.peer !== began.peer || at.session !== began.session);
}

// ── Constants ───────────────────────────────────────────────────

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const RESOLVED_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_INACTIVE_RETIRE_MS = 24 * 60 * 60 * 1000;

// ── Implementation ──────────────────────────────────────────────

/**
 * Resolves the framework of the session bound to a thread (by tmux session
 * name) so the transcript check runs in that framework's layout only.
 * Returns undefined when unknown — the check then tries every layout.
 */
export type ThreadFrameworkResolver = (sessionName: string) => string | undefined;

/** A thread record as a send finds it. */
export interface ThreadPlace { owner: string | null; ownerless: boolean; peer: string | null; topicId: number | null }

export class ThreadResumeMap {
  private readonly claudeFiles = new Map<string, string>();
  private store: ConversationStore;
  private legacyPath: string;
  private projectDir: string;
  private tmuxPath: string;
  private frameworkResolver: ThreadFrameworkResolver | null;

  constructor(
    stateDir: string,
    projectDir: string,
    tmuxPath?: string,
    store?: ConversationStore,
    options?: { frameworkResolver?: ThreadFrameworkResolver },
  ) {
    this.store = store ?? new ConversationStore(stateDir);
    this.legacyPath = path.join(stateDir, 'threadline', 'thread-resume-map.json');
    this.projectDir = projectDir;
    this.tmuxPath = tmuxPath || 'tmux';
    this.frameworkResolver = options?.frameworkResolver ?? null;
  }

  /** Install (or replace) the framework resolver after construction. */
  setFrameworkResolver(resolver: ThreadFrameworkResolver | null): void {
    this.frameworkResolver = resolver;
  }

  private frameworkFor(sessionName: string): string | undefined {
    if (!this.frameworkResolver || !sessionName) return undefined;
    try {
      return this.frameworkResolver(sessionName) ?? undefined;
    } catch {
      // @silent-fallback-ok: an unresolvable framework means "unknown"; the
      // transcript check then tries every layout, which is today's behavior.
      return undefined;
    }
  }

  /**
   * Look up a thread resume entry. Returns null if not found, expired, or the
   * session JSONL no longer exists. Dual-read: on a ConversationStore miss, fall
   * back to the legacy file and write through (one-release transition window).
   */
  get(threadId: string): ThreadResumeEntry | null {
    let c = this.store.get(threadId);
    if (!c) {
      const legacy = this.readLegacyEntry(threadId);
      if (legacy) {
        this.save(threadId, legacy); // write-through to ConversationStore
        c = this.store.get(threadId);
      }
    }
    if (!c) return null;
    const entry = conversationToEntry(c);
    // Resume guard: the session JSONL must still exist (unless pinned). A
    // topic-linkage entry (originTopicId set) is exempt — its liveness is the
    // Telegram topic's, not a Claude-session transcript's. These entries are
    // stamped with an empty/non-JSONL uuid (see TopicLinkageHandler.captureOriginOnSend),
    // so the JSONL guard would wrongly null them — dropping inbound replies to
    // spawnNewThread (A1) and breaking threadline_history lookups (C). Dead
    // topic-linkage entries still expire via ConversationStore's TTL, and the
    // topic's real liveness is re-checked at route time (TopicLinkageHandler.topicActive).
    if (!entry.pinned && entry.originTopicId === undefined && !this.jsonlExists(entry.uuid, this.frameworkFor(entry.sessionName))) {
      // The session JSONL doesn't exist — usually because the uuid is still the
      // spawn-time placeholder that onSessionComplete / the resume heartbeat never
      // upgraded to a real transcript id (the production A2A continuity break: every
      // peer-to-peer follow-up cold-spawned a memoryless session). Normally
      // unrecoverable → null → cold-spawn. BUT if the entry's tmux session is still
      // ALIVE, the live-inject path (ThreadlineRouter.tryInjectIntoLiveSession →
      // messageDelivery.deliverToSession) can deliver the follow-up straight into the
      // running session — no transcript needed. Returning the entry here is what lets
      // a rapid A2A follow-up inject into the session already handling the thread
      // instead of cold-spawning a fresh one (spec Layer 2, warm-inject). If the
      // session is gone too, it is genuinely unrecoverable → null.
      if (entry.sessionName && this.sessionAlive(entry.sessionName)) {
        return entry;
      }
      return null;
    }
    return entry;
  }

  /**
   * Save or update a thread resume mapping (MERGES — preserves gate turn state).
   * `startedBy` is given only by the start of a session: its verified local signer, or `null`.
   * `began` is the record as it was when that start began. If the thread has gone to somebody
   * else since, the newer record stands, peer and session included, and this returns false.
   */
  save(threadId: string, entry: ThreadResumeEntry, startedBy?: string | null, began?: ThreadStartingPoint | null): boolean {
    let written = true;
    this.store.mutateSync(threadId, draft => {
      // An expired record is nobody's: whoever starts the thread again takes it, as before.
      written = !(startedBy && began && this.store.get(threadId) && wentToSomebodyElse(draft, began, startedBy, entry.remoteAgent));
      return written ? applyEntryToConversation({ ...entry, savedAt: new Date().toISOString() }, draft, startedBy) : draft;
    });
    return written;
  }

  /** The record as a start finds it. Reads the store directly, without the transcript check. */
  startingPoint(threadId: string): ThreadStartingPoint {
    return startingPoint(this.store.get(threadId));
  }

  /**
   * Claim a thread for an authenticated sender, or read who owns it, in one
   * atomic step (memory-privacy-agent-places §2). Reads ConversationStore
   * directly, never `get()`, which returns null when a transcript file is missing.
   *
   * - Owned: returns the owner, writes nothing.
   * - A legacy record (no owner) whose `remoteAgent` is exactly the sender's
   *   fingerprint is adopted. Any other legacy record stays unowned.
   * - No record: claimed for the sender, unless the thread already has stored
   *   messages (`hasStoredMessages`), which leaves it unowned.
   *
   * The caller moves the message to a fresh thread id whenever the returned
   * owner is not the sender.
   */
  claimOwner(threadId: string, senderFp: string, opts: { hasStoredMessages: boolean }): ThreadOwnerClaim {
    if (!senderFp) return { owner: null, claimed: false };
    const existing = this.store.get(threadId);
    if (existing?.peerFingerprint) return { owner: existing.peerFingerprint, claimed: false };
    // A record this version wrote without an owner (a send addressed by a name) is never adopted.
    if (existing?.ownerless) return { owner: null, claimed: false };
    // A bare record with nothing in it (no transcript, no bound session or topic, and no stored
    // message but this one) is the inbound recorder's own write for this very message: claiming
    // it carries nothing over, so the authenticated sender takes it.
    const bare = (c: { sessionUuid?: string; boundSessionName?: string; boundTopicId?: number; originSessionName?: string }) =>
      !c.sessionUuid && !c.boundSessionName && c.boundTopicId === undefined && !c.originSessionName;
    const freshBare = !!existing && bare(existing) && !opts.hasStoredMessages;
    if (existing && !freshBare && existing.remoteAgent !== senderFp) return { owner: null, claimed: false };
    if (!existing && opts.hasStoredMessages) return { owner: null, claimed: false };
    let claimed = false;
    const committed = this.store.mutateSync(threadId, (draft) => {
      if (draft.peerFingerprint) return draft; // lost a race: someone else claimed it
      if (draft.ownerless) return draft;
      const draftFreshBare = draft.version > 0 && bare(draft) && !opts.hasStoredMessages;
      if (draft.version > 0 && !draftFreshBare && draft.remoteAgent !== senderFp) return draft;
      // Adopting a legacy record carries the thread id only: no resume, no topic reach.
      if (draft.version > 0 && !draftFreshBare) {
        draft.ownerAdopted = true;
        draft.sessionUuid = undefined;
      }
      draft.peerFingerprint = senderFp;
      draft.ownerClaimedAt = new Date().toISOString();
      if (!draft.remoteAgent) draft.remoteAgent = senderFp;
      if (!draft.participants.peers.includes(senderFp)) draft.participants.peers.push(senderFp);
      claimed = true;
      return draft;
    });
    const owner = committed?.peerFingerprint ?? null;
    return { owner, claimed: claimed && owner === senderFp };
  }

  /** The raw record's owner and claim time. Reads the store directly. */
  ownership(threadId: string): { owner: string | null; claimedAt: string | null } {
    const c = this.store.get(threadId);
    return { owner: c?.peerFingerprint ?? null, claimedAt: c?.ownerClaimedAt ?? null };
  }

  /** Whose the raw record is and which topic its answers go to; null without a record. Reads the store directly. */
  place(threadId: string): ThreadPlace | null {
    const c = this.store.get(threadId);
    return c ? { owner: c.peerFingerprint ?? null, ownerless: c.ownerless === true, peer: c.remoteAgent ?? null, topicId: c.boundTopicId ?? null } : null;
  }

  /** The verified local signer a thread is kept for. Reads the store directly: it counts without a transcript too. */
  localSigner(threadId: string): string | null {
    return this.store.get(threadId)?.localSignerFingerprint ?? null;
  }

  /** Forget a thread's transcript id and audience, so it can only ever start fresh. */
  clearTranscript(threadId: string): void {
    if (!this.store.get(threadId)) return;
    this.store.mutateSync(threadId, draft => { draft.sessionUuid = undefined; draft.audienceKey = undefined; return draft; });
  }

  /**
   * Mark a thread this version created without an owner (a send addressed by a name, not a
   * fingerprint), so the legacy adoption rule never applies to it. No-op when owned.
   */
  markOwnerless(threadId: string): void {
    this.store.mutateSync(threadId, draft => {
      if (!draft.peerFingerprint) draft.ownerless = true;
      return draft;
    });
  }

  /** Remove a thread entry (cross-process safe via ConversationStore). */
  remove(threadId: string): void {
    this.store.mutateSync(threadId, () => null);
  }

  /** Mark a thread resolved (grace period before removal). */
  resolve(threadId: string): void {
    if (!this.store.get(threadId)) return;
    this.store.mutateSync(threadId, draft => {
      draft.state = 'resolved';
      draft.resolvedAt = new Date().toISOString();
      return draft;
    });
  }

  /** Pin — never evicted. */
  pin(threadId: string): void {
    if (!this.store.get(threadId)) return;
    this.store.mutateSync(threadId, draft => { draft.pinned = true; return draft; });
  }

  /** Unpin — allow normal TTL/LRU eviction. */
  unpin(threadId: string): void {
    if (!this.store.get(threadId)) return;
    this.store.mutateSync(threadId, draft => { draft.pinned = false; return draft; });
  }

  /** Find all (non-expired) threads with a specific remote agent. */
  getByRemoteAgent(agentName: string): Array<{ threadId: string; entry: ThreadResumeEntry }> {
    this.retireInactive();
    return this.store.getByParticipant(agentName)
      .map(c => ({ threadId: c.threadId, entry: conversationToEntry(c) }));
  }

  /** List all active or idle threads. */
  listActive(): Array<{ threadId: string; entry: ThreadResumeEntry }> {
    this.retireInactive();
    return this.store.listActive()
      .map(c => ({ threadId: c.threadId, entry: conversationToEntry(c) }))
      .filter(({ entry }) => entry.state === 'active' || entry.state === 'idle');
  }

  /** Reverse lookup live conversation entries by their bound tmux session name. */
  getBySessionName(sessionName: string): ThreadResumeSessionMatch[] {
    return this.store.listActive()
      .filter(c => c.boundSessionName === sessionName)
      .map(c => ({
        threadId: c.threadId,
        entry: conversationToEntry(c),
        conversationState: c.state,
      }));
  }

  /** Reverse lookup live conversation entries by their bound SessionManager UUID. */
  getBySessionUuid(uuid: string): ThreadResumeSessionMatch[] {
    return this.store.listActive()
      .filter(c => c.sessionUuid === uuid)
      .map(c => ({
        threadId: c.threadId,
        entry: conversationToEntry(c),
        conversationState: c.state,
      }));
  }

  /** Archive stale non-pinned active/idle/open conversations. */
  retireInactive(maxInactiveMs: number = DEFAULT_INACTIVE_RETIRE_MS, now: Date = new Date()): number {
    return this.store.retireInactive(maxInactiveMs, now);
  }

  /** Cross-machine failover: demote a source machine's active threads to idle. */
  migrateFrom(sourceMachine: string, targetMachine: string): { migrated: number; skipped: number } {
    let migrated = 0; let skipped = 0;
    // Iterate ALL conversations (not just active) so resolved/failed threads from
    // the source machine are counted as skipped, matching legacy semantics.
    for (const c of this.store.all()) {
      if (c.machineOrigin !== sourceMachine) continue;
      if (c.state === 'active') {
        this.store.mutateSync(c.threadId, draft => {
          draft.migratedTo = targetMachine;
          draft.state = 'idle';
          return draft;
        });
        migrated++;
      } else {
        skipped++;
      }
    }
    return { migrated, skipped };
  }

  /** Get entries migrated to this machine (for resume capability). */
  getMigratedEntries(targetMachine: string): Array<{ threadId: string; entry: ThreadResumeEntry }> {
    return this.store.all()
      .filter(c => c.migratedTo === targetMachine)
      .map(c => ({ threadId: c.threadId, entry: conversationToEntry(c) }));
  }

  /** Total stored entries (for monitoring). */
  size(): number {
    return this.store.size();
  }

  /** Prune expired / resolved-past-grace / LRU overflow. */
  prune(): void {
    this.store.prune();
  }

  /**
   * Proactive resume heartbeat: scan active thread-linked tmux sessions and
   * update the thread→UUID mapping so a crash leaves the UUID on file.
   */
  refreshResumeMappings(threadSessions: Map<string, string>): void {
    try {
      if (!threadSessions || threadSessions.size === 0) return;
      const projectHash = this.projectDir.replace(/\//g, '-');
      const projectJsonlDir = path.join(os.homedir(), '.claude', 'projects', projectHash);
      if (!fs.existsSync(projectJsonlDir)) return;

      const jsonlFiles = fs.readdirSync(projectJsonlDir)
        .filter(f => f.endsWith('.jsonl'))
        .map(f => {
          try {
            const stat = fs.statSync(path.join(projectJsonlDir, f));
            return { mtimeMs: stat.mtimeMs, uuid: f.replace('.jsonl', '') };
          } catch { return null; }
        })
        .filter((f): f is { mtimeMs: number; uuid: string } => f !== null && f.uuid.length >= 30)
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
      if (jsonlFiles.length === 0) return;

      const claimedUuids = new Set<string>();
      for (const [threadId, sessionName] of threadSessions) {
        const hasSession = spawnSync(this.tmuxPath, ['has-session', '-t', `=${sessionName}`]);
        if (hasSession.status !== 0) continue;
        const availableJsonl = jsonlFiles.find(f => !claimedUuids.has(f.uuid));
        if (!availableJsonl) continue;
        claimedUuids.add(availableJsonl.uuid);

        const existing = this.store.get(threadId);
        const entryAge = existing ? Date.now() - new Date(existing.savedAt).getTime() : Infinity;
        if (existing && (existing.sessionUuid !== availableJsonl.uuid || entryAge > 2 * 60 * 60 * 1000)) {
          this.store.mutateSync(threadId, draft => {
            draft.sessionUuid = availableJsonl.uuid;
            draft.boundSessionName = sessionName;
            draft.lastActivityAt = new Date().toISOString();
            return draft;
          });
        }
      }
    } catch (err) {
      console.error('[ThreadResumeMap] Resume heartbeat error:', err);
    }
  }

  // ── Private helpers ──────────────────────────────────────────

  /** Dual-read: read a single entry from the frozen legacy file, if present + fresh. */
  private readLegacyEntry(threadId: string): ThreadResumeEntry | null {
    try {
      if (!fs.existsSync(this.legacyPath)) return null;
      const map = JSON.parse(fs.readFileSync(this.legacyPath, 'utf-8')) as Record<string, ThreadResumeEntry>;
      const entry = map[threadId];
      if (!entry) return null;
      if (!entry.pinned && this.isExpired(entry)) return null;
      return entry;
    } catch {
      return null;
    }
  }

  private isExpired(entry: ThreadResumeEntry): boolean {
    const now = Date.now();
    if (entry.state === 'resolved' && entry.resolvedAt) {
      return now - new Date(entry.resolvedAt).getTime() > RESOLVED_GRACE_MS;
    }
    const ref = entry.lastAccessedAt || entry.savedAt;
    return now - new Date(ref).getTime() > MAX_AGE_MS;
  }

  /**
   * True if the exact session exists and its target pane is not known dead. Used by get() to
   * keep a resume entry alive for the live-inject path even when its transcript
   * JSONL doesn't exist yet (placeholder uuid). `=name` forces an exact tmux match
   * (no prefix/fnmatch) — the same idiom as the resume heartbeat and cli.ts.
   * Protected so unit tests can stub liveness deterministically via a subclass.
   */
  protected sessionAlive(sessionName: string): boolean {
    if (!sessionName) return false;
    try {
      if (spawnSync(this.tmuxPath, ['has-session', '-t', `=${sessionName}`], { stdio: 'ignore' }).status !== 0) return false;
    } catch {
      return false;
    }
    // A failed process can leave its pane behind. Only a definite dead
    // target invalidates the live path when the session itself exists.
    try {
      const pane = spawnSync(this.tmuxPath, ['display-message', '-p', '-t', `=${sessionName}:`, '#{pane_dead}'],
        { encoding: 'utf8', timeout: 1000 });
      return pane.status !== 0 || pane.stdout.trim() !== '1';
    } catch {
      return true; // @silent-fallback-ok: preserve the successful existence check on an unreadable pane
    }
  }

  /** Check if a transcript exists for the given session UUID, in the layout
   *  of `framework` when known ('claude-code' → Claude only, 'codex-cli' →
   *  Codex only, 'gemini-cli' → Gemini only) and in every layout when not.
   *  (protected so tests can bypass the filesystem check via a subclass.) */
  protected jsonlExists(uuid: string, framework?: string): boolean {
    if (!uuid) return false;
    const known = framework === 'claude-code' || framework === 'codex-cli' || framework === 'gemini-cli';
    // A thread recorded on any OTHER framework (Antigravity, Pi, Grok) has no
    // transcript in the Claude, Codex or Gemini layouts, so walking them can only
    // cost time: the unfiltered walk crosses the whole Codex archive, the cause of
    // the 2026-10-13 server-loop freeze. Answer "not found" at once. (A per-framework
    // resume probe for those frameworks is a separate addition.)
    if (framework && !known) return false;
    if (!known || framework === 'claude-code') {
      const file = findClaudeThreadFile(uuid, this.claudeFiles.get(uuid));
      this.claudeFiles.delete(uuid);
      if (file) {
        if (this.claudeFiles.size >= 512) this.claudeFiles.delete(this.claudeFiles.keys().next().value!);
        this.claudeFiles.set(uuid, file);
        return true;
      }
      // A thread known to run on Claude never enters the Codex or Gemini
      // discovery (2026-10-13 server-loop freeze: a missing Claude id walked
      // the whole Codex archive).
      if (framework === 'claude-code') return false;
    }
    if (!known || framework === 'codex-cli') {
      // Codex: date-partitioned $CODEX_HOME/sessions/.../rollout-<ts>-<uuid>.jsonl.
      // A codex thread has no Claude jsonl, so without this every codex session
      // looks expired/missing and resume breaks fleet-wide (codex-compat root).
      try {
        if (findRolloutFileSync(uuid) !== null) return true;
      } catch {
        // Can't check the codex layout — treat as not found.
      }
      if (framework === 'codex-cli') return false;
    }
    // Gemini: ~/.gemini/tmp/<projectHash>/chats/session-<ts>-<short8>.json[l].
    // A gemini session has neither a Claude jsonl nor a codex rollout, so
    // without this every gemini session looks expired/missing and resume
    // breaks fleet-wide (the gemini analog of the codex-compat resume root —
    // apprenticeship Step 2 §4.0.1). Routed through the gemini adapter's
    // sessionPaths resolver, NOT a third hardcoded probe inline.
    try {
      if (findGeminiSessionFileSync(uuid) !== null) return true;
    } catch {
      // Can't check the gemini layout — treat as not found.
    }
    return false;
  }
}
