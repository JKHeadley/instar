/**
 * EpisodicMemory — Activity digest + session synthesis storage and retrieval.
 *
 * Stores two levels of episodic data:
 *   1. Activity Digests (mini-digests) — short summaries of individual activity
 *      units within a session (30-60 min chunks)
 *   2. Session Syntheses — coherent overviews composed from all activity digests
 *      when a session completes
 *
 * Storage is JSON file-based (no SQLite) to keep episodic data portable
 * and easily inspectable. Files live under state/episodes/.
 *
 * Implements the Phase 3 design from PROP-memory-architecture.md v3.1.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

// ─── Types ──────────────────────────────────────────────────────────

/** The fields the cross-session queries filter on (see loadMatching). */
interface DigestIndexEntry {
  file: string;
  themesLower: string[];
  significance: number;
  startedAt: string;
  endedAt: string;
}

export type BoundarySignal =
  | 'topic_shift'       // Conversation changed direction
  | 'task_complete'     // Commit, test run, deployment
  | 'long_pause'        // 30+ min gap in activity
  | 'explicit_switch'   // User said "now let's work on..."
  | 'time_threshold'    // Max time between digests (60 min)
  | 'session_end';      // Session completed/killed

export interface ActivityDigest {
  id: string;
  sessionId: string;
  sessionName: string;
  startedAt: string;
  endedAt: string;
  telegramTopicId?: number;

  summary: string;
  actions: string[];

  entities: string[];       // IDs of SemanticMemory entities created/updated
  learnings: string[];

  significance: number;     // 1-10
  themes: string[];
  boundarySignal: BoundarySignal;
}

export type DigestWindow = Pick<ActivityDigest,
  'sessionName' | 'startedAt' | 'endedAt' | 'telegramTopicId' | 'boundarySignal'> & {
  /** Keep the same extraction decision if a pending window outlives its session. */
  skipEntityMaterialization?: boolean;
};

export interface SessionSynthesis {
  sessionId: string;
  sessionName: string;
  startedAt: string;
  endedAt: string;
  jobSlug?: string;
  telegramTopicId?: number;

  activityDigestIds: string[];
  summary: string;
  keyOutcomes: string[];

  allEntities: string[];
  allLearnings: string[];

  significance: number;     // 1-10
  themes: string[];
  followUp?: string;
}

export interface SentinelState {
  lastScanAt: string;
  sessions: Record<string, {
    lastDigestedAt: string;
    lastActivityAt?: string;
    digestCount: number;
    /** Fingerprint of the pane capture last digested (hashPaneOutput). */
    lastOutputHash?: string;
    /** Timestamp of the newest linked message already digested (the message cursor). */
    lastMessageAt?: string;
    /** Consecutive scans whose digest attempt failed (bounded retry before the pending queue). */
    failedScans?: number;
  }>;
}

export interface EpisodicMemoryConfig {
  stateDir: string;  // Root state directory (episodes stored under state/episodes/)
}

// ─── EpisodicMemory ─────────────────────────────────────────────────

/** The index fields of one digest file. */
function indexEntry(file: string, d: ActivityDigest): DigestIndexEntry {
  return {
    file,
    // A digest with no themes list (an older writer, a damaged file) indexes as having none,
    // so it cannot fail every session start and compaction recovery.
    themesLower: Array.isArray(d.themes) ? d.themes.map(t => String(t).toLowerCase()) : [],
    significance: d.significance,
    startedAt: d.startedAt,
    endedAt: d.endedAt,
  };
}

export class EpisodicMemory {
  private readonly episodesDir: string;
  private readonly activitiesDir: string;
  private readonly sessionsDir: string;
  private readonly pendingDir: string;
  private readonly sentinelStatePath: string;
  private readonly digestIndex = new Map<string, { mtimeMs: number; entries: DigestIndexEntry[] }>();
  /**
   * Boot warm-up of the digest index, off the main thread's critical path. While it runs, a
   * cross-session query does not read never-indexed session folders synchronously (the cold read of
   * every digest held the Studio server 20.9 s at 05:40 PT on 12 Dec 2026, the first theme query after a
   * restart); it answers from the folders indexed so far, and the warm-up fills in the rest.
   */
  private warmup: { running: boolean; done: Promise<void> } | null = null;

  constructor(config: EpisodicMemoryConfig) {
    this.episodesDir = path.join(config.stateDir, 'episodes');
    this.activitiesDir = path.join(this.episodesDir, 'activities');
    this.sessionsDir = path.join(this.episodesDir, 'sessions');
    this.pendingDir = path.join(this.episodesDir, 'pending');
    this.sentinelStatePath = path.join(this.episodesDir, 'sentinel-state.json');

    this.ensureDirs();
  }

  /**
   * Start building the digest index in the background (the server calls this at boot). Reads use
   * fs.promises, one file at a time, so the event loop turns between files. Idempotent: a second
   * call returns the same promise. A failure is logged and leaves the ordinary synchronous path.
   * Bounded: once no file has been read for `boundMs` (default 2 min) queries stop deferring to it,
   * even if a read never settles, and the pass stops at its next folder. The bound counts from the last
   * file read, not from the start: a steady pass that needed longer was given up, and the next query
   * then read every remaining folder on the main thread.
   */
  startIndexWarmup(log: (msg: string) => void = (m) => console.warn(m), opts: { boundMs?: number } = {}): Promise<void> {
    if (this.warmup) return this.warmup.done;
    const state = { running: true, done: Promise.resolve() };
    this.warmup = state;
    const bound = setTimeout(() => {
      if (!state.running) return;
      state.running = false;
      log('[episodic-memory] digest index warm-up passed its bound; queries read cold folders synchronously again');
    }, opts.boundMs ?? 120_000);
    bound.unref?.();
    state.done = this.warmDigestIndex(state, () => { bound.refresh(); })
      .catch((e) => { log(`[episodic-memory] digest index warm-up failed: ${e instanceof Error ? e.message : String(e)}`); })
      .finally(() => { state.running = false; clearTimeout(bound); });
    return state.done;
  }

  private async warmDigestIndex(state: { running: boolean }, onRead: () => void): Promise<void> {
    let names: string[];
    try { names = await fs.promises.readdir(this.activitiesDir); } catch { return; }
    for (const sessionDir of names) {
      if (!state.running) return;
      const sessionPath = path.join(this.activitiesDir, sessionDir);
      let st: fs.Stats;
      try { st = await fs.promises.stat(sessionPath); } catch { continue; }
      if (!st.isDirectory()) continue;
      const cached = this.digestIndex.get(sessionDir);
      if (cached && cached.mtimeMs === st.mtimeMs) continue;
      try {
        const known = new Map((cached?.entries ?? []).map(e => [e.file, e] as const));
        const entries: DigestIndexEntry[] = [];
        for (const file of (await fs.promises.readdir(sessionPath)).filter(f => f.endsWith('.json'))) {
          entries.push(known.get(file) ?? indexEntry(file, JSON.parse(await fs.promises.readFile(path.join(sessionPath, file), 'utf-8')) as ActivityDigest));
          onRead();
        }
        // Publish only if nothing changed while this folder was read: the cache entry is still the one
        // captured before the read (a synchronous refresh did not install or evict one) and the folder
        // still exists with the same mtime (no digest added or removed). Otherwise skip: the synchronous
        // path lists it afresh on its next query, so a stale listing never overwrites a newer one.
        if (this.digestIndex.get(sessionDir) !== cached) continue;
        const after = await fs.promises.stat(sessionPath);
        if (after.mtimeMs !== st.mtimeMs || this.digestIndex.get(sessionDir) !== cached) continue;
        this.digestIndex.set(sessionDir, { mtimeMs: st.mtimeMs, entries });
      } catch { /* @silent-fallback-ok: a folder the warm-up cannot read (removed, damaged, transient) is left to the synchronous path, which behaves as before once the warm-up settles */ }
    }
  }

  private ensureDirs(): void {
    for (const dir of [this.episodesDir, this.activitiesDir, this.sessionsDir, this.pendingDir]) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }

  // ─── Activity Digest CRUD ───────────────────────────────────────

  /**
   * Save an activity digest. Returns the digest ID.
   * Idempotent: uses hash(sessionId + startedAt + endedAt) to detect duplicates.
   */
  saveDigest(digest: Omit<ActivityDigest, 'id'>): string {
    const idempotencyKey = this.digestKey(digest.sessionId, digest.startedAt, digest.endedAt);

    // Check for existing digest with same key
    const existing = this.findDigestByKey(digest.sessionId, idempotencyKey);
    if (existing) return existing.id;

    const id = crypto.randomUUID();
    const fullDigest: ActivityDigest = { id, ...digest };

    // Ensure session directory
    const sessionDir = path.join(this.activitiesDir, digest.sessionId);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }

    fs.writeFileSync(
      path.join(sessionDir, `${id}.json`),
      JSON.stringify(fullDigest, null, 2)
    );
    // Two writes inside one filesystem clock tick leave the directory mtime
    // unchanged, so mark this session's index entry stale rather than trust
    // mtime: the next query lists the folder and parses only the new file.
    const cached = this.digestIndex.get(digest.sessionId);
    // A new object, so a background look that began before this write sees that it is out of date.
    if (cached) this.digestIndex.set(digest.sessionId, { mtimeMs: -1, entries: cached.entries });

    return id;
  }

  /**
   * Get a specific activity digest by ID.
   */
  getDigest(sessionId: string, digestId: string): ActivityDigest | null {
    const filePath = path.join(this.activitiesDir, sessionId, `${digestId}.json`);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  }

  /**
   * Get all activity digests for a session, ordered by startedAt.
   */
  getSessionActivities(sessionId: string): ActivityDigest[] {
    const sessionDir = path.join(this.activitiesDir, sessionId);
    if (!fs.existsSync(sessionDir)) return [];

    return fs.readdirSync(sessionDir)
      .filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(fs.readFileSync(path.join(sessionDir, f), 'utf-8')) as ActivityDigest)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }

  // ─── Session Synthesis CRUD ─────────────────────────────────────

  /**
   * Save a session synthesis. Overwrites if exists.
   */
  saveSynthesis(synthesis: SessionSynthesis): void {
    fs.writeFileSync(
      path.join(this.sessionsDir, `${synthesis.sessionId}.json`),
      JSON.stringify(synthesis, null, 2)
    );
  }

  /**
   * Get the session synthesis for a completed session.
   */
  getSynthesis(sessionId: string): SessionSynthesis | null {
    const filePath = path.join(this.sessionsDir, `${sessionId}.json`);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  }

  /**
   * List all session syntheses, ordered by startedAt descending (newest first).
   */
  listSyntheses(limit?: number): SessionSynthesis[] {
    if (!fs.existsSync(this.sessionsDir)) return [];

    const syntheses = fs.readdirSync(this.sessionsDir)
      .filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(fs.readFileSync(path.join(this.sessionsDir, f), 'utf-8')) as SessionSynthesis)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

    return limit ? syntheses.slice(0, limit) : syntheses;
  }

  // ─── Query Methods ──────────────────────────────────────────────

  /**
   * Get digests across all sessions within a time range.
   */
  getByTimeRange(start: string, end: string): ActivityDigest[] {
    return this.loadMatching(e => e.startedAt >= start && e.endedAt <= end)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }

  /**
   * Get digests matching a theme across all sessions.
   */
  getByTheme(theme: string): ActivityDigest[] {
    const themeLower = theme.toLowerCase();
    return this.loadMatching(e => e.themesLower.some(t => t.includes(themeLower)))
      .sort((a, b) => b.significance - a.significance);
  }

  /**
   * Get the most significant digests across all sessions.
   */
  getBySignificance(minSignificance: number): ActivityDigest[] {
    return this.loadMatching(e => e.significance >= minSignificance)
      .sort((a, b) => b.significance - a.significance);
  }

  /**
   * Get recent activity across all sessions (for working memory).
   *
   * Runs on every session start and compaction recovery (GET
   * /context/working-memory), on the server's main thread. A session directory
   * whose own mtime is older than the cutoff cannot hold a recent digest: a
   * digest is a new file, written after the activity it describes ended, and
   * creating a file bumps the directory's mtime. Skipping those directories
   * turns a read-and-parse of every digest ever written (23,000 files, several
   * seconds, on a long-lived agent) into a stat per session plus the last
   * day's files. The recent directories are answered from the digest index,
   * so only the `limit` digests returned are read (10, not the 959 files the
   * last day's directories held on 9 Dec).
   */
  getRecentActivity(hours: number, limit: number): ActivityDigest[] {
    const cutoffMs = Date.now() - hours * 60 * 60 * 1000;
    const cutoff = new Date(cutoffMs).toISOString();
    const { folders, parsed } = this.refreshDigestIndex(cutoffMs);
    const recent: Array<{ filePath: string; endedAt: string }> = [];
    for (const { sessionPath, entries } of folders) {
      for (const e of entries) {
        if (e.endedAt >= cutoff) {
          recent.push({ filePath: path.join(sessionPath, e.file), endedAt: e.endedAt });
        }
      }
    }

    return recent
      .sort((a, b) => b.endedAt.localeCompare(a.endedAt))
      .slice(0, limit)
      .map(r => parsed.get(r.filePath) ?? (JSON.parse(fs.readFileSync(r.filePath, 'utf-8')) as ActivityDigest));
  }

  private look: Promise<void> | null = null;

  /**
   * Look at every session directory without holding the main thread, right before a synchronous
   * query. After a few minutes on a busy disk the first look at each directory waits for the disk;
   * done by the query itself, 879 of those waits held a server for 1.0 to 5.2 s. Afterwards the
   * query finds the directories in the system's cache and the new digests of the last `hours` in the
   * index. It decides nothing: whatever it could not read, the query reads itself, as before.
   * Requests that arrive together share one look.
   */
  lookAheadForRecent(hours: number): Promise<void> {
    this.look ??= this.lookAtFolders(Date.now() - hours * 60 * 60 * 1000).finally(() => { this.look = null; });
    return this.look;
  }

  private async lookAtFolders(cutoffMs: number): Promise<void> {
    let names: string[];
    try { names = await fs.promises.readdir(this.activitiesDir); } catch { /* @silent-fallback-ok: the query that follows reads the folder itself and reports its own error */ return; }
    // Side by side, so a busy event loop is waited for once per group and not once per folder.
    for (let i = 0; i < names.length; i += 32) {
      await Promise.all(names.slice(i, i + 32).map(name => this.lookAtFolder(name, cutoffMs)));
    }
  }

  private async lookAtFolder(name: string, cutoffMs: number): Promise<void> {
    const folder = path.join(this.activitiesDir, name);
    try {
      const st = await fs.promises.stat(folder);
      const cached = this.digestIndex.get(name);
      if (!st.isDirectory() || st.mtimeMs < cutoffMs || cached?.mtimeMs === st.mtimeMs) return;
      const known = new Map((cached?.entries ?? []).map(e => [e.file, e] as const));
      const entries: DigestIndexEntry[] = [];
      for (const file of (await fs.promises.readdir(folder)).filter(f => f.endsWith('.json'))) {
        entries.push(known.get(file) ?? indexEntry(file, JSON.parse(await fs.promises.readFile(path.join(folder, file), 'utf-8')) as ActivityDigest));
      }
      // As in the boot warm-up: keep the listing only if nothing changed while it was read.
      const after = await fs.promises.stat(folder);
      if (after.mtimeMs === st.mtimeMs && this.digestIndex.get(name) === cached) {
        this.digestIndex.set(name, { mtimeMs: st.mtimeMs, entries });
      }
    } catch { /* @silent-fallback-ok: a folder that is gone or damaged is left to the query, which behaves as before */ }
  }

  /**
   * Cross-session queries (theme, significance, time range) used to read and
   * parse every digest file on every call; compaction recovery makes up to
   * three theme queries per request. They filter on the digest index and read
   * only matching digests in full.
   */
  private loadMatching(match: (e: DigestIndexEntry) => boolean): ActivityDigest[] {
    const out: ActivityDigest[] = [];
    const { folders, parsed } = this.refreshDigestIndex();
    for (const { sessionPath, entries } of folders) {
      for (const e of entries) {
        if (!match(e)) continue;
        const filePath = path.join(sessionPath, e.file);
        out.push(parsed.get(filePath) ?? (JSON.parse(fs.readFileSync(filePath, 'utf-8')) as ActivityDigest));
      }
    }
    return out;
  }

  /**
   * Bring the digest index (the few fields the queries filter on, per session
   * directory) up to date and return it in directory order. A directory is
   * listed again only when its mtime differs from the cached one (a new or
   * removed digest changes it; saveDigest marks its own writes). Digests are
   * write-once files, so of a listed directory only the file names not yet in
   * the index are read: with 40 sessions writing digests, re-reading every
   * file of each changed directory was up to 959 reads per session start.
   * `parsed` holds the digests read by this call, so a caller does not read
   * the same file a second time. `skipDirsOlderThanMs` leaves directories
   * last modified before it out of the result and unread.
   */
  private refreshDigestIndex(skipDirsOlderThanMs?: number): {
    folders: Array<{ sessionPath: string; entries: DigestIndexEntry[] }>;
    parsed: Map<string, ActivityDigest>;
  } {
    const folders: Array<{ sessionPath: string; entries: DigestIndexEntry[] }> = [];
    const parsed = new Map<string, ActivityDigest>();
    if (!fs.existsSync(this.activitiesDir)) return { folders, parsed };

    const seen = new Set<string>();
    for (const sessionDir of fs.readdirSync(this.activitiesDir)) {
      const sessionPath = path.join(this.activitiesDir, sessionDir);
      const st = fs.statSync(sessionPath);
      if (!st.isDirectory()) continue;
      seen.add(sessionDir);
      if (skipDirsOlderThanMs !== undefined && st.mtimeMs < skipDirsOlderThanMs) continue;

      let cached = this.digestIndex.get(sessionDir);
      // During the boot warm-up a never-indexed folder is left to the warm-up, unless the caller asked
      // only for recently modified folders (few, and their digests are what a session start needs).
      if (!cached && this.warmup?.running && skipDirsOlderThanMs === undefined) continue;
      if (!cached || cached.mtimeMs !== st.mtimeMs) {
        const known = new Map((cached?.entries ?? []).map(e => [e.file, e] as const));
        const entries: DigestIndexEntry[] = [];
        for (const file of fs.readdirSync(sessionPath).filter(f => f.endsWith('.json'))) {
          let entry = known.get(file);
          if (!entry) {
            const filePath = path.join(sessionPath, file);
            const d = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as ActivityDigest;
            parsed.set(filePath, d);
            entry = indexEntry(file, d);
          }
          entries.push(entry);
        }
        cached = { mtimeMs: st.mtimeMs, entries };
        this.digestIndex.set(sessionDir, cached);
      }
      folders.push({ sessionPath, entries: cached.entries });
    }

    for (const key of this.digestIndex.keys()) {
      if (!seen.has(key)) this.digestIndex.delete(key);
    }
    return { folders, parsed };
  }

  // ─── Sentinel State ─────────────────────────────────────────────

  getSentinelState(): SentinelState {
    if (!fs.existsSync(this.sentinelStatePath)) {
      return { lastScanAt: new Date(0).toISOString(), sessions: {} };
    }
    return JSON.parse(fs.readFileSync(this.sentinelStatePath, 'utf-8'));
  }

  saveSentinelState(state: SentinelState): void {
    fs.writeFileSync(this.sentinelStatePath, JSON.stringify(state, null, 2));
  }

  // ─── Pending (Failed LLM) ──────────────────────────────────────

  /**
   * Save raw activity content when LLM digestion fails.
   * Stored for retry by the sentinel.
   */
  savePending(sessionId: string, content: string, window?: DigestWindow): string {
    const id = crypto.randomUUID();
    const sessionPending = path.join(this.pendingDir, sessionId);
    if (!fs.existsSync(sessionPending)) {
      fs.mkdirSync(sessionPending, { recursive: true });
    }

    fs.writeFileSync(
      path.join(sessionPending, `${id}.json`),
      JSON.stringify({
        id,
        sessionId,
        content,
        window,
        createdAt: new Date().toISOString(),
        retryCount: 0,
      }, null, 2)
    );

    return id;
  }

  /**
   * Get all pending items for a session.
   */
  getPending(sessionId: string): Array<{ id: string; sessionId: string; content: string; window?: DigestWindow; createdAt: string; retryCount: number }> {
    const sessionPending = path.join(this.pendingDir, sessionId);
    if (!fs.existsSync(sessionPending)) return [];

    return fs.readdirSync(sessionPending)
      .filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(fs.readFileSync(path.join(sessionPending, f), 'utf-8')));
  }

  /**
   * Remove a pending item after successful processing.
   */
  removePending(sessionId: string, pendingId: string): void {
    const filePath = path.join(this.pendingDir, sessionId, `${pendingId}.json`);
    if (fs.existsSync(filePath)) SafeFsExecutor.safeUnlinkSync(filePath, { operation: 'src/memory/EpisodicMemory.ts:348' });
  }

  /**
   * Increment retry count for a pending item.
   */
  incrementPendingRetry(sessionId: string, pendingId: string): number {
    const filePath = path.join(this.pendingDir, sessionId, `${pendingId}.json`);
    if (!fs.existsSync(filePath)) return -1;

    const item = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    item.retryCount += 1;
    fs.writeFileSync(filePath, JSON.stringify(item, null, 2));
    return item.retryCount;
  }

  // ─── Stats ──────────────────────────────────────────────────────

  stats(): {
    totalDigests: number;
    totalSyntheses: number;
    totalPending: number;
    sessionCount: number;
  } {
    let totalDigests = 0;
    let totalPending = 0;
    let sessionCount = 0;

    if (fs.existsSync(this.activitiesDir)) {
      for (const sessionDir of fs.readdirSync(this.activitiesDir)) {
        const sessionPath = path.join(this.activitiesDir, sessionDir);
        if (!fs.statSync(sessionPath).isDirectory()) continue;
        sessionCount++;
        totalDigests += fs.readdirSync(sessionPath).filter(f => f.endsWith('.json')).length;
      }
    }

    if (fs.existsSync(this.pendingDir)) {
      for (const sessionDir of fs.readdirSync(this.pendingDir)) {
        const sessionPath = path.join(this.pendingDir, sessionDir);
        if (!fs.statSync(sessionPath).isDirectory()) continue;
        totalPending += fs.readdirSync(sessionPath).filter(f => f.endsWith('.json')).length;
      }
    }

    const totalSyntheses = fs.existsSync(this.sessionsDir)
      ? fs.readdirSync(this.sessionsDir).filter(f => f.endsWith('.json')).length
      : 0;

    return { totalDigests, totalSyntheses, totalPending, sessionCount };
  }

  // ─── Helpers ────────────────────────────────────────────────────

  /** The digest already stored for exactly this window, if any. */
  findDigestForWindow(sessionId: string, startedAt: string, endedAt: string): ActivityDigest | null {
    return this.findDigestByKey(sessionId, this.digestKey(sessionId, startedAt, endedAt));
  }

  private digestKey(sessionId: string, startedAt: string, endedAt: string): string {
    return crypto.createHash('sha256')
      .update(`${sessionId}:${startedAt}:${endedAt}`)
      .digest('hex')
      .slice(0, 16);
  }

  private findDigestByKey(sessionId: string, key: string): ActivityDigest | null {
    const sessionDir = path.join(this.activitiesDir, sessionId);
    if (!fs.existsSync(sessionDir)) return null;

    for (const file of fs.readdirSync(sessionDir).filter(f => f.endsWith('.json'))) {
      const digest = JSON.parse(fs.readFileSync(path.join(sessionDir, file), 'utf-8')) as ActivityDigest;
      const existingKey = this.digestKey(digest.sessionId, digest.startedAt, digest.endedAt);
      if (existingKey === key) return digest;
    }
    return null;
  }
}
